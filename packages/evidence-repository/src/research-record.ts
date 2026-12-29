import { FULL_CALL_LOG_TRUNCATED, readYoutubeFullCallPayload, safeOrdinaryFullCallFragment } from "./research-full-call-log.js";
import { researchInputFingerprint, type ResearchInputFingerprint } from "./research-input-fingerprint.js";
import { sharedAnswerRecordEvent, storedResearchArguments, storedResearchResult } from "./research-stored-result.js";
import { wholeProtectedKind } from "./research-storage-whole-value.js";
import type { Pool } from "pg";

export interface ResearchRecordGrouping {
  /** Write operation for a client disconnect and its optional later tool result. */
  replyState?: "disconnected" | "completed_after_disconnect";
  conversationDigest?: string;
  registration?: string;
  targetDigest?: string;
  runStart?: boolean;
  receipts?: string[];
  verifiedReceipts?: string[];
  question?: string;
  finalized?: boolean;
  findingsSaved?: boolean;
}

/** A group title is an authored question, but cannot be a whole protected receipt.
 * Older SQL titles were cut to 160 characters; recover a receipt only when the
 * original question in this same step proves that exact prefix, never by guessing. */
export function storedResearchQuestion(question: string, fingerprint?: ResearchInputFingerprint, rawArguments?: unknown): string {
  const args = rawArguments && typeof rawArguments === "object" && !Array.isArray(rawArguments)
    ? rawArguments as Record<string, unknown> : {};
  const plain = args.plainAnswer && typeof args.plainAnswer === "object" ? args.plainAnswer as Record<string, unknown> : {};
  const original = [args.research_target, plain.researchTarget].find(value => typeof value === "string" &&
    value.slice(0, 160) === question && wholeProtectedKind(value, true) === "receipt");
  const receipt = wholeProtectedKind(question, true) === "receipt" ? question : typeof original === "string" ? original : undefined;
  return receipt === undefined ? question : fingerprint ? fingerprint("youtube_receipt", receipt) : "[YouTube receipt omitted]";
}

/** Only the display title goes through jsonb. The complete payload keeps its escaped JSON. */
export function storedResearchRecordGrouping(grouping: ResearchRecordGrouping = {}, fingerprint?: ResearchInputFingerprint,
  rawArguments?: unknown): ResearchRecordGrouping {
  if (grouping.question === undefined) return grouping;
  const question = storedResearchQuestion(grouping.question, fingerprint, rawArguments).slice(0, 320).toWellFormed().replaceAll("\u0000", "\uFFFD");
  return { ...grouping, question };
}

export interface ResearchRecordEntry {
  accountKey: string;
  callId: string;
  receivedAt: string;
  route: string;
  app: string;
  tool: string;
  outcome: string;
  arguments: unknown;
  result: unknown;
  grouping?: ResearchRecordGrouping;
}

export interface ResearchRecordStep {
  id: string;
  receivedAt: string;
  route: string;
  app: string;
  tool: string;
  outcome: string;
  arguments: unknown;
  result: unknown;
  cut: boolean;
  replyDelivery?: "disconnected";
}

export interface ResearchRecordGroup {
  id: string;
  day: string;
  question: string | null;
  app: string;
  stepCount: number;
  finalized: boolean;
  findingsSaved: boolean;
}

export interface ResearchRecordNotice {
  day: string;
  kind: "failed" | "cut";
  count: number;
}

export interface ResearchRecordList {
  groups: ResearchRecordGroup[];
  notices: ResearchRecordNotice[];
}

export interface ResearchRecordPage {
  from?: string;
  to?: string;
  limit?: number;
  offset?: number;
  after?: { receivedAt: string; id: string };
}

export interface ResearchRecordStore {
  preference(accountKey: string, devDefault: boolean): Promise<boolean>;
  setPreference(accountKey: string, enabled: boolean, devDefault?: boolean): Promise<boolean>;
  append(entry: ResearchRecordEntry, devDefault: boolean): Promise<boolean>;
  noteFailure(accountKey: string, devDefault: boolean, receivedAt: string, callId: string, declined?: boolean, resultOnly?: boolean): Promise<void>;
  list(accountKey: string): Promise<ResearchRecordList>;
  steps(accountKey: string, groupId: string, page?: ResearchRecordPage): Promise<ResearchRecordStep[]>;
  ungroupedTimelineIds(accountKey: string, page?: Pick<ResearchRecordPage, "offset" | "limit"> & { allSteps?: boolean }):
    Promise<{ id: string; registrationDivider: boolean }[]>;
  exportIds(accountKey: string, groupId: string): Promise<string[]>;
  stepsById(accountKey: string, ids: string[]): Promise<ResearchRecordStep[]>;
  deleteConfirmed(accountKey: string, groupId: string, expectedGroups: { id: string; stepCount: number }[]): Promise<boolean>;
  deleteGroup(accountKey: string, groupId: string): Promise<void>;
  deleteAll(accountKey: string): Promise<void>;
}

// Migration 0057 bounds a save's database lock wait. Leave room within the recording caller's
// two-second wait for checkout, serialization and a successful write after ordinary contention.
const SAVE_LOCK_WAIT_MS = 200;
const SAVE_RETRY_WINDOW_MS = 1_200;
const SAVE_RETRY_DELAYS_MS = [40, 80, 160] as const;

export class PostgresResearchRecordStore implements ResearchRecordStore {
  constructor(private readonly pool: Pick<Pool, "query">, private readonly schema = "living_evidence",
    private readonly reads: Pick<Pool, "query"> = pool, private readonly storageFingerprintSecret?: Uint8Array) {
    if (!/^[a-z][a-z0-9_]{0,62}$/u.test(schema)) throw new Error("INVALID_SCHEMA");
  }

  async preference(accountKey: string, devDefault: boolean): Promise<boolean> {
    const { rows } = await this.reads.query<{ enabled: boolean }>(
      "SELECT coalesce(keep_research_record,$2) AS enabled FROM " + this.schema +
      ".research_use_accounts WHERE account_key = $1 AND status = 'ACTIVE'", [accountKey, devDefault]);
    return rows[0]?.enabled === true;
  }

  async setPreference(accountKey: string, enabled: boolean, devDefault?: boolean): Promise<boolean> {
    const { rows } = await this.pool.query<{ updated: boolean }>(
      "SELECT " + this.schema + ".set_research_record_preference($1,$2,$3) AS updated", [accountKey, enabled, devDefault ?? null]);
    return rows[0]?.updated === true;
  }

  async append(entry: ResearchRecordEntry, devDefault: boolean): Promise<boolean> {
    const deadline = performance.now() + SAVE_RETRY_WINDOW_MS;
    const sql = "SELECT " + this.schema + ".append_research_record($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,false) AS saved";
    const fingerprint = this.storageFingerprintSecret && researchInputFingerprint(this.storageFingerprintSecret, entry.accountKey);
    const share = sharedAnswerRecordEvent(entry.tool, entry.arguments, entry.result, entry.outcome);
    const grouping = entry.grouping ?? {};
    const values = [entry.accountKey, devDefault, entry.callId, entry.receivedAt, entry.route, entry.app, entry.tool,
      entry.outcome, JSON.stringify(share === undefined
        ? storedResearchArguments(entry.tool, entry.arguments, undefined, fingerprint) ?? null : share.arguments),
      JSON.stringify(share === undefined
        ? storedResearchResult(entry.tool, entry.result, undefined, fingerprint, entry.arguments) ?? null : share.result),
      share === undefined ? storedResearchRecordGrouping(entry.grouping, fingerprint, entry.arguments) : {
        ...(grouping.replyState === "disconnected" || grouping.replyState === "completed_after_disconnect" ? { replyState: grouping.replyState } : {}),
        ...(typeof grouping.conversationDigest === "string" && /^[a-f0-9]{64}$/u.test(grouping.conversationDigest)
          ? { conversationDigest: grouping.conversationDigest } : {}),
      }];
    for (let attempt = 0; ; attempt++) {
      try {
        const { rows } = await this.pool.query<{ saved: boolean }>(sql, values);
        return rows[0]!.saved;
      } catch (error) {
        // 55P03 rolled back this statement. A lost connection has an unknown outcome.
        if (typeof error !== "object" || error === null || !("code" in error) || error.code !== "55P03") throw error;
        const delay = SAVE_RETRY_DELAYS_MS[attempt];
        if (delay === undefined || performance.now() + delay + SAVE_LOCK_WAIT_MS > deadline) throw error;
        // pool.query has released the connection. Every retry rechecks consent and erasure in PostgreSQL.
        await new Promise<void>(resolve => setTimeout(resolve, delay));
        if (performance.now() + SAVE_LOCK_WAIT_MS > deadline) throw error;
      }
    }
  }

  async noteFailure(accountKey: string, devDefault: boolean, receivedAt: string, callId: string, declined?: boolean, resultOnly?: boolean): Promise<void> {
    await this.pool.query("SELECT " + this.schema + ".note_research_record_failure($1,$2,$3,$4,$5,$6)",
      [accountKey, devDefault, receivedAt, callId, declined ?? false, resultOnly ?? false]);
  }

  async list(accountKey: string): Promise<ResearchRecordList> {
    const { rows } = await this.reads.query<{ record: ResearchRecordList }>(
      "SELECT " + this.schema + ".list_research_record($1) AS record", [accountKey]);
    const record = rows[0]!.record;
    const fingerprint = this.storageFingerprintSecret && researchInputFingerprint(this.storageFingerprintSecret, accountKey);
    return { ...record, groups: record.groups.map(group => group.question === null ? group :
      { ...group, question: storedResearchQuestion(group.question, fingerprint) }) };
  }

  async steps(accountKey: string, groupId: string, page: ResearchRecordPage = {}): Promise<ResearchRecordStep[]> {
    return this.readSteps(accountKey, groupId, page);
  }

  async ungroupedTimelineIds(accountKey: string, page: Pick<ResearchRecordPage, "offset" | "limit"> & { allSteps?: boolean } = {}):
    Promise<{ id: string; registrationDivider: boolean }[]> {
    const { rows } = await this.reads.query<{ id: string; registrationDivider: boolean }>(
      'SELECT id, "registrationDivider" FROM ' + this.schema +
      ".read_research_record_steps($1,$2,null,null,null,null,$3,$4,null,true)",
      [accountKey, page.allSteps ? "all" : "ungrouped-timeline", page.limit ?? null, page.offset ?? 0]);
    return rows;
  }

  async exportIds(accountKey: string, groupId: string): Promise<string[]> {
    const { rows } = await this.reads.query<{ id: string }>(
      "SELECT id FROM " + this.schema + ".read_research_record_steps($1,$2,null,null,null,null,null,0,null,true)",
      [accountKey, groupId]);
    return rows.map(({ id }) => id);
  }

  async stepsById(accountKey: string, ids: string[]): Promise<ResearchRecordStep[]> {
    return this.readSteps(accountKey, "all", {}, ids);
  }

  private async readSteps(accountKey: string, groupId: string, page: ResearchRecordPage,
    ids?: string[]): Promise<ResearchRecordStep[]> {
    type StoredStep = Omit<ResearchRecordStep, "arguments" | "result" | "replyDelivery"> & { arguments_text: string; result_text: string; disconnected: boolean };
    const { rows } = await this.reads.query<StoredStep>(
      'SELECT id, "receivedAt", route, app, tool, outcome, arguments_text, result_text, cut, disconnected FROM ' +
      this.schema + ".read_research_record_steps($1,$2,$3,$4,$5,$6,$7,$8,$9,false)",
      [accountKey, groupId, page.from ?? null, page.to ?? null, page.after?.receivedAt ?? null, page.after?.id ?? null,
        page.limit ?? null, page.offset ?? 0, ids ?? null]);
    const fingerprint = this.storageFingerprintSecret && researchInputFingerprint(this.storageFingerprintSecret, accountKey);
    return rows.map(({ arguments_text, result_text, disconnected, ...step }) => {
      const result = JSON.parse(result_text);
      const cut = step.cut && typeof result === "string" && result.endsWith(FULL_CALL_LOG_TRUNCATED) && !safeOrdinaryFullCallFragment(step.tool, result)
        ? readYoutubeFullCallPayload(step.tool, result, fingerprint) : undefined;
      return {
        ...step, ...(disconnected ? { replyDelivery: "disconnected" as const } : {}),
        arguments: storedResearchArguments(step.tool, cut ? cut.arguments : JSON.parse(arguments_text), undefined, fingerprint),
        result: storedResearchResult(step.tool, cut ? cut.result ?? { omitted: "incomplete_full_call_payload" } : result, undefined, fingerprint, cut ? cut.arguments : JSON.parse(arguments_text)),
      };
    });
  }

  async deleteConfirmed(accountKey: string, groupId: string, expectedGroups: { id: string; stepCount: number }[]): Promise<boolean> {
    const { rows } = await this.pool.query<{ deleted: boolean }>(
      "SELECT " + this.schema + ".delete_research_record($1,$2,$3::jsonb) AS deleted",
      [accountKey, groupId, JSON.stringify(expectedGroups)]);
    return rows[0]?.deleted === true;
  }

  async deleteGroup(accountKey: string, groupId: string): Promise<void> {
    if (groupId !== "ungrouped" && !/^[0-9a-f]{64}$/u.test(groupId)) throw new Error("INVALID_RESEARCH_RECORD_GROUP");
    await this.pool.query("SELECT " + this.schema + ".delete_research_record($1,$2)", [accountKey, groupId]);
  }

  /** Dedicated reader login only. The account and end-exclusive window are applied inside the database. */
  async hintCounts(accountKey: string, from: string, to: string) {
    const { rows } = await this.reads.query<{ app: string; total: string; with_hint: string }>(
      "SELECT app,total,with_hint FROM " + this.schema + ".research_record_hint_counts($1,$2,$3)", [accountKey, from, to]);
    return rows.map((row) => ({ app: row.app, total: Number(row.total), withConversationHint: Number(row.with_hint) }));
  }

  async deleteAll(accountKey: string): Promise<void> {
    await this.pool.query("SELECT " + this.schema + ".delete_research_record($1,'all')", [accountKey]);
  }
}
