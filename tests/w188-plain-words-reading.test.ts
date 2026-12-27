import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  DEFAULT_ANSWER_PREFERENCES, InMemoryAtlasPageSource, InMemoryAtlasPublicationStore,
  InMemoryResearchContributorAccessStore, RESEARCH_USE_NOTICE_VERSION, ResearchContributorAccessService,
} from "@askrigor/evidence-repository";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MCP_RESULT_MAX_BYTES, plainWordsReadingModeFromEnv } from "../apps/research-mcp/src/config.js";
import { FINALIZE_REMINDER, PLAIN_WORDS_READING } from "../apps/research-mcp/src/research-finalization-gate.js";
import { registerTools, withPlainFinalizeReminder, type RegisterToolsOptions } from "../apps/research-mcp/src/register-tools.js";
import { createResearchTrialWindows } from "../apps/research-mcp/src/research-trial.js";
import { clientResultBytes, forTextClients, guidanceText } from "../apps/research-mcp/src/tool-result.js";
import { verifyResearchReceipt } from "../apps/research-mcp/src/research-receipts.js";
import { sweepFetch } from "./helpers/w140-sweep.js";

const EXPECTED = "AskRigor asks for one plain-words reading of the draft before the final check. Read it as someone who has never studied statistics, medicine or research. In the answer's language, rewrite only sentences this person couldn't use, in the fewest words that explain what they mean for them. Keep every fact, figure, unit, comparison, time period, limit, warning with all its conditions, exact quotation and link. A specialist term or figure can stand in brackets after the plain words. Leave warnings unchanged if their conditions might shift. Leave clear sentences and short lookups alone; respect requests for exact or technical terms.";
const SECRET = "synthetic-w188-finalization-secret-with-thirty-two-bytes";
const DEV = "synthetic-w188-dev", OTHER = "synthetic-w188-other", NOT_DEV = "synthetic-w188-person";
const WINDOW = { claimAccounting: false, hrpCore: false, indirectEvidence: false, minutes: 10, plainWords: true };
const text = (r: CallToolResult) => r.content.flatMap(b => b.type === "text" ? [b.text] : []);
const directions = (r: CallToolResult): string[] => r.structuredContent?.ai_guidance as string[] | undefined ?? [];
const count = (r: CallToolResult) => text(r).filter(x => x === EXPECTED).length;
const auth = (subject: string, chat: boolean) => ({
  authInfo: { token: "synthetic", clientId: "synthetic", scopes: ["research:use"],
    expiresAt: Math.floor(Date.now() / 1000) + 600, extra: { subject } },
  ...(chat ? { _meta: { "openai/locale": "en-US" } } : {}),
});
const agreement = {
  noticeVersion: RESEARCH_USE_NOTICE_VERSION, eligibleDeidentifiedResearchContributionRequired: true as const,
  prohibitedPrivateAndRawContentExcluded: true as const, proposalReviewAndNoAuthorityAcknowledged: true as const,
  paidPrivateAlternativeAcknowledged: true as const,
};
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

async function fixture(chat: boolean, supplied?: Partial<RegisterToolsOptions>) {
  vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
  vi.stubEnv("ASKRIGOR_PLAIN_WORDS_READING", "trial");
  vi.stubEnv("ASKRIGOR_PLAIN_GUIDANCE", "off");
  vi.stubEnv("ASKRIGOR_ACCOUNT_PREFERENCES", "off");
  vi.stubEnv("NCBI_TOOL", "askrigor-fixture");
  vi.stubEnv("NCBI_EMAIL", "fixture@example.test");
  vi.stubGlobal("fetch", vi.fn(sweepFetch));
  const service = new ResearchContributorAccessService({
    store: new InMemoryResearchContributorAccessStore(), identitySecret: Buffer.alloc(32, 37),
  });
  for (const subject of [DEV, OTHER, NOT_DEV]) await service.acceptFreeContributor(subject, agreement);
  const key = service.accountKeyForSubject(DEV), otherKey = service.accountKeyForSubject(OTHER);
  vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", [key, otherKey].join(","));
  let now = Date.now();
  const windows = createResearchTrialWindows(() => now);
  const reader = {
    getResearchFrontier: async () => { throw new Error("RESEARCH_FRONTIER_NOT_FOUND"); },
    searchResearchFrontiers: async () => ({ catalog_schema: "askrigor.living-evidence.research-frontier-catalog.v1" as const,
      result_count: 0, has_more: false, matches: [] }),
  };
  const options: RegisterToolsOptions = {
    researchAccessRequired: true, mcpSurface: chat ? "/mcp" : "/mcp/claude",
    researchContributorAccessService: service, researchTrialWindows: windows, findingsLibrary: false,
    atlasLookupSource: new InMemoryAtlasPageSource({ publications: new InMemoryAtlasPublicationStore() }),
    atlasLookupReader: reader,
    forumPageReader: async url => ({ url, access_state: "read", page_text: "Synthetic public study record.".repeat(60) }),
    redditReader: { readThread: async () => { throw new Error("not requested"); },
      searchThreads: async () => ({ access_state: "searched", threads: [], returned: 0 }),
      close: async () => undefined },
    ...supplied,
  };
  const handlers = new Map<string, (input: Record<string, unknown>, extra?: unknown) => Promise<CallToolResult>>();
  registerTools({ registerTool: (name: string, _config: unknown, execute: (input: Record<string, unknown>, extra?: unknown) => Promise<CallToolResult>) => {
    handlers.set(name, execute);
  } } as unknown as McpServer, options);
  const call = (name: string, input: Record<string, unknown>, subject = DEV) => handlers.get(name)!(input, auth(subject, chat));
  const open = (settings = WINDOW, subject = DEV) =>
    call("manage_research_access", { action: "set_research_trial", later_inputs: { researchTrial: settings } }, subject);
  const expire = () => { now += 11 * 60_000; };
  return { options, service, key, windows, call, open, expire };
}

/** Signed source calls have different issue-order receipts; prove every other byte, not equality of two timestamps. */
function normalized(result: CallToolResult): string {
  const receipt = result.structuredContent?.research_receipt;
  expect(typeof receipt).toBe("string");
  expect(verifyResearchReceipt(String(receipt), { secret: SECRET })).toMatchObject({ ok: true });
  const clone = { ...result,
    content: result.content.filter(b => b.type !== "text" || b.text !== EXPECTED),
    structuredContent: { ...result.structuredContent } as Record<string, unknown> };
  if (Array.isArray(clone.structuredContent.ai_guidance)) {
    const keep = directions(result).filter(d => d !== EXPECTED);
    if (keep.length) clone.structuredContent.ai_guidance = keep;
    else delete clone.structuredContent.ai_guidance;
  }
  return JSON.stringify(clone).split(String(receipt)).join("receipt");
}

describe("W188: one optional, bounded request before the existing final check", () => {
  it("is a strict trial-only switch (not dev/on)", () => {
    for (const value of ["", "off", "on", "dev", "yes", " trial ", "TRIAL"]) expect(plainWordsReadingModeFromEnv(value)).toBe("off");
    expect(plainWordsReadingModeFromEnv("trial")).toBe("trial");
    expect(PLAIN_WORDS_READING).toBe(EXPECTED);
  });

  it.each([true, false])("actual signed research results, ordinary ChatGPT=%s: both presentations, no plan", async chat => {
    // Freeze retrieval timestamps, not timers or source data; compare all non-receipt bytes.
    vi.useFakeTimers({ toFake: ["Date"] });
    const f = await fixture(chat);
    const cases: [string, Record<string, unknown>][] = [
      ["search_pubmed", { query: "synthetic treatment", page_size: 2 }],
      ["search_research_frontiers", { query: "synthetic", research_target: "Synthetic target" }],
      ["read_forum_thread", { url: "https://forum.example.test/t/thread/1" }],
      ["search_reddit_threads", { query: "synthetic" }],
    ];
    // Get the ordinary results first; the server mode can be trial without a window.
    const before = await Promise.all(cases.map(([name, args]) => f.call(name, args)));
    expect(before.map(count)).toEqual([0, 0, 0, 0]);
    expect((await f.open()).structuredContent?.researchTrial).toMatchObject({ plainWords: true });
    for (const [i, [name, args]] of cases.entries()) {
      const on = await f.call(name, args);
      expect(on.isError, name).not.toBe(true);
      expect(count(on), name).toBe(1);
      expect(directions(on).filter(d => d === EXPECTED), name).toEqual(chat ? [] : [EXPECTED]);
      expect(normalized(on), name).toBe(normalized(before[i]!));
      console.log("W188_DELIVERED " + JSON.stringify({ app: chat ? "ChatGPT" : "Claude", tool: name,
        text: text(on).find(x => x === EXPECTED), structured: directions(on).find(x => x === EXPECTED) ?? null,
        bytes: Buffer.byteLength(EXPECTED, "utf8") }));
    }
    // The final check receives the draft, not a request to rewrite it afterwards.
    const final = await f.call("finalize_research", { receipts: [], research_target: "Synthetic", answer_draft: "Already written." });
    expect(count(final)).toBe(0);
    expect(directions(final)).not.toContain(EXPECTED);
    expect(count(await f.call("manage_research_access", { action: "inspect" }))).toBe(0);
  });

  it.each([true, false])("byte-identical control, gates and full result on both surfaces: ChatGPT=%s", async chat => {
    const f = await fixture(chat);
    // Same frozen raw result at the real existing carrier. Registration and valid audits use this exact reminder.
    const raw: CallToolResult = { content: [guidanceText(FINALIZE_REMINDER)], structuredContent: { ok: true, research_receipt: "synthetic" } };
    const respond = async () => raw;
    const ordinary = forTextClients("validate_study_method_audit", respond);
    const wrapped = forTextClients("validate_study_method_audit", withPlainFinalizeReminder("validate_study_method_audit", respond, f.options));
    const run = (subject = DEV) => wrapped({}, auth(subject, chat));
    const before = await ordinary({}, auth(DEV, chat));
    expect(await run()).toEqual(before);
    await f.open();
    const on = await run();
    expect(count(on)).toBe(1);
    expect(directions(on).filter(d => d === EXPECTED)).toEqual(chat ? [] : [EXPECTED]);
    for (const name of ["manage_research_access", "validate_review_method_audit", "acquire_open_full_text", "continue_open_full_text"]) {
      const route = forTextClients(name, withPlainFinalizeReminder(name, respond, f.options));
      expect(count(await route({}, auth(DEV, chat))), name).toBe(1);
    }
    expect(await run(OTHER)).toEqual(before);
    expect(await run(NOT_DEV)).toEqual(before);
    expect(await wrapped({}, undefined)).toEqual(await ordinary({}, undefined));
    for (const options of [{ ...f.options, mcpSurface: "/mcp/gemini" as const }, { ...f.options, leanCatalog: true }]) {
      expect(await forTextClients("validate_study_method_audit", withPlainFinalizeReminder("validate_study_method_audit", respond, options))({}, auth(DEV, chat))).toEqual(before);
    }
    const action = { ...auth(DEV, chat), surface: "action" as const };
    expect(await wrapped({}, action)).toEqual(await ordinary({}, action));
    const failed = { ...raw, isError: true };
    const bad = forTextClients("validate_study_method_audit", withPlainFinalizeReminder("validate_study_method_audit", async () => failed, f.options));
    expect(await bad({}, auth(DEV, chat))).toEqual(await forTextClients("validate_study_method_audit", async () => failed)({}, auth(DEV, chat)));
    const extraRoutes = ["search_research_frontiers", "read_forum_thread", "search_reddit_threads"];
    for (const name of extraRoutes) {
      const unsigned = { content: [{ type: "text" as const, text: "Search not signed." }], structuredContent: { ok: true } };
      const route = forTextClients(name, withPlainFinalizeReminder(name, async () => unsigned, f.options));
      expect(await route({}, auth(DEV, chat))).toEqual(await forTextClients(name, async () => unsigned)({}, auth(DEV, chat)));
    }
    const baseBudget = clientResultBytes(raw, chat);
    const large = { ...raw, content: [...raw.content, { type: "text" as const, text: "x".repeat(MCP_RESULT_MAX_BYTES - baseBudget - 10) }] };
    expect(clientResultBytes(large, chat)).toBeLessThanOrEqual(MCP_RESULT_MAX_BYTES);
    const bounded = forTextClients("validate_study_method_audit", withPlainFinalizeReminder("validate_study_method_audit", async () => large, f.options));
    expect(await bounded({}, auth(DEV, chat))).toEqual(await forTextClients("validate_study_method_audit", async () => large)({}, auth(DEV, chat)));
    // No preference read on off; active trial fails closed on read error or expressed expertise, regardless of UI switch.
    const saved = await f.service.saveAnswerPreferences(f.key, null, { ...DEFAULT_ANSWER_PREFERENCES, subjects: { statistics: ["i-squared"] } });
    expect(saved).not.toBeNull();
    expect(await run()).toEqual(before);
    await f.service.clearAnswerPreferences(f.key, saved!.revision);
    const fail = vi.spyOn(f.service, "readAnswerPreferences").mockRejectedValue(new Error("synthetic storage failure"));
    expect(await run()).toEqual(before);
    fail.mockClear();
    vi.stubEnv("ASKRIGOR_PLAIN_WORDS_READING", "off");
    expect(await run()).toEqual(before);
    expect(fail).not.toHaveBeenCalled();
    fail.mockRestore();
    vi.stubEnv("ASKRIGOR_PLAIN_WORDS_READING", "trial");
    f.expire();
    expect(await run()).toEqual(before);
    await f.open({ ...WINDOW, plainWords: false });
    expect(await run()).toEqual(before);
    expect((await f.open(WINDOW, NOT_DEV)).isError).toBe(true);
  });
});
