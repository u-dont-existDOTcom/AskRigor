import { z } from "zod";

import { publicBasisSchema } from "./full-text-admission.js";
import { doiFromInput, DOI_PATTERN } from "./doi.js";

import {
  jatsStudyIndexSchema,
  type JatsStudyIndex
} from "./jats-study-index.js";

const sha256Schema = z.string().regex(/^[a-f0-9]{64}$/u);

export const PDF_ARTICLE_BODY_SECTION = "Article body";

export const auditableDocumentBlockSchema = z.object({
  block_id: z.string().regex(/^(?:jats|pdf|direct)_[0-9]{6}_[a-f0-9]{12}$/u),
  kind: z.enum([
    "abstract",
    "paragraph",
    "table",
    "figure_caption",
    "list_item",
    "page_text"
  ]),
  section_path: z.array(z.string().min(1).max(500)).max(20),
  page_number: z.number().int().positive().optional(),
  text: z.string().min(1).max(200_000),
  text_sha256: sha256Schema,
  figure_label: z.string().min(1).max(120).optional()
}).strict();

export const auditableDocumentIndexSchema = z.object({
  source: z.object({
    provider: z.enum(["europe_pmc", "ncbi_pmc", "unpaywall_open_location", "direct_candidate", "client_supplied", "owner_library"]),
    retrieval_provider: z.literal("owner_library").optional(),
    public_basis: publicBasisSchema.optional(),
    primary_identifier: z.string().min(1).max(2_048),
    canonical_url: z.string().url(),
    pmcid: z.string().regex(/^PMC[1-9]\d{0,15}$/u).optional(),
    pmid: z.string().optional(),
    doi: z.string().optional(),
    title: z.string().optional(),
    version: z.string().optional(), // The manuscript version, for example the label supplied by Unpaywall.
    edition: z.string().optional(), // An edition identified by the held copy, when available.
    format: z.enum(["jats_xml", "pdf_text", "html_text", "plain_text"]),
    content_sha256: sha256Schema,
    document_completeness: z.literal("full_text_with_body"),
    identity_verification: z.enum(["pmcid_exact", "doi_exact", "pii_exact", "title_match"])
  }).strict(),
  section_paths: z.array(z.array(z.string().min(1).max(500)).max(20)).max(10_000),
  blocks: z.array(auditableDocumentBlockSchema).min(1).max(100_000),
  unread_visual_components: jatsStudyIndexSchema.shape.unread_visual_components,
  // Advisory only: separate from the optional JATS visual-audit inventory and its admission rules.
  html_component_gaps: z.object({
    tables: z.array(z.string().min(1).max(160)).max(8),
    // Structural captions for comparison with an already-known PDF; never signed or returned as a new wire field.
    table_labels: z.array(z.string().min(1).max(160)).max(8).optional(),
    figures: z.array(z.string().min(1).max(160)).max(8),
    more_tables: z.number().int().nonnegative(),
    more_figures: z.number().int().nonnegative(),
    inspection_limited: z.literal(true).optional(),
    alternate_pdf: z.literal(true).optional()
  }).strict().optional(),
  visual_indexed: z.literal(true).optional(),
  pdf_body_review: z.literal(true).optional()
}).strict();

export type AuditableDocumentBlock = z.output<typeof auditableDocumentBlockSchema>;
export type AuditableDocumentIndex = z.output<typeof auditableDocumentIndexSchema>;

// Source wrappers can replace the public provenance fields while retaining the same indexed blocks.
const documentDoiByBlocks = new WeakMap<AuditableDocumentIndex["blocks"], string>();

export function rememberDocumentDeclaredDoi(index: AuditableDocumentIndex, doi: string | undefined): void {
  if (doi !== undefined) documentDoiByBlocks.set(index.blocks, doi);
}

export function documentDeclaredDoi(index: AuditableDocumentIndex): string | undefined {
  return documentDoiByBlocks.get(index.blocks);
}

export function toAuditableDocumentIndex(
  rawIndex: JatsStudyIndex, visualEvidence = false
): AuditableDocumentIndex {
  const index = jatsStudyIndexSchema.parse(rawIndex);
  if (index.source.document_completeness !== "full_text_with_body") {
    throw new Error("Auditable document requires complete full text");
  }
  const document = auditableDocumentIndexSchema.parse({
    source: {
      provider: index.source.provider ?? "europe_pmc",
      primary_identifier: index.source.pmcid,
      canonical_url: index.source.provider === "ncbi_pmc" ? `https://pmc.ncbi.nlm.nih.gov/articles/${index.source.pmcid}/` : `https://europepmc.org/articles/${index.source.pmcid}`,
      ...(index.source.version === undefined ? {} : { version: index.source.version }),
      pmcid: index.source.pmcid,
      ...(index.source.pmid === undefined ? {} : { pmid: index.source.pmid }),
      ...(index.source.doi === undefined ? {} : { doi: index.source.doi }),
      ...(index.source.title === undefined ? {} : { title: index.source.title }),
      format: "jats_xml",
      content_sha256: index.source.content_sha256,
      document_completeness: "full_text_with_body",
      identity_verification: "pmcid_exact"
    },
    ...(visualEvidence ? { visual_indexed: true, ...(index.unread_visual_components ? { unread_visual_components: index.unread_visual_components } : {}) } : {}),
    section_paths: index.section_paths,
    blocks: index.blocks
  });
  if (index.source.doi !== undefined) {
    const doi = doiFromInput(index.source.doi);
    if (DOI_PATTERN.test(doi)) rememberDocumentDeclaredDoi(document, doi);
  }
  return document;
}

/** These are extraction boundaries, not a statement about study quality or about independently inspected assets. */
export function htmlComponentBoundary(index: AuditableDocumentIndex): string | undefined {
  const gaps = index.html_component_gaps;
  if (!gaps) return undefined;
  const list = (items: string[], more: number) => items.join(", ") + (more ? " and " + more + " more" : "");
  return [
    gaps.tables.length ? "Table bodies unavailable in the extracted web text: " + list(gaps.tables, gaps.more_tables) + "." : "",
    gaps.figures.length ? "Figure content not inspected by the web text extraction: " + list(gaps.figures, gaps.more_figures) + "." : "",
    gaps.inspection_limited ? "The web page's component inventory could not be established in the extraction limits." : "",
    gaps.alternate_pdf ? "An admitted PDF was selected instead; its extracted text does not by itself establish that the missing cells or figures were inspected." : "",
    "Exhausted text is not complete component inspection. State what remains unseen for material claims; inspect those components separately if possible."
  ].filter(Boolean).join(" ");
}
