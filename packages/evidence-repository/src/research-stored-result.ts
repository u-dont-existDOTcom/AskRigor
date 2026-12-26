import type { ResearchInputFingerprint } from "./research-input-fingerprint.js";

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

type LegacyContinuationMarker = { omitted: "continuation_token"; sha256: string };
type InputMarker = { fingerprint: string } | { omitted: "youtube_input"; kind: string; reason: string };
type ContinuationMarker = LegacyContinuationMarker | InputMarker;

const inputKinds = {
  video_id: "video_id", source_video_id: "video_id", video_ids: "video_id", material_video_ids: "video_id", videos_reviewed: "video_id",
  channel_id: "channel_id", video_id_or_url: "video_id_or_url", video: "video_id_or_url",
  suggested_seed_video_ids: "video_id", named_videos: "video_address", canonical_url: "video_address", duplicate_of_video_id: "video_id", claim_id: "video_claim_id",
  cursor: "page_marker", next_cursor: "page_marker", page_token: "page_marker", continuation_token: "continuation_token",
} as const;

// Argument paths, not matches against arbitrary strings. A star is an array member.
export const youtubeArgumentPaths: Readonly<Record<string, readonly string[]>> = Object.freeze({
  search_youtube: ["cursor", "later_inputs.channel_id", "candidate_list.candidates.*.video_id", "candidate_list.candidate_rows.*.0", "candidate_list.candidate_rows.*.1",
    "later_inputs.candidate_list.candidates.*.video_id", "later_inputs.candidate_list.candidate_rows.*.0", "later_inputs.candidate_list.candidate_rows.*.1"],
  get_youtube_video: ["video_id_or_url"],
  get_youtube_comments: ["video_id_or_url", "cursor"],
  search_youtube_comments: ["video_id_or_url", "cursor"],
  survey_youtube_community: ["searches.*.cursor"],
  audit_youtube_community: [],
  audit_youtube_video_community: ["video_id_or_url", "continuation_token"],
  scout_gemini_youtube_candidates: ["continuation_token"],
  extract_youtube_video_claims: ["video", "continuation_token"],
  get_youtube_transcript: ["video_id", "video_id_or_url", "continuation_token", "cursor"],
  validate_gemini_youtube_candidate_handoff: ["packet.candidate_rows.*.0", "packet.candidate_rows.*.1", "packet.suggested_seed_video_ids.*"],
  finalize_research: ["material_video_ids.*", "community_findings.product_corpora.*.video_ids.*", "community_findings.videos_reviewed.*",
    "named_target.video_id", "unwatched_videos.*.video_id", "later_inputs.findings_card.findings.*.named_videos.*",
    "later_inputs.claim_coverage.*.claim_id"],
  save_research_findings: ["findings_card.findings.*.named_videos.*"],
  assess_treatment_landscape_coverage: ["selected_videos.*.video_id", "screened_videos.*.video_id", "screened_videos.*.duplicate_of_video_id",
    "not_material_videos.*.video_ids.*"],
});
const receiptFields = new Set(["receipts", "research_receipt", "gemini_receipt", "source_first_receipt", "finalization_receipt",
  "lookup_receipt", "read_receipt", "receipt", "full_text_receipt", "plain_answer_receipt"]);

function inputMarker(value: unknown): value is InputMarker {
  const item = fields(value);
  return (Object.keys(item).length === 1 && typeof item.fingerprint === "string" &&
    /^[a-z_]+:v1:[a-f0-9]{64}$/u.test(item.fingerprint)) ||
    (Object.keys(item).length === 3 && item.omitted === "youtube_input" &&
      typeof item.kind === "string" && /^[a-z_]+$/u.test(item.kind) && ["incomplete_or_invalid", "fingerprint_key_unavailable"].includes(String(item.reason)));
}

function isYoutubeAddress(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") &&
      (url.hostname === "youtu.be" || url.hostname === "youtube.com" || url.hostname.endsWith(".youtube.com"));
  } catch { return false; }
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

/** The token's envelope classifies its kind for storage only; it does not authenticate a receipt. */
function receipt(value: unknown, fingerprint?: ResearchInputFingerprint): unknown {
  if (inputMarker(value)) return value;
  if (Array.isArray(value)) {
    const mapped = value.map(item => receipt(item, fingerprint));
    return mapped.some((item, i) => item !== value[i]) ? mapped : value;
  }
  if (typeof value !== "string") return value;
  if (value.startsWith("rr1~youtube_") || value.startsWith("rr1~treatment_coverage~")) {
    if (!/^rr1~[a-z_]+~[^~\s]*~[0-9]{1,12}~[A-Za-z0-9_-]{22}$/u.test(value))
      return mark("youtube_receipt", null, fingerprint);
    return mark("youtube_receipt", value, fingerprint);
  }
  if (value.startsWith("ar-ge1.")) {
    const parts = value.split(".");
    try {
      if (parts.length !== 3 || parts[1]!.length > 40000 || !/^[A-Za-z0-9_-]+$/u.test(parts[1]!)) throw new Error();
      const body = Buffer.from(parts[1]!, "base64url");
      const payload = fields(JSON.parse(body.toString("utf8")));
      if (typeof payload.tool !== "string" || body.toString("base64url") !== parts[1] || !/^[A-Za-z0-9_-]{43}$/u.test(parts.at(-1)!)) throw new Error();
      return isYoutubeResearchTool(payload.tool) ? mark("youtube_receipt", value, fingerprint) : value;
    } catch { return mark("youtube_receipt", null, fingerprint); }
  }
  return value;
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

function projectArguments(tool: string, args: unknown, fingerprint?: ResearchInputFingerprint): unknown {
  const base = youtubeArgumentPaths[tool] ?? [];
  const paths = [...base, ...base.filter(p => p.startsWith("later_inputs.")).map(p => p.slice("later_inputs.".length))];
  function visit(value: unknown, path: string[]): unknown {
    const name = path.at(-1);
    const slot = path.join(".");
    if (paths.includes(slot)) {
      const key = path.filter(p => p !== "*").at(-1)!;
      const kind = key === "0" ? "video_id" : key === "1" ? "video_address" : inputKinds[key as keyof typeof inputKinds];
      return mark(kind, value, fingerprint);
    }
    if (name && receiptFields.has(name)) { const projected = receipt(value, fingerprint); if (projected !== value || typeof value !== "object") return projected; }
    if (tool === "manage_research_access" && (slot === "source_first_id" || slot === "later_inputs.source_first_id") && isYoutubeAddress(value))
      return mark("video_address", value, fingerprint);
    if ((name === "later_inputs" || name === "candidate_list" || (tool === "validate_gemini_youtube_candidate_handoff" && name === "packet")) && typeof value === "string") {
      try { const parsed = JSON.parse(value); const safe = visit(parsed, path); return safe === parsed ? value : JSON.stringify(safe); }
      catch { return mark(name, null, fingerprint); }
    }
    if (inputMarker(value)) return value;
    if (paths.some(p => p.startsWith(slot + ".")) && path.length) {
      const requiresArray = paths.some(p => p.startsWith(slot + ".*")) || path.at(-2) === "candidate_rows";
      if (requiresArray ? !Array.isArray(value) : value === null || typeof value !== "object" || Array.isArray(value)) {
        return mark("structured_input", null, fingerprint);
      }
    }
    return changedObject(value, (key, child) => visit(child, [...path, Array.isArray(value) && !path.includes("candidate_rows") ? "*" :
      Array.isArray(value) && path.at(-1) === "candidate_rows" ? "*" : key]));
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

export function storedResearchResult(tool: string, result: unknown, errorCode?: string, fingerprint?: ResearchInputFingerprint): unknown {
  if (isYoutubeResearchTool(tool)) return omittedYoutubeResult(result, errorCode);
  function visit(value: unknown): unknown {
    return changedObject(value, (key, child) => {
      if (receiptFields.has(key)) { const projected = receipt(child, fingerprint); return projected === child && typeof child === "object" ? visit(child) : projected; }
      if (["arguments", "input", "request"].includes(key)) return projectArguments(tool, child, fingerprint);
      if ((["video_id", "channel_id", "video_id_or_url", "duplicate_of_video_id", "source_video_id"].includes(key) ||
          (key === "claim_id" && tool === "finalize_research"))) return mark(inputKinds[key as keyof typeof inputKinds], child, fingerprint);
      if (["video_ids", "material_video_ids", "videos_reviewed", "candidate_video_ids", "source_candidate_video_ids",
        "validated_candidate_video_ids", "terminally_rejected_video_ids", "unresolved_candidate_video_ids", "selected_video_ids"].includes(key) && Array.isArray(child)) {
        return changedObject(child, (_key, id) => mark("video_id", id, fingerprint));
      }
      if (key === "named_videos" && Array.isArray(child)) return changedObject(child, (_key, address) => mark("video_address", address, fingerprint));
      if (["canonical_url", "source_first_id"].includes(key) && isYoutubeAddress(child))
        return mark("video_address", child, fingerprint);
      return visit(child);
    });
  }
  const projected = visit(result);
  const original = fields(result), safe = fields(projected);
  if (!Array.isArray(safe.content)) return projected;
  const content = changedObject(safe.content, (_key, block) => {
    const item = fields(block);
    if (item.type !== "text" || typeof item.text !== "string") return block;
    if (original.structuredContent !== undefined && item.text === JSON.stringify(original.structuredContent) &&
        safe.structuredContent !== original.structuredContent) return { ...item, text: JSON.stringify(safe.structuredContent) };
    const match = /^research_receipt: (rr1~[^\s]+|ar-ge1\.[^\s]+)$/u.exec(item.text);
    if (match) {
      const stored = receipt(match[1], fingerprint);
      if (stored !== match[1]) return { ...item, text: "research_receipt: " + JSON.stringify(stored) };
    }
    return block;
  });
  return content === safe.content ? projected : { ...safe, content };
}
