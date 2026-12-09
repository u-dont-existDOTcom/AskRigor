import { Pool, type PoolConfig } from "pg";

type RuntimePoolPurpose = "atlas" | "evidence" | "held_youtube_findings" | "public_gap_intake" |
  "research_access" | "contribution_review" | "dossier_erasure";
const nextWarningAt = new Map<RuntimePoolPurpose, number>();

/** pg removes a failed idle client before emitting error. Keep serving on the other clients and let pg reconnect.
 * A database restart can end every idle client together. Log once per pool purpose per minute, across instances. */
export function createRuntimePostgresPool(config: PoolConfig, purpose: RuntimePoolPurpose): Pool {
  const pool = new Pool(config);
  pool.on("error", () => {
    const now = performance.now();
    if (now < (nextWarningAt.get(purpose) ?? 0)) return;
    nextWarningAt.set(purpose, now + 60_000);
    // Neither pg's error nor the client is safe to log: both can carry connection or query details.
    console.warn(JSON.stringify({ event: "askrigor_postgres_idle_connection_error", pool: purpose }));
  });
  return pool;
}
