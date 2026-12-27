/** W245: presentation alone, trial on development accounts only. */
export type AnswerLayout = "practical" | "usual";
export const ANSWER_LAYOUT_REQUEST = "With register_plain_answer give later_inputs.answer_layout: practical for a person's own or home-care decision, worry, or everyday explanation; usual for professional work, what is known or shown in general, or a wish for depth, evidence or every step. Saved Detailed answers means usual unless this request asks for a short answer. If still unclear, practical. Judge the meaning in any language, anew for each question; give urgent safety action first.";

export function answerLayout(value: unknown): AnswerLayout {
  return value === "practical" ? "practical" : "usual";
}

// switch: practical-first
export function practicalFirstEnabled(devAccount: boolean, value = process.env.ASKRIGOR_PRACTICAL_FIRST): boolean {
  return devAccount && value === "dev";
}
