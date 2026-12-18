import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createResearchReviewer, DEFAULT_DAILY_CAP_USD as DEFAULT_REVIEWER_DAILY_CAP_USD } from "../apps/research-mcp/src/research-reviewer.js";
import { describe, expect, it, vi } from "vitest";
import { dailyLedgerReading, localAllowance, ownerCreditRowsFromEnv } from "../apps/research-mcp/src/atlas/credit-monitor.js";

const NOW = new Date("2026-09-03T12:00:00Z");
const ledger = (day: string, spent: unknown) => JSON.stringify({
  schema_version: 1, utc_day: day, spent_usd: spent, account_calls: { ["0".repeat(16)]: 1 },
});

describe("private credit monitoring, no provider calls", () => {
  it("retains only a current-day aggregate, resetting a valid earlier day to zero", () => {
    const read = (day: string, spent: unknown) => () => ledger(day, spent);
    expect(dailyLedgerReading("fake", NOW, read("2026-09-03", 1.25))).toEqual({ state: "current", usedUsd: 1.25 });
    expect(dailyLedgerReading("fake", NOW, () => JSON.stringify({schema_version: 1, utc_day: "2026-09-03", spent_usd: 0})))
      .toEqual({ state: "current", usedUsd: 0 });
    expect(dailyLedgerReading("fake", NOW, read("2026-09-02", 1.25))).toEqual({ state: "current", usedUsd: 0 });
    for (const day of ["2026-09-04", "2026-02-30", "yesterday", "2026-9-2"]) {
      expect(dailyLedgerReading("fake", NOW, read(day, 1.25))).toEqual({ state: "unknown" });
    }
    for (const spent of [-1, "1.25", null, Infinity]) {
      expect(dailyLedgerReading("fake", NOW, read("2026-09-03", spent))).toEqual({ state: "unknown" });
    }
    expect(dailyLedgerReading("fake", NOW, () => "{")).toEqual({ state: "unknown" });
    expect(dailyLedgerReading("fake", NOW, () => { throw Error("unreadable"); })).toEqual({ state: "unknown" });
    expect(dailyLedgerReading("fake", NOW, () => '{"schema_version":2,"utc_day":"2026-09-03","spent_usd":1}'))
      .toEqual({ state: "unknown" });
    const untouched = vi.fn(() => "{");
    expect(dailyLedgerReading(undefined, NOW, untouched)).toEqual({ state: "unknown" });
    expect(untouched).not.toHaveBeenCalled();
  });

  it("treats a configured missing state file as zero spent, but non-ENOENT reads as unknown", () => {
    const dir = mkdtempSync(join(tmpdir(), "atlas-credit-monitor-"));
    try {
      // Real filesystem absence, before a first paid call; no ledger is created by the monitor.
      const missing = join(dir, "not-yet-written.json");
      expect(dailyLedgerReading(missing, NOW)).toEqual({ state: "current", usedUsd: 0 });
      expect(existsSync(missing)).toBe(false);
    } finally { rmSync(dir, { recursive: true }); }
    const fail = (code: string) => () => { throw Object.assign(new Error("synthetic read failure"), { code }); };
    expect(dailyLedgerReading("fake", NOW, fail("ENOENT"))).toEqual({ state: "current", usedUsd: 0 });
    for (const code of ["EACCES", "EIO", "ENOTDIR", "EISDIR"]) {
      expect(dailyLedgerReading("fake", NOW, fail(code))).toEqual({ state: "unknown" });
    }
  });

  it("distinguishes zero, low, exhausted, overrun, unknown and invalid units", () => {
    expect(localAllowance(10, 0)).toEqual({ state: "available", remaining: 10, used: 0 });
    expect(localAllowance(10, 8)).toEqual({ state: "low", remaining: 2, used: 8 });
    expect(localAllowance(10, 10)).toEqual({ state: "exhausted", remaining: 0, used: 10 });
    expect(localAllowance(10, 11)).toEqual({ state: "exhausted", remaining: 0, used: 11 });
    expect(localAllowance(0, 0)).toEqual({ state: "exhausted", remaining: 0, used: 0 });
    for (const bad of [null, NaN, Infinity, -1, 0.5]) expect(localAllowance(10, bad)).toEqual({ state: "unknown" });
    expect(localAllowance(-1, 0)).toEqual({ state: "unknown" });
  });

  it("labels exact 80% and cent boundaries using whole nano-dollars", () => {
    const input = {
      gemini: false, aiBudgetLeftNanoUsd: null, videoSecondsLeft: null,
      meaningJudge: { on: false, dailyCapUsd: null }, researchPlanner: { on: true, dailyCapUsd: 3 },
      researchReviewer: { on: false, dailyCapUsd: null }, youtube: false, ownerLibrary: false, redditReader: false,
    };
    const words = (cap: number, spent: number) => ownerCreditRowsFromEnv(
      { ...input, researchPlanner: { on: true, dailyCapUsd: cap } },
      { ASKRIGOR_RESEARCH_PLANNER_STATE_FILE: "fake" }, NOW, () => ledger("2026-09-03", spent),
    ).find(row => row.id === "credit-planner")!.forYou;
    for (const [cap, spent] of [[3, 2.4], [6, 4.8], [7, 5.6], [2, 1.6]]) {
      expect(words(cap!, spent!)).toMatch(/^Low:/);
      expect(words(cap!, spent! - 0.000000001)).toMatch(/^Available:/);
    }
    expect(words(3, 0.01)).toBe("Available: $2.99 remaining; $0.01 used or reserved of $3.00.");
    expect(words(3, 2.99)).toBe("Low: $0.01 remaining; $2.99 used or reserved of $3.00.");
    expect(words(3, 0.37245)).toBe("Available: $2.63 remaining; $0.37 used or reserved of $3.00.");
    expect(words(3, 2.996)).toBe("Low: less than $0.01 remaining; $3.00 used or reserved of $3.00.");
    expect(words(3, 2.994999999)).toBe("Low: less than $0.01 remaining; $2.99 used or reserved of $3.00.");
    expect(words(3, 2.995)).toBe("Low: less than $0.01 remaining; $3.00 used or reserved of $3.00.");
    // Rounding may display the same cents on either side of 80%, never merge their exact statuses.
    expect(words(3, 2.399999999)).toBe("Available: $0.60 remaining; $2.40 used or reserved of $3.00.");
    expect(words(3, 2.4)).toBe("Low: $0.60 remaining; $2.40 used or reserved of $3.00.");
    expect(words(3, 3)).toBe("Exhausted: $0.00 remaining; $3.00 used or reserved of $3.00.");
    expect(words(3, 0.004)).toContain("less than $0.01 used");
    const video = ownerCreditRowsFromEnv({
      gemini: true, aiBudgetLeftNanoUsd: null, videoSecondsLeft: 23600,
      meaningJudge: { on: false, dailyCapUsd: null }, researchPlanner: { on: false, dailyCapUsd: null },
      researchReviewer: { on: false, dailyCapUsd: null }, youtube: false, ownerLibrary: false, redditReader: false,
    }, {}, NOW);
    expect(video[0]?.id).toBe("credit-gemini-video");
    expect(video[0]?.forYou).toBe("Available: 6 hours 33 minutes 20 seconds remaining; 1 hour 26 minutes 40 seconds used or reserved of 8 hours.");

  });

  it("shows only dollars and cents for a Gemini allowance with one nano-dollar left", () => {
    const input = {
      gemini: true, aiBudgetLeftNanoUsd: 1, videoSecondsLeft: null,
      meaningJudge: { on: false, dailyCapUsd: null }, researchPlanner: { on: false, dailyCapUsd: null },
      researchReviewer: { on: false, dailyCapUsd: null }, youtube: false, ownerLibrary: false, redditReader: false,
    };
    const scout = (left: number) => ownerCreditRowsFromEnv({ ...input, aiBudgetLeftNanoUsd: left }, {}, NOW)
      .find(row => row.id === "credit-gemini-scout")!;
    expect(scout(1).forYou).toBe("Low: less than $0.01 remaining; $50.00 used or reserved of $50.00.");
    expect(scout(0).forYou).toBe("Exhausted: $0.00 remaining; $50.00 used or reserved of $50.00.");
    expect(scout(1).limit).toContain("rounded to cents");
  });

  it("uses the real reviewer's enabled state and cap, including off and zero-cap cases", () => {
    const input = {
      gemini: false, aiBudgetLeftNanoUsd: null, videoSecondsLeft: null,
      meaningJudge: { on: false, dailyCapUsd: null }, researchPlanner: { on: false, dailyCapUsd: null },
      youtube: false, ownerLibrary: false, redditReader: false,
    };
    const env = { ASKRIGOR_RESEARCH_REVIEWER: "on", ASKRIGOR_RESEARCH_REVIEWER_KEY_FILE: "fake-key",
      ASKRIGOR_RESEARCH_REVIEWER_STATE_FILE: "fake-state" };
    const read = vi.fn(() => ledger("2026-09-03", 1));
    const row = (overrides: NodeJS.ProcessEnv, otherDailyCapUsd = 0, keyReadable = true) => {
      const reviewer = createResearchReviewer({ env: { ...env, ...overrides }, otherDailyCapUsd,
        readFile: path => {
          if (path === "fake-key" && keyReadable) return "synthetic-credential-for-atlas";
          throw Error("unreadable");
        },
        client: () => ({ messages: { create: () => { throw Error("unexpected model call"); } } }),
        log: () => {},
      });
      if (reviewer.enabled && overrides.ASKRIGOR_RESEARCH_REVIEWER_DAILY_CAP_USD === undefined) {
        expect(reviewer.dailyCapUsd).toBe(DEFAULT_REVIEWER_DAILY_CAP_USD);
      }
      read.mockClear();
      return ownerCreditRowsFromEnv({ ...input, researchReviewer: {
        on: reviewer.enabled, dailyCapUsd: reviewer.enabled ? reviewer.dailyCapUsd ?? null : null,
      } }, { ...env, ...overrides }, NOW, read).find(row => row.id === "credit-reviewer")!.forYou;
    };
    expect(row({ ASKRIGOR_RESEARCH_REVIEWER: "off" })).toBe("Off. No current spending allowance.");
    expect(read).not.toHaveBeenCalled();
    for (const [overrides, other, keyReadable] of [
      [{ ASKRIGOR_RESEARCH_REVIEWER_DAILY_CAP_USD: "abc" }, 0, true],
      [{ ASKRIGOR_RESEARCH_REVIEWER_DAILY_CAP_USD: "-1" }, 0, true],
      [{ ASKRIGOR_RESEARCH_REVIEWER_EFFORT: "invalid" }, 0, true],
      [{}, 7, true], [{}, 0, false],
    ] as const) {
      expect(row(overrides, other, keyReadable)).toBe("The switch is on, but the reviewer is unavailable. Check its setup and the combined daily spending limits.");
      expect(read).not.toHaveBeenCalled();
    }
    for (const cap of ["0", ""]) {
      expect(row({ ASKRIGOR_RESEARCH_REVIEWER_DAILY_CAP_USD: cap })).toBe("No daily allowance configured; nothing can be spent.");
      expect(read).not.toHaveBeenCalled();
    }
    expect(row({})).toBe("Available: $2.00 remaining; $1.00 used or reserved of $3.00.");
    expect(row({ ASKRIGOR_RESEARCH_REVIEWER_DAILY_CAP_USD: "2" })).toContain("$1.00 remaining");
  });

  it("shows both earlier-day allowances as unused and future/unreadable amounts as unknown", () => {
    const input = {
      gemini: false, aiBudgetLeftNanoUsd: null, videoSecondsLeft: null,
      meaningJudge: { on: false, dailyCapUsd: null }, researchPlanner: { on: true, dailyCapUsd: 3 },
      researchReviewer: { on: true, dailyCapUsd: DEFAULT_REVIEWER_DAILY_CAP_USD }, youtube: false, ownerLibrary: false, redditReader: false,
    };
    const env = { ASKRIGOR_RESEARCH_PLANNER_STATE_FILE: "fake-planner", ASKRIGOR_RESEARCH_REVIEWER_STATE_FILE: "fake-reviewer" };
    const localWords = (read: (file: string) => string) => ownerCreditRowsFromEnv(input, env, NOW, read)
      .filter(row => row.id === "credit-planner" || row.id === "credit-reviewer").map(row => row.forYou);
    expect(localWords(() => ledger("2026-09-02", 3))).toEqual(Array(2).fill(
      "Available: $3.00 remaining; $0.00 used or reserved of $3.00."));
    expect(localWords(() => { throw Object.assign(Error("not yet written"), { code: "ENOENT" }); })).toEqual(
      Array(2).fill("Available: $3.00 remaining; $0.00 used or reserved of $3.00."));
    expect(localWords(() => { throw Object.assign(Error("cannot read"), { code: "EACCES" }); })).toEqual(
      Array(2).fill("Unknown: AskRigor could not read today’s spending."));
    expect(localWords(() => ledger("2026-09-04", 1))).toEqual(Array(2).fill("Unknown: AskRigor could not read today’s spending."));
    expect(localWords(() => { throw Error("unreadable"); })).toEqual(Array(2).fill("Unknown: AskRigor could not read today’s spending."));
  });

  it("describes only the meaning judge configured limit, not spending numbers the row cannot read", () => {
    const input = {
      gemini: false, aiBudgetLeftNanoUsd: null, videoSecondsLeft: null,
      researchPlanner: { on: false, dailyCapUsd: null }, researchReviewer: { on: false, dailyCapUsd: null },
      youtube: false, ownerLibrary: false, redditReader: false,
    };
    const judge = (on: boolean, dailyCapUsd: number | null) =>
      ownerCreditRowsFromEnv({ ...input, meaningJudge: { on, dailyCapUsd } }, {}, NOW)
        .find(row => row.id === "credit-meaning-judge")!;
    expect(judge(true, 2).forYou).toBe("Unknown: AskRigor cannot read the total spent today for this feature.");
    expect(judge(true, 2).limit).toBe("Daily spending limit: $2.00. This is AskRigor’s configured limit, not the amount spent or a provider balance.");
    expect(judge(true, null).limit).toBe("Daily spending limit unknown.");
    expect(judge(false, null).forYou).toBe("Off.");
    expect(judge(false, null).limit).toBe("No current spending allowance while off.");
    expect(judge(false, 2).limit).toBe(judge(false, null).limit);
  });

  it("shows explicitly separate pools, labels local values and never claims provider balance", () => {
    const reads: string[] = [];
    const rows = ownerCreditRowsFromEnv({
      gemini: true, aiBudgetLeftNanoUsd: 1_000_000_000, videoSecondsLeft: 0,
      meaningJudge: { on: true, dailyCapUsd: 2 }, researchPlanner: { on: true, dailyCapUsd: 3 },
      researchReviewer: { on: true, dailyCapUsd: DEFAULT_REVIEWER_DAILY_CAP_USD }, youtube: true, ownerLibrary: true, redditReader: true,
    }, {
      ASKRIGOR_RESEARCH_PLANNER_STATE_FILE: "synthetic-planner",
      ASKRIGOR_RESEARCH_REVIEWER: "on",
      ASKRIGOR_RESEARCH_REVIEWER_STATE_FILE: "synthetic-reviewer",
    }, NOW, (path) => { reads.push(path); return ledger("2026-09-03", path.endsWith("planner") ? 2.8 : 4); });
    const byId = new Map(rows.map(row => [row.id, row]));
    expect(reads).toEqual(["synthetic-planner", "synthetic-reviewer"]);
    expect(rows.slice(0, 4).map(row => row.id)).toEqual(["credit-planner", "credit-reviewer", "credit-gemini-scout", "credit-gemini-video"]);
    expect(rows).toHaveLength(13);
    for (const id of ["credit-apify", "credit-development", "credit-user-app", "credit-user-balance"]) expect(byId.has(id)).toBe(false);
    expect(byId.get("credit-claude-provider")?.limit).toContain("Anthropic Console");
    expect(byId.get("credit-youtube")?.forYou).toContain("Google Cloud Console");
    expect(byId.get("credit-claude-provider")?.forYou).toMatch(/unknown/i);
    expect(byId.get("credit-planner")?.forYou).toMatch(/low.*\$0\.20 remaining/i);
    expect(byId.get("credit-reviewer")?.forYou).toMatch(/exhausted.*\$0\.00 remaining/i);
    expect(byId.get("credit-gemini-scout")?.forYou).toMatch(/low.*\$1\.00 remaining/i);
    expect(byId.get("credit-gemini-video")?.forYou).toMatch(/exhausted.*0 seconds remaining/i);
    for (const id of ["credit-meaning-judge","credit-person-reader","credit-second-reader","credit-youtube","credit-openalex","credit-infoaccess","credit-venice"]) expect(byId.has(id),id).toBe(true);
    expect(JSON.stringify(rows)).not.toMatch(/process-local|priced-equivalent|retail user|DIEM|Reconcile all charges|route readiness/);
    expect(JSON.stringify(rows)).not.toMatch(/synthetic-(?:planner|reviewer)|0000000000000000|account_calls/);
  });
});
