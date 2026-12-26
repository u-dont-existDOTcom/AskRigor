import type { AtlasGlanceRow, AtlasPagePlacement, AtlasPageReport, AtlasPageSource } from "@askrigor/evidence-repository";

import { HEALTH, healthPath, READER_HEALTH, SOCIETY_AND_HISTORY, SOCIETY_AND_HISTORY_PATH,
  type AtlasCategory, type AtlasSubcategory } from "./health-tree.js";
import { allShown, atlasReaderPlacement, byStrength, findingPlacementNumbers, markedGlanceRows, oncePerFinding,
  sourceIdentifierOf, type ShownFinding } from "./page-data.js";
import { opensYouTube, rowPassesPageGuard } from "./page-guard.js";
import { differenceRange } from "../difference-range.js";
import { findingList, findingPath, html, outOf100, page, sourceLink, unreviewedOnly, type AtlasPageReader } from "./pages.js";
import { SHARE_PATH, reportPath, reportShowable } from "./report-pages.js";

/**
 * The Health pages (owner answer 229a; plan docs/superpowers/plans/2026-11-03-atlas-reports-health-tree.md, section
 * 1): /atlas/health lists the subcategories with how many items each holds, and /atlas/health/<key> lists a
 * subcategory's items, checked first, then the stronger claims, then the newest. An item shows under the subcategory
 * its placement names: a publication by its P number, or an accepted finding by its F number.
 */

export interface AtlasHealthModel {
  category: { key: string; label: string };
  subcategories: Array<AtlasSubcategory & { count: number }>;
  /** Shown items that sit in no subcategory yet. */
  unplaced: number;
  readerLayout?: boolean;
}

export interface AtlasSubcategoryModel {
  category: { key: string; label: string };
  subcategory: AtlasSubcategory;
  findings: ShownFinding[];
  /** People's published reports placed here (owner answer 229a), newest first. */
  reports: AtlasPageReport[];
  filedElsewhere?: { findings: ShownFinding[]; reports: AtlasPageReport[] };
  /** The page's first section: the problem at a glance (owner, 3 Nov: GPT's scorecard, "make that prominent"). */
  glance: AtlasGlance;
}

/**
 * One row of a page at a glance, in the shape of the practitioner scorecard: what it is, its result with the
 * comparison it was measured against, its follow-up, and its limit. Built from a finding's declared fields alone, so
 * every language reads alike: a two-group result whose 95% range leaves out no difference (difference-range.ts) is a
 * controlled result, encouraging when the option did better on that outcome and failed when it did worse; a finding
 * declared a harm, or no effect, goes with what failed or harmed.
 */
export interface GlanceRow {
  /** A finding's publication, or null for a row the owner said yes to showing. */
  publicationNumber: string | null;
  claim: string;
  kind: "controlled" | "harm" | "no_effect" | "practitioner" | "programme" | "lead" | "failed";
  result: string | null;
  comparison: string | null;
  followUp: string | null;
  sure: string | null;
  appliesTo: string | null;
  /** A shown row's own limits and sources (the owner, 3 Nov: GPT's scorecard); empty for a finding's row. */
  limits: string | null;
  sources: readonly string[];
}

export interface AtlasGlance {
  encouraging: GlanceRow[];
  failed: GlanceRow[];
  reports: { count: number; worked: number; didNot: number };
}

const SURE_WORDS = { high: "Highly sure", moderate: "Moderately sure", low: "A little sure", very_low: "Very unsure" } as const;

export function glanceOf(findings: readonly ShownFinding[], reports: readonly AtlasPageReport[],
  shown: readonly AtlasGlanceRow[] = []): AtlasGlance {
  const encouraging: Array<GlanceRow & { size: number }> = [];
  const failed: GlanceRow[] = [];
  for (const finding of findings) {
    const base = { publicationNumber: finding.publicationNumber, claim: finding.claim,
      sure: finding.certainty === null ? null : SURE_WORDS[finding.certainty], appliesTo: finding.appliesTo,
      limits: null, sources: [] };
    let placed = false;
    for (const entry of finding.numbers) {
      const range = differenceRange({ option_events: entry.optionEvents, option_total: entry.optionTotal,
        comparator_events: entry.comparatorEvents, comparator_total: entry.comparatorTotal });
      if (!range.clear) continue;
      const better = entry.better === "more" ? range.difference > 0 : range.difference < 0;
      const row: GlanceRow = { ...base, kind: "controlled",
        result: `${entry.outcome}: ${outOf100(entry.optionEvents / entry.optionTotal)} out of 100 with ${entry.option} ` +
          `(${entry.optionEvents} of ${entry.optionTotal}) against ${outOf100(entry.comparatorEvents / entry.comparatorTotal)} ` +
          `out of 100 (${entry.comparatorEvents} of ${entry.comparatorTotal})`,
        comparison: entry.comparator, followUp: entry.followUp };
      if (better) encouraging.push({ ...row, size: Math.abs(range.difference) });
      else failed.push(row);
      placed = true;
      break;
    }
    if (placed) continue;
    if (finding.kind === "harm" || finding.direction === "harm") {
      failed.push({ ...base, kind: "harm", result: null, comparison: null, followUp: null });
    } else if (finding.direction === "no_effect") {
      failed.push({ ...base, kind: "no_effect", result: null, comparison: null, followUp: null });
    }
  }
  encouraging.sort((left, right) => right.size - left.size);
  // The rows the owner said yes to, after the computed ones of their kind, in the scorecard's classes' order.
  const curated = (row: AtlasGlanceRow): GlanceRow => ({ publicationNumber: null, claim: row.what, kind: row.rowClass,
    result: row.result, comparison: row.comparison, followUp: row.followUp, sure: null, appliesTo: null,
    limits: row.limits, sources: row.sources });
  const order = ["controlled", "practitioner", "programme", "lead"] as const;
  const shownEncouraging = shown.filter(({ rowClass }) => rowClass !== "failed")
    .sort((left, right) => order.indexOf(left.rowClass as typeof order[number]) -
      order.indexOf(right.rowClass as typeof order[number]));
  return {
    encouraging: [...encouraging.map(({ size: _size, ...row }) => row), ...shownEncouraging.map(curated)],
    failed: [...failed, ...shown.filter(({ rowClass }) => rowClass === "failed").map(curated)],
    reports: { count: reports.length, worked: reports.reduce((sum, report) => sum + report.answers.worked, 0),
      didNot: reports.reduce((sum, report) => sum + report.answers.didNot, 0) },
  };
}

interface ItemPlaces {
  home: string | undefined;
  alsoIn: string[];
  placed: boolean;
}

interface Placed {
  findings: Array<{ finding: ShownFinding; places: ItemPlaces }>;
  reports: Array<{ report: AtlasPageReport; places: ItemPlaces }>;
  glanceRows: AtlasGlanceRow[];
}

function itemPlaces(numbers: readonly string[], placements: ReadonlyMap<string, AtlasPagePlacement>,
  category: AtlasCategory, readerLayout: boolean): ItemPlaces {
  if (readerLayout) {
    const placement = atlasReaderPlacement(numbers, placements);
    return {
      home: placement?.home.categoryKey === category.key ? placement.home.key : undefined,
      alsoIn: (placement?.alsoIn ?? []).filter(({ categoryKey }) => categoryKey === category.key).map(({ key }) => key),
      placed: placement !== undefined,
    };
  }
  const home = numbers.map((number) => placements.get(number)).find((placement) =>
    placement?.categoryKey === category.key && category.subcategories.some(({ key }) => key === placement.subcategoryKey));
  return { home: home?.subcategoryKey, alsoIn: [], placed: home !== undefined };
}

async function placedItems(source: AtlasPageSource, category: AtlasCategory, readerLayout: boolean): Promise<Placed> {
  return await source.read(async (reads) => {
    const placements = new Map((await reads.listPlacements({ alsoIn: readerLayout }))
      .map((placement) => [placement.itemNumber, placement]));
    const shown: ShownFinding[] = [];
    for await (const finding of allShown(reads)) shown.push(finding);
    const placesFor = (numbers: readonly string[]) => itemPlaces(numbers, placements, category, readerLayout);
    return {
      findings: oncePerFinding(shown).map((finding) => ({ finding, places: placesFor(findingPlacementNumbers(finding)) })),
      reports: (await reads.listReports()).filter(reportShowable)
        .map((report) => ({ report, places: placesFor([report.publicId]) })),
      // Atlas Release B, while the mark is on: the owner's curated rows are read like findings (Codex's second review).
      glanceRows: await markedGlanceRows(reads, (await reads.listGlanceRows(readerLayout))
        .filter(({ categoryKey }) => categoryKey === category.key).filter(glanceRowShowable)),
    };
  });
}

/**
 * Whether a glance row leaves the page servable: each of its texts and sources, as a page would write it, and each
 * source the page links that isn't a study's identifier by the host a browser opens (the reviews of #422, third and
 * fourth rounds). A row that doesn't is left out, so that no stored text or link stops the whole page; the page's last
 * check stays.
 */
function glanceRowShowable(row: AtlasGlanceRow): boolean {
  return rowPassesPageGuard(row) &&
    row.sources.every((source) => sourceIdentifierOf(source) !== undefined || !opensYouTube(source));
}

export async function loadAtlasHealth(source: AtlasPageSource, readerLayout = false): Promise<AtlasHealthModel> {
  const category = readerLayout ? READER_HEALTH : HEALTH;
  const placed = await placedItems(source, category, readerLayout);
  const counts = new Map<string, number>();
  let unplaced = 0;
  for (const { places } of [...placed.findings, ...placed.reports]) {
    if (!places.placed) unplaced += 1;
    for (const key of [places.home, ...places.alsoIn]) {
      if (key !== undefined) counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  // Reader-on rows are items in their own right: a page with only a curated row must be reachable.
  if (readerLayout) for (const row of placed.glanceRows) {
    if (category.subcategories.some(p=>p.key===row.subcategoryKey))
      counts.set(row.subcategoryKey,(counts.get(row.subcategoryKey) ?? 0)+1);
  }
  return {
    category: { key: category.key, label: category.label },
    subcategories: category.subcategories.map((entry) => ({ ...entry, count: counts.get(entry.key) ?? 0 })),
    unplaced,
    ...(readerLayout ? { readerLayout: true } : {}),
  };
}

/** A category with nothing in it yet still has a page. */
export async function loadAtlasSubcategory(source: AtlasPageSource, subcategoryKey: string, readerLayout = false,
  category = readerLayout ? READER_HEALTH : HEALTH): Promise<AtlasSubcategoryModel | undefined> {
  const subcategory: AtlasSubcategory | undefined = category === SOCIETY_AND_HISTORY ? { key: category.key, label: category.label }
    : category.subcategories.find(({ key }) => key === subcategoryKey);
  if (subcategory === undefined) return undefined;
  const order = (left: ShownFinding, right: ShownFinding) =>
    Number(left.status.kind === "unreviewed") - Number(right.status.kind === "unreviewed") ||
    byStrength(left, right) ||
    Date.parse(right.publishedAt) - Date.parse(left.publishedAt);
  const placed = await placedItems(source, category, readerLayout);
  const findingsFor = (matches: (places: ItemPlaces) => boolean) =>
    placed.findings.filter(({ places }) => matches(places)).map(({ finding }) => finding).sort(order);
  const reportsFor = (matches: (places: ItemPlaces) => boolean) =>
    placed.reports.filter(({ places }) => matches(places)).map(({ report }) => report);
  // First place in each group, preserving home then slot order. Society is a group of its own.
  const sameGroup = new Set(readerLayout && category !== SOCIETY_AND_HISTORY
    ? category.subcategories.filter(({ group }) => group === subcategory.group).map(({ key }) => key)
    : [subcategoryKey]);
  const own = ({ home, alsoIn }: ItemPlaces) => {
    if (!readerLayout || (home !== undefined && sameGroup.has(home))) return home === subcategoryKey;
    return alsoIn.find((key) => sameGroup.has(key)) === subcategoryKey;
  };
  const elsewhere = (places: ItemPlaces) => places.alsoIn.includes(subcategoryKey) && !own(places);
  const findings = findingsFor(own);
  const reports = reportsFor(own);
  return { category: { key: category.key, label: category.label }, subcategory, findings, reports,
    ...(readerLayout ? { filedElsewhere: { findings: findingsFor(elsewhere), reports: reportsFor(elsewhere) } } : {}),
    glance: glanceOf(findings, reports, placed.glanceRows.filter((row) => row.subcategoryKey === subcategoryKey)) };
}

const itemsWord = (count: number) => count === 1 ? "1 item" : `${count} items`;

export function renderAtlasHealth(model: AtlasHealthModel, reader?: AtlasPageReader): string {
  const item = (entry: AtlasHealthModel["subcategories"][number]) => entry.count === 0
    ? html`<li>${entry.label} <span class="meta">(nothing yet)</span></li>`
    : html`<li><a href="${healthPath(entry.key)}">${entry.label}</a> <span class="meta">(${itemsWord(entry.count)})</span></li>`;
  if (model.readerLayout === true) {
    const list = (group: AtlasSubcategory["group"]) => html`<ul class="category-list">${model.subcategories
      .filter((entry) => entry.group === group).map(item)}</ul>`;
    return page({ path: healthPath(), title: `${model.category.label} | AskRigor Atlas`, current: "health", reader,
      description: "Health findings and people’s own reports in the AskRigor Atlas, by problem or by kind of treatment, test or exposure.",
      body: html`<h1>${model.category.label}</h1>
<p>Browse health findings and people’s reports by problem or by kind. <a href="${SHARE_PATH}">Share what worked for you</a>.</p>
<h2>By problem</h2>
${list("problem")}
<h2>By kind</h2>
${list("kind")}
<h2>Other categories</h2>
<p><a href="${SOCIETY_AND_HISTORY_PATH}">${SOCIETY_AND_HISTORY.label}</a></p>
${model.unplaced === 0 ? "" : html`<p class="meta">${itemsWord(model.unplaced)} ${model.unplaced === 1 ? "isn’t" : "aren’t"} placed yet. <a href="/atlas/findings">Browse all findings</a>.</p>`}` });
  }

  return page({ path: healthPath(), title: `${model.category.label} | AskRigor Atlas`, current: "health", reader,
    description: "Every health finding in the AskRigor Atlas, each under one subcategory.",
    body: html`<h1>${model.category.label}</h1>
<p>Every health item on the Atlas sits under one of these, by the problem it is about: checked findings, and people’s own reports with the research around them. <a href="${SHARE_PATH}">Share what worked for you</a>.</p>
<ul class="category-list">${model.subcategories.map(item)}</ul>
${model.unplaced === 0 ? "" : html`<p class="meta">${itemsWord(model.unplaced)} ${model.unplaced === 1 ? "isn’t" : "aren’t"} placed yet. <a href="/atlas/findings">Browse all findings</a>.</p>
`}` });
}

function reportList(reports: AtlasPageReport[]) {
  return html`<ul class="report-list">${reports.map((report) => html`<li><a href="${reportPath(report.publicId)}">${report.text.tried} for ${report.text.problem}</a> <span class="meta">(${report.answers.worked} worked for them too, ${report.answers.didNot} didn’t)</span></li>`)}</ul>`;
}

export function renderAtlasSubcategory(model: AtlasSubcategoryModel, reader?: AtlasPageReader): string {
  const health = model.category.key === HEALTH.key;
  const elsewhere = model.filedElsewhere;
  const hasElsewhere = elsewhere !== undefined && (elsewhere.findings.length !== 0 || elsewhere.reports.length !== 0);
  const glance = glanceSection(model.glance);
  return page({ path: health ? healthPath(model.subcategory.key) : SOCIETY_AND_HISTORY_PATH,
    title: `${model.subcategory.label} | AskRigor Atlas`,
    omitMedicalAdvice: model.category.key === SOCIETY_AND_HISTORY.key && model.subcategory.key === SOCIETY_AND_HISTORY.key,
    // Reports are checked by an AI only, so a page of them alone stays out of search engines too.
    ...(health ? { current: "health" as const } : {}), reader,
    noindex: unreviewedOnly([...model.findings, ...(elsewhere?.findings ?? [])]),
    description: `${model.subcategory.label}: findings in the AskRigor Atlas.`,
    body: html`<p class="meta">${health ? html`<a href="${healthPath()}">${model.category.label}</a>`
      : html`<a href="/atlas">Atlas</a>`}</p>
<h1>${model.subcategory.label}</h1>
${glance}
${model.findings.length === 0 && model.reports.length === 0 && !hasElsewhere && glance === "" ? html`<p>Nothing is here yet.</p>` : ""}
${model.reports.length === 0 ? "" : html`<h2>People’s reports</h2>
<p class="meta">Each is one person’s experience in their words, checked by an AI, with the research around it.</p>
${reportList(model.reports)}
`}${model.findings.length === 0 ? "" : html`<h2>Findings</h2>
<p>Checked findings come first, then the stronger claims.</p>
${findingList(model.findings)}`}
${hasElsewhere ? html`<h2>Also about this, filed elsewhere</h2>
${elsewhere.reports.length === 0 ? "" : html`<h3>People’s reports</h3>
${reportList(elsewhere.reports)}`}
${elsewhere.findings.length === 0 ? "" : html`<h3>Findings</h3>
${findingList(elsewhere.findings)}`}
` : ""}${health ? html`<p><a href="${SHARE_PATH}">Share what worked for you</a></p>` : ""}` });
}

const KIND_LINES = {
  controlled: "A controlled comparison", harm: "A harm", no_effect: "No effect found",
  practitioner: "A named practitioner’s published results", programme: "A programme’s results",
  lead: "A historical lead worth chasing", failed: "Failed or harmed",
} as const;

/** A shown row's source, linked: a study by its identifier, otherwise its https address. */
function sourceItem(source: string) {
  const identifier = sourceIdentifierOf(source);
  const link = identifier === undefined ? undefined : sourceLink(identifier);
  if (link !== undefined) return html`<a href="${link.href}">${link.text}</a>`;
  return html`<a href="${source}" rel="nofollow noopener noreferrer">${new URL(source).hostname.replace(/^www\./u, "")}</a>`;
}

function glanceRow(row: GlanceRow) {
  const parts = [
    ...(row.result === null ? [] : [html`${row.result}`]),
    ...(row.comparison === null ? [] : [html`Compared with ${row.comparison}`]),
    ...(row.followUp === null ? [] : [html`Followed for ${row.followUp}`]),
    ...(row.sure === null ? [] : [html`${row.sure}`]),
    ...(row.appliesTo === null ? [] : [html`For ${row.appliesTo}`]),
  ];
  return html`<li><p><span class="badge">${KIND_LINES[row.kind]}</span> ${row.publicationNumber === null ? html`${row.claim}`
    : html`<a href="${findingPath(row.publicationNumber)}">${row.claim}</a>`}</p>
${parts.length === 0 ? "" : html`<p class="meta">${parts.map((part, index) => index === 0 ? part : html` · ${part}`)}</p>`}
${row.limits === null ? "" : html`<p class="meta">What keeps it from proving more: ${row.limits}</p>`}
${row.sources.length === 0 ? "" : html`<p class="meta">Sources: ${row.sources.map((source, index) => index === 0
      ? sourceItem(source) : html`, ${sourceItem(source)}`)}</p>`}</li>`;
}

/** The problem at a glance: encouraging results first, then what failed or harmed, then people's reports. */
function glanceSection(glance: AtlasGlance) {
  if (glance.encouraging.length === 0 && glance.failed.length === 0 && glance.reports.count === 0) return "";
  return html`<section class="glance" aria-labelledby="at-a-glance"><h2 id="at-a-glance">At a glance</h2>
<p class="meta">Results with a clear difference between two groups, each with what it was compared with, how long it was followed and how sure AskRigor is; then what failed or harmed.</p>
<h3>Encouraging results</h3>
${glance.encouraging.length === 0 ? html`<p>None with a clear difference yet.</p>`
    : html`<ul class="glance-list">${glance.encouraging.map(glanceRow)}</ul>`}
<h3>What failed or harmed</h3>
${glance.failed.length === 0 ? html`<p>Nothing yet.</p>` : html`<ul class="glance-list">${glance.failed.map(glanceRow)}</ul>`}
${glance.reports.count === 0 ? "" : html`<p>People’s reports here: ${glance.reports.count}. ${glance.reports.worked} ${glance.reports.worked === 1 ? "person said" : "people said"} one worked for them too; ${glance.reports.didNot} said it didn’t.</p>`}
</section>
`;
}

