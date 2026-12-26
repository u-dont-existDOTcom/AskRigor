import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

import type { ProtocolName } from "@askrigor/protocol";
import type { YoutubeCommunityAuditOutput } from "./youtube-community-audit.js";

export const GEMINI_RUN_TOOLS = [
  "load_protocol", "search_pubmed", "fetch_pubmed_record", "search_europe_pmc",
  "acquire_open_full_text", "continue_open_full_text", "validate_study_method_audit", "validate_review_method_audit",
  "search_clinical_trials", "fetch_clinical_trial", "resolve_doi", "search_youtube", "get_youtube_video",
  "get_youtube_comments", "search_youtube_comments", "audit_youtube_community", "survey_youtube_community",
  "audit_youtube_video_community",
] as const;
export type GeminiRunTool = typeof GEMINI_RUN_TOOLS[number];
const RUN_TOOLS: ReadonlySet<string> = new Set(GEMINI_RUN_TOOLS);
export const isGeminiRunTool = (name: string): name is GeminiRunTool => RUN_TOOLS.has(name);

export const GEMINI_RUN_LIFETIME_MS = 30 * 60_000;
export const GEMINI_RECEIPT_MAX_LENGTH = 40_000;
export const GEMINI_RUN_MAX_LENGTH = 120;
const RUN_PREFIX = "ar-gr1";
const RECEIPT_PREFIX = "ar-ge1";
const RECEIPT_NONCE_BYTES = 12;
export const GEMINI_RUN_ROUTE = "/mcp/gemini";

export const SOURCE_DEPTHS = ["lead", "metadata", "abstract", "partial", "full", "audited"] as const;
export type SourceDepth = typeof SOURCE_DEPTHS[number];
export type SourceEvidence = { ids: string[]; urls: string[]; depth: SourceDepth };
export type ByteRange = [start: number, endExclusive: number];
export type ProtocolEvidence = {
  protocol: ProtocolName;
  version: string;
  sha256: string;
  ranges: ByteRange[];
};
export type FullTextEvidence = {
  document: string;
  range?: ByteRange;
  exhausted?: boolean;
  audited?: boolean;
  visual?: {vis: string; vref: string; vlim: string};
  external?: boolean;
};
export type CommentAuditEvidence = {
  from?: string;
  next?: string;
  complete: boolean;
  state?: YoutubeCommunityAuditOutput["receipt"]["completion_state"];
};
export type ResultEvidence = {
  sources?: SourceEvidence[];
  protocol?: ProtocolEvidence;
  /** Canonical obligations only. Nothing here establishes that a page was read or served. */
  plannedSections?: string[];
  fullText?: FullTextEvidence;
  commentAudit?: CommentAuditEvidence;
  failed?: boolean;
  /** search_youtube's result for a caller's own candidate list, not a search AskRigor ran (owner answer 456 1a). */
  callerList?: boolean;
};
export type RunReceipt = ResultEvidence & { tool: GeminiRunTool; started: number; issued: number };
export type GeminiRun = { token: string; started: number; expires: number };
export type RunBinding = { secret: string; account: string; route: string };

export function evidenceDigest(value: string): string {
  return createHash("sha256").update(value).digest("base64url").slice(0, 22);
}

function signature(binding: RunBinding, purpose: string, payload: string, run?: string): string {
  return createHmac("sha256", binding.secret)
    .update(JSON.stringify(["askrigor-gemini-final-check/v1", purpose, binding.route, binding.account, run ?? null, payload]))
    .digest("base64url");
}

function validSignature(expected: string, received: string): boolean {
  const actual = Buffer.from(received, "utf8");
  return actual.length === expected.length && timingSafeEqual(Buffer.from(expected, "utf8"), actual);
}

export function issueGeminiRun(binding: RunBinding, now: number): string {
  const body = `${RUN_PREFIX}.${now}.${randomBytes(18).toString("base64url")}`;
  return `${body}.${signature(binding, "run", body)}`;
}

export function openGeminiRun(binding: RunBinding, token: string, now: number): GeminiRun | undefined {
  if (token.length > GEMINI_RUN_MAX_LENGTH) return undefined;
  const [prefix, clock, nonce, mac, ...rest] = token.split(".");
  if (prefix !== RUN_PREFIX || clock === undefined || nonce === undefined || mac === undefined || rest.length > 0 ||
      !/^\d{1,16}$/u.test(clock) || !/^[\w-]{24}$/u.test(nonce)) return undefined;
  const started = Number(clock);
  const expires = started + GEMINI_RUN_LIFETIME_MS;
  if (!Number.isSafeInteger(expires) || started > now || expires <= now ||
      !validSignature(signature(binding, "run", `${prefix}.${clock}.${nonce}`), mac)) return undefined;
  return { token, started, expires };
}

export function signGeminiResult(binding: RunBinding, run: GeminiRun, receipt: RunReceipt): string | undefined {
  if (receipt.started < run.started || receipt.issued < receipt.started || receipt.issued >= run.expires) return undefined;
  const encoded = encodeGeminiResult(receipt, randomBytes(RECEIPT_NONCE_BYTES).toString("base64url"));
  const body = `${RECEIPT_PREFIX}.${encoded}`;
  const token = `${body}.${signature(binding, "result", body, run.token)}`;
  return token.length <= GEMINI_RECEIPT_MAX_LENGTH ? token : undefined;
}

/** A same-size ASCII stand-in for sizing a result before its evidence is signed. */
export function geminiResultReceiptPlaceholder(receipt: RunReceipt): string {
  const encoded = encodeGeminiResult(receipt, Buffer.alloc(RECEIPT_NONCE_BYTES).toString("base64url"));
  const mac = Buffer.alloc(32).toString("base64url");
  return `${RECEIPT_PREFIX}.${encoded}.${mac}`;
}

function encodeGeminiResult(receipt: RunReceipt, nonce: string): string {
  return Buffer.from(JSON.stringify({ ...receipt, nonce }), "utf8").toString("base64url");
}

export function verifyGeminiResult(binding: RunBinding, run: GeminiRun, token: string, now: number): RunReceipt | undefined {
  if (now >= run.expires || token.length > GEMINI_RECEIPT_MAX_LENGTH) return undefined;
  const [prefix, encoded, mac, ...rest] = token.split(".");
  if (prefix !== RECEIPT_PREFIX || encoded === undefined || mac === undefined || rest.length > 0 ||
      !validSignature(signature(binding, "result", `${prefix}.${encoded}`, run.token), mac)) return undefined;
  // The exact encoded payload is authenticated before it is decoded. Only this issuer can define its evidence fields.
  const receipt = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as RunReceipt;
  if (receipt.started < run.started || receipt.issued < receipt.started || receipt.issued > now ||
      receipt.issued >= run.expires || !isGeminiRunTool(receipt.tool)) return undefined;
  return receipt;
}
