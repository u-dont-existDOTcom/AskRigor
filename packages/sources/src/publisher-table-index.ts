import { createHash } from "node:crypto";

import { XMLParser } from "fast-xml-parser";
import { defaultTreeAdapter, parse as parseHtml, Tokenizer, TokenizerMode } from "parse5";

import { TABLE_LIMITS, type TableWork, TableWorkLimit } from "./publisher-table-work.js";
export { TABLE_LIMITS } from "./publisher-table-work.js";

import type { SourceClass } from "./full-text-admission.js";

/**
 * Tables found in a paper's markup, with their structure kept (W48 table facts, points 2.1 to 2.4). The markup is the
 * admitted article's own bytes, read before the text index flattens each table into one block: for JATS, the identity-
 * checked Europe PMC XML (the same parser settings as jats-study-index.ts; no external entity or DTD is resolved); for
 * HTML, the decoded page the candidate route admitted, parsed with parse5, the WHATWG parser, which runs no script and
 * fetches nothing (docs/table-facts.md).
 *
 * Code decides only what the markup structure establishes: no word lists and no matching of header or caption words.
 * Malformed or overlapping structure is refused (unsupported_table_structure), never repaired by guessing.
 */

const orderedParser = new XMLParser({
  preserveOrder: true,
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  textNodeName: "#text",
  parseTagValue: false,
  trimValues: false
});

export interface MarkupElement {
  name: string;
  attributes: Readonly<Record<string, string>>;
  children: MarkupNode[];
  /** Where the element starts and ends in the HTML page's text (HTML only). */
  start?: number;
  end?: number;
}
export type MarkupNode = MarkupElement | string;

/** The source class of the admitted copy, in the words of the full-text admission (full-text-admission.ts). */
export type TableSourceClass = SourceClass;

export interface TableCell {
  /** Position of the cell in the table's cell list. */
  index: number;
  row: number;
  column: number;
  row_span: number;
  column_span: number;
  element: "th" | "td";
  section: "thead" | "tbody" | "tfoot";
  /** Which tbody (from 0) holds the cell; tfoot and thead cells have none. */
  body: number | undefined;
  /** The cell's original text, whitespace collapsed. */
  text: string;
  /** The same text without footnote marks that markup links to a note. */
  number_text: string;
  footnotes: string[];
  /** A superscript or reference holding a digit that markup does not link to a note: it may change the number. */
  unlinked_mark_with_digit: boolean;
  /** The cell holds a nested table, which is a table of its own and not part of this grid. */
  holds_nested_table: boolean;
  id: string | undefined;
  scope: string | undefined;
  headers_attribute: string[] | undefined;
  header: boolean;
  /** Cells that head this cell: above it (column headers) and to its left (row headers), by markup. */
  column_headers: number[];
  row_headers: number[];
  /** The cell in the first column covering this cell's rows, when there is exactly one and it is another cell. */
  row_label: number | undefined;
  association: "established" | "ambiguous_cell_association";
}

export interface TableNote { id?: string; label?: string; text: string }

export type FoundTableStatus =
  | { kind: "parsed" }
  | { kind: "refused"; reason: "unsupported_table_structure" | "article_table_binding_unestablished"; detail: string }
  | { kind: "unavailable"; reason: "markup_unavailable"; detail: string }
  | { kind: "limit_reached"; reason: "computation_limit"; detail: string };

export interface FoundTable {
  table_id: string;
  order: number;
  locator: string;
  publisher_id: string | undefined;
  label: string | undefined;
  caption: string | undefined;
  section_path: string[];
  notes: TableNote[];
  /** The id of the table this one is nested in, when it is nested in another table's cell. */
  nested_in: string | undefined;
  /** The text of the enclosing table-wrap as the JATS text index flattens it, to find its source block. */
  block_text: string | undefined;
  status: FoundTableStatus;
  rows: number;
  columns: number;
  body_count: number;
  cells: TableCell[];
}

export interface TableDiscovery<T extends Iterable<FoundTable> = FoundTable[]> {
  tables: T;
  /** Tables beyond the document limit, counted but not kept. */
  tables_beyond_limit: number;
}

// Tokenize once without building a tree. Quotes, comments and raw-text elements cannot manufacture closing tags.
const htmlVoid = new Set(["area", "base", "basefont", "bgsound", "br", "col", "embed", "frame", "hr", "img",
  "input", "keygen", "link", "meta", "param", "source", "track", "wbr"]);
const rawText = new Set(["style", "xmp", "iframe", "noembed", "noframes", "noscript"]);
function checkHtmlInput(html: string, work: TableWork): void {
  if (html.length > TABLE_LIMITS.htmlCharacters) throw new TableWorkLimit("html_size");
  work.step(Math.ceil(html.length / 32));
  const open: string[] = [];
  const consume = () => work.step();
  const tokenizer = new Tokenizer({}, {
    onCharacter: consume, onWhitespaceCharacter: consume, onNullCharacter: consume, onDoctype: consume,
    onComment: consume, onEof: consume,
    onStartTag({ tagName, selfClosing }) {
      work.step();
      if (htmlVoid.has(tagName)) return;
      // Foreign self-closing elements really close. HTML non-void self-closing syntax does not.
      if (selfClosing && (tagName === "svg" || tagName === "math" || open.includes("svg") || open.includes("math"))) return;
      // These common optional ends are implicit in the HTML tree, not extra nesting.
      if (open.at(-1) === "p" && /^(?:p|div|section|article|table|figure|h[1-6]|ul|ol|blockquote)$/u.test(tagName)) open.pop();
      if (open.at(-1) === tagName && /^(?:li|dt|dd|tr|td|th|option)$/u.test(tagName)) open.pop();
      if (open.length >= TABLE_LIMITS.htmlDepth) throw new TableWorkLimit("html_depth");
      open.push(tagName);
      if (tagName === "script") tokenizer.state = TokenizerMode.SCRIPT_DATA;
      else if (rawText.has(tagName)) tokenizer.state = TokenizerMode.RAWTEXT;
      else if (tagName === "textarea" || tagName === "title") tokenizer.state = TokenizerMode.RCDATA;
      else if (tagName === "plaintext") tokenizer.state = TokenizerMode.PLAINTEXT;
    },
    onEndTag({ tagName }) {
      work.step();
      // End a matching ancestor and its implicit children. The actual parse5 stack
      // is still independently bounded; this preflight must not count closed SVG/paragraphs.
      const index = open.lastIndexOf(tagName);
      if (index >= 0) open.length = index;
    }
  });
  tokenizer.write(html, true);
}


/**
 * An HTML page as a plain markup tree (parse5, the WHATWG parser: no script runs and nothing is fetched). Comments are
 * dropped; a template's content is not part of the page; text in script, style and noscript stays text, as a browser
 * with scripting on parses it.
 */
export function htmlDocumentTree(html: string, work: TableWork): MarkupElement {
  checkHtmlInput(html, work);
  let depth = 0;
  const document = parseHtml(html, { sourceCodeLocationInfo: true, treeAdapter: {
    ...defaultTreeAdapter,
    onItemPush() {
      work.step();
      if (++depth > TABLE_LIMITS.htmlDepth) throw new TableWorkLimit("html_depth");
    },
    onItemPop() { depth--; }
  } });
  return { name: "#document", attributes: {}, children: convertChildren(document.childNodes, convertHtml, work) };
}

interface Parse5Node {
  nodeName: string;
  tagName?: string;
  value?: string;
  attrs?: Array<{ name: string; value: string }>;
  childNodes?: Parse5Node[];
  sourceCodeLocation?: { startOffset: number; endOffset: number } | null;
}

function convertChildren<T>(nodes: T[], convert: (work: TableWork, node: T) => MarkupNode | undefined,
  work: TableWork): MarkupNode[] {
  const children: MarkupNode[] = [];
  for (const node of work.items(nodes)) {
    const child = convert(work, node);
    if (child !== undefined) children.push(child);
  }
  return children;
}

function convertHtml(work: TableWork, node: Parse5Node): MarkupNode | undefined {
  if (node.nodeName === "#text") return node.value ?? "";
  if (node.tagName === undefined) return undefined;
  const attributes: Record<string, string> = {};
  for (const attribute of work.items(node.attrs ?? [])) {
    if (!(attribute.name in attributes)) attributes[attribute.name] = attribute.value;
  }
  const location = node.sourceCodeLocation;
  return {
    name: node.tagName,
    attributes,
    children: convertChildren(node.childNodes ?? [], convertHtml, work),
    ...(location === undefined || location === null ? {} : { start: location.startOffset, end: location.endOffset })
  };
}

/** The article element of JATS XML as a plain markup tree. */
export function jatsArticleTree(xml: string, work: TableWork): MarkupElement {
  work.step(Math.ceil(xml.length / 32));
  const parsed: unknown = orderedParser.parse(xml);
  const root = convertChildren(Array.isArray(parsed) ? parsed : [], convertOrdered, work);
  const wrapper = root.find(work.visit((node): node is MarkupElement => isElement(node) && node.name === "pmc-articleset"));
  const article = (wrapper?.children ?? root).find(work.visit((node): node is MarkupElement => isElement(node) && node.name === "article"));
  if (article === undefined) throw new Error("JATS article root was missing");
  return article;
}

function convertOrdered(work: TableWork, node: unknown): MarkupNode | undefined {
  if (node === null || typeof node !== "object") return undefined;
  const record = node as Record<string, unknown>;
  if ("#text" in record) {
    const text = record["#text"];
    return typeof text === "string" || typeof text === "number" ? String(text) : undefined;
  }
  const name = Object.keys(record).find(work.visit((key) => key !== ":@"));
  if (name === undefined || name.startsWith("?")) return undefined;
  const children = record[name];
  const rawAttributes = record[":@"];
  const attributes: Record<string, string> = {};
  if (rawAttributes !== null && typeof rawAttributes === "object") {
    for (const [key, value] of work.items(Object.entries(rawAttributes as Record<string, unknown>))) {
      if (key.startsWith("@_") && (typeof value === "string" || typeof value === "number")) {
        attributes[key.slice(2)] = String(value);
      }
    }
  }
  return {
    name,
    attributes,
    children: Array.isArray(children)
      ? convertChildren(children, convertOrdered, work) : [],
  };
}

export function isElement(node: MarkupNode | undefined): node is MarkupElement {
  return node !== undefined && typeof node !== "string";
}

function childElements(work: TableWork, element: MarkupElement, name?: string): MarkupElement[] {
  return element.children.filter(work.visit((child): child is MarkupElement =>
    isElement(child) && (name === undefined || child.name === name)));
}

function descendants(work: TableWork, element: MarkupElement, name: string): MarkupElement[] {
  const found: MarkupElement[] = [];
  const visit = (parent: MarkupElement) => {
    for (const child of work.items(parent.children)) {
      if (!isElement(child)) continue;
      if (child.name === name) found.push(child);
      visit(child);
    }
  };
  visit(element);
  return found;
}

/** All text of an element joined as jats-study-index.ts joins it (pieces separated by spaces, whitespace collapsed). */
export function jatsBlockText(element: MarkupElement, work: TableWork): string {
  const pieces: string[] = [];
  const visit = (node: MarkupElement) => {
    for (const child of work.items(node.children)) {
      if (typeof child === "string") {
        work.step(Math.ceil(child.length / 32));
        pieces.push(child);
      } else visit(child);
    }
  };
  visit(element);
  return pieces.join(" ").replace(/\s+/gu, " ").trim();
}

function collapse(text: string): string {
  return text.replace(/\s+/gu, " ").trim();
}

const BREAK_ELEMENTS = new Set(["break", "br", "p", "list-item", "li", "div"]);
const TABLE_ELEMENTS = new Set(["table", "oasis:table"]);

function isTableElement(element: MarkupElement): boolean {
  return TABLE_ELEMENTS.has(element.name);
}

function isCalsTable(work: TableWork, element: MarkupElement): boolean {
  return element.name === "oasis:table" || element.name.startsWith("oasis:") ||
    childElements(work, element).some(work.visit((child) => child.name === "tgroup" || child.name === "oasis:tgroup"));
}

/**
 * How a document's markup links a cell's mark to a note: JATS by xref to an fn, HTML by an in-page link (href="#id") to
 * an element of the page. A digit in a mark element that is not so linked may change the number.
 */
interface NoteLinks {
  targets(element: MarkupElement): string[];
  markNames: ReadonlySet<string>;
}

interface PendingTable {
  /** The table element; undefined for a table wrapper with no table markup. */
  element: MarkupElement | undefined;
  locator: string;
  sectionPath: string[];
  /** The locator of the table this one is nested in. */
  nestedIn: string | undefined;
  publisherId: string | undefined;
  label: string | undefined;
  caption: string | undefined;
  notes: TableNote[];
  blockText: string | undefined;
  unavailable?: string;
  /** Why markup does not place this table inside the admitted article (HTML). */
  binding?: string;
}

interface JatsWalkContext {
  sectionPath: string[];
  locator: string;
  wrap: MarkupElement | undefined;
  wrapText: string | undefined;
  nestedIn: string | undefined;
}

/**
 * Every table of a JATS article, in document order: body, appendices, back matter, floats-group, table-wrap-group,
 * alternatives and nested tables (each its own table). A table-wrap with no table element is listed as unavailable; a
 * table in the OASIS (CALS) model is listed and refused in this build.
 */
export function discoverJatsTables(article: MarkupElement, contentSha256: string, work: TableWork): TableDiscovery {
  const result = scanJatsTables(article, contentSha256, work);
  return { ...result, tables: [...result.tables] };
}

export function scanJatsTables(article: MarkupElement, contentSha256: string, work: TableWork): TableDiscovery<Iterable<FoundTable>> {
  const footnoteIds = new Set<string>();
  for (const note of work.items(descendants(work, article, "fn"))) {
    if (note.attributes.id !== undefined) footnoteIds.add(note.attributes.id);
  }
  const links: NoteLinks = {
    targets: (element) => element.name !== "xref" ? []
      : (element.attributes.rid ?? "").split(/\s+/u).filter(work.visit((id) => footnoteIds.has(id))),
    markNames: new Set(["sup", "xref"]),
  };
  const pending: PendingTable[] = [];
  // A nested table shares its parent's source block but not the parent's label, caption or notes.
  const described = (wrap: MarkupElement | undefined, context: JatsWalkContext) => {
    const own = context.nestedIn === undefined ? wrap : undefined;
    return {
      sectionPath: context.sectionPath, nestedIn: context.nestedIn, publisherId: own?.attributes.id,
      label: own === undefined ? undefined : textOf(work, childElements(work, own, "label")[0], TABLE_LIMITS.captionCharacters),
      caption: own === undefined ? undefined : textOf(work, childElements(work, own, "caption")[0], TABLE_LIMITS.captionCharacters),
      notes: own === undefined ? [] : tableNotes(work, own), blockText: context.wrapText,
    };
  };
  const walk = (element: MarkupElement, context: JatsWalkContext) => {
    const counts = new Map<string, number>();
    for (const child of work.items(element.children)) {
      if (!isElement(child)) continue;
      const position = (counts.get(child.name) ?? 0) + 1;
      counts.set(child.name, position);
      const locator = `${context.locator}/${child.name}[${position}]`;
      if (child.name === "sec") {
        const title = childElements(work, child, "title")[0];
        const titleText = title === undefined ? "" : jatsBlockText(title, work);
        walk(child, { ...context, locator, sectionPath: [...context.sectionPath, titleText || "Untitled section"] });
        continue;
      }
      if (child.name === "table-wrap") {
        const tables = descendantsStoppingAtWraps(work, child).filter(work.visit(isTableElement));
        const wrapContext = { ...context, locator, wrap: child, wrapText: jatsBlockText(child, work) };
        if (tables.length === 0) {
          const image = ["graphic", "inline-graphic", "media"].some(work.visit((name) => descendants(work, child, name).length > 0));
          pending.push({ element: undefined, locator, ...described(child, wrapContext),
            unavailable: image ? "image_only_table" : "no_table_markup" });
        }
        walk(child, wrapContext);
        continue;
      }
      if (isTableElement(child)) {
        pending.push({ element: child, locator, ...described(context.wrap, context) });
        // Nested tables in this table's cells are tables of their own.
        walk(child, { ...context, locator, nestedIn: locator });
        continue;
      }
      walk(child, { ...context, locator });
    }
  };
  for (const [region, path] of work.items([["front", ["Front matter"]], ["body", []], ["back", ["Back matter"]],
    ["floats-group", ["Tables and figures"]]] as const)) {
    childElements(work, article, region).forEach(work.visit((element, index) =>
      walk(element, { sectionPath: [...path], locator: `article/${region}[${index + 1}]`, wrap: undefined,
        wrapText: undefined, nestedIn: undefined })));
  }
  for (const [index, element] of work.items(childElements(work, article).entries())) {
    if (["front", "body", "back", "floats-group"].includes(element.name)) continue;
    const position = childElements(work, article).slice(0, index + 1).filter(work.visit((child) => child.name === element.name)).length;
    walk(element, { sectionPath: [], locator: `article/${element.name}[${position}]`, wrap: undefined, wrapText: undefined,
      nestedIn: undefined });
  }
  return foundTables(pending, contentSha256, links, work);
}

/** What the HTML route knows of how the page was admitted, for binding its tables to the admitted article (2.2). */
export interface HtmlTableBinding {
  /**
   * The admitted text was one embedded block of the page (candidate extraction "embedded_block"): a run of text with no
   * table row in it, so markup places no table inside it.
   */
  embedded: boolean;
  /** Whether an element's own markup passes today's identity check for the admitted article (candidate-full-text.ts). */
  identifies(elementHtml: string): boolean;
}

// The regions the HTML text extractor leaves out of the admitted text (candidate-full-text.ts, extractHtmlText).
const HTML_REMOVED_ELEMENTS = new Set(["script", "style", "template", "noscript", "nav", "footer"]);

function hiddenByMarkup(element: MarkupElement): boolean {
  return HTML_REMOVED_ELEMENTS.has(element.name) || "hidden" in element.attributes ||
    (element.attributes["aria-hidden"] ?? "").toLowerCase() === "true" ||
    /display\s*:\s*none/iu.test(element.attributes.style ?? "");
}

const HTML_HEADINGS = new Set(["h1", "h2", "h3", "h4", "h5", "h6"]);

interface HtmlWalkContext {
  sectionPath: string[];
  locator: string;
  hidden: boolean;
  insideAdmitted: boolean;
  nestedIn: string | undefined;
  figureCaption: string | undefined;
}

/** Exclude related articles from the identity evidence for their enclosing article. */
function articleMarkup(work: TableWork, html: string, article: MarkupElement, nested: MarkupElement[]): string | undefined {
  if (article.start === undefined || article.end === undefined) return undefined;
  let from = article.start;
  const parts: string[] = [];
  for (const child of work.items(nested)) {
    if (child.start === undefined || child.end === undefined || child.start < from ||
      child.end < child.start || child.end > article.end) return undefined;
    parts.push(html.slice(from, child.start));
    from = child.end;
  }
  parts.push(html.slice(from, article.end));
  return parts.join(" ");
}

/**
 * Every table element of an admitted HTML page, in document order, nested tables each their own. A table belongs to the
 * article only when markup places it inside the admitted article's element: the one article element of the page whose
 * own markup alone passes today's identity check. A table outside it, every table of a page with no such element (no
 * article element, none that passes, or several that pass), and a table in a region the text extractor leaves out
 * (script, style, template, noscript, nav, footer, hidden) are refused with article_table_binding_unestablished.
 */
export function discoverHtmlTables(html: string, contentSha256: string, binding: HtmlTableBinding, work: TableWork): TableDiscovery {
  const result = scanHtmlTables(html, contentSha256, binding, work);
  return { ...result, tables: [...result.tables] };
}

export function scanHtmlTables(html: string, contentSha256: string, binding: HtmlTableBinding,
  work: TableWork): TableDiscovery<Iterable<FoundTable>> {
  const root = htmlDocumentTree(html, work);
  const byId = new Map<string, MarkupElement>();
  const articles = new Map<MarkupElement, MarkupElement[]>();
  let articleCount = 0;
  const collect = (element: MarkupElement, articleAncestor?: MarkupElement) => {
    for (const child of work.items(element.children)) {
      if (!isElement(child)) continue;
      if (child.attributes.id !== undefined && !byId.has(child.attributes.id)) byId.set(child.attributes.id, child);
      const isArticle = child.name === "article";
      if (isArticle) {
        articleCount += 1;
        if (articleCount <= TABLE_LIMITS.htmlArticlesPerPage) {
          if (articleAncestor === undefined) articles.set(child, []);
          else articles.get(articleAncestor)?.push(child);
        }
      }
      collect(child, isArticle ? child : articleAncestor);
    }
  };
  collect(root);
  const hrefTarget = (href: string | undefined): string | undefined => {
    if (href === undefined || !href.startsWith("#") || href.length < 2) return undefined;
    let id = href.slice(1);
    try { id = decodeURIComponent(id); } catch { /* the raw fragment */ }
    return byId.has(id) ? id : undefined;
  };
  const links: NoteLinks = {
    targets: (element) => {
      if (element.name !== "a") return [];
      const target = hrefTarget(element.attributes.href);
      return target === undefined ? [] : [target];
    },
    markNames: new Set(["sup"]),
  };

  // The admitted article's element: the one article element whose own markup alone passes today's identity check. With
  // none, or with several that pass, markup does not show where the article is, so no table is bound to it (2.2): a
  // page whose markup marks no article cannot show which of its tables are the paper's and which sit beside it.
  let admitted: MarkupElement | undefined;
  let pageBinding: string | undefined;
  if (binding.embedded) {
    pageBinding = "admitted_text_is_an_embedded_block";
  } else if (articleCount > TABLE_LIMITS.htmlArticlesPerPage) {
    pageBinding = "article_binding_limit";
  } else {
    const identified: MarkupElement[] = [];
    for (const [article, nested] of work.items(articles)) {
      const fragment = articleMarkup(work, html, article, nested);
      if (fragment !== undefined) work.step(Math.ceil(fragment.length / 32));
      if (fragment !== undefined && binding.identifies(fragment)) identified.push(article);
    }
    if (identified.length === 1) admitted = identified[0];
    else if (articles.size === 0) pageBinding = "no_article_element";
    else if (identified.length === 0) pageBinding = "article_element_not_identified";
    else pageBinding = "several_articles_in_page";
  }

  const pending: PendingTable[] = [];
  const walk = (element: MarkupElement, context: HtmlWalkContext) => {
    const counts = new Map<string, number>();
    for (const child of work.items(element.children)) {
      if (!isElement(child)) continue;
      const position = (counts.get(child.name) ?? 0) + 1;
      counts.set(child.name, position);
      const next: HtmlWalkContext = {
        ...context,
        locator: `${context.locator}/${child.name}[${position}]`,
        hidden: context.hidden || hiddenByMarkup(child),
        insideAdmitted: child.name === "article" ? child === admitted : context.insideAdmitted,
      };
      if (child.name === "section") {
        const heading = childElements(work, child).find(work.visit((candidate) => HTML_HEADINGS.has(candidate.name)));
        const title = heading === undefined ? undefined : textOf(work, heading, TABLE_LIMITS.captionCharacters);
        if (title !== undefined) next.sectionPath = [...context.sectionPath, title];
      }
      if (child.name === "figure") {
        next.figureCaption = textOf(work, childElements(work, child, "figcaption")[0], TABLE_LIMITS.captionCharacters);
      }
      if (child.name === "table") {
        const caption = textOf(work, childElements(work, child, "caption")[0], TABLE_LIMITS.captionCharacters) ?? context.figureCaption;
        const outside = pageBinding ?? (next.hidden ? "outside_admitted_text"
          : admitted !== undefined && !next.insideAdmitted ? "outside_admitted_article" : undefined);
        pending.push({
          element: child, locator: next.locator, sectionPath: context.sectionPath, nestedIn: context.nestedIn,
          publisherId: child.attributes.id, label: undefined, caption,
          notes: htmlTableNotes(work, child, links, byId), blockText: caption,
          ...(outside === undefined ? {} : { binding: outside }),
        });
        walk(child, { ...next, nestedIn: next.locator, figureCaption: undefined });
        continue;
      }
      walk(child, next);
    }
  };
  walk(root, { sectionPath: [], locator: "document", hidden: false, insideAdmitted: admitted === undefined,
    nestedIn: undefined, figureCaption: undefined });
  return foundTables(pending, contentSha256, links, work);
}

/** The text of the page elements a table's cells link to (its notes), in the order the links appear. */
function htmlTableNotes(work: TableWork, table: MarkupElement, links: NoteLinks, byId: ReadonlyMap<string, MarkupElement>): TableNote[] {
  const notes: TableNote[] = [];
  const seen = new Set<string>();
  const visit = (element: MarkupElement) => {
    for (const child of work.items(element.children)) {
      if (!isElement(child) || child.name === "table") continue;
      for (const id of work.items(links.targets(child))) {
        if (seen.has(id) || notes.length >= TABLE_LIMITS.notesPerTable) continue;
        seen.add(id);
        const text = jatsBlockText(byId.get(id)!, work).slice(0, TABLE_LIMITS.captionCharacters);
        notes.push({ id, text });
      }
      visit(child);
    }
  };
  visit(table);
  return notes;
}

/** Each pending table with its ID, its structure and one status, up to the document's limits. */
function foundTables(pending: readonly PendingTable[], contentSha256: string, links: NoteLinks, work: TableWork): TableDiscovery<Iterable<FoundTable>> {
  const kept = pending.slice(0, TABLE_LIMITS.tablesPerDocument);
  return { tables: readGrids(kept, contentSha256, links, work), tables_beyond_limit: pending.length - kept.length };
}

function* readGrids(kept: readonly PendingTable[], contentSha256: string, links: NoteLinks, work: TableWork): Generator<FoundTable> {
  const locatorIds = new Map<string, string>();
  let cellsInDocument = 0;
  for (const [index, entry] of kept.entries()) {
    const order = index + 1;
    const tableId = `tbl_${String(order).padStart(3, "0")}_${sha256(`${contentSha256}\n${entry.locator}`).slice(0, 12)}`;
    locatorIds.set(entry.locator, tableId);
    const base = {
      table_id: tableId, order, locator: entry.locator,
      publisher_id: entry.publisherId,
      label: entry.label, caption: entry.caption, section_path: entry.sectionPath, notes: entry.notes,
      nested_in: entry.nestedIn === undefined ? undefined : locatorIds.get(entry.nestedIn),
      block_text: entry.blockText,
      rows: 0, columns: 0, body_count: 0, cells: [] as TableCell[],
    };
    if (entry.element === undefined) {
      yield { ...base, status: { kind: "unavailable", reason: "markup_unavailable", detail: entry.unavailable! } };
      continue;
    }
    if (entry.binding !== undefined) {
      yield { ...base, status: { kind: "refused", reason: "article_table_binding_unestablished", detail: entry.binding } };
      continue;
    }
    try {
      work.step();
      if (isCalsTable(work, entry.element)) {
        yield { ...base, status: { kind: "refused", reason: "unsupported_table_structure", detail: "oasis_cals_model" } };
        continue;
      }
      const grid = buildGrid(work, entry.element, links);
      if ("refused" in grid) {
        yield { ...base, status: grid.refused === "limit"
          ? { kind: "limit_reached", reason: "computation_limit", detail: grid.detail }
          : { kind: "refused", reason: "unsupported_table_structure", detail: grid.detail } };
        continue;
      }
      if (cellsInDocument + grid.cells.length > TABLE_LIMITS.cellsPerDocument) {
        yield { ...base, status: { kind: "limit_reached", reason: "computation_limit", detail: "cells_per_document" } };
        continue;
      }
      cellsInDocument += grid.cells.length;
      yield { ...base, status: { kind: "parsed" }, rows: grid.rows, columns: grid.columns, body_count: grid.bodies,
        cells: grid.cells };
    } catch (error) {
      if (!(error instanceof TableWorkLimit)) throw error;
      yield { ...base, status: { kind: "limit_reached", reason: "computation_limit", detail: error.detail } };
    }
  }
}

/** Table elements inside a table-wrap, not counting those inside a nested table-wrap or nested in a table's cells. */
function descendantsStoppingAtWraps(work: TableWork, wrap: MarkupElement): MarkupElement[] {
  const found: MarkupElement[] = [];
  const visit = (element: MarkupElement) => {
    for (const child of work.items(element.children)) {
      if (!isElement(child) || child.name === "table-wrap") continue;
      if (isTableElement(child)) { found.push(child); continue; }
      visit(child);
    }
  };
  visit(wrap);
  return found;
}

function textOf(work: TableWork, element: MarkupElement | undefined, limit: number): string | undefined {
  if (element === undefined) return undefined;
  const text = jatsBlockText(element, work);
  return text === "" ? undefined : text.slice(0, limit);
}

function tableNotes(work: TableWork, wrap: MarkupElement): TableNote[] {
  const notes: TableNote[] = [];
  for (const foot of work.items(childElements(work, wrap, "table-wrap-foot"))) {
    const visit = (element: MarkupElement) => {
      for (const child of work.items(childElements(work, element))) {
        if (child.name === "fn") {
          const label = textOf(work, childElements(work, child, "label")[0], 100);
          const text = jatsBlockText({ ...child, children: child.children.filter(work.visit((node) =>
            !(isElement(node) && node.name === "label"))) }, work);
          notes.push({ ...(child.attributes.id === undefined ? {} : { id: child.attributes.id }),
            ...(label === undefined ? {} : { label }), text: text.slice(0, TABLE_LIMITS.captionCharacters) });
        } else if (child.name === "p") {
          const text = jatsBlockText(child, work);
          if (text !== "") notes.push({ text: text.slice(0, TABLE_LIMITS.captionCharacters) });
        } else {
          visit(child);
        }
      }
    };
    visit(foot);
  }
  return notes.slice(0, TABLE_LIMITS.notesPerTable);
}

interface Grid { rows: number; columns: number; bodies: number; cells: TableCell[] }

function parseSpan(value: string | undefined): number | undefined {
  if (value === undefined) return 1;
  const trimmed = value.trim();
  if (!/^[0-9]+$/u.test(trimmed)) return undefined;
  const span = Number(trimmed);
  return span >= 1 && span <= TABLE_LIMITS.span ? span : undefined;
}

/**
 * The table's grid: rows from thead, tbody and tfoot (or rows directly in the table) in document order, each cell with
 * its row and column spans. A span that overlaps another cell or leaves its row group refuses the table.
 */
function buildGrid(work: TableWork, table: MarkupElement, links: NoteLinks):
  Grid | { refused: "structure" | "limit"; detail: string } {
  interface RowEntry { element: MarkupElement; section: TableCell["section"]; body: number | undefined; group: number }
  const rows: RowEntry[] = [];
  let bodies = 0;
  let group = 0;
  let implicitBody: number | undefined;
  for (const child of work.items(childElements(work, table))) {
    if (child.name === "thead" || child.name === "tbody" || child.name === "tfoot") {
      const body = child.name === "tbody" ? bodies++ : undefined;
      group += 1;
      for (const row of work.items(childElements(work, child, "tr"))) rows.push({ element: row, section: child.name, body, group });
      implicitBody = undefined;
    } else if (child.name === "tr") {
      if (implicitBody === undefined) { implicitBody = bodies++; group += 1; }
      rows.push({ element: child, section: "tbody", body: implicitBody, group });
    }
  }
  if (rows.length > TABLE_LIMITS.rowsPerTable) return { refused: "limit", detail: "rows_per_table" };
  const groupEnd = new Map<number, number>();
  rows.forEach(work.visit((row, index) => groupEnd.set(row.group, index + 1)));
  const occupied = new Map<number, Set<number>>();
  const taken = (row: number, column: number) => occupied.get(row)?.has(column) === true;
  const cells: TableCell[] = [];
  let columns = 0;
  for (const [rowIndex, row] of work.items(rows.entries())) {
    let column = 0;
    for (const cellElement of work.items(childElements(work, row.element))) {
      if (cellElement.name !== "th" && cellElement.name !== "td") continue;
      while (taken(rowIndex, column)) {
        work.step();
        column += 1;
      }
      const rowSpan = parseSpan(cellElement.attributes.rowspan);
      const columnSpan = parseSpan(cellElement.attributes.colspan);
      if (rowSpan === undefined || columnSpan === undefined) return { refused: "structure", detail: "invalid_span" };
      if (rowIndex + rowSpan > groupEnd.get(row.group)!) return { refused: "structure", detail: "span_leaves_row_group" };
      if (column + columnSpan > TABLE_LIMITS.columnsPerTable) return { refused: "limit", detail: "columns_per_table" };
      for (let r = rowIndex; r < rowIndex + rowSpan; r += 1) {
        work.step();
        for (let c = column; c < column + columnSpan; c += 1) {
          work.step();
          if (taken(r, c)) return { refused: "structure", detail: "overlapping_cells" };
          let set = occupied.get(r);
          if (set === undefined) { set = new Set(); occupied.set(r, set); }
          set.add(c);
        }
      }
      if (cells.length >= TABLE_LIMITS.cellsPerTable) return { refused: "limit", detail: "cells_per_table" };
      const content = cellContent(work, cellElement, links);
      const headersAttribute = cellElement.attributes.headers?.trim();
      cells.push({
        index: cells.length, row: rowIndex, column, row_span: rowSpan, column_span: columnSpan,
        element: cellElement.name, section: row.section, body: row.body,
        text: content.text, number_text: content.numberText, footnotes: content.footnotes,
        unlinked_mark_with_digit: content.unlinkedDigit, holds_nested_table: content.nested,
        id: cellElement.attributes.id, scope: cellElement.attributes.scope?.trim().toLowerCase(),
        headers_attribute: headersAttribute === undefined || headersAttribute === "" ? undefined
          : headersAttribute.split(/\s+/u),
        header: cellElement.name === "th" || row.section === "thead",
        column_headers: [], row_headers: [], row_label: undefined, association: "established",
      });
      column += columnSpan;
      columns = Math.max(columns, column);
    }
  }
  associateHeaders(cells, work);
  return { rows: rows.length, columns, bodies, cells };
}

/**
 * A line without its invisible format characters (Unicode Cf: direction marks, zero-width space, word joiner), except
 * a run of them that stands between two digits. That run stays, so the number reader ends one number there and never
 * joins the two into a number the table does not hold. One pass over the line: each run is matched once.
 */
function withoutFormatMarksBesideNumbers(line: string): string {
  return line.replace(/(\p{Nd}?)\p{Cf}+(?=(\p{Nd}?))/gu, (run: string, before: string, after: string) =>
    before !== "" && after !== "" ? run : before);
}

/** A cell's text, and its text without footnote marks that markup links to a note. */
function cellContent(work: TableWork, cell: MarkupElement, links: NoteLinks):
  { text: string; numberText: string; footnotes: string[]; unlinkedDigit: boolean; nested: boolean } {
  let text = "";
  // Keep structural line breaks out of the number reader's space-grouping grammar.
  // Ordinary whitespace within a line is still collapsed as in the displayed quotation.
  const numberLines = [""];
  const footnotes: string[] = [];
  let unlinkedDigit = false;
  let nested = false;
  const linkedReference = (element: MarkupElement) => links.targets(element).length > 0;
  const onlyLinkedReferences = (element: MarkupElement) => element.children.every(work.visit((child) =>
    typeof child === "string" ? child.trim() === "" : linkedReference(child)));
  const collectLinks = (element: MarkupElement) => {
    for (const target of work.items(links.targets(element))) footnotes.push(target);
    for (const child of work.items(element.children)) if (isElement(child)) collectLinks(child);
  };
  const visit = (element: MarkupElement, inMark: boolean) => {
    for (const child of work.items(element.children)) {
      if (typeof child === "string") {
        work.step(Math.ceil(child.length / 32));
        text += child;
        if (!inMark) numberLines[numberLines.length - 1] += child;
        continue;
      }
      if (isTableElement(child)) { nested = true; text += " "; numberLines.push(""); continue; }
      if (BREAK_ELEMENTS.has(child.name)) { text += " "; if (!inMark) numberLines.push(""); }
      const linked = linkedReference(child) || (child.name === "sup" && onlyLinkedReferences(child) &&
        child.children.some(work.visit((node) => isElement(node))));
      if (linked) {
        collectLinks(child);
      } else if ((links.markNames.has(child.name) || (child.name === "a" && child.attributes.href?.startsWith("#"))) &&
        /\p{Nd}/u.test(jatsBlockText(child, work))) {
        unlinkedDigit = true;
      }
      visit(child, inMark || linked);
      if (BREAK_ELEMENTS.has(child.name)) { text += " "; if (!inMark) numberLines.push(""); }
    }
  };
  visit(cell, false);
  const lines = numberLines.map(work.visit((line) => collapse(withoutFormatMarksBesideNumbers(line))));
  return { text: collapse(text).slice(0, TABLE_LIMITS.cellTextCharacters),
    numberText: lines.filter(work.visit(Boolean))
      .join("\n").slice(0, TABLE_LIMITS.cellTextCharacters).normalize("NFC"),
    footnotes: [...new Set(footnotes)], unlinkedDigit, nested };
}

function contains(startA: number, spanA: number, startB: number, spanB: number): boolean {
  return startA <= startB && startB + spanB <= startA + spanA;
}

interface HeaderLine {
  headers: Array<{ cell: TableCell; block: number }>;
}

/** Index one axis in scan order. A data cell separates two runs of headers; an empty slot does not. */
function indexHeaderLines(lines: Map<number, TableCell[]>, position: (cell: TableCell) => number, work: TableWork) {
  const index = new Map<number, HeaderLine>();
  for (const [line, cells] of work.items(lines)) {
    const headers: HeaderLine["headers"] = [];
    let block = 0;
    let inBlock = false;
    cells.sort((a, b) => { work.step(); return position(a) - position(b); });
    for (const cell of work.items(cells)) {
      if (cell.header) {
        if (!inBlock) block++;
        headers.push({ cell, block });
      }
      inBlock = cell.header;
    }
    index.set(line, { headers });
  }
  return index;
}

/**
 * Which header cells head each cell, by markup: a headers attribute's ids when the cell has one; otherwise column headers
 * (header cells in thead, th with scope col or colgroup, or th in a row of header cells only) above it, and row headers
 * (th with scope row or rowgroup, or th in a row that also has data cells) to its left, less those a later header block
 * hides (the HTML standard's scan: a header row repeated above each row group heads that group only). A cell that spans
 * past a column header's columns, or a headers attribute naming no cell, makes the association ambiguous.
 */
function associateHeaders(cells: TableCell[], work: TableWork): void {
  const rows = new Map<number, TableCell[]>();
  const columns = new Map<number, TableCell[]>();
  const dataRows = new Set<number>();
  const labels = new Map<number, TableCell>();
  const byId = new Map<string, TableCell>();
  const indexSpan = (lines: Map<number, TableCell[]>, start: number, span: number, cell: TableCell) => {
    for (let line = start; line < start + span; line++) {
      work.step();
      const list = lines.get(line);
      if (list) list.push(cell);
      else lines.set(line, [cell]);
    }
  };
  for (const cell of work.items(cells)) {
    indexSpan(rows, cell.row, cell.row_span, cell);
    indexSpan(columns, cell.column, cell.column_span, cell);
    if (cell.column === 0) {
      for (let r = cell.row; r < cell.row + cell.row_span; r++) {
        work.step();
        labels.set(r, cell);
      }
    }
    if (!cell.header) dataRows.add(cell.row);
    if (cell.id !== undefined && !byId.has(cell.id)) byId.set(cell.id, cell);
  }
  const byRow = indexHeaderLines(rows, (cell) => cell.column, work);
  const byColumn = indexHeaderLines(columns, (cell) => cell.row, work);
  const columnHeader = (cell: TableCell) => cell.section === "thead" || cell.scope === "col" ||
    cell.scope === "colgroup" || (cell.scope === undefined && !dataRows.has(cell.row));
  const rowHeader = (cell: TableCell) => cell.section !== "thead" && (cell.scope === "row" ||
    cell.scope === "rowgroup" || (cell.scope === undefined && dataRows.has(cell.row)));

  const reached = (cell: TableCell, up: boolean) => {
    const found = new Set<number>();
    const lines = up ? byColumn : byRow;
    const lineStart = up ? cell.column : cell.row;
    const span = up ? cell.column_span : cell.row_span;
    const origin = up ? cell.row : cell.column;
    for (let line = lineStart; line < lineStart + span; line++) {
      work.step();
      const heads = lines.get(line)!.headers;
      let lo = 0;
      let hi = heads.length;
      while (lo < hi) {
        work.step();
        const mid = Math.floor((lo + hi) / 2);
        const other = heads[mid]!.cell;
        if ((up ? other.row : other.column) <= origin) lo = mid + 1;
        else hi = mid;
      }
      // Only the nearest uninterrupted block can contribute headers of a given position and span.
      const nearestBlock = new Map<string, number>();
      for (let i = lo - 1; i >= 0; i--) {
        work.step();
        const { cell: head, block } = heads[i]!;
        const start = up ? head.column : head.row;
        const width = up ? head.column_span : head.row_span;
        const key = `${start}:${width}`;
        const nearer = nearestBlock.get(key);
        if (nearer !== undefined && nearer !== block) continue;
        nearestBlock.set(key, block);
        if (head === cell || !(up ? columnHeader(head) : rowHeader(head))) continue;
        if (!contains(start, width, lineStart, span)) {
          if (up) cell.association = "ambiguous_cell_association";
          else continue;
        }
        found.add(head.index);
      }
    }
    return [...found].sort((a, b) => { work.step(); return a - b; });
  };

  for (const cell of work.items(cells)) {
    if (cell.headers_attribute !== undefined) {
      const named = cell.headers_attribute.map(work.visit((id) => byId.get(id)));
      if (named.some(work.visit((header) => header === undefined || header === cell))) {
        cell.association = "ambiguous_cell_association";
      } else {
        for (const header of work.items(named as TableCell[])) {
          if (header.row + header.row_span <= cell.row) cell.column_headers.push(header.index);
          else cell.row_headers.push(header.index);
        }
      }
    } else {
      cell.column_headers = reached(cell, true);
      if (!cell.header) cell.row_headers = reached(cell, false);
    }
    const label = labels.get(cell.row);
    if (cell.column > 0 && label && contains(label.row, label.row_span, cell.row, cell.row_span)) cell.row_label = label.index;
  }
}


function sha256(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}
