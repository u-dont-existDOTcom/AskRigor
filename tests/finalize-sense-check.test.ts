import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { afterEach, describe, expect, it, vi } from "vitest";

import { InMemoryResearchContributorAccessStore, RESEARCH_USE_NOTICE_VERSION, ResearchContributorAccessService,
  researchAccountReference } from "@askrigor/evidence-repository";

import { GEMINI_RUN_ROUTE, issueGeminiRun } from "../apps/research-mcp/src/gemini-run-receipts.js";
import { laterInputNames } from "../apps/research-mcp/src/later-inputs.js";
import { issueResearchReceipt, plainAnswerAccountBinding, researchTargetDigest } from "../apps/research-mcp/src/research-receipts.js";
import { registerTools, type RegisterToolsOptions } from "../apps/research-mcp/src/register-tools.js";
import * as senseCheck from "../apps/research-mcp/src/sense-check.js";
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
  id: "f1", decision: "confirm", kind: "does_not_follow", reason: "Monday does not establish weekend hours.",
}] };
const callerFor = (question = QUESTION, source: "asked" | "research_target" = "asked", answer = SENTENCE) => ({
  mode: "caller", first: { ...first, company: "google", rubric_id: senseCheck.SENSE_CHECK_RUBRIC_ID,
    reader_input: senseCheck.senseCheckInput(question, answer, source) },
  second: { ...second, company: "openai", rubric_id: senseCheck.SENSE_CHECK_RUBRIC_ID,
    reader_input: senseCheck.senseCheckInput(question, answer, source, [{ position: 1, quotes: first.findings[0]!.quotes }]) },
});
const caller = callerFor();

afterEach(() => {
  senseCheckHistory.clear();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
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
    mcpSurface: "/mcp/claude", researchAccessRequired: true, findingsLibrary: false,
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
const withDeclaration = (declaration: unknown, input: Record<string, unknown> = fullInput) =>
  ({ ...input, later_inputs: { ...fullInput.later_inputs, sense_check: declaration } });
const blockedSources = [{
  id: "10.5555/synthetic-office-hours", status: "validated", read_depth: "partial_text", answer_marker: "office",
}];
const rendered = (result: CallToolResult) => result.content.map((block) => block.type === "text" ? block.text : "").join("\n");

describe("the sense-check switch", () => {
  it.each([
    { mode: undefined, dev: false, other: false },
    { mode: "off", dev: false, other: false },
    { mode: "yes", dev: false, other: false },
    { mode: "dev", dev: true, other: false },
    { mode: "on", dev: true, other: true },
  ])("ASKRIGOR_SENSE_CHECK=$mode gives the prompts to the development account: $dev; to another active account: $other",
    async ({ mode, dev, other }) => {
      if (mode !== undefined) vi.stubEnv("ASKRIGOR_SENSE_CHECK", mode);
      const call = server({ researchContributorAccessService: await accountService() });
      for (const [subject, expected] of [[DEV, dev], [OTHER, other]] as const) {
        const inspect = await call("manage_research_access", { action: "inspect" }, subject);
        expect(inspect.structuredContent?.sense_check !== undefined).toBe(expected);
        expect(rendered(inspect).includes("Sense-check reader guidance is in sense_check")).toBe(expected);
        const finalized = await call("finalize_research", withDeclaration(caller), subject);
        expect(finalized.structuredContent?.sense_check !== undefined).toBe(expected);
        if (!expected) expect(rendered(finalized)).not.toContain("Sense check");
      }
    });

  it.each([
    { mode: undefined, subject: DEV },
    { mode: "off", subject: DEV },
    { mode: "dev", subject: OTHER },
  ])("answers a declaration sent anyway as main answers any unknown later input (ASKRIGOR_SENSE_CHECK=$mode, $subject)",
    async ({ mode, subject }) => {
      // Review finding 7 (12 Dec 2026): where the switch does not hold, later_inputs.sense_check stays in the call, so
      // the ordinary check gives it the same note as any unknown later input, and nothing about a sense check. In
      // later_inputs sent as a JSON string, any unknown later input gets that envelope's own note.
      if (mode !== undefined) vi.stubEnv("ASKRIGOR_SENSE_CHECK", mode);
      const call = server({ researchContributorAccessService: await accountService() });
      const dropped = "later_inputs.sense_check: dropped. Unknown later input \"sense_check\" for finalize_research. " +
        `Its later inputs: ${laterInputNames("finalize_research").join(", ")}.`;
      expect(laterInputNames("finalize_research")).not.toContain("sense_check");
      for (const asText of [false, true]) {
        const later = (name: string) => {
          const value = { ...fullInput.later_inputs, [name]: caller };
          return asText ? JSON.stringify(value) : value;
        };
        const result = await call("finalize_research", { ...fullInput, later_inputs: later("sense_check") }, subject);
        const unknown = await call("finalize_research", { ...fullInput, later_inputs: later("synthetic_future_input") },
          subject);
        expect(result.structuredContent?.notes).toEqual((unknown.structuredContent?.notes as string[])
          .map((note) => note.replaceAll("synthetic_future_input", "sense_check")));
        if (!asText) expect(result.structuredContent?.notes).toContain(dropped);
        expect(result.structuredContent?.sense_check).toBeUndefined();
        expect(rendered(result)).not.toContain("Sense check");
      }
      expect(senseCheckHistory.size()).toBe(0);
      // Where it holds, the declaration is read and is not reported as unknown.
      vi.stubEnv("ASKRIGOR_SENSE_CHECK", "on");
      const held = await call("finalize_research", withDeclaration(caller), subject);
      expect(held.structuredContent?.sense_check).toBeDefined();
      expect(held.structuredContent?.notes ?? []).not.toContain(dropped);
    });

  it("leaves the compact Gemini check without a sense check and without the prompts", async () => {
    vi.stubEnv("ASKRIGOR_SENSE_CHECK", "on");
    const service = await accountService();
    const options: RegisterToolsOptions = { researchContributorAccessService: service,
      mcpSurface: GEMINI_RUN_ROUTE, geminiFinalCheckEnabled: true };
    const inspect = await server(options)("manage_research_access", { action: "inspect" });
    expect(inspect.structuredContent?.sense_check).toBeUndefined();
    expect(rendered(inspect)).not.toContain("sense_check");
    const checked = await server(options)("finalize_research", {
      run: issueGeminiRun({ secret: SECRET, route: GEMINI_RUN_ROUTE, account: DEV }, Date.now()),
      answer_draft: SENTENCE, receipts: [], key_sources: [], sections: [],
    });
    expect(checked.structuredContent?.status).toBe("passed");
    expect(checked.structuredContent?.sense_check).toBeUndefined();
    expect(rendered(checked)).not.toMatch(/sense check/iu);
    expect(senseCheckHistory.size()).toBe(0);
  });
});

describe("sense check at the ordinary final-check entry points", () => {
  it("advertises the three prompts and an instruction that names no paid reader", async () => {
    vi.stubEnv("ASKRIGOR_SENSE_CHECK", "dev");
    const call = server({ researchContributorAccessService: await accountService() });
    const active = await call("manage_research_access", { action: "inspect" });
    expect(active.structuredContent?.sense_check).toMatchObject({
      first_reader: expect.stringContaining("unexplained_term"), second_reader: expect.stringContaining("independently decide"),
      repair_reader: expect.stringContaining("focused repair check"), rubric_id: senseCheck.SENSE_CHECK_RUBRIC_ID,
      instruction: expect.stringContaining("Fix each confirmed item or dispute it with a reason."),
    });
    const text = rendered(active);
    expect(text).toContain("If the list is empty, no second reader is needed: send mode caller with first alone.");
    for (const part of ["prepare_repair", "repair_input", "later_inputs.asked", "The sense check uses readers you run"]) {
      expect(text).toContain(part);
    }
    expect(JSON.stringify(active)).not.toMatch(/venice|"mode":"server"/iu);
  });

  it("prepares the exact usable second-reader candidates and retries a mismatched packet without using the initial attempt", async () => {
    vi.stubEnv("ASKRIGOR_SENSE_CHECK", "dev");
    const call = server({ researchContributorAccessService: await accountService() });
    const request = callerFor();
    const originalFinding = request.first.findings[0]!;
    const readings = { ...request.first, findings: [
      { ...originalFinding, id: "bad", quotes: [{ role: "passage", text: "Absent quotation." }] },
      originalFinding,
    ] };
    const candidate = { id: "f2", quotes: originalFinding.quotes.map(({ text }) => text) };
    const baseline = await call("finalize_research", fullInput);
    const finalize = (declaration: unknown) => call("finalize_research", {
      ...withDeclaration(declaration), round_token: baseline.structuredContent!.round_token,
      carried_state: baseline.structuredContent!.carry_forward,
    });
    const empty = await finalize({ mode: "prepare_second", first: { ...readings, findings: [readings.findings[0]!] } });
    expect(empty.structuredContent?.sense_check).toMatchObject({
      status: "unavailable", reason_code: "second_input_ready", second_candidates: [],
      readers: [], fix: [], notes: [], limits: expect.arrayContaining([
        "The first reading has no usable candidates, so no second reader is needed. No initial attempt was consumed; send mode caller with first alone to record the initial reading.",
      ]),
    });
    expect(senseCheckHistory.size()).toBe(0);
    const prepare = await finalize({ mode: "prepare_second", first: readings });
    expect(prepare.structuredContent).toMatchObject({
      status: baseline.structuredContent?.status, round: baseline.structuredContent?.round,
      sense_check: { status: "unavailable", reason_code: "second_input_ready",
        second_candidates: [candidate], readers: [], fix: [], notes: [], limits: expect.arrayContaining([
          "The exact second-reader candidates are ready; no initial attempt was consumed. Add second_candidates as candidates to the unchanged first-reader input.",
        ]) },
    });
    expect(senseCheckHistory.size()).toBe(0);
    const wrong = await finalize({ mode: "caller", first: readings, second: request.second });
    expect(wrong.structuredContent?.sense_check).toMatchObject({
      status: "unavailable", reason_code: "unbound_input", second_candidates: [candidate],
      readers: [], fix: [], notes: [],
    });
    expect(senseCheckHistory.size()).toBe(0);
    const prepared = prepare.structuredContent!.sense_check as senseCheck.SenseCheckResult;
    const corrected = { mode: "caller", first: readings, second: { ...request.second,
      verdicts: [{ ...request.second.verdicts[0]!, id: "f2" }],
      reader_input: JSON.stringify({ ...JSON.parse(readings.reader_input), candidates: prepared.second_candidates }),
    } };
    const accepted = await finalize(corrected);
    expect(accepted.structuredContent?.sense_check).toMatchObject({
      reason_code: "reviewed", fix: [{ id: "f2" }], notes: [{ id: "f1", status: "open" }],
    });
    expect(senseCheckHistory.size()).toBe(1);
    const repeated = await finalize(corrected);
    expect(repeated.structuredContent?.sense_check).toMatchObject({ reason_code: "already_attempted" });
    const preparedAgain = await finalize({ mode: "prepare_second", first: readings });
    expect(preparedAgain.structuredContent?.sense_check).toMatchObject({ reason_code: "already_attempted" });
    expect(preparedAgain.structuredContent?.sense_check).not.toHaveProperty("second_candidates");
  });

  it("returns confirmed items without altering the ordinary check's status, required fixes or limits", async () => {
    vi.stubEnv("ASKRIGOR_SENSE_CHECK", "dev");
    const call = server({ researchContributorAccessService: await accountService() });
    const baseline = await call("finalize_research", fullInput);
    const result = await call("finalize_research", withDeclaration(caller));
    expect(result.structuredContent).toMatchObject({
      status: baseline.structuredContent?.status, next_steps: baseline.structuredContent?.next_steps,
      limits: baseline.structuredContent?.limits,
      sense_check: { route: "caller", status: "complete", fix: [{ kind: "does_not_follow" }], notes: [] },
    });
    expect(rendered(result)).toContain("The evidence covers a different day.");
  });

  it("preserves the ordinary reviewer's object and JSON-string question inputs with the sense check off", async () => {
    vi.stubEnv("ASKRIGOR_SENSE_CHECK", "off");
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
    const ordinary = { researchTarget: fullInput.research_target, answer: SENTENCE };
    expect(review).toHaveBeenNthCalledWith(1, { ...ordinary, asked: `${QUESTION}\n\nFocus on Sunday.` }, service.accountKeyForSubject(DEV));
    expect(review).toHaveBeenNthCalledWith(2, { ...ordinary, asked: undefined }, service.accountKeyForSubject(DEV));
    expect(senseCheckHistory.size()).toBe(0);
  });

  it("discloses the ordinary reader retry on a passing sense-check resubmission", async () => {
    vi.stubEnv("ASKRIGOR_SENSE_CHECK", "dev");
    const service = await accountService();
    const review = vi.fn(async () => ({
      reviewing: { status: "skipped" as const, reason: "timeout" as const }, costUsd: 0, milliseconds: 0,
    }));
    const call = server({ researchContributorAccessService: service, researchReviewer: { enabled: true, review } });
    const pass = await call("finalize_research", fullInput);
    expect(pass.structuredContent).toMatchObject({ status: "ready_with_limits", next_steps: [], round: { number: 1 } });
    expect(pass.structuredContent?.full_research_next).toBeUndefined();
    expect(review).toHaveBeenCalledTimes(1);
    const replay = await call("finalize_research", { ...withDeclaration(caller),
      round_token: pass.structuredContent!.round_token, carried_state: pass.structuredContent!.carry_forward });
    expect(replay.structuredContent).toMatchObject({ status: "ready_with_limits", next_steps: [], round: { number: 1 },
      sense_check: { reason_code: "reviewed" } });
    expect(review).toHaveBeenCalledTimes(2);
    expect(review.mock.calls[1]).toEqual(review.mock.calls[0]);
    expect(senseCheck.senseCheckGuidance().instruction).toContain("can incur another model call");
  });

  it("returns the ordinary pass and invalid_declaration for an object-valued mode without coercing it", async () => {
    vi.stubEnv("ASKRIGOR_SENSE_CHECK", "dev");
    const call = server({ researchContributorAccessService: await accountService() });
    const toString = vi.fn(() => "unknown");
    const result = await call("finalize_research", withDeclaration({ mode: { toString } }));
    expect(result.structuredContent).toMatchObject({ status: "ready_with_limits", next_steps: [],
      sense_check: { reason_code: "invalid_declaration", scope: "whole_answer" } });
    expect(toString).not.toHaveBeenCalled();
    expect(senseCheckHistory.size()).toBe(0);
  });

  it("skips a blocked draft and reserves one passing reading across concurrent and repeated calls for an hour", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.stubEnv("ASKRIGOR_SENSE_CHECK", "dev");
    const service = await accountService();
    vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", [DEV, OTHER]
      .map((subject) => researchAccountReference(service.accountKeyForSubject(subject))).join(","));
    const options = { researchContributorAccessService: service };
    // Use the draft containing the candidate quotation: an unbound second reply must not reserve an attempt.
    const answer = SENTENCE;
    const input = withDeclaration(callerFor(QUESTION, "asked", answer), { ...fullInput, answer_draft: answer });
    const blocked = await server(options)("finalize_research", { ...input, key_sources: blockedSources });
    expect(blocked.structuredContent?.status).toBe("not_ready");
    expect(blocked.structuredContent?.sense_check).toMatchObject({ status: "unavailable", reason_code: "ordinary_not_ready" });
    expect(senseCheckHistory.size()).toBe(0);

    const passing = await Promise.all([
      server(options)("finalize_research", input),
      server(options)("finalize_research", input),
    ]);
    for (const result of passing) expect(["ready", "ready_with_limits"]).toContain(result.structuredContent?.status);
    const codes = passing.map((result) => (result.structuredContent?.sense_check as senseCheck.SenseCheckResult).reason_code);
    expect(codes.sort()).toEqual(["already_attempted", "reviewed"]);
    const repeated = await server(options)("finalize_research", input);
    expect(repeated.structuredContent?.sense_check).toMatchObject({ status: "unavailable", reason_code: "already_attempted" });

    const otherAccount = await server(options)("finalize_research", input, OTHER);
    expect(otherAccount.structuredContent?.sense_check).toMatchObject({ reason_code: "reviewed" });
    const changedAnswer = "The office opens at nine.";
    const changed = await server(options)("finalize_research",
      withDeclaration(callerFor(QUESTION, "asked", changedAnswer), { ...fullInput, answer_draft: changedAnswer }));
    expect(changed.structuredContent?.sense_check).toMatchObject({ status: "unavailable", reason_code: "not_rechecked_revision" });
    vi.setSystemTime(Date.now() + 60 * 60 * 1_000);
    const later = await server(options)("finalize_research", input);
    expect(later.structuredContent?.sense_check).toMatchObject({ reason_code: "reviewed" });
  });

  it("labels a research-target fallback and does not present it as the original question", async () => {
    vi.stubEnv("ASKRIGOR_SENSE_CHECK", "dev");
    const call = server({ researchContributorAccessService: await accountService() });
    const result = await call("finalize_research", { ...fullInput,
      later_inputs: { findings_save: "off", sense_check: callerFor(fullInput.research_target, "research_target") } });
    expect(result.structuredContent?.sense_check).toMatchObject({ status: "partial", question_source: "research_target" });
    expect(rendered(result)).toContain("The original question was not supplied; the reader used the research target as context.");
  });

  it.each([
    { name: "trimmed string", asked: `  ${QUESTION}\n `, question: QUESTION, source: "asked" as const },
    { name: "trimmed message list", asked: [`  ${QUESTION} `, " Focus on Sunday.  "],
      question: `${QUESTION}\n\nFocus on Sunday.`, source: "asked" as const },
    { name: "blank question", asked: " \n ", question: fullInput.research_target, source: "research_target" as const },
    { name: "missing question", asked: undefined, question: fullInput.research_target, source: "research_target" as const },
  ])("binds a caller review to the current $name normalization", async ({ asked, question, source }) => {
    vi.stubEnv("ASKRIGOR_SENSE_CHECK", "dev");
    const call = server({ researchContributorAccessService: await accountService() });
    const result = await call("finalize_research", { ...fullInput, later_inputs: {
      findings_save: "off", ...(asked === undefined ? {} : { asked }), sense_check: callerFor(question, source),
    } });
    expect(result.structuredContent?.sense_check).toMatchObject({
      route: "caller", status: source === "asked" ? "complete" : "partial", reason_code: "reviewed",
      question_source: source, fix: [{ kind: "does_not_follow" }],
    });
  });

  it("defers a caller review without reserving an attempt until authorized research is finished", async () => {
    vi.stubEnv("ASKRIGOR_SENSE_CHECK", "dev");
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
      later_inputs: { ...fullInput.later_inputs, sense_check: caller } };
    const pending = await call("finalize_research", { ...input,
      later_inputs: { ...input.later_inputs, full_research_pending: work } });
    expect(pending.structuredContent).toMatchObject({
      status: "ready_with_limits", next_steps: [], full_research_next: { work },
      sense_check: { status: "unavailable", reason_code: "research_pending", scope: "whole_answer" },
    });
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
      route: "caller", status: "complete", reason_code: "reviewed", scope: "whole_answer",
      review_id: expect.any(String), fix: [{ kind: "does_not_follow" }],
    });
    expect(senseCheckHistory.size()).toBe(1);
  });

  it("prepares and accepts one caller repair through serialized final-check requests", async () => {
    vi.stubEnv("ASKRIGOR_SENSE_CHECK", "dev");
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
      const blocked = await call("finalize_research", { ...revised, key_sources: blockedSources,
        later_inputs: { findings_save: "off", asked, sense_check: { mode, ...previous,
          ...(mode === "repair" ? { review: { coverage: "complete", coverageReason: "", company: "anthropic",
            rubric_id: senseCheck.SENSE_CHECK_RUBRIC_ID, reader_input: "{}", verdicts: [], findings: [] } } : {}) } } });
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
    expect(senseCheckHistory.size()).toBe(1);
  });

  it("preserves the ordinary final-check response when the sense check throws", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.stubEnv("ASKRIGOR_SENSE_CHECK", "off");
    const call = server({ researchContributorAccessService: await accountService() });
    const answer_draft = "The west entrance has a ramp.";
    const input = withDeclaration(callerFor(QUESTION, "asked", answer_draft), { ...fullInput, answer_draft });
    // The ordinary response, without the declaration that the switch off would report as an unknown later input.
    const baseline = await call("finalize_research", { ...fullInput, answer_draft });
    expect(baseline.isError).not.toBe(true);
    vi.stubEnv("ASKRIGOR_SENSE_CHECK", "dev");
    const checked = vi.spyOn(senseCheck, "checkSense").mockRejectedValueOnce(new Error("Synthetic sense-check failure"));
    const after = await call("finalize_research", input);
    // Two independent turns have different signed state tokens even with the clock frozen.
    const { round_token, carry_forward, carried, ...ordinary } = baseline.structuredContent!;
    expect(after.structuredContent).toMatchObject({
      ...ordinary, round_token: expect.any(String), carry_forward: expect.any(String),
    });
    expect(after.structuredContent?.sense_check).toMatchObject({ status: "unavailable", reason_code: "reader_unavailable" });
    expect(rendered(after)).toContain("The sense check did not finish; the ordinary final-check result is still available.");
    expect(rendered(after)).not.toContain("Synthetic sense-check failure");
    expect(checked).toHaveBeenCalledOnce();
  });
});

describe("the whole caller route with no reader setting on AskRigor's side", () => {
  const clearReaderSettings = () => {
    for (const name of Object.keys(process.env).filter((key) => /venice/iu.test(key))) vi.stubEnv(name, undefined);
    expect(Object.keys(process.env).filter((key) => /venice/iu.test(key))).toEqual([]);
  };

  it("runs inspect, one reader, two companies, prepare_repair, a caller repair and a blocked replay", async () => {
    clearReaderSettings();
    vi.stubEnv("ASKRIGOR_SENSE_CHECK", "dev");
    const network = vi.fn(async () => { throw new Error("The sense check must make no network call."); });
    vi.stubGlobal("fetch", network);
    const call = server({ researchContributorAccessService: await accountService() });

    const inspect = await call("manage_research_access", { action: "inspect" });
    const guidance = inspect.structuredContent?.sense_check as ReturnType<typeof senseCheck.senseCheckGuidance>;
    expect(guidance).toEqual(senseCheck.senseCheckGuidance());
    expect(guidance.instruction).toContain("The sense check uses readers you run");
    expect(JSON.stringify(inspect)).not.toMatch(/venice|"mode":"server"/iu);

    // One reader: its flag stays an open note and nothing is a confirmed item to fix.
    const oneReader = { mode: "caller", first: { ...first, company: "google", model: "synthetic-first",
      rubric_id: guidance.rubric_id, reader_input: senseCheck.senseCheckInput(QUESTION, SENTENCE, "asked") } };
    const single = await call("finalize_research", withDeclaration(oneReader,
      { ...fullInput, research_target: "Which days is the office open?" }));
    expect(["ready", "ready_with_limits"]).toContain(single.structuredContent?.status);
    expect(single.structuredContent?.sense_check).toMatchObject({
      route: "caller", status: "partial", reason_code: "reviewed", fix: [],
      notes: [{ id: "f1", status: "open", kind: "does_not_follow" }],
      readers: [{ stage: "first", origin: "caller_declared", company: "google" }],
    });

    // Two companies: both readers confirm the same kind, so it becomes an item to fix.
    const initial = JSON.parse(JSON.stringify(await call("finalize_research", withDeclaration(caller)))) as CallToolResult;
    const prior = initial.structuredContent!.sense_check as senseCheck.SenseCheckResult;
    expect(prior).toMatchObject({ route: "caller", status: "complete", reason_code: "reviewed",
      fix: [{ id: "f1", kind: "does_not_follow" }], notes: [],
      readers: [{ stage: "first", company: "google" }, { stage: "second", company: "openai" }] });

    const responses = [{ id: "f1", action: "fixed", reason: "The revision keeps to the Monday schedule." }];
    const previous = { prior_answer: SENTENCE, prior_result: prior, responses };
    const answer_draft = "The Monday schedule does not show whether the office opens on weekends.";
    const revised = { ...fullInput, answer_draft,
      round_token: initial.structuredContent!.round_token, carried_state: initial.structuredContent!.carry_forward };
    const preparedResult = await call("finalize_research", withDeclaration({ mode: "prepare_repair", ...previous }, revised));
    const prepared = preparedResult.structuredContent!.sense_check as senseCheck.SenseCheckResult;
    expect(prepared).toMatchObject({ status: "unavailable", reason_code: "repair_input_ready", repair_input: expect.any(String) });

    const repairInput = withDeclaration({ mode: "repair", ...previous, review: {
      coverage: "complete", coverageReason: "", company: "anthropic", model: "synthetic-repair",
      rubric_id: prepared.rubric_id, reader_input: prepared.repair_input,
      verdicts: [{ id: "f1", decision: "resolved", reason: "The unsupported inference was removed." }], findings: [],
    } }, { ...revised, round_token: preparedResult.structuredContent!.round_token,
      carried_state: preparedResult.structuredContent!.carry_forward });
    const repaired = await call("finalize_research", repairInput);
    expect(repaired.structuredContent?.sense_check).toMatchObject({
      route: "caller", status: "complete", reason_code: "reviewed", scope: "repair_and_changes",
      repair_verdicts: [{ id: "f1", decision: "resolved" }],
      readers: [{ stage: "repair", origin: "caller_declared", company: "anthropic" }],
    });
    const replay = await call("finalize_research", repairInput);
    expect(replay.structuredContent?.sense_check).toMatchObject({ status: "unavailable", reason_code: "repair_already_attempted" });

    expect(network).not.toHaveBeenCalled();
    expect(senseCheckHistory.size()).toBe(2);
  });

  it.each([
    { name: "mode server", declaration: { mode: "server" }, scope: "whole_answer" },
    { name: "a repair without a review", declaration: { mode: "repair", prior_answer: SENTENCE, prior_result: {},
      responses: [] }, scope: "repair_and_changes" },
  ])("answers $name with the one explicit sentence, makes no network call and consumes no attempt",
    async ({ declaration, scope }) => {
      clearReaderSettings();
      vi.stubEnv("ASKRIGOR_SENSE_CHECK", "dev");
      const network = vi.fn(async () => { throw new Error("The sense check must make no network call."); });
      vi.stubGlobal("fetch", network);
      const call = server({ researchContributorAccessService: await accountService() });
      const result = await call("finalize_research", withDeclaration(declaration));
      expect(result.structuredContent?.sense_check).toMatchObject({
        route: "caller", status: "unavailable", reason_code: "no_server_reader", scope,
        fix: [], notes: [], readers: [], limits: [senseCheck.NO_SERVER_READER],
      });
      expect(result.structuredContent?.sense_check).not.toMatchObject({ status: "complete" });
      expect(rendered(result)).toContain(`Sense check: ${senseCheck.NO_SERVER_READER}`);
      expect(JSON.stringify(result)).not.toMatch(/venice/iu);
      expect(network).not.toHaveBeenCalled();
      expect(senseCheckHistory.size()).toBe(0);
      const afterwards = await call("finalize_research", withDeclaration(caller));
      expect(afterwards.structuredContent?.sense_check).toMatchObject({ reason_code: "reviewed" });
    });
});
