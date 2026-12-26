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

import { comparisonCall, RECEIPTS, SECRET, NOW } from "./helpers/closing-comparison-cases.js";
import { CONTEXT_DECLARATION_LIMIT, CONTEXT_NONE_FOUND_LIMIT, CONTEXT_NOT_CHECKED_LIMIT, SELLER_DECLARATION_LIMIT, SELLER_UNCHECKED_LIMIT } from "../apps/research-mcp/src/context-and-seller-trial.js";
import { CLAIMS_ON_THE_MENU } from "../apps/research-mcp/src/claim-accounting.js";
import {
  claimAccountingModeFromEnv, closingComparisonModeFromEnv, fullProtocolModeFromEnv, geminiFinalCheckModeFromEnv, hrpCoreModeFromEnv, planIndirectModeFromEnv, sameDepthModeFromEnv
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
      fullProtocol: "off", closingComparison: "off", geminiFinalCheck: "off", tableFacts: "trial" }, undefined);
    expect(text).toContain("checking printed percentages and calculating figures from AI-selected table cells is off, with no window");
  });

  it("runs for 1 to 120 whole minutes, for the account it was set on alone, and ends at once with 0", () => {
    let at = START;
    const windows = createResearchTrialWindows(() => at);
    expect(windows.window("account-a")).toBeUndefined();
    expect(windows.set("account-a", { claimAccounting: true, hrpCore: false, indirectEvidence: false, minutes: 30 }))
      .toEqual({ claimAccounting: true, hrpCore: false, indirectEvidence: false, fullProtocol: false, closingComparison: false, geminiFinalCheck: false,
        tableFacts: false, healthDeclaration: false, until: START + 30 * MINUTE });
    expect(windows.window("account-a")).toEqual({ claimAccounting: true, hrpCore: false, indirectEvidence: false,
      fullProtocol: false, closingComparison: false, geminiFinalCheck: false, tableFacts: false, healthDeclaration: false,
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
        tableFacts: false, healthDeclaration: false, until: START + 120 * MINUTE });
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

async function tool(modes: { claims?: string; core?: string; indirect?: string; full?: string; comparison?: string; gemini?: string; health?: string } = {},
  windows: ResearchTrialWindows = createResearchTrialWindows()) {
  vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", "research-trial-test-secret-0123456789abcdef");
  vi.stubEnv("ASKRIGOR_CLAIM_ACCOUNTING", modes.claims ?? "");
  vi.stubEnv("ASKRIGOR_HRP_CORE", modes.core ?? "");
  vi.stubEnv("ASKRIGOR_PLAN_INDIRECT", modes.indirect ?? "");
  vi.stubEnv("ASKRIGOR_FULL_PROTOCOL", modes.full ?? "");
  vi.stubEnv("ASKRIGOR_CLOSING_COMPARISON", modes.comparison ?? "");
  vi.stubEnv("ASKRIGOR_HEALTH_DECLARATION", modes.health ?? "");
  vi.stubEnv("ASKRIGOR_GEMINI_FINAL_CHECK", modes.gemini ?? "off");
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
  const invoke = (name: string, input: unknown, subject?: string) => handlers.get(name)!(input,
    subject === undefined ? undefined : { authInfo: { token: "t", clientId: "c", scopes: ["research:use"],
      expiresAt: Math.floor(Date.now() / 1_000) + 60, extra: { subject } } });
  return { call, set, service, windows, invoke };
}
const ON = { claimAccounting: true, hrpCore: true, indirectEvidence: true, fullProtocol: true, minutes: 30 };

describe("set_research_trial", () => {
  it("defaults to off and lets a development window turn on the reading comparison alone", async () => {
    vi.stubEnv("ASKRIGOR_SAME_DEPTH", "");
    expect(sameDepthModeFromEnv()).toBe("off");
    for (const mode of RESEARCH_SWITCH_MODES) expect(sameDepthModeFromEnv(mode)).toBe(mode);
    const { set } = await tool({});
    vi.stubEnv("ASKRIGOR_SAME_DEPTH", "trial");
    expect((await set({ ...ON, sameDepth: true })).structuredContent?.researchTrial).toMatchObject({ sameDepth: true });
    expect((await set(ON)).structuredContent?.researchTrial).toMatchObject({ sameDepth: false });
    expect((await set({ ...ON, sameDepth: true }, "auth0|person")).isError).toBe(true);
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
    const window = { claimAccounting: true, hrpCore: true, indirectEvidence: true, closingComparison: true, fullProtocol: true, geminiFinalCheck: false, healthDeclaration: false, until };
    expect(researchTrialText({ claimAccounting: "trial", hrpCore: "off", indirectEvidence: "trial", closingComparison: "trial", fullProtocol: "trial", geminiFinalCheck: "off", healthDeclaration: "off" },
      window)).toContain("claims is on; HRP's core with the registration of the quick answer is off, by this server's own " +
      "setting (off), which a window does not change; AskRigor's own plan reaching for evidence one step away is on; " +
      "the full-protocol line in AskRigor's first result is on; the closing comparison's count of what was read and the " +
      "paper's sentence is on; " +
      "the health-and-safety declaration with the planner's opening for any field is off, by this server's own setting (off), which a window does not change.");
    expect(researchTrialText({ claimAccounting: "on", hrpCore: "trial", indirectEvidence: "off", closingComparison: "dev", fullProtocol: "trial", geminiFinalCheck: "off", healthDeclaration: "off" },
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
    expect(during.content.at(-1)).toEqual({ type: "text", text: JSON.stringify(during.structuredContent) });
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

describe("context and seller instructions in an existing test window", () => {
  it("delivers only to the active signed-in dev account, without changing the public manifest", async () => {
    let clock = START;
    const windows = createResearchTrialWindows(() => clock);
    const { invoke, set, call } = await tool({}, windows);
    const load = (section: string, subject?: string) => invoke("load_protocol", { protocol: "hrp", section }, subject);
    const section = "context_and_seller_trial";
    const dev = "auth0|dev";
    const before = await invoke("get_protocol_manifest", { protocol: "hrp" }, dev);
    const baselineIndex = await load("index", dev);
    const baselineMissing = await load(section, dev);
    const anonymousMissing = await load(section);
    expect(baselineMissing.isError).toBe(true);
    expect(words(baselineIndex)).not.toContain(section);
    for (const value of ["enabled", "dev", "on", "off", ""]) {
      vi.stubEnv("ASKRIGOR_CONTEXT_AND_SELLER_TRIAL", value);
      expect((await set({ ...ON, contextAndSeller: true })).isError).toBe(true);
      expect(await load(section, dev)).toEqual(baselineMissing);
    }
    vi.stubEnv("ASKRIGOR_CONTEXT_AND_SELLER_TRIAL", "trial");
    expect((await set({ ...ON, contextAndSeller: true }, "auth0|person")).isError).toBe(true);
    expect((await set({ ...ON, contextAndSeller: true })).structuredContent?.researchTrial).toMatchObject({ contextAndSeller: true });
    expect((await call({ action: "inspect" })).structuredContent?.next_step).toContain(section);
    expect(words(await load("index", dev))).toContain(section);
    const delivered = await load(section, dev);
    expect(delivered.isError).not.toBe(true);
    expect(delivered.structuredContent?.manifest).toBeUndefined();
    expect(delivered.structuredContent?.text).toBeUndefined();
    expect(words(delivered)).toContain('name="SizeInContextOfAlternatives"');
    expect(words(delivered)).toContain('name="NamedSellerRecordCheck"');
    expect(await invoke("get_protocol_manifest", { protocol: "hrp" }, dev)).toEqual(before);
    expect(await load("index", "auth0|dev2")).toEqual(baselineIndex);
    expect(await load(section, "auth0|dev2")).toEqual(baselineMissing);
    expect(await load(section, "auth0|person")).toEqual(baselineMissing);
    expect(await load(section)).toEqual(anonymousMissing);
    expect(anonymousMissing.isError).toBe(true);
    clock += 30 * MINUTE;
    expect(await load(section, dev)).toEqual(baselineMissing);
    expect(await load("index", dev)).toEqual(baselineIndex);
    expect((await set({ ...ON, contextAndSeller: true })).isError).not.toBe(true);
    expect((await set({ ...ON, minutes: 0, contextAndSeller: true })).isError).not.toBe(true);
    expect(await load(section, dev)).toEqual(baselineMissing);
  });
});

describe("trial context search beside the numbered plan", () => {
  it("uses an explicit boolean, keeps the menu intact, and does not schedule again on an approval or replan", async () => {
    const { set, call } = await tool({});
    vi.stubEnv("ASKRIGOR_CONTEXT_AND_SELLER_TRIAL", "trial");
    await set({ ...ON, contextAndSeller: true });
    const researchMenu = {
      research_target: "How dangerous is night-shift work for sleep?",
      steering_choice: "Which age group matters to you?",
      tasks: [{ task: "Read the evidence relevant to the question", kind: "study_search", could_change: "conclusion" }],
    };
    const plan = (applies: unknown, menu = researchMenu) => call({ action: "plan_research",
      later_inputs: { researchMenu: menu, context_applies: applies } });
    const result = await plan(true);
    expect(result.isError).not.toBe(true);
    expect(result.structuredContent).toMatchObject({
      researchMenu: { next: "ask", tasks: [{ n: 1, task: researchMenu.tasks[0]!.task }],
        context_task: expect.stringContaining("Once research goes ahead") },
      you_decide_later_inputs: { context_applies: true },
    });
    const later = result.structuredContent!.you_decide_later_inputs as { researchMenu: Record<string, unknown> };
    const approval = await call({ action: "plan_research", later_inputs: {
      ...later, researchMenu: { ...later.researchMenu, person_answered: true },
    } });
    expect(approval.structuredContent?.researchMenu).toMatchObject({ next: "go_on" });
    expect(approval.structuredContent?.researchMenu).not.toHaveProperty("context_task");
    const again = await call({ action: "plan_research", later_inputs: {
      ...later, researchMenu: { ...later.researchMenu, done: [1], steering_choice: "none", person_answered: true },
    } });
    expect(again.structuredContent?.researchMenu).not.toHaveProperty("context_task");
    for (const applies of [false, null, "true"]) {
      const no = await plan(applies);
      expect(no.isError).not.toBe(true);
      expect(no.structuredContent?.researchMenu).not.toHaveProperty("context_task");
    }
    vi.stubEnv("ASKRIGOR_CONTEXT_AND_SELLER_TRIAL", "off");
    const disabled = await plan(true);
    expect(words(disabled)).toContain("ignored later_inputs.context_applies");
    expect(disabled.structuredContent?.researchMenu).not.toHaveProperty("context_task");
  });
});

describe("trial final check does not stop for context or sellers", () => {
  it("adds only the honest limits, including when the ordinary result is blocked", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    const { set, invoke } = await tool({});
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
    vi.stubEnv("ASKRIGOR_CONTEXT_AND_SELLER_TRIAL", "trial");
    const finalCall = comparisonCall(["audited"], undefined, { receipts: [RECEIPTS.audited] });
    const check = (input: Record<string, unknown>) => invoke("finalize_research", input, "auth0|dev");
    const control = await check(finalCall);
    await set({ ...ON, contextAndSeller: true });
    const missing = await check(finalCall);
    expect(missing.structuredContent?.limits).toEqual(expect.arrayContaining([CONTEXT_DECLARATION_LIMIT, SELLER_DECLARATION_LIMIT]));
    expect(missing.structuredContent?.next_steps).toEqual(control.structuredContent?.next_steps);
    expect(missing.structuredContent?.next_step_kinds).toEqual(control.structuredContent?.next_step_kinds);
    expect(missing.structuredContent?.round).toEqual(control.structuredContent?.round);
    const input = (declarations: Record<string, unknown>, base = finalCall) => ({ ...base,
      later_inputs: { ...base.later_inputs as object, ...declarations },
    });
    const complete = await check(input({ context_comparison: { status: "not_applicable" }, seller_records: [] }));
    expect(complete.structuredContent?.limits).toEqual(control.structuredContent?.limits);
    const partial = await check(input({ context_comparison: { status: "none_found" }, seller_records: [{ seller: "Meadow" }] }));
    expect(partial.structuredContent?.limits).toEqual(expect.arrayContaining([CONTEXT_NONE_FOUND_LIMIT, SELLER_UNCHECKED_LIMIT]));
    expect(partial.structuredContent?.next_steps).toEqual(control.structuredContent?.next_steps);
    const notChecked = await check(input({ context_comparison: { status: "not_checked" }, seller_records: [] }));
    expect(notChecked.structuredContent?.limits).toContain(CONTEXT_NOT_CHECKED_LIMIT);
    expect(notChecked.structuredContent?.limits).not.toContain(CONTEXT_NONE_FOUND_LIMIT);
    expect(notChecked.structuredContent?.next_steps).toEqual(control.structuredContent?.next_steps);
    expect(notChecked.structuredContent?.status).toEqual(partial.structuredContent?.status);
    const blocked = { ...finalCall, receipts: ["synthetic-invalid-receipt"] };
    const on = await check(input({ context_comparison: "given", seller_records: [{ unknown_field: true }] }, blocked));
    vi.stubEnv("ASKRIGOR_CONTEXT_AND_SELLER_TRIAL", "off");
    const off = await check(blocked);
    expect(on.structuredContent?.status).toBe("not_ready");
    expect(on.structuredContent?.next_steps).toEqual(off.structuredContent?.next_steps);
    expect(on.structuredContent?.next_step_kinds).toEqual(off.structuredContent?.next_step_kinds);
    expect(on.structuredContent?.round).toEqual(off.structuredContent?.round);
  });
});
