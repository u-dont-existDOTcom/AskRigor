import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {checkNotice} from "./check-w122-privacy-preservation.mjs";
const parent = { "845": "b7657d40c3da8969dfef73ef4ad1419cfb2041e2",
  "846":"9eeadb5c0ea0714ac587ba768fd852cd30a265f1",
  "813":"c62f8bf445625141f11847d9550945a5efaff126",
  "850":"8e7a64f47684416e87d0fa68ff975b3a604a077b" };
const show = (sha,path) => execFileSync("git",["show",sha+":"+path],{encoding:"utf8"});
const path = "site/privacy/index.html";
const candidate = readFileSync(path,"utf8");
const baseline = show(parent["850"],path);
const added = "When a source confirms such a claim, AskRigor also keeps the source's link, the name, and privately the exact words that confirm it. It deletes those words and the name 90 days after that check is replaced or withdrawn.";
assert.equal(baseline.split("the page names that source instead of the warning. A page").length,2);
assert.equal(candidate, baseline.replace("the page names that source instead of the warning. A page","the page names that source instead of the warning. "+added+" A page"));
assert(show(parent["813"],path).includes(added));
const proof = checkNotice(candidate);
const norm = s => s.replace(/<[^>]*>/gu,"").replace(/&amp;/gu,"&").replace(/&quot;/gu,'"')
  .replace(/&#39;|&apos;|[’‘]/gu,"'").replace(/[“”]/gu,'"').replace(/\s+/gu," ").trim();
const sentences = s => [...s.matchAll(/<p(?:\s[^>]*)?>([\s\S]*?)<\/p>/gu)].flatMap(m => norm(m[1]).split(/(?<=[.!?]) (?=[A-Z“"0-9])/gu));
const ledger = JSON.parse(readFileSync("tests/fixtures/w122-privacy-relocation.json","utf8"));
const all = norm(candidate), summary = {};
for (const id of ["845","846","813"]) {
  const old = sentences(show(parent[id],path));
  const changed = [];
  for (const sentence of old) {
    if (all.includes(sentence)) continue;
    if (id === "813" && sentence === "Effective December 27, 2026") {
      assert(readFileSync("docs/design-decisions/releases.md","utf8").includes("RELEASE-DAY MARKER"));
      changed.push({old:sentence, marker:"release day"});continue;
    }
    const rows = ledger.units.filter(row => row.changed && (norm(row.old) === sentence ||
      norm(row.old).replace("account answer preferences, ","") === sentence));
    assert(rows.length, "Unaccounted parent sentence: #"+id+" "+sentence);
    for (const row of rows) assert(all.includes(norm(row.new)), "Approved wording missing "+row.id);
    changed.push({old:sentence, ledger:rows.map(row=>row.id), new:rows.map(row=>row.new)});
  }
  summary[id]={sentences:old.length,exact:old.length-changed.length,approvedChanges:changed};
}
console.log("W142_PRIVACY "+JSON.stringify({proof,parents:summary}));
const catalogs = ["mcp","claude","lean","gemini"];
for (const name of catalogs) {
  const p="tests/fixtures/frozen-tool-lists/"+name+".json";
  const before=show(parent["813"],p), after=readFileSync(p,"utf8");
  console.log("W142_CATALOG "+JSON.stringify({name,equal:before===after,baseHash:createHash("sha256").update(before).digest("hex"),joinedHash:createHash("sha256").update(after).digest("hex")}));
}
