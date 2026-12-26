import { readFile, writeFile } from "node:fs/promises";
import { createAskRigorServer } from "../../apps/research-mcp/src/server.js";
import { digestCanonicalJson } from "../../apps/research-mcp/src/lessons/incident-contracts.js";
import { FROZEN_FIXTURE_SURFACES, frozenSurfaceServer, servedToolList, type FrozenSurface } from "../freeze-tool-lists.mts";
const plan = new URL("../../docs/superpowers/plans/", import.meta.url);
const old = JSON.parse(await readFile(new URL("2026-12-26-w134-old-new-words.json", plan), "utf8"));
const catalogs = {...old.catalogs};
const digest = (tools: unknown) => digestCanonicalJson(tools);
const bytes = (tools: unknown) => Buffer.byteLength(JSON.stringify({tools}));
const escape = (s: string | undefined) => s === undefined ? "— (not published)" : s.replaceAll("\\","\\\\").replaceAll("|","\\|").replaceAll("\n","<br>");
for(const surface of FROZEN_FIXTURE_SURFACES) {
  const current = await servedToolList(frozenSurfaceServer(surface));
  const proposed = await servedToolList(createAskRigorServer(surface === "gemini" ? "gemini" : "standard", {
    mcpSurface: surface === "mcp" || surface === "lean" ? "/mcp" : surface === "claude" ? "/mcp/claude" : "/mcp/gemini",
    ...(surface === "lean" ? { leanCatalog: true } : {}),
    ...(surface === "gemini" ? { geminiFinalCheckMode: "on" as const } : {}),
    plainReferenceCatalog: true,
  }));
  const prior = structuredClone(proposed);
  if(surface !== "gemini") {
    const tool = prior.find(t => t.name === "manage_research_access")!;
    tool.description = old.changes[surface].description.old;
    (tool.inputSchema.properties!.later_inputs as {description: string}).description = old.changes[surface].later_inputs.old;
  }
  const todaySha256=digest(current), newCandidateSha256=digest(proposed), oldCandidateSha256=digest(prior);
  catalogs[surface] = {todaySha256, oldCandidateSha256, newCandidateSha256, todayVersion:todaySha256.slice(0,16),
    oldCandidateVersion:oldCandidateSha256.slice(0,16), newCandidateVersion:newCandidateSha256.slice(0,16),
    jsonBytes:{current:bytes(current),old:bytes(prior),new:bytes(proposed)}};
  const url = new URL("w116-tool-reference/"+surface+".md",plan);
  const lines = (await readFile(url,"utf8")).trimEnd().split("\n");
  // Historical #666 column stays as written. Update only actual served/candidate words for the changed tool.
  function setRow(name:string, now:string|undefined, before:string|undefined) {
    const prefix = "| `"+name+"` | ";
    const at = lines.findIndex(line=>line.startsWith(prefix));
    if(at<0) { lines.push(prefix+escape(before)+" | — (not published) | "+escape(now)+" |"); return; }
    const cols = lines[at]!.slice(prefix.length,-2).split(" | ");
    if(cols.length!==3) throw Error("Unexpected comparison columns: "+name);
    lines[at]=prefix+escape(before)+" | "+cols[1]+" | "+escape(now)+" |";
  }
  function walk(name:string, now:any, before:any) {
    if(now===null || typeof now!=="object") return;
    if(typeof now.description==="string" && now.description!==before?.description) setRow(name,now.description,before?.description);
    for(const [key,child] of Object.entries(now.properties??{})) walk(name+"."+key,child,before?.properties?.[key]);
    if(now.items) walk(name+"[]",now.items,before?.items);
  }
  const changed = proposed.find(t=>t.name==="audit_youtube_video_community")!;
  const previous = current.find(t=>t.name===changed.name)!;
  setRow(changed.name,changed.description,previous.description);
  walk(changed.name+".input",changed.inputSchema,previous.inputSchema);
  walk(changed.name+".output",changed.outputSchema,previous.outputSchema);
  await writeFile(url,lines.join("\n")+"\n");
}
await writeFile(new URL("2026-12-26-w146-catalog-receipts.json",plan),JSON.stringify({task:"W146",scope:"Current exact catalog receipts after optional targeted comment search, with the W134 two-string comparison retained; Gemini off unchanged.",catalogs},null,2)+"\n");

