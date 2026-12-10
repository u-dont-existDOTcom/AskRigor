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
