/**
 * ARL-0137. Registration precedes every research receipt, including a source reading.
 * A search-first planner cannot inspect an attachment or watch a supplied video. Keep
 * the neutral registration and let the caller who can inspect it do the screen.
 * The receipt carries the prerequisite. Meaning and relevance are the caller's
 * judgments. No source text, query or URL is added to it.
 */
export const SOURCE_FIRST_START = ["supplied", "ambiguous_term", "incidental"] as const;
export const SOURCE_FIRST_RESULT = ["inspected", "inaccessible_disclosed", "ambiguity_disclosed", "clarified"] as const;
export type SourceFirst = typeof SOURCE_FIRST_START[number] | typeof SOURCE_FIRST_RESULT[number];
export type Prerequisite = "supplied" | "ambiguous_term";

export function prerequisite(declared: SourceFirst | undefined, asked: string | undefined, target: string,
  namedVideo: boolean): Prerequisite | undefined {
  if (declared === "incidental") return undefined;
  // A link is only a structural fallback for clients that omitted the declaration.
  // Never infer subject, language, speaker, stance or the meaning of a term from a URL.
  if (declared === "supplied" || namedVideo ||
    [asked, target].some(text => text?.match(/https?:\/\/[^\s<>"']+/giu)?.some(link => URL.canParse(link)))) {
    return "supplied";
  }
  return declared === "ambiguous_term" ? declared : undefined;
}

