import { z } from "zod";

const quote = z.string().trim().min(1).max(700);
const references = z.array(z.string().trim().min(1).max(120)).min(1).max(12);

export const evidenceMatchSchema = z.array(z.object({
  claim_quote: quote,
  scope_quote: quote,
  source_ids: references.optional(),
  fit: z.enum(["direct", "indirect", "unknown"]),
  fit_quote: quote.optional(),
  layer: z.enum(["human", "animal", "laboratory", "community"]),
  human_quote: quote.optional(),
  chance: z.discriminatedUnion("state", [
    z.object({ state: z.literal("matched"), quote, source_ids: references }).strict(),
    z.object({ state: z.literal("unknown"), quote }).strict(),
  ]).optional(),
}).strict()).min(1).max(20);

export const EVIDENCE_MATCH_GUIDE =
  "Use this in your existing review of whether the sources support the claims, not as a separate AI reading or another final-check round. " +
  "Reuse passages that already give the required setting, comparison or limits for another check; do not repeat them just for this declaration. " +
  "Before summarizing a result that could change the answer, compare its setting, population, exposure, " +
  "comparison, outcome and follow-up with what the person asked. State the study setting and exact comparison beside " +
  "the result. Say which parts apply and which remain unanswered. Give animal and laboratory results their measured " +
  "outcomes and distinguish what is known in people within the same prose block as that result. If you offer chance as an explanation for firsthand reports, " +
  "use a sourced estimate from a comparable untreated group over the same period or state that the rate is unknown. " +
  "Record one later_inputs.evidence_match entry per result, with claim_quote, scope_quote, the source_ids when cited, " +
  "fit direct, indirect or unknown and fit_quote when limited, layer human, animal, laboratory or community and " +
  "human_quote for animal or laboratory evidence. For a chance explanation give chance {state matched or unknown, " +
  "quote, source_ids when matched}. Copy every quote from the draft. You judge whether the evidence fits. " +
  "AskRigor checks the declared passages and source identifiers.";

export function evidenceMatchNotes(entries: z.output<typeof evidenceMatchSchema>, context: {
  blocksWith: (quote: string) => number[];
  keySource: (id: string) => boolean;
}): string[] {
  const notes: string[] = [];
  const seen = new Set<string>();
  for (const [index, entry] of entries.entries()) {
    // Retransmitting the same declaration should not ask the writer to fix the same passage twice.
    const key = JSON.stringify(entry);
    if (seen.has(key)) continue;
    seen.add(key);
    const row = `evidence_match[${index}]`;
    const claimBlocks = new Set(context.blocksWith(entry.claim_quote));
    const besideClaim = (text: string): boolean => context.blocksWith(text).some((block) => claimBlocks.has(block));
    if (claimBlocks.size === 0) {
      notes.push(`${row} needs the result's exact words from the draft.`);
      // Until the result is located, same-block checks cannot give useful feedback.
    } else {
      if (!besideClaim(entry.scope_quote)) {
        notes.push(`${row} should show the study setting and comparison beside the result.`);
      }
      if (entry.fit !== "direct" && (entry.fit_quote === undefined || !besideClaim(entry.fit_quote))) {
        notes.push(`${row} should say beside the result what applies and what still needs evidence.`);
      }
      if ((entry.layer === "animal" || entry.layer === "laboratory") &&
          (entry.human_quote === undefined || !besideClaim(entry.human_quote))) {
        notes.push(`${row} should say what is known in people within the same prose block as the result.`);
      }
    }
    if (entry.source_ids?.some((id) => !context.keySource(id))) {
      notes.push(`${row} cites a source outside key_sources. Give this result's key source identifiers.`);
    }
    if (claimBlocks.size === 0) continue;
    if (entry.chance !== undefined && (!besideClaim(entry.chance.quote) ||
        (entry.chance.state === "matched" && entry.chance.source_ids.some((id) => !context.keySource(id))))) {
      notes.push(`${row} should show the sourced estimate for a comparable untreated group over the same time or say that its rate is unknown.`);
    }
  }
  return notes;
}
