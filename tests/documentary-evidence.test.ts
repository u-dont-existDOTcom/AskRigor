import { describe, expect, it } from "vitest";
import { documentaryEvidenceNotes, documentaryEvidenceSchema } from "../apps/research-mcp/src/documentary-evidence.js";
import { ruleText } from "../apps/research-mcp/src/check-rules.js";

const url = "https://example.org/team";
const advisory = {
  source_relation: "creator_product_advisory" as const, source_scope: "creator_other_business" as const,
  source_url: url, source_quote: "Je conseille cette entreprise.",
  answer_quote: "La présentatrice conseille cette entreprise.",
  answer_word: "conseille", answer_relation: "creator_product_advisory" as const,
  answer_scope: "creator_other_business" as const,
};
const answer = (quote: string, target = url) => quote + " [Source](" + target + ")";
const notes = (entries: unknown, draft: string) =>
  documentaryEvidenceNotes(documentaryEvidenceSchema.parse(entries), draft).map(ruleText);

describe("financial relationship declarations", () => {
  it("checks exact visible words and matching declared kind/scope without an English word list", () => {
    expect(notes([advisory], answer(advisory.answer_quote))).toEqual([
      "For relationships described in documents, this check covers only the words in the answer and the kind and scope the AI declares. It doesn't confirm that the AI read the sources correctly, and it doesn't show that a treatment works.",
    ]);
    const sponsored = {
      ...advisory, answer_quote: "Cette vidéo est sponsorisée.", answer_word: "sponsorisée",
      answer_relation: "outside_paid_placement", answer_scope: "this_content",
    };
    expect(notes([sponsored], answer(sponsored.answer_quote))).toContainEqual(
      expect.stringContaining("does not match a known source kind and scope"));
    const study = { ...sponsored, source_relation: "research_author_employment_or_equity", source_scope: "underlying_study" };
    expect(notes([study], answer(study.answer_quote))).toContainEqual(
      expect.stringContaining("does not match a known source kind and scope"));
  });

  it("does not infer paid placement from funding, an unknown role, or another business", () => {
    for (const source of [
      { source_relation: "research_funding", source_scope: "underlying_study" },
      { source_relation: "unknown", source_scope: "unknown" },
      { source_relation: "outside_paid_placement", source_scope: "creator_other_business" },
    ]) {
      const row = { ...advisory, ...source, answer_relation: "outside_paid_placement",
        answer_scope: "this_content", answer_quote: "この動画はスポンサー付きです。", answer_word: "スポンサー" };
      expect(notes([row], answer(row.answer_quote))).toContainEqual(expect.stringContaining("does not match"));
    }
  });

  it("allows declared payment for this content when the supplied kinds, scopes, and exact words agree", () => {
    const paid = { ...advisory, source_relation: "outside_paid_placement", source_scope: "this_content",
      source_quote: "La marque paie cette vidéo.", answer_relation: "outside_paid_placement", answer_scope: "this_content",
      answer_quote: "Cette vidéo est sponsorisée.", answer_word: "sponsorisée" };
    expect(notes([paid], answer(paid.answer_quote))).toEqual(["For relationships described in documents, this check covers only the words in the answer and the kind and scope the AI declares. It doesn't confirm that the AI read the sources correctly, and it doesn't show that a treatment works."]);
  });

  it("does not count invisible quotes, partial link targets, or a word absent from the declared quote", () => {
    const checks = notes([{ ...advisory, answer_word: "sponsorisée" }], answer("`" + advisory.answer_quote + "`", url + "-other"));
    expect(checks).toContainEqual(expect.stringContaining("visible answer"));
    expect(checks).toContainEqual(expect.stringContaining("answer_word must occur"));
    expect(checks).toContainEqual(expect.stringContaining("exact visible link"));
    expect(documentaryEvidenceSchema.safeParse([{ ...advisory, source_quote: "" }]).success).toBe(false);
    expect(documentaryEvidenceNotes(undefined, undefined)).toEqual([]);
  });
});
