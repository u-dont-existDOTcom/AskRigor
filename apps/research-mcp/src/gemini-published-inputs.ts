/**
 * Owner answer 456 1a (2 Dec 2026): Gemini's catalog has no later_inputs (it takes run instead), so a later input Gemini
 * needs is published in its catalog as the tool's own input, with the slim final check on (gemini-tool-catalog.ts); the
 * runtime reads a later input at the top level too (later-inputs.ts). Its results then name it
 * (GEMINI_OWN_YOUTUBE_SEARCH in register-tools.ts), and nowhere else. Adding one changes Gemini's tool list: the owner
 * refreshes AskRigor in Gemini once.
 */
const text = { type: "string" };
const list = (properties: Record<string, unknown>, required: string[]) =>
  ({ type: "array", items: { type: "object", properties, required } });

/**
 * Owner answer 499a (11 Dec 2026): the AI's own note for the research record (research-record-note.ts, which reads a
 * top-level research_note and keeps it out of the tool) is published on these six literature tools only, where the AI
 * draws conclusions and picks its next step: the two literature searches, reading a paper in full and continuing it, and
 * the study and review audits. Gemini's catalog budget was raised to 24,700 bytes for them. It has no description, for
 * room.
 */
export const GEMINI_NOTE_TOOLS = [
  "search_pubmed", "search_europe_pmc", "acquire_open_full_text", "continue_open_full_text",
  "validate_study_method_audit", "validate_review_method_audit",
] as const;

export const GEMINI_PUBLISHED_LATER_INPUTS: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  audit_youtube_video_community: { comment_search_words: { type: "array", items: text } },
  search_youtube: {
    // The catalog was at its byte floor (24,500 bytes at the minimum description length) when this was added, so it has
    // no description and only the fields AskRigor needs: the search results' own text says what to send.
    candidate_list: {
      type: "object",
      properties: {
        candidates: list({ video_id: text, title: text }, ["video_id", "title"]),
        title_only_candidates: list({ title: text, channel: text }, ["title"]),
        // The searches as plain strings: Codex's review asked for the required fields, and strings make the room.
        discovery_queries: { type: "array", items: text },
      },
    },
  },
  ...Object.fromEntries(GEMINI_NOTE_TOOLS.map((tool) => [tool, { research_note: text }])),
};

/** Whether Gemini's catalog shows a later input of a tool, so its results may name it. */
export function geminiPublishes(tool: string, input: string, finalCheck: boolean): boolean {
  return finalCheck && Object.hasOwn(GEMINI_PUBLISHED_LATER_INPUTS[tool] ?? {}, input);
}
