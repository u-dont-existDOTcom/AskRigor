import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import type { getYoutubeComments } from "@askrigor/sources";
import { numberYoutubeCommentAuthors, type NumberedYoutubeCommentEnvelope, type NumberedYoutubeCommentData } from "./youtube-comment-authors.js";
import type { YoutubeMcpAuditScope } from "./youtube-mcp-audit-handle-store.js";
import { MCP_RESULT_MAX_BYTES } from "./config.js";

type Envelope = NumberedYoutubeCommentEnvelope;
// Soft retrieval target; finish the provider page (including its independent replies) before stopping.
export const RAW_COMMENT_SNAPSHOT_TARGET = 4 * 1024 * 1024;
// Owner answer 606a (30 December 2026): Privacy page covers this bounded copy; no renewed acceptance.
// Third-release acceptance still needs a real app to read a long thread to its end.
const TTL = 10 * 60_000;
const MAX_BYTES = 96 * 1024 * 1024;
const MAX_SNAPSHOT_BYTES = 72 * 1024 * 1024; // source itself has a 64 MiB hard output ceiling
const MAX_ENTRIES = 32;
const PREFIX = "ycp1.";
type Binding = { scope: YoutubeMcpAuditScope; video: string; replies: boolean; secret: string; geminiRun?: boolean };
export type RawCommentPage = { envelope: Envelope; sentence: string; receipt?: string };
type Entry = { pages: Buffer[]; bytes: number; bucket: string; expires: number };
export type RawCommentRender = (page: RawCommentPage) => CallToolResult;
const bucket = (scope: YoutubeMcpAuditScope) => "accountKey" in scope ? "account:" + scope.accountKey : "address:" + scope.addressBucket;
const mac = (binding: Binding, body: string) => createHmac("sha256", binding.secret)
  .update(JSON.stringify([bucket(binding.scope), binding.video, binding.replies, binding.geminiRun === true, body])).digest("base64url");

export function isRawCommentCursor(cursor: string): boolean { return cursor.startsWith(PREFIX); }

// The signed start marker survives a restart; an unusually long provider token
// is instead named on the earlier page, within the frozen cursor input limit.
function cursorFor(binding: Binding, id: string, index: number, start: string | undefined): string {
  let encoded = start === undefined ? "-" : Buffer.from(start, "utf8").toString("base64url");
  let body = id + "." + index + "." + encoded;
  if (PREFIX.length + body.length + 44 > 4096) {
    encoded = "~";
    body = id + "." + index + "." + encoded;
  }
  return PREFIX + body + "." + mac(binding, body);
}

function decode(binding: Binding, cursor: string): { id: string; index: number; start: string } | undefined {
  const m = /^ycp1\.([A-Za-z0-9_-]{32})\.(0|[1-9][0-9]{0,6})\.([-~]|[A-Za-z0-9_-]+)\.([A-Za-z0-9_-]{43})$/u.exec(cursor);
  if (!m) return undefined;
  const [, id, index, encoded, signature] = m as unknown as [string, string, string, string, string];
  const expected = mac(binding, id + "." + index + "." + encoded);
  if (!timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return undefined;
  let start: string;
  if (encoded === "-") start = "the beginning (omit cursor)";
  else if (encoded === "~") start = "the exact Snapshot began at cursor printed on your earlier page";
  else start = Buffer.from(encoded, "base64url").toString("utf8");
  return { id, index: Number(index), start };
}

/** Stores each page exactly once as a UTF-8 Buffer (not duplicate text and structure), including its stable receipt.
 * Expired pages are physically removed even without another request; no durable data or provider requests on replay.
 */
export function createRawCommentPageStore(options: { now?: () => number; maxBytes?: number; maxSnapshotBytes?: number; ttlMs?: number } = {}) {
  const now = options.now ?? Date.now;
  const entries = new Map<string, Entry>();
  let total = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const maxBytes = options.maxBytes ?? MAX_BYTES, maxSnapshot = options.maxSnapshotBytes ?? MAX_SNAPSHOT_BYTES;
  function remove(id: string, entry: Entry) { entries.delete(id); total -= entry.bytes; }
  function prune() {
    for (const [id, entry] of entries) if (entry.expires <= now()) remove(id, entry);
  }
  function arm() {
    if (options.now !== undefined) return;
    if (timer !== undefined) clearTimeout(timer);
    const next = Math.min(...[...entries.values()].map(entry => entry.expires));
    if (Number.isFinite(next)) {
      timer = setTimeout(() => { prune(); arm(); }, Math.max(0, next - now()));
      timer.unref();
    } else timer = undefined;
  }
  return {
    start(binding: Binding, start: string | undefined, source: Awaited<ReturnType<typeof getYoutubeComments>>, render: RawCommentRender,
      sign: (envelope: Envelope, snapshot: string, records: number) => string | undefined, measure: (candidate: CallToolResult) => number): RawCommentPage | undefined {
      prune();
      const id = randomBytes(24).toString("base64url");
      // No candidate measurement, serialization or replay sees a named source row.
      const result = numberYoutubeCommentAuthors(source);
      const first = buildPages(result, index => cursorFor(binding, id, index, start), render, (envelope, records) => sign(envelope, id, records), measure, Math.min(maxSnapshot, maxBytes));
      if (first === undefined) return undefined;
      // An empty result has no replay cursor; nonempty pages, even a one-page retrieval, can be replayed.
      const firstPage = JSON.parse(first.pages[0]!.toString("utf8")) as RawCommentPage;
      if (firstPage.envelope.pagination.returned === 0) return firstPage;
      // One buffer per page plus a conservative per-page and per-entry charge. No other retained copy.
      const held = first.pages.reduce((sum, page) => sum + page.byteLength + 512, 2048);
      if (held > maxSnapshot || held > maxBytes) return undefined;
      const own = bucket(binding.scope);
      // Bound both total and entry count; evicted handles report an expired snapshot with its start cursor.
      for (const [entryId, entry] of entries) {
        if (entry.bucket === own && [...entries.values()].filter(candidate => candidate.bucket === own).length >= 2)
          remove(entryId, entry);
      }
      for (const [entryId, entry] of entries) {
        if (total + held <= maxBytes && entries.size < MAX_ENTRIES) break;
        remove(entryId, entry);
      }
      entries.set(id, { pages: first.pages, bytes: held, bucket: own, expires: now() + (options.ttlMs ?? TTL) });
      total += held;
      arm();
      return firstPage;
    },
    read(binding: Binding, cursor: string): { page: RawCommentPage } | { unavailable: string } {
      prune(); arm();
      const decoded = decode(binding, cursor);
      if (decoded === undefined) return { unavailable: "This comment page cursor is invalid for this video, reply choice, caller or receipt mode; no new retrieval started." };
      const entry = entries.get(decoded.id);
      const page = entry?.bucket === bucket(binding.scope) ? entry.pages[decoded.index] : undefined;
      if (page === undefined) return { unavailable: "This comment snapshot expired, was removed or the server restarted; to start again use " + decoded.start + "." };
      return { page: JSON.parse(page.toString("utf8")) as RawCommentPage };
    }
  };
}
export type RawCommentPageStore = ReturnType<typeof createRawCommentPageStore>;
export const rawCommentPageStore = createRawCommentPageStore();

/** Prepares bounded immutable pages; mismatch rows travel with their parent, even when replies appear later. */
function buildPages(result: Envelope, cursor: (index: number) => string, render: RawCommentRender,
  sign: (envelope: Envelope, records: number) => string | undefined, measure: (result: CallToolResult) => number, maxBytes: number): { pages: Buffer[] } | undefined {
  if (!("comments" in result.data) || !Array.isArray(result.data.comments) || result.data.comments.length === 0) {
    return { pages: [Buffer.from(JSON.stringify({ envelope: result, sentence: result.error !== undefined ? "" : "This retrieval shows 0 records; none are held in this snapshot. " + (result.pagination.next_cursor !== undefined ? "The next cursor starts a new YouTube retrieval; the number still unread is unknown." : result.pagination.exhausted ? "No further API-visible records were reported." : "YouTube coverage is incomplete.") }))] };
  }
  const data = result.data as NumberedYoutubeCommentData;
  const records = data.comments, manifest = data.manifest;
  const mismatch = new Map(manifest.reply_count_mismatches.map(row => [row.parent_comment_id, row]));
  const providerCursor = result.pagination.next_cursor;
  const pages: Buffer[] = [];
  let at = 0, held = 2048;
  function make(end: number, oversized = false): RawCommentPage {
    const shown = records.slice(at, end), remaining = records.length - end;
    const top = shown.filter(comment => !comment.is_reply).length;
    const mismatches = shown.flatMap(comment => {
      const row = !comment.is_reply ? mismatch.get(comment.comment_id) : undefined;
      return row === undefined ? [] : [row];
    });
    const next = remaining > 0 ? cursor(pages.length + 1) : providerCursor;
    const start = result.pagination.cursor === undefined ? "the beginning (omit cursor)" : result.pagination.cursor;
    const sourceUnread = providerCursor !== undefined ? (result.error === undefined ? "Later YouTube provider pages remain unread; their record count is unknown." : "This provider read stopped partway; the next provider cursor retries an unfinished page and may repeat records. The unread count is unknown.")
      : manifest.extraction_coverage === "api_visible_complete" && result.pagination.exhausted
        ? "No further API-visible records were reported by YouTube for this retrieval."
        : "YouTube coverage is partial; the number still unread there is unknown.";
    const sentence = "Comment page " + (pages.length + 1) + ": " + (shown[0]?.is_reply ? "Continues the preceding thread. " : "") + shown.length + " records shown (" + top + " top-level, " +
      (shown.length - top) + " replies); " + at + " on earlier pages, " + remaining + " held for later pages of " +
      records.length + " retrieved. " + manifest.reply_count_mismatches.length + " reply-count mismatches in this retrieval; " +
      mismatches.length + " have their parent on this page. " + sourceUnread +
      (remaining > 0 ? " The next cursor reads this same snapshot." : providerCursor !== undefined
        ? " The next cursor starts a new YouTube retrieval." : "") +
      " Snapshot began at " + start + ". Its pagination.cursor replays this page. The latest research_receipt, when provided, covers all " + end + " records delivered in this snapshot; use that one at final check." +
      (oversized ? " This single whole record is larger than the 40,000-byte page target." : "");
    const { next_cursor: _previous, cursor: _start, ...pagination } = result.pagination;
    const envelope: Envelope = {
      ...result, pagination: { ...pagination, cursor: cursor(pages.length), returned: shown.length, ...(next === undefined ? {} : { next_cursor: next }),
        exhausted: remaining === 0 && result.pagination.exhausted && next === undefined },
      access_status: remaining > 0 ? "partial" : result.access_status,
      limitations: [...result.limitations, sentence],
      data: { comments: shown, manifest: { ...manifest, reply_count_mismatches: mismatches } }
    };
    const receipt = sign(envelope, end);
    return { envelope, sentence, ...(receipt === undefined ? {} : { receipt }) };
  }
  while (at < records.length) {
    // Exponential then binary search limits temporary serialization to near-page-size candidates.
    // A single record exceeding the target is delivered whole, on its own explicitly marked page.
    let end = at + 1, chosen = make(end);
    if (measure(render(chosen)) > MCP_RESULT_MAX_BYTES) {
      chosen = make(end, true);
    } else {
      let good = end, bad = records.length + 1;
      while (good < records.length) {
        const probeEnd = Math.min(records.length, at + 2 * (good - at));
        const probe = make(probeEnd);
        if (measure(render(probe)) > MCP_RESULT_MAX_BYTES) { bad = probeEnd; break; }
        good = probeEnd; chosen = probe;
      }
      while (bad - good > 1 && good < records.length) {
        const middle = Math.floor((bad + good) / 2);
        const probe = make(middle);
        if (measure(render(probe)) > MCP_RESULT_MAX_BYTES) bad = middle;
        else { good = middle; chosen = probe; }
      }
      end = good;
    }
    const buffer = Buffer.from(JSON.stringify(chosen));
    held += buffer.byteLength + 512;
    if (held > maxBytes) return undefined;
    pages.push(buffer);
    at = end;
  }
  return { pages };
}
