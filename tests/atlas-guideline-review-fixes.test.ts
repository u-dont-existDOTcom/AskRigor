import { expect, it } from "vitest";
import { GUIDELINE_CSS } from "../apps/research-mcp/src/atlas/guideline-pages.js";

const luminance = (hex: string) => {
  const full = hex.length === 3 ? [...hex].map(c=>c+c).join("") : hex;
  const channels = full.match(/../gu)!.map(c=>parseInt(c,16)/255).map(c=>c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4);
  return channels[0]!*0.2126+channels[1]!*0.7152+channels[2]!*0.0722;
};
it("each coloured step label is readable even against the dark theme", () => {
  for(let n=1;n<=5;n++){
    const rule=new RegExp("\\.step-"+n+"\\s*\\{([^}]+)\\}","u").exec(GUIDELINE_CSS)![1]!;
    const background=/background:\s*#([0-9a-f]+)/u.exec(rule)![1]!;
    const text=/(?:^|;)\s*color:\s*#([0-9a-f]+)/u.exec(rule)?.[1]??"eee";
    const l=[luminance(background),luminance(text)].sort((a,b)=>b-a);
    expect((l[0]!+0.05)/(l[1]!+0.05),"step "+n).toBeGreaterThanOrEqual(4.5);
  }
});

import { renderGuideline, renderGuidelineList } from "../apps/research-mcp/src/atlas/guideline-pages.js";
import { atStep, day } from "./fixtures/atlas-guideline.js";
it("both the detail and list tables scroll locally without breaking words", () => {
  const entry=atStep(2);
  for(const markup of [renderGuideline(entry,day,false),renderGuidelineList([entry],new URLSearchParams(),day,new Set())]){
    const tables=markup.match(/<table\b[^>]*>[\s\S]*?<\/table>/gu)??[];
    expect(tables.length).toBeGreaterThan(0);
    for(const table of tables) expect(markup).toContain('<div class="guideline-table-scroll">'+table+"</div>");
  }
  expect(GUIDELINE_CSS).toMatch(/\.guideline-table-scroll\s*\{[^}]*overflow-x:\s*auto/u);
  expect(GUIDELINE_CSS).toMatch(/\.guideline-table-scroll table\s*\{[^}]*overflow-wrap:\s*normal;[^}]*word-break:\s*normal/u);
});

import { guidelineSubjects, renderGuidelineDispute } from "../apps/research-mcp/src/atlas/guideline-pages.js";
import { readGuidelines } from "../apps/research-mcp/src/atlas/guidelines/catalog.js";
import { disputeForm } from "../apps/research-mcp/src/atlas/person-dispute-pages.js";
it("guideline report options have unique keys, a blank choice and the general option first", () => {
  for(const entry of readGuidelines()){
    const subjects=guidelineSubjects(entry);
    expect(new Set(subjects.map(s=>s.key)).size===subjects.length,entry.slug).toBe(true);
    const markup=renderGuidelineDispute(entry,"invented-token");
    const choices=[...markup.matchAll(/<option value="([^"]*)"[^>]*>([^<]*)<\/option>/gu)];
    expect(choices[0]![1]).toBe("");
    expect(choices[0]![2]).toBe("Choose a sentence");
    expect(choices[1]![2]).toBe("Something about a person on this page is missing or wrong.");
    expect(new Set(choices.map(o=>o[1])).size===choices.length,entry.slug).toBe(true);
    expect(choices.slice(1).some(o=>o[0].includes("selected"))).toBe(false);
  }
  const finding=disputeForm("/atlas/findings/P-1234/person","invented-token",[{key:"invented",label:"Invented sentence"}]).value;
  expect(finding).toContain('<option value="invented">Invented sentence</option>');
  expect(finding).not.toContain("Choose a sentence");
});

import { guidelineView } from "../apps/research-mcp/src/atlas/guidelines/view.js";
it("report status only holds a mark a page would otherwise earn", () => {
  for(const status of [true,"unavailable"] as const){
    const noMark=atStep(2), earns=atStep(5);
    expect(guidelineView(noMark,day).mark).toBe(false);
    expect(guidelineView(earns,day).mark).toBe(true);
    const noMarkView=guidelineView(noMark,day,status), earnsView=guidelineView(earns,day,status);
    expect(noMarkView.hold).toContain(status===true?"Someone reported an error":"could not check right now");
    expect(noMarkView.hold).not.toContain("mark is on hold");
    expect(renderGuideline(noMark,day,status)).not.toContain("mark is on hold");
    expect(earnsView.hold).toContain("mark is on hold");
    expect(earnsView.mark).toBe(false);
  }
});

import { firstWho } from "../apps/research-mcp/src/atlas/guidelines/reader-rebuild.js";
import { renderMarkdown } from "../scripts/render-guideline-entries.mts";
it("a single identified member with an unread declaration is not presented as fully checked", () => {
  const e=readGuidelines().find(e=>e.slug==="bmj-2025-colonoscopy-polyp-detection")!;
  const sentence="AskRigor found no direct or indirect link in the records checked for the identified member, whose declaration AskRigor has not read.";
  expect(firstWho(e,guidelineView(e,e.checked)).some(l=>l.text.startsWith(sentence)&&l.text.includes("This does not establish that the panel had no links."))).toBe(true);
  expect(renderGuideline(e,e.checked,false)).toContain(sentence);
  expect(renderMarkdown(e)).toContain(sentence);
  const fullyRead=atStep(5);
  fullyRead.people=fullyRead.people.slice(0,1);
  expect(firstWho(fullyRead,guidelineView(fullyRead,day)).some(l=>l.text==="AskRigor found no direct or indirect link in the records checked for the identified member.")).toBe(true);
});

it("an incomplete set of declarations qualifies the no-link sentence for a larger invented panel", () => {
  const e=atStep(5);
  e.people[1]!.declarationRead="no";
  expect(firstWho(e,guidelineView(e,day)).some(l=>l.text.includes("AskRigor has not read every member’s declaration."))).toBe(true);
});
