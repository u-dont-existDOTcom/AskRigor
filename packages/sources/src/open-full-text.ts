import { lookupSsrnWorkingPaper, printArticleLookup, nberWorkingPaperLookup } from "./crossref.js";
import { createHash } from "node:crypto";

import { errorEnvelope, okEnvelope, type ProvenanceEnvelope } from "@askrigor/contracts";

import { htmlComponentBoundary, type AuditableDocumentIndex, toAuditableDocumentIndex } from "./auditable-document-index.js";
import { acquireCandidateFullText, acquireSuppliedCandidateFullText, htmlFragmentIdentifiesArticle, type AdmittedHtmlMarkup, type CandidateFullTextRuntime } from "./candidate-full-text.js";
import { doiFromInput, DOI_PATTERN, doiUrl } from "./doi.js";
import { fetchEuropePmcFullText, fetchNcbiPmcFullText, PMC_ABSTRACT_LIMIT, pmcAbstractBoundary, type EuropePmcFullTextArticle } from "./europe-pmc-full-text.js";
import { searchEuropePmc, type EuropePmcRecord } from "./europe-pmc.js";
import { admitFullText, classifySource, candidateUrlsSchema, candidateTextsSchema, checkPublicCopySearch, publicCopySearchSchema, titleVariants, hasFailedFullTextAcquisition, sourceClassRank, type AcquisitionState, type CandidateText, type CandidateUrl, type FrozenArticleIdentity, type FullTextCandidate, type PublicCopySearch, type PublicCopySearchResult, type PublicBasis, type FullTextAdmission } from "./full-text-admission.js";
import { indexJatsStudyDocument } from "./jats-study-index.js";
import { TableWork } from "./publisher-table-work.js";
import { buildHtmlTableFacts, buildJatsTableFacts, unavailableTableFacts, type TableFactsDocument } from "./publisher-table-facts.js";
import { acquireUnpaywallFullText, type AcquireUnpaywallFullTextRuntime, extractAuditablePdf } from "./unpaywall-full-text.js";
import { upstreamFailureDetails } from "./http.js";
import { resolveUnpaywallOpenAccess, type UnpaywallConfig } from "./unpaywall.js";
import { FullTextBudget, FULL_TEXT_BEFORE_LIBRARY_MS, FULL_TEXT_RETRIEVAL_MS, FULL_TEXT_PAGE_MS, fullTextSignal } from "./full-text-budget.js";

const EXTRA_COMPONENT_LOOK_MS = 15_000;
const EXTRA_COMPONENT_PDF_START_MS = 25_000;
const PMCID_PATTERN = /^PMC[1-9]\d{0,15}$/u;
const PMID_PATTERN = /^[1-9]\d{0,15}$/u;
// Codex's review of #616: it named the material outside the body (boxed text was left out unnamed) and said the body was
// readable when only material outside it was indexed.
const JATS_AUXILIARY_MATERIAL_LIMIT = "Some text outside the article body (funding, disclosures, back matter, tables, " +
  "figures or boxed text) exceeded the indexing limit and was left out.";
const JATS_PUBLISHER_NOTES_LIMIT = "Some publisher notes were left out of the index. They may contain disclosures.";

export interface AcquireOpenFullTextInput {
  doi?: string;
  pmcid?: string;
  pmid?: string;
  candidate_urls?: CandidateUrl[];
  candidate_texts?: CandidateText[];
  public_copy_search?: PublicCopySearch;
}
export interface OwnerLibraryPdf {
  bytes: Uint8Array;
  sha256: string;
  size: number;
}
export type OwnerLibraryErrorCode = "unavailable" | "not_found" | "checksum_mismatch" | "too_large" | "busy" | "invalid_response" |
  "timeout" | "rate_limited";
export interface AcquireOpenFullTextRuntime {
  ownerLibrary?: {
    access: "owner" | "public_only";
    fetchPdf(doi: string): Promise<OwnerLibraryPdf>;
  };
  searchEuropePmc?: typeof searchEuropePmc;
  fetchEuropePmcFullText?: typeof fetchEuropePmcFullText;
  fetchNcbiPmcFullText?: typeof fetchNcbiPmcFullText;
  acquireUnpaywallFullText?: typeof acquireUnpaywallFullText;
  unpaywallRuntime?: AcquireUnpaywallFullTextRuntime;
  candidateRuntime?: CandidateFullTextRuntime;
  /**
   * W48 table facts (ASKRIGOR_TABLE_FACTS, decided by the app for the caller's account): read the admitted copy's tables
   * from its markup. Left out or false, no table is parsed and the result is as it was.
   */
  budget?: FullTextBudget;
  tableFacts?: boolean;
  visualEvidence?: boolean;
}
export interface OpenFullTextAcquisitionData {
  requested_doi?: string;
  requested_pmcid?: string;
  requested_pmid?: string;
  outcome: "full_text_indexed" | "possibly_useful_lead";
  discovery_attempts: Array<{
    route: "europe_pmc" | "ncbi_pmc" | "unpaywall" | "candidate" | "owner_library";
    result: "indexed" | "not_found" | "inaccessible" | "fetch_blocked" | "error" | "partial_text" | "abstract_only" | "identity_mismatch" | "not_public" | "cancelled";
    identifier?: string;
    http_status?: number;
    failure_kind?: "timeout" | "network";
    retryable?: boolean;
  }>;
  document_index?: AuditableDocumentIndex;
  access_boundary?: string;
  acquisition_state?: AcquisitionState;
  candidates?: FullTextCandidate[];
  public_copy_search?: PublicCopySearchResult;
  /** Facts from the admitted copy's tables, only when the runtime asked for them (in memory, never stored). */
  table_facts?: TableFactsDocument;
}

/** Primary OA acquisition, followed by bounded verification of supplied public copies. */
export async function acquireOpenFullText(
  rawInput: AcquireOpenFullTextInput,
  unpaywallConfig: UnpaywallConfig | undefined,
  runtime: AcquireOpenFullTextRuntime = {}
): Promise<ProvenanceEnvelope<OpenFullTextAcquisitionData>> {
  const budget = runtime.budget;
  if (budget !== undefined) budget.acquisitionStarted = true;
  // Absolute cutoff of the optional look, established once a usable gap-bearing copy is in hand.
  // It is shared by candidate and cached-PDF routes; neither can restart the allowance.
  let extraUntil: number | undefined;
  const optionalPdfCheckpoint = (): boolean => {
    if (budget === undefined || extraUntil === undefined) return false;
    if (budget.elapsed >= extraUntil || budget.disconnected || fullTextSignal()?.aborted)
      throw new DOMException("Optional component search ended", "TimeoutError");
    return true;
  };
  if (runtime.visualEvidence || budget !== undefined) {
    const visualPdf = (extract: typeof extractAuditablePdf = extractAuditablePdf): typeof extractAuditablePdf =>
      async input => {
        budget?.checkPdf();
        if (optionalPdfCheckpoint() && budget!.elapsed >= EXTRA_COMPONENT_PDF_START_MS)
          throw new DOMException("Too late to start an optional PDF reading", "TimeoutError");
        if (budget !== undefined) budget.activePdf++;
        try {
          const index = await extract({ ...input, ...(runtime.visualEvidence ? { visualEvidence: true } : {}),
            optionalCheckpoint: optionalPdfCheckpoint });
          optionalPdfCheckpoint();
          if (budget !== undefined && budget.elapsed >= 44_000) {
            budget.fileNotRead = true;
            throw new DOMException("PDF reading exceeded the time budget", "TimeoutError");
          }
          return index;
        } catch (error) {
          if (budget !== undefined && fullTextSignal()?.aborted) budget.fileNotRead = true;
          throw error;
        } finally { if (budget !== undefined) budget.activePdf--; }
      };
    runtime = { ...runtime, unpaywallRuntime: { ...runtime.unpaywallRuntime, extractPdf: visualPdf(runtime.unpaywallRuntime?.extractPdf) },
      candidateRuntime: { ...runtime.candidateRuntime, extractPdf: visualPdf(runtime.candidateRuntime?.extractPdf) } };
  }
  const doi = rawInput.doi === undefined ? undefined : normalizeDoi(rawInput.doi);
  if (doi !== undefined && !DOI_PATTERN.test(doi)) throw new Error("Invalid open-full-text DOI");
  const pmcid = rawInput.pmcid?.trim().toUpperCase();
  if (pmcid !== undefined && !PMCID_PATTERN.test(pmcid)) throw new Error("Invalid open-full-text PMCID");
  const pmid = rawInput.pmid?.trim();
  if (pmid !== undefined && !PMID_PATTERN.test(pmid)) throw new Error("Invalid open-full-text PMID");
  if (doi === undefined && pmcid === undefined && pmid === undefined) {
    const boundary = "Give at least one paper identifier: doi, pmcid or pmid.";
    return errorEnvelope({ provider: "open_full_text", recordType: "open_full_text_acquisition",
      pagination: { exhausted: true }, returned: 0, accessStatus: "partial", limitations: [boundary],
      code: "open_full_text_identifier_required", message: boundary, retryable: false,
      data: { outcome: "possibly_useful_lead", discovery_attempts: [], access_boundary: boundary }
    }) as ProvenanceEnvelope<OpenFullTextAcquisitionData>;
  }
  const requested = { ...(doi === undefined ? {} : { requested_doi: doi }),
    ...(pmcid === undefined ? {} : { requested_pmcid: pmcid }), ...(pmid === undefined ? {} : { requested_pmid: pmid }) };
  const identifier = doi ?? pmcid ?? pmid!;
  const supplied = rawInput.candidate_urls === undefined ? [] : candidateUrlsSchema.parse(rawInput.candidate_urls);
  const suppliedTexts = rawInput.candidate_texts === undefined ? [] : candidateTextsSchema.parse(rawInput.candidate_texts);
  const search = rawInput.public_copy_search === undefined ? undefined : publicCopySearchSchema.parse(rawInput.public_copy_search);
  const attempts: OpenFullTextAcquisitionData["discovery_attempts"] = [];
  const libraryEligible = doi !== undefined && runtime.ownerLibrary !== undefined;
  const cutoff = libraryEligible ? FULL_TEXT_BEFORE_LIBRARY_MS : FULL_TEXT_RETRIEVAL_MS;
  const earlyCandidates = budget !== undefined && supplied.length + suppliedTexts.length > 0;
  // Relative caps on metadata and PMC, with reserved downstream time. Saved time flows forward.
  const shares = earlyCandidates
    ? libraryEligible ? { lookup: 5, pmc: 9, metadata: 3, identity: 1, supplied: 4, pdf: 3 }
      : { lookup: 5, pmc: 15, metadata: 4, identity: 2, supplied: 8, pdf: 6 }
    : libraryEligible ? { lookup: 8, pmc: 9, metadata: 0, identity: 0, supplied: 0, pdf: 8 }
      : { lookup: 8, pmc: 17, metadata: 0, identity: 0, supplied: 0, pdf: 15 };
  const remainingPublic = shares.metadata + shares.identity + shares.supplied + shares.pdf;
  const cap = (seconds: number, reserve: number): number =>
    Math.min((budget?.elapsed ?? 0) + seconds * 1000, cutoff - reserve * 1000);
  const route = <T>(label: string, work: () => Promise<T>, until = cutoff, cancellation?: AbortSignal, acceptLate?: (value: T) => boolean): Promise<T> =>
    budget === undefined ? work() : budget.run(label, until, work, cancellation, acceptLate);
  const missed = (label: string): boolean => budget?.notStarted(label) === true;
  const identityDiagnostics: string[] = [];
  let identity: FrozenArticleIdentity = { doi, pmcid, pmid };
  let licenseBasis: PublicBasis | undefined;
  let abstractText: string | undefined;
  let resolvedPmcid = pmcid;
  let lookupPmid: string | undefined;
  try {
    // The same identifier search also supplies a single exact metadata identity; no
    // extra metadata host or DOI redirect request is introduced.
    // A supplied search-index copy is checked against the abstract, which only "core" records carry.
    const query = doi !== undefined ? `DOI:"${doi}"` : pmcid !== undefined
      ? `EXT_ID:"${pmcid}" AND SRC:PMC` : `EXT_ID:"${pmid}" AND SRC:MED`;
    const result = await route("Europe PMC metadata", () => (runtime.searchEuropePmc ?? searchEuropePmc)({ query, pageSize: 10,
      ...(suppliedTexts.length > 0 ? { resultType: "core" as const } : {}) }), cap(shares.lookup, remainingPublic));
    if (result.access_status === "complete") {
      const records = result.data.filter((record) => doi !== undefined
        ? record.doi !== undefined && normalizeDoi(record.doi) === doi
        : pmcid !== undefined ? record.pmcid?.toUpperCase() === pmcid || record.source === "PMC" && record.id.toUpperCase() === pmcid
          : record.pmid === pmid || record.source === "MED" && record.id === pmid);
      if (records.length === 1) {
        const record = records[0]!;
        identity = { ...identity, ...identityFromRecord(record, doi ?? record.doi) };
        abstractText = record.abstractText;
        resolvedPmcid ??= record.pmcid?.toUpperCase();
        // Only the unique exact DOI lookup, not an identifier supplied by the caller, can attest a DOI change.
        if (doi !== undefined && record.pmcid !== undefined && record.pmcid.toUpperCase() === resolvedPmcid &&
            record.pmid !== undefined && /^[1-9]\d*$/u.test(record.pmid)) lookupPmid = record.pmid;
      }
      if (resolvedPmcid === undefined) attempts.push({ route: "europe_pmc", result: "not_found" });
    } else attempts.push({ route: "europe_pmc", result: routeResult(result.access_status),
      ...responseFailureDetails(result.error) });
  } catch (error) { if (!missed("Europe PMC metadata")) attempts.push({ route: "europe_pmc", result: "error", ...upstreamFailureDetails(error) }); }
  if (resolvedPmcid !== undefined) {
    const race = { started: new Set<PmcRoute>(), finished: new Map<PmcRoute, PmcProbe>(), lookupPmid };
    const until = cap(shares.pmc, remainingPublic);
    let probes: PmcProbe[];
    try {
      probes = await route("PMC", () => racePmcFullText(resolvedPmcid!, doi, pmid, runtime, race, until),
        until, undefined, probes => probes.some(probe => probe.auditable !== undefined));
    } catch (error) {
      if (budget === undefined) throw error;
      // The outer clock may finish before an aborted fetch does. Only started,
      // unsettled probes time out; don't confuse a deadline with a winning sibling.
      probes = [...race.finished.values(), ...[...race.started].filter(name => !race.finished.has(name))
        .map(name => ({ attempt: { route: name, result: "error" as const, identifier: resolvedPmcid!,
          failure_kind: "timeout" as const } }))];
    }
    attempts.push(...probes.map(({ attempt }) => attempt));
    for (const { attempt, article, rawIndex, auditable } of probes) {
      if (article === undefined) continue;
      identity = { ...identity, title_variants: titleVariants(identity.title, ...(identity.title_variants ?? []), article.title),
        ...(identity.title === undefined && article.title !== undefined ? { title: article.title } : {}),
        ...(identity.pmid === undefined && article.pmid !== undefined ? { pmid: article.pmid } : {}) };
      if (article.abstract_item && article.document_completeness === "front_matter_only") {
        const boundary = [pmcAbstractBoundary(article.pmcid), budget?.describe()].filter(Boolean).join(" ");
        return errorEnvelope({ provider: "open_full_text", recordType: "open_full_text_acquisition", primaryIdentifier: identifier,
          pagination: { exhausted: true }, returned: 0, accessStatus: "partial", limitations: [boundary],
          code: "open_full_text_not_auditable", message: boundary, retryable: false,
          data: { ...requested, outcome: "possibly_useful_lead", discovery_attempts: attempts,
            acquisition_state: "ABSTRACT_ONLY", access_boundary: boundary }
        }) as ProvenanceEnvelope<OpenFullTextAcquisitionData>;
      }
      if (auditable !== undefined && rawIndex !== undefined) {
        const visuals = rawIndex.unread_visual_components;
        const listed = (names: string[], more: number): string =>
          names.join(", ") + (more === 0 ? "" : ` and ${more} more`);
        const coverageNotes = [
          article.abstract_item ? PMC_ABSTRACT_LIMIT : "",
          auditable.source.doi !== article.doi ? `PMC's record declares DOI ${article.doi}; the lookup verified DOI ${auditable.source.doi} for the same PMCID and PMID.` : "",
          budget !== undefined ? primaryOutcomes(attempts, { route: attempt.route as PmcRoute, version: article.version }) :
            article.provider === "ncbi_pmc" ? "NCBI PMC EFetch supplied the article body." +
              (article.version === "author_manuscript" ? " This is the author manuscript, not necessarily the published version." : "") : "",
          rawIndex.oversized_auxiliary_block_omitted ? JATS_AUXILIARY_MATERIAL_LIMIT : "",
          rawIndex.publisher_notes_omitted ? JATS_PUBLISHER_NOTES_LIMIT : "",
          visuals === undefined || visuals.figures.length === 0 ? ""
            : `Figure images outside the extracted text: ${listed(visuals.figures.map((id,i)=>visuals.figure_labels?.[i] ? `${visuals.figure_labels[i]} (XML id ${id})` : id), visuals.more_figures)}.`,
          visuals === undefined || visuals.tables.length === 0 ? ""
            : `Table bodies unavailable in the extracted text: ${listed(visuals.tables, visuals.more_tables)}.`,
        ].filter(Boolean);
        return indexed(requested, attempts, auditable, undefined,
          checkPublicCopySearch(identity, search), coverageNotes.join(" ") || undefined,
          runtime.tableFacts === true ? jatsTableFacts(article, auditable, new TableWork()) : undefined);
      }
    }
  }
  let resolution: Awaited<ReturnType<typeof resolveUnpaywallOpenAccess>> | undefined;
  const resolve: typeof resolveUnpaywallOpenAccess = async (identifier, config) => {
    if (resolution !== undefined) return resolution;
    const reply = await (runtime.unpaywallRuntime?.resolve ?? resolveUnpaywallOpenAccess)(identifier, config);
    fullTextSignal()?.throwIfAborted();
    resolution = reply;
    return reply;
  };
  async function unpaywall(metadataOnly = false, excludeUrls?: ReadonlySet<string>, optionalUntil?: number): Promise<ProvenanceEnvelope<OpenFullTextAcquisitionData> | undefined> {
  const label = metadataOnly ? "Unpaywall metadata" : "Unpaywall PDFs";
  if (doi !== undefined && unpaywallConfig === undefined) {
    if (budget === undefined) attempts.push({ route: "unpaywall", result: "error", identifier: doi });
  } else if (doi !== undefined && unpaywallConfig !== undefined) {
    try {
      const result = await route(label, () => (runtime.acquireUnpaywallFullText ?? acquireUnpaywallFullText)(doi, unpaywallConfig,
        { ...runtime.unpaywallRuntime, ...(earlyCandidates ? { resolve } : {}), identity, metadataOnly, ...(excludeUrls ? { excludeUrls } : {}) }),
        metadataOnly ? cap(shares.metadata, shares.identity + shares.supplied + shares.pdf) : optionalUntil ?? cutoff, undefined,
        optionalUntil === undefined ? result => result.access_status === "complete" && result.data.document_index !== undefined : undefined);
      // Metadata from both existing providers is assembled once, before any
      // supplied copy is inspected; candidates can never retune this identity.
      identity = { ...result.data.identity, ...identity, title_variants: titleVariants(identity.title, ...(identity.title_variants ?? []), result.data.identity?.title, ...(result.data.identity?.title_variants ?? [])) };
      if (result.access_status === "complete" && result.data.document_index !== undefined &&
          admitFullText(result.data.document_index.blocks).state === "FULL_TEXT_READABLE") {
        attempts.push({ route: "unpaywall", result: "indexed", identifier: doi });
        return indexed(requested, attempts, result.data.document_index, undefined, checkPublicCopySearch(identity, search),
          budget === undefined ? undefined : primaryOutcomes(attempts, { route: "unpaywall", version: result.data.document_index.source.version }),
          runtime.tableFacts === true ? noMarkupTableFacts(result.data.document_index) : undefined);
      }
      identityDiagnostics.push(...result.data.identity_diagnostics ?? []);
      licenseBasis ??= result.data.public_basis;
      if (metadataOnly && result.data.identity !== undefined) return undefined;
      const state = result.data.acquisition_state;
      const resultState = state === "PARTIAL_TEXT_READABLE" ? "partial_text" : state === "ABSTRACT_ONLY" ? "abstract_only"
        : state === "IDENTITY_MISMATCH" ? "identity_mismatch" : routeResult(result.access_status);
      const failures = [result.data.discovery_failure, ...(result.data.attempted_locations ?? [])]
        .filter((failure) => failure !== undefined &&
          (failure.http_status !== undefined || failure.failure_kind !== undefined));
      // An error with its status or kind is recorded once, with them: a bare "error" beside it would count as a
      // failure of its own and hide that a refusal (a 403, say) ended the search.
      if (resultState !== "error" || failures.length === 0) attempts.push({ route: "unpaywall", result: resultState, identifier: doi });
      for (const failure of failures) attempts.push({ route: "unpaywall", result: "error", identifier: doi,
        ...responseFailureDetails(failure) });
    } catch (error) { if (!missed(label)) attempts.push({ route: "unpaywall", result: "error", identifier: doi, ...upstreamFailureDetails(error) }); }
  }
  return undefined;
  }
  const primary = await unpaywall(earlyCandidates);
  if (primary !== undefined) return primary;
  const frozenIdentity = Object.freeze({ ...identity, title_variants: Object.freeze(titleVariants(identity.title, ...(identity.title_variants ?? []))) });
  const publicCopySearch = checkPublicCopySearch(frozenIdentity, search);
  const candidates: FullTextCandidate[] = [];
  const admittedAlternates = new Set<string>();
  let selected: { index: AuditableDocumentIndex; rank: number; candidate: FullTextCandidate; markup?: AdmittedHtmlMarkup } | undefined;
  const workingPaper = doi === undefined || supplied.length + suppliedTexts.length === 0 ? undefined :
    await route("Working-paper identity", () => lookupSsrnWorkingPaper(doi), cap(shares.identity, shares.supplied + shares.pdf)).catch(error => {
      if (budget === undefined) throw error;
      return undefined;
    });
  const nberLookup = doi === undefined ? undefined : nberWorkingPaperLookup(doi);
  const printLookup = doi === undefined || workingPaper !== undefined || nberLookup !== undefined ? undefined : printArticleLookup(doi);
  // W48: only with table facts asked for does the candidate route keep an admitted page's markup.
  const candidateRuntime = runtime.tableFacts === true ? { ...runtime.candidateRuntime, keepHtmlMarkup: true } : runtime.candidateRuntime;
  const stopCandidates = new AbortController();
  const works = [
    ...supplied.map((candidate) => () => acquireCandidateFullText(candidate, frozenIdentity, candidateRuntime, workingPaper, printLookup, nberLookup)),
    ...suppliedTexts.map((candidate) => () => acquireSuppliedCandidateFullText(candidate, frozenIdentity, abstractText, runtime.candidateRuntime, workingPaper, printLookup, nberLookup))
  ];
  type CandidateResult = Awaited<ReturnType<(typeof works)[number]>>;
  const pending = works.map((work, i) => route<CandidateResult>("Candidate " + (i + 1), work, earlyCandidates ? cutoff - shares.pdf * 1000 : cutoff, stopCandidates.signal, result => result.index !== undefined)
    .then(result => ({ i, result }), error => ({ i, error })));
  const results: CandidateResult[] = [];
  const ordered = new Map(pending.map((work, i) => [i, work]));
  let extraTimer: ReturnType<typeof setTimeout> | undefined;
  let extraStop: Promise<undefined> | undefined;
  const beginExtraLook = (): void => {
    if (budget === undefined || extraUntil !== undefined) return;
    extraUntil = Math.min(budget.elapsed + EXTRA_COMPONENT_LOOK_MS, cutoff, FULL_TEXT_RETRIEVAL_MS);
    extraStop = new Promise<undefined>(resolve => {
      extraTimer = setTimeout(() => { stopCandidates.abort(); resolve(undefined); }, Math.max(0, extraUntil! - budget.elapsed));
    });
  };
  const stopOptionalCandidates = (): void => {
    if (extraTimer !== undefined) clearTimeout(extraTimer);
    stopCandidates.abort();
  };
  try {
    while (ordered.size > 0) {
      if (extraUntil !== undefined && budget!.elapsed >= extraUntil) break;
      const next = budget === undefined ? await ordered.values().next().value! :
        await Promise.race([...ordered.values(), ...(extraStop === undefined ? [] : [extraStop])]);
      // Don't await an aborted download/extraction. Each pending promise already observes rejection.
      if (next === undefined || extraUntil !== undefined && budget!.elapsed >= extraUntil) break;
      ordered.delete(next.i);
      if ("error" in next) {
        if (budget === undefined) throw next.error;
        if (!missed("Candidate " + (next.i + 1))) attempts.push({ route: "candidate", identifier: "candidate_" + (next.i + 1), result: "error", ...upstreamFailureDetails(next.error) });
        continue;
      }
      const result = next.result;
      results.push(result);
      candidates.push(result.candidate);
      const state = result.candidate.state;
      attempts.push({ route: "candidate", identifier: "candidate_" + (next.i + 1),
        ...("failure" in result ? result.failure : {}),
        result: state === "FULL_TEXT_READABLE" ? "indexed" : state === "PARTIAL_TEXT_READABLE" ? "partial_text"
          : state === "ABSTRACT_ONLY" ? "abstract_only" : state === "IDENTITY_MISMATCH" ? "identity_mismatch"
            : state === "PAYWALL_OR_LOGIN_REQUIRED" ? "inaccessible" : state === "CANDIDATE_FOUND_FETCH_BLOCKED" ? "fetch_blocked" : state === "NO_COPY_FOUND_AFTER_EXPANDED_SEARCH" ? "not_found" : "error" });
      const rank = sourceClassRank(result.candidate.source_class);
      if (result.index !== undefined) {
        const gap = selected?.index.source.format === "html_text" && hasMissingTables(selected.index);
        const incomingGap = result.index.source.format === "html_text" && hasMissingTables(result.index);
        const prefer = gap && rank >= selected!.rank && betterComponentText(result.index, selected!.index,
          "componentTableLabels" in result ? result.componentTableLabels : undefined);
        const retainPdf = incomingGap && selected?.index.source.format === "pdf_text" &&
          selected.rank >= rank && betterComponentText(selected.index, result.index);
        // A higher-ranked clean page with actual matching additional material may replace the
        // gap-bearing page; no format gets priority merely for being a PDF.
        const ordinary = selected === undefined || !gap && rank > selected.rank;
        if (retainPdf) {
          selected!.index = pdfWithWebGaps(selected!.index, result.index);
          admittedAlternates.add(result.index.source.canonical_url);
        } else if (prefer || ordinary) {
          if (selected !== undefined) admittedAlternates.add(selected.index.source.canonical_url);
          const index = prefer && result.index.source.format === "pdf_text" ? pdfWithWebGaps(result.index, selected!.index) : result.index;
          selected = { index, rank, candidate: result.candidate,
            ...("markup" in result && result.markup !== undefined ? { markup: result.markup } : {}) };
        } else if (gap || incomingGap) admittedAlternates.add(result.index.source.canonical_url);
      }
      if (selected !== undefined && budget !== undefined) {
        if (!(selected.index.source.format === "html_text" && hasMissingTables(selected.index))) {
          // Keep the ordinary first-admitted fast path.
          stopCandidates.abort();
          if (extraUntil === undefined) await Promise.all(ordered.values());
          break;
        }
        beginExtraLook();
      }
    }
  } finally {
    if (extraUntil !== undefined) stopOptionalCandidates();
  }
  // Only use existing cached free-PDF locations, inside the same optional allowance.
  if (selected !== undefined && selected.index.source.format === "html_text" && hasMissingTables(selected.index) &&
      earlyCandidates && resolution?.access_status === "metadata_only" && doi !== undefined && unpaywallConfig !== undefined &&
      extraUntil !== undefined && budget!.elapsed < Math.min(extraUntil, EXTRA_COMPONENT_PDF_START_MS)) {
    const better = await unpaywall(false, new Set([...supplied.map(c => c.url), ...candidates.map(c => c.url)]), extraUntil);
    const other = better?.data.document_index;
    if (other !== undefined) {
      const rank = sourceClassRank(classifySource(other.source.canonical_url, undefined, frozenIdentity.publisher_host));
      if (budget!.elapsed < extraUntil && rank >= selected.rank && betterComponentText(other, selected.index)) {
        const index = pdfWithWebGaps(other, selected.index);
        return indexed(requested, attempts, index, candidates, publicCopySearch, better?.data.access_boundary,
          runtime.tableFacts === true ? noMarkupTableFacts(index) : undefined);
      }
      admittedAlternates.add(other.source.canonical_url);
    }
  }
  // A public copy AskRigor admitted stays usable; the owner library only fills a gap when no copy was admitted.
  if (selected !== undefined) {
    const other = [...admittedAlternates].filter(url => url !== selected!.index.source.canonical_url).slice(0, 5);
    const note = hasMissingTables(selected.index) && other.length ?
      "Other admitted copies were not selected; their table coverage was not established as better: " + other.join(", ") + "." : undefined;
    return indexed(requested, attempts, selected.index, candidates, publicCopySearch, note,
      runtime.tableFacts === true ? candidateTableFacts(selected, frozenIdentity, new TableWork()) : undefined);
  }
  if (earlyCandidates && doi !== undefined && unpaywallConfig !== undefined) {
    const remaining = await unpaywall();
    if (remaining !== undefined) return remaining;
  }
  let librarySearchRequired = false;
  let libraryBoundary = "";
  if (doi !== undefined && runtime.ownerLibrary !== undefined) {
    // A public basis shows the paper's own text beyond its abstract on a public page whose identity passed, or an
    // open license. An abstract-only page, or a bare URL AskRigor could not read, is not a public copy of the paper.
    const verifiedCandidate = results.find((result) => result.candidate.identity_verification !== "not_verified" &&
      result.candidate.state === "PARTIAL_TEXT_READABLE" &&
      (result.candidate.retrieval_provider === "direct" || "abstractVerified" in result && result.abstractVerified === true));
    const publicBasis: PublicBasis | undefined = verifiedCandidate === undefined
      ? licenseBasis : { route: "candidate", url: verifiedCandidate.candidate.url };
    if (runtime.ownerLibrary.access === "public_only" && publicBasis === undefined) {
      librarySearchRequired = publicCopySearch.status !== "declared";
      if (!librarySearchRequired) attempts.push({ route: "owner_library", result: "not_public", identifier: doi });
    } else {
      try {
        const pdf = await route("Owner library", () => runtime.ownerLibrary!.fetchPdf(doi), FULL_TEXT_RETRIEVAL_MS);
        if (pdf.bytes.byteLength > 64 * 1024 * 1024 || pdf.size > 64 * 1024 * 1024) throw new Error("Library PDF exceeds byte limit");
        if (!Number.isSafeInteger(pdf.size) || pdf.size < 0 || pdf.size !== pdf.bytes.byteLength || !/^[a-f0-9]{64}$/iu.test(pdf.sha256) ||
            createHash("sha256").update(pdf.bytes).digest("hex") !== pdf.sha256.toLowerCase()) throw new Error("Library PDF checksum mismatch");
        let inspection: FullTextAdmission | undefined;
        const index = await route("Owner library PDF reading", () => (runtime.candidateRuntime?.extractPdf ?? extractAuditablePdf)({
          doi, title: frozenIdentity.title, identity: frozenIdentity,
          canonicalUrl: runtime.ownerLibrary!.access === "public_only" ? publicBasis!.url : doiUrl(doi),
          bytes: pdf.bytes, allowVerifiedPdfBody: true, onInspection: (value) => { inspection = value; },
          onIdentityLimit: (note) => { identityDiagnostics.push(note); }
        }), 44_000);
        const admission = index === undefined ? inspection : admitFullText(index.blocks);
        if (index !== undefined && (index.pdf_body_review === true || admission?.state === "FULL_TEXT_READABLE")) {
          attempts.push({ route: "owner_library", result: "indexed", identifier: doi });
          const libraryIndex: AuditableDocumentIndex = { ...index, source: { ...index.source,
            provider: "owner_library", retrieval_provider: "owner_library",
            canonical_url: runtime.ownerLibrary.access === "public_only" ? publicBasis!.url : doiUrl(doi),
            ...(runtime.ownerLibrary.access === "public_only" ? { public_basis: publicBasis } : {})
          } };
          return indexed(requested, attempts, libraryIndex, candidates.length === 0 ? undefined : candidates, publicCopySearch,
            undefined, runtime.tableFacts === true ? noMarkupTableFacts(libraryIndex) : undefined);
        }
        attempts.push({ route: "owner_library", identifier: doi,
          result: admission === undefined ? "identity_mismatch" : admission.state === "ABSTRACT_ONLY" ? "abstract_only" : "partial_text" });
        if (admission?.state === "PARTIAL_TEXT_READABLE") {
          libraryBoundary = " The owner library supplied a PDF whose article identity was verified. Its extracted text falls short of the full-text audit requirements.";
        }
      } catch (error) {
        const code = error !== null && typeof error === "object" && "code" in error ? error.code : undefined;
        // The library answered that it cannot use what it found: the search there ended, so a lead is not held back for
        // another try. The regression run on #389's build called the route up to 16 times for one such paper. A busy
        // library is a failure to retry, which the boundary says.
        const answered = code === "not_found" || code === "invalid_response";
        if (!missed("Owner library")) attempts.push({ route: "owner_library", result: answered ? "not_found" : "error", identifier: doi,
          ...(code === "timeout" ? { failure_kind: "timeout" as const } : upstreamFailureDetails(error)),
          ...(budget !== undefined && (code === "busy" || code === "rate_limited") ? { retryable: true } : {}) });
        if (code === "invalid_response") libraryBoundary = " The owner library could not supply this paper; retrying that library alone is unlikely to help.";
        if (budget === undefined && code === "busy") libraryBoundary = " The owner library stayed busy with other requests, so the same call may work in a minute.";
        // The call's own deadline ended the library route, so the result reaches the AI before the app gives up on it.
        if (code === "timeout") libraryBoundary = budget === undefined ? " The owner library did not answer within this call's time, so the same call may work in a minute." : " The owner library did not answer within this call's time.";
      }
    }
  }
  const ncbiFrontOnly = attempts.some((attempt) => attempt.route === "ncbi_pmc" && attempt.identifier === resolvedPmcid &&
    (attempt.result === "abstract_only" || attempt.result === "partial_text"));
  const incompleteBudget = budget?.unfinished(ncbiFrontOnly ? ["Europe PMC metadata"] : []) === true;
  const state: AcquisitionState = incompleteBudget ? "PROVIDER_UNAVAILABLE" : candidates.length === 0 ? publicCopySearch.status === "declared" ? "NO_COPY_FOUND_AFTER_EXPANDED_SEARCH" : "PRIMARY_OA_ROUTES_EXHAUSTED" : overallCandidateState(candidates);
  const knownTitles = titleVariants(identity.title, ...(identity.title_variants ?? []));
  const identifiers = `${knownTitles.length > 1 ? "titles" : "title"} ${knownTitles.length === 0 ? "unknown (metadata unavailable)" : knownTitles.map((title) => JSON.stringify(title)).join(" or ")}, DOI ${identity.doi ?? "unknown"}, PMID ${identity.pmid ?? "unknown"}${resolvedPmcid === undefined ? "" : `, PMCID ${resolvedPmcid}`}, PII ${identity.pii ?? "unknown"}`;
  const discovery = `Exact public-copy discovery remains: an exact search by the listed ${identifiers}. candidate_urls records public copies found; candidate_texts accepts AI-supplied search-index copies; public_copy_search records the searches you actually ran, including a search that found nothing without candidate_urls or candidate_texts.`;
  // A valid declaration checks the query strings, not whether the caller actually ran a web search.
  // The P281 replay showed that a caller may stop here after declaring searches it never made.
  const noCopyGuidance = publicCopySearch.status === "declared"
    ? ` AskRigor did not run these queries: public_copy_search only records searches you report, so this result shows neither that a web search ran nor that no public copy exists. If you have not run that search yourself, search the web now for the exact title and identifiers (${identifiers}).` +
      (knownTitles.length === 0 ? " If the title is unknown, look it up by the available identifier first." : "") +
      " Pass any untried public copy to acquire_open_full_text as candidate_urls, or a public copy read through your own search as candidate_texts" +
      ' with retrieved_via "client_search_index". Give only searches actually run as public_copy_search.' +
      " If you already searched and found no untried copy, say in your answer which searches you ran and what they found."
    : "";
  const missing = publicCopySearch.status === "missing_exact_identifiers"
    ? ` The declared queries lack the exact ${publicCopySearch.missing!.join(" and ")}.` : "";
  const europePmcFailure = attempts.find((attempt) => attempt.route === "europe_pmc" && attempt.identifier === resolvedPmcid &&
    attempt.http_status !== undefined && (attempt.http_status === 429 || attempt.http_status >= 500 && attempt.http_status < 600));
  const pmcPage = resolvedPmcid === undefined ? "" :
    ` Read https://pmc.ncbi.nlm.nih.gov/articles/${resolvedPmcid}/ if accessible and pass public text as candidate_texts (retrieved_via client_search_index). AskRigor checks its identity and completeness; its server does not fetch that page.`;
  const frontAdvice = " PMC is unlikely to give AskRigor this paper's body" +
    (hasFailedFullTextAcquisition({ discovery_attempts: attempts, candidates, acquisition_state: state })
      ? "." : ", so don't repeat this call for it.");
  const pmcBoundary = budget !== undefined ? pmcPage + (ncbiFrontOnly ? frontAdvice : "")
    : ncbiFrontOnly
      ? ` NCBI PMC returned only front matter for ${resolvedPmcid}.` + pmcPage + frontAdvice
      : europePmcFailure === undefined ? ""
      : ` Europe PMC's full-text service failed for ${resolvedPmcid} (HTTP ${europePmcFailure.http_status}); the article's PubMed Central page (https://pmc.ncbi.nlm.nih.gov/articles/${resolvedPmcid}/) may be readable by the AI's own browsing, and a copy read there can be passed back as candidate_texts with retrieved_via "client_search_index", which AskRigor checks for identity and completeness as usual. Its server does not fetch that page.`;

  // A partial reading describes what the acquisition could establish, not necessarily the document itself (lesson 86).
  // Primary routes can return partial text even when the aggregate state describes the lack of an admitted candidate.
  // The route through another tool stays in OTHER_FULL_TEXT_ROUTE (register-tools.ts), given with a completed lead.
  const namesCopyInputs = librarySearchRequired || state === "PRIMARY_OA_ROUTES_EXHAUSTED" || noCopyGuidance !== "";
  const partialNote = attempts.some(({ result }) => result === "partial_text")
    ? " At least one route returned partial text. The extracted material did not meet the full-text audit requirements;" +
      " that does not establish that the paper itself is incomplete or scientifically invalid." +
      " See discovery_attempts and, for supplied candidates, sections_observed for what the acquisition recognized." +
      " Check separately whether the document lacks material or the extraction missed it." +
      (namesCopyInputs ? "" : " A different public copy can be passed as candidate_urls or candidate_texts.")
    : "";
  // The MCP text reads access_boundary; its structured candidate entries retain the same per-copy diagnostics.
  const candidateIdentityNotes = candidates.flatMap((candidate, index) => (candidate.limitations ?? [])
    .filter((note) => note.startsWith("Identity checks in ") || note.startsWith("Original-print identity check:") ||
      note.startsWith("NBER working-paper ") || note.startsWith("Working-paper identity check:") ||
      note.includes("SSRN") || note.includes("working-paper version"))
    .map((note) => `Candidate ${index + 1}: ${note}`));
  const details = (incompleteBudget ? "This call reached its time budget before a full text was verified. The search did not finish." : librarySearchRequired
    ? `The owner library requires a verified public basis for this account. ${discovery}${missing}`
    : state === "PRIMARY_OA_ROUTES_EXHAUSTED"
    ? `The primary open-access routes ended without an admitted copy. ${discovery}${missing}`
    : `No supplied or primary-route${doi === undefined || runtime.ownerLibrary === undefined || budget !== undefined && !attempts.some(a => a.route === "owner_library") ? "" : " or owner-library"} copy was admitted. The public-copy search is ${publicCopySearch.status}.${missing}`) + partialNote + libraryBoundary + noCopyGuidance +
    (identityDiagnostics.length === 0 ? "" : " " + [...new Set(identityDiagnostics)].slice(0, 5).join(" ")) +
    (candidateIdentityNotes.length === 0 ? "" : " " + candidateIdentityNotes.join(" "));
  const boundary = budget === undefined ? details + pmcBoundary :
    [primaryOutcomes(attempts), budget.describe(), pmcBoundary.trim(), details].filter(Boolean).join(" ");
  const failed = hasFailedFullTextAcquisition({ discovery_attempts: attempts, candidates, acquisition_state: state });
  return errorEnvelope({
    provider: "open_full_text", recordType: "open_full_text_acquisition", primaryIdentifier: identifier,
    sourceIdentity: { canonical_url: doi !== undefined ? doiUrl(doi) : pmcid !== undefined
      ? `https://europepmc.org/articles/${pmcid}` : `https://pubmed.ncbi.nlm.nih.gov/${pmid}/` }, pagination: { exhausted: true }, returned: 0,
    accessStatus: failed ? "error" : "partial", limitations: [boundary,
      "The citation remains a possibly useful lead requiring further investigation; unseen contents were not treated as evidence."],
    code: failed ? "open_full_text_route_failed" : "open_full_text_not_auditable", message: boundary, retryable: failed,
    data: { ...requested, outcome: "possibly_useful_lead",
      discovery_attempts: attempts, acquisition_state: state, public_copy_search: publicCopySearch, ...(candidates.length === 0 ? {} : { candidates }), access_boundary: boundary }
  }) as ProvenanceEnvelope<OpenFullTextAcquisitionData>;
}
/** The reply names actual primary-route outcomes. Cancelled or undispatched work is not a failure. */
function primaryOutcomes(attempts: OpenFullTextAcquisitionData["discovery_attempts"],
  selected?: { route: PmcRoute | "unpaywall"; version?: string }): string {
  const timeout = (name: PmcRoute) => attempts.find(a => a.route === name && a.identifier?.startsWith("PMC") &&
    a.result === "error" && a.failure_kind === "timeout");
  const bothTimedOut = timeout("europe_pmc") !== undefined && timeout("ncbi_pmc") !== undefined;
  const names = { europe_pmc: "Europe PMC", ncbi_pmc: "NCBI PMC", unpaywall: "Unpaywall", owner_library: "The owner library" } as const;
  const clauses: string[] = [];
  const asked = attempts.some(a => (a.route === "europe_pmc" || a.route === "ncbi_pmc") && a.identifier?.startsWith("PMC"));
  for (const route of ["europe_pmc", "ncbi_pmc", "unpaywall", "owner_library"] as const) {
    for (const a of attempts.filter(a => a.route === route)) {
      const name = names[route];
      const lookup = route === "europe_pmc" && a.identifier === undefined;
      if (a.result === "cancelled" || a.result === "indexed") continue;
      if (a.result === "error") {
        if (lookup && a.failure_kind === "timeout") {
          clauses.push(asked ? "The lookup that finds the paper's PMC number timed out; PMC was asked using the supplied number" :
            "The lookup that finds the paper's PMC number timed out, so PMC wasn't asked");
        } else if (a.http_status !== undefined) {
          clauses.push(name + " returned HTTP " + a.http_status + (route === "ncbi_pmc" && a.http_status === 429 ? " after retries" : ""));
        } else if (a.failure_kind === "timeout") {
          if (bothTimedOut && !lookup && (route === "europe_pmc" || route === "ncbi_pmc")) {
            if (route === "europe_pmc") clauses.push("Europe PMC and NCBI PMC timed out");
          } else clauses.push(name + " timed out");
        } else clauses.push(name + (a.failure_kind === "network" ? " had a network failure" : " failed"));
      } else if (a.result === "not_found") clauses.push(name + (lookup ? " found no PMCID" : " found no open copy"));
      else if (a.result === "abstract_only" || a.result === "partial_text")
        clauses.push(name + (route === "europe_pmc" || route === "ncbi_pmc" ? " supplied only front matter" : a.result === "abstract_only" ? " supplied only an abstract" : " supplied partial text"));
      else if (a.result === "identity_mismatch") clauses.push(name + " returned a copy whose identity did not match");
      else if (a.result === "inaccessible" || a.result === "fetch_blocked") clauses.push(name + " could not supply an accessible copy");
      else if (a.result === "not_public") clauses.push(name + " requires a verified public basis");
    }
    if (selected?.route === route) clauses.push(names[route] + (selected.version === "author_manuscript"
      ? " supplied the verified author manuscript, not necessarily the published version" : " supplied the verified article body"));
  }
  const text = [...new Set(clauses)].join("; ").replace("so PMC wasn't asked; ", "so PMC wasn't asked. ");
  return text === "" ? "" : text + ".";
}

type PmcRoute = "europe_pmc" | "ncbi_pmc";
type PmcAttempt = OpenFullTextAcquisitionData["discovery_attempts"][number];
interface PmcProbe {
  attempt: PmcAttempt;
  article?: EuropePmcFullTextArticle;
  rawIndex?: ReturnType<typeof indexJatsStudyDocument>;
  auditable?: AuditableDocumentIndex;
}

interface PmcRaceState {
  lookupPmid?: string;
  started: Set<PmcRoute>;
  finished: Map<PmcRoute, PmcProbe>;
}

/** One route clock, with the established source first and a five-second hedge. */
function racePmcFullText(pmcid: string, doi: string | undefined, pmid: string | undefined,
  runtime: AcquireOpenFullTextRuntime, state: PmcRaceState, until: number): Promise<PmcProbe[]> {
  const parent = fullTextSignal();
  const controllers = { europe_pmc: new AbortController(), ncbi_pmc: new AbortController() };
  return new Promise((resolve, reject) => {
    let settled = false;
    let hedge: ReturnType<typeof setTimeout> | undefined;
    const clear = () => {
      settled = true;
      clearTimeout(hedge);
      parent?.removeEventListener("abort", aborted);
    };
    const aborted = () => {
      clear();
      controllers.europe_pmc.abort();
      controllers.ncbi_pmc.abort();
      reject(parent?.reason ?? new DOMException("PMC route time ended", "TimeoutError"));
    };
    const finish = () => {
      clear();
      const cancelled: PmcProbe[] = [...state.started].filter(name => !state.finished.has(name)).map(name => {
        controllers[name].abort();
        return { attempt: { route: name, result: "cancelled", identifier: pmcid } };
      });
      resolve([...state.finished.values(), ...cancelled]);
    };
    const expired = () => runtime.budget !== undefined && runtime.budget.elapsed >= until;
    const start = (name: PmcRoute) => {
      if (settled || state.started.has(name)) return;
      if (parent?.aborted || expired()) { aborted(); return; }
      state.started.add(name);
      const signal = parent === undefined ? controllers[name].signal : AbortSignal.any([parent, controllers[name].signal]);
      void probePmc(name, pmcid, doi, pmid, signal, runtime, state.lookupPmid).then(probe => {
        if (settled || signal.aborted) return;
        // Synchronous indexing can return a body before the first-page limit even
        // when the route timer is due. Never accept late metadata/non-body work.
        if (expired() && !(probe.auditable !== undefined && runtime.budget!.elapsed < FULL_TEXT_PAGE_MS)) {
          aborted();
          return;
        }
        state.finished.set(name, probe);
        const terminal = probe.auditable !== undefined ||
          (probe.article?.document_completeness === "front_matter_only" &&
            (name === "ncbi_pmc" || probe.article.abstract_item === true));
        if (terminal) { finish(); return; }
        if (name === "europe_pmc" && !state.started.has("ncbi_pmc")) {
          clearTimeout(hedge);
          start("ncbi_pmc");
        }
        if (!settled && state.finished.size === 2) finish();
      });
    };
    parent?.addEventListener("abort", aborted, { once: true });
    hedge = setTimeout(() => start("ncbi_pmc"), 5000);
    start("europe_pmc");
  });
}

async function probePmc(route: PmcRoute, pmcid: string, doi: string | undefined, pmid: string | undefined,
  signal: AbortSignal, runtime: AcquireOpenFullTextRuntime, lookupPmid?: string): Promise<PmcProbe> {
  const attempt = (result: PmcAttempt["result"], details: Partial<PmcAttempt> = {}): PmcAttempt =>
    ({ route, result, identifier: pmcid, ...details });
  try {
    const fetchArticle = route === "europe_pmc"
      ? runtime.fetchEuropePmcFullText ?? fetchEuropePmcFullText
      : runtime.fetchNcbiPmcFullText ?? fetchNcbiPmcFullText;
    signal.throwIfAborted();
    const result = await fetchArticle(pmcid, { signal, ...(route === "europe_pmc" ? { maxRetries: 0 as const } : {}) });
    signal.throwIfAborted();
    if ((result.access_status !== "complete" && result.access_status !== "partial") || !("xml" in result.data)) {
      return { attempt: attempt(result.error?.code.endsWith("_identity_mismatch") ? "identity_mismatch" : routeResult(result.access_status),
        { ...responseFailureDetails(result.error), ...(result.error?.retryable === undefined ? {} : { retryable: result.error.retryable }) }) };
    }
    const article = result.data as EuropePmcFullTextArticle;
    const differentDoi = doi !== undefined && article.doi !== undefined && normalizeDoi(article.doi) !== doi;
    if (article.pmcid !== pmcid || (differentDoi && (lookupPmid === undefined || article.pmid !== lookupPmid)) ||
        (pmid !== undefined && article.pmid !== undefined && article.pmid !== pmid)) {
      return { attempt: attempt("identity_mismatch") };
    }
    if (article.abstract_item && article.document_completeness === "front_matter_only")
      return { attempt: attempt("abstract_only"), article };
    // Front matter alone is a definitive service response, even if there is nothing in it that the text index can use.
    let rawIndex: ReturnType<typeof indexJatsStudyDocument>;
    try { rawIndex = indexJatsStudyDocument(article, runtime.visualEvidence === true); }
    catch (error) {
      if (route === "ncbi_pmc" && article.document_completeness === "front_matter_only")
        return { attempt: attempt("partial_text"), article };
      throw error;
    }
    if (article.document_completeness === "full_text_with_body") {
      const auditable = toAuditableDocumentIndex(rawIndex, runtime.visualEvidence === true);
      // The XML/indexed blocks and remembered declared DOI still describe the held copy.
      // Bind the public source, receipts and saved audit lookup to the verified requested DOI.
      if (differentDoi) auditable.source.doi = doi;
      return { attempt: attempt("indexed"), article, rawIndex, auditable };
    }
    const metadataBlockIds = new Set(rawIndex.article_metadata_block_ids);
    const blocksForAdmission = rawIndex.blocks.some(({ kind }) => kind === "abstract")
      ? rawIndex.blocks.filter(({ block_id }) => !metadataBlockIds.has(block_id)) : rawIndex.blocks;
    const abstractOnly = admitFullText(blocksForAdmission).state === "ABSTRACT_ONLY";
    return { attempt: attempt(abstractOnly ? "abstract_only" : "partial_text"), article };
  } catch (error) {
    return { attempt: attempt(signal.aborted ? "cancelled" : "error", upstreamFailureDetails(error)) };
  }
}

function hasMissingTables(index: AuditableDocumentIndex): boolean {
  return (index.html_component_gaps?.tables.length ?? 0) > 0;
}

/** Bounded comparison of source text, never a claim that cells/figures have been audited.
 * Match the label across punctuation, spacing and line ends; then look for new nearby
 * values rather than arbitrary new prose. The version and source ranking remain separate guards.
 */
function betterComponentText(alternate: AuditableDocumentIndex, web: AuditableDocumentIndex, visibleLabels?: readonly string[]): boolean {
  if (alternate.source.format !== "pdf_text" && alternate.source.format !== "html_text") return false;
  const gaps = web.html_component_gaps;
  if (!gaps?.table_labels?.length) return false;
  const version = (index: AuditableDocumentIndex) => (index.source.version ?? "").toLowerCase();
  const manuscript = /preprint|accepted.?version|accepted manuscript|submitted.?version|working paper/u;
  if (manuscript.test(version(alternate)) && version(alternate) !== version(web)) return false;
  // A clean HTML copy must add evidence for every named gap, with no unknown remaining inventory.
  const isWeb = alternate.source.format === "html_text";
  if (isWeb && (alternate.html_component_gaps?.tables.length || alternate.html_component_gaps?.inspection_limited ||
      gaps.more_tables || gaps.table_labels.length !== gaps.tables.length)) return false;
  // An HTML body's own independent structural evidence is stronger than nearby PDF text.
  // Use only labels for which the detector actually saw data, not absence of a gap.
  const compact = (text: string) => text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  if (isWeb) {
    const labels = (visibleLabels ?? []).map(compact);
    return gaps.table_labels.every(label => {
      const anchor = compact(label);
      return anchor.length >= 2 && labels.includes(anchor);
    });
  }
  const extract = (index: AuditableDocumentIndex): string | undefined => {
    let length = 0;
    const pieces: string[] = [];
    for (const block of index.blocks) {
      length += block.text.length;
      if (length > 1_048_576) return undefined;
      pieces.push(block.text);
    }
    return pieces.join("\n").normalize("NFKC").toLowerCase();
  };
  const old = extract(web), fresh = extract(alternate);
  if (old === undefined || fresh === undefined) return false;
  const values = (text: string) => text.match(/\p{Nd}+(?:[.,]\p{Nd}+)*/gu) ?? [];
  const matches = (text: string, pattern: string): string[] => {
    // A label begins a line, not a reference in narrative prose. Its punctuation and line wrapping
    // can differ, but bound the ignored characters to avoid scanning arbitrary gaps.
    const regex = new RegExp("(?:^|\\n)[^\\p{L}\\p{N}\\n]{0,16}" + pattern, "gu");
    const tails: string[] = [];
    for (const match of text.matchAll(regex)) {
      const start = match.index! + match[0].length;
      // Avoid a short label matching the start of a longer number (Table 1 vs Table 10).
      if (/^\p{Nd}/u.test(text.slice(start)) && /\p{Nd}$/u.test(match[0])) continue;
      tails.push(text.slice(start, start + 240).split("\n").slice(0, 5).join("\n"));
      if (tails.length >= 16) break;
    }
    return tails;
  };
  const evidence = (label: string): boolean => {
    const chars = Array.from(label.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, ""));
    if (chars.length < 2) return false;
    const pattern = chars.join("[^\\p{L}\\p{N}]{0,16}");
    const oldTails = matches(old, pattern);
    // If extracted HTML flattened the caption into a paragraph, do not count an
    // already-visible value as new simply because its exact local context was lost.
    const seen = new Set(oldTails.length ? oldTails.flatMap(values) : values(old));
    return matches(fresh, pattern).some(tail => {
      // Prefer short row-like lines ending in values over narrative sentences below a caption.
      // This still cannot establish the association between a number and its column.
      const v = tail.split("\n").filter(line => line.length <= 120 &&
        /\p{Nd}[\p{Nd}.,%()\s−–+\-]*$/u.test(line)).flatMap(values);
      // One numeral may be a citation/year; require two distinct nearby values not present
      // beside the old label. This is additional text evidence, not proof of cell association.
      return new Set(v.filter(value => !seen.has(value))).size >= 2;
    });
  };
  return gaps.table_labels.some(evidence);
}

function pdfWithWebGaps(pdf: AuditableDocumentIndex, web: AuditableDocumentIndex): AuditableDocumentIndex {
  // Do not call the PDF's components read merely because it had a complete body. Keep the web-copy boundary.
  return { ...pdf, html_component_gaps: { ...web.html_component_gaps!, alternate_pdf: true } };
}

function indexed(requested: Pick<OpenFullTextAcquisitionData, "requested_doi" | "requested_pmcid" | "requested_pmid">, attempts: OpenFullTextAcquisitionData["discovery_attempts"], index: AuditableDocumentIndex, candidates?: FullTextCandidate[], publicCopySearch?: PublicCopySearchResult, accessBoundary?: string, tableFacts?: TableFactsDocument): ProvenanceEnvelope<OpenFullTextAcquisitionData> {
  accessBoundary = [accessBoundary, htmlComponentBoundary(index)].filter(Boolean).join(" ") || undefined;
  return okEnvelope({ provider: "open_full_text", recordType: "open_full_text_acquisition", primaryIdentifier: requested.requested_doi ?? requested.requested_pmcid ?? requested.requested_pmid,
    sourceIdentity: { canonical_url: index.source.canonical_url, ...(index.source.title === undefined ? {} : { title: index.source.title }) },
    pagination: { exhausted: true }, returned: 1, accessStatus: "complete",
    limitations: ["The admitted document is available for a source-linked method audit; retrieval and identity verification do not establish study validity.",
      "Claims remain limited to the exact study version, program, population, comparator, outcomes, horizon, and methods actually audited.",
      ...(accessBoundary === undefined ? [] : [accessBoundary])],
    rawMetadata: { selected_route: index.source.provider, format: index.source.format, content_sha256: index.source.content_sha256, block_count: index.blocks.length },
    data: { ...requested, outcome: "full_text_indexed",
      discovery_attempts: attempts, document_index: index, public_copy_search: publicCopySearch, acquisition_state: "FULL_TEXT_READABLE",
      ...(candidates === undefined ? {} : { candidates }), ...(accessBoundary === undefined ? {} : { access_boundary: accessBoundary }),
      ...(tableFacts === undefined ? {} : { table_facts: tableFacts }) }
  });
}
/**
 * The facts of an admitted JATS article's tables, from the same identity-checked bytes the text index read. A parsing or
 * arithmetic failure never costs the paper: it gives a failed document and the text is returned as before (point 6.4).
 */
function jatsTableFacts(article: EuropePmcFullTextArticle, index: AuditableDocumentIndex, work: TableWork): TableFactsDocument {
  const source = { content_sha256: index.source.content_sha256, url: index.source.canonical_url,
    source_class: sourceClassOf(index.source.canonical_url), format: index.source.format };
  try {
    return buildJatsTableFacts(article.xml, source, work, index.blocks);
  } catch {
    return unavailableTableFacts(source, "failed");
  }
}
/**
 * The facts of an admitted candidate copy: from its HTML markup when the candidate route kept it (the same decoded page the
 * index was admitted from), each table bound to the admitted article by markup; otherwise (PDF text, supplied text,
 * plain text) markup_unavailable. A failure never costs the paper (point 6.4).
 */
function candidateTableFacts(
  selected: { index: AuditableDocumentIndex; candidate: FullTextCandidate; markup?: AdmittedHtmlMarkup },
  identity: FrozenArticleIdentity, work: TableWork
): TableFactsDocument {
  if (selected.markup === undefined) return noMarkupTableFacts(selected.index, [selected.candidate]);
  const { html, embedded } = selected.markup;
  const source = { content_sha256: selected.index.source.content_sha256, url: selected.index.source.canonical_url,
    source_class: selected.candidate.source_class, format: selected.index.source.format };
  try {
    return buildHtmlTableFacts(html, source, {
      embedded, identifies: (fragment) => htmlFragmentIdentifiesArticle(identity, fragment)
    }, work, selected.index.blocks);
  } catch {
    return unavailableTableFacts(source, "failed");
  }
}
/**
 * An admitted copy without table markup: PDF text, supplied text and plain text. Its facts say markup_unavailable, with
 * the copy's format and source class.
 */
function noMarkupTableFacts(index: AuditableDocumentIndex, candidates?: FullTextCandidate[]): TableFactsDocument {
  const candidate = candidates?.find(({ url }) => url === index.source.canonical_url);
  return unavailableTableFacts({ content_sha256: index.source.content_sha256, url: index.source.canonical_url,
    source_class: candidate?.source_class ?? sourceClassOf(index.source.canonical_url), format: index.source.format },
  "unavailable");
}
/** The source class of an admitted copy's URL; "other" when the URL cannot be read, so the facts never cost the paper. */
function sourceClassOf(url: string): TableFactsDocument["source_class"] {
  try {
    return classifySource(url, undefined);
  } catch {
    return "other";
  }
}
function identityFromRecord(record: EuropePmcRecord, doi: string | undefined): FrozenArticleIdentity {
  return { ...(doi === undefined ? {} : { doi: normalizeDoi(doi) }), ...(record.pmid === undefined ? {} : { pmid: record.pmid }), ...(record.title === undefined ? {} : { title: record.title, title_variants: [record.title] }),
    ...(record.authors?.[0] === undefined ? {} : { first_author: record.authors[0] }), ...(record.year === undefined ? {} : { year: record.year }),
    ...(record.journal === undefined ? {} : { journal: record.journal }), ...(record.pii === undefined ? {} : { pii: record.pii }) };
}
function responseFailureDetails(error?: { http_status?: number; failure_kind?: "timeout" | "network" }) {
  return {
    ...(error?.http_status === undefined ? {} : { http_status: error.http_status }),
    ...(error?.failure_kind === undefined ? {} : { failure_kind: error.failure_kind })
  };
}
function routeResult(status: string): "not_found" | "inaccessible" | "error" | "partial_text" | "abstract_only" {
  if (status === "not_found") return "not_found";
  if (status === "partial") return "partial_text";
  if (status === "abstract_only" || status === "metadata_only") return "abstract_only";
  if (status === "inaccessible") return "error";
  return "error";
}
function overallCandidateState(candidates: FullTextCandidate[]): AcquisitionState {
  const priority: AcquisitionState[] = ["PARTIAL_TEXT_READABLE", "ABSTRACT_ONLY", "CANDIDATE_FOUND_FETCH_BLOCKED", "PROVIDER_UNAVAILABLE", "PAYWALL_OR_LOGIN_REQUIRED", "IDENTITY_MISMATCH", "NO_COPY_FOUND_AFTER_EXPANDED_SEARCH"];
  return priority.find((state) => candidates.some((candidate) => candidate.state === state)) ?? "NO_COPY_FOUND_AFTER_EXPANDED_SEARCH";
}
function normalizeDoi(value: string): string {
  return doiFromInput(value);
}
