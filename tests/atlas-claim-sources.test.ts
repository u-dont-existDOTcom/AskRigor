import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { AtlasPersonReading, AtlasPersonSentenceReading, AtlasClaimSourceRecord } from "@askrigor/evidence-repository";
import { applyPersonClaims, machineFinding, personDigestOf, personEvidenceKey, personSentenceKey, personSentencesOf } from "../apps/research-mcp/src/atlas/person-claims.js";
import { atlasStylesheetPath, renderAtlasFinding, renderAtlasFindings } from "../apps/research-mcp/src/atlas/pages.js";
import { renderAtlasPersonDispute, personDisputeReply } from "../apps/research-mcp/src/atlas/person-dispute-pages.js";
import { beforeW122AtlasWording } from "./helpers/w122-atlas-wording.js";
import { personFinding, researchSource, quoteLine } from "./helpers/atlas-person-fixtures.js";
import type { ShownFinding } from "../apps/research-mcp/src/atlas/page-data.js";

const text = "Velmor Example sells its own invented product.";
const now = new Date("2026-12-25T16:00:00Z"), since = "2026-11-19T10:00:00Z";
const base = personFinding({ publicationNumber: "P-971001", claim: text, topic: null });
const entry = (f: ShownFinding, patch: Partial<AtlasPersonSentenceReading> = {}): AtlasPersonSentenceReading => ({
  key: personSentenceKey(text), evidence: personEvidenceKey(f), label: "person", kind: "other", origin: null, backing: null,
  support: "none", everyClaimSupported: false, favourable: false, privateIndividual: false, repeats: null,
  foldedNames: ["velmor example"], ...patch,
});
const reading = (f: ShownFinding, patch: Partial<AtlasPersonSentenceReading> = {}): AtlasPersonReading => ({
  publicationNumber: f.publicationNumber, digest: personDigestOf(f), sentences: personSentencesOf(f).map(s =>
    s.key === personSentenceKey(text) ? entry(f,patch) : entry(f,{ key:s.key,label:"none",kind:null,foldedNames:[] })),
  readAt: now.toISOString(), model: "synthetic", attemptDigest:null,attempts:0,parked:false,
});
const record = (label: "person"|"organization" = "person"): AtlasClaimSourceRecord => ({
  recordNumber: 1, publicationNumber: base.publicationNumber, sentenceKey: personSentenceKey(text), label,
  claimKind:"other", foldedNames:["velmor example"], evidenceKey:personEvidenceKey(base),
  sources:[{name:"the paper",link:"https://example.test/declaration"}],recordedAt:now.toISOString(),endedAt:null,endReason:null,
});
const draw = (f = base, r = reading(f), rows: AtlasClaimSourceRecord[] = [record()], extra = {}) =>
  applyPersonClaims(f,{ since, now, reading:r, removals:[], removedNames:[], claimSources:rows, inspectClaimSources:true, ...extra })!;
const note = "Checked against the paper by AskRigor's reviewers, AI included, on 25 December 2026.";
describe("W60 exact source note, without changing a verdict", () => {
  it("records only in main fields and does not change the unverified verdict", () => {
    const f = draw();
    expect(f.claim).toBe(`${text} [${note}]`);
    expect(f.personClaims!.sentences[0]).toMatchObject({verdict:"unverified",checkedByReviewers:true});
    expect(f.personClaims!.noindex).toBe(true);
    expect(f.personClaims!.neutralTitle).toContain("a finding with a claim about a named person");
    expect(f.personClaims!.neutralDescription).toBe("A finding in the AskRigor Atlas with a claim about a named person, shown on the page with the source AskRigor's reviewers checked.");
    expect(machineFinding(f).claim).toBe("[Left out here: a claim about a named person. AskRigor's reviewers, AI included, checked it against a source; the finding's page names it.]");
    const html=renderAtlasFinding({finding:f,siblings:[],participation:null});
    expect(html).toContain('href="https://example.test/declaration" rel="nofollow noopener noreferrer"');
    expect(html).toContain("noindex");
    expect(renderAtlasPersonDispute(f,"synthetic-token")).toContain("[Checked by reviewers]");
  });
  it("company's note reaches AI but not title or description; its waiting reply is accurate", () => {
    const f=draw(base,reading(base,{label:"organization"}),[record("organization")]);
    expect(f.claim).toBe(`${text} [${note}]`); expect(machineFinding(f).claim).toBe(f.claim);
    expect(f.personClaims!.noindex).toBe(false);
    const html=renderAtlasFinding({finding:f,siblings:[],participation:null});
    expect(html.match(/<title>.*?<\/title>/u)?.[0]).not.toContain("Checked against");
    expect(html.match(/<meta name="description"[^>]*>/u)?.[0]).not.toContain("Checked against");
    expect(personDisputeReply("queued",false,false,true).text).toContain("it stays as it is until then");
  });
  it.each([
    ["misconduct",{kind:"professional_misconduct"}],["fraud",{kind:"fraud"}],["health",{kind:"health"}],
    ["names",{foldedNames:["different invented"]}],["private",{privateIndividual:true}],["otherwise",{support:"says_otherwise"}],
  ] as const)("invalidates the note for changed %s",(_,patch)=>{
    expect(draw().claim).toContain("Checked against");
    expect(draw(base,reading(base,patch)).claim).not.toContain("Checked against");
  });
  it.each([
    ["source title",personFinding({...base,sources:[{identifiers:[],title:text,year:null}]})],
    ["owner text",personFinding({...base,ownerTexts:[{path:"change",text}]})],
    ["search query",personFinding({...base,searches:[{query:text,database:"pubmed",searchedOn:null,recordCount:null} as never]})],
    ["retraction",personFinding({...base,research:[{...researchSource("Invented trial",[]),retraction:"retracted"}]})],
    ["one letter",personFinding({...base,claim:text.replace("product","products")})],
    ["another publication",{...base,publicationNumber:"P-971002"}],
  ] as const)("does not apply in %s",(_,f)=>{
    expect(draw().claim).toContain("Checked against");
    expect(draw(f).claim).not.toContain("Checked against");
  });
  it("refuses non-main-field overlap and all ineligible own readings with a reason",()=>{
    const cases: Array<[ShownFinding,Partial<AtlasPersonSentenceReading>,string]>=[
      [base,{kind:"fraud"},"kind"],[base,{kind:"professional_misconduct"},"kind"],[base,{kind:"health"},"kind"],
      [base,{privateIndividual:true},"private"],[base,{foldedNames:[]},"name"],[base,{support:"says_otherwise"},"otherwise"],
      [base,{label:"none",kind:null},"unverified"],
      [{...base,sources:[{identifiers:[],title:text,year:null}]},{},"outside"],
      [{...base,ownerTexts:[{path:"change",text}]},{},"outside"],
    ];
    for(const [f,patch,reason] of cases) {
      expect(draw(f,reading(f,patch),[]).personClaims!.claimSourceReview?.find(s=>s.text===text)?.reason).toContain(reason);
    }
    expect(draw(base,{...reading(base),digest:"stale"},[]).personClaims!.claimSourceReview?.find(s=>s.text===text)?.reason).toContain("current");
  });
  it.each([
    ["none","fe4c72e97ddd9f251221dcf23bbfdab0a9f00e468f834afab0b379f1e122f521"],
    ["person","32514734da3a7bf6d656ee6ea9983b3a7df51fdd96ba2fcb30f3e3807ca96298"],
    ["organization","93c8bf64e436140abf4354dce6da8c81224641f36d9c1f06914cb62bfc3d8f2c"],
  ] as const)("matches the no-record %s model, machine view and page at 80325ec5e byte for byte apart from the reviewed W122 navigation and intentional stylesheet address",(label,hash)=>{
    const r=reading(base,{label,kind:label==="none"?null:"other",foldedNames:label==="none"?[]:["velmor example"]});
    const shown=applyPersonClaims(base,{since,now,reading:r,removals:[],removedNames:[],claimSources:[]})!;
    const html=renderAtlasFinding({finding:shown,siblings:[],participation:null});
    const link=`<link rel="stylesheet" href="${atlasStylesheetPath(false)}">`;
    expect(html.split(link)).toHaveLength(2);
    expect(createHash("sha256").update(JSON.stringify([shown,machineFinding(shown),
      beforeW122AtlasWording(html.replace(link,'<link rel="stylesheet" href="/atlas/atlas.css">'))])).digest("hex")).toBe(hash);
  });
  it("does not promote a sentence that only inherits an unverified quote verdict",()=>{
    const quote="Invented person says it is so.";
    const f={...base,research:[researchSource("Invented paper",[quoteLine(quote)])]};
    const r=reading(f,{origin:{type:"research",index:0},backing:{source:0,line:0,part:"sentence"},support:"own_statement",everyClaimSupported:true});
    r.sentences.find(s=>s.key===personSentenceKey(quote))!.label="person";
    r.sentences.find(s=>s.key===personSentenceKey(quote))!.kind="other";
    const shown=draw(f,r,[]);
    expect(shown.personClaims!.sentences.find(s=>s.text===text)?.verdict).toBe("unverified");
    expect(shown.personClaims!.claimSourceReview?.find(s=>s.text===text)?.reason).toContain("own and final");
  });
  it("checks stored links again and never uses a note after a removal or an unread or stale state",()=>{
    expect(draw().claim).toContain(note);
    expect(draw(base,reading(base),[{...record(),sources:[{name:"the paper",link:"https://youtube.com/watch?v=synthetic"}]}]).claim).toContain("It might be false");
    expect(draw(base,{...reading(base),digest:"a".repeat(64)}).claim).not.toContain(note);
    const removal={removalNumber:1,publicationNumber:"P-971002",sentenceKey:personSentenceKey(text),
      state:"taken_off" as const,foldedNames:[],changedAt:now.toISOString()};
    expect(draw(base,reading(base),[record()],{globalRemovals:[removal]}).claim).not.toContain(note);
    expect(draw(base,reading(base),[record()],{removals:[{...removal,publicationNumber:base.publicationNumber,state:"disputed"}]}).claim).not.toContain(note);
  });
  it("keeps the ordinary neutral title if another person's warning has no record",()=>{
    const other="A second invented person sells another product.";
    const f={...base,question:other};
    const r=reading(f);
    Object.assign(r.sentences.find(s=>s.key===personSentenceKey(other))!,{label:"person",kind:"other",foldedNames:["second"]});
    const shown=draw(f,r,[record()]);
    expect(shown.claim).toContain(note);
    expect(shown.question).toContain("It might be false");
    expect(shown.personClaims!.neutralTitle).toContain("unverified claim");
  });
  it.each([
    [["the paper"],"the paper",["the paper"]],
    [["the paper","the paper","the paper"],"the paper (1, 2, 3)",["1","2","3"]],
    [["the paper","the trial register","the paper"],"the paper (1, 2) and the trial register",["1","the trial register","2"]],
    [["the paper","the trial register","the company's own page"],"the paper, the trial register and the company's own page",["the paper","the trial register","the company&#39;s own page"]],
  ] as const)("groups source names and links every number (%j)",(names,words,linkTexts)=>{
    const sources=names.map((name,i)=>({name,link:`https://example.test/checked-${i+1}`}));
    const f=draw(base,reading(base,{label:"organization"}),[{...record("organization"),sources}]);
    const expected=`Checked against ${words} by AskRigor's reviewers, AI included, on 25 December 2026.`;
    expect(f.claim).toContain(expected);
    expect(machineFinding(f).claim).toContain(expected);
    const list=renderAtlasFindings({findings:[f],filter:"all",before:null});
    expect(list).toContain(expected.replaceAll("'","&#39;"));
    expect(list).not.toContain("https://example.test/checked-");
    const page=renderAtlasFinding({finding:f,siblings:[],participation:null});
    for(const [i,linkText] of linkTexts.entries()) {
      expect(page).toContain(`href="https://example.test/checked-${i+1}" rel="nofollow noopener noreferrer">${linkText}</a>`);
    }
    const note=page.match(/<span class="person-note">Checked against .*?<\/span>/u)?.[0]??"";
    const visible=[...note.matchAll(/>([^<]*)/gu)].map((part)=>part[1]).join("");
    expect(visible).toBe(expected.replaceAll("'","&#39;"));
  });
  it("uses the surrounding curly apostrophes on the privacy and dispute pages only",()=>{
    const sentence="A claim about a named person that only AskRigor’s reviewers checked comes off in the same way.";
    const privacy=readFileSync(new URL("../site/privacy/index.html",import.meta.url),"utf8");
    expect(privacy).toContain(sentence);
    expect(privacy).toContain("If AskRigor’s reviewers, AI included, find a source that confirms a claim that isn’t an accusation of wrongdoing, the page names that source instead of the warning.");
    expect(renderAtlasPersonDispute(draw(),"synthetic-token")).toContain(sentence);
    expect(draw().claim).toContain("AskRigor's reviewers");
  });
  it("keeps existing no-record output and digest",()=>{
    const r=reading(base);
    const old=applyPersonClaims(base,{since,now,reading:r,removals:[],removedNames:[]});
    expect(applyPersonClaims(base,{since,now,reading:r,removals:[],removedNames:[],claimSources:[]})).toEqual(old);
    expect(draw().personClaims!.contentDigest).toBe(old!.personClaims!.contentDigest);
  });
});

