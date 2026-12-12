// Shared by live capture, the diagnostic log and historical imports. Action names are included
// even though the current HTTP Action router has no account record or full-log writer.
const youtubeResearchTools: ReadonlySet<string> = new Set([
  "search_youtube",
  "get_youtube_video",
  "get_youtube_comments",
  "search_youtube_comments",
  "survey_youtube_community",
  "audit_youtube_community",
  "audit_youtube_video_community",
  "extract_youtube_video_claims",
  "scout_gemini_youtube_candidates",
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
  return isYoutubeResearchTool(tool) ? omittedYoutubeResult(result, errorCode) : result;
}
