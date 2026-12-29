import { afterEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { okEnvelope } from "@askrigor/contracts";
import { acquireOpenFullText, FullTextBudget, fullTextSignal, type AcquireOpenFullTextRuntime } from "../packages/sources/src/index.js";
import { acquireCandidateFullText } from "../packages/sources/src/candidate-full-text.js";
import { htmlComponentGaps } from "../packages/sources/src/html-component-coverage.js";
import { syntheticArticleText, syntheticPdf } from "./helpers/synthetic-full-text.js";
import { extractAuditablePdf } from "../packages/sources/src/unpaywall-full-text.js";

const DOI = "10.1234/synthetic.components";
const TITLE = "Synthetic article with component fixtures";
const WEB = "https://publisher.example.test/story";
const PDF = "https://repository.example.test/story.pdf";
const WEB2 = "https://repository.example.test/story";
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
  it.each([
    ["HighWire", '<div id="T1" class="table pos-float"><div class="callout"><span>View this table:</span><a href="/x">View inline</a><a href="/p">View popup</a></div><div class="table-caption"><span>Table 1</span><p>Baseline characteristics</p></div></div>'],
    ["Taylor and Francis", '<div class="tableView"><div class="tableCaption"><p><span class="captionLabel">Table 1. </span>Baseline characteristics.</p></div><div class="tableDownloadOption"><a href="/t">Display Table</a></div></div>'],
    ["MDPI", '<div class="html-table-wrap" id="t001"><div class="html-tablepopup"><img src="/table.png"></div><div class="html-table_wrap_discription"><b>Table 1.</b> Baseline characteristics.</div></div>'],
    ["Springer", '<div class="c-article-table" id="table-1"><figure><figcaption class="c-article-table__figcaption"><b>Table 1 Baseline characteristics</b></figcaption><div><a href="/tables/1">Full size table</a></div></figure></div>'],
    ["Japanese", '<div class="table-wrap"><p class="caption">表1 患者背景</p><p>データは別のページにあります。</p><a href="/t">表を開く</a></div>'],
    ["French", '<div class="table-container"><h3>Tableau 1</h3><p>Les données sont dans un fichier.</p><a href="/t">Afficher</a></div>'],
    ["unmarked bold caption", '<div class="table-wrap"><p><b>Table 1</b> Baseline characteristics</p><a href="/t">View table</a></div>']
  ])("recognizes a labelled link/image-only component: %s", (_name, material) => {
    const result = htmlComponentGaps(page(material), false, () => true);
    expect(result?.tables).toHaveLength(1);
    expect(result?.figures).toEqual([]);
  });
  it.each([
    cells + '<li class="tw"><a href="/share">Share</a></li><table><tr><td><img src="/spacer.gif"></td></tr></table><figure><img src="/logo.png"></figure>',
    '<p class="table-caption">表1</p><div class="table-responsive"><table><tr><td>甲</td><td>27</td></tr></table></div>',
    '<div class="table-caption">Tableau 1</div><div role="table"><div role="row"><span role="cell">27</span></div></div>',
    '<table><caption>Tableau 1</caption><tr><td><a href="/value">27</a></td></tr></table>',
    '<div class="c-article-table"><figure><figcaption>Table 1</figcaption><div><table><tr><td>Group A</td><td>31</td></tr></table></div></figure></div>',
    '<div class="tableView"><div class="tableCaption">Table 1</div><table><tr><td>Group A</td><td>31</td></tr></table></div>',
    '<div class="html-table-wrap"><div class="caption">Table 1</div><table><tr><td>Group A</td><td>31</td></tr></table></div>'
  ])("does not flag complete data or decoration: %s", material => {
    expect(htmlComponentGaps(page(material), false, () => true)).toBeUndefined();
  });
  it("keeps ambiguity separate from known missing tables; scans distinct components", () => {
    const ambiguous = htmlComponentGaps(page('<table><caption>Table 1</caption><tr><td><a href="/a">Voir</a></td><td><a href="/b">PDF</a></td></tr></table>'), false, () => true);
    expect(ambiguous).toMatchObject({tables:[], inspection_limited:true});
    const multi = htmlComponentGaps(page('<div class="table-wrap">' + cells + gap + '</div>'), false, () => true);
    expect(multi?.tables).toEqual(["t1"]);
    const nested = htmlComponentGaps(page('<div class="table-wrap" id="outer"><div class="caption">Table 2</div><a href="/t">View</a>' + cells + '</div>'), false, () => true);
    expect(nested?.tables).toEqual(["outer"]);
    expect(htmlComponentGaps(page("") + '<section class="table-wrap"><div class="caption">Table 2</div><a href="/t">View</a></section>', false, () => true)?.tables).toEqual(["Table 2"]);
    expect(htmlComponentGaps('<main>' + gap + '</main><article><h3>Unrelated paper</h3></article>', false, () => false)?.tables).toEqual(["t1"]);
  });
  it("does not mistake optional ends or closed SVG icons for actual nesting", () => {
    const material = '<svg><path d="M0"/></svg>'.repeat(130) + '<p>para'.repeat(200) + gap;
    expect(htmlComponentGaps(page(material), false, () => true)?.tables).toEqual(["t1"]);
  });
  it("does not choose a PDF solely for its format when it has no extra caption-near text", async () => {
    const rt = runtime();
    rt.candidateRuntime = {fetchDocument:async url => url === WEB ? html(url,gap) :
      fetched(PDF, syntheticPdf(article + "\nWe refer to Table 1 in a new but unrelated sentence."), "application/pdf")};
    const result = await acquireOpenFullText({doi:DOI,candidate_urls:[{url:WEB},{url:PDF}]},config,rt);
    expect(result.data.document_index?.source.format).toBe("html_text");
    expect(result.data.access_boundary).toContain("Table bodies unavailable");
    expect(result.data.access_boundary).toContain(PDF);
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
  it.each(["Table 1. Baseline", "Table 1\nBaseline", "Table 1.\nBaseline"])("compares caption punctuation and wraps: %s", async caption => {
    const rt = runtime();
    rt.candidateRuntime = {fetchDocument: async url => {
      if (url === WEB) return html(url, gap.replace("Table 1", "Table 1 Baseline"));
      await new Promise(resolve => setTimeout(resolve, 10));
      return fetched(PDF, syntheticPdf(article + "\n" + caption + "\nGroup A 27 Group B 31 Group C 42"), "application/pdf");
    }};
    const result = await acquireOpenFullText({doi:DOI,candidate_urls:[{url:WEB},{url:PDF}]},config,rt);
    expect(result.data.document_index?.source.format).toBe("pdf_text");
    expect(result.data.document_index?.html_component_gaps?.alternate_pdf).toBe(true);
  });
  it("uses an independently visible labelled web body, not merely an absence of detected gaps", async () => {
    const rt = runtime();
    rt.candidateRuntime = {fetchDocument: async url => {
      if (url === WEB) return html(url, gap);
      await new Promise(resolve => setTimeout(resolve, 10));
      return html(url, '<table><caption>Table 1.</caption><tr><td>Group A</td><td>27</td></tr></table>');
    }};
    const result = await acquireOpenFullText({doi:DOI,candidate_urls:[{url:WEB},{url:WEB2}]},config,rt);
    expect(result.data.document_index?.source.canonical_url).toBe(WEB2);
    expect(result.data.document_index?.html_component_gaps).toBeUndefined();
  });
  it("does not replace a newer copy with a known manuscript", async () => {
    const rt = runtime();
    rt.candidateRuntime = {fetchDocument: async url => {
      if (url === WEB) return html(url, gap);
      await new Promise(resolve => setTimeout(resolve, 10));
      return pdf();
    }, extractPdf: async input => {
      const index = await extractAuditablePdf(input);
      return index && {...index, source:{...index.source, version:"acceptedVersion"}};
    }};
    const result = await acquireOpenFullText({doi:DOI,candidate_urls:[{url:WEB},{url:PDF}]},config,rt);
    expect(result.data.document_index?.source.canonical_url).toBe(WEB);
    expect(result.data.access_boundary).toContain(PDF);
  });
  it("does not prefer a PDF for a caption followed by a sentence with two years", async () => {
    const rt = runtime();
    rt.candidateRuntime = {fetchDocument: async url => {
      if (url === WEB) return html(url, gap);
      await new Promise(resolve => setTimeout(resolve, 10));
      return fetched(PDF, syntheticPdf(article + "\nTable 1\nThe team worked in 2021 and 2022 on other research."), "application/pdf");
    }};
    const result = await acquireOpenFullText({doi:DOI,candidate_urls:[{url:WEB},{url:PDF}]},config,rt);
    expect(result.data.document_index?.source.canonical_url).toBe(WEB);
  });
  it("compares a two-character Unicode caption without requiring a PDF font fixture", async () => {
    const rt = runtime();
    rt.candidateRuntime = {fetchDocument: async url => {
      if (url === WEB) return html(url, localizedGap.replace("表一", "表1"));
      await new Promise(resolve => setTimeout(resolve, 10));
      return pdf();
    }, extractPdf: async input => {
      const index = await extractAuditablePdf(input);
      return index && {...index, blocks:index.blocks.map(block => {
        const text = block.text.replace("Table 1", "表1");
        return {...block, text, text_sha256:createHash("sha256").update(text).digest("hex")};
      })};
    }};
    const result = await acquireOpenFullText({doi:DOI,candidate_urls:[{url:WEB},{url:PDF}]},config,rt);
    expect(result.data.document_index?.source.format).toBe("pdf_text");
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
    await vi.advanceTimersByTimeAsync(15_000);
    const result = await pending;
    expect(result.data.document_index?.source.format).toBe("html_text");
    expect(result.data.access_boundary).toContain("Table bodies unavailable");
    expect(rt.budget!.elapsed).toBeLessThanOrEqual(15_000);
  });
  it("keeps the admitted web page when a PDF download reaches the extraction gate after 25 seconds", async () => {
    vi.useFakeTimers({toFake:["setTimeout","clearTimeout","performance"]});
    const rt = runtime();
    const extract = vi.fn(async () => { throw new Error("optional PDF must not start"); });
    rt.candidateRuntime = {fetchDocument: async url => {
      await new Promise(resolve => setTimeout(resolve, url === WEB ? 20_000 : 30_000));
      return url === WEB ? html(url,gap) : pdf();
    }, extractPdf:extract};
    const pending = acquireOpenFullText({doi:DOI,candidate_urls:[{url:WEB},{url:PDF}]},config,rt);
    await vi.advanceTimersByTimeAsync(30_000);
    const result = await pending;
    expect(extract).not.toHaveBeenCalled();
    expect(result.data.document_index?.source.canonical_url).toBe(WEB);
    expect(result.data.access_boundary).toContain("Table bodies unavailable");
  });

});
