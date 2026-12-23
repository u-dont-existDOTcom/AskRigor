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
        if (o.level==="unknown") expect(o.sentence).toMatch(/^Not placed: .* (?:missing|not established)\./u);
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
      expect(panel.some(l=>l.text.startsWith("Discussion among"))).toBe(true);
      expect(panel.some(l=>l.text.startsWith("Decision among"))).toBe(true);
    }
    if(e.votingRule)expect(panel.filter(l=>l.text===e.votingRule!.text)).toHaveLength(1);
    expect(panel.every(l=>!l.text.includes("member blocks"))).toBe(true);
  }
});
