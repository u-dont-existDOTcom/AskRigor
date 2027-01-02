import { errorEnvelope, okEnvelope } from "@askrigor/contracts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchEuropePmcFullText, fetchNcbiPmcFullText, type AcquireOpenFullTextRuntime } from "@askrigor/sources";
import { invokeOpenFullTextMcp } from "../apps/research-mcp/src/register-tools.js";

const PMCID = "PMC1234567";
const LEAD = "PMC labels PMC1234567 an abstract, so this is the whole published item and not a full report of a study. Search by its title and authors for a later full paper. Until one is read, cite it as conference_abstract or abstract_only.";
const LIMIT = "PMC labels this item an abstract or a collection of abstracts. Reading it whole is not reading a full report of any study in it.";
const abstract = "<abstract><p>We studied a fictional plant in a fictional field.</p></abstract>";
const body = "<body><p>Presented at a meeting.</p></body>";
const back = "<back><sec><p>Not the body of a paper.</p></sec></back>";
const article = (type: string, front: string, rest: string) =>
  `<article article-type="${type}"><front><article-meta><article-id pub-id-type="pmc">${PMCID}</article-id><title-group><article-title>Fictional field paper</article-title></title-group>${front}</article-meta></front>${rest}</article>`;
const ncbiXml = (xml: string) => `<pmc-articleset>${xml}</pmc-articleset>`;
const metadata: NonNullable<AcquireOpenFullTextRuntime["searchEuropePmc"]> = async () =>
  okEnvelope({ provider: "europe_pmc", recordType: "europe_pmc_search_result", pagination: { exhausted: true },
    returned: 0, accessStatus: "complete", data: [] });
const failure = () => errorEnvelope({ provider: "europe_pmc", recordType: "europe_pmc_full_text",
  accessStatus: "error", code: "synthetic_failure", message: "Synthetic failure", httpStatus: 503, retryable: true, data: {} });
const call = (runtime: AcquireOpenFullTextRuntime = {}) => invokeOpenFullTextMcp("acquire_open_full_text", { pmcid: PMCID },
  { searchEuropePmc: metadata, ...runtime });
const reply = (result: Awaited<ReturnType<typeof call>>) => {
  expect(result.isError).not.toBe(true);
  return { text: (result.content[0] as { text: string }).text, data: result.structuredContent! };
};
function assertLead(result: Awaited<ReturnType<typeof call>>) {
  const { text, data } = reply(result);
  expect(text).toBe(`acquire open full text completed. ${LEAD}`);
  expect(data).toMatchObject({ status: "possibly_useful_lead", acquisition_state: "ABSTRACT_ONLY", access_boundary: LEAD });
  for (const key of ["coverage_receipt", "research_receipt", "document_handle", "blocks", "public_copy_search", "full_text_guidance"])
    expect(data[key]).toBeUndefined();
}
beforeEach(() => vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", "fictional-abstract-test-secret-only"));
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.useRealTimers(); });

describe("publisher-labelled PMC abstracts", () => {
  it.each(["abstract", "ABSTRACT"])("Europe PMC %s with a one-line body stops before the hedge", async (type) => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(article(type, abstract, body))));
    const ncbi = vi.fn(fetchNcbiPmcFullText);
    const result = await call({ fetchNcbiPmcFullText: ncbi });
    assertLead(result);
    expect(result.structuredContent?.discovery_attempts).toEqual([{ route: "europe_pmc", result: "abstract_only", identifier: PMCID }]);
    expect(ncbi).not.toHaveBeenCalled();
  });

  it("NCBI no-body abstract with back material resolves an unavailable Europe PMC", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(ncbiXml(article("abstract", abstract, back)))));
    const result = await call({ fetchEuropePmcFullText: async () => failure() });
    assertLead(result);
    expect(result.structuredContent?.discovery_attempts).toEqual([
      expect.objectContaining({ route: "europe_pmc", result: "error" }),
      { route: "ncbi_pmc", result: "abstract_only", identifier: PMCID }
    ]);
  });

  it("suppresses retry advice from a failed metadata search when Europe PMC supplies the definitive XML", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(article("abstract", abstract, body))));
    const result = await call({ searchEuropePmc: async () => { throw new Error("Synthetic metadata failure"); } });
    assertLead(result);
  });

  it("counts the first direct abstract only and collapses whitespace", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(article("abstract",
      "<abstract><p>A  B</p></abstract><abstract><p>Another longer abstract.</p></abstract>", "<body><p>A\n B</p></body>"))));
    assertLead(await call());
  });

  it("a body longer than the first direct abstract stays readable even with a longer second abstract", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(article("abstract",
      "<abstract><p>A B</p></abstract><abstract><p>Another much longer abstract.</p></abstract>", body))));
    const { data } = reply(await call());
    expect(data).toMatchObject({ status: "full_text_available", access_boundary: LIMIT });
  });

  it("a label on a record without either body or abstract does not imply we have read the publication", async () => {
    const xml = article("abstract", "", back);
    vi.stubGlobal("fetch", vi.fn(async () => new Response(ncbiXml(xml))));
    const { data } = reply(await call({ fetchEuropePmcFullText: async () => failure() }));
    expect(data.status).toBe("possibly_useful_lead");
    expect(data.access_boundary).not.toContain("whole published item");
  });

  it.each(["europe_pmc", "ncbi_pmc"] as const)("a definitive %s abstract aborts the other in-flight service", async (winner) => {
    vi.useFakeTimers();
    let losingSignal: AbortSignal | undefined;
    const blocked: typeof fetchEuropePmcFullText = (_id, options) => new Promise(resolve => {
      losingSignal = options?.signal;
      losingSignal?.addEventListener("abort", () => resolve(failure()), { once: true });
    });
    vi.stubGlobal("fetch", vi.fn(async () => new Response(winner === "europe_pmc"
      ? article("abstract", abstract, body) : ncbiXml(article("abstract", abstract, back)))));
    const resultPromise = call(winner === "europe_pmc" ? {
      fetchEuropePmcFullText: async (id, options) => {
        await new Promise(resolve => setTimeout(resolve, 5100));
        return fetchEuropePmcFullText(id, options);
      }, fetchNcbiPmcFullText: blocked
    } : { fetchEuropePmcFullText: blocked });
    await vi.advanceTimersByTimeAsync(6000);
    const result = await resultPromise;
    assertLead(result);
    expect(losingSignal?.aborted).toBe(true);
    expect(result.structuredContent?.discovery_attempts).toContainEqual({
      route: winner === "europe_pmc" ? "ncbi_pmc" : "europe_pmc", result: "cancelled", identifier: PMCID
    });
  });

  it.each(["", "<abstract><p>Short abstract.</p></abstract>"])("reads an abstract collection with a long body and front %s", async (front) => {
    const longBody = "<body><sec><title>Fictional collection</title>" +
      "<p>One fictional report describes a plant.</p>".repeat(200) + "</sec></body>";
    vi.stubGlobal("fetch", vi.fn(async () => new Response(article("abstract", front, longBody))));
    const { text, data } = reply(await call());
    expect(data).toMatchObject({ status: "full_text_available", acquisition_state: "FULL_TEXT_READABLE",
      access_boundary: LIMIT, coverage_receipt: { document_handle: expect.any(String) } });
    expect(text).toContain(LIMIT);
    expect(data.blocks).toBeDefined();
  });

  it.each([
    ["letter", "A plant grew. We measured it."],
    ["correction", "The printed label was wrong."],
    ["research-article", "植物を観察した。葉の色を記録した。"]
  ])("keeps the short %s as before", async (type, prose) => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(article(type, abstract, `<body><p>${prose}</p></body>`))));
    const { text, data } = reply(await call());
    expect(data).toMatchObject({ status: "full_text_available", coverage_receipt: { exhausted: true } });
    expect(JSON.stringify(data.blocks)).toContain(prose);
    expect(text).not.toContain("PMC labels");
    expect(data.access_boundary).toBeUndefined();
  });
});
