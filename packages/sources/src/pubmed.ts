import type { RegistryByline } from "./registry-byline.js";
import {
  errorEnvelope,
  okEnvelope,
  type AccessStatus,
  type ProvenanceEnvelope
} from "@askrigor/contracts";
import { XMLParser, XMLValidator } from "fast-xml-parser";
import { z } from "zod";

import { decodeCursor, encodeCursor } from "./cursor.js";
import { fetchJson, fetchText } from "./http.js";
import { waitForNcbiRequestSlot, tryNcbiRequestSlot } from "./ncbi-pacing.js";
import { normalizeDoiIdentifier } from "./doi.js";

const ESEARCH_URL =
  "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi";
const ESUMMARY_URL =
  "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi";
const EFETCH_URL =
  "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi";
const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;
const PUBMED_ESEARCH_LIMIT = 10_000;
const ESEARCH_LIMITATION =
  "PubMed ESearch exposes only the first 10,000 results for a query; refine the query to retrieve additional records.";
const ESUMMARY_TIMEOUT_MS = 5_000;
const ESUMMARY_LIMITATION =
  "PubMed returned the IDs but not their titles; fetch_pubmed_record gives each record.";
const EFETCH_LIMITATION =
  "PubMed EFetch returns indexed citation metadata and abstracts when present; full-text availability was not evaluated.";

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(
  (value) => {
    const parsed = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
  }
);
const dateRangeSchema = z.object({
  start: dateSchema,
  end: dateSchema
}).strict().refine(({ start, end }) => start <= end);
const searchInputSchema = z.object({
  query: z.string().trim().min(1).max(5_000),
  dateRange: dateRangeSchema.optional(),
  pageSize: z.number().int().positive().max(MAX_PAGE_SIZE).optional(),
  cursor: z.string().min(1).max(4_096).optional(),
  // AskRigor#527: newest publication first (ESearch's pub_date). PubMed has no order by citations.
  sort: z.enum(["date"]).optional()
}).strict();
const cursorSchema = z.object({
  retstart: z.number().int().min(0).max(PUBMED_ESEARCH_LIMIT - 1)
}).strict();
const pmidSchema = z.string().regex(/^[1-9]\d{0,15}$/);
const configSchema = z.object({
  tool: z.string().trim().min(1).max(200),
  email: z.string().trim().min(1).max(320),
  apiKey: z.string().optional()
}).strict();
const esearchResponseSchema = z.object({
  esearchresult: z.object({
    count: z.string().regex(/^\d+$/),
    retmax: z.string().regex(/^\d+$/),
    retstart: z.string().regex(/^\d+$/),
    idlist: z.array(z.string().regex(/^[1-9]\d*$/)),
    // NLM's ESearch DTD defines optional lists of strings for FieldNotFound,
    // PhraseNotFound and QuotedPhraseNotFound (ErrorList and WarningList).
    // https://www.ncbi.nlm.nih.gov/ieb/ToolBox/CPP_DOC/doxyhtml/group__dataspec__esearch.html
    errorlist: z.object({
      fieldsnotfound: z.array(z.string()).optional(),
      phrasesnotfound: z.array(z.string()).optional()
    }).passthrough().optional(),
    warninglist: z.object({
      quotedphrasesnotfound: z.array(z.string()).optional()
    }).passthrough().optional(),
    ERROR: z.string().optional()
  }).passthrough(),
  ERROR: z.string().optional()
}).passthrough();
// A search page reads only a record's title, journal and publication date from
// its summary; every other field the summary carries passes through unread.
const esummaryResponseSchema = z.object({
  result: z.object({
    uids: z.array(z.string())
  }).passthrough()
}).passthrough();
const esummaryRecordSchema = z.object({
  title: z.string().optional(),
  fulljournalname: z.string().optional(),
  source: z.string().optional(),
  pubdate: z.string().optional()
}).passthrough();

export interface PubmedConfig {
  tool: string;
  email: string;
  apiKey?: string;
}

export interface PubmedDateRange {
  start: string;
  end: string;
}

export interface SearchPubmedInput {
  query: string;
  dateRange?: PubmedDateRange;
  pageSize?: number;
  cursor?: string;
  /** date: newest publication first (ESearch's pub_date); left out, ESearch's own order (newest added first). */
  sort?: "date";
}

export interface PubmedSearchRecord {
  pmid: string;
  // From the record's ESummary; each is left out when PubMed does not give it.
  title?: string;
  journal?: string;
  year?: string;
}

export interface PubmedRecordDate {
  type: string;
  value: string;
}

/** One section of a record's abstract: PubMed's label for it, when the abstract is structured, and its text. */
export interface PubmedAbstractSection {
  label?: string;
  text: string;
}

// A record's abstract by its sections, kept beside the record and never in it, so the tool's output stays as it is: a
// source line looks a quote up in each section's own text, as a label such as "RESULTS:" is no part of the paper's
// sentence (the recheck of #417, 5 November 2026).
const ABSTRACT_SECTIONS = new WeakMap<PubmedRecord, readonly PubmedAbstractSection[]>();

/** The sections of a record's abstract as PubMed gave them, for a record this module read. */
export const pubmedAbstractSections = (record: PubmedRecord): readonly PubmedAbstractSection[] | undefined =>
  ABSTRACT_SECTIONS.get(record);

const BYLINES = new WeakMap<PubmedRecord, RegistryByline>();
export const pubmedRegistryByline = (record: PubmedRecord): RegistryByline | undefined => BYLINES.get(record);

/** Literal citation relationships, not paper text or inferred reliability. */
export interface PubmedCorrectionLink {
  refType: string;
  pmid?: string;
  doi?: string;
  reference?: string;
}
export interface PubmedNoticeRecord {
  pmid: string;
  doi?: string;
  publicationTypes: readonly string[];
  links: readonly PubmedCorrectionLink[];
}
export type PubmedNoticeLookup =
  | { state: "checked"; record: PubmedNoticeRecord }
  | { state: "not_listed" | "not_checked" };
const NOTICE_FIELDS = new WeakMap<PubmedRecord, readonly PubmedCorrectionLink[]>();

/** Bounded memory of validated citations' public notice metadata, including no marks. */
export class PubmedNoticeIndex {
  private readonly records = new Map<string, {record: PubmedNoticeRecord; at: number}>();
  constructor(private readonly now = () => Date.now(), private readonly ttlMs = 10 * 60_000,
    private readonly maxEntries = 1_000) {}
  read(key: string): PubmedNoticeRecord | undefined {
    const pmid = /^pmid:([1-9]\d{0,15})$/u.exec(key)?.[1];
    const doi = pmid === undefined ? normalizeDoiIdentifier(key) : undefined;
    const now = this.now();
    const found: PubmedNoticeRecord[] = [];
    for (const [id, entry] of this.records) {
      if (now < entry.at || now - entry.at >= this.ttlMs) { this.records.delete(id); continue; }
      if (pmid === id || (doi !== undefined && entry.record.doi === doi)) found.push(entry.record);
    }
    return found.length === 1 ? structuredClone(found[0]!) : undefined;
  }
  remember(record: PubmedNoticeRecord): void {
    this.records.delete(record.pmid);
    this.records.set(record.pmid, {record: structuredClone(record), at: this.now()});
    for (const key of this.records.keys()) {
      if (this.records.size <= this.maxEntries) break;
      this.records.delete(key);
    }
  }
  clear(): void { this.records.clear(); }
}
export const pubmedNoticeIndex = new PubmedNoticeIndex();
export const pubmedNoticeMetadata = (record: PubmedRecord): PubmedNoticeRecord | undefined => {
  const links = NOTICE_FIELDS.get(record);
  if (record.pmid === undefined || links === undefined) return undefined;
  const doi = normalizeDoiIdentifier(record.doi);
  return {pmid: record.pmid, ...(doi === undefined ? {} : {doi}),
    publicationTypes: record.publication_types ?? [], links};
};

export interface PubmedRecord {
  pmid?: string;
  title?: string;
  abstract?: string;
  journal?: string;
  dates?: PubmedRecordDate[];
  authors?: string[];
  doi?: string;
  // PubMed Central identifier: the article has an open full text in PMC.
  pmcid?: string;
  publication_types?: string[];
}

export const searchPubmed = async (
  input: SearchPubmedInput,
  config: PubmedConfig
): Promise<ProvenanceEnvelope<PubmedSearchRecord[]>> => {
  const parsedInput = searchInputSchema.safeParse(input);
  if (!parsedInput.success) {
    throw new Error("Invalid PubMed search input");
  }
  const parsedConfig = parseConfig(config);
  const { query, dateRange, cursor, sort } = parsedInput.data;
  const requestedPageSize = parsedInput.data.pageSize ?? DEFAULT_PAGE_SIZE;
  const retstart = parseCursor(cursor);
  const pageSize = Math.min(requestedPageSize, PUBMED_ESEARCH_LIMIT - retstart);
  const queryEnvelope = {
    query,
    ...(dateRange === undefined ? {} : { date_range: dateRange })
  };
  const pagination = {
    ...(cursor === undefined ? {} : { cursor }),
    page_size: pageSize
  };

  try {
    const url = new URL(ESEARCH_URL);
    setCommonParams(url, parsedConfig);
    url.searchParams.set("db", "pubmed");
    url.searchParams.set("term", query);
    url.searchParams.set("retmode", "json");
    url.searchParams.set("retstart", String(retstart));
    url.searchParams.set("retmax", String(pageSize));
    if (sort === "date") url.searchParams.set("sort", "pub_date");
    if (dateRange !== undefined) {
      url.searchParams.set("datetype", "pdat");
      url.searchParams.set("mindate", dateRange.start.replaceAll("-", "/"));
      url.searchParams.set("maxdate", dateRange.end.replaceAll("-", "/"));
    }

    let response: unknown;
    try {
      // Every attempt, retries included, takes an NCBI request slot.
      response = await fetchJson(url.toString(), {
        beforeAttempt: () => takeRequestSlot(parsedConfig)
      });
    } catch (error) {
      if (error instanceof Error && error.message === "Invalid upstream JSON response") {
        throw new PubmedResponseError();
      }
      throw error;
    }
    const parsedResponse = esearchResponseSchema.safeParse(response);
    if (!parsedResponse.success) {
      throw new PubmedResponseError();
    }

    const result = parsedResponse.data.esearchresult;
    const totalCount = Number(result.count);
    const returnedRetmax = Number(result.retmax);
    const responseOffset = Number(result.retstart);
    if (
      !Number.isSafeInteger(totalCount) ||
      !Number.isSafeInteger(returnedRetmax) ||
      !Number.isSafeInteger(responseOffset)
    ) {
      throw new PubmedResponseError();
    }

    const retrievableCount = Math.min(totalCount, PUBMED_ESEARCH_LIMIT);
    const expectedReturned = Math.min(pageSize, retrievableCount - retstart);
    if (
      responseOffset !== retstart ||
      retstart > retrievableCount ||
      returnedRetmax !== expectedReturned ||
      result.idlist.length !== expectedReturned
    ) {
      throw new PubmedResponseError();
    }

    const data = await withSummaries(result.idlist, parsedConfig);
    const nextOffset = retstart + data.length;
    const pageEnded = nextOffset >= retrievableCount;
    const errors = [parsedResponse.data.ERROR, result.ERROR].filter((message): message is string =>
      message !== undefined && message.trim() !== "");
    const missingFields = result.errorlist?.fieldsnotfound ?? [];
    const queryFailed = errors.length > 0 || missingFields.length > 0;
    const queryLimitations = [
      ...errors.map((message) => `PubMed ERROR: ${message}`),
      ...missingFields.map((field) => `PubMed did not recognize the search field: ${field}`),
      ...(result.errorlist?.phrasesnotfound ?? []).map((phrase) => `PubMed did not find the phrase: ${phrase}`),
      ...(result.warninglist?.quotedphrasesnotfound ?? []).map((phrase) => `PubMed did not find the quoted phrase: ${phrase}`)
    ];
    // The receipt uses exhausted to prove a zero; a failed query cannot provide that proof.
    const exhausted = pageEnded && !queryFailed;
    const exceedsBoundary = totalCount > PUBMED_ESEARCH_LIMIT;
    // A PMID the summary did not title stays opaque, so the gap is reported.
    const untitled = data.some(({ title }) => title === undefined);

    return okEnvelope({
      provider: "pubmed",
      recordType: "pubmed_search_result",
      query: queryEnvelope,
      accessStatus: exceedsBoundary || queryFailed ? "partial" : "complete",
      limitations: [
        ...queryLimitations,
        ...(exceedsBoundary ? [ESEARCH_LIMITATION] : []),
        ...(untitled ? [ESUMMARY_LIMITATION] : [])
      ],
      rawMetadata: { total_count: totalCount },
      pagination: {
        ...pagination,
        ...(!pageEnded ? { next_cursor: encodeCursor({ retstart: nextOffset }) } : {}),
        exhausted
      },
      data
    });
  } catch (error) {
    return pubmedErrorEnvelope<PubmedSearchRecord[]>(error, {
      recordType: "pubmed_search_result",
      query: queryEnvelope,
      pagination: { ...pagination, exhausted: false },
      data: []
    });
  }
};

export const fetchPubmedRecord = async (
  pmid: string,
  config: PubmedConfig
): Promise<ProvenanceEnvelope<PubmedRecord>> => {
  if (!pmidSchema.safeParse(pmid).success) {
    throw new Error("Invalid PubMed PMID");
  }
  const parsedConfig = parseConfig(config);

  try {
    const url = new URL(EFETCH_URL);
    setCommonParams(url, parsedConfig);
    url.searchParams.set("db", "pubmed");
    url.searchParams.set("id", pmid);
    url.searchParams.set("retmode", "xml");

    const parsedRecord = parsePubmedRecord(await fetchText(url.toString(), {
      beforeAttempt: () => takeRequestSlot(parsedConfig)
    }));
    if (parsedRecord.kind === "not_found") {
      return errorEnvelope({
        provider: "pubmed",
        recordType: "pubmed_record",
        primaryIdentifier: pmid,
        sourceIdentity: {
          canonical_url: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`
        },
        pagination: { exhausted: true },
        returned: 0,
        accessStatus: "not_found",
        limitations: [EFETCH_LIMITATION],
        code: "pubmed_record_not_found",
        message: "PubMed record not found",
        httpStatus: 404,
        retryable: false,
        data: {}
      }) as ProvenanceEnvelope<PubmedRecord>;
    }
    const record = parsedRecord.record;
    if (record.pmid !== pmid) {
      return pubmedErrorEnvelope<PubmedRecord>(new PubmedRecordMismatchError(), {
        recordType: "pubmed_record",
        primaryIdentifier: pmid,
        sourceIdentity: {
          canonical_url: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`
        },
        pagination: { exhausted: false },
        limitations: [EFETCH_LIMITATION],
        data: {}
      });
    }

    const noticeMetadata = pubmedNoticeMetadata(record);
    if (noticeMetadata !== undefined) pubmedNoticeIndex.remember(noticeMetadata);
    return okEnvelope({
      provider: "pubmed",
      recordType: "pubmed_record",
      primaryIdentifier: pmid,
      sourceIdentity: {
        canonical_url: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`,
        ...(record.title === undefined ? {} : { title: record.title }),
        ...(record.authors === undefined
          ? {}
          : { authors_or_channel: record.authors })
      },
      pagination: { exhausted: true },
      returned: 1,
      accessStatus: "api_visible_complete",
      limitations: [EFETCH_LIMITATION],
      data: record
    });
  } catch (error) {
    return pubmedErrorEnvelope<PubmedRecord>(error, {
      recordType: "pubmed_record",
      primaryIdentifier: pmid,
      sourceIdentity: {
        canonical_url: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`
      },
      pagination: { exhausted: false },
      limitations: [EFETCH_LIMITATION],
      data: {}
    });
  }
};

/**
 * Supplementary notices only: exact identifiers, IDs-only ESearch and one EFetch.
 * ESearch skips a busy slot; EFetch may poll for a free slot within the same deadline.
 * Neither reserves a future slot. No request retries, ESummary or paper text stored.
 */
export async function lookupPubmedNoticeRecords(keys: readonly string[], config: PubmedConfig, timeoutMs: number,
  index = pubmedNoticeIndex, takeSlot = tryNcbiRequestSlot): Promise<ReadonlyMap<string, PubmedNoticeLookup>> {
  const output = new Map<string, PubmedNoticeLookup>();
  const requested = [...new Set(keys)].slice(0, 20);
  for (const key of requested) {
    const record = index.read(key);
    output.set(key, record === undefined ? {state: "not_checked"} : {state: "checked", record});
  }
  const pending = requested.filter(key => output.get(key)?.state === "not_checked");
  if (!pending.length || timeoutMs <= 0 || !configSchema.safeParse(config).success) return output;
  const deadline = performance.now() + timeoutMs;
  const hasKey = Boolean(config.apiKey);
  const requestOptions = (waitForSlot = false) => {
    const now = performance.now();
    const remaining = Math.floor(deadline - now);
    if (remaining <= 0) throw new Error("Supplementary lookup deadline");
    const slotDeadline = now + remaining;
    return {timeoutMs: remaining, maxRetries: 0 as const, beforeAttempt: async () => {
      while (performance.now() < slotDeadline) {
        if (takeSlot(hasKey)) return;
        if (!waitForSlot) break;
        const left = Math.floor(slotDeadline - performance.now());
        if (left <= 0) break;
        // Poll, don't acquire: an ordinary request's reserved slot remains its own.
        await new Promise<void>(resolve => setTimeout(resolve, Math.min(50, left)));
      }
      throw new Error("Supplementary PubMed slot unavailable");
    }};
  };
  const ids = new Set(pending.flatMap(key => /^pmid:([1-9]\d{0,15})$/u.exec(key)?.[1] ?? []));
  const dois = pending.filter(key => normalizeDoiIdentifier(key) === key && !/["\s]/u.test(key));
  let searchIds: string[] = [];
  if (dois.length) {
    try {
      const url = new URL(ESEARCH_URL);
      setCommonParams(url, config);
      url.searchParams.set("db", "pubmed");
      const terms = new Map(dois.map(doi => [`"${doi}"[doi]`, doi]));
      url.searchParams.set("term", [...terms.keys()].join(" OR "));
      url.searchParams.set("retmode", "json"); url.searchParams.set("retmax", "100"); url.searchParams.set("retstart", "0");
      const reply = esearchResponseSchema.parse(await fetchJson(url.toString(), requestOptions()));
      const v = reply.esearchresult;
      // PubMed explicitly names an unlisted DOI with the exact submitted quoted term.
      // Any other diagnostic, or an incomplete/malformed search, cannot prove absence.
      const absent = v.warninglist?.quotedphrasesnotfound ?? [];
      // The recorded zero-result response also carries this exact informational message.
      const messages = v.warninglist?.outputmessages;
      const emptyMessage = v.count === "0" && Array.isArray(messages) &&
        messages.length === 1 && messages[0] === "No items found.";
      const hasOtherDiagnostic = (list: Record<string, unknown> | undefined, ...except: string[]) =>
        Object.entries(list ?? {}).some(([key, value]) => !except.includes(key) && (!Array.isArray(value) || value.length > 0));
      if (reply.ERROR || v.ERROR || hasOtherDiagnostic(v.errorlist) ||
        hasOtherDiagnostic(v.warninglist, "quotedphrasesnotfound", ...(emptyMessage ? ["outputmessages"] : [])) ||
        absent.some(phrase => !terms.has(phrase)) ||
        Number(v.count) > 100 || Number(v.retstart) !== 0 || Number(v.retmax) !== Number(v.count) ||
        v.idlist.length !== Number(v.count) || new Set(v.idlist).size !== v.idlist.length) throw new PubmedResponseError();
      searchIds = v.idlist;
      if (performance.now() < deadline) {
        for (const doi of searchIds.length ? absent.map(phrase => terms.get(phrase)!) : dois) {
          output.set(doi, {state: "not_listed"});
        }
      }
      for (const id of searchIds) ids.add(id);
    } catch { /* Not checked. Direct PMIDs, if any, still have a chance. */ }
  }
  if (!ids.size || performance.now() >= deadline) return output;
  try {
    const url = new URL(EFETCH_URL);
    setCommonParams(url, config);
    url.searchParams.set("db", "pubmed"); url.searchParams.set("id", [...ids].join(",")); url.searchParams.set("retmode", "xml");
    const {articles, books} = parsePubmedRecordSet(await fetchText(url.toString(), requestOptions(true)));
    if (performance.now() >= deadline) return output;
    const byId = new Map<string, PubmedNoticeRecord>();
    const duplicate = new Set<string>();
    for (const record of [...articles.map(parseArticleRecord), ...books.map(parseBookRecord)]) {
      const meta = pubmedNoticeMetadata(record);
      if (meta === undefined || !ids.has(meta.pmid)) continue;
      if (byId.has(meta.pmid)) duplicate.add(meta.pmid);
      byId.set(meta.pmid, meta);
    }
    for (const id of duplicate) byId.delete(id);
    for (const key of pending) {
      if (output.get(key)?.state === "not_listed") continue;
      const pmid = /^pmid:([1-9]\d{0,15})$/u.exec(key)?.[1];
      const matching = pmid !== undefined ? [byId.get(pmid)].filter((v): v is PubmedNoticeRecord => v !== undefined)
        : searchIds.every(id => byId.has(id)) ? [...byId.values()].filter(v => searchIds.includes(v.pmid) && v.doi === key) : [];
      if (matching.length !== 1) continue;
      const record = matching[0]!;
      index.remember(record);
      output.set(key, {state: "checked", record});
    }
    if (ids.size === 1 && articles.length + books.length === 0) {
      for (const key of pending) if (key.startsWith("pmid:")) output.set(key, {state: "not_listed"});
    }
  } catch { /* Not checked. */ }
  return output;
}

const parseConfig = (config: PubmedConfig): PubmedConfig => {
  const parsed = configSchema.safeParse(config);
  if (!parsed.success) {
    throw new Error("Invalid PubMed configuration");
  }
  return parsed.data;
};

const parseCursor = (cursor: string | undefined): number => {
  if (cursor === undefined) {
    return 0;
  }

  try {
    const parsed = cursorSchema.safeParse(decodeCursor(cursor));
    if (!parsed.success) {
      throw new Error("Invalid cursor payload");
    }
    return parsed.data.retstart;
  } catch {
    throw new Error("Invalid PubMed cursor");
  }
};

const setCommonParams = (url: URL, config: PubmedConfig): void => {
  url.searchParams.set("tool", config.tool);
  url.searchParams.set("email", config.email);
  if (config.apiKey !== undefined && config.apiKey.length > 0) {
    url.searchParams.set("api_key", config.apiKey);
  }
};

// Every NCBI request the adapter sends waits for a slot through this one path.
const takeRequestSlot = (config: PubmedConfig): Promise<void> =>
  waitForNcbiRequestSlot(config.apiKey !== undefined && config.apiKey.length > 0);

// ESearch returns bare PMIDs, so one ESummary request names the page's records.
// It is best effort: a request that fails, times out or comes back in an
// unexpected shape leaves the PMIDs without titles and never fails the search.
const withSummaries = async (
  pmids: string[],
  config: PubmedConfig
): Promise<PubmedSearchRecord[]> => {
  if (pmids.length === 0) {
    return [];
  }

  let summaries: Record<string, unknown> = {};
  try {
    const url = new URL(ESUMMARY_URL);
    setCommonParams(url, config);
    url.searchParams.set("db", "pubmed");
    url.searchParams.set("id", pmids.join(","));
    url.searchParams.set("retmode", "json");

    const parsedResponse = esummaryResponseSchema.safeParse(
      // Titles are an aid, not the search: one short attempt, so a slow
      // summary cannot hold the search past the client's wait.
      await fetchJson(url.toString(), {
        timeoutMs: ESUMMARY_TIMEOUT_MS,
        maxRetries: 0,
        beforeAttempt: () => takeRequestSlot(config)
      })
    );
    if (parsedResponse.success) {
      summaries = parsedResponse.data.result;
    }
  } catch {
    // The PMIDs stand without titles; the caller reports the gap.
  }
  // The page keeps ESearch's order, whatever order the summary lists them in.
  return pmids.map((pmid) => searchRecord(pmid, summaries[pmid]));
};

const searchRecord = (pmid: string, summary: unknown): PubmedSearchRecord => {
  const parsedSummary = esummaryRecordSchema.safeParse(summary);
  if (!parsedSummary.success) {
    return { pmid };
  }
  const { fulljournalname, source, pubdate } = parsedSummary.data;
  const title = trimmed(parsedSummary.data.title);
  const journal = trimmed(fulljournalname) ?? trimmed(source);
  // The publication date leads with its four-digit year, as in "2025 Jan 30".
  const year = /^\d{4}(?!\d)/u.exec(pubdate?.trim() ?? "")?.[0];

  return {
    pmid,
    ...(title === undefined ? {} : { title }),
    ...(journal === undefined ? {} : { journal }),
    ...(year === undefined ? {} : { year })
  };
};

const trimmed = (value: string | undefined): string | undefined => {
  const text = value?.trim();
  return text === undefined || text.length === 0 ? undefined : text;
};

interface PubmedErrorContext<T> {
  recordType: string;
  primaryIdentifier?: string;
  query?: unknown;
  sourceIdentity?: {
    canonical_url?: string;
    title?: string;
    authors_or_channel?: string[];
  };
  pagination: {
    cursor?: string;
    page_size?: number;
    exhausted?: boolean;
  };
  limitations?: string[];
  data: T;
}

const pubmedErrorEnvelope = <T>(
  error: unknown,
  context: PubmedErrorContext<T>
): ProvenanceEnvelope<T> => {
  const status = httpStatus(error);
  let accessStatus: AccessStatus = "error";
  let code = "pubmed_request_failed";
  let message = "PubMed request failed";
  let retryable = false;

  if (error instanceof PubmedRecordMismatchError) {
    code = "pubmed_record_mismatch";
    message = "PubMed returned a different record";
  } else if (error instanceof PubmedResponseError) {
    code = "pubmed_response_invalid";
    message = "PubMed response was invalid";
  } else if (status === 429) {
    accessStatus = "rate_limited";
    code = "pubmed_rate_limited";
    message = "PubMed rate limit reached";
    retryable = true;
  } else if (status === 401 || status === 403) {
    accessStatus = "inaccessible";
    code = "pubmed_access_denied";
    message = "PubMed access denied";
  } else if (status !== undefined && status >= 500) {
    code = "pubmed_upstream_unavailable";
    message = "PubMed upstream service unavailable";
    retryable = true;
  }

  return errorEnvelope({
    provider: "pubmed",
    recordType: context.recordType,
    ...(context.primaryIdentifier === undefined
      ? {}
      : { primaryIdentifier: context.primaryIdentifier }),
    ...(context.query === undefined ? {} : { query: context.query }),
    ...(context.sourceIdentity === undefined
      ? {}
      : { sourceIdentity: context.sourceIdentity }),
    pagination: context.pagination,
    returned: 0,
    accessStatus,
    limitations: context.limitations ?? [],
    code,
    message,
    ...(status === undefined ? {} : { httpStatus: status }),
    retryable,
    data: context.data
  }) as ProvenanceEnvelope<T>;
};

const httpStatus = (error: unknown): number | undefined => {
  if (!(error instanceof Error)) {
    return undefined;
  }
  const match = /^Upstream request failed with status (\d{3})$/.exec(error.message);
  return match === null ? undefined : Number(match[1]);
};

type XmlNode = Record<string, unknown>;

class PubmedResponseError extends Error {}

class PubmedRecordMismatchError extends Error {}

interface ParsedPubmedRecord {
  kind: "record";
  record: PubmedRecord;
}

interface PubmedRecordNotFound {
  kind: "not_found";
}

interface XmlElement {
  children: XmlNode[];
  attributes: XmlNode;
}

const parsePubmedRecordSet = (xml: string): { articles: XmlElement[]; books: XmlElement[] } => {
  if (XMLValidator.validate(xml) !== true) {
    throw new PubmedResponseError();
  }
  const parsed = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@",
    textNodeName: "#text",
    parseTagValue: false,
    trimValues: false,
    processEntities: false,
    preserveOrder: true
  }).parse(xml) as unknown;
  const document = {
    children: asArray(parsed).flatMap((node) => {
      const value = object(node);
      return value === undefined ? [] : [value];
    }),
    attributes: {}
  };
  const recordSet = elementAt(document, "PubmedArticleSet");
  if (recordSet === undefined) {
    throw new PubmedResponseError();
  }
  const articles = elementsAt(recordSet, "PubmedArticle");
  const bookArticles = elementsAt(recordSet, "PubmedBookArticle");
  const entryCount = elementCount(recordSet);
  if (entryCount !== articles.length + bookArticles.length) throw new PubmedResponseError();
  return {articles, books: bookArticles};
};
const parsePubmedRecord = (xml: string): ParsedPubmedRecord | PubmedRecordNotFound => {
  const {articles, books} = parsePubmedRecordSet(xml);
  const count = articles.length + books.length;
  if (count === 0) return {kind: "not_found"};
  if (count !== 1) throw new PubmedResponseError();
  return articles.length === 1
    ? {kind: "record", record: parseArticleRecord(articles[0]!)}
    : {kind: "record", record: parseBookRecord(books[0]!)};
};

/** Citation-level marks only, never the article's reference list. */
function withNoticeFields(record: PubmedRecord, citation: XmlElement): PubmedRecord {
  const links = elementsAt(elementAt(citation, "CommentsCorrectionsList"), "CommentsCorrections").flatMap(link => {
    const refType = attributeAt(link, "@RefType");
    if (refType === undefined) return [];
    const linked = textAt(elementAt(link, "PMID"));
    const pmid = linked !== undefined && pmidSchema.safeParse(linked).success ? linked : undefined;
    const reference = textAt(elementAt(link, "RefSource"));
    // RefSource is a bibliographic citation; take only an explicitly labeled DOI.
    const label = reference?.match(/(?:^|\s)doi:\s*(10\.\d{4,9}\/[^\s]+)(?:\s|$)/iu)?.[1];
    const doi = normalizeDoiIdentifier(label?.replace(/\.$/u, ""));
    return [{refType, ...(pmid === undefined ? {} : {pmid}), ...(doi === undefined ? {} : {doi}),
      ...(reference === undefined ? {} : {reference: [...reference].slice(0, 512).join("")})}];
  });
  NOTICE_FIELDS.set(record, links);
  return record;
}


const parseArticleRecord = (article: XmlElement): PubmedRecord => {
  const citation = elementAt(article, "MedlineCitation");
  const articleData = citation === undefined ? undefined : elementAt(citation, "Article");
  if (citation === undefined || articleData === undefined) {
    throw new PubmedResponseError();
  }
  const pubmedData = elementAt(article, "PubmedData");

  const pmid = textAt(elementAt(citation, "PMID"));
  const title = textAt(elementAt(articleData, "ArticleTitle"));
  const journal = textAt(elementAt(elementAt(articleData, "Journal"), "Title"));
  const sections = parseAbstractSections(elementAt(articleData, "Abstract"));
  const abstract = joinedAbstract(sections);
  const authors = parseAuthors(elementAt(articleData, "AuthorList"));
  const publicationTypes = valuesAt(
    elementAt(articleData, "PublicationTypeList"),
    "PublicationType"
  );
  const doi = parseDoi([
    ...articleIdsAt(pubmedData),
    ...elementsAt(articleData, "ELocationID")
  ]);
  const pmcid = parsePmcid(articleIdsAt(pubmedData));
  const dates = parseArticleDates(citation, articleData, pubmedData);

  return withNoticeFields(withRegistryByline(withAbstractSections(recordFromFields({
    pmid,
    title,
    abstract,
    journal,
    dates,
    authors,
    doi,
    pmcid,
    publicationTypes
  }), sections), elementAt(articleData, "AuthorList"), dates), citation);
};

const parseBookRecord = (bookArticle: XmlElement): PubmedRecord => {
  const document = elementAt(bookArticle, "BookDocument");
  if (document === undefined) {
    throw new PubmedResponseError();
  }
  const book = elementAt(document, "Book");
  if (book === undefined) {
    throw new PubmedResponseError();
  }
  const pubmedData = elementAt(bookArticle, "PubmedBookData");
  const pmid = textAt(elementAt(document, "PMID"));
  const title = textAt(elementAt(document, "ArticleTitle"));
  const sections = parseAbstractSections(elementAt(document, "Abstract"));
  const abstract = joinedAbstract(sections);
  const authors = parseAuthors(elementAt(document, "AuthorList"));
  const publicationTypes = valuesAt(document, "PublicationType");
  const doi = parseDoi([
    ...articleIdsAt(document),
    ...articleIdsAt(pubmedData),
    ...elementsAt(book, "ELocationID")
  ]);
  const pmcid = parsePmcid([...articleIdsAt(document), ...articleIdsAt(pubmedData)]);
  const dates = parseBookDates(document, book, pubmedData);

  return withNoticeFields(withRegistryByline(withAbstractSections(recordFromFields({
    pmid,
    title,
    abstract,
    dates,
    authors,
    doi,
    pmcid,
    publicationTypes
  }), sections), elementAt(document, "AuthorList"), dates), document);
};

interface RecordFields {
  pmid?: string;
  title?: string;
  abstract?: string;
  journal?: string;
  dates: PubmedRecordDate[];
  authors: string[];
  doi?: string;
  pmcid?: string;
  publicationTypes: string[];
}

const recordFromFields = ({
  pmid,
  title,
  abstract,
  journal,
  dates,
  authors,
  doi,
  pmcid,
  publicationTypes
}: RecordFields): PubmedRecord => ({
  ...(pmid === undefined ? {} : { pmid }),
  ...(title === undefined ? {} : { title }),
  ...(abstract === undefined ? {} : { abstract }),
  ...(journal === undefined ? {} : { journal }),
  ...(dates.length === 0 ? {} : { dates }),
  ...(authors.length === 0 ? {} : { authors }),
  ...(doi === undefined ? {} : { doi }),
  ...(pmcid === undefined ? {} : { pmcid }),
  ...(publicationTypes.length === 0 ? {} : { publication_types: publicationTypes })
});

const parseAbstractSections = (abstract: XmlElement | undefined): PubmedAbstractSection[] =>
  elementsAt(abstract, "AbstractText").flatMap((section) => {
    const text = textAt(section);
    if (text === undefined) {
      return [];
    }
    const label = attributeAt(section, "@Label");
    return [label === undefined ? { text } : { label, text }];
  });

/** The abstract as the record gives it: each section on its own line, after its label. */
const joinedAbstract = (sections: readonly PubmedAbstractSection[]): string | undefined =>
  sections.length === 0 ? undefined : sections
    .map(({ label, text }) => label === undefined ? text : `${label}: ${text}`).join("\n");

const withAbstractSections = (record: PubmedRecord, sections: readonly PubmedAbstractSection[]): PubmedRecord => {
  if (sections.length > 0) ABSTRACT_SECTIONS.set(record, sections);
  return record;
};

function withRegistryByline(record: PubmedRecord, list: XmlElement | undefined, dates: PubmedRecordDate[]): PubmedRecord {
  const authors = elementsAt(list, "Author");
  const first = authors[0];
  const group = textAt(elementAt(first, "CollectiveName")) !== undefined;
  const family = group ? undefined : textAt(elementAt(first, "LastName"));
  // An incomplete list of one cannot establish that this is the sole author.
  const more = authors.length > 1 ? true : list !== undefined && attributeAt(list, "@CompleteYN") === "N" ? undefined : false;
  // Prefer the journal/book publication date, then an actual electronic/print publication date,
  // not dates of indexing or revision. Do not choose a year from an ambiguous multi-year date.
  let year: string | undefined;
  for (const type of ["publication", "electronic", "epublish", "ppublish"]) {
    const matching = dates.filter((date) => date.type === type);
    if (matching.length === 0) continue;
    const years = matching.map(({ value }) => [...new Set(value.match(/\b\d{4}\b/gu) ?? [])]);
    const distinct = new Set(years.flat());
    if (distinct.size === 1 && years.every((values) => values.length === 1)) year = [...distinct][0];
    break;
  }
  BYLINES.set(record, { ...(group ? { group: true as const } : family === undefined ? {} : { family }),
    ...((family !== undefined || group) && more !== undefined ? { more } : {}),
    ...(year === undefined ? {} : { year }) });
  return record;
}

const parseAuthors = (authorList: XmlElement | undefined): string[] =>
  elementsAt(authorList, "Author").flatMap((author) => {
    const collectiveName = textAt(elementAt(author, "CollectiveName"));
    if (collectiveName !== undefined) {
      return [collectiveName];
    }
    const foreName = textAt(elementAt(author, "ForeName"));
    const lastName = textAt(elementAt(author, "LastName"));
    const name = [foreName, lastName].filter((part) => part !== undefined).join(" ");
    return name.length === 0 ? [] : [name];
  });

const articleIdsAt = (parent: XmlElement | undefined): XmlElement[] =>
  elementsAt(elementAt(parent, "ArticleIdList"), "ArticleId");

const parseDoi = (values: XmlElement[]): string | undefined => {
  for (const value of values) {
    if (
      attributeAt(value, "@IdType") === "doi" ||
      attributeAt(value, "@EIdType") === "doi"
    ) {
      return textAt(value);
    }
  }
  return undefined;
};

const parsePmcid = (values: XmlElement[]): string | undefined => {
  for (const value of values) {
    if (attributeAt(value, "@IdType") === "pmc") {
      const text = textAt(value)?.trim().toUpperCase();
      if (text !== undefined && /^PMC[1-9]\d{0,15}$/u.test(text)) return text;
    }
  }
  return undefined;
};

const parseArticleDates = (
  citation: XmlElement,
  article: XmlElement,
  pubmedData: XmlElement | undefined
): PubmedRecordDate[] => {
  const dates: PubmedRecordDate[] = [];
  addDate(dates, "completed", elementAt(citation, "DateCompleted"));
  addDate(dates, "revised", elementAt(citation, "DateRevised"));
  addDate(
    dates,
    "publication",
    elementAt(elementAt(elementAt(article, "Journal"), "JournalIssue"), "PubDate")
  );

  for (const value of elementsAt(article, "ArticleDate")) {
    const dateType = attributeAt(value, "@DateType");
    if (dateType !== undefined) {
      addDate(dates, dateType.toLowerCase(), value);
    }
  }
  addHistoryDates(dates, pubmedData);
  return dates;
};

const parseBookDates = (
  document: XmlElement,
  book: XmlElement | undefined,
  pubmedData: XmlElement | undefined
): PubmedRecordDate[] => {
  const dates: PubmedRecordDate[] = [];
  addDate(dates, "revised", elementAt(document, "DateRevised"));
  addDate(dates, "publication", elementAt(book, "PubDate"));
  addHistoryDates(dates, pubmedData);
  return dates;
};

const addHistoryDates = (
  dates: PubmedRecordDate[],
  pubmedData: XmlElement | undefined
): void => {
  for (const value of elementsAt(elementAt(pubmedData, "History"), "PubMedPubDate")) {
    const status = attributeAt(value, "@PubStatus");
    if (status !== undefined) {
      addDate(dates, status, value);
    }
  }
};

const addDate = (
  dates: PubmedRecordDate[],
  type: string,
  value: XmlElement | undefined
): void => {
  const medlineDate = textAt(elementAt(value, "MedlineDate"));
  if (medlineDate !== undefined) {
    dates.push({ type, value: medlineDate });
    return;
  }
  const year = textAt(elementAt(value, "Year"));
  if (year === undefined) {
    return;
  }
  const season = textAt(elementAt(value, "Season"));
  const month = textAt(elementAt(value, "Month"));
  const day = textAt(elementAt(value, "Day"));
  const hour = textAt(elementAt(value, "Hour"));
  const minute = textAt(elementAt(value, "Minute"));
  let normalized = year;
  if (season !== undefined) {
    normalized += `-${season}`;
  } else if (month !== undefined) {
    normalized += `-${month.padStart(2, "0")}`;
  }
  if (day !== undefined) {
    normalized += `-${day.padStart(2, "0")}`;
  }
  if (hour !== undefined) {
    normalized += `T${hour.padStart(2, "0")}:${(minute ?? "00").padStart(2, "0")}`;
  }
  dates.push({ type, value: normalized });
};

const valuesAt = (parent: XmlElement | undefined, name: string): string[] =>
  elementsAt(parent, name).flatMap((item) => {
    const text = textAt(item);
    return text === undefined ? [] : [text];
  });

const elementAt = (
  parent: XmlElement | undefined,
  name: string
): XmlElement | undefined => elementsAt(parent, name)[0];

const elementsAt = (
  parent: XmlElement | undefined,
  name: string
): XmlElement[] => {
  if (parent === undefined) {
    return [];
  }
  return parent.children.flatMap((node) => {
    const values = object(node)?.[name];
    if (!Array.isArray(values)) {
      return [];
    }
    return [{
      children: values.flatMap((value) => {
        const child = object(value);
        return child === undefined ? [] : [child];
      }),
      attributes: object(object(node)?.[":@"]) ?? {}
    }];
  });
};

const elementCount = (element: XmlElement): number =>
  element.children.reduce((count, node) => {
    const keys = Object.keys(node).filter((key) => key !== "#text" && key !== ":@");
    return count + keys.length;
  }, 0);

const attributeAt = (element: XmlElement, name: string): string | undefined => {
  const value = element.attributes[name];
  return typeof value === "string" && value.length > 0 ? value : undefined;
};

const object = (value: unknown): XmlNode | undefined =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as XmlNode
    : undefined;

const asArray = (value: unknown): unknown[] =>
  value === undefined ? [] : Array.isArray(value) ? value : [value];

const textAt = (element: XmlElement | undefined): string | undefined => {
  if (element === undefined) {
    return undefined;
  }
  const text = textContent(element.children).replace(/\s+/g, " ").trim();
  return text.length === 0 ? undefined : text;
};

const textContent = (nodes: XmlNode[]): string =>
  nodes.map((node) => Object.entries(node).map(([name, value]) => {
    if (name === "#text") {
      return typeof value === "string" ? value : "";
    }
    if (name === ":@" || !Array.isArray(value)) {
      return "";
    }
    return textContent(value.flatMap((child) => {
      const childNode = object(child);
      return childNode === undefined ? [] : [childNode];
    }));
  }).join("")).join("");
