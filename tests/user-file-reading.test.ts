import { describe, expect, it } from "vitest";
import { finalizeResearch, findingsCardRequested, resolvedEvidenceOf } from "../apps/research-mcp/src/research-finalization-gate.js";
import { issueResearchReceipt } from "../apps/research-mcp/src/research-receipts.js";
import { evidenceExplorerPanel } from "../apps/research-mcp/src/evidence-explorer.js";
import { isFundingLimit } from "../apps/research-mcp/src/study-funding.js";

const DOI = "10.1000/example";
const otherDoi = "10.1000/other";
const title = "Invented published paper";
const options = { secret: "invented-user-file-test-secret-not-real", now: () => new Date("2026-12-27T12:00:00Z") };
const record = issueResearchReceipt("doi_resolution", { doi: DOI, published_title: title }, options);
const lead = issueResearchReceipt("full_text_lead", { doi: DOI, state: "PAYWALL_OR_LOGIN_REQUIRED" }, options);
const failure = issueResearchReceipt("full_text_route_failure", {
  doi: DOI, routes: ["europe_pmc"], http: ["500"], state: "PROVIDER_UNAVAILABLE", t: "1"
}, options);
const fullRead = issueResearchReceipt("full_text_read", { doi: DOI, content: "b".repeat(16) }, options);
const words = "Full article read in this chat from your file; not checked by AskRigor";
const fileFundingLimit = "AskRigor didn't check who paid for \"Invented study\" (10.1000/example). " +
  "What the answer says about that from your file is the AI's own reading.";
const draft = (note: string) => "[Invented study](https://doi.org/" + DOI + ") (" + note + "). The invented result was 12 units.";
function call({ note = words, depth = "full_text_read", reading = "user_file", quote = note,
  receipts = [record, lead], id = DOI, status = "lead_only", funding = "not_checked",
  second = false, source = id }: {
    note?: string; depth?: string; reading?: string; quote?: string; receipts?: string[];
    id?: string; status?: string; funding?: string; second?: boolean; source?: string;
  } = {}) {
  const answer = draft(note) + (second ? " The public copy was independently read in full." : "");
  return { research_target: "Interpret an invented experiment", research_depth: "first_pass",
    community_evidence: "not_relevant", not_relevant_basis: "no_real_world_outcome",
    not_relevant_reason: "The request is to interpret an invented table.", question_about: "other",
    treatment_choice: "not_compared", receipts, answer_draft: answer,
    later_inputs: { key_sources: [{ id, status, read_depth: depth, answer_marker: "Invented study", funding }],
      source_reading: [{ source, reading, quote }, ...(second ? [
        { source, reading: "full_text_read", quote: "The public copy was independently read in full." }
      ] : [])] } };
}
describe("a chat file of a publicly registered paper", () => {
  it.each([
    ["full_text_read", words],
    ["partial_text", "Pages read from your file; remaining pages not read; not checked by AskRigor"],
    ["full_text_read", "Article and appendix table S1 read in this chat from your files; not checked by AskRigor"],
    ["full_text_read", "Full article read in this chat from your file; the supplement is for a different paper; I did not use it"],
    ["abstract_only", "Résumé lu dans ce chat à partir de votre fichier; non vérifié par AskRigor"]
  ])("reports %s without treating the file as a receipt", (depth, note) => {
    const result = finalizeResearch(call({ depth, note }), { ...options, findings: "offer", evidenceExplorer: new WeakMap() });
    expect(result.status).toBe("ready_with_limits");
    expect(result.checked_answer).toBe(draft(note));
    expect(result.sources.validated).toEqual([]);
    expect(result.source_reading).toMatchObject([{ source: DOI, reading: "metadata_only", shown: true }]);
    expect(result.user_file_readings).toMatchObject([{ source: DOI, depth, registered_title: title, shown: false }]);
    expect(result.reading_summary).toMatchObject({ full_text: 0, audited: 0, record_only: 1 });
    expect(result.limits).toContain(fileFundingLimit);
    expect(result.limits.join(" ")).not.toContain("Who paid wasn't checked for");
    expect(findingsCardRequested(result)).toBe(false);
    const panel = evidenceExplorerPanel(resolvedEvidenceOf(result)!);
    expect(panel.plain_text).toContain("from your file");
    expect(panel.plain_text).toContain(title);
    expect(panel.rows[0]?.depth).toBe("other");
  });
  it.each([
    ["states who paid", " The Invented Foundation funded the experiment."],
    ["does not discuss funding", ""]
  ])("uses the same panel-only funding limit when the answer %s", (_case, fundingWords) => {
    const input = call();
    const answer = input.answer_draft + fundingWords;
    const result = finalizeResearch({ ...input, answer_draft: answer }, options);
    expect(result.status).toBe("ready_with_limits");
    expect(result.checked_answer).toBe(answer);
    expect(result.limits.filter(isFundingLimit)).toEqual([fileFundingLimit]);
    expect(isFundingLimit(fileFundingLimit)).toBe(true);
  });
  it("offers the file route on the ordinary full-read refusal even without a file declaration or registered title", () => {
    const plain = issueResearchReceipt("doi_resolution", { doi: DOI }, options);
    const result = finalizeResearch(call({ receipts: [plain, lead], reading: "full_text_read", note: "Full text read" }), options);
    expect(result.status).toBe("not_ready");
    expect(result.next_steps.join(" ")).toContain("If the person gave you this paper as a file in this chat, call resolve_doi for its DOI with later_inputs.user_file: true and follow its result.");
    expect(result.user_file_readings).toBeUndefined();
  });
  it("accepts one failed public attempt, but not no attempt or an attempt on another DOI", () => {
    expect(finalizeResearch(call({ receipts: [record, failure] }), options).status).toBe("ready_with_limits");
    for (const receipts of [[record], [record, issueResearchReceipt("full_text_lead", {
      doi: otherDoi, state: "PAYWALL_OR_LOGIN_REQUIRED"
    }, options)]]) {
      const result = finalizeResearch(call({ receipts }), options);
      expect(result.status).toBe("not_ready");
      expect(result.user_file_readings).toBeUndefined();
    }
  });
  it("does not replace real reading evidence and lists both reports", () => {
    const result = finalizeResearch(call({ receipts: [record, fullRead], second: true }), {
      ...options, evidenceExplorer: new WeakMap()
    });
    expect(result.status).toBe("ready_with_limits");
    expect(result.source_reading).toMatchObject([{ reading: "full_text_read", shown: true }]);
    expect(result.user_file_readings).toMatchObject([{ shown: false, registered_title: title }]);
    const row = evidenceExplorerPanel(resolvedEvidenceOf(result)!).rows[0]!;
    expect(row.depth).toBe("full_text");
    expect(row.reported).toHaveLength(2);
    expect(row.reported[1]).toContain("from your file");
  });
  it("refuses to sign a submitted card resting on the file alone", () => {
    const input = call();
    const result = finalizeResearch({ ...input, later_inputs: { ...input.later_inputs, findings_card: {
      question: "What did the invented experiment find?", usual_answer: "The result was unknown.",
      findings: [{ claim: "The invented result was 12 units.", answer_quote: "The invented result was 12 units.",
        applies_to: "Invented experiment", certainty: "low", sources: [DOI],
        why_not_usual: "It reports an invented result.", what_would_change_it: "A different result.", tags: [] }],
      public_value: { scope: "public", who_else: "Readers of experiments", what_it_changes: "Interpreting the result" }
    } } }, { ...options, findings: "save" });
    expect(result.findings_card.status).toBe("rejected");
    expect(result.findings_card.problems.join(" ")).toContain("did not verify");
    expect(findingsCardRequested(result)).toBe(false);
  });
  it.each([
    { reading: "full_text_read" },
    { quote: "not in the draft" },
    { source: otherDoi },
    { receipts: [issueResearchReceipt("doi_resolution", { doi: DOI }, options), lead] },
    { id: "Invented private file", source: "Invented private file", receipts: [] },
    { status: "validated" },
    { funding: "lesser_tie" }
  ])("rejects an unsupported or overclaiming declaration: %j", changes => {
    expect(finalizeResearch(call(changes), options).status).toBe("not_ready");
  });
});
