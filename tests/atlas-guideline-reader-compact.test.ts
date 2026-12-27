import { describe, expect, it } from "vitest";
import { readGuidelines } from "../apps/research-mcp/src/atlas/guidelines/catalog.js";
import { derive, linkOutcome, stepLinks, tieLevel, countedInDecision } from "../apps/research-mcp/src/atlas/guidelines/derive.js";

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
        if(step===1&&o.level==="direct"&&!p.chair&&!countedInDecision(p))expect(o.sentence).toContain("the member neither led nor counted for the decision");
        expect(o.sentence).toBeTruthy();
        if (sentences.has(o.code)) expect(o.sentence).toBe(sentences.get(o.code));
        sentences.set(o.code,o.sentence);
        if (o.level==="unknown"&&o.reason!=="productUnknown") expect(o.sentence).toMatch(/^Not placed: .* (?:missing|not established|not published|unknown)/u);
        if (t.financialInterest==="unknown"&&o.level==="unknown") expect(o.reason).toBe("personalUnknown");
      }
    }
  });
});

import { readerSummary } from "../apps/research-mcp/src/atlas/guidelines/reader-first.js";
import { guidelineView, withdrawalCountingLine } from "../apps/research-mcp/src/atlas/guidelines/view.js";
it("A: every entry states the deciding fact, panel scope, result and gaps in three lines",()=>{
  for(const e of readGuidelines()){
    const v=guidelineView(e,e.checked), summary=readerSummary(e,v);
    expect(summary).toHaveLength(3);
    expect(summary[0]!.text).not.toMatch(/^The result uses/u);
    if(e.people.length && stepLinks(e,v.step).counted.length) expect(summary[0]!.text).toContain(String(e.people.length));
    if(v.step) expect(summary[1]!.text).toContain("step "+v.step+" of 5");
    else expect(summary[1]!.text).toContain(v.recordResult);
    if(!v.recordsComplete) expect(summary[2]!.text).toMatch(/not final|records remain incomplete/u);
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
    expect(readerDocumentRows(e).every(g=>g.text.includes("; to "))).toBe(true);
  }
});

import { readerTable, readerTally, readerMeaning, readerMoves, basisLabel } from "../apps/research-mcp/src/atlas/guidelines/reader-first.js";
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
      expect(new Set(g.rows.map(({p,t})=>basisLabel(e,p,t))).size).toBe(1);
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
it("G: ten first-view sections, all gap bullets and stored checks; complete table and reasons retained in folds",()=>{
  for(const e of readGuidelines()){
    const v=guidelineView(e,e.checked), preview=renderMarkdown(e), visible=unexpand(e,visibleText(preview));
    for(const label of ["What the guideline says","What this page is","The result","The scale","Who the result rests on","Earlier positions","What AskRigor checked","What could not be checked","What would change the result","The 12 checks"])expect(visible).toContain(label);
    for(const label of ["In short","Why this result","Panel discussion and decision"])expect(visible).not.toContain("## "+label);
    expect(visible).toContain(firstResult(e,v));
    expect(visible).toContain(firstCompleteness(e,v));
    for(const g of readerShortGaps(e)){
      expect(visible).toContain(g.heading);
      for(const l of g.lines)expect(visible).toContain(l.text);
    }
    const first=preview.split("<details><summary>More detail</summary>")[0]!;
    for(const g of readerTable(e,v.step))expect(first).toContain(escapeHtml(g.outcome.sentence));
    for(const c of v.checks)expect(visible).toContain(c.statement);
  }
});

import { readerListRow, READER_LIST_SCALE } from "../apps/research-mcp/src/atlas/guidelines/reader-first.js";
import { renderPreviews } from "../scripts/render-guideline-entries.mts";
import { renderGuidelineList } from "../apps/research-mcp/src/atlas/guideline-pages.js";
it("list: scale and rows expose the facts, all method explanations stay folded",()=>{
  const entries=readGuidelines(), preview=renderPreviews(entries).get("README.md")!;
  const before=visibleText(preview);
  expect(READER_LIST_SCALE).toHaveLength(8);
  expect(preview).toContain("Link found, not placed:");
  expect(before).toContain("Full scale and counting rules");
  expect(preview).toContain("No related link found:");
  expect(before).not.toMatch(/earlier positions|the mark|12 checks|comparison asks/iu);
  expect(preview).toContain("How these results are worked out");
  for(const e of entries){
    const row=readerListRow(e,guidelineView(e,e.checked));
    const article=readerListArticle(e,guidelineView(e,e.checked),e.slug+".md").value;
    for(const t of [row.title,row.maker,row.year,row.advice,firstListFact(e,guidelineView(e,e.checked)),firstCompleteness(e,guidelineView(e,e.checked),true)])expect(unexpand(e,visibleText(article))).toContain(unexpand(e,t));
    expect(article).toContain(row.checked);
  }
  expect(renderGuidelineList(entries,new URLSearchParams(),entries[0]!.checked,new Set())).toContain("How these results are worked out");
});

import { readerListArticle } from "../apps/research-mcp/src/atlas/guideline-pages.js";
it("F: closed-fold word budget is 1800 per detail and 10% list growth from accepted populated preview",()=>{
  for(const e of readGuidelines()){
    const v=guidelineView(e,e.checked);
    expect(wordCount(visibleText(renderMarkdown(e))),e.slug+" detail words").toBeLessThanOrEqual(1800);
    const row=readerListArticle(e,v,e.slug+".md").value;
    expect(visibleText(row)).toContain("The step describes links, not advice quality or whether to follow it.");
  }
  // The baseline populated HTML projection had 1718 words including the list header, filters and footer.
  const list=renderGuidelineList(readGuidelines(),new URLSearchParams(),readGuidelines()[0]!.checked,new Set());
  expect(wordCount(visibleText(list.split('class="guideline-preview"')[1]!.split("</main>")[0]!))).toBeLessThanOrEqual(1889);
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
    const remaining=text.split(/Other unresolved links: |result would rest on /u)[1]?.split(/[;.]/u)[0]??"";
    for(const letter of removed)expect(remaining).not.toMatch(new RegExp("\\b"+letter+"\\b","u"));
    if(!v.withoutStep)expect(text).toMatch(/[Ss]tep 5 requires|would not establish a step or show that all qualifying links are absent/u);
  }
});

it("small 2: dated unresolved links state the missing date rather than applying the declaration rule",()=>{
  for(const e of readGuidelines())for(const p of e.people)for(const t of p.ties){
    const o=linkOutcome(e,p,t,derive(e,e.checked).step);
    if(t.missingDate&&o.level==="unknown"&&o.reason.startsWith("date")){
      expect(o.sentence).toContain(t.missingDate==="decision date"?"day of the decision":t.missingDate);
      expect(o.assumedDate).toBe(false);
    }
    if(t.provenance!=="guideline declaration"&&t.inPeriod==="unknown"&&o.level==="unknown"&&o.reason.startsWith("date"))expect(t.missingDate).toBeDefined();
  }
});

it("small 3: the participation assumption or actual maker voting rule is stated in the participation section",()=>{
  for(const e of readGuidelines()){
    const v=guidelineView(e,e.checked), m=readerMeaning(e,v), visible=visibleText(renderMarkdown(e));
    const selected=stepLinks(e,v.step).counted;
    const needs=selected.some(({p})=>p.leftDiscussion!=="no"&&!(p.decided==="yes"&&p.leftDecision==="no")&&p.decided!=="no"&&p.leftDecision!=="yes");
    if(needs&&!e.votingRule)expect(m.rules.some(l=>l.text.includes("AskRigor assumes each listed member could"))).toBe(true);
    if(e.votingRule)expect(m.rules.every(l=>!l.text.includes("AskRigor assumes each listed member could"))).toBe(true);
    const who=unexpand(e,visible.split("## Who the result rests on")[1]!.split("## Earlier positions")[0]!);
    if(needs)expect(who,e.slug).toContain("A listed member with decision participation unknown counts as able to decide, not as known to have voted.");
    if(e.votingRule)expect(who,e.slug).toContain(e.votingRule.text);
    for(const {p} of selected.filter(({p})=>p.leftDecision==="yes"&&p.leftDiscussion!=="yes"))
      expect(who,e.slug).toContain(withdrawalCountingLine(e,p));
    expect(visible).not.toContain("a member eligible to count in the decision");
  }
});

it("small 4: outside-review reasons answer the outside-review question, not eligibility to vote",()=>{
  for(const e of readGuidelines()){
    expect(e.checks.review.reason).not.toMatch(/who was eligible to decide/iu);
    if(e.slug.startsWith("uspstf-")){
      expect(e.checks.review.status).toBe("Documented");
      expect(e.checks.review.reason).toMatch(/public comment/i);
      expect(e.checks.review.reason).toMatch(/expert/i);
      expect(e.checks.review.reason).toMatch(/two.thirds/i);
      expect(e.checks.review.reason).toMatch(/manual/i);
      expect(e.checks.review.reason).toMatch(/minority reports/i);
      expect(e.checks.review.refs).toEqual(expect.arrayContaining(["process-round24-review-public","process-round24-review-experts","process-round24-review-manual-link","process-round24-review-rule","process-round24-review-minority"]));
      expect(e.recordGaps?.some(g=>g.checks?.includes("review"))).toBe(false);
    }
  }
});

import { datesInWords } from "../apps/research-mcp/src/atlas/guidelines/view.js";
it("small 5: list and detail use the same day-month-year date format",()=>{
  for(const e of readGuidelines()){
    const v=guidelineView(e,e.checked), row=readerListRow(e,v);
    const detail=visibleText(renderMarkdown(e)), listRow=readerListArticle(e,v,e.slug+".md").value;
    expect(row.checked).toBe(datesInWords(e.checked));
    expect(row.checked).toMatch(/^\d{1,2} [A-Z][a-z]+ \d{4}$/u);
    for(const text of [detail,listRow]){
      const label="Last recorded link or record check: ";
      expect(text).toContain(label+row.checked+".");
      expect(text).not.toContain(label+e.checked);
    }
  }
});

it("small 6: each uppercase term is stored and explained on first use, or is a recorded company/product name",()=>{
  for(const e of readGuidelines()){
    expect(Object.keys(e.readerTerms??{}).length).toBeGreaterThan(0);
    expect(e.readerContext?.strengthMeaning.text).toBeTruthy();
    const v=guidelineView(e,e.checked);
    for(const visible of [visibleText(renderMarkdown(e).replace(/<blockquote>[\s\S]*?<\/blockquote>/gu,"")),visibleText(readerListArticle(e,v,e.slug+".md").value)]){
      const named=e.people.flatMap(p=>p.ties.flatMap(t=>[t.payer,...(t.companyProductChecks??[]).map(c=>c.company)])).join(" ");
      for(const m of visible.matchAll(/\b[A-Z][A-Z0-9]{2,}(?:-\d+)?\b/gu)){
        const token=m[0]!;
        expect(Object.hasOwn(e.readerTerms??{},token)||named.toUpperCase().includes(token)||(token==="LLC"&&visible.includes("Mayan Roots LLC")),e.slug+" "+token).toBe(true);
      }
      for(const [term,meaning] of Object.entries(e.readerTerms??{})){
        const match=[...visible.matchAll(new RegExp("(?<![\\p{L}\\p{N}])"+term.replace(/[.*+?^$${}()|[\]\\]/gu,"\\$&")+"(?![\\p{L}\\p{N}])","gu"))].find(m=>!Object.keys(e.readerTerms??{}).some(alias=>alias!==term&&alias.startsWith(term)&&visible.slice(m.index).startsWith(alias)));
        if(!match)continue;
        expect(visible.slice(match.index+term.length).startsWith(" ("+meaning+")")||visible.slice(0,match.index).toLowerCase().includes(meaning.toLowerCase()),e.slug+" "+term+" first use").toBe(true);
      }
    }
  }
});

import { readerDeclarationRead } from "../apps/research-mcp/src/atlas/guidelines/reader-first.js";
it("small 7: forms read are plain words with the correct member denominator",()=>{
  for(const e of readGuidelines()){
    const forms=e.people.filter(p=>p.declarationRead==="yes").length;
    const text=readerDeclarationRead(e).text;
    if(!forms)expect(text).toContain("AskRigor obtained no individual forms for "+e.people.length+(e.coverage.roster.complete?" member":" identified member"));
    else if(e.declarationRecordKind==="published list")expect(text).toContain("AskRigor read the saved published declarations for "+forms+" of "+e.people.length+" members");
    else if(forms===e.people.length)expect(text).toContain("AskRigor fully read all "+forms+" member forms");
    else expect(text).toContain("AskRigor read "+forms+" of the "+e.people.length+" members’ forms");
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
      expect(visibleText(renderMarkdown(e))).toContain("only public register covers US physicians, and none was identified");
      expect(renderMarkdown(e)).toContain("The only public payment register available to AskRigor for this panel covers US physicians; AskRigor could not identify a US physician to match.");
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

// Frozen before the compact-reader round: the display changes must not change any of these judgments.
// Revised 110 process judgments and explicit gap owners; structural results/first two answers frozen.
// Epidural [14] joins the indirect link count under the approved declaration correction.
const postJudgmentResults = [
  {"slug":"ash-aml-treatment-duration-2026","step":1,"result":"step","complete":false,"open":[],"moves":[],"without":[1,"step","Yes"],"mark":false,"checks":["Not true","Not true","True","True","True","True","True","True","True","Not true","True","Can't tell from the records checked"],"counted":[0,1,4,6,7,8,10,11,16,17,18,19],"gaps":[["maker",null],["askrigor",["first","second"]],["askrigor",["currency"]]],"gapOwners":[[12,"askrigor"]]},
  {"slug":"ash-covid-critical-anticoagulation-2025","step":2,"result":"step","complete":false,"open":[1],"moves":[1],"without":[2,"step","Yes"],"mark":false,"checks":["Not true","Can't tell from the records checked","True","True","True","True","Can't tell from the records checked","True","Can't tell from the records checked","Not true","True","True"],"counted":[6,8,15,17],"gaps":[["maker",null],["askrigor",["first","second"]],["askrigor",["values"]],["maker",["voting"]]],"gapOwners":[[2,"askrigor"],[7,"askrigor"],[9,"maker"]]},
  {"slug":"bmj-2025-colonoscopy-polyp-detection","step":0,"result":"No related link found","complete":false,"open":[1,2,3],"moves":[1,2,3,4,5],"without":[0,"No related link found","Can't tell"],"mark":false,"checks":["Can't tell from the records checked","Can't tell from the records checked","True","True","True","True","True","Can't tell from the records checked","Can't tell from the records checked","Can't tell from the records checked","True","True"],"counted":[],"gaps":[["maker",null],["askrigor",["first","second"]],["askrigor",["interests"]],["maker",["voting"]],["askrigor",["voting"]],["maker",["funding"]],["askrigor",["currency"]],["askrigor",["funding"]]],"gapOwners":[[1,"askrigor"],[2,"askrigor"],[8,"askrigor"],[9,"both"],[10,"both"]]},
  {"slug":"bmj-2025-radicular-epidural-injection","step":3,"result":"step","complete":false,"open":[1,2],"moves":[1,2,4,5],"without":[0,"Link found, not placed","Can't tell"],"mark":false,"checks":["Not true","Can't tell from the records checked","True","True","True","True","True","Can't tell from the records checked","Can't tell from the records checked","Can't tell from the records checked","True","Can't tell from the records checked"],"counted":[9,12,14,17],"gaps":[["maker",["interests"]],["askrigor",["first","second"]],["maker",["funding"]],["askrigor",["interests"]],["askrigor",["voting"]],["askrigor",["currency"]]],"gapOwners":[[2,"askrigor"],[8,"both"],[9,"askrigor"],[10,"maker"],[12,"askrigor"]]},
  {"slug":"esge-2025-colonoscopy-polyp-detection","step":2,"result":"step","complete":false,"open":[1],"moves":[1,3,5],"without":[0,"Link found, not placed","Can't tell"],"mark":false,"checks":["Not true","Can't tell from the records checked","True","True","True","True","Not true","True","Can't tell from the records checked","Can't tell from the records checked","Can't tell from the records checked","Can't tell from the records checked"],"counted":[2,6,14],"gaps":[["maker",["interests","funding"]],["askrigor",["first","second"]],["askrigor",["interests"]],["maker",["voting"]],["maker",["currency"]],["askrigor",["voting"]],["askrigor",["currency"]],["askrigor",["review"]],["askrigor",["funding"]]],"gapOwners":[[2,"askrigor"],[9,"both"],[10,"both"],[11,"askrigor"],[12,"both"]]},
  {"slug":"nice-falls-risk-prediction-2025","step":2,"result":"step","complete":false,"open":[1],"moves":[1,3,4],"without":[2,"step","Can't tell"],"mark":false,"checks":["Can't tell from the records checked","Not true","True","True","True","True","Can't tell from the records checked","True","Can't tell from the records checked","Not true","True","True"],"counted":[11],"gaps":[["maker",["first"]],["askrigor",["first","second"]],["askrigor",null],["askrigor",["values"]],["askrigor",null],["maker",["voting"]]],"gapOwners":[[1,"both"],[7,"askrigor"],[9,"maker"]]},
  {"slug":"nice-pneumonia-early-discharge-2025","step":2,"result":"step","complete":false,"open":[1],"moves":[1,3,4],"without":[2,"step","Yes"],"mark":false,"checks":["Not true","Not true","True","True","True","True","True","True","Can't tell from the records checked","Not true","True","True"],"counted":[19],"gaps":[["maker",null],["askrigor",["first","second"]],["maker",["voting"]],["askrigor",["currency"]],["askrigor",["voting"]]],"gapOwners":[[9,"both"]]},
  {"slug":"uspstf-intimate-partner-violence-screening-2025","step":0,"result":"Link found, not placed","complete":false,"open":[1,2,3],"moves":[1,2,3,4,5],"without":[0,"Link found, not placed","Can't tell"],"mark":false,"checks":["Can't tell from the records checked","Can't tell from the records checked","True","True","True","True","Can't tell from the records checked","True","Can't tell from the records checked","Not true","True","True"],"counted":[],"gaps":[["maker",["voting"]],["askrigor",["first","second","interests"]],["maker",["first","interests"]],["askrigor",["voting"]],["maker",["currency"]],["askrigor",["values"]]],"gapOwners":[[1,"both"],[2,"askrigor"],[7,"askrigor"],[9,"both"]]},
  {"slug":"uspstf-osteoporosis-age-65-2025","step":3,"result":"step","complete":false,"open":[1,2],"moves":[1,2,4,5],"without":[0,"Link found, not placed","Can't tell"],"mark":false,"checks":["Can't tell from the records checked","Can't tell from the records checked","True","True","Can't tell from the records checked","True","Can't tell from the records checked","True","Can't tell from the records checked","Not true","True","True"],"counted":[3],"gaps":[["maker",["first","voting"]],["askrigor",["first","second","interests"]],["maker",["interests"]],["askrigor",["voting"]],["maker",["currency"]],["no public register",["first"]],["askrigor",["first"]],["askrigor",["values"]],["askrigor",["outcomes"]]],"gapOwners":[[1,"bothWithRegister"],[2,"askrigor"],[5,"askrigor"],[7,"askrigor"],[9,"both"]]},
  {"slug":"who-meningitis-gram-stain-2025","step":3,"result":"step","complete":false,"open":[1,2],"moves":[1,2,4,5],"without":[0,"Link found, not placed","Can't tell"],"mark":false,"checks":["Can't tell from the records checked","Can't tell from the records checked","Can't tell from the records checked","True","Can't tell from the records checked","True","Can't tell from the records checked","True","Can't tell from the records checked","Can't tell from the records checked","True","True"],"counted":[23],"gaps":[["maker",["first"]],["askrigor",["first","second"]],["no public register",null],["maker",["interests"]],["askrigor",["funding"]],["askrigor",["review"]],["maker",["scope"]],["askrigor",["voting"]],["askrigor",["outcomes"]],["askrigor",["values"]]],"gapOwners":[[1,"both"],[2,"askrigor"],[3,"maker"],[5,"askrigor"],[7,"askrigor"],[9,"askrigor"],[10,"askrigor"]]},
  {"slug":"who-sickle-cell-transfusion-2025","step":2,"result":"step","complete":false,"open":[1],"moves":[1,3,4],"without":[2,"step","Can't tell"],"mark":false,"checks":["Can't tell from the records checked","Not true","True","True","True","Not true","Can't tell from the records checked","True","Can't tell from the records checked","Not true","True","True"],"counted":[11],"gaps":[["maker",null],["askrigor",["first","second"]],["no public register",null],["maker",["first","interests"]],["maker",["voting"]],["askrigor",["values"]]],"gapOwners":[[1,"both"],[7,"askrigor"],[9,"maker"]]},
];
// Freeze the words displayed at the end of every "can't tell" reason, including
// the additional register-coverage sentence where it applies. A structural gap
// association alone does not establish that the rendered owner is correct.
const frozenGapOwnerSentences = {
  maker: "The gap is in the maker’s published records.",
  askrigor: "The gap is in AskRigor’s checking.",
  both: "There are gaps in the maker’s published records and in AskRigor’s checking.",
  bothWithRegister: "There are gaps in the maker’s published records and in AskRigor’s checking. The US payment register does not cover some of the members; see the separate register-coverage gap below.",
} as const;
it("preserves approved process judgments, frozen results, open moves, gap owners and counted member indexes",()=>{
  expect(readGuidelines().map(e=>{
    const d=derive(e,e.checked),v=guidelineView(e,e.checked);
    return {slug:e.slug,step:d.step,result:d.result,complete:d.recordsComplete,open:d.openSteps,moves:readerMeaning(e,v).moves.map(m=>m.step),without:[d.withoutStep,d.withoutResult,d.withoutIndustry],mark:d.mark,checks:v.checks.map(c=>c.outcome),counted:stepLinks(e,d.step).counted.map(m=>e.people.indexOf(m.p)),gaps:e.recordGaps?.map(g=>[g.group,g.checks??null]),
      gapOwners:v.checks.flatMap((c,i)=>c.outcome==="Can't tell from the records checked"
        ? [[i+1,Object.entries(frozenGapOwnerSentences).find(([,sentence])=>c.text.endsWith(sentence))?.[0]??null]]
        : [])};
  })).toEqual(postJudgmentResults);
});

import { readerMemberCounts } from "../apps/research-mcp/src/atlas/guidelines/reader-first.js";
it("review 1: each named member scope counts distinct outcomes, with identical summary on the list",()=>{
  for(const e of readGuidelines()){
    const v=guidelineView(e,e.checked), c=readerMemberCounts(e,v.step);
    const direct=e.people.filter(p=>p.ties.some(t=>linkOutcome(e,p,t,v.step).level==="direct"));
    const decision=e.people.filter(countedInDecision);
    expect(c.direct.listed.members).toEqual(direct);
    expect(c.direct.listed.denominator).toBe(e.people.length);
    expect(c.direct.decision.members).toEqual(decision.filter(p=>direct.includes(p)));
    expect(c.direct.decision.denominator).toBe(decision.length);
    expect(c.direct.discussion.members).toEqual(direct.filter(p=>p.leftDiscussion==="no"));
    const summary=readerSummary(e,v)[0]!.text;
    expect(readerListRow(e,v).summary[0]!.text).toBe(summary);
    if(v.step===1||v.step===2){
      expect(summary).toContain(direct.length+" of "+e.people.length);
      if(stepLinks(e,v.step).majority&&e.votingCount===undefined)expect(summary).toContain(c.direct.decision.numerator+" of "+decision.length+(e.slug.startsWith("ash-aml")?" people counted for the decision":" listed members counted for the decision"));
    }
  }
  const aml=readGuidelines().find(e=>e.slug.startsWith("ash-aml"))!;
  expect(readerSummary(aml,guidelineView(aml,aml.checked))[0]!.text).toContain("13 of 21 people (20 listed panel members and the methodology co-chair)");
});

it("review 2: dates of records and decisions are distinguished, without changing a link level",()=>{
  for(const e of readGuidelines())for(const p of e.people)for(const t of p.ties){
    if(t.missingDate==="decision date")expect(linkOutcome(e,p,t,derive(e,e.checked).step).sentence).toBe("Not placed: the day of the decision is not published, so AskRigor cannot tell whether this record came before or after it.");
  }
  const aml=readGuidelines().find(e=>e.slug.startsWith("ash-aml"))!;
  expect(aml.people[6]!.ties.slice(13,16).map(t=>t.missingDate)).toEqual(["link date","link date","link date"]);
  expect(aml.people[17]!.ties[7]!.missingDate).toBe("decision date");
});

import { readerPayerKey, readerPayerName, readerRowCompanies } from "../apps/research-mcp/src/atlas/guidelines/reader-first.js";
it("review 3: companies have named categories and canonical display names across all rows",()=>{
  expect(readerPayerKey("ABBVIE INC.")).toBe(readerPayerKey("AbbVie"));
  expect(readerPayerKey("Daiichi-Sankyo")).toBe(readerPayerKey("Daiichi Sankyo"));
  for(const e of readGuidelines()){
    const table=readerTable(e,derive(e,e.checked).step);
    const displayed=new Map<string,string>();
    for(const row of table){
      expect(row.companyText).not.toMatch(/\b\d+ others?\b|others unspecified|1 more related companies/u);
      const companies=readerRowCompanies(e,row.rows);
      expect(row.relatedCompanies).toEqual(companies.related);
      for(const name of companies.related.slice(0,5))expect(row.companyText).toContain(name);
      for(const name of [...companies.related,...companies.unrelated,...companies.unknown,...companies.nonCompany]){
        const key=readerPayerKey(name);
        if(displayed.has(key))expect(name).toBe(displayed.get(key));
        displayed.set(key,name);
      }
    }
    for(const group of e.readerPayerNames??[])for(const alias of group.aliases)expect(readerPayerName(e,alias)).toBe(group.name);
    if(e.slug==="ash-aml-treatment-duration-2026")expect(table.find(r=>r.rows.some(({p,t})=>p===e.people[19]&&t===p.ties[1]))?.companyText).toContain("Johnson & Johnson");
    if(e.slug==="uspstf-osteoporosis-age-65-2025"){
      expect(table.find(r=>r.letter==="C")?.companyText).toBe("2 companies, unrelated products");
      expect(table.find(r=>r.letter==="A")?.companyText).toBe("2 non-company organizations");
    }
  }
});

it("review 4: no-link register coverage counts exactly the no-link group",()=>{
  for(const e of readGuidelines()){
    const tally=readerTally(e), row=tally.lines.find(l=>l.text.startsWith("Of these "));
    const expected=e.people.some(p=>p.registerSearch)&&tally.none.length>0;
    expect(!!row).toBe(expected);
    if(!row)continue;
    const n=(status:string)=>tally.none.filter(p=>p.registerSearch?.status===status).length;
    expect(row.text).toContain("Of these "+tally.none.length+" members");
    expect(row.text).toContain("searched for "+n("searched")+"; "+n("not covered")+" not covered; "+n("not searched")+" not searched");
  }
});

import { readerLinkDefinitions } from "../apps/research-mcp/src/atlas/guidelines/reader-first.js";
it("review 5: outcome copy consists of plain clauses and definitions precede each nonempty table",()=>{
  for(const e of readGuidelines()){
    const table=readerTable(e,derive(e,e.checked).step);
    for(const row of table){
      expect(row.outcome.sentence).not.toMatch(/in-period related role|outside-record overlap unknown|reporting-year overlap unknown|the overlap rule|sets a stronger step|not a leader or counted/u);
      expect(row.outcome.sentence).toMatch(/\.$/u);
      if(row.outcome.selected)expect(row.outcome.sentence).toContain("it sets the step");
    }
    if(table.length){
      const page=renderMarkdown(e);
      for(const definition of readerLinkDefinitions){
        expect(page.indexOf(definition)).toBeGreaterThanOrEqual(0);
        expect(page.indexOf(definition)).toBeLessThan(page.indexOf("guideline-link-table"));
      }
    }
  }
});

import { readerFormsRead } from "../apps/research-mcp/src/atlas/guidelines/reader-first.js";
it("review 6: every gap is one bullet under its recorded owner, and list rows count those gaps",()=>{
  for(const e of readGuidelines()){
    const gaps=e.recordGaps??[], groups=readerShortGaps(e), v=guidelineView(e,e.checked), row=readerListRow(e,v);
    expect(row.forms).toBe(readerFormsRead(e).text);
    for(const [owner,label] of [["maker","in the maker’s published records"],["askrigor","in records AskRigor could not check"],["no public register","because the public payment register does not cover some members"]] as const){
      const selected=gaps.filter(g=>g.group===owner);
      if(selected.length)expect(row.gaps).toContain(selected.length+" "+(selected.length===1?"gap":"gaps")+" "+label);
      else expect(row.gaps).not.toContain(label);
      if(!selected.length)continue;
      const group=groups.find(g=>g.group===owner)!;
      expect(group.heading).toMatch(/:$/u);
      expect(group.lines.map(l=>l.text)).toEqual(selected.map(g=>g.short));
      expect(group.lines.every(l=>!/^(?:missing|unestablished|unobtained|unread|no date)\b/iu.test(l.text))).toBe(true);
    }
    const gapSection=renderMarkdown(e).split("## What could not be checked")[1]!.split("## What would change the result")[0]!;
    expect((gapSection.replace(/<details\b[^>]*>[\s\S]*?<\/details>/gu,"").match(/<li>/gu)??[]).length).toBe(gaps.length);
    if(gaps.length)expect(row.gaps).not.toMatch(/Maker:|AskRigor:|Register:/u);
  }
});

import { readerAssumptionNames, READER_LIST_ASSUMPTIONS } from "../apps/research-mcp/src/atlas/guidelines/reader-first.js";
import { countedByDate, countedByVagueness } from "../apps/research-mcp/src/atlas/guidelines/derive.js";
it("round 4 item 17: list scale states all three assumptions used by step-setting links",()=>{
  const entries=readGuidelines(), page=renderPreviews(entries).get("README.md")!;
  expect(READER_LIST_ASSUMPTIONS).toHaveLength(3);
  expect(page).toContain("No step: no panel member could be identified");
  for(const rule of READER_LIST_ASSUMPTIONS)expect(page).toContain(rule);
  for(const e of entries){
    const v=guidelineView(e,e.checked), row=readerListRow(e,v),setting=stepLinks(e,v.step);
    const selected=setting.counted.flatMap(m=>m.ties);
    const known=(p:typeof e.people[number])=>p.decided==="yes"&&p.leftDecision==="no";
    const possible=setting.counted.some(({p})=>v.step===1?setting.majority&&countedInDecision(p)&&!known(p):
      (v.step===2||v.step===3)&&(countedInDecision(p)||p.leftDecision==="yes"&&p.leftDiscussion!=="yes")&&p.leftDiscussion!=="no"&&!known(p));
    const names=readerAssumptionNames(e,v);
    expect(names).toEqual([...(selected.some(t=>countedByDate(t))?["undated declarations"]:[]),...(selected.some(t=>countedByVagueness(t))?["uncertain company relevance"]:[]),...(possible?["possible participation"]:[])]);
    expect(row.summary[0]!.text.includes("Assumed:")).toBe(names.length>0);
    for(const name of names)expect(row.summary[0]!.text).toContain(({"undated declarations":"undated declarations count","uncertain company relevance":"possibly related company","possible participation":"members could participate"} as Record<string,string>)[name]!);
  }
});

import { readerWords, READER_LIST_LINK_TERM } from "../apps/research-mcp/src/atlas/guidelines/reader-first.js";
it("review 8: distinguish forms from source documents, explain abbreviations once and enumerate every fixed step-one blocker",()=>{
  for(const e of readGuidelines()){
    const v=guidelineView(e,e.checked), visible=visibleText(renderMarkdown(e));
    if(e.people.every(p=>p.declarationRead!=="yes"))expect(visible).not.toContain("One document may contain several forms.");
    expect(visible).toContain("The 12 checks do not determine the step");
    expect(visible).not.toContain("The 12 checks do not determine that step");
    for(const [term,meaning] of Object.entries(e.readerTerms??{})){
      const words=readerWords(e);words(meaning);
      expect(words(term)).toBe(term);
    }
    if(v.step===1){
      const lines=readerMeaning(e,v).steps.filter(l=>l.text.includes("is ruled out"));
      if(stepLinks(e,v.step).leaders.length&&stepLinks(e,v.step).majority){
        for(const line of lines)expect(line.text).toMatch(/leader’s direct link.*direct-link majority/u);
      }
    }
  }
  expect(renderPreviews(readGuidelines()).get("README.md")!).toContain("Direct links can be");
});

it("closed-fold reader follow-up: assumed timing is not reported as known, and possible participation is not reported as actual",()=>{
  for(const e of readGuidelines()){
    const v=guidelineView(e,e.checked), m=readerMeaning(e,v), page=visibleText(renderMarkdown(e));
    expect(m.why.text).not.toContain("assumed to have taken part");
    for(const row of readerTable(e,v.step)){
      if(row.outcome.reason==="dateLink")expect(row.outcome.sentence).toContain("the reported date leaves the link date");
      if(row.outcome.reason==="roleRelated"&&row.outcome.assumedDate){
        expect(row.outcome.sentence).not.toContain("falls within reporting years");
        expect(row.outcome.sentence).toContain("AskRigor counts this undated link within reporting years");
      }
      if(row.rows.every(({t})=>t.kind!=="personal"&&t.kind!=="employer"))
        expect(row.companyText).not.toMatch(/non-company payer|\bpayers?, product unknown/u);
    }
    if(m.rules.some(l=>l.text.includes("treats undated declarations"))&&readerTable(e,v.step).some(r=>r.outcome.reason.startsWith("date")&&!r.outcome.assumedDate))
      expect(page).toContain("Dated links need evidence of overlap.");
    if(v.step===v.withoutStep&&v.result===v.withoutResult&&v.stepCounted.length&&v.withoutStepBasis.length)
      expect(m.basis?.text).toContain("suffice without link assumptions");
  }
});

it("round 4 item 1: distinguish documented withdrawal from other nonparticipation across entries",()=>{
  for(const e of readGuidelines()){
    const step=derive(e,e.checked).step,setting=stepLinks(e,step);
    for(const p of e.people)for(const t of p.ties){
      const o=linkOutcome(e,p,t,step,setting);
      if(o.code.includes(":withdrew-both:")){
        expect([p.leftDiscussion,p.leftDecision]).toEqual(["yes","yes"]);
        expect(o.sentence).toContain("stayed out of both discussion and decision");
      }
      if(o.code.includes(":participation-unestablished:"))expect([p.leftDiscussion,p.leftDecision]).not.toEqual(["yes","yes"]);
      expect(o.sentence).not.toContain("Participation is absent or unestablished");
    }
  }
});

it("round 4 item 2: study-outcome sentence does not assert a stronger role than the record",()=>{
  for(const e of readGuidelines()){
    const step=derive(e,e.checked).step, setting=stepLinks(e,step);
    for(const p of e.people)for(const t of p.ties.filter(t=>t.kind==="study"&&t.inField==="yes"&&!t.afterDecision)){
      const o=linkOutcome(e,p,t,step,setting);
      expect(o.sentence).toContain("the member had a recorded research role in a study used as evidence");
      expect(o.sentence).not.toMatch(/runs or funds/u);
      expect(t.readerDescription??t.purpose).toBeTruthy();
    }
  }
});
it("round 4 item 3: absent reporting years leave dated ambiguous roles unplaced",()=>{
  const e=readGuidelines().find(e=>e.slug==="bmj-2025-radicular-epidural-injection")!;
  for(const i of [13,15]){
    const p=e.people[i]!,t=p.ties[0]!;
    expect(t.inPeriod).toBe("unknown");
    expect(t.missingDate).toBe("reporting years");
    expect(linkOutcome(e,p,t,derive(e,e.checked).step).reason).toBe("dateReporting");
  }
});

it("round 4 item 4: health-company payment with unknown product relation remains a qualifying first-check link",()=>{
  for(const e of readGuidelines()){
    const step=derive(e,e.checked).step,setting=stepLinks(e,step);
    for(const p of e.people)for(const t of p.ties){
      const o=linkOutcome(e,p,t,step,setting);
      if(o.reason==="productUnknown"){
        expect(o.money).toBe("yes");
        expect(o.level).toBe("unknown");
        expect(o.sentence).toContain("health-company payment is direct or indirect");
        expect(o.sentence).not.toContain("Not placed");
      }
    }
  }
});

it("round 4 item 5: both reader scales and link-table use the same complete definitions",()=>{
  const entries=readGuidelines(),list=renderPreviews(entries).get("README.md")!;
  for(const d of readerLinkDefinitions)expect(list).toContain(d);
  expect(readerLinkDefinitions[0]).toContain("related business and a personal stake are not ruled out");
  for(const e of entries)if(readerTable(e,derive(e,e.checked).step).length){
    const page=visibleText(renderMarkdown(e));
    for(const d of readerLinkDefinitions)expect(page).toContain(d);
  }
});

it("round 4 item 6: incomplete names do not imply unknown panel size",()=>{
  for(const e of readGuidelines()){
    const v=guidelineView(e,e.checked), page=visibleText(renderMarkdown(e));
    expect(page).not.toContain("full panel size unknown");
    expect(page).not.toMatch(/\b1 (?:listed|identified) members\b/u);
    if(!e.coverage.roster.complete){
      expect(page).toContain(e.coverage.roster.reason);
      expect(readerSummary(e,v)[0]!.text).toContain("identified by name");
    }
    if(!readerTable(e,v.step).length)expect(page).toContain("AskRigor found no direct or indirect link in the records checked");
  }
});

it("round 4 item 7: the form-access distinction comes from stored facts",()=>{
  for(const e of readGuidelines()){
    const forms=readerFormsRead(e).text;
    if(e.people.some(p=>p.declarationRead==="no")){
      expect(e.unreadForms).toBeTruthy();
      expect(forms).toContain(e.unreadForms==="not obtained"?"obtained no":"obtained but did not read");
    }
    if(e.people.some(p=>p.declarationRead==="none published"))expect(forms).toContain(e.declarationRecordKind==="published list"?"no declaration in the list":"no individual form published");
    expect(forms).not.toContain("read none");
  }
});

it("round 4 item 8: short counts explicitly include the remainder of the recorded-link tally",()=>{
  for(const e of readGuidelines()){
    const v=guidelineView(e,e.checked),setting=stepLinks(e,v.step), counts=readerMemberCounts(e,v.step,setting);
    const shown=setting.payers.length&&v.step===1?[]:setting.counted.length?
      counts[v.step===1||v.step===2?"direct":v.step===3?"indirect":"qualifying"].listed.members:
      v.result==="Link found, not placed"?counts.recorded.listed.members:[];
    const tally=readerTally(e);
    const other=[...tally.declared,...tally.outside].filter(p=>!shown.includes(p)).length;
    const text=readerSummary(e,v)[0]!.text;
    if(other)expect(text).toContain(other+" other member");
    else expect(text).not.toContain("other members have recorded links");
  }
});
it("round 4 item 9: makers’ declarations and outside registers have distinct provenance and labels",()=>{
  for(const e of readGuidelines())for(const p of e.people)for(const t of p.ties){
    const primary=e.sources[t.refs[0]!]!;
    if(t.provenance==="register")expect(primary.memberRecord).toBe("outside");
    if(primary.memberRecord==="maker"&&new URL(primary.url).hostname==="www.nice.org.uk"){
      expect(t.provenance).toBe("guideline declaration");
      expect(basisLabel(e,p,t)).toBe("NICE interests register");
    }
  }
});

it("round 4 item 10: drafting exclusion appears beside actual participation, without changing eligibility",()=>{
  for(const e of readGuidelines())for(const p of e.people.filter(p=>p.draftingExclusion)){
    expect(p.leftDecision).toBe("unknown");
    expect(p.leftDiscussion).toBe("unknown");
    const v=guidelineView(e,e.checked), text=visibleText(renderMarkdown(e));
    expect(text).toContain(p.draftingExclusion!.text);
    expect(countedInDecision(p)).toBe(true);
  }
});

it("round 4 item 11: a payer explicitly not a health company is not an unrelated health-product company",()=>{
  for(const e of readGuidelines()){
    const step=derive(e,e.checked).step;
    for(const row of readerTable(e,step)){
      for(const {p,t} of row.rows.filter(({t})=>t.industryPayer==="no")){
        const c=readerRowCompanies(e,[{p,t}]);
        expect(c.unrelated).toHaveLength(0);
      }
    }
  }
  const e=readGuidelines().find(e=>e.slug==="ash-covid-critical-anticoagulation-2025")!;
  const p=e.people[2]!,t=p.ties[25]!;
  expect(readerRowCompanies(e,[{p,t}]).nonHealth).toContain("Synergy CRO");
});
it("round 4 item 12: maker evidence limitations are not labeled as AskRigor access limitations",()=>{
  const e=readGuidelines().find(e=>e.slug==="nice-falls-risk-prediction-2025")!;
  expect(e.checks.outcomes.status).toBe("Documented");
  expect(e.checks.outcomes.reason).toContain("wrongly classifying");
  expect(e.recordGaps!.some(g=>g.checks?.includes("outcomes"))).toBe(false);
  const scd=readGuidelines().find(e=>e.slug==="who-sickle-cell-transfusion-2025")!;
  expect(scd.recordGaps!.find(g=>g.checks?.includes("interests"))).toMatchObject({group:"maker",short:"payer identities and dates on two fee links"});
  for(const e of readGuidelines()){
    const groups=readerShortGaps(e);
    for(const gap of e.recordGaps??[])expect(groups.find(g=>g.group===gap.group)?.lines.some(l=>l.text===gap.short)).toBe(true);
  }
});
it("round 4 item 13: each disputed gap fact is stored once with all relevant checks",()=>{
  const entries=readGuidelines();
  const meningitis=entries.find(e=>e.slug==="who-meningitis-gram-stain-2025")!;
  const search=meningitis.recordGaps!.filter(g=>g.short?.includes("search end date"));
  expect(search).toHaveLength(0);
  expect(meningitis.checks.search.status).toBe("Documented");
  expect(meningitis.checks.currency.status).toBe("Documented");
  expect(meningitis.recordGaps!.some(g=>g.checks?.some(k=>k==="search"||k==="currency"))).toBe(false);
  const ipv=entries.find(e=>e.slug==="uspstf-intimate-partner-violence-screening-2025")!;
  expect(ipv.recordGaps!.filter(g=>g.short?.includes("every form date"))).toHaveLength(1);
  const sickle=entries.find(e=>e.slug==="who-sickle-cell-transfusion-2025")!;
  const omitted=sickle.people.flatMap(p=>p.ties).filter(t=>t.payer==="Payer not named in this summary");
  expect(omitted).toHaveLength(2);
  const gap=sickle.recordGaps!.find(g=>g.checks?.includes("interests"))!;
  expect(gap.refs.sort()).toEqual(omitted.flatMap(t=>t.refs).sort());
  expect(gap.short).toContain("two fee links");
});

it("round 4 item 14: company names and unnamed payers come exclusively from explicit link fields",()=>{
  for(const e of readGuidelines())for(const p of e.people)for(const t of p.ties){
    expect(t.readerPayers).toBeDefined();
    const before=readerRowCompanies(e,[{p,t}]);
    const after=readerRowCompanies(e,[{p,t:{...t,payer:"Unrelated placeholder not named among others"}}]);
    expect(after).toEqual(before);
    const names=[...before.related,...before.unrelated,...before.unknown,...before.nonCompany,...before.nonHealth].map(readerPayerKey);
    expect(new Set(names)).toEqual(new Set(t.readerPayers!.names.map(n=>readerPayerKey(readerPayerName(e,n)))));
    expect(before.unnamed).toBe(t.readerPayers!.moreUnnamed&&!t.readerPayers!.names.length?1:0);
    expect(before.additional).toBe(t.readerPayers!.moreUnnamed&&!!t.readerPayers!.names.length);
  }
});

import { guidelineSchema } from "../apps/research-mcp/src/atlas/guidelines/entry.js";
it("round 4 item 14: schema rejects missing or malformed payer judgments in reader entries",()=>{
  const e=readGuidelines().find(e=>e.people.some(p=>p.ties.length))!;
  for(const invalid of [undefined,{names:["one","one"],moreUnnamed:false},{names:["one"],moreUnnamed:"unknown"}]){
    const copy=structuredClone(e);
    const p=copy.people.find(p=>p.ties.length)!;
    (p.ties[0] as {readerPayers:unknown}).readerPayers=invalid;
    expect(guidelineSchema.safeParse(copy).success).toBe(false);
  }
});

it("round 4 item 15: maker self-descriptions are attributed, not endorsed",()=>{
  for(const e of readGuidelines()){
    const page=renderMarkdown(e);
    expect(page).toContain(e.issuer+" describes itself as");
    expect(e.readerContext?.maker.refs.length).toBeGreaterThan(0);
  }
});

it("round 4 item 16: the scope reason stands without its folded quotation",()=>{
  for(const e of readGuidelines())expect(e.checks.scope.reason).not.toMatch(/in the quotation|\[\.\.\.\]|\[…\]/u);
  const e=readGuidelines().find(e=>e.slug==="bmj-2025-radicular-epidural-injection")!;
  expect(e.checks.scope.reason).toContain("local anaesthetic, steroid or combined epidural injections");
  expect(e.checks.scope.reason).toContain("adults with chronic radicular spine pain");
  expect(e.checks.scope.reason).toContain("compared with usual care or sham procedures");
});


it("fresh reader: possible indirect-only move rows are not assumed to record payments",()=>{
 for(const e of readGuidelines()){
  const v=guidelineView(e,e.checked);
  for(const m of readerMoves(e,v)){
   if(m.text.includes("Clarifying ")){expect(m.text).toContain("these links could count as indirect, not direct");expect(m.text).not.toContain("those payments");}
  }
 }
});

it("fresh reader: specific source-bound wording and comparison mark are consistent with recorded facts",()=>{
  const entries=readGuidelines();
  const epi=entries.find(e=>e.slug.includes("radicular-epidural"))!;
  expect(epi.unreadForms).toBeUndefined();
  expect(epi.declarationRecordKind).toBe("published list");
  expect(epi.people.filter(p=>p.declarationRead==="yes")).toHaveLength(21);
  expect(epi.people.map((p,i)=>p.declarationRead==="none published"?i:-1).filter(i=>i>=0)).toEqual([7]);
  expect(epi.people[14]!.ties.find(t=>t.kind==="ownership")).toMatchObject({inField:"no",inPeriod:"unknown",ownership:{relationship:"different",personalStake:"yes"}});
  expect(epi.people[8]!.ties.some(t=>t.kind==="study")).toBe(false);
  expect(epi.people[9]!.ties.some(t=>t.kind==="study")).toBe(false);
  expect(epi.coverage.study.reason).toContain("saved declaration lists trial coauthorship");
  expect(epi.sources["self-trial"]!.depth).toBe("extract");
  const pneumonia=entries.find(e=>e.slug.includes("pneumonia"))!;
  expect(pneumonia.readerContext!.advice.text).toContain("community-acquired pneumonia");
  expect(pneumonia.sources["rationale"]!.page).toContain("Community-acquired pneumonia");
  const all=renderPreviews(entries).get("README.md")!;
  expect(all).not.toContain("Mark changes");
  expect(all).toContain("Step changes");
  expect(renderPreviews(entries,[]).get("README.md")!).not.toContain("What would change under different rules?");
  expect(all).not.toMatch(/<li>[^<]+: <\/li>/u);
});

import { firstResult, firstListFact, firstCompleteness } from "../apps/research-mcp/src/atlas/guidelines/reader-rebuild.js";

import { escapeHtml } from "../apps/research-mcp/src/atlas/pages.js";

it("correction gate 1: the check gives its gap owner without repeating any recorded gap", () => {
  for (const e of readGuidelines()) {
    const v = guidelineView(e, e.checked);
    for (const c of v.checks) {
      for (const g of e.recordGaps ?? []) {
        expect(c.text, e.slug + ": " + c.statement).not.toContain(g.text);
        if (g.short) expect(c.text, e.slug + ": " + c.statement).not.toContain(g.short);
      }
    }
  }
});

import { money, dateAssumptionApplies } from "../apps/research-mcp/src/atlas/guidelines/derive.js";
it("correction gate 3: unrelated first-check examples explain its broader scope without attributing an undeclared judgment", () => {
  let unrelated = 0, explicitlyDeclared = 0;
  for (const e of readGuidelines()) {
    const candidates = e.people.flatMap(p => p.ties.filter(t => money(t) === "yes"));
    const example = candidates.find(t => t.kind === "personal" && !dateAssumptionApplies(t))
      ?? candidates.find(t => !dateAssumptionApplies(t)) ?? candidates[0];
    const c = guidelineView(e,e.checked).checks[0]!;
    expect(c.text.includes("this check counts any health company.") || c.text.includes("This check counts any health company.")).toBe(example?.inField === "no");
    expect(c.text.includes("The member declared it unrelated to this advice;")).toBe(example?.inField === "no" && example.declaredUnrelated === true);
    if (example?.inField === "no") {
      unrelated++;
      expect(c.outcome).toBe("Not true");
      if (example.declaredUnrelated) explicitlyDeclared++;
    }
  }
  expect(unrelated).toBeGreaterThan(1);
  expect(explicitlyDeclared).toBeGreaterThan(0);
});

it("correction gate 5: the BMJ series' possessive and affiliation locator render correctly", () => {
  const entries = readGuidelines().filter(e => e.issuer === "BMJ Rapid Recommendations");
  expect(entries).toHaveLength(2);
  for (const e of entries) {
    const page = renderMarkdown(e);
    expect(page).not.toContain("BMJ Rapid Recommendations’s");
    expect(page).toContain("BMJ Rapid Recommendations’ published records");
  }
  const ref = entries.find(e => e.slug.includes("epidural"))!.sources["process-round24-last-funding-affiliation"]!;
  expect(ref.url).toMatch(/#page=7$/u);
  expect(ref.page).toContain("PDF p. 7");
});

it("reopened correction gate 4: Europe PMC supports the search check and only its gap is closed", () => {
  const e = readGuidelines().find(e => e.slug === "bmj-2025-radicular-epidural-injection")!;
  const check = guidelineView(e,e.checked).checks[3]!;
  expect(check.outcome).toBe("True");
  expect(check.text).toContain("24 January 2023");
  expect(check.text).toContain("Pairs of reviewers independently selected eligible studies");
  expect(check.text).not.toContain("verification page");
  expect(e.recordGaps!.some(g => g.checks?.includes("search"))).toBe(false);
  const refs = e.checks.search.refs.map(ref => e.sources[ref]!);
  expect(refs.filter(r => r.url === "https://europepmc.org/article/MED/39971346")).toHaveLength(3);
  expect(refs.some(r => r.url.includes("archive-ouverte"))).toBe(false);
});
