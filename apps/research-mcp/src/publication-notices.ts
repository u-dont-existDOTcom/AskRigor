import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import type { ProvenanceEnvelope, PublicationIntegrityEvent } from "@askrigor/contracts";
import {
  checkCrossrefPublicationIntegrity, checkCrossrefPublicationIntegrityBatch, normalizeDoiIdentifier,
  type CrossrefConfig, type CrossrefPublicationIntegrityData
} from "@askrigor/sources";
import { createHash } from "node:crypto";
import MarkdownIt from "markdown-it";
import { AtlasSourceCheckCache, processCache } from "./findings/source-checks.js";
import { MCP_RESULT_MAX_BYTES, RESEARCH_ACTION_RESPONSE_MAX_BYTES, crossrefConfigFromEnv } from "./config.js";
import { CLAUDE_CODE_DEFAULT_RESULT_CHARACTERS } from "./result-size-limits.js";
import { clientResultBytes, resultForClient } from "./tool-result.js";

type Record = ProvenanceEnvelope<CrossrefPublicationIntegrityData>;
const LIMIT_MS = 2_000;
const LIMIT_ROWS = 20;
const COPY_BYTES = 2_048;
const OPEN_INSTRUCTION = "Before you rely on the paper, open the notice and the authors’ reply if there is one, and say what they change for this question. A notice alone does not show that the paper is wrong or right.";
const FINAL_INSTRUCTION = "Open the notice, and the authors’ reply if there is one, before you send the answer. If it changes what you say, change the answer and check it again. Otherwise name the notice in one short sentence beside that paper. Adding that sentence or fixing a bibliographic typo alone does not require another check.";
const UNCONFIRMED_INSTRUCTION = "Check that the linked record is the notice for this paper first.";

const doiList = (ids: readonly unknown[]): string[] =>
  [...new Set(ids.map(normalizeDoiIdentifier).filter((id): id is string => id !== undefined))];

const markdown = new MarkdownIt();
const plainTitle = (value: string) => markdown.utils.unescapeAll(value).replace(/<[^>]*>/gu,"")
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
    private readonly provider: PublicationNoticeProvider,
    private readonly cache: AtlasSourceCheckCache = processCache,
    private readonly deadlineMs = LIMIT_MS
  ) {}

  private get(doi: string) { return this.cache.getPublication(doi, Date.now()); }
  rows(ids: readonly unknown[]): PublicationNotice[] {
    return doiList(ids).flatMap(doi => {
      const record = this.get(doi);
      return record === undefined ? [] : rowsFor(record, id => this.get(id));
    });
  }
  private missingNoticeIds(ids: readonly string[]): string[] {
    return doiList(this.rows(ids).filter(row => !row.confirmed).map(row => row.notice))
      .filter(doi => !doi.includes(",") && this.get(doi) === undefined);
  }
  private async batch(ids: string[], deadline: number): Promise<void> {
    if (ids.length === 0) return;
    const result = await within(deadline, remaining => this.provider.batch(ids, remaining));
    if (result === undefined) return;
    for (const [id, record] of result) if (ids.includes(id)) this.cache.setPublication(id, record, Date.now());
  }
  /** Start only on acquisition; continue consumes the same settled records, without a request. */
  async opening(id: unknown): Promise<void> {
    const [doi] = doiList([id]);
    if (doi === undefined) return;
    const deadline = performance.now() + this.deadlineMs;
    if (this.get(doi) === undefined) {
      const record = await within(deadline, remaining => this.provider.one(doi, remaining));
      if (record === undefined || record.error !== undefined || record.data.doi !== doi) return;
      this.cache.setPublication(doi, record, Date.now());
    }
    await this.batch(this.missingNoticeIds([doi]).slice(0, LIMIT_ROWS), deadline);
  }
  /** The single final batch gives unchecked papers priority over previously named notice DOIs. */
  async final(ids: readonly unknown[]): Promise<PublicationNotice[]> {
    const dois = doiList(ids);
    const deadline = performance.now() + this.deadlineMs;
    const targets = [...new Set([...dois.filter(doi => !doi.includes(",") && this.get(doi) === undefined), ...this.missingNoticeIds(dois)])].slice(0, LIMIT_ROWS);
    await this.batch(targets, deadline);
    return this.rows(dois);
  }
}

export function configuredPublicationNotices(config: CrossrefConfig = crossrefConfigFromEnv()): PublicationNotices | undefined {
  if (!config.mailto.trim()) return undefined;
  return new PublicationNotices({
    one: (doi, timeoutMs) => checkCrossrefPublicationIntegrity(doi, config, {timeoutMs, maxRetries: 0}),
    batch: (dois, timeoutMs) => checkCrossrefPublicationIntegrityBatch(dois, config, timeoutMs)
  });
}

function rowText(row: PublicationNotice, final: boolean): string {
  const kind = row.kinds.join(" / ");
  const date = row.dates.length ? row.dates.join(" / ") : "date not on record";
  const detail = `${kind}, ${row.notice ?? "notice DOI not on record"}, ${date}`;
  if (row.notice === row.paper) return `${final ? "This answer relies on a paper with a publication notice on its own record. " : ""}Crossref marks this paper itself: ${detail}. Check its own page for the reason; it may not be given there.`;
  const title = row.title ? ` (linked record title: "${row.title}")` : "";
  return row.confirmed
    ? (final ? `This answer relies on a paper with a publication notice: ${row.paper}, ${detail}.`
      : `Publication notice on record for ${row.paper}: ${detail}.`)
    : `${final ? "This answer relies on a paper for which Crossref lists" : "Crossref lists"} ${detail} for ${row.paper}, not confirmed.${title}`;
}
function severity(row: PublicationNotice): number {
  return row.kinds.some(k => k === "retraction" || k === "withdrawal" || k === "expression of concern") ? 0 : 1;
}
export interface NoticeDeliveryOptions { final?: boolean; action?: boolean; extraBytes?: (candidate: CallToolResult) => number; }
export function attachPublicationNotices(result: CallToolResult, rows: readonly PublicationNotice[], options: NoticeDeliveryOptions = {}):
  {result: CallToolResult; shown: string[]} {
  try { return fitPublicationNotices(result, rows, options); }
  catch { return {result, shown: []}; } // Advisory processing must never refuse the underlying tool.
}
function fitPublicationNotices(result: CallToolResult, rows: readonly PublicationNotice[], options: NoticeDeliveryOptions):
  {result: CallToolResult; shown: string[]} {
  const original = result.structuredContent;
  if (result.isError || original === undefined || rows.length === 0) return {result, shown: []};
  const field = options.final ? "publication_notice_guidance" : "full_text_guidance";
  const previous = typeof original[field] === "string" ? original[field] : "";
  const ordered = [...rows].sort((a,b) => severity(a) - severity(b));
  const size = (value: CallToolResult) => clientResultBytes(value, false);
  const structuredSize = (value: CallToolResult) => Buffer.byteLength(JSON.stringify(value.structuredContent), "utf8");
  const chars = (value: CallToolResult) => resultForClient(options.final ? "finalize_research" : "acquire_open_full_text", value, false)
    .content.reduce((n, block) => n + (block.type === "text" ? block.text.length : 0), 0);
  const withRows = (items: readonly PublicationNotice[], omitted = false): CallToolResult => {
    const message = items.map(row => rowText(row, options.final === true)).join("\n") +
      (items.some(row => !row.confirmed) ? " " + UNCONFIRMED_INSTRUCTION : "") +
      (items.some(row => row.notice === row.paper) ? " For a paper marked on its own record, use its own page as the notice." : "") +
      " " + (options.final ? FINAL_INSTRUCTION : OPEN_INSTRUCTION) +
      (omitted ? " Some publication notices could not fit in this result." : "");
    return {...result, content:[...result.content, {type:"text", text:message}],
      structuredContent:{...original,[field]: previous ? previous + "\n" + message : message}};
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
  for (const row of ordered) if (fits(withRows([...chosen,row]))) chosen.push(row);
  if (chosen.length === 0) {
    // On a reading page try again on the next page or final check. At the final check say
    // that a known notice could not fit, but only if even this short line fits unchanged.
    if (!options.final) return {result, shown: []};
    const message = "Some publication notices could not fit in this result.";
    const omission: CallToolResult = {...result,content:[...result.content,{type:"text",text:message}],
      structuredContent:{...original,[field]:message}};
    return {result:fits(omission)?omission:result,shown:[]};
  }
  const complete = withRows(chosen);
  const omission = chosen.length !== ordered.length ? withRows(chosen,true) : complete;
  return {result: fits(omission) ? omission : complete, shown: chosen.map(row=>row.key)};
}
