/**
 * Owner answer 456 1a (2 Dec 2026): Gemini's catalog has no later_inputs (it takes run instead), so a later input Gemini
 * needs is published in its catalog as the tool's own input, with the slim final check on (gemini-tool-catalog.ts); the
 * runtime reads a later input at the top level too (later-inputs.ts). Its results then name it
 * (GEMINI_OWN_YOUTUBE_SEARCH in register-tools.ts), and nowhere else. Adding one changes Gemini's tool list: the owner
 * refreshes AskRigor in Gemini once, so each addition ships only on the owner's yes.
 */
export const GEMINI_PUBLISHED_LATER_INPUTS: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {};

/** Whether Gemini's catalog shows a later input of a tool, so its results may name it. */
export function geminiPublishes(tool: string, input: string, finalCheck: boolean): boolean {
  return finalCheck && Object.hasOwn(GEMINI_PUBLISHED_LATER_INPUTS[tool] ?? {}, input);
}
