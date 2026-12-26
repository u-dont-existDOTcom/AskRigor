// W122: structural verification of the coordinator-reviewed relocation of the
// #841 notice. No network or provider access. A semantic edit must be explicitly
// named in the reviewed units, not treated as deletion or silently normalized.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const normalized = (s) => s.replace(/<[^>]*>/gu, "").replace(/&(?:amp|lt|gt|quot|apos|#39|#x27);/gu,
  (entity) => ({ "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&apos;": "'", "&#39;": "'", "&#x27;": "'" })[entity])
  .replace(/\s+/gu, " ").trim();
const source = read("../tests/fixtures/w122-privacy-original.html");
const ledger = JSON.parse(read("../tests/fixtures/w122-privacy-relocation.json"));

export function checkNotice(candidate) {
  assert.equal(createHash("sha256").update(source).digest("hex"), ledger.sourceSha256);
  const oldParagraphs = new Map();
  source.split("\n").forEach((line, index) => {
    if (!line.includes("<p>") || index < 17 || index >= 53) return;
    Array.from(line.matchAll(/<p>(.*?)<\/p>/gu)).forEach((match, p) => oldParagraphs.set(`${index + 1}.${p + 1}`, normalized(match[1])));
  });
  const sourceGroups = new Map();
  const destinationGroups = new Map();
  const seen = new Set();
  for (const row of ledger.units) {
    assert(!seen.has(row.id), "duplicate source unit " + row.id);
    seen.add(row.id);
    const oldId = row.id.slice(0, row.id.lastIndexOf("."));
    const group = sourceGroups.get(oldId) ?? [];
    group.push(row);
    sourceGroups.set(oldId, group);
    const target = destinationGroups.get(row.section) ?? [];
    target.push(row);
    destinationGroups.set(row.section, target);
    assert.equal(row.changed, row.old !== row.new, "incorrect change label: " + row.id);
  }
  assert.equal(seen.size, 364);
  assert.equal(oldParagraphs.size, sourceGroups.size);
  for (const [id, para] of oldParagraphs) {
    const rows = sourceGroups.get(id);
    assert(rows, "missing paragraph " + id);
    rows.sort((a, b) => Number(a.id.split(".").at(-1)) - Number(b.id.split(".").at(-1)));
    assert.equal(rows.map(r => r.old).join(" "), para, "unaccounted source text: " + id);
  }
  const sections = new Map();
  for (const match of candidate.matchAll(/<section id="([^"]+)"><h2>[^<]*<\/h2>([\s\S]*?)<\/section>/gu)) {
    assert(!sections.has(match[1]), "duplicate section " + match[1]);
    sections.set(match[1], normalized(match[2]));
  }
  for (const [section, rows] of destinationGroups) {
    const text = sections.get(section);
    assert(text, "missing section " + section);
    let cursor = 0;
    rows.sort((a,b) => a.paragraph-b.paragraph || a.unit-b.unit);
    for (const row of rows) {
      const at = text.indexOf(row.new,cursor);
      assert(at >= cursor, "missing or displaced source unit " + row.id + " in " + section);
      cursor = at + row.new.length;
    }
  }
  const linkCounts = {};
  for (const match of candidate.matchAll(/<section id="[^"]+">[\s\S]*?<\/section>/gu)) {
    for (const [, href] of match[0].matchAll(/<a\s+href="([^"]+)"/gu)) linkCounts[href] = (linkCounts[href] ?? 0) + 1;
  }
  assert.deepEqual(linkCounts, ledger.links, "an original notice link changed or was lost");
  return { paragraphs: oldParagraphs.size, units: seen.size, approvedChanges: ledger.units.filter(r => r.changed).length, links: Object.values(linkCounts).reduce((a,b)=>a+b,0) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const candidate = read("../site/privacy/index.html");
  console.log(JSON.stringify(checkNotice(candidate)));
  // Negative controls cover a deletion, a numeric change, link drift, and the
  // position of text within its original destination.
  for (const modified of [
    candidate.replace("Names are not taken out.", ""),
    candidate.replace("within 30 days.", "within 31 days."),
    candidate.replace('href="https://policies.google.com/privacy"', 'href="https://policies.google.com/terms"'),
    candidate.replace("Each entry is deleted 7 days after the call.", "").replace("</main>", "<p>Each entry is deleted 7 days after the call.</p></main>"),
    candidate.replace("The owner opens it through an AI app such as Claude or ChatGPT, so that app's AI processes it too, and what was opened can stay in that chat after AskRigor deletes its copy.", ""),
    candidate.replace("The fingerprint is specific to the account and cannot be used to recover the original value or continue a search from that value.", ""),
  ]) {
    assert.notEqual(modified, candidate);
    assert.throws(() => checkNotice(modified));
  }
  console.log("6 negative controls rejected");
}
