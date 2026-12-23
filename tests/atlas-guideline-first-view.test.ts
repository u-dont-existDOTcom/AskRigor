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
