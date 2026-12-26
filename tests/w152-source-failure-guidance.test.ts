import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { errorEnvelope } from "@askrigor/contracts";
import { afterEach, expect, it, vi } from "vitest";
import { checkDelivery } from "./helpers/w140-delivery.js";
import { SWEEP_ARGUMENTS } from "./helpers/w140-sweep.js";
import { SOURCE_FAILURE_GUIDANCE_FIELD, serverDirectionPaths, serverDirectionValues, withGuidanceInventory } from "../apps/research-mcp/src/tool-result.js";

const adapters = vi.hoisted(() => ({
  searchPubmed: vi.fn(), fetchPubmedRecord: vi.fn(), searchEuropePmc: vi.fn(), searchOpenAlex: vi.fn(),
  searchClinicalTrials: vi.fn(), fetchClinicalTrial: vi.fn(), resolveDoi: vi.fn(), checkRetractionStatus: vi.fn(),
  searchYoutube: vi.fn(), getYoutubeVideo: vi.fn(), getYoutubeComments: vi.fn(), searchYoutubeComments: vi.fn(),
}));
vi.mock("@askrigor/sources", async original => ({ ...await original<typeof import("@askrigor/sources")>(), ...adapters }));
const { createAskRigorServer } = await import("../apps/research-mcp/src/server.js");

const cases = [
  ["search_pubmed", "searchPubmed", "pubmed_tool_failed", "PubMed", "whether studies exist", "search Europe PMC", "PubMed could not be searched"],
  ["fetch_pubmed_record", "fetchPubmedRecord", "pubmed_tool_failed", "PubMed", "what the requested citation says", "look for the PMID in Europe PMC", "the PubMed record could not be retrieved"],
  ["search_europe_pmc", "searchEuropePmc", "europe_pmc_tool_failed", "Europe PMC", "whether studies exist", "search PubMed", "Europe PMC could not be searched"],
  ["search_europe_pmc", "searchOpenAlex", "openalex_tool_failed", "OpenAlex", "whether studies exist", "use your own web search", "OpenAlex could not be searched"],
  ["search_clinical_trials", "searchClinicalTrials", "clinical_trials_tool_failed", "ClinicalTrials.gov", "whether studies exist", "search the ClinicalTrials.gov website", "ClinicalTrials.gov could not be searched through AskRigor"],
  ["fetch_clinical_trial", "fetchClinicalTrial", "clinical_trials_tool_failed", "ClinicalTrials.gov", "what the requested trial record says", "look up the NCT ID", "the ClinicalTrials.gov record could not be retrieved through AskRigor"],
  ["resolve_doi", "resolveDoi", "crossref_tool_failed", "Crossref", "which DOI belongs to the requested citation", "look for the DOI on the publisher's page", "the DOI could not be resolved through Crossref"],
  ["check_retraction_status", "checkRetractionStatus", "crossref_tool_failed", "Crossref", "whether the paper has been retracted", "check the publisher's notices", "the Crossref retraction status could not be checked"],
  ["search_youtube", "searchYoutube", "youtube_tool_failed", "YouTube", "whether relevant videos exist", "use your own YouTube search", "YouTube could not be searched through AskRigor"],
  ["get_youtube_video", "getYoutubeVideo", "youtube_tool_failed", "YouTube", "what the requested video's record says", "open the video page", "the YouTube video record could not be retrieved through AskRigor"],
  ["get_youtube_comments", "getYoutubeComments", "youtube_tool_failed", "YouTube", "what the video's comments say or whether they exist", "read accessible comments directly", "the YouTube comments could not be retrieved through AskRigor"],
  ["search_youtube_comments", "searchYoutubeComments", "youtube_tool_failed", "YouTube", "whether comments match the query", "use get_youtube_comments", "the targeted YouTube comment search could not be completed"],
] as const;
const text = (result: CallToolResult) => result.content.flatMap(block => block.type === "text" ? [block.text] : []);
const chatGpt = { _meta: { "openai/locale": "en-US" } };
const message = "synthetic private exception text";

afterEach(() => {
  Object.values(adapters).forEach(adapter => adapter.mockReset());
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

async function connected(use: (client: Client) => Promise<void>) {
  vi.stubEnv("NCBI_TOOL", "askrigor-fixture");
  vi.stubEnv("NCBI_EMAIL", "fixture@example.test");
  vi.stubEnv("CROSSREF_MAILTO", "fixture@example.test");
  vi.stubEnv("YOUTUBE_API_KEY", "synthetic");
  const fetch = vi.fn(async () => { throw new Error("No provider should be called by this fixture"); });
  vi.stubGlobal("fetch", fetch);
  const server = createAskRigorServer();
  const client = new Client({ name: "w152-offline", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  try {
    await server.connect(b);
    await client.connect(a);
    await client.listTools();
    await use(client);
    expect(fetch).not.toHaveBeenCalled();
  } finally {
    await client.close();
    await server.close();
  }
}

it("says what is unknown and what to do after each of the twelve internal source-call failures in both halves", async () => {
  await connected(async client => {
    for (const [name, adapter, code, source, unknown, other, report] of cases) {
      const args = { ...SWEEP_ARGUMENTS[name], ...(adapter === "searchOpenAlex" ? { later_inputs: { index: "all_journals" } } : {}) };
      for (const extra of [{}, chatGpt]) {
        adapters[adapter].mockRejectedValueOnce(new Error(message));
        let declared: readonly string[] = [];
        let closedDirections: string[] = [];
        const result = await withGuidanceInventory((tool, raw, directions) => {
          declared = directions;
          expect(serverDirectionPaths(tool)).toContain(SOURCE_FAILURE_GUIDANCE_FIELD);
          closedDirections = serverDirectionValues(raw.structuredContent, tool);
        },
          async () => await client.callTool({ name, arguments: args, ...extra }) as CallToolResult);
        expect(result.isError, adapter).toBe(true);
        expect(result.structuredContent, adapter).toMatchObject({ access_status: "error", error: { code } });
        expect(result.structuredContent?.research_receipt, adapter).toBeUndefined();
        const direction = declared.find(line => line.startsWith("AskRigor's own "));
        expect(direction, adapter).toBeDefined();
        expect(direction, adapter).toContain("AskRigor's own " + source + " call broke, so this shows nothing about " + unknown + ".");
        expect(direction, adapter).toContain("Try once more; if it fails again, " + other);
        expect(direction, adapter).toContain("say in the answer that " + report + ".");
        expect(text(result)[0]?.split(direction!).length, adapter).toBe(2);
        expect(closedDirections, adapter).toContain(direction);
        expect(result.structuredContent?.[SOURCE_FAILURE_GUIDANCE_FIELD], adapter).toBe(direction);
        expect(result.structuredContent?.ai_guidance, adapter).toBeUndefined();
        if (extra !== chatGpt) expect(JSON.parse(text(result).at(-1)!)[SOURCE_FAILURE_GUIDANCE_FIELD], adapter).toBe(direction);
        expect(JSON.stringify(result), adapter).not.toContain(message);
        checkDelivery(result, name);
      }
    }
  });
}, 30_000);

it("keeps provider outages, invalid inputs and missing identifiers out of the internal recovery path", async () => {
  await connected(async client => {
    adapters.searchPubmed.mockResolvedValueOnce(errorEnvelope({ provider: "pubmed", recordType: "pubmed_search_result",
      query: { query: "fixture" }, pagination: { exhausted: false }, returned: 0, accessStatus: "error",
      code: "pubmed_upstream_unavailable", message: "Synthetic provider outage", retryable: true, data: [] }));
    const outage = await client.callTool({ name: "search_pubmed", arguments: { query: "fixture" } }) as CallToolResult;
    expect(outage.structuredContent).toMatchObject({ error: { code: "pubmed_upstream_unavailable" } });
    expect(text(outage).join("\n")).toContain("PubMed's search did not work (NCBI's side, not this query)");
    expect(JSON.stringify(outage)).not.toContain("AskRigor's own PubMed call broke");
    expect(outage.structuredContent?.[SOURCE_FAILURE_GUIDANCE_FIELD]).toBeUndefined();

    for (const [name, adapter, message] of [
      ["search_pubmed", "searchPubmed", "Invalid PubMed cursor"],
      ["fetch_pubmed_record", "fetchPubmedRecord", "Invalid PubMed configuration"],
      ["search_europe_pmc", "searchEuropePmc", "Invalid Europe PMC search input"],
      ["search_europe_pmc", "searchOpenAlex", "Invalid OpenAlex search input"],
      ["search_clinical_trials", "searchClinicalTrials", "Invalid ClinicalTrials.gov search input"],
      ["fetch_clinical_trial", "fetchClinicalTrial", "Invalid ClinicalTrials.gov NCT ID"],
    ] as const) {
      adapters[adapter].mockRejectedValueOnce(new Error(message));
      const result = await client.callTool({ name, arguments: { ...SWEEP_ARGUMENTS[name],
        ...(adapter === "searchOpenAlex" ? { later_inputs: { index: "all_journals" } } : {}) } }) as CallToolResult;
      expect(result.isError, adapter).toBe(true);
      expect(JSON.stringify(result), adapter).not.toContain("call broke");
      expect(result.structuredContent?.[SOURCE_FAILURE_GUIDANCE_FIELD], adapter).toBeUndefined();
    }

    const missing = await client.callTool({ name: "check_retraction_status", arguments: {} }) as CallToolResult;
    expect(missing.structuredContent).toMatchObject({ error: { code: "crossref_identifier_missing" } });
    expect(text(missing)[0]).toBe("Give the DOI to inspect as identifier.");
    expect(missing.structuredContent?.[SOURCE_FAILURE_GUIDANCE_FIELD]).toBeUndefined();
    expect(adapters.checkRetractionStatus).not.toHaveBeenCalled();
  });
});

it("does not admit source-failure guidance on survey, audit or unrelated paths", () => {
  for (const tool of ["audit_youtube_community", "survey_youtube_community", "audit_youtube_video_community", "finalize_research"]) {
    expect(serverDirectionPaths(tool)).not.toContain(SOURCE_FAILURE_GUIDANCE_FIELD);
    expect(serverDirectionValues({ [SOURCE_FAILURE_GUIDANCE_FIELD]: "Synthetic recovery direction." }, tool)).toEqual([]);
  }
});
