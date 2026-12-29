// Owner answer 195: these checks advise the model; only the five named integrity checks block.
import { notesApartFromCommunityReminders as advisoryNotes, assertNextStepsContract } from "./helpers/finalize-next-steps-contract.js";
import { atlasLookupFixture } from "./helpers/atlas-lookup-fixture.js";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import {
  finalizeResearch as finalizeResearchUnwrapped, finalizeResearchRuntimeInputSchema, TOOL_LIST_REFRESH_HINT,
  type FinalizeResearchInput, type FinalizeResearchOutput
} from "../apps/research-mcp/src/research-finalization-gate.js";
import { issueResearchReceipt } from "../apps/research-mcp/src/research-receipts.js";
import { createAskRigorHttpServer } from "../apps/research-mcp/src/server.js";
import { withSourceReading } from "./helpers/source-reading.js";
import { textOnly } from "./helpers/text-payload.js";

// The owner, 5 Nov 2026: an answer says beside each key study it cites how it was read, its words copied in
// source_reading. These fixtures isolate other checks, so each call gets the shared helper's reading words.
const finalizeResearch = (...args: Parameters<typeof finalizeResearchUnwrapped>) =>
  finalizeResearchUnwrapped(withSourceReading(args[0], { check: args[1] }), args[1]);

const SECRET = "review-outcome-search-test-secret-0123456789";
const PRODUCT = "Liver Supplement 200 mg capsules";
const TARGET = "Liver Supplement fibrosis and liver-enzyme outcomes";
const QUOTES = {
  benefit_reports: "Two reported improvement.", no_effect_reports: "Several reported no change.",
  adverse_reports: "One reported nausea.", effect_on_answer: "These selected reports cannot establish an effect."
};
type Search = NonNullable<FinalizeResearchInput["community_searches"]>[number];
type Corpus = NonNullable<Search["review_corpora"]>[number];
const OUTCOME_SEARCH: NonNullable<Corpus["outcome_search"]> = {
  queries: ["liver enzymes improved", "fibrosis no change", "ALT AST worse", "enzymes hépatiques"],
  directions: ["benefit", "no_effect", "worse"]
};
const PREVIEW = `The reviews on this site could not be searched for the outcome, so the 10 read are a preview, not a measure of how often it helps or harms. Product: ${PRODUCT}. Site: iHerb.`;

function packageFor(overrides: Partial<Corpus> = {}): FinalizeResearchInput {
  const reviews: Search = {
    community: "iHerb", platform: "review_site", queries: [TARGET],
    threads_read: [{ url: "https://reviews.example/liver-supplement/reviews/" }],
    ...QUOTES, answer_quotes: { ...QUOTES },
    review_corpora: [{ product: PRODUCT, ratings_shown: 65_000, reviews_shown: 1_200, reviews_read: 10,
      selection: "top_ranked", item_identity: { exact_product: 10, variant_unresolved: 0, other_variant_excluded: 0 },
      ...overrides }]
  };
  const forum: Search = {
    community: "Liver Forum", platform: "forum", queries: [TARGET],
    report_identity: [{ exposure: PRODUCT, reports_read: 1, firsthand_exact: 1, exposure_unclear: 0, other_exposure: 0, not_firsthand: 0, measured_after: 0 }],
    threads_read: [{ url: "https://forum.example/liver-supplement/" }],
    thread_selection: "all_found" as const,
    ...QUOTES, answer_quotes: { ...QUOTES }
  };
  return {
    lab_preparation: { status: "not_applicable", reason: "Synthetic fixture interprets no lab result and plans no test." },
    full_text_search: { status: "not_needed", reason: "Synthetic fixtures isolate review outcome searches." },
    receipts: [atlasLookupFixture(TARGET, { secret: SECRET }), issueResearchReceipt("study_audit", { id: "10.1000/liver", status: "complete_no_unresolved_fields" }, { secret: SECRET })],
    research_target: TARGET, research_depth: "deep", treatment_choice: "not_compared", community_evidence: "researched",
    commercial_review_applicability: { status: "required", products: [PRODUCT] },
    intervention_identity: { status: "not_applicable", reason: "No coded or multi-ingredient study intervention." },
    shopping: { status: "not_requested" }, key_sources: [{ read_depth: "partial_text" as const, answer_marker: "Study", id: "10.1000/liver", status: "validated", funding: "lesser_tie" as const }],
    principal_communities: [reviews, forum].map(({ community: name, platform }) => ({ name, platform })),
    community_searches: [reviews, forum], absence_claims: [], scale_results: [], binary_results: [], user_observations: [], proposed_tests: [], safety_claims: [], safety_question: false, key_terms: [], mechanism_claims: [], recommendations: [],
    answer_draft: "[Study](https://doi.org/10.1000/liver)\n\n" + [reviews, forum]
      .map((lane) => `On [${lane.community}](${lane.threads_read[0]!.url}): ${Object.values(QUOTES).join(" ")}`).join("\n\n")
  };
}

describe.each(["gate", "MCP endpoint"] as const)("buyer-review outcome search through %s", (surface) => {
  let server: Server | undefined;
  let client: Client | undefined;
  beforeAll(async () => {
    if (surface === "gate") return;
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
    vi.stubEnv("ASKRIGOR_FINDINGS_LIBRARY", "false");
    server = createAskRigorHttpServer({ publicServerEnabled: true, actionsEnabled: false, researchActionsEnabled: false, privateOrchestrationEnabled: false });
    await new Promise<void>((resolve, reject) => { server!.once("error", reject); server!.listen(0, "127.0.0.1", resolve); });
    client = new Client({ name: "buyer-review-outcome-test", version: "0.1.0" });
    await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${(server.address() as AddressInfo).port}/mcp`)));
  });
  afterAll(async () => {
    await client?.close();
    if (server) await new Promise<void>((resolve, reject) => server!.close((error) => error ? reject(error) : resolve()));
    vi.unstubAllEnvs();
  });
  const call = async (input: FinalizeResearchInput): Promise<FinalizeResearchOutput> => {
    if (surface === "gate") return assertNextStepsContract(finalizeResearch(input, { secret: SECRET }));
    const result = await client!.callTool({ name: "finalize_research", arguments: withSourceReading({ ...input }) });
    expect(result.isError).not.toBe(true);
    return assertNextStepsContract(result.structuredContent as FinalizeResearchOutput);
  };
  const complete = async (input: FinalizeResearchInput) => {
    const first = await call(input);
    return call({ ...input, answer_draft: `${input.answer_draft}\n\n${first.caveats.join(" ")}` });
  };

  it.each(["same entry", "separate entries"] as const)("keeps the reviews read when a continuation fails (%s)", async (layout) => {
    const input = packageFor({ selection: "other_partial", outcome_search_boundary: "no_text_search" });
    const search = input.community_searches![0]!;
    if (layout === "same entry") {
      search.access_boundary = "retrieval_failed";
    } else {
      input.community_searches!.unshift({
        community: search.community, platform: "review_site", queries: search.queries, threads_read: [],
        url: "https://reviews.example/", access_boundary: "retrieval_failed",
      });
    }
    const result = await call(input);
    expect(result.status).toBe("ready_with_limits");
    expect(result.next_steps).toEqual([]);
    expect(result.must_report).toEqual(expect.arrayContaining([expect.stringContaining("10 reviews read")]));
    expect(result.limits).toContain("Some pages of a community were not read here: iHerb. Reports on those pages are not included.");
    expect(result.limits).not.toContain("A community whose pages could not be retrieved: iHerb. Reports there are not included.");
  });

  if (surface === "MCP endpoint") {
    it("reports distinct review retrieval limits without turning them into a failed check or an empty corpus", async () => {
      const failed = packageFor();
      const search = failed.community_searches![0]!;
      search.url = "https://reviews.example/";
      search.threads_read = [];
      search.review_corpora = undefined;
      search.access_boundary = "retrieval_failed";
      const partial = packageFor({ selection: "other_partial" });
      const complete = packageFor({ selection: "all", outcome_search: OUTCOME_SEARCH });

      for (const input of [failed, partial, complete]) {
        const result = await client!.callTool({ name: "finalize_research", arguments: withSourceReading(input) });
        const output = assertNextStepsContract(result.structuredContent as FinalizeResearchOutput);
        expect(output.status).toBe("ready_with_limits");
        expect(output.next_steps).toEqual([]);
        const instruction = output.notes?.find((note) => note.startsWith("For buyer-review retrieval"));
        if (input === complete) {
          expect(instruction).toBeUndefined();
          continue;
        }
        if (input === failed) {
          expect(output.limits).toContain("A community not read here: iHerb. Reports there are not included.");
        }
        expect(instruction).toBeDefined();
        if (input === failed) expect(output.notes?.filter((note) => note ===
          "If you tried a place through your own search or reader, report what happened as your own report.")).toHaveLength(1);
        expect(textOnly(result)[0]).toContain(instruction!);
        expect(instruction).toContain("Unknown tool response (MCP -32601) means the connector could not call that tool");
        expect(instruction).toContain("HTTP 404 means the review page returned 404");
        expect(instruction).toContain("If the request timed out, say it timed out");
        expect(instruction).toContain("response was partial and its continuation could not be used");
        expect(instruction).toContain("how many written reviews were usable");
        expect(instruction).toContain("Reserve 'no relevant reviews found' for a search that completed");
      }
    });
  }

  it("blocks the iHerb first-page preview without outcome_search or outcome_search_boundary", async () => {
    const result = await complete(packageFor());
    expect(result.status).toBe("ready_with_limits");
    expect(result.finalization_receipt).toEqual(expect.any(String));
    expect(advisoryNotes(result).filter((step) => step !== TOOL_LIST_REFRESH_HINT)).toEqual([
      `Give outcome_search or outcome_search_boundary for ${PRODUCT} in iHerb: the searches run within the review text for the outcome and their directions, or why that search could not run.`
    ]);
    expect(advisoryNotes(result).filter((step) => step === TOOL_LIST_REFRESH_HINT)).toHaveLength(1);
    expect(result.limits).toContain(PREVIEW);
    expect(result.limits).toContain(PREVIEW);
  });

  it.each(["no_text_search", "search_blocked", "login_required"] as const)("accepts %s with the required preview caveat", async (boundary) => {
    const input = packageFor({ outcome_search_boundary: boundary });
    const first = await call(input);
    expect(first.status).toBe("ready_with_limits");
    expect(first.limits).toContain(PREVIEW);
    expect(first.next_steps).toEqual([]);
    const result = await complete(input);
    expect(result.status).toBe("ready_with_limits");
    expect(result.next_steps).toEqual([]);
    expect(result.finalization_receipt).toBeDefined();
    expect(result.limits).toContain(PREVIEW);
    expect(result.limits.filter((caveat) => caveat === PREVIEW)).toHaveLength(1);
    expect(result.must_report).toContain(`iHerb, ${PRODUCT}: 65000 star ratings shown; 1200 written reviews shown; 10 reviews read; selection top_ranked; outcome-search boundary: ${boundary}.`);
    const dropped = await call({ ...input, answer_draft: `${input.answer_draft}\n\n${result.caveats.filter((caveat) => caveat !== PREVIEW).join(" ")}` });
    expect(dropped.status).toBe("ready_with_limits");
    expect(dropped.limits).toContain(PREVIEW);
    expect(dropped.next_steps).toEqual([]);
  });

  it.each(["worse", "adverse"] as const)("accepts benefit, no_effect and %s without a preview caveat", async (harm) => {
    const result = await complete(packageFor({ outcome_search: { ...OUTCOME_SEARCH, directions: ["benefit", "no_effect", harm] } }));
    expect(result.status).toBe("ready_with_limits");
    expect(result.next_steps).toEqual([]);
    expect(result.limits).not.toContain(PREVIEW);
    expect(result.limits).not.toContain(PREVIEW);
    // The community lane's own caveat already says AskRigor could not verify its searches.
    expect(result.limits.join(" ")).toContain("could not verify");
    expect(result.must_report).toContain(`iHerb, ${PRODUCT}: 65000 star ratings shown; 1200 written reviews shown; 10 reviews read; selection top_ranked; outcome-search directions: benefit, no_effect, ${harm}.`);
  });

  it.each([
    { directions: ["no_effect", "worse"], missing: "benefit" },
    { directions: ["benefit", "adverse"], missing: "no_effect" },
    { directions: ["benefit", "no_effect", "stopped"], missing: "worse or adverse" },
    { directions: ["stopped"], missing: "benefit, no_effect, worse or adverse" }
  ] satisfies Array<{ directions: NonNullable<Corpus["outcome_search"]>["directions"]; missing: string }>)(
    "names missing directions: $missing", async ({ directions, missing }) => {
      const result = await complete(packageFor({ outcome_search: { ...OUTCOME_SEARCH, directions } }));
      expect(result.status).toBe("ready_with_limits");
      expect(advisoryNotes(result)).toEqual([
        `outcome_search.directions for ${PRODUCT} in iHerb is missing ${missing}; record searches for each missing direction.`
      ]);
      expect(result.finalization_receipt).toEqual(expect.any(String));
    }
  );

  it("refuses both the outcome search and its boundary", async () => {
    const result = await complete(packageFor({ outcome_search: OUTCOME_SEARCH, outcome_search_boundary: "search_blocked" }));
    expect(result.status).toBe("ready_with_limits");
    expect(advisoryNotes(result)).toEqual([
      `Give exactly one of outcome_search or outcome_search_boundary for ${PRODUCT} in iHerb, so the declarations agree.`
    ]);
  });

  it.each(["top_ranked", "outcome_keyword", "other_partial"] as const)("requires the preview caveat for %s without outcome search", async (selection) => {
    const result = await complete(packageFor({ selection }));
    expect(result.status).toBe("ready_with_limits");
    expect(result.limits.filter((caveat) => caveat === PREVIEW)).toHaveLength(1);
  });

  it("requires a search declaration for every corpus, including all written reviews", async () => {
    const input = packageFor({ outcome_search: OUTCOME_SEARCH });
    input.community_searches![0]!.review_corpora!.push({ product: "Second product", reviews_read: 2, reviews_shown: 2,
      selection: "all", item_identity: { exact_product: 2, variant_unresolved: 0, other_variant_excluded: 0 } });
    const result = await complete(input);
    expect(result.status).toBe("ready_with_limits");
    expect(advisoryNotes(result).some((step) => step.includes("Give outcome_search or outcome_search_boundary for Second product"))).toBe(true);
  });

  it("keeps star ratings apart from written-review denominators and omitted counts", async () => {
    // Star ratings are not a ceiling on written reviews read.
    const zeroRatings = await complete(packageFor({ ratings_shown: 0, outcome_search: OUTCOME_SEARCH }));
    expect(zeroRatings.next_steps).toEqual([]);
    expect(zeroRatings.must_report).toContain(`iHerb, ${PRODUCT}: 0 star ratings shown; 1200 written reviews shown; 10 reviews read; selection top_ranked; outcome-search directions: benefit, no_effect, worse.`);
    const omitted = await complete(packageFor({ ratings_shown: undefined, reviews_shown: undefined, outcome_search: OUTCOME_SEARCH }));
    expect(omitted.next_steps).toEqual([]);
    const line = omitted.must_report.find((entry) => entry.includes("selection top_ranked"))!;
    expect(line).toBe(`iHerb, ${PRODUCT}: written reviews shown: not given; 10 reviews read; selection top_ranked; outcome-search directions: benefit, no_effect, worse.`);
    expect(line).not.toContain("star ratings");
  });
});

describe("review outcome-search input contract", () => {
  it("accepts the query and direction bounds and multilingual review text", () => {
    for (const queries of [["é"], Array.from({ length: 12 }, () => "字".repeat(200))]) {
      expect(finalizeResearchRuntimeInputSchema().safeParse(packageFor({ outcome_search: {
        queries, directions: ["benefit", "no_effect", "worse", "adverse", "stopped"]
      } })).success).toBe(true);
    }
  });
  it.each([
    { queries: [], directions: ["benefit"] },
    { queries: Array.from({ length: 13 }, () => "fibrosis"), directions: ["benefit"] },
    { queries: [" "], directions: ["benefit"] },
    { queries: ["x".repeat(201)], directions: ["benefit"] },
    { queries: ["fibrosis"], directions: [] },
    { queries: ["fibrosis"], directions: ["benefit", "benefit"] },
    { queries: ["fibrosis"], directions: ["benefit", "no_effect", "worse", "adverse", "stopped", "benefit"] },
    { queries: ["fibrosis"], directions: ["unknown"] }
  ])("rejects invalid query or direction declarations (%j)", (outcome_search) => {
    expect(finalizeResearchRuntimeInputSchema().safeParse({ ...packageFor(), community_searches: [{
      ...packageFor().community_searches![0], review_corpora: [{ ...packageFor().community_searches![0]!.review_corpora![0], outcome_search }]
    }] }).success).toBe(false);
  });
  it.each([-1, 1.5])("rejects invalid star-rating count %s", (ratings_shown) => {
    expect(finalizeResearchRuntimeInputSchema().safeParse(packageFor({ ratings_shown })).success).toBe(false);
  });
});
