// Owner answer 195: these checks advise the model; only the five named integrity checks block.
import { notesApartFromCommunityReminders as advisoryNotes, assertNextStepsContract } from "./helpers/finalize-next-steps-contract.js";
import { atlasLookupFixture } from "./helpers/atlas-lookup-fixture.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  finalizeResearch as finalizeResearchUnwrapped,
  TOOL_LIST_REFRESH_HINT,
  type FinalizeResearchInput,
  type FinalizeResearchOutput
} from "../apps/research-mcp/src/research-finalization-gate.js";
import {
  issueResearchReceipt,
  verifyResearchReceipt,
  type ResearchReceiptOptions
} from "../apps/research-mcp/src/research-receipts.js";
import { createAskRigorServer } from "../apps/research-mcp/src/server.js";
import { withSourceReading } from "./helpers/source-reading.js";

// The owner, 5 Nov 2026: an answer says beside each key study it cites how it was read, its words copied in
// source_reading. These fixtures isolate other checks, so each call gets the shared helper's reading words.
const finalizeResearch = (...args: Parameters<typeof finalizeResearchUnwrapped>) =>
  finalizeResearchUnwrapped(withSourceReading(args[0], { check: args[1] }), args[1]);


const SECRET = "product-review-requirement-test-secret-0123456789";
const OPTIONS = { secret: SECRET, now: () => new Date("2026-10-07T00:00:00.000Z") };
const TARGET = "Should people with fast COMT take EGCG?";
const PRODUCT = "EGCG (green tea extract) supplements";
const REQUIRED = { status: "required", products: [PRODUCT] } as const;
const NOT_APPLICABLE = {
  status: "not_applicable" as const,
  reason: "The question concerns unbranded exercise and involves no product or service people buy."
};
const STATE_STEP = "State in commercial_review_applicability whether the question concerns a product or service " +
  "people buy (a supplement, consumer health product, device, app, formulation, or health service). If it does, " +
  "map where its buyers review it and read those reviews as a community lane of their own (HRP PrincipalPlatformMapping).";
const MAP_STEP = `Map where buyers review ${PRODUCT} in principal_communities as platform review_site, the main ` +
  "one in the user's country and language first; no single retailer is required. A forum, Reddit or YouTube does " +
  "not stand in for buyer reviews (HRP PrincipalPlatformMapping).";
const SEARCH_STEP = "Search Local Health Reviews and record it in community_searches under platform review_site: " +
  "the reviews read, with review_corpora (each product, the reviews shown and read, and how they were chosen), or " +
  "the access_boundary that stopped the search.";

type Search = NonNullable<FinalizeResearchInput["community_searches"]>[number];
// Synthetic findings test the receipt/answer contract, not EGCG's effects. As in
// research-finalization-gate.test.ts, each read lane has its own linked paragraph
// and exact answer_quotes, and the final draft carries the gate's caveats.
const QUOTES = {
  benefit_reports: "Two reported a change.",
  no_effect_reports: "Two reported no change.",
  adverse_reports: "One reported nausea.",
  effect_on_answer: "These reports alone cannot establish an effect."
};
const search = (community: string, platform: Search["platform"], url: string): Search => ({
  community, platform, queries: ["EGCG fast COMT experiences"], threads_read: [{ url }],
  ...(platform === "review_site" ? {} : { thread_selection: "all_found" as const,
    report_identity: [{ exposure: "EGCG", reports_read: 1, firsthand_exact: 1, exposure_unclear: 0, other_exposure: 0, not_firsthand: 0, measured_after: 0 }] }),
  ...QUOTES, answer_quotes: { ...QUOTES }
});
const REDDIT = search("r/Supplements", "reddit", "https://www.reddit.com/r/Supplements/comments/abc123/egcg/");
const FORUM = search("COMT Forum", "forum", "https://comt.example/threads/egcg/");
const REVIEW_SITE = { name: "Local Health Reviews", platform: "review_site" as const };
const REVIEWS: Search = {
  ...search(REVIEW_SITE.name, "review_site", "https://reviews.example/products/egcg/reviews/"),
  review_corpora: [{ outcome_search: { queries: ["EGCG effects"], directions: ["benefit", "no_effect", "worse"] }, product: "Green Tea Extract 200 mg capsules", reviews_shown: 12, reviews_read: 12, item_identity: { exact_product: 12, variant_unresolved: 0, other_variant_excluded: 0 }, selection: "all" }]
};
const paragraph = (lane: Search) => `On [${lane.community}](${lane.threads_read[0]!.url}): ${Object.values(QUOTES).join(" ")}`;

function packageFor(
  overrides: Partial<FinalizeResearchInput> = {},
  receiptOptions: ResearchReceiptOptions = OPTIONS
): FinalizeResearchInput {
  return {
    // Genuine HMAC-signed study receipt, following the valid-package fixture in
    // research-finalization-gate.test.ts and fresh-receipt setup in
    // treatment-coverage-from-receipts.test.ts's in-memory MCP test.
    receipts: [atlasLookupFixture(overrides.research_target ?? TARGET, receiptOptions), issueResearchReceipt("study_audit", {
      id: "PMC10518852", doi: "10.1002/art.41142", status: "complete_no_unresolved_fields"
    }, receiptOptions)],
    community_evidence: "researched",
    lab_preparation: { status: "not_applicable", reason: "Synthetic fixture interprets no lab result and plans no test." },
    full_text_search: { status: "not_needed", reason: "Synthetic fixtures isolate buyer review checks." },
    commercial_review_applicability: { ...REQUIRED, products: [...REQUIRED.products] },
    research_target: TARGET,
    research_depth: "deep",
    shopping: { status: "not_requested" },
    treatment_choice: "not_compared",
    intervention_identity: { status: "not_applicable", reason: "These key studies do not concern a coded or multi-ingredient product." },
    key_sources: [{ read_depth: "partial_text" as const, answer_marker: "Study", id: "10.1002/art.41142", status: "validated", funding: "lesser_tie" as const }],
    principal_communities: [{ name: REDDIT.community, platform: REDDIT.platform }, { name: FORUM.community, platform: FORUM.platform }],
    community_searches: [REDDIT, FORUM],
    answer_draft: "[Study](https://doi.org/10.1002/art.41142)\n\n" + [paragraph(REDDIT), paragraph(FORUM), paragraph(REVIEWS)].join("\n\n"),
    absence_claims: [], scale_results: [], binary_results: [], user_observations: [], proposed_tests: [], safety_claims: [], safety_question: false, key_terms: [], mechanism_claims: [], recommendations: [],
    ...overrides
  };
}

function withReviews(overrides: Partial<Search> = {}): Partial<FinalizeResearchInput> {
  return {
    principal_communities: [...packageFor().principal_communities!, REVIEW_SITE],
    community_searches: [REDDIT, FORUM, { ...REVIEWS, ...overrides }]
  };
}

function checked(input: FinalizeResearchInput): FinalizeResearchOutput {
  const first = assertNextStepsContract(finalizeResearch(input, OPTIONS));
  return assertNextStepsContract(finalizeResearch({ ...input, answer_draft: `${input.answer_draft}\n\n${first.caveats.join(" ")}` }, OPTIONS));
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("finalize_research product review requirement", () => {
  const ratingsMistakenForWrittenReviews = () => packageFor(withReviews({
    review_corpora: [{ ...REVIEWS.review_corpora![0]!, ratings_shown: 893, reviews_shown: 12, reviews_read: 893,
      item_identity: { exact_product: 893, variant_unresolved: 0, other_variant_excluded: 0 } }]
  }));

  it("flags a star-rating count submitted as the number of written reviews read", () => {
    const result = checked(ratingsMistakenForWrittenReviews());
    expect(advisoryNotes(result)).toContain("community_searches for Local Health Reviews gives review counts " +
      "that do not fit (Green Tea Extract 200 mg capsules): reviews_read cannot exceed reviews_shown, and " +
      "selection all means every review shown was read.");
    expect(result.next_steps).toEqual([]);
  });

  it("leaves rejected counts out of the answer instructions and preview limits", () => {
    const invalid = { ...REVIEWS.review_corpora![0]!, product: "青葉茶粉末", ratings_shown: 893, reviews_shown: 12,
      reviews_read: 893, outcome_search: undefined, outcome_search_boundary: "no_text_search" as const,
      item_identity: { exact_product: 893, variant_unresolved: 0, other_variant_excluded: 0 } };
    const result = checked(packageFor(withReviews({ review_corpora: [invalid, REVIEWS.review_corpora![0]!] })));
    expect(result.must_report.join(" ")).not.toContain("893");
    expect(result.limits.join(" ")).not.toContain("893");
    expect(result.must_report.join(" ")).toContain("12 written reviews shown; 12 reviews read");
    expect(advisoryNotes(result).join(" ")).toContain("青葉茶粉末");
  });

  it("reports a question-specific target against the written reviews reached", () => {
    const target = { community: REVIEW_SITE.name, product: REVIEWS.review_corpora![0]!.product,
      target: 20, shortfall: "The listing held only twelve written reviews." };
    const complete = checked(packageFor({ ...withReviews(), review_reading_targets: [target] }));
    expect(complete.limits).toContain(`The research aimed to read 20 written reviews of ${target.product} in ${target.community} and 12 were reported read. ${target.shortfall}`);
    const invalid = checked({ ...ratingsMistakenForWrittenReviews(), review_reading_targets: [target] });
    expect(invalid.limits.join(" ")).toContain("the number reached is unconfirmed");
    expect(invalid.limits.join(" ")).not.toContain("893");
    expect(invalid.next_steps).toEqual([]);
  });

  it("flags two matching review counts instead of counting the same reviews twice", () => {
    const corpus = REVIEWS.review_corpora![0]!;
    const target = { community: REVIEW_SITE.name, product: corpus.product, target: 20 };
    const result = checked(packageFor({
      ...withReviews({ review_corpora: [corpus, { ...corpus }] }), review_reading_targets: [target],
    }));
    expect(advisoryNotes(result)).toContain(
      `Give one combined written-review count for ${target.product} in ${target.community} so a review is counted once.`);
    expect(result.limits.join(" ")).not.toContain("24 were reported read");
    expect(result.must_report.join(" ")).not.toContain("12 reviews read");
    expect(result.must_report.join(" ")).not.toContain("12 exact-product review(s)");
    expect(result.must_report.join(" ")).not.toContain("12 review(s) of ");
    expect(result.must_report.join(" ")).toContain(`written-review count unconfirmed for ${target.product}`);
    expect(result.limits).toContain(`The research aimed to read 20 written reviews of ${target.product} in ${target.community}, but AskRigor cannot confirm how many different reviews it reached.`);
    expect(result.next_steps).toEqual([]);
  });

  it("does not instruct the answer to report a targeted count without a read entry", () => {
    const corpus = REVIEWS.review_corpora![0]!;
    const result = checked(packageFor({
      ...withReviews({ threads_read: [], url: "https://reviews.example/products/egcg/reviews/",
        access_boundary: "blocked", review_corpora: [corpus] }),
      review_reading_targets: [{ community: REVIEW_SITE.name, product: corpus.product, target: 20 }],
    }));
    expect(result.limits.join(" ")).toContain("the number reached is unconfirmed");
    expect(result.must_report.join(" ")).not.toContain("12 reviews read");
    expect(result.must_report.join(" ")).not.toContain("12 exact-product review(s)");
    expect(result.next_steps).toEqual([]);
  });

  it("does not report contradictory targets for the same written-review corpus", () => {
    const corpus = REVIEWS.review_corpora![0]!;
    const target = { community: REVIEW_SITE.name, product: corpus.product, target: 20 };
    const repeated = checked(packageFor({ ...withReviews(), review_reading_targets: [target, target] }));
    expect(repeated.limits.filter((line) => line.includes("aimed to read 20 written reviews"))).toHaveLength(1);
    const conflict = checked(packageFor({ ...withReviews(), review_reading_targets: [target, { ...target, target: 10 }] }));
    expect(advisoryNotes(conflict)).toContain(`Give one written-review reading target and shortfall for ${target.product} in ${target.community}.`);
    expect(conflict.limits).toContain(`The AI gave conflicting information about how many written reviews of ${target.product} in ${target.community} it planned to read or why it read fewer. AskRigor cannot confirm how many it intended to cover.`);
    expect(conflict.must_report.join(" ")).not.toContain("aimed to read");
    expect(conflict.limits.join(" ")).not.toContain("aimed to read");
    expect(conflict.next_steps).toEqual([]);
  });

  it("blocks the EGCG regression when Reddit and forums omit buyer reviews", () => {
    const result = checked(packageFor());
    expect(result.status).toBe("ready_with_limits");
    expect(advisoryNotes(result).filter((step) => step !== TOOL_LIST_REFRESH_HINT)).toEqual([MAP_STEP]);
    expect(result.finalization_receipt).toEqual(expect.any(String));
    expect(result.receipts_verified).toBe(2);
  });

  it("blocks omission of the whole commercial_review_applicability declaration", () => {
    const { commercial_review_applicability: _declaration, ...input } = packageFor();
    const result = checked(input);
    expect(result.status).toBe("ready_with_limits");
    expect(advisoryNotes(result).filter((step) => step !== TOOL_LIST_REFRESH_HINT)).toEqual([STATE_STEP]);
    expect(advisoryNotes(result).filter((step) => step === TOOL_LIST_REFRESH_HINT)).toHaveLength(1);
    expect(result.finalization_receipt).toEqual(expect.any(String));
  });

  it("requires products when commercial reviews are required", () => {
    const result = checked(packageFor({ commercial_review_applicability: { status: "required" } }));
    expect(result.status).toBe("ready_with_limits");
    expect(advisoryNotes(result).filter((step) => step !== TOOL_LIST_REFRESH_HINT)).toEqual([
      "Give products in commercial_review_applicability when status is required: the products or services " +
        "concerned, each exact product and variant when the user named one; for an ingredient, the product forms " +
        "people buy."
    ]);
  });

  it("blocks a mapped review site without its matching search", () => {
    const result = checked(packageFor({ principal_communities: withReviews().principal_communities }));
    expect(result.status).toBe("ready_with_limits");
    expect(advisoryNotes(result).filter((step) => step !== TOOL_LIST_REFRESH_HINT)).toEqual([SEARCH_STEP]);
  });

  it("does not let another platform satisfy a mapped review site", () => {
    const result = checked(packageFor(withReviews({ platform: "forum", review_corpora: undefined, thread_selection: "all_found",
      report_identity: FORUM.report_identity })));
    expect(result.status).toBe("ready_with_limits");
    expect(advisoryNotes(result).filter((step) => step !== TOOL_LIST_REFRESH_HINT)).toEqual([SEARCH_STEP]);
  });

  it("accepts a search of one of the mapped review sites", () => {
    const result = checked(packageFor({
      ...withReviews(),
      principal_communities: [...withReviews().principal_communities!, { name: "Second Reviews", platform: "review_site" }]
    }));
    expect(result.status).toBe("ready_with_limits");
    expect(advisoryNotes(result).filter((step) => step !== TOOL_LIST_REFRESH_HINT)).toEqual([]);
  });

  it("accepts matching review corpora with counts and selection, preserving the base status", () => {
    const base = checked(packageFor({
      research_target: "Experiences with unbranded exercise", commercial_review_applicability: NOT_APPLICABLE
    }));
    expect(base.status).toBe("ready_with_limits");
    const result = checked(packageFor({
      ...withReviews(),
      principal_communities: [...packageFor().principal_communities!, { ...REVIEW_SITE, name: "local-health reviews" }]
    }));
    expect(result.status).toBe(base.status);
    expect(advisoryNotes(result).filter((step) => step !== TOOL_LIST_REFRESH_HINT)).toEqual([]);
    expect(result.finalization_receipt).toBeDefined();
  });

  it("names written-review reading targets and their fields in the single missing-corpus note", () => {
    const result = checked(packageFor(withReviews({ review_corpora: undefined })));
    expect(result.status).toBe("ready_with_limits");
    expect(advisoryNotes(result).filter((step) => step !== TOOL_LIST_REFRESH_HINT)).toEqual([
      "community_searches for Local Health Reviews lists reviews read on a review site: give review_corpora, " +
        "with each product, how many reviews the site shows, how many you read and how you chose them. " +
        "When rare experiences matter, give later_inputs.review_reading_targets as a list of " +
        "{community, product, target, shortfall}: name the review site and exact product, give the number of written " +
        "reviews you aimed to read, and explain any shortfall."
    ]);
  });

  it("reuses the existing missing-read-or-boundary message without duplication", () => {
    const result = checked(packageFor(withReviews({ threads_read: [], review_corpora: undefined })));
    expect(result.status).toBe("ready_with_limits");
    expect(advisoryNotes(result).filter((step) => step !== TOOL_LIST_REFRESH_HINT)).toEqual([
      "community_searches for Local Health Reviews lists no thread read: add the threads you read, or the " +
        "access_boundary that stopped the search."
    ]);
  });

  it("accepts a review-site login boundary and requires its existing limit", () => {
    const input = packageFor(withReviews({
      threads_read: [], review_corpora: undefined, access_boundary: "login_required", url: "https://reviews.example/"
    }));
    const result = checked(input);
    expect(result.status).toBe("ready_with_limits");
    expect(advisoryNotes(result).filter((step) => step !== TOOL_LIST_REFRESH_HINT)).toEqual([]);
    expect(result.limits).toContain(
      "A community not read here: Local Health Reviews. Reports there are not included."
    );
    expect(result.limits).toContain("A community not read here: Local Health Reviews. Reports there are not included.");
    expect(finalizeResearch(input, OPTIONS).status).toBe("ready_with_limits");
    expect(finalizeResearch(input, OPTIONS).next_steps).toEqual([]);
  });

  it("accepts outcome-keyword selection and still requires the partial-selection limit", () => {
    const input = packageFor(withReviews({
      review_corpora: [{ ...REVIEWS.review_corpora![0]!, reviews_read: 3, item_identity: { exact_product: 3, variant_unresolved: 0, other_variant_excluded: 0 }, selection: "outcome_keyword" }]
    }));
    const result = checked(input);
    expect(result.status).toBe("ready_with_limits");
    expect(advisoryNotes(result).filter((step) => step !== TOOL_LIST_REFRESH_HINT)).toEqual([]);
    expect(result.limits).toContain(
      "The reviews I read on this site were found by searching for outcomes, so they show which experiences people report, not how common each one is. Product: Green Tea Extract 200 mg capsules. Site: Local Health Reviews."
    );
    expect(finalizeResearch(input, OPTIONS).status).toBe("ready_with_limits");
    expect(finalizeResearch(input, OPTIONS).limits).toContain("The reviews I read on this site were found by searching for outcomes, so they show which experiences people report, not how common each one is. Product: Green Tea Extract 200 mg capsules. Site: Local Health Reviews.");
  });

  it("accepts not_applicable with a reason and no review site", () => {
    const result = checked(packageFor({
      research_target: "Experiences with unbranded exercise", commercial_review_applicability: NOT_APPLICABLE
    }));
    expect(result.status).toBe("ready_with_limits");
    expect(advisoryNotes(result).filter((step) => step !== TOOL_LIST_REFRESH_HINT)).toEqual([]);
  });

  it("requires a reason for not_applicable", () => {
    const result = checked(packageFor({ commercial_review_applicability: { status: "not_applicable" } }));
    expect(result.status).toBe("ready_with_limits");
    expect(advisoryNotes(result).filter((step) => step !== TOOL_LIST_REFRESH_HINT)).toEqual([
      "Give reason in commercial_review_applicability when status is not_applicable: why no product or service " +
        "people buy is involved."
    ]);
  });

  it.each(["map", "search", "both"])("blocks not_applicable contradicted by a review-site %s", (location) => {
    const result = checked(packageFor({
      ...(location === "search" ? {} : { principal_communities: withReviews().principal_communities }),
      ...(location === "map" ? {} : { community_searches: withReviews().community_searches }),
      commercial_review_applicability: NOT_APPLICABLE
    }));
    expect(result.status).toBe("ready_with_limits");
    expect(advisoryNotes(result).filter((step) => step !== TOOL_LIST_REFRESH_HINT)).toEqual([
      "commercial_review_applicability is not_applicable, but principal_communities or community_searches lists " +
        "platform review_site: change the declaration or the review-site entry so they agree."
    ]);
  });

  it.each([undefined, REQUIRED, { status: "not_applicable" as const }])(
    "preserves emergency_before_triage regardless of the commercial declaration (%j)", (declaration) => {
      const result = checked(packageFor({
        community_evidence: "not_relevant", commercial_review_applicability: declaration === undefined
          ? undefined : { ...declaration, ...("products" in declaration ? { products: [...declaration.products] } : {}) },
        not_relevant_basis: "emergency_before_triage", not_relevant_reason: "Emergency triage before stabilization."
      }));
      expect(result.status).toBe("ready");
      expect(advisoryNotes(result).filter((step) => step !== TOOL_LIST_REFRESH_HINT)).toEqual([]);
    }
  );

  it("enforces the omitted review lane through the real MCP finalize_research tool", async () => {
    vi.stubEnv("ASKRIGOR_YOUTUBE_CONTINUATION_SECRET", SECRET);
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
    // Reddit's verification fails locally, leaving the existing unverified-search
    // caveat intact. No provider or network access is needed by this MCP test.
    const fetch = vi.fn(async () => { throw new Error("Offline test lookup"); });
    vi.stubGlobal("fetch", fetch);
    const server = createAskRigorServer("standard", { researchAccessRequired: false, findingsLibrary: false });
    const client = new Client({ name: "product-review-requirement-test", version: "0.1.0" });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    try {
      await server.connect(serverTransport);
      await client.connect(clientTransport);
      const input = packageFor({}, { secret: SECRET });
      const call = async (request: FinalizeResearchInput, proof?: string) => {
        const result = await client.callTool({ name: "finalize_research", arguments: withSourceReading({ ...request }) });
        expect(result.isError).not.toBe(true);
        if (proof !== undefined) console.log(`W92 returned text: ${proof}\n` +
          (result.content as { type: string; text?: string }[]).filter(block => block.type === "text").map(block => block.text).join("\n") +
          "\nW92 end returned text");
        return assertNextStepsContract(result.structuredContent as FinalizeResearchOutput);
      };
      const withCaveats = async (request: FinalizeResearchInput, proof?: string) => {
        const first = await call(request);
        return call({ ...request, answer_draft: `${request.answer_draft}\n\n${first.caveats.join(" ")}` }, proof);
      };
      const missing = await withCaveats(input);
      expect(missing.status).toBe("ready_with_limits");
      expect(advisoryNotes(missing).filter((step) => step !== TOOL_LIST_REFRESH_HINT)).toEqual([MAP_STEP]);
      expect(missing.receipts_verified).toBe(2);
      expect(missing.receipts_rejected).toEqual([]);
      expect(missing.finalization_receipt).toEqual(expect.any(String));
      const supplied = await withCaveats({ ...input, ...withReviews() });
      expect(supplied.status).toBe("ready_with_limits");
      expect(advisoryNotes(supplied).filter((step) => step !== TOOL_LIST_REFRESH_HINT)).toEqual([]);
      expect(verifyResearchReceipt(supplied.finalization_receipt!, { secret: SECRET })).toMatchObject({
        ok: true, kind: "finalization", claims: { status: "ready_with_limits" }
      });
      const invalid = { ...ratingsMistakenForWrittenReviews(), receipts: input.receipts, review_reading_targets: [
        { community: REVIEW_SITE.name, product: REVIEWS.review_corpora![0]!.product,
          target: 20, shortfall: "The listing held only twelve written reviews." },
      ] };
      const review = await withCaveats(invalid, "written-review count and reading target");
      expect(review.must_report.join(" ")).not.toContain("893");
      expect(review.limits.join(" ")).toContain("the number reached is unconfirmed");
      expect(review.next_steps).toEqual([]);
      expect(fetch).toHaveBeenCalled();
    } finally {
      await client.close();
      await server.close();
    }
  });
});
