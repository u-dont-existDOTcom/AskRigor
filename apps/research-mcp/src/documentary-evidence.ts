import { z } from "zod";
import { VIDEO_RELATIONSHIP_SCOPES, VIDEO_RELATIONSHIP_TYPES } from "@askrigor/sources";
import { displayedProse, LINK_CLOSE, LINK_TARGET, visibleText } from "./displayed-prose.js";
import { rule, type CheckRule } from "./check-rules.js";

const relation = z.enum(VIDEO_RELATIONSHIP_TYPES);
const scope = z.enum(VIDEO_RELATIONSHIP_SCOPES);
const shortQuote = z.string().trim().min(1).max(600);

/** A model's documentary declaration is not an authenticated source or a clinical-effect audit. */
export const documentaryEvidenceSchema = z.array(z.object({
  source_relation: relation,
  source_scope: scope,
  source_url: z.url().max(1_000).refine((value) => value.startsWith("https://") || value.startsWith("http://")),
  source_quote: shortQuote,
  answer_quote: shortQuote,
  answer_word: z.string().trim().min(1).max(160),
  answer_relation: relation,
  answer_scope: scope,
}).strict()).max(20);
export type DocumentaryEvidence = z.output<typeof documentaryEvidenceSchema>;

/** Exact comparison of the model's two declarations, not a language-specific sponsorship detector.
 * The model assigns the kind of relationship to the source and independently to the affirmative
 * wording it used in the answer. Quotes are not independently authenticated by this declaration.
 */
export function documentaryEvidenceNotes(
  evidence: DocumentaryEvidence | undefined, answer: string | undefined,
): CheckRule[] {
  if (evidence === undefined || evidence.length === 0) return [];
  const notes: CheckRule[] = [];
  const shown = displayedProse(answer ?? "", true);
  const visible = shown.map(visibleText);
  const targets = new Set(shown.flatMap((block) =>
    block.split(LINK_TARGET).slice(1).map((part) => part.split(LINK_CLOSE)[0])));
  for (const [index, entry] of evidence.entries()) {
    const at = rule`documentary_evidence[${index}]`;
    if (!visible.some((block) => block.includes(entry.answer_quote))) {
      notes.push(rule`${at}: copy the exact relationship claim from the visible answer as answer_quote.`);
    }
    if (!entry.answer_quote.includes(entry.answer_word)) {
      notes.push(rule`${at}: answer_word must occur exactly inside answer_quote.`);
    }
    if (!targets.has(entry.source_url)) {
      notes.push(rule`${at}: give the documentary source as an exact visible link in the answer.`);
    }
    if (entry.source_relation === "unknown" || entry.source_scope === "unknown" ||
        entry.answer_relation !== entry.source_relation || entry.answer_scope !== entry.source_scope ||
        (entry.answer_relation === "outside_paid_placement" && entry.answer_scope !== "this_content") ||
        (entry.answer_relation === "research_funding" && entry.answer_scope !== "underlying_study") ||
        (entry.answer_relation === "creator_product_advisory" && entry.answer_scope !== "creator_other_business") ||
        (entry.answer_relation === "research_author_employment_or_equity" && entry.answer_scope !== "underlying_study")) {
      notes.push(rule`${at}: the answer's declared financial relationship does not match a known source kind and scope; do not call a video sponsored on the basis of an advisory role or a study interest. Revise the wording or give separate evidence of payment for this content.`);
    }
  }
  notes.push(rule`For relationships described in documents, this check covers only the words in the answer and the kind and scope the AI declares. It doesn't confirm that the AI read the sources correctly, and it doesn't show that a treatment works.`);
  return notes;
}
