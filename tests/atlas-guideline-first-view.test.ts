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
      if(needs)expect(text).toContain("among the "+e.people.length+" panel "+(e.people.length===1?"member":"members"));
      if(v.step)expect(text).toContain("Step "+v.step+" of 5");
      else expect(text).toContain(v.result);
      expect(firstCompleteness(e,v).startsWith(v.recordsComplete?"Records complete":"Records incomplete")).toBe(true);
    }
  });
});

import { firstOpenSteps } from "../apps/research-mcp/src/atlas/guidelines/reader-rebuild.js";
it("E: every worse step and its precise activating conditions come from the unchanged rule predicates",()=>{
  for(const e of readGuidelines()) {
    const v=guidelineView(e,e.checked), lines=firstOpenSteps(e,v);
    expect(v.openStepReasons.map(r=>r.step)).toEqual(v.openSteps);
    expect(lines.length>0).toBe(!v.recordsComplete&&v.step!==1);
    for(const reason of v.openStepReasons) {
      expect(reason.conditions.length).toBeGreaterThan(0);
      const line=lines.find(l=>l.text.includes("could be step "+reason.step+","))!;
      expect(line).toBeDefined();
      for(const condition of reason.conditions)expect(line.text).toContain(condition);
      expect(line.text).not.toContain("at least");
    }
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
    for(const r of evidence.unresolved)for(const step of possibleLinkSteps(e,v,r))expect(text).toContain("step "+step);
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
    expect(lines.at(-1)?.text).toBe("The years members had to report: "+e.period);
    expect(lines.some(l=>l.text.includes("without dates within the years"))).toBe([...v.stepCounted,...v.industryCounted].some(r=>r.undated));
    const selected=stepLinks(e,v.step).counted;
    expect(lines.some(l=>l.text.includes("also shows withdrawal from discussion"))).toBe(selected.some(({p})=>p.leftDecision==="yes"&&p.leftDiscussion!=="yes"));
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
