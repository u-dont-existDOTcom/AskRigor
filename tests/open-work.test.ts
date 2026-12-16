import { describe, expect, it } from "vitest";
import { finalizeResearch, type FinalizeResearchInput } from "../apps/research-mcp/src/research-finalization-gate.js";
import { discoveryQueryDigest, issueResearchReceipt, researchTargetDigest }
  from "../apps/research-mcp/src/research-receipts.js";

const secret = "synthetic-open-work-signing-secret-0123456789";
const now = () => new Date("2026-11-20T12:30:00Z");
const account = "synthetic";
const target = "Résultat inventé";
const registration = (plan: string[], acct = account) => issueResearchReceipt("plain_answer", {
  t: 1, acct, target: researchTargetDigest(target), claims: ["unused"], plan
}, { secret, now });
const query = discoveryQueryDigest(["exemple"]);
const search = (q: string) => issueResearchReceipt("literature_search", {
  t: 2, src: "pubmed", dv: "1", q, ret: 0, ids: []
}, { secret, now });
const check = (overrides: Partial<FinalizeResearchInput> = {}, openWork?: boolean) =>
  finalizeResearch({
    receipts: [], research_target: target, research_depth: "deep", treatment_choice: "not_compared",
    community_evidence: "not_relevant", not_relevant_basis: "emergency_before_triage",
    not_relevant_reason: "Synthetic fixture", key_sources: [], answer_draft: "Aucune différence.",
    absence_claims: [], scale_results: [], binary_results: [], safety_claims: [], safety_question: false,
    key_terms: [], mechanism_claims: [], recommendations: [], user_observations: [], proposed_tests: [],
    ...overrides
  }, { secret, now, plainAnswer: { note: false, account }, ...(openWork === undefined ? {} : { openWork }) });
const guidance = "Before giving a full conclusion, reconcile each required research step and earlier finding with " +
  "work you completed, a specific reason it does not apply, or an access limit and what it leaves uncertain. " +
  "A planning estimate does not close promised work.";
const pending = (result: ReturnType<typeof check>) => result.notes?.find((line) => line.startsWith(guidance));

describe("the optional list on a passing check", () => {
  it("matches the default passing result byte for byte with the switch off", () => {
    const first = check();
    const input = { round_token: first.round_token!, carried_state: first.carry_forward!,
      receipts: [registration(["study_search.1"])] };
    expect(JSON.stringify(check(input, false))).toBe(JSON.stringify(check(input)));
  });
  it("uses only the signed registration for this account and target, and the signed search query", () => {
    const plan = ["study_search.1.pubmed-" + query, "full_text.1"];
    const receipts = [registration(plan), search(discoveryQueryDigest(["autre"]))];
    const off = check({ receipts }, false);
    const result = check({ receipts }, true);
    expect(result.status).toBe(off.status);
    expect(result.round).toEqual(off.round);
    expect(result.next_steps).toEqual(off.next_steps);
    expect(result.finalization_receipt).toBe(off.finalization_receipt);
    expect(pending(result)).toBe(guidance + "\nTask 1 (study_search) lacks a matching discovery search receipt." +
      "\nTask 2 (full_text) has no matching reading receipt.");
    const read = issueResearchReceipt("full_text_read", { t: 3, id: "10.0000/example" }, { secret, now });
    expect(pending(check({ receipts: [registration(plan), search(query), read] }, true))).toBeUndefined();
    expect(pending(check({ receipts: [registration(plan, "other")] }, true))).toBeUndefined();
    expect(pending(check({ research_target: "Autre", receipts }, true))).toBeUndefined();
    expect(pending(check({ receipts: [registration(plan) + "X"] }, true))).toBeUndefined();
  });
  it("requires reading the reports after a discovery search", () => {
    const token = registration(["forum_thread.1.reddit-" + query]);
    const found = issueResearchReceipt("forum_search", { t: 2, q: query, dv: "1" }, { secret, now });
    expect(pending(check({ receipts: [token, found] }, true))).toContain("Task 1 (forum_thread) has no matching reading receipt.");
    const page = issueResearchReceipt("forum_thread_read", {
      t: 3, u: "synthetic-discovery-thread", v: "reddit", pv: "0", pa: "0", e: "1"
    }, { secret, now });
    expect(pending(check({ receipts: [token, found, page] }, true))).toBeUndefined();
  });
  it("credits the scout's population-only discovery, not an unmarked later round", () => {
    const q = researchTargetDigest(target);
    const token = registration(["video_comments.1.youtube-" + q]);
    const scout = (query: string) => issueResearchReceipt("youtube_scout", { t: 2, q: query, target: q, videos: [], open: 0 }, { secret, now });
    const read = issueResearchReceipt("youtube_comments_read", { t: 3, video: "synthetic-video" }, { secret, now });
    expect(pending(check({ receipts: [token, scout(discoveryQueryDigest([target, "lead"])), read] }, true)))
      .toContain("lacks a matching discovery search receipt");
    expect(pending(check({ receipts: [token, scout(q), read] }, true))).toBeUndefined();
  });
  it("requires distinct abstracts and a complete thread, not just the last page", () => {
    const token = registration(["abstract_screen.2", "forum_thread.1"]);
    const pubmed = (pmid: string, abs: string) => issueResearchReceipt("pubmed_record", { t: 2, pmid, abs }, { secret, now });
    const page = (pv: string) => issueResearchReceipt("forum_thread_read", {
      t: 3, u: "synthetic-thread", v: "page", pv, pa: "0", e: "1"
    }, { secret, now });
    const first = pubmed("synthetic-a", "1");
    const missing = pending(check({ receipts: [token, first, first, pubmed("synthetic-b", "0"), page("1")] }, true));
    expect(missing).toContain("Task 1 (abstract_screen) needs review.");
    expect(missing).toContain("Task 2 (forum_thread) has no matching reading receipt.");
    const covered = check({ receipts: [token, first, pubmed("synthetic-b", "1"), page("0")] }, true);
    expect(["ready", "ready_with_limits"]).toContain(covered.status);
    expect(pending(covered)).toBeUndefined();
  });
  it("reports a repeated note by its signed place, drops resolved notes and ignores a different turn", () => {
    const first = check({ user_observations: undefined }, true);
    const same = { carried_state: first.carry_forward!, round_token: first.round_token! };
    expect(pending(check({ ...same, user_observations: undefined }, true))).toMatch(/Note \d+ .*user_observations is missing/u);
    expect(pending(check(same, true)) ?? "").not.toContain("user_observations is missing");
    expect(pending(check({ carried_state: same.carried_state, user_observations: undefined }, true))).toBeUndefined();
    expect(pending(check({ ...same, carried_state: same.carried_state + "X" }, true))).toBeUndefined();
    expect(pending(check({ ...same, user_observations: undefined }, false))).toBeUndefined();
  });
  it("returns no list for an empty check, caps a list at eight and never adds it to a failing result", () => {
    expect(pending(check({}, true))).toBeUndefined();
    expect(pending(check({ receipts: [registration(["other.1"])] }, true))).toBeUndefined();
    const receipts = [registration(Array(12).fill("full_text.1"))];
    const result = check({ receipts }, true);
    expect(pending(result)?.split("\n")).toHaveLength(10);
    expect(pending(result)).toMatch(/\nand 4 more\.$/u);
    const failed = check({ receipts, key_sources: [{ id: "10.0000/missing", status: "validated" }] }, true);
    expect(failed.status).toBe("not_ready");
    expect(JSON.stringify(failed)).not.toContain(guidance);
  });
});
