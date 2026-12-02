import { normalizeDoiIdentifier } from "@askrigor/sources";
import { z } from "zod";

import { RESEARCH_RECEIPT_MAX_CHARACTERS, verifyResearchReceipt } from "./research-receipts.js";

export const EXACT_IDENTIFIER_SEARCH_GUIDANCE = "For an exact identifier search, supply the public paper identifier and its matching lookup receipt. Use the free-text field for the exact words actually searched.";

export const exactIdentifierSearchesSchema = z.array(z.object({
  pass_id: z.uuid(),
  identifier: z.string().min(1).max(300),
  lookup_receipt: z.string().min(1).max(RESEARCH_RECEIPT_MAX_CHARACTERS),
}).strict()).min(1).max(20);

const frontierPasses = z.object({
  frontier: z.object({
    passes: z.array(z.object({ passId: z.uuid(), deidentifiedQuery: z.string() })),
  }),
});

export function exactIdentifierSearchProofs(proofs: unknown, payload: unknown, secret: string | undefined):
  ReadonlyMap<string, string> | null {
  const offered = exactIdentifierSearchesSchema.safeParse(proofs);
  const frontier = frontierPasses.safeParse(payload);
  if (!offered.success || !frontier.success || secret === undefined) return null;

  const queries = new Map(frontier.data.frontier.passes.map(({ passId, deidentifiedQuery }) =>
    [passId, deidentifiedQuery] as const));
  const accepted = new Map<string, string>();
  for (const { pass_id: pass, identifier, lookup_receipt } of offered.data) {
    if (accepted.has(pass) || queries.get(pass) !== identifier) return null;
    const verified = verifyResearchReceipt(lookup_receipt, { secret });
    if (!verified.ok || (verified.kind !== "pubmed_record" && verified.kind !== "doi_resolution")) return null;
    const { claims } = verified;
    const doi = normalizeDoiIdentifier(identifier);
    const matches = doi !== undefined && doi === normalizeDoiIdentifier(claims.doi) ||
      verified.kind === "pubmed_record" && (
        /^[1-9]\d{0,15}$/u.test(identifier) && identifier === claims.pmid ||
        /^PMC[1-9]\d{0,15}$/iu.test(identifier) && typeof claims.pmcid === "string" &&
          identifier.toUpperCase() === claims.pmcid.toUpperCase()
      );
    if (!matches) return null;
    accepted.set(pass, identifier);
  }
  return accepted;
}
