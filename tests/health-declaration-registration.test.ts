import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { InMemoryResearchContributorAccessStore, RESEARCH_USE_NOTICE_VERSION, ResearchContributorAccessService } from "@askrigor/evidence-repository";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HEALTH_QUESTION_REQUEST, HEALTH_QUESTION_NOT_USED, outsideHealthRegistered } from "../apps/research-mcp/src/health-declaration.js";
import { currentHrpCore, registerTools, type RegisterToolsOptions } from "../apps/research-mcp/src/register-tools.js";
import { hrpCoreDigest } from "../apps/research-mcp/src/hrp-core.js";
import { ASKED_REQUEST } from "../apps/research-mcp/src/research-steering.js";
import { NAMED_VIDEOS_SIGNED } from "../apps/research-mcp/src/findings/card.js";
import { PLAIN_ANSWER_LIMITS } from "../apps/research-mcp/src/research-finalization-gate.js";
import { RESEARCH_PLANNER_RUBRIC, researchPlanOf, type ResearchPlanner } from "../apps/research-mcp/src/research-planner.js";
import { createResearchTrialWindows } from "../apps/research-mcp/src/research-trial.js";
import { verifyResearchReceipt } from "../apps/research-mcp/src/research-receipts.js";

const SECRET = "health-declaration-registration-test-secret";
const reason = "The question is about the classical limit of quantum mechanics";
const declaration = { touches_health_or_safety: false, reason };
const PLAIN = { researchTarget: "How does the classical limit arise?", text: "Action scales matter.", claims: ["Action scales matter."] };
const CHATGPT = { "openai/locale": "en-US" };

afterEach(() => {
  vi.unstubAllEnvs();
});

const AGREEMENT = {
  noticeVersion: RESEARCH_USE_NOTICE_VERSION,
  eligibleDeidentifiedResearchContributionRequired: true as const,
  prohibitedPrivateAndRawContentExcluded: true as const,
  proposalReviewAndNoAuthorityAcknowledged: true as const,
  paidPrivateAlternativeAcknowledged: true as const,
};
type Result = CallToolResult & { structuredContent?: Record<string, unknown> };
const texts = (result: Result): string[] => result.content.flatMap((block) => block.type === "text" ? [block.text] : []);
const service = async () => {
  const made = new ResearchContributorAccessService({ store: new InMemoryResearchContributorAccessStore(),
    identitySecret: new TextEncoder().encode("synthetic-research-identity-secret-with-at-least-thirty-two-bytes") });
  for (const subject of ["auth0|dev", "auth0|person"]) await made.acceptFreeContributor(subject, AGREEMENT);
  return made;
};
const extraOf = (subject: string, chatGpt: boolean) => ({ authInfo: { token: "t", clientId: "c", scopes: ["research:use"],
  expiresAt: Math.floor(Date.now() / 1_000) + 60, extra: { subject } }, ...(chatGpt ? { _meta: CHATGPT } : {}) });

/** A planner whose reply is the one given, over a plan of one task that a light lane may have. */
const planner = (reply: Record<string, unknown>, followUp = false): ResearchPlanner => ({ enabled: true, dailyCapUsd: 3,
  accountDailyCalls: 10, lane: async () => undefined, plan: async () => ({ planning: { status: "planned", plan: researchPlanOf({
    about: "Classical limits.", steering_choice: "none", tasks: [{ task: "Read the derivation",
      kind: "full_text", could_change: "conclusion", sources: 1 }], ...reply }, 1, "sk-none", followUp)! }, cached: false, costUsd: 0,
  milliseconds: 1 }) });

/** The connector's own tools, as a client gets their results. */
async function server(mode: string, options: Partial<RegisterToolsOptions> = {}) {
  vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
  vi.stubEnv("ASKRIGOR_HRP_CORE", mode);
  const access = await service();
  vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", access.accountKeyForSubject("auth0|dev"));
  const handlers = new Map<string, (input: unknown, extra?: unknown) => Promise<CallToolResult>>();
  registerTools({ registerTool: (name: string, _config: unknown, execute: (input: unknown, extra?: unknown) => Promise<CallToolResult>) => {
    handlers.set(name, execute);
  } } as unknown as McpServer, { relevantInstructions: true, researchAccessRequired: true, mcpSurface: "/mcp", researchContributorAccessService: access,
    ...options });
  const call = async (tool: string, input: Record<string, unknown>, who: { subject?: string; chatGpt?: boolean } = {}): Promise<Result> =>
    await handlers.get(tool)!(input, extraOf(who.subject ?? "auth0|person", who.chatGpt === true)) as Result;
  const register = (who: { subject?: string; chatGpt?: boolean } = {}, later?: Record<string, unknown>,
    plainAnswer: Record<string, unknown> = PLAIN) => call("manage_research_access", { action: "register_plain_answer", plainAnswer,
    ...(later === undefined ? {} : { later_inputs: later }) }, who);
  return { call, register, access };
}
const dev = { subject: "auth0|dev", chatGpt: true };
const receiptOf = (r: Result) => {
  expect(r.isError, JSON.stringify(r.structuredContent?.error ?? r.structuredContent?.problems)).not.toBe(true);
  return r.structuredContent!.research_receipt as string;
};
const signed = (r: Result) => {
  const token = verifyResearchReceipt(receiptOf(r), { secret: SECRET });
  if (!token.ok) throw new Error(token.reason);
  return token.claims;
};
const stable = (r: Result) => JSON.stringify(r).replaceAll(receiptOf(r), "<receipt>");
const said = (r: Result) => texts(r).join("\n");
const window = { minutes: 5, indirectEvidence: false, claimAccounting: false, hrpCore: false };

describe("inspect and registration", () => {
  it.each([undefined, "off", "trial"])("ignores declarations outside an enabled window (%s)", async mode => {
    vi.stubEnv("ASKRIGOR_HEALTH_DECLARATION", mode);
    const { call, register } = await server("off");
    expect(JSON.stringify(await call("manage_research_access", { action: "inspect" }, dev))).not.toContain(HEALTH_QUESTION_REQUEST);
    const baseline = stable(await register(dev));
    expect(stable(await register(dev))).toBe(baseline);
    for (const health_question of [declaration, null]) {
      const r = await register(dev, { health_question });
      expect(stable(r)).toBe(baseline);
      expect(signed(r)).not.toHaveProperty("hq");
    }
  });
  it.each(["dev", "on", "trial"])("asks once after the person's words in text and next_step (%s)", async mode => {
    vi.stubEnv("ASKRIGOR_HEALTH_DECLARATION", mode);
    const { call } = await server("off", { researchPlanner: planner({ lane: "research" }) });
    if (mode === "trial") await call("manage_research_access", { action: "set_research_trial",
      later_inputs: { researchTrial: { ...window, healthDeclaration: true } } }, dev);
    const inspect = (who: typeof dev) => call("manage_research_access", { action: "inspect" }, who);
    const result = await inspect(dev);
    for (const text of [said(result), String(result.structuredContent?.next_step)]) {
      expect(text.split(HEALTH_QUESTION_REQUEST)).toHaveLength(2);
      expect(text).toContain(ASKED_REQUEST + " " + HEALTH_QUESTION_REQUEST);
    }
    expect(JSON.stringify(await inspect({ ...dev, subject: "auth0|inactive" }))).not.toContain(HEALTH_QUESTION_REQUEST);
  });
  it("signs only the boolean and gives the approved paragraph at registration", async () => {
    vi.stubEnv("ASKRIGOR_HEALTH_DECLARATION", "on");
    const { register } = await server("off");
    const r = await register(dev, { health_question: declaration });
    expect(said(r)).toContain("ends without the comparison. " + outsideHealthRegistered(reason));
    expect(said(r).split(outsideHealthRegistered(reason))).toHaveLength(2);
    expect(signed(r).hq).toBe("0");
    for (const word of ["classical", "quantum", "mechanics"]) {
      expect(receiptOf(r)).not.toContain(word);
      expect(JSON.stringify(signed(r))).not.toContain(word);
    }
    const yes = await register(dev, { health_question: { touches_health_or_safety: true } });
    expect(signed(yes).hq).toBe("1");
    expect(said(yes)).not.toContain("Declared outside health and safety:");
    const baseline = stable(await register(dev));
    expect(stable(await register(dev))).toBe(baseline);
    for (const value of [{ touches_health_or_safety: false }, { ...declaration, reason: " . " },
      { ...declaration, reason: "x".repeat(301) }, { touches_health_or_safety: "false" }, {}, null, "false"]) {
      const bad = await register(dev, { health_question: value });
      expect(signed(bad)).not.toHaveProperty("hq");
      expect(said(bad)).toContain(HEALTH_QUESTION_NOT_USED);
      expect(stable(bad).replaceAll(HEALTH_QUESTION_NOT_USED + " ", "")).toBe(baseline);
    }
  });
  it("passes only the enabled any-field flag to the server planner", async () => {
    for (const mode of ["on", "off"]) {
      vi.stubEnv("ASKRIGOR_HEALTH_DECLARATION", mode);
      const stub = planner({ lane: "research" });
      const plan = vi.spyOn(stub, "plan");
      const { register } = await server("off", { researchPlanner: stub });
      await register(dev, { asked: PLAIN.researchTarget, health_question: declaration });
      expect(plan).toHaveBeenCalledOnce();
      const source = plan.mock.calls[0]![0];
      if (mode === "on") expect(source).toHaveProperty("anyField", true);
      else expect(source).not.toHaveProperty("anyField");
      expect(JSON.stringify(plan.mock.calls)).not.toContain(reason);
    }
  });
  it("measures the HRP core in the ChatGPT registration", async () => {
    vi.stubEnv("ASKRIGOR_HEALTH_DECLARATION", "on");
    const { register } = await server("on");
    for (const text of ["", "x".repeat(300), "界".repeat(300)]) {
      const r = await register(dev, text ? { health_question: { ...declaration, reason: text } } : {});
      expect(r.structuredContent?.hrp_core_status).toBe("here");
      const bytes = Buffer.byteLength(JSON.stringify({ content: r.content, structuredContent: r.structuredContent }));
      console.info("Registration bytes with core", text ? Buffer.byteLength(text) : 0, bytes);
    }
  });
  it("signs maximum claims, named videos, full research, accounting and caller planning", async () => {
    vi.stubEnv("ASKRIGOR_HEALTH_DECLARATION", "on");
    vi.stubEnv("ASKRIGOR_CLAIM_ACCOUNTING", "on");
    vi.stubEnv("ASKRIGOR_OWN_AI_PLANNER", "trial");
    const { register, call } = await server("on", { researchTrialWindows: createResearchTrialWindows() });
    await call("manage_research_access", { action: "set_research_trial",
      later_inputs: { researchTrial: { ...window, ownAiPlanner: true } } }, dev);
    const claims = Array.from({ length: PLAIN_ANSWER_LIMITS.claims }, (_, i) =>
      ("Claim " + i + " ").padEnd(PLAIN_ANSWER_LIMITS.claimCharacters - 1, "a") + ".");
    const videos = Array.from({ length: NAMED_VIDEOS_SIGNED }, (_, i) => "https://youtu.be/W41fixture" + i);
    const grant = "Please do the full research.";
    const plain = { ...PLAIN, claims, text: claims.join(" ") };
    const linked = { asked: [videos.join(" "), grant], full_research_authorization: grant,
      health_question: declaration, hrpCoreHeld: hrpCoreDigest((await currentHrpCore(true))!) };
    const pending = signed(await register(dev, linked, plain));
    expect(pending).toMatchObject({ sf: "supplied", first: "1", fr: "1", hq: "0", core: expect.any(String) });
    expect(pending).not.toHaveProperty("own_plan");
    expect(pending.claims).toHaveLength(claims.length);
    expect(pending.vids).toHaveLength(NAMED_VIDEOS_SIGNED);
    // Exercise the maximum caller-planning receipt too, with the same links declared unrelated to the question.
    const later = { ...linked, source_first: "incidental" };
    const r = await register(dev, later, plain);
    expect(signed(r)).toMatchObject({ claims: expect.any(Array), vids: expect.any(Array), first: "1", fr: "1",
      hq: "0", own_plan: expect.any(String), core: expect.any(String) });
    expect(signed(r).claims).toHaveLength(claims.length);
    expect(signed(r).vids).toHaveLength(NAMED_VIDEOS_SIGNED);
    const plan = { status: "submitted", receipt: receiptOf(r), screen_searches: 1,
      requirements: { open_discovery: false, community_discovery: false, reading_depth: "full_text",
        open_discovery_not_applicable_reason: "One named derivation.", family_follow_up_task: null,
        options_checklist: { status: "not_applicable", reason: "One source." } },
      reply: { about: "Classical limits.", steering_choice: "none", lane: "research", person_said_go_on: false,
        left_out: [], discovery_searches: [], tasks: [{ task: "Read the named derivation.", kind: "full_text",
          claims: claims.map((_, i) => i + 1), could_change: "conclusion", discovery: false, person_asked: false, sources: 1 }] } };
    const complete = await register(dev, { ...later, own_ai_plan: plan }, plain);
    expect(signed(complete)).toMatchObject({ own_lane: "research", hq: "0" });
    const { hrpCoreHeld: _held, ...unheld } = later;
    const withCore = await register(dev, { ...unheld, own_ai_plan: plan }, plain);
    expect(signed(withCore)).toMatchObject({ own_lane: "research", hq: "0", fr: "1", first: "1" });
    console.info("Largest signed registration receipt", Math.max(receiptOf(withCore).length, receiptOf(complete).length));
    vi.stubEnv("ASKRIGOR_CLAIM_ACCOUNTING", "off");
    const ordinary = await register(dev, { health_question: declaration, asked: PLAIN.researchTarget });
    expect(ordinary.structuredContent?.own_ai_planner).toMatchObject({ rubric: RESEARCH_PLANNER_RUBRIC });
  });
});
