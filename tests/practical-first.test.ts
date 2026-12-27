import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { InMemoryResearchContributorAccessStore, ResearchContributorAccessService, RESEARCH_USE_NOTICE_VERSION } from "@askrigor/evidence-repository";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ANSWER_LAYOUT_REQUEST, PRACTICAL_LAYOUT, PRACTICAL_SCOPE, PRACTICAL_REMINDER_POINTER,
  answerLayout, practicalFirstEnabled, withPracticalLayout } from "../apps/research-mcp/src/practical-first.js";
import { registerTools, type RegisterToolsOptions } from "../apps/research-mcp/src/register-tools.js";
import { FINALIZE_REMINDER, FINALIZE_REMINDER_PLAIN } from "../apps/research-mcp/src/research-finalization-gate.js";
import { issueResearchReceipt, verifyResearchReceipt } from "../apps/research-mcp/src/research-receipts.js";
import { MCP_RESULT_MAX_BYTES } from "../apps/research-mcp/src/config.js";
import { clientResultBytes } from "../apps/research-mcp/src/tool-result.js";

const SECRET = "w245-synthetic-layout-test-secret";
const TARGET = "Should I use this synthetic filter?";
const CLAIM = "A filter may help.";
const PLAIN = { researchTarget: TARGET, text: CLAIM, claims: [CLAIM] };
const WHO = "auth0|dev";
const DOI = "10.1000/synthetic-filter";
const READ = "full text read, methods audited by AskRigor";
const key = { id: DOI, status: "validated", read_depth: "full_text_audited", funding: "not_checked", answer_marker: "Trial" };
const agreement = { noticeVersion: RESEARCH_USE_NOTICE_VERSION, eligibleDeidentifiedResearchContributionRequired: true as const,
  prohibitedPrivateAndRawContentExcluded: true as const, proposalReviewAndNoAuthorityAcknowledged: true as const,
  paidPrivateAlternativeAcknowledged: true as const };
type Result = CallToolResult & { structuredContent?: Record<string, unknown> };
const text = (r: Result) => r.content.flatMap(b => b.type === "text" ? [b.text] : []).join("\n");
const receipt = (r: Result) => {
  expect(r.isError, text(r)).not.toBe(true);
  const token = r.structuredContent?.research_receipt;
  expect(typeof token, text(r)).toBe("string");
  return token as string;
};
const claims = (r: Result) => {
  const read = verifyResearchReceipt(receipt(r), { secret: SECRET });
  if (!read.ok) throw Error(read.reason);
  return read.claims;
};
const copies = (r: Result) => text(r).split("Practical answer first. For this question").length - 1;
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
async function server(mode: string, options: Partial<RegisterToolsOptions> = {}) {
  vi.stubEnv("ASKRIGOR_PRACTICAL_FIRST", mode);
  vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
  vi.stubEnv("ASKRIGOR_RESEARCH_PLANNER", "off");
  vi.stubEnv("ASKRIGOR_OWN_AI_PLANNER", "off");
  vi.stubEnv("ASKRIGOR_PLAIN_GUIDANCE", "off");
  const service = new ResearchContributorAccessService({ store: new InMemoryResearchContributorAccessStore(),
    identitySecret: new TextEncoder().encode("synthetic-w245-identity-not-a-secret-123456789") });
  for (const subject of [WHO, "auth0|other"]) await service.acceptFreeContributor(subject, agreement);
  vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", service.accountKeyForSubject(WHO));
  const handlers = new Map<string, (input: unknown, extra?: unknown) => Promise<Result>>();
  registerTools({ registerTool: (name: string, _config: unknown, execute: (input: unknown, extra?: unknown) => Promise<Result>) =>
    handlers.set(name, execute) } as unknown as McpServer, { mcpSurface: "/mcp", researchAccessRequired: true,
    researchContributorAccessService: service, findingsLibrary: false, ...options });
  const call = (name: string, input: Record<string, unknown>, subject = WHO, chat = true) => handlers.get(name)!(input, {
    authInfo: { token: "synthetic", clientId: "c", scopes: ["research:use"], expiresAt: Date.now()/1000+3600, extra: { subject } },
    ...(chat ? { _meta: { "openai/locale": "en" } } : {}) });
  const register = (kind?: unknown, subject = WHO, plain = PLAIN, chat = true) => call("manage_research_access",
    { action: "register_plain_answer", plainAnswer: plain, ...(kind === undefined ? {} : { later_inputs: { answer_layout: kind } }) }, subject, chat);
  const menu = (r: Result, target = TARGET, additions: Record<string, unknown> = {}, subject = WHO, chat = true) =>
    call("manage_research_access", { action: "plan_research", later_inputs: { researchMenu: {
      research_target: target, plain_answer_receipt: receipt(r), steering_choice: "none",
      tasks: [{ task: "Read the invented trial.", kind: "full_text", could_change: "conclusion", sources: 1 }],
      person_answered: true, allocation: [{ task: 1, minutes: 2 }], ...additions } } }, subject, chat);
  return { call, register, menu, service };
}

describe("W245 practical answer first", () => {
  it("has one short declaration for every field, with a safe ordinary default", () => {
    expect(ANSWER_LAYOUT_REQUEST.length).toBeLessThanOrEqual(500);
    expect(ANSWER_LAYOUT_REQUEST).toContain("Does X work?");
    expect(ANSWER_LAYOUT_REQUEST).toContain("Saved Detailed answers");
    expect(ANSWER_LAYOUT_REQUEST).toContain("urgent safety action first");
    for (const value of [undefined, null, false, "Practical", {}, "usual"]) expect(answerLayout(value)).toBe("usual");
    expect(answerLayout("practical")).toBe("practical");
    for (const v of ["off", "", "on", "trial", "unknown"]) expect(practicalFirstEnabled(true, v)).toBe(false);
    expect(practicalFirstEnabled(false, "dev")).toBe(false);
    expect(practicalFirstEnabled(true, "dev")).toBe(true);
  });
  it("keeps the attacked requirements in the reviewed layout, not in checks or a false panel promise", () => {
    for (const part of ["before research or questions", "same group, comparator and time", "not comparable",
      "A harm nobody measured is unknown, not absent", "which flaw and what it means here",
      "amounts, times, and how", "what to do if they can't reach it", "at most three questions",
      "AskRigor has no record of that reading", "exact sentence and conclusion", "Give the tick only when verified",
      "required detail that no panel actually shows", "existing check, save and consent ending"]) expect(PRACTICAL_LAYOUT).toContain(part);
    expect(PRACTICAL_SCOPE).toContain("rules on reading depth, who paid, uncertainty, source sentences and care out of reach stay");
    const huge = { content: [{ type: "text" as const, text: "x".repeat(MCP_RESULT_MAX_BYTES) }] };
    expect(withPracticalLayout(huge, true)).toBe(huge);
  });
  it("signs per-question kinds, not the account's last choice; invalid/cross-account/target/continuation do not carry layout", async () => {
    const s = await server("dev");
    const inspect = await s.call("manage_research_access", { action: "inspect" });
    expect(text(inspect)).toContain(ANSWER_LAYOUT_REQUEST);
    expect(text(await s.call("manage_research_access", { action: "inspect" }, "auth0|other"))).not.toContain(ANSWER_LAYOUT_REQUEST);
    const p = await s.register("practical"), u = await s.register("usual");
    expect(claims(p).al).toBe("practical");
    expect(claims(u).al).toBe("usual");
    expect(claims(await s.register({ bad: true })).al).toBe("usual");
    expect(claims(await s.register(undefined)).al).toBe("usual");
    expect(claims(await s.register("practical", "auth0|other")).al).toBeUndefined();
    expect(copies(p)).toBe(0);
    expect(copies(await s.menu(p))).toBe(1);
    expect(copies(await s.menu(u))).toBe(0);
    expect(copies(await s.menu(p, "Another question"))).toBe(0);
    expect(copies(await s.menu(p, TARGET, {}, "auth0|other"))).toBe(0);
    expect(copies(await s.menu(p, TARGET, { done: [1] }))).toBe(0);
    expect(text(p)).toContain(PRACTICAL_REMINDER_POINTER);
    expect(text(u)).toContain(PRACTICAL_REMINDER_POINTER);
    const off = await server("off");
    const r = await off.register("practical");
    expect(claims(r).al).toBeUndefined();
    expect(text(r)).toContain(FINALIZE_REMINDER);
    expect(text(r)).not.toContain(PRACTICAL_REMINDER_POINTER);
    expect(copies(await off.menu(r))).toBe(0);
  });

  it.each([true, false])("one synthetic run, first failed check only, then pass (ChatGPT=%s)", async chat => {
    const s = await server("dev");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ meta: { count: 0, next_cursor: null }, results: [] }), { status: 200 })));
    const results: Result[] = [];
    results.push(await s.call("manage_research_access", { action: "inspect" }, WHO, chat));
    const reg = await s.register("practical", WHO, PLAIN, chat); results.push(reg);
    const plan = await s.menu(reg, TARGET, {}, WHO, chat); results.push(plan);
    expect(copies(plan)).toBe(chat ? 1 : 2); // text and structured-only JSON are separate client views
    const found = await s.call("search_europe_pmc", { query: "synthetic filter", later_inputs: { index: "all_journals" } }, WHO, chat);
    results.push(found);
    expect(text(found)).toContain(PRACTICAL_REMINDER_POINTER);
    expect(copies(found)).toBe(0);
    const audit = issueResearchReceipt("study_audit", { doi: DOI, content: "a".repeat(16) }, { secret: SECRET });
    const input = { research_target: TARGET, answer_draft: `[Trial](https://doi.org/${DOI}) (${READ}). The benefit is uncertain.`,
      key_sources: [{ ...key, funding: undefined }], receipts: [receipt(reg), receipt(found), audit],
      later_inputs: { source_reading: [{ source: DOI, reading: "full_text_audited", quote: READ }] },
      plain_answer_comparison: [{ claim: CLAIM, outcome: "not_checked" }] };
    const failed = await s.call("finalize_research", input, WHO, chat); results.push(failed);
    expect(failed.structuredContent?.status, text(failed)).toBe("not_ready");
    expect(copies(failed)).toBe(chat ? 1 : 2);
    const repeat = await s.call("finalize_research", { ...input, round_token: failed.structuredContent?.round_token,
      carried_state: failed.structuredContent?.carry_forward }, WHO, chat);
    expect(copies(repeat)).toBe(0);
    const fixed = await s.call("finalize_research", { ...input, key_sources: [key],
      round_token: repeat.structuredContent?.round_token, carried_state: repeat.structuredContent?.carry_forward }, WHO, chat);
    results.push(fixed);
    expect(["ready", "ready_with_limits"], text(fixed)).toContain(fixed.structuredContent?.status);
    expect(copies(fixed)).toBe(0);
    expect(results.every(r => clientResultBytes(r, chat) <= MCP_RESULT_MAX_BYTES)).toBe(true);
  });
});
