import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { isAbsolute } from "node:path";
import { deflateRawSync, inflateRawSync } from "node:zlib";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { DEFAULT_INHERITED_ENV_VARS, StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { ErrorCode, McpError, type CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { redditPostId } from "@askrigor/sources";
import { z } from "zod";

import { noteSearchAttempt } from "./research-error-log-attempts.js";
import { researchReceiptSecretFromEnv } from "./research-receipts.js";

// A call ends within this, its wait for its turn included, so it answers before the strictest client limit the
// repository records: Claude waits 60 seconds for a tool (docs/superpowers/plans/2026-09-26-instruction-optimization.md).
const DEADLINE_MS = 50_000;
// How long a call waits for its turn before it answers busy with a retry hint. Waiting adds no load on Reddit, and the
// host gets one request at a time (owner answer 213b), so a second request at once is never sent. Before, a call
// waited up to 45 seconds and then read for up to 45 more: #394's run lost seven parallel reads of q128-oral-liver,
// all busy at once, with nothing to say when to try again.
const START_WAIT_MS = 10_000;
// About how long one call holds the line, for the retry hint: a 34-comment thread was read in 7 seconds on 1 Nov.
const TYPICAL_CALL_MS = 10_000;
const MAXIMUM_MORE_LENGTH = 1_000_000;
const MAXIMUM_COMMENT_CHARACTERS = 100_000;
const IDLE_MS = 5 * 60_000;
/**
 * The page a search asks the host for. Without a size the host returned 7 threads (#394's run: 138 of 148 searches,
 * none with a next page), so "found" counted a page and could not tell a niche topic from a busy one. 25 is Reddit's
 * own default page (its maximum is 100): a fuller page without asking Reddit for more than one, and 25 titles leave
 * the AI a choice without filling its context. The host's next-page token gives the next 25. The host still returns
 * what Reddit's rendered search page shows first, whatever size is asked (#412's run: 132 of 144 searches returned
 * exactly 7, none with a next page; a direct search asking for 25 on 5 Nov returned 7), so a short page is no total.
 */
export const SEARCH_PAGE_SIZE = 25;
const SORT = ["relevance", "hot", "top", "new", "comments"] as const;
const TIME = ["hour", "day", "week", "month", "year", "all"] as const;
// Every call this process sends the host, sessions alike, in order: the first runs and the rest wait their turn.
let readerTurn = Promise.resolve();
const line: object[] = [];
type FailureState = "not_found" | "invalid" | "unavailable" | "busy" | "not_available" | "blocked" | "refused";
/**
 * Why a thread read part-way has no way on (server fix 8, C1, 17 Nov 2026: a read returned 6 of 15 comments, truncated,
 * with nothing the tool accepts to read further). site_limit: the reader's host returned fewer comments than Reddit
 * counts, or a page it had already returned, and offered nothing more; continuation_too_long: the rest is too large for
 * one more value.
 */
export type RedditThreadTerminalReason = "site_limit" | "continuation_too_long";
/** The code a more value from another thread is refused with: never read as this thread's. */
export const CONTINUATION_OTHER_THREAD = "CONTINUATION_OTHER_THREAD";
/**
 * The code a more value is refused with when it is not exactly one this reader signed (Codex's review of 17 Nov 2026,
 * finding 3): its thread, its pages and the comments it says were read are taken only as the reader gave them.
 */
export const CONTINUATION_NOT_VALID = "CONTINUATION_NOT_VALID";
const CONTINUATION_DOMAIN = "askrigor:reddit-thread-continuation:v2";
// What a signed more value's payload may inflate to; it holds at most the ids of the comments one reading read.
const MAXIMUM_CONTINUATION_BYTES = 20_000_000;
/**
 * The host's failure codes, taken from its browser reader's source, and the states they give. A code not listed stays
 * unavailable. Each result names its code (host_code), so the AI's note and a run's logs say what the host answered: on
 * 2 Nov reads and searches failed within 1.5 seconds for minutes at a time, and every one said only "unavailable".
 */
const HOST_FAILURES: ReadonlyMap<string, FailureState> = new Map([
  ["THREAD_NOT_RENDERED", "not_found"], ["INVALID_INPUT", "invalid"],
  // Only the host's operator can clear these: its Reddit sign-in has lapsed (3 Nov), Reddit wants a human check (as at
  // the first sign-in), or its browser can't start.
  ["LOGIN_REQUIRED", "not_available"], ["HUMAN_CHECK_REQUIRED", "not_available"], ["BROWSER_UNAVAILABLE", "not_available"],
  // Another client holds the host's one browser: the host reads one page at a time, for every client.
  ["BROWSER_BUSY", "busy"],
  // Reddit refuses the read: its network-security block page, or a private community.
  ["ACCESS_DENIED", "blocked"], ["NOT_PUBLIC", "blocked"],
  // Reddit is limiting how often the host may ask, for a few minutes: a wait, not a block (#412's run, 5 Nov: three
  // spells of a few minutes, each reported only as "unavailable", after which runs called the communities blocked).
  ["RATE_LIMITED", "busy"]
]);
/** How long a rate limit holds every call of this process back, when the host gives no time: about a minute. */
const RATE_LIMIT_WAIT_SECONDS = 60;
// Until then, calls answer busy without asking the host, so Reddit gets no requests while it is limiting them.
let rateLimitedUntil = 0;
/** For hermetic tests only: forget a rate limit an earlier test met. */
export function resetRedditReaderRateLimitForTests(): void {
  rateLimitedUntil = 0;
}
const HOST_CODE = /^[A-Z][A-Z0-9_]{1,63}$/u;
export interface RedditReaderComment {
  id: string; parent_id: string; depth: number; person?: string; is_original_poster: boolean;
  text: string | null; removed: boolean; collapsed: boolean; score: number; created: string | number; url: string;
}
export interface RedditThreadResult {
  access_state: "read" | FailureState; url: string; community?: string; title?: string; created?: string | number;
  post_text?: string; comments?: RedditReaderComment[]; thread_comment_count?: number;
  /**
   * Distinct comments with text read in this reading so far: this call's and every earlier call's whose more value led
   * here, each once. comments_without_text likewise, apart; comments_read_this_call is this call's alone, the comments
   * with text the reading had not returned before, which its receipt signs (n).
   */
  comments_read?: number; comments_without_text?: number; comments_read_this_call?: number;
  /**
   * True whenever the reading stopped before the end: a more value follows, or the comments read with and without text
   * fall short of Reddit's count, or the host returned a page twice. With no more value, terminal_reason says why.
   */
  truncated?: boolean; more?: string; terminal_reason?: RedditThreadTerminalReason;
  /** With busy: about how long the calls ahead of it should take. */
  retry_after_seconds?: number;
  /** With a failure the host reported: its code, never its message. */
  host_code?: string;
}
export interface RedditSearchInput {
  query: string; subreddit?: string; sort?: typeof SORT[number]; time?: typeof TIME[number]; after?: string;
}
export interface RedditSearchResult {
  access_state: "searched" | FailureState;
  threads: { url: string; subreddit: string; title: string }[]; returned: number; after?: string;
  /** With busy: about how long the calls ahead of it should take. */
  retry_after_seconds?: number;
  /** With a failure the host reported: its code, never its message. */
  host_code?: string;
}
export interface RedditReaderClient {
  readThread(url: string, more?: string): Promise<RedditThreadResult>;
  searchThreads(input: RedditSearchInput): Promise<RedditSearchResult>;
  close(): Promise<void>;
}
class ReaderError extends Error {
  constructor(readonly code: FailureState, readonly retryAfterSeconds?: number, readonly hostCode?: string) { super(`Reddit reader ${code}`); }
}
/** A failure as a result: busy carries its retry hint, and a failure the host reported its code. */
const failure = (error: unknown) => error instanceof ReaderError
  ? { access_state: error.code, ...(error.retryAfterSeconds === undefined ? {} : { retry_after_seconds: error.retryAfterSeconds }),
    ...(error.hostCode === undefined ? {} : { host_code: error.hostCode }) }
  : { access_state: "unavailable" as const };
const timestamp = z.union([z.string(), z.number().finite()]);
const token = z.string().min(1).max(64_000);
const postSchema = z.object({
  source: z.string(), post: z.object({ id: z.string().regex(/^[a-z0-9]+$/iu), name: z.string(), title: z.string(), body: z.string(),
    author: z.string().nullable(), subreddit: z.string().regex(/^[A-Za-z0-9_]{2,21}$/u), url: z.string().url(), score: z.number(),
    comment_count: z.number().int().nonnegative(), created: timestamp, removed: z.boolean() })
});
const commentSchema = z.object({
  id: z.string(), name: z.string(), parent_id: z.string(), thread_id: z.string(), body: z.string().nullable(), removed: z.boolean(),
  collapsed: z.boolean(), author: z.string().nullable(), score: z.number(), created: timestamp, url: z.string().url(),
  depth: z.number().int().nonnegative(), relationship_verified: z.boolean()
});
const continuationSchema = z.object({ comment_id: z.string().min(1) });
const commentsSchema = z.object({
  source: z.string(), thread_id: z.string(), comments: z.array(commentSchema), returned_count: z.number().int().nonnegative(),
  loaded_comments: z.number().int().nonnegative(), next_page_token: token.nullable(),
  reply_continuations: z.array(continuationSchema), account_session_verified: z.boolean(), all_comments_collected: z.boolean(), scope: z.unknown()
});
const searchSchema = z.object({
  source: z.string(), posts: z.array(z.object({ id: z.string(), name: z.string(), subreddit: z.string(), title: z.string(), url: z.string().url() })),
  next_page_token: token.nullable(), account_session_verified: z.boolean(), scope: z.unknown()
});
// t and u: the distinct comments the reading's earlier calls returned, by id, with text (t) and without (u), so each
// result counts the whole reading from them and a comment the host returns again is never counted twice (Codex's review
// of 17 Nov 2026, finding 2: counts alone, r and x, added a repeated comment to both calls' totals).
const commentId = z.string().min(1).max(100);
const moreSchema = z.object({ v: z.literal(2), id: z.string(), pages: z.array(token).max(1_000), replies: z.array(z.string()).max(10_000),
  t: z.array(commentId).max(1_000_000), u: z.array(commentId).max(1_000_000) });

export function redditReaderFromEnv(env: NodeJS.ProcessEnv = process.env): RedditReaderClient | undefined {
  const target = env.ASKRIGOR_REDDIT_READER_SSH_TARGET;
  const keyFile = env.ASKRIGOR_REDDIT_READER_KEY_FILE;
  const knownHostsFile = env.ASKRIGOR_REDDIT_READER_KNOWN_HOSTS_FILE;
  if (!target?.trim() || !keyFile?.trim() || !knownHostsFile?.trim()) return undefined;
  const continuationSecret = researchReceiptSecretFromEnv(env);
  return createRedditReaderClient({ target, keyFile, knownHostsFile, ...(continuationSecret === undefined ? {} : { continuationSecret }) });
}

/**
 * A more value as the reader gives it (Codex's review of 17 Nov 2026, finding 3): the whole continuation, its thread,
 * its pages and reply continuations and the comments read so far, deflated, then signed under a key of its own, so a
 * more value changed in any part is refused before the host is asked for anything.
 */
function signContinuation(state: z.output<typeof moreSchema>, key: Buffer): string {
  const payload = deflateRawSync(Buffer.from(JSON.stringify(state), "utf8"), { level: 9 }).toString("base64url");
  return `${payload}.${createHmac("sha256", key).update(payload).digest("base64url")}`;
}

/** The continuation a more value signed with this key carries, or undefined for one that is not exactly as signed. */
function verifiedContinuation(more: string, key: Buffer): z.output<typeof moreSchema> | undefined {
  const parts = more.split(".");
  if (parts.length !== 2) return undefined;
  const [payload, signature] = parts as [string, string];
  const expected = createHmac("sha256", key).update(payload).digest();
  const given = Buffer.from(signature, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected) ||
    given.toString("base64url") !== signature) return undefined;
  try {
    const parsed = moreSchema.safeParse(JSON.parse(inflateRawSync(Buffer.from(payload, "base64url"),
      { maxOutputLength: MAXIMUM_CONTINUATION_BYTES }).toString("utf8")));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

export function createRedditReaderClient(options: {
  target: string; keyFile: string; knownHostsFile: string;
  /** A local SDK server, never a shell, for hermetic transport tests. */
  command?: string; args?: string[];
  busyWaitMs?: number; deadlineMs?: number; idleMs?: number;
  /**
   * The secret more values are signed under (the research receipts' secret, under a key of its own), so one stays good
   * across restarts. Without one, each reader signs under a random key of its own, and its more values are good only
   * while it runs.
   */
  continuationSecret?: string;
}): RedditReaderClient {
  if (!/^[A-Za-z0-9_-]+@[A-Za-z0-9.-]+$/u.test(options.target) ||
      !isAbsolute(options.keyFile) || !isAbsolute(options.knownHostsFile)) throw new ReaderError("invalid");
  const continuationKey = createHmac("sha256", options.continuationSecret ?? randomBytes(32))
    .update(CONTINUATION_DOMAIN).digest();
  const args = ["-T", "-F", "none", "-o", "BatchMode=yes", "-o", "IdentitiesOnly=yes", "-o", "ClearAllForwardings=yes",
    "-o", "StrictHostKeyChecking=yes", "-o", `UserKnownHostsFile=${options.knownHostsFile}`, "-o", "ConnectTimeout=10",
    "-o", "ServerAliveInterval=30", "-o", "ServerAliveCountMax=3", "-i", options.keyFile, options.target];
  // The SDK merges its default inherited environment. Explicit empty values prevent forwarding its account and home values.
  const env = Object.fromEntries(DEFAULT_INHERITED_ENV_VARS.map((key) => [key, ""]));
  env.PATH = "/usr/bin:/bin";
  let connection: Client | undefined;
  let idleTimer: ReturnType<typeof setTimeout> | undefined;
  const close = async () => {
    clearTimeout(idleTimer);
    const current = connection;
    connection = undefined;
    await current?.close().catch(() => undefined);
  };
  const connect = async (signal: AbortSignal, remaining: number) => {
    if (connection !== undefined) return connection;
    const client = new Client({ name: "askrigor-forum-reader", version: "1.0" });
    const transport = new StdioClientTransport({ command: options.command ?? "/usr/bin/ssh", args: options.command === undefined
      ? args : options.args ?? [], env, stderr: "ignore" });
    client.onclose = () => { if (connection === client) connection = undefined; };
    try { await client.connect(transport, { signal, timeout: remaining }); }
    catch (error) { await client.close().catch(() => undefined); throw error; }
    connection = client;
    return client;
  };
  const call = async <T>(name: string, input: Record<string, unknown>, schema: z.ZodType<T>, signal: AbortSignal, end: number): Promise<T> => {
    let result: CallToolResult | undefined;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const remaining = end - Date.now();
        if (remaining <= 0 || signal.aborted) throw new ReaderError("unavailable");
        const client = await connect(signal, remaining);
        result = await client.callTool({ name, arguments: input }, undefined,
          { signal, timeout: remaining, maxTotalTimeout: remaining }) as CallToolResult;
        break;
      } catch (error) {
        if (signal.aborted || error instanceof McpError && error.code === ErrorCode.RequestTimeout) {
          await close();
          throw new ReaderError("unavailable");
        }
        const transportFailure = !(error instanceof ReaderError) && (!(error instanceof McpError) || error.code === ErrorCode.ConnectionClosed);
        if (!transportFailure || attempt !== 0 || signal.aborted) throw new ReaderError("unavailable");
        await close();
      }
    }
    if (result === undefined) throw new ReaderError("unavailable");
    let data: unknown = result.structuredContent;
    if (data === undefined) {
      const first = result.content.find((block) => block.type === "text");
      try { data = first?.type === "text" ? JSON.parse(first.text) : undefined; }
      catch { throw new ReaderError("unavailable"); }
    }
    if (result.isError) {
      const reported = z.object({ error: z.object({ code: z.string(), message: z.string(),
        retry_after_seconds: z.number().finite().optional() }) }).safeParse(data);
      const error = reported.success ? reported.data.error : undefined;
      // Only a code's name passes on, never the host's message.
      const code = error !== undefined && HOST_CODE.test(error.code) ? error.code : undefined;
      // The reader reached Reddit's results page in this case, even if it could not parse it.
      if (name === "search_reddit" && code === "WEBSITE_FORMAT_CHANGED") noteSearchAttempt("reddit");
      const state = (code === undefined ? undefined : HOST_FAILURES.get(code)) ?? "unavailable";
      if (code === "RATE_LIMITED") {
        const seconds = Math.min(300, Math.max(30, Math.ceil(error?.retry_after_seconds ?? RATE_LIMIT_WAIT_SECONDS)));
        rateLimitedUntil = Math.max(rateLimitedUntil, Date.now() + seconds * 1_000);
        throw new ReaderError("busy", seconds, code);
      }
      throw new ReaderError(state, state === "busy" ? Math.min(120, Math.max(5, Math.ceil(error?.retry_after_seconds ?? 5)))
        : undefined, code);
    }
    const parsed = schema.safeParse(data);
    if (!parsed.success) throw new ReaderError("unavailable");
    return parsed.data;
  };
  const queued = async <T>(work: (signal: AbortSignal, end: number) => Promise<T>): Promise<T> => {
    const end = Date.now() + (options.deadlineMs ?? DEADLINE_MS);
    const place = {};
    line.push(place);
    const previous = readerTurn;
    let release!: () => void;
    const done = new Promise<void>((resolve) => { release = resolve; });
    readerTurn = previous.then(() => done);
    let waiting: ReturnType<typeof setTimeout> | undefined;
    let admitted = false;
    try {
      admitted = await Promise.race([previous.then(() => true), new Promise<boolean>((resolve) => {
        waiting = setTimeout(() => resolve(false), Math.min(options.busyWaitMs ?? START_WAIT_MS, end - Date.now()));
      })]);
      clearTimeout(waiting);
      // Each call still ahead, the running one included, holds the line about TYPICAL_CALL_MS.
      if (!admitted) {
        throw new ReaderError("busy", Math.min(120, Math.max(5, Math.ceil(line.indexOf(place) * TYPICAL_CALL_MS / 1_000))));
      }
      clearTimeout(idleTimer);
      const limited = rateLimitedUntil - Date.now();
      if (limited > 0) throw new ReaderError("busy", Math.max(5, Math.ceil(limited / 1_000)), "RATE_LIMITED");
      return await work(AbortSignal.timeout(Math.max(0, end - Date.now())), end);
    } finally {
      clearTimeout(waiting);
      line.splice(line.indexOf(place), 1);
      release();
      if (admitted && connection !== undefined) idleTimer = setTimeout(() => { void close(); }, options.idleMs ?? IDLE_MS);
      idleTimer?.unref?.();
    }
  };
  return {
    close,
    async searchThreads(input) {
      try {
        const request = z.object({ query: z.string().min(1).max(500), subreddit: z.string().regex(/^[A-Za-z0-9_]{2,21}$/u).optional(),
          sort: z.enum(SORT).optional(), time: z.enum(TIME).optional(), after: token.optional() }).safeParse(input);
        if (!request.success) throw new ReaderError("invalid");
        return await queued(async (signal, end): Promise<RedditSearchResult> => {
          const result = await call("search_reddit", { ...request.data, limit: SEARCH_PAGE_SIZE }, searchSchema, signal, end);
          noteSearchAttempt("reddit");
          const threads = result.posts.map(({ url, subreddit, title }) => ({ url, subreddit, title }));
          return { access_state: "searched", threads, returned: threads.length, ...(result.next_page_token === null ? {} : { after: result.next_page_token }) };
        });
      } catch (error) {
        return { ...failure(error), threads: [], returned: 0 };
      }
    },
    async readThread(url, more) {
      try {
        const link = normalizeThread(url);
        let pending: z.output<typeof moreSchema> | undefined;
        if (more !== undefined) {
          if (more.length > MAXIMUM_MORE_LENGTH || !/^[A-Za-z0-9_.-]+$/u.test(more)) throw new ReaderError("invalid");
          // Codex's review of 17 Nov 2026, finding 3: only a more value exactly as this reader signed it is read, so its
          // thread, pages and comments read are the reader's own; any other is refused before the host is asked.
          pending = verifiedContinuation(more, continuationKey);
          if (pending === undefined) throw new ReaderError("refused", undefined, CONTINUATION_NOT_VALID);
          // Server fix 8, test 3: another thread's more value is refused, never read as this thread's.
          if (pending.id !== link.id) throw new ReaderError("refused", undefined, CONTINUATION_OTHER_THREAD);
        }
        return await queued(async (signal, end): Promise<RedditThreadResult> => {
          const { post } = await call("get_reddit_thread", { thread: link.url }, postSchema, signal, end);
          if (post.id.toLowerCase() !== link.id) throw new ReaderError("unavailable");
          const canonical = `https://www.reddit.com/r/${post.subreddit.toLowerCase()}/comments/${link.id}/`;
          const person = (author: string) => createHash("sha256").update(`${link.id}\0${author}`).digest("hex").slice(0, 8);
          const originalPoster = post.author === null ? undefined : person(post.author);
          const comments = new Map<string, RedditReaderComment>();
          const pages = [...pending?.pages ?? []];
          const replies = [...pending?.replies ?? []];
          const loadedTokens = new Set<string>();
          const loadedReplies = new Set<string>();
          let incomplete = false;
          let characters = 0;
          const merge = (result: z.output<typeof commentsSchema>) => {
            if (result.thread_id.replace(/^t3_/u, "").toLowerCase() !== link.id) throw new ReaderError("unavailable");
            for (const comment of result.comments) {
              if (comment.thread_id.replace(/^t3_/u, "").toLowerCase() !== link.id) throw new ReaderError("unavailable");
              const previous = comments.get(comment.id);
              if (comment.body === null && previous?.text) continue;
              characters += (comment.body?.length ?? 0) - (previous?.text?.length ?? 0);
              const key = comment.author === null ? undefined : person(comment.author);
              comments.set(comment.id, { id: comment.id, parent_id: comment.parent_id, depth: comment.depth,
                ...(key === undefined ? {} : { person: key }), is_original_poster: key !== undefined && key === originalPoster,
                text: comment.body, removed: comment.removed, collapsed: comment.collapsed, score: comment.score,
                created: comment.created, url: comment.url });
            }
            if (result.next_page_token !== null && loadedTokens.has(result.next_page_token)) incomplete = true;
            if (result.next_page_token !== null && !loadedTokens.has(result.next_page_token) && !pages.includes(result.next_page_token)) pages.push(result.next_page_token);
            for (const { comment_id: id } of result.reply_continuations) if (!loadedReplies.has(id) && !replies.includes(id)) replies.push(id);
          };
          if (pending === undefined) merge(await call("get_reddit_comments", { thread: canonical, limit: 200, depth: 10, sort: "top" }, commentsSchema, signal, end));
          let expansions = 0;
          let continuations = 0;
          while (Date.now() < end && !signal.aborted && characters <= MAXIMUM_COMMENT_CHARACTERS &&
              ((pages.length > 0 && expansions < 3) || (replies.length > 0 && continuations < 5))) {
            const page = pages.length > 0 && expansions < 3 ? pages[0] : undefined;
            const reply = page === undefined ? replies[0] : undefined;
            try {
              const result = page !== undefined
                ? await call("expand_reddit_comments", { thread: canonical, page_token: page, limit: 500 }, commentsSchema, signal, end)
                : await call("get_reddit_replies", { thread: canonical, comment_id: reply, limit: 500, depth: 10, sort: "top" }, commentsSchema, signal, end);
              if (page !== undefined) { pages.shift(); loadedTokens.add(page); expansions += 1; }
              else { replies.shift(); loadedReplies.add(reply!); continuations += 1; }
              merge(result);
            } catch (error) {
              if (signal.aborted || Date.now() >= end) break;
              throw error;
            }
          }
          // Server fix 8, C1, and Codex's review of 17 Nov 2026, finding 2: every count comes from the distinct comments
          // the whole reading returned, this call's and the earlier calls' its more value carried. The host returns a
          // comment again on a later page, so this call gives only the comments the reading had not returned before (one
          // that comes back with text where it had none counts now), and its count, which its receipt signs as n, sums
          // with the earlier calls' to the reading's, as the final check's sum of each part's n assumes.
          const withText = new Set(pending?.t ?? []);
          const without = new Set((pending?.u ?? []).filter((id) => !withText.has(id)));
          const hasText = (comment: RedditReaderComment) => comment.text !== null && comment.text.length > 0;
          const values = [...comments.values()].filter((comment) =>
            !withText.has(comment.id) && (hasText(comment) || !without.has(comment.id)));
          for (const comment of values) {
            if (hasText(comment)) {
              withText.add(comment.id);
              without.delete(comment.id);
            } else without.add(comment.id);
          }
          const readHere = values.filter(hasText).length;
          const read = withText.size;
          const withoutText = without.size;
          const remaining = { v: 2 as const, id: link.id, pages, replies, t: [...withText], u: [...without] };
          let next = pages.length === 0 && replies.length === 0 ? undefined : signContinuation(remaining, continuationKey);
          let tooLong = false;
          // The rest too large for one more value: the comments read are kept, and the result says the reading ends here.
          if (next !== undefined && (next.length > MAXIMUM_MORE_LENGTH || !moreSchema.safeParse(remaining).success)) {
            next = undefined;
            tooLong = true;
          }
          // The far side reports all_comments_collected false even when it returned every comment, so the reading is
          // compared with the thread's own count: a comment without text (removed or deleted) was returned, and counts.
          const short = read + withoutText < post.comment_count;
          const truncated = incomplete || tooLong || next !== undefined || short;
          const terminal: RedditThreadTerminalReason | undefined = next !== undefined || !truncated ? undefined
            : tooLong ? "continuation_too_long" : "site_limit";
          return { access_state: "read", url: canonical, community: post.subreddit.toLowerCase(), title: post.title, created: post.created,
            post_text: post.body, comments: values, thread_comment_count: post.comment_count,
            comments_read: read, comments_without_text: withoutText, comments_read_this_call: readHere, truncated,
            ...(next === undefined ? {} : { more: next }), ...(terminal === undefined ? {} : { terminal_reason: terminal }) };
        });
      } catch (error) { return { ...failure(error), url }; }
    }
  };
}

function normalizeThread(value: string): { url: string; id: string } {
  let link: URL;
  try { link = new URL(value); } catch { throw new ReaderError("invalid"); }
  if (link.protocol !== "https:" || link.username || link.password || link.port) throw new ReaderError("invalid");
  const id = redditPostId(value);
  if (id !== undefined) {
    const subreddit = /^\/r\/([A-Za-z0-9_]{2,21})\//iu.exec(link.pathname)?.[1];
    if (subreddit !== undefined) return { id, url: `https://www.reddit.com/r/${subreddit.toLowerCase()}/comments/${id}/` };
  }
  const short = link.hostname.toLowerCase() === "redd.it" ? /^\/([a-z0-9]+)\/?$/iu.exec(link.pathname)?.[1]?.toLowerCase() : undefined;
  if (short !== undefined) return { id: short, url: `https://redd.it/${short}` };
  throw new ReaderError("invalid");
}
