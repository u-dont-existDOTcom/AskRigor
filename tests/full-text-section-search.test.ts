import { advisoryNotes, assertNextStepsContract, inventory } from "./helpers/finalize-next-steps-contract.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EUROPE_PMC_SECTIONS, EUROPE_PMC_FULL_TEXT_COVERAGE, europePmcSections } from "../apps/research-mcp/src/europe-pmc-sections.js";
import { finalizeResearch as finalizeResearchUnwrapped, finalizeResearchRuntimeInputSchema, TOOL_LIST_REFRESH_HINT, type FinalizeResearchInput, type FinalizeResearchOutput } from "../apps/research-mcp/src/research-finalization-gate.js";
import { discoveryQueryDigest, issueResearchReceipt, verifyResearchReceipt } from "../apps/research-mcp/src/research-receipts.js";
import { createAskRigorServer } from "../apps/research-mcp/src/server.js";
import { withCommunitySkip } from "./helpers/community-skip.js";
import { withSourceReading } from "./helpers/source-reading.js";

// The owner, 5 Nov 2026: an answer says beside each key study it cites how it was read, its words copied in
// source_reading. These fixtures isolate other checks, so each call gets the shared helper's reading words.
const finalizeResearch = (...args: Parameters<typeof finalizeResearchUnwrapped>) =>
  finalizeResearchUnwrapped(withSourceReading(args[0], { check: args[1] }), args[1]);

const SECRET = "full-text-section-search-test-secret-0123456789";
const QUERY = 'METHODS:"carbidopa"';
const DOI = "10.1000/section";
const CAVEAT = "Where it says something was not found, the full-text searches covered Europe PMC's full texts only, about 30% of PubMed records.";
const sign = (kind: Parameters<typeof issueResearchReceipt>[0], claims: Parameters<typeof issueResearchReceipt>[1]) =>
  issueResearchReceipt(kind, claims, { secret: SECRET });
const receipt = (query = QUERY, claims: Parameters<typeof issueResearchReceipt>[1] = {}) =>
  sign("literature_search", { src: "europepmc", q: discoveryQueryDigest([query]), ft: ["METHODS"], ...claims });
const base = (overrides: Partial<FinalizeResearchInput> = {}): FinalizeResearchInput => ({
  receipts: [sign("study_audit", { id: DOI, status: "complete_no_unresolved_fields" })],
  research_target: "Synthetic article section search", research_depth: "deep", treatment_choice: "not_compared",
  community_evidence: "not_relevant", not_relevant_basis: "no_real_world_outcome", question_about: "other",
  not_relevant_reason: "Synthetic exact syntax and receipt checks.",
  commercial_review_applicability: { status: "not_applicable", reason: "Synthetic fixture concerns no commercial product." },
  intervention_identity: { status: "not_applicable", reason: "Synthetic fixture contains no study intervention." },
  lab_preparation: { status: "not_applicable", reason: "Synthetic fixture interprets no lab result and plans no test." },
  key_sources: [{ read_depth: "partial_text" as const, answer_marker: "Study", id: DOI, status: "validated", funding: "independent" as const }], absence_claims: [], scale_results: [], binary_results: [], user_observations: [], proposed_tests: [], safety_claims: [], safety_question: false, key_terms: [], mechanism_claims: [], recommendations: [],
  answer_draft: `[Study](https://doi.org/${DOI}) reports a synthetic mechanism.`, ...overrides
});
// The answer carries the sentence its no_real_world_outcome declaration requires (owner question 125).
const check = (input: FinalizeResearchInput) => assertNextStepsContract(finalizeResearch(withCommunitySkip(input), { secret: SECRET }));

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("Europe PMC section syntax", () => {
  it.each([
    ['"METHODS:x RESULTS:y" ABSTRACT:z', []],
    ['"an escaped \\" METHODS:x" TABLE:y', ["TABLE"]],
    ['methods:x OR Results:y OR METHODS:z', ["METHODS", "RESULTS"]],
    ['((INTRO:x AND (BODY:y OR COMP_INT:z)))', ["BODY", "COMP_INT", "INTRO"]],
    ['ABSTRACT:x TITLE:y', []], ['UNKNOWN:x NOTMETHODS:y _TABLE:z 2FIG:x éBODY:y 𐐀BODY:y METHODſ:z', []],
    ['METHODS :x RESULTS_MORE:x', []], ['', []], ['"METHODS:x', []]
  ] as Array<[string, string[]]>)("detects fields in %s", (query, expected) => {
    expect(europePmcSections(query)).toEqual(expected);
  });
  it("recognizes every supported code once in sorted order", () => {
    expect(europePmcSections(EUROPE_PMC_SECTIONS.map((code) => `${code}:x ${code.toLowerCase()}:y`).join(" OR ")))
      .toEqual([...EUROPE_PMC_SECTIONS].sort());
  });
  it("scans a long quoted phrase and unknown token without searching their suffixes", () => {
    expect(europePmcSections(`"${'METHODS:x '.repeat(10_000)}" ${'x'.repeat(100_000)}RESULTS:y FIG:z`)).toEqual(["FIG"]);
  });
});

describe("section search through the in-memory MCP endpoint", () => {
  it.each([
    [QUERY, ["METHODS"]], ['((results:x) OR methods:y)', ["METHODS", "RESULTS"]],
    ['ABSTRACT:x', []], ['plain terms', []], ['"METHODS:x" TITLE:y', []]
  ] as Array<[string, string[]]>)("returns scope and signed section claims for %s", async (query, sections) => {
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
    vi.stubEnv("ASKRIGOR_FINDINGS_LIBRARY", "false");
    const fetch = vi.fn(async () => new Response(JSON.stringify({
      version: "6.9", hitCount: 0, request: { queryString: query, cursorMark: "*", pageSize: 20 }, resultList: { result: [] }
    }), { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    const server = createAskRigorServer();
    const client = new Client({ name: "section-search-test", version: "1" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    await server.connect(b);
    await client.connect(a);
    try {
      const result = await client.callTool({ name: "search_europe_pmc", arguments: { query, page_size: 20 } });
      expect(result.isError, JSON.stringify(result)).not.toBe(true);
      const output = result.structuredContent as { research_receipt: string; full_text_scope?: unknown };
      expect(output.full_text_scope).toEqual(sections.length === 0 ? undefined : {
        sections, coverage: EUROPE_PMC_FULL_TEXT_COVERAGE
      });
      const verified = verifyResearchReceipt(output.research_receipt, { secret: SECRET });
      expect(verified).toMatchObject({ ok: true, kind: "literature_search", claims: { src: "europepmc", q: discoveryQueryDigest([query]) } });
      if (!verified.ok) throw new Error("Receipt failed verification");
      expect(verified.claims.ft).toEqual(sections.length === 0 ? undefined : sections);
      expect(fetch).toHaveBeenCalledTimes(1);
      if (sections.length > 0) {
        const request = base({ receipts: [...base().receipts, output.research_receipt], full_text_search: { status: "run", queries: [query] } });
        const finalized = await client.callTool({ name: "finalize_research", arguments: withSourceReading({ ...withCommunitySkip(request) }) });
        expect(finalized.isError).not.toBe(true);
        expect(assertNextStepsContract(finalized.structuredContent as FinalizeResearchOutput).status).toBe("ready_with_limits");
      }
    } finally { await client.close(); await server.close(); }
  });
  it("publishes the scope and descriptive declaration", () => {
    const tool = inventory.tools.find(({ name }) => name === "search_europe_pmc")!;
    expect(tool.description).toContain("Such results carry full_text_scope");
    expect(JSON.stringify(tool.outputSchema)).toContain('"full_text_scope"');
    const finalizer = inventory.tools.find(({ name }) => name === "finalize_research")!;
    expect(JSON.stringify(finalizer.inputSchema)).toContain("Records the model's declaration of full-text search");
  });
});

describe("full_text_search declaration gate", () => {
  it("requires a declaration with key sources and adds the refresh hint", () => {
    const result = check(base());
    expect(result.status).toBe("ready_with_limits");
    expect(advisoryNotes(result)).toContain("Give full_text_search: status run with queries searched in Europe PMC article sections, or status not_needed with reason.");
    expect(advisoryNotes(result)).toContain(TOOL_LIST_REFRESH_HINT);
  });
  it("does not require it without key sources", () => {
    expect(check(base({ key_sources: [] })).next_steps.join(" ")).not.toContain("full_text_search");
  });
  it("accepts every query matched to a verified section receipt", () => {
    const second = "RESULTS:harms";
    expect(check(base({ receipts: [...base().receipts, receipt(), receipt(second, { ft: ["RESULTS"] })],
      full_text_search: { status: "run", queries: [QUERY.toLowerCase(), second] } })).status).toBe("ready_with_limits");
  });
  it.each([
    ["unmatched query", receipt("METHODS:other")],
    ["no section claim", receipt(QUERY, { ft: undefined })],
    ["empty section claim", receipt(QUERY, { ft: [] })],
    ["PubMed receipt", receipt(QUERY, { src: "pubmed" })],
    ["wrong kind", sign("youtube_search", { src: "europepmc", q: discoveryQueryDigest([QUERY]), ft: ["METHODS"] })],
    ["unverified receipt", issueResearchReceipt("literature_search", { src: "europepmc", q: discoveryQueryDigest([QUERY]), ft: ["METHODS"] }, { secret: "other-test-signing-secret-0123456789" })]
  ])("refuses %s with a precise executable step", (_name, token) => {
    const result = check(base({ receipts: [...base().receipts, token], full_text_search: { status: "run", queries: [QUERY] } }));
    expect(result.status).toBe("ready_with_limits");
    expect(advisoryNotes(result).some((step) => step.includes(JSON.stringify(QUERY)) && step.includes("search_europe_pmc") && step.includes("research_receipt"))).toBe(true);
  });
  it("accepts not_needed with the model's reason", () => {
    expect(check(base({ full_text_search: { status: "not_needed", reason: "The question is answered by the audited abstracts." } })).status).toBe("ready_with_limits");
  });
  it.each([
    { status: "not_needed", reason: "short" },
    { status: "not_needed", reason: " ".repeat(10) }, { status: "not_needed", reason: "x".repeat(301) },
    { status: "run", queries: [] }, { status: "run", queries: Array(11).fill(QUERY) },
    { status: "run", queries: [""] }, { status: "run", queries: ["x".repeat(501)] },
    { status: "searched", queries: [QUERY] }, { status: "run", queries: [QUERY], coverage: "Europe PMC full texts" }
  ])("rejects invalid input %j", (full_text_search) => {
    expect(finalizeResearchRuntimeInputSchema().safeParse({ ...base(), full_text_search }).success).toBe(false);
  });
  // One object, not two alternatives (ChatGPT's app showed the union as "unknown", 2026-10-16): a status without its
  // field gets the declaration step, and a field the status does not use is left unused.
  it.each([{ status: "run" as const }, { status: "not_needed" as const }])("asks for the field %j needs", (full_text_search) => {
    expect(advisoryNotes(check(base({ full_text_search })))).toContain(
      "Give full_text_search: status run with queries searched in Europe PMC article sections, or status not_needed with reason.");
  });
  it("leaves the field a status does not use unused", () => {
    expect(check(base({ full_text_search: { status: "not_needed", reason: "A valid reason here.", queries: [QUERY] } }))
      .status).toBe("ready_with_limits");
    expect(advisoryNotes(check(base({ full_text_search: { status: "run", queries: [QUERY], reason: "Not used with run." } })))
      .join(" ")).toContain(`full_text_search query ${JSON.stringify(QUERY)} has no verified Europe PMC section-search receipt`);
  });
  it("requires the coverage caveat, including its translated rendering", () => {
    const quote = "The searches did not locate support.";
    const request = base({ receipts: [...base().receipts, receipt()], full_text_search: { status: "run", queries: [QUERY] },
      absence_claims: [{ quote, state: "support_not_located" }], answer_draft: `${base().answer_draft} ${quote}` });
    const first = check(request);
    expect(first.limits).toContain(CAVEAT);
    expect(first.limits).toContain(CAVEAT);
    expect(first.status).toBe("ready_with_limits");
    expect(check({ ...request, answer_draft: `${request.answer_draft} ${first.caveats.join(" ")}` }).status).toBe("ready_with_limits");
    const text = "Les recherches en texte intégral ne couvraient que les textes d'Europe PMC, environ 30 % des notices PubMed.";
    const translated = { ...request, answer_language: "fr", caveat_renderings: [{ caveat: CAVEAT, text }],
      answer_draft: `${request.answer_draft} ${first.caveats.filter((caveat) => caveat !== CAVEAT).join(" ")} ${text}` };
    expect(check(translated).status).toBe("ready_with_limits");
    expect(check({ ...translated, answer_draft: translated.answer_draft.replace(text, "") }).status).toBe("ready_with_limits");
  });
  it("adds no coverage caveat for not_needed or for an answer without a not-found claim", () => {
    expect(check(base({ full_text_search: { status: "not_needed", reason: "No section search needed for this fixture." } })).limits).not.toContain(CAVEAT);
    expect(check(base({ receipts: [...base().receipts, receipt()], full_text_search: { status: "run", queries: [QUERY] } })).limits).not.toContain(CAVEAT);
  });
});
