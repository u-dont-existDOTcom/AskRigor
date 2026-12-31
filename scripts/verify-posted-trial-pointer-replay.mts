// W432 offline replay: actual saved W399 server envelopes, not copied into Git.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { withPostedTrialPointer } from "../apps/research-mcp/src/posted-trial-guidance.js";
import { resultForClient } from "../apps/research-mcp/src/tool-result.js";
const root=process.argv[2];
if(!root)throw new Error("Supply the local W399 runs directory");
const names=["search_clinical_trials","acquire_open_full_text","continue_open_full_text"] as const;
const count=Object.fromEntries(names.map(n=>[n,0]));
for(const d of readdirSync(root,{withFileTypes:true})){
  if(!d.isDirectory())continue;
  const rows=readFileSync(join(root,d.name,"server.jsonl"),"utf8").trim().split("\n").map(l=>JSON.parse(l));
  for(const r of rows){
    const name=names.find(n=>n===r.name);
    if(!name||r.kind!=="result")continue;
    // Log stores the complete text joined into one string and structured JSON; no reconstructed unseen blocks.
    const old:CallToolResult={content:[{type:"text",text:typeof r.text==="string"?r.text:JSON.stringify(r.text??"")}],
      ...(r.structured===undefined||r.structured===null?{}:{structuredContent:r.structured}),
      ...(r.isError===undefined?{}:{isError:r.isError})};
    const bytes=JSON.stringify(old);
    const next=withPostedTrialPointer(name,old,false);
    assert.equal(next,old);assert.equal(JSON.stringify(next),bytes);
    for(const chat of [true,false])assert.equal(JSON.stringify(resultForClient(name,next,chat)),JSON.stringify(resultForClient(name,old,chat)));
    // Also prove no mutation of recorded whole envelopes, not a comparison of only the new field.
    assert.equal(JSON.stringify(old),bytes);count[name]!++;
  }
}
assert.ok(Object.values(count).every(n=>n>0), "saved replies missing");
console.log("Whole saved reply off replay, both client views:",JSON.stringify(count));
