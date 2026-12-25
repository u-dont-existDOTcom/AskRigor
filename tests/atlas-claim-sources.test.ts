import { describe, expect, it } from "vitest";
import type { AtlasPersonReading, AtlasPersonSentenceReading, AtlasClaimSourceRecord } from "@askrigor/evidence-repository";
import { applyPersonClaims, machineFinding, personDigestOf, personEvidenceKey, personSentenceKey, personSentencesOf } from "../apps/research-mcp/src/atlas/person-claims.js";
import { renderAtlasFinding } from "../apps/research-mcp/src/atlas/pages.js";
import { renderAtlasPersonDispute, personDisputeReply } from "../apps/research-mcp/src/atlas/person-dispute-pages.js";
import { personFinding, researchSource } from "./helpers/atlas-person-fixtures.js";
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
  it("keeps existing no-record output and digest",()=>{
    const r=reading(base);
    const old=applyPersonClaims(base,{since,now,reading:r,removals:[],removedNames:[]});
    expect(applyPersonClaims(base,{since,now,reading:r,removals:[],removedNames:[],claimSources:[]})).toEqual(old);
    expect(draw().personClaims!.contentDigest).toBe(old!.personClaims!.contentDigest);
  });
});
