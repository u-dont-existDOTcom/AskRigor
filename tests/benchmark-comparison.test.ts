import { readFileSync } from "node:fs";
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
const stable = { ...sample, periods_matched: null, negative_controls: false,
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
    expect(notes(sample)).toEqual([expect.stringContaining("raw order"), expect.stringContaining("negative controls"),
      expect.stringContaining("without a confirmed match")]);
    expect(notes(stable)).toEqual([expect.stringContaining("negative controls")]);
  });

  it("makes a one-message difference and rescored tie visible without pretending to compute uncertainty", () => {
    const names = ["Courrier direct", "Filtre local"];
    const rows = names.map((product, i) => ({ product, hits: 100001 + i, recount: 100001 + i, rescored: 100000 }));
    const finding = notes({ ...stable, total: 200000, rows }, names)[0]!;
    expect(finding).toContain("-1 to 0 catches on 200000");
    expect(finding).toContain("A tie does not establish a strict lead");
    expect(finding).toContain("If uncertainty spans a tie, or, when missing, a plausible error could close the gap");
    expect(finding).toContain("leave the order unresolved");
    expect(finding).toContain("paired uncertainty");
  });

  it("reports a large reversal without automatically withholding a lead merely because uncertainty is missing", () => {
    const rows = [{ product: "A", hits: 950, recount: 950, rescored: 600 },
      { product: "B", hits: 600, recount: 600, rescored: 950 }];
    const finding = notes({ ...stable, total: 1000, rows }, ["A", "B"])[0]!;
    expect(finding).toContain("350 to -350 catches on 1000");
    expect(finding).toContain("The observed order depends on the scoring rule");
    expect(finding).toContain("Unreported uncertainty is a limit to state, not by itself a reason to withhold a lead");
    expect(finding).toContain("Without item-level results, bound paired sampling uncertainty by the maximum possible disagreements the counts allow; shared-source dependence may widen it.");
    expect(finding).toContain("A lead that clears a tie at the bound stands against paired sampling uncertainty; failure at the bound alone does not make it unresolved, so judge and state how plausible that much disagreement is.");
    expect(finding).not.toContain("missing uncertainty");
    expect(finding).not.toContain("leader is unresolved from totals alone");
    expect(finding).toContain("If uncertainty spans a tie, or, when missing, a plausible error could close the gap");
  });

  it.each([[950, 900, 1000, 150], [256, 243, 317, 135], [550, 490, 1000, 960]])(
    "prints exact maximum possible disagreements for %i vs %i on %i items", (a, b, total, max) => {
      const rows = [{ product: "A", hits: a, recount: a, rescored: b }, { product: "B", hits: b, recount: b, rescored: a }];
      const finding = notes({ ...stable, total, rows }, ["A", "B"]).find(n => n.includes("raw order"))!;
      expect(finding).toContain(`Maximum possible differing items on the ${total}-item set (original, alternative): rows 1 and 2, ${max}, ${max}.`);
    });

  it("uses the valid recount for the original bound and the separate rescored count for the alternative", () => {
    const finding = notes({ ...sample, rows: [{ ...sample.rows[0]!, hits: 255 }, sample.rows[1]!] })
      .find(n => n.includes("raw order"))!;
    expect(finding).toContain("Maximum possible differing items on the 317-item set (original, alternative): rows 1 and 2, 135, 228.");
  });

  it("documents the conditional ranking and the common-denominator boundary", () => {
    const docs = readFileSync(new URL("../docs/final-check.md", import.meta.url), "utf8");
    const section = docs.slice(docs.indexOf("## Classifier benchmarks"), docs.indexOf("## Reading depth on benefits and harms"));
    expect(section).toContain("Unreported uncertainty is a limit to state, not by itself a reason to withhold a lead.");
    expect(section).toContain("maximum possible disagreements the counts allow: for catches a and b on the same n items, the maximum is min(a+b, 2n−a−b). Shared-source dependence may widen uncertainty");
    expect(section).toContain("A lead that clears a tie at the bound stands against paired sampling uncertainty; failure at the bound alone does not make it unresolved, so judge and state how plausible that much disagreement is.");
    expect(section).not.toContain("missing uncertainty");
    expect(section).toContain("The order is unresolved if uncertainty spans a tie, or, when missing, a plausible error could close the gap.");
    expect(section).not.toContain("Marginal counts alone leave the leader unresolved.");
    expect(section).toContain("Use one period per set when ranking products.");
    expect(section).toContain("The table cannot declare different totals within one set");
    expect(section).toContain("A single product compared across periods with different totals stays outside this table's arithmetic");
  });

  const diagnostics = (set: TestSet) => notes(set).filter((text) => !text.includes("no negative controls"));

  it("checks counts and percentages separately from rescoring", () => {
    const [a, b] = sample.rows;
    expect(diagnostics({ ...stable, rows: [{ ...a, recount: a.hits + 1 }, { ...b, percent: "76.7" }] }))
      .toEqual([expect.stringContaining("disagrees with the recount"), expect.stringContaining("using the recount, 14 to -12")]);
    expect(diagnostics({ ...stable, rows: [{ ...a, percent: "80.8" }, { ...b, percent: "76.70" }] }))
      .toEqual([expect.stringContaining("If these counts and total are right, 243 of 317 gives 76.66% at that precision; otherwise correct the table."), expect.stringContaining("raw order")]);
    expect(diagnostics({ ...stable, rows: [{ ...a, rescored: 398 }, b] })).toEqual([expect.stringContaining("above")]);
  });

  it("uses the exact rounding interval, including ties, and preserves unavailable counts", () => {
    const rows = products.map((product, i) => ({ product, hits: 1, percent: String(12 + i), recount: 1, rescored: 1 }));
    expect(diagnostics({ ...stable, total: 8, rows })).toEqual([]);
    expect(diagnostics({ ...stable, total: 8, rows: [{ ...rows[0], recount: null, rescored: null }, rows[1]] }))
      .toEqual([expect.stringContaining("lacks a complete recount"), expect.stringContaining("alternative scoring")]);
  });

  it("checks the draft separately from the table, retaining printed precision and other scripts", () => {
    const check = (answer_draft: string) => finalizeResearch({ ...request([sample]), answer_draft }, { secret });
    expect(check("A 80,76 % B ٧٦٫٦٦٪").notes?.join(" ")).toContain("raw order");
    for (const text of ["A 80.760% B 76.66%", "A 256 of 317 (83.1%) B 76.66%"]) {
      const result = check(text);
      expect(result.notes?.join(" ")).toContain("missing at that precision");
      expect(result.notes?.join(" ")).toContain("If these counts and total are right, 256 of 317 gives 80.76%; otherwise correct the table.");
      expect(result.notes?.join(" ")).toContain("raw order");
    }
  });

  it("preserves the raw change on the first passing check beside a label or precision correction", () => {
    const rows = [
      { product: "Detector A v3", hits: 83, recount: 83, percent: "83", rescored: 64 },
      { product: "Detector B", hits: 78, recount: 78, percent: "78", rescored: 69 },
    ];
    const input = request([{ ...stable, total: 100, rows }], reviews(["Detector A", "Detector B"]));
    const result = finalizeResearch({ ...input, commercial_review_applicability: {
      status: "required", products: ["Detector A", "Detector B"] },
      answer_draft: "Detector A caught 83.0%. Detector B caught 78%." }, { secret });
    expect(result.status).toMatch(/^ready/);
    expect(result.next_steps).toEqual([]);
    const advice = result.notes?.join(" ");
    for (const words of ["product label missing", "missing at that precision", "raw order", "5 to -5 catches",
      "item disagreements", "all rules tried", "regardless of who benefits", "calibration", "false positives"]) {
      expect(advice).toContain(words);
    }
    expect(notes({ ...sample, rows: [{ ...sample.rows[0], percent: "83.1" }, sample.rows[1]] }).join(" "))
      .toContain("raw order");
  });

  it("compares a valid recount instead of a disputed count and skips pairs with unusable counts", () => {
    const [a, b] = sample.rows;
    for (const hits of [220, 318]) {
      const corrected = notes({ ...sample, rows: [{ ...a, hits }, b] }).join(" ");
      expect(corrected).toContain("disagrees with the recount");
      expect(corrected).toContain("using the recount, 13 to -12");
    }
    for (const bad of [{ recount: 318 }, { hits: 318, recount: null }, { rescored: 318 }, { recount: 220 }]) {
      expect(notes({ ...sample, rows: [{ ...a, ...bad }, b] }).join(" ")).not.toContain("raw order");
    }
    // A third, unusable row cannot hide a valid comparison between the other two.
    const third = { ...a, product: "C", rescored: 318 };
    expect(notes({ ...sample, rows: [a, b, third] }).join(" ")).toContain("raw order");
  });

  it("keeps false positives on the common negatives separate from catches", () => {
    const set = { ...sample, negative_controls: true, negatives: 50,
      rows: sample.rows.map((row, i) => ({ ...row, false_positives: i, rescored_false_positives: i ? 8 : 1 })) };
    const result = notes(set).join(" ");
    expect(result).toContain("false positives on 50 negatives");
    expect(result).toContain("row 2, 1 to 8");
    expect(result).toContain("Catch rate alone cannot establish accuracy");
    expect(notes({ ...set, rows: sample.rows }).join(" ")).toContain("under each rule or explain the gap");
    expect(notes({ ...set, negatives: 5 }).join(" ")).toContain("above the negative sample");
    expect(notes({ ...set, negative_controls: false }).join(" ")).toContain("despite declaring no negative");
  });

  it("keeps two periods of one product separate without inferring a pairwise lead", () => {
    const rows = [17, 96].map((hits, i) => ({ product: products[0], tested: i ? "v3 May" : "v2 April",
      hits, percent: String(hits), recount: hits, rescored: i ? 10 : 19 }));
    const set = { ...sample, rows, total: 100 };
    const result = finalizeResearch({ ...request([set]), answer_draft: "The rates were 17% and 96%.",
      commercial_review_applicability: { status: "required", products: [products[0]] } }, { secret });
    const advice = result.notes?.join(" ");
    expect(advice).toContain("without a confirmed match");
    expect(advice).not.toMatch(/raw order|product label missing|repeats a product|declare both products/);
    expect(notes({ ...set, rows: [rows[0], rows[0]] }).join(" ")).toContain("repeats a product");
    const tested = sample.rows.map((row) => ({ ...row, tested: "v3 (April)" }));
    expect(notes({ ...sample, rows: tested }).join(" ")).not.toContain("product label missing");
  });

  it("checks open classifiers when buyer evidence is excluded or unrequested", () => {
    for (const scope of [{ status: "not_applicable", reason: "Open-source filters, no buyer decision." }, undefined]) {
      const result = finalizeResearch({ ...request([sample]), commercial_review_applicability: scope,
        principal_communities: [], community_searches: [], community_evidence: "not_relevant",
        question_about: "other", not_relevant_basis: "no_real_world_outcome", not_relevant_reason: "Software test." },
      { secret });
      const advice = result.notes?.join(" ");
      expect(advice).toContain("raw order");
      expect(advice).not.toMatch(/declare both products|product label missing|product positions/);
    }
  });

  it.each([["Linen A", "Linen B", false], ["Magnesium tablets A", "Magnesium tablets B", true]] as const)(
    "without a benchmark, %s gets only a coverage reminder if the other product is missing", (a, b, health) => {
      const names = [a, b];
      const question = `Compare buyer experience with ${a} and ${b}.`;
      for (const covered of [names, [a]]) {
        const base = request(undefined, reviews(covered));
        const result = finalizeResearch({ ...base,
          later_inputs: { ...base.later_inputs, health_question: { touches_health_or_safety: health,
            reason: health ? "Compare supplement experiences." : "Compare household linens." } },
          research_target: question, receipts: [atlasLookupFixture(question, { secret })],
          answer_draft: `Review coverage for ${a} and ${b} is limited.`,
          commercial_review_applicability: { status: "required", products: names } }, { secret });
        const advice = result.notes?.join(" ") ?? "";
        expect(advice).not.toMatch(/benchmark|rescoring|paired uncertainty|negative controls/i);
        expect(advice.includes("product positions 2.")).toBe(covered.length === 1);
      }
    });

  it("refuses zero denominators, negative counts and out-of-range percentages without inventing data", () => {
    for (const bad of [{ ...sample, total: 0 }, { ...sample, total: 4.5 },
      ...[{ percent: "101" }, { percent: "1e1" }, { percent: "80,76" }, { hits: -1 }].map((patch) =>
        ({ ...sample, rows: [{ ...sample.rows[0], ...patch }, sample.rows[1]] }))]) {
      expect(benchmarkComparisonSchema.safeParse([bad]).success).toBe(false);
    }
    const rejected = finalizeResearch(request([{ ...sample, total: 0 }]), { secret });
    expect(rejected.notes?.join(" ")).toContain("benchmark_comparison");
    expect(rejected.notes?.join(" ")).not.toContain("raw order");
  });

  it("distinguishes exact reviews from similar labels, unresolved items and inaccessible pages", () => {
    const check = (search: ReviewSearch) => finalizeResearch(request([stable], search), { secret }).notes?.join(" ");
    expect(check(reviews(products))).not.toContain("No matching exact-product reviews");
    expect(check(reviews(["Detector A", products[1]]))).toContain("product positions 1.");
    const other = { ...sample, rows: [sample.rows[0], { ...sample.rows[1], product: "Unknown" }] };
    expect(notes(other)).toContainEqual(expect.stringContaining("product label missing"));
    expect(notes(other).join(" ")).toContain("raw order");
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
      expect(filterNotes).toContain("raw order");
      expect(filterNotes).toContain("negative controls");
      expect(filterNotes).not.toContain("product positions");
      const baseline = await check(undefined);
      const result = await check([sample]);
      expect(result.status).toMatch(/^ready/);
      expect(result.status).toBe(baseline.status);
      expect(result.next_steps).toEqual([]);
      expect(result.finalization_receipt).toEqual(expect.any(String));
      expect(result.notes?.join(" ")).toContain("raw order");
      expect(result.notes?.join(" ")).toContain("product positions 2.");
      expect(result.notes?.join(" ")).not.toContain("fraud");
      const malformed = await check([{ ...sample, rows: [{ ...sample.rows[0], percent: "101" }, sample.rows[1]] }]);
      expect(malformed.notes?.join(" ")).toContain("whole benchmark_comparison was set aside");
      expect(malformed.notes?.join(" ")).not.toContain("raw order");
      expect(malformed.status).toBe(baseline.status);
    } finally { await client.close(); await server.close(); }
  });
});
