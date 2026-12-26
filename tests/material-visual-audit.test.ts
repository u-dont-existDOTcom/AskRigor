import { createHash } from "node:crypto";
import { createCanvas, loadImage, PDFDocument } from "@napi-rs/canvas";
import { describe, expect, it, vi } from "vitest";
import { acquireStudyVisual } from "../packages/sources/src/study-visuals.js";
import { indexJatsStudyDocument, toAuditableDocumentIndex } from "../packages/sources/src/index.js";
import type { AuditableDocumentIndex } from "../packages/sources/src/auditable-document-index.js";
import { checkVisualAudit, visualAuditSchema, visualDepth } from "../apps/research-mcp/src/actions/visual-audit.js";
import { issueResearchReceipt, verifyResearchReceipt } from "../apps/research-mcp/src/research-receipts.js";

const url = "https://journal.example/paper";
const markup = Buffer.from('<figure><figcaption>Fig. 1. Group results</figcaption><img src="/graph.png"></figure>');
const hash = (data:Uint8Array)=>createHash("sha256").update(data).digest("hex");
const doc: AuditableDocumentIndex = {
  source:{primary_identifier:"10.1000/fixture",doi:"10.1000/fixture",canonical_url:url,provider:"direct_candidate",
    content_sha256:hash(markup),format:"html_text",document_completeness:"full_text_with_body",identity_verification:"doi_exact"},
  section_paths:[], blocks:[{kind:"figure_caption",block_id:"cap",text:"Group results",text_sha256:hash(markup),section_path:[]}]
};
const panel = {id:"A",claim:"The two group means are equal"};
const figure = {id:"1",extracted_numbers:false,caption_block:"cap",panels:[panel]};
const observation = {axes_units:"Group by response in ms",legend:"A blue, B orange",scale:"linear from zero",
  denominator:"No sample size displayed",uncertainty:"No intervals drawn",missing:"Missing observations unknown",
  display:{kind:"aggregate_only"},finding:"Group B has the higher mean",comparison:"discrepant",
  synthesis:"Do not claim that the means are equal"};
function graph() {
  const canvas = createCanvas(480,320);
  const c = canvas.getContext("2d");
  c.fillStyle = "white"; c.fillRect(0,0,480,320);
  c.fillStyle = "blue"; c.fillRect(100,180,90,100);
  c.fillStyle = "orange"; c.fillRect(300,80,90,200);
  c.fillStyle = "black"; c.font = "20px sans-serif";
  c.fillText("Mean response (ms)",50,30); c.fillText("A",135,308); c.fillText("B",335,308);
  for (let i=0;i<3;i++) c.fillText(String(100*i),35,280-i*100);
  return canvas.toBuffer("image/png");
}
const page = (finalUrl:string,bytes:Uint8Array)=>({finalUrl,bytes,contentLength:bytes.length,redirects:[]});
type Reader = Parameters<typeof checkVisualAudit>[3];
const acquire = (asset:Buffer) => ((s,id,copies,panels)=>acquireStudyVisual(s,id,copies,
  async u=>page(u,u===url ? markup : asset),undefined,panels)) satisfies Reader;
async function run(f:unknown, provider:Reader=acquire(graph()), source=doc) {
  return checkVisualAudit("handle",source,visualAuditSchema.parse({figures:[f]}),provider);
}
function delivery(result:Awaited<ReturnType<typeof run>>) {
  if (!("pending" in result)) throw Error("Unexpected audit pass");
  const text = result.pending.content.find(c=>c.type==="text")!.text;
  return {text,receipt:text.split("receipt=")[1],image:result.pending.content.find(c=>c.type==="image")};
}
describe("visual read depth",()=>{
  it("does not turn text, captions, missing inventory or an assertion into a visual audit",async()=>{
    const fetcher = vi.fn(acquire(graph()));
    expect(delivery(await checkVisualAudit("handle",doc,undefined,fetcher)).text).toContain("Not attempted");
    expect(delivery(await checkVisualAudit("handle",doc,{figures:[],none_reason:"No graphs here"},fetcher)).text).toContain("Not attempted");
    expect(fetcher).not.toHaveBeenCalled();
    const prose = {...doc,blocks:[{...doc.blocks[0]!,kind:"paragraph" as const,text:"A letter.\nFigure 2. Result"}]};
    expect(delivery(await checkVisualAudit("handle",prose,{figures:[],none_reason:"No graphs here"},fetcher)).text)
      .toContain("recognized labels Figure 2");
    expect(delivery(await run({...figure,panels:[{...panel,observation}]},fetcher)).text).toContain("not inspected");
    expect(fetcher).toHaveBeenCalledOnce();
    expect(delivery(await run(figure,acquire(Buffer.from("caption")))).image).toBeUndefined();
  });
  it("requires findings after retrieval and rejects foreign, changed and fabricated evidence",async()=>{
    const {receipt} = delivery(await run(figure));
    expect(receipt).toBeTruthy();
    expect(delivery(await run({...figure,receipt})).text).toContain("not inspected");
    const complete = {...figure,receipt,panels:[{...panel,observation}]};
    for (const bad of [{...complete,id:"2"},{...complete,receipt:receipt+"x"},
      {...complete,panels:[{...panel,id:"B",observation}]}])
      expect(delivery(await run(bad)).text).toContain("Wrong");
    expect(delivery(await run(complete,acquire(graph()),{...doc,source:{...doc.source,primary_identifier:"other"}})).text).toContain("Wrong");
  });
  it("round trips decoded MCP pixels through a fixture reader, signed audit and synthesis restrictions",async()=>{
    const pending = await run(figure);
    expect(pending).toMatchObject({pending:{isError:false,structuredContent:{status:"visual_inspection_required"}}});
    if (!("pending" in pending)) throw Error("Premature audit");
    expect(pending.pending.structuredContent).toMatchObject({status:"visual_inspection_required",coverage_receipt:{audit_validated:false,synthesis_use:"visual_inspection_required"}});
    expect(pending.pending.structuredContent).not.toHaveProperty("audit_receipt");
    expect(pending.pending.structuredContent).not.toHaveProperty("research_receipt");
    const {receipt,image} = delivery(pending);
    const canvas = createCanvas(480,320);
    const c = canvas.getContext("2d");
    c.drawImage(await loadImage(Buffer.from(image!.data,"base64")),0,0);
    // A deterministic reader for this chart only. The caption gives no direction.
    const height = (x:number)=>Array.from({length:280},(_,y)=>c.getImageData(x,y,1,1).data[1]!)
      .filter(g=>g<210).length;
    expect(height(345)).toBeGreaterThan(height(145)+90);
    const result = await run({...figure,receipt,panels:[{...panel,observation}]});
    if (!("summary" in result)) throw Error("Missing visual findings");
    expect(result.summary.note).toContain("Withhold contradicted conclusions.");
    expect(result.summary.note).toContain("Never infer responders from aggregates.");
    expect(result.summary.note).toContain("Affected claims as supplied by the reader — 1/A");
    const {vis,vref,vlim} = result.summary;
    const secret = "visual-study-secret-123456789012345678901";
    const token = issueResearchReceipt("study_audit",{id:doc.source.doi,fig:"consistent",vis,vref,vlim},{secret});
    const verified = verifyResearchReceipt(token,{secret});
    if (!verified.ok) throw Error("Invalid audit token");
    const depth = visualDepth([verified]);
    expect(depth.missing).toBe(false);
    expect(depth.restrictions.join(" ")).toContain("withhold");
    expect(depth.restrictions.join(" ")).toContain("responder");
    expect(depth.restrictions.join(" ")).toContain("Figure 1, panel A");
  });
  it("limits a real failed acquisition and never accepts invented inspection",async()=>{
    const fetcher = vi.fn(async ():Promise<never>=>{throw Error("unavailable");});
    const {receipt,image} = delivery(await run(figure,(s,f,c)=>acquireStudyVisual(s,f,c,fetcher)));
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(image).toBeUndefined();
    expect(await run({...figure,receipt})).toMatchObject({summary:{vis:"inaccessible"}});
    expect(delivery(await run({...figure,receipt,panels:[{...panel,observation}]})).text).toContain("No pixels");
  });
  it("allows justified decorative exclusions without fetching",async()=>{
    const fetcher = vi.fn(acquire(graph()));
    const result = await run({...figure,panels:[{id:"whole",exclude:"Journal cover with no outcome data"}]},fetcher);
    expect(result).toMatchObject({summary:{vis:"excluded",vlim:"1/whole excluded"}});
    if (!("summary" in result)) throw Error("Missing visual summary");
    expect(visualDepth([{kind:"study_audit",claims:result.summary}]).restrictions.join(" "))
      .toContain("excluded Figure 1 (whole figure) without inspecting");
    expect(result.summary.note).toContain("Disclose the exclusions");
    expect(result.summary.note).not.toContain("Affected claims as supplied by the reader");
    expect(result.summary.note).not.toContain("Withhold contradicted");
    expect(result.summary.note).not.toContain("Never infer responders");
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("rejects aggregate responder fields and legacy numeric-only receipts",()=>{
    expect(visualAuditSchema.safeParse({figures:[{...figure,panels:[{...panel,observation:{
      ...observation,display:{kind:"aggregate_only",responders:30}}}]}]}).success).toBe(false);
    expect(visualDepth([{kind:"study_audit",claims:{fig:"consistent"}}]).missing).toBe(true);
  });
  it("does not lose the late conflict in a large set of aggregate plots",async()=>{
    const panels = Array.from({length:30},(_,i)=>({...panel,id:"subgroup"+i}));
    const {receipt} = delivery(await run({...figure,panels}));
    const result = await run({...figure,receipt,panels:panels.map((p,i)=>({...p,observation:{
      ...observation,comparison:i===29 ? "discrepant" : "consistent"}}))});
    if (!("summary" in result)) throw Error("No summary");
    expect(result.summary.vlim.length).toBeLessThanOrEqual(220);
    expect(result.summary.vlim).toContain("more aggregates only");
    expect(result.summary.vlim).toContain("1/subgroup29 discrepant");
  });
  it("keeps labeled panels open even when the inventory omits them",async()=>{
    const index = {...doc,blocks:[{...doc.blocks[0]!,text:"Figure 1A. Mean\nFigure 1B. Individual data"}]};
    expect(delivery(await run(figure,acquire(graph()),index)).text).toContain("Missing labeled");
    const {receipt} = delivery(await run(figure));
    const data = {...observation,comparison:"consistent",display:{kind:"individual",variation:"Values range from 2 to 4",
      outliers:"No isolated point",overlap:"Groups overlap at 3"},finding:"Both groups overlap",synthesis:"Do not assume identical effects"};
    expect(await run({...figure,receipt,panels:[{...panel,observation:data}]})).toMatchObject({summary:{vis:"consistent"}});
  });
  it("binds caption labels in document order and accepts multiple captions per figure",async()=>{
    const indexed = (...texts:string[]) => ({...doc,blocks:texts.map((text,i)=>({...doc.blocks[0]!,block_id:"c"+i,text}))});
    const attempt = (index:AuditableDocumentIndex,figures:unknown[]) =>
      checkVisualAudit("handle",index,visualAuditSchema.parse({figures}),acquire(graph()));
    const both = {...figure,caption_block:undefined,caption_blocks:["c0","c1"],panels:[panel,{...panel,id:"B"}]};
    const parts = indexed("Fig. 1A Study results","Figure 1B. Outcome");
    expect(delivery(await attempt(parts,[both])).image).toBeDefined();
    const jats = {...indexed("Group means","Observed values"),unread_visual_components:{
      figures:["F0001A","F0001B"],more_figures:0,tables:[],more_tables:0}};
    const grouped = {...both,image_references:["F0001A","F0001B"]};
    expect(delivery(await attempt(jats,[grouped])).image).toBeDefined();
    const labeled = {...jats,unread_visual_components:{...jats.unread_visual_components,figure_labels:["Figure 1A","Figure 1B"]}};
    expect(delivery(await attempt(labeled,[{...grouped,panels:[panel]}])).text).toContain("Missing labeled");
    expect(delivery(await attempt(parts,[{...both,panels:[{...panel,id:"B"}]}])).text).toContain("Missing labeled");
    expect(delivery(await attempt(indexed("Figure 1. Mean","Fig. 2. Change"),
      [{...figure,caption_block:"c1"},{...figure,id:"2",caption_block:"c0"}])).text).toContain("misassigned");
  });
  it("uses the actual JATS labels and assigns opaque XML references without treating their IDs as figure numbers",async()=>{
    const xml = '<article><front><article-meta><title-group><article-title>Invented report</article-title></title-group></article-meta></front>'+
      '<body><sec><title>Results</title><p>Invented study results.</p>'+
      '<fig id="f0005"><label>Figure 1</label><caption><p>First result</p></caption><graphic/></fig>'+
      '<fig id="f0010"><label>Figure 2</label><caption><p>Second result</p></caption><graphic/></fig></sec></body></article>';
    const index = toAuditableDocumentIndex(indexJatsStudyDocument({xml,pmcid:"PMC1234567",format:"jats_xml",
      document_completeness:"full_text_with_body",content_sha256:hash(Buffer.from(xml)),content_bytes:Buffer.byteLength(xml)}, true), true);
    const caps = index.blocks.filter(b=>b.kind==="figure_caption");
    expect(caps.map(b=>b.figure_label)).toEqual(["Figure 1","Figure 2"]);
    expect(index.unread_visual_components?.figures).toEqual(["f0005","f0010"]);
    const get = vi.fn<Reader>(async()=>({attempts:["fixture"],image:graph()}));
    const inventory = caps.map((b,i)=>({...figure,id:String(i+1),caption_block:b.block_id,image_references:[index.unread_visual_components!.figures[i]!]}));
    expect(delivery(await checkVisualAudit("handle",index,visualAuditSchema.parse({figures:inventory}),get)).image).toBeDefined();
    expect(get.mock.calls[0]?.[1]).toBe("1");
    const swapped = inventory.map((f,i)=>({...f,image_references:[index.unread_visual_components!.figures[1-i]!]}));
    expect(delivery(await checkVisualAudit("handle",index,visualAuditSchema.parse({figures:swapped}),get)).text)
      .toContain("misassigned image reference");
    const renamed = inventory.map((f,i)=>({...f,id:String((i+1)*5)}));
    expect(delivery(await checkVisualAudit("handle",index,visualAuditSchema.parse({figures:renamed}),get)).text).toContain("Missing labeled figure 1");
  });
  it.each([{labels:["A","B"]},{labels:[null,null]},{labels:["图甲","图乙"]}])(
    "accepts one real figure with two image references despite labels $labels", async ({labels}) => {
      const index:AuditableDocumentIndex = {...doc,unread_visual_components:{
        figures:["F0001A","F0001B"],figure_labels:labels,more_figures:0,tables:[],more_tables:0}};
      const grouped = {...figure,image_references:["F0001A","F0001B"],panels:[panel,{...panel,id:"B"}]};
      const get = vi.fn<Reader>(async()=>({attempts:["fixture"],image:graph()}));
      expect(delivery(await run(grouped,get,index)).image).toBeDefined();
      expect(get).toHaveBeenCalledOnce();
      expect(get.mock.calls[0]?.[1]).toBe("1");
      for (const image_references of [["F0001A"],["F0001A","F0001A"],["F0001A","unknown"]]) {
        expect(delivery(await run({...grouped,image_references},get,index)).text).toMatch(/indexed image reference|misassigned image reference/u);
      }
      expect(get).toHaveBeenCalledOnce();
      const first = delivery(await run(grouped,get,index));
      const revised = {...grouped,image_references:["F0001B","F0001A"],receipt:first.receipt};
      expect(delivery(await run(revised,get,index)).text).toContain("Wrong or expired visual receipt");
    });
  it("requires one owner for every reference, including independent non-figure exclusions",async()=>{
    const index:AuditableDocumentIndex = {...doc,unread_visual_components:{
      figures:["part-a","part-b","ornament"],more_figures:0,tables:[],more_tables:0}};
    const grouped = {...figure,image_references:["part-a","part-b"],panels:[panel,{...panel,id:"B"}]};
    const excluded_image_references = [{reference:"ornament",reason:"Decorative border with no data"}];
    const get = vi.fn<Reader>(async()=>({attempts:["fixture"],image:graph()}));
    const attempt = (figures:unknown[],excluded:unknown[]=excluded_image_references) =>
      checkVisualAudit("handle",index,visualAuditSchema.parse({figures,excluded_image_references:excluded}),get);
    expect(delivery(await attempt([grouped])).image).toBeDefined();
    expect(delivery(await attempt([grouped,{...figure,id:"2",caption_block:undefined,image_references:["part-b"]}])).text)
      .toContain("Duplicate, unknown or misassigned image reference");
    expect(delivery(await attempt([grouped],[{reference:"part-a",reason:"Decorative border with no data"},...excluded_image_references])).text)
      .toContain("Duplicate, unknown or misassigned excluded image reference");
    const exclusionOnly = {...index,blocks:[],unread_visual_components:{...index.unread_visual_components!,figures:["ornament"]}};
    const excluded = await checkVisualAudit("handle",exclusionOnly,visualAuditSchema.parse({
      figures:[],none_reason:"No research figures in the article",excluded_image_references}),get);
    expect(excluded).toMatchObject({summary:{vis:"excluded",vlim:"image:ornament excluded"}});
    if (!("summary" in excluded)) throw Error("Missing visual summary");
    expect(visualDepth([{kind:"study_audit",claims:excluded.summary}]).restrictions.join(" ")).toContain("image reference ornament");
    expect(get).toHaveBeenCalledOnce();
  });
  it("assigns references beyond the public summary's first eight without inventing figures",async()=>{
    const xml = '<article><front><article-meta><title-group><article-title>Invented report</article-title></title-group></article-meta></front>'+
      '<body><sec><title>Results</title><p>Invented results.</p>'+
      Array.from({length:10},(_,i)=>'<fig id="part'+i+'"><label>'+String.fromCharCode(65+i)+'</label><graphic/></fig>').join("")+
      '</sec></body></article>';
    const index = toAuditableDocumentIndex(indexJatsStudyDocument({xml,pmcid:"PMC1234567",format:"jats_xml",
      document_completeness:"full_text_with_body",content_sha256:hash(Buffer.from(xml)),content_bytes:Buffer.byteLength(xml)}, true), true);
    const known = index.unread_visual_components!;
    expect(known.figures).toHaveLength(8);
    expect(known.more_figures).toBe(2);
    expect(known.additional_figure_references).toEqual([{reference:"part8",label:"I"},{reference:"part9",label:"J"}]);
    const grouped = {...figure,caption_block:undefined,image_references:Array.from({length:10},(_,i)=>"part"+i),
      panels:Array.from({length:10},(_,i)=>({...panel,id:String.fromCharCode(65+i)}))};
    const get = vi.fn<Reader>(async()=>({attempts:["fixture"],image:graph()}));
    expect(delivery(await run({...grouped,image_references:grouped.image_references.slice(0,9)},get,index)).text)
      .toContain("Account for every indexed image reference");
    expect(delivery(await run(grouped,get,index)).image).toBeDefined();
    expect(get).toHaveBeenCalledOnce();
  });
  it.each(["<h4>Fig. 1.</h4>","<figcaption><b>Fig. 1.</b> Outcome</figcaption>"])("reads nested article labels %s",async label=>{
    const html = Buffer.from('<figure>'+label+'<img src="/chart.png"></figure>');
    const result = await acquireStudyVisual({...doc.source,content_sha256:hash(html)},"1",[],
      async u=>page(u,u.endsWith(".png")?graph():html));
    expect(result.image).toBeDefined();
  });
  it("skips a prose reference and caption-only page with rules before the actual plate",async()=>{
    const pdf = new PDFDocument();
    for (const text of ["Figure 1 demonstrates the effect.","Figure 1. A caption","FIGURE 1"]) {
      const c = pdf.beginPage(450,350);
      c.font = "18px sans-serif"; c.fillText(text,20,310);
      c.fillRect(10,15,410,1);
      if (!text.includes(".")) c.fillRect(60,80,90,180);
      pdf.endPage();
    }
    const bytes = pdf.close();
    const result = await acquireStudyVisual({...doc.source,format:"pdf_text",content_sha256:hash(bytes)},"1",[],async u=>page(u,bytes));
    expect(result.page).toBe(3);
  });
  it("does not accept a PDF caption page with no drawing or raster",async()=>{
    const pdf = new PDFDocument();
    const c = pdf.beginPage(450,350);
    c.font = "20px sans-serif"; c.fillText("Figure 1. Caption only",20,300); c.fillRect(10,15,410,1);
    pdf.endPage();
    const bytes = pdf.close();
    const result = await acquireStudyVisual({...doc.source,format:"pdf_text",content_sha256:hash(bytes)},"1",[],async u=>page(u,bytes));
    expect(result.image).toBeUndefined();
  });
  it.each(["Figure 1A","<b>Figure 1</b>A","Figure 1<b>A</b>"])("does not bind %s to another panel",async label=>{
    const partial = Buffer.from('<figure><figcaption>'+label+'. Means</figcaption><img src="/a.png"></figure>');
    const result = await acquireStudyVisual({...doc.source,content_sha256:hash(partial)},"1",[],
      async u=>page(u,u.endsWith(".png")?graph():partial),undefined,["B"]);
    expect(result.image).toBeUndefined();
  });
  it("refuses a public HTML copy with no article identity (V14)",async()=>{
    const copy = Buffer.from('<figure><figcaption>Figure 1. Outcome</figcaption><img src="/chart.png"></figure>');
    const fetcher = vi.fn(async (u:string)=>page(u,u.endsWith(".png")?graph():copy));
    const result = await acquireStudyVisual(doc.source,"1",["https://copy.example/paper"],fetcher);
    expect(result.image).toBeUndefined();
    expect(result.attempts).toContain("identity_missing");
    expect(fetcher.mock.calls.every(([u])=>!u.endsWith(".png"))).toBe(true);
    const admitted = Buffer.concat([Buffer.from('<meta name="citation_doi" content="10.1000/fixture">'),copy]);
    expect((await acquireStudyVisual(doc.source,"1",[],async u=>page(u,u.endsWith(".png")?graph():admitted))).image).toBeDefined();
  });
  it("refuses a public HTML copy declaring another DOI even on a known PMCID route (V15)",async()=>{
    const pmcid = "PMC1234567";
    const canonical = "https://pmc.ncbi.nlm.nih.gov/articles/"+pmcid+"/";
    const wrong = Buffer.from('<meta name="citation_doi" content="10.1000/other"><figure><figcaption>Figure 1. Outcome</figcaption><img src="/chart.png"></figure>');
    const fetcher = vi.fn(async (u:string)=>page(canonical,u.endsWith(".png")?graph():wrong));
    const result = await acquireStudyVisual({...doc.source,pmcid},"1",[],fetcher);
    expect(result.image).toBeUndefined();
    expect(result.attempts).toContain("identity_conflict");
    expect(fetcher.mock.calls.every(([u])=>!u.endsWith(".png"))).toBe(true);
  });
  it("refuses a PDF copy of another paper despite a matching figure label (V16)",async()=>{
    const makePdf = (doi:string) => {
      const pdf = new PDFDocument();
      const c = pdf.beginPage(450,350);
      c.font = "16px sans-serif";
      c.fillText("Invented study",20,25);
      c.fillText("DOI: "+doi,20,48);
      c.fillStyle = "blue"; c.fillRect(60,80,100,150);
      c.fillStyle = "black"; c.fillText("Figure 1. Study results",20,300);
      pdf.endPage();
      return pdf.close();
    };
    const wrong = makePdf("10.1000/other");
    const result = await acquireStudyVisual(doc.source,"1",[],async u=>page(u,wrong));
    expect(result.attempts).toContain("pdf_identity_or_label_missing");
    expect(result.image).toBeUndefined();
    const right = makePdf("10.1000/fixture");
    const accepted = await acquireStudyVisual(doc.source,"1",[],async u=>page(u,right));
    expect(accepted.image).toBeDefined();
    expect(accepted.page).toBe(1);
  });
  it("renders the labeled PDF page in the admitted copy",async()=>{
    const pdf = new PDFDocument();
    const c = pdf.beginPage(450,350);
    c.font = "20px sans-serif"; c.fillText("Figure 1. Study results",20,300);
    c.fillStyle = "blue"; c.fillRect(60,80,100,150);
    pdf.endPage();
    const bytes = pdf.close();
    const result = await acquireStudyVisual({...doc.source,format:"pdf_text",content_sha256:hash(bytes)},"1",[],async u=>page(u,bytes));
    expect(result.page).toBe(1);
    expect(result.image?.length).toBeGreaterThan(1000);
  });
});
