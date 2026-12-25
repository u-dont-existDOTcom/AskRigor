import { z } from "zod";
import { plainAnswerAccountBinding, receiptIssueOrder, researchTargetDigest, verifyResearchReceipt } from "./research-receipts.js";

const sentences = new Intl.Segmenter(undefined, { granularity: "sentence" });

// The caller interprets the person's intent in their language. The server checks where the quote came from.
export function fullResearchAuthorized(asked: string | readonly string[] | undefined, quote: string | undefined): boolean {
  const latest = typeof asked === "string" ? asked : asked?.at(-1);
  const exactQuote = quote?.trim();
  if (latest === undefined || !exactQuote) return false;
  for (const { segment } of sentences.segment(latest)) {
    if (segment.trim() === exactQuote) return true;
  }
  return false;
}

/** A save can have been requested in an earlier message in this conversation. This is routing, not consent to publish. */
export function evidenceSaveRequested(asked: string | readonly string[] | undefined, quote: string | undefined): boolean {
  return (typeof asked === "string" ? [asked] : asked ?? []).some((message) => fullResearchAuthorized(message, quote));
}

/** A signed lane requirement belongs to the latest registration for this exact account and target. */
export function researchRequiredByRegistration(receipts: readonly string[], secret: string,
  accountKey: string, researchTarget: string): boolean {
  const account = plainAnswerAccountBinding(secret, accountKey);
  const target = researchTargetDigest(researchTarget);
  let latest = -Infinity;
  let required = false;
  for (const receipt of receipts) {
    const verified = verifyResearchReceipt(receipt, { secret });
    if (!verified.ok || verified.kind !== "plain_answer" || verified.claims.acct !== account ||
        verified.claims.target !== target) continue;
    const order = receiptIssueOrder(verified);
    const next = verified.claims.fr === "1" || verified.claims.rr === "1";
    if (order > latest) { latest = order; required = next; }
    else if (order === latest) required ||= next;
  }
  return required;
}

export const FULL_RESEARCH_PENDING_REQUEST =
  "For this authorized complete research pass use research_depth deep. At the final check, list remaining work " +
  "that could change the conclusion, confidence or practical choice in later_inputs.full_research_pending. " +
  "Each item has kind key_study (index into key_sources for a decisive paper whose full text was never attempted) " +
  "or forum_page (index into receipts for a decisive discussion whose reader gave a usable next page). " +
  "Indices start at zero. Give only work in scope that can still proceed. Report access limits separately.";

export const fullResearchWorkSchema = z.object({
  kind: z.enum(["key_study", "forum_page"]),
  index: z.number().int().nonnegative()
}).strict();

const researchActionDigest = z.string().regex(/^[0-9a-f]{16}$/u);
export const MAX_FULL_RESEARCH_ACTIONS = 8;
export const fullResearchStateSchema = z.object({
  scope: researchActionDigest,
  pending: z.array(researchActionDigest).max(MAX_FULL_RESEARCH_ACTIONS)
}).strict();
export type FullResearchState = z.output<typeof fullResearchStateSchema>;
export type FullResearchWork = z.output<typeof fullResearchWorkSchema>;

export const fullResearchNextSchema = z.object({
  work: z.array(fullResearchWorkSchema),
  next_step: z.string()
}).strict();

export const FULL_RESEARCH_RESTORE =
  "Pass back the earlier key sources and signed receipts, including the registration, so the remaining work can be matched. " +
  "A revised draft alone does not settle an outstanding research action.";

export const FULL_RESEARCH_CONTINUE =
  "The answer passed the final check's six rules. The person authorized a complete research pass, and " +
  "decision-important work remains. Continue the work listed in full_research_next before answering. " +
  "This interim check does not issue a save receipt. " +
  "For a key study, use acquire_open_full_text. For a forum page, use the still-current next page or cursor " +
  "from that tool result. Keep completed evidence and report any route that remains unavailable. " +
  "Finish available work before checking again. If the evidence, confidence or material limits change the answer, " +
  "check the revised draft once with the new receipts, round_token and carried_state. If the draft still holds, " +
  "use the checked draft and report the outcome of the additional work without another check.";
