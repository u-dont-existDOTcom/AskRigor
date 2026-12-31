import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { guidanceText } from "./tool-result.js";

// W436: tested (W434; neither met its pass line) suffixes, verbatim. Not a claim that reports were actually read.
export const COSTLY_CHOICE_NOTES = {
  n1: "Once, for the studies together: if people who tried both keep paying, risking or giving up more for what the studies found no better, or drop what they found better, say so in one sentence beside that finding. It may point to something the studies didn't measure, or dependence, hope, habit or sellers' claims: a clue, never proof. A choice made before trying shows only belief. Say more only if the question is whether the things differ or help.",
  n2: "If you read people's reports: list what those who tried both say they keep paying or risking for, or why they dropped one. Set that list beside what this study measured. Anything on their list this study didn't measure, name in the answer as untested, not as shown; search for a study of it when it could matter. If they give no reason, one sentence that they still choose it is enough. A choice made before trying shows only belief.",
} as const;
export type CostlyChoiceNoteVariant = keyof typeof COSTLY_CHOICE_NOTES;

// Ordinary calls have no reliable research identity or proof of earlier report reading.
// Deliberately send on every validated audit, never on a mere read or failed validation.
export function withCostlyChoiceNote(result: CallToolResult, variant: CostlyChoiceNoteVariant | undefined): CallToolResult {
  const body = result.structuredContent;
  if (variant === undefined || result.isError || (body?.status !== "source_linked_study_audit_validated" &&
    body?.status !== "source_linked_review_audit_validated")) return result;
  const note = COSTLY_CHOICE_NOTES[variant];
  return { ...result, content: [...result.content, guidanceText(note)],
    structuredContent: { ...body, costly_choice_guidance: note } };
}
