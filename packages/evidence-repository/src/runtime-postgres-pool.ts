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

export interface AccountPostgresPoolOptions {
  connectionString: string;
  ssl?: PoolConfig["ssl"];
  connectionTimeoutMillis?: number;
  queryTimeoutMillis?: number;
  statementTimeoutMillis?: number;
  foregroundReadTimeoutMillis?: number;
}

/** The participating Atlas and research-access stores have both public-facing reads and potentially large erasures.
 * Share the original ten connections between them. Other callers can still supply a single pool budget. */
export function createAccountPostgresPools(options: AccountPostgresPoolOptions, purpose: "atlas" | "research_access"): { pool: Pool; foregroundPool?: Pool } {
  const { foregroundReadTimeoutMillis: readTimeout } = options;
  const config: PoolConfig = {
    connectionString: options.connectionString, ssl: options.ssl, connectionTimeoutMillis: options.connectionTimeoutMillis,
    query_timeout: options.queryTimeoutMillis, statement_timeout: options.statementTimeoutMillis,
  };
  if (readTimeout === undefined) return { pool: createRuntimePostgresPool(config, purpose) };
  return {
    pool: createRuntimePostgresPool({ ...config, max: 5 }, purpose),
    foregroundPool: createRuntimePostgresPool({ ...config, max: 5, query_timeout: readTimeout, statement_timeout: readTimeout }, purpose),
  };
}
