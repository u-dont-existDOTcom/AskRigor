import { AsyncLocalStorage } from "node:async_hooks";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { MCP_RESULT_MAX_BYTES } from "./config.js";
import { clientResultBytes, guidanceText } from "./tool-result.js";

/** W245: presentation alone, trial on development accounts only. */
export type AnswerLayout = "practical" | "usual";
export const ANSWER_LAYOUT_REQUEST = "With register_plain_answer give later_inputs.answer_layout: practical for a person's own or home-care decision, worry, or everyday explanation; usual for professional work, what is known or shown in general (including “Does X work?”), or a wish for depth, evidence or every step. Saved Detailed answers means usual unless this request asks for a short answer. If still unclear, practical. Judge the meaning in any language, anew for each question; give urgent safety action first.";

export function answerLayout(value: unknown): AnswerLayout {
  return value === "practical" ? "practical" : "usual";
}

// switch: practical-first
export function practicalFirstEnabled(devAccount: boolean, value = process.env.ASKRIGOR_PRACTICAL_FIRST): boolean {
  // switch: practical-first
  return devAccount && value === "dev";
}

export const PRACTICAL_LAYOUT = `Practical answer first. For this question this replaces the usual order and length of the answer. Research, checks and safety stay as they are.

If anything points to an emergency, the first sentence says whom to call or where to go now, before research or questions.

First, without a heading, the whole answer for this person in plain words, usually 150 to 350 words:
- the answer, and how sure it is in a few words beside it. If a flaw in the deciding study changes how far to trust it, say which flaw and what it means here.
- what they can do now, in a form they can use: amounts, times, and how something has to be taken, used or done.
- what to avoid.
- when to get help, how soon and for which signs, and what to do if they can't reach it. If they don't know where to go, name places or numbers you have checked.
- if they are deciding whether to do, take or buy something: what it may bring and what harm it may do, with equal care, as numbers for the same group, comparator and time where they exist; say if estimates are not comparable; the strength of the evidence and why, and what isn't known about each; and the alternatives, doing nothing included. A harm nobody measured is unknown, not absent.
- last, at most three questions, only if the reply would change the advice.
Leave out a line that doesn't fit the question. Go over the length rather than drop one that matters.

Then a heading that says "What this rests on" in the person's language, and about five short lines: the sources that decide it, named and linked here (or beside their first use if above), each with how it was read and audited, who paid and relevant author ties, or what is unknown; explain “unseen by AskRigor” once: AskRigor has no record of that reading; the size of the benefit or risk if not given above; who was studied; what is still uncertain; any limit AskRigor's check requires. The paper's own exact sentence and conclusion for a key claim, with translation if needed and the strongest evidence against it, go here too beside that claim. Give the tick only when verified. Leave out study-by-study accounts, how you searched and what you didn't read, unless that gap could change the advice. Search online reports as usual, but mention them only if they change what to do, in one line. Keep every required limit if the check did not pass, and required detail that no panel actually shows. Then say in one line that you can show the full evidence. Keep the existing check, save and consent ending.`;
export const PRACTICAL_SCOPE = "For this answer HRP's table and study-by-study order step aside; its rules on reading depth, who paid, uncertainty, source sentences and care out of reach stay.";
export const PRACTICAL_REMINDER_POINTER = "the layout your plan gave for this question, or else HRP's OutputFormatting section, sets the answer's shape";

// Only call-local formatting; never retains a question, account or receipt.
const reminderScope = new AsyncLocalStorage<string>();
export function withPracticalReminder<T>(base: string, run: () => T): T {
  return reminderScope.run(base.replace("HRP's OutputFormatting section sets a health answer's shape", PRACTICAL_REMINDER_POINTER), run);
}
export function currentFinalizeReminder(base: string): string {
  return reminderScope.getStore() ?? base;
}

/** Add only the presentation guidance, not a new canonical output field. Required output wins the size budget. */
export function withPracticalLayout(result: CallToolResult, enabled: boolean): CallToolResult {
  if (!enabled || result.isError) return result;
  const candidate = { ...result, content: [...result.content, guidanceText(PRACTICAL_SCOPE + "\n\n" + PRACTICAL_LAYOUT)] };
  return clientResultBytes(candidate) <= MCP_RESULT_MAX_BYTES ? candidate : result;
}
