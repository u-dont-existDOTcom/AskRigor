import { readFile } from "node:fs/promises";
import { withoutGuidanceField } from "../apps/research-mcp/src/tool-result.js";
// Owner answers 413a and 412a, and promise P90 (24 November 2026): three changes to research, each behind a switch of its
// own, and a test window that turns any of them on for one dev account for at most two hours, in memory only, so the same
// question can be asked with the change and without it. Off by default: every text and result is then as before. Owner
// answer 416a (27 November 2026) adds a fourth, the closing comparison's, which a window may leave out.
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import {
  InMemoryResearchContributorAccessStore,
  RESEARCH_USE_NOTICE_VERSION,
  ResearchContributorAccessService,
} from "@askrigor/evidence-repository";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CLAIMS_ON_THE_MENU } from "../apps/research-mcp/src/claim-accounting.js";
import {
  claimAccountingModeFromEnv, closingComparisonModeFromEnv, fullProtocolModeFromEnv, geminiFinalCheckModeFromEnv, hrpCoreModeFromEnv, planIndirectModeFromEnv
} from "../apps/research-mcp/src/config.js";
import { registerTools, type RegisterToolsOptions } from "../apps/research-mcp/src/register-tools.js";
import { manageResearchAccessInputSchema, manageResearchAccessOutputSchema, plainAnswerRequest }
  from "../apps/research-mcp/src/research-contributor-access-tool.js";
import {
  RESEARCH_SWITCH_MODES,
  RESEARCH_TRIAL_MAX_MINUTES,
  TRIAL_OFF_NOTHING_CHANGED,
  createResearchTrialWindows,
  researchSwitchMode,
  researchTrialInputSchema,
  researchTrialText,
  switchHolds,
  type ResearchTrialWindows,
} from "../apps/research-mcp/src/research-trial.js";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const START = Date.parse("2026-11-24T10:00:00Z");
const MINUTE = 60_000;

describe("the research switches' modes", () => {
  it("are off, trial, dev or on, and off for anything else", () => {
    expect(RESEARCH_SWITCH_MODES).toEqual(["off", "trial", "dev", "on"]);
    for (const mode of RESEARCH_SWITCH_MODES) expect(researchSwitchMode(` ${mode} `)).toBe(mode);
    for (const other of [undefined, "", " ", "ON", "true", "1", "enabled", "shadow", "trial,dev"]) {
      expect(researchSwitchMode(other)).toBe("off");
    }
    vi.stubEnv("ASKRIGOR_CLAIM_ACCOUNTING", "dev");
    vi.stubEnv("ASKRIGOR_HRP_CORE", "trial");
    vi.stubEnv("ASKRIGOR_PLAN_INDIRECT", "on");
    vi.stubEnv("ASKRIGOR_FULL_PROTOCOL", "trial");
    vi.stubEnv("ASKRIGOR_GEMINI_FINAL_CHECK", "trial");
    expect([claimAccountingModeFromEnv(), hrpCoreModeFromEnv(), planIndirectModeFromEnv()]).toEqual(["dev", "trial", "on"]);
    expect(fullProtocolModeFromEnv()).toBe("trial");
    expect(geminiFinalCheckModeFromEnv()).toBe("trial");
    vi.stubEnv("ASKRIGOR_CLAIM_ACCOUNTING", "yes");
    vi.stubEnv("ASKRIGOR_HRP_CORE", "");
    vi.stubEnv("ASKRIGOR_PLAN_INDIRECT", "ON");
    vi.stubEnv("ASKRIGOR_FULL_PROTOCOL", "ON");
    vi.stubEnv("ASKRIGOR_GEMINI_FINAL_CHECK", "ON");
    expect([claimAccountingModeFromEnv(), hrpCoreModeFromEnv(), planIndirectModeFromEnv()]).toEqual(["off", "off", "off"]);
    expect(fullProtocolModeFromEnv()).toBe("off");
    vi.stubEnv("ASKRIGOR_CLOSING_COMPARISON", "trial");
    expect(closingComparisonModeFromEnv()).toBe("trial");
    vi.stubEnv("ASKRIGOR_CLOSING_COMPARISON", "enabled");
    expect(closingComparisonModeFromEnv()).toBe("off");
    vi.stubEnv("ASKRIGOR_CLOSING_COMPARISON", "");
    expect(closingComparisonModeFromEnv()).toBe("off");
    expect(geminiFinalCheckModeFromEnv()).toBe("off");
  });

  it("hold for an account by mode, whether it is a dev account, and its window", () => {
    for (const dev of [false, true]) {
      for (const inTrial of [false, true]) {
        expect(switchHolds("off", dev, inTrial)).toBe(false);
        expect(switchHolds("on", dev, inTrial)).toBe(true);
        expect(switchHolds("dev", dev, inTrial)).toBe(dev);
        expect(switchHolds("trial", dev, inTrial)).toBe(dev && inTrial);
      }
    }
  });
});

describe("a dev account's test window", () => {
  it("says that computing facts from the paper's own tables is off when no trial window runs", () => {
    const text = researchTrialText({ claimAccounting: "off", hrpCore: "off", indirectEvidence: "off",
      fullProtocol: "off", closingComparison: "off", geminiFinalCheck: "off", evidenceMatch: "off", healthDeclaration: "off", tableFacts: "trial" }, undefined);
    expect(text).toContain("checking printed percentages and calculating figures from AI-selected table cells is off, with no window");
  });

  it("runs for 1 to 120 whole minutes, for the account it was set on alone, and ends at once with 0", () => {
    let at = START;
    const windows = createResearchTrialWindows(() => at);
    expect(windows.window("account-a")).toBeUndefined();
    expect(windows.set("account-a", { claimAccounting: true, hrpCore: false, indirectEvidence: false, minutes: 30 }))
      .toEqual({ claimAccounting: true, hrpCore: false, indirectEvidence: false, fullProtocol: false, closingComparison: false, geminiFinalCheck: false,
        evidenceMatch: false, tableFacts: false, healthDeclaration: false, until: START + 30 * MINUTE });
    expect(windows.window("account-a")).toEqual({ claimAccounting: true, hrpCore: false, indirectEvidence: false,
      fullProtocol: false, closingComparison: false, geminiFinalCheck: false, evidenceMatch: false, tableFacts: false, healthDeclaration: false,
      until: START + 30 * MINUTE });
    expect(windows.window("account-b")).toBeUndefined();
    at += 30 * MINUTE - 1;
    expect(windows.window("account-a")).toBeDefined();
    at += 1;
    expect(windows.window("account-a")).toBeUndefined();
    windows.set("account-a", { claimAccounting: false, hrpCore: true, indirectEvidence: true, minutes: 1 });
    expect(windows.window("account-a")).toMatchObject({ claimAccounting: false, hrpCore: true });
    expect(windows.set("account-a", { claimAccounting: true, hrpCore: true, indirectEvidence: true, minutes: 0 })).toBeUndefined();
    expect(windows.window("account-a")).toBeUndefined();
    for (const minutes of [-1, 121, 2.5, Number.NaN]) {
      expect(() => windows.set("account-a", { claimAccounting: true, hrpCore: true, indirectEvidence: true, minutes })).toThrow(RangeError);
    }
    expect(windows.window("account-a")).toBeUndefined();
  });

  it("keeps its start when it is set again while it runs, so it never passes two hours", () => {
    let at = START;
    const windows = createResearchTrialWindows(() => at);
    windows.set("account-a", { claimAccounting: true, hrpCore: false, indirectEvidence: false, minutes: 100 });
    at += 60 * MINUTE;
    // Set again for longer, and with the other switch on: at most two hours after it began.
    expect(windows.set("account-a", { claimAccounting: false, hrpCore: true, indirectEvidence: true, closingComparison: true,
      minutes: RESEARCH_TRIAL_MAX_MINUTES }))
      .toEqual({ claimAccounting: false, hrpCore: true, indirectEvidence: true, closingComparison: true, fullProtocol: false, geminiFinalCheck: false,
        evidenceMatch: false, tableFacts: false, healthDeclaration: false, until: START + 120 * MINUTE });
    at += 59 * MINUTE;
    expect(windows.set("account-a", { claimAccounting: true, hrpCore: true, indirectEvidence: true, minutes: 90 }))
      .toMatchObject({ until: START + 120 * MINUTE });
    // Set again for less, it ends sooner; after it ended, a new one has a start of its own.
    expect(windows.set("account-a", { claimAccounting: true, hrpCore: true, indirectEvidence: true, minutes: 0 })).toBeUndefined();
    expect(windows.set("account-a", { claimAccounting: true, hrpCore: true, indirectEvidence: true, minutes: 90 }))
      .toMatchObject({ until: at + 90 * MINUTE });
    at += 5 * MINUTE;
    expect(windows.set("account-a", { claimAccounting: true, hrpCore: true, indirectEvidence: true, minutes: 10 }))
      .toMatchObject({ until: at + 10 * MINUTE });
  });

  it("leaves memory when it ends, and a new process starts with none", () => {
    vi.useFakeTimers({ now: START });
    const windows = createResearchTrialWindows();
    windows.set("account-a", { claimAccounting: true, hrpCore: true, indirectEvidence: true, minutes: 10 });
    windows.set("account-a", { claimAccounting: true, hrpCore: false, indirectEvidence: false, minutes: 20 });
    // One timer for the account, however often the window is set.
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(19 * MINUTE);
    expect(windows.window("account-a")).toMatchObject({ hrpCore: false });
    vi.advanceTimersByTime(2 * MINUTE);
    expect(windows.window("account-a")).toBeUndefined();
    expect(vi.getTimerCount()).toBe(0);
    windows.set("account-a", { claimAccounting: true, hrpCore: true, indirectEvidence: true, minutes: 10 });
    expect(createResearchTrialWindows().window("account-a")).toBeUndefined();
    windows.set("account-a", { claimAccounting: true, hrpCore: true, indirectEvidence: true, minutes: 0 });
    expect(vi.getTimerCount()).toBe(0);
  });
});

const AGREEMENT = {
  noticeVersion: RESEARCH_USE_NOTICE_VERSION,
  eligibleDeidentifiedResearchContributionRequired: true as const,
  prohibitedPrivateAndRawContentExcluded: true as const,
  proposalReviewAndNoAuthorityAcknowledged: true as const,
  paidPrivateAlternativeAcknowledged: true as const,
};
type Result = CallToolResult & { structuredContent?: Record<string, unknown> };
const words = (result: Result): string => result.content.map((block) => block.type === "text" ? block.text : "").join("\n");
/** The tool's own text, before the copy of the structured content that apps reading only text get. */
const said = (result: Result): string => (result.content[0] as { text: string }).text;

async function tool(modes: { claims?: string; core?: string; indirect?: string; full?: string; comparison?: string; gemini?: string; health?: string; panel?: string } = {},
  windows: ResearchTrialWindows = createResearchTrialWindows()) {
  vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", "research-trial-test-secret-0123456789abcdef");
  vi.stubEnv("ASKRIGOR_CLAIM_ACCOUNTING", modes.claims ?? "");
  vi.stubEnv("ASKRIGOR_HRP_CORE", modes.core ?? "");
  vi.stubEnv("ASKRIGOR_PLAN_INDIRECT", modes.indirect ?? "");
  vi.stubEnv("ASKRIGOR_FULL_PROTOCOL", modes.full ?? "");
  vi.stubEnv("ASKRIGOR_CLOSING_COMPARISON", modes.comparison ?? "");
  vi.stubEnv("ASKRIGOR_HEALTH_DECLARATION", modes.health ?? "");
  vi.stubEnv("ASKRIGOR_GEMINI_FINAL_CHECK", modes.gemini ?? "off");
  vi.stubEnv("ASKRIGOR_CHECKED_DRAFT_PANEL_ANSWER", modes.panel ?? "off");
  const service = new ResearchContributorAccessService({ store: new InMemoryResearchContributorAccessStore(),
    identitySecret: new TextEncoder().encode("synthetic-research-identity-secret-with-at-least-thirty-two-bytes") });
  for (const subject of ["auth0|dev", "auth0|dev2", "auth0|person"]) await service.acceptFreeContributor(subject, AGREEMENT);
  vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", ["auth0|dev", "auth0|dev2"].map((subject) => service.accountKeyForSubject(subject)).join(","));
  const handlers = new Map<string, (input: unknown, extra?: unknown) => Promise<CallToolResult>>();
  registerTools({ registerTool: (name: string, _config: unknown, execute: (input: unknown, extra?: unknown) => Promise<CallToolResult>) => {
    handlers.set(name, execute);
  } } as unknown as McpServer, { researchAccessRequired: true, mcpSurface: "/mcp", researchContributorAccessService: service,
    researchTrialWindows: windows } satisfies RegisterToolsOptions);
  const call = async (input: Record<string, unknown>, subject = "auth0|dev"): Promise<Result> =>
    await handlers.get("manage_research_access")!(input, { authInfo: { token: "t", clientId: "c", scopes: ["research:use"],
      expiresAt: Math.floor(Date.now() / 1_000) + 60, extra: { subject } } }) as Result;
  const set = (researchTrial: unknown, subject?: string) => call({ action: "set_research_trial", later_inputs: { researchTrial } }, subject);
  const research = (name: string, input: unknown, subject = "auth0|dev") =>
    handlers.get(name)!(input, { authInfo: { token: "t", clientId: "c", scopes: ["research:use"],
      expiresAt: Math.floor(Date.now() / 1_000) + 60, extra: { subject } } }) as Promise<Result>;
  return { call, set, service, windows, research };
}
const ON = { claimAccounting: true, hrpCore: true, indirectEvidence: true, fullProtocol: true, minutes: 30 };

describe("set_research_trial", () => {
  it("W185: a leftover same-depth environment value and old window field are inert", async () => {
    const { set } = await tool({ claims: "trial" }, createResearchTrialWindows(() => START));
    vi.stubEnv("ASKRIGOR_SAME_DEPTH", "off");
    const before = await set(ON);
    expect(before.isError).not.toBe(true);
    for (const mode of ["trial", "dev", "on", "bad value"]) {
      vi.stubEnv("ASKRIGOR_SAME_DEPTH", mode);
      expect(JSON.stringify(await set({ ...ON, sameDepth: true }))).toBe(JSON.stringify(before));
    }
    const off = await tool({}, createResearchTrialWindows(() => START));
    const noWindow = await off.set(ON);
    expect(noWindow.isError).toBe(true);
  });


  it("says what is on and until when, that a restart ends it, and that it is for a test round", async () => {
    let at = START;
    const { set } = await tool({ claims: "trial", core: "trial", indirect: "trial", full: "trial" },
      createResearchTrialWindows(() => at));
    const opened = await set({ claimAccounting: true, hrpCore: false, indirectEvidence: true, fullProtocol: true, minutes: 45 });
    expect(opened.isError, words(opened)).not.toBe(true);
    expect(opened.structuredContent).toEqual({ ok: true,
      researchTrial: { claimAccounting: true, hrpCore: false, indirectEvidence: true, fullProtocol: true, closingComparison: false, healthDeclaration: false,
        until: "2026-11-24T10:45:00.000Z" } });
    const text = words(opened);
    for (const part of ["Test window for this dev account, for a test round, until 10:45 UTC (2026-11-24T10:45:00.000Z)",
      "the menu's accounting of the quick answer's claims is on; HRP's core with the registration of the quick answer is off; " +
      "AskRigor's own plan reaching for evidence one step away is on; the full-protocol line in AskRigor's first result is on; " +
      "the closing comparison's count of what was read and the paper's sentence is off, by this server's own setting (off), " +
      "which a window does not change; " +
      "the health-and-safety declaration with the planner's opening for any field is off, by this server's own setting (off), which a window does not change.",
      "0 minutes ends it now", "a restart of AskRigor's server ends it too", "at most 120 minutes after it"]) {
      expect(text).toContain(part);
    }
    const legacyInput = { claimAccounting: true, hrpCore: false, indirectEvidence: true, minutes: 45 };
    expect(researchTrialInputSchema.parse(legacyInput).fullProtocol).toBe(false);
    const legacy = await set(legacyInput);
    expect(legacy.isError, words(legacy)).not.toBe(true);
    expect(legacy.structuredContent?.researchTrial).toMatchObject({ fullProtocol: false, closingComparison: false });
    at += 10 * MINUTE;
    const ended = await set({ claimAccounting: true, hrpCore: true, indirectEvidence: true, minutes: 0 });
    expect(ended.structuredContent).toEqual({ ok: true,
      researchTrial: { claimAccounting: false, hrpCore: false, indirectEvidence: false, fullProtocol: false, closingComparison: false, healthDeclaration: false, until: null } });
    expect(said(ended)).toBe("No test window runs for this dev account now: the menu's accounting of the quick answer's " +
      "claims is off, with no window; HRP's core with the registration of the quick answer is off, with no window; " +
      "AskRigor's own plan reaching for evidence one step away is off, with no window; " +
      "the full-protocol line in AskRigor's first result is off, with no window; the closing comparison's count of what was read and " +
      "the paper's sentence is off, by this server's own setting (off), which a window does not change; " +
      "the health-and-safety declaration with the planner's opening for any field is off, by this server's own setting (off), which a window does not change.");
  });

  it("says of a switch the server sets itself that the window does not change it", async () => {
    const until = START + 30 * MINUTE;
    const window = { claimAccounting: true, hrpCore: true, indirectEvidence: true, closingComparison: true, fullProtocol: true, geminiFinalCheck: false, evidenceMatch: false, tableFacts: false, healthDeclaration: false, until };
    expect(researchTrialText({ claimAccounting: "trial", hrpCore: "off", indirectEvidence: "trial", closingComparison: "trial", fullProtocol: "trial", geminiFinalCheck: "off", evidenceMatch: "off", tableFacts: "off", healthDeclaration: "off" },
      window)).toContain("claims is on; HRP's core with the registration of the quick answer is off, by this server's own " +
      "setting (off), which a window does not change; AskRigor's own plan reaching for evidence one step away is on; " +
      "the full-protocol line in AskRigor's first result is on; the closing comparison's count of what was read and the " +
      "paper's sentence is on; " +
      "the health-and-safety declaration with the planner's opening for any field is off, by this server's own setting (off), which a window does not change.");
    expect(researchTrialText({ claimAccounting: "on", hrpCore: "trial", indirectEvidence: "off", closingComparison: "dev", fullProtocol: "trial", geminiFinalCheck: "off", evidenceMatch: "off", tableFacts: "off", healthDeclaration: "off" },
      { ...window, claimAccounting: false, hrpCore: false }))
      .toContain("claims is on, by this server's own setting (on), which a window does not change; HRP's core with the " +
        "registration of the quick answer is off; AskRigor's own plan reaching for evidence one step away is off, by this " +
        "server's own setting (off), which a window does not change; the full-protocol line in AskRigor's first result is on; " +
        "the closing comparison's count of what was read and the paper's sentence is on, by this server's own setting (dev), " +
        "which a window does not change; " +
      "the health-and-safety declaration with the planner's opening for any field is off, by this server's own setting (off), which a window does not change.");
    const { set } = await tool({ claims: "trial", core: "dev" });
    expect((await set({ claimAccounting: true, hrpCore: false, indirectEvidence: true, minutes: 5 })).structuredContent).toMatchObject({
      researchTrial: { claimAccounting: true, hrpCore: true, indirectEvidence: false } });
  });

  it("refuses another account, a call without its input or with it on another action, and a server with no trial mode", async () => {
    const { call, set, windows, service } = await tool({ claims: "trial", core: "trial" });
    const person = await set(ON, "auth0|person");
    expect(person.isError).toBe(true);
    expect(person.structuredContent).toMatchObject({ ok: false, error: { code: "dev_account_required" } });
    for (const input of [{ action: "set_research_trial" }, { action: "inspect", later_inputs: { researchTrial: ON } },
      { action: "list_calls", later_inputs: { researchTrial: ON } }]) {
      expect((await call(input)).structuredContent).toMatchObject({ ok: false, error: { code: "invalid_request",
        message: "later_inputs.researchTrial goes only with action set_research_trial, which needs it." } });
    }
    for (const wrong of [{ ...ON, minutes: 121 }, { ...ON, minutes: -1 }, { ...ON, minutes: 2.5 }, { ...ON, minutes: "30" },
      { claimAccounting: true, minutes: 30 }, { claimAccounting: true, hrpCore: true, minutes: 30 }, { ...ON, hrpCore: "yes" },
      { ...ON, indirectEvidence: 1 }, { ...ON, fullProtocol: 1 }, { ...ON, closingComparison: 1 }, { ...ON, other: 1 },
      "on", 30]) {
      const refused = await set(wrong);
      expect(refused.isError, JSON.stringify(wrong)).toBe(true);
      expect(refused._meta?.["askrigor/errorCode"], JSON.stringify(wrong)).toBe("invalid_input");
      expect(words(refused)).toContain("later_inputs.researchTrial");
    }
    for (const subject of ["auth0|dev", "auth0|person"]) expect(windows.window(service.accountKeyForSubject(subject))).toBeUndefined();
    for (const [claims, core, indirect] of [["", "", ""], ["off", "dev", "on"], ["on", "off", "dev"], ["dev", "on", "off"]] as const) {
      const off = await tool({ claims, core, indirect });
      const nothing = await off.set(ON);
      expect(nothing.isError).toBe(true);
      expect(nothing.structuredContent).toEqual({ ok: false, error: { code: "trial_off", message: TRIAL_OFF_NOTHING_CHANGED } });
      expect(said(nothing)).toBe(TRIAL_OFF_NOTHING_CHANGED);
      expect(off.windows.window(off.service.accountKeyForSubject("auth0|dev"))).toBeUndefined();
    }
  });

  it("opens a window while any one switch is in trial mode", async () => {
    for (const modes of [{ claims: "trial" }, { core: "trial" }, { indirect: "trial" }, { full: "trial" }, { comparison: "trial" },
      { gemini: "trial" }, { health: "trial" }]) {
      const { set } = await tool(modes);
      const result = await set({ ...ON, closingComparison: true, geminiFinalCheck: true, healthDeclaration: true });
      expect(result.structuredContent, JSON.stringify(modes)).toMatchObject({ ok: true, researchTrial: {
        claimAccounting: "claims" in modes, hrpCore: "core" in modes, indirectEvidence: "indirect" in modes,
        fullProtocol: "full" in modes, healthDeclaration: "health" in modes, closingComparison: "comparison" in modes,
        ...("gemini" in modes ? { geminiFinalCheck: true } : {}) } });
    }
  });

  it("sets the closing comparison, full-protocol line and Gemini final check in the same window", async () => {
    const { set } = await tool({ comparison: "trial", full: "trial", gemini: "trial" });
    const opened = await set({ ...ON, closingComparison: true, geminiFinalCheck: true });
    expect(opened.structuredContent?.researchTrial).toMatchObject({
      closingComparison: true, fullProtocol: true, geminiFinalCheck: true,
    });
    const updated = await set({ ...ON, fullProtocol: false, geminiFinalCheck: true });
    expect(updated.structuredContent?.researchTrial).toMatchObject({
      closingComparison: false, fullProtocol: false, geminiFinalCheck: true,
    });
  });

  // Owner answer 416a: the closing comparison switch, which a window may leave out, as one set before it did.
  it("takes the closing comparison's switch, and opens a window without it, which is then off", async () => {
    const { set } = await tool({ comparison: "trial" });
    expect((await set(ON)).structuredContent).toEqual({ ok: true, researchTrial: { claimAccounting: false, hrpCore: false,
      indirectEvidence: false, fullProtocol: false, closingComparison: false, healthDeclaration: false, until: expect.any(String) } });
    expect((await set({ ...ON, closingComparison: true })).structuredContent).toMatchObject({ ok: true,
      researchTrial: { claimAccounting: false, closingComparison: true } });
    for (const wrong of [{ ...ON, closingComparison: "yes" }, { ...ON, closingComparison: 1 }, { ...ON, closingComparison: null }]) {
      const refused = await set(wrong);
      expect(refused.isError, JSON.stringify(wrong)).toBe(true);
      expect(refused._meta?.["askrigor/errorCode"], JSON.stringify(wrong)).toBe("invalid_input");
    }
    // In mode dev it holds for every dev account, and a window changes nothing of it.
    const dev = await tool({ comparison: "dev", claims: "trial" });
    expect((await dev.set({ ...ON, closingComparison: false })).structuredContent).toMatchObject({
      researchTrial: { closingComparison: true } });
  });

  it("reports the panel trial and all active switches only in the window result; omitted or false turns it off", async () => {
    const { call, set, windows, service } = await tool({ panel: "trial", claims: "dev", gemini: "dev" },
      createResearchTrialWindows(() => START));
    const account = service.accountKeyForSubject("auth0|dev");
    const before = await call({ action: "inspect" });
    const on = await set({ ...ON, panelAnswer: true });
    expect(on.structuredContent).toMatchObject({ ok: true, researchTrial: {
      panelAnswer: true, claimAccounting: true, geminiFinalCheck: true, until: "2026-11-24T10:30:00.000Z",
    } });
    for (const part of ["giving the checked answer in the panel is on", "the menu's accounting of the quick answer's claims is on",
      "Gemini's final check is on", "only in ChatGPT with AskRigor's ordinary connector, whatever app opened",
      "Where no panel shows, ask for the full answer in chat", "panelAnswer false", "0 minutes ends it now",
      "2026-11-24T10:30:00.000Z"]) expect(said(on)).toContain(part);
    expect(windows.window(account)?.panelAnswer).toBe(true);
    expect(windows.window(service.accountKeyForSubject("auth0|dev2"))).toBeUndefined();
    const after = await call({ action: "inspect" });
    expect(after.structuredContent).not.toHaveProperty("researchTrial");
    expect(said(after)).toBe(said(before));
    expect(said(after)).not.toContain("giving the checked answer in the panel");
    expect((await set(ON)).structuredContent).toMatchObject({ ok: true, researchTrial: { panelAnswer: false } });
    expect(windows.window(account)?.panelAnswer).not.toBe(true);
    expect((await set({ ...ON, panelAnswer: true })).structuredContent?.ok).toBe(true);
    expect((await set({ ...ON, panelAnswer: false })).structuredContent).toMatchObject({ ok: true, researchTrial: { panelAnswer: false } });
    expect((await set({ ...ON, panelAnswer: true, minutes: 0 })).structuredContent).toMatchObject({
      ok: true, researchTrial: { panelAnswer: false, until: null },
    });
    expect(windows.window(account)).toBeUndefined();
    expect((await set({ ...ON, panelAnswer: true }, "auth0|person")).structuredContent).toMatchObject({
      ok: false, error: { code: "dev_account_required" },
    });
    expect(windows.window(service.accountKeyForSubject("auth0|person"))).toBeUndefined();
  });

  it("refuses true with the panel switch off without changing an existing window; old requests still work", async () => {
    const { set, windows, service } = await tool({ claims: "trial", panel: "off" });
    const account = service.accountKeyForSubject("auth0|dev");
    expect((await set(ON)).structuredContent?.ok).toBe(true);
    const saved = windows.window(account);
    for (const value of ["off", "dev", "on", "unknown"]) {
      vi.stubEnv("ASKRIGOR_CHECKED_DRAFT_PANEL_ANSWER", value);
      const refused = await set({ ...ON, claimAccounting: false, panelAnswer: true, minutes: 0 });
      expect(refused.structuredContent).toMatchObject({ ok: false, error: { code: "invalid_request" } });
      expect(windows.window(account)).toEqual(saved);
    }
    expect((await set({ ...ON, panelAnswer: false })).structuredContent?.ok).toBe(true);
    expect((await set(ON)).structuredContent?.ok).toBe(true);
    const noTrials = await tool();
    const refused = await noTrials.set({ ...ON, panelAnswer: true });
    expect(refused.structuredContent).toMatchObject({ ok: false, error: { code: "trial_off" } });
    expect(noTrials.windows.window(noTrials.service.accountKeyForSubject("auth0|dev"))).toBeUndefined();
  });

  it("is a runtime action and result only: the published ones are as they were", () => {
    expect(manageResearchAccessInputSchema.shape.action.options).toContain("set_research_trial");
    expect(Object.keys(manageResearchAccessOutputSchema.shape)).not.toContain("researchTrial");
    expect(Object.keys(manageResearchAccessInputSchema.shape)).not.toContain("researchTrial");
  });
});

describe("a switch in mode trial", () => {
  const asks = async (call: (input: Record<string, unknown>, subject?: string) => Promise<Result>, subject?: string) =>
    words(await call({ action: "inspect" }, subject)).includes(CLAIMS_ON_THE_MENU);

  it("holds for a dev account only while its window has it on, and inspect says nothing of the window", async () => {
    let at = START;
    const { call, set } = await tool({ claims: "trial", core: "trial" }, createResearchTrialWindows(() => at));
    const before = await call({ action: "inspect" });
    const ordinaryRequest = plainAnswerRequest(true);
    const claimAccountingRequest = plainAnswerRequest(true, true);
    expect(said(before)).toContain(ordinaryRequest);
    expect(before.structuredContent?.plain_answer_request).toBe(ordinaryRequest);
    await set({ claimAccounting: true, hrpCore: false, indirectEvidence: false, minutes: 20 });
    const during = await call({ action: "inspect" });
    expect(said(during)).toContain(claimAccountingRequest);
    // Besides the words the switch itself brings, inspect is as it was: no word of a window or a trial.
    expect(said(during).replace(claimAccountingRequest, ordinaryRequest)).toBe(said(before));
    expect(during.structuredContent?.plain_answer_request).toBe(claimAccountingRequest);
    expect({ ...during.structuredContent, plain_answer_request: ordinaryRequest }).toEqual(before.structuredContent);
    expect(during.content.at(-1)).toEqual({ type: "text", text: JSON.stringify(withoutGuidanceField(during.structuredContent as Record<string, unknown>)) });
    expect(JSON.stringify(during.structuredContent)).not.toMatch(/trial|window/iu);
    expect(await asks(call, "auth0|dev2")).toBe(false);
    expect(await asks(call, "auth0|person")).toBe(false);
    // Off within the window, then on again; then it ends by itself.
    await set({ claimAccounting: false, hrpCore: true, indirectEvidence: true, minutes: 20 });
    expect(await asks(call)).toBe(false);
    await set({ claimAccounting: true, hrpCore: false, indirectEvidence: false, minutes: 20 });
    expect(await asks(call)).toBe(true);
    at += 20 * MINUTE;
    expect(await asks(call)).toBe(false);
  });

  it("is off in mode off, on for every dev account in mode dev and for every account in mode on, window or none", async () => {
    const holds = async (claims: string) => {
      const { call, set } = await tool({ claims, core: "trial" });
      const before = await Promise.all(["auth0|dev", "auth0|dev2", "auth0|person"].map((subject) => asks(call, subject)));
      await set({ claimAccounting: !before[0], hrpCore: false, indirectEvidence: false, minutes: 20 });
      expect(await Promise.all(["auth0|dev", "auth0|dev2", "auth0|person"].map((subject) => asks(call, subject)))).toEqual(before);
      return before;
    };
    expect(await holds("off")).toEqual([false, false, false]);
    expect(await holds("dev")).toEqual([true, true, false]);
    expect(await holds("on")).toEqual([true, true, true]);
  });
});

describe("W196 pivotal reading window and early delivery", () => {
  it("keeps arms independent, isolated and expiring; the trial alone has no effect", async () => {
    let now = START;
    const { set, call, research, windows, service } = await tool({}, createResearchTrialWindows(() => now));
    vi.stubEnv("ASKRIGOR_PIVOTAL_READING", "trial");
    vi.stubEnv("NCBI_TOOL", "askrigor-test");
    vi.stubEnv("NCBI_EMAIL", "test@example.test");
    const record = await readFile(new URL("fixtures/pubmed/efetch-record.xml", import.meta.url), "utf8");
    const fetch = vi.fn(async () => new Response(record));
    vi.stubGlobal("fetch", fetch);
    const get = (subject?: string) => research("fetch_pubmed_record", { pmid: "40123456" }, subject);
    const before = await get();
    expect(said(before)).not.toContain("open it now");
    const inspect = await call({ action: "inspect" });
    const on = await set({ ...ON, pivotalReading: { early: true } });
    expect(on.structuredContent).toMatchObject({ ok: true, researchTrial: {
      pivotalReading: { early: true, select: false, late: false } } });
    expect(said(on)).toContain("early on, select off, late off");
    const withCue = await get();
    expect(withCue.isError).not.toBe(true);
    expect(said(withCue)).toContain("open it now: acquire_open_full_text with doi 10.1234/recorded.example");
    expect(withCue.structuredContent?.ai_guidance).toEqual(expect.arrayContaining([
      expect.stringContaining("open it now: acquire_open_full_text")]));
    expect(said(await get("auth0|dev2"))).not.toContain("open it now");
    expect(said(await get("auth0|person"))).not.toContain("open it now");
    expect(said(await call({ action: "inspect" }))).toBe(said(inspect));
    expect((await set({ ...ON, pivotalReading: { early: true } }, "auth0|person")).isError).toBe(true);
    expect((await set({ ...ON, pivotalReading: { select: true, late: true } })).structuredContent)
      .toMatchObject({ researchTrial: { pivotalReading: { early: false, select: true, late: true } } });
    expect(said(await get())).not.toContain("open it now");
    await set({ ...ON, pivotalReading: { early: true, late: true, select: true } });
    vi.stubEnv("ASKRIGOR_PIVOTAL_READING", "on");
    expect(said(await get())).not.toContain("open it now");
    vi.stubEnv("ASKRIGOR_PIVOTAL_READING", "trial");
    now += 31 * MINUTE;
    expect(windows.window(service.accountKeyForSubject("auth0|dev"))).toBeUndefined();
    expect(said(await get())).not.toContain("open it now");
    expect(fetch).toHaveBeenCalledTimes(7);
  });

  it("names only actual PubMed identifiers and preserves the metadata-only boundary", async () => {
    const { set, research } = await tool();
    vi.stubEnv("ASKRIGOR_PIVOTAL_READING", "trial");
    vi.stubEnv("NCBI_TOOL", "askrigor-test");
    vi.stubEnv("NCBI_EMAIL", "test@example.test");
    await set({ ...ON, pivotalReading: { early: true } });
    const record = await readFile(new URL("fixtures/pubmed/efetch-record.xml", import.meta.url), "utf8");
    // Use a synthetic counterpart of the recorded citation with a PMC copy, but no DOI or abstract.
    const metadata = record.replace(/<Abstract>[\s\S]*?<\/Abstract>/gu, "").replace(/<ArticleId IdType="doi">[^<]*<\/ArticleId>/gu, "")
      .replace(/<ELocationID[^>]*EIdType="doi"[^>]*>[^<]*<\/ELocationID>/gu, "");
    const withPmc = metadata.replace("</ArticleIdList>", '<ArticleId IdType="pmc">PMC9900001</ArticleId></ArticleIdList>');
    vi.stubGlobal("fetch", vi.fn(async () => new Response(withPmc)));
    const delivered = await research("fetch_pubmed_record", { pmid: "40123456" });
    expect(delivered.isError).not.toBe(true);
    const row = delivered.structuredContent?.data as { doi?: string; pmcid?: string; abstract?: string };
    expect(row.abstract).toBeUndefined();
    expect(row.doi).toBeUndefined();
    expect(row.pmcid).toBe("PMC9900001");
    expect(said(delivered)).toContain("You have this study's citation");
    expect(said(delivered)).toContain("acquire_open_full_text with pmcid PMC9900001");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(metadata)));
    expect(said(await research("fetch_pubmed_record", { pmid: "40123456" }))).not.toContain("open it now");
    const body = await readFile(new URL("fixtures/pubmed/esearch-page-1.json", import.meta.url), "utf8");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(body)));
    const page = await research("search_pubmed", { query: "example intervention[Title/Abstract]", page_size: 2 });
    expect(page.isError).not.toBe(true);
    expect(said(page).match(/open it now with acquire_open_full_text/gu)).toHaveLength(1);
  });

  it("uses one action for a literature page and none for an empty page", async () => {
    const { set, research } = await tool();
    vi.stubEnv("ASKRIGOR_PIVOTAL_READING", "trial");
    await set({ ...ON, pivotalReading: { early: true } });
    const fixture = JSON.parse(await readFile(new URL("fixtures/europe-pmc/search-page-1.json", import.meta.url), "utf8"));
    const rows = Array.from({ length: 30 }, (_, n) => ({
      source: "MED", id: String(99_000_000 + n), pmid: String(99_000_000 + n), doi: "10.1000/synthetic-w196-" + n,
      title: "Synthetic study " + n,
    }));
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ ...fixture, hitCount: 30, nextCursorMark: "*",
      request: { ...fixture.request, queryString: "synthetic example", pageSize: 30 }, resultList: { result: rows } })));
    const result = await research("search_europe_pmc", { query: "synthetic example", page_size: 30 });
    expect(result.isError, said(result)).not.toBe(true);
    expect((result.structuredContent?.data as unknown[])).toHaveLength(30);
    expect(said(result).match(/open it now with acquire_open_full_text/gu)).toHaveLength(1);
    expect((result.structuredContent?.ai_guidance as string[]).filter(line => line.includes("open it now"))).toHaveLength(1);
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ ...fixture, hitCount: 0, nextCursorMark: "*", request: { ...fixture.request, queryString: "empty example" }, resultList: { result: [] } })));
    expect(said(await research("search_europe_pmc", { query: "empty example" }))).not.toContain("open it now");
  });
});

describe("W196 select and late wire delivery", () => {
  it("changes only the recommendation and go-on words in the select arm", async () => {
    const { set, call } = await tool();
    vi.stubEnv("ASKRIGOR_PIVOTAL_READING", "trial");
    const tasks = [
      { task: "Example search", kind: "study_search", could_change: "conclusion", minutes: [6, 6] },
      { task: "Example screening", kind: "abstract_screen", could_change: "conclusion", minutes: [4, 4] },
      { task: "Full study", kind: "full_text", could_change: "confidence", minutes: [3, 3] },
    ];
    const request = { action: "plan_research", later_inputs: { researchMenu: { research_target: "Example",
      tasks, steering_choice: "none" } } };
    const off = await call(request);
    await set({ ...ON, pivotalReading: { select: true } });
    const on = await call(request);
    expect(on.structuredContent).toMatchObject({ researchMenu: { next: "go_on", recommended_minutes: [13, 13] },
      next_step: expect.stringContaining("Open the one or two studies your advice rests on") });
    expect(said(on)).toContain("Open the one or two studies your advice rests on");
    expect(said(off)).not.toContain("Open the one or two studies your advice rests on");
    expect(off.structuredContent).toMatchObject({ researchMenu: { next: "go_on", recommended_minutes: [10, 10] } });
  });
  it("places the late source-specific cue before the required steps without changing them", async () => {
    const { set, research } = await tool();
    vi.stubEnv("ASKRIGOR_PIVOTAL_READING", "trial");
    const request = { research_target: "Synthetic example", community_evidence: "not_relevant",
      not_relevant_basis: "no_real_world_outcome", not_relevant_reason: "An example", treatment_choice: "not_compared",
      research_depth: "deep", receipts: [], key_sources: [
        { id: "10.1000/example-w196", status: "lead_only", read_depth: "abstract_only" },
      ], answer_draft: "Example conclusion." };
    const off = await research("finalize_research", request);
    await set({ claimAccounting: false, hrpCore: false, indirectEvidence: false, minutes: 30, pivotalReading: { late: true } });
    const on = await research("finalize_research", request);
    expect(on.structuredContent).toMatchObject({ status: "not_ready", pivotal_reading_guidance:
      expect.stringContaining("You listed these sources as not read in full: 10.1000/example-w196 (acquire_open_full_text with doi 10.1000/example-w196)") });
    const text = said(on);
    expect(text.indexOf("You listed these sources as not read in full")).toBeGreaterThanOrEqual(0);
    expect(text.indexOf("You listed these sources as not read in full")).toBeLessThan(text.indexOf("Required next steps"));
    expect(on.structuredContent?.next_steps).toEqual(off.structuredContent?.next_steps);
    expect(on.structuredContent?.round).toEqual(off.structuredContent?.round);
    expect(off.structuredContent).not.toHaveProperty("pivotal_reading_guidance");
  });
});
