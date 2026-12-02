import { describe, expect, it, vi } from "vitest";

import { issueResearchReceipt } from "../apps/research-mcp/src/research-receipts.js";
import { textualAbsenceNotes, textualAbsencesSchema } from "../apps/research-mcp/src/textual-absence.js";
import type { AuditableDocumentIndex } from "@askrigor/sources";

const SECRET = "synthetic-textual-absence-secret-for-tests";
const SHA = "a".repeat(64);
const ID = "10.1000/invented-textual-absence";
const RECEIPT = issueResearchReceipt("full_text_read", { id: ID, content: SHA.slice(0, 16), handle: "invented-handle" }, { secret: SECRET });
const WRONG_KIND = issueResearchReceipt("doi_resolution", { doi: ID, content: SHA.slice(0, 16), handle: "invented-handle" }, { secret: SECRET });
const CLAIM = {
  quote: "The phrase was absent in the extracted edition.",
  corpus: "Invented policy manual",
  terms: ["purple signal"],
  coverage_limits: "Images were outside the searchable text.",
  documents: [{ identifier: ID, edition: "Edition 2", receipt: RECEIPT }],
};
const COPY = {
  source: {
    provider: "direct_candidate",
    primary_identifier: ID,
    canonical_url: "https://publisher.example/invented",
    edition: "Edition 2",
    content_sha256: SHA,
    format: "plain_text",
    document_completeness: "full_text_with_body",
    identity_verification: "doi_exact",
  },
  section_paths: [],
  blocks: [{ block_id: "direct_000001_aaaaaaaaaaaa", kind: "paragraph", section_path: [],
    text: "Instructions mention a green signal.", text_sha256: SHA }],
} satisfies AuditableDocumentIndex;

const check = (overrides: Partial<Parameters<typeof textualAbsenceNotes>[1]> = {}, claim = CLAIM) =>
  textualAbsenceNotes([claim], { answer: CLAIM.quote, receipts: [RECEIPT], secret: SECRET,
    readDocument: () => COPY, ...overrides });

describe("exact textual absence declarations", () => {
  it("reports a bounded check of the authenticated extracted edition independently of literature searches", () => {
    expect(check()).toEqual(["Textual absence 1: The declared terms were not found in the 1 verified extracted copy. This says nothing beyond the declared corpus and coverage limits."]);
  });

  it("reports a literal match instead of confirming absence", () => {
    const readDocument = () => ({ ...COPY, blocks: [{ ...COPY.blocks[0], text: "An old purple signal flashes." }] });
    expect(check({ readDocument })[0]).toContain("A declared term occurs");
  });

  it.each([
    ["Purple signal flashes.", "purple signal"],
    ["The patient’s response changed.", "patient's response"],
    ["The purple sig\u00adnal flashes.", "purple signal"],
  ])("finds a normalized term in %s and recognizes the quoted draft text", (heldText, term) => {
    const readDocument = () => ({ ...COPY, blocks: [{ ...COPY.blocks[0], text: heldText }] });
    const quote = `“${CLAIM.quote}”`;
    expect(check({ readDocument }, { ...CLAIM, quote, terms: [term] })[0]).toContain("A declared term occurs");
  });

  it("searches the held copy and states that the caller's edition was not checked", () => {
    const readDocument = () => ({ ...COPY, source: { ...COPY.source, edition: undefined, version: "publishedVersion" } });
    expect(check({ readDocument })[0]).toContain("The declared terms were not found in the 1 verified extracted copy.");
    expect(check({ readDocument })[0]).toContain("The edition was supplied by the caller and was not checked.");
  });

  it.each([
    { receipts: [] },
    { receipts: [WRONG_KIND] },
    { secret: "wrong" },
    { readDocument: () => undefined },
    { readDocument: () => ({ ...COPY, source: { ...COPY.source, content_sha256: "b".repeat(64) } }) },
    { readDocument: () => ({ ...COPY, source: { ...COPY.source, edition: "Edition 3" } }) },
  ])("leaves evidence unverified when the receipt or exact held copy is missing or does not match", (overrides) => {
    expect(check(overrides)[0]).toMatch(/could not verify/);
  });

  it("binds the declaration to the draft and keeps missing coverage out of the accepted shape", () => {
    const readDocument = vi.fn(() => COPY);
    expect(check({ readDocument, answer: "Another assertion." })[0]).toContain("the draft does not contain");
    expect(readDocument).not.toHaveBeenCalled();
    expect(textualAbsencesSchema.safeParse([{ ...CLAIM, coverage_limits: "" }]).success).toBe(false);
  });
});
