import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  InMemoryResearchContributorAccessStore, RESEARCH_USE_NOTICE_VERSION,
  ResearchContributorAccessService, researchAccountReference,
} from "@askrigor/evidence-repository";
import { registerTools } from "../apps/research-mcp/src/register-tools.js";
import { finalizeResearch, plainAnswerClaimDigest } from "../apps/research-mcp/src/research-finalization-gate.js";
import {
  issueResearchReceipt, plainAnswerAccountBinding, researchTargetDigest, type ResearchReceiptClaims,
} from "../apps/research-mcp/src/research-receipts.js";

// No slot is needed by the final check; even a missing in-memory slot keeps valid signed proof.
vi.mock("../apps/research-mcp/src/source-continuation.js", async (original) => ({
  ...await original<typeof import("../apps/research-mcp/src/source-continuation.js")>(),
  isCurrentSourceRevision: (handle: string, version: string) =>
    (handle === "first" || handle === "second") && version === "current",
}));

const secret = "synthetic-source-continuation-test-secret-123456789";
const account = plainAnswerAccountBinding(secret, "synthetic-contributor");
const target = "What does the invented report say about cobalt paint?";
const changed = "What does the invented report say about indigo paint?";
const originalClaim = "The report may describe several pigments.";
const revisedClaim = "The report describes indigo.";
const registration = (overrides: ResearchReceiptClaims = {}, now = () => new Date()) => issueResearchReceipt("plain_answer", {
  acct: account, target: researchTargetDigest(target), sf: "supplied", sfr: "first", sfv: "initial",
  claims: [plainAnswerClaimDigest(originalClaim)], t: 100, ...overrides,
}, { secret, now });
const continuation = (overrides: ResearchReceiptClaims = {}) => registration({
  sfc: "1", sfv: "current", sfl: "research", claims: [plainAnswerClaimDigest(revisedClaim)], t: 300, ...overrides,
});
const read = issueResearchReceipt("literature_search", { src: "pubmed", ids: [], t: 200 }, { secret });
const page = (t: number) => issueResearchReceipt("forum_thread_read", {
  u: "d".repeat(16), v: "page", e: "0", nx: "e".repeat(16), t,
}, { secret });
const input = (receipts: string[], research_target = target) => ({
  receipts, research_target, research_depth: "deep", treatment_choice: "not_compared",
  community_evidence: "researched", key_sources: [], answer_draft: "A synthetic report about pigments.",
  absence_claims: [], scale_results: [], binary_results: [], safety_claims: [], safety_question: false,
  key_terms: [], mechanism_claims: [], recommendations: [], user_observations: [], proposed_tests: [],
});
const check = (receipts: string[], question = target, overrides = {}) => finalizeResearch({
  ...input(receipts, question), ...overrides,
}, { secret, plainAnswer: { account, note: true }, openWork: true });
const comparison = { plain_answer_comparison: [{ claim: originalClaim, outcome: "not_checked" }] };
const current = { target: researchTargetDigest(changed), fr: "1", plan: ["full_text.1"] };
const work = [{ kind: "forum_page", index: 3 }];
const pending = { later_inputs: { full_research_pending: work } };

describe("the source comparison and the current research plan", () => {
  it("compares only the original, with or without a reading receipt and in either receipt order", () => {
    for (const receipts of [[continuation(), registration()], [registration(), read, continuation()]]) {
      const result = check(receipts, target, comparison);
      expect(result.plain_answer_note).toContain(originalClaim);
      expect(result.plain_answer_note).not.toContain(revisedClaim);
      expect(result.notes?.join(" ")).toContain("Give later_inputs.source_attributions");
      expect(result.receipts_verified).toBe(receipts.length);
    }
    expect(check([continuation()]).plain_answer?.status).toBe("no_receipt");
    expect(check([registration({ t: 250 }), read, continuation()]).plain_answer?.status).toBe("after_research");
  });

  it("keeps attribution, unconfirmed tasks and authorized work after a correction without moving the comparison", () => {
    const receipts = [registration({ plan: ["method_audit.1"] }), read, continuation(current), page(400)];
    const result = check(receipts, changed, pending);
    expect(result.plain_answer?.status).toBe("other_target");
    expect(result.plain_answer?.reason).toContain("revised target");
    expect(result.plain_answer_note).toBeUndefined();
    expect(result.notes?.join(" ")).toContain("Give later_inputs.source_attributions");
    expect(result.notes?.join(" ")).toContain("Task 1 (full_text)");
    expect(result.notes?.join(" ")).not.toContain("Task 1 (method_audit)");
    expect(result.full_research_next?.work).toEqual(work);
    expect(result.finalization_receipt).toBeUndefined();

    const carry = { round_token: result.round_token, carried_state: result.carry_forward };
    expect(check(receipts, changed, carry).full_research_next?.work).toEqual(work);
    const lost = check([receipts[0]!, read, receipts[3]!], changed, carry);
    expect(lost.full_research_next?.work).toEqual([]);
    expect(lost.full_research_next?.next_step).toContain("fresh permission");
    expect(lost.full_research_next?.next_step).not.toContain("The person authorized");
    expect(lost.finalization_receipt).toBeUndefined();
    const ordinary = registration({ target: current.target, sf: undefined, sfv: undefined, sfr: undefined, fr: "1" });
    const withoutProof = check([ordinary, read, receipts[3]!], changed, { ...carry, ...comparison });
    expect(withoutProof.full_research_next?.work).toEqual([]);
    expect(withoutProof.full_research_next?.next_step).toContain("fresh permission");
    const finished = issueResearchReceipt("forum_thread_read", {
      u: "d".repeat(16), w: "e".repeat(16), v: "page", e: "1", t: 500,
    }, { secret });
    expect(check([...receipts, finished], changed, carry).full_research_next).toBeUndefined();
  });

  it("uses only fresh authorization at its real issue order and rejects missing and crossed proof, not an expired memory slot", () => {
    const original = registration({ fr: "1", plan: ["method_audit.1"] });
    const revised = continuation(current);
    const request = (before: string, after: string, order = 400) =>
      check([before, read, after, page(order)], changed, pending);
    expect(request(original, revised, 250).full_research_next).toBeUndefined();
    expect(request(original, continuation({ ...current, fr: undefined })).full_research_next).toBeUndefined();
    for (const [before, after] of [
      [registration({ sfr: "second" }), revised], [registration({ acct: "foreign" }), revised],
      [original, continuation({ ...current, acct: "foreign" })],
      [original, continuation({ ...current, sfr: "evicted" })], [original, continuation({ ...current, t: 99 })],
      [original, continuation({ ...current, sf: "ambiguous_term" })],
    ] as const) {
      const rejected = request(before, after);
      expect(rejected.full_research_next).toBeUndefined();
      expect(rejected.notes?.join(" ")).not.toContain("Task 1");
      expect(rejected.limits.join(" ")).toContain("current source plan could not be verified");
    }
    const evicted = request(original, continuation({ ...current, sfv: "old" }));
    expect(evicted.full_research_next?.work).toEqual(work);
    expect(evicted.limits.join(" ")).not.toContain("current source plan could not be verified");
    const sameTarget = check([original, read, continuation(), page(400)], target, { ...comparison, ...pending });
    expect(sameTarget.full_research_next).toBeUndefined();
    expect(sameTarget.notes?.join(" ")).not.toContain("Task 1 (method_audit)");
  });

  it("uses a first registration normally when reading could not be completed", () => {
    const first = registration({ fr: "1", plan: ["full_text.1"] });
    const result = check([first, read, page(400)], target, { ...comparison, ...pending });
    expect(result.notes?.join(" ")).toContain("Task 1 (full_text)");
    const ordinary = check([registration({ fr: "1", plan: ["full_text.1"], sfr: undefined, sfv: undefined }),
      read, page(400)], target, { ...comparison, ...pending });
    expect(result.full_research_next).toEqual(ordinary.full_research_next);
    expect(result.limits.join(" ")).not.toContain("current source plan could not be verified");
  });

  it("ignores earlier source receipts on a later ordinary target", () => {
    const ordinary = registration({ target: researchTargetDigest(changed), sf: undefined, sfr: undefined, sfv: undefined,
      t: 400, plan: ["full_text.1"] });
    const result = check([registration(), continuation(), ordinary], changed, comparison);
    expect(result.notes?.join(" ")).toContain("Task 1 (full_text)");
    expect(result.limits.join(" ")).not.toContain("current source plan could not be verified");
  });

  it("uses the latest supplied signed continuation for one handle", () => {
    const old = continuation({ sfv: "old", fr: "1", t: 300, plan: ["method_audit.1"] });
    const latest = continuation({ sfv: "new", t: 400, plan: ["full_text.1"] });
    for (const receipts of [[old, latest, registration()], [latest, old, registration()]]) {
      const result = check(receipts, target, comparison);
      expect(result.notes?.join(" ")).toContain("Task 1 (full_text)");
      expect(result.notes?.join(" ")).not.toContain("Task 1 (method_audit)");
      expect(result.limits.join(" ")).not.toContain("current source plan could not be verified");
    }
  });

  it("refuses different signed continuation versions tied at the latest issue order", () => {
    const first = continuation({ sfv: "a", fr: "1", t: 400, plan: ["method_audit.1"] });
    const second = continuation({ sfv: "b", fr: "1", t: 400, plan: ["full_text.1"] });
    for (const pair of [[first, second], [second, first]]) {
      const result = check([...pair, registration(), page(500)], target, { ...comparison, ...pending });
      expect(result.limits.join(" ")).toContain("current source plan could not be verified");
      expect(result.notes?.join(" ") ?? "").not.toContain("Task 1");
      expect(result.full_research_next).toBeUndefined();
    }
    const duplicate = check([second, second, registration()], target, comparison);
    expect(duplicate.notes?.join(" ")).toContain("Task 1 (full_text)");
    expect(duplicate.limits.join(" ")).not.toContain("current source plan could not be verified");
  });

  it("keeps signed legacy work and distinguishes a clarified term from a supplied source", () => {
    const legacy = registration({ sfr: undefined, sfv: undefined, plan: ["full_text.1"] });
    const result = check([legacy], target, comparison);
    expect(result.plain_answer_note).toContain(originalClaim);
    expect(result.notes?.join(" ")).toContain("Task 1 (full_text)");
    expect(result.notes?.join(" ")).toContain("Give later_inputs.source_attributions");
    const term = { sf: "ambiguous_term" };
    const clarified = check([registration(term), continuation(term)], target, comparison);
    expect(clarified.notes?.join(" ") ?? "").not.toContain("Give later_inputs.source_attributions");
  });
});

afterEach(() => vi.unstubAllEnvs());

it("isolates two source lanes for the same words and target and never reviews an unverified or local lane", async () => {
  const subject = "synthetic|source-continuation";
  const access = new ResearchContributorAccessService({
    store: new InMemoryResearchContributorAccessStore(),
    identitySecret: new TextEncoder().encode("synthetic-identity-for-source-continuation-123456789"),
  });
  await access.acceptFreeContributor(subject, {
    noticeVersion: RESEARCH_USE_NOTICE_VERSION, eligibleDeidentifiedResearchContributionRequired: true,
    prohibitedPrivateAndRawContentExcluded: true, proposalReviewAndNoAuthorityAcknowledged: true,
    paidPrivateAlternativeAcknowledged: true,
  });
  const key = access.accountKeyForSubject(subject);
  const acct = plainAnswerAccountBinding(secret, key);
  vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", secret);
  vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", researchAccountReference(key));
  const lane = vi.fn(async () => "light" as const);
  const review = vi.fn(async () => ({
    reviewing: { status: "reviewed" as const, review: { gaps: [], searches: 0 } }, costUsd: 0, milliseconds: 0,
  }));
  let finalize: ((input: unknown, extra?: unknown) => Promise<CallToolResult>) | undefined;
  registerTools({
    registerTool(name: string, _config: unknown, execute: typeof finalize) {
      if (name === "finalize_research") finalize = execute;
    },
  } as unknown as McpServer, { mcpSurface: "/mcp/claude", researchAccessRequired: true,
    researchContributorAccessService: access, findingsLibrary: false, researchReviewer: { enabled: true, review },
    researchPlanner: { enabled: true, lane, plan: async () => { throw new Error("Unexpected planning"); } } });
  const call = (...receipts: string[]) => finalize!({
    ...input(receipts), ...comparison, later_inputs: { asked: "What about the paint?" },
  }, { authInfo: { token: "synthetic", clientId: "synthetic", scopes: ["research:use"],
    expiresAt: Math.floor(Date.now() / 1_000) + 60, extra: { subject } } });
  const first = registration({ acct });
  const second = registration({ acct, sfr: "second" });
  const light = continuation({ acct, sfl: "light" });
  const research = continuation({ acct, sfr: "second" });
  const yesterday = () => new Date(Date.now() - 25 * 60 * 60 * 1_000);
  const expiredSource = registration({ acct }, yesterday);
  const expiredOrdinary = registration({ acct, sf: undefined, sfr: undefined, sfv: undefined, own_lane: "light" }, yesterday);
  expect((await call(first, light)).structuredContent?.plain_answer_note).toContain(originalClaim);
  expect(review).not.toHaveBeenCalled();
  await call(second, research);
  expect(review).toHaveBeenCalledTimes(1);
  await call(expiredOrdinary, second, research);
  expect(review).toHaveBeenCalledTimes(2);
  for (const receipts of [[first, research], [research], [first, continuation({ acct, sfl: undefined })],
    [expiredSource, light], [first, second, light, research], [registration(), continuation()]]) {
    const skipped = await call(...receipts);
    expect(JSON.stringify(skipped.structuredContent?.notes)).toContain("skipped its draft review");
    expect(JSON.stringify(skipped.content)).toContain("skipped its draft review");
  }
  expect(review).toHaveBeenCalledTimes(2);
  expect(lane).not.toHaveBeenCalled();
  await call(first, continuation({ acct, sfv: "old" }));
  expect(review).toHaveBeenCalledTimes(3);
  for (const receipts of [[first], [expiredSource], [expiredOrdinary, first],
    [first, continuation({ acct, target: researchTargetDigest(changed) })]]) {
    const ordinary = await call(...receipts);
    expect(JSON.stringify(ordinary.structuredContent?.notes ?? [])).not.toContain("skipped its draft review");
  }
  expect(lane).toHaveBeenCalledTimes(4);
});
