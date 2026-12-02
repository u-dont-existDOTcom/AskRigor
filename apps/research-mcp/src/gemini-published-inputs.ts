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
export const GEMINI_PUBLISHED_LATER_INPUTS: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  search_youtube: {
    // The catalog is at its byte floor (24,500 bytes at the minimum description length), so it has no description and
    // only the fields AskRigor needs: the search results' own text says what to send.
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
};

/** Whether Gemini's catalog shows a later input of a tool, so its results may name it. */
export function geminiPublishes(tool: string, input: string, finalCheck: boolean): boolean {
  return finalCheck && Object.hasOwn(GEMINI_PUBLISHED_LATER_INPUTS[tool] ?? {}, input);
}
