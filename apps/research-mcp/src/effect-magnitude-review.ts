import { z } from "zod";
import { displayedProse, visibleText } from "./displayed-prose.js";
import type { SourceReadingCheck } from "./source-reading.js";

// Companion guidance to existing HRP rules, not canonical protocol text or a new
// stage. The caller reads the evidence and judges meaning in the drafting work.
export const EFFECT_MAGNITUDE_GUIDANCE =
  "While drafting under HRP WordsAreNotSizes and AbsoluteImpact, identify each material directional outcome by meaning, " +
  "in any language, not by keywords. Give the magnitude alongside it in ordinary language: the measured endpoint, " +
  "amount and unit, comparator, group/denominator and follow-up as applicable, uncertainty and practical meaning. " +
  "Distinguish absolute from relative and change within a group from difference between groups; do not equate surrogate " +
  "changes with a meaningful outcome or zero observed events with no risk. Look in the available full text, tables, " +
  "figures and supplements for the number; prefer exact data to reading pixels. Label a figure-derived estimate as " +
  "approximate without false precision. If magnitude is not available, say so beside the directional claim and distinguish " +
  "missing reporting from limited access; never invent it. Optional later_inputs.effect_review with finalize_research: " +
  "{claims:[{source,claim,passage,state,detail,comparator,locator,precision}]}. Copy the key_sources id, claim and contiguous displayed " +
  "passage containing it; state quantified (detail: exact magnitude wording, comparator: exact comparison wording, locator: source location, precision: exact " +
  "or approximate_figure), magnitude_unavailable (detail: exact missing-magnitude wording, locator: where you looked), or " +
  "unresolved (omit detail, comparator, locator and precision). claims:[] declares you found no material directional outcomes. " +
  "This is caller-declared, advisory only; AskRigor checks the spans and whether the source has a verified reading receipt, not completeness, interpretation " +
  "or whether a claimed number is supported. No additional final-check round.";

const snippet = z.string().trim().min(1).max(1200);
const source = z.string().trim().min(1).max(300);
const common = { source, claim: snippet, passage: snippet };
const entry = z.discriminatedUnion("state", [
  z.object({ ...common, state: z.literal("quantified"), detail: snippet, comparator: snippet, locator: snippet,
    precision: z.enum(["exact", "approximate_figure"]) }).strict(),
  z.object({ ...common, state: z.literal("magnitude_unavailable"), detail: snippet, locator: snippet }).strict(),
  z.object({ ...common, state: z.literal("unresolved") }).strict(),
]);
const declaration = z.object({ claims: z.array(entry).max(50) }).strict();
const prefix = "Effect magnitude review: ";
// Use finalization's existing verified reading output. A search/identifier/lead
// receipt is not a reading, and an Atlas finding or external tool declaration
// is not a reading receipt for this research.
const textReadings = new Set<string>([
  "full_text_audited", "search_copy_audited", "full_text_read", "search_copy_read",
  "abstract_only", "conference_abstract", "partial_text",
]);

// These are notes about a declaration, not findings about the answer. Do not
// echo the caller's text (it can contain private material or instructions).
// Exact spans are checked within a single displayed block: hidden link targets,
// code, quoted sources, or a number in another paragraph cannot establish it.
export function effectMagnitudeNotes(raw: unknown, draft: string, keySources: readonly { id: string }[],
  sourceReadings: readonly SourceReadingCheck[]): string[] {
  if (raw === undefined) return keySources.length === 0 ? [] :
    [prefix + "caller review not declared (optional later_inputs.effect_review, described in the HRP index result); no conclusion about whether the answer has material effect claims."];
  const parsed = declaration.safeParse(raw);
  if (!parsed.success) return [prefix + "invalid later_inputs.effect_review declaration; review not established."];
  const shown = displayedProse(draft).map(visibleText);
  const sources = new Set(keySources.map(({ id }) => id));
  const readSources = new Set(sourceReadings.filter(({ shown, reading, receipts }) =>
    (shown && textReadings.has(reading)) || (receipts !== undefined && textReadings.has(receipts)))
    .map(({ source }) => source));
  return parsed.data.claims.flatMap((item, index) => {
    const label = prefix + `claim ${index + 1}: `;
    if (!sources.has(item.source)) return [label + "source is not listed in key_sources."];
    if (!item.passage.includes(item.claim) || !shown.some(block => block.includes(item.passage))) {
      return [label + "declared claim and passage are not bound to one displayed answer block."];
    }
    const problems: string[] = [];
    if (item.state === "unresolved") problems.push("caller declared magnitude unresolved.");
    else {
      if (!item.passage.includes(item.detail) || item.claim.includes(item.detail)) {
        problems.push("declared detail is not distinct from the directional claim within the displayed passage.");
      }
      if (item.state === "quantified" && !item.passage.includes(item.comparator)) {
        problems.push("declared comparator is not in the displayed passage.");
      }
    }
    if (!readSources.has(item.source)) problems.push("evidence reference does not resolve to a verified reading receipt.");
    return problems.length ? [label + problems.join(" ")] : [];
  });
}
