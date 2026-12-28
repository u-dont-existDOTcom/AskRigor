import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type Anthropic from "@anthropic-ai/sdk";
import { createResearchPlanner, replaceFile, type ResearchPlannerClient } from "../apps/research-mcp/src/research-planner.js";
import { createResearchReviewer, DEFAULT_DAILY_CAP_USD as DEFAULT_REVIEWER_DAILY_CAP_USD } from "../apps/research-mcp/src/research-reviewer.js";
import { describe, expect, it, vi } from "vitest";
import { localAllowance, ownerCreditRowsFromEnv } from "../apps/research-mcp/src/atlas/credit-monitor.js";

const NOW = new Date("2026-09-03T12:00:00Z");
const ledger = (day: string, spent: unknown) => JSON.stringify({
  schema_version: 1, utc_day: day, spent_usd: spent, account_calls: { ["0".repeat(16)]: 1 },
});

describe("private credit monitoring, no provider calls", () => {
  for (const feature of ["planner", "reviewer"] as const) {
    it(`reads ${feature}'s restored count or Unknown, never re-reading or rolling the ledger`, () => {
      const prefix = "ASKRIGOR_RESEARCH_" + feature.toUpperCase();
      const env = { [prefix]: "on", [prefix + "_KEY_FILE"]: "fake-key", [prefix + "_STATE_FILE"]: "fake-state" };
      const create = feature === "planner" ? createResearchPlanner : createResearchReviewer;
      for (const [saved, expected] of [
        [ledger("2026-09-03", 1.25), 1.25], [ledger("2026-09-02", 1.25), 0],
        [ledger("2026-09-04", 1), null], [ledger("2026-02-30", 1), null],
        [ledger("2026-09-03", -1), null], [ledger("2026-09-03", "1"), null],
        ["{", null], ["ENOENT", 0], ["EACCES", null], ["EIO", null],
      ] as const) {
        let now = NOW.getTime();
        const readFile = vi.fn((file: string) => {
          if (file === "fake-key") return "synthetic-credential-for-atlas";
          if (["ENOENT", "EACCES", "EIO"].includes(saved)) throw Object.assign(Error("synthetic failure"), { code: saved });
          return saved;
        });
        const writeFile = vi.fn();
        const running = create({ env, now: () => now, readFile, writeFile,
          client: () => ({ beta: { messages: { create: () => { throw Error("unexpected model call"); } } } }), log: () => {} });
        expect(running.enabled).toBe(true);
        expect(running.spentTodayUsd?.(), saved).toBe(expected);
        expect(running.spentTodayUsd?.(), saved).toBe(expected);
        now += 24 * 60 * 60 * 1000;
        expect(running.spentTodayUsd?.(), saved).toBe(0);
        // A read across midnight doesn't turn the accounting day or erase today's old data.
        now = NOW.getTime();
        expect(running.spentTodayUsd?.(), saved).toBe(expected);
        expect(writeFile).not.toHaveBeenCalled();
        expect(readFile.mock.calls).toEqual([["fake-key"], ["fake-state"]]);
      }
    });
  }

  // Both production accounting paths, with a fake client and real files. Simulate EACCES at
  // the writer boundary when a directory has no write bits, even when CI runs as root.
  for (const feature of ["planner", "reviewer"] as const) {
    for (const condition of ["missing-parent", "read-only", "stale", "writable", "no-file"] as const) {
      it(`shows the running ${feature} spend despite ${condition} persistence, without writing on read`, async () => {
        const dir = mkdtempSync(join(tmpdir(), "atlas-live-spend-"));
        const parent = join(dir, "state");
        const path = join(parent, "counts.json");
        let now = NOW.getTime();
        const logs: string[] = [];
        try {
          if (condition !== "missing-parent") mkdirSync(parent);
          if (condition === "read-only") chmodSync(parent, 0o555);
          const prefix = "ASKRIGOR_RESEARCH_" + feature.toUpperCase();
          const env = { [prefix]: "on", [prefix + "_KEY_FILE"]: "fake-key",
            [prefix + "_DAILY_CAP_USD"]: "3",
            ...(condition === "no-file" ? {} : { [prefix + "_STATE_FILE"]: path }) };
          const readFile = vi.fn((file: string) => file === "fake-key" ? "synthetic-credential-for-atlas" : readFileSync(file, "utf8"));
          const writeFile = vi.fn((file: string, content: string) => {
            if (existsSync(parent) && !(statSync(parent).mode & 0o222))
              throw Object.assign(Error("synthetic EACCES"), { code: "EACCES" });
            replaceFile(file, content);
          });
          const client: ResearchPlannerClient = { beta: { messages: { create: vi.fn(async () => ({
            id: "synthetic", model: "claude-opus-5-5", stop_reason: "end_turn",
            content: [
              { type: "server_tool_use", id: "search", name: "web_search", input: { query: "seed oil" } },
              { type: "text", text: JSON.stringify(feature === "planner" ? {
                about: "Compare seed oil and tea.", steering_choice: "none",
                tasks: [{ task: "Read the comparison", kind: "study_search", could_change: "conclusion", sources: 2 }],
              } : { gaps: [] }) },
            ],
            usage: { input_tokens: 15000, output_tokens: 0, cache_creation_input_tokens: 0,
              cache_read_input_tokens: 0, server_tool_use: { web_search_requests: 1, web_fetch_requests: 0 } },
          } as unknown as Anthropic.Beta.BetaMessage)) } } };
          const deps = { env, now: () => now, readFile, writeFile, client: () => client, log: (line: string) => logs.push(line) };
          const planner = feature === "planner" ? createResearchPlanner(deps) : undefined;
          const reviewer = feature === "reviewer" ? createResearchReviewer(deps) : undefined;
          const running = (planner ?? reviewer)!;
          expect(running.enabled).toBe(true);
          const row = () => ownerCreditRowsFromEnv({
            gemini: false, aiBudgetLeftNanoUsd: null, videoSecondsLeft: null,
            meaningJudge: { on: false, dailyCapUsd: null },
            researchPlanner: { on: planner !== undefined, dailyCapUsd: planner?.dailyCapUsd ?? null, usedUsd: planner?.spentTodayUsd?.() ?? null },
            researchReviewer: { on: reviewer !== undefined, dailyCapUsd: reviewer?.dailyCapUsd ?? null, usedUsd: reviewer?.spentTodayUsd?.() ?? null },
            youtube: false, ownerLibrary: false, redditReader: false,
          }, env).find(r => r.id === "credit-" + feature)!;
          const checkRead = (used: string) => {
            const writes = writeFile.mock.calls.length, reads = readFile.mock.calls.length;
            expect(row().forYou).toContain(used + " used or reserved");
            expect(writeFile).toHaveBeenCalledTimes(writes);
            expect(readFile).toHaveBeenCalledTimes(reads);
          };
          // Initially nothing spent, even in the absence of a configured state file.
          checkRead("$0.00");
          const calls = condition === "stale" ? 3 : 1;
          for (let i = 0; i < calls; i++) {
            const source = { asked: "Compare seed oil and tea " + i, researchTarget: "Compare seed oil and tea " + i, quickAnswer: "The comparison was not measured.", claims: [] };
            const pending = planner ? planner.plan(source, "account-" + i) :
              reviewer!.review({ ...source, answer: "The comparison was not measured." }, "account-" + i);
            // The in-flight reservation is part of the same running total.
            checkRead("$" + (i * 0.07 + (planner ? 0.12 : 0.5)).toFixed(2));
            const call = await pending;
            expect(call.costUsd).toBeCloseTo(0.07, 9);
            if (i === 0 && condition === "stale") chmodSync(parent, 0o555);
          }
          expect(client.beta.messages.create).toHaveBeenCalledTimes(calls);
          if (condition === "stale" || condition === "writable") {
            expect(JSON.parse(readFileSync(path, "utf8")).spent_usd).toBeCloseTo(0.07, 9);
          } else expect(existsSync(path)).toBe(false);
          expect(logs.includes("state_write_failed")).toBe(["missing-parent", "read-only", "stale"].includes(condition));
          checkRead(condition === "stale" ? "$0.21" : "$0.07");
          now += 24 * 60 * 60 * 1000;
          checkRead("$0.00");
        } finally {
          if (existsSync(parent)) chmodSync(parent, 0o755);
          rmSync(dir, { recursive: true, force: true });
        }
      });
    }
  }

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
      meaningJudge: { on: false, dailyCapUsd: null }, researchPlanner: { on: true, dailyCapUsd: 3, usedUsd: null },
      researchReviewer: { on: false, dailyCapUsd: null, usedUsd: null }, youtube: false, ownerLibrary: false, redditReader: false,
    };
    const words = (cap: number, spent: number) => ownerCreditRowsFromEnv(
      { ...input, researchPlanner: { on: true, dailyCapUsd: cap, usedUsd: spent } }, {},
    ).find(row => row.id === "credit-planner")!.forYou;
    for (const [cap, spent] of [[3, 2.4], [6, 4.8], [7, 5.6], [2, 1.6]]) {
      expect(words(cap!, spent!)).toMatch(/^Low:/);
      expect(words(cap!, spent! - 0.000000001)).toMatch(/^Available:/);
    }
    expect(words(3, 0.01)).toBe("Available: $2.99 remaining; $0.01 used or reserved of $3.00.");
    expect(words(3, 2.99)).toBe("Low: $0.01 remaining; $2.99 used or reserved of $3.00.");
    expect(words(3, 0.375)).toBe("Available: $2.62 remaining; $0.38 used or reserved of $3.00.");
    expect(words(3, 0.37245)).toBe("Available: $2.63 remaining; $0.37 used or reserved of $3.00.");
    expect(words(3, 2.996)).toBe("Low: less than $0.01 remaining; $3.00 used or reserved of $3.00.");
    expect(words(3, 2.994999999)).toBe("Low: less than $0.01 remaining; $2.99 used or reserved of $3.00.");
    expect(words(3, 2.995)).toBe("Low: less than $0.01 remaining; $3.00 used or reserved of $3.00.");
    // Rounding may display the same cents on either side of 80%, never merge their exact statuses.
    expect(words(3, 2.399999999)).toBe("Available: $0.60 remaining; $2.40 used or reserved of $3.00.");
    expect(words(3, 2.4)).toBe("Low: $0.60 remaining; $2.40 used or reserved of $3.00.");
    expect(words(3, 3)).toBe("Exhausted: $0.00 remaining; $3.00 used or reserved of $3.00.");
    expect(words(3, 0.004)).toContain("less than $0.01 used");
    // All half-cent steps, including fractional-cent caps: displayed dollar figures
    // add up when both components are numeric; statuses still use exact nano-units.
    for (const cap of [3, 3.005]) {
      for (let halfCents = 0; halfCents <= cap * 200 + 2; halfCents++) {
        const spent = halfCents / 200;
        const line = words(cap, spent);
        const amounts = line.match(/: \$(\d+\.\d{2}) remaining; \$(\d+\.\d{2}) used or reserved of \$(\d+\.\d{2})\./);
        if (amounts && spent <= cap) {
          const cents = amounts.slice(1).map(s => Math.round(Number(s) * 100));
          expect(cents[0]! + cents[1]!, line).toBe(cents[2]);
        }
        const expected = spent >= cap ? "Exhausted" : 5 * Math.round(spent * 1e9) >= 4 * Math.round(cap * 1e9) ? "Low" : "Available";
        expect(line, `${cap}/${spent}`).toMatch(new RegExp("^" + expected + ":"));
      }
    }
    const video = ownerCreditRowsFromEnv({
      gemini: true, aiBudgetLeftNanoUsd: null, videoSecondsLeft: 23600,
      meaningJudge: { on: false, dailyCapUsd: null }, researchPlanner: { on: false, dailyCapUsd: null, usedUsd: null },
      researchReviewer: { on: false, dailyCapUsd: null, usedUsd: null }, youtube: false, ownerLibrary: false, redditReader: false,
    }, {});
    expect(video[0]?.id).toBe("credit-gemini-video");
    expect(video[0]?.forYou).toBe("Available: 6 hours 33 minutes 20 seconds remaining; 1 hour 26 minutes 40 seconds used or reserved of 8 hours.");

  });

  it("only describes displayed amounts in the planner, reviewer, and scout limits", () => {
    const input = {
      gemini: false, aiBudgetLeftNanoUsd: null, videoSecondsLeft: null,
      meaningJudge: { on: false, dailyCapUsd: null }, researchPlanner: { on: false, dailyCapUsd: null, usedUsd: null },
      researchReviewer: { on: false, dailyCapUsd: null, usedUsd: null }, youtube: false, ownerLibrary: false, redditReader: false,
    };
    const noAmountDescriptions = /Today’s recorded spending|Today’s spending recorded|including money set aside|rounded to cents|these numbers|what these searches would cost/i;
    for (const [state, env] of [
      [{ on: false, dailyCapUsd: null, usedUsd: null }, {}],
      [{ on: true, dailyCapUsd: 3, usedUsd: null }, {}],
      [{ on: true, dailyCapUsd: 0, usedUsd: 0 }, {}],
      [{ on: true, dailyCapUsd: null, usedUsd: 1 }, {}],
      [{ on: true, dailyCapUsd: 3, usedUsd: -1 }, {}],
      [{ on: false, dailyCapUsd: null, usedUsd: null }, { ASKRIGOR_RESEARCH_PLANNER: "on", ASKRIGOR_RESEARCH_REVIEWER: "on" }],
    ] as const) {
      const rows = ownerCreditRowsFromEnv({ ...input, researchPlanner: state, researchReviewer: state }, env);
      for (const id of ["credit-planner", "credit-reviewer"]) {
        const row = rows.find(r => r.id === id)!;
        expect(row.forYou).not.toContain("used or reserved of");
        expect(row.limit, id + ": " + row.forYou).not.toMatch(noAmountDescriptions);
      }
    }
    for (const [gemini, aiBudgetLeftNanoUsd] of [[false, null], [true, null], [true, -Infinity]] as const) {
      const row = ownerCreditRowsFromEnv({ ...input, gemini, aiBudgetLeftNanoUsd }, {}).find(r => r.id === "credit-gemini-scout")!;
      expect(row.forYou).not.toContain("used or reserved of");
      expect(row.limit).not.toMatch(noAmountDescriptions);
      expect(row.limit).toContain("Google AI Studio");
    }
    const state = { on: true, dailyCapUsd: 3, usedUsd: 1 };
    const rows = ownerCreditRowsFromEnv({ ...input, gemini: true, aiBudgetLeftNanoUsd: 1,
      researchPlanner: state, researchReviewer: state }, {});
    for (const id of ["credit-planner", "credit-reviewer", "credit-gemini-scout"]) {
      const row = rows.find(r => r.id === id)!;
      expect(row.forYou).toContain("used or reserved of");
      expect(row.limit).toContain("rounded to cents");
    }
  });

  it("shows only dollars and cents for a Gemini allowance with one nano-dollar left", () => {
    const input = {
      gemini: true, aiBudgetLeftNanoUsd: 1, videoSecondsLeft: null,
      meaningJudge: { on: false, dailyCapUsd: null }, researchPlanner: { on: false, dailyCapUsd: null, usedUsd: null },
      researchReviewer: { on: false, dailyCapUsd: null, usedUsd: null }, youtube: false, ownerLibrary: false, redditReader: false,
    };
    const scout = (left: number) => ownerCreditRowsFromEnv({ ...input, aiBudgetLeftNanoUsd: left }, {})
      .find(row => row.id === "credit-gemini-scout")!;
    expect(scout(1).forYou).toBe("Low: less than $0.01 remaining; $50.00 used or reserved of $50.00.");
    expect(scout(0).forYou).toBe("Exhausted: $0.00 remaining; $50.00 used or reserved of $50.00.");
    expect(scout(1).limit).toContain("rounded to cents");
    expect(scout(49_625_000_000).forYou).toBe("Available: $49.62 remaining; $0.38 used or reserved of $50.00.");
  });

  it("distinguishes a planner switched on but unable to start from an off planner", () => {
    const env = { ASKRIGOR_RESEARCH_PLANNER: "on", ASKRIGOR_RESEARCH_PLANNER_KEY_FILE: "fake-key" };
    const credit = (settings: NodeJS.ProcessEnv, otherDailyCapUsd = 0, keyReadable = true) => {
      const planner = createResearchPlanner({ env: settings, otherDailyCapUsd,
        readFile: () => { if (!keyReadable) throw Error("synthetic failure"); return "synthetic-credential-for-atlas"; },
        client: () => ({ beta: { messages: { create: () => { throw Error("unexpected model call"); } } } }), log: () => {} });
      return ownerCreditRowsFromEnv({
        gemini: false, aiBudgetLeftNanoUsd: null, videoSecondsLeft: null,
        meaningJudge: { on: false, dailyCapUsd: null },
        researchPlanner: { on: planner.enabled, dailyCapUsd: planner.dailyCapUsd ?? null, usedUsd: planner.spentTodayUsd?.() ?? null },
        researchReviewer: { on: false, dailyCapUsd: null, usedUsd: null }, youtube: false, ownerLibrary: false, redditReader: false,
      }, settings).find(r => r.id === "credit-planner")!;
    };
    expect(credit({ ...env, ASKRIGOR_RESEARCH_PLANNER: "off" }).forYou).toBe("Off. No current spending allowance.");
    for (const row of [credit(env, 3), credit(env, 0, false),
      credit({ ...env, ASKRIGOR_RESEARCH_PLANNER_EFFORT: "invalid" })]) {
      expect(row.forYou).toBe("The switch is on, but the planner is unavailable. Check its setup and the combined daily spending limits.");
      expect(row.limit).not.toContain("rounded to cents");
    }
    expect(credit(env).forYou).toBe("Available: $3.00 remaining; $0.00 used or reserved of $3.00.");
  });

  it("uses the real reviewer's enabled state and cap, including off and zero-cap cases", () => {
    const input = {
      gemini: false, aiBudgetLeftNanoUsd: null, videoSecondsLeft: null,
      meaningJudge: { on: false, dailyCapUsd: null }, researchPlanner: { on: false, dailyCapUsd: null, usedUsd: null },
      youtube: false, ownerLibrary: false, redditReader: false,
    };
    const env = { ASKRIGOR_RESEARCH_REVIEWER: "on", ASKRIGOR_RESEARCH_REVIEWER_KEY_FILE: "fake-key",
      ASKRIGOR_RESEARCH_REVIEWER_STATE_FILE: "fake-state" };
    const read = vi.fn(() => ledger("2026-09-03", 1));
    const row = (overrides: NodeJS.ProcessEnv, otherDailyCapUsd = 0, keyReadable = true) => {
      const reviewer = createResearchReviewer({ env: { ...env, ...overrides }, otherDailyCapUsd,
        now: () => NOW.getTime(),
        readFile: path => {
          if (path === "fake-key" && keyReadable) return "synthetic-credential-for-atlas";
          if (path === "fake-state") return read();
          throw Error("unreadable");
        },
        client: () => ({ beta: { messages: { create: () => { throw Error("unexpected model call"); } } } }),
        log: () => {},
      });
      if (reviewer.enabled && overrides.ASKRIGOR_RESEARCH_REVIEWER_DAILY_CAP_USD === undefined) {
        expect(reviewer.dailyCapUsd).toBe(DEFAULT_REVIEWER_DAILY_CAP_USD);
      }
      read.mockClear();
      return ownerCreditRowsFromEnv({ ...input, researchReviewer: {
        on: reviewer.enabled, dailyCapUsd: reviewer.enabled ? reviewer.dailyCapUsd ?? null : null,
        usedUsd: reviewer.spentTodayUsd?.() ?? null,
      } }, { ...env, ...overrides }).find(row => row.id === "credit-reviewer")!.forYou;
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

  it("labels an unavailable running aggregate Unknown on either row", () => {
    const rows = ownerCreditRowsFromEnv({
      gemini: false, aiBudgetLeftNanoUsd: null, videoSecondsLeft: null,
      meaningJudge: { on: false, dailyCapUsd: null },
      researchPlanner: { on: true, dailyCapUsd: 3, usedUsd: null },
      researchReviewer: { on: true, dailyCapUsd: 3, usedUsd: null },
      youtube: false, ownerLibrary: false, redditReader: false,
    }, {});
    expect(rows.filter(r => r.id === "credit-planner" || r.id === "credit-reviewer").map(r => r.forYou))
      .toEqual(Array(2).fill("Unknown: AskRigor could not read today’s spending."));
  });

  it("describes only the meaning judge configured limit, not spending numbers the row cannot read", () => {
    const input = {
      gemini: false, aiBudgetLeftNanoUsd: null, videoSecondsLeft: null,
      researchPlanner: { on: false, dailyCapUsd: null, usedUsd: null }, researchReviewer: { on: false, dailyCapUsd: null, usedUsd: null },
      youtube: false, ownerLibrary: false, redditReader: false,
    };
    const judge = (on: boolean, dailyCapUsd: number | null) =>
      ownerCreditRowsFromEnv({ ...input, meaningJudge: { on, dailyCapUsd } }, {})
        .find(row => row.id === "credit-meaning-judge")!;
    expect(judge(true, 2).forYou).toBe("Unknown: AskRigor cannot read the total spent today for this feature.");
    expect(judge(true, 2).limit).toBe("Daily spending limit: $2.00. This is AskRigor’s configured limit, not the amount spent or a provider balance.");
    expect(judge(true, null).limit).toBe("Daily spending limit unknown.");
    expect(judge(true, 0).forYou).toBe("No daily allowance configured; nothing can be spent.");
    expect(judge(true, 0).limit).toBe("No daily spending allowance configured.");
    expect(judge(false, null).forYou).toBe("Off.");
    expect(judge(false, null).limit).toBe("No current spending allowance while off.");
    expect(judge(false, 2).limit).toBe(judge(false, null).limit);
  });

  it("shows explicitly separate pools, labels local values and never claims provider balance", () => {
    const rows = ownerCreditRowsFromEnv({
      gemini: true, aiBudgetLeftNanoUsd: 1_000_000_000, videoSecondsLeft: 0,
      meaningJudge: { on: true, dailyCapUsd: 2 }, researchPlanner: { on: true, dailyCapUsd: 3, usedUsd: 2.8 },
      researchReviewer: { on: true, dailyCapUsd: DEFAULT_REVIEWER_DAILY_CAP_USD, usedUsd: 4 }, youtube: true, ownerLibrary: true, redditReader: true,
    }, {
      ASKRIGOR_RESEARCH_PLANNER_STATE_FILE: "synthetic-planner",
      ASKRIGOR_RESEARCH_REVIEWER: "on",
      ASKRIGOR_RESEARCH_REVIEWER_STATE_FILE: "synthetic-reviewer",
    });
    const byId = new Map(rows.map(row => [row.id, row]));
    expect(rows.slice(0, 4).map(row => row.id)).toEqual(["credit-planner", "credit-reviewer", "credit-gemini-scout", "credit-gemini-video"]);
    expect(rows).toHaveLength(13);
    for (const id of ["credit-apify", "credit-development", "credit-user-app", "credit-user-balance"]) expect(byId.has(id)).toBe(false);
    expect(byId.get("credit-claude-provider")?.limit).toContain("Anthropic Console");
    expect(byId.get("credit-youtube")?.forYou).toContain("Google Cloud Console");
    expect(byId.get("credit-openalex")?.forYou).toContain("no fresh, valid");
    expect(byId.get("credit-openalex")?.limit).toContain("Purchased-credit settlement is not active.");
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
