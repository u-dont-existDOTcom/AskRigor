import { readFileSync } from "node:fs";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import {
  InMemoryResearchCallRecordStore,
  InMemoryResearchContributorAccessStore,
  RESEARCH_USE_NOTICE_VERSION,
  ResearchContributorAccessService,
} from "@askrigor/evidence-repository";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { devAccountKeysFromEnv } from "../apps/research-mcp/src/config.js";
import { FIRST_LOOK_INSPECT } from "../apps/research-mcp/src/first-look.js";
import { FULL_PROTOCOL_CHATGPT, FULL_PROTOCOL_GEMINI, FULL_PROTOCOL_INSPECT, FULL_PROTOCOL_INSPECT_WITH_CORE }
  from "../apps/research-mcp/src/full-protocol.js";
import { registerTools } from "../apps/research-mcp/src/register-tools.js";
import { createManageResearchAccessHandler, manageResearchAccessOutputSchema }
  from "../apps/research-mcp/src/research-contributor-access-tool.js";
import type { ResearchOperationHandler } from "../apps/research-mcp/src/research-operation.js";
import type { ResearchPlanner } from "../apps/research-mcp/src/research-planner.js";
import { createResearchTrialWindows } from "../apps/research-mcp/src/research-trial.js";
import { forTextClients } from "../apps/research-mcp/src/tool-result.js";
import { toolListNotice } from "../apps/research-mcp/src/tool-list-currency.js";

const FREE = "auth0|free";
const PAID = "auth0|paid";
const WAITING = "auth0|waiting";
const CURRENT = "a".repeat(16);
const STALE = "b".repeat(16);
const INSPECT = { action: "inspect", tool_list_version: CURRENT };
const AGREEMENT = {
  noticeVersion: RESEARCH_USE_NOTICE_VERSION,
  eligibleDeidentifiedResearchContributionRequired: true,
  prohibitedPrivateAndRawContentExcluded: true,
  proposalReviewAndNoAuthorityAcknowledged: true,
  paidPrivateAlternativeAcknowledged: true,
} as const;
const TRIAL = { claimAccounting: false, hrpCore: false, indirectEvidence: false, fullProtocol: true, minutes: 10 };
const PLAN_TARGET = "Whether a synthetic example has enough supporting evidence to verify its conclusion";
const accessSentence = "AskRigor research access is active in free contributor mode.";
// W55 point 4 (owner answer 493): the first results also give the bracket's form, after what each source added.
const expectedResearchDepthGuidance = "Do each step diligently: read what a step says to read, at the depth it says. Before you answer, do your best to fix everything AskRigor's checks ask you to fix, without inventing evidence. Recheck an open final check after a correction or new evidence that could settle an open problem, not just to repeat it. When no useful repair or evidence step remains, or the check stops, give only the part the research supports, as the check's result says to present it, and say what you could not verify. Follow the passing or stopped result's own instructions. When people's own reports (forums, comments, reviews) and published sources both bear on the question, use each to direct the search of the other, and say what each added. " +
  "In the answer's language, say how each source was read in parentheses right after its name or citation, at " +
  "its first use as evidence (in its row in a table, in a short phrase when speaking): all of it; part of it, " +
  "saying which part; only a summary of it or a search result, saying which; or not read for this answer. Name " +
  "transcripts, captions, text missing figures or tables, cut-off pages and dataset queries as such. Sources " +
  "named together and read the same way can share one note. Repeat it if a later claim relies on a different " +
  "part or reading. A closing list cannot replace it. For a study, say which: the full text with its methods " +
  "and results, extracted or partial text, the abstract, a conference abstract, only a search result, only a " +
  "secondary description, or not read for this answer. Say whether its method audit was validated, or that it " +
  "was not audited. When AskRigor has no record of the stated reading, add \"unseen by AskRigor\" to the note in " +
  "the answer's language. " +
  "This is the default for every question; only if the person asks for a fast answer, shorten the research and say what you skipped.";

beforeEach(() => {
  vi.stubEnv("ASKRIGOR_CLAIM_ACCOUNTING", "off");
  vi.stubEnv("ASKRIGOR_HRP_CORE", "off");
  vi.stubEnv("ASKRIGOR_PLAN_INDIRECT", "off");
  vi.stubEnv("ASKRIGOR_SAFETY_LIMITS", "off");
  vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", "synthetic-full-protocol-secret-for-tests-only");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

function auth(subject: string, chatgpt: boolean) {
  return {
    authInfo: { token: "token", clientId: "client", scopes: ["research:use"],
      expiresAt: Math.floor(Date.now() / 1_000) + 60, extra: { subject } },
    ...(chatgpt ? { _meta: { "openai/test": true } } : {}),
  };
}

function firstText(result: CallToolResult) {
  const block = result.content[0];
  expect(block?.type).toBe("text");
  return block?.type === "text" ? block.text : "";
}

async function accountTool(plannerEnabled = false) {
  const store = new InMemoryResearchContributorAccessStore();
  const service = new ResearchContributorAccessService({ store, identitySecret: Buffer.alloc(32, 5) });
  await service.acceptFreeContributor(FREE, AGREEMENT);
  store.grantPrivateEntitlement({
    entitlementId: "aa9e8409-ff2a-4f75-9e77-ed1b7f7f03c8", accountKey: service.accountKeyForSubject(PAID),
    status: "ACTIVE", source: "OWNER_GRANTED", externalReferenceSha256: null,
    grantedAt: new Date().toISOString(), expiresAt: null, revokedAt: null,
  });
  await service.activatePaidPrivate(PAID);
  const researchPlanner: ResearchPlanner = {
    enabled: plannerEnabled,
    async plan() { throw new Error("The inspect test must not call the planner"); },
    async lane() { return undefined; },
  };
  const callRecord = new InMemoryResearchCallRecordStore();
  const windows = createResearchTrialWindows();
  let execute: ResearchOperationHandler | undefined;
  registerTools({ registerTool(name: string, _config: unknown, handler: ResearchOperationHandler) {
    if (name === "manage_research_access") execute = handler;
  } } as unknown as McpServer, {
    mcpSurface: "/mcp", researchContributorAccessService: service, researchCallRecord: callRecord,
    researchPlanner, toolListVersion: CURRENT, researchTrialWindows: windows,
  });
  const baseline = forTextClients("manage_research_access", createManageResearchAccessHandler({
    service, callRecord, toolListVersion: CURRENT, devAccountKeys: devAccountKeysFromEnv,
    researchPlanner: () => researchPlanner, plainAnswer: { sign: () => undefined },
  }));
  return {
    key: (subject: string) => service.accountKeyForSubject(subject),
    call: (input: Record<string, unknown>, subject = FREE, chatgpt = false) => execute!(input, auth(subject, chatgpt)),
    baseline,
    windows,
  };
}

describe("the full-protocol inspect line", () => {
  it("pins the complete message with and without the separate core handoff", () => {
    const opening = "Follow every step of the AskRigor protocol precisely. Give any urgent action first, before further calls. It is canonical for this research and its answer (Universal canonical_protocol_execution_gate, HRP ProtocolExecutionAndComplianceGate): after registering the plain answer and before the first search, ";
    const ending = ", then each further section the question needs before the step that uses it; and do every step AskRigor's results ask for, in order, skipping or shortening none. " +
      expectedResearchDepthGuidance + " Precisely is not more: load only what the question needs (HRP NotFlatMerge), and when a result says the question needs less, do only that.";
    expect(FULL_PROTOCOL_INSPECT).toBe(opening +
      `load HRP's index and core with load_protocol (protocol "hrp", section "index", then section "core"), whichever this conversation does not hold yet` + ending);
    expect(FULL_PROTOCOL_INSPECT_WITH_CORE).toBe(opening +
      `read HRP's core as register_plain_answer's result directs, and load HRP's index with load_protocol (protocol "hrp", section "index") unless this conversation already holds it, before any separate load of the core` + ending);
  });

  it("preserves all 48 inspect variants in each disabled setting", async () => {
    for (const planner of [false, true]) {
      const { call, baseline, key } = await accountTool(planner);
      for (const subject of [FREE, PAID, WAITING]) {
        for (const dev of [false, true]) {
          vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", dev ? key(subject) : "");
          for (const chatgpt of [false, true]) {
            for (const tool_list_version of [CURRENT, STALE]) {
              const input = { action: "inspect", tool_list_version };
              const expected = await baseline(input, auth(subject, chatgpt));
              for (const mode of [undefined, "off", "bogus", "trial"]) {
                vi.stubEnv("ASKRIGOR_FULL_PROTOCOL", mode);
                const actual = await call(input, subject, chatgpt);
                expect(actual, JSON.stringify({ planner, subject, dev, chatgpt, tool_list_version, mode })).toEqual(expected);
                expect(JSON.stringify(actual)).toBe(JSON.stringify(expected));
              }
            }
          }
        }
      }
    }
  });

  it("follows the dev account's own trial window only while it runs", async () => {
    vi.useFakeTimers({ now: new Date("2026-11-28T11:20:00Z") });
    const { call, key, windows } = await accountTool();
    vi.stubEnv("ASKRIGOR_FULL_PROTOCOL", "trial");
    vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", [key(FREE), key(PAID)].join(","));
    const hasLine = async (subject = FREE) => (await call(INSPECT, subject)).structuredContent?.full_protocol_line;
    expect(await hasLine()).toBeUndefined();
    const other = await call({ action: "set_research_trial", later_inputs: { researchTrial: TRIAL } }, PAID);
    expect(other.structuredContent?.researchTrial).toMatchObject({ fullProtocol: true });
    expect(await hasLine(PAID)).toBe(true);
    expect(await hasLine()).toBeUndefined();
    await call({ action: "set_research_trial", later_inputs: { researchTrial: TRIAL } });
    expect(await hasLine()).toBe(true);
    vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", key(PAID));
    expect(windows.window(key(FREE))?.fullProtocol).toBe(true);
    expect(await hasLine()).toBeUndefined();
    vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", key(FREE));
    vi.advanceTimersByTime(10 * 60_000);
    expect(await hasLine()).toBeUndefined();
  });

  it("uses dev and on modes for active accounts, and leaves the notice path untouched", async () => {
    const { call, baseline, key } = await accountTool();
    vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", [key(FREE), key(WAITING)].join(","));
    const waiting = await call(INSPECT, WAITING);
    vi.stubEnv("ASKRIGOR_FULL_PROTOCOL", "dev");
    expect((await call(INSPECT)).structuredContent?.full_protocol_line).toBe(true);
    expect(await call(INSPECT, PAID)).toEqual(await baseline(INSPECT, auth(PAID, false)));
    expect(await call(INSPECT, WAITING)).toEqual(waiting);
    vi.stubEnv("ASKRIGOR_FULL_PROTOCOL", "on");
    expect((await call(INSPECT)).structuredContent?.full_protocol_line).toBe(true);
    expect((await call(INSPECT, PAID)).structuredContent?.full_protocol_line).toBe(true);
    expect(await call(INSPECT, WAITING)).toEqual(waiting);
  });

  it("places the line between the stale notice and access sentence and first in next_step", async () => {
    const { call } = await accountTool();
    vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", "");
    vi.stubEnv("ASKRIGOR_FULL_PROTOCOL", "on");
    const result = await call({ ...INSPECT, tool_list_version: STALE });
    expect(firstText(result).startsWith(`${toolListNotice(STALE, CURRENT)} ${FULL_PROTOCOL_INSPECT} ${accessSentence}`)).toBe(true);
    expect(result.structuredContent).toMatchObject({ full_protocol_line: true, next_step: expect.stringMatching(/^Follow every step/u) });
    expect(String(result.structuredContent?.next_step).startsWith(`${FULL_PROTOCOL_INSPECT} `)).toBe(true);
    expect(manageResearchAccessOutputSchema.shape).not.toHaveProperty("full_protocol_line");

    vi.stubEnv("ASKRIGOR_HRP_CORE", "on");
    const withCore = await call(INSPECT, FREE, true);
    expect(firstText(withCore).startsWith(`${FULL_PROTOCOL_INSPECT_WITH_CORE} `)).toBe(true);
    expect(withCore.structuredContent).toMatchObject({
      full_protocol_line: true,
      next_step: expect.stringContaining(`${FULL_PROTOCOL_INSPECT_WITH_CORE} `),
    });
  });

  it.each([
    { core: "off", protocol: FULL_PROTOCOL_INSPECT },
    { core: "on", protocol: FULL_PROTOCOL_INSPECT_WITH_CORE },
  ])("puts the ChatGPT reminder after the full-protocol line with core $core", async ({ core, protocol }) => {
    const { call, baseline, key } = await accountTool();
    vi.stubEnv("ASKRIGOR_FULL_PROTOCOL", "dev");
    vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", [key(FREE), key(WAITING)].join(","));
    vi.stubEnv("ASKRIGOR_HRP_CORE", core);
    vi.stubEnv("ASKRIGOR_FIRST_LOOK", "off");
    const result = await call(INSPECT, FREE, true);
    const guidance = `${protocol} ${FULL_PROTOCOL_CHATGPT}`;
    expect(firstText(result).startsWith(`${guidance} ${accessSentence}`)).toBe(true);
    expect(result.structuredContent).toMatchObject({ full_protocol_line: true, next_step: guidance });
    expect(FULL_PROTOCOL_CHATGPT).toContain(
      'For better adherence to AskRigor protocol, next time, say, "follow every step of AskRigor protocol exactly and fix all problems it indicates".',
    );
    expect(FULL_PROTOCOL_CHATGPT).toContain("Write the reminder in the person's language, keeping the quoted instruction exactly as written.");
    expect(FULL_PROTOCOL_CHATGPT).toContain("Leave it out if they already asked.");
    expect(FULL_PROTOCOL_CHATGPT).toContain("Count a direction with the same meaning, even if they put it in quotes.");
    expect(FULL_PROTOCOL_CHATGPT).toContain("beginning of the visible research answer");
    expect(FULL_PROTOCOL_CHATGPT).toContain("before the final check, after any urgent action or required opening disclosure");
    expect(await call(INSPECT, PAID, true)).toEqual(await baseline(INSPECT, auth(PAID, true)));
    expect(await call(INSPECT, WAITING, true)).toEqual(await baseline(INSPECT, auth(WAITING, true)));
    const otherClient = await call(INSPECT);
    expect(firstText(otherClient).startsWith(`${protocol} ${accessSentence}`)).toBe(true);
    expect(String(otherClient.structuredContent?.next_step).startsWith(`${protocol} `)).toBe(true);
    expect(firstText(otherClient)).not.toContain("For better adherence to AskRigor protocol");

    vi.stubEnv("ASKRIGOR_FIRST_LOOK", "enabled");
    const firstLook = await call(INSPECT, FREE, true);
    const firstLookGuidance = `${FIRST_LOOK_INSPECT} ${guidance}`;
    expect(firstText(firstLook).startsWith(`${firstLookGuidance} ${accessSentence}`)).toBe(true);
    expect(firstLook.structuredContent).toMatchObject({ full_protocol_line: true, next_step: firstLookGuidance });
  });

  it("appears only on inspect, never on registration, planning or the call record", async () => {
    const { call } = await accountTool();
    vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", "");
    vi.stubEnv("ASKRIGOR_FULL_PROTOCOL", "on");
    const claim = "The example has a checkable conclusion.";
    const registered = await call({ ...INSPECT, action: "register_plain_answer", plainAnswer: {
      researchTarget: PLAN_TARGET, text: claim, claims: [claim],
    } });
    expect(registered.structuredContent?.research_receipt, firstText(registered)).toEqual(expect.any(String));
    const planned = await call({ ...INSPECT, action: "plan_research", later_inputs: { researchMenu: {
      research_target: PLAN_TARGET, plain_answer_receipt: registered.structuredContent?.research_receipt,
      steering_could_help: false, tasks: [{ task: "Check the origin of the example", kind: "study_search", could_change: "conclusion" }],
    } } });
    const resumed = await call({ ...INSPECT, action: "plan_research", later_inputs: { researchMenu: {
      research_target: PLAN_TARGET, plain_answer_receipt: registered.structuredContent?.research_receipt, done: [1],
      steering_could_help: false, tasks: [{ task: "Check the origin of the example", kind: "study_search", could_change: "conclusion" }],
    } } });
    for (const plan of [planned, resumed]) {
      expect(plan.isError, firstText(plan)).not.toBe(true);
      const text = plan.content.filter((part) => part.type === "text").map((part) => part.text).join(" ");
      expect(text).toContain('When AskRigor has no record of the stated reading, add "unseen by AskRigor"');
      expect(text).toContain("to the note in the answer's language");
    }
    for (const result of [registered, planned, await call({ ...INSPECT, action: "list_calls" })]) {
      expect(result.isError, firstText(result)).not.toBe(true);
      expect(result.structuredContent).not.toHaveProperty("full_protocol_line");
      expect(JSON.stringify(result)).not.toContain("Follow every step of the AskRigor protocol precisely.");
    }
  });
});

it("pins the complete Gemini message", () => {
  expect(FULL_PROTOCOL_GEMINI).toBe(
    `AskRigor: follow every step of the AskRigor protocol precisely. Give any urgent action first. If the final check has stopped or is the turn’s last check, follow that result now; the remaining research instructions are for work before that point. Otherwise, call load_protocol (protocol "hrp") now for whichever of section "index" and section "core" this conversation does not hold yet, index first. Load each further section the question needs before the step that uses it (HRP ProtocolExecutionAndComplianceGate), and only those. ` +
      expectedResearchDepthGuidance,
  );
});

it("names only tools published in Gemini's frozen catalog", () => {
  const catalog = JSON.parse(readFileSync(new URL("./fixtures/frozen-tool-lists/gemini.json", import.meta.url), "utf8")) as
    Array<{ name: string }>;
  const namedTools = [...FULL_PROTOCOL_GEMINI.matchAll(/\b[a-z]+(?:_[a-z]+)+\b/gu)].map(([name]) => name);
  expect(namedTools).toEqual(["load_protocol"]);
  expect(catalog.map(({ name }) => name)).toEqual(expect.arrayContaining(namedTools));
});
