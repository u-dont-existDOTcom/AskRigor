import { createHash } from "node:crypto";

import { XMLParser } from "fast-xml-parser";
import { z } from "zod";

import type { EuropePmcFullTextArticle } from "./europe-pmc-full-text.js";

const orderedParser = new XMLParser({
  preserveOrder: true,
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  textNodeName: "#text",
  parseTagValue: false,
  trimValues: false
});
const sha256Schema = z.string().regex(/^[a-f0-9]{64}$/u);
const blockIdSchema = z.string().regex(/^jats_[0-9]{6}_[a-f0-9]{12}$/u);
const MAX_BLOCK_TEXT_LENGTH = 200_000;
const MAX_BLOCKS = 100_000;
const MAX_SECTION_PATHS = 10_000;
const sectionPathSchema = z.array(z.string().min(1).max(500)).max(20);
const AUTHOR_DISCLOSURE_FOOTNOTE_TYPES = new Set([
  "conflict", "coi-statement", "COI-statement", "financial-disclosure", "supported-by"
]);
const ARTICLE_METADATA_TYPES = new Set(["funding", "funding-information", ...AUTHOR_DISCLOSURE_FOOTNOTE_TYPES]);
const ARTICLE_METADATA_ELEMENTS = ["funding-group", "funding-statement", "ack"];
// Named JATS footnote types whose purpose is already clear from the markup.
const NON_DISCLOSURE_FOOTNOTE_TYPES = new Set([
  "abbr", "com", "con", "corresp", "current-aff", "deceased", "edited-by", "equal", "on-leave",
  "participating-researchers", "present-address", "presented-at", "presented-by", "previously-at",
  "reprint", "study-group-members", "supplementary-material"
]);

export const jatsStudyBlockSchema = z.object({
  block_id: blockIdSchema,
  kind: z.enum(["abstract", "paragraph", "table", "figure_caption", "list_item"]),
  section_path: sectionPathSchema,
  text: z.string().min(1).max(MAX_BLOCK_TEXT_LENGTH),
  text_sha256: sha256Schema,
  figure_label: z.string().min(1).max(120).optional()
}).strict();

export const jatsStudyIndexSchema = z.object({
  source: z.object({
    pmcid: z.string().regex(/^PMC[1-9]\d{0,15}$/u),
    provider: z.literal("ncbi_pmc").optional(),
    version: z.literal("author_manuscript").optional(),
    pmid: z.string().optional(),
    doi: z.string().optional(),
    title: z.string().optional(),
    content_sha256: sha256Schema,
    document_completeness: z.enum(["full_text_with_body", "front_matter_only"])
  }).strict(),
  section_paths: z.array(sectionPathSchema).max(MAX_SECTION_PATHS),
  blocks: z.array(jatsStudyBlockSchema).max(MAX_BLOCKS),
  article_metadata_block_ids: z.array(blockIdSchema).max(100_000).optional(),
  oversized_auxiliary_block_omitted: z.literal(true).optional(),
  publisher_notes_omitted: z.literal(true).optional(),
  unread_visual_components: z.object({
    figures: z.array(z.string()).max(8),
    figure_labels: z.array(z.string().min(1).max(120).nullable()).max(8).optional(),
    // Keep the public summary sample; the visual audit also needs the rest of the exact IDs.
    additional_figure_references: z.array(z.object({reference:z.string().min(1).max(80),
      label:z.string().min(1).max(120).nullable()}).strict()).max(3992).optional(),
    tables: z.array(z.string()).max(8),
    more_figures: z.number().int().nonnegative(),
    more_tables: z.number().int().nonnegative(),
  }).strict().optional(),
}).strict();

export type JatsStudyBlock = z.output<typeof jatsStudyBlockSchema>;
export type JatsStudyIndex = z.output<typeof jatsStudyIndexSchema>;

/**
 * Builds a stable source-linked text index from already identity-checked JATS.
 * This indexes inspectable content; it does not interpret study quality.
 */
export function indexJatsStudyDocument(
  article: EuropePmcFullTextArticle, visualEvidence = false
): JatsStudyIndex {
  const actualHash = sha256(article.xml);
  if (actualHash !== article.content_sha256) {
    throw new Error("JATS study source hash mismatch");
  }
  let parsed: unknown;
  try {
    parsed = orderedParser.parse(article.xml);
  } catch {
    throw new Error("JATS study XML was not parseable");
  }
  const root = Array.isArray(parsed) ? parsed : [];
  const container = article.provider === "ncbi_pmc" ? findNamedChildren(root, "pmc-articleset")[0] ?? [] : root;
  const articleNode = findNamedChildren(container, "article")[0];
  if (articleNode === undefined) throw new Error("JATS study article root was missing");

  const blocks: JatsStudyBlock[] = [];
  const sectionPaths = new Map<string, string[]>();
  const front = findNamedChildren(articleNode, "front")[0];
  if (front !== undefined) {
    for (const abstract of findNamedDescendants(front, "abstract")) {
      addBlock(blocks, "abstract", ["Abstract"], textContent(abstract));
      sectionPaths.set(JSON.stringify(["Abstract"]), ["Abstract"]);
    }
  }
  const body = findNamedChildren(articleNode, "body")[0];
  const beforeBody = blocks.length;
  if (body !== undefined) visitContainer(body, [], blocks, sectionPaths);
  // Only a body that gave the index a block counts: a scanned article whose body is a heading and a page image must not
  // become readable through a floating caption (Codex's fifth review of #616). Text the index has no block kind for,
  // such as preformatted text, isn't indexed in a body either.
  const bodyIndexed = blocks.length > beforeBody;
  if (article.provider === "ncbi_pmc" && article.document_completeness === "full_text_with_body" && !bodyIndexed)
    throw new Error("NCBI PMC article body could not be indexed");

  // Append newly indexed sections so established abstract and body block IDs stay stable.
  const auxiliaryCoverage: AuxiliaryCoverage = { omittedOversizedBlock: false, articleMetadataBlockIds: new Set() };
  // Material after the body never takes the index past its section-path limit (Codex's reviews of #616: an article at
  // the limit failed whole when one more path was added). What has no room is reported as left out, and only when it
  // holds something the index would have kept (a reference list alone is not).
  const roomFor = (path: string[], wouldKeep: () => boolean): boolean => {
    if (sectionPaths.has(JSON.stringify(path)) || sectionPaths.size < MAX_SECTION_PATHS) return true;
    if (wouldKeep()) auxiliaryCoverage.omittedOversizedBlock = true;
    return false;
  };
  // Whether a region after the body holds anything the index would keep or report: a dry run on a copy.
  const keepsSomething = (nodes: OrderedNode[]) => (): boolean => {
    const probe: JatsStudyBlock[] = [];
    const coverage: AuxiliaryCoverage = { omittedOversizedBlock: false, articleMetadataBlockIds: new Set() };
    visitContainer(nodes, ["Probe"], probe, new Map(), coverage);
    return probe.length > 0 || coverage.omittedOversizedBlock;
  };
  const articleMeta = front === undefined ? undefined : findNamedChildren(front, "article-meta")[0];
  let publisherNotesOmitted = [...(front ?? []), ...(articleMeta ?? [])].some((node) =>
    (namedChildren(node, "notes") ?? namedChildren(node, "fn-group"))?.some(hasPublisherNoteText)
  );
  if (articleMeta !== undefined) {
    const addFrontMatter = (path: string[], nodes: OrderedNode[][]): void => {
      if (nodes.length > 0 && !roomFor(path, () => nodes.some((node) => normalizeText(textContent(node)).length > 0))) return;
      const before = blocks.length;
      for (const children of nodes) addBlock(blocks, "paragraph", path, textContent(children), auxiliaryCoverage);
      if (blocks.length > before) sectionPaths.set(JSON.stringify(path), path);
      recordArticleMetadata(auxiliaryCoverage, blocks, before);
    };
    addFrontMatter(["Funding"], findNamedChildren(articleMeta, "funding-group"));
    const disclosures: OrderedNode[][] = [];
    for (const notes of findNamedChildren(articleMeta, "author-notes")) {
      for (const node of notes) {
        const note = namedChildren(node, "fn");
        const type = asAttributes(node)?.["@_fn-type"];
        if (note !== undefined && typeof type === "string" && AUTHOR_DISCLOSURE_FOOTNOTE_TYPES.has(type)) {
          disclosures.push(note);
        } else {
          publisherNotesOmitted ||= hasPublisherNoteText(node);
        }
      }
    }
    addFrontMatter(["Author disclosures"], disclosures);
  }
  const back = findNamedChildren(articleNode, "back")[0];
  if (back !== undefined && roomFor(["Back matter"], keepsSomething(back))) {
    const path = ["Back matter"];
    const before = blocks.length;
    visitContainer(back, path, blocks, sectionPaths, auxiliaryCoverage);
    if (blocks.length > before) sectionPaths.set(JSON.stringify(path), path);
  }
  // Some articles keep their tables and figures in a floats-group after the back matter rather than where the body
  // cites them (AskRigor-lessons#91): without it the read ends without the table bodies the paper prints.
  // They belong to a body: without one, a caption alone must not make an article look readable.
  const floats = findNamedChildren(articleNode, "floats-group")[0];
  if (floats !== undefined && bodyIndexed && roomFor(["Tables and figures"], keepsSomething(floats))) {
    const path = ["Tables and figures"];
    const before = blocks.length;
    visitContainer(floats, path, blocks, sectionPaths, auxiliaryCoverage);
    if (blocks.length > before) sectionPaths.set(JSON.stringify(path), path);
  }

  if (!visualEvidence) for (const block of blocks) delete block.figure_label;
  const unread = unreadVisualComponents(articleNode, blocks, visualEvidence);
  const index = {
    source: {
      pmcid: article.pmcid,
      ...(article.provider === undefined ? {} : { provider: article.provider }),
      ...(article.version === undefined ? {} : { version: article.version }),
      ...(article.pmid === undefined ? {} : { pmid: article.pmid }),
      ...(article.doi === undefined ? {} : { doi: article.doi }),
      ...(article.title === undefined ? {} : { title: article.title }),
      content_sha256: article.content_sha256,
      document_completeness: article.document_completeness
    },
    section_paths: [...sectionPaths.values()],
    blocks,
    ...(auxiliaryCoverage.articleMetadataBlockIds.size > 0
      ? { article_metadata_block_ids: [...auxiliaryCoverage.articleMetadataBlockIds] } : {}),
    ...(auxiliaryCoverage.omittedOversizedBlock ? { oversized_auxiliary_block_omitted: true } : {}),
    ...(publisherNotesOmitted ? { publisher_notes_omitted: true } : {}),
    ...(unread === undefined ? {} : { unread_visual_components: unread }),
  };
  return jatsStudyIndexSchema.parse(index);
}

/** The structural markup can identify material outside the extraction, even when the captions were returned. */
function unreadVisualComponents(
  nodes: OrderedNode[],
  blocks: readonly JatsStudyBlock[], visualEvidence: boolean,
): JatsStudyIndex["unread_visual_components"] {
  const sampleLimit = 8;
  const figures: string[] = [];
  const figureLabels: (string | null)[] = [];
  const additionalFigureReferences: {reference:string;label:string|null}[] = [];
  const seenFigureReferences = new Set<string>();
  const tables: string[] = [];
  let moreFigures = 0;
  let moreTables = 0;
  let figure = 0;
  let table = 0;
  const reference = (node: OrderedNode, fallback: string): string => {
    const id = asAttributes(node)?.["@_id"];
    return typeof id === "string" && /^[a-z][a-z0-9._-]{0,27}$/iu.test(id) ? id : fallback;
  };
  const visit = (container: OrderedNode[]): void => {
    for (const node of container) {
      const fig = namedChildren(node, "fig");
      if (fig !== undefined) {
        figure += 1;
        if (["graphic", "inline-graphic"].some((tag) => findNamedDescendants(fig, tag).length > 0)) {
          let id = reference(node, `figure ${figure}`);
          if (visualEvidence && seenFigureReferences.has(id)) id = `figure ${figure}`;
          seenFigureReferences.add(id);
          const text = directNamedText(fig, "label");
          const label = text && text.length <= 120 ? text : null;
          if (figures.length < sampleLimit) {
            figures.push(id);
            figureLabels.push(label);
          } else {
            moreFigures += 1;
            if (additionalFigureReferences.length < 3992)
              additionalFigureReferences.push({reference:id,label});
          }
        }
      }
      const tab = namedChildren(node, "table-wrap");
      if (tab !== undefined) {
        table += 1;
        const body = findNamedDescendants(tab, "tbody");
        const cells = (body.length === 0 ? [tab] : body).flatMap((section) =>
          findNamedDescendants(section, "td"));
        // Indexed tables are extracted as a unit, including any label or caption. They can also sit inside indexed prose.
        const tableText = normalizeText(textContent(tab));
        const indexed = cells.some((cell) => textContent(cell).trim() !== "") &&
          blocks.some(({ text }) => text.includes(tableText));
        if (!indexed) {
          if (tables.length < sampleLimit) tables.push(reference(node, `table ${table}`));
          else moreTables += 1;
        }
      }
      for (const children of childArrays(node)) visit(children);
    }
  };
  visit(nodes);
  return figures.length === 0 && tables.length === 0 ? undefined
    : { figures, tables, more_figures: moreFigures, more_tables: moreTables,
      ...(visualEvidence && figureLabels.some(label=>label!==null) ? {figure_labels:figureLabels} : {}),
      ...(visualEvidence && additionalFigureReferences.length ? {additional_figure_references:additionalFigureReferences} : {}) };
}

type AuxiliaryCoverage = { omittedOversizedBlock: boolean; articleMetadataBlockIds: Set<string> };

function recordArticleMetadata(coverage: AuxiliaryCoverage, blocks: JatsStudyBlock[], from: number): void {
  for (const block of blocks.slice(from)) coverage.articleMetadataBlockIds.add(block.block_id);
}

function isDeclaredArticleMetadata(node: OrderedNode): boolean {
  if (ARTICLE_METADATA_ELEMENTS.some((name) => namedChildren(node, name) !== undefined)) return true;
  const attributes = asAttributes(node);
  const type = attributes?.["@_fn-type"] ?? attributes?.["@_notes-type"] ?? attributes?.["@_sec-type"];
  return typeof type === "string" && ARTICLE_METADATA_TYPES.has(type);
}

function visitContainer(
  nodes: OrderedNode[],
  sectionPath: string[],
  blocks: JatsStudyBlock[],
  sectionPaths: Map<string, string[]>,
  auxiliaryCoverage?: AuxiliaryCoverage
): void {
  for (const node of nodes) {
    const before = blocks.length;
    visitNode(node, sectionPath, blocks, sectionPaths, auxiliaryCoverage);
    if (auxiliaryCoverage !== undefined && blocks.length > before && isDeclaredArticleMetadata(node)) {
      recordArticleMetadata(auxiliaryCoverage, blocks, before);
    }
  }
}

function visitNode(
  node: OrderedNode,
  sectionPath: string[],
  blocks: JatsStudyBlock[],
  sectionPaths: Map<string, string[]>,
  auxiliaryCoverage?: AuxiliaryCoverage
): void {
  if (auxiliaryCoverage !== undefined && namedChildren(node, "ref-list") !== undefined) return;
  const sec = namedChildren(node, "sec");
  if (sec !== undefined) {
    const title = directNamedText(sec, "title") ?? "Untitled section";
    const longBodyHeading = auxiliaryCoverage === undefined && title.length > 500;
    const nextPath = [...sectionPath, longBodyHeading ? `${title.slice(0, 499)}…` : title];
    // An auxiliary section that cannot be indexed must not invalidate the article body.
    // An auxiliary section that would pass the section-path limit is left out too, keeping one path free for its
    // region's own path (recorded after its sections) unless that path is already there.
    const reserve = sectionPath.length > 0 && !sectionPaths.has(JSON.stringify(sectionPath.slice(0, 1))) ? 1 : 0;
    if (auxiliaryCoverage !== undefined && (!sectionPathSchema.safeParse(nextPath).success ||
        !sectionPaths.has(JSON.stringify(nextPath)) && sectionPaths.size >= MAX_SECTION_PATHS - reserve)) {
      auxiliaryCoverage.omittedOversizedBlock = true;
      return;
    }
    sectionPaths.set(JSON.stringify(nextPath), nextPath);
    if (longBodyHeading) addBlock(blocks, "paragraph", nextPath, title);
    visitContainer(sec, nextPath, blocks, sectionPaths, auxiliaryCoverage);
    return;
  }
  const paragraph = namedChildren(node, "p");
  if (paragraph !== undefined) {
    addBlock(blocks, "paragraph", sectionPath, textContent(paragraph), auxiliaryCoverage);
    return;
  }
  const table = namedChildren(node, "table-wrap");
  if (table !== undefined) {
    addBlock(blocks, "table", sectionPath, textContent(table), auxiliaryCoverage);
    return;
  }
  const figure = namedChildren(node, "fig");
  if (figure !== undefined) {
    const caption = findNamedDescendants(figure, "caption")[0];
    if (caption !== undefined) {
      const first = blocks.length;
      addBlock(blocks, "figure_caption", sectionPath, textContent(caption), auxiliaryCoverage);
      const label = directNamedText(figure, "label");
      if (blocks.length > first && label && label.length <= 120) blocks[first]!.figure_label = label;
    }
    return;
  }
  const list = namedChildren(node, "list");
  if (list !== undefined) {
    for (const item of findNamedDescendants(list, "list-item")) {
      addBlock(blocks, "list_item", sectionPath, textContent(item), auxiliaryCoverage);
    }
    return;
  }
  for (const child of childArrays(node)) {
    visitContainer(child, sectionPath, blocks, sectionPaths, auxiliaryCoverage);
  }
}

function addBlock(
  blocks: JatsStudyBlock[],
  kind: JatsStudyBlock["kind"],
  sectionPath: string[],
  rawText: string,
  auxiliaryCoverage?: AuxiliaryCoverage
): void {
  const text = normalizeText(rawText);
  if (text.length === 0) return;
  // Material after the body stops at the index's limit rather than failing the whole index (Codex's review of #616:
  // 100,000 figures in a floats-group failed the article body with them).
  if (auxiliaryCoverage !== undefined && blocks.length >= MAX_BLOCKS) {
    auxiliaryCoverage.omittedOversizedBlock = true;
    return;
  }
  if (text.length > MAX_BLOCK_TEXT_LENGTH) {
    if (auxiliaryCoverage !== undefined) {
      auxiliaryCoverage.omittedOversizedBlock = true;
      return;
    }
    throw new Error("JATS study block exceeds indexing limit");
  }
  const textHash = sha256(text);
  blocks.push({
    block_id: `jats_${String(blocks.length + 1).padStart(6, "0")}_${textHash.slice(0, 12)}`,
    kind,
    section_path: sectionPath,
    text,
    text_sha256: textHash
  });
}

type OrderedNode = Record<string, unknown>;

function asAttributes(node: OrderedNode): OrderedNode | undefined {
  const attributes = node[":@"];
  return isRecord(attributes) ? attributes : undefined;
}

function hasPublisherNoteText(node: OrderedNode): boolean {
  const type = asAttributes(node)?.["@_fn-type"];
  if (namedChildren(node, "corresp") !== undefined ||
      (typeof type === "string" && NON_DISCLOSURE_FOOTNOTE_TYPES.has(type) && namedChildren(node, "fn") !== undefined) ||
      namedChildren(node, "title") !== undefined || namedChildren(node, "label") !== undefined) return false;
  const text = node["#text"];
  if ((typeof text === "string" || typeof text === "number") && String(text).trim() !== "") return true;
  return childArrays(node).some((children) => children.some(hasPublisherNoteText));
}

function findNamedChildren(nodes: OrderedNode[], name: string): OrderedNode[][] {
  const found: OrderedNode[][] = [];
  for (const node of nodes) {
    const children = namedChildren(node, name);
    if (children !== undefined) found.push(children);
  }
  return found;
}

function findNamedDescendants(nodes: OrderedNode[], name: string): OrderedNode[][] {
  const found = findNamedChildren(nodes, name);
  for (const node of nodes) {
    for (const children of childArrays(node)) {
      found.push(...findNamedDescendants(children, name));
    }
  }
  return found;
}

function namedChildren(node: OrderedNode, name: string): OrderedNode[] | undefined {
  const value = node[name];
  return Array.isArray(value)
    ? value.filter(isRecord)
    : undefined;
}

function childArrays(node: OrderedNode): OrderedNode[][] {
  return Object.entries(node)
    .filter(([key, value]) => key !== ":@" && key !== "#text" && Array.isArray(value))
    .map(([, value]) => (value as unknown[]).filter(isRecord));
}

function directNamedText(nodes: OrderedNode[], name: string): string | undefined {
  const children = findNamedChildren(nodes, name)[0];
  if (children === undefined) return undefined;
  const text = normalizeText(textContent(children));
  return text.length === 0 ? undefined : text;
}

function textContent(nodes: OrderedNode[]): string {
  const values: string[] = [];
  for (const node of nodes) {
    if (typeof node["#text"] === "string" || typeof node["#text"] === "number") {
      values.push(String(node["#text"]));
    }
    for (const child of childArrays(node)) values.push(textContent(child));
  }
  return values.join(" ");
}

function normalizeText(value: string): string {
  return value.replace(/\s+/gu, " ").trim();
}

function isRecord(value: unknown): value is OrderedNode {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sha256(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}
