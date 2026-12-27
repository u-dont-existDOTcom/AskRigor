import { mkdirSync, readFileSync, readdirSync, writeFileSync, unlinkSync, existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { readGuidelineRecords, publishedGuidelines, guidelineFingerprints } from "../apps/research-mcp/src/atlas/guidelines/catalog.js";
import type { GuidelineEntry } from "../apps/research-mcp/src/atlas/guidelines/entry.js";
import { guidelineView, PAGE_LIST, pathOf } from "../apps/research-mcp/src/atlas/guidelines/view.js";

import { GUIDELINE_CSS, guidelineReviewText, guidelineOwnerReviewText, guidelineSharedReviewText, renderGuideline, renderGuidelineList, readerListIntro, readerListArticle, readerListMethod } from "../apps/research-mcp/src/atlas/guideline-pages.js";

import { ATLAS_CSS } from "../apps/research-mcp/src/atlas/pages.js";

export const previewDir = new URL("../docs/research/trustworthy-guidelines/pilot/", import.meta.url);
// The review preview uses the same renderer as the served page.
export const renderMarkdown = guidelineReviewText;

export function renderPreviews(entries: GuidelineEntry[], listed = entries): Map<string, string> {
  const files = new Map(entries.map(e => [e.slug + ".md", renderMarkdown(e)]));
  const rows = listed.map(e => ({ e, v: guidelineView(e, e.checked) }));
  const index = ["# " + PAGE_LIST,readerListIntro().value,
    ...rows.map(({e,v})=>readerListArticle(e,v,e.slug+".md").value),
    readerListMethod(listed,rows.map(r=>r.v)).value];
  files.set("README.md", index.join("\n\n") + "\n");
  return files;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const records = readGuidelineRecords();
  const entries = records.map(r => r.entry);
  if (process.argv[2] === "--hashes" || process.argv[2] === "--review") {
    const record = records.find(r => r.entry.slug === process.argv[3]);
    if (!record || process.argv.length !== 4) throw new Error("Provide exactly one guideline slug.");
    if (process.argv[2] === "--review") console.log(guidelineSharedReviewText(), guidelineOwnerReviewText(record.entry));
    else console.log(JSON.stringify(guidelineFingerprints(record), null, 2));
  } else {
  const listed = publishedGuidelines(undefined, undefined, records);
  const files = renderPreviews(entries, listed);
  mkdirSync(previewDir, { recursive: true });
  for (const name of readdirSync(previewDir)) if (!files.has(name)) throw new Error("Unexpected preview: " + name);
  for (const [name, contents] of files) writeFileSync(new URL(name, previewDir), contents);
  const output = process.argv[2];
  if (output) renderPublicExport(output, listed, entries);
  }
}

/** Export to a dedicated folder, removing previously generated held or removed pages. */
export function renderPublicExport(output: string, listed: GuidelineEntry[], all: GuidelineEntry[]) {
  mkdirSync(output, { recursive: true });
  const manifest = join(output, ".guideline-export.json");
  const previous: unknown = existsSync(manifest) ? JSON.parse(readFileSync(manifest,"utf8")) : [];
  if (!Array.isArray(previous) || !previous.every(n=>typeof n==="string"&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(n))) throw new Error("Invalid export manifest");
  const old = new Set([...previous, ...all.map(e=>e.slug)]);
  const filenames = new Set(["README.md","index.html",... [...old].flatMap(s=>[s+".md",s+".html"])]);
  // An unknown page in a legacy export can still be recognised by the renderer's
  // own markup. Refuse unrelated files rather than deleting them.
  for (const name of readdirSync(output)) {
    if (filenames.has(name)) continue;
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*\.(?:md|html)$/u.test(name)) continue;
    const content=readFileSync(join(output,name),"utf8");
    if (name.endsWith(".html") ? content.includes('class="guideline-preview"') : content.includes("## What the guideline says")&&content.includes("<h3>The full record</h3>")) filenames.add(name);
    else throw new Error("Unexpected page in guideline export: " + name);
  }
  for(const name of filenames) if(existsSync(join(output,name))) unlinkSync(join(output,name));
  for (const [name, contents] of renderPreviews(listed)) writeFileSync(join(output, name), contents);
  const standalone = (page: string) => page.replace('<link rel="stylesheet" href="/atlas/atlas.css">', () => "<style>" + ATLAS_CSS + GUIDELINE_CSS + "</style>");
  let index = renderGuidelineList(listed, new URLSearchParams(), listed[0]?.checked ?? "2000-01-01", new Set());
  for (const e of listed) {
    index = index.replaceAll('href="' + pathOf(e) + '"', 'href="' + e.slug + '.html"');
    const detail = renderGuideline(e, e.checked, false).replaceAll('href="/atlas/guidelines"', 'href="index.html"');
    writeFileSync(join(output, e.slug + ".html"), standalone(detail));
  }
  writeFileSync(join(output, "index.html"), standalone(index));
  writeFileSync(manifest,JSON.stringify(listed.map(e=>e.slug))+"\n");
}
