import { continuationMarker, isOmittedYoutubeResult, isYoutubeResearchTool, storedArgumentFragment, storedResearchArguments,
  storedResearchResult, sharedAnswerRecordEvent, protectedStorageKeys, protectedReceiptPrefixes } from "./research-stored-result.js";
import { researchInputFingerprint, type ResearchInputFingerprint } from "./research-input-fingerprint.js";
import { protectedYoutubeHostInFragment } from "./research-storage-whole-value.js";
import type { ResearchRecordGrouping } from "./research-record.js";
import type { Pool } from "pg";
import type { ResearchErrorLogApp, ResearchLogRoute, SignInLogFacts } from "./research-error-log.js";

export const FULL_CALL_LOG_PAYLOAD_BYTES = 256 * 1024;
export const FULL_CALL_LOG_OPT_IN_DAILY_CALLS = 200;
export const FULL_CALL_LOG_DEV_DAILY_CALLS = 2_000;
export const FULL_CALL_LOG_TRUNCATED = "\n[AskRigor full call log: payload cut at the 256 KiB limit]";
// This literal LF suffix cannot be introduced by a caller's JSON string. Only
// the writer appends it, AFTER typed projection and auth scrubbing.
export const PROJECTED_FULL_CALL_LOG_TRUNCATED = "\n[AskRigor storage projection v1]" + FULL_CALL_LOG_TRUNCATED;

/** Preserve the cap exactly, without splitting a UTF-8 code point. */
export function capProjectedFullCallPayload(text: string): string {
  const bytes = Buffer.from(text);
  if (bytes.length <= FULL_CALL_LOG_PAYLOAD_BYTES) return text;
  let end = FULL_CALL_LOG_PAYLOAD_BYTES - Buffer.byteLength(PROJECTED_FULL_CALL_LOG_TRUNCATED);
  while ((bytes[end]! & 0xc0) === 0x80) end--;
  return bytes.subarray(0, end).toString("utf8") + PROJECTED_FULL_CALL_LOG_TRUNCATED;
}

/** Old mixed fragments have no provenance. Keep only those with no exact
 * protected JSON key (including an escaped mirror), receipt prefix, or host.
 * This is a conservative cut decision, not filtering free text in whole calls. */
export function safeOrdinaryFullCallFragment(tool: string, text: string): boolean {
  if (isYoutubeResearchTool(tool) || !text.endsWith(FULL_CALL_LOG_TRUNCATED)) return false;
  if (text.endsWith(PROJECTED_FULL_CALL_LOG_TRUNCATED)) return true;
  if (protectedReceiptPrefixes.some(prefix => text.includes(prefix)) || protectedYoutubeHostInFragment.test(text)) return false;
  for (const key of protectedStorageKeys) {
    // JSON.stringify writes these ASCII keys literally; nested JSON mirrors escape quotes.
    if (new RegExp('(?:\\\\)?"' + key.replace(/[.*+?^$(){}|[\]\\]/gu, "\\$&") + '(?:\\\\)?"\\s*:', "u").test(text)) return false;
  }
  return true;
}

type LogDigests = Pick<ResearchRecordGrouping, "registration" | "targetDigest" | "receipts" | "conversationDigest">;
type YoutubeLogFields = {
  arguments: unknown; result: unknown; grouping: LogDigests; cut: boolean; arguments_fragment?: string;
};

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** These are the only links a YouTube call can establish from its arguments and reply. */
function logDigests(input: unknown): LogDigests {
  if (!object(input)) return {};
  const hex = (s: unknown): s is string => typeof s === "string" && /^[a-f0-9]{64}$/u.test(s);
  const grouping: LogDigests = {};
  if (hex(input.conversationDigest)) grouping.conversationDigest = input.conversationDigest;
  if (hex(input.registration)) grouping.registration = input.registration;
  if (typeof input.targetDigest === "string" && /^[a-f0-9]{12}$/u.test(input.targetDigest)) grouping.targetDigest = input.targetDigest;
  if (Array.isArray(input.receipts) && input.receipts.every(hex)) grouping.receipts = input.receipts;
  return grouping;
}

/** W33 wrote arguments first. Recover only that complete JSON value from an old, mixed fragment. */
function legacyCutArguments(text: string): unknown {
  if (!text.startsWith('{"arguments":')) return null;
  let depth = 0, quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === "\\") i++;
      else if (char === '"') quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === "[" || char === "{") depth++;
    else if (char === "]" || char === "}") depth--;
    else if (char === "," && depth === 1) {
      try { return JSON.parse(text.slice(0, i) + "}").arguments; } catch { return null; }
    }
  }
  return null;
}

export function readYoutubeFullCallPayload(tool: string, text: string, fingerprint?: ResearchInputFingerprint): YoutubeLogFields {
  const cut = text.endsWith(FULL_CALL_LOG_TRUNCATED);
  const json = cut ? text.slice(0, -FULL_CALL_LOG_TRUNCATED.length) : text;
  let payload: unknown;
  try { payload = JSON.parse(json); } catch {
    if (cut) {
      let args = legacyCutArguments(json);
      if (args === null && json.startsWith('{"arguments":')) {
        const recovered = storedArgumentFragment(tool, json.slice('{"arguments":'.length), fingerprint);
        if (recovered.text) args = JSON.parse(recovered.text);
      }
      return { arguments: args, result: null, grouping: {}, cut };
    }
    throw new Error("RESEARCH_RECORD_BACKFILL_INVALID_PAYLOAD");
  }
  if (!object(payload) || !Object.hasOwn(payload, "arguments") || !Object.hasOwn(payload, "result")) {
    throw new Error("RESEARCH_RECORD_BACKFILL_INVALID_PAYLOAD");
  }
  const marked = isOmittedYoutubeResult(payload.result);
  const prefix = marked && cut && typeof payload.arguments_fragment === "string"
    ? storedArgumentFragment(tool, payload.arguments_fragment, fingerprint) : undefined;
  const args = payload.arguments ?? (prefix?.text ? JSON.parse(prefix.text) : null);
  return { arguments: args, result: payload.result, cut, grouping: marked ? logDigests(payload.grouping) : {},
    ...(prefix ? { arguments_fragment: prefix.text } : {}) };
}

/** Keep the marker and server-derived digests readable even if the diagnostic cap cuts the request. */
export function youtubeFullCallPayload(tool: string, fields: YoutubeLogFields, errorCode?: string, fingerprint?: ResearchInputFingerprint): string {
  const result = storedResearchResult(tool, fields.result, errorCode, fingerprint);
  const header = { result, grouping: logDigests(fields.grouping) };
  const args = storedResearchArguments(tool, fields.arguments, undefined, fingerprint);
  const whole = JSON.stringify({ ...header, arguments: args });
  if (!fields.cut && Buffer.byteLength(whole) <= FULL_CALL_LOG_PAYLOAD_BYTES) return whole;
  if (fields.cut && fields.arguments_fragment === undefined && args !== null && Buffer.byteLength(whole + FULL_CALL_LOG_TRUNCATED) <= FULL_CALL_LOG_PAYLOAD_BYTES) {
    return whole + FULL_CALL_LOG_TRUNCATED;
  }
  // Keep the whole fingerprint even when a preceding argument alone exhausts the budget.
  const prefix = fields.arguments_fragment === undefined ? undefined : storedArgumentFragment(tool, fields.arguments_fragment, fingerprint);
  const marker = continuationMarker(tool, args) ?? prefix?.marker;
  const cutArgs = marker ? { continuation_token: marker } : null;
  const fragment = prefix?.text ?? (args === null ? "" : JSON.stringify(args));
  // If even the fingerprints alone exceed the cap, preserve the truncation status without claiming a complete group.
  const headerBytes = Buffer.byteLength(JSON.stringify(header)) + (cutArgs ? Buffer.byteLength(JSON.stringify(cutArgs)) : 0);
  if (headerBytes + 128 > FULL_CALL_LOG_PAYLOAD_BYTES) header.grouping = {};
  const encode = (length: number) => {
    const end = length > 0 && length < fragment.length && /[\uD800-\uDBFF]/u.test(fragment[length - 1]!) ? length - 1 : length;
    return JSON.stringify({ ...header, arguments: cutArgs, arguments_fragment: fragment.slice(0, end) }) + FULL_CALL_LOG_TRUNCATED;
  };
  let low = 0, high = Math.min(fragment.length, FULL_CALL_LOG_PAYLOAD_BYTES);
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (Buffer.byteLength(encode(mid)) <= FULL_CALL_LOG_PAYLOAD_BYTES) low = mid;
    else high = mid - 1;
  }
  return encode(low);
}

/** Re-project direct appends and historical records before writing. An incomplete old member is never kept. */
export function storedFullCallPayload(tool: string, text: string, errorCode?: string, fingerprint?: ResearchInputFingerprint): string {
  if (safeOrdinaryFullCallFragment(tool, text)) return text;
  const parsed = readYoutubeFullCallPayload(tool, text, fingerprint);
  if (isYoutubeResearchTool(tool)) return youtubeFullCallPayload(tool, parsed, errorCode, fingerprint);
  const args = storedResearchArguments(tool, parsed.arguments, undefined, fingerprint);
  const result = parsed.cut && parsed.result === null
    ? { omitted: "incomplete_full_call_payload" } : storedResearchResult(tool, parsed.result, errorCode, fingerprint, parsed.arguments);
  const stored = JSON.stringify({ arguments: args, result });
  if (Buffer.byteLength(stored) + (parsed.cut ? Buffer.byteLength(FULL_CALL_LOG_TRUNCATED) : 0) <= FULL_CALL_LOG_PAYLOAD_BYTES)
    return stored + (parsed.cut ? FULL_CALL_LOG_TRUNCATED : "");
  return capProjectedFullCallPayload(stored + (parsed.cut ? FULL_CALL_LOG_TRUNCATED : ""));
}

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
  constructor(private readonly pool: Pool, private readonly schema = "living_evidence", private readonly storageFingerprintSecret?: Uint8Array) {
    if (!/^[a-z][a-z0-9_]{0,62}$/u.test(schema)) throw new Error("INVALID_SCHEMA");
  }

  async record(entry: ResearchFullCallLogEntry, enabledByDefault: boolean): Promise<boolean> {
    const cap = enabledByDefault ? FULL_CALL_LOG_DEV_DAILY_CALLS : FULL_CALL_LOG_OPT_IN_DAILY_CALLS;
    const fingerprint = this.storageFingerprintSecret && researchInputFingerprint(this.storageFingerprintSecret, entry.account_key);
    // The live caller already projects before any cap. Re-project share/delete attempts
    // on direct new writes too, including a recoverable cut prefix; never alter historical readers.
    let parsed: YoutubeLogFields | undefined;
    if (entry.tool === "manage_research_access") {
      // Non-share fragments keep the existing writer's safe-fragment/validation behavior.
      try { parsed = readYoutubeFullCallPayload(entry.tool, entry.payload, fingerprint); } catch { /* ordinary writer below */ }
    }
    const share = parsed === undefined ? undefined :
      sharedAnswerRecordEvent(entry.tool, parsed.arguments, parsed.result, entry.outcome,
        parsed.cut && entry.payload.startsWith('{"arguments":')
          ? entry.payload.slice('{"arguments":'.length) : undefined);
    const payload = share === undefined ? storedFullCallPayload(entry.tool, entry.payload, entry.error_code, fingerprint) :
      JSON.stringify(share);
    const values: unknown[] = [entry.account_key, enabledByDefault, entry.received_at, entry.duration_ms, entry.route,
      entry.app, entry.tool, entry.outcome, share === undefined ? entry.error_code ?? null : null, entry.sign_in ?? null, payload, cap];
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
