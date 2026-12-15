import { z } from "zod";

import { quoteShown } from "./source-lines.js";

const identity = z.string().trim().min(1).max(200);

export const materialIdentitySchema = z.array(z.object({
  quote: z.string().trim().min(1).max(1_000),
  species_or_product: identity.optional(),
  variety_or_isolate: identity.nullable().optional(),
  batch: identity.optional(),
  sample: identity.optional(),
  assay: identity.optional(),
  below_detection: z.boolean().optional(),
  detection_limit: identity.optional(),
  numerical_comparison: z.enum(["matched", "unmatched", "unverified"]).optional(),
}).strict()).max(12);

type MaterialIdentity = z.output<typeof materialIdentitySchema>[number];

export function materialIdentityNotes(chains: readonly MaterialIdentity[], answer: string): string[] {
  return chains.flatMap((chain, index) => {
    const label = `Material identity ${index + 1}. `;
    if (!quoteShown(answer, chain.quote)) {
      return [label + "The declaration was set aside because the draft does not contain the stated quote."];
    }
    const links = [
      ["species or product", chain.species_or_product],
      ["variety or isolate", chain.variety_or_isolate],
      ["batch", chain.batch],
      ["sample", chain.sample],
      ["assay", chain.assay],
    ] as const;
    const missing = links.filter(([, value]) => value === undefined).map(([field]) => field);
    const lacksLimit = chain.below_detection === true && chain.detection_limit === undefined;
    const unsafeComparison = chain.numerical_comparison !== undefined &&
      (chain.numerical_comparison !== "matched" || missing.length > 0 || lacksLimit);
    return [
      ...(missing.length === 0 ? [] : [label + `The declared chain has gaps in ${missing.join(", ")}. Explain what the source supports.`]),
      ...(lacksLimit ? [label + "The below-detection result lacks a declared detection limit."] : []),
      ...(unsafeComparison ? [label + "The declaration does not establish a matched sample. Keep the observation separate and leave it out of numerical comparisons."] : []),
    ];
  });
}
