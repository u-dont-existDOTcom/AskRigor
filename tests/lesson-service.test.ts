import { lessonDiagnostics } from "./fixtures/lesson-diagnostics.js";
import { describe, expect, it, vi } from "vitest";
import type { DetailedLessonReport, LessonCandidate } from "../apps/research-mcp/src/lessons/contracts.js";
import { GitHubApiError } from "../apps/research-mcp/src/lessons/github-app.js";
import { createLocalLessonGeneralizer } from "../apps/research-mcp/src/lessons/local-generalizer.js";
import type { CanonicalLesson, PrivacyScreenResult } from "../apps/research-mcp/src/lessons/privacy-screen.js";
import type { LessonAttemptLimiter } from "../apps/research-mcp/src/lessons/rate-limit.js";
import {
  LessonSubmissionService,
  type LessonSubmissionPipeline,
} from "../apps/research-mcp/src/lessons/service.js";

const candidate: LessonCandidate = {
  category: "missing_sources",
  general_lesson: "When material factual claims are made, AskRigor should attach traceable sources.",
  expected_behavior: "Cite each material claim near the sentence it supports and expose any source-access boundary.",
  failure_reason: "The answer asserted a conclusion without giving the user a way to inspect its evidence.",
  synthetic_regression_example: "A response ranks two interventions but supplies no citations for either ranking.",
  evidence_basis: "assistant_self_check",
  askrigor_version: "0.1.0",
  protocol_identities: [{ name: "HRP", version: "20.5.17", sha256: "a".repeat(64) }],
  consent_scope: "once",
};

const connectorCandidate = { ...candidate, ...lessonDiagnostics };

function createSubject(overrides: {
  limit?: { allowed: true } | { allowed: false; retryAfterSeconds: number };
  limitReason?: "hourly_limit" | "daily_limit";
  anonymizerOutcome?: unknown;
  queueOutcome?: unknown;
  anonymizerError?: unknown;
  queueError?: unknown;
  pipeline?: LessonSubmissionPipeline;
  limiter?: LessonAttemptLimiter;
} = {}) {
  const consume = vi.fn(() => overrides.limit ?? { allowed: true as const });
  const generalize = vi.fn(async () => {
    if (overrides.anonymizerError !== undefined) throw overrides.anonymizerError;
    return overrides.anonymizerOutcome ?? { status: "generalized", candidate };
  });
  const submit = vi.fn(async () => {
    if (overrides.queueError !== undefined) throw overrides.queueError;
    return overrides.queueOutcome ?? {
      kind: "created",
      issueNumber: 42,
      occurrenceCount: 1,
      possibleRegression: false,
    };
  });
  const service = new LessonSubmissionService({
    limiter: overrides.limiter ?? {
      consume,
      lastBlockingReason: () => overrides.limitReason ?? "hourly_limit",
    },
    anonymizer: { generalize },
    queue: { submit },
    ...(overrides.pipeline ? { pipeline: overrides.pipeline } : {}),
  });
  return { service, consume, generalize, submit };
}

function pipelineWithPublicCandidateId(
  publicCandidateId: LessonSubmissionPipeline["publicCandidateId"],
): LessonSubmissionPipeline {
  return {
    parseCandidate: () => candidate,
    parseGeneralized: () => candidate,
    screen: (value) => ({ safe: true, candidate: value }),
    canonicalize: () => ({
      category: candidate.category,
      general_lesson: candidate.general_lesson,
      expected_behavior: candidate.expected_behavior,
    }),
    fingerprint: () => "f".repeat(64),
    publicCandidateId,
  };
}

describe("lesson submission pipeline", () => {
  it("runs the exact fail-closed stages in order before returning a private-safe receipt", async () => {
    const order: string[] = [];
    const canonical: CanonicalLesson = {
      category: "missing_sources",
      general_lesson: candidate.general_lesson,
      expected_behavior: candidate.expected_behavior,
    };
    const pipeline: LessonSubmissionPipeline = {
      parseCandidate(raw) {
        order.push("strict parse");
        expect(raw).toBe(candidate);
        return candidate;
      },
      screen(value): PrivacyScreenResult {
        order.push(order.includes("anonymizer") ? "post-screen" : "pre-screen");
        return { safe: true, candidate: value };
      },
      parseGeneralized(raw) {
        order.push("strict generalized parse");
        expect(raw).toEqual(candidate);
        return candidate;
      },
      canonicalize(value) {
        order.push("canonicalize");
        expect(value).toBe(candidate);
        return canonical;
      },
      fingerprint(value) {
        order.push("fingerprint");
        expect(value).toBe(canonical);
        return "f".repeat(64);
      },
      publicCandidateId(issueNumber) {
        order.push("public receipt");
        expect(issueNumber).toBe(42);
        return "ARL-0042";
      },
    };
    const { service, consume, generalize, submit } = createSubject({ pipeline });
    consume.mockImplementation(() => { order.push("rate limit"); return { allowed: true }; });
    generalize.mockImplementation(async (value) => {
      order.push("anonymizer");
      expect(value).toBe(candidate);
      return { status: "generalized", candidate };
    });
    submit.mockImplementation(async (input) => {
      order.push("github queue");
      expect(input).toEqual({ candidate, fingerprint: "f".repeat(64), source: "custom-gpt" });
      return { kind: "created", issueNumber: 42, occurrenceCount: 1, possibleRegression: false };
    });

    await expect(service.submit(candidate)).resolves.toEqual({
      status: "submitted",
      candidate_id: "ARL-0042",
      occurrence_count: 1,
      retryable: false,
    });
    expect(order).toEqual([
      "rate limit",
      "strict parse",
      "pre-screen",
      "anonymizer",
      "strict generalized parse",
      "post-screen",
      "canonicalize",
      "fingerprint",
      "github queue",
      "public receipt",
    ]);
  });

  it("tells the queue which surface sent the lesson: the Custom GPT unless the connector is named", async () => {
    const { service, submit } = createSubject();
    await service.submit(candidate);
    await service.submit(connectorCandidate, "connector");
    expect(submit.mock.calls.map(([input]) => (input as { source?: string }).source))
      .toEqual(["custom-gpt", "connector"]);
  });

  // Issue #357: a connector lesson may name the public AskRigor issue that
  // reports the failure. The number is linkage, like incident provenance: it
  // stays out of the screen and the anonymizer and reaches the queue as validated.
  it("hands a connector lesson's related issue to the queue, outside the lesson the anonymizer sees", async () => {
    const { service, generalize, submit } = createSubject();

    const result = await service.submit({ ...connectorCandidate, related_issue: 357 }, "connector");

    expect(result).toEqual({
      status: "submitted",
      candidate_id: "ARL-0042",
      occurrence_count: 1,
      retryable: false,
    });
    expect(JSON.stringify(result)).not.toContain("357");
    expect(generalize.mock.calls.map(([input]) => input)).toEqual([candidate]);
    expect(generalize.mock.calls[0]![0]).not.toHaveProperty("related_issue");
    expect(submit.mock.calls.map(([input]) => input)).toEqual([{
      candidate,
      fingerprint: expect.stringMatching(/^[a-f0-9]{64}$/u),
      source: "connector",
      diagnostics: lessonDiagnostics,
      relatedIssue: 357,
    }]);
  });

  it("gives the queue the same fingerprint with or without a related issue", async () => {
    const { service, submit } = createSubject();

    await service.submit(connectorCandidate, "connector");
    await service.submit({ ...connectorCandidate, related_issue: 357 }, "connector");

    const inputs = submit.mock.calls.map(([input]) => input as { fingerprint: string; relatedIssue?: number });
    expect(inputs).toHaveLength(2);
    expect(inputs[1]!.fingerprint).toBe(inputs[0]!.fingerprint);
    expect(inputs.map(({ relatedIssue }) => relatedIssue)).toEqual([undefined, 357]);
    expect(inputs[0]).not.toHaveProperty("relatedIssue");
  });

  it("keeps the Action's strict shape: there a related issue is an unknown field", async () => {
    const { service, generalize, submit } = createSubject();

    await expect(service.submit({ ...candidate, related_issue: 357 })).resolves.toEqual({
      status: "privacy_rejected",
      retryable: false,
      reason_code: "unsafe_candidate",
    });
    expect(generalize).not.toHaveBeenCalled();
    expect(submit).not.toHaveBeenCalled();
  });

  it.each([0, -357, 357.5, "357", 1_000_001])(
    "rejects the connector's related issue %j before either external dependency",
    async (relatedIssue) => {
      const { service, generalize, submit } = createSubject();

      await expect(service.submit({ ...connectorCandidate, related_issue: relatedIssue }, "connector")).resolves.toEqual({
        status: "privacy_rejected",
        retryable: false,
        reason_code: "unsafe_candidate",
      });
      expect(generalize).not.toHaveBeenCalled();
      expect(submit).not.toHaveBeenCalled();
    },
  );

  it("drops an empty related issue key before the local generalizer's strict parse", async () => {
    const submit = vi.fn(async (_input: unknown) => ({
      kind: "created" as const,
      issueNumber: 42,
      occurrenceCount: 1,
      possibleRegression: false,
    }));
    const service = new LessonSubmissionService({
      limiter: { consume: () => ({ allowed: true }), lastBlockingReason: () => "hourly_limit" },
      anonymizer: createLocalLessonGeneralizer(),
      queue: { submit },
    });

    await expect(service.submit({ ...connectorCandidate, related_issue: undefined }, "connector"))
      .resolves.toMatchObject({ status: "submitted" });
    expect(submit).toHaveBeenCalledTimes(1);
    expect(submit.mock.calls[0]![0]).not.toHaveProperty("relatedIssue");
    expect((submit.mock.calls[0]![0] as { candidate: object }).candidate).not.toHaveProperty("related_issue");
  });

  it("maps an active duplicate to the same public-safe candidate shape", async () => {
    const { service } = createSubject({
      queueOutcome: { kind: "existing", issueNumber: 7, occurrenceCount: 4, possibleRegression: false },
    });

    await expect(service.submit(candidate)).resolves.toEqual({
      status: "existing_candidate",
      candidate_id: "ARL-0007",
      occurrence_count: 4,
      retryable: false,
    });
  });

  it.each([
    ["hourly_limit", 120],
    ["daily_limit", 43_200],
  ] as const)("returns a %s receipt before parsing or external dependencies", async (limitReason, retryAfterSeconds) => {
    const { service, generalize, submit } = createSubject({
      limit: { allowed: false, retryAfterSeconds },
      limitReason,
    });

    await expect(service.submit({ raw_chat: "private candidate" })).resolves.toEqual({
      status: "rate_limited",
      retryable: true,
      retry_after_seconds: retryAfterSeconds,
      reason_code: limitReason,
    });
    expect(generalize).not.toHaveBeenCalled();
    expect(submit).not.toHaveBeenCalled();
  });

  it("fails closed when the limiter returns an unrecognized public result", async () => {
    const unsafeLimiter = {
      consume: () => ({ allowed: false, retryAfterSeconds: Number.NaN }),
      lastBlockingReason: () => "candidate-secret",
    } as unknown as LessonAttemptLimiter;
    const { service, generalize, submit } = createSubject({ limiter: unsafeLimiter });

    await expect(service.submit(candidate)).resolves.toEqual({
      status: "github_unavailable",
      retryable: false,
      reason_code: "github_service_unavailable",
    });
    expect(generalize).not.toHaveBeenCalled();
    expect(submit).not.toHaveBeenCalled();
  });

  it.each([
    ["truthy non-boolean allowed", { allowed: "candidate-secret" }],
    ["allowed result with an extra field", { allowed: true, user_id: "private-user" }],
    ["blocked result missing its reset", { allowed: false }],
    ["blocked result with an extra field", { allowed: false, retryAfterSeconds: 60, clientIp: "192.0.2.1" }],
  ])("rejects the malformed limiter decision: %s", async (_name, decision) => {
    const unsafeLimiter = {
      consume: () => decision,
      lastBlockingReason: () => "hourly_limit",
    } as unknown as LessonAttemptLimiter;
    const { service, generalize, submit } = createSubject({ limiter: unsafeLimiter });

    const result = await service.submit(candidate);

    expect(result).toEqual({
      status: "github_unavailable",
      retryable: false,
      reason_code: "github_service_unavailable",
    });
    expect(generalize).not.toHaveBeenCalled();
    expect(submit).not.toHaveBeenCalled();
    expect(JSON.stringify(result)).not.toContain("candidate-secret");
    expect(JSON.stringify(result)).not.toContain("private-user");
    expect(JSON.stringify(result)).not.toContain("192.0.2.1");
  });

  it("does not reuse a mutable generic failure receipt across submissions", async () => {
    const unsafeLimiter = {
      consume: () => ({ allowed: "candidate-secret" }),
      lastBlockingReason: () => "hourly_limit",
    } as unknown as LessonAttemptLimiter;
    const { service } = createSubject({ limiter: unsafeLimiter });
    const first = await service.submit(candidate);
    (first as unknown as { reason_code: string }).reason_code = "mutated-secret";

    const second = await service.submit(candidate);

    expect(second).toEqual({
      status: "github_unavailable",
      retryable: false,
      reason_code: "github_service_unavailable",
    });
    expect(JSON.stringify(second)).not.toContain("mutated-secret");
  });

  it("strictly rejects malformed input before either external dependency", async () => {
    const { service, generalize, submit } = createSubject();

    await expect(service.submit({ ...candidate, raw_chat: "private raw content" })).resolves.toEqual({
      status: "privacy_rejected",
      retryable: false,
      reason_code: "unsafe_candidate",
    });
    expect(generalize).not.toHaveBeenCalled();
    expect(submit).not.toHaveBeenCalled();
  });

  it("privacy-rejects deterministic pre-screen and model-declared unsafe candidates", async () => {
    const unsafePipeline: LessonSubmissionPipeline = {
      parseCandidate: () => candidate,
      parseGeneralized: () => candidate,
      screen: () => ({ safe: false, reasonCode: "direct_identifier" }),
      canonicalize: vi.fn(),
      fingerprint: vi.fn(),
      publicCandidateId: vi.fn(),
    };
    const pre = createSubject({ pipeline: unsafePipeline });
    const model = createSubject({ anonymizerOutcome: { status: "privacy_rejected" } });

    await expect(pre.service.submit(candidate)).resolves.toEqual({
      status: "privacy_rejected", retryable: false, reason_code: "unsafe_candidate",
    });
    await expect(model.service.submit(candidate)).resolves.toEqual({
      status: "privacy_rejected", retryable: false, reason_code: "unsafe_candidate",
    });
    expect(pre.generalize).not.toHaveBeenCalled();
    expect(pre.submit).not.toHaveBeenCalled();
    expect(model.submit).not.toHaveBeenCalled();
  });

  it("strictly reparses model output before the post-screen and queue", async () => {
    const postScreen = vi.fn<LessonSubmissionPipeline["screen"]>();
    const pipeline: LessonSubmissionPipeline = {
      parseCandidate: () => candidate,
      parseGeneralized: () => undefined,
      screen: postScreen.mockReturnValue({ safe: true, candidate }),
      canonicalize: vi.fn(),
      fingerprint: vi.fn(),
      publicCandidateId: vi.fn(),
    };
    const { service, submit } = createSubject({ pipeline });

    await expect(service.submit(candidate)).resolves.toEqual({
      status: "anonymizer_unavailable",
      retryable: true,
      reason_code: "privacy_service_unavailable",
    });
    expect(postScreen).toHaveBeenCalledTimes(1);
    expect(submit).not.toHaveBeenCalled();
  });

  it.each([
    ["ai_budget_exhausted", false],
    ["privacy_service_unavailable", true],
  ] as const)("maps anonymizer failure %s with truthful retryability", async (reasonCode, retryable) => {
    const { service, submit } = createSubject({
      anonymizerOutcome: { status: "anonymizer_unavailable", reasonCode },
    });

    await expect(service.submit(candidate)).resolves.toEqual({
      status: "anonymizer_unavailable",
      retryable,
      reason_code: reasonCode,
    });
    expect(submit).not.toHaveBeenCalled();
  });

  it.each([
    ["thrown dependency", { anonymizerError: new Error("private provider failure") }],
    ["unrecognized outcome", { anonymizerOutcome: { status: "provider-private-state" } }],
  ])("maps an %s to the generic sanitized fail-closed receipt", async (_name, overrides) => {
    const { service, submit } = createSubject(overrides);

    await expect(service.submit(candidate)).resolves.toEqual({
      status: "github_unavailable",
      retryable: false,
      reason_code: "github_service_unavailable",
    });
    expect(submit).not.toHaveBeenCalled();
  });

  it.each([
    ["unknown unavailable reason", {
      status: "anonymizer_unavailable",
      reasonCode: "provider-private-reason",
    }],
    ["unavailable result with extra data", {
      status: "anonymizer_unavailable",
      reasonCode: "privacy_service_unavailable",
      provider_response: "private provider response",
    }],
    ["privacy rejection with extra data", {
      status: "privacy_rejected",
      risk_codes: ["private-risk-detail"],
    }],
    ["generalized result with extra data", {
      status: "generalized",
      candidate,
      provider_response: "private provider response",
    }],
  ])("strictly rejects malformed anonymizer outcome: %s", async (_name, anonymizerOutcome) => {
    const { service, submit } = createSubject({ anonymizerOutcome });

    const result = await service.submit(candidate);

    expect(result).toEqual({
      status: "github_unavailable",
      retryable: false,
      reason_code: "github_service_unavailable",
    });
    expect(submit).not.toHaveBeenCalled();
    expect(JSON.stringify(result)).not.toContain("provider-private");
    expect(JSON.stringify(result)).not.toContain("private-risk-detail");
  });

  it.each([
    [new GitHubApiError("github_auth_unavailable", false), "github_auth_unavailable", false],
    [new GitHubApiError("github_scope_invalid", false), "github_auth_unavailable", false],
    [new GitHubApiError("github_service_unavailable", true), "github_service_unavailable", true],
    [new GitHubApiError("github_service_unavailable", false), "github_service_unavailable", false],
  ] as const)("maps a sanitized GitHub error to its allowlisted receipt", async (queueError, reasonCode, retryable) => {
    const { service } = createSubject({ queueError });

    await expect(service.submit(candidate)).resolves.toEqual({
      status: "github_unavailable",
      retryable,
      reason_code: reasonCode,
    });
  });

  it.each([
    ["non-boolean retryability", "retryable-secret"],
    ["missing retryability", undefined],
  ])("strictly rejects a GitHub error with %s", async (_name, retryable) => {
    const queueError = new GitHubApiError("github_service_unavailable", false);
    Object.defineProperty(queueError, "retryable", { value: retryable });
    const { service } = createSubject({ queueError });

    const result = await service.submit(candidate);

    expect(result).toEqual({
      status: "github_unavailable",
      retryable: false,
      reason_code: "github_service_unavailable",
    });
    expect(JSON.stringify(result)).not.toContain("retryable-secret");
  });

  it.each([
    ["zero occurrence count", {
      kind: "created",
      issueNumber: 991,
      occurrenceCount: 0,
      possibleRegression: false,
    }],
    ["invalid issue number", {
      kind: "created",
      issueNumber: -1,
      occurrenceCount: 1,
      possibleRegression: false,
    }],
    ["non-boolean regression flag", {
      kind: "existing",
      issueNumber: 991,
      occurrenceCount: 2,
      possibleRegression: "private-provider-state",
    }],
    ["extra private queue field", {
      kind: "created",
      issueNumber: 991,
      occurrenceCount: 1,
      possibleRegression: false,
      private_url: "https://github.com/private/repository/issues/991",
    }],
  ])("strictly rejects malformed queue result before deriving an ID: %s", async (_name, queueOutcome) => {
    const publicCandidateId = vi.fn(() => "ARL-0991");
    const { service } = createSubject({
      queueOutcome,
      pipeline: pipelineWithPublicCandidateId(publicCandidateId),
    });

    const result = await service.submit(candidate);

    expect(result).toEqual({
      status: "github_unavailable",
      retryable: false,
      reason_code: "github_service_unavailable",
    });
    expect(publicCandidateId).not.toHaveBeenCalled();
    expect(JSON.stringify(result)).not.toContain("991");
    expect(JSON.stringify(result)).not.toContain("github.com");
    expect(JSON.stringify(result)).not.toContain("private-provider-state");
  });

  it("does not expose arbitrary dependency errors or apply a public ID after queue failure", async () => {
    const privateError = new Error([
      candidate.general_lesson,
      "f".repeat(64),
      "private issue 991",
      "https://github.com/private/repository/issues/991",
      "provider body",
      "secret-fixture",
    ].join(" "));
    const publicCandidateId = vi.fn(() => "ARL-0991");
    const pipeline = pipelineWithPublicCandidateId(publicCandidateId);
    const { service } = createSubject({ pipeline, queueError: privateError });

    const result = await service.submit(candidate);

    expect(result).toEqual({
      status: "github_unavailable",
      retryable: false,
      reason_code: "github_service_unavailable",
    });
    expect(publicCandidateId).not.toHaveBeenCalled();
    const serialized = JSON.stringify(result);
    for (const sensitive of [
      candidate.general_lesson,
      "f".repeat(64),
      "991",
      "github.com",
      "provider body",
      "secret-fixture",
    ]) {
      expect(serialized).not.toContain(sensitive);
    }
  });

  it("counts duplicate submissions as attempts because rate limiting runs first", async () => {
    const { service, consume } = createSubject({
      queueOutcome: { kind: "existing", issueNumber: 42, occurrenceCount: 2, possibleRegression: false },
    });

    await service.submit(candidate);
    await service.submit(candidate);

    expect(consume).toHaveBeenCalledTimes(2);
  });
});

// Owner question 154 (2026-10-21): a connector lesson may carry a detailed report only when the calling account turned
// detailed lesson reports on. It passes the same screen as the lesson's fields, never reaches the anonymizer, and the
// exact validated report reaches the private queue; any other is refused and nothing is stored.
describe("connector lesson detailed report", () => {
  const report: DetailedLessonReport = {
    steps: [
      "The assistant searched one database for the intervention and found three trials.",
      "It wrote the answer before reading any of the trials in full.",
    ],
    observed: "The answer called the evidence strong although no trial had been read in full.",
    expected: "The answer should read the decisive trials in full, or say the evidence was not read, before rating it.",
    causes: [{ cause: "The final check accepted an answer that declared no key studies.", confidence: "high" }],
    parts_to_change: ["finalize_research"],
    proposed_change: "Refuse a strength rating unless a key study was read in full or the answer says it was not.",
    test_cases: [{ case: "An invented answer rates three abstracts as strong; the check refuses it.", negative_control: false }],
    uncertain: "Whether the model would still rate the evidence once the rule names the full-text read.",
  };
  const withReport = { ...connectorCandidate, detailed_report: report };
  const refused = { status: "detailed_report_refused", retryable: false, reason_code: "detailed_reports_off" };

  it("hands the queue the exact report from an account that turned detailed reports on, outside the anonymizer", async () => {
    const { service, generalize, submit } = createSubject();

    const result = await service.submit({ ...withReport, related_issue: 357 }, "connector", { detailedReports: true });

    // The public receipt is the same as without a report.
    expect(result).toEqual({ status: "submitted", candidate_id: "ARL-0042", occurrence_count: 1, retryable: false });
    expect(JSON.stringify(result)).not.toContain("trials");
    expect(generalize.mock.calls.map(([input]) => input)).toEqual([candidate]);
    expect(generalize.mock.calls[0]![0]).not.toHaveProperty("detailed_report");
    expect(submit.mock.calls.map(([input]) => input)).toEqual([{
      candidate,
      fingerprint: expect.stringMatching(/^[a-f0-9]{64}$/u),
      reportKey: expect.stringMatching(/^[a-f0-9]{64}$/u),
      source: "connector",
      diagnostics: lessonDiagnostics,
      relatedIssue: 357,
      detailedReport: report,
    }]);
  });

  it.each([
    ["the account's setting is off", { detailedReports: false }],
    ["the caller has no research account", {}],
    ["the setting is anything but true", { detailedReports: "true" as unknown as boolean }],
  ])("refuses a lesson with a detailed report when %s, and stores nothing", async (_name, context) => {
    const { service, generalize, submit } = createSubject();

    await expect(service.submit(withReport, "connector", context)).resolves.toEqual(refused);
    expect(generalize).not.toHaveBeenCalled();
    expect(submit).not.toHaveBeenCalled();
    // The same lesson without its report is then saved as before.
    await expect(service.submit(connectorCandidate, "connector", context)).resolves.toMatchObject({ status: "submitted" });
    expect(submit.mock.calls[0]![0]).not.toHaveProperty("detailedReport");
  });

  it("refuses a report the account may not send before parsing or screening it, whatever it holds", async () => {
    const { service, generalize, submit } = createSubject();

    for (const detailed_report of [{ ...report, observed: "o".repeat(1_001) }, "a long report", null]) {
      await expect(service.submit({ ...connectorCandidate, detailed_report }, "connector")).resolves.toEqual(refused);
    }
    expect(generalize).not.toHaveBeenCalled();
    expect(submit).not.toHaveBeenCalled();
  });

  it.each([
    ["a step", { steps: [report.steps[0]!, "Contact reviewer@example.com for the transcript."] }],
    ["observed", { observed: "Contact reviewer@example.com for the transcript." }],
    ["expected", { expected: "Contact reviewer@example.com for the transcript." }],
    ["a cause", { causes: [{ cause: "Contact reviewer@example.com for the transcript.", confidence: "low" as const }] }],
    ["a part to change", { parts_to_change: ["Contact reviewer@example.com for the transcript."] }],
    ["the proposed change", { proposed_change: "Contact reviewer@example.com for the transcript." }],
    ["a test case", { test_cases: [{ case: "Contact reviewer@example.com for the transcript.", negative_control: true }] }],
    ["what stays uncertain", { uncertain: "Contact reviewer@example.com for the transcript." }],
  ])("refuses the whole lesson when %s fails the privacy screen", async (_name, change) => {
    const { service, generalize, submit } = createSubject();

    await expect(service.submit(
      { ...connectorCandidate, detailed_report: { ...report, ...change } },
      "connector",
      { detailedReports: true },
    )).resolves.toEqual({ status: "privacy_rejected", retryable: false, reason_code: "unsafe_candidate" });
    expect(generalize).not.toHaveBeenCalled();
    expect(submit).not.toHaveBeenCalled();
  });

  it("refuses a report over 10,000 characters in all before either external dependency", async () => {
    const { service, generalize, submit } = createSubject();
    const tooLong: DetailedLessonReport = {
      ...report,
      steps: Array.from({ length: 12 }, () => "A step of the failure, told in general terms. ".repeat(6).trim()),
      observed: "What happened, in general terms. ".repeat(30).trim(),
      expected: "What should have happened instead. ".repeat(28).trim(),
      proposed_change: "A general change to the final check. ".repeat(40).trim(),
      test_cases: Array.from({ length: 5 }, () => ({ case: "An invented case. ".repeat(60).trim(), negative_control: false })),
      uncertain: "What stays uncertain, in general terms. ".repeat(25).trim(),
    };

    await expect(service.submit({ ...connectorCandidate, detailed_report: tooLong }, "connector", { detailedReports: true }))
      .resolves.toEqual({ status: "privacy_rejected", retryable: false, reason_code: "unsafe_candidate" });
    expect(generalize).not.toHaveBeenCalled();
    expect(submit).not.toHaveBeenCalled();
  });

  it("gives the queue the same fingerprint with or without a detailed report", async () => {
    const { service, submit } = createSubject();

    await service.submit(connectorCandidate, "connector");
    await service.submit(withReport, "connector", { detailedReports: true });

    const inputs = submit.mock.calls.map(([input]) => input as { fingerprint: string; detailedReport?: unknown });
    expect(inputs).toHaveLength(2);
    expect(inputs[1]!.fingerprint).toBe(inputs[0]!.fingerprint);
    expect(inputs[0]).not.toHaveProperty("detailedReport");
    expect(inputs[1]!.detailedReport).toEqual(report);
  });

  it("keeps the Action's path unchanged: there a detailed report is an unknown field, whatever the context", async () => {
    const { service, generalize, submit } = createSubject();

    for (const context of [{}, { detailedReports: true }]) {
      await expect(service.submit({ ...candidate, detailed_report: report }, "custom-gpt", context)).resolves.toEqual({
        status: "privacy_rejected",
        retryable: false,
        reason_code: "unsafe_candidate",
      });
    }
    expect(generalize).not.toHaveBeenCalled();
    expect(submit).not.toHaveBeenCalled();
    await expect(service.submit(candidate, "custom-gpt", { detailedReports: true })).resolves.toMatchObject({ status: "submitted" });
    expect(submit.mock.calls.map(([input]) => input)).toEqual([{
      candidate,
      fingerprint: expect.stringMatching(/^[a-f0-9]{64}$/u),
      source: "custom-gpt",
    }]);
  });

  it("drops an empty detailed report key before the local generalizer's strict parse", async () => {
    const submit = vi.fn(async (_input: unknown) => ({
      kind: "created" as const,
      issueNumber: 42,
      occurrenceCount: 1,
      possibleRegression: false,
    }));
    const service = new LessonSubmissionService({
      limiter: { consume: () => ({ allowed: true }), lastBlockingReason: () => "hourly_limit" },
      anonymizer: createLocalLessonGeneralizer(),
      queue: { submit },
    });

    await expect(service.submit({ ...connectorCandidate, detailed_report: undefined }, "connector"))
      .resolves.toMatchObject({ status: "submitted" });
    await expect(service.submit(withReport, "connector", { detailedReports: true }))
      .resolves.toMatchObject({ status: "submitted" });
    expect(submit.mock.calls.map(([input]) => input as { detailedReport?: unknown })
      .map(({ detailedReport }) => detailedReport)).toEqual([undefined, report]);
    expect((submit.mock.calls[1]![0] as { candidate: object }).candidate).not.toHaveProperty("detailed_report");
  });
});

describe("connector lesson existing-rule inventory and short diagnostics", () => {
  it("accepts real HRP and Universal elements and every declared execution status", async () => {
    const { service, generalize, submit } = createSubject();
    const existing_rules = { rules: [
      { name: "StudyMethodReliabilityGate", status: "not_loaded", reason: "The protocol was not loaded for this step." },
      { name: "SymmetricCOI", status: "loaded_not_applied", reason: "The review treated the two sources differently." },
      { name: "claim_scope_predicate_alignment_gate", status: "applied_but_insufficient", reason: "The declared comparison still allowed different endpoints." },
      { name: "CausalInferenceDiscipline", status: "not_triggered", reason: "The causal claim was not declared at the check." },
      { name: "StudyDesignCapabilityMatrix", status: "unknown", reason: "The trace is unavailable; the cause remains uncertain." },
    ] };
    await expect(service.submit({ ...connectorCandidate, existing_rules }, "connector", { detailedReports: false }))
      .resolves.toMatchObject({ status: "submitted" });
    // Diagnostic declarations cannot be rewritten by the legacy anonymizer, or enter the duplicate key.
    expect(generalize).toHaveBeenCalledExactlyOnceWith(candidate);
    expect(submit.mock.calls[0]![0]).toMatchObject({ diagnostics: { ...lessonDiagnostics, existing_rules } });
  });

  it.each(["InventedRuleThatDoesNotExist", "symmetriccoi", "SymmetricCOI ", "VersionDiscipline.NoChangeForChangeSake"])(
    "refuses the non-element name %s explicitly before generalization or storage", async (name) => {
      const { service, generalize, submit } = createSubject();
      await expect(service.submit({ ...connectorCandidate, existing_rules: {
        rules: [{ name, status: "unknown", reason: "The trace is unavailable." }],
      } }, "connector")).resolves.toEqual({
        status: "existing_rules_refused", retryable: false, reason_code: "unknown_protocol_element",
      });
      expect(generalize).not.toHaveBeenCalled();
      expect(submit).not.toHaveBeenCalled();
    },
  );

  it("accepts none with a missing-rule explanation without asserting that the diagnosis is correct", async () => {
    const { service, submit } = createSubject();
    const existing_rules = { none: "No existing rule covers checking this invented menu label against its intended text." };
    await expect(service.submit({ ...connectorCandidate, existing_rules }, "connector"))
      .resolves.toMatchObject({ status: "submitted" });
    expect(submit.mock.calls[0]![0]).toMatchObject({ diagnostics: { existing_rules } });
  });

  it.each([undefined, { none: "" }, { rules: [] }, { rules: [{ name: "SymmetricCOI", status: "unknown" }] }])(
    "refuses an absent or incomplete inventory %j with a form status", async (existing_rules) => {
      const { service, generalize, submit, consume } = createSubject();
      await expect(service.submit({ ...connectorCandidate, existing_rules }, "connector")).resolves.toEqual({
        status: "existing_rules_refused", retryable: false, reason_code: "invalid_existing_rules",
      });
      expect(consume).toHaveBeenCalledOnce();
      expect(generalize).not.toHaveBeenCalled();
      expect(submit).not.toHaveBeenCalled();
    },
  );

  const unsafe = "Contact person@example.com for the details of this failure.";
  it.each([
    { existing_rules: { none: unsafe } },
    { existing_rules: { rules: [{ name: "SymmetricCOI", status: "unknown", reason: unsafe }] } },
    { observed_behavior: unsafe },
    { part_to_change: { kind: "tool", name: unsafe } },
    { observed_behavior: `${"An invented step failed. ".repeat(40)}${unsafe}` },
  ])("screens every new diagnostic text with the existing privacy screen: %j", async (change) => {
    const { service, generalize, submit } = createSubject();
    await expect(service.submit({ ...connectorCandidate, ...change }, "connector"))
      .resolves.toEqual({ status: "privacy_rejected", retryable: false, reason_code: "unsafe_candidate" });
    expect(generalize).not.toHaveBeenCalled();
    expect(submit).not.toHaveBeenCalled();
  });
});
