import type { ResearchInputFingerprint } from "./research-input-fingerprint.js";
import { researchStorageInventory, retiredResearchStorageInventory, receiptStorageDecisions, storageDecisionEntries, recordingAuthoredFields, candidateRowAuthoredPositions, type StorageDecision } from "./research-storage-inventory.js";
import { isYoutubeAddress, wholeReceipt, protectedReceiptKind, wholeProtectedKind } from "./research-storage-whole-value.js";
import { isYouTubeVideoId } from "./research-source-identifier.js";

// These schemas declare a top-level continuation_token string. The transport matrix checks the published fields.
const continuationTools: ReadonlySet<string> = new Set([
  "audit_youtube_video_community", "extract_youtube_video_claims", "scout_gemini_youtube_candidates",
]);

// Shared by live capture, the diagnostic log and historical imports. Action names are included
// even though the current HTTP Action router has no account record or full-log writer.
const youtubeResearchTools: ReadonlySet<string> = new Set([
  "search_youtube",
  "get_youtube_video",
  "get_youtube_comments",
  "search_youtube_comments",
  "survey_youtube_community",
  "audit_youtube_community",
  ...continuationTools,
  "get_youtube_transcript",
  "validate_gemini_youtube_candidate_handoff",
  "continue_research_session",
  "finalize_research_report",
]);

export function isYoutubeResearchTool(tool: string): boolean {
  return youtubeResearchTools.has(tool);
}

type OmittedYoutubeResult = { omitted: "youtube_result"; error_code?: string };

function validCode(code: unknown): code is string {
  return typeof code === "string" && /^(?:[a-z_][a-z0-9_]{0,63}|-[0-9]{1,10})$/u.test(code);
}

export function isOmittedYoutubeResult(value: unknown): value is OmittedYoutubeResult {
  return typeof value === "object" && value !== null && "omitted" in value && value.omitted === "youtube_result" &&
    Object.keys(value).every((key) => key === "omitted" || key === "error_code") &&
    (!("error_code" in value) || validCode(value.error_code));
}

function fields(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

/** The account tool's runtime action vocabulary. Keep its schema and privacy
 * projection on the same list, including the separately gated request actions. */
export const RESEARCH_ACCESS_ACTIONS = [
    "inspect",
    "accept_free_contributor",
    "activate_paid_private",
    "revoke",
    "register_plain_answer",
    "set_plain_answer_note",
    "set_detailed_lesson_reports",
    "set_findings_save",
    // Owner answer 200a: runtime-only actions, named by the final check's share_offer (owner answer 189a).
    "share_answer",
    "delete_shared_answer",
    // Owner answer 229a: a person's report of what worked for them, to the Atlas, and its take-down (runtime only).
    "share_report",
    "take_down_report",
    // Owner answer 279a (9 Nov 2026): the account's research style, and the menu of next tasks (runtime only).
    "set_research_steering",
    "prepare_answer_preferences",
    "confirm_answer_preferences",
    "plan_research",
    "list_calls",
    // The owner, 14 Nov 2026 (runtime only): one of the owner's pointers, by the id a registration's result lists.
    "owner_pointer",
    // Owner answer 386b (21 Nov 2026; runtime only): end every Gemini link of this account, from any connected app.
    "disconnect_gemini",
    // Owner answer 395b (21 Nov 2026, runtime only): a test round's pause of a dev account's planning call.
    "pause_research_planner",
    // Owner answers 413a and 412a (24 Nov 2026, runtime only), and the full-protocol line (28 Nov 2026): a dev account's
    // test window for the research switches.
    "set_research_trial",
    "inspect_own_dossier",
    "publish_own_dossier",
] as const;
export const RESEARCH_REQUEST_ACCESS_ACTIONS = ["submit_research_request", "withdraw_research_request"] as const;
const researchAccessActions: ReadonlySet<string> = new Set([...RESEARCH_ACCESS_ACTIONS, ...RESEARCH_REQUEST_ACCESS_ACTIONS]);

function hasShareField(value: unknown): boolean {
  return Object.hasOwn(fields(value), "sharedAnswer") || Object.hasOwn(fields(value), "shareCode");
}

/** A raw JSON prefix can end INSIDE a declared field before its value is
 * recoverable. Recognize only member names of the argument object or its
 * later_inputs object, not those words in an ordinary quoted string. */
export function hasShareFieldPrefix(fragment: string): boolean {
  if (!fragment.trimStart().startsWith("{")) return false;
  let depth = 0, laterDepth = 0, laterPending = false;
  for (let i = 0; i < fragment.length; i++) {
    const ch = fragment[i];
    if (ch === '"') {
      const start = i++;
      while (i < fragment.length && fragment[i] !== '"') {
        if (fragment[i] === "\\") i++;
        i++;
      }
      if (i >= fragment.length) return false;
      let j = i + 1;
      while (/\s/u.test(fragment[j] ?? "")) j++;
      if (fragment[j] === ":" && (depth === 1 || depth === laterDepth)) {
        let key: unknown;
        try { key = JSON.parse(fragment.slice(start, i + 1)); } catch { return false; }
        if (key === "sharedAnswer" || key === "shareCode") return true;
        if (depth === 1) laterPending = key === "later_inputs";
      } else if (laterPending) {
        // Serialized later_inputs is not accepted by the schema, but may be supplied.
        try {
          const decoded: unknown = JSON.parse(fragment.slice(start, i + 1));
          if (typeof decoded === "string" && hasShareFieldPrefix(decoded)) return true;
        } catch { /* Not a complete JSON string. */ }
        laterPending = false;
      }
    } else if (ch === "{" || ch === "[") {
      depth++;
      if (laterPending) {
        if (ch === "{") laterDepth = depth;
        laterPending = false;
      }
    } else if (ch === "}" || ch === "]") {
      if (depth === laterDepth) laterDepth = 0;
      depth--;
      if (depth <= 0) return false;
    } else if (ch === ",") laterPending = false;
  }
  return false;
}

function hasShareArguments(value: unknown): boolean {
  const args = fields(value);
  return hasShareField(args) || hasShareField(args.later_inputs) ||
    (typeof args.later_inputs === "string" && hasShareFieldPrefix(args.later_inputs));
}

/** W374: a share/deletion is a separate vault operation; neither optional account
 * record keeps its copy, code, echoes or errors. This is a NEW-WRITE projection,
 * not part of the general stored readers, backfill or historical cleanup. */
export function sharedAnswerRecordEvent(tool: string, args: unknown, result: unknown, outcome?: string, fragment?: string) {
  if (tool !== "manage_research_access") return;
  const rawAction = fields(args).action;
  if (rawAction !== "share_answer" && rawAction !== "delete_shared_answer" && !hasShareArguments(args) &&
      !(fragment !== undefined && hasShareFieldPrefix(fragment))) return;
  const action = typeof rawAction === "string" && researchAccessActions.has(rawAction) ? rawAction : "unrecognized";
  const reply = fields(result);
  const body = fields(reply.structuredContent ?? result);
  const confirmed = (outcome === undefined || outcome === "answered") && reply.isError !== true && body.ok === true;
  // Accept the event marker on the second write boundary too: projection is idempotent.
  const saved = confirmed && action === "share_answer" &&
    (body.sharedAnswerSaved === true || typeof fields(body.sharedAnswer).code === "string");
  const deleted = confirmed && action === "delete_shared_answer" && typeof body.sharedAnswerDeleted === "boolean"
    ? body.sharedAnswerDeleted : undefined;
  return {
    arguments: { action },
    result: saved ? { structuredContent: { ok: true, sharedAnswerSaved: true } } :
      deleted !== undefined ? { structuredContent: { ok: true, sharedAnswerDeleted: deleted } } : null,
  };
}

type LegacyContinuationMarker = { omitted: "continuation_token"; sha256: string };
type InputMarker = { fingerprint: string } | { omitted: "youtube_input"; kind: string; reason: string };
type ContinuationMarker = LegacyContinuationMarker | InputMarker;

const receiptFields = new Set(["receipts", "research_receipt", "gemini_receipt", "source_first_receipt", "finalization_receipt",
  "lookup_receipt", "read_receipt", "receipt", "full_text_receipt", "plain_answer_receipt"]);

// The typed inventory drives the live projector. Action-only names have no account
// writer today; retain the historical explicit input decisions for their imports.
const actionInputDecisions: Readonly<Record<string, Readonly<Record<string, StorageDecision>>>> = {
  get_youtube_transcript: { video_id: "video_id", video_id_or_url: "video_id_or_url", continuation_token: "continuation_token", cursor: "page_marker" },
  validate_gemini_youtube_candidate_handoff: { "packet.candidate_rows.*.*": "candidate_row", "packet.suggested_seed_video_ids.*": "video_id", packet: "structured_json" },
};
type Direction = "input" | "output";
const fieldDecisions = new Map<string, Map<string, StorageDecision>>();
for (const [tool, directions] of Object.entries(researchStorageInventory)) {
  for (const direction of ["input", "output"] as const) {
    fieldDecisions.set(tool + ":" + direction, new Map(storageDecisionEntries(directions[direction])));
  }
}
// Retired fields are classified for storage only, never for runtime acceptance.
for (const [tool, directions] of Object.entries(retiredResearchStorageInventory)) {
  for (const direction of ["input", "output"] as const) {
    const fields = fieldDecisions.get(tool + ":" + direction)!;
    for (const [path, decision] of storageDecisionEntries(directions[direction])) fields.set(path, decision);
  }
}
for (const [tool, decisions] of Object.entries(actionInputDecisions)) fieldDecisions.set(tool + ":input", new Map(Object.entries(decisions)));
const fieldIndexes = new Map([...fieldDecisions].map(([key, paths]) => [key, pathIndex(paths)]));

const isProtected = (decision: StorageDecision) => decision !== "keep" && decision !== "authored" && decision !== "omit_result" && decision !== "structured_json" && decision !== "server_text";
const protectedContainers = new Map([...fieldDecisions].map(([tool, paths]) => [tool, pathIndex(
  [...paths].filter(([, decision]) => isProtected(decision)).flatMap(([path]) => {
    const parts = path.split(".");
    return parts.slice(1).map((_, index) => [parts.slice(0, index + 1).join("."), true] as const);
  }),
)]));

export const youtubeArgumentPaths: Readonly<Record<string, readonly string[]>> = Object.fromEntries(
  [...fieldDecisions].filter(([key]) => key.endsWith(":input")).map(([key, paths]) => [
    key.slice(0, -6), [...paths].filter(([, decision]) => isProtected(decision)).map(([path]) => path),
  ]));

// Historical result echoes (including pre-declaration results) use the same typed
// kind decisions, not arbitrary string detection. Ordinary study identifiers stay.
const legacyResultFields: Readonly<Record<string, StorageDecision>> = {
  video_id: "video_id", source_video_id: "video_id", duplicate_of_video_id: "video_id", video_id_or_url: "video_id_or_url",
  channel_id: "channel_id", video_ids: "video_id", material_video_ids: "video_id", videos_reviewed: "video_id",
  audited_videos: "video_id", material_videos: "video_id", unwatched_videos: "video_id",
  candidate_video_ids: "video_id", source_candidate_video_ids: "video_id", validated_candidate_video_ids: "video_id",
  terminally_rejected_video_ids: "video_id", unresolved_candidate_video_ids: "video_id", selected_video_ids: "video_id",
  named_videos: "video_address", canonical_url: "maybe_address", source_first_id: "mixed_source",
};

export const protectedStorageKeys: ReadonlySet<string> = new Set([
  ...receiptFields, ...Object.keys(legacyResultFields),
  ...[...fieldDecisions.values()].flatMap(paths => [...paths].filter(([, decision]) => isProtected(decision))
    .map(([path]) => path.split(".").filter(part => part !== "*" && part !== "{key}").at(-1)!)),
]);
export const protectedReceiptPrefixes = [
  ...Object.entries(receiptStorageDecisions).filter(([, decision]) => decision === "fingerprint").map(([kind]) => "rr1~" + kind + "~"),
  "rr1~youtube_", "ar-ge1.",
];

function inputMarker(value: unknown): value is InputMarker {
  const item = fields(value);
  return (Object.keys(item).length === 1 && typeof item.fingerprint === "string" &&
    /^[a-z_]+:v1:[a-f0-9]{64}$/u.test(item.fingerprint)) ||
    (Object.keys(item).length === 3 && item.omitted === "youtube_input" &&
      typeof item.kind === "string" && /^[a-z_]+$/u.test(item.kind) && ["incomplete_or_invalid", "fingerprint_key_unavailable"].includes(String(item.reason)));
}


function mark(kind: string, value: unknown, fingerprint?: ResearchInputFingerprint): unknown {
  if (inputMarker(value)) return value;
  if (kind === "continuation_token" && fields(value).omitted === "continuation_token" &&
      typeof fields(value).sha256 === "string" && /^[a-f0-9]{64}$/u.test(String(fields(value).sha256)) &&
      Object.keys(fields(value)).length === 2) return value;
  if (kind === "video_id_or_url") kind = typeof value === "string" && /^[A-Za-z0-9_-]{11}$/u.test(value) ? "video_id" : "video_address";
  if (typeof value !== "string" || !value.length ||
      (kind === "video_id" && !/^[A-Za-z0-9_-]{11}$/u.test(value)) ||
      (kind === "channel_id" && !/^UC[A-Za-z0-9_-]{22}$/u.test(value)) ||
      (kind === "video_address" && !isYoutubeAddress(value)) ||
      (kind === "video_claim_id" && !/^[A-Za-z0-9_-]{11}(?::other)?#[1-9][0-9]{0,3}$/u.test(value))) {
    return { omitted: "youtube_input", kind, reason: "incomplete_or_invalid" };
  }
  return fingerprint ? { fingerprint: fingerprint(kind, value) } : { omitted: "youtube_input", kind, reason: "fingerprint_key_unavailable" };
}

type ProtectedValue = (raw: string, safe: unknown, kind: string) => void;
function noteMark(kind: string, value: unknown, fingerprint?: ResearchInputFingerprint, note?: ProtectedValue): unknown {
  const safe = mark(kind, value, fingerprint);
  if (typeof value === "string" && safe !== value) note?.(value, safe, kind);
  return safe;
}
function mixedSource(value: unknown, fingerprint?: ResearchInputFingerprint, note?: ProtectedValue): unknown {
  if (typeof value !== "string") return value;
  if (isYouTubeVideoId(value)) return noteMark("video_id", value, fingerprint, note);
  if (isYoutubeAddress(value)) return noteMark("video_address", value, fingerprint, note);
  if (value.startsWith("video:") && isYouTubeVideoId(value.slice(6))) {
    const safe = noteMark("video_id", value.slice(6), fingerprint, note);
    note?.(value, safe, "video_id");
    return safe;
  }
  return value;
}

/** Extract exact typed identifiers from the receipt's own claim encoding, never from prose or by token authentication. */
function receiptMembers(kind: string, payload: string, fingerprint: ResearchInputFingerprint | undefined, note: ProtectedValue | undefined): void {
  if (!note) return;
  for (const entry of payload.split(",")) {
    const at = entry.indexOf("=");
    if (at < 0) continue;
    const key = entry.slice(0, at), encoded = entry.slice(at + 1);
    const items = encoded.split("+").filter(Boolean);
    for (const encodedItem of items) {
      let value: string;
      try { value = decodeURIComponent(encodedItem); } catch { continue; }
      if (kind === "finalization" && key === "nv") {
        const id = /^\d+\.([A-Za-z0-9_-]{11})$/u.exec(value)?.[1];
        if (id) noteMark("video_id", id, fingerprint, note);
      } else if (kind === "plain_answer" && key === "source_first_id") {
        mixedSource(value, fingerprint, note);
      } else if (["video", "videos", "read", "screened", "unres", "rej", "alt", "exact", "variant_unresolved", "mixed_variants"].includes(key) && /^[A-Za-z0-9_-]{11}$/u.test(value)) {
        noteMark("video_id", value, fingerprint, note);
      } else if (key === "ch" && /^UC[A-Za-z0-9_-]{22}$/u.test(value)) {
        noteMark("channel_id", value, fingerprint, note);
      } else if (["pg", "nx"].includes(key)) {
        const page = /^[a-f0-9]{12}\.(.+)$/u.exec(value)?.[1];
        if (page && page !== "!") noteMark("page_marker", page, fingerprint, note);
      }
    }
  }
}

/** The token's envelope classifies its kind for storage only; it does not authenticate a receipt.
 * Historical typed slots also omit malformed protected prefixes. The whole-value net
 * calls this only for complete protected envelopes, including in authored fields. */
function receipt(value: unknown, fingerprint?: ResearchInputFingerprint, note?: ProtectedValue): unknown {
  if (inputMarker(value) || typeof value !== "string") return value;
  const parsed = wholeReceipt(value);
  if (!parsed) {
    if (value.startsWith("rr1~") && receiptStorageDecisions[value.split("~")[1] ?? ""] !== "keep" ||
        value.startsWith("ar-ge1.")) {
      const omitted = mark("youtube_receipt", null, fingerprint);
      note?.(value, omitted, "youtube_receipt");
      return omitted;
    }
    return value;
  }
  if (!protectedReceiptKind(parsed)) return value;
  if (parsed.format === "rr1") receiptMembers(parsed.kind, parsed.claims, fingerprint, note);
  else if (Array.isArray(parsed.payload.sources)) for (const source of parsed.payload.sources) {
    const ids = fields(source).ids;
    if (Array.isArray(ids)) for (const id of ids) {
      if (typeof id === "string" && id.startsWith("youtube:") && /^[A-Za-z0-9_-]{11}$/u.test(id.slice(8))) {
        const safe = noteMark("video_id", id.slice(8), fingerprint, note);
        note?.(id, safe, "video_id");
      }
    }
  }
  return noteMark("youtube_receipt", value, fingerprint, note);
}

function projectWhole(value: unknown, decision: StorageDecision | undefined, fingerprint?: ResearchInputFingerprint,
  note?: ProtectedValue): unknown {
  const kind = wholeProtectedKind(value, decision === "authored");
  return kind === "receipt" ? receipt(value, fingerprint, note) :
    kind === "video_address" ? noteMark(kind, value, fingerprint, note) : value;
}

function changedObject(value: unknown, map: (key: string, child: unknown) => unknown): unknown {
  if (Array.isArray(value)) {
    const next = value.map((child, i) => map(String(i), child));
    return next.some((child, i) => child !== value[i]) ? next : value;
  }
  if (!value || typeof value !== "object" || inputMarker(value)) return value;
  let changed = false;
  const next = Object.entries(value).map(([key, child]) => {
    const projected = map(key, child);
    changed ||= projected !== child;
    return [key, projected];
  });
  return changed ? Object.fromEntries(next) : value;
}

// Use actual array indexes for tuple positions and wildcard paths for ordinary arrays;
// map keys cannot impersonate a dotted schema path by including punctuation.
type StoragePath = (string | number)[];
type PathIndex<T> = { children: Map<string, PathIndex<T>>; value?: T };
function pathIndex<T>(entries: Iterable<readonly [string, T]>): PathIndex<T> {
  const root: PathIndex<T> = { children: new Map() };
  for (const [path, value] of entries) {
    let node = root;
    for (const part of path ? path.split(".") : []) {
      let child = node.children.get(part);
      if (!child) { child = { children: new Map() }; node.children.set(part, child); }
      node = child;
    }
    node.value = value;
  }
  return root;
}
function pathLookup<T>(index: PathIndex<T> | undefined, path: StoragePath, i = 0): T | undefined {
  if (!index) return;
  if (i === path.length) return index.value;
  const part = path[i]!;
  const options = typeof part === "number" ? [String(part), "*"] :
    /[.{}*]/u.test(part) ? ["{key}"] : [part, "{key}"];
  for (const option of options) {
    const match = pathLookup(index.children.get(option), path, i + 1);
    if (match !== undefined) return match;
  }
}

function inputDecision(tool: string, path: StoragePath): StorageDecision | undefined {
  const slot = path.join(".");
  // The metadata note has an explicit reason outside the tool schemas, only at
  // the two accepted top-level/envelope paths, not at arbitrary nested names.
  if (path.every(part => typeof part === "string" && !part.includes(".")) && recordingAuthoredFields[slot]?.trim()) {
    return "authored";
  }
  const declared = pathLookup(fieldIndexes.get(tool + ":input"), path);
  if (declared === "candidate_row" && typeof path.at(-1) === "number" &&
      candidateRowAuthoredPositions[path.at(-1) as number]?.trim()) return "authored";
  return declared;
}
function childPath(value: unknown, path: StoragePath, key: string): StoragePath {
  return [...path, Array.isArray(value) ? Number(key) : key];
}
function applyDecision(decision: StorageDecision, value: unknown, fingerprint?: ResearchInputFingerprint,
  note?: ProtectedValue, index?: number): unknown {
  if (decision === "receipt") return receipt(value, fingerprint, note);
  if (decision === "mixed_source") return mixedSource(value, fingerprint, note);
  if (decision === "maybe_address") return isYoutubeAddress(value) ? noteMark("video_address", value, fingerprint, note) : value;
  if (decision === "candidate_row") return index === 0 ? noteMark("video_id", value, fingerprint, note)
    : index === 1 ? noteMark("video_address", value, fingerprint, note) : value;
  if (!isProtected(decision)) return value;
  return noteMark(decision, value, fingerprint, note);
}
function projectArguments(tool: string, args: unknown, fingerprint?: ResearchInputFingerprint, note?: ProtectedValue,
  authored?: Set<string>): unknown {
  function visit(value: unknown, path: StoragePath, inherited?: StorageDecision): unknown {
    const name = path.at(-1);
    const decision = inputDecision(tool, path) ?? inherited ??
      (typeof name === "string" && receiptFields.has(name) ? "receipt" : undefined);
    const whole = projectWhole(value, decision, fingerprint, note);
    if (whole !== value) return whole;
    if (inputMarker(value)) return value;
    if (decision === "authored" && typeof value === "string") {
      authored?.add(value);
      return value;
    }
    if ((name === "later_inputs" || decision === "structured_json") && typeof value === "string") {
      try { const parsed = JSON.parse(value); const safe = visit(parsed, path); return safe === parsed ? value : JSON.stringify(safe); }
      catch { return mark(typeof name === "string" ? name : "structured_input", null, fingerprint); }
    }
    // Actual leaves still use their typed decisions for bare IDs, page markers,
    // incomplete tokens, etc. Visit array members even when a legacy parent was
    // classified as a receipt or mixed source, so the whole-value net cannot be bypassed.
    const container = value !== null && typeof value === "object";
    if (decision && isProtected(decision) && (!container ||
        !["receipt", "mixed_source", "maybe_address"].includes(decision) &&
        !(decision === "candidate_row" && typeof name === "number" && name > 1))) return applyDecision(decision, value, fingerprint, note,
      typeof name === "number" ? name : undefined);
    if (path.length && typeof value === "string" && pathLookup(protectedContainers.get(tool + ":input"), path)) {
      return mark("structured_input", null, fingerprint);
    }
    const inheritedChild = Array.isArray(value) && decision && isProtected(decision) ? decision : undefined;
    return changedObject(value, (key, child) => visit(child, childPath(value, path, key), inheritedChild));
  }
  return visit(args, []);
}

/** The raw call remains untouched; scrub only the storage copy, after fingerprinting the issued bytes. */
export function storedResearchArguments(tool: string, args: unknown, scrub = (value: unknown): unknown => value,
  fingerprint?: ResearchInputFingerprint): unknown {
  return scrub(projectArguments(tool, args, fingerprint));
}

export function hasStoredResearchInputMarker(value: unknown): boolean {
  if (inputMarker(value)) return true;
  return typeof value === "object" && value !== null && Object.values(value).some(hasStoredResearchInputMarker);
}

export function continuationMarker(tool: string, args: unknown): ContinuationMarker | undefined {
  if (!continuationTools.has(tool)) return;
  const value = fields(args).continuation_token;
  if (inputMarker(value)) return value;
  const marker = fields(value);
  if (marker.omitted === "continuation_token" && typeof marker.sha256 === "string" && /^[a-f0-9]{64}$/u.test(marker.sha256)) {
    return { omitted: "continuation_token", sha256: marker.sha256 };
  }
}

/** Retain complete top-level members only. Never copy or hash an unfinished value. */
export function storedArgumentFragment(tool: string, fragment: string, fingerprint?: ResearchInputFingerprint): { text: string; marker?: ContinuationMarker } {
  if (!fragment.startsWith("{")) return { text: "" };
  let start = 1, depth = 1, quoted = false;
  for (let i = 1; i < fragment.length; i++) {
    const ch = fragment[i];
    if (quoted) {
      if (ch === "\\") i++;
      else if (ch === '"') quoted = false;
    } else if (ch === '"') quoted = true;
    else if (ch === "{" || ch === "[") depth++;
    else if (ch === "}" || ch === "]") depth--;
    else if (depth === 1 && ch === ",") start = i + 1;
  }
  try {
    let complete: unknown;
    if (depth === 0) complete = JSON.parse(fragment);
    else {
      try {
        if (!/["}\]]\s*$/u.test(fragment)) throw new Error();
        complete = JSON.parse(fragment + "}");
      } catch {
        complete = start === 1 ? {} : JSON.parse(fragment.slice(0, start - 1) + "}");
      }
    }
    const args = storedResearchArguments(tool, complete, undefined, fingerprint);
    return { text: JSON.stringify(args), marker: continuationMarker(tool, args) };
  } catch { return { text: "" }; }
}

/** Direct appends and older imports may have the machine code only in the original reply. */
export function omittedYoutubeResult(result: unknown, errorCode?: string): OmittedYoutubeResult {
  const reply = fields(result);
  const body = fields(reply.structuredContent);
  const attached = isOmittedYoutubeResult(result) ? result.error_code : undefined;
  const code = errorCode ?? attached ?? fields(body.error).code ?? body.code ?? body.error_code ??
    fields(reply._meta)["askrigor/errorCode"] ?? (typeof reply.message === "string" ? reply.code : undefined);
  const normalized = typeof code === "string" || typeof code === "number" ? String(code).toLowerCase() : undefined;
  return validCode(normalized) ? { omitted: "youtube_result", error_code: normalized } : { omitted: "youtube_result" };
}

/** Exact string mapping for the server's own text. Keep authored input echoes verbatim.
 * Only the typed values or decoded receipt members above enter the replacement set. */
function replaceServerText(text: string, replacements: ReadonlyMap<string, string>, authored: ReadonlySet<string>): string {
  if (authored.has(text) || !replacements.size) return text;
  const quoted = [...authored].filter(value => [...replacements.keys()].some(raw => value.includes(raw)))
    .flatMap(value => [JSON.stringify(value), ...(value.length > 11 ? [value] : [])]);
  const protectedText = [...new Set(quoted)].sort((a, b) => b.length - a.length);
  const needles = [...replacements.keys()].sort((a, b) => b.length - a.length);
  // Single pass: never re-match text introduced by a fingerprint.
  let result = "", at = 0;
  while (at < text.length) {
    const preserve = protectedText.find(value => text.startsWith(value, at));
    if (preserve) { result += preserve; at += preserve.length; continue; }
    const match = needles.find(raw => text.startsWith(raw, at) &&
      (!/^[A-Za-z0-9_-]+$/u.test(raw) || (!/[A-Za-z0-9_-]/u.test(text[at - 1] ?? "") &&
      !/[A-Za-z0-9_-]/u.test(text[at + raw.length] ?? ""))));
    if (match) { result += replacements.get(match); at += match.length; }
    else result += text[at++];
  }
  return result;
}

const serverTextTools = new Set(["finalize_research", "assess_treatment_landscape_coverage", "manage_research_access", "save_research_findings"]);
const serverTextFields = new Set(["next_steps", "notes", "limits", "caveats", "must_report", "problems", "blockers",
  "selection_blockers", "depth_blockers", "boundary_blockers", "breadth_gaps", "input_problems", "planning_warnings",
  "redundancy_flags", "reason", "message", "step", "summary", "plain_answer_note", "note", "short_reason", "bug_report"]);

export function storedResearchResult(tool: string, result: unknown, errorCode?: string, fingerprint?: ResearchInputFingerprint,
  rawArguments?: unknown): unknown {
  // The live reader needs page pixels. Neither persisted copy needs a reproduction.
  if (tool === "validate_study_method_audit") {
    const { content } = fields(result);
    if (Array.isArray(content) && content.some(block => fields(block).type === "image")) {
      result = { ...fields(result), content: content.map(block => fields(block).type === "image"
        ? { type: "text", text: "[Study figure image omitted from storage]" } : block) };
    }
  }
  if (isYoutubeResearchTool(tool)) return omittedYoutubeResult(result, errorCode);
  const replacements = new Map<string, string>(), authored = new Set<string>();
  const note: ProtectedValue = (raw, safe) => {
    if (raw.length && inputMarker(safe)) replacements.set(raw, "fingerprint" in safe ? safe.fingerprint : "[YouTube input omitted]");
  };
  projectArguments(tool, rawArguments, fingerprint, note, authored);
  const paths = fieldIndexes.get(tool + ":output");
  function visit(value: unknown, path: StoragePath = [], inherited?: StorageDecision): unknown {
    const name = path.at(-1);
    // The envelope can echo an authored input word for word; this is not a
    // blanket exemption for arbitrary result text, and receipts still never stay.
    const exactEcho = path.length === 3 && path[0] === "content" && typeof path[1] === "number" &&
      name === "text" && typeof value === "string" && authored.has(value);
    const declared = pathLookup(paths, path);
    const legacy = typeof name === "string" ? (receiptFields.has(name) ? "receipt" : legacyResultFields[name] ??
      (name === "claim_id" && tool === "finalize_research" ? "video_claim_id" : undefined)) : undefined;
    const decision = declared ?? (exactEcho ? "authored" : inherited ?? legacy);
    const whole = projectWhole(value, decision, fingerprint, note);
    if (whole !== value || inputMarker(value)) return whole;
    const container = value !== null && typeof value === "object";
    if (decision === "authored" && typeof value === "string") {
      authored.add(value);
      return value;
    }
    if (decision && isProtected(decision) && (!container ||
        declared !== undefined && !["receipt", "mixed_source", "maybe_address"].includes(decision))) {
      return applyDecision(decision, value, fingerprint, note, typeof name === "number" ? name : undefined);
    }
    const inheritedChild = Array.isArray(value) && decision && isProtected(decision) ? decision : undefined;
    return changedObject(value, (key, child) => {
      const next = childPath(value, path, key);
      if (["arguments", "input", "request"].includes(key) && pathLookup(paths, next) === undefined) {
        return projectArguments(tool, child, fingerprint, note, authored);
      }
      return visit(child, next, inheritedChild);
    });
  }
  const original = fields(result);
  // MCP wraps the tool's declared output in structuredContent; direct/backfill payloads
  // can also carry that same schema at the root.
  const projectedBody = original.structuredContent === undefined ? undefined : visit(original.structuredContent);
  let projected = original.structuredContent === undefined ? visit(result) :
    changedObject(result, (key, child) => key === "structuredContent" ? projectedBody : visit(child, [key]));
  let safe = fields(projected);
  function rewriteText(value: unknown, path: StoragePath = []): unknown {
    const decision = pathLookup(paths, path);
    const field = path.filter(part => typeof part === "string").at(-1);
    if (typeof value === "string") return decision === "server_text" ||
      (decision === undefined && typeof field === "string" && serverTextFields.has(field)) ? replaceServerText(value, replacements, authored) : value;
    return changedObject(value, (key, child) => rewriteText(child, childPath(value, path, key)));
  }
  if (serverTextTools.has(tool) && replacements.size) {
    projected = original.structuredContent === undefined ? rewriteText(projected) :
      changedObject(projected, (key, child) => key === "structuredContent" ? rewriteText(child) : child);
    safe = fields(projected);
  }
  if (!Array.isArray(safe.content)) return projected;
  const content = changedObject(safe.content, (_key, block) => {
    const item = fields(block);
    if (item.type !== "text" || typeof item.text !== "string") return block;
    if (original.structuredContent !== undefined && item.text === JSON.stringify(original.structuredContent) &&
        safe.structuredContent !== original.structuredContent) return { ...item, text: JSON.stringify(safe.structuredContent) };
    const match = /^research_receipt: (rr1~[^\s]+|ar-ge1\.[^\s]+)$/u.exec(item.text);
    if (match) {
      const stored = receipt(match[1], fingerprint, note);
      if (stored !== match[1]) return { ...item, text: "research_receipt: " + JSON.stringify(stored) };
    }
    const text = serverTextTools.has(tool) ? replaceServerText(item.text, replacements, authored) : item.text;
    return text === item.text ? block : { ...item, text };
  });
  return content === safe.content ? projected : { ...safe, content };
}
