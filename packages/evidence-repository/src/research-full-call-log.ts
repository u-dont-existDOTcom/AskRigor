import type { Pool } from "pg";
import type { ResearchErrorLogApp, ResearchLogRoute, SignInLogFacts } from "./research-error-log.js";

export const FULL_CALL_LOG_PAYLOAD_BYTES = 256 * 1024;
export const FULL_CALL_LOG_OPT_IN_DAILY_CALLS = 200;
export const FULL_CALL_LOG_DEV_DAILY_CALLS = 2_000;
export const FULL_CALL_LOG_TRUNCATED = "\n[AskRigor full call log: payload cut at the 256 KiB limit]";

export interface ResearchFullCallLogEntry {
  account_key: string;
  /** Shared with this call's durable research step when both stores keep it. Older log rows have no link. */
  call_id?: string;
  received_at: string;
  duration_ms: number;
  route: ResearchLogRoute;
  app: ResearchErrorLogApp;
  tool: string;
  outcome: "answered" | "refused" | "failed";
  error_code?: string;
  sign_in?: SignInLogFacts;
  payload: string;
}

export interface ResearchFullCallLogStore {
  record(entry: ResearchFullCallLogEntry, enabledByDefault: boolean): Promise<boolean>;
  sweep(): Promise<number>;
}

export class PostgresResearchFullCallLogStore implements ResearchFullCallLogStore {
  constructor(private readonly pool: Pool, private readonly schema = "living_evidence") {
    if (!/^[a-z][a-z0-9_]{0,62}$/u.test(schema)) throw new Error("INVALID_SCHEMA");
  }

  async record(entry: ResearchFullCallLogEntry, enabledByDefault: boolean): Promise<boolean> {
    const cap = enabledByDefault ? FULL_CALL_LOG_DEV_DAILY_CALLS : FULL_CALL_LOG_OPT_IN_DAILY_CALLS;
    const values: unknown[] = [entry.account_key, enabledByDefault, entry.received_at, entry.duration_ms, entry.route,
      entry.app, entry.tool, entry.outcome, entry.error_code ?? null, entry.sign_in ?? null, entry.payload, cap];
    const link = entry.call_id === undefined ? "" : ",$13::uuid";
    if (entry.call_id !== undefined) values.push(entry.call_id);
    const { rows } = await this.pool.query<{ saved: boolean }>(
      "SELECT " + this.schema + ".append_research_full_call_log($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12" + link + ") AS saved",
      values);
    return rows[0]!.saved;
  }

  async sweep(): Promise<number> {
    const { rows } = await this.pool.query<{ removed: number }>(
      "SELECT " + this.schema + ".expire_research_full_call_log() AS removed");
    return rows[0]!.removed;
  }
}
