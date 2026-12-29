import { htmlDocumentTree, type MarkupElement } from "./publisher-table-index.js";
import { TableWork } from "./publisher-table-work.js";
import type { AuditableDocumentIndex } from "./auditable-document-index.js";

type Gaps = NonNullable<AuditableDocumentIndex["html_component_gaps"]>;
const omitted = new Set(["script", "style", "template", "noscript", "nav", "footer", "aside", "header"]);
// Interpret markup vocabulary, not the language of labels or action text. Split ordinary semantic
// tokens in composite/camel-case attributes; a token alone is not evidence of a missing component.
const words = (value: string) => value.replace(/(\p{Ll})(\p{Lu})/gu, "$1 $2").toLowerCase().split(/[^\p{L}\p{N}]+/u);
const semantic = (node: MarkupElement) => words([node.attributes.class, node.attributes.id, node.attributes["data-type"],
  node.attributes["data-container-section"], node.attributes["data-test"]].filter(Boolean).join(" "));
const roles = (node: MarkupElement) => (node.attributes.role ?? "").toLowerCase().split(/\s+/u);
const has = (node: MarkupElement, token: string) => semantic(node).includes(token);
const nativeTable = (node: MarkupElement) => node.name === "table" || roles(node).some(r => r === "table" || r === "grid");
const tableHint = (node: MarkupElement) => nativeTable(node) || node.name === "caption" || has(node, "table");
const figureHint = (node: MarkupElement) => node.name === "figure" || node.name === "figcaption" ||
  roles(node).includes("figure") || has(node, "figure") || has(node, "fig");
const control = (node: MarkupElement) => node.name === "a" || node.name === "button" || roles(node).includes("button");
const labelNode = (node: MarkupElement) => node.name === "caption" || node.name === "figcaption" ||
  semantic(node).some(t => t === "caption" || t === "label" || t === "legend");
const heading = (node: MarkupElement) => /^h[1-6]$/u.test(node.name) || node.name === "b" || node.name === "strong";
const note = (node: MarkupElement) => node.name === "tfoot" ||
  semantic(node).some(t => t === "footnote" || t === "footnotes" || t === "note" || t === "notes");
const normalized = (text: string) => text.replace(/\s+/gu, " ").trim();
const digit = (text: string) => /\p{Nd}/u.test(text);
const compactLabel = (text: string) => text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
function sameLabel(a: string, b: string): boolean {
  const [short, long] = [compactLabel(a), compactLabel(b)].sort((x, y) => x.length - y.length);
  return short === long || /\p{Nd}$/u.test(short!) && long!.startsWith(short!) &&
    !/^\p{Nd}/u.test(long!.slice(short!.length));
}
function hidden(node: MarkupElement): boolean {
  return omitted.has(node.name) || "hidden" in node.attributes || node.attributes["aria-hidden"]?.toLowerCase() === "true" ||
    /(?:display\s*:\s*none|visibility\s*:\s*hidden)/iu.test(node.attributes.style ?? "");
}
function elements(node: MarkupElement): MarkupElement[] {
  return node.children.filter((child): child is MarkupElement => typeof child !== "string" && !hidden(child));
}
function visibleText(node: MarkupElement, work: TableWork): string {
  return normalized([...work.items(node.children)].map(child => typeof child === "string" ? child :
    hidden(child) ? "" : visibleText(child, work)).join(" "));
}
function boundedLabel(text: string): string {
  return Array.from(normalized(text).replace(/[\p{Cc}\p{Cf}]/gu, "")).slice(0, 160).join("").slice(0, 160);
}
type Label = { text: string; node?: MarkupElement };
function findLabel(node: MarkupElement, work: TableWork, allowHeading = false): Label | undefined {
  if (labelNode(node) || allowHeading && heading(node)) {
    const text = boundedLabel(visibleText(node, work));
    if (text) return { text, node };
  }
  const aria = boundedLabel(node.attributes["aria-label"] ?? "");
  if (aria && !control(node)) return { text: aria };
  for (const child of work.items(elements(node))) {
    if (control(child) || note(child) || child.name === "td" || child.name === "th" ||
        roles(child).some(r => r === "cell" || r === "gridcell")) continue;
    const label = findLabel(child, work, allowHeading);
    if (label) return label;
  }
  return undefined;
}
function reference(node: MarkupElement, label: Label, fallback: string): string {
  const id = node.attributes.id;
  return id && /^[\p{L}\p{N}_.:-]{1,80}$/u.test(id) ? id : label.text || fallback;
}

// Three states rather than a guessed complete/absent split. A scientific table can have wholly
// textual cells. Conversely link labels, a caption, notes, and layout cells are not extracted data.
function bodyState(node: MarkupElement, label: Label | undefined, work: TableWork, exclude?: MarkupElement): "present" | "missing" | "unknown" {
  let literalCell = false, linkedNumber = false, link = false, media = false, cells = 0, rows = false;
  let bodyNumber = false, bodyText = false;
  const withoutControls = (n: MarkupElement): string => control(n) || note(n) || labelNode(n) || hidden(n) ? "" :
    normalized([...work.items(n.children)].map(c => typeof c === "string" ? c : withoutControls(c)).join(" "));
  const hasControl = (n: MarkupElement): boolean => control(n) || [...work.items(elements(n))].some(hasControl);
  const numericCell = (text: string) => digit(text) && /^[\p{Nd}\s.,%+−–\-()]+$/u.test(text);
  const visit = (n: MarkupElement, insideRow = false): void => {
    if (n === exclude || n === label?.node || labelNode(n) || note(n) || n.name === "thead") return;
    if (control(n)) { link = true; return; }
    if (n.name === "img" || n.name === "svg" || n.name === "object" || n.name === "canvas") { media = true; return; }
    const row = n.name === "tr" || roles(n).includes("row");
    rows ||= row || nativeTable(n);
    const td = n.name === "td" || roles(n).some(r => r === "cell" || r === "gridcell");
    if (td) {
      cells++;
      const value = withoutControls(n);
      if (value && (!hasControl(n) || numericCell(value))) literalCell = true;
      else if (numericCell(visibleText(n, work))) linkedNumber = true;
      // Still visit controls/media so an empty or link-only cell cannot masquerade as a data body.
    }
    if (n.name === "th" && insideRow) {
      if (digit(withoutControls(n))) literalCell = true;
      return;
    }
    if (heading(n)) return;
    for (const child of work.items(n.children)) {
      if (typeof child === "string") {
        if (!td && normalized(child)) { bodyText = true; bodyNumber ||= digit(child); }
      } else if (!hidden(child)) visit(child, insideRow || row);
    }
  };
  visit(node);
  if (literalCell || linkedNumber) return "present";
  if (rows && cells && !link && !media && bodyNumber) return "unknown";
  if (rows) {
    if (link && cells > 1 && !media) return "unknown"; // linked textual values and navigation labels cannot be distinguished
    if (link || media || !cells) return "missing";
    return "unknown";
  }
  // Flattened tables may have numerical text without td tags. The number must be outside the
  // label and link. With only words outside a label and a link/image, the body is not available
  // as tabular evidence. Unlinked text without a numeric/structural signal is ambiguous.
  if (bodyNumber) return link || media ? "unknown" : "present";
  if (link || media || !bodyText) return "missing";
  return "unknown";
}

export function htmlComponentGaps(html: string, embedded: boolean,
  identifies: (fragment: string) => boolean, onVisibleBody?: (label: string) => void): Gaps | undefined {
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
    if (articles.length > 32) return { ...gaps, inspection_limited: true };
    const matching = articles.filter(work.visit(article => article.start !== undefined && article.end !== undefined &&
      identifies(html.slice(article.start, article.end))));
    if (articles.length > 1 && matching.length !== 1) return { ...gaps, inspection_limited: true };
    const article = matching[0];
    // The admitted text is the page, not a presumed sole article. Inspect labelled components
    // beside it too; another article (e.g. related paper) is not its table inventory.
    let tables = 0, figures = 0;
    const recorded = new Set<MarkupElement>();
    const recordTable = (node: MarkupElement, label: Label, exclude?: MarkupElement): void => {
      if (recorded.has(node)) return;
      recorded.add(node);
      tables++;
      const state = bodyState(node, label, work, exclude);
      if (state === "unknown") { gaps.inspection_limited = true; return; }
      if (state === "present") { onVisibleBody?.(label.text); return; }
      if (gaps.tables.length < 8) {
        gaps.tables.push(reference(node, label, "table " + tables));
        (gaps.table_labels ??= []).push(label.text);
      } else gaps.more_tables++;
    };
    const labelledTable = (node: MarkupElement): Label | undefined =>
      tableHint(node) && !control(node) ? findLabel(node, work, true) : undefined;
    // Nearest structural table descendants. Multiple distinct ones are inspected separately,
    // including a table inside a layout table; the wrapper cannot certify them all from one cell.
    const descendants = (node: MarkupElement, out: MarkupElement[]): void => {
      for (const child of work.items(elements(node))) {
        if (nativeTable(child) || tableHint(child) && !labelNode(child) && !control(child) && findLabel(child, work, true)) out.push(child);
        else descendants(child, out);
      }
    };
    const visit = (node: MarkupElement, inherited?: Label): void => {
      if (recorded.has(node) || node.name === "article" && article !== undefined && node !== article ||
          node.name === "article" && articles.length === 1 && article === undefined && node === articles[0]) return;
      if (control(node)) return;
      const label = inherited ?? labelledTable(node);
      if (!labelNode(node) && (tableHint(node) || inherited !== undefined)) {
        const nested: MarkupElement[] = [];
        descendants(node, nested);
        if (nested.length > 1) {
          for (const part of work.items(nested)) visit(part);
          return;
        }
        if (label) {
          // Only a labelled unit is positive evidence of a scientific table, not any layout grid.
          // A unique inner native grid belongs to this label; use its cells rather than wrapper prose.
          const inner = nested[0];
          if (inner) {
            const own = labelledTable(inner);
            if (own && !sameLabel(own.text, label.text) && label.node !== own.node) {
              recordTable(node, label, inner);
              visit(inner, own);
              return;
            }
          }
          if (inner && nativeTable(inner)) {
            const inside: MarkupElement[] = [];
            descendants(inner, inside);
            if (inside.length) { for (const part of work.items(inside)) visit(part); return; }
            recordTable(inner, label);
            recorded.add(node);
            return;
          }
          recordTable(node, label);
          if (inner) recorded.add(inner);
          return;
        }
        // Unlabelled layout/table: don't suppress its independently labelled children.
        for (const child of work.items(elements(node))) visit(child);
        return;
      }
      if (figureHint(node) && !labelNode(node)) {
        const nested: MarkupElement[] = [];
        descendants(node, nested);
        if (nested.length) {
          for (const child of work.items(nested)) visit(child);
          return;
        }
        const figLabel = findLabel(node, work);
        // Uncaptioned decoration, icons and author photos are not scientific components.
        if (figLabel) {
          figures++;
          if (gaps.figures.length < 8) gaps.figures.push(reference(node, figLabel, "figure " + figures));
          else gaps.more_figures++;
          return;
        }
      }
      const children = elements(node);
      const genericLabel = children.find(work.visit(child => has(child, "caption") && !tableHint(child) && child.name !== "figcaption"));
      if (!figureHint(node) && genericLabel && children.some(work.visit(control)) &&
          bodyState(node, findLabel(genericLabel, work), work) === "missing") gaps.inspection_limited = true;
      for (const [i, child] of work.items(children.entries())) {
        if (recorded.has(child)) continue;
        if (tableHint(child) && labelNode(child)) {
          const caption = findLabel(child, work);
          if (caption) {
            // One nearby sibling (possibly a scroll wrapper) can hold the real grid. Permit
            // one intervening tool/legend block, never an unrelated table further down the page.
            let match: MarkupElement | undefined;
            for (const next of children.slice(i + 1, i + 3)) {
              if (labelNode(next) || heading(next)) break;
              const found: MarkupElement[] = [];
              if (nativeTable(next) || tableHint(next) && !control(next) && !findLabel(next, work)) found.push(next);
              else descendants(next, found);
              if (found.length === 1) {
                const own = labelledTable(found[0]!);
                if (!own || sameLabel(own.text, caption.text)) match = found[0];
                break;
              }
              if (found.length > 1 || visibleText(next, work).length > 160) break;
            }
            if (match) { visit(match, caption); recorded.add(child); continue; }
            // A caption alone can be delivered without its body, including when its link is a sibling.
            const next = children[i + 1];
            if (next && !control(next) && !labelNode(next) && !heading(next) && digit(visibleText(next, work))) {
              gaps.inspection_limited = true;
              continue;
            }
            recordTable(child, caption);
            continue;
          }
        }
        visit(child);
      }
    };
    visit(root);
    if (articles.length === 1 && article === undefined) gaps.inspection_limited = true;
  } catch {
    return { ...gaps, inspection_limited: true };
  }
  return gaps.tables.length || gaps.figures.length || gaps.inspection_limited ? gaps : undefined;
}
