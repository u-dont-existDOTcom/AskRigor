import { matchSsrnWorkingPaper, type SsrnWorkingPaperLookup } from "./ssrn-working-paper.js";
import { matchPrintArticle, type PrintArticleLookup } from "./print-article.js";
import { matchNberWorkingPaper, type NberLookup } from "./nber-working-paper.js";
import { workingPaperConflict, workingPaperVersionForJournal } from "./working-paper-identity.js";
import { fullTextSignal } from "./full-text-budget.js";
import { createHash } from "node:crypto";
import { setImmediate as yieldToTimers } from "node:timers/promises";
import { pdfResources } from "./pdf-resources.js";

import {
  errorEnvelope,
  okEnvelope,
  type ProvenanceEnvelope
} from "@askrigor/contracts";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

import {
  auditableDocumentIndexSchema,
  PDF_ARTICLE_BODY_SECTION,
  rememberDocumentDeclaredDoi,
  type AuditableDocumentBlock,
  type AuditableDocumentIndex
} from "./auditable-document-index.js";
import {
  fetchDiscoveredDocument,
  upstreamFailureDetails,
  type DiscoveredDocumentFetchRuntime,
  type FetchedDiscoveredDocument
} from "./http.js";
import {
  resolveUnpaywallOpenAccess,
  type UnpaywallConfig,
  type UnpaywallOpenAccessData,
  type UnpaywallOpenLocation
} from "./unpaywall.js";

import { doiFromInput, DOI_PATTERN, doiUrl } from "./doi.js";
import { manuscriptVersion, articleIdentityDiagnostic, admitFullText, FULL_TEXT_BODY_MIN_CHARACTERS, declaredArticleDoi, normalizedHeading, sectionKind, titleVariants, verifyArticleIdentity, type AcquisitionState, type FrozenArticleIdentity, type FullTextAdmission, type PublicBasis } from "./full-text-admission.js";

const MAX_PDF_PAGES = 1_000;
const MAX_EXTRACTED_CHARACTERS = 20_000_000;

export interface AcquireUnpaywallFullTextRuntime {
  resolve?: typeof resolveUnpaywallOpenAccess;
  fetchDocument?: (
    url: string,
    runtime?: DiscoveredDocumentFetchRuntime
  ) => Promise<FetchedDiscoveredDocument>;
  documentFetchRuntime?: DiscoveredDocumentFetchRuntime;
  extractPdf?: typeof extractAuditablePdf;
  /** Do not repeat already tried/refused direct candidates when filling a known page component gap. */
  excludeUrls?: ReadonlySet<string>;
  identity?: FrozenArticleIdentity;
  metadataOnly?: boolean;
}

export interface UnpaywallFullTextData {
  public_basis?: PublicBasis;
  requested_doi: string;
  discovery_failure?: { http_status?: number; failure_kind?: "timeout" | "network" };
  outcome: "full_text_indexed" | "possibly_useful_lead";
  discovery_status: string;
  attempted_locations: Array<{
    url: string;
    version?: string;
    http_status?: number;
    failure_kind?: "timeout" | "network";
    result: "indexed" | "fetch_failed" | "not_pdf" | "identity_not_verified" | "extraction_failed" | "partial_text" | "abstract_only";
  }>;
  document_index?: AuditableDocumentIndex;
  access_boundary?: string;
  identity_diagnostics?: string[];
  acquisition_state?: AcquisitionState;
  identity?: FrozenArticleIdentity;
}

/**
 * Resolves and acquires a DOI's open PDF through Unpaywall. A document becomes
 * auditable only after bounded retrieval, PDF extraction, and DOI/title
 * identity verification. Discovery metadata alone never becomes evidence.
 */
export async function acquireUnpaywallFullText(
  rawDoi: string,
  config: UnpaywallConfig,
  runtime: AcquireUnpaywallFullTextRuntime = {}
): Promise<ProvenanceEnvelope<UnpaywallFullTextData>> {
  const doi = normalizeDoi(rawDoi);
  if (!DOI_PATTERN.test(doi)) throw new Error("Invalid full-text DOI");
  const resolver = runtime.resolve ?? resolveUnpaywallOpenAccess;
  const fetcher = runtime.fetchDocument ?? fetchDiscoveredDocument;
  const extractor = runtime.extractPdf ?? extractAuditablePdf;
  let resolution: Awaited<ReturnType<typeof resolver>>;
  try { resolution = await resolver(doi, config); } catch (error) {
    return unavailable(doi, "error", [], "Unpaywall metadata retrieval failed.", "PROVIDER_UNAVAILABLE",
      undefined, undefined, upstreamFailureDetails(error));
  }
  if (
    resolution.access_status !== "metadata_only" ||
    !("full_text_lead_status" in resolution.data)
  ) {
    return unavailable(
      doi,
      resolution.access_status,
      [],
      "Open-access resolution did not produce an auditable document location.",
      resolution.access_status === "not_found" ? "PRIMARY_OA_ROUTES_EXHAUSTED" : "PROVIDER_UNAVAILABLE",
      undefined, undefined, resolution.error
    );
  }

  const discovery = resolution.data as UnpaywallOpenAccessData;
  const identity: FrozenArticleIdentity = Object.freeze({
    doi, title: discovery.title, first_author: discovery.first_author, year: discovery.year,
    journal: discovery.journal, pii: discovery.pii, publisher_host: discovery.publisher_host,
    ...runtime.identity,
    title_variants: Object.freeze(titleVariants(runtime.identity?.title, ...(runtime.identity?.title_variants ?? []), discovery.title))
  });
  const licensedLocation = [discovery.best_location, ...discovery.oa_locations]
    .find((location) => location?.license?.toLowerCase().startsWith("cc-") === true);
  const publicBasis: PublicBasis | undefined = licensedLocation === undefined ? undefined : {
    route: "unpaywall", url: licensedLocation.landing_page_url ?? licensedLocation.location_url ??
      licensedLocation.pdf_url ?? licensedLocation.candidate_full_text_url ?? doiUrl(doi)
  };
  if (runtime.metadataOnly) return unavailable(doi, resolution.access_status, [],
    "Metadata read; PDF retrieval has not started.", "PRIMARY_OA_ROUTES_EXHAUSTED", identity, publicBasis);
  const locations = pdfCandidates(discovery).filter(location => !runtime.excludeUrls?.has(location.pdf_url ?? location.candidate_full_text_url!));
  if (locations.length === 0) {
    return unavailable(
      doi,
      resolution.access_status,
      [],
      "Unpaywall found no direct HTTPS PDF candidate. The citation remains a possibly useful lead requiring further investigation.",
      discovery.full_text_lead_status === "no_open_location_found" ? "PRIMARY_OA_ROUTES_EXHAUSTED" : "ABSTRACT_ONLY", identity, publicBasis
    );
  }

  const attempts: UnpaywallFullTextData["attempted_locations"] = [];
  let observedState: AcquisitionState = "IDENTITY_MISMATCH";
  const identityDiagnostics: string[] = [];
  for (const location of locations.slice(0, 5)) {
    fullTextSignal()?.throwIfAborted();
    const url = location.pdf_url ?? location.candidate_full_text_url!;
    let fetched: FetchedDiscoveredDocument;
    try {
      fetched = await fetcher(url, runtime.documentFetchRuntime);
    } catch (error) {
      attempts.push({ ...attempt(location, url, "fetch_failed"), ...upstreamFailureDetails(error) });
      continue;
    }
    if (!looksLikePdf(fetched) || !hasPdfMagic(fetched.bytes)) {
      attempts.push(attempt(location, url, "not_pdf"));
      continue;
    }
    try {
      let inspection: FullTextAdmission | undefined;
      const index = await extractor({
        doi,
        title: identity.title,
        identity,
        onInspection: (admission) => { inspection = admission; },
        onIdentityLimit: (note) => { identityDiagnostics.push(note); },
        version: location.version,
        canonicalUrl: fetched.finalUrl,
        bytes: fetched.bytes
      });
      if (index === undefined) {
        if (inspection !== undefined) observedState = inspection.state;
        attempts.push(attempt(location, url, inspection?.state === "PARTIAL_TEXT_READABLE" ? "partial_text" : inspection?.state === "ABSTRACT_ONLY" ? "abstract_only" : "identity_not_verified"));
        continue;
      }
      const admission = admitFullText(index.blocks);
      if (admission.state !== "FULL_TEXT_READABLE") {
        observedState = admission.state;
        attempts.push(attempt(location, url, admission.state === "ABSTRACT_ONLY" ? "abstract_only" : "partial_text"));
        continue;
      }
      attempts.push(attempt(location, url, "indexed"));
      return okEnvelope({
        provider: "unpaywall",
        recordType: "open_full_text_acquisition",
        primaryIdentifier: doi,
        sourceIdentity: {
          canonical_url: fetched.finalUrl,
          ...(discovery.title === undefined ? {} : { title: discovery.title })
        },
        pagination: { exhausted: true },
        returned: 1,
        accessStatus: "complete",
        limitations: [
          "The open PDF was identity-checked and indexed for method audit; retrieval does not establish validity, reproducibility, or applicability.",
          "PDF text extraction can lose visual layout, equations, image-only supplements, and some table structure; audit those elements separately when decision-important.",
          "The acquired manuscript version is preserved and must not be silently treated as a different version."
        ],
        rawMetadata: {
          oa_status: discovery.oa_status,
          version: location.version ?? "not reported",
          content_sha256: index.source.content_sha256,
          content_bytes: fetched.contentLength,
          page_count: index.section_paths.length,
          block_count: index.blocks.length
        },
        data: {
          requested_doi: doi,
          outcome: "full_text_indexed",
          discovery_status: resolution.access_status,
          attempted_locations: attempts,
          document_index: index,
          acquisition_state: "FULL_TEXT_READABLE",
          identity,
          ...(publicBasis === undefined ? {} : { public_basis: publicBasis })
        }
      });
    } catch (error) {
      attempts.push({ ...attempt(location, url, "extraction_failed"), ...upstreamFailureDetails(error) });
    }
  }

  const result = unavailable(
    doi,
    resolution.access_status,
    attempts,
    "Open copies were discovered, but none passed bounded retrieval, PDF extraction, identity and full-text admission. Their unseen contents were not treated as evidence.",
    attempts.some(({ result }) => result === "fetch_failed" || result === "extraction_failed" || result === "not_pdf") ? "PROVIDER_UNAVAILABLE" : observedState, identity, publicBasis
  );
  if (identityDiagnostics.length > 0) result.data.identity_diagnostics = identityDiagnostics;
  return result;
}

interface ExtractPdfInput {
  visualEvidence?: boolean;
  /** Only the optional component look is time-capped more tightly than ordinary retrieval.
   * The callback checks the monotonic clock, including while timers have not fired. */
  optionalCheckpoint?: () => boolean;
  doi?: string;
  title?: string;
  version?: string;
  canonicalUrl: string;
  bytes: Uint8Array;
  identity?: FrozenArticleIdentity;
  // Only the owner-library caller can opt in, after checking size and checksum.
  allowVerifiedPdfBody?: boolean;
  onInspection?: (admission: FullTextAdmission) => void;
  onIdentity?: (verification: "doi_exact" | "pii_exact" | "title_match") => void;
  workingPaper?: SsrnWorkingPaperLookup;
  printLookup?: PrintArticleLookup;
  nberLookup?: NberLookup;
  onIdentityLimit?: (limitation: string) => void;
}

export async function extractAuditablePdf(
  input: ExtractPdfInput
): Promise<AuditableDocumentIndex | undefined> {
  input.optionalCheckpoint?.();
  if (!hasPdfMagic(input.bytes)) return undefined;
  const contentHash = createHash("sha256").update(input.bytes).digest("hex");
  const signal = fullTextSignal();
  signal?.throwIfAborted();
  const loadingTask = getDocument({ ...pdfResources, data: input.bytes.slice() });
  const abort = () => { void loadingTask.destroy().catch(() => undefined); };
  signal?.addEventListener("abort", abort, { once: true });
  try {
    const document = await loadingTask.promise;
    if (document.numPages < 1 || document.numPages > MAX_PDF_PAGES) {
      throw new Error("Open PDF page count exceeded audit limits");
    }
    const pageTexts: string[] = [];
    let extractedCharacters = 0;
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      signal?.throwIfAborted();
      if (input.optionalCheckpoint?.()) {
        await yieldToTimers();
        input.optionalCheckpoint();
      }
      const page = await document.getPage(pageNumber);
      input.optionalCheckpoint?.();
      const content = await page.getTextContent({ disableNormalization: false });
      input.optionalCheckpoint?.();
      // Some accepted manuscripts paint a line number *after* each line of
      // text. In reading order this splits the title and corrupts section
      // headings. Require a descending, consecutive gutter and reverse paint
      // order, never strip numbers from the text itself or from the body area.
      const gutter = new Set<number>();
      const right = page.view?.[2] ?? 0;
      let previous: { n:number; y:number; edge:number } | undefined;
      let reverse = 0;
      if (input.visualEvidence === true) for (const [index,item] of content.items.entries()) {
        if (!("str" in item) || !/^\d{1,5}$/u.test(item.str.trim()) || !item.transform) continue;
        const x = Number(item.transform[4]);
        const y = Number(item.transform[5]);
        const edge = x + item.width;
        if (x < 0 || edge > right * 0.08) continue;
        const n = Number(item.str);
        if (previous && (n !== previous.n+1 || y >= previous.y || Math.abs(edge-previous.edge)>2)) {
          gutter.clear();
          break;
        }
        const before = content.items[index-1];
        if (before && "str" in before && before.str.trim() && Number(before.transform[4]) > edge+5 &&
            Math.abs(Number(before.transform[5])-y)<2) reverse++;
        gutter.add(index);
        previous = {n,y,edge};
      }
      const numbered = input.visualEvidence === true && gutter.size >= 8 && reverse >= 3;
      const text = normalizeText(content.items.map((item,index) =>
        numbered && gutter.has(index) ? ("hasEOL" in item && item.hasEOL ? "\n" : "") :
        typeof item === "object" && item !== null && "str" in item &&
          typeof item.str === "string"
          ? `${item.str}${"hasEOL" in item && item.hasEOL === true ? "\n" : " "}`
          : ""
      ).join(""));
      extractedCharacters += text.length;
      if (extractedCharacters > MAX_EXTRACTED_CHARACTERS) {
        throw new Error("Open PDF extracted text exceeded audit limits");
      }
      pageTexts.push(text);
    }
    input.optionalCheckpoint?.();
    const frontPages = pageTexts.slice(0, 2).join("\n");
    const conflict = workingPaperConflict(input.doi ?? input.identity?.doi, frontPages, pageTexts.join("\n"));
    if (conflict !== undefined) {
      input.onIdentityLimit?.(conflict);
      return undefined;
    }
    let identity = verifyArticleIdentity(input.identity ?? { doi: input.doi, title: input.title }, frontPages, undefined, { pdf: true });
    let version = manuscriptVersion(input.canonicalUrl, frontPages) ?? input.version;
    let title = input.title;
    const workingPaper = input.workingPaper;
    if (workingPaper !== undefined && (identity === undefined || "paper" in workingPaper && identity === "title_match")) {
      if ("limitation" in workingPaper) input.onIdentityLimit?.(workingPaper.limitation);
      else {
        const checked = matchSsrnWorkingPaper(workingPaper.paper, pageTexts);
        if ("limitation" in checked) { input.onIdentityLimit?.(checked.limitation); identity = undefined; }
        else {
          identity = "title_match";
          version = checked.version;
          title = workingPaper.paper.title;
        }
      }
    }
    if (identity === undefined && input.printLookup !== undefined) {
      const match = await matchPrintArticle(frontPages, pageTexts, input.printLookup);
      if (match !== undefined) {
        if ("limitation" in match) input.onIdentityLimit?.(match.limitation);
        else {
          identity = "title_match";
          title = match.title;
          version = match.version;
        }
      }
    }
    if (identity === undefined) {
      input.onIdentityLimit?.(articleIdentityDiagnostic(input.identity ?? { doi: input.doi, title: input.title },
        frontPages, undefined, { pdf: true }));
      return undefined;
    }
    version = workingPaperVersionForJournal(input.doi ?? input.identity?.doi, frontPages) ?? version;
    input.onIdentity?.(identity);
    let indexed = indexPdfText(pageTexts.map((text, i) => ({ text, pageNumber: i + 1 })));
    if (indexed.blocks.length === 0) return undefined;
    const admission = admitFullText(indexed.blocks);
    input.onInspection?.(admission);
    const bodyReview = admission.state !== "FULL_TEXT_READABLE";
    if (bodyReview) {
      if (input.nberLookup !== undefined && input.doi !== undefined && admission.state === "PARTIAL_TEXT_READABLE") {
        const match = await matchNberWorkingPaper(input.doi, pageTexts.join("\n"), input.canonicalUrl, input.nberLookup);
        if ("limitation" in match) {
          input.onIdentityLimit?.(match.limitation);
          return undefined;
        }
        const parts = verifiedPdfParts(pageTexts);
        if (parts === undefined || parts.filter(({ section }) => section === PDF_ARTICLE_BODY_SECTION)
          .reduce((length, part) => length + part.text.length, 0) < FULL_TEXT_BODY_MIN_CHARACTERS) {
          input.onIdentityLimit?.("NBER working-paper body check: the numbered copy lacks an intact Article body and references under the existing body-review guard. Try a complete copy with a recognizable introduction and references.");
          return undefined;
        }
        version = match.version;
        title = match.title;
        indexed = indexPdfText(parts);
      } else {
        if (!input.allowVerifiedPdfBody || identity !== "doi_exact") return undefined;
        const parts = verifiedPdfParts(pageTexts);
        if (parts === undefined) return undefined;
        indexed = indexPdfText(parts);
      }
    }
    input.optionalCheckpoint?.();
    const index = auditableDocumentIndexSchema.parse({
      source: {
        provider: "unpaywall_open_location",
        primary_identifier: input.doi ?? input.identity?.pmcid ?? input.identity?.pmid,
        canonical_url: input.canonicalUrl,
        ...(input.doi === undefined ? {} : { doi: input.doi }),
        ...(input.identity?.pmcid === undefined ? {} : { pmcid: input.identity.pmcid }),
        ...(input.identity?.pmid === undefined ? {} : { pmid: input.identity.pmid }),
        ...(title === undefined ? {} : { title }),
        ...(version === undefined ? {} : { version }),
        format: "pdf_text",
        content_sha256: contentHash,
        document_completeness: "full_text_with_body",
        identity_verification: identity
      },
      ...indexed,
      ...(bodyReview ? { pdf_body_review: true } : {})
    });
    rememberDocumentDeclaredDoi(index, declaredArticleDoi(frontPages, { pdf: true }));
    return index;
  } finally {
    signal?.removeEventListener("abort", abort);
    await loadingTask.destroy();
  }
}

interface PdfTextPart {
  pageNumber: number;
  text: string;
  section?: string;
}

function indexPdfText(parts: readonly PdfTextPart[]): Pick<AuditableDocumentIndex, "blocks" | "section_paths"> {
  const blocks: AuditableDocumentBlock[] = [];
  const section_paths: string[][] = [];
  for (const { text, pageNumber, section } of parts) {
    if (text.length === 0) continue;
    const path = [`Page ${pageNumber}`, ...(section === undefined ? [] : [section])];
    section_paths.push(path);
    for (const chunk of splitText(text, 190_000)) {
      const textHash = createHash("sha256").update(chunk, "utf8").digest("hex");
      blocks.push({
        block_id: `pdf_${String(blocks.length + 1).padStart(6, "0")}_${textHash.slice(0, 12)}`,
        kind: "page_text",
        section_path: path,
        page_number: pageNumber,
        text: chunk,
        text_sha256: textHash
      });
    }
  }
  return { blocks, section_paths };
}

const PDF_INTRODUCTIONS = new Set(["introduction", "introducción", "introdução", "einleitung", "introduzione"]);
const PDF_ABSTRACT_END = /^(?:key ?words|index terms|mots[- ]cl[eé]s|palabras clave|palavras[- ]chave|schlüsselwörter|parole chiave)(?:\s*:|$)/iu;
const PDF_PREVIEWS = new Set(["article preview", "abstract only", "conference abstract"]);

/** Bound the body of a verified PDF without assigning methods or results to its prose. */
export function verifiedPdfParts(pageTexts: readonly string[]): PdfTextPart[] | undefined {
  if (pageTexts.some((text) => text.length === 0)) return undefined;
  const parts: PdfTextPart[] = [];
  let section = "Front matter";
  let inAbstract = false;
  let bodyText = false;
  let referenceText = false;
  for (const [i, text] of pageTexts.entries()) {
    const pageNumber = i + 1;
    let lines: string[] = [];
    for (const line of text.split("\n")) {
      const heading = normalizedHeading(line);
      let nextSection = section;
      if (section !== "References" && sectionKind(line) === "references") {
        if (section !== PDF_ARTICLE_BODY_SECTION) return undefined;
        nextSection = "References";
      } else if (section === "Front matter") {
        if (PDF_PREVIEWS.has(heading)) return undefined;
        if (sectionKind(line) === "abstract") inAbstract = true;
        if (PDF_ABSTRACT_END.test(line.trim())) inAbstract = false;
        if (!inAbstract && PDF_INTRODUCTIONS.has(heading)) nextSection = PDF_ARTICLE_BODY_SECTION;
      }
      if (nextSection !== section) {
        parts.push({ text: lines.join("\n").trim(), pageNumber, section });
        lines = [];
        section = nextSection;
      } else if (line.trim().length > 0) {
        if (section === PDF_ARTICLE_BODY_SECTION) bodyText = true;
        if (section === "References") referenceText = true;
      }
      lines.push(line);
    }
    parts.push({ text: lines.join("\n").trim(), pageNumber, section });
  }
  return bodyText && referenceText ? parts : undefined;
}

function pdfCandidates(discovery: UnpaywallOpenAccessData): UnpaywallOpenLocation[] {
  const candidates = [
    ...(discovery.best_location === undefined ? [] : [discovery.best_location]),
    ...discovery.oa_locations
  ].filter((location) =>
    location.transport === "https" &&
    (location.pdf_url !== undefined || likelyPdfUrl(location.candidate_full_text_url))
  );
  const seen = new Set<string>();
  return candidates.filter((location) => {
    const url = location.pdf_url ?? location.candidate_full_text_url!;
    if (seen.has(url)) return false;
    seen.add(url);
    return true;
  }).sort((left, right) => versionRank(right.version) - versionRank(left.version));
}

function versionRank(version: string | undefined): number {
  if (version === "publishedVersion") return 3;
  if (version === "acceptedVersion") return 2;
  if (version === "submittedVersion") return 1;
  return 0;
}

function likelyPdfUrl(value: string | undefined): boolean {
  if (value === undefined) return false;
  const path = new URL(value).pathname.toLowerCase();
  return path.endsWith(".pdf") || path.includes("/pdf/") || path.endsWith("/pdf");
}

function looksLikePdf(document: FetchedDiscoveredDocument): boolean {
  return hasPdfMagic(document.bytes) ||
    document.contentType?.toLowerCase().includes("application/pdf") === true;
}

function hasPdfMagic(bytes: Uint8Array): boolean {
  return bytes.byteLength >= 5 && new TextDecoder("ascii").decode(bytes.slice(0, 5)) === "%PDF-";
}

function splitText(value: string, maximum: number): string[] {
  const chunks: string[] = [];
  for (let offset = 0; offset < value.length; offset += maximum) {
    const chunk = value.slice(offset, offset + maximum).trim();
    if (chunk.length > 0) chunks.push(chunk);
  }
  return chunks;
}

function normalizeText(value: string): string {
  return value.replace(/[ \t\f\v]+/gu, " ").replace(/\s*\n\s*/gu, "\n").trim();
}

function normalizeDoi(value: string): string {
  return doiFromInput(value);
}

function attempt(
  location: UnpaywallOpenLocation,
  url: string,
  result: UnpaywallFullTextData["attempted_locations"][number]["result"]
): UnpaywallFullTextData["attempted_locations"][number] {
  return {
    url,
    ...(location.version === undefined ? {} : { version: location.version }),
    result
  };
}

function unavailable(
  doi: string,
  discoveryStatus: string,
  attempts: UnpaywallFullTextData["attempted_locations"],
  boundary: string,
  state: AcquisitionState = "PRIMARY_OA_ROUTES_EXHAUSTED",
  identity?: FrozenArticleIdentity,
  publicBasis?: PublicBasis,
  discoveryFailure?: { http_status?: number; failure_kind?: "timeout" | "network" }
): ProvenanceEnvelope<UnpaywallFullTextData> {
  const envelope = errorEnvelope({
    provider: "unpaywall",
    recordType: "open_full_text_acquisition",
    primaryIdentifier: doi,
    sourceIdentity: { canonical_url: doiUrl(doi) },
    pagination: { exhausted: true },
    returned: 0,
    accessStatus: state === "PROVIDER_UNAVAILABLE" ? "error" : state === "PRIMARY_OA_ROUTES_EXHAUSTED" ? "not_found" : "partial",
    limitations: [
      boundary,
      "The study remains a possibly useful research lead; unseen full-text content was not treated as evidence."
    ],
    code: "open_full_text_not_auditable",
    message: "No identity-verified open full text could be indexed",
    retryable: state === "PROVIDER_UNAVAILABLE",
    data: {
      requested_doi: doi,
      outcome: "possibly_useful_lead",
      discovery_status: discoveryStatus,
      ...(discoveryFailure === undefined ? {} : { discovery_failure: {
        ...(discoveryFailure.http_status === undefined ? {} : { http_status: discoveryFailure.http_status }),
        ...(discoveryFailure.failure_kind === undefined ? {} : { failure_kind: discoveryFailure.failure_kind })
      } }),
      attempted_locations: attempts,
      access_boundary: boundary,
      acquisition_state: state,
      ...(identity === undefined ? {} : { identity }),
      ...(publicBasis === undefined ? {} : { public_basis: publicBasis })
    }
  });
  return envelope as ProvenanceEnvelope<UnpaywallFullTextData>;
}
