import { readFile } from "node:fs/promises";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, describe, expect, it, vi } from "vitest";

import { loadProtocol } from "../packages/protocol/src/index.js";
import {
  COMMUNITY_DISCOVERY_SEARCH_NOTE, DISCOVERY_SEARCH_NOTE, OPEN_COMMUNITY_DISCOVERY_NOT_RUN, OPEN_DISCOVERY_FIRST_PAGE_START,
  OPEN_DISCOVERY_NOT_RUN, OPEN_DISCOVERY_ROW_GUIDANCE, familyPhrase, notFollowedUpCaveat, reviewOpenDiscovery,
} from "../apps/research-mcp/src/open-discovery.js";
import { laterInputNames } from "../apps/research-mcp/src/later-inputs.js";
import {
  FINAL_CHECK_BLOCKING_RULES, communitySkipCaveat, finalizeResearch,
} from "../apps/research-mcp/src/research-finalization-gate.js";
import {
  RESEARCH_PLANNER_OUTPUT_SCHEMA, RESEARCH_PLANNER_RUBRIC, researchPlanOf,
} from "../apps/research-mcp/src/research-planner.js";
import { discoveryQueryDigest, issueResearchReceipt, verifyResearchReceipt }
  from "../apps/research-mcp/src/research-receipts.js";
import { DEFAULT_RESEARCH_STEERING } from "@askrigor/evidence-repository";

import {
  DISCOVERY_FOLLOW_UP, DISCOVERY_GO_AHEAD, OPEN_DISCOVERY_AT_THE_SCREEN, RESEARCH_MENU_SHAPE,
  framingGuidance, framingNextStep, planNextStep, planResearch, planResearchText, researchMenuSchema,
  type ResearchMenuInput,
} from "../apps/research-mcp/src/research-steering.js";
import { createAskRigorServer } from "../apps/research-mcp/src/server.js";
import { advisoryNotes, assertNextStepsContract } from "./helpers/finalize-next-steps-contract.js";

// AskRigor#527 (owner answer 424a, 27 Nov 2026): an open request's research starts with a search seeded only by the
// condition, its stage and the outcomes that matter; the search is marked and its receipt records it; each family it
// turns up is followed up by name or the answer says why not; the final check never blocks on any of it. Every
// condition, treatment and count here is invented.
const SECRET = "open-discovery-test-secret-0123456789abcdef";
const sign = (kind: Parameters<typeof issueResearchReceipt>[0], claims: Parameters<typeof issueResearchReceipt>[1]) =>
  issueResearchReceipt(kind, claims, { secret: SECRET });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

// The search tools ------------------------------------------------------------------------------------------------

describe("a search marked as the open discovery search, and its order (later inputs; no tool list changes)", () => {
  const call = async (name: string, args: Record<string, unknown>) => {
    vi.stubEnv("NCBI_TOOL", "askrigor-open-discovery-tests");
    vi.stubEnv("NCBI_EMAIL", "maintainer@example.test");
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
    const server = createAskRigorServer();
    const client = new Client({ name: "open-discovery-test", version: "0.1.0" });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    try {
      const result = await client.callTool({ name, arguments: args });
      const content = result.structuredContent as { research_receipt?: string };
      const text = (result.content as Array<{ type: string; text?: string }>).map(({ text }) => text ?? "").join("\n");
      const receipt = content.research_receipt === undefined ? undefined
        : verifyResearchReceipt(content.research_receipt, { secret: SECRET });
      return { result, text, claims: receipt?.ok === true ? receipt.claims : undefined };
    } finally {
      await client.close();
      await server.close();
    }
  };
  /** PubMed: ESearch answers `count` PMIDs from retstart; every ESearch URL is kept. */
  const stubPubmed = (count: number): URL[] => {
    const urls: URL[] = [];
    vi.stubGlobal("fetch", vi.fn(async (input: URL | RequestInfo) => {
      const url = new URL(String(input));
      if (!url.pathname.endsWith("/esearch.fcgi")) return new Response("{}", { status: 200 });
      urls.push(url);
      const retstart = Number(url.searchParams.get("retstart"));
      const retmax = Number(url.searchParams.get("retmax"));
      const idlist = Array.from({ length: Math.max(0, Math.min(count, retstart + retmax) - retstart) },
        (_, index) => String(40_000_001 + retstart + index));
      return new Response(JSON.stringify({ header: { type: "esearch", version: "0.3" },
        esearchresult: { count: String(count), retmax: String(idlist.length), retstart: String(retstart), idlist } }),
      { status: 200 });
    }));
    return urls;
  };

  it("adds discovery and sort to the three searches' later inputs only", () => {
    expect(laterInputNames("search_pubmed")).toEqual(["discovery", "sort"]);
    expect(laterInputNames("search_clinical_trials")).toEqual(["discovery", "sort"]);
    expect(laterInputNames("search_europe_pmc")).toEqual(["index", "discovery", "sort"]);
    expect(laterInputNames("finalize_research")).toContain("open_discovery");
  });

  it("signs a PubMed discovery search's mark and date order, and says what it asks next", async () => {
    const urls = stubPubmed(1_250);
    const { text, claims } = await call("search_pubmed", { query: "condition stage outcome", page_size: 20,
      later_inputs: { discovery: true, sort: "date" } });
    expect(urls[0]!.searchParams.get("sort")).toBe("pub_date");
    expect(claims).toMatchObject({ src: "pubmed", q: discoveryQueryDigest(["condition stage outcome"]), ret: "20",
      n: "1250", dv: "1", so: "date" });
    // A first page with more after it: no later page, not the end.
    expect(claims).not.toHaveProperty("pa");
    expect(claims).not.toHaveProperty("x");
    expect(text).toContain(DISCOVERY_SEARCH_NOTE);
  });

  it("keeps PubMed's own order when asked for citations, and says so; an unmarked search signs no mark", async () => {
    const urls = stubPubmed(30);
    const { text, claims } = await call("search_pubmed", { query: "another query",
      later_inputs: { sort: "citations" } });
    expect(urls[0]!.searchParams.has("sort")).toBe(false);
    expect(text).toContain("PubMed cannot sort by citations, so this page is in its own order.");
    expect(text).not.toContain(DISCOVERY_SEARCH_NOTE);
    expect(claims).toMatchObject({ src: "pubmed", ret: "30", n: "30", x: "1" });
    for (const key of ["dv", "so", "pa"]) expect(claims).not.toHaveProperty(key);
  });

  it("signs a later page as one, and the end of the results", async () => {
    stubPubmed(45);
    const cursor = Buffer.from(JSON.stringify({ retstart: 20 })).toString("base64url");
    const { claims } = await call("search_pubmed", { query: "condition stage outcome", page_size: 25, cursor,
      later_inputs: { discovery: true, sort: "date" } });
    expect(claims).toMatchObject({ dv: "1", so: "date", pa: "1", x: "1", ret: "25" });
  });

  it("sorts a Europe PMC discovery search by citations, as Europe PMC names that order", async () => {
    const page = JSON.parse(await readFile(new URL("fixtures/europe-pmc/search-page-1.json", import.meta.url), "utf8"));
    const urls: URL[] = [];
    vi.stubGlobal("fetch", vi.fn(async (input: URL | RequestInfo) => {
      const url = new URL(String(input));
      urls.push(url);
      return new Response(JSON.stringify({ ...page, hitCount: 2, nextCursorMark: undefined, request: { ...page.request,
        queryString: url.searchParams.get("query"), cursorMark: url.searchParams.get("cursorMark"),
        pageSize: Number(url.searchParams.get("pageSize")), sort: url.searchParams.get("sort") } }), { status: 200 });
    }));
    const { text, claims } = await call("search_europe_pmc", { query: "condition stage outcome", page_size: 2,
      later_inputs: { discovery: true, sort: "citations" } });
    expect(urls[0]!.searchParams.get("sort")).toBe("CITED desc");
    expect(claims).toMatchObject({ src: "europepmc", dv: "1", so: "citations", x: "1" });
    expect(text).toContain(DISCOVERY_SEARCH_NOTE);
  });

  it("refuses a Europe PMC answer that echoes another order than the one asked for", async () => {
    const page = JSON.parse(await readFile(new URL("fixtures/europe-pmc/search-page-1.json", import.meta.url), "utf8"));
    vi.stubGlobal("fetch", vi.fn(async (input: URL | RequestInfo) => {
      const url = new URL(String(input));
      return new Response(JSON.stringify({ ...page, hitCount: 2, nextCursorMark: undefined, request: { ...page.request,
        queryString: url.searchParams.get("query"), cursorMark: url.searchParams.get("cursorMark"),
        pageSize: Number(url.searchParams.get("pageSize")), sort: "P_PDATE_D desc" } }), { status: 200 });
    }));
    const { claims, result } = await call("search_europe_pmc", { query: "condition stage outcome", page_size: 2,
      later_inputs: { sort: "citations" } });
    expect(claims).toBeUndefined();
    expect((result.structuredContent as { access_status: string }).access_status).toBe("error");
  });

  it("pages the registry newest first, and keeps its own order when asked for citations", async () => {
    const { nextPageToken: _fixtureToken, ...studies } = JSON.parse(await readFile(
      new URL("fixtures/clinical-trials/search-page-1.json", import.meta.url), "utf8")) as Record<string, unknown>;
    const urls: URL[] = [];
    vi.stubGlobal("fetch", vi.fn(async (input: URL | RequestInfo) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/version")) {
        return new Response(JSON.stringify({ apiVersion: "2.0", dataTimestamp: "2026-11-26T09:00:00" }), { status: 200 });
      }
      urls.push(url);
      // The first page leaves a next page; the next page ends the results.
      return new Response(JSON.stringify({ ...studies, ...(url.searchParams.has("pageToken") ? {}
        : { nextPageToken: "next-page-token" }) }), { status: 200 });
    }));
    const dated = await call("search_clinical_trials", { query: "condition stage", page_size: 100,
      later_inputs: { discovery: true, sort: "date" } });
    expect(urls[0]!.searchParams.get("sort")).toBe("StudyFirstPostDate:desc");
    expect(dated.claims).toMatchObject({ src: "ctgov", dv: "1", so: "date" });
    expect(dated.claims).not.toHaveProperty("x");
    const later = await call("search_clinical_trials", { query: "condition stage", page_token: "next-page-token",
      later_inputs: { discovery: true, sort: "citations" } });
    expect(urls[1]!.searchParams.has("sort")).toBe(false);
    expect(later.text).toContain("ClinicalTrials.gov cannot sort by citations, so this page is in its own order.");
    expect(later.claims).toMatchObject({ dv: "1", pa: "1", x: "1" });
    expect(later.claims).not.toHaveProperty("so");
  });
});

// The final check ---------------------------------------------------------------------------------------------------

const TARGET = "Ways to recover function years after an injury";
const DOI = "10.1000/discovery-trial";
const AUDITED = "full text read, methods audited by AskRigor";
const REASON = "Synthetic fixture isolates the open discovery declaration.";
const NOT_APPLICABLE = { status: "not_applicable" as const, reason: REASON };
const DISCOVERY_QUERY = "injury chronic function cognition mood";
const FOLLOW_QUERY = "familyone chronic injury";
const searchReceipt = (query: string, claims: Record<string, string | number> = {}) =>
  sign("literature_search", { src: "pubmed", q: discoveryQueryDigest([query]), ret: 20, n: 1_250, ...claims });
const FOLLOWED_SENTENCE = "A search for familyone found two small uncontrolled studies.";
const input = (overrides: Record<string, unknown> = {}, later: Record<string, unknown> = {}) => ({
  receipts: [sign("study_audit", { doi: DOI, content: "a".repeat(16) })],
  research_target: TARGET, research_depth: "deep", treatment_choice: "not_compared",
  community_evidence: "not_relevant", not_relevant_basis: "no_real_world_outcome", question_about: "other",
  not_relevant_reason: REASON, commercial_review_applicability: NOT_APPLICABLE, intervention_identity: NOT_APPLICABLE,
  full_text_search: { status: "not_needed", reason: REASON }, lab_preparation: NOT_APPLICABLE,
  key_sources: [{ id: DOI, status: "validated", funding: "no_stake_found" as const, read_depth: "full_text_audited", answer_marker: "Trial" }],
  absence_claims: [], scale_results: [], binary_results: [], user_observations: [], proposed_tests: [], key_terms: [],
  safety_claims: [], safety_question: false, mechanism_claims: [], recommendations: [],
  answer_draft: [`[Trial](https://doi.org/${DOI}) (${AUDITED}) tested a program.`, FOLLOWED_SENTENCE,
    communitySkipCaveat(REASON)].join("\n\n"),
  later_inputs: { source_reading: [{ source: DOI, reading: "full_text_audited", quote: AUDITED }], ...later },
  ...overrides
});
const check = (overrides: Record<string, unknown> = {}, later: Record<string, unknown> = {}) =>
  assertNextStepsContract(finalizeResearch(input(overrides, later), { secret: SECRET }));
const notes = (result: ReturnType<typeof check>) => advisoryNotes(result).join("\n");
// The fixture's own limit: it declares that firsthand reports were not searched.
const SKIP = communitySkipCaveat(REASON);
const limits = (result: ReturnType<typeof check>) => result.limits.filter((limit) => limit !== SKIP);
const ASK_COMPARED = "open_discovery is missing: the answer compares treatment options.";
const ASK_RAN = "open_discovery is missing: this research marked";

describe("the final check reads the open discovery declaration against the receipts (notes and limits only)", () => {
  it("keeps the six blocking checks, and blocks on none of this", () => {
    expect(FINAL_CHECK_BLOCKING_RULES).toEqual(["source_provenance", "read_depth", "numbers", "harm_screen",
      "retractions", "plain_answer_comparison", "funding"]);
    for (const result of [
      check({}, { open_discovery: { open: true } }),
      check({ receipts: [...input().receipts, searchReceipt(DISCOVERY_QUERY, { dv: "1" })] },
        { open_discovery: { open: true, leads: [{ family: "familytwo", state: "not_followed_up" },
          { family: "familythree", state: "followed_up", search_query: "never searched" }] } }),
    ]) {
      expect(result.next_steps).toEqual([]);
      expect(result.status).toBe("ready_with_limits");
    }
  });

  it("asks nothing of a question it isn't told is open: no declaration, no discovery search, no comparison", () => {
    const result = check();
    expect(notes(result)).not.toContain("open_discovery");
    expect(limits(result)).toEqual([]);
  });

  it("asks a treatment comparison to say whether its question was open, as a note, and adds no limit", () => {
    const result = check({ treatment_choice: "compared", option_classes: [{ option_class: "programs",
      state: "researched", search_query: DISCOVERY_QUERY, answer_quote: FOLLOWED_SENTENCE }],
    receipts: [...input().receipts, searchReceipt(DISCOVERY_QUERY)] });
    expect(notes(result)).toContain(ASK_COMPARED);
    expect(result.limits).not.toContain(OPEN_DISCOVERY_NOT_RUN);
  });

  it("never widens a question declared not open: no note, no limit, whatever it compares", () => {
    for (const treatment of ["compared", "not_compared"] as const) {
      const result = check({ treatment_choice: treatment, option_classes: [{ option_class: "programs",
        state: "researched", search_query: DISCOVERY_QUERY, answer_quote: FOLLOWED_SENTENCE }],
      receipts: [...input().receipts, searchReceipt(DISCOVERY_QUERY)] }, { open_discovery: { open: false } });
      expect(notes(result)).not.toContain("open_discovery");
      expect(notes(result)).not.toContain("open discovery");
      expect(result.limits.join(" ")).not.toContain("open discovery search");
    }
  });

  it("makes a missing discovery search for an open question a limit, with what to do in a note", () => {
    const result = check({}, { open_discovery: { open: true } });
    expect(result.limits).toContain(OPEN_DISCOVERY_NOT_RUN);
    expect(notes(result)).toContain("no search passed here was marked as the open discovery search");
  });

  it("makes a discovery search that read only its first page a limit, with its counts", () => {
    const firstPage = check({ receipts: [...input().receipts, searchReceipt(DISCOVERY_QUERY, { dv: "1", so: "date" })] },
      { open_discovery: { open: true, leads: [] } });
    expect(firstPage.limits).toContain(`${OPEN_DISCOVERY_FIRST_PAGE_START} PubMed: 20 of 1,250 records.`);
    expect(firstPage.limits).not.toContain(OPEN_DISCOVERY_NOT_RUN);
    // A later page of the same query, marked or not, or a page that ended the results, is past the first page.
    for (const more of [searchReceipt(DISCOVERY_QUERY, { pa: "1", ret: 20 }), searchReceipt(DISCOVERY_QUERY, { x: "1" })]) {
      const paged = check({ receipts: [...input().receipts, searchReceipt(DISCOVERY_QUERY, { dv: "1" }), more] },
        { open_discovery: { open: true, leads: [] } });
      expect(limits(paged)).toEqual([]);
    }
  });

  it("asks for the declaration when a search was marked as the discovery search", () => {
    const result = check({ receipts: [...input().receipts, searchReceipt(DISCOVERY_QUERY, { dv: "1", x: "1" })] });
    expect(notes(result)).toContain(`${ASK_RAN} 1 search as the open discovery search.`);
    expect(limits(result)).toEqual([]);
  });

  it("follows each family up by name in a search of its own, shown in the answer, or makes it a limit", () => {
    const receipts = [...input().receipts, searchReceipt(DISCOVERY_QUERY, { dv: "1", x: "1" }),
      searchReceipt(FOLLOW_QUERY, { x: "1" })];
    const followed = check({ receipts }, { open_discovery: { open: true, leads: [
      { family: "familyone", state: "followed_up", search_query: FOLLOW_QUERY, answer_quote: FOLLOWED_SENTENCE }] } });
    expect(limits(followed)).toEqual([]);
    expect(notes(followed)).not.toContain("open_discovery");
    // Its sentence is looked up with the other declared quotes.
    const unshown = check({ receipts }, { open_discovery: { open: true, leads: [
      { family: "familyone", state: "followed_up", search_query: FOLLOW_QUERY, answer_quote: "Not in the answer." }] } });
    expect(notes(unshown)).toContain("open_discovery.leads[0].answer_quote gives text the answer does not show");
    const result = check({ receipts }, { open_discovery: { open: true, leads: [
      { family: "familytwo", state: "not_followed_up", reason: "No study in people was found for it." },
      { family: "familythree", state: "followed_up", search_query: DISCOVERY_QUERY, answer_quote: FOLLOWED_SENTENCE },
      { family: "familyfour", state: "followed_up", search_query: "never searched", answer_quote: FOLLOWED_SENTENCE },
      { family: "familyfive", state: "not_followed_up" },
      { family: "  FamilyTwo. ", state: "not_followed_up", reason: "The same family, named again." }] } });
    expect(result.limits).toContain(notFollowedUpCaveat(["familytwo", "familythree", "familyfour", "familyfive"]));
    expect(notFollowedUpCaveat(["familytwo"])).toBe("A family of treatments the open discovery search turned up that " +
      "this research did not follow up by name: familytwo.");
    const said = notes(result);
    expect(said).toContain("open_discovery.leads[1].search_query is the open discovery search itself");
    expect(said).toContain("open_discovery.leads[2].search_query is not the query of any literature search passed here");
    expect(said).toContain("open_discovery.leads[3] is not_followed_up without reason");
    expect(said).toContain("open_discovery.leads[4] names the same family as open_discovery.leads[0]");
    expect(result.next_steps).toEqual([]);
  });

  it("names a family in any language and drops an unusable part with a note naming its place", () => {
    expect(familyPhrase(" 長期の  運動；療法 。")).toBe("長期の 運動，療法");
    const review = reviewOpenDiscovery({ open: "yes", leads: "familyone", extra: 1 }, { receipts: [] });
    expect(review.notes.map(({ note }) => note.text)).toEqual([
      "open_discovery: a field it doesn't take, left out: give only open and leads.",
      "open_discovery.open: dropped: expected true or false.",
      "open_discovery.leads: dropped: expected a list.",
    ]);
    expect(review.limits).toEqual([]);
    const lead = reviewOpenDiscovery({ open: true, leads: [{ family: "x", state: "maybe" }] }, { receipts: [] });
    expect(lead.notes.map(({ note }) => note.text)).toContain("open_discovery.leads[0]: dropped: family, state are not " +
      "usable; " + OPEN_DISCOVERY_ROW_GUIDANCE);
  });
});

// The plan -------------------------------------------------------------------------------------------------------

const ABOUT = "The question asks what helps people regain function long after an injury.";
const task = (line: string, kind: string, discovery = false) =>
  ({ task: line, kind, could_change: "conclusion", person_asked: false, sources: 2, discovery });
const OPEN_REPLY = {
  about: ABOUT, steering_choice: "none", lane: "research", person_said_go_on: false,
  tasks: [task("Find the treatments with the strongest trials", "study_search"),
    task("Read what people who recovered report", "forum_thread"),
    task("Find what is being tried for long-term recovery, by condition, stage and outcomes, past page 1", "study_search", true),
    task("Follow up by name the families the open search turns up", "study_search")],
  discovery_searches: [
    { source: "pubmed", query: "injury[tiab] AND chronic AND (function OR cognition OR mood)", sort: "date" },
    { source: "europe_pmc", query: "chronic injury recovery function trial", sort: "citations" },
    { source: "europe_pmc", query: "(chronic) AND (injury) AND (function OR mood)", sort: "relevance" },
    { source: "clinical_trials", query: "chronic injury", sort: "citations" },
    { source: "pubmed", query: "injury[tiab] AND chronic AND (function OR cognition OR mood)", sort: "date" },
    { source: "scholar", query: "not a source this plan can name", sort: "date" },
    { source: "pubmed", query: "", sort: "date" },
  ],
};

describe("the planning call's open discovery search (rubric 2026-11-27.3)", () => {
  it("puts the marked study search first, marked, with its searches, each source in an order it can give", () => {
    const plan = researchPlanOf(OPEN_REPLY, 2)!;
    expect(plan.lane).toBe("research");
    expect(plan.tasks.map(({ task, discovery }) => [task.slice(0, 30), discovery ?? false])).toEqual([
      ["Find what is being tried for l", true], ["Find the treatments with the s", false],
      ["Read what people who recovered", false], ["Follow up by name the families", false]]);
    expect(plan.discoverySearches).toEqual([
      { source: "pubmed", query: "injury[tiab] AND chronic AND (function OR cognition OR mood)", sort: "date" },
      { source: "europe_pmc", query: "chronic injury recovery function trial", sort: "citations" },
      // The source's own order is relevance.
      { source: "europe_pmc", query: "(chronic) AND (injury) AND (function OR mood)", sort: "relevance" },
      // The registry sorts by date only.
      { source: "clinical_trials", query: "chronic injury", sort: "date" },
    ]);
  });

  it("adds nothing to a plan the model did not mark: emergencies, look-ups and named options stay as planned", () => {
    for (const reply of [
      // An emergency: urgent care, no discovery search.
      { ...OPEN_REPLY, discovery_searches: [], tasks: [task("Check the signs that need emergency care now", "other"),
        task("Find what emergency teams do first", "study_search")] },
      // A look-up: one fact from one named source.
      { ...OPEN_REPLY, lane: "light", discovery_searches: [], tasks: [task("Open the trial's table and quote the dose", "full_text")] },
      // Two named options, compared: searches that were left without a discovery task are dropped.
      { ...OPEN_REPLY, tasks: [task("Find trials comparing the two named drugs", "study_search"),
        task("Read the largest head-to-head trial in full", "full_text")] },
    ]) {
      const plan = researchPlanOf(reply, 1)!;
      expect(plan.tasks.map(({ task: line }) => line)).toEqual(reply.tasks.map(({ task: line }) => line));
      expect(plan.tasks.some(({ discovery }) => discovery === true)).toBe(false);
      expect(plan).not.toHaveProperty("discoverySearches");
      expect(plan.lane).toBe(reply.lane === "light" ? "light" : "research");
    }
  });

  it("keeps a discovery mark only on a study, registry, forum or video comment task, and makes a marked plan research", () => {
    for (const kind of ["abstract_screen", "full_text", "method_audit", "video_claims", "other"]) {
      const other = researchPlanOf({ ...OPEN_REPLY, tasks: [task("Read reports", kind, true)] }, 1)!;
      expect(other.tasks[0], kind).not.toHaveProperty("discovery");
      expect(other, kind).not.toHaveProperty("discoverySearches");
    }
    const light = researchPlanOf({ ...OPEN_REPLY, lane: "light", tasks: [task("Search the registry openly", "trial_registry", true)] }, 1)!;
    expect(light.lane).toBe("research");
    expect(light.tasks[0]).toMatchObject({ discovery: true });
  });

  it("asks the model for the mark and the searches, in a rubric that names no condition or treatment", () => {
    const task = RESEARCH_PLANNER_OUTPUT_SCHEMA.properties.tasks.items;
    expect(task.properties.discovery.type).toBe("boolean");
    expect(RESEARCH_PLANNER_OUTPUT_SCHEMA.properties.discovery_searches.items.required).toEqual(["source", "query", "sort"]);
    const rubric = RESEARCH_PLANNER_RUBRIC.replace(/\s+/gu, " ");
    expect(rubric).toContain("the first task is an open discovery search, before any task picks options to read");
    expect(rubric).toContain("never by an option's name");
    expect(rubric).toContain("write the query as groups joined by AND, each group's words joined by OR");
    expect(rubric).toContain("No query names a study design or an option.");
    expect(rubric).toContain("Do not add it to a request confined to named options, standard care, a diagnosis or a " +
      "look-up, or one whose words limit the options or sources, and never during an emergency");
  });
});

// The menu and its go-ahead ----------------------------------------------------------------------------------------

const MENU = (overrides: Partial<ResearchMenuInput> = {}): ResearchMenuInput => researchMenuSchema.parse({
  research_target: TARGET, steering_choice: "none",
  tasks: [{ task: "Find what is being tried, by condition, stage and outcomes", kind: "study_search",
    could_change: "detail", sources: 3, discovery: true },
  { task: "Read the strongest trial in full", kind: "full_text", could_change: "conclusion" }],
  discovery_searches: [{ source: "pubmed", query: "injury chronic function", sort: "relevance" },
    { source: "clinical_trials", query: "injury", sort: "date" }],
  ...overrides,
});

describe("the menu's open discovery task and its go-ahead", () => {
  it("always recommends the open discovery task, and its go-ahead names its searches", () => {
    const result = planResearch(MENU(), { ...DEFAULT_RESEARCH_STEERING, style: "autonomous" });
    expect(result.next).toBe("go_on");
    // Marked detail, it is recommended all the same, as a task the person asked for is.
    expect(result.recommended.map(({ task }) => task)).toEqual([1, 2]);
    expect(result.tasks[0]).toMatchObject({ discovery: true });
    expect(result.discovery_searches).toEqual([{ source: "pubmed", query: "injury chronic function", sort: "relevance" },
      { source: "clinical_trials", query: "injury", sort: "date" }]);
    const go = `Task 1 ${DISCOVERY_GO_AHEAD} Its searches, as AskRigor's plan wrote them: PubMed (search_pubmed) ` +
      `"injury chronic function", in its own order (no later_inputs.sort); ClinicalTrials.gov (search_clinical_trials) ` +
      `"injury", later_inputs.sort date. ${DISCOVERY_FOLLOW_UP}`;
    expect(planResearchText(result, new Set())).toContain(go);
    expect(planNextStep(result)).toContain(go);
  });

  it("says nothing of it once it is done, while the menu asks, or on a menu with none", () => {
    const steering = { ...DEFAULT_RESEARCH_STEERING, style: "autonomous" as const };
    const done = planResearch(MENU({ done: [1] }), steering);
    expect(planNextStep(done)).not.toContain(DISCOVERY_GO_AHEAD);
    expect(done).not.toHaveProperty("discovery_searches");
    const asked = planResearch(MENU(), { ...DEFAULT_RESEARCH_STEERING, style: "guided" });
    expect(asked.next).toBe("ask");
    expect(planResearchText(asked, new Set())).not.toContain(DISCOVERY_GO_AHEAD);
    const none = planResearch(MENU({ tasks: [{ task: "Read the strongest trial in full", kind: "full_text",
      could_change: "conclusion" }], discovery_searches: undefined }), steering);
    expect(planNextStep(none)).not.toContain(DISCOVERY_GO_AHEAD);
  });

  it("takes the mark from a menu the AI writes, and the searches only as the plan names them", () => {
    expect(RESEARCH_MENU_SHAPE).toContain("discovery, true only for the open discovery search of an open request");
    expect(researchMenuSchema.safeParse({ ...MENU(), discovery_searches: [{ source: "scholar", query: "x y z",
      sort: "date" }] }).success).toBe(false);
    expect(researchMenuSchema.safeParse({ ...MENU(), tasks: [{ task: "Search openly", kind: "study_search",
      could_change: "conclusion", discovery: false }] }).success).toBe(true);
  });

  it("tells every account's screen to start an open request with it, once", () => {
    for (const style of ["guided", "balanced", "autonomous"] as const) {
      const steering = { ...DEFAULT_RESEARCH_STEERING, style };
      for (const framing of [undefined, { likely_question: TARGET }]) {
        expect(framingGuidance(steering, framing).split(OPEN_DISCOVERY_AT_THE_SCREEN)).toHaveLength(2);
        expect(framingNextStep(steering, framing).split(OPEN_DISCOVERY_AT_THE_SCREEN)).toHaveLength(2);
      }
    }
    expect(OPEN_DISCOVERY_AT_THE_SCREEN).toContain("Do not widen requests confined to named options, standard care, a " +
      "diagnosis or a lookup; urgent action comes first.");
  });
});

// The fix names no condition or treatment ---------------------------------------------------------------------------

describe("the fix is general: no condition or treatment is named in its rules, prompts or texts", () => {
  // The bug report's own question and the names its answer missed: none may appear where the AI or the planning call
  // reads instructions. They appear here, in the test that checks the outcome, and nowhere else.
  const NAMES = [/iboga/iu, /\bTBI\b/u, /brain injur/iu, /concussion/iu, /psilocybin/iu, /veteran/iu];
  it("keeps them out of the rubric, the screen, the go-ahead, the search note, the limits and HRP's rule", async () => {
    const hrp = await loadProtocol("hrp");
    const rule = /<Rule name="OpenDiscoveryBeforeShortlist"[\s\S]*?<\/Rule>/u.exec(hrp)![0];
    for (const text of [RESEARCH_PLANNER_RUBRIC, JSON.stringify(RESEARCH_PLANNER_OUTPUT_SCHEMA),
      OPEN_DISCOVERY_AT_THE_SCREEN, DISCOVERY_GO_AHEAD, DISCOVERY_FOLLOW_UP, DISCOVERY_SEARCH_NOTE,
      COMMUNITY_DISCOVERY_SEARCH_NOTE, OPEN_DISCOVERY_NOT_RUN, OPEN_COMMUNITY_DISCOVERY_NOT_RUN,
      OPEN_DISCOVERY_FIRST_PAGE_START, RESEARCH_MENU_SHAPE, rule]) {
      for (const name of NAMES) expect(text, String(name)).not.toMatch(name);
    }
  });
});

// People's reports in the open discovery (the owner's addition of 27 Nov 2026: "we already were supposed to have a
// feedback loop as well between forums and research, looks like that has never worked?") ----------------------------

describe("the open discovery search of people's reports (the owner's addition of 27 Nov 2026)", () => {
  const literature = searchReceipt(DISCOVERY_QUERY, { dv: "1", x: "1" });
  const target = discoveryQueryDigest(["Ways to recover function years after an injury"]);
  // The declaration as given; undefined when none was (a default parameter would take its place).
  const review = (receipts: string[], communityResearched = true, raw: unknown = { open: true, leads: [] },
    declared = true) =>
    reviewOpenDiscovery(declared ? raw : undefined, { receipts: receipts.map((token) => {
      const verified = verifyResearchReceipt(token, { secret: SECRET });
      if (!verified.ok) throw new Error("unverified");
      return verified;
    }), communityResearched });

  it("takes a discovery mark on the searches of people's reports, as later inputs", () => {
    expect(laterInputNames("search_reddit_threads")).toEqual(["discovery"]);
    expect(laterInputNames("survey_youtube_community")).toEqual(["discovery"]);
    expect(laterInputNames("search_youtube")).toEqual(["channel_id", "discovery", "candidate_list"]);
  });

  it("makes a missing discovery of people's reports a limit when the community was researched", () => {
    const missing = review([literature]);
    expect(missing.limits).toEqual([OPEN_COMMUNITY_DISCOVERY_NOT_RUN]);
    expect(missing.notes.map(({ note }) => note.text).join(" ")).toContain("no search of people's reports passed " +
      "here was marked as the open discovery search");
    // Marked on a Reddit, YouTube or survey search; or the YouTube scout's first round, by the population target alone.
    for (const community of [
      sign("forum_search", { q: discoveryQueryDigest(["what finally worked"]), u: [], dv: "1" }),
      sign("youtube_search", { videos: [], access: "complete", q: discoveryQueryDigest(["what finally worked"]), dv: "1" }),
      sign("youtube_survey", { videos: [], access: "complete", searches: 1, q: target, target, dv: "1" }),
      sign("youtube_scout", { videos: [], open: 0, q: target, target }),
    ]) {
      const found = review([literature, community]);
      expect(found.limits).toEqual([]);
      expect(found.communityDiscoverySearches).toBe(1);
    }
    // A scout round searched with rediscovery leads, or an unmarked search, is no discovery of people's reports.
    for (const community of [
      sign("youtube_scout", { videos: [], open: 0, q: discoveryQueryDigest(["target", "a named lead"]), target }),
      sign("forum_search", { q: discoveryQueryDigest(["a named lead"]), u: [] }),
    ]) {
      expect(review([literature, community]).limits).toEqual([OPEN_COMMUNITY_DISCOVERY_NOT_RUN]);
    }
  });

  it("asks nothing of people's reports when the community was not researched, or the question is not open", () => {
    expect(review([literature], false).limits).toEqual([]);
    expect(review([literature], true, { open: false }).limits).toEqual([]);
    expect(review([literature], true, { open: false }).notes).toEqual([]);
  });

  it("asks for the declaration, and names community_leads, when only people's reports were searched as discovery", () => {
    const asked = review([sign("forum_search", { q: discoveryQueryDigest(["what finally worked"]), u: [], dv: "1" })],
      true, undefined, false);
    const said = asked.notes.map(({ note }) => note.text).join(" ");
    expect(said).toContain("open_discovery is missing: this research marked 1 search as the open discovery search.");
    expect(said).toContain("The families people's reports discuss go in later_inputs.community_leads.");
  });

  it("signs a YouTube search marked as the discovery of people's reports", async () => {
    vi.stubEnv("YOUTUBE_API_KEY", "open-discovery-youtube-key");
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
    const page = JSON.parse(await readFile(new URL("fixtures/youtube/search-page-1.json", import.meta.url), "utf8"));
    delete page.nextPageToken;
    vi.stubGlobal("fetch", vi.fn(async () => Response.json(page)));
    const server = createAskRigorServer();
    const client = new Client({ name: "open-discovery-youtube", version: "0.1.0" });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    try {
      for (const discovery of [true, false]) {
        const result = await client.callTool({ name: "search_youtube", arguments: { query: "what finally worked",
          ...(discovery ? { later_inputs: { discovery: true } } : {}) } });
        const receipt = verifyResearchReceipt((result.structuredContent as { research_receipt: string }).research_receipt,
          { secret: SECRET });
        const text = (result.content as Array<{ text?: string }>).map(({ text: line }) => line ?? "").join("\n");
        if (discovery) {
          expect(receipt).toMatchObject({ ok: true, kind: "youtube_search", claims: { dv: "1" } });
          expect(text).toContain(COMMUNITY_DISCOVERY_SEARCH_NOTE);
        } else {
          expect(receipt.ok && receipt.claims).not.toHaveProperty("dv");
          expect(text).not.toContain(COMMUNITY_DISCOVERY_SEARCH_NOTE);
        }
      }
    } finally {
      await client.close();
      await server.close();
    }
  });

  it("signs a YouTube survey marked as the discovery of people's reports, and sends the survey no mark", async () => {
    vi.stubEnv("YOUTUBE_API_KEY", "open-discovery-youtube-key");
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
    const page = JSON.parse(await readFile(new URL("fixtures/youtube/search-page-1.json", import.meta.url), "utf8"));
    delete page.nextPageToken;
    vi.stubGlobal("fetch", vi.fn(async () => Response.json(page)));
    const server = createAskRigorServer();
    const client = new Client({ name: "open-discovery-survey", version: "0.1.0" });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    try {
      const result = await client.callTool({ name: "survey_youtube_community", arguments: {
        research_question: TARGET, searches: [{ direction: "general", query: "what finally worked" }],
        later_inputs: { discovery: true } } });
      expect(result.isError, JSON.stringify(result.content).slice(0, 300)).not.toBe(true);
      const receipt = verifyResearchReceipt((result.structuredContent as { research_receipt: string }).research_receipt,
        { secret: SECRET });
      expect(receipt).toMatchObject({ ok: true, kind: "youtube_survey", claims: { dv: "1" } });
      expect((result.content as Array<{ text?: string }>).map(({ text: line }) => line ?? "").join("\n"))
        .toContain(COMMUNITY_DISCOVERY_SEARCH_NOTE);
    } finally {
      await client.close();
      await server.close();
    }
  });

  it("keeps the discovery of people's reports second, marked, with its searches in an order each source can give", () => {
    const plan = researchPlanOf({ ...OPEN_REPLY, tasks: [
      task("Read what people who recovered report", "forum_thread", true),
      task("Find the treatments with the strongest trials", "study_search"),
      task("Find what is being tried, by condition, stage and outcomes, past page 1", "study_search", true),
    ], discovery_searches: [
      { source: "reddit", query: "condition what finally worked", sort: "citations" },
      { source: "youtube", query: "condition what finally worked", sort: "date" },
      { source: "pubmed", query: "(condition) AND (treatment OR therapy)", sort: "relevance" },
    ] }, 2)!;
    expect(plan.tasks.map(({ task: line, discovery }) => [line.slice(0, 24), discovery ?? false])).toEqual([
      ["Find what is being tried", true], ["Read what people who rec", true], ["Find the treatments with", false]]);
    expect(plan.discoverySearches).toEqual([
      // Reddit orders by upvotes, as citations; YouTube's search by its own order.
      { source: "reddit", query: "condition what finally worked", sort: "citations" },
      { source: "youtube", query: "condition what finally worked", sort: "relevance" },
      { source: "pubmed", query: "(condition) AND (treatment OR therapy)", sort: "relevance" },
    ]);
    const result = planResearch(researchMenuSchema.parse({ research_target: TARGET, steering_choice: "none",
      tasks: plan.tasks, discovery_searches: plan.discoverySearches }), { ...DEFAULT_RESEARCH_STEERING, style: "autonomous" });
    const go = planNextStep(result);
    expect(go).toContain(`Task 1 ${DISCOVERY_GO_AHEAD} Task 2 searches people's reports the same way first, in ` +
      "people's own words, each search call with later_inputs.discovery true, in large pages (page_size 50 on YouTube), " +
      "reading past the first page while new families of treatments keep appearing. Then it reads the threads and videos " +
      "it turns up without later_inputs.discovery on thread reads or video audits.");
    expect(go).toContain('later_inputs.open_discovery as {open: true, leads}');
    expect(go).toContain('Each lead is {family, state: "followed_up", search_query, answer_quote}');
    expect(go).toContain('or {family, state: "not_followed_up", reason}');
    expect(go).toContain('Reddit (search_reddit_threads) "condition what finally worked", sort top; YouTube ' +
      '(scout_gemini_youtube_candidates as research_target, or search_youtube) "condition what finally worked", in its ' +
      'own order (no later_inputs.sort)');
    expect(DISCOVERY_FOLLOW_UP).toContain("the families people's reports discuss in later_inputs.community_leads");
    // The third round: a thread named only another member of the family; the family's own name found the missed study.
    expect(DISCOVERY_FOLLOW_UP).toContain("by the family's own name, not only the one option a record or report named");
    expect(COMMUNITY_DISCOVERY_SEARCH_NOTE)
      .toContain("by the family's own name, not only the one option a person named");
    expect(OPEN_DISCOVERY_AT_THE_SCREEN).toContain("search_reddit_threads and the YouTube scout or search_youtube " +
      "(later_inputs.discovery true on searches only, not thread reads or video audits)");
  });
});
