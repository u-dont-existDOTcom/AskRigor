import type { AuditableDocumentIndex } from "@askrigor/sources";
import { z } from "zod";

import { figureText } from "./binary-results.js";
import { verifyResearchReceipt } from "./research-receipts.js";
import { quoteShown } from "./source-lines.js";

const text = (maximum: number) => z.string().trim().min(1).max(maximum);

export const textualAbsencesSchema = z.array(z.object({
  quote: text(1_000),
  corpus: text(300),
  terms: z.array(text(150)).min(1).max(10),
  coverage_limits: text(500),
  documents: z.array(z.object({
    identifier: text(200),
    edition: text(150).optional(),
    receipt: text(2_000),
  }).strict()).min(1).max(5),
}).strict()).max(4);

type TextualAbsence = z.output<typeof textualAbsencesSchema>[number];
type Context = { answer: string; receipts: readonly string[]; secret?: string | undefined;
  readDocument: (handle: string) => AuditableDocumentIndex | undefined };

const TOTAL_CHARACTERS = 2_000_000;

function verifiedCopy(
  { receipt, identifier, edition }: TextualAbsence["documents"][number],
  context: Context,
): { identity: string; text: string; editionUnchecked: boolean } | undefined {
  if (context.secret === undefined || !context.receipts.includes(receipt)) return undefined;
  let document: AuditableDocumentIndex | undefined;
  let content: string;
  try {
    const checked = verifyResearchReceipt(receipt, { secret: context.secret });
    if (!checked.ok || checked.kind !== "full_text_read") return undefined;
    const claims = checked.claims;
    if (claims.id !== identifier || typeof claims.handle !== "string" || typeof claims.content !== "string") return undefined;
    content = claims.content;
    document = context.readDocument(claims.handle);
  } catch {
    return undefined;
  }
  if (document === undefined || document.source.primary_identifier !== identifier ||
      document.source.content_sha256.slice(0, 16) !== content ||
      (edition !== undefined && document.source.edition !== undefined && document.source.edition !== edition)) return undefined;

  let length = 0;
  const paragraphs: string[] = [];
  for (const { text: paragraph } of document.blocks) {
    length += paragraph.length + 1;
    if (length > TOTAL_CHARACTERS) return undefined;
    paragraphs.push(paragraph);
  }
  if (paragraphs.length === 0) return undefined;
  return {
    identity: document.source.content_sha256,
    text: figureText(paragraphs.join("\n")),
    editionUnchecked: edition !== undefined && document.source.edition === undefined,
  };
}

export function textualAbsenceNotes(
  claims: readonly TextualAbsence[],
  context: Context,
): string[] {
  return claims.map((claim, index) => {
    const prefix = `Textual absence ${index + 1}: `;
    if (!quoteShown(context.answer, claim.quote)) {
      return prefix + "the draft does not contain the stated quote.";
    }

    const verified = new Map<string, string>();
    let editionUnchecked = false;
    for (const document of claim.documents) {
      const copy = verifiedCopy(document, context);
      if (copy === undefined) return prefix + "AskRigor could not verify all the declared extracted copies.";
      verified.set(copy.identity, copy.text);
      editionUnchecked ||= copy.editionUnchecked;
    }

    const editionNote = editionUnchecked ? " The edition was supplied by the caller and was not checked." : "";
    const terms = claim.terms.map(figureText);
    const copies = [...verified.values()];
    if (copies.some((copy) => terms.some((term) => term !== "" && copy.includes(term)))) {
      return prefix + "A declared term occurs in a verified extracted copy. Reconcile this with the draft." + editionNote;
    }
    if (terms.includes("")) return prefix + "A declared term has no searchable text after normalization." + editionNote;
    return prefix + `The declared terms were not found in the ${copies.length} verified extracted ` +
      `cop${copies.length === 1 ? "y" : "ies"}. This says nothing beyond the declared corpus and coverage limits.` + editionNote;
  });
}
