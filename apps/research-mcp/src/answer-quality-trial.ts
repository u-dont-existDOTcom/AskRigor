import { createHash } from "node:crypto";

import { researchAccountReference } from "@askrigor/evidence-repository";
import { z } from "zod";

export const ANSWER_QUALITY_REVIEW_META = "askrigor.com/answer-quality-review";

export const ANSWER_QUALITY_PLANNING = "When the question is contested, use one of the recommended tasks to find " +
  "what most favors and what most weakens each plausible position, and what would distinguish them. Give the task " +
  "the time and source types needed for the question. Keep simple lookups simple.";

const WRITING = "For contested research, state the strongest case and the skeptical test for each plausible position. " +
  "Use Universal's reasoning_style and, when applicable, controversial_topic_research_core. When HRP applies, use " +
  "SteelmanWithoutInflation and read BottomLineEvenWhenUncertain and ComplexAnswerFooter before drafting. Give " +
  "the best supported conclusion, your confidence, a practical implication, and what would change the conclusion. " +
  "Put the scope of the research and material access limits after the conclusion. State specific uncertainties " +
  "with their claims and preserve urgent safety and evidence requirements.";

const REVIEW = "Before finalizing complex research, reread the person's question and your draft. Name up to three " +
  "decision-changing questions the reader would likely ask because the draft left the answer out, buried it, or " +
  "made it sound more or less certain than the evidence supports. Answer the ones you can settle within a few " +
  "minutes and the approved scope. In longer or inaccessible cases use the limits note. Use the reader's language " +
  "and omit the questions section when there is nothing useful to add. For the revised draft, give exact excerpts " +
  "for the bottom line, confidence, what would change it, and actionability. Give any strongest cases and their " +
  "skeptical tests, the process-limits note, and each extra question with its answer. Send an empty next-question " +
  "list if you completed the review and found none worth answering. Leave the list out if review was unavailable.";

const REVIEW_INPUT = "For the review declaration, compute a lowercase SHA-256 of the UTF-8 bytes of the trimmed " +
  "answer_draft. Send it with the exact excerpts in later_inputs.answer_quality_review on the same finalize_research " +
  "call. Its fields are draft_sha256, synthesis with bottom_line, confidence, what_would_change and actionability, " +
  "optional cases with strongest_case and skeptical_test, optional limits_note, and next_questions with question " +
  "and answer, or [] for a completed review with no useful follow-up. Keep excerpts within 1,200 characters each. " +
  "Use a client or computation tool that can calculate the hash, and omit the declaration when that is unavailable. " +
  "This delegates only the draft review. Keep the ordinary final check and its other readings.";

export const ANSWER_QUALITY_BEFORE_DRAFTING = `${WRITING}\n\n${REVIEW}\n\n${REVIEW_INPUT}`;

export const CALLER_DRAFT_REVIEW_NOTE = "The caller supplied a matching declaration for its draft review. " +
  "AskRigor accepted it in place of its own draft review.";

export function answerQualityTrialActive(accountKey: string, devAccount: boolean): boolean {
  const selected = process.env.ASKRIGOR_ANSWER_QUALITY_TRIAL_ACCOUNT?.trim().toLowerCase();
  return devAccount && (selected === accountKey || selected === researchAccountReference(accountKey));
}

/** Take the trial field before the ordinary final check parses its inputs. */
export function takeDraftReviewInput(input: Record<string, unknown>): { input: Record<string, unknown>; argument?: unknown } {
  const later = input.later_inputs;
  if (later === null || typeof later !== "object" || Array.isArray(later) ||
      !Object.hasOwn(later, "answer_quality_review")) return { input };
  const { answer_quality_review: argument, ...otherInputs } = later as Record<string, unknown>;
  return { input: { ...input, later_inputs: otherInputs }, argument };
}

const quote = z.string().min(1).max(1_200).refine((text) => text.trim().length > 0);
const declaration = z.strictObject({
  draft_sha256: z.string().regex(/^[a-f0-9]{64}$/u),
  synthesis: z.strictObject({
    bottom_line: quote,
    confidence: quote,
    what_would_change: quote,
    actionability: quote,
  }),
  cases: z.array(z.strictObject({ strongest_case: quote, skeptical_test: quote })).max(8).optional(),
  limits_note: quote.optional(),
  next_questions: z.array(z.strictObject({ question: quote, answer: quote })).max(3).optional(),
});

type ReviewObservation =
  | { status: "no_declaration" | "invalid_declaration" | "different_draft" | "unmatched_excerpt" |
      "limits_order_ambiguous" | "limits_before_bottom_line" }
  | { status: "excerpts_matched"; cases: number | null; next_questions: number | null };

/** Check exact excerpts of the same trimmed draft used in the finalization receipt. Roles are caller declarations. */
export function checkDraftReview(draft: string, value: unknown): ReviewObservation {
  if (value === undefined) return { status: "no_declaration" };
  const parsed = declaration.safeParse(value);
  if (!parsed.success) return { status: "invalid_declaration" };

  const answer = draft.trim();
  const { draft_sha256, synthesis, cases, limits_note, next_questions } = parsed.data;
  if (createHash("sha256").update(answer, "utf8").digest("hex") !== draft_sha256) {
    return { status: "different_draft" };
  }

  const pairs = [
    ...(cases ?? []).map(({ strongest_case, skeptical_test }) => [strongest_case, skeptical_test] as const),
    ...(next_questions ?? []).map(({ question, answer: reply }) => [question, reply] as const),
  ];
  if (pairs.some(([first, second]) => first.trim() === second.trim())) {
    return { status: "invalid_declaration" };
  }
  const excerpts = [...Object.values(synthesis), ...pairs.flat(), ...(limits_note === undefined ? [] : [limits_note])];
  if (excerpts.some((excerpt) => !answer.includes(excerpt))) return { status: "unmatched_excerpt" };

  if (limits_note !== undefined) {
    const bottom = answer.indexOf(synthesis.bottom_line);
    const limits = answer.indexOf(limits_note);
    if (bottom !== answer.lastIndexOf(synthesis.bottom_line) || limits !== answer.lastIndexOf(limits_note)) {
      return { status: "limits_order_ambiguous" };
    }
    if (limits < bottom + synthesis.bottom_line.length) return { status: "limits_before_bottom_line" };
  }
  return { status: "excerpts_matched", cases: cases?.length ?? null, next_questions: next_questions?.length ?? null };
}

type DraftReviewDecision = { accepted: boolean; rejectionNote?: string };

const rejectionReasons = {
  invalid_declaration: "It was an invalid declaration. Check the required fields and send it in one place only.",
  different_draft: "The SHA-256 is for another draft. Recompute it from the current trimmed answer_draft.",
  unmatched_excerpt: "An excerpt was not found in answer_draft. Copy the relevant passage exactly.",
  limits_order_ambiguous: "The limits note order is ambiguous. Give unique excerpts for the bottom line and limits note.",
  limits_before_bottom_line: "The limits note comes before the bottom line. Place it after the bottom line.",
};

function rejectedDraftReview(reason: string): DraftReviewDecision {
  return { accepted: false, rejectionNote: `Draft review declaration not accepted. ${reason} Correct it and send it again.` };
}

/** Admit a review through arguments or metadata, and explain a rejected declaration without quoting it. */
export function readDraftReview(
  draft: string | undefined, argument: unknown, meta: Record<string, unknown> | undefined,
): DraftReviewDecision {
  const metadata = meta?.[ANSWER_QUALITY_REVIEW_META];
  if (draft === undefined) {
    if (argument === undefined && metadata === undefined) return { accepted: false };
    return rejectedDraftReview("It was an invalid declaration. Include a valid answer_draft and final-check inputs " +
      "on a call without ai_readings set to caller.");
  }

  let observation: ReviewObservation = { status: "invalid_declaration" };
  try {
    if (argument === undefined || metadata === undefined) {
      observation = checkDraftReview(draft, argument === undefined ? metadata : argument);
    }
    console.error("answer quality trial:", JSON.stringify(observation));
  } catch {
    // An observation or logging failure must never interrupt the final check.
  }

  if (observation.status === "no_declaration") return { accepted: false };
  if (observation.status === "excerpts_matched") {
    return observation.next_questions === null
      ? { accepted: false, rejectionNote: "Draft review declaration without next_questions counts as a review that did not run. " +
        "AskRigor used its own draft review instead." }
      : { accepted: true };
  }
  return rejectedDraftReview(rejectionReasons[observation.status]);
}
