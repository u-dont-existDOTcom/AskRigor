import { describe, expect, it } from "vitest";
import { balanceLimits, finalizeResearch, meaningJudgeSourceOf } from "../apps/research-mcp/src/research-finalization-gate.js";
import { issueResearchReceipt, verifyResearchReceipt } from "../apps/research-mcp/src/research-receipts.js";
import { withCommunitySkip } from "./helpers/community-skip.js";

const doi = "10.1000/cloud";
const other = "10.1000/backup";
const secret = "synthetic-balance-trial-secret-0123456789";
const now = () => new Date("2026-12-01T12:00:00Z");
const options = { secret, now };
const trial = { ...options, sameDepth: true };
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
const checked = [{ source: doi, reading: "full_text_read" }, { source: other, reading: "abstract_only" }] as const;
const keys = [{ id: doi }, { id: other }];

describe("the development reading comparison", () => {
  it("does not change an ordinary result when disabled, even for a malformed declaration", () => {
    // The first call creates a random turn ID. Replay the same previous round so the signed results can match.
    const round_token = finalizeResearch(call(undefined), options).round_token;
    expect(round_token).toBeTruthy();
    const rerun = (value: unknown) => JSON.stringify(finalizeResearch({ ...call(value), round_token }, options));
    const before = rerun(undefined);
    for (const value of [declaration, null, false]) expect(rerun(value)).toBe(before);
  });

  it("leaves all stopping checks and the round alone, including when the receipt is missing", () => {
    for (const audit of [true, false]) {
      const raw = call(declaration, audit);
      const before = finalizeResearch(raw, options);
      const result = finalizeResearch(raw, trial);
      expect(result.next_steps).toEqual(before.next_steps);
      expect(result.next_step_kinds).toEqual(before.next_step_kinds);
      expect(result.round).toEqual(before.round);
      expect(result.limits.slice(before.limits.length)).toEqual([
        `Reading behind each side: benefits, ${audit ? 1 : 0} of 1 sources read in full; harms, 0 of 0 read in full.`,
        "No source in this answer is listed as evidence on harms.",
        ...(audit ? ["The harm side rests on fewer sources read in full (0) than the benefit side (1)."] : []),
        "Not searched: temps perdu pendant la migration.", "Doing nothing was not searched as an option.",
        "The answer has no benefit and harm figures for the same group and period.",
      ]);
      if (audit) {
        expect(result.status).toBe("ready_with_limits");
        expect(JSON.stringify(meaningJudgeSourceOf(result))).not.toContain(unseen);
        const receipt = verifyResearchReceipt(result.finalization_receipt!, options);
        expect(receipt.ok).toBe(true);
        expect(JSON.stringify(receipt)).not.toContain(unseen);
        expect(JSON.stringify({ ...result, limits: [] })).not.toContain(unseen);
      } else expect(result.status).toBe("not_ready");
    }
  });

  it("requests missing or malformed information without stopping a pass", () => {
    // The ordinary no-real-world-outcome skip itself yields a limit; use the established
    // synthetic pre-triage path so an unrelated limit cannot conceal a status regression.
    const readyCall = (balance: unknown) => ({
      ...call(balance),
      research_target: "Synthetic urgent outage before triage",
      not_relevant_basis: "emergency_before_triage" as const,
      not_relevant_reason: "Synthetic emergency fixture.",
      answer_draft: "The [report](https://doi.org/10.1000/cloud) measures uptime.",
    });
    const baseline = finalizeResearch(readyCall(undefined), options);
    expect(baseline).toMatchObject({ status: "ready", limits: [] });
    const result = finalizeResearch(readyCall(undefined), trial);
    expect(result).toMatchObject({ status: "ready", limits: [] });
    expect(result.notes?.at(-1)).toBe("Declare later_inputs.balance: applies true or false; when false, a one-line reason. When true: outcomes, each with kind wanted or unwanted and state found, none_found or not_searched; sources, each a key_sources id with side benefit, harm or both; nonaction searched, not_searched or not_applicable; same_group given, not_available or not_applicable.");
    const bad = finalizeResearch(readyCall({ ...declaration, outcomes: [] }), trial);
    expect(bad).toMatchObject({ status: "ready", limits: [] });
    expect(bad.notes?.at(-1)).toContain("later_inputs.balance.outcomes");
    const valid = finalizeResearch(readyCall(declaration), trial);
    expect(valid.status).toBe("ready_with_limits");
    expect(valid.limits.length).toBeGreaterThan(0);
    expect(balanceLimits({ applies: false, reason: "Définition" }, keys, checked)).toEqual({
      limits: ["The AI declared that this rule does not apply: Définition."], notes: [],
    });
  });

  it("counts distinct keys, including a shared source on each side and no unknown source", () => {
    const compare = (sources: { id: string; side: string }[]) => balanceLimits({
      ...declaration, sources, outcomes: [{ outcome: "cost", kind: "wanted", state: "found" }],
      nonaction: "searched", same_group: "given",
    }, keys, checked);
    expect(compare([])).toEqual({
      limits: [
        "Reading behind each side: benefits, 0 of 0 sources read in full; harms, 0 of 0 read in full.",
        "No source in this answer is listed as evidence on harms.", "No source in this answer is listed as evidence on benefits.",
      ], notes: [],
    });
    expect(compare([{ id: doi, side: "both" }, { id: "doi:" + doi, side: "benefit" }, { id: other, side: "harm" }]))
      .toEqual({ limits: ["Reading behind each side: benefits, 1 of 1 sources read in full; harms, 1 of 2 read in full."], notes: [] });
    expect(compare([{ id: doi, side: "harm" }, { id: other, side: "benefit" }, { id: "missing", side: "both" }]).limits)
      .toEqual(["Reading behind each side: benefits, 0 of 1 sources read in full; harms, 1 of 1 read in full.",
        "The benefit side rests on fewer sources read in full (0) than the harm side (1)."]);
    expect(compare([{ id: "missing", side: "both" }]).notes)
      .toEqual(["later_inputs.balance.sources names missing, which key_sources does not list."]);
    const unknown = finalizeResearch(call({ ...declaration, sources: [{ id: "missing", side: "both" }] }), trial);
    expect(unknown.notes).toContain("later_inputs.balance.sources names missing, which key_sources does not list.");
    expect(unknown.limits.join(" ")).not.toContain("missing");
  });

  it("uses settled readings and checks the declaration only for a reading through another tool", () => {
    for (const [reading, depth, count] of [
      ["full_text_audited", "abstract_only", 1], ["atlas_checked", "atlas_checked", 1],
      ["partial_text", "full_text_read", 0], ["other_tool", "full_text_read", 1],
      ["other_tool", "partial_text", 0], ["search_copy_read", "full_text_read", 0],
    ] as const) {
      expect(balanceLimits(declaration, [{ id: doi, read_depth: depth }], [{ source: doi, reading }]).limits[0])
        .toContain(`benefits, ${count} of 1`);
    }
  });
});
