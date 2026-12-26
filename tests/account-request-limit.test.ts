import { describe, expect, it } from "vitest";
import { createAccountKindCache, createAccountRequestLimiter, type AccountKind } from "../apps/research-mcp/src/account-request-limit.js";
import { MCP_REQUEST_LIMITS } from "../apps/research-mcp/src/config.js";

function admit(limiter: ReturnType<typeof createAccountRequestLimiter>, kind: AccountKind, key = "a") {
  const result = limiter.admit(key, kind);
  if (!("release" in result)) throw new Error(JSON.stringify(result));
  return result.release;
}

describe("per-kind MCP request debt", () => {
  it.each(["free", "paid", "dev"] as const)("%s: burst, refill boundary, and at-once cap", kind => {
    let now = 0;
    const policy = MCP_REQUEST_LIMITS[kind];
    const limiter = createAccountRequestLimiter({ now: () => now });
    for (let i = 0; i < policy.capacity; i++) admit(limiter, kind)();
    const wait = Math.ceil(60 / policy.refillTokensPerMinute);
    expect(limiter.admit("a", kind)).toEqual({ reason: "rate", retryAfterSeconds: wait });
    now = 60_000 / policy.refillTokensPerMinute - 1;
    expect(limiter.admit("a", kind)).toEqual({ reason: "rate", retryAfterSeconds: 1 });
    now = wait * 1000;
    admit(limiter, kind)();
    // Separate account: hold every permit, check rejection without charging, release idempotently.
    const held = Array.from({ length: policy.concurrency }, () => admit(limiter, kind, "b"));
    expect(limiter.admit("b", kind)).toEqual({ reason: "concurrency", retryAfterSeconds: 2 });
    held.forEach(release => { release(); release(); });
    for (let i = policy.concurrency; i < policy.capacity; i++) admit(limiter, kind, "b")();
    expect(limiter.admit("b", kind)).toEqual({ reason: "rate", retryAfterSeconds: wait });
  });

  it.each(["free", "paid"] as const)("%s: continuous day limit, no idle-five-minute reset, exact retry", kind => {
    let now = 0;
    const policy = MCP_REQUEST_LIMITS[kind];
    const limiter = createAccountRequestLimiter({ now: () => now });
    const interval = 60_000 / policy.refillTokensPerMinute;
    let accepted = 0;
    for (let i = 0; i < policy.capacity; i++) { admit(limiter, kind)(); accepted++; }
    for (;;) {
      now += interval;
      const result = limiter.admit("a", kind);
      if ("release" in result) {
        result.release(); accepted++;
        if (accepted > policy.dailyCapacity * 2) throw new Error("daily limit never refused");
      } else {
        expect(result.reason).toBe("day");
        expect(accepted).toBeGreaterThan(policy.dailyCapacity);
        const before = now;
        now += result.retryAfterSeconds * 1000;
        admit(limiter, kind)();
        // Replaying at the same time cannot borrow a second token from a refusal.
        expect(limiter.admit("a", kind)).toMatchObject({ reason: "day" });
        expect(now).toBeGreaterThan(before);
        break;
      }
    }
    now += 301_000;
    // No reset to a full burst: enough time to refill only a small number of day tokens.
    const allowed = Math.floor(301_000 * policy.dailyCapacity / 86_400_000) + 2;
    let sent = 0;
    for (; sent <= allowed; sent++) {
      const result = limiter.admit("a", kind);
      if (!("release" in result)) { expect(result.reason).toBe("day"); break; }
      result.release();
    }
    expect(sent).toBeLessThanOrEqual(allowed);
  });

  it("dev has no daily charge; new process starts full", () => {
    let now = 0;
    const limiter = createAccountRequestLimiter({ now: () => now });
    for (let i = 0; i < 21_000; i++) {
      admit(limiter, "dev")();
      now += 100;
    }
    const restarted = createAccountRequestLimiter({ now: () => now });
    for (let i = 0; i < MCP_REQUEST_LIMITS.free.capacity; i++) admit(restarted, "free")();
  });

  it("keeps outstanding debt on upgrade, downgrade and backward clock", () => {
    let now = 1000;
    const limiter = createAccountRequestLimiter({ now: () => now });
    for (let i = 0; i < 120; i++) admit(limiter, "free")();
    for (let i = 0; i < 360; i++) admit(limiter, "paid")();
    expect(limiter.admit("a", "paid")).toEqual({ reason: "rate", retryAfterSeconds: 1 });
    now = 0;
    expect(limiter.admit("a", "free")).toEqual({ reason: "rate", retryAfterSeconds: 361 });
    now = 362_000;
    admit(limiter, "free")();
  });

  it("does not forget daily debt on a kind change or charge refusals", () => {
    let now = 0;
    const policy = { capacity: 4, refillTokensPerMinute: 60, concurrency: 1, dailyCapacity: 2 };
    const limiter = createAccountRequestLimiter({ now: () => now, policies: {
      free: policy, paid: { ...policy, dailyCapacity: 3, concurrency: 2 }, dev: MCP_REQUEST_LIMITS.dev,
    } });
    const release = admit(limiter, "free");
    expect(limiter.admit("a", "free")).toMatchObject({ reason: "concurrency" });
    release();
    admit(limiter, "free")();
    expect(limiter.admit("a", "free")).toEqual({ reason: "day", retryAfterSeconds: 43_200 });
    admit(limiter, "paid")();
    expect(limiter.admit("a", "paid")).toEqual({ reason: "day", retryAfterSeconds: 28_800 });
    admit(limiter, "dev")();
    expect(limiter.admit("a", "free")).toEqual({ reason: "day", retryAfterSeconds: 86_400 });
    now += 86_400_000;
    admit(limiter, "free")();
  });

  it("honors old live permits after downgrade, and bounds count memory even with 10,001 keys", () => {
    const limiter = createAccountRequestLimiter({ now: () => 0 });
    const held = Array.from({ length: 24 }, () => admit(limiter, "paid"));
    expect(limiter.admit("a", "free")).toMatchObject({ reason: "concurrency" });
    for (let i = 0; i < 10_001; i++) admit(limiter, "free", "other" + i)();
    expect(limiter.size).toBe(10_000);
    held.slice(0, 13).forEach(release => release());
    const last = admit(limiter, "free");
    expect(limiter.admit("a", "free")).toMatchObject({ reason: "concurrency" });
    last();
    held.slice(13).forEach(release => release());
  });
});

describe("kind lookup neither awaits nor authorizes research", () => {
  it("dev wins; cold free, paid and ended within a minute; failures retain last known", async () => {
    let now = 0;
    let state: boolean | Error = true;
    const reads: string[] = [];
    const cache = createAccountKindCache({
      now: () => now, isDev: key => key === "dev",
      readPaid: async key => { reads.push(key); if (state instanceof Error) throw state; return state; },
    });
    const settle = () => new Promise<void>(resolve => setImmediate(resolve));
    expect(cache.kind("dev")).toBe("dev");
    expect(cache.confirmedFree("dev")).toBe(false);
    expect(cache.kind("a")).toBe("free");
    expect(cache.kind("a")).toBe("free");
    await settle();
    expect(reads).toEqual(["a"]);
    expect(cache.confirmedFree("a")).toBe(false);
    expect(cache.kind("a")).toBe("paid");
    state = new Error("unreadable"); now += 60_000;
    expect(cache.kind("a")).toBe("paid");
    expect(cache.kind("new")).toBe("free");
    await settle();
    expect(cache.kind("a")).toBe("paid");
    expect(cache.kind("new")).toBe("free");
    expect(cache.confirmedFree("new")).toBe(false);
    state = false; now += 60_000;
    expect(cache.kind("a")).toBe("paid");
    await settle();
    expect(cache.kind("a")).toBe("free");
    expect(cache.confirmedFree("a")).toBe(true);
    now += 60_000; state = new Error("unreadable again");
    expect(cache.kind("a")).toBe("free");
    expect(cache.confirmedFree("a")).toBe(false);
    await settle();
    expect(cache.confirmedFree("a")).toBe(false);
  });

  it("bounds stuck reads and cached keys without refusing or waiting", async () => {
    let now = 0;
    let reads = 0;
    const cache = createAccountKindCache({
      now: () => now, isDev: () => false, maxKeys: 10,
      readPaid: () => { reads++; return new Promise<boolean>(() => {}); },
    });
    for (let i = 0; i < 100; i++) expect(cache.kind(String(i))).toBe("free");
    await Promise.resolve();
    expect(reads).toBe(2);
    now += 600_000;
    for (let i = 0; i < 100; i++) expect(cache.kind(String(i))).toBe("free");
    expect(cache.pending).toBe(2);
    expect(cache.size).toBe(10);
  });
});

it("admits one invented 70-step trace; two can collide but each refused request can be retried", () => {
  // Three requests per step, four busy minutes at 51 starts/minute.
  // Each request lasts 200ms, the ninth starts 250ms after the first eight.
  const minute = [...Array<number>(8).fill(0), 250];
  for (let step = 3; step < 17; step++) minute.push(...Array<number>(3).fill(step * 3500));
  const starts = [0, 60_000, 120_000, 180_000].flatMap(offset => minute.map(t => t + offset));
  starts.push(300_000, 300_000, 300_000, 539_800, 539_800, 539_800);
  expect(starts).toHaveLength(210);
  expect(starts.at(-1)! + 200).toBe(540_000);
  expect(Math.max(...starts.map(t => starts.filter(s => s >= t && s < t + 60_000).length))).toBe(51);
  expect(Math.max(...starts.map(t => starts.filter(s => s <= t && s + 200 > t).length))).toBe(8);
  function replay(events: number[]) {
    let now = 0;
    const limiter = createAccountRequestLimiter({ now: () => now });
    let active: { end: number; release: () => void }[] = [];
    const reasons: string[] = [];
    const finish = () => { active = active.filter(r => {
      if (r.end > now) return true;
      r.release(); return false;
    }); };
    let admitted = 0;
    for (const time of events) {
      now = Math.max(now, time);
      finish();
      let result = limiter.admit("a", "free");
      if (!("release" in result)) {
        reasons.push(result.reason);
        // A cooperative retry: finish in-flight work, hold other starts, and retry this very request.
        now += result.retryAfterSeconds * 1000;
        finish();
        result = limiter.admit("a", "free");
      }
      if (!("release" in result)) throw new Error(JSON.stringify(result));
      active.push({ end: now + 200, release: result.release });
      admitted++;
    }
    active.forEach(r => r.release());
    return { reasons, admitted };
  }
  expect(replay(starts)).toEqual({ reasons: [], admitted: 210 });
  const pair = replay([...starts, ...starts].sort((a, b) => a - b));
  expect(pair.admitted).toBe(420);
  expect(pair.reasons).toContain("concurrency");
  expect(pair.reasons).toContain("rate");
  expect(pair.reasons).not.toContain("day");
});
