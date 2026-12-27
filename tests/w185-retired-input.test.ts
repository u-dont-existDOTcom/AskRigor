import { describe, expect, it } from "vitest";
import { finalizeResearch } from "../apps/research-mcp/src/research-finalization-gate.js";
import { issueResearchReceipt } from "../apps/research-mcp/src/research-receipts.js";
import { withCommunitySkip } from "./helpers/community-skip.js";

const doi = "10.1000/cloud";
const secret = "synthetic-balance-trial-secret-0123456789";
const now = () => new Date("2026-12-01T12:00:00Z");
const options = { secret, now };
const unseen = "temps perdu pendant la migration";
const declaration = {
  applies: true, outcomes: [{ outcome: unseen, kind: "unwanted", state: "not_searched" }],
  sources: [{ id: doi, side: "benefit" }], nonaction: "not_searched", same_group: "not_available",
};
const call = (balance: unknown, audit = true) => withCommunitySkip({
  research_target: "Moving a database", answer_draft: "The [report](https://doi.org/10.1000/cloud) measures uptime.",
  receipts: audit ? [issueResearchReceipt("study_audit", { doi, content: "a".repeat(16) }, options)] : [],
  research_depth: "deep", treatment_choice: "not_compared", community_evidence: "not_relevant",
  not_relevant_basis: "no_real_world_outcome", question_about: "other",
  not_relevant_reason: "Synthetic fixture isolates the comparison.", safety_question: false, safety_claims: [],
  key_sources: [{ id: doi, status: "validated", read_depth: "full_text_audited", answer_marker: "report", funding: "no_stake_found" }],
  later_inputs: { ...(balance === undefined ? {} : { balance }),
    source_reading: [{ source: doi, reading: "full_text_audited", quote: "report" }] },
});

describe("W185 retired declaration compatibility", () => {
  it("does not change an ordinary result when disabled, even for a malformed declaration", () => {
    // The first call creates a random turn ID. Replay the same previous round so the signed results can match.
    const round_token = finalizeResearch(call(undefined), options).round_token;
    expect(round_token).toBeTruthy();
    const rerun = (value: unknown) => JSON.stringify(finalizeResearch({ ...call(value), round_token }, options));
    const before = rerun(undefined);
    for (const value of [declaration, null, false, { for: 1, against: 2 }, { applies: true, for: 1, against: 2 }]) expect(rerun(value)).toBe(before);
  });

});
