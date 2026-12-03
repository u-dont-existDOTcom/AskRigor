import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { afterEach, describe, expect, it, vi } from "vitest";

import { InMemoryResearchContributorAccessStore, RESEARCH_USE_NOTICE_VERSION, ResearchContributorAccessService,
  researchAccountReference } from "@askrigor/evidence-repository";

import { GEMINI_RUN_ROUTE, issueGeminiRun } from "../apps/research-mcp/src/gemini-run-receipts.js";
import { SENSE_CHECK_GEMINI_FIX_LINE } from "../apps/research-mcp/src/full-protocol.js";
import { issueResearchReceipt, plainAnswerAccountBinding, researchTargetDigest } from "../apps/research-mcp/src/research-receipts.js";
import { registerTools, type RegisterToolsOptions } from "../apps/research-mcp/src/register-tools.js";
import * as senseCheck from "../apps/research-mcp/src/sense-check.js";
import type { SenseCheckReader } from "../apps/research-mcp/src/sense-check.js";
import { senseCheckHistory } from "../apps/research-mcp/src/sense-check-history.js";

const SECRET = "synthetic-finalization-sense-check-test-secret";
const DEV = "auth0|fixture-dev";
const OTHER = "auth0|fixture-other";
const SENTENCE = "The office's hours on Monday prove it opens all weekend.";
const QUESTION = "When is the office open on weekends?";
const first = { coverage: "complete", coverageReason: "", findings: [{
  id: "local-1", kind: "does_not_follow", quotes: [{ role: "claim", text: SENTENCE }],
  term: null, reason: "The evidence covers a different day.", repair: "State only the hours supported.",
}] };
const second = { coverage: "complete", coverageReason: "", verdicts: [{
  id: "local-1", decision: "confirm", kind: "does_not_follow", reason: "Monday does not establish weekend hours.",
}] };
const callerFor = (question = QUESTION, source: "asked" | "research_target" = "asked") => ({
  mode: "caller", first: { ...first, company: "google", rubric_id: senseCheck.SENSE_CHECK_RUBRIC_ID,
    reader_input: senseCheck.senseCheckInput(question, SENTENCE, source) },
  second: { ...second, company: "openai", rubric_id: senseCheck.SENSE_CHECK_RUBRIC_ID,
    reader_input: senseCheck.senseCheckInput(question, SENTENCE, source, first.findings) },
});
const caller = callerFor();
const devVenice = vi.fn<SenseCheckReader>(async ({ stage }) => ({
  text: JSON.stringify(stage === "first" ? first : second), company: stage === "first" ? "anthropic" : "openai",
  model: stage === "first" ? "synthetic-claude" : "synthetic-gpt", provider: "venice",
}));

afterEach(() => {
  senseCheckHistory.clear();
  vi.unstubAllEnvs();
  vi.useRealTimers();
  vi.restoreAllMocks();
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
  later_inputs: { findings_save: "off", asked: QUESTION },
};
const serverInput = { ...fullInput, later_inputs: { ...fullInput.later_inputs, sense_check: { mode: "server" } } };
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
      repair_reader: expect.stringContaining("focused repair check"), rubric_id: senseCheck.SENSE_CHECK_RUBRIC_ID,
      instruction: expect.stringContaining("Fix each confirmed item or dispute it with a reason."),
    });
    expect(rendered(active)).not.toContain('{"mode":"server"}');
    expect(rendered(active)).not.toContain("Use any first-reader result if you cannot use Venice");
    expect(rendered(active)).toContain("prepare_repair");
    expect(rendered(active)).toContain("repair_input");
    expect(rendered(active)).toContain("later_inputs.asked");
    expect((await inspect(OTHER)).structuredContent?.sense_check).toBeUndefined();
    vi.stubEnv("ASKRIGOR_SENSE_CHECK_VENICE", "on");
    const withVenice = rendered(await inspect());
    expect(withVenice).toContain('{"mode":"server"}');
    expect(withVenice).toContain("Use any first-reader result if you cannot use Venice");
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
    const request = serverInput;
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
    expect(devVenice.mock.calls.every(([read]) => read.ownerDev)).toBe(true);
    expect(JSON.parse(devVenice.mock.calls[0]![0].input)).toEqual({
      answer: SENTENCE, question: fullInput.later_inputs.asked, question_source: "asked",
    });
  });

  it("normalizes JSON-string asked for the ordinary reviewer just as the object form with the pilot off", async () => {
    vi.stubEnv("ASKRIGOR_SENSE_CHECK", "off");
    vi.stubEnv("ASKRIGOR_SENSE_CHECK_VENICE", "off");
    const service = await accountService();
    const review = vi.fn(async () => ({
      reviewing: { status: "skipped" as const, reason: "given_before" as const }, costUsd: 0, milliseconds: 0,
    }));
    const call = server({ researchContributorAccessService: service, researchReviewer: { enabled: true, review } });
    const later = { findings_save: "off", asked: [`  ${QUESTION}\n `, " \nFocus on Sunday.  "] };
    for (const later_inputs of [later, JSON.stringify(later)]) {
      const result = await call("finalize_research", { ...fullInput, later_inputs });
      expect(result.structuredContent?.sense_check).toBeUndefined();
    }
    expect(review).toHaveBeenCalledTimes(2);
    for (const callNumber of [1, 2]) expect(review).toHaveBeenNthCalledWith(callNumber, {
      asked: `${QUESTION}\n\nFocus on Sunday.`, researchTarget: fullInput.research_target, answer: SENTENCE,
    }, service.accountKeyForSubject(DEV));
    expect(devVenice).not.toHaveBeenCalled();
    expect(senseCheckHistory.size()).toBe(0);
  });

  it("skips a blocked draft and reserves one passing read across concurrent and repeated calls for an hour", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.stubEnv("ASKRIGOR_SENSE_CHECK", "on");
    vi.stubEnv("ASKRIGOR_SENSE_CHECK_VENICE", "on");
    const service = await accountService();
    vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", [DEV, OTHER]
      .map((subject) => researchAccountReference(service.accountKeyForSubject(subject))).join(","));
    const options = { researchContributorAccessService: service };
    const input = { ...serverInput, answer_draft: "The office opens at six." };
    for (const declaration of [{ mode: "server" }, caller]) {
      const blocked = await server(options)("finalize_research", { ...serverInput, key_sources: [{
        id: "10.5555/synthetic-office-hours", status: "validated", read_depth: "partial_text", answer_marker: "office",
      }], later_inputs: { ...serverInput.later_inputs, sense_check: declaration } });
      expect(blocked.structuredContent?.status).toBe("not_ready");
      expect(blocked.structuredContent?.sense_check).toMatchObject({ status: "unavailable", reason_code: "ordinary_not_ready" });
      expect(senseCheckHistory.size()).toBe(0);
    }
    expect(devVenice).not.toHaveBeenCalled();

    const passing = await Promise.all([
      server(options)("finalize_research", input),
      server(options)("finalize_research", input),
    ]);
    for (const result of passing) expect(["ready", "ready_with_limits"]).toContain(result.structuredContent?.status);
    expect(passing.filter((result) =>
      (result.structuredContent?.sense_check as senseCheck.SenseCheckResult)?.reason_code === "reviewed")).toHaveLength(1);
    expect(passing.filter((result) =>
      (result.structuredContent?.sense_check as senseCheck.SenseCheckResult)?.reason_code === "already_attempted")).toHaveLength(1);
    expect(devVenice).toHaveBeenCalledTimes(1);
    const repeated = await server(options)("finalize_research", input);
    expect(repeated.structuredContent?.sense_check).toMatchObject({ status: "unavailable", reason_code: "already_attempted" });
    expect(devVenice).toHaveBeenCalledTimes(1);

    await server(options)("finalize_research", input, OTHER);
    const changed = await server(options)("finalize_research", { ...input, answer_draft: "The office opens at nine." });
    expect(changed.structuredContent?.sense_check).toMatchObject({ status: "unavailable", reason_code: "not_rechecked_revision" });
    expect(devVenice).toHaveBeenCalledTimes(2);
    vi.setSystemTime(Date.now() + 60 * 60 * 1_000);
    await server(options)("finalize_research", input);
    expect(devVenice).toHaveBeenCalledTimes(3);
  });

  it("labels a research-target fallback and does not present it as the original question", async () => {
    vi.stubEnv("ASKRIGOR_SENSE_CHECK", "on");
    vi.stubEnv("ASKRIGOR_SENSE_CHECK_VENICE", "on");
    const call = server({ researchContributorAccessService: await accountService() });
    const result = await call("finalize_research", { ...fullInput,
      later_inputs: { findings_save: "off", sense_check: { mode: "server" } } });
    expect(result.structuredContent?.sense_check).toMatchObject({ status: "partial", question_source: "research_target" });
    expect(JSON.parse(devVenice.mock.calls[0]![0].input)).toMatchObject({
      question: fullInput.research_target, question_source: "research_target",
    });
    expect(rendered(result)).toContain("The original question was not supplied; the reader used the research target as context.");
  });

  it.each([
    { name: "trimmed string", asked: `  ${QUESTION}\n `, question: QUESTION, source: "asked" as const },
    { name: "trimmed message list", asked: [`  ${QUESTION} `, " Focus on Sunday.  "],
      question: `${QUESTION}\n\nFocus on Sunday.`, source: "asked" as const },
    { name: "blank question", asked: " \n ", question: fullInput.research_target, source: "research_target" as const },
    { name: "missing question", asked: undefined, question: fullInput.research_target, source: "research_target" as const },
  ])("binds a caller review to the current $name normalization", async ({ asked, question, source }) => {
    vi.stubEnv("ASKRIGOR_SENSE_CHECK", "on");
    const call = server({ researchContributorAccessService: await accountService() });
    const result = await call("finalize_research", { ...fullInput, later_inputs: {
      findings_save: "off", ...(asked === undefined ? {} : { asked }), sense_check: callerFor(question, source),
    } });
    expect(result.structuredContent?.sense_check).toMatchObject({
      route: "caller", status: source === "asked" ? "complete" : "partial", reason_code: "reviewed",
      question_source: source, fix: [{ kind: "does_not_follow" }],
    });
    expect(devVenice).not.toHaveBeenCalled();
  });

  it.each(["server", "caller"] as const)("defers %s review without reserving an attempt until authorized research is finished", async (mode) => {
    vi.stubEnv("ASKRIGOR_SENSE_CHECK", "on");
    vi.stubEnv("ASKRIGOR_SENSE_CHECK_VENICE", "on");
    const service = await accountService();
    await service.setPlainAnswerNote(DEV, false);
    const call = server({ researchContributorAccessService: service });
    const sign = (kind: Parameters<typeof issueResearchReceipt>[0], claims: Parameters<typeof issueResearchReceipt>[1]) =>
      issueResearchReceipt(kind, claims, { secret: SECRET });
    const receipts = [
      sign("plain_answer", { acct: plainAnswerAccountBinding(SECRET, service.accountKeyForSubject(DEV)),
        target: researchTargetDigest(fullInput.research_target), claims: ["c".repeat(16)], t: 100, fr: "1" }),
      sign("forum_thread_read", { u: "d".repeat(16), v: "page", e: "0", nx: "e".repeat(16), t: 200 }),
    ];
    const work = [{ kind: "forum_page", index: 1 }];
    const input = { ...fullInput, research_depth: "deep", community_evidence: "researched", receipts,
      later_inputs: { ...fullInput.later_inputs, sense_check: mode === "caller" ? caller : { mode } } };
    const pending = await call("finalize_research", { ...input,
      later_inputs: { ...input.later_inputs, full_research_pending: work } });
    expect(pending.structuredContent).toMatchObject({
      status: "ready_with_limits", next_steps: [], full_research_next: { work },
      sense_check: { status: "unavailable", reason_code: "research_pending", scope: "whole_answer" },
    });
    expect(devVenice).not.toHaveBeenCalled();
    expect(senseCheckHistory.size()).toBe(0);

    const finished = await call("finalize_research", { ...input,
      receipts: [...receipts, sign("forum_thread_read", {
        u: "d".repeat(16), w: "e".repeat(16), v: "page", e: "1", t: 300,
      })],
      round_token: pending.structuredContent!.round_token,
      carried_state: pending.structuredContent!.carry_forward,
    });
    expect(["ready", "ready_with_limits"]).toContain(finished.structuredContent?.status);
    expect(finished.structuredContent?.full_research_next).toBeUndefined();
    expect(finished.structuredContent?.sense_check).toMatchObject({
      route: mode === "caller" ? "caller" : "venice", status: "complete", reason_code: "reviewed", scope: "whole_answer",
      review_id: expect.any(String), fix: [{ kind: "does_not_follow" }],
    });
    expect(devVenice).toHaveBeenCalledTimes(mode === "caller" ? 0 : 2);
    expect(senseCheckHistory.size()).toBe(1);
  });

  it("prepares and accepts one caller repair through serialized final-check requests", async () => {
    vi.stubEnv("ASKRIGOR_SENSE_CHECK", "on");
    vi.stubEnv("ASKRIGOR_SENSE_CHECK_VENICE", "on");
    const call = server({ researchContributorAccessService: await accountService() });
    const asked = [`  ${QUESTION} `, " Focus on Sunday.  "];
    const question = `${QUESTION}\n\nFocus on Sunday.`;
    const initial = await call("finalize_research", { ...fullInput,
      later_inputs: { findings_save: "off", asked, sense_check: callerFor(question) } });
    const wireInitial = JSON.parse(JSON.stringify(initial)) as CallToolResult;
    const prior = wireInitial.structuredContent!.sense_check as senseCheck.SenseCheckResult;
    expect(prior).toMatchObject({ status: "complete", reason_code: "reviewed", fix: [{ id: "f1" }] });
    const responses = prior.fix.map(({ id }) => ({
      id, action: "fixed", reason: "The revision limits the conclusion to the Monday schedule.",
    }));
    const previous = { prior_answer: SENTENCE, prior_result: prior, responses };
    const answer_draft = "The Monday schedule does not establish whether the office opens on weekends.";
    const revised = { ...fullInput, answer_draft,
      round_token: wireInitial.structuredContent!.round_token,
      carried_state: wireInitial.structuredContent!.carry_forward };

    // A failed ordinary check must neither prepare a review nor consume the one repair attempt.
    for (const mode of ["prepare_repair", "repair"]) {
      const blocked = await call("finalize_research", { ...revised, key_sources: [{
        id: "10.5555/synthetic-office-hours", status: "validated", read_depth: "partial_text", answer_marker: "office",
      }], later_inputs: { findings_save: "off", asked, sense_check: { mode, ...previous } } });
      expect(blocked.structuredContent?.status).toBe("not_ready");
      expect(blocked.structuredContent?.sense_check).toMatchObject({
        status: "unavailable", reason_code: "ordinary_not_ready", scope: "repair_and_changes",
      });
      expect((blocked.structuredContent?.sense_check as senseCheck.SenseCheckResult)?.repair_input).toBeUndefined();
    }
    const preparedResult = await call("finalize_research", { ...revised,
      later_inputs: { findings_save: "off", asked, sense_check: { mode: "prepare_repair", ...previous } } });
    const prepared = preparedResult.structuredContent!.sense_check as senseCheck.SenseCheckResult;
    expect(prepared).toMatchObject({
      status: "unavailable", reason_code: "repair_input_ready", scope: "repair_and_changes",
      rubric_id: senseCheck.SENSE_CHECK_RUBRIC_ID, repair_input: expect.any(String), readers: [],
    });
    expect(prepared.review_id).toBeUndefined();
    expect(JSON.parse(prepared.repair_input!)).toMatchObject({
      question, question_source: "asked", answer: answer_draft, prior_answer: SENTENCE, responses,
    });
    expect(devVenice).not.toHaveBeenCalled();
    expect(senseCheckHistory.size()).toBe(1);

    const repairInput = { ...revised,
      round_token: preparedResult.structuredContent!.round_token,
      carried_state: preparedResult.structuredContent!.carry_forward,
      later_inputs: JSON.stringify({ findings_save: "off", asked, sense_check: { mode: "repair", ...previous,
        review: { coverage: "complete", coverageReason: "", company: "anthropic", model: "synthetic-repair",
          rubric_id: prepared.rubric_id, reader_input: prepared.repair_input,
          verdicts: responses.map(({ id }) => ({ id, decision: "resolved", reason: "The unsupported inference was removed." })),
          findings: [],
        },
      } }),
    };
    const repaired = await call("finalize_research", repairInput);
    expect(repaired.structuredContent?.sense_check).toMatchObject({
      route: "caller", status: "complete", reason_code: "reviewed", scope: "repair_and_changes", question_source: "asked",
      fix: [], notes: [], repair_verdicts: [{ id: "f1", decision: "resolved" }],
      readers: [{ stage: "repair", origin: "caller_declared", company: "anthropic" }],
    });
    const repeated = await call("finalize_research", repairInput);
    expect(repeated.structuredContent?.sense_check).toMatchObject({ status: "unavailable", reason_code: "repair_already_attempted" });
    expect(devVenice).not.toHaveBeenCalled();
    expect(senseCheckHistory.size()).toBe(1);
  });

  it.each(["ordinary", "Gemini"] as const)("preserves the %s final-check response when the sense check throws", async (surface) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.stubEnv("ASKRIGOR_SENSE_CHECK", "off");
    vi.stubEnv("ASKRIGOR_SENSE_CHECK_VENICE", "on");
    const options: RegisterToolsOptions = { researchContributorAccessService: await accountService() };
    const answer_draft = "The west entrance has a ramp.";
    const input = surface === "ordinary" ? { ...serverInput, answer_draft } : {
      run: issueGeminiRun({ secret: SECRET, route: GEMINI_RUN_ROUTE, account: DEV }, Date.now()),
      answer_draft, receipts: [], key_sources: [], sections: [],
    };
    if (surface === "Gemini") {
      options.mcpSurface = GEMINI_RUN_ROUTE;
      options.geminiFinalCheckEnabled = true;
    }
    const call = server(options);
    const baseline = await call("finalize_research", input);
    expect(baseline.isError).not.toBe(true);
    vi.stubEnv("ASKRIGOR_SENSE_CHECK", "on");
    const checked = vi.spyOn(senseCheck, "checkSense").mockRejectedValueOnce(new Error("Synthetic sense-check failure"));
    const after = await call("finalize_research", input);
    if (surface === "Gemini") {
      expect(after.structuredContent).toMatchObject(baseline.structuredContent!);
    } else {
      // Two independent turns have different signed state tokens even with the clock frozen.
      const { round_token, carry_forward, carried, ...ordinary } = baseline.structuredContent!;
      expect(after.structuredContent).toMatchObject({
        ...ordinary, round_token: expect.any(String), carry_forward: expect.any(String),
      });
    }
    expect(after.structuredContent?.sense_check).toMatchObject({ status: "unavailable", reason_code: "reader_unavailable" });
    expect(rendered(after)).toContain("The sense check did not finish; the ordinary final-check result is still available.");
    expect(rendered(after)).not.toContain("Synthetic sense-check failure");
    expect(checked).toHaveBeenCalledOnce();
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
    vi.stubEnv("ASKRIGOR_SENSE_CHECK", "off");
    const baseline = await server(options)("finalize_research", devInput);
    expect(baseline.structuredContent?.instruction).toEqual(expect.any(String));
    vi.stubEnv("ASKRIGOR_SENSE_CHECK", "on");
    const initial = await server(options)("finalize_research", devInput);
    expect(initial.structuredContent).toMatchObject({ status: "passed", problems: [],
      sense_check: { route: "venice", status: "partial", fix: [{ kind: "does_not_follow" }],
        instruction: SENSE_CHECK_GEMINI_FIX_LINE },
    });
    expect(initial.structuredContent?.instruction).toBe(baseline.structuredContent?.instruction);
    expect(rendered(initial)).toContain("Fix or dispute each confirmed item with a reason.");
    expect(rendered(initial)).toContain("revised draft is not rechecked");
    expect(rendered(initial)).not.toContain("Use the one focused");
    expect(rendered(initial)).toContain("had no separate question");
    const revised = await server(options)("finalize_research", { ...devInput, answer_draft: "The office opens Monday." });
    expect(revised.structuredContent).toMatchObject({ status: "passed", problems: [] });
    expect(revised.structuredContent?.sense_check).toMatchObject({ status: "unavailable", reason_code: "not_rechecked_revision" });
    expect(rendered(revised)).not.toContain("Use the one focused");
    expect(rendered(revised)).not.toContain("use the one bound repair check");
    expect(devVenice).toHaveBeenCalledTimes(2);
  });
});
