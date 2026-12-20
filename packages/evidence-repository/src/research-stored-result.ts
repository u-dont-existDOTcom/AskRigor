import { sha256 } from "./hash.js";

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

type ContinuationMarker = { omitted: "continuation_token"; sha256: string };

/** Fingerprint the issued bytes before sign-in scrubbing can alter them. The caller scrubs the other fields. */
export function storedResearchArguments(tool: string, args: unknown, scrub = (value: unknown): unknown => value): unknown {
  const input = fields(args);
  if (!continuationTools.has(tool) || typeof input.continuation_token !== "string") return scrub(args);
  const { continuation_token, ...rest } = input;
  return { ...fields(scrub(rest)), continuation_token: { omitted: "continuation_token", sha256: sha256(continuation_token) } };
}

export function continuationMarker(tool: string, args: unknown): ContinuationMarker | undefined {
  if (!continuationTools.has(tool)) return;
  const marker = fields(fields(args).continuation_token);
  if (marker.omitted === "continuation_token" && typeof marker.sha256 === "string" && /^[a-f0-9]{64}$/u.test(marker.sha256)) {
    return { omitted: "continuation_token", sha256: marker.sha256 };
  }
}

/** Historical diagnostic prefixes may end inside a token. Parse complete top-level members before projecting
 * them. An unfinished member can be copied only after identifying its key as a different argument. */
export function storedArgumentFragment(tool: string, fragment: string): { text: string; marker?: ContinuationMarker } {
  if (!continuationTools.has(tool)) return { text: fragment };
  if (!fragment.startsWith("{")) return { text: "" };
  let start = 1, colon = -1, depth = 1, quoted = false;
  for (let i = 1; i < fragment.length; i++) {
    const ch = fragment[i];
    if (quoted) {
      if (ch === "\\") i++;
      else if (ch === '"') quoted = false;
    } else if (ch === '"') quoted = true;
    else if (ch === "{" || ch === "[") depth++;
    else if (ch === "}" || ch === "]") depth--;
    else if (depth === 1 && ch === ",") { start = i + 1; colon = -1; }
    else if (depth === 1 && ch === ":") colon = i;
  }
  try {
    let complete: unknown;
    let suffix = "";
    if (depth === 0) complete = JSON.parse(fragment);
    else {
      // The last value may be complete even when the closing object brace is missing.
      try { complete = JSON.parse(fragment + "}"); } catch {
        complete = start === 1 ? {} : JSON.parse(fragment.slice(0, start - 1) + "}");
        if (colon >= start && JSON.parse(fragment.slice(start, colon)) !== "continuation_token") suffix = fragment.slice(start);
      }
    }
    const args = storedResearchArguments(tool, complete);
    const safe = JSON.stringify(args);
    const marker = continuationMarker(tool, args);
    return { text: suffix ? safe.slice(0, -1) + (safe === "{}" ? "" : ",") + suffix : safe,
      ...(marker ? { marker } : {}) };
  } catch {
    return { text: "" };
  }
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

export function storedResearchResult(tool: string, result: unknown, errorCode?: string): unknown {
  // The live reader needs page pixels. Neither persisted copy needs a reproduction.
  if (tool === "validate_study_method_audit") {
    const { content } = fields(result);
    if (Array.isArray(content) && content.some(block => fields(block).type === "image")) {
      return { ...fields(result), content: content.map(block => fields(block).type === "image"
        ? { type: "text", text: "[Study figure image omitted from storage]" } : block) };
    }
  }
  return isYoutubeResearchTool(tool) ? omittedYoutubeResult(result, errorCode) : result;
}
