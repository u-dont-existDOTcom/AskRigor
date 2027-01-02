import { z } from "zod";

import type { AuditableDocumentBlock } from "./auditable-document-index.js";
import { doiFromInput, DOI_PATTERN } from "./doi.js";

export const acquisitionStateSchema = z.enum([
  "FULL_TEXT_READABLE", "PARTIAL_TEXT_READABLE", "ABSTRACT_ONLY",
  "CANDIDATE_FOUND_FETCH_BLOCKED", "PAYWALL_OR_LOGIN_REQUIRED",
  "NO_COPY_FOUND_AFTER_EXPANDED_SEARCH", "PROVIDER_UNAVAILABLE",
  "IDENTITY_MISMATCH", "PRIMARY_OA_ROUTES_EXHAUSTED"
]);
export type AcquisitionState = z.output<typeof acquisitionStateSchema>;
export const sourceClassSchema = z.enum(["publisher", "repository", "author_copy", "researcher_upload", "other"]);
export type SourceClass = z.output<typeof sourceClassSchema>;
const candidateHttpsUrlSchema = z.string().url().max(4_000).refine((value) => {
  const url = new URL(value);
  return url.protocol === "https:" && !url.username && !url.password && !url.port;
}, "Candidate URLs require HTTPS without credentials or custom ports");
export const candidateUrlsSchema = z.array(z.object({
  url: candidateHttpsUrlSchema,
  declared_class: sourceClassSchema.optional()
}).strict()).min(1).max(5);
export type CandidateUrl = z.output<typeof candidateUrlsSchema>[number];
export const candidateTextsSchema = z.array(z.object({
  url: candidateHttpsUrlSchema.describe("Records the public HTTPS page represented by the search-index copy."),
  text: z.string().min(2_000).max(400_000).describe("Accepts the page text returned by the client's search index, from 2,000 to 400,000 characters."),
  retrieved_via: z.literal("client_search_index").describe("Records client search-index retrieval; AskRigor does not fetch this copy.")
}).strict()).min(1).max(2).describe("Accepts up to two AI-supplied public-page search-index copies for identity, full-text admission and abstract cross-checking.");
export type CandidateText = z.output<typeof candidateTextsSchema>[number];
export const publicCopySearchSchema = z.object({
  queries: z.array(z.string().trim().min(3).max(400)).min(2).max(12)
}).strict();
export const publicCopySearchResultSchema = z.object({
  status: z.enum(["declared", "not_declared", "missing_exact_identifiers"]),
  missing: z.array(z.enum(["doi", "pmcid", "pmid", "title"])).optional(),
  query_count: z.number().int().min(0).max(12)
}).strict();
export type PublicCopySearch = z.output<typeof publicCopySearchSchema>;
export type PublicCopySearchResult = z.output<typeof publicCopySearchResultSchema>;
export const publicBasisSchema = z.object({
  route: z.enum(["europe_pmc", "unpaywall", "candidate"]),
  url: z.string().url().max(4_000)
}).strict();
export type PublicBasis = z.output<typeof publicBasisSchema>;
export const fullTextCandidateSchema = z.object({
  url: z.string().url(),
  source_class: sourceClassSchema,
  source_class_basis: z.enum(["known_host", "metadata_publisher_host", "declared", "unrecognized_host"]),
  retrieval_provider: z.enum(["direct", "client_search_index", "owner_library"]),
  public_basis: publicBasisSchema.optional(),
  extraction: z.literal("embedded_block").optional().describe("Records selection of one qualifying embedded article block after whole-page inspection failed."),
  limitations: z.array(z.string()).optional().describe("Records structural extraction limits and failed or skipped abstract cross-checks."),
  state: acquisitionStateSchema.exclude(["PRIMARY_OA_ROUTES_EXHAUSTED"]),
  identity_verification: z.enum(["doi_exact", "pii_exact", "title_match", "not_verified"]),
  sections_observed: z.array(z.enum(["methods", "results", "discussion"])),
  completeness: z.enum(["full_text", "partial_text", "abstract_only", "unavailable"]),
  retrieved_at: z.string().datetime()
}).strict();
export type FullTextCandidate = z.output<typeof fullTextCandidateSchema>;
export interface FrozenArticleIdentity {
  doi?: string;
  pmcid?: string;
  pmid?: string;
  title?: string;
  title_variants?: readonly string[];
  first_author?: string;
  year?: string;
  journal?: string;
  pii?: string;
  publisher_host?: string;
}

// Exact block/line titles only. These are structural labels, not a judgment
// about whether prose actually describes methods or scientific findings.
const FORMS = {
  methods: ["methods", "method", "materials", "materials and methods", "materials & methods", "method and materials", "methods and materials", "experimental", "experimental section", "subjects", "patients", "patients and methods", "subjects and methods", "case report", "experimental procedures", "experimental methods", "methodology", "méthodologie", "méthodes", "matériel et méthodes", "matériels et méthodes", "patients et méthodes", "métodos", "materiales y métodos", "material y métodos", "pacientes y métodos", "materiais e métodos", "material e métodos", "methoden", "material und methoden", "patienten und methoden", "metodi", "materiali e metodi", "pazienti e metodi"],
  results: ["results", "result", "résultats", "resultados", "ergebnisse", "risultati"],
  discussion: ["discussion", "discussions", "conclusion", "conclusions", "discussion and conclusions", "discussion and conclusion", "discussion et conclusion", "discussion et conclusions", "discusión", "discusión y conclusiones", "conclusiones", "discussão", "conclusão", "conclusões", "diskussion", "schlussfolgerung", "schlussfolgerungen", "fazit", "discussione", "conclusioni"]
} as const;
const COMBINED_RESULTS_DISCUSSION = ["results and discussion", "results & discussion", "résultats et discussion", "resultados y discusión", "resultados e discussão", "ergebnisse und diskussion", "risultati e discussione"];
const CASE_REPORTS = ["case report", "case presentation", "case description", "case history", "présentation du cas", "observation", "cas clinique", "caso clínico", "presentación del caso", "relato de caso", "fallbericht", "kasuistik", "caso clinico", "presentazione del caso"];
const ABSTRACT = ["abstract", "summary", "résumé", "resumen", "resumo", "zusammenfassung", "riassunto"];
const IDENTITY_BODY_BOUNDARIES = ["introduction", "background", "introducción", "introdução", "einleitung", "introduzione", "contexte"];
const REFERENCES = ["references", "bibliography", "références", "referencias", "referências", "literatur", "literaturverzeichnis", "bibliografia", "reference list"];
// The same exact labels drive line admission and the inline structural split.
export const INLINE_SECTION_HEADINGS: readonly string[] = [...new Set([
  ...Object.values(FORMS).flat(), ...COMBINED_RESULTS_DISCUSSION, ...CASE_REPORTS,
  ...ABSTRACT, ...REFERENCES
])].sort((a, b) => b.length - a.length);
const SPACED_HEADINGS = new Map([...INLINE_SECTION_HEADINGS, ...IDENTITY_BODY_BOUNDARIES]
  .map((heading) => [heading.replaceAll(" ", ""), heading]));
export const FULL_TEXT_BODY_MIN_CHARACTERS = 6_000;
export function normalizedHeading(value: string): string {
  const heading = withoutClosingMarks(value.normalize("NFKC").toLowerCase().trim()
    .replace(/\s+/gu, " ")
    .replace(/^(?:\d+(?:\.\d+)*[.)]?|[ivx]+[.)])\s+/u, ""));
  // Some PDFs extract letter-spaced display headings with spaces between the glyphs.
  if (/(?:^| )\p{L}(?: \p{L}){2}(?: |$)/u.test(heading)) {
    return SPACED_HEADINGS.get(heading.replaceAll(" ", "")) ?? heading;
  }
  return heading;
}
/**
 * A heading without the colons, full stops and white space at its end: what replacing /[:.\s]+$/u with nothing gives,
 * read once from the end. That pattern started over at every character of a run inside a line, so a line with 60,000
 * full stops in it took 3 seconds (CodeQL, on pull request 521; timed on 24 Nov 2026), and every line of a full text or
 * of a news card's web page is read so.
 */
function withoutClosingMarks(text: string): string {
  let end = text.length;
  while (end > 0 && /[:.\s]/u.test(text.charAt(end - 1))) end -= 1;
  return text.slice(0, end);
}
type SectionKind = "methods" | "results" | "discussion" | "abstract" | "references";
export function sectionKinds(value: string): SectionKind[] {
  const heading = normalizedHeading(value);
  if (COMBINED_RESULTS_DISCUSSION.includes(heading)) return ["results", "discussion"];
  if (CASE_REPORTS.includes(heading)) return ["methods", "results"];
  const kinds: SectionKind[] = (["methods", "results", "discussion"] as const)
    .filter((key) => (FORMS[key] as readonly string[]).includes(heading));
  if (ABSTRACT.includes(heading)) kinds.push("abstract");
  if (REFERENCES.includes(heading)) kinds.push("references");
  return kinds;
}
export function sectionKind(value: string): SectionKind | undefined {
  return sectionKinds(value)[0];
}
export interface FullTextAdmission {
  state: "FULL_TEXT_READABLE" | "PARTIAL_TEXT_READABLE" | "ABSTRACT_ONLY";
  sections_observed: FullTextCandidate["sections_observed"];
  completeness: "full_text" | "partial_text" | "abstract_only";
  body_characters: number;
}
export function admitFullText(blocks: readonly Pick<AuditableDocumentBlock, "text" | "kind" | "section_path">[]): FullTextAdmission {
  const counts = { methods: 0, results: 0, discussion: 0 };
  let bodyCharacters = 0;
  let unsectionedCharacters = 0;
  let current: SectionKind[] = [];
  for (const block of blocks) {
    if (block.kind === "abstract") continue;
    // Paths establish scope for JATS/HTML; PDF page paths preserve line scope.
    const pathKinds = block.section_path.map(sectionKinds);
    if (pathKinds.some((kinds) => kinds.includes("abstract") || kinds.includes("references"))) continue;
    const pathKind = pathKinds.findLast((kinds) => kinds.length > 0);
    if (pathKind !== undefined) current = pathKind;
    for (const line of block.text.split(/\r?\n/u)) {
      const heading = sectionKinds(line);
      if (heading.length > 0) { current = heading; continue; }
      if (current.includes("abstract") || current.includes("references")) continue;
      const length = line.trim().length;
      // Front matter, navigation and metadata don't inflate the body floor.
      if (current.length === 0) unsectionedCharacters += length;
      if (current.length > 0) {
        bodyCharacters += length;
        for (const kind of current) {
          if (kind === "methods" || kind === "results" || kind === "discussion") counts[kind] += length;
        }
      }
    }
  }
  const sections = (["methods", "results", "discussion"] as const).filter((key) => counts[key] >= 1_000);
  const state = sections.length === 3 && bodyCharacters >= FULL_TEXT_BODY_MIN_CHARACTERS
    ? "FULL_TEXT_READABLE" : bodyCharacters > 0 || unsectionedCharacters >= FULL_TEXT_BODY_MIN_CHARACTERS ? "PARTIAL_TEXT_READABLE" : "ABSTRACT_ONLY";
  return { state, sections_observed: sections, body_characters: bodyCharacters,
    completeness: state === "FULL_TEXT_READABLE" ? "full_text" : state === "PARTIAL_TEXT_READABLE" ? "partial_text" : "abstract_only" };
}
export function normalizeIdentityText(value: string): string {
  return value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim().replace(/\s+/gu, " ");
}
export function compactIdentityText(value: string): string {
  return value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}
export function titleVariants(...titles: Array<string | undefined>): string[] {
  const seen = new Set<string>();
  return titles.filter((title): title is string => {
    if (title === undefined) return false;
    const normalized = normalizeIdentityText(title);
    if (!normalized || seen.has(normalized)) return false;
    seen.add(normalized);
    return true;
  });
}
export function checkPublicCopySearch(identity: FrozenArticleIdentity, search?: PublicCopySearch): PublicCopySearchResult {
  if (search === undefined) return { status: "not_declared", query_count: 0 };
  const missing: Array<"doi" | "pmcid" | "pmid" | "title"> = [];
  const identifier = identity.doi !== undefined ? { key: "doi" as const, value: identity.doi }
    : identity.pmcid !== undefined ? { key: "pmcid" as const, value: identity.pmcid }
      : identity.pmid === undefined ? undefined : { key: "pmid" as const, value: identity.pmid };
  if (identifier !== undefined && !search.queries.some((query) => query.toLowerCase().includes(identifier.value.toLowerCase()))) {
    missing.push(identifier.key);
  }
  const titles = titleVariants(identity.title, ...(identity.title_variants ?? []));
  if (titles.length > 0 && !search.queries.some((query) =>
    titles.some((title) => normalizeIdentityText(query).includes(normalizeIdentityText(title)))
  )) missing.push("title");
  return { status: missing.length === 0 ? "declared" : "missing_exact_identifiers",
    ...(missing.length === 0 ? {} : { missing }), query_count: search.queries.length };
}
/** The legacy bare-DOI check deliberately excludes slashes. A resolver URL is
 * different: recognize only an explicit doi.org URL in PDF front matter and
 * require the known article title. Permit one line wrap immediately after the
 * registrant slash (common in publisher citation blocks), never arbitrary
 * whitespace inside the suffix or DOI mentions in the body/references. */
function ownPdfResolverDoi(identity: FrozenArticleIdentity, front: string): boolean {
  if (!identity.doi) return false;
  const lines = front.split(/\r?\n/u);
  const boundary = lines.findIndex(line => IDENTITY_BODY_BOUNDARIES.includes(normalizedHeading(line)) ||
    sectionKind(line) === "references" || sectionKind(line) === "methods");
  const ownFront = boundary < 0 ? front : lines.slice(0, boundary).join("\n");
  const ownCompact = compactIdentityText(ownFront);
  const titleVerified = titleVariants(identity.title, ...(identity.title_variants ?? [])).some(title => {
    const compact = compactIdentityText(title);
    return compact.length >= 24 && ownCompact.includes(compact);
  });
  if (!titleVerified) return false;
  const candidates = ownFront.matchAll(/(?:^|[\s(<])https?:\/\/(?:dx\.)?doi\.org\/(10\.\d{4,9}\/(?:[ \t]*\r?\n[ \t]*)?[!#$%&'*+\-._;()/:<>a-z0-9]+)(?=$|[\s,])/giu);
  const values = new Set(Array.from(candidates, match => doiFromInput(match[1]!.replace(/[ \t]*\r?\n[ \t]*/u, ""))));
  return values.size === 1 && values.has(identity.doi.toLowerCase());
}
export function verifyArticleIdentity(
  identity: FrozenArticleIdentity,
  text: string,
  ownTitle?: string,
  options: { pdf?: boolean; citation_doi?: string } = {}
): "doi_exact" | "pii_exact" | "title_match" | undefined {
  const titles = titleVariants(identity.title, ...(identity.title_variants ?? []));
  if (ownTitle !== undefined && titles.length > 0 &&
      !titles.some((title) => compactIdentityText(ownTitle) === compactIdentityText(title))) return undefined;
  if (options.citation_doi !== undefined && identity.doi !== undefined) {
    const doi = options.citation_doi.trim().toLowerCase().replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/iu, "");
    return doi === identity.doi.toLowerCase() ? "doi_exact" : undefined;
  }
  const front = articleIdentityFront(text, options.pdf);
  if (identity.doi !== undefined) {
    const escaped = identity.doi.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
    if (new RegExp(`(?:^|[^a-z0-9/])${escaped}(?=$|[\\s<>.,;)])`, "u").test(front.toLowerCase()) ||
        options.pdf === true && ownPdfResolverDoi(identity, front)) return "doi_exact";
  }
  const compact = compactIdentityText(front);
  const pii = compactIdentityText(identity.pii ?? "");
  if (pii.length >= 10 && compact.includes(pii)) return "pii_exact";
  const normalized = ` ${normalizeIdentityText(front)} `;
  // Drops one trailing initials token ("Walters AS" -> "Walters") without a backtracking pattern.
  const authorParts = identity.first_author?.split(",")[0]?.trim().split(/\s+/u).filter((part) => part.length > 0) ?? [];
  if (authorParts.length > 1 && /^(?:\p{Lu}\.?){1,5}$/u.test(authorParts.at(-1)!)) authorParts.pop();
  const surname = authorParts.length === 0 ? undefined : authorParts.join(" ");
  const supporting = surname !== undefined && normalized.includes(` ${normalizeIdentityText(surname)} `) ||
    identity.year !== undefined && normalized.includes(` ${identity.year} `);
  return titles.some((title) => {
    const target = compactIdentityText(title);
    return target.length >= 24 && compact.includes(target);
  }) && supporting ? "title_match" : undefined;
}

/** Explanation only. The admission decision remains verifyArticleIdentity's, including its early metadata vetoes. */
export function articleIdentityDiagnostic(identity: FrozenArticleIdentity, text: string, ownTitle?: string,
  options: { pdf?: boolean; citation_doi?: string } = {}): string {
  const front = articleIdentityFront(text, options.pdf);
  const compact = compactIdentityText(front);
  const normalized = ` ${normalizeIdentityText(front)} `;
  const seen: Record<"matched" | "differed" | "not found", string[]> = { matched: [], differed: [], "not found": [] };
  const note = (field: string, supplied: boolean, match: boolean, different = false) => {
    if (supplied) seen[match ? "matched" : different ? "differed" : "not found"].push(field);
  };
  const doi = identity.doi;
  const declared = declaredArticleDoi(text, options);
  const escaped = doi?.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  const doiMatch = doi !== undefined && (options.citation_doi !== undefined
    ? declared === doi.toLowerCase()
    : new RegExp(`(?:^|[^a-z0-9/])${escaped}(?=$|[\\s<>.,;)])`, "u").test(front.toLowerCase()) ||
      options.pdf === true && ownPdfResolverDoi(identity, front));
  note("doi", doi !== undefined, doiMatch, declared !== undefined);
  const pii = compactIdentityText(identity.pii ?? "");
  note("pii", identity.pii !== undefined, pii.length >= 10 && compact.includes(pii), /^[^\S\r\n\u2028\u2029]*pii[^\S\r\n]*:[^\S\r\n]*\S/imu.test(front));
  const titles = titleVariants(identity.title, ...(identity.title_variants ?? []));
  const titleMatch = titles.some((title) => ownTitle !== undefined
    ? compactIdentityText(ownTitle) === compactIdentityText(title)
    : compactIdentityText(title).length >= 24 && compact.includes(compactIdentityText(title)));
  note("title", titles.length > 0, titleMatch, Boolean(ownTitle?.trim()));
  const author = identity.first_author?.split(",")[0]?.trim().split(/\s+/u).filter(Boolean) ?? [];
  if (author.length > 1 && /^(?:\p{Lu}\.?){1,5}$/u.test(author.at(-1)!)) author.pop();
  note("first_author", identity.first_author !== undefined,
    author.length > 0 && normalized.includes(` ${normalizeIdentityText(author.join(" "))} `), /^[^\S\r\n\u2028\u2029]*(?:first.author|author)[^\S\r\n]*:[^\S\r\n]*\S/imu.test(front));
  note("year", identity.year !== undefined, identity.year !== undefined && normalized.includes(` ${identity.year} `), /^[^\S\r\n\u2028\u2029]*(?:publication.year|year)[^\S\r\n]*:[^\S\r\n]*\d{4}/imu.test(front));
  const area = options.pdf ? "PDF pages 1–2 before references" : "page front before body/references (up to 8,000 characters) and its title/DOI metadata";
  const title = ownTitle === undefined ? "" : ` page text (own title): ${JSON.stringify(Array.from(ownTitle.replace(/[\p{Cc}\p{Cf}]/gu, " ")).slice(0, 200).join(""))}.`;
  return `Identity checks in ${area}: matched: ${seen.matched.join(", ") || "none"}; differed: ${seen.differed.join(", ") || "none"}; not found: ${seen["not found"].join(", ") || "none"}.${title} ` +
    "If you have a correctly identified public copy, send it as candidate_urls or candidate_texts to acquire_open_full_text; otherwise say its identity could not be verified.";
}

// PDFs supply pages one and two, up to references. Other formats use the front area.
function articleIdentityFront(text: string, pdf = false): string {
  const area = pdf ? text : text.slice(0, 8_000);
  const lines = area.split(/\r?\n/u);
  const boundary = lines.findIndex((line) => pdf
    ? sectionKind(line) === "references"
    : sectionKind(line) !== undefined || IDENTITY_BODY_BOUNDARIES.includes(normalizedHeading(line)));
  return boundary < 0 ? area : lines.slice(0, boundary).join("\n");
}

/** For diagnostics, use an own DOI declaration and read the whole token, including suffix punctuation. */
export function declaredArticleDoi(text: string, options: { pdf?: boolean; citation_doi?: string } = {}): string | undefined {
  if (options.citation_doi !== undefined) {
    const doi = doiFromInput(options.citation_doi.trim().replace(/^doi:\s*/iu, ""));
    return DOI_PATTERN.test(doi) ? doi : undefined;
  }
  let front = articleIdentityFront(text, options.pdf);
  // A token that crosses the front-area limit cannot confirm a lookup.
  if (!options.pdf && front.length === 8_000 && !/[\r\n]/u.test(text.charAt(8_000)) && text.length > 8_000) {
    front = front.slice(0, front.lastIndexOf("\n") + 1);
  }
  let declared: string | undefined;
  for (const line of front.split(/\r?\n/u)) {
    const field = /^doi(?:\s*:\s*|\s+)(\S*)/iu.exec(line.trim());
    const doi = doiFromInput(field?.[1] ?? line);
    if (!DOI_PATTERN.test(doi)) {
      if (field !== null) return undefined;
      continue;
    }
    if (declared !== undefined && doi !== declared) return undefined;
    declared = doi;
  }
  return declared;
}

// Optional www is enumerated, rather than trusting arbitrary suffix matches.
export const RESEARCHER_UPLOAD_HOSTS = ["academia.edu", "www.academia.edu", "researchgate.net", "www.researchgate.net"];
export const REPOSITORY_HOSTS = ["europepmc.org", "www.europepmc.org", "ncbi.nlm.nih.gov", "www.ncbi.nlm.nih.gov", "pmc.ncbi.nlm.nih.gov", "arxiv.org", "www.arxiv.org", "biorxiv.org", "www.biorxiv.org", "medrxiv.org", "www.medrxiv.org", "zenodo.org", "www.zenodo.org", "figshare.com", "www.figshare.com", "hal.science", "www.hal.science", "core.ac.uk", "www.core.ac.uk"];
export const PUBLISHER_HOSTS = ["sciencedirect.com", "www.sciencedirect.com", "link.springer.com", "nature.com", "www.nature.com", "onlinelibrary.wiley.com", "academic.oup.com", "journals.sagepub.com", "tandfonline.com", "www.tandfonline.com", "journals.plos.org", "mdpi.com", "www.mdpi.com", "frontiersin.org", "www.frontiersin.org", "bmj.com", "www.bmj.com"];
export function sourceClassification(url: string, declared: SourceClass | undefined, publisherHost?: string): Pick<FullTextCandidate, "source_class" | "source_class_basis"> {
  const host = new URL(url).hostname.toLowerCase();
  if (RESEARCHER_UPLOAD_HOSTS.includes(host)) return { source_class: "researcher_upload", source_class_basis: "known_host" };
  if (REPOSITORY_HOSTS.includes(host)) return { source_class: "repository", source_class_basis: "known_host" };
  if (PUBLISHER_HOSTS.includes(host)) return { source_class: "publisher", source_class_basis: "known_host" };
  if (host === publisherHost) return { source_class: "publisher", source_class_basis: "metadata_publisher_host" };
  if (declared === "author_copy" || declared === "repository") return { source_class: declared, source_class_basis: "declared" };
  return { source_class: "other", source_class_basis: "unrecognized_host" };
}
export function classifySource(url: string, declared: SourceClass | undefined, publisherHost?: string): SourceClass {
  return sourceClassification(url, declared, publisherHost).source_class;
}
export function sourceClassRank(value: SourceClass): number {
  return { publisher: 4, repository: 4, author_copy: 3, researcher_upload: 2, other: 1 }[value];
}
/**
 * A refusal that another attempt would meet again (an HTTP 4xx other than 408 and 429): the route answered, so the
 * search there ended. It neither blocks a lead nor earns a retry receipt (q137 and r332 of 23 Oct: an Unpaywall 403
 * blocked every lead and earned no receipt, so the final check's step could never close).
 */
function isPermanentRefusal({ http_status }: FullTextDiscoveryAttempt): boolean {
  return http_status !== undefined && http_status >= 400 && http_status < 500 && http_status !== 408 && http_status !== 429;
}
interface FullTextFailureView {
  discovery_attempts?: readonly FullTextDiscoveryAttempt[];
  acquisition_state?: string;
  public_copy_search?: { status?: string };
  candidates?: readonly { state?: string }[];
}
/** The publisher-labelled abstract branch returns early, without a public-copy search declaration. */
export function isTerminalPmcAbstract(body: FullTextFailureView): boolean {
  return body.acquisition_state === "ABSTRACT_ONLY" && body.public_copy_search === undefined &&
    (body.discovery_attempts ?? []).some(a => (a.route === "europe_pmc" || a.route === "ncbi_pmc") && a.result === "abstract_only");
}
export function hasFailedFullTextAcquisition(body: FullTextFailureView): boolean {
  return (body.discovery_attempts ?? []).some((attempt) => isUnresolvedFailure(attempt, body)) ||
    [body.acquisition_state, ...(body.candidates ?? []).map(({ state }) => state)]
      .some((state) => state === "PROVIDER_UNAVAILABLE");
}
export interface FullTextDiscoveryAttempt {
  route?: string;
  result?: string;
  identifier?: string;
  http_status?: number;
  failure_kind?: "timeout" | "network";
  retryable?: boolean;
}
/** A definitive response from the second PMC route resolves the first route's service failure. */
function isUnresolvedFailure(attempt: FullTextDiscoveryAttempt, body: FullTextFailureView): boolean {
  return attempt.result === "error" && !isPermanentRefusal(attempt) &&
    !((attempt.route === "europe_pmc" || attempt.route === "ncbi_pmc") && isTerminalPmcAbstract(body)) &&
    !(attempt.route === "europe_pmc" && (body.discovery_attempts ?? []).some((other) =>
      other.route === "ncbi_pmc" && (other.result === "abstract_only" || other.result === "partial_text") &&
      (attempt.identifier === undefined || attempt.identifier === other.identifier)));
}
/**
 * Only server-chosen routes can earn a retry receipt, and every failure that blocks a lead on one of them earns it:
 * a 5xx, 408 or 429, a timeout or network failure, or an error that names no status (the owner library's, for one).
 * A supplied candidate's failure earns none; the AI passes that copy's text instead.
 */
export function failedPrimaryRoutes(body: FullTextFailureView): FullTextDiscoveryAttempt[] {
  return (body.discovery_attempts ?? []).filter((attempt) =>
    attempt.route !== undefined && attempt.route !== "candidate" && isUnresolvedFailure(attempt, body));
}
export function canSignFullTextLead(body: Parameters<typeof hasFailedFullTextAcquisition>[0] & { public_copy_search?: { status?: string } }): boolean {
  return !hasFailedFullTextAcquisition(body) && body.public_copy_search?.status === "declared";
}

/** Positive indications only; a repository address alone does not identify a manuscript version. */
export function manuscriptVersion(url: string, front: string): string | undefined {
  const host = new URL(url).hostname;
  if (/(^|\.)(biorxiv\.org|medrxiv\.org|arxiv\.org|preprints\.org|researchsquare\.com)$/iu.test(host) ||
      /^[^\S\r\n\u2028\u2029]*(?:this (?:article|manuscript) is a )?preprint\b/imu.test(front.slice(0, 5_000))) return "preprint";
  if (/^[^\S\r\n\u2028\u2029]*(?:(?:author|accepted)[ -]accepted manuscript|accepted manuscript|author manuscript)\b/imu.test(front.slice(0, 5_000))) return "accepted manuscript";
  return undefined;
}
