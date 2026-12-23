import { describe, expect, it } from "vitest";
import { readGuidelines } from "../apps/research-mcp/src/atlas/guidelines/catalog.js";
import { derive, linkOutcome, stepLinks, tieLevel } from "../apps/research-mcp/src/atlas/guidelines/derive.js";

describe("compact reader: one rules-owned outcome per link", () => {
  it("classifies all entries once with identical copy for identical codes", () => {
    const sentences = new Map<string,string>();
    for (const e of readGuidelines()) {
      const step = derive(e,e.checked).step;
      for (const p of e.people) for (const t of p.ties) {
        const o = linkOutcome(e,p,t,step);
        expect(o.level).toBe(tieLevel(t));
        expect(o.selected).toBe(stepLinks(e,step).counted.some(m=>m.p===p&&m.ties.includes(t)));
        expect(o.code).toBeTruthy();
        expect(o.sentence).toBeTruthy();
        if (sentences.has(o.code)) expect(o.sentence).toBe(sentences.get(o.code));
        sentences.set(o.code,o.sentence);
        if (o.level==="unknown") expect(o.sentence).toMatch(/^Not placed: .* (?:missing|not established)/u);
        if (t.financialInterest==="unknown"&&o.level==="unknown") expect(o.reason).toBe("personalUnknown");
      }
    }
  });
});

import { readerSummary } from "../apps/research-mcp/src/atlas/guidelines/reader-first.js";
import { guidelineView } from "../apps/research-mcp/src/atlas/guidelines/view.js";
it("A: every entry states the deciding fact, panel scope, result and gaps in three lines",()=>{
  for(const e of readGuidelines()){
    const v=guidelineView(e,e.checked), summary=readerSummary(e,v);
    expect(summary).toHaveLength(3);
    expect(summary[0]!.text).not.toMatch(/^The result uses/u);
    if(e.people.length && stepLinks(e,v.step).counted.length) expect(summary[0]!.text).toContain(String(e.people.length));
    if(v.step) expect(summary[1]!.text).toContain("step "+v.step+" of 5");
    else expect(summary[1]!.text).toContain(v.recordResult);
    if(!v.recordsComplete) expect(summary[2]!.text).toContain("not final");
  }
});

import { readerChecked, readerDocuments, readerDocumentRows } from "../apps/research-mcp/src/atlas/guidelines/reader-first.js";
it("B: document groups and detailed rows count the same documents once",()=>{
  for(const e of readGuidelines()){
    const docs=readerDocuments(e), groups=readerChecked(e);
    expect(groups.length).toBeLessThanOrEqual(6);
    expect(new Set(docs.map(d=>d.key)).size).toBe(docs.length);
    expect(readerDocumentRows(e)).toHaveLength(docs.length);
    expect(groups.flatMap(g=>g.refs).sort()).toEqual(docs.flatMap(d=>d.refs).sort());
    const total=groups.flatMap(g=>[...g.text.matchAll(/(\d+) documents? /gu)].map(m=>Number(m[1]))).reduce((a,b)=>a+b,0);
    expect(total).toBe(docs.length);
    expect(groups.every(g=>g.text.includes("; to "))).toBe(true);
  }
});

import { readerTable, readerTally, readerMeaning } from "../apps/research-mcp/src/atlas/guidelines/reader-first.js";
import { isEarlierStance } from "../apps/research-mcp/src/atlas/guidelines/derive.js";
it("C: lettered rows partition links exactly; the tally counts people once",()=>{
  for(const e of readGuidelines()){
    const v=guidelineView(e,e.checked), table=readerTable(e,v.step);
    const expected=e.people.flatMap(p=>p.ties.filter(t=>!isEarlierStance(t)));
    expect(table.flatMap(g=>g.rows.map(r=>r.t))).toHaveLength(expected.length);
    expect(new Set(table.flatMap(g=>g.rows.map(r=>r.t)))).toEqual(new Set(expected));
    expect(new Set(table.map(g=>g.key)).size).toBe(table.length);
    expect(new Set(table.map(g=>g.letter)).size).toBe(table.length);
    for(const g of table){
      expect(g.members).toBe(new Set(g.rows.map(r=>r.p)).size);
      expect(new Set(g.rows.map(({p,t})=>linkOutcome(e,p,t,v.step).code))).toEqual(new Set([g.outcome.code]));
      expect(new Set(g.rows.map(({t})=>t.kind)).size).toBe(1);
      expect(new Set(g.rows.map(({p,t})=>t.provenance==="guideline declaration"?p.declarationRead==="yes"?"form":"summary":t.provenance==="register"&&t.kind!=="study"?"register":"other")).size).toBe(1);
      expect(g.outcome.sentence).toBeTruthy();
    }
    const tally=readerTally(e);
    expect(tally.declared.length+tally.outside.length+tally.none.length).toBe(e.people.length);
    const meaning=readerMeaning(e,v);
    expect([meaning.basis?.text,...meaning.steps.map(l=>l.text)].join(" ")).not.toMatch(/numbered member records|member blocks/iu);
  }
});

import { registerPaymentGroups } from "../apps/research-mcp/src/atlas/guidelines/view.js";
it("D: register payment groups preserve every recorded transaction and exact currency totals",()=>{
  for(const e of readGuidelines())for(const p of e.people){
    const groups=registerPaymentGroups(e,p);
    const all=groups.flatMap(g=>g.records);
    for(const t of p.ties.filter(t=>t.provenance==="register"&&t.payments?.length)){
      expect(all.filter(r=>r.tie===t).map(r=>({amount:r.payment.amount,currency:r.payment.currency,date:r.payment.date,record:r.payment.record}))).toEqual(t.payments);
    }
    for(const g of groups){
      expect(g.records.every(r=>r.tie.payer===g.company&&r.payment.currency===g.currency)).toBe(true);
      const cents=g.records.reduce((n,r)=>{
        const amount=r.payment.amount;
        if(amount===null)return n;
        const [whole,frac=""]=amount.split(".");
        return n+BigInt(whole!)*100n+BigInt(frac.padEnd(2,"0"));
      },0n);
      if(g.currency&&g.records.some(r=>r.payment.amount!==null))expect(g.summary.text).toContain(g.currency+" "+(cents/100n).toLocaleString("en-US")+"."+String(cents%100n).padStart(2,"0"));
      expect(g.details.length).toBeGreaterThan(0);
    }
  }
});

import { readerPanelFacts } from "../apps/research-mcp/src/atlas/guidelines/reader-first.js";
it("E: participation and voting facts are separate from link table rows",()=>{
  for(const e of readGuidelines()){
    const v=guidelineView(e,e.checked), panel=readerPanelFacts(e,v.step);
    if(e.people.length){
      expect(panel.some(l=>l.text.startsWith("Discussion ("))).toBe(true);
      expect(panel.some(l=>l.text.startsWith("Decision ("))).toBe(true);
    }
    if(e.votingRule)expect(panel.filter(l=>l.text===e.votingRule!.text)).toHaveLength(1);
    expect(panel.every(l=>!l.text.includes("member blocks"))).toBe(true);
  }
});

import { renderMarkdown } from "../scripts/render-guideline-entries.mts";
import { readerCheckReason, readerShortGaps } from "../apps/research-mcp/src/atlas/guidelines/reader-first.js";
// Actual closed-fold projection of generated preview markup. Source-reference
// summary labels are deliberately excluded from the reading budget.
function visibleText(markup:string):string {
  const before=markup.split('<details><summary>More detail</summary>')[0]!;
  let depth=0, summary=false, source=false;
  let text="";
  for(const part of before.split(/(<[^>]*>)/gu)){
    if(part.startsWith("<details")){depth++;if(depth===1)source=part.includes('class="guideline-sources"');continue;}
    if(part==="</details>"){depth--;if(!depth)source=false;continue;}
    if(part==="<summary>"){summary=depth===1;continue;}
    if(part==="</summary>"){if(summary&&!source)text+="\n";summary=false;continue;}
    if(depth&&(!summary||source))continue;
    if(/^<\/?(?:p|li|h[1-4]|section|tr|td|th|ul|ol)\b/u.test(part))text+="\n";
    else if(!part.startsWith("<"))text+=part.replaceAll("&amp;","&").replaceAll("&quot;",'"').replaceAll("&#39;","'").replaceAll("&lt;","<").replaceAll("&gt;",">");
  }
  return text.split("\n").map(l=>l.replace(/\s+/gu," ").trim()).filter(Boolean).join("\n");
}
const unexpand=(e:ReturnType<typeof readGuidelines>[number],text:string)=>Object.entries(e.readerTerms??{}).reduce((s,[term,meaning])=>s.replaceAll(term+" ("+meaning+")",term),text);
const wordCount=(s:string)=>(s.match(/[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]+)*/gu)??[]).length;
it("G: mandatory reader content stays visible, with one reason for each check and no long repeated sentence",()=>{
  for(const e of readGuidelines()){
    const v=guidelineView(e,e.checked), preview=renderMarkdown(e), visible=unexpand(e,visibleText(preview));
    for(const label of ["In short","Why this result","What the records show","What could not be checked","What would change the result","The 12 checks"])expect(visible).toContain(label);
    expect(visible).toContain(readerSummary(e,v)[1]!.text);
    for(const g of readerShortGaps(e)){
      expect(visible).toContain(g.heading);
      for(const l of g.lines)expect(visible).toContain(l.text);
    }
    const meaning=readerMeaning(e,v);
    for(const l of [...meaning.rules,...meaning.steps])expect(visible).toContain(l.text);
    for(const g of readerTable(e,v.step))expect(visible).toContain(g.outcome.sentence);
    for(const [i,c] of v.checks.entries()){
      expect(visible).toContain(c.statement);
      expect(readerCheckReason(e,v,i)).toHaveLength(1);
      expect(visible).toContain(readerCheckReason(e,v,i)[0]!.text);
    }
    const sentences=visible.split(/\n+|(?<=[.!?])\s+/gu).map(s=>s.trim()).filter(s=>wordCount(s)>8);
    const duplicate=sentences.filter((s,i)=>sentences.indexOf(s)!==i);
    expect(duplicate,e.slug).toEqual([]);
  }
});

import { readerListRow, READER_LIST_SCALE } from "../apps/research-mcp/src/atlas/guidelines/reader-first.js";
import { renderPreviews } from "../scripts/render-guideline-entries.mts";
import { renderGuidelineList } from "../apps/research-mcp/src/atlas/guideline-pages.js";
it("list: scale and rows expose the facts, all method explanations stay folded",()=>{
  const entries=readGuidelines(), preview=renderPreviews(entries).get("README.md")!;
  const before=visibleText(preview);
  expect(READER_LIST_SCALE).toHaveLength(7);
  expect(before).toContain("Link found, not placed:");
  expect(before).toContain("No related link found:");
  expect(before).not.toMatch(/reporting years|earlier positions|the mark|12 checks|comparison asks/iu);
  expect(preview).toContain("How these results are worked out");
  for(const e of entries){
    const row=readerListRow(e,guidelineView(e,e.checked));
    for(const t of [row.title,row.maker,row.year,row.advice,row.summary[0]!.text,row.result,row.gaps,row.checked])expect(unexpand(e,visibleText(readerListArticle(e,guidelineView(e,e.checked),e.slug+".md").value))).toContain(unexpand(e,t));
  }
  expect(renderGuidelineList(entries,new URLSearchParams(),entries[0]!.checked,new Set())).toContain("How these results are worked out");
});

import { readerListArticle } from "../apps/research-mcp/src/atlas/guideline-pages.js";
it("F: closed-fold word budget is 1800 per detail and 60 per list row beyond title and advice",()=>{
  for(const e of readGuidelines()){
    const v=guidelineView(e,e.checked);
    expect(wordCount(visibleText(renderMarkdown(e))),e.slug+" detail words").toBeLessThanOrEqual(1800);
    const row=readerListArticle(e,v,e.slug+".md").value.replace(/<h2>[^<]*<\/h2>|<p class="guideline-list-advice">[^<]*<\/p>/gu,"");
    expect(wordCount(visibleText(row)),e.slug+" list row words").toBeLessThanOrEqual(60);
  }
});

it("small 1: counterfactual names the actual result, never calls removed rows remaining evidence, and distinguishes step 5",()=>{
  for(const e of readGuidelines()){
    const v=guidelineView(e,e.checked), m=readerMeaning(e,v), table=readerTable(e,v.step);
    const change=m.assumptions.filter(l=>l.text.startsWith("Without those links"));
    if(v.step===v.withoutStep&&v.result===v.withoutResult){expect(change).toHaveLength(0);continue;}
    expect(change).toHaveLength(1);
    const text=change[0]!.text;
    expect(text).toContain(v.withoutStep?"step "+v.withoutStep:v.withoutResult);
    const removed=table.filter(g=>g.rows.some(({p,t})=>v.stepCounted.some(r=>r.person===p.name&&r.payer===t.payer&&r.purpose===t.purpose&&r.refs.some(id=>t.refs.includes(id))))).map(g=>g.letter);
    const remaining=text.split(/other unresolved links: |result would rest on /u)[1]?.split(/[;.]/u)[0]??"";
    for(const letter of removed)expect(remaining).not.toMatch(new RegExp("\\b"+letter+"\\b","u"));
    if(!v.withoutStep)expect(text).toMatch(/step 5 requires|would not establish a step or show that all qualifying links are absent/u);
  }
});

it("small 2: dated unresolved links state the missing date rather than applying the declaration rule",()=>{
  for(const e of readGuidelines())for(const p of e.people)for(const t of p.ties){
    const o=linkOutcome(e,p,t,derive(e,e.checked).step);
    if(t.missingDate&&o.level==="unknown"&&o.reason.startsWith("date")){
      expect(o.sentence).toContain(t.missingDate);
      expect(o.assumedDate).toBe(false);
    }
    if(t.provenance!=="guideline declaration"&&t.inPeriod==="unknown"&&o.level==="unknown"&&o.reason.startsWith("date"))expect(t.missingDate).toBeDefined();
  }
});

it("small 3: the participation assumption is stated under the result, or the actual maker voting rule is scoped there",()=>{
  for(const e of readGuidelines()){
    const v=guidelineView(e,e.checked), m=readerMeaning(e,v), visible=visibleText(renderMarkdown(e));
    const selected=stepLinks(e,v.step).counted;
    const needs=selected.some(({p})=>p.leftDiscussion!=="no"&&!(p.decided==="yes"&&p.leftDecision==="no")&&p.decided!=="no"&&p.leftDecision!=="yes");
    if(needs&&!e.votingRule)expect(m.rules.some(l=>l.text.includes("AskRigor assumes each could"))).toBe(true);
    if(e.votingRule)expect(m.rules.every(l=>!l.text.includes("AskRigor assumes each could"))).toBe(true);
    for(const l of m.rules)expect(visible.indexOf(l.text)).toBeLessThan(visible.indexOf("What the guideline says"));
    expect(visible).not.toContain("a member eligible to count in the decision");
  }
});

it("small 4: outside-review reasons answer the outside-review question, not eligibility to vote",()=>{
  for(const e of readGuidelines()){
    expect(e.checks.review.reason).not.toMatch(/who was eligible to decide/iu);
    if(e.slug.startsWith("uspstf-")){
      expect(e.checks.review.status).toBe("Unclear");
      expect(e.checks.review.reason).toContain("outside reviewers’ disagreements");
      expect(e.checks.review.refs).toEqual(["comments"]);
      expect(e.recordGaps?.find(g=>g.checks?.includes("review"))?.text).toBe(e.checks.review.reason);
    }
  }
});

import { datesInWords } from "../apps/research-mcp/src/atlas/guidelines/view.js";
it("small 5: list and detail use the same day-month-year date format",()=>{
  for(const e of readGuidelines()){
    const v=guidelineView(e,e.checked), row=readerListRow(e,v);
    const detail=visibleText(renderMarkdown(e)), listRow=visibleText(readerListArticle(e,v,e.slug+".md").value);
    expect(row.checked).toBe(datesInWords(e.checked));
    expect(row.checked).toMatch(/^\d{1,2} [A-Z][a-z]+ \d{4}$/u);
    for(const text of [detail,listRow]){
      expect(text).toContain("Checked "+row.checked+".");
      expect(text).not.toMatch(/\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}\/\d{1,2}\/\d{2,4}\b|\b(?:January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2},? \d{4}\b/u);
    }
  }
});

it("small 6: each uppercase term is stored and explained on first use, or is a recorded company/product name",()=>{
  for(const e of readGuidelines()){
    expect(Object.keys(e.readerTerms??{}).length).toBeGreaterThan(0);
    expect(e.readerContext?.strengthMeaning.text).toBeTruthy();
    const v=guidelineView(e,e.checked);
    for(const visible of [visibleText(renderMarkdown(e)),visibleText(readerListArticle(e,v,e.slug+".md").value)]){
      const named=e.people.flatMap(p=>p.ties.flatMap(t=>[t.payer,...(t.companyProductChecks??[]).map(c=>c.company)])).join(" ");
      for(const m of visible.matchAll(/\b[A-Z][A-Z0-9]{2,}(?:-\d+)?\b/gu)){
        const token=m[0]!;
        expect(Object.hasOwn(e.readerTerms??{},token)||named.toUpperCase().includes(token),e.slug+" "+token).toBe(true);
      }
      for(const [term,meaning] of Object.entries(e.readerTerms??{})){
        const match=new RegExp("(?<![\\p{L}\\p{N}])"+term.replace(/[.*+?^$${}()|[\]\\]/gu,"\\$&")+"(?![\\p{L}\\p{N}])","u").exec(visible);
        if(!match)continue;
        expect(visible.slice(match.index+term.length).startsWith(" ("+meaning+")")||visible.slice(0,match.index).toLowerCase().endsWith((meaning+" (").toLowerCase()),e.slug+" "+term+" first use").toBe(true);
      }
    }
  }
});

import { readerDeclarationRead } from "../apps/research-mcp/src/atlas/guidelines/reader-first.js";
it("small 7: forms read are plain words with the correct member denominator",()=>{
  for(const e of readGuidelines()){
    const forms=e.people.filter(p=>p.declarationRead==="yes").length;
    const text=readerDeclarationRead(e).text;
    if(!forms)expect(text).toContain("AskRigor read none of the "+e.people.length+" members’ own forms");
    else if(forms===e.people.length)expect(text).toContain("AskRigor read all "+forms+" members’ own forms");
    else expect(text).toContain("AskRigor read "+forms+" of the "+e.people.length+" members’ own forms");
    expect(text).not.toMatch(/\b0 of \d+ listed individual/gu);
  }
});

import { ownershipRuleCopy } from "../apps/research-mcp/src/atlas/guidelines/reader-copy.js";
it("small 8: ownership copy distinguishes a known absence of a stake from an unknown stake",()=>{
  expect(ownershipRuleCopy()).toContain("a role known to carry no personal stake is indirect");
  for(const e of readGuidelines()){
    expect(renderMarkdown(e)).toContain("a role known to carry no personal stake is indirect");
    for(const p of e.people)for(const t of p.ties.filter(t=>t.kind==="ownership")){
      const o=linkOutcome(e,p,t,derive(e,e.checked).step);
      if(o.reason==="noStake"){expect(t.ownership?.personalStake).toBe("no");expect(o.level).toBe("indirect");}
      if(o.assumedOverlap)expect(t.ownership?.personalStake).not.toBe("no");
    }
  }
});

it("small 9: the European polyp register gap explains its US coverage and why it was considered",()=>{
  for(const e of readGuidelines()){
    const relevant=(e.recordGaps??[]).filter(g=>g.text.includes("only public payment register available to AskRigor for this panel"));
    if(e.slug==="esge-2025-colonoscopy-polyp-detection"){
      expect(relevant).toHaveLength(1);
      expect(relevant[0]!.short).toContain("covers US physicians, and none was identified");
      expect(relevant[0]!.refs.some(id=>e.sources[id]?.quote?.includes("Any physician"))).toBe(true);
      expect(visibleText(renderMarkdown(e))).toContain("the only public payment register AskRigor could search for this panel covers US physicians");
    }else expect(relevant).toHaveLength(0);
  }
});

it("small 10: every identity note's place or institution is literally supported by its cited quotations",()=>{
  const normalized=(s:string)=>s.toLowerCase().replace(/[’‘]/gu,"'");
  for(const e of readGuidelines()){
    for(const p of e.people){
      const notes=[...(p.memberMatches??[]),...(p.notes??[]).filter(n=>n.text.startsWith("Identity match for the stored search identifier:"))];
      for(const n of notes){
        expect(n.identityPlaces).toBeDefined();
        for(const place of n.identityPlaces??[]){
          expect(normalized(n.text)).toContain(normalized(place.text));
          expect(place.refs.length).toBeGreaterThan(0);
          for(const id of place.refs){
            expect(n.refs).toContain(id);
            expect(normalized(e.sources[id]!.quote??"")).toContain(normalized(place.text));
          }
        }
      }
    }
  }
});
