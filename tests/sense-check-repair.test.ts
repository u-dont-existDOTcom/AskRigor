import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createSenseCheckHistory, type SenseCheckHistory } from "../apps/research-mcp/src/sense-check-history.js";
import {
  checkSense, senseCheckInput, senseCheckRepairInput, senseCheckResultSchema, senseCheckText,
  SENSE_CHECK_RUBRIC_ID, type SenseCheckOptions, type SenseCheckReader, type SenseCheckResult,
} from "../apps/research-mcp/src/sense-check.js";

const QUESTION = "Explain who collects the key and when the desk closes.";
const AMBIGUOUS = "Mara told Jo that she would collect the key.";
const ORIGINAL = `${AMBIGUOUS}\nThe desk closes at 18:00. The deposit is €80.`;
const REVISED = 'Mara told Jo, "I will collect the key."\nThe desk closes at 18:00. The deposit is €80.';
const whole = { coverage: "complete" as const, coverageReason: "" };
const histories: SenseCheckHistory[] = [];
type WriterResponse = Parameters<typeof senseCheckRepairInput>[5][number];

afterEach(() => {
  for (const history of histories.splice(0)) history.clear();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function history(settings: Parameters<typeof createSenseCheckHistory>[0] = {}) {
  const value = createSenseCheckHistory(settings);
  histories.push(value);
  return value;
}

function options(extra: Partial<SenseCheckOptions> = {}): SenseCheckOptions {
  return {
    ownerDev: true, accountKey: "synthetic-repair-account", researchTarget: "synthetic-key-collection",
    questionSource: "asked", history: history(), ...extra,
  };
}

function finding(text = AMBIGUOUS, id = "reader-local-1") {
  return {
    id, kind: "unclear_sentence" as const, quotes: [{ role: "passage", text }], term: null,
    reason: "The pronoun could refer to Mara or Jo, so the reader cannot tell who collects the key.",
    repair: "Identify the person who will collect the key without adding a new fact.",
  };
}

function declared(answer = ORIGINAL, findings = [finding()], question: string | null = QUESTION,
  source: "asked" | "research_target" | "none" = question === null ? "none" : "asked") {
  return {
    mode: "caller", first: {
      ...whole, company: "anthropic", model: "synthetic-first", rubric_id: SENSE_CHECK_RUBRIC_ID,
      reader_input: senseCheckInput(question, answer, source), findings,
    },
    ...(findings.length === 0 ? {} : { second: {
      ...whole, company: "openai", model: "synthetic-second", rubric_id: SENSE_CHECK_RUBRIC_ID,
      reader_input: senseCheckInput(question, answer, source, findings),
      verdicts: findings.map(({ id, kind }) => ({ id, kind, decision: "confirm", reason: "The referent is ambiguous." })),
    } }),
  };
}

async function initial(settings: SenseCheckOptions, answer = ORIGINAL) {
  const result = await checkSense(declared(answer), answer, QUESTION, settings);
  expect(result).toMatchObject({ status: "complete", scope: "whole_answer", reason_code: "reviewed",
    review_id: expect.any(String), fix: [{ id: "f1", kind: "unclear_sentence" }] });
  return result;
}

function responses(prior: SenseCheckResult, action: WriterResponse["action"] = "fixed"): WriterResponse[] {
  return [...prior.fix, ...prior.notes.filter(({ status }) => status === "open")].map(({ id }) => ({
    id, action, reason: action === "fixed" ? "The revision names the speaker." : "The original diagnosis remains disputed.",
  }));
}

function repair(prior: SenseCheckResult, answer = REVISED, writerResponses = responses(prior)) {
  return {
    mode: "repair", prior_answer: ORIGINAL, prior_result: prior, responses: writerResponses,
    review: {
      ...whole, company: "google", model: "synthetic-repair", rubric_id: SENSE_CHECK_RUBRIC_ID,
      reader_input: senseCheckRepairInput(QUESTION, answer, "asked", ORIGINAL, prior, writerResponses),
      verdicts: writerResponses.map(({ id }) => ({ id, decision: "resolved", reason: "The revised wording names the speaker." })) as unknown[],
      findings: [] as unknown[],
    },
  };
}

function serverRepair(prior: SenseCheckResult, answer = REVISED) {
  const { review: _review, ...request } = repair(prior, answer);
  return request;
}

function prepareRepair(prior: SenseCheckResult) {
  return { mode: "prepare_repair", prior_answer: ORIGINAL, prior_result: prior, responses: responses(prior) };
}

function observed(reply: unknown, company: "anthropic" | "openai" | "google" = "google") {
  return { text: JSON.stringify(reply), company, model: "synthetic-observed-model", provider: "synthetic-provider" };
}

function allQuotesMatch(result: SenseCheckResult, answer: string) {
  for (const item of [...result.fix, ...result.notes]) {
    for (const quote of item.quotes) expect(answer.slice(quote.start, quote.end)).toBe(quote.text);
  }
  expect(senseCheckResultSchema.safeParse(result).success).toBe(true);
}

function fakeDeadlineClock() {
  vi.useFakeTimers();
  vi.spyOn(AbortSignal, "timeout").mockImplementation((milliseconds) => {
    const controller = new AbortController();
    setTimeout(() => controller.abort(new DOMException("Synthetic deadline", "TimeoutError")), milliseconds);
    return controller.signal;
  });
}

describe("exact input and provenance for whole-answer declarations", () => {
  it("accepts a clean bound declaration without claiming server-observed reading", async () => {
    const reader = vi.fn<SenseCheckReader>();
    const result = await checkSense(declared(REVISED, []), REVISED, QUESTION, options({ reader }));
    expect(result).toMatchObject({ status: "complete", reason_code: "reviewed", fix: [], notes: [],
      readers: [{ stage: "first", origin: "caller_declared", company: "anthropic", model: "synthetic-first" }] });
    expect(result.readers[0]).not.toHaveProperty("provider");
    expect(reader).not.toHaveBeenCalled();
    expect(senseCheckText(result)).toContain("not a guarantee of correctness or comprehension");
  });

  it.each([
    ["changed draft", `${REVISED} `, QUESTION],
    ["changed question", REVISED, "Explain who keeps the deposit."],
  ])("rejects an old empty finding list for a %s", async (_label, answer, question) => {
    const result = await checkSense(declared(REVISED, []), answer!, question!, options());
    expect(result).toMatchObject({ status: "unavailable", reason_code: "unbound_input", readers: [], fix: [] });
    expect(senseCheckText(result)).not.toContain("declared no flags");
  });

  it("rejects a missing or stale rubric binding even when there are no findings", async () => {
    const missing = { mode: "caller", first: { ...whole, company: "anthropic", findings: [] } };
    const stale = declared(REVISED, []);
    stale.first.rubric_id = "synthetic-obsolete-rubric";
    expect(await checkSense(missing, REVISED, QUESTION, options())).toMatchObject({
      status: "unavailable", reason_code: "invalid_declaration",
    });
    expect(await checkSense(stale, REVISED, QUESTION, options())).toMatchObject({
      status: "unavailable", reason_code: "unbound_input",
    });
  });

  it("preserves exact text while accepting harmless JSON object-key ordering", async () => {
    const answer = "Le café ferme à dix-huit heures.\nLa clé reste ici.";
    const declaration = declared(answer, []);
    declaration.first.reader_input = JSON.stringify({ answer, question_source: "asked", question: QUESTION }, null, 2);
    const accepted = await checkSense(declaration, answer, QUESTION, options());
    expect(accepted.status).toBe("complete");
    expect(accepted.draft_sha256).toBe(createHash("sha256").update(answer).digest("hex"));
    for (const changed of [answer.normalize("NFD"), answer.replace("\n", "\r\n"), `${answer} `]) {
      const rejected = await checkSense(declaration, changed, QUESTION, options());
      expect(rejected).toMatchObject({ status: "unavailable", reason_code: "unbound_input" });
      expect(rejected.input_sha256).not.toBe(accepted.input_sha256);
    }
  });

  it("does not confirm a flag from a second reader bound to different candidates", async () => {
    const declaration = declared();
    declaration.second!.reader_input = senseCheckInput(QUESTION, ORIGINAL, "asked", [finding(AMBIGUOUS, "another-id")]);
    const result = await checkSense(declaration, ORIGINAL, QUESTION, options());
    expect(result).toMatchObject({ status: "partial", fix: [], notes: [{ id: "f1", status: "open" }] });
    expect(result.readers.map(({ stage }) => stage)).toEqual(["first"]);
    allQuotesMatch(result, ORIGINAL);
  });

  it("keeps absent-question and fallback-question coverage explicit", async () => {
    for (const source of ["none", "research_target"] as const) {
      const question = source === "none" ? null : QUESTION;
      const result = await checkSense(declared(REVISED, [], question, source), REVISED, question,
        options({ questionSource: source }));
      expect(result).toMatchObject({ status: "partial", question_source: source, fix: [], notes: [] });
      expect(result.limits.join(" ")).toContain(source === "none" ? "no separate question" : "original question was not supplied");
      expect(senseCheckText(result)).not.toContain("declared no flags");
    }
    expect(await checkSense(declared(REVISED, [], null), REVISED, "", options({ questionSource: "none" })))
      .toMatchObject({ reason_code: "unbound_input", status: "unavailable" });
  });

  it("reports a changed question under an already attempted target as unreviewed", async () => {
    const settings = options();
    await checkSense(declared(REVISED, []), REVISED, QUESTION, settings);
    const changedQuestion = "Does the answer promise that the deposit is refundable?";
    const result = await checkSense(declared(REVISED, [], changedQuestion), REVISED, changedQuestion, settings);
    expect(result).toMatchObject({ status: "unavailable", reason_code: "not_rechecked_revision", previous_outcome: "complete" });
    expect(result.readers).toEqual([]);
    expect(senseCheckText(result)).not.toContain("declared no flags");
  });
});

describe("bounded caller fallback after an incomplete Venice read", () => {
  it.each(["unavailable", "partial"] as const)(
    "accepts one same-input caller replacement after a %s Venice result without another provider call", async (outcome) => {
      const reader = vi.fn<SenseCheckReader>(async ({ stage }) => outcome === "partial" && stage === "first"
        ? observed({ ...whole, findings: [finding()] }, "anthropic") : { stop: "daily_credit" });
      const settings = options({ reader });
      const prior = await checkSense({ mode: "server" }, ORIGINAL, QUESTION, settings);
      expect(prior.status).toBe(outcome);
      expect(prior.review_id).toEqual(expect.any(String));
      const calls = outcome === "partial" ? 2 : 1;
      expect(reader).toHaveBeenCalledTimes(calls);
      expect(await checkSense({ mode: "server" }, ORIGINAL, QUESTION, settings)).toMatchObject({
        status: "unavailable", reason_code: "already_attempted", previous_outcome: outcome,
      });

      const replacement = await checkSense(declared(), ORIGINAL, QUESTION, settings);
      expect(replacement).toMatchObject({ status: "complete", reason_code: "reviewed", route: "caller",
        fallback_from: "venice", previous_outcome: outcome, fix: [{ id: "f1" }] });
      expect(replacement.review_id).not.toBe(prior.review_id);
      expect(replacement.readers.every(({ origin }) => origin === "caller_declared")).toBe(true);
      expect(reader).toHaveBeenCalledTimes(calls);
      expect(await checkSense(declared(), ORIGINAL, QUESTION, settings)).toMatchObject({ reason_code: "already_attempted" });
      expect(await checkSense({ mode: "server" }, ORIGINAL, QUESTION, settings)).toMatchObject({ reason_code: "already_attempted" });
      expect(reader).toHaveBeenCalledTimes(calls);

      expect(await checkSense(repair(replacement), REVISED, QUESTION, settings)).toMatchObject({
        status: "complete", repair_verdicts: [{ decision: "resolved" }],
      });
      expect(await checkSense(declared(), ORIGINAL, QUESTION, settings)).toMatchObject({ reason_code: "already_attempted" });
      expect(await checkSense(repair(replacement), REVISED, QUESTION, settings)).toMatchObject({ reason_code: "repair_already_attempted" });
      expect(reader).toHaveBeenCalledTimes(calls);
    },
  );

  it.each(["draft", "question"] as const)("refuses caller fallback for a changed %s without using the valid fallback", async (changed) => {
    const reader = vi.fn<SenseCheckReader>(async () => ({ stop: "daily_credit" }));
    const settings = options({ reader });
    await checkSense({ mode: "server" }, ORIGINAL, QUESTION, settings);
    const answer = changed === "draft" ? `${ORIGINAL} The drawer is locked.` : ORIGINAL;
    const question = changed === "question" ? "Explain whether the deposit is refundable." : QUESTION;
    expect(await checkSense(declared(answer, [finding()], question), answer, question, settings)).toMatchObject({
      status: "unavailable", reason_code: "not_rechecked_revision", previous_outcome: "unavailable",
    });
    expect(await checkSense(declared(), ORIGINAL, QUESTION, settings)).toMatchObject({
      status: "complete", fallback_from: "venice", previous_outcome: "unavailable",
    });
    expect(reader).toHaveBeenCalledTimes(1);
  });

  it("does not extend the original history expiry when the caller replaces a failed server result", async () => {
    let now = 1_000;
    const reader = vi.fn<SenseCheckReader>(async () => ({ stop: "daily_credit" }));
    const settings = options({ reader, history: history({ now: () => now, ttlMs: 100 }) });
    await checkSense({ mode: "server" }, ORIGINAL, QUESTION, settings);
    now += 99;
    const replacement = await checkSense(declared(), ORIGINAL, QUESTION, settings);
    expect(replacement).toMatchObject({ status: "complete", fallback_from: "venice" });
    now += 1;
    expect(await checkSense(repair(replacement), REVISED, QUESTION, settings)).toMatchObject({
      status: "unavailable", reason_code: "history_unavailable",
    });
    expect(reader).toHaveBeenCalledTimes(1);
  });

  it("does not permit a second caller replacement when the first caller replacement is itself partial", async () => {
    const reader = vi.fn<SenseCheckReader>(async () => ({ stop: "daily_credit" }));
    const settings = options({ reader });
    await checkSense({ mode: "server" }, ORIGINAL, QUESTION, settings);
    const { second: _second, ...oneReader } = declared();
    expect(await checkSense(oneReader, ORIGINAL, QUESTION, settings)).toMatchObject({
      status: "partial", fallback_from: "venice", previous_outcome: "unavailable",
    });
    expect(await checkSense(declared(), ORIGINAL, QUESTION, settings)).toMatchObject({
      status: "unavailable", reason_code: "already_attempted", previous_outcome: "partial",
    });
    expect(reader).toHaveBeenCalledTimes(1);
  });

  it("does not reset a spent repair by replacing a partial Venice initial result", async () => {
    const reader = vi.fn<SenseCheckReader>(async ({ stage }) => stage === "first"
      ? observed({ ...whole, findings: [finding()] }, "anthropic") : { stop: "daily_credit" });
    const settings = options({ reader });
    const prior = await checkSense({ mode: "server" }, ORIGINAL, QUESTION, settings);
    expect(prior.status).toBe("partial");
    expect(await checkSense(repair(prior), REVISED, QUESTION, settings)).toMatchObject({ status: "complete" });
    expect(await checkSense(declared(), ORIGINAL, QUESTION, settings)).toMatchObject({
      status: "unavailable", reason_code: "already_attempted", previous_outcome: "partial",
    });
    expect(await checkSense(repair(prior), REVISED, QUESTION, settings)).toMatchObject({ reason_code: "repair_already_attempted" });
    expect(reader).toHaveBeenCalledTimes(2);
  });
});

describe("bound repair history and one attempt", () => {
  it("checks a repair against the exact stored result without calling it a fresh whole-answer review", async () => {
    const settings = options();
    const prior = await initial(settings);
    const result = await checkSense(repair(prior), REVISED, QUESTION, settings);
    expect(result).toMatchObject({ status: "complete", scope: "repair_and_changes", reason_code: "reviewed",
      fix: [], notes: [], repair_verdicts: [{ id: "f1", decision: "resolved" }],
      readers: [{ stage: "repair", origin: "caller_declared", company: "google" }] });
    expect(senseCheckText(result)).toContain("focused review of the earlier findings and edits");
    expect(senseCheckText(result)).not.toContain("declared no flags");
    expect(result.instruction).toContain("ordinary final-check pass does not establish");
    allQuotesMatch(result, REVISED);
  });

  it.each(["result", "old draft", "question", "rubric", "review ID"] as const)(
    "refuses repair history when the %s is forged or changed", async (change) => {
      const settings = options();
      const prior = await initial(settings);
      const request = repair(structuredClone(prior));
      let question = QUESTION;
      if (change === "result") request.prior_result.fix[0]!.reason = "Forged diagnosis with a different meaning.";
      if (change === "old draft") request.prior_answer += " ";
      if (change === "question") question = "Explain whether Jo may keep the deposit.";
      if (change === "rubric") request.prior_result.rubric_id = "synthetic-obsolete-rubric";
      if (change === "review ID") request.prior_result.review_id = "synthetic-forged-review";
      const result = await checkSense(request, REVISED, question, settings);
      expect(result).toMatchObject({ status: "unavailable", scope: "repair_and_changes", reason_code: "history_mismatch", readers: [] });
      expect(result.repair_verdicts).toBeUndefined();
    },
  );

  it.each(["wrong account", "restart", "expiry"] as const)(
    "never treats %s as evidence of a successful repair", async (loss) => {
      let now = 10_000;
      const settings = options({ history: history({ now: () => now, ttlMs: 100 }) });
      const prior = await initial(settings);
      const after = { ...settings };
      if (loss === "wrong account") after.accountKey = "synthetic-other-account";
      if (loss === "restart") after.history = history();
      if (loss === "expiry") now += 100;
      const result = await checkSense(repair(prior), REVISED, QUESTION, after);
      expect(result).toMatchObject({ status: "unavailable", reason_code: "history_unavailable", readers: [] });
      expect(result.repair_verdicts).toBeUndefined();
    },
  );

  it("retains no raw question, draft, finding or reviewer text in history operations", async () => {
    const backing = history();
    const tracked: SenseCheckHistory = { ...backing,
      begin: vi.fn(backing.begin), finish: vi.fn(backing.finish),
      inspectRepair: vi.fn(backing.inspectRepair), repair: vi.fn(backing.repair) };
    const settings = options({ history: tracked });
    const prior = await initial(settings);
    await checkSense(repair(prior), REVISED, QUESTION, settings);
    const beginArgs = vi.mocked(tracked.begin).mock.calls[0]!;
    const finishArgs = vi.mocked(tracked.finish).mock.calls[0]!;
    const inspectArgs = vi.mocked(tracked.inspectRepair).mock.calls[0]!;
    const repairArgs = vi.mocked(tracked.repair).mock.calls[0]!;
    expect(beginArgs[2]).toBe("caller");
    for (const digest of [...beginArgs.slice(0, 2), finishArgs[0], finishArgs[2],
      inspectArgs[0], inspectArgs[2], inspectArgs[3], repairArgs[0], repairArgs[2], repairArgs[3]]) {
      expect(digest).toMatch(/^[a-f0-9]{64}$/u);
    }
    const retained = JSON.stringify([beginArgs, finishArgs, inspectArgs, repairArgs]);
    for (const text of [QUESTION, ORIGINAL, REVISED, prior.fix[0]!.reason, prior.fix[0]!.review]) {
      expect(retained).not.toContain(text);
    }
  });

  it("refuses capacity overflow rather than evicting an existing attempt", async () => {
    const settings = options({ history: history({ capacity: 1 }) });
    const prior = await initial(settings);
    const other = await checkSense(declared(REVISED, []), REVISED, QUESTION,
      { ...settings, researchTarget: "synthetic-different-target" });
    expect(other).toMatchObject({ status: "unavailable", reason_code: "capacity" });
    expect(settings.history!.size()).toBe(1);
    expect(await checkSense(repair(prior), REVISED, QUESTION, settings)).toMatchObject({
      status: "complete", repair_verdicts: [{ decision: "resolved" }],
    });
    expect(await checkSense(declared(), ORIGINAL, QUESTION, settings)).toMatchObject({
      status: "unavailable", reason_code: "already_attempted",
    });
  });

  it("reserves a repair before asynchronous work so concurrent revisions and replay cannot spend again", async () => {
    const settings = options();
    const prior = await initial(settings);
    let finish!: (value: Awaited<ReturnType<SenseCheckReader>>) => void;
    const reader = vi.fn<SenseCheckReader>(() => new Promise((resolve) => { finish = resolve; }));
    const request = serverRepair(prior);
    const running = checkSense(request, REVISED, QUESTION, { ...settings, reader });
    const concurrent = await checkSense(request, `${REVISED} Another revision.`, QUESTION, { ...settings, reader });
    expect(concurrent).toMatchObject({ status: "unavailable", reason_code: "repair_already_attempted" });
    expect(reader).toHaveBeenCalledTimes(1);
    finish(observed({ ...whole, verdicts: [{ id: "f1", decision: "resolved", reason: "The referent is named." }], findings: [] }));
    const result = await running;
    expect(result).toMatchObject({ status: "complete", readers: [{ stage: "repair", origin: "server_observed",
      provider: "synthetic-provider", model: "synthetic-observed-model", company: "google" }] });
    const replay = await checkSense(request, REVISED, QUESTION, { ...settings, reader });
    expect(replay.reason_code).toBe("repair_already_attempted");
    expect(reader).toHaveBeenCalledTimes(1);
  });

  it("returns the exact input after a binding mistake and reserves only the corrected caller repair", async () => {
    const settings = options();
    const prior = await initial(settings);
    const request = repair(prior);
    request.review.reader_input = senseCheckRepairInput(QUESTION, ORIGINAL, "asked", ORIGINAL, prior, request.responses);
    const mismatch = await checkSense(request, REVISED, QUESTION, settings);
    expect(mismatch).toMatchObject({
      status: "unavailable", reason_code: "unbound_input", repair_input: expect.any(String), readers: [],
    });
    request.review.reader_input = mismatch.repair_input!;
    expect(await checkSense(request, REVISED, QUESTION, settings)).toMatchObject({
      status: "complete", reason_code: "reviewed", repair_verdicts: [{ decision: "resolved" }],
    });
    const repeat = await checkSense(request, REVISED, QUESTION, settings);
    expect(repeat).toMatchObject({ status: "unavailable", reason_code: "repair_already_attempted" });
    expect(repeat.repair_input).toBeUndefined();
  });
});

describe("remote caller preparation without reading or reservation", () => {
  it.each([false, true])("prepares the exact reader input without a client-built diff (server reader configured: %s)", async (configured) => {
    const reader = vi.fn<SenseCheckReader>();
    const settings = options(configured ? { reader } : {});
    const prior = await initial(settings);
    const request = prepareRepair(prior);
    const prepared = await checkSense(request, REVISED, QUESTION, settings);
    expect(prepared).toMatchObject({ status: "unavailable", scope: "repair_and_changes", reason_code: "repair_input_ready",
      readers: [], repair_input: expect.any(String) });
    expect(prepared.repair_verdicts).toBeUndefined();
    expect(senseCheckText(prepared)).not.toContain("a focused review of the earlier findings");
    expect(senseCheckText(prepared)).toContain("No reader ran");
    expect(JSON.parse(prepared.repair_input!)).toMatchObject({ question: QUESTION, question_source: "asked",
      answer: REVISED, prior_answer: ORIGINAL, findings: prior.fix, responses: request.responses, changes: expect.any(Array) });
    const repeated = await checkSense(request, REVISED, QUESTION, settings);
    expect(repeated).toMatchObject({ reason_code: "repair_input_ready", repair_input: prepared.repair_input });
    expect(reader).not.toHaveBeenCalled();

    // The remote client copies the server's literal input; it never computes offsets or imports the builder.
    const submitted = { ...request, mode: "repair", review: { ...whole, company: "google", model: "synthetic-repair",
      rubric_id: prepared.rubric_id, reader_input: prepared.repair_input,
      verdicts: [{ id: "f1", decision: "resolved", reason: "The revised text names the speaker." }], findings: [] } };
    expect(await checkSense(submitted, REVISED, QUESTION, settings)).toMatchObject({
      status: "complete", reason_code: "reviewed", repair_verdicts: [{ id: "f1", decision: "resolved" }],
    });
    const after = await checkSense(request, REVISED, QUESTION, settings);
    expect(after).toMatchObject({ status: "unavailable", reason_code: "repair_already_attempted" });
    expect(after.repair_input).toBeUndefined();
    expect(reader).not.toHaveBeenCalled();
  });

  it.each(["unknown history", "wrong account", "tampered result"] as const)(
    "does not echo a repair packet for %s", async (loss) => {
      const reader = vi.fn<SenseCheckReader>();
      const settings = options({ reader });
      const prior = await initial(settings);
      const request = prepareRepair(structuredClone(prior));
      const after = { ...settings };
      if (loss === "unknown history") after.history = history();
      if (loss === "wrong account") after.accountKey = "synthetic-other-account";
      if (loss === "tampered result") request.prior_result.fix[0]!.reason = "A different unrecorded diagnosis.";
      const result = await checkSense(request, REVISED, QUESTION, after);
      expect(result).toMatchObject({ status: "unavailable", scope: "repair_and_changes",
        reason_code: loss === "tampered result" ? "history_mismatch" : "history_unavailable", readers: [] });
      expect(result.repair_input).toBeUndefined();
      expect(result.repair_verdicts).toBeUndefined();
      expect(senseCheckText(result)).not.toContain("a focused review of the earlier findings");
      expect(reader).not.toHaveBeenCalled();
    },
  );

  it("keeps history inspection pure while repair reservation remains atomic", () => {
    const value = history();
    const digest = (text: string) => createHash("sha256").update(text).digest("hex");
    const key = digest("synthetic-key"), input = digest("synthetic-input"), result = digest("synthetic-result");
    const reservation = value.begin(key, input, "caller");
    if (!("id" in reservation)) throw new Error("Synthetic initial reservation failed.");
    value.finish(key, reservation.id, result, "complete");
    expect(value.inspectRepair(key, reservation.id, input, result)).toBe("available");
    expect(value.inspectRepair(key, reservation.id, input, result)).toBe("available");
    expect(value.repair(key, reservation.id, input, result)).toBe("reserved");
    expect(value.inspectRepair(key, reservation.id, input, result)).toBe("repair_already_attempted");
    expect(value.repair(key, reservation.id, input, result)).toBe("repair_already_attempted");
  });
});

describe("repair verdicts and meaning regressions", () => {
  it.each(["malformed", "ungrounded"] as const)(
    "does not mark an earlier %s flag resolved when no grounded diagnosis survived", async (shape) => {
      const settings = options();
      const badFinding = shape === "malformed" ? { ...finding(), reason: "x".repeat(601) }
        : finding("This sentence was never in the original draft.");
      const { second: _second, ...declaration } = declared(ORIGINAL, [badFinding]);
      const prior = await checkSense(declaration, ORIGINAL, QUESTION, settings);
      expect(prior).toMatchObject({ status: "partial", fix: [], notes: [{ id: "f1", status: "open", quotes: [] }] });
      const result = await checkSense(repair(prior), REVISED, QUESTION, settings);
      expect(result).toMatchObject({ status: "partial", repair_verdicts: [{ id: "f1", decision: "unresolved" }] });
      expect(result.repair_verdicts?.[0]?.reason).not.toBe("The revised wording names the speaker.");
    },
  );

  it("does not turn the writer's fixed assertion into a semantic verification", async () => {
    const settings = options();
    const prior = await initial(settings);
    const result = await checkSense(serverRepair(prior), REVISED, QUESTION, settings);
    expect(result).toMatchObject({ status: "unavailable", reason_code: "reader_unavailable", readers: [] });
    expect(result.repair_verdicts).toBeUndefined();
  });

  it.each(["missing", "duplicated", "unknown"] as const)(
    "requires one writer response for every active finding (%s response)", async (shape) => {
      const settings = options();
      const prior = await initial(settings);
      const request = serverRepair(prior);
      const first = request.responses[0]!;
      request.responses = shape === "missing" ? [] : shape === "duplicated" ? [first, first] : [{ ...first, id: "unknown" }];
      const reader = vi.fn<SenseCheckReader>();
      const result = await checkSense(request, REVISED, QUESTION, { ...settings, reader });
      expect(result).toMatchObject({ status: "unavailable", reason_code: "invalid_repair_response" });
      expect(result.repair_verdicts).toBeUndefined();
      expect(reader).not.toHaveBeenCalled();
    },
  );

  it.each(["missing", "duplicated", "unknown", "invalid"] as const)(
    "does not label an incomplete repair assessment clean (%s verdict)", async (shape) => {
      const settings = options();
      const prior = await initial(settings);
      const request = repair(prior);
      const good = { id: "f1", decision: "resolved", reason: "The person is named." };
      request.review.verdicts = shape === "missing" ? [] : shape === "duplicated" ? [good, good]
        : shape === "unknown" ? [good, { ...good, id: "not-an-earlier-finding" }]
          : [{ ...good, reason: "x".repeat(601) }];
      const result = await checkSense(request, REVISED, QUESTION, settings);
      expect(result.status).toBe("partial");
      expect(result.repair_verdicts?.map(({ id }) => id)).toEqual(["f1"]);
      if (shape !== "unknown") expect(result.repair_verdicts?.[0]?.decision).toBe("unresolved");
      else expect(result.limits.join(" ")).toContain("unknown finding");
    },
  );

  it.each(["disputed", "unresolved"] as const)("keeps a %s assessment visible without requiring a changed answer", async (decision) => {
    const settings = options();
    const prior = await initial(settings);
    const request = repair(prior, ORIGINAL, responses(prior, decision));
    request.review.verdicts = [{ id: "f1", decision, reason: "The supplied context does not settle the referent." }];
    expect(JSON.parse(request.review.reader_input).changes).toEqual([]);
    const result = await checkSense(request, ORIGINAL, QUESTION, settings);
    expect(result).toMatchObject({ status: "partial", repair_verdicts: [{ id: "f1", decision }] });
    expect(senseCheckText(result)).toContain(`(${decision})`);
    expect(result.instruction).toContain("Do not start another review loop");
  });

  it("keeps partial repair coverage explicit even when all returned verdicts say resolved", async () => {
    const settings = options();
    const prior = await initial(settings);
    const request = repair(prior);
    const result = await checkSense({ ...request, review: { ...request.review,
      coverage: "partial", coverageReason: "Could not assess the final paragraph." } }, REVISED, QUESTION, settings);
    expect(result).toMatchObject({ status: "partial", repair_verdicts: [{ id: "f1", decision: "resolved" }] });
    expect(result.limits.join(" ")).toContain("Could not assess the final paragraph");
  });

  it.each([
    ["negation", REVISED.replace("The desk closes", "The desk does not close"), "The desk does not close at 18:00."],
    ["quantity", REVISED.replace("€80", "€800"), "The deposit is €800."],
  ])("preserves a reader's reported %s regression as an unconfirmed issue", async (_label, answer, quote) => {
    const settings = options();
    const prior = await initial(settings);
    const request = repair(prior, answer);
    request.review.findings = [{ ...finding(quote), kind: "does_not_follow",
      reason: "This edit changes the stated meaning without new evidence.", repair: "Restore the supported meaning." }];
    const result = await checkSense(request, answer!, QUESTION, settings);
    expect(result).toMatchObject({ status: "partial", fix: [], repair_verdicts: [{ decision: "resolved" }],
      notes: [{ id: "new:f1", status: "open", kind: "does_not_follow", review: expect.stringContaining("not independently confirmed") }] });
    allQuotesMatch(result, answer!);
    const input = JSON.parse(request.review.reader_input);
    expect(input).toMatchObject({ answer, prior_answer: ORIGINAL, question: QUESTION });
    expect(input.findings.map(({ id }: { id: string }) => id)).toEqual(["f1"]);
  });

  it.each(["absent", "ambiguous"] as const)("does not present %s repair quotations as grounded", async (shape) => {
    const settings = options();
    const prior = await initial(settings);
    const quote = shape === "absent" ? AMBIGUOUS : "Repeated sentence.";
    const answer = shape === "absent" ? REVISED : `${REVISED}\n${quote} ${quote}`;
    const request = repair(prior, answer);
    request.review.findings = [finding(quote)];
    const result = await checkSense(request, answer, QUESTION, settings);
    expect(result).toMatchObject({ status: "partial", fix: [], notes: [{ id: "new:f1", status: "open", quotes: [] }] });
    allQuotesMatch(result, answer);
  });

  it("retains a usable regression alongside a malformed entry", async () => {
    const settings = options();
    const prior = await initial(settings);
    const answer = REVISED.replace("€80", "€800");
    const request = repair(prior, answer);
    request.review.findings = [finding("The deposit is €800."), { ...finding("The desk closes at 18:00."), reason: "x".repeat(601) }];
    const result = await checkSense(request, answer, QUESTION, settings);
    expect(result.status).toBe("partial");
    expect(result.notes).toHaveLength(2);
    expect(result.notes[0]!.quotes[0]!.text).toBe("The deposit is €800.");
    expect(result.notes[1]!.quotes).toEqual([]);
    allQuotesMatch(result, answer);
  });
});

describe("bounded readers and honest failure states", () => {
  it("bounds a repair even when its reader ignores the abort signal, and consumes that attempt", async () => {
    fakeDeadlineClock();
    const settings = options();
    const prior = await initial(settings);
    const reader = vi.fn<SenseCheckReader>(() => new Promise(() => {}));
    const request = serverRepair(prior);
    const running = checkSense(request, REVISED, QUESTION, { ...settings, reader, timeoutMs: 100 });
    await vi.advanceTimersByTimeAsync(100);
    const result = await running;
    expect(result).toMatchObject({ status: "unavailable", scope: "repair_and_changes", reason_code: "reader_unavailable" });
    expect(result.limits.join(" ")).toContain("deadline");
    expect(result.repair_verdicts).toBeUndefined();
    expect(reader.mock.calls[0]![0].signal.aborted).toBe(true);
    expect(await checkSense(request, REVISED, QUESTION, { ...settings, reader })).toMatchObject({
      reason_code: "repair_already_attempted", status: "unavailable",
    });
    expect(reader).toHaveBeenCalledTimes(1);
  });

  it("uses one shared deadline across the first and second initial readers", async () => {
    fakeDeadlineClock();
    const reader = vi.fn<SenseCheckReader>(async ({ stage }) => {
      await new Promise<void>((resolve) => setTimeout(resolve, 70));
      return observed(stage === "first" ? { ...whole, findings: [finding()] } : { ...whole,
        verdicts: [{ id: "reader-local-1", decision: "confirm", kind: "unclear_sentence", reason: "Ambiguous referent." }] },
      stage === "first" ? "anthropic" : "openai");
    });
    const settings = options({ reader, timeoutMs: 100 });
    const running = checkSense({ mode: "server" }, ORIGINAL, QUESTION, settings);
    await vi.advanceTimersByTimeAsync(70);
    expect(reader).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(30);
    const result = await running;
    expect(result).toMatchObject({ status: "partial", fix: [], notes: [{ id: "f1", status: "open" }] });
    expect(result.limits.join(" ")).toContain("deadline");
    expect(await checkSense({ mode: "server" }, ORIGINAL, QUESTION, settings)).toMatchObject({
      status: "unavailable", reason_code: "already_attempted", previous_outcome: "partial",
    });
    expect(reader).toHaveBeenCalledTimes(2);
  });

  it("honors cancellation before starting a provider request", async () => {
    const settings = options();
    const prior = await initial(settings);
    const controller = new AbortController();
    controller.abort(new Error("Synthetic cancellation"));
    const reader = vi.fn<SenseCheckReader>();
    const result = await checkSense(serverRepair(prior), REVISED, QUESTION,
      { ...settings, reader, signal: controller.signal });
    expect(result).toMatchObject({ status: "unavailable", reason_code: "reader_unavailable" });
    expect(result.limits.join(" ")).toContain("cancellation");
    expect(reader).not.toHaveBeenCalled();
    expect(result.repair_verdicts).toBeUndefined();
  });

  it.each(["throws", "malformed", "daily_credit"] as const)(
    "does not retry a repair reader that %s or expose its private failure detail", async (failure) => {
      const settings = options();
      const prior = await initial(settings);
      const privateDetail = "synthetic-private-provider-detail";
      const reader = vi.fn<SenseCheckReader>(async () => {
        if (failure === "throws") throw new Error(privateDetail);
        if (failure === "daily_credit") return { stop: "daily_credit" };
        return { ...observed({}), text: privateDetail };
      });
      const request = serverRepair(prior);
      const result = await checkSense(request, REVISED, QUESTION, { ...settings, reader });
      expect(result).toMatchObject({ status: "unavailable", reason_code: "reader_unavailable" });
      expect(result.repair_verdicts).toBeUndefined();
      expect(JSON.stringify(result)).not.toContain(privateDetail);
      expect(await checkSense(request, REVISED, QUESTION, { ...settings, reader })).toMatchObject({
        reason_code: "repair_already_attempted",
      });
      expect(reader).toHaveBeenCalledTimes(1);
    },
  );
});

describe("focused repair context", () => {
  it.each([
    ["unchanged", "Flag 🟡 remains pending.", "Flag 🟡 remains pending."],
    ["surrogate-pair edit", "Flag 🟡 remains pending.", "Flag 🟠 remains pending."],
    ["separated edits", "First old sentence. Context stays here. Last old sentence.", "First new sentence. Context stays here. Last revised sentence."],
  ])("supplies full context and a reconstructable change span for %s", async (_label, before, after) => {
    const settings = options();
    const prior = await initial(settings);
    const input = JSON.parse(senseCheckRepairInput(QUESTION, after!, "asked", before!, prior, responses(prior)));
    expect(input).toMatchObject({ prior_answer: before, answer: after });
    if (before === after) expect(input.changes).toEqual([]);
    else {
      expect(input.changes).toHaveLength(1);
      const change = input.changes[0];
      expect(before!.slice(0, change.old_start) + after!.slice(change.new_start, change.new_end) + before!.slice(change.old_end)).toBe(after);
      const splitsPair = (value: string, index: number) => index > 0 && index < value.length &&
        /[\uD800-\uDBFF]/u.test(value[index - 1]!) && /[\uDC00-\uDFFF]/u.test(value[index]!);
      expect(splitsPair(before!, change.old_start) || splitsPair(before!, change.old_end)).toBe(false);
      expect(splitsPair(after!, change.new_start) || splitsPair(after!, change.new_end)).toBe(false);
    }
  });
});
