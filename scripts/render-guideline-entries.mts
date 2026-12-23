import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { readGuidelines } from "../apps/research-mcp/src/atlas/guidelines/catalog.js";
import { MARK, MARK_NOTE } from "../apps/research-mcp/src/atlas/guidelines/derive.js";
import type { GuidelineEntry } from "../apps/research-mcp/src/atlas/guidelines/entry.js";
import { readerTitle, readerListRow } from "../apps/research-mcp/src/atlas/guidelines/reader-first.js";
import { COMPARISON_COLUMNS, COMPARISON_NOTE, COMPARISON_TITLE, comparisons, guidelineView, markExplanation, PAGE_LIST, pathOf } from "../apps/research-mcp/src/atlas/guidelines/view.js";

import { listAboutCopy, listTwelveCopy, REPORTING_YEARS, timingRuleCopy, ownershipRuleCopy, SCALE_INTRO, SCALE_TITLE, methodNote } from "../apps/research-mcp/src/atlas/guidelines/reader-copy.js";
import { GUIDELINE_CSS, readerFirstSections, moreDetail, renderGuideline, renderGuidelineList, scale, stepTitle } from "../apps/research-mcp/src/atlas/guideline-pages.js";

import { ATLAS_CSS } from "../apps/research-mcp/src/atlas/pages.js";

export const previewDir = new URL("../docs/research/trustworthy-guidelines/pilot/", import.meta.url);
// Only the renderer creates markup. Record text remains literal even in GFM.
const literal = (s: string) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
  .replace(/[\\`*_[\]|]/gu, "\\$&").replaceAll("\r\n", "\n");
const md = (s: string) => literal(s).replace(/\s+/gu, " ").trim();
const link = (s: string, url: string) => `[${md(s)}](<${url.replaceAll(">", "%3E")}>)`;
// Keep native Markdown headings and prose. Embedded HTML supplies the same accessible
// lists, disclosures and exact source quotations as the served page.
export function renderMarkdown(e: GuidelineEntry) {
  const v = guidelineView(e, e.checked);
  const blocks = ["# " + md(readerTitle(e))];
  for (const s of readerFirstSections(e,v)) blocks.push("## " + s.title,s.body.value);
  blocks.push(moreDetail(e,v).value);
  return blocks.join("\n\n").trimEnd() + "\n";
}

export function renderPreviews(entries: GuidelineEntry[]): Map<string, string> {
  const files = new Map(entries.map(e => [e.slug + ".md", renderMarkdown(e)]));
  const rows = entries.map(e => ({ e, v: guidelineView(e, e.checked) }));
  const note = markExplanation(rows.map(r => r.v));
  const index = ["# " + PAGE_LIST, listAboutCopy(), REPORTING_YEARS + " " + timingRuleCopy(), listTwelveCopy(), methodNote(entries), ...(note ? [note] : []), "## " + SCALE_TITLE, SCALE_INTRO + " " + ownershipRuleCopy(), scale().value,
    ...rows.flatMap(({e,v})=>{
      const row=readerListRow(e,v);
      return ["## "+md(row.title),md(row.maker),md(row.advice),"**In short**",...row.summary.map(l=>md(l.text)),
        "**Result:** "+md(row.result)+(v.mark?" · "+md(MARK):""),link("Read the full page",e.slug+".md")];
    }),
    "## " + COMPARISON_TITLE, COMPARISON_NOTE,
    [COMPARISON_COLUMNS, ["---", "---:", "---:", "---:", "---:"], ...comparisons(entries)]
      .map(row => "| " + row.join(" | ") + " |").join("\n")];
  files.set("README.md", index.join("\n\n") + "\n");
  return files;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const entries = readGuidelines();
  const files = renderPreviews(entries);
  mkdirSync(previewDir, { recursive: true });
  for (const name of readdirSync(previewDir)) if (!files.has(name)) throw new Error("Unexpected preview: " + name);
  for (const [name, contents] of files) writeFileSync(new URL(name, previewDir), contents);
  const output = process.argv[2];
  if (output) {
    mkdirSync(output, { recursive: true });
    for (const [name, contents] of files) writeFileSync(join(output, name), contents);
    const standalone = (page: string) => page.replace('<link rel="stylesheet" href="/atlas/atlas.css">', () => "<style>" + ATLAS_CSS + GUIDELINE_CSS + "</style>");
    const index = renderGuidelineList(entries, new URLSearchParams(), entries[0]!.checked, new Set());
    let localIndex = index;
    for (const e of entries) {
      localIndex = localIndex.replaceAll('href="' + pathOf(e) + '"', 'href="' + e.slug + '.html"');
      const detail = renderGuideline(e, e.checked, false).replaceAll('href="/atlas/guidelines"', 'href="index.html"');
      writeFileSync(join(output, e.slug + ".html"), standalone(detail));
    }
    writeFileSync(join(output, "index.html"), standalone(localIndex));
  }
}
