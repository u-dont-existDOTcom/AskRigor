import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { escapeHtml } from "../apps/research-mcp/src/atlas/page-guard.js";
import { pathToFileURL } from "node:url";
import { readGuidelines } from "../apps/research-mcp/src/atlas/guidelines/catalog.js";
import { derive, INTRO, MARK_NOTE, MONEY_QUESTION, STUDY_QUESTION, type Scenario } from "../apps/research-mcp/src/atlas/guidelines/derive.js";
import type { GuidelineEntry } from "../apps/research-mcp/src/atlas/guidelines/entry.js";
import { EMPTY_SECTION, guidelineView, PAGE_LIST, PEOPLE_NOTE, sourceAccess, sourceDepth, type Line } from "../apps/research-mcp/src/atlas/guidelines/view.js";

export const previewDir = new URL("../docs/research/trustworthy-guidelines/pilot/", import.meta.url);
// Only the renderer creates markup. Record text remains literal even in GFM.
const literal = (s: string) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
  .replace(/[\\`*_[\]|]/gu, "\\$&").replaceAll("\r\n", "\n");
const md = (s: string) => literal(s).replace(/\s+/gu, " ").trim();
const link = (s: string, url: string) => `[${md(s)}](<${url.replaceAll(">", "%3E")}>)`;
const row = (e: GuidelineEntry, l: Line, page = "") => md(l.text) + l.refs.map(id => {
  const s = e.sources[id]!;
  return " " + link(s.page, page + "#src-" + encodeURIComponent(id));
}).join("");

function resultLines(e: GuidelineEntry, v: ReturnType<typeof guidelineView>, page = "") {
  return [...(v.mark ? [] : [md(v.summary)]), ...v.reasons.map(reason => "- " + md(reason)),
    "**" + md(v.position) + "**", ...v.explanation.map(l => row(e, l, page)), ...(v.mark ? [md(v.summary), MARK_NOTE] : []), v.disclaimer];
}

export function renderMarkdown(e: GuidelineEntry) {
  const v = guidelineView(e, e.checked);
  const lines = [`# ${md(e.title)}`, INTRO, ...resultLines(e, v),
    md(v.details), "> " + literal(v.wording).replaceAll("\n", "\n> "), link("Original guideline", e.url) + " " + row(e, { text: "", refs: e.recommendationRefs }),
    ...(e.translation ? [md("Translation by " + e.translation.by + ": " + e.translation.text)] : []),
    md(v.applicability), `${MONEY_QUESTION} **${v.industry}**`, md(v.moneyBasis),
    `${STUDY_QUESTION} **${v.ranStudy}**`, v.dates];
  for (const section of v.sections) {
    lines.push("## " + section.title);
    if ("members" in section) {
      lines.push(section.members.length ? PEOPLE_NOTE : EMPTY_SECTION);
      for (const member of section.members) {
        lines.push(`<details><summary>${escapeHtml(member.summary)}</summary>`,
          member.lines.map(l => "- " + row(e, l)).join("\n"), "</details>");
      }
    } else lines.push(section.lines.length ? section.lines.map(l => "- " + row(e, l)).join("\n") : EMPTY_SECTION);
  }
  lines.push("## Source quotations", "<details><summary>Read the source quotations</summary>", ...Object.entries(e.sources).map(([id, s]) =>
    `<a id="src-${encodeURIComponent(id)}"></a>\n\n${s.quote === null ? "" : "“" + literal(s.quote) + "” "}${link(s.page, s.url)}` +
    `${s.makerUrl ? " · " + link("Publisher’s source", s.makerUrl) : ""} · ${sourceAccess[s.access]} · ${sourceDepth[s.depth]} · checked ${s.date}.`), "</details>");
  return lines.join("\n\n").trimEnd() + "\n";
}

function sensitivity(entries: GuidelineEntry[], scenario: Scenario, title: string) {
  let mark = 0, step = 0, either = 0, uncertain = 0;
  for (const e of entries) {
    const base = derive(e, e.checked);
    const other = derive(e, e.checked, scenario);
    if (base.mark !== other.mark) mark++;
    if (base.step !== other.step) step++;
    if (base.mark !== other.mark || base.step !== other.step) either++;
    if (!base.step || !other.step || base.industry === "Can't tell" || other.industry === "Can't tell" ||
        other.ranStudy === "Can't tell" || (scenario === "wider" && !e.coverage.wider.complete)) uncertain++;
  }
  return `| ${title} | ${mark} | ${step} | ${either} | ${uncertain} |`;
}

export function renderPreviews(entries: GuidelineEntry[]): Map<string, string> {
  const files = new Map(entries.map(e => [e.slug + ".md", renderMarkdown(e)]));
  const index = ["# " + PAGE_LIST, "Each result shows what AskRigor found on the day it checked the advice.", INTRO,
    ...entries.flatMap(e => {
      const v = guidelineView(e, e.checked);
      return ["## " + link(e.title, e.slug + ".md"),
        `${md(e.issuer)} · ${md(e.topic)} · ${md(e.country)} · ${v.dates}`,
        ...resultLines(e, v, e.slug + ".md")];
    }),
    "## How would different rules change the results?", "Each row changes one rule and counts how many results change. If records are missing, a result can stay the same. The last column counts recommendations where either set of rules leaves a question about the panel or its place on the scale unanswered.",
    ["| Rule tried | Mark changed | Level changed | Mark or level changed | Still missing information in either check |", "| --- | ---: | ---: | ---: | ---: |",
      sensitivity(entries, "threeYears", "Count payments in the three years before publication"),
      sensitivity(entries, "employer", "Count payments to an employer as payments to the person"),
      sensitivity(entries, "wider", "Withhold the mark for other personal interests or earlier advice from the publisher")].join("\n")];
  files.set("README.md", index.join("\n\n") + "\n");
  return files;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const files = renderPreviews(readGuidelines());
  mkdirSync(previewDir, { recursive: true });
  for (const name of readdirSync(previewDir)) if (!files.has(name)) throw new Error("Unexpected preview: " + name);
  for (const [name, contents] of files) writeFileSync(new URL(name, previewDir), contents);
}
