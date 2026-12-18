import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { benchmarkComparisonSchema, benchmarkNotes } from "../apps/research-mcp/src/benchmark-comparison.js";
import { finalizeResearch, type FinalizeResearchInput, type FinalizeResearchOutput } from "../apps/research-mcp/src/research-finalization-gate.js";
import { createAskRigorServer } from "../apps/research-mcp/src/server.js";
import { atlasLookupFixture } from "./helpers/atlas-lookup-fixture.js";

const secret = "benchmark-comparison-fixture-0123456789";
const target = "Does a recent jump in detection make the first tool more reliable?";
const products = ["Detector A+", "Detector B"];
const commercial = { status: "required" as const, products };
const sample = {
  total: 317, negative_controls: false, periods_matched: false,
  rows: [
    { product: products[0], hits: 256, percent: "80.76", recount: 256, rescored: 197 },
    { product: products[1], hits: 243, percent: "76.66", recount: 243, rescored: 209 },
  ],
};
type TestSet = NonNullable<FinalizeResearchInput["benchmark_comparison"]>[number];
type ReviewSearch = NonNullable<FinalizeResearchInput["community_searches"]>[number];
const site = { name: "Independent reviews", platform: "review_site" as const };
function reviews(names: string[]): ReviewSearch {
  return {
    community: site.name, platform: site.platform, queries: ["ratings"], threads_read: [{ url: "https://reviews.example/results" }],
    review_corpora: names.map((product) => ({ product, reviews_shown: 8, reviews_read: 8, selection: "all",
      item_identity: { exact_product: 8, variant_unresolved: 0, other_variant_excluded: 0 },
      outcome_search: { queries: ["user experience"], directions: ["benefit", "no_effect", "adverse"] } })),
    benefit_reports: "One positive report.", no_effect_reports: "Some found no benefit.",
    adverse_reports: "Users report lost access.", effect_on_answer: "Unverified customer reports only.",
  };
}
const notes = (set: TestSet, names = products) => benchmarkNotes({
  commercial_review_applicability: { status: "required", products: names },
  community_evidence: "researched", benchmark_comparison: [set],
}, [reviews(names)]).map((note) => note.text);
const stable = { ...sample, periods_matched: null, negative_controls: true,
  rows: sample.rows.map((row) => ({ ...row, rescored: row.hits })) };
function request(comparison: unknown, search: ReviewSearch = reviews([products[0]])) {
  return {
    receipts: [atlasLookupFixture(target, { secret })], research_target: target, key_sources: [],
    community_evidence: "researched", commercial_review_applicability: commercial,
    principal_communities: [site], community_searches: [search], safety_question: false,
    treatment_choice: "not_compared", absence_claims: [], scale_results: [], binary_results: [],
    user_observations: [], proposed_tests: [], key_terms: [], mechanism_claims: [], recommendations: [],
    safety_claims: [], shopping: { status: "not_requested" },
    answer_draft: "Detector A+ caught 256 of 317 outputs (80.76%). Detector B caught 243 (76.66%).",
    later_inputs: { ...(comparison === undefined ? {} : { benchmark_comparison: comparison }), findings_save: "off" },
  };
}

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("matched product benchmarks", () => {
  it("flags changed inputs, missing negative controls and an order reversal independently", () => {
    expect(notes(sample)).toEqual([expect.stringContaining("changes order"), expect.stringContaining("negative controls"),
      expect.stringContaining("without a confirmed match")]);
    expect(notes(stable)).toEqual([]);
  });

  it("transfers to spam filters and notices a tie even with large numbers of messages", () => {
    const names = ["Courrier direct", "Filtre local"];
    const rows = names.map((product, i) => ({ product, hits: 100001 + i, recount: 100001 + i, rescored: 100000 }));
    expect(notes({ ...stable, total: 200000, rows }, names)).toEqual([expect.stringContaining("order or tie")]);
  });

  it("catches one item and a wrong percentage even with plausible totals, withholding the disputed order", () => {
    const [a, b] = sample.rows;
    expect(notes({ ...stable, rows: [{ ...a, recount: a.hits + 1 }, { ...b, percent: "76.7" }] }))
      .toEqual([expect.stringContaining("disagrees with the recount")]);
    expect(notes({ ...stable, rows: [{ ...a, percent: "80.8" }, { ...b, percent: "76.70" }] }))
      .toEqual([expect.stringContaining("percentage inconsistent")]);
    expect(notes({ ...stable, rows: [{ ...a, rescored: 398 }, b] })).toEqual([expect.stringContaining("above")]);
  });

  it("uses the exact rounding interval, including ties, and preserves unavailable counts", () => {
    const rows = products.map((product, i) => ({ product, hits: 1, percent: String(12 + i), recount: 1, rescored: 1 }));
    expect(notes({ ...stable, total: 8, rows })).toEqual([]);
    expect(notes({ ...stable, total: 8, rows: [{ ...rows[0], recount: null, rescored: null }, rows[1]] }))
      .toEqual([expect.stringContaining("lacks a complete recount"), expect.stringContaining("alternative scoring")]);
  });

  it("checks the draft separately from the table, retaining printed precision and other scripts", () => {
    const check = (answer_draft: string) => finalizeResearch({ ...request([sample]), answer_draft }, { secret });
    expect(check("A 80,76 % B ٧٦٫٦٦٪").notes?.join(" ")).toContain("changes order");
    for (const text of ["A 80.760% B 76.66%", "A 256 of 317 (83.1%) B 76.66%"]) {
      const result = check(text);
      expect(result.notes?.join(" ")).toContain("missing at that precision");
      expect(result.notes?.join(" ")).not.toContain("changes order");
    }
  });

  it("refuses zero denominators, negative counts and out-of-range percentages without inventing data", () => {
    for (const bad of [{ ...sample, total: 0 }, { ...sample, total: 4.5 },
      ...[{ percent: "101" }, { percent: "1e1" }, { hits: -1 }].map((patch) =>
        ({ ...sample, rows: [{ ...sample.rows[0], ...patch }, sample.rows[1]] }))]) {
      expect(benchmarkComparisonSchema.safeParse([bad]).success).toBe(false);
    }
    const rejected = finalizeResearch(request([{ ...sample, total: 0 }]), { secret });
    expect(rejected.notes?.join(" ")).toContain("benchmark_comparison");
    expect(rejected.notes?.join(" ")).not.toContain("changes order");
  });

  it("distinguishes exact reviews from similar labels, unresolved items and inaccessible pages", () => {
    const check = (search: ReviewSearch) => finalizeResearch(request([stable], search), { secret }).notes?.join(" ");
    expect(check(reviews(products))).not.toContain("No matching exact-product reviews");
    expect(check(reviews(["Detector A", products[1]]))).toContain("product positions 1.");
    const other = { ...sample, rows: [sample.rows[0], { ...sample.rows[1], product: "Unknown" }] };
    expect(notes(other)).toContainEqual(expect.stringContaining("distinct product labels"));
    expect(notes(other).join(" ")).not.toContain("changes order");
    const variant = reviews(products);
    variant.review_corpora![1].item_identity = { exact_product: 0, variant_unresolved: 8, other_variant_excluded: 0 };
    expect(check(variant)).toContain("product positions 2.");
    const blocked = { ...reviews([]), threads_read: [], review_corpora: undefined,
      access_boundary: "login_required" as const, url: "https://reviews.example/" };
    const limited = finalizeResearch(request([stable], blocked), { secret });
    expect(limited.notes?.join(" ")).toContain("access or scope limit");
    expect(limited.limits.join(" ")).toContain("login");
  });

  it("one product's reviews cannot cover its competitor even when the optional score table is absent", () => {
    expect(finalizeResearch(request(undefined), { secret }).notes?.join(" ")).toContain("product positions 2.");
    expect(finalizeResearch({ ...request([stable]), principal_communities: [] }, { secret }).notes?.join(" "))
      .toContain("product positions 1, 2.");
  });

  it("a calculation without a real-world product decision adds no review or benchmark request", () => {
    const result = finalizeResearch({ ...request(undefined), research_target: "What is one eighth as a percent?",
      answer_draft: "12.5%.", principal_communities: [], community_searches: [],
      receipts: [atlasLookupFixture("What is one eighth as a percent?", { secret })],
      commercial_review_applicability: { status: "not_applicable", reason: "Pure arithmetic." },
      community_evidence: "not_relevant", question_about: "other", not_relevant_basis: "no_real_world_outcome",
      not_relevant_reason: "Pure arithmetic." }, { secret });
    expect(result.notes?.join(" ") ?? "").not.toMatch(/benchmark|buyer reviews/i);
  });

  it("advises on the registered tool without creating any blocking step or claiming the reports prove fraud", async () => {
    vi.stubEnv("ASKRIGOR_YOUTUBE_CONTINUATION_SECRET", secret);
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", secret);
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("Offline fixture"); }));
    const server = createAskRigorServer("standard", { researchAccessRequired: false, findingsLibrary: false });
    const client = new Client({ name: "benchmark-fixture", version: "1.0.0" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    try {
      await server.connect(b);
      await client.connect(a);
      const check = async (value: unknown) => {
        const response = await client.callTool({ name: "finalize_research", arguments: request(value) });
        expect(response.isError).not.toBe(true);
        return response.structuredContent as FinalizeResearchOutput;
      };
      const filterNames = ["Filter X", "Filter Y"];
      const spamTarget = "Which filter catches more spam on the same messages?";
      const spam = await client.callTool({ name: "finalize_research", arguments: {
        ...request([{ ...sample, periods_matched: null, rows: sample.rows.map((row, i) =>
          ({ ...row, product: filterNames[i] })) }], reviews(filterNames)),
        research_target: spamTarget, receipts: [atlasLookupFixture(spamTarget, { secret })],
        commercial_review_applicability: { status: "required", products: filterNames },
        answer_draft: "Filter X caught 80.76% of spam. Filter Y caught 76.66%.",
      } });
      expect(spam.isError).not.toBe(true);
      const filterNotes = (spam.structuredContent as FinalizeResearchOutput).notes?.join(" ");
      expect(filterNotes).toContain("changes order");
      expect(filterNotes).toContain("negative controls");
      expect(filterNotes).not.toContain("product positions");
      const baseline = await check(undefined);
      const result = await check([sample]);
      expect(result.status).toMatch(/^ready/);
      expect(result.status).toBe(baseline.status);
      expect(result.next_steps).toEqual([]);
      expect(result.finalization_receipt).toEqual(expect.any(String));
      expect(result.notes?.join(" ")).toContain("changes order");
      expect(result.notes?.join(" ")).toContain("product positions 2.");
      expect(result.notes?.join(" ")).not.toContain("fraud");
      const malformed = await check([{ ...sample, rows: [{ ...sample.rows[0], percent: "101" }, sample.rows[1]] }]);
      expect(malformed.notes?.join(" ")).toContain("whole benchmark_comparison was set aside");
      expect(malformed.notes?.join(" ")).not.toContain("changes order");
      expect(malformed.status).toBe(baseline.status);
    } finally { await client.close(); await server.close(); }
  });
});
