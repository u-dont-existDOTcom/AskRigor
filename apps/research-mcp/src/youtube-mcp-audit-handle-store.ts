import { randomBytes } from "node:crypto";

const PREFIX = "ayh1_";
const HANDLE = /^ayh1_[A-Za-z0-9_-]{32}$/u;
const MAX_TOKEN_CHARACTERS = 65_536;

export type YoutubeMcpAuditScope = { accountKey: string } | { addressBucket: string };
export interface YoutubeMcpAuditHandleStore {
  /** The token has already been issued and its signed expiry verified by the caller. */
  remember(token: string, expiresAt: number, scope: YoutubeMcpAuditScope): string | undefined;
  resolve(handle: string, scope: YoutubeMcpAuditScope): string | undefined;
}
export interface YoutubeMcpAuditHandleOptions {
  now?: () => number;
  maxTotalBytes?: number;
  maxAccountBytes?: number;
  maxAddressBytes?: number;
}
type Entry = Readonly<{ token: string; expiresAt: number; bucket: string; account: boolean; bytes: number }>;

export class YoutubeAuditHandleUnavailableError extends Error {
  readonly code = "youtube_video_audit_continuation_unavailable";
  constructor() {
    super("This continuation is no longer available: its hour is over or the server restarted. What you have read so far stays a partial reading. To read the rest, start the audit again with the video's id, and don't add the two counts together.");
  }
}

/** Recognize even a malformed value in this namespace so it never becomes a new audit. */
export const isYoutubeMcpAuditHandle = (value: string) => value.startsWith(PREFIX);

/**
 * Immutable, process-local pointers to exact signed tokens. Reading an entry
 * neither consumes it nor extends its lifetime. No provider response or
 * replay result is retained, and capacity pressure falls back to the token.
 */
export function createYoutubeMcpAuditHandleStore(options: YoutubeMcpAuditHandleOptions = {}): YoutubeMcpAuditHandleStore {
  const now = options.now ?? (() => Date.now());
  const maxTotal = options.maxTotalBytes ?? 32 * 1024 * 1024;
  const maxAccount = options.maxAccountBytes ?? 2 * 1024 * 1024;
  const maxAddress = options.maxAddressBytes ?? 1024 * 1024;
  const entries = new Map<string, Entry>();
  let total = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const bucketOf = (scope: YoutubeMcpAuditScope) => "accountKey" in scope
    ? "account:" + scope.accountKey : "address:" + scope.addressBucket;

  function remove(handle: string, entry: Entry) {
    entries.delete(handle);
    total -= entry.bytes;
  }
  function prune(current: number) {
    for (const [handle, entry] of entries) if (entry.expiresAt <= current) remove(handle, entry);
  }
  // One unref'ed timer physically drops expired entries even without traffic.
  // Tests using an injected clock drive expiry via reads and writes instead.
  function arm() {
    if (options.now !== undefined) return;
    if (timer !== undefined) clearTimeout(timer);
    let earliest = Infinity;
    for (const entry of entries.values()) earliest = Math.min(earliest, entry.expiresAt);
    if (earliest === Infinity) { timer = undefined; return; }
    timer = setTimeout(() => { prune(now()); arm(); }, Math.max(0, earliest - now()));
    timer.unref();
  }

  return {
    remember(token, expiresAt, scope) {
      const current = now();
      prune(current);
      arm();
      if (!Number.isSafeInteger(expiresAt) || expiresAt <= current ||
          token.length === 0 || token.length > MAX_TOKEN_CHARACTERS) return undefined;
      const bucket = bucketOf(scope);
      const account = "accountKey" in scope;
      const limit = account ? maxAccount : maxAddress;
      // Charge actual UTF-8 bytes, including the handle, bucket and expiry.
      const bytes = Buffer.byteLength(token, "utf8") + Buffer.byteLength(bucket, "utf8") +
        PREFIX.length + 32 + Buffer.byteLength(String(expiresAt), "utf8");
      if (bytes > limit || bytes > maxTotal) return undefined;
      // Never drop any other bucket's entry. Do not even evict one's own
      // entries if the global ceiling still could not admit this token.
      const own = [...entries].filter(([, entry]) => entry.bucket === bucket);
      let ownBytes = own.reduce((sum, [, entry]) => sum + entry.bytes, 0);
      if (total - ownBytes + bytes > maxTotal) return undefined;
      for (const [handle, entry] of own) {
        if (ownBytes + bytes <= limit && total + bytes <= maxTotal) break;
        remove(handle, entry);
        ownBytes -= entry.bytes;
      }
      let handle: string;
      do { handle = PREFIX + randomBytes(24).toString("base64url"); } while (entries.has(handle));
      entries.set(handle, { token, expiresAt, bucket, account, bytes });
      total += bytes;
      arm();
      return handle;
    },
    resolve(handle, scope) {
      if (!HANDLE.test(handle)) return undefined;
      const entry = entries.get(handle);
      if (entry === undefined) return undefined;
      if (entry.expiresAt <= now()) { remove(handle, entry); arm(); return undefined; }
      if (entry.account && (!("accountKey" in scope) || entry.bucket !== bucketOf(scope))) return undefined;
      // Signed-out handles are bearer values; this bucket is only for capacity.
      return entry.token;
    }
  };
}

export const youtubeMcpAuditHandles = createYoutubeMcpAuditHandleStore();
