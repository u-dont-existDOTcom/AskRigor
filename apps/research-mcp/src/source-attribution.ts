import { createHash } from "node:crypto";
import { z } from "zod";

import { quoteForms } from "./quote-forms.js";
import { quoteShown } from "./source-lines.js";
import { VIDEO_CLAIM_ID } from "./claim-coverage.js";
import { rule, type CheckRule } from "./check-rules.js";

export const VIDEO_ATTRIBUTION =
  "Keep study findings, the speaker's own advice and your inferences separate, including when the speaker rejects " +
  "what a study tested. For each recommendation or warning attributed to a speaker give finalize_research " +
  "later_inputs.source_attributions, an array of {answer_quote (exact draft sentence), position (recommends or " +
  "advises_against), claim_id (id), speaker, start, quote}. Copy all five source fields from the same explicit " +
  "claim after checking later qualifications. If none, give []. Without support, omit the attribution or label " +
  "your inference. A matching reading is still a model report.";

export const PASSAGE_ATTRIBUTION =
  "At finalize_research, later_inputs.source_attributions lists every recommendation for or against an action " +
  "attributed to a source. Give [] for none. Each entry has answer_quote (exact draft sentence) and position " +
  "(recommends or advises_against). For a video claim add its claim_id, speaker, start and quote. For other " +
  "sources add speaker, locator (source and page or time), a short supporting quote also in the draft, and " +
  "source_position (recommends, advises_against, reports_only or unclear) after checking the whole argument. " +
  "Keep private material out. A cited result or your own caution cannot stand in for explicit advice.";

const advice = ["recommends", "advises_against"] as const;
const base = {
  answer_quote: z.string().trim().min(1).max(2_000),
  position: z.enum(advice),
  quote: z.string().trim().min(1).max(600),
};
const attribution = z.union([
  z.object({
    ...base, claim_id: z.string().regex(VIDEO_CLAIM_ID), speaker: z.enum(["creator", "guest", "other"]),
    start: z.string().trim().min(1).max(12),
  }).strict(),
  z.object({
    ...base, speaker: z.string().trim().min(1).max(200), locator: z.string().trim().min(1).max(300),
    source_position: z.enum([...advice, "reports_only", "unclear"]),
  }).strict(),
]);

interface Passage {
  speaker: string;
  position?: string | undefined;
  start: string;
  quote: string;
}

// The list slot is the claim number in that reading and domain. A digest binds the speaker,
// direction, time and original words without putting any of the words into the receipt.
function passageKey({ speaker, position, start, quote }: Passage, legacy = false): string {
  return createHash("sha256").update(JSON.stringify([speaker, position, start, legacy ? quote : quoteForms(quote)[1]])).digest("base64url").slice(0, 22);
}

export function videoAdvice(claims: readonly (Passage & { time_outside_video?: true | undefined })[]):
  { advice?: string[] } {
  if (!claims.some(claim => claim.position !== undefined)) return {}; // prior reader, no position judgments
  return { advice: claims.map(claim => claim.speaker !== "unclear" && !claim.time_outside_video &&
    (claim.position === "recommends" || claim.position === "advises_against") ? passageKey(claim) : "-") };
}

/**
 * Check only exact declarations. No inference from words, language or the absence of an entry.
 * The caller assesses the full argument and whether a paraphrase preserves it. An external
 * passage is checked against the draft only. No source retrieval or additional model call.
 */
export function attributionNotes(declared: unknown, draft: string | undefined, sourceExpected: boolean,
  readings: ReadonlyMap<string, string | undefined>, sentenceShown: (claim: string) => boolean): CheckRule[] {
  if (draft === undefined) return [];
  if (declared === undefined) {
    return sourceExpected || [...readings.values()].some(value => value !== undefined)
      ? [rule`Recheck any advice attributed to the source against its own words and later qualifications. Keep study findings and your inferences separate. Give later_inputs.source_attributions for attributed advice, or [] for none.`] : [];
  }
  if (!Array.isArray(declared) || declared.length > 80) {
    return [rule`later_inputs.source_attributions expects a list of up to 80 entries. Recheck each attribution before using it.`];
  }
  const notes: CheckRule[] = [];
  for (const [index, raw] of declared.entries()) {
    const parsed = attribution.safeParse(raw);
    if (!parsed.success) {
      notes.push(rule`source_attributions[${index}] lacks usable support. Give the draft sentence, direction and exact passage with the speaker and location. Omit unsupported advice or identify your own inference.`);
      continue;
    }
    const item = parsed.data;
    if (!sentenceShown(item.answer_quote)) {
      notes.push(rule`source_attributions[${index}] does not match the draft. Recheck the attribution against the sentence you will use.`);
    }
    if ("claim_id" in item) {
      if (!/[\p{L}\p{N}]/u.test(quoteForms(item.quote)[1]) ||
        (readings.get(item.claim_id) !== passageKey(item) && readings.get(item.claim_id) !== passageKey(item, true))) {
        notes.push(rule`source_attributions[${index}] does not match explicit advice in the latest video reading. Check the claim ID, speaker, direction, time, exact quote and later corrections. Do not turn a reported finding into advice.`);
      }
    } else if (item.position !== item.source_position || !/[\p{L}\p{N}]/u.test(quoteForms(item.quote)[1]) || !quoteShown(draft, item.quote)) {
      notes.push(rule`source_attributions[${index}] lacks a matching passage and direction in the draft and declaration. Preserve any rejection. Omit unsupported attribution or label the inference as your own.`);
    }
  }
  return notes;
}
