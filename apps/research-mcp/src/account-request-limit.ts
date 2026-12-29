import { MCP_LIMIT_MAX_KEYS, MCP_REQUEST_LIMITS } from "./config.js";
import { createKeyedConcurrencyLimiter } from "./rate-limit.js";

// Derive kinds from the HTTP policy table, not the final-check report vocabulary.
export type AccountKind = Exclude<keyof typeof MCP_REQUEST_LIMITS, "anonymous">;
type Policy = { capacity: number; refillTokensPerMinute: number; concurrency: number; dailyCapacity: number | null };
type Policies = Record<AccountKind, Policy>;
export type LimitRefusal = { reason: "rate" | "day" | "concurrency"; retryAfterSeconds: number };
export type Admission = LimitRefusal | { release: () => void };

/** The connector’s AI-directed refusal words. Atlas pages have person-facing copy of their own. */
export function requestLimitMessage(refusal: LimitRefusal, scope?: "account" | "address", confirmedFree = false): string {
  const {reason, retryAfterSeconds} = refusal;
  const seconds = retryAfterSeconds === 1 ? "1 second" : `${retryAfterSeconds} seconds`;
  const beginning = reason === "concurrency" ? "Too many requests are running at once."
    : reason === "day" ? "This account has reached its daily request limit."
    : `Too many requests from this ${scope}.`;
  return `${beginning} Wait ${seconds}, then repeat this step. Nothing is lost.` +
    (scope === "account" && confirmedFree && reason !== "day"
      ? " With free AskRigor use, one AskRigor chat can run at a time. If another is running, tell the person to let it finish first."
      : "");
}

const minute = 60_000;
const day = 86_400_000;
const monotonicClock = () => performance.now();

interface Count {
  shortDebt: number;
  dayDebt: number;
  dayRefill: number;
  kind: AccountKind;
  at: number;
}

/** Absolute outstanding debt, in integer token-milliseconds, carries through a policy change.
 * One synchronous admission: neither bucket is charged if either rate or the account permit refuses.
 * The separate live-permit map survives a count's eviction and a downgrade.
 */
export function createAccountRequestLimiter({
  policies = MCP_REQUEST_LIMITS, now = monotonicClock, maxKeys = MCP_LIMIT_MAX_KEYS,
}: { policies?: Policies; now?: () => number; maxKeys?: number } = {}) {
  const counts = new Map<string, Count>();
  const permits = createKeyedConcurrencyLimiter(policies.free.concurrency);
  let lastTime = -Infinity;

  function refill(count: Count, at: number) {
    const elapsed = at - count.at;
    count.shortDebt = Math.max(0, count.shortDebt - elapsed * policies[count.kind].refillTokensPerMinute);
    count.dayDebt = Math.max(0, count.dayDebt - elapsed * count.dayRefill);
    count.at = at;
  }

  return {
    get size() { return counts.size; },
    admit(key: string, kind: AccountKind): Admission {
      const at = lastTime = Math.max(lastTime, Math.floor(now()));
      const policy = policies[kind];
      let count = counts.get(key);
      if (count === undefined) {
        // Lazily remove at most one fully refilled idle count. LRU at the memory cap, as for addresses.
        const oldest = counts.entries().next().value;
        if (oldest !== undefined && at - oldest[1].at >= day) {
          refill(oldest[1], at);
          if (oldest[1].shortDebt === 0 && oldest[1].dayDebt === 0) counts.delete(oldest[0]);
        }
        if (counts.size >= maxKeys) counts.delete(counts.keys().next().value!);
        count = { shortDebt: 0, dayDebt: 0, dayRefill: policy.dailyCapacity ?? 0, kind, at };
      } else {
        refill(count, at);
        counts.delete(key);
      }
      count.kind = kind;
      // Dev has no daily charge. Existing day debt continues decaying at the preceding limited rate.
      if (policy.dailyCapacity !== null) count.dayRefill = policy.dailyCapacity;
      counts.set(key, count);
      const shortWait = Math.max(0, Math.ceil((count.shortDebt + minute - policy.capacity * minute)
        / policy.refillTokensPerMinute / 1_000));
      const dayWait = policy.dailyCapacity === null ? 0 : Math.max(0, Math.ceil(
        (count.dayDebt + day - policy.dailyCapacity * day) / policy.dailyCapacity / 1_000));
      if (shortWait > 0 || dayWait > 0) return {
        reason: dayWait >= shortWait ? "day" : "rate",
        retryAfterSeconds: Math.max(shortWait, dayWait),
      };
      const release = permits.tryAcquire(key, policy.concurrency);
      if (release === undefined) return { reason: "concurrency", retryAfterSeconds: 2 };
      count.shortDebt += minute;
      if (policy.dailyCapacity !== null) count.dayDebt += day;
      return { release };
    },
  };
}

export type AccountRequestLimiter = ReturnType<typeof createAccountRequestLimiter>;

/** No awaited reads on the request path. A cold or unreadable key is free; a failed refresh retains the last kind.
 * A global bound and per-key single flight also bound outstanding DB work if it stops responding.
 */
export function createAccountKindCache({
  isDev, readPaid, now = monotonicClock, ttlMs = 60_000, maxPending = 2, maxKeys = MCP_LIMIT_MAX_KEYS,
}: {
  isDev: (key: string) => boolean;
  readPaid: (key: string) => Promise<boolean>;
  now?: () => number; ttlMs?: number; maxPending?: number; maxKeys?: number;
}) {
  const entries = new Map<string, { kind: "free" | "paid"; refreshAt: number; confirmedUntil: number }>();
  const pending = new Set<string>();
  let lastTime = -Infinity;
  const time = () => lastTime = Math.max(lastTime, Math.floor(now()));

  return {
    get size() { return entries.size; },
    get pending() { return pending.size; },
    // A fallback can enforce the free allowance, but must not tell an unknown or stale account it is free.
    confirmedFree(key: string): boolean {
      const entry = entries.get(key);
      return entry?.kind === "free" && !pending.has(key) && time() < entry.confirmedUntil;
    },
    kind(key: string): AccountKind {
      if (isDev(key)) return "dev";
      const at = time();
      let entry = entries.get(key);
      if (entry !== undefined) entries.delete(key);
      else {
        if (entries.size >= maxKeys) entries.delete(entries.keys().next().value!);
        entry = { kind: "free", refreshAt: at, confirmedUntil: -Infinity };
      }
      entries.set(key, entry);
      if (at >= entry.refreshAt && pending.size < maxPending && !pending.has(key)) {
        const current = entry;
        pending.add(key);
        // Do not await or let synchronous failures escape. If evicted, do not resurrect the cache entry.
        void Promise.resolve().then(() => readPaid(key)).then(paid => {
          current.kind = paid ? "paid" : "free";
          current.confirmedUntil = time() + ttlMs;
        }).catch(() => { /* Keep last known kind. */ }).finally(() => {
          current.refreshAt = time() + ttlMs;
          pending.delete(key);
        });
      }
      return entry.kind;
    },
  };
}
