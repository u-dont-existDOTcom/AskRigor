// W432 offline replay: saved W399 server envelopes, never copied into Git.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { postedTrialPagePointer, POSTED_TRIAL_SEARCH_POINTER, withPostedTrialPointer } from "../apps/research-mcp/src/posted-trial-guidance.js";
import { guidanceText, resultForClient } from "../apps/research-mcp/src/tool-result.js";
const root=process.argv[2];
if(!root)throw new Error("Supply the local W399 runs directory");
const names=["search_clinical_trials","acquire_open_full_text","continue_open_full_text"] as const;
const count=Object.fromEntries(names.map(n=>[n,{replies:0,eligible:0,arrives:0}]));
for(const d of readdirSync(root,{withFileTypes:true})){
  if(!d.isDirectory())continue;
  const rows=readFileSync(join(root,d.name,"server.jsonl"),"utf8").trim().split("\n").map(l=>JSON.parse(l));
  for(const r of rows){
    const name=names.find(n=>n===r.name);
    if(!name||r.kind!=="result")continue;
    // The joined saved text ends in the original JSON mirror (before delivery-only ai_guidance).
    // Remove exactly that block, confirm it matches the logged structure apart from that field,
    // then let resultForClient restore it. Never count the payload twice.
    assert.equal(typeof r.text,"string");
    assert.ok(r.structured && typeof r.structured==="object");
    const cut=r.text.lastIndexOf("\n");
    assert.ok(cut>=0,"missing saved JSON mirror");
    const summary=r.text.slice(0,cut);
    const mirror=JSON.parse(r.text.slice(cut+1)) as Record<string,unknown>;
    const {ai_guidance:delivered,...recorded}=r.structured;
    const {ai_guidance:originalGuidance,...original}=mirror;
    assert.deepEqual(recorded,original);
    const directions=Array.isArray(delivered)?delivered.filter((x:unknown):x is string=>typeof x==="string"):[];
    const old:CallToolResult={content:[guidanceText(summary,...(directions.length?directions:[undefined]))],
      structuredContent:mirror,...(r.isError===undefined?{}:{isError:r.isError})};
    const bytes=JSON.stringify(old);
    const off=withPostedTrialPointer(name,old,false);
    assert.equal(off,old);assert.equal(JSON.stringify(off),bytes);
    for(const chat of [true,false])assert.equal(JSON.stringify(resultForClient(name,off,chat)),JSON.stringify(resultForClient(name,old,chat)));
    // Text-only mirror is exactly restored; preserve all other old content on ON too.
    assert.equal(resultForClient(name,old,false).content.map(c=>c.type==="text"?c.text:"").join("\n"),r.text);
    const pointer=r.isError===true?undefined:name==="search_clinical_trials"
      ? (Array.isArray(mirror.data)&&mirror.data.some(row=>row?.has_results===true)?POSTED_TRIAL_SEARCH_POINTER:undefined)
      : postedTrialPagePointer(mirror);
    const next=withPostedTrialPointer(name,old,true);
    const c=count[name]!;
    c.replies++;
    if(pointer!==undefined)c.eligible++;
    if(next!==old){
      assert.ok(pointer);
      assert.deepEqual(next.content.slice(0,-1),old.content);
      const {full_text_guidance:oldGuidance,...oldFields}=mirror;
      const {full_text_guidance:newGuidance,...newFields}=next.structuredContent!;
      assert.deepEqual(newFields,oldFields);
      assert.ok(resultForClient(name,next,false).content.some(b=>b.type==="text"&&b.text===pointer));
      const structured=resultForClient(name,next,false).structuredContent!;
      assert.ok(JSON.stringify(structured).includes(pointer));
      c.arrives++;
    }
    assert.equal(JSON.stringify(old),bytes);
  }
}
assert.ok(Object.values(count).every(n=>n.replies>0&&n.eligible>0&&n.arrives>0),"saved replies missing");
console.log("Whole reply off replay, rebuilt original mirror; setting ON eligibility and delivery:",JSON.stringify(count));
