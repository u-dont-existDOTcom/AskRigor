import { firstListParticipation } from "../apps/research-mcp/src/atlas/guidelines/reader-rebuild.js";
import { participation } from "../apps/research-mcp/src/atlas/guidelines/view.js";
import { readerRowCompanies } from "../apps/research-mcp/src/atlas/guidelines/reader-first.js";
import { describe, expect, it } from "vitest";
import { readGuidelines } from "../apps/research-mcp/src/atlas/guidelines/catalog.js";
import { guidelineView } from "../apps/research-mcp/src/atlas/guidelines/view.js";
import { firstResult, firstCompleteness } from "../apps/research-mcp/src/atlas/guidelines/reader-rebuild.js";

describe("first-view rebuild: two distinct results",()=>{
  it("D: only incomplete named rosters with the two link results qualify those results by identified count",()=>{
    for (const e of readGuidelines()) {
      const v=guidelineView(e,e.checked), text=firstResult(e,v);
      const needs=!e.coverage.roster.complete&&(v.result==="Link found, not placed"||v.result==="No related link found");
      expect(text.includes("AskRigor could identify")).toBe(needs);
      if(needs)expect(text).toContain(e.people.length===1?"for the only panel member":"among the "+e.people.length+" panel members");
      if(v.step)expect(text).toContain("Step "+v.step+" of 5");
      else expect(text).toContain(v.result);
      expect(firstCompleteness(e,v).startsWith(v.recordsComplete?"Records complete":"Records incomplete")).toBe(true);
    }
  });
});

import { firstOpenSteps, distinctOpenConditions, openCondition, openStepGroups, missingMemberRecords } from "../apps/research-mcp/src/atlas/guidelines/reader-rebuild.js";
it("E: every worse step and activating condition is present, with shared missing records only once",()=>{
  for(const e of readGuidelines()) {
    const v=guidelineView(e,e.checked), lines=firstOpenSteps(e,v), grouped=openStepGroups(v);
    expect(v.openStepReasons.map(r=>r.step)).toEqual(v.openSteps);
    expect(lines.length>0).toBe(!v.recordsComplete&&v.step!==1);
    expect([...new Set(grouped.flatMap(g=>g.steps))].sort()).toEqual([...v.openSteps].sort());
    if(grouped.length)expect(lines.map(l=>l.text)).toEqual(grouped.map(g=>g.text));
    for(const reason of v.openStepReasons)for(const condition of distinctOpenConditions(reason.conditions)){
      const gap=openCondition(condition);
      const matches=grouped.filter(g=>g.steps.includes(reason.step)&&
        (gap.kind==="question"?g.text.includes(gap.question):
         gap.kind==="members"?g.text.includes(missingMemberRecords(gap.subject)+" could reveal"):
         g.text.startsWith("A recorded link for a member")&&g.text.includes("step "+reason.step+" possible")));
      expect(matches,e.slug+": "+condition).toHaveLength(1);
    }
    for(const condition of v.openStepReasons.flatMap(r=>distinctOpenConditions(r.conditions))){
      const gap=openCondition(condition);
      if(gap.kind==="members")expect(lines.filter(l=>l.text.includes(missingMemberRecords(gap.subject)+" could reveal"))).toHaveLength(1);
    }
  }
});
it("W242B: real result sentences distinguish documented, possible, and restricted participation",()=>{
  const expected:Record<string,string>={
    "ash-covid-critical-anticoagulation-2025":"A member with a direct link took part in the decision.",
    "esge-2025-colonoscopy-polyp-detection":"A member with a direct link took part in the discussion.",
    "nice-falls-risk-prediction-2025":"A member with a direct link was required to withdraw from the decision but may have joined the discussion.",
    "nice-pneumonia-early-discharge-2025":"A member with a direct link was excluded from drafting but may have taken part in discussion or decision.",
    "who-sickle-cell-transfusion-2025":"A member with a direct link withdrew from developing the advice but may have taken part in discussion or decision.",
    "bmj-2025-radicular-epidural-injection":"A member with an indirect link may have taken part in discussion or decision.",
    "uspstf-osteoporosis-age-65-2025":"A member with an indirect link may have taken part in discussion or decision.",
    "who-meningitis-gram-stain-2025":"A member with an indirect link may have taken part in discussion or decision.",
  };
  const entries=readGuidelines();
  for(const [slug,copy] of Object.entries(expected)){
    const e=entries.find(e=>e.slug===slug)!;
    expect(firstResult(e,guidelineView(e,e.checked))).toContain(copy);
  }
  const bmj=entries.find(e=>e.slug==="bmj-2025-colonoscopy-polyp-detection")!;
  expect(firstResult(bmj,guidelineView(bmj,bmj.checked))).toContain("for the only panel member");
  for(const slug of ["bmj-2025-colonoscopy-polyp-detection","uspstf-intimate-partner-violence-screening-2025"]){
    const e=entries.find(e=>e.slug===slug)!;
    const lines=firstOpenSteps(e,guidelineView(e,e.checked)).map(l=>l.text);
    const shared=lines.filter(t=>t.startsWith("Records for unidentified members")||t.startsWith("Unread declarations"));
    expect(shared).toHaveLength(1);
    for(const step of [1,2,3])expect(shared[0]).toMatch(new RegExp("\\bstep "+step+"\\b","u"));
  }
});
import { firstStepAssumptions, firstCheckAssumptions, DATE_MARK, OVERLAP_MARK } from "../apps/research-mcp/src/atlas/guidelines/reader-rebuild.js";
it("F: both marks and both without-link results follow the rules' actual counted sets, including unchanged results and step 1",()=>{
  for(const e of readGuidelines()){
    const v=guidelineView(e,e.checked);
    for(const [rows,lines,without] of [
      [v.stepCounted,firstStepAssumptions(v),v.withoutStep?"step "+v.withoutStep:v.withoutResult],
      [v.industryCounted,firstCheckAssumptions(v),v.withoutIndustry==="Yes"?"Not true":v.withoutIndustry==="No"?"True":"Can't tell from the records checked"],
    ] as const){
      const text=lines.map(l=>l.text).join(" ");
      expect(lines.length>0).toBe(rows.length>0);
      expect(text.includes(DATE_MARK)).toBe(rows.some(r=>r.undated));
      expect(text.includes(OVERLAP_MARK)).toBe(rows.some(r=>r.vague));
      if(rows.length)expect(text).toContain(without);
    }
  }
});
import { FIRST_SCALE, firstScaleKey } from "../apps/research-mcp/src/atlas/guidelines/reader-rebuild.js";
import { firstViewScale } from "../apps/research-mcp/src/atlas/guideline-pages.js";
it("G: one shared eight-line scale marks precisely the assigned result, and is unmarked on the list",()=>{
  expect(FIRST_SCALE).toHaveLength(8);
  expect(new Set(FIRST_SCALE.map(r=>r.key)).size).toBe(8);
  expect(firstViewScale().value).not.toContain('aria-current="true"');
  for(const e of readGuidelines()){
    const v=guidelineView(e,e.checked), block=firstViewScale(v).value;
    expect(block.match(/aria-current="true"/gu)).toHaveLength(1);
    expect(block).toContain('data-result="'+firstScaleKey(v)+'" aria-current="true"');
    expect(block.match(/data-result=/gu)).toHaveLength(8);
  }
});
import { firstEvidence, firstWho, possibleLinkSteps } from "../apps/research-mcp/src/atlas/guidelines/reader-rebuild.js";
import { stepLinks, tieLevel } from "../apps/research-mcp/src/atlas/guidelines/derive.js";
it("H: selected members/links and unresolved links are exactly those selected by rules, with each selected funder named",()=>{
  for(const e of readGuidelines()){
    const v=guidelineView(e,e.checked), evidence=firstEvidence(e,v), selected=stepLinks(e,v.step);
    expect(new Set(evidence.setting.map(r=>r.p))).toEqual(new Set(selected.counted.map(m=>m.p)));
    expect(new Set(evidence.setting.map(r=>r.t))).toEqual(new Set(selected.counted.flatMap(m=>m.ties)));
    if(v.result==="Link found, not placed")expect(evidence.unresolved).toHaveLength(v.unplaced.length);
    const text=firstWho(e,v).map(l=>l.text).join(" ");
    for(const payer of selected.payers)expect(text).toContain(payer.name);
    for(const r of evidence.unresolved)for(const step of possibleLinkSteps(e,v,r))expect(text.toLowerCase()).toContain("step "+step);
  }
});
import { readerLinkNotes } from "../apps/research-mcp/src/atlas/guidelines/reader-rebuild.js";
it("I: marks on links and the window/overlap notes are exactly the recorded assumptions",()=>{
  for(const e of readGuidelines()){
    const v=guidelineView(e,e.checked);
    for(const p of e.people)for(const t of p.ties){
      const counted=[...v.stepCounted,...v.industryCounted].filter(r=>r.person===p.name&&r.payer===t.payer&&r.purpose===t.purpose&&r.refs.some(id=>t.refs.includes(id)));
      const notes=readerLinkNotes(e,v,[{p,t}]), text=notes.map(l=>l.text).join(" ");
      expect(text.includes(DATE_MARK)).toBe(counted.some(r=>r.undated));
      expect(text.includes(OVERLAP_MARK)).toBe(counted.some(r=>r.vague));
      expect(text.includes("longer period than the reporting years")).toBe(counted.some(r=>r.undated)&&t.declarationTiming?.window==="wider");
      expect(text.includes("extends past the decision")).toBe(counted.some(r=>r.undated)&&t.declarationTiming?.window==="past decision");
      if(counted.some(r=>r.vague))expect(notes.flatMap(l=>l.refs)).toEqual(expect.arrayContaining(t.ownership!.publicRecord.refs));
    }
  }
});
import { firstReporting } from "../apps/research-mcp/src/atlas/guidelines/reader-rebuild.js";
it("J: each entry supplies its own reporting period and only the calculation rules relevant to its selected links",()=>{
  for(const e of readGuidelines()){
    const v=guidelineView(e,e.checked);
    const lines=firstReporting(e,v);
    expect(lines.at(-1)?.text).toBe("Reporting years: "+e.period);
    expect(lines.some(l=>l.text.includes("dates are not confirmed"))).toBe([...v.stepCounted,...v.industryCounted].some(r=>r.undated));
    const selected=stepLinks(e,v.step).counted;
    expect(lines.some(l=>l.text.includes("still counts toward the step")&&l.text.includes("not counted among those who decided"))).toBe(selected.some(({p})=>p.leftDecision==="yes"&&p.leftDiscussion!=="yes"));
  }
});
import { firstEarlier } from "../apps/research-mcp/src/atlas/guidelines/reader-rebuild.js";
import { isEarlierStance, decisionGroup } from "../apps/research-mcp/src/atlas/guidelines/derive.js";
it("K: earlier-position facts, source checks and missing checks are present, with leader/majority lead-in precisely when rules give one",()=>{
  for(const e of readGuidelines()){
    const v=guidelineView(e,e.checked), lines=firstEarlier(e,v);
    const earlier=e.people.filter(p=>p.ties.some(isEarlierStance));
    const g=decisionGroup(e,p=>earlier.includes(p));
    expect(lines[0]!.text.startsWith("Leader:")||lines[0]!.text.includes("members counted in the decision held earlier positions")).toBe(earlier.some(p=>p.chair)||(g.total>0&&g.minimum>g.total/2));
    expect(lines.some(l=>l.text.startsWith("Checked:"))).toBe(true);
    expect(lines.some(l=>l.text.startsWith("Not checked:"))).toBe(true);
    for(const l of v.earlierLines)expect(lines.some(r=>r.refs.join("|")===l.refs.join("|"))).toBe(true);
    if(!e.people.some(p=>p.chair))expect(lines.some(l=>l.text.includes("Leader not identified"))).toBe(true);
    if(e.issuerEarlierDirection)expect(lines.some(l=>l.text.includes("earlier recommendation, "+e.issuerEarlierDirection+" direction"))).toBe(true);
  }
});

import { readerFirstSections, readerListArticle, readerListIntro, guidelineSharedReviewText, readerSections, firstViewWordCount } from "../apps/research-mcp/src/atlas/guideline-pages.js";
import { firstListFact, participationAssumption, firstParticipation, firstDocumentCount, firstMoves } from "../apps/research-mcp/src/atlas/guidelines/reader-rebuild.js";
import { readerShortGaps, readerDeclarationRead } from "../apps/research-mcp/src/atlas/guidelines/reader-first.js";
import { renderMarkdown } from "../scripts/render-guideline-entries.mts";
import { escapeHtml } from "../apps/research-mcp/src/atlas/pages.js";
import { atStep, fixture, day, payment } from "./fixtures/atlas-guideline.js";
const headings=["What the guideline says","What this page is","The result","The scale","Who the result rests on","Earlier positions","What AskRigor checked","What could not be checked","What would change the result","The 12 checks"];
function closed(markup:string) {
  let depth=0, summary=false, result="";
  for(const item of markup.split(/(<[^>]*>)/gu)){
    if(item.startsWith("<details")){depth++;continue;}
    if(item==="</details>"){depth--;continue;}
    if(item==="<summary>"){summary=depth===1;continue;}
    if(item==="</summary>"){summary=false;continue;}
    if(depth&&!summary)continue;
    result+=item;
  }
  return result;
}
const missing=[atStep(4),atStep(5),fixture(),fixture()];
missing[2]!.payers[0]!.direct="yes";
missing[3]!.people=[];missing[3]!.coverage.roster.complete=false;missing[3]!.coverage.money.complete=false;
const fixtureResults=[4,5,1,0];
it("four absent shapes use invented fixtures, including funder alone and no panel",()=>{
  missing.forEach((e,i)=>{
    const v=guidelineView(e,day), result=fixtureResults[i];
    expect(v.step).toBe(result);
    if(i===3)expect(v.result).toBe("No step");
    if(i===2){expect(stepLinks(e,v.step).counted).toHaveLength(0);expect(firstWho(e,v).map(l=>l.text).join(" ")).toContain(e.payers[0]!.name);}
    expect(firstViewScale(v).value).toContain('data-result="'+firstScaleKey(v)+'" aria-current="true"');
  });
});
it("A–K: exact ten-section first view, paired labels, all gap groups, marked scale, stored checks, no row letters or names outside folds",()=>{
  for(const e of [...readGuidelines(),...missing]){
    const v=guidelineView(e,e.checked), sections=readerFirstSections(e,v), page=renderMarkdown(e), before=page.split("<details><summary>More detail</summary>")[0]!;
    const visible=closed(before), article=closed(readerListArticle(e,v,"fixture.md").value);
    expect(sections.map(s=>s.title)).toEqual(headings);
    for(const s of [visible,article]){
      expect(s.match(/What the records show:/gu)).toHaveLength(1);
      expect(s.match(/Records (?:incomplete|complete)\b/gu)).not.toBeNull();
    }
    expect(sections[0]!.body.value).toContain(escapeHtml(e.issuer));
    expect(sections[0]!.body.value).toContain(e.publicationDate.slice(0,4));
    expect(sections[0]!.body.value).toContain(escapeHtml(e.strength.replace(/[.]$/u,"")));
    expect(sections[0]!.body.value).toContain(escapeHtml(e.certainty));
    if(e.wording)expect(sections[0]!.body.value).toContain(escapeHtml(e.wording));
    expect(sections[1]!.body.value).toContain("AskRigor is a product operated by Mayan Roots LLC.");
    expect(sections[2]!.body.value).toContain(escapeHtml(firstResult(e,v)));
    expect(sections[2]!.body.value).toContain(escapeHtml(firstCompleteness(e,v)));
    expect(article).toContain(escapeHtml(firstCompleteness(e,v,true)));
    expect(article).toContain(escapeHtml(firstListFact(e,v)).split(" (")[0]!);
    const groups=new Set((e.recordGaps??[]).map(g=>g.group));
    expect(readerShortGaps(e).map(g=>g.group).sort()).toEqual([...groups].sort());
    expect(visible).not.toMatch(/(?:See|see|clarify) rows? [A-Z]\b/u);
    expect(visible).not.toMatch(/<h2>(?:In short|Why this result|What the records show|Panel discussion and decision)<\/h2>/u);
    for(const p of e.people)expect(visible,e.slug).not.toContain(escapeHtml(p.name));
    for(const c of v.checks)expect(visible).toContain(escapeHtml(c.statement));
    expect(sections[9]!.body.value.match(/<li><strong>/gu)).toHaveLength(12);
    expect(sections[6]!.body.value).toContain(escapeHtml(firstDocumentCount(e).text));
    expect(sections[6]!.body.value).toContain(escapeHtml(readerDeclarationRead(e).text).split(" (")[0]!);
    expect(firstViewWordCount(before.replace(/^# /u,""))).toBeLessThanOrEqual(1800);
  }
});
it("COVID participation assumption is one member and the step remains unchanged; frozen check statements are read literally",()=>{
  const e=readGuidelines().find(e=>e.slug.startsWith("ash-covid"))!,v=guidelineView(e,e.checked);
  expect(participationAssumption(e,v)).toMatchObject({count:1,withoutStep:v.step,withoutResult:v.result});
});

it("reader recheck: participation in possible moves is the same counted participation as the scale",()=>{
  for(const e of readGuidelines()){
    const v=guidelineView(e,e.checked), lines=firstMoves(e,v).map(l=>l.text);
    expect(lines.some(l=>l.startsWith("Step 2: Records")&&l.includes("who joined the discussion or decision"))).toBe(false);
    const a=participationAssumption(e,v);
    if(a)expect(firstParticipation(e,v).some(l=>l.text.includes("Without counting ")&&l.text.includes("unconfirmed participation"))).toBe(true);
    if(e.votingRule)expect(firstWho(e,v).some(l=>l.text.startsWith("It may cover"))).toBe(false);
    const evidence=firstEvidence(e,v);
    const overlap=evidence.other.some(r=>[...evidence.setting,...evidence.unresolved].some(x=>x.p===r.p));
    expect(firstWho(e,v).some(l=>l.text==="Some other links involve the result-setting members.")).toBe(overlap);
  }
});

it("move descriptions distinguish direct funder gain, unresolved evidence, and extra withdrawal conditions",()=>{
  for(const e of readGuidelines()){
    const v=guidelineView(e,e.checked);
    const moves=firstMoves(e,v).map(l=>l.text);
    for(const row of moves.filter(s=>s.startsWith("Step 1: A record")))expect(row).toContain("stands to gain directly");
    for(const row of moves.filter(s=>s.startsWith("Step 2: A direct link")))expect(row).toContain("no established step 1 condition");
    for(const row of moves.filter(s=>s.startsWith("Step 3: An indirect link")))expect(row).toContain("neither step 1 nor 2 established");
    expect(moves.some(s=>s.startsWith("To establish")&&s.includes("clarify"))).toBe(false);
    const who=firstWho(e,v).map(l=>l.text);
    expect(who.some(s=>s.includes("step 4 (only with complete records and both withdrawals)"))).toBe(false);
    if(who.some(s=>s.includes("Step 4 also needs")))expect(who.join(" ")).toContain("withdrawal from discussion and decision");
  }
});

it("list names confirmed versus possible participation from the selected member set",()=>{
  for(const e of readGuidelines()){
    const v=guidelineView(e,e.checked), selected=stepLinks(e,v.step).counted;
    if((v.step!==2&&v.step!==3)||!selected.length)continue;
    const text=firstListParticipation(e,v);
    const known=selected.filter(({p})=>p.leftDiscussion==="no"||p.decided==="yes"&&p.leftDecision==="no").length;
    expect(text).toContain("Counted does not mean voted.");
    if(selected.length>1){
      if(!known)expect(text).toContain("unconfirmed for all "+selected.length+" members");
      else if(known===selected.length)expect(text).toContain("All "+known+" members");
      else expect(text).toContain(known+" of "+selected.length+" members whose links set the step");
    } else {
      const p=selected[0]!.p;
      expect(text).toContain(p.draftingExclusion?.text??participation(e,p));
    }

  }
});

it("every stored nonprofit display name is never shown as a company",()=>{
  for(const e of readGuidelines()){
    for(const p of e.people)for(const t of p.ties){
      const companies=readerRowCompanies(e,[{p,t}]);
      for(const name of t.readerPayers?.names??[])if(e.readerNonCompanyPayers?.includes(name))expect(companies.nonCompany).toContain(name);
    }
  }
});

it("WHO meningitis nonprofit payment is shown as a non-company organization",()=>{
  const e=readGuidelines().find(x=>x.slug==="who-meningitis-gram-stain-2025")!;
  const p=e.people[13]!, t=p.ties[0]!;
  const companies=readerRowCompanies(e,[{p,t}]);
  expect(companies.nonCompany).toEqual([t.payer]);
  expect(companies.unrelated).toEqual([]);
});

import { derive, possibleOpenLevels, unresolvedKindLevels, countedInDecision, participated } from "../apps/research-mcp/src/atlas/guidelines/derive.js";
import { readerMoves } from "../apps/research-mcp/src/atlas/guidelines/reader-first.js";
it("Rule 2A: unknown kind broadens only the future steps, with a source-bound settling record",()=>{
  const e=atStep(3);
  const t=e.people[0]!.ties[0]!;
  t.kind="other";
  e.coverage.study.complete=false;
  const before=derive(e,day);
  expect(before.step).toBe(3);
  expect(before.openSteps).not.toContain(2);
  t.kindUnestablished={fact:"study leadership",readRefs:["record"],settlingRecord:{text:"The protocol would establish the trial leader.",refs:["record"]}};
  expect(possibleOpenLevels(t)).toContain("direct");
  expect(derive(e,day).step).toBe(before.step);
  expect(derive(e,day).openSteps).toContain(2);
  delete t.kindUnestablished;
  expect(derive(e,day).openSteps).toEqual(before.openSteps);
  for(const entry of readGuidelines()){
    const v=guidelineView(entry,entry.checked);
    for(const p of entry.people)for(const tie of p.ties)if(tie.kindUnestablished){
      expect(unresolvedKindLevels(tie)).toContain("direct");
      expect(readerLinkNotes(entry,v,[{p,t:tie}]).map(l=>l.text).join(" ")).toContain(tie.kindUnestablished.settlingRecord.text);
      for(const move of readerMoves(entry,v))expect(move.blockedRows.some(r=>r.t===tie)).toBe(false);
    }
  }
});

it("Rule 2B: unknown-member conditions appear for every reachable worse step, not the assigned or better steps",()=>{
  const entries=readGuidelines();
  const blank=fixture(); blank.people=[]; blank.coverage.roster.complete=false; blank.coverage.money.complete=false;
  blank.recordGaps=[{group:"maker",text:"Two unidentified members.",refs:["record"],unidentifiedMembers:2}];
  const unread=fixture(); unread.coverage.money.complete=false; unread.people.forEach(p=>p.declarationRead="no");
  const withdrawn=structuredClone(unread); withdrawn.people.forEach(p=>{p.leftDecision="yes";p.leftDiscussion="yes";p.decided="no";p.chair=false;});
  for(const e of [...entries,blank,unread,withdrawn]){
    const v=derive(e,e.checked);
    const candidate=(p:typeof e.people[number])=>p.ties.some(t=>tieLevel(t)==="direct"||possibleOpenLevels(t).includes("direct"));
    const group=decisionGroup(e,p=>candidate(p)||p.declarationRead!=="yes",true);
    const unidentified=group.missing>0||!e.coverage.roster.complete;
    const unknownDecision=e.people.some(p=>countedInDecision(p)&&p.declarationRead!=="yes");
    const unknownDiscussion=e.people.some(p=>participated(p)&&p.declarationRead!=="yes");
    for(const n of [1,2,3]){
      const worse=!v.step||n<v.step;
      const conditions=v.openStepReasons.find(r=>r.step===n)?.conditions??[];
      const unknown=conditions.find(c=>c.includes("unidentified members")||c.includes("members with unread declarations"));
      const expected=worse&&(n===1?(unidentified||unknownDecision)&&group.maximum>group.total/2:unidentified||unknownDiscussion);
      expect(!!unknown,e.slug+" "+n).toBe(expected);
      if(expected)expect(unknown).toContain(n===1?"direct-link majority":n===3?"indirect links":"direct links");
    }
  }
});
it("No step names the absence of an identified panel in the result; other unnumbered results keep distinct labels",()=>{
  const blank=fixture(); blank.people=[]; blank.coverage.roster.complete=false; blank.coverage.money.complete=false;
  const v=guidelineView(blank,day);
  expect(v.result).toBe("No step");
  expect(firstResult(blank,v)).toBe("No step: no panel member could be identified.");
  expect(firstListFact(blank,v)).toBe(firstResult(blank,v));
  for(const e of readGuidelines()){
    const view=guidelineView(e,e.checked);
    if(!view.step&&view.result!=="No step"){
      expect(firstResult(e,view)).not.toMatch(/\bno step\b/iu);
      expect(firstListFact(e,view)).not.toMatch(/\bno step\b/iu);
    }
  }
});

it("Dated declared links and undated workplace support retain their different timing treatment",()=>{
  const e=readGuidelines().find(e=>e.slug==="who-meningitis-gram-stain-2025")!;
  const p=e.people[23]!, [dated,undated,old]=p.ties;
  expect(dated!.declarationTiming?.undated).toBe(false);
  expect(dated!.missingDate).toBe("form date");
  expect(undated!.declarationTiming?.undated).toBe(true);
  expect(tieLevel(dated!)).toBe("unknown");
  expect(tieLevel(undated!)).toBe("indirect");
  expect(tieLevel(old!)).toBe("none");
  for(const entry of readGuidelines()){
    const v=guidelineView(entry,entry.checked);
    const text=firstWho(entry,v).map(l=>l.text).join(" ");
    for(const person of entry.people)for(const t of person.ties)if(t.readerReportingNote){
      expect(text).toContain(t.readerReportingNote.text);
      expect(readerLinkNotes(entry,v,[{p:person,t}]).map(l=>l.text)).toContain(t.readerReportingNote.text);
    }
  }
});

it("Each possible-kind sentence identifies the fact and the possible step, never an unspecified confirmation",()=>{
  const e=readGuidelines().find(e=>e.slug.startsWith("esge-"))!,p=e.people[22]!,t=p.ties[0]!;
  const v=guidelineView(e,e.checked);
  expect(tieLevel(t)).toBe("unknown");
  expect(unresolvedKindLevels(t)).toEqual(expect.arrayContaining(["direct","indirect"]));
  const note=readerLinkNotes(e,v,[{p,t}]).map(l=>l.text).join(" ");
  expect(note).toContain("Personal payment from a related-product company would be direct (step 2 possible).");
  expect(note).toContain("Workplace or research-only funding would be indirect (could set step 3 if steps 1–2 do not apply).");
  for(const entry of readGuidelines()){
    const view=guidelineView(entry,entry.checked);
    expect(firstWho(entry,view).map(l=>l.text).join(" ")).not.toMatch(/if confirmed/iu);
    expect(renderMarkdown(entry)).not.toMatch(/if confirmed/iu);
  }
});

it("Withdrawal from a decision does not imply withdrawal from discussion or membership of the decision group",()=>{
  for(const e of readGuidelines()){
    const v=guidelineView(e,e.checked);
    for(const {p} of stepLinks(e,v.step).counted)if(p.leftDecision==="yes"&&p.leftDiscussion!=="yes"){
      expect(participated(p)).toBe(true);
      expect(countedInDecision(p)).toBe(false);
      expect(firstReporting(e,v).map(l=>l.text).join(" ")).toContain(e.slug==="nice-falls-risk-prediction-2025"||e.slug==="who-sickle-cell-transfusion-2025"?"Under the counting rule, this member is not counted among those who decided, but still counts toward the step because withdrawal from discussion is not recorded.":"still counts toward the step, because the record shows no withdrawal from the discussion; this member is not counted among those who decided");
    }
    expect(renderMarkdown(e)).not.toMatch(/member who left the decision is still counted/iu);
  }
});

it("Rule 2A counts an uncertain kind toward a possible direct-linked leader or decision majority without assigning step 1",()=>{
  const field={fact:"study leadership" as const,readRefs:["record"],settlingRecord:{text:"Trial protocol.",refs:["record"]}};
  const leader=atStep(3);
  leader.people[0]!.chair=true;
  leader.people[0]!.ties[0]!.kind="other";
  leader.coverage.study.complete=false;
  const before=derive(leader,day);
  expect(before.step).toBe(3);
  expect(before.openSteps).not.toContain(1);
  leader.people[0]!.ties[0]!.kindUnestablished=field;
  expect(derive(leader,day).step).toBe(before.step);
  expect(derive(leader,day).openSteps).toContain(1);
  delete leader.people[0]!.ties[0]!.kindUnestablished;
  expect(derive(leader,day).openSteps).toEqual(before.openSteps);

  const majority=atStep(2);
  majority.coverage.study.complete=false;
  majority.people.push({...majority.people[0]!,name:"Invented third member",ties:[{...payment,kind:"other"}]});
  const t=majority.people[2]!.ties[0]!;
  const original=derive(majority,day);
  expect(original.step).toBe(2);
  expect(original.openSteps).not.toContain(1);
  t.kindUnestablished=field;
  expect(derive(majority,day).step).toBe(original.step);
  expect(derive(majority,day).openSteps).toContain(1);
  delete t.kindUnestablished;
  expect(derive(majority,day).openSteps).toEqual(original.openSteps);
});

describe("W238 independent reader regressions",()=>{
  const entry=(slug:string)=>readGuidelines().find(e=>e.slug===slug)!;
  const who=(slug:string)=>{const e=entry(slug);return firstWho(e,guidelineView(e,e.checked)).map(l=>l.text).join(" ");};
  it("1: a withdrawal instruction or withdrawal from development is not a recorded final decision withdrawal",()=>{
    const falls=who("nice-falls-risk-prediction-2025"), sickle=who("who-sickle-cell-transfusion-2025");
    expect(falls).toContain("NICE required this member to withdraw from the decision; whether they did is not recorded.");
    expect(falls).not.toContain("1 stayed out");
    expect(falls).not.toContain("A member who left the decision still counts");
    expect(sickle).toContain("WHO records withdrawal from developing the transfusion recommendation.");
    expect(sickle).not.toContain("1 stayed out");
    expect(sickle).not.toContain("A member who left the decision still counts");
  });
  it("2: only four explicitly recorded epidural patient votes, not all default decisions",()=>{
    const e=entry("bmj-2025-radicular-epidural-injection");
    expect(e.people.slice(0,4).every(p=>p.leftDecision==="no"&&p.refs.includes("process-patient-votes"))).toBe(true);
    expect(e.people.slice(4).every(p=>p.leftDecision==="unknown")).toBe(true);
    expect(who(e.slug)).toContain("Decision (22 listed members): 4 individually recorded as deciding; 18 with decision participation unknown.");
    expect(who("who-meningitis-gram-stain-2025")).toContain("Decision (26 listed members): 26 with decision participation unknown.");
  });
  it("3: AML distinguishes the listed panel from the methods co-chair and names the decision denominator",()=>{
    const text=who("ash-aml-treatment-duration-2026");
    expect(text).toContain("20 listed panel members and the methodology co-chair");
    expect(text).toContain("12 of 20 members counted in the decision");
    expect(text).toContain("19 of the listed panel members and the methodology co-chair");
    expect(text).not.toContain("21 listed members");
  });
  it("4: earlier roles give present decision status, disclose the reading and omit other authors' names",()=>{
    for(const [slug,n,status] of [
      ["ash-covid-critical-anticoagulation-2025",4,"Present decision: recorded as taking part."],
      ["bmj-2025-radicular-epidural-injection",1,"Present decision: participation unknown; counted as able to decide."],
      ["uspstf-osteoporosis-age-65-2025",1,"Present decision: participation unknown; counted as able to decide."],
    ] as const){
      const e=entry(slug),lines=firstEarlier(e,guidelineView(e,e.checked));
      const roles=lines.filter(l=>l.text.includes(" — prior role or text recorded")||l.text.includes(" — possible earlier guideline role"));
      expect(roles).toHaveLength(n);
      expect(roles.every(l=>l.text.includes(status))).toBe(true);
      if(slug.startsWith("bmj"))expect(lines.some(l=>l.text.includes("disclosure")&&l.text.includes("no separate search"))).toBe(true);
      if(slug.includes("osteoporosis"))expect(roles[0]!.text).toContain("two other authors");
    }
  });
});

it("W238 point 5: the same operator sentence is shared by the list and every detail",()=>{
  const text="<a href=\"/terms/\">AskRigor is a product operated by Mayan Roots LLC.</a>";
  expect(readerListIntro().value).toContain(text);
  expect(guidelineSharedReviewText()).toContain("AskRigor is a product operated by Mayan Roots LLC.");
  for(const e of readGuidelines())expect(readerFirstSections(e,guidelineView(e,e.checked))[1]!.body.value).toContain(text);
});

it("W238 point 6: the NICE declaration read and the link source name the same interests register",()=>{
  for(const e of readGuidelines().filter(e=>e.slug.startsWith("nice-"))){
    expect(readerDeclarationRead(e).text).toContain("AskRigor read the NICE interests register.");
    expect(readerDeclarationRead(e).text).not.toContain("summary of interests");
    expect(firstWho(e,guidelineView(e,e.checked)).some(l=>l.text.includes("Source: NICE interests register."))).toBe(true);
  }
});

it("W238 point 7: the shared funder caveat appears once per check on both reader surfaces only for Not true",()=>{
  const text="This does not show that the funder changed the advice.";
  expect(guidelineSharedReviewText()).toContain(text);
  for(const e of readGuidelines()){
    const v=guidelineView(e,e.checked);
    for(const sections of [readerFirstSections(e,v),readerSections(e,v)]){
      const check=sections.find(s=>s.title==="The 12 checks"||s.title==="12 checks on how the advice was made")!;
      expect(check.body.value.split(text).length-1).toBe(e.checks.funding.status==="Falls short"?1:0);
    }
  }
});

it("W238 point 8: earlier-position coverage on the incomplete polyp roster is limited to the one identified member",()=>{
  const e=readGuidelines().find(e=>e.slug==="bmj-2025-colonoscopy-polyp-detection")!;
  const v=guidelineView(e,e.checked);
  expect(e.coverage.roster.complete).toBe(false);
  expect(e.people).toHaveLength(1);
  const text="No earlier position was established for the one identified member. The identified member is a panel leader.";
  for(const lines of [v.earlierLines,firstEarlier(e,v)]){
    const summary=lines.find(l=>l.text===text)!;
    expect(summary).toBeDefined();
    expect(summary.refs).toEqual(expect.arrayContaining(e.coverage.roster.refs));
    expect(lines.some(l=>l.text.includes("No leader with an established earlier position"))).toBe(false);
  }
});

import { readerScopeLimit, colonoscopyCrossReference } from "../apps/research-mcp/src/atlas/guidelines/reader-first.js";
import { STATEMENTS, CHECK_RESULT_NOTE } from "../apps/research-mcp/src/atlas/guidelines/reader-copy.js";
it("W242: quoted scope limits appear in both surfaces, but never without the held quotation",()=>{
  const entries=readGuidelines();
  const expected=[
    ["bmj-2025-radicular-epidural-injection","population","inflammatory spinal-joint disease"],
    ["nice-pneumonia-early-discharge-2025","process-round24-review-disagree","intermediate-risk pneumonia"],
    ["nice-falls-risk-prediction-2025","process-quality","very low quality"],
    ["who-meningitis-gram-stain-2025","harm","cannot be used alone"],
    ["uspstf-intimate-partner-violence-screening-2025","process-burden","screening alone"],
  ] as const;
  for(const [slug,ref,phrase] of expected){
    const e=entries.find(x=>x.slug===slug)!;
    expect(readerScopeLimit(e)[0]!.refs).toContain(ref);
    const v=guidelineView(e,e.checked);
    expect(closed(renderMarkdown(e))).toContain(phrase);
    expect(closed(readerListArticle(e,v,"fixture.md").value)).toContain(phrase);
    expect(readerScopeLimit({...e,sources:{...e.sources,[ref]:{...e.sources[ref]!,quote:null}}})).toEqual([]);
  }
  for(const e of entries.filter(e=>e.slug.includes("colonoscopy"))){
    expect(colonoscopyCrossReference(e)[0]!.text).toContain("BMJ also covers people with bowel symptoms");
    if(e.slug.startsWith("bmj-")){
      expect(e.wording).toContain("suggest against the routine use");
      expect(colonoscopyCrossReference(e)[0]!.text).toContain("European Society of Gastrointestinal Endoscopy instead leans toward computer help");
    }else{
      expect(e.wording).toContain("would favor CADe assistance");
      expect(colonoscopyCrossReference(e)[0]!.text).toContain("BMJ instead leans against routine");
    }
    const summary=readerFirstSections(e,guidelineView(e,e.checked))[0]!.body.value;
    expect(summary.indexOf("certainty:")).toBeLessThan(summary.indexOf(" instead leans "));

    expect(colonoscopyCrossReference(e)[0]!.text).not.toMatch(/same evidence|weigh.*differently/iu);
  }
  expect(STATEMENTS.funding.split(/\s+/u).length).toBeLessThanOrEqual(20);
  expect(CHECK_RESULT_NOTE).toContain("records contradict at least one part");
});

it("W242: a row explains the step before the number and distinguishes counted from a vote",()=>{
  for(const e of readGuidelines()){
    const v=guidelineView(e,e.checked), row=closed(readerListArticle(e,v,"fixture.md").value);
    const lead=row.indexOf("The step describes links, not advice quality or whether to follow it.");
    expect(lead).toBeGreaterThanOrEqual(0);
    expect(lead).toBeLessThan(row.indexOf("What the records show:"));
    if(firstListParticipation(e,v))expect(row).toContain("Counted does not mean voted.");
    if(v.stepCounted.some(t=>t.undated)){
      expect(row).toContain("dates not confirmed");
      expect(row).toContain("the result would be");
    }
  }
});
