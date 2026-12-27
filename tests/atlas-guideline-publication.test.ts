import { describe, expect, it, vi } from "vitest";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import * as copy from "../apps/research-mcp/src/atlas/guidelines/reader-copy.js";
import { runGuidelineReportsAdmin } from "../apps/research-mcp/src/atlas/person-claims-admin.js";
import { InMemoryAtlasPersonClaims } from "@askrigor/evidence-repository";
import * as catalog from "../apps/research-mcp/src/atlas/guidelines/catalog.js";
import * as pages from "../apps/research-mcp/src/atlas/guideline-pages.js";
import { createAtlasPagesHandler, createAtlasPagesHandlerFromEnv } from "../apps/research-mcp/src/atlas/pages-http.js";
import { renderPublicExport } from "../scripts/render-guideline-entries.mts";
import { day, fixture, guidelineRequest } from "./fixtures/atlas-guideline.js";

const base = "/atlas/guidelines";
const other = () => ({ ...fixture(), slug: "other-invented-panel", title: "Other invented advice", topic: "Other invented topic", issuer: "Other invented maker", country: "Elsewhere" });
const records = (entries: ReturnType<typeof fixture>[]) => entries.map(entry => ({ entry, bytes: Buffer.from(JSON.stringify(entry)) }));
const ownerYes = {approved:day,ownerSaid:"Invented public owner answer"};
const approval = (entry: ReturnType<typeof fixture>) => {
  const hashes = catalog.guidelineFingerprints(records([entry])[0]!);
  return { shared: {fingerprint:hashes.shared,...ownerYes}, entries: { [entry.slug]: { entry: hashes.entry, page: hashes.page,...ownerYes } } };
};
const request = (entries: ReturnType<typeof fixture>[], publication: ReturnType<typeof approval>) =>
  guidelineRequest(createAtlasPagesHandler({ enabled: true, guidelines: { entries, publication, store: new InMemoryAtlasPersonClaims() } }));

describe("guidelines require the owner's exact publication decision", () => {
  it("returns 404 for every committed held destination even with both switches enabled", async () => {
    const req = guidelineRequest(createAtlasPagesHandlerFromEnv({ ASKRIGOR_ATLAS_PAGES: "enabled", ASKRIGOR_ATLAS_GUIDELINES: "enabled" }));
    const statuses = await Promise.all([req(base), ...catalog.readGuidelines().flatMap(e => [
      req(base + "/" + e.slug), req(base + "/" + e.slug + "/person"), req(base + "/" + e.slug + "/person", { method: "POST" }),
    ])]);
    expect(statuses.every(r => r.status === 404)).toBe(true);
  });
  it("does not allow held entries to affect the list, filters, links or report forms", async () => {
    const e = fixture(), held = other();
    const req = request([e, held], approval(e));
    const page = await (await req(base)).text();
    expect(page).toContain("1 recommendation");
    for (const value of [held.title, held.slug, held.topic, held.issuer, held.country]) expect(page).not.toContain(value);
    expect((await req(base + "/" + e.slug)).status).toBe(200);
    expect((await req(base + "/" + held.slug)).status).toBe(404);
    expect((await req(base + "/" + held.slug + "/person")).status).toBe(404);
    expect((await req(base + "/" + held.slug + "/person", { method: "POST" })).status).toBe(404);
  });
  it("holds a changed entry or mismatched rendered text", async () => {
    const e = fixture(), yes = approval(e);
    expect((await request([{ ...e, title: "Revised invented advice" }], yes)(base)).status).toBe(404);
    yes.entries[e.slug]!.page = "f".repeat(64);
    expect((await request([e], yes)(base)).status).toBe(404);
  });
  it("uses only statements about the published recommendation", () => {
    expect(pages.renderGuidelineList([fixture()], new URLSearchParams(), day, new Set())).not.toContain("all eleven");
    for (const e of catalog.readGuidelines().filter(e => e.slug.startsWith("uspstf-")))
      expect(pages.renderGuideline(e, day, false)).not.toContain("another Task Force statement");
  });
});

it("a shared wording change needs only the shared yes, while a page change needs only that page's yes", () => {
  const recs = records([fixture(),other()]);
  const first = catalog.guidelineFingerprints(recs[0]!);
  const second = catalog.guidelineFingerprints(recs[1]!);
  const yes = { shared: {fingerprint:first.shared,...ownerYes}, entries: Object.fromEntries(recs.map((r,i)=>[r.entry.slug,{entry:[first,second][i]!.entry,page:[first,second][i]!.page,...ownerYes}])) };
  expect(catalog.publishedGuidelines(undefined,yes,recs)).toHaveLength(2);
  const wording = copy.aboutCopy();
  const changed = vi.spyOn(copy,"aboutCopy").mockReturnValue(wording+" Invented shared change.");
  try {
    const current = catalog.guidelineFingerprints(recs[0]!);
    expect(current.shared).not.toBe(first.shared);
    expect(current.page).toBe(first.page);
    expect(catalog.publishedGuidelines(undefined,yes,recs)).toHaveLength(0);
    expect(catalog.publishedGuidelines(undefined,{...yes,shared:{...yes.shared,fingerprint:current.shared}},recs)).toHaveLength(2);
    expect(pages.guidelineOwnerReviewText(recs[0]!.entry)).toContain("Invented shared change.");
  } finally { changed.mockRestore(); }
  const changedText = (e: ReturnType<typeof fixture>) => pages.guidelinePageFingerprintText(e) + (e.slug===recs[0]!.entry.slug ? "Invented result change" : "");
  expect(catalog.publishedGuidelines(changedText,yes,recs).map(e=>e.slug)).toEqual([recs[1]!.entry.slug]);
  const renewed = catalog.guidelineFingerprints(recs[0]!,undefined,changedText);
  expect(renewed.shared).toBe(first.shared);
  expect(catalog.publishedGuidelines(changedText,{...yes,entries:{...yes.entries,[recs[0]!.entry.slug]:{entry:renewed.entry,page:renewed.page,...ownerYes}}},recs)).toHaveLength(2);
  const alteredBytes = [{...recs[0]!,bytes:Buffer.concat([recs[0]!.bytes,Buffer.from("\n")])},recs[1]!];
  expect(catalog.publishedGuidelines(undefined,yes,alteredBytes).map(e=>e.slug)).toEqual([recs[1]!.entry.slug]);
});
it("requires a well-formed file and keeps all committed decisions exact and COVID held", () => {
  const publication = catalog.readPublication();
  const records = catalog.readGuidelineRecords();
  expect(publication.entries).not.toHaveProperty("ash-covid-critical-anticoagulation-2025");
  const accepted = catalog.publishedGuidelines(undefined,publication,records);
  expect(accepted.map(e=>e.slug).sort()).toEqual(Object.keys(publication.entries).sort());
  for(const e of accepted) {
    expect(readFileSync(new URL("../docs/research/trustworthy-guidelines/pilot/"+e.slug+".md",import.meta.url),"utf8")).toBe(pages.guidelineReviewText(e));
  }
  const dir = mkdtempSync(join(tmpdir(),"guideline-publication-"));
  try {
    const file = pathToFileURL(join(dir,"published.json"));
    expect(()=>catalog.readPublication(file)).toThrow();
    for (const invalid of [{entries:[],shared:"wrong"},{entries:{},unexpected:true},{entries:{"invented-panel":{entry:"wrong",page:"wrong"}}}]) {
      writeFileSync(file,JSON.stringify(invalid));
      expect(()=>catalog.readPublication(file)).toThrow();
    }
    writeFileSync(file,'{"entries": {}}');
    expect(catalog.readPublication(file)).toEqual({entries:{}});
  } finally { rmSync(dir,{recursive:true,force:true}); }
});
it("day and report changes keep an approved page visible, and only the escaped owner reply is made public", async () => {
  const e=fixture(), publication=approval(e), store=new InMemoryAtlasPersonClaims();
  const req=guidelineRequest(createAtlasPagesHandler({enabled:true,guidelines:{entries:[e],publication,store},now:()=>Date.parse("2027-01-02T00:00:00Z")}));
  const detail=base+"/"+e.slug;
  expect(await (await req(detail)).text()).toContain("next check is overdue");
  const form=await (await req(detail+"/person")).text();
  const token=/name="token" value="([^"]+)"/u.exec(form)![1]!;
  const sentence=/<option value="([a-f0-9]{64})"/u.exec(form)![1]!;
  expect((await req(detail+"/person",{method:"POST",headers:{origin:"https://askrigor.com"},body:new URLSearchParams({token,sentence,what:"Invented private report",email:"invented@example.org"})})).status).toBe(200);
  const open=await req(detail);
  expect(open.status).toBe(200);
  expect(await open.text()).toContain("Someone reported an error");
  const lines:string[]=[];
  await runGuidelineReportsAdmin(["guideline-list"],store,line=>lines.push(line));
  await runGuidelineReportsAdmin(["guideline-close",e.slug,String(JSON.parse(lines[0]!).disputeNumber),"Invented public <reply>"],store,()=>{});
  const closed=await req(detail);
  expect(closed.status).toBe(200);
  const text=await closed.text();
  expect(text).toContain("Owner’s reply to a report");
  expect(text).toContain("Invented public &lt;reply&gt;");
  expect(text).not.toMatch(/Invented private report|invented@example.org|<reply>/u);
  const unavailable=guidelineRequest(createAtlasPagesHandler({enabled:true,guidelines:{entries:[e],publication}}));
  expect(await (await unavailable(detail)).text()).toContain("could not check right now");
});

it("public export removes formerly listed and removed entries, including from counts", () => {
  const dir=mkdtempSync(join(tmpdir(),"guideline-export-")), first=fixture(), second=other();
  try {
    renderPublicExport(dir,[first,second],[first,second]);
    expect(readdirSync(dir)).toContain(second.slug+".html");
    renderPublicExport(dir,[first],[first]);
    expect(readdirSync(dir).sort()).toEqual([".guideline-export.json","README.md","index.html",first.slug+".html",first.slug+".md"].sort());
    const list=readFileSync(join(dir,"index.html"),"utf8");
    expect(list).toContain("1 recommendation");
    expect(list).not.toContain(second.title);
    expect(list).not.toContain(second.slug);
  } finally { rmSync(dir,{recursive:true,force:true}); }
});

it("refuses a legacy approval that records fingerprints but no owner's yes", () => {
  const e=fixture(), hashes=catalog.guidelineFingerprints(records([e])[0]!);
  const dir=mkdtempSync(join(tmpdir(),"guideline-owner-yes-"));
  try {
    const file=pathToFileURL(join(dir,"published.json"));
    writeFileSync(file,JSON.stringify({shared:hashes.shared,entries:{[e.slug]:{entry:hashes.entry,page:hashes.page}}}));
    expect(()=>catalog.readPublication(file)).toThrow();
  } finally { rmSync(dir,{recursive:true,force:true}); }
});
it("requires a date and a nonblank public owner reference on shared and entry approvals", () => {
  const e=fixture(), hashes=catalog.guidelineFingerprints(records([e])[0]!);
  const evidence={approved:day,ownerSaid:"Invented public owner answer"};
  const valid={shared:{fingerprint:hashes.shared,...evidence},entries:{[e.slug]:{entry:hashes.entry,page:hashes.page,...evidence}}};
  const dir=mkdtempSync(join(tmpdir(),"guideline-owner-yes-"));
  try {
    const file=pathToFileURL(join(dir,"published.json"));
    writeFileSync(file,JSON.stringify(valid));
    expect(catalog.readPublication(file)).toEqual(valid);
    for(const target of ["shared","entry"] as const) for(const field of ["approved","ownerSaid"] as const) {
      const invalid=structuredClone(valid);
      const object:Partial<typeof evidence>=target==="shared"?invalid.shared:invalid.entries[e.slug]!;
      delete object[field];
      writeFileSync(file,JSON.stringify(invalid));
      expect(()=>catalog.readPublication(file),target+" without "+field).toThrow();
      expect(()=>catalog.publishedGuidelines(undefined,invalid,records([e]))).toThrow();
    }
    for(const evidence of [{approved:"2026-02-30",ownerSaid:"Invented answer"},{approved:day,ownerSaid:"   "}]){
      writeFileSync(file,JSON.stringify({...valid,shared:{...valid.shared,...evidence}}));
      expect(()=>catalog.readPublication(file)).toThrow();
    }
  } finally { rmSync(dir,{recursive:true,force:true}); }
});
