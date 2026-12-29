import type { Pool, PoolClient } from "pg";

export const RESEARCH_ERROR_LOG_RETENTION_MS = 30 * 24 * 60 * 60 * 1_000;
export const RESEARCH_ERROR_LOG_APPS = ["chatgpt", "claude", "gemini", "other", "unknown"] as const;
export const RESEARCH_ERROR_LOG_KINDS = [
  "source_timeout", "source_http_error", "source_unavailable", "rate_limited",
  "validation_error", "auth_refused", "internal_error",
] as const;
export const RESEARCH_ERROR_LOG_SOURCES = [
  "pubmed", "europe_pmc", "ncbi_pmc", "openalex", "clinicaltrials_gov", "crossref", "retraction_watch",
  "unpaywall", "infoaccess", "publisher", "youtube", "gemini", "reddit", "atlas", "server",
] as const;

export const SIGN_IN_REFUSALS = [
  "expired", "wrong_audience", "wrong_issuer", "not_a_signed_token", "bad_signature",
  "client_not_allowed", "subject_not_allowed", "invalid_claims", "unverifiable",
] as const;
export type SignInRefusal = typeof SIGN_IN_REFUSALS[number];
export type SignInChallenge = "invalid_token" | "insufficient_scope";
export type SignInLogReason = "absent" | "scope_missing" | SignInRefusal;
export interface SignInLogFacts {
  reason?: SignInLogReason;
  challenge?: SignInChallenge;
  verified?: {
    expired?: boolean;
    expiredMinutes?: number;
    researchUse: boolean;
    offlineAccess: boolean;
  };
}
export type ResearchLogRoute = "/mcp" | "/mcp/claude" | "/mcp/gemini" | "/mcp/lean";

export type ResearchErrorLogApp = typeof RESEARCH_ERROR_LOG_APPS[number];
export type ResearchErrorLogKind = typeof RESEARCH_ERROR_LOG_KINDS[number];
export type ResearchErrorLogSource = typeof RESEARCH_ERROR_LOG_SOURCES[number];
export type ResearchPaperIdentifier = { type: "pmid" | "pmcid" | "doi"; value: string };
/** Fixed server-generated categories only; never a raw error, input, or source identifier. */
export const RESEARCH_ERROR_LOG_FAILURE_REASONS = [
  "invalid_input", "action_input_invalid", "audit_source_mismatch", "audit_not_source_linked",
  "open_full_text_handle_invalid_or_expired", "open_full_text_not_fully_read",
  "invalid_run", "check_unavailable", "output_schema_invalid",
] as const;
export type ResearchErrorLogFailureReason = typeof RESEARCH_ERROR_LOG_FAILURE_REASONS[number];

export interface ResearchErrorLogShape {
  failure_reason?: ResearchErrorLogFailureReason;
  fields: string[];
  word_counts: Record<string, number>;
  options: Record<string, string | number | boolean>;
}

interface ResearchErrorLogBase {
  received_at: string;
  duration_ms: number;
  tool: string;
  app: ResearchErrorLogApp;
  paper_identifiers: ResearchPaperIdentifier[];
  route?: ResearchLogRoute;
  sign_in?: SignInLogFacts;
}

export type ResearchErrorLogEntry = ResearchErrorLogBase & (
  | { outcome: "slow" }
  | {
    outcome: "error";
    kind: ResearchErrorLogKind;
    source: ResearchErrorLogSource;
    http_status_class?: "4xx" | "5xx";
    shape: ResearchErrorLogShape;
    search_words?: Record<string, string>;
  }
);

export interface ResearchErrorLogStore {
  record(entry: ResearchErrorLogEntry): Promise<void>;
  recordWithFailedSearchPreference?(entry: Extract<ResearchErrorLogEntry, { outcome: "error" }>,
    accountKey: string, enabledByDefault: boolean): Promise<void>;
  sweep(now: Date): Promise<number>;
}

/** Uses the research-access pool. The role can insert and expire rows, and can select only their timestamps. */
export class PostgresResearchErrorLogStore implements ResearchErrorLogStore {
  private readonly table: string;
  private readonly accounts: string;

  constructor(private readonly pool: Pool, schema = "living_evidence") {
    if (!/^[a-z][a-z0-9_]{0,62}$/u.test(schema)) throw new Error("INVALID_SCHEMA");
    this.table = `${schema}.research_error_log`;
    this.accounts = `${schema}.research_use_accounts`;
  }

  async record(entry: ResearchErrorLogEntry): Promise<void> {
    await this.insert(this.pool, entry);
  }

  async recordWithFailedSearchPreference(entry: Extract<ResearchErrorLogEntry, { outcome: "error" }>,
    accountKey: string, enabledByDefault: boolean): Promise<void> {
    const client = await this.pool.connect();
    let readingPreference = false;
    let discardClient = false;
    try {
      await client.query("BEGIN");
      // The account page's UPDATE takes the same row lock, held here until the insert commits.
      readingPreference = true;
      const { rows: [account] } = await client.query<{ keep_failed_searches: boolean | null }>(
        `SELECT keep_failed_searches FROM ${this.accounts} WHERE account_key = $1 FOR UPDATE`, [accountKey],
      );
      readingPreference = false;
      const enabled = account !== undefined && (account.keep_failed_searches ?? enabledByDefault);
      await this.insert(client, entry, enabled ? entry.search_words : undefined);
      await client.query("COMMIT");
      return;
    } catch (error) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        discardClient = true;
        throw rollbackError;
      }
      if (!readingPreference) throw error;
    } finally {
      client.release(discardClient);
    }
    // The preference read failed before any insert. Without a verified preference, record only the shape.
    await this.record(entry);
  }

  private async insert(db: Pool | PoolClient, entry: ResearchErrorLogEntry,
    words?: Record<string, string>): Promise<void> {
    const error = entry.outcome === "error" ? entry : undefined;
    await db.query(`INSERT INTO ${this.table}
      (received_at, duration_ms, tool, outcome, app, paper_identifiers, kind, source, http_status_class, shape, search_words,
       route, sign_in)
      SELECT $1::timestamptz, $2::integer, $3::text, $4::text, $5::text, $6::jsonb,
        $7::text, $8::text, $9::text, $10::jsonb, $11::jsonb, $12::text, $13::jsonb
      WHERE $1::timestamptz > clock_timestamp() - interval '720 hours'`, [
      entry.received_at, entry.duration_ms, entry.tool, entry.outcome, entry.app, JSON.stringify(entry.paper_identifiers),
      error?.kind ?? null, error?.source ?? null, error?.http_status_class ?? null,
      error?.shape ?? null, words ?? null, entry.route ?? null, entry.sign_in ?? null,
    ]);
  }

  async sweep(now: Date): Promise<number> {
    const cutoff = new Date(now.getTime() - RESEARCH_ERROR_LOG_RETENTION_MS);
    return (await this.pool.query(`DELETE FROM ${this.table} WHERE received_at <= $1`, [cutoff])).rowCount ?? 0;
  }
}
