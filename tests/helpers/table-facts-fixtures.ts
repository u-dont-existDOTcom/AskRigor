/**
 * Invented tables and articles for the W48 table-facts tests. Every number and word here is made up; the markup is
 * ordinary JATS with no custom attribute.
 */
import { createHash } from "node:crypto";

import { syntheticBody } from "./synthetic-full-text.js";

export type Cell = string | {
  text: string;
  th?: boolean;
  colspan?: number;
  rowspan?: number;
  /** Extra markup inside the cell, after the text (footnote links and the like). */
  inner?: string;
  raw?: boolean;
};

export function escapeXml(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function cellXml(cell: Cell, header: boolean): string {
  const spec = typeof cell === "string" ? { text: cell } : cell;
  const tag = spec.th ?? header ? "th" : "td";
  const attributes = `${spec.colspan === undefined ? "" : ` colspan="${spec.colspan}"`}` +
    `${spec.rowspan === undefined ? "" : ` rowspan="${spec.rowspan}"`}`;
  const text = spec.raw === true ? spec.text : escapeXml(spec.text);
  return `<${tag}${attributes}>${text}${spec.inner ?? ""}</${tag}>`;
}

function rowsXml(rows: readonly Cell[][], header: boolean): string {
  return rows.map((row) => `<tr>${row.map((cell) => cellXml(cell, header)).join("")}</tr>`).join("");
}

export interface TableSpec {
  id?: string;
  label?: string;
  caption?: string;
  head?: Cell[][];
  /** One array of rows per tbody. */
  bodies: Cell[][][];
  notes?: string;
  /** Markup put inside the table-wrap instead of a table (an image-only table, an OASIS table). */
  replaceTable?: string;
}

export function tableWrap(spec: TableSpec): string {
  const table = spec.replaceTable ??
    `<table>${spec.head === undefined ? "" : `<thead>${rowsXml(spec.head, true)}</thead>`}` +
    spec.bodies.map((rows) => `<tbody>${rowsXml(rows, false)}</tbody>`).join("") + "</table>";
  return `<table-wrap${spec.id === undefined ? "" : ` id="${spec.id}"`}>` +
    `${spec.label === undefined ? "" : `<label>${escapeXml(spec.label)}</label>`}` +
    `${spec.caption === undefined ? "" : `<caption><p>${escapeXml(spec.caption)}</p></caption>`}` +
    table + (spec.notes ?? "") + "</table-wrap>";
}

export interface ArticleSpec {
  pmcid?: string;
  doi?: string;
  title?: string;
  /** Table-wraps in the Results section. */
  tables: string[];
  /** Markup appended to the article: back matter, floats-group. */
  back?: string;
  floats?: string;
  /** Repeat the generated body this many times (longer papers). */
  bodyRepeat?: number;
}

export function jatsArticle(spec: ArticleSpec): string {
  const pmcid = spec.pmcid ?? "PMC1234567";
  const doi = spec.doi ?? "10.1234/table.facts";
  const paragraphs = (label: string) => Array.from({ length: spec.bodyRepeat ?? 1 }, () => syntheticBody(label))
    .join("\n").split("\n").map((line) => `<p>${escapeXml(line)}</p>`).join("");
  return `<?xml version="1.0" encoding="UTF-8"?>
<article article-type="research-article"><front><article-meta>
<article-id pub-id-type="pmcid">${pmcid}</article-id>
<article-id pub-id-type="doi">${doi}</article-id>
<title-group><article-title>${escapeXml(spec.title ?? "Synthetic table facts study")}</article-title></title-group>
<abstract><p>Synthetic abstract only.</p></abstract>
</article-meta></front>
<body><sec><title>Methods</title>${paragraphs("methods")}</sec>
<sec><title>Results</title>${paragraphs("results")}${spec.tables.join("")}</sec></body>
${spec.back ?? ""}${spec.floats ?? ""}</article>`;
}

export const SOURCE = {
  content_sha256: createHash("sha256").update("synthetic table facts source").digest("hex"),
  url: "https://europepmc.org/article/PMC/PMC1234567",
  source_class: "repository",
  format: "jats_xml"
} as const;

/** Rows become columns: the same table turned. */
export function transpose(rows: Cell[][]): Cell[][] {
  const width = Math.max(...rows.map((row) => row.length));
  return Array.from({ length: width }, (_, column) => rows.map((row) => row[column] ?? ""));
}

/**
 * The same table turned, for the tests' row orientation: every cell moves from (row, column) to (column, row) with its
 * row and column spans swapped. The table's label columns (the first `labelColumns` columns) become its header rows, and
 * its header rows become header columns (th) to the left of the data. One tbody only: a turned row group would be a
 * column group, which a table writes with colgroup, not tbody.
 */
export function turned(spec: TableSpec, labelColumns = 1): TableSpec {
  if (spec.replaceTable !== undefined || spec.bodies.length !== 1) throw new Error("turned() takes one plain tbody");
  const head = spec.head ?? [];
  const rows = [...head.map((row) => ({ row, header: true })), ...spec.bodies[0]!.map((row) => ({ row, header: false }))];
  interface Placed { row: number; column: number; cell: Exclude<Cell, string>; header: boolean }
  const placed: Placed[] = [];
  const taken = new Set<string>();
  rows.forEach(({ row, header }, rowIndex) => {
    let column = 0;
    for (const raw of row) {
      while (taken.has(`${rowIndex},${column}`)) column += 1;
      const cell = typeof raw === "string" ? { text: raw } : raw;
      const rowspan = cell.rowspan ?? 1;
      const colspan = cell.colspan ?? 1;
      for (let r = rowIndex; r < rowIndex + rowspan; r += 1) {
        for (let c = column; c < column + colspan; c += 1) taken.add(`${r},${c}`);
      }
      placed.push({ row: rowIndex, column, cell, header: header || cell.th === true });
      column += colspan;
    }
  });
  const width = Math.max(0, ...placed.map(({ column, cell }) => column + (cell.colspan ?? 1)));
  const turnedRows: Cell[][] = Array.from({ length: width }, () => []);
  for (const { row, column, cell, header } of [...placed].sort((a, b) => a.row - b.row)) {
    const { rowspan, colspan, th: _th, ...rest } = cell;
    turnedRows[column]!.push({ ...rest, ...(colspan === undefined ? {} : { rowspan: colspan }),
      ...(rowspan === undefined ? {} : { colspan: rowspan }), ...(header || column < labelColumns ? { th: true } : {}) });
  }
  return { ...spec, head: turnedRows.slice(0, labelColumns), bodies: [turnedRows.slice(labelColumns)] };
}

/** A seeded generator (mulberry32) for invariant tests. */
export function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The same table as ordinary HTML: the table-wrap becomes a figure whose figcaption holds the label and caption, a
 * footnote link (xref to an fn) becomes an in-page link to the note's element, and the table markup stays as it is (JATS
 * uses the XHTML table model).
 */
export function htmlFromTableWrap(xml: string): string {
  return xml
    .replace(/<table-wrap-foot>([\s\S]*?)<\/table-wrap-foot>/gu, (_whole, foot: string) =>
      `<div>${foot.replace(/<fn id="([^"]+)">/gu, "<div id=\"$1\">").replaceAll("</fn>", "</div>")
        .replace(/<label>([\s\S]*?)<\/label>/gu, "<span>$1</span>")}</div>`)
    .replace(/<table-wrap(\s+id="[^"]*")?>/gu, "<figure$1>")
    .replaceAll("</table-wrap>", "</figure>")
    .replace(/<label>([\s\S]*?)<\/label>(?:<caption><p>([\s\S]*?)<\/p><\/caption>)?/gu,
      (_whole, label: string, caption: string | undefined) => `<figcaption>${label}${caption === undefined ? "" : ` ${caption}`}</figcaption>`)
    .replace(/<caption><p>([\s\S]*?)<\/p><\/caption>/gu, "<figcaption>$1</figcaption>")
    .replace(/<xref ref-type="table-fn" rid="([^"]+)">([\s\S]*?)<\/xref>/gu, "<a href=\"#$1\">$2</a>");
}

export interface HtmlPageSpec {
  doi?: string;
  title?: string;
  /** HTML tables (or figures holding them) in the Results section. */
  tables: string[];
  /** Markup put in the body after the article, outside it (asides, other articles, a footer). */
  after?: string;
  /** Markup put in the body before the article. */
  before?: string;
  bodyRepeat?: number;
}

/** An invented article as one ordinary HTML page, with its title and DOI in the page's citation metadata. */
export function htmlPage(spec: HtmlPageSpec): string {
  const doi = spec.doi ?? "10.1234/table.facts";
  const title = escapeXml(spec.title ?? "Synthetic table facts study");
  const paragraphs = (label: string) => Array.from({ length: spec.bodyRepeat ?? 1 }, () => syntheticBody(label))
    .join("\n").split("\n").map((line) => `<p>${escapeXml(line)}</p>`).join("");
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${title}</title>
<meta name="citation_title" content="${title}"><meta name="citation_doi" content="${doi}"></head>
<body>${spec.before ?? ""}<article><h1>${title}</h1><p>DOI ${doi}</p>
<section><h2>Abstract</h2><p>Synthetic abstract only.</p></section>
<section><h2>Methods</h2>${paragraphs("methods")}</section>
<section><h2>Results</h2>${paragraphs("results")}${spec.tables.join("")}</section>
<section><h2>Discussion</h2>${paragraphs("discussion")}</section></article>${spec.after ?? ""}</body></html>`;
}

/** The open full-text page budget, counted as the route counts it (open-full-text-route.ts, pageFrom). */
export const PAGE_BUDGET = 34_000;
const SEGMENT_METADATA = 200;
const jsonBytes = (value: unknown) => Buffer.byteLength(JSON.stringify(value) ?? "", "utf8");

/**
 * The bytes a page of acquire_open_full_text or continue_open_full_text counts against its budget, as the route counts
 * them: each segment's serialized text with its fixed metadata allowance, the first page's extra metadata, and every
 * byte of the table_facts field. The rest of a result (its receipts and counters) is outside the budget today too.
 */
export function countedPageBytes(page: Record<string, unknown>, first: boolean): number {
  const blocks = page.blocks as Array<{ text: string; section_path: string[]; kind: string }>;
  let counted = blocks.reduce((sum, block) => sum + jsonBytes(block.text) + SEGMENT_METADATA +
    jsonBytes(block.section_path) + block.kind.length, 0);
  if (first) {
    counted += jsonBytes({ source: page.source, discovery_attempts: page.discovery_attempts, candidates: page.candidates,
      public_copy_search: page.public_copy_search, repository_study_audit: page.repository_study_audit,
      access_boundary: page.access_boundary });
  }
  if (page.table_facts !== undefined) counted += jsonBytes({ table_facts: page.table_facts }) + 1;
  if (page.table_figures !== undefined) counted += jsonBytes({ table_figures: page.table_figures }) + 1;
  if (page.study_checks !== undefined) counted += jsonBytes({ study_checks: page.study_checks }) + 1;
  return counted;
}
