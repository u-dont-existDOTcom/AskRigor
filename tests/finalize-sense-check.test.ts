import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { afterEach, describe, expect, it, vi } from "vitest";

import { InMemoryResearchContributorAccessStore, RESEARCH_USE_NOTICE_VERSION, ResearchContributorAccessService,
  researchAccountReference } from "@askrigor/evidence-repository";

import { GEMINI_RUN_ROUTE, issueGeminiRun } from "../apps/research-mcp/src/gemini-run-receipts.js";
import { registerTools, type RegisterToolsOptions } from "../apps/research-mcp/src/register-tools.js";
import type { SenseCheckReader } from "../apps/research-mcp/src/sense-check.js";

const SECRET = "synthetic-finalization-sense-check-test-secret";
const DEV = "auth0|fixture-dev";
const OTHER = "auth0|fixture-other";
const SENTENCE = "The office's hours on Monday prove it opens all weekend.";
const first = { coverage: "complete", coverageReason: "", findings: [{
  id: "local-1", kind: "does_not_follow", quotes: [{ role: "claim", text: SENTENCE }],
  term: null, reason: "The evidence covers a different day.", repair: "State only the hours supported.",
}] };
const second = { coverage: "complete", coverageReason: "", verdicts: [{
  id: "local-1", decision: "confirm", kind: "does_not_follow", reason: "Monday does not establish weekend hours.",
}] };
const caller = { mode: "caller", first: { ...first, company: "google" }, second: { ...second, company: "openai" } };
const devVenice = vi.fn<SenseCheckReader>(async ({ stage }) => ({ text: JSON.stringify(stage === "first" ? first : second) }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

async function accountService() {
  vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
  const service = new ResearchContributorAccessService({ store: new InMemoryResearchContributorAccessStore(),
    identitySecret: new TextEncoder().encode("synthetic-finalization-identity-secret") });
  for (const subject of [DEV, OTHER]) await service.acceptFreeContributor(subject, {
    noticeVersion: RESEARCH_USE_NOTICE_VERSION,
    eligibleDeidentifiedResearchContributionRequired: true,
    prohibitedPrivateAndRawContentExcluded: true,
    proposalReviewAndNoAuthorityAcknowledged: true,
    paidPrivateAlternativeAcknowledged: true,
  });
  vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", researchAccountReference(service.accountKeyForSubject(DEV)));
  return service;
}

function server(options: RegisterToolsOptions) {
  type Handler = (input: unknown, extra?: unknown) => Promise<CallToolResult>;
  const handlers = new Map<string, Handler>();
  registerTools({
    registerTool: (name: string, _config: unknown, handler: Handler) => { handlers.set(name, handler); },
  } as unknown as McpServer, {
    mcpSurface: "/mcp/claude", researchAccessRequired: true, findingsLibrary: false, senseCheckReader: devVenice,
    secondReader: { enabled: false, readAnswer: async () => ({ status: "skipped", reason: "fixture" }) },
    meaningJudge: { enabled: false, judge: async () => { throw new Error("Disabled fixture judge"); } },
    ...options,
  });
  return (name: string, input: Record<string, unknown>, subject = DEV) => handlers.get(name)!(input, {
    authInfo: { token: "synthetic-token", clientId: "synthetic-client", scopes: ["research:use"],
      expiresAt: Math.floor(Date.now() / 1_000) + 60, extra: { subject } },
  });
}

const fullInput = {
  answer_draft: SENTENCE, research_target: "What are the office's hours?", receipts: [], key_sources: [],
  later_inputs: { findings_save: "off", asked: "When is the office open on weekends?" },
};
const rendered = (result: CallToolResult) => result.content.map((block) => block.type === "text" ? block.text : "").join("\n");

describe("sense check at the ordinary final-check entry points", () => {
  it("advertises both prompts only on an active development account while the switch is on", async () => {
    const call = server({ researchContributorAccessService: await accountService() });
    const inspect = (subject = DEV) => call("manage_research_access", { action: "inspect" }, subject);
    expect((await inspect()).structuredContent?.sense_check).toBeUndefined();
    vi.stubEnv("ASKRIGOR_SENSE_CHECK", "on");
    const active = await inspect();
    expect(active.structuredContent?.sense_check).toMatchObject({
      first_reader: expect.stringContaining("unexplained_term"), second_reader: expect.stringContaining("independently decide"),
      instruction: expect.stringContaining("Fix every confirmed sense-check item"),
    });
    expect(rendered(active)).not.toContain('{"mode":"server"}');
    expect((await inspect(OTHER)).structuredContent?.sense_check).toBeUndefined();
    vi.stubEnv("ASKRIGOR_SENSE_CHECK_VENICE", "on");
    expect(rendered(await inspect())).toContain('{"mode":"server"}');
  });

  it("returns confirmed items without altering the ordinary check's status, required fixes or limits", async () => {
    vi.stubEnv("ASKRIGOR_SENSE_CHECK", "on");
    vi.stubEnv("ASKRIGOR_SENSE_CHECK_VENICE", "on");
    const call = server({ researchContributorAccessService: await accountService() });
    const baseline = await call("finalize_research", fullInput);
    const result = await call("finalize_research", { ...fullInput, later_inputs: { ...fullInput.later_inputs, sense_check: caller } });
    expect(result.structuredContent).toMatchObject({
      status: baseline.structuredContent?.status, next_steps: baseline.structuredContent?.next_steps,
      limits: baseline.structuredContent?.limits,
      sense_check: { route: "caller", status: "complete", fix: [{ kind: "does_not_follow" }], notes: [] },
    });
    expect(rendered(result)).toContain("The evidence covers a different day.");
    expect(devVenice).not.toHaveBeenCalled();
  });

  it("ignores the same request outside the pilot and requires the second switch for a Venice read", async () => {
    const call = server({ researchContributorAccessService: await accountService() });
    const request = { ...fullInput, later_inputs: { ...fullInput.later_inputs, sense_check: { mode: "server" } } };
    const defaultOff = await call("finalize_research", request);
    expect(defaultOff.structuredContent?.sense_check).toBeUndefined();
    expect(rendered(defaultOff)).not.toContain("sense_check");
    vi.stubEnv("ASKRIGOR_SENSE_CHECK", "on");
    const fallbackOff = await call("finalize_research", request);
    expect(fallbackOff.structuredContent?.sense_check).toMatchObject({ status: "unavailable" });
    expect(devVenice).not.toHaveBeenCalled();
    vi.stubEnv("ASKRIGOR_SENSE_CHECK_VENICE", "on");
    expect((await call("finalize_research", request, OTHER)).structuredContent?.sense_check).toBeUndefined();
    expect(devVenice).not.toHaveBeenCalled();
    expect((await call("finalize_research", request)).structuredContent?.sense_check).toMatchObject({
      route: "venice", status: "complete", fix: [{ kind: "does_not_follow" }],
    });
    expect(devVenice).toHaveBeenCalledTimes(2);
    expect(JSON.parse(devVenice.mock.calls[0]![0].input)).toEqual({
      answer: SENTENCE, question: fullInput.later_inputs.asked,
    });
  });

  it("checks one passing Gemini draft per signed owner run across request-local server instances", async () => {
    vi.stubEnv("ASKRIGOR_SENSE_CHECK", "on");
    vi.stubEnv("ASKRIGOR_SENSE_CHECK_VENICE", "on");
    const service = await accountService();
    const options: RegisterToolsOptions = { researchContributorAccessService: service,
      mcpSurface: GEMINI_RUN_ROUTE, geminiFinalCheckEnabled: true };
    const input = (subject: string) => ({
      run: issueGeminiRun({ secret: SECRET, route: GEMINI_RUN_ROUTE, account: subject }, Date.now()),
      answer_draft: SENTENCE, receipts: [], key_sources: [], sections: [],
    });
    const devInput = input(DEV);
    expect((await server(options)("finalize_research", devInput, OTHER)).structuredContent?.code).toBe("invalid_run");
    expect((await server(options)("finalize_research", input(OTHER), OTHER)).structuredContent?.sense_check).toBeUndefined();
    expect(devVenice).not.toHaveBeenCalled();
    const initial = await server(options)("finalize_research", devInput);
    expect(initial.structuredContent).toMatchObject({ status: "passed", problems: [],
      sense_check: { route: "venice", status: "partial", fix: [{ kind: "does_not_follow" }] },
    });
    expect(rendered(initial)).toContain("had no separate question");
    const revised = await server(options)("finalize_research", { ...devInput, answer_draft: "The office opens Monday." });
    expect(revised.structuredContent).toMatchObject({ status: "passed", problems: [] });
    expect(revised.structuredContent?.sense_check).toBeUndefined();
    expect(devVenice).toHaveBeenCalledTimes(2);
  });
});
