import { Pool, type PoolClient, type PoolConfig } from "pg";

type RuntimePoolPurpose = "atlas" | "evidence" | "held_youtube_findings" | "public_gap_intake" |
  "research_access" | "contribution_review" | "dossier_erasure" | "community" | "contribution_promotion";
const nextWarningAt = {
  idle: new Map<RuntimePoolPurpose, number>(),
  checked_out: new Map<RuntimePoolPurpose, number>(),
};

function warnConnectionError(state: keyof typeof nextWarningAt, purpose: RuntimePoolPurpose): void {
  const now = performance.now();
  const warnings = nextWarningAt[state];
  if (now < (warnings.get(purpose) ?? 0)) return;
  warnings.set(purpose, now + 60_000);
  // Neither pg's error nor the client is safe to log: both can carry connection or query details.
  console.warn(JSON.stringify({ event: `askrigor_postgres_${state}_connection_error`, pool: purpose }));
}

export function createRuntimePostgresPool(config: PoolConfig, purpose: RuntimePoolPurpose): Pool {
  const pool = new Pool(config);
  const checkedOut = new WeakSet<PoolClient>();
  // pg-pool removes its idle listener on checkout. Observe errors once per physical client without
  // releasing it or intercepting failed queries; pg rejects pending work and discards the dead connection.
  pool.on("connect", client => {
    client.on("error", () => {
      if (checkedOut.has(client)) warnConnectionError("checked_out", purpose);
    });
  });
  pool.on("acquire", client => checkedOut.add(client));
  pool.on("release", (_error, client) => checkedOut.delete(client));
  pool.on("error", () => warnConnectionError("idle", purpose));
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
