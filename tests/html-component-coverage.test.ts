import { afterEach, describe, expect, it, vi } from "vitest";
import { okEnvelope } from "@askrigor/contracts";
import { acquireOpenFullText, FullTextBudget, fullTextSignal, type AcquireOpenFullTextRuntime } from "../packages/sources/src/index.js";
import { acquireCandidateFullText } from "../packages/sources/src/candidate-full-text.js";
import { htmlComponentGaps } from "../packages/sources/src/html-component-coverage.js";
import { syntheticArticleText, syntheticPdf } from "./helpers/synthetic-full-text.js";

const DOI = "10.1234/synthetic.components";
const TITLE = "Synthetic article with component fixtures";
const WEB = "https://publisher.example.test/story";
const PDF = "https://repository.example.test/story.pdf";
const config = { email: "fixture@example.test" };
const article = syntheticArticleText(TITLE + "\nDOI " + DOI);
const page = (material: string) => "<article><h1>" + TITLE + "</h1><p>" + article.replaceAll("\n", "</p><p>") + "</p>" + material + "</article>";
const localizedGap = '<div class="table-wrap" id="t1"><div class="table-caption">表一</div><a href="/not-read">別の頁</a></div>';
const gap = localizedGap.replace('表一','Table 1');
const cells = '<table id="t1"><caption>表一</caption><tbody><tr><td>甲</td><td>27</td></tr></tbody></table>';
const fetched = (url: string, bytes: Uint8Array, type: string) => ({ finalUrl: url, bytes, contentType: type, contentLength: bytes.length });
const html = (url: string, material: string) => fetched(url, new TextEncoder().encode(page(material)), "text/html");
const pdf = () => fetched(PDF, syntheticPdf(article + "\nTable 1\nGroup A 27 Group B 31 Group C 42"), "application/pdf");
const read = (material: string) => acquireCandidateFullText({url: WEB}, {doi: DOI, title: TITLE}, {
  fetchDocument: async () => html(WEB, material)
});
const closed = () => okEnvelope({
  provider: "unpaywall", recordType: "open_access_location_resolution", pagination: {exhausted: true},
  returned: 1, accessStatus: "metadata_only", data: {doi: DOI, title: TITLE, is_oa: false, oa_status: "closed",
    full_text_lead_status: "no_open_location_found" as const, oa_locations: []}
});
const known = () => okEnvelope({
  provider: "unpaywall", recordType: "open_access_location_resolution", pagination: {exhausted: true},
  returned: 1, accessStatus: "metadata_only", data: {doi: DOI, title: TITLE, is_oa: true, oa_status: "green",
    full_text_lead_status: "open_location_available" as const,
    oa_locations: [{ pdf_url: PDF, transport: "https" as const, host_type: "repository", version: "publishedVersion" }]}
});
const runtime = (): AcquireOpenFullTextRuntime => ({
  budget: new FullTextBudget(),
  searchEuropePmc: async () => okEnvelope({provider: "europe_pmc", recordType: "europe_pmc_search_result",
    pagination: {exhausted: true}, returned: 1, accessStatus: "complete",
    data: [{ source: "MED", id: "9990002", doi: DOI, title: TITLE }]}),
  unpaywallRuntime: { resolve: async () => closed() }
});
afterEach(() => {vi.useRealTimers(); vi.unstubAllGlobals();});
describe("HTML text and component boundaries (no live provider)", () => {
  it("names untranslated structural omissions; image presence is not figure reading", async () => {
    const result = await read(localizedGap + '<figure id="f2"><img src="/not-read.png"><figcaption>図二</figcaption></figure>');
    expect(result.candidate.state).toBe("FULL_TEXT_READABLE");
    expect(result.index?.html_component_gaps).toMatchObject({tables:["t1"], figures:["f2"], more_tables:0, more_figures:0, table_labels:["表一"]});
    expect(result.candidate.limitations?.join(" ")).toContain("Table bodies unavailable in the extracted web text: t1.");
  });
  it.each([cells, '<div class="table-wrap"><div class="table-caption">表一</div><p>甲 27 乙 31</p></div>',
    '<div role="table"><div role="row"><span role="cell">27</span></div></div>'])("admits actual visible cells or flattened body without a gap", async component => {
    const result = await read(component);
    expect(result.index?.source.format).toBe("html_text");
    expect(result.index?.html_component_gaps).toBeUndefined();
  });
  it("does not double-count a sibling caption or an HTML figure wrapping a real table", async () => {
    const result = await read('<div class="table-caption">表一</div>' + cells + '<figure><figcaption>表二</figcaption><div>' + cells + '</div></figure>');
    expect(result.index?.html_component_gaps).toBeUndefined();
  });
  it("treats a single linked placeholder cell as missing, but multiple linked values as tabular content", async () => {
    expect((await read('<table id="t1"><caption>表一</caption><tr><td><a href="/elsewhere">開く</a></td></tr></table>')).index?.html_component_gaps?.tables).toEqual(["t1"]);
    expect((await read('<table><tr><td><a href="/a">甲</a></td><td><a href="/b">乙</a></td></tr></table>')).index?.html_component_gaps).toBeUndefined();
  });
  it("does not choose a PDF solely for its format when it has no extra caption-near text", async () => {
    const rt = runtime();
    rt.candidateRuntime = {fetchDocument:async url => url === WEB ? html(url,gap) :
      fetched(PDF, syntheticPdf(article + "\nWe refer to Table 1 in a new but unrelated sentence."), "application/pdf")};
    const result = await acquireOpenFullText({doi:DOI,candidate_urls:[{url:WEB},{url:PDF}]},config,rt);
    expect(result.data.document_index?.source.format).toBe("html_text");
    expect(result.data.access_boundary).toContain("Table bodies unavailable");
  });
  it("does not credit hidden cells or count an unrelated or navigation component", async () => {
    const result = await read('<div class="table-wrap" id="hidden"><div class="table-caption">表</div><table hidden><tr><td>7</td></tr></table><a href="/no">開く</a></div>' +
      '<nav>' + gap + '</nav><article>' + gap + '</article>');
    expect(result.index?.html_component_gaps?.tables).toEqual(["hidden"]);
  });
  it("does not interpret prose mentions, raw or unrelated hidden markup as named components", () => {
    expect(htmlComponentGaps('<article><p>Table 1, Figure 2.</p><script>"<table></table>"</script><aside>' + gap + '</aside></article>', false, () => true)).toBeUndefined();
  });
  it("bounds ambiguous or oversized inspection without declining text", () => {
    expect(htmlComponentGaps("<article></article><article></article>",false,()=>false)?.inspection_limited).toBe(true);
    expect(htmlComponentGaps("x".repeat(1_048_577),false,()=>true)?.inspection_limited).toBe(true);
  });
  it("allows a slower known candidate PDF instead of cancelling when a table is missing", async () => {
    const rt = runtime();
    rt.candidateRuntime = {fetchDocument: async url => {
      if (url === WEB) return html(url, gap);
      await new Promise(resolve => setTimeout(resolve, 10));
      fullTextSignal()?.throwIfAborted();
      return pdf();
    }};
    const result = await acquireOpenFullText({doi: DOI,candidate_urls:[{url: WEB},{url: PDF}]}, config, rt);
    expect(result.data.document_index?.source.format).toBe("pdf_text");
    expect(result.data.access_boundary).toContain("An admitted PDF was selected instead");
    expect(result.data.document_index?.html_component_gaps).toMatchObject({tables:["t1"],alternate_pdf:true});
  });
  it("ordinary page keeps the fast route; missing page tries cached free PDF then keeps it usable on refusal", async () => {
    const rt = runtime();
    const fetchPdf = vi.fn(async () => { throw new Error("synthetic refusal"); });
    const resolve = vi.fn(async () => known());
    rt.unpaywallRuntime = {resolve,fetchDocument:fetchPdf};
    rt.candidateRuntime = {fetchDocument:async url=>html(url,cells)};
    let result = await acquireOpenFullText({doi:DOI,candidate_urls:[{url:WEB}]}, config, rt);
    expect(result.data.document_index?.source.format).toBe("html_text");
    expect(fetchPdf).not.toHaveBeenCalled();
    rt.budget = new FullTextBudget();
    rt.candidateRuntime = {fetchDocument:async url=>html(url,gap)};
    result = await acquireOpenFullText({doi:DOI,candidate_urls:[{url:WEB}]},config,rt);
    expect(fetchPdf).toHaveBeenCalledTimes(1);
    expect(resolve).toHaveBeenCalledTimes(2);
    expect(result.data.document_index?.source.format).toBe("html_text");
    expect(result.data.access_boundary).toContain("Table bodies unavailable");
  });
  it("can select the already-known Unpaywall PDF; does not retry a failed candidate URL", async () => {
    const rt = runtime();
    const resolve = vi.fn(async () => known());
    const fetchPdf = vi.fn(async () => pdf());
    rt.unpaywallRuntime = {resolve,fetchDocument:fetchPdf};
    rt.candidateRuntime = {fetchDocument: async url => html(url,gap)};
    let result = await acquireOpenFullText({doi:DOI,candidate_urls:[{url:WEB}]},config,rt);
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(result.data.document_index?.source.format).toBe("pdf_text");
    expect(result.data.document_index?.html_component_gaps?.alternate_pdf).toBe(true);
    rt.budget = new FullTextBudget();
    rt.candidateRuntime = {fetchDocument: async url => {if(url===PDF) throw new Error("refused"); return html(url,gap);}};
    result = await acquireOpenFullText({doi:DOI,candidate_urls:[{url:WEB},{url:PDF}]},config,rt);
    expect(fetchPdf).toHaveBeenCalledTimes(1);
    expect(result.data.document_index?.source.format).toBe("html_text");
  });
  it("a timed-out known copy leaves the HTML gap within the existing deadline", async () => {
    vi.useFakeTimers({toFake:["setTimeout","clearTimeout","performance"]});
    const rt = runtime();
    rt.candidateRuntime = {fetchDocument: async url => url === WEB ? html(url,gap) : new Promise(()=>{})};
    const pending = acquireOpenFullText({doi:DOI,candidate_urls:[{url:WEB},{url:PDF}]},config,rt);
    await vi.advanceTimersByTimeAsync(40_000);
    const result = await pending;
    expect(result.data.document_index?.source.format).toBe("html_text");
    expect(result.data.access_boundary).toContain("Table bodies unavailable");
    expect(rt.budget!.elapsed).toBeLessThanOrEqual(40_000);
  });
});
