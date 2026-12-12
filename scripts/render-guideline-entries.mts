import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { readGuidelines } from "../apps/research-mcp/src/atlas/guidelines/catalog.js";
import { derive, type Scenario } from "../apps/research-mcp/src/atlas/guidelines/derive.js";
import type { GuidelineEntry } from "../apps/research-mcp/src/atlas/guidelines/entry.js";
import { guidelineView, moneyQuestion, type Line } from "../apps/research-mcp/src/atlas/guidelines/view.js";

export const previewDir = new URL("../docs/research/trustworthy-guidelines/pilot/", import.meta.url);
// Only the renderer creates markup. Record text remains literal even in GFM.
const md = (s: string) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
  .replace(/[\\`*_[\]|]/gu, "\\$&").replace(/\s+/gu, " ").trim();
const link = (s: string, url: string) => `[${md(s)}](<${url.replaceAll(">", "%3E")}>)`;
const row = (e: GuidelineEntry, l: Line, page = "") => md(l.text) + l.refs.map(id => {
  const s = e.sources[id]!;
  return " " + link(s.page, page + "#src-" + encodeURIComponent(id));
}).join("");

function resultLines(e: GuidelineEntry, v: ReturnType<typeof guidelineView>, page = "") {
  return [...(v.mark ? [] : [md(v.summary)]), ...v.reasons.map(reason => "- " + md(reason)),
    "**" + md(v.position) + "**", ...v.explanation.map(l => row(e, l, page)), ...(v.mark ? [md(v.summary)] : []), v.disclaimer];
}

export function renderMarkdown(e: GuidelineEntry) {
  const v = guidelineView(e, e.checked);
  const lines = [`# ${md(e.title)}`, ...resultLines(e, v),
    md(v.details), "> " + md(v.wording), link("Original guideline", e.url) + " " + row(e, { text: "", refs: e.recommendationRefs }),
    ...(e.translation ? [md("Translation by " + e.translation.by + ": " + e.translation.text)] : []),
    md(v.applicability), `${moneyQuestion} **${v.industry}**`, md(v.moneyBasis),
    `Did a panel member run or pay for a study weighed here? **${v.ranStudy}**`, v.dates];
  for (const s of v.sections) lines.push("## " + s.title, s.lines.length ? s.lines.map(l => "- " + row(e, l)).join("\n")
    : "No record entered.");
  lines.push("## Source quotations", ...Object.entries(e.sources).map(([id, s]) =>
    `<a id="src-${encodeURIComponent(id)}"></a>

${s.quote === null ? "" : "“" + md(s.quote) + "” "}${s.access === "labelled copy" ? "Copy read at " : ""}${link(s.page, s.url)}` +
    `${s.makerUrl ? " · " + link("Maker’s record", s.makerUrl) : ""} · ${s.access} · ${s.depth} · checked ${s.date}.`));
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
  const index = ["# Checked guideline recommendations", "Review previews · status at each entry’s check date. Open an entry for its recommendation, quotations, people, funders and access gaps.",
    ...entries.flatMap(e => {
      const v = guidelineView(e, e.checked);
      return ["## " + link(e.title, e.slug + ".md"),
        `${md(e.issuer)} · ${md(e.topic)} · ${md(e.country)} · ${v.timing}`,
        ...resultLines(e, v, e.slug + ".md")];
    }),
    "## Alternative thresholds", "Changes in what these public records can show, each alternative applied independently to the same entries. An unchanged mark status or grey step can reflect missing evidence. The last column counts entries with a panel answer or scale position unresolved in either comparison.",
    ["| Alternative | Marks changed | Scale positions changed | Either changed | Incomplete comparisons |", "| --- | ---: | ---: | ---: | ---: |",
      sensitivity(entries, "threeYears", "Fixed three years before publication"),
      sensitivity(entries, "employer", "Employer money counted as personal"),
      sensitivity(entries, "wider", "Wider interests among decision makers withhold the mark")].join("\n")];
  files.set("README.md", index.join("\n\n") + "\n");
  return files;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const files = renderPreviews(readGuidelines());
  mkdirSync(previewDir, { recursive: true });
  for (const name of readdirSync(previewDir)) if (!files.has(name)) throw new Error("Unexpected preview: " + name);
  for (const [name, contents] of files) writeFileSync(new URL(name, previewDir), contents);
}
