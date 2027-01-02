import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import type { ProvenanceEnvelope, PublicationIntegrityEvent } from "@askrigor/contracts";
import {
  checkCrossrefPublicationIntegrity, checkCrossrefPublicationIntegrityBatch, normalizeDoiIdentifier, replaceAngleMarkup,
  type CrossrefConfig, type CrossrefPublicationIntegrityData, type RetractionStatusData,
  lookupPubmedNoticeRecords, pubmedNoticeIndex, type PubmedNoticeRecord, type PubmedNoticeLookup,
} from "@askrigor/sources";
import { createHash } from "node:crypto";
import MarkdownIt from "markdown-it";
import { AtlasSourceCheckCache, processCache } from "./findings/source-checks.js";
import { MCP_RESULT_MAX_BYTES, RESEARCH_ACTION_RESPONSE_MAX_BYTES, crossrefConfigFromEnv, ncbiConfigFromEnv } from "./config.js";
import { CLAUDE_CODE_DEFAULT_RESULT_CHARACTERS } from "./result-size-limits.js";
import { clientResultBytes, resultForClient } from "./tool-result.js";

type Record = ProvenanceEnvelope<CrossrefPublicationIntegrityData>;
const LIMIT_MS = 2_000;
const LIMIT_ROWS = 20;
const COPY_BYTES = 2_048;
const OPEN_INSTRUCTION = "Before you rely on the paper, open the notice and the authors’ reply if there is one, and say what they change for this question. A notice alone does not show that the paper is wrong or right.";
const FINAL_INSTRUCTION = "Open the notice, and the authors’ reply if there is one, before you send the answer. If it changes what you say, change the answer and check it again. Otherwise name the notice in one short sentence beside that paper. Adding that sentence or fixing a bibliographic typo alone does not require another check.";
const REPEAT_FINAL_INSTRUCTION = "Name the notice in one short sentence beside that paper. If it changes what you say, correct that in the answer and say this correction wasn't checked.";
const PANEL_FINAL_INSTRUCTION = "If the checked answer doesn't yet name this notice beside that paper, open the notice, and the authors’ reply if there is one, put one short sentence about it in the draft, with any change it makes to what you say, and check it again. If it already does, no further check is needed for it.";
const PANEL_FINAL_INSTRUCTION_PLURAL = "For each of these notices, if the checked answer doesn't yet name it beside that paper, open the notice, and the authors’ reply if there is one, put one short sentence about it in the draft, with any change it makes to what you say, and check it again. If it already does, no further check is needed for it.";
const UNCONFIRMED_INSTRUCTION = "Check that the linked record is the notice for this paper first.";

const doiList = (ids: readonly unknown[]): string[] =>
  [...new Set(ids.map(normalizeDoiIdentifier).filter((id): id is string => id !== undefined))];

const markdown = new MarkdownIt();
const plainTitle = (value: string) => replaceAngleMarkup(markdown.utils.unescapeAll(value), "", true)
  .replace(/[\p{Cc}\p{Cf}]/gu," ").replace(/\s+/gu," ").trim();
/** Exact comparison of letters and digits: remove markup, decode HTML escapes, ignore punctuation/case/space. */
export function normalizedNoticeTitle(value: string | undefined): string {
  return value === undefined ? "" : plainTitle(value).normalize("NFKC").toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "");
}

/** A publisher may have prefixed the original title after publication. Allow only
 * up to three initial words to differ, and only with at least five words left. */
export function noticeTitlesMatch(original: string | undefined, linked: string | undefined): boolean {
  const wanted = normalizedNoticeTitle(original);
  const offered = normalizedNoticeTitle(linked);
  if (wanted.length === 0 || offered.length === 0) return false;
  if (offered.includes(wanted)) return true;
  const words = plainTitle(original!).normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}\p{M}]+/gu) ?? [];
  for (let n = 1; n <= 3 && words.length - n >= 5; n++) {
    if (offered.includes(normalizedNoticeTitle(words.slice(n).join(" ")))) return true;
  }
  return false;
}

const KINDS = { retraction: "retraction", withdrawal: "withdrawal", expression_of_concern: "expression of concern",
  correction: "correction" } as const;
function kind(event: PublicationIntegrityEvent): string | undefined {
  if (event.event_kind in KINDS) return KINDS[event.event_kind as keyof typeof KINDS];
  // The existing event vocabulary calls other update types "other"; only an explicit replacement marker counts.
  if (event.assertions.some(a => /^(?:replacement|replaced|replaces|is-replaced-by|is-replacement-of|republication)$/iu.test(a.raw_type) ||
    /^(?:replacement|replaced|replaces|is-replaced-by|is-replacement-of|republication)$/iu.test(a.raw_relation_type))) return "replacement";
  return undefined;
}
function inbound(record: Record): PublicationIntegrityEvent[] {
  return record.data.events.filter(event => event.original_doi === record.data.doi &&
    kind(event) !== undefined &&
    (event.notice_doi === record.data.doi || event.assertions.some(a => a.relation_direction === "inbound")));
}
export interface PublicationNotice {
  key: string;
  paper: string;
  notice: string | null;
  kinds: string[];
  dates: string[];
  confirmed: boolean;
  title?: string;
  sources?: string[];
  noticePmid?: string;
  reference?: string;
  versionNote?: string;
  aliases?: string[];
}

function rowsFor(record: Record, resolve: (doi: string) => Record | undefined): PublicationNotice[] {
  const paper = record.data.doi;
  if (paper === null) return [];
  const groups = new Map<string | null, PublicationIntegrityEvent[]>();
  for (const event of inbound(record)) {
    const items = groups.get(event.notice_doi) ?? [];
    items.push(event); groups.set(event.notice_doi, items);
  }
  return [...groups].map(([doi, events]) => {
    const self = doi === paper;
    const notice = doi === null || self ? undefined : resolve(doi);
    const title = notice?.source_identity.title;
    // A matching relationship by itself is insufficient (Crossref can assert a reciprocal wrong link).
    const namesPaper = notice?.data.events.some(e => e.original_doi === paper && e.notice_doi === doi &&
      e.assertions.some(a => a.relation_direction === "outbound")) === true;
    const confirmed = self || (namesPaper && noticeTitlesMatch(record.source_identity.title, title));
    return {key: createHash("sha256").update(JSON.stringify([paper, doi])).digest("hex"),
      paper, notice: doi, kinds: [...new Set(events.map(e => kind(e)!))],
      dates: [...new Set(events.map(e => e.event_date).filter((date): date is string => date !== null))],
      confirmed, ...(title === undefined || confirmed ? {} : {title: [...plainTitle(title).replace(/["“”„‟«»＂]/gu, "'")].slice(0,160).join("")})
    };
  });
}

/** A PMID is accepted only in its explicit namespace. */
export function publicationNoticeKeys(doi: unknown, pmid?: unknown): string[] {
  const normalized = normalizeDoiIdentifier(doi);
  const id = typeof pmid === "string" && /^[1-9]\d{0,15}$/u.test(pmid) ? "pmid:" + pmid : undefined;
  // An exact PMID is cheaper than rediscovering it through a DOI.
  return [...(id === undefined ? [] : [id]), ...(normalized === undefined ? [] : [normalized])];
}
function allKeys(ids: readonly unknown[]): string[] {
  return [...new Set(ids.flatMap(id => typeof id === "string" && /^pmid:[1-9]\d{0,15}$/u.test(id)
    ? [id] : publicationNoticeKeys(id)))];
}
const NOTICE_TYPES = new Map([
  ["RetractionIn", "retraction"], ["ExpressionOfConcernIn", "expression of concern"],
  ["ErratumIn", "correction"], ["PartialRetractionIn", "partial retraction"]
]);
const WITHDRAWN = "PubMed marks this as the republished record after withdrawal of the original. The publisher's current version is the replacement; free copies can still be the old text. Check that the copy you read is the corrected version, and say what the notice changed for this question.";
const CORRECTED = "PubMed marks this as a corrected republished record. Check that the copy you read is the corrected version, not an older copy, and say what changed.";
const EARLIER = "This is the earlier withdrawn version; open the corrected replacement and say what changed.";
const UNCERTAIN_VERSION = "PubMed links a retraction and republication relationship. This record may be the notice rather than the earlier paper; identify the notice and the corrected version, and check which copy you read. Free copies can still be the old text.";
const UNCERTAIN_CORRECTION = "PubMed links a correction and republication relationship. Identify the earlier and corrected versions and check which copy you read.";
const rowKey = (paper: string, notice: string | null): string => createHash("sha256").update(JSON.stringify([paper, notice])).digest("hex");

export function pubmedRowsFor(record: PubmedNoticeRecord, resolve: (key: string) => PubmedNoticeRecord | undefined = () => undefined): PublicationNotice[] {
  const paper = record.doi ?? "pmid:" + record.pmid;
  const ownRetraction = record.publicationTypes.includes("Retracted Publication");
  const isNotice = record.publicationTypes.some(type => ["Retraction Notice", "Retraction of Publication",
    "Published Erratum", "Expression of Concern"].includes(type));
  const rows: PublicationNotice[] = [];
  for (const [position, link] of record.links.entries()) {
    let label = NOTICE_TYPES.get(link.refType), versionNote: string | undefined;
    // The "From" relation exists on the republished record, including same-DOI
    // republishing linked to a notice. "In" can be the reciprocal on the notice itself.
    if (!isNotice && link.refType === "RetractedandRepublishedFrom") {
      label = "withdrawal and replacement"; versionNote = WITHDRAWN;
    } else if (!isNotice && link.refType === "RetractedandRepublishedIn") {
      label = ownRetraction ? "withdrawal and replacement" : "retraction and republication relationship";
      versionNote = ownRetraction ? EARLIER : UNCERTAIN_VERSION;
    } else if (!isNotice && link.refType === "CorrectedandRepublishedFrom") {
      label = "correction"; versionNote = CORRECTED;
    } else if (!isNotice && link.refType === "CorrectedandRepublishedIn") {
      label = "correction"; versionNote = UNCERTAIN_CORRECTION;
    }
    // RetractionOf, ErratumFor, ExpressionOfConcernFor, UpdateIn/Of,
    // ordinary republication, comments and citations are not marks against this record.
    if (label === undefined) continue;
    const linked = link.pmid === undefined ? undefined : resolve("pmid:" + link.pmid);
    const disagree = link.doi !== undefined && linked?.doi !== undefined && link.doi !== linked.doi;
    const doi = disagree ? undefined : link.doi ?? linked?.doi;
    const fallback = link.pmid === undefined ? "unidentified:" + position + ":" + (link.reference ?? "") : "pmid:" + link.pmid;
    const key = rowKey(paper, doi ?? fallback);
    // Keep the PMID alias when a later registry record supplies its DOI.
    const aliases = link.pmid === undefined ? [] : [rowKey(paper, "pmid:" + link.pmid)];
    rows.push({key, paper, notice: doi ?? null, kinds: [label], dates: [], confirmed: !disagree,
      sources: ["PubMed"], ...(link.pmid === undefined ? {} : {noticePmid: link.pmid}),
      ...(link.reference === undefined ? {} : {reference: link.reference}),
      ...(versionNote === undefined ? {} : {versionNote}), aliases});
  }
  if (ownRetraction && !rows.some(row => row.kinds.some(k => k === "retraction" || k === "withdrawal and replacement"))) {
    rows.push({key: rowKey(paper, paper), paper, notice: paper, kinds: ["retraction"], dates: [],
      confirmed: true, sources: ["PubMed"]});
  }
  return mergeNoticeRows(rows);
}

/** Only exact shared linked identifiers justify combining rows. No null-key or title join. */
export function mergeNoticeRows(rows: readonly PublicationNotice[]): PublicationNotice[] {
  const merged: PublicationNotice[] = [];
  for (const row of rows) {
    let current = row;
    // A later row may bind two previously unconnected exact aliases.
    for (let i = 0; i < merged.length;) {
      const previous = merged[i]!;
      const aliases = new Set([current.key, ...(current.aliases ?? [])]);
      if (previous.paper !== current.paper ||
        ![previous.key, ...(previous.aliases ?? [])].some(key => aliases.has(key))) { i++; continue; }
      const sources = [...new Set([...(previous.sources ?? ["Crossref"]), ...(current.sources ?? ["Crossref"])])];
      current = {...previous, notice: previous.notice ?? current.notice,
        kinds: [...new Set([...previous.kinds, ...current.kinds])], dates: [...new Set([...previous.dates, ...current.dates])],
        // PubMed establishes its own registry mark, not confirmation of a Crossref link.
        confirmed: previous.confirmed && current.confirmed, sources,
        aliases: [...new Set([previous.key, ...(previous.aliases ?? []), current.key, ...(current.aliases ?? [])])],
        ...(previous.noticePmid === undefined && current.noticePmid !== undefined ? {noticePmid: current.noticePmid} : {}),
        ...(previous.reference === undefined && current.reference !== undefined ? {reference: current.reference} : {}),
        ...(previous.versionNote === undefined && current.versionNote !== undefined ? {versionNote: current.versionNote} : {})};
      merged.splice(i, 1);
      i = 0;
    }
    merged.push(current);
  }
  return merged;
}
export interface PubmedNoticeProvider {
  record(key: string): PubmedNoticeRecord | undefined;
  lookup(keys: readonly string[], timeoutMs: number): Promise<ReadonlyMap<string, PubmedNoticeLookup>>;
}

export interface PublicationNoticeProvider {
  one(doi: string, timeoutMs: number): Promise<Record>;
  batch(dois: readonly string[], timeoutMs: number): Promise<ReadonlyMap<string, Record>>;
}

/** The deadline both bounds the caller and fences results from a non-cooperating dependency.
 * The normal upstream fetch has its own abort signal with the remaining time and zero retries. */
async function within<T>(deadline: number, work: (remaining: number) => Promise<T>): Promise<T | undefined> {
  const remaining = Math.floor(deadline - performance.now());
  if (remaining <= 0) return undefined;
  let cancelTimer: (() => void) | undefined;
  try {
    return await Promise.race([
      Promise.resolve().then(() => work(remaining)).catch(() => undefined),
      new Promise<undefined>(resolve => {
        const timer = setTimeout(resolve, remaining);
        cancelTimer = () => clearTimeout(timer);
      })
    ]).then(value => performance.now() >= deadline ? undefined : value);
  } finally { cancelTimer?.(); }
}

export class PublicationNotices {
  constructor(
    private readonly provider: PublicationNoticeProvider | undefined,
    private readonly cache: AtlasSourceCheckCache = processCache,
    private readonly deadlineMs = LIMIT_MS,
    private readonly pubmed?: PubmedNoticeProvider
  ) {}

  private get(doi: string) { return this.cache.getPublication(doi, Date.now()); }
  rows(ids: readonly unknown[], pubmedIds: readonly unknown[] = ids): PublicationNotice[] {
    const keys = allKeys(ids);
    const pubmed = new Map<string, PubmedNoticeRecord>();
    for (const key of allKeys(pubmedIds)) {
      const record = this.pubmed?.record(key);
      if (record !== undefined) pubmed.set(record.pmid, record);
    }
    const crossref = doiList([...keys, ...[...pubmed.values()].map(record => record.doi)]).flatMap(doi => {
      const record = this.get(doi);
      return record === undefined ? [] : rowsFor(record, id => this.get(id));
    });
    return mergeNoticeRows([...crossref, ...[...pubmed.values()].flatMap(record =>
      pubmedRowsFor(record, key => this.pubmed?.record(key)))]);
  }

  /** True only where this optional registry is configured. A read record is still usable without a new call. */
  get pubmedEnabled(): boolean { return this.pubmed !== undefined; }
  hasPubmedRecord(ids: readonly unknown[]): boolean {
    const keys = allKeys(ids);
    const pmids = keys.filter(key => key.startsWith("pmid:"));
    return (pmids.length ? pmids : keys).some(key => this.pubmed?.record(key) !== undefined);
  }

  async checkPubmed(ids: readonly unknown[]): Promise<ReadonlyMap<string, PubmedNoticeLookup>> {
    const keys = allKeys(ids);
    const source = this.pubmed;
    const outcomes = new Map<string, PubmedNoticeLookup>();
    for (const key of keys) {
      const record = source?.record(key);
      outcomes.set(key, record === undefined ? {state: "not_checked"} : {state: "checked", record});
    }
    // A known PMID takes priority over a DOI bound to that very record. At an
    // acquisition the caller uses the admitted PMID alone when available.
    const pending = keys.filter(key => outcomes.get(key)?.state === "not_checked").slice(0, LIMIT_ROWS);
    if (!source || !pending.length) return outcomes;
    const looked = await within(performance.now() + this.deadlineMs, remaining => source.lookup(pending, remaining));
    for (const [key, value] of looked ?? []) if (outcomes.has(key)) outcomes.set(key, value);
    return outcomes;
  }
  private missingNoticeIds(ids: readonly string[]): string[] {
    return doiList(this.rows(ids).filter(row => !row.confirmed).map(row => row.notice))
      .filter(doi => !doi.includes(",") && this.get(doi) === undefined);
  }
  private async batch(ids: string[], deadline: number): Promise<void> {
    const provider = this.provider;
    if (ids.length === 0 || provider === undefined) return;
    const result = await within(deadline, remaining => provider.batch(ids, remaining));
    if (result === undefined) return;
    for (const [id, record] of result) if (ids.includes(id)) this.cache.setPublication(id, record, Date.now());
  }
  /** Start only on acquisition; continue consumes the same settled records, without a request. */
  async opening(id: unknown): Promise<void> {
    const [doi] = doiList([id]);
    const provider = this.provider;
    if (doi === undefined || provider === undefined) return;
    const deadline = performance.now() + this.deadlineMs;
    if (this.get(doi) === undefined) {
      const record = await within(deadline, remaining => provider.one(doi, remaining));
      if (record === undefined || record.error !== undefined || record.data.doi !== doi) return;
      this.cache.setPublication(doi, record, Date.now());
    }
    await this.batch(this.missingNoticeIds([doi]).slice(0, LIMIT_ROWS), deadline);
  }
  /** The single final batch gives unchecked papers priority over previously named notice DOIs. */
  async final(ids: readonly unknown[], includePubmed = true): Promise<PublicationNotice[]> {
    const dois = doiList(ids);
    const deadline = performance.now() + this.deadlineMs;
    const targets = [...new Set([...dois.filter(doi => !doi.includes(",") && this.get(doi) === undefined), ...this.missingNoticeIds(dois)])].slice(0, LIMIT_ROWS);
    await Promise.all([this.batch(targets, deadline), ...(includePubmed ? [this.checkPubmed(ids)] : [])]);
    return this.rows(ids);
  }
}

export function configuredPublicationNotices(config: CrossrefConfig = crossrefConfigFromEnv()): PublicationNotices | undefined {
  const ncbi = ncbiConfigFromEnv();
  const pubmed = ncbi.email.trim() ? {
    record: (key: string) => pubmedNoticeIndex.read(key),
    lookup: (keys: readonly string[], timeoutMs: number) => lookupPubmedNoticeRecords(keys, ncbi, timeoutMs)
  } : undefined;
  if (!config.mailto.trim() && pubmed === undefined) return undefined;
  return new PublicationNotices(!config.mailto.trim() ? undefined : {
    one: (doi, timeoutMs) => checkCrossrefPublicationIntegrity(doi, config, {timeoutMs, maxRetries: 0}),
    batch: (dois, timeoutMs) => checkCrossrefPublicationIntegrityBatch(dois, config, timeoutMs)
  }, processCache, LIMIT_MS, pubmed);
}

function rowText(row: PublicationNotice, final: boolean): string {
  const kind = row.kinds.join(" / ");
  if (row.sources?.includes("PubMed")) {
    const paper = row.paper.replace(/^pmid:/u, "PMID ");
    const sources = row.sources.join("; ");
    const link = [row.notice?.replace(/^pmid:/u, "PMID "), row.noticePmid === undefined ? undefined : "PMID " + row.noticePmid]
      .filter((id): id is string => id !== undefined).join(", ") ||
      (row.reference === undefined ? "notice identifier not on record" : "citation: " + plainTitle(row.reference).slice(0, 160));
    const state = row.confirmed ? "" : "; linked notice not confirmed";
    const dates = row.dates.length ? "; " + row.dates.join(" / ") : "";
    if (row.notice === row.paper) return `${sources} marks ${paper} itself: ${kind}${dates}. Check its own record for the reason.`;
    return `${sources}: ${paper} — ${kind}; ${link}${dates}${state}.` + (row.versionNote === undefined ? "" : " " + row.versionNote);
  }
  const date = row.dates.length ? row.dates.join(" / ") : "date not on record";
  const detail = `${kind}, ${row.notice ?? "notice DOI not on record"}, ${date}`;
  if (row.notice === row.paper) return `${final ? "This answer relies on a paper with a publication notice on its own record. " : ""}Crossref marks this paper itself: ${detail}. Check its own page for the reason; it may not be given there.`;
  const title = row.title ? ` (linked record title: "${row.title}")` : "";
  return row.confirmed
    ? (final ? `This answer relies on a paper with a publication notice: ${row.paper}, ${detail}.`
      : `Publication notice on record for ${row.paper}: ${detail}.`)
    : `${final ? "This answer relies on a paper for which Crossref lists" : "Crossref lists"} ${detail} for ${row.paper}, not confirmed.${title}`;
}
/** A notice, not a judgment about a claim. Corrections and unspecific republication links alone do not trigger a card retry. */
export function seriousCardNotice(row: PublicationNotice): boolean {
  return row.kinds.some(k => k === "retraction" || k === "withdrawal" || k === "expression of concern" ||
    k === "withdrawal and replacement" || k === "partial retraction");
}
function severity(row: PublicationNotice): number {
  return seriousCardNotice(row) || row.kinds.includes("retraction and republication relationship") ? 0 : 1;
}
function correctionOnly(row: PublicationNotice): boolean {
  return row.kinds.every(k => k === "correction");
}
export interface NoticeDeliveryOptions {
  final?: boolean; action?: boolean; record?: boolean; notChecked?: number; gapKey?: string;
  finalPresentation?: "repeat" | "panel";
  /** For a deferred card, give its newly discovered notice(s) priority in the existing result budget. */
  priorityKeys?: ReadonlySet<string>;
  extraBytes?: (candidate: CallToolResult) => number;
}
export function attachPublicationNotices(result: CallToolResult, rows: readonly PublicationNotice[], options: NoticeDeliveryOptions = {}):
  {result: CallToolResult; shown: string[]} {
  try { return fitPublicationNotices(result, rows, options); }
  catch { return {result, shown: []}; } // Advisory processing must never refuse the underlying tool.
}
function fitPublicationNotices(result: CallToolResult, rows: readonly PublicationNotice[], options: NoticeDeliveryOptions):
  {result: CallToolResult; shown: string[]} {
  const original = result.structuredContent;
  if (result.isError || original === undefined || (rows.length === 0 && !options.notChecked)) return {result, shown: []};
  const field = options.final ? "publication_notice_guidance" : "full_text_guidance";
  const previous = typeof original[field] === "string" ? original[field] : "";
  const limitations = Array.isArray(original.limitations) ? original.limitations : [];
  const apply = (message: string): CallToolResult => ({...result,content:[...result.content,{type:"text",text:message}],
    structuredContent: options.record ? {...original, limitations: [...limitations, message]}
      : {...original,[field]:previous ? previous + "\n" + message : message}});
  const priority = (row: PublicationNotice) => [row.key, ...(row.aliases ?? [])].some(key => options.priorityKeys?.has(key)) ? -1 : severity(row);
  const ordered = [...rows].sort((a,b) => priority(a) - priority(b));
  const size = (value: CallToolResult) => clientResultBytes(value, false);
  const structuredSize = (value: CallToolResult) => Buffer.byteLength(JSON.stringify(value.structuredContent), "utf8");
  const chars = (value: CallToolResult) => resultForClient(options.final ? "finalize_research" : "acquire_open_full_text", value, false)
    .content.reduce((n, block) => n + (block.type === "text" ? block.text.length : 0), 0);
  const correctionCount = ordered.filter(correctionOnly).length;
  const withRows = (items: readonly PublicationNotice[], omitted = false): CallToolResult => {
    const extraCorrections = correctionCount - items.filter(correctionOnly).length;
    const lines = items.map(row => rowText(row, options.final === true));
    if (extraCorrections > 0) lines.push(`Additional correction notices not shown: ${extraCorrections}.`);
    if (options.notChecked) lines.push(`PubMed publication notices not checked for ${options.notChecked} paper(s) in this result.`);
    if (items.some(row => !row.confirmed)) lines.push(UNCONFIRMED_INSTRUCTION);
    if (items.some(row => row.notice === row.paper)) lines.push("For a paper marked on its own record, use its own page as the notice.");
    if (items.length) lines.push(!options.final ? OPEN_INSTRUCTION : options.finalPresentation === "panel"
      ? (items.length === 1 ? PANEL_FINAL_INSTRUCTION : PANEL_FINAL_INSTRUCTION_PLURAL)
      : options.finalPresentation === "repeat" ? REPEAT_FINAL_INSTRUCTION : FINAL_INSTRUCTION);
    if (omitted) lines.push("Some publication notices could not fit in this result.");
    return apply(lines.join("\n"));
  };
  const fits = (candidate: CallToolResult): boolean => {
    const delta = structuredSize(candidate) - structuredSize(result);
    const text = candidate.content.at(-1);
    return delta <= COPY_BYTES && text?.type === "text" && Buffer.byteLength(text.text,"utf8") <= COPY_BYTES &&
      (options.action ? structuredSize(candidate) <= RESEARCH_ACTION_RESPONSE_MAX_BYTES :
        size(candidate) <= MCP_RESULT_MAX_BYTES && size(candidate) - size(result) <= 2 * COPY_BYTES &&
        chars(candidate) <= CLAUDE_CODE_DEFAULT_RESULT_CHARACTERS &&
        (options.extraBytes === undefined || options.extraBytes(candidate) <= MCP_RESULT_MAX_BYTES));
  };
  const chosen: PublicationNotice[] = [];
  for (const row of ordered) {
    if (correctionOnly(row) && chosen.filter(correctionOnly).length >= 3) continue;
    if (fits(withRows([...chosen,row]))) chosen.push(row);
  }
  if (chosen.length === 0 && (options.notChecked || correctionCount)) {
    const summary = withRows([], ordered.some(row => !correctionOnly(row)));
    if (fits(summary)) return {result:summary,shown:options.gapKey === undefined ? [] : [options.gapKey]};
  }
  if (chosen.length === 0) {
    // On a reading page try again on the next page or final check. At the final check say
    // that a known notice could not fit, but only if even this short line fits unchanged.
    if (!options.final) return {result, shown: []};
    const message = "Some publication notices could not fit in this result.";
    const omission = apply(message);
    return {result:fits(omission)?omission:result,shown:[]};
  }
  const complete = withRows(chosen);
  const omittedSerious = ordered.some(row => !correctionOnly(row) && !chosen.includes(row));
  const omission = omittedSerious ? withRows(chosen,true) : complete;
  return {result: fits(omission) ? omission : complete, shown: [...new Set([
    ...chosen.flatMap(row => [row.key, ...row.aliases ?? []]), ...(options.gapKey === undefined ? [] : [options.gapKey])])]};
}

/** The explicit tool's legacy status remains a Crossref projection. Do not
 * change the three internal consumers of checkRetractionStatus in sources. */
export function pubmedStatusProjection(crossref: ProvenanceEnvelope<RetractionStatusData>,
  outcome: PubmedNoticeLookup): {envelope: ProvenanceEnvelope<RetractionStatusData>; message: string} {
  const rows = outcome.state === "checked" ? pubmedRowsFor(outcome.record, key => pubmedNoticeIndex.read(key)) : [];
  // Crossref's raw evidence stays as returned. Where it identifies the exact
  // same linked notice, give the single advisory row both registry names.
  const combined = rows.map(row => {
    if (row.notice === null || !crossref.data.evidence.some(evidence => evidence.doi === row.notice &&
      evidence.raw_label.split(" | ")[1] === "inbound")) return row;
    return {...row, sources: ["Crossref", "PubMed"]};
  });
  const overrides = crossref.data.status === "no_retraction_record_found" && rows.length > 0;
  const status = overrides ? "unknown" : crossref.data.status;
  const crossrefScope = overrides ? "Crossref returned no inbound mark; PubMed has a mark, so the legacy Crossref-only status is unknown."
    : `Crossref retraction-status lookup finished with status ${crossref.data.status}; access status ${crossref.access_status}.`;
  const pubmedScope = outcome.state === "not_checked" ? "PubMed publication notices not checked."
    : outcome.state === "not_listed" ? "PubMed did not list an exact matching record."
    : rows.length === 0 ? "PubMed exact record checked; no qualifying publication notice on that record."
    : "PubMed exact record checked; its publication notice(s) follow.";
  const ordered = [...combined].sort((a,b) => severity(a) - severity(b));
  const corrections = ordered.filter(correctionOnly);
  const visible = ordered.filter(row => !correctionOnly(row) || corrections.indexOf(row) < 3);
  const lines = (shown: PublicationNotice[]) => [crossrefScope, pubmedScope, ...shown.map(row => rowText(row, false)),
    ...(corrections.length > shown.filter(correctionOnly).length ? [`Additional correction notices not shown: ${corrections.length - shown.filter(correctionOnly).length}.`] : []),
    ...(ordered.some(row => !correctionOnly(row) && !shown.includes(row)) ? ["Some publication notices could not fit in this result."] : []),
    ...(shown.some(row => !row.confirmed) ? [UNCONFIRMED_INSTRUCTION] : []),
    ...(shown.length ? [OPEN_INSTRUCTION] : [])].join("\n");
  const shown: PublicationNotice[] = [];
  for (const row of visible) if (Buffer.byteLength(lines([...shown, row]), "utf8") <= COPY_BYTES) shown.push(row);
  const message = lines(shown);
  return {envelope: {...crossref, data:{...crossref.data, status}, limitations:[...crossref.limitations,message]}, message};
}
