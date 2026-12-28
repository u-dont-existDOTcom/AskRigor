import { htmlDocumentTree, type MarkupElement } from "./publisher-table-index.js";
import { TableWork } from "./publisher-table-work.js";
import type { AuditableDocumentIndex } from "./auditable-document-index.js";

type Gaps = NonNullable<AuditableDocumentIndex["html_component_gaps"]>;
const omitted = new Set(["script", "style", "template", "noscript", "nav", "footer", "aside"]);
const tokens = (node: MarkupElement) => (node.attributes.class ?? "").toLowerCase().split(/\s+/u);
function hidden(node: MarkupElement): boolean {
  return omitted.has(node.name) || "hidden" in node.attributes ||
    node.attributes["aria-hidden"]?.toLowerCase() === "true" || /display\s*:\s*none/iu.test(node.attributes.style ?? "");
}
function elements(node: MarkupElement): MarkupElement[] {
  return node.children.filter((child): child is MarkupElement => typeof child !== "string" && !hidden(child));
}
function roles(node: MarkupElement): string[] {
  return (node.attributes.role ?? "").toLowerCase().split(/\s+/u);
}
// These are markup conventions, not words in prose or translated caption text.
const tableMarkers = new Set(["table", "tw", "table-wrap", "table-wrapper", "table-container", "table-caption", "table-label", "table-link"]);
const figureMarkers = new Set(["fig", "figure", "fig-wrap", "figure-wrap", "figure-wrapper", "figure-caption", "fig-caption", "figure-label", "figure-link"]);
const captionMarkers = new Set(["caption", "label", "table-caption", "table-label", "figure-caption", "fig-caption", "figure-label"]);
const noteMarkers = new Set(["table-footnote", "table-note", "table-notes", "footnote", "footnotes"]);
function kind(node: MarkupElement): "table" | "figure" | undefined {
  const classes = tokens(node);
  const type = node.attributes["data-type"]?.toLowerCase();
  if (node.name === "table" || node.name === "caption" || roles(node).includes("table") || roles(node).includes("grid") ||
      type === "table" || classes.some(c => tableMarkers.has(c))) return "table";
  if (node.name === "figure" || node.name === "figcaption" || roles(node).includes("figure") ||
      type === "figure" || classes.some(c => figureMarkers.has(c))) return "figure";
  return undefined;
}
function labelNode(node: MarkupElement): boolean {
  return node.name === "caption" || node.name === "figcaption" || tokens(node).some(c => captionMarkers.has(c));
}
function normalized(text: string): string { return text.replace(/\s+/gu, " ").trim(); }
function visibleText(node: MarkupElement, work: TableWork): string {
  return normalized([...work.items(node.children)].map(child => typeof child === "string" ? child :
    hidden(child) ? "" : visibleText(child, work)).join(" "));
}
function firstLabel(node: MarkupElement, work: TableWork): string | undefined {
  if (labelNode(node)) return visibleText(node, work);
  for (const child of work.items(elements(node))) {
    const label = firstLabel(child, work);
    if (label) return label;
  }
  return undefined;
}
function reference(node: MarkupElement, fallback: string, work: TableWork): string {
  const id = node.attributes.id;
  // Bounded labels from the source, never URLs; use the actual structural id when available.
  return id && /^[\p{L}\p{N}_.:-]{1,80}$/u.test(id) ? id : componentLabel(node, work) || fallback;
}
function componentLabel(node: MarkupElement, work: TableWork): string {
  const label = firstLabel(node, work) || node.attributes["aria-label"] ||
    (node.name === "a" || node.name === "button" ? visibleText(node, work) : "");
  return Array.from(normalized(label).replace(/[\p{Cc}\p{Cf}]/gu, "").slice(0, 160)).slice(0, 80).join("");
}
function bodyPresent(node: MarkupElement, work: TableWork): boolean {
  // A visible data cell (including a linked value) counts. Header-only/empty/image-only tables do not.
  const realCell = (n: MarkupElement): boolean => {
    if (labelNode(n) || noteMarkers.has(n.attributes.role ?? "") || tokens(n).some(c => noteMarkers.has(c))) return false;
    if (n.name === "td" || roles(n).some(role => role === "cell" || role === "gridcell")) return visibleText(n, work) !== "";
    return [...work.items(elements(n))].some(realCell);
  };
  if (realCell(node)) {
    // A lone cell holding only a navigation link is still a placeholder. Multiple populated cells
    // (even linked values) are visible tabular content.
    let populated = 0, literalValue = false;
    const directValue = (n: MarkupElement): boolean => n.name !== "a" && n.name !== "button" &&
      [...work.items(n.children)].some(child => typeof child === "string" ? normalized(child) !== "" :
        !hidden(child) && directValue(child));
    const countCells = (n: MarkupElement): void => {
      if (labelNode(n) || tokens(n).some(c => noteMarkers.has(c))) return;
      if (n.name === "td" || roles(n).some(role => role === "cell" || role === "gridcell")) {
        if (visibleText(n, work)) { populated++; literalValue ||= directValue(n); }
      } else for (const child of work.items(elements(n))) countCells(child);
    };
    countCells(node);
    return populated > 1 || literalValue;
  }
  // With native rows present we know this is a tabular structure, not flattened prose.
  const rows = (n: MarkupElement): boolean => n.name === "table" || n.name === "tr" || roles(n).includes("row") ||
    [...work.items(elements(n))].some(rows);
  if (rows(node)) return false;
  // Some publishers flatten cells into visible text. Don't decline that paper merely for lacking td tags.
  if (labelNode(node) || node.name === "a" || node.name === "button") return false;
  let hasLabel = false, hasLink = false, body = false, direct = false;
  const walk = (n: MarkupElement, depth: number) => {
    if (labelNode(n) || /^h[1-6]$/u.test(n.name)) { hasLabel = true; return; }
    if (n.name === "a" || n.name === "button") { hasLink = true; return; }
    if (tokens(n).some(c => noteMarkers.has(c)) || n.name === "tfoot") return;
    for (const child of work.items(n.children)) {
      if (typeof child === "string") {
        if (normalized(child)) { if (depth === 0) direct = true; else body = true; }
      } else if (!hidden(child)) walk(child, depth + 1);
    }
  };
  walk(node, 0);
  return body || (direct && (hasLabel || !hasLink));
}

/** A bounded advisory inspection of the same decoded markup as the admitted text, never a visual audit. */
export function htmlComponentGaps(html: string, embedded: boolean,
  identifies: (fragment: string) => boolean): Gaps | undefined {
  const gaps: Gaps = { tables: [], figures: [], more_tables: 0, more_figures: 0 };
  const work = new TableWork();
  try {
    if (embedded) return { ...gaps, inspection_limited: true };
    const root = htmlDocumentTree(html, work);
    const articles: MarkupElement[] = [];
    const collect = (node: MarkupElement): void => {
      if (node.name === "article") { articles.push(node); return; }
      for (const child of work.items(elements(node))) collect(child);
    };
    collect(root);
    let scope = root;
    if (articles.length === 1) scope = articles[0]!;
    else if (articles.length > 1) {
      if (articles.length > 32) return { ...gaps, inspection_limited: true };
      const matching = articles.filter(work.visit(article => article.start !== undefined && article.end !== undefined &&
        identifies(html.slice(article.start, article.end))));
      if (matching.length !== 1) return { ...gaps, inspection_limited: true };
      scope = matching[0]!;
    }
    let tables = 0, figures = 0;
    const wrapsTable = (node: MarkupElement): boolean =>
      kind(node) === "table" || [...work.items(elements(node))].some(wrapsTable);
    const visit = (node: MarkupElement): void => {
      // A nested article isn't the admitted article's collection of components.
      if (node !== scope && node.name === "article") return;
      let component = kind(node);
      // HTML figures also wrap native tables; the native table structure is the stronger signal.
      if (component === "figure" && [...work.items(elements(node))].some(wrapsTable)) component = "table";
      if (component === "table") {
        tables += 1;
        if (!bodyPresent(node, work)) {
          if (gaps.tables.length < 8) {
            gaps.tables.push(reference(node, "table " + tables, work));
            const label = componentLabel(node, work);
            if (label) (gaps.table_labels ??= []).push(label);
          } else gaps.more_tables += 1;
        }
        return; // the caption and native table inside a wrapper are one component
      }
      if (component === "figure") {
        figures += 1;
        // Even an inline image/SVG is not inspected by this text extractor.
        if (gaps.figures.length < 8) gaps.figures.push(reference(node, "figure " + figures, work));
        else gaps.more_figures += 1;
        return;
      }
      const children = elements(node);
      for (const [i, child] of work.items(children.entries())) {
        // Publisher markup sometimes places the table caption just before the actual native table.
        // An immediately adjacent native table with visible cells is the body, not a second missing table.
        const next = children[i + 1];
        if (kind(child) === "table" && labelNode(child) && next?.name === "table" && bodyPresent(next, work)) continue;
        visit(child);
      }
    };
    visit(scope);
  } catch {
    // A bounded parser refusal or malformed tree may not certify coverage; preserve the usable main text.
    return { ...gaps, inspection_limited: true };
  }
  return gaps.tables.length || gaps.figures.length ? gaps : undefined;
}
