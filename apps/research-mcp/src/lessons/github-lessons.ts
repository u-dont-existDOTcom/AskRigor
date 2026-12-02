import { createHash } from "node:crypto";

import { checkReportSchema, checkReportSection, type CheckReport } from "../check-report.js";
import {
  PUBLIC_ASKRIGOR_REPOSITORY,
  connectorLessonDiagnosticsSchema,
  detailedLessonReportSchema,
  relatedIssueSchema,
  type DetailedLessonReport,
  type ConnectorLessonDiagnostics,
  type GeneralizedLesson,
  type LessonCandidate,
} from "./contracts.js";
import {
  GITHUB_API_ROOT,
  GitHubApiError,
  GitHubWriteConflictError,
  LESSON_REPOSITORY_FULL_NAME,
  githubRequestJsonResponse,
  isRecord,
  type GitHubJsonResponse,
  type GitHubTokenProvider,
} from "./github-app.js";

/** The AskRigor surface a lesson came through: the Custom GPT's Action or the MCP connector. */
export type LessonSource = "custom-gpt" | "connector";

export interface GitHubLessonSubmission {
  candidate: GeneralizedLesson;
  fingerprint: string;
  /** Labels a new issue; a repeat leaves the existing issue's labels alone. */
  source?: LessonSource;
  /**
   * The number of a public AskRigor issue a connector submission named. A new
   * issue's body and a repeat's occurrence comment show it as a reference; it
   * is in neither the fingerprint nor the hidden metadata.
   */
  relatedIssue?: number;
  /**
   * A connector lesson's detailed report, from an account that turned detailed lesson reports on (owner question
   * 154). A new issue's body and a repeat's occurrence comment render it from its validated fields; it is in neither
   * the fingerprint nor the hidden metadata.
   */
  detailedReport?: DetailedLessonReport;
  /** Screened connector diagnostics, preserved exactly outside the legacy anonymizer and duplicate key. */
  diagnostics?: ConnectorLessonDiagnostics;
  checkReport?: CheckReport;
  correctionRule?: { name: string; missing?: string };
  /** Derived by the service from privacy-screened approved fields, before generalizing the lesson. */
  reportKey?: string;
}

export interface GitHubLessonQueueResult {
  kind: "created" | "existing";
  issueNumber: number;
  occurrenceCount: number;
  possibleRegression: boolean;
}

export interface GitHubLessonQueueOptions {
  tokenProvider: GitHubTokenProvider;
  fetch: typeof fetch;
  now?: () => Date;
}

interface PrivateMetadata {
  fingerprint: string;
  occurrence_count: number;
  first_seen: string;
  last_seen: string;
  incident_occurrences?: IncidentOccurrenceMetadata[];
}

interface OccurrenceMetadata {
  fingerprint: string;
  occurrence_count: number;
  observed_at: string;
  incident_occurrence?: IncidentOccurrenceMetadata;
}

interface IncidentOccurrenceMetadata {
  incident_id: string;
  incident_sha256: string;
  preservation_status: string;
  observed_at: string;
}

interface ListedIssue {
  number: number;
  body: string;
  state: "open" | "closed";
  labels: string[];
  createdAtMilliseconds: number;
  metadata: PrivateMetadata;
}

const ISSUES_PATH = `/repos/${LESSON_REPOSITORY_FULL_NAME}/issues`;
const TERMINAL_LABELS = new Set(["incorporated", "rejected", "duplicate", "insufficient-evidence"]);
const METADATA_PREFIX = "<!-- askrigor-lesson-metadata:";
const METADATA_PATTERN = /\n<!-- askrigor-lesson-metadata:([A-Za-z0-9_-]+) -->$/u;
const FINGERPRINT_PATTERN = /^[a-f0-9]{64}$/u;
const GENERATED_COUNT_START = "<!-- askrigor-generated-occurrence-count:start -->";
const GENERATED_COUNT_END = "<!-- askrigor-generated-occurrence-count:end -->";
const GENERATED_LAST_SEEN_START = "<!-- askrigor-generated-last-seen:start -->";
const GENERATED_LAST_SEEN_END = "<!-- askrigor-generated-last-seen:end -->";
const OCCURRENCE_PREFIX = "<!-- askrigor-lesson-occurrence:";
const OCCURRENCE_PATTERN = /\n<!-- askrigor-lesson-occurrence:([A-Za-z0-9_-]+) -->$/u;
const MAX_WRITE_ATTEMPTS = 3;
const MAX_ISSUE_TITLE_CHARACTERS = 256;

const REPORT_READBACK_PREFIX = "<!-- askrigor-report-readback:";
const MAX_REMEMBERED_REPORTS = 256;
type StoredBodyId = keyof { number: number; id: number };
interface ReportAttempt {
  bodyDigest: string;
  issueNumber?: number;
}

/** A write may have happened, but GitHub did not verify the approved report. */
class GitHubReportUnverifiedError extends GitHubApiError {
  constructor(retryable: boolean) {
    super("github_service_unavailable", retryable);
    this.name = "GitHubReportUnverifiedError";
  }
}

function unverifiedReport(error: unknown): GitHubReportUnverifiedError {
  return new GitHubReportUnverifiedError(error instanceof GitHubApiError && error.retryable);
}

function reportDigest(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

type ApprovedReportFields = Pick<GitHubLessonSubmission,
  "relatedIssue" | "detailedReport" | "checkReport" | "correctionRule" | "diagnostics">;

export function approvedReportKey(candidate: LessonCandidate, input: ApprovedReportFields): string | undefined {
  if (input.detailedReport === undefined && input.checkReport === undefined && input.correctionRule === undefined) {
    return undefined;
  }
  const { consent_scope: _consent, ...approved } = candidate;
  return reportDigest(JSON.stringify(["askrigor-approved-lesson-report-v1", approved, input.relatedIssue,
    input.detailedReport, input.checkReport, input.correctionRule, input.diagnostics]));
}

// A marker at the start is still visible to readback if GitHub kept only the beginning of the body.
function sealReportBody(body: string, key: string): string {
  return REPORT_READBACK_PREFIX + key + ":" + reportDigest(body) + " -->\n" + body;
}

function hasReportKey(body: string, key: string | undefined): boolean {
  return key !== undefined && body.startsWith(REPORT_READBACK_PREFIX + key + ":");
}

function verifiesReportBody(body: string, key: string, input: ApprovedReportFields): boolean {
  const markerEnd = body.indexOf("\n");
  if (markerEnd === -1 || body !== sealReportBody(body.slice(markerEnd + 1), key)) return false;

  const { relatedIssue, detailedReport, checkReport, correctionRule, diagnostics } = input;
  const sections = [
    ...(diagnostics === undefined ? [] : [existingRulesSection(diagnostics),
      section("Observed behavior", escapeMarkdown(diagnostics.observed_behavior)), partToChangeSection(diagnostics)]),
    ...(checkReport === undefined ? [] : [checkReportSection(checkReport)]),
    ...(correctionRule === undefined ? [] : [correctionRuleSection(correctionRule)]),
    ...(detailedReport === undefined ? [] : [detailedReportSection(detailedReport)]),
  ];
  const content = "\n" + body.slice(markerEnd + 1);
  return sections.every((part) => content.includes("\n" + part + "\n")) &&
    (relatedIssue === undefined || content.includes(relatedIssueReference(relatedIssue)));
}

/** Converts a private issue number into the only identifier exposed publicly. */
export function publicCandidateId(issueNumber: number): string {
  if (!Number.isSafeInteger(issueNumber) || issueNumber < 1) {
    throw new GitHubApiError("github_service_unavailable", false);
  }
  return `ARL-${String(issueNumber).padStart(4, "0")}`;
}

/** A single-writer private issue queue with list-before-write idempotency. */
export class GitHubLessonQueue {
  private readonly now: () => Date;
  private writer: Promise<void> = Promise.resolve();
  // Only a body digest and, when known, the parent issue number. This lets a retry find its comment even when a
  // fresh generalization groups the lesson elsewhere. After a restart, the stored marker is the durable proof.
  private readonly reportAttempts = new Map<string, ReportAttempt>();

  constructor(private readonly options: GitHubLessonQueueOptions) {
    this.now = options.now ?? (() => new Date());
  }

  submit(input: GitHubLessonSubmission): Promise<GitHubLessonQueueResult> {
    const result = this.writer.then(() => this.submitSerialized(input));
    this.writer = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  private async submitSerialized(input: GitHubLessonSubmission): Promise<GitHubLessonQueueResult> {
    if (
      !FINGERPRINT_PATTERN.test(input.fingerprint) ||
      (input.reportKey !== undefined && !FINGERPRINT_PATTERN.test(input.reportKey)) ||
      (input.relatedIssue !== undefined && !relatedIssueSchema.safeParse(input.relatedIssue).success) ||
      (input.detailedReport !== undefined && !detailedLessonReportSchema.safeParse(input.detailedReport).success) ||
      (input.diagnostics !== undefined && !connectorLessonDiagnosticsSchema.safeParse(input.diagnostics).success) ||
      (input.checkReport !== undefined && !checkReportSchema.safeParse(input.checkReport).success)
    ) {
      throw new GitHubApiError("github_service_unavailable", false);
    }
    const observedAt = this.safeTimestamp();
    const reportKey = input.reportKey ?? approvedReportKey(input.candidate, input);
    for (let attempt = 1; attempt <= MAX_WRITE_ATTEMPTS; attempt += 1) {
      try {
        return await this.submitAttempt(input, observedAt, reportKey);
      } catch (error) {
        if (!(error instanceof GitHubWriteConflictError) || attempt === MAX_WRITE_ATTEMPTS) throw error;
      }
    }
    throw new GitHubApiError("github_service_unavailable", true);
  }

  private async submitAttempt(
    input: GitHubLessonSubmission,
    observedAt: string,
    reportKey: string | undefined,
  ): Promise<GitHubLessonQueueResult> {
    const prior = reportKey === undefined ? undefined : this.reportAttempts.get(reportKey);
    let issues: ListedIssue[];
    let previousWritePossible = prior !== undefined;
    try {
      issues = await this.listAllIssues(input.fingerprint, reportKey, prior?.issueNumber);
      if (reportKey !== undefined) {
        for (const issue of issues) {
          if (!hasReportKey(issue.body, reportKey) && issue.number !== prior?.issueNumber) continue;
          previousWritePossible = true;
          const stored = await this.storedOccurrenceState(issue, input, reportKey);
          if (await this.verifyPriorReport(issue, reportKey, stored.reportCommentId, input)) {
            return this.existingIssue(issue, stored.highestCount);
          }
        }
        // A possibly accepted write with no matching readback can only be verified, never written a second time.
        if (prior !== undefined) throw new GitHubReportUnverifiedError(true);
      }
    } catch (error) {
      if (previousWritePossible) throw unverifiedReport(error);
      throw error;
    }

    const matching = issues.filter(({ metadata }) => metadata.fingerprint === input.fingerprint);
    const active = newestIssue(matching.filter((issue) => isActive(issue)));
    if (reportKey !== undefined) {
      for (const issue of matching) {
        if (issue === active) continue;
        const stored = await this.storedOccurrenceState(issue, input, reportKey);
        if (await this.verifyPriorReport(issue, reportKey, stored.reportCommentId, input)) {
          return this.existingIssue(issue, stored.highestCount);
        }
        if (stored.incidentAlreadyRecorded) throw new GitHubReportUnverifiedError(false);
      }
    }
    if (active) return await this.updateActiveIssue(active, input, observedAt, reportKey);

    const terminal = newestIssue(matching);
    return await this.createIssue(input, observedAt, terminal, reportKey);
  }

  private async listAllIssues(fingerprint: string, reportKey: string | undefined,
    priorIssueNumber?: number): Promise<ListedIssue[]> {
    const matching: ListedIssue[] = [];
    for (let page = 1; ; page += 1) {
      const response = await this.request(
        `${ISSUES_PATH}?state=all&per_page=100&page=${page}`,
        { method: "GET" },
      );
      if (!Array.isArray(response)) throw new GitHubApiError("github_service_unavailable", true);
      for (const value of response) {
        if (!isRecord(value) || "pull_request" in value || typeof value.body !== "string") continue;
        const metadata = parseMetadata(value.body);
        const matchingReport = hasReportKey(value.body, reportKey) || value.number === priorIssueNumber &&
          priorIssueNumber !== undefined;
        if (!metadata) {
          if (matchingReport) throw new GitHubReportUnverifiedError(false);
          continue;
        }
        if (!matchingReport && metadata.fingerprint !== fingerprint) continue;
        const issue = parseMatchingIssue(value, metadata);
        if (!issue) {
          if (matchingReport) throw new GitHubReportUnverifiedError(false);
          throw new GitHubApiError("github_service_unavailable", false);
        }
        matching.push(issue);
      }
      if (response.length < 100) break;
    }
    return matching;
  }

  private async updateActiveIssue(
    listedIssue: ListedIssue,
    input: GitHubLessonSubmission,
    observedAt: string,
    reportKey: string | undefined,
  ): Promise<GitHubLessonQueueResult> {
    const response = await this.request(`${ISSUES_PATH}/${listedIssue.number}`, { method: "GET" });
    if (!isRecord(response) || typeof response.body !== "string") {
      throw new GitHubApiError("github_service_unavailable", true);
    }
    const currentMetadata = parseMetadata(response.body);
    if (!currentMetadata || currentMetadata.fingerprint !== input.fingerprint) {
      if (hasReportKey(listedIssue.body, reportKey) || hasReportKey(response.body, reportKey)) {
        throw new GitHubReportUnverifiedError(false);
      }
      throw new GitHubApiError("github_service_unavailable", false);
    }
    const issue = parseMatchingIssue(response, currentMetadata);
    if (!issue) throw new GitHubApiError("github_service_unavailable", false);
    if (!isActive(issue)) throw new GitHubWriteConflictError();

    const stored = await this.storedOccurrenceState(issue, input, reportKey);
    const reportIssue = hasReportKey(listedIssue.body, reportKey) ? listedIssue : issue;
    if (await this.verifyPriorReport(reportIssue, reportKey, stored.reportCommentId, input)) {
      return this.existingIssue(issue, stored.highestCount);
    }
    if (stored.incidentAlreadyRecorded) {
      if (reportKey !== undefined) throw new GitHubReportUnverifiedError(false);
      return this.existingIssue(issue, stored.highestCount);
    }

    const occurrenceCount = stored.highestCount + 1;
    if (!isPositiveInteger(occurrenceCount)) {
      throw new GitHubApiError("github_service_unavailable", false);
    }
    const metadata: OccurrenceMetadata = {
      fingerprint: issue.metadata.fingerprint,
      occurrence_count: occurrenceCount,
      observed_at: observedAt,
      ...(input.candidate.incident_provenance === undefined
        ? {}
        : { incident_occurrence: incidentOccurrence(input.candidate, observedAt) }),
    };
    await this.writeBody(`${ISSUES_PATH}/${issue.number}/comments`,
      { body: buildOccurrenceComment(metadata, input) }, "id", reportKey, issue.number);
    return this.existingIssue(issue, occurrenceCount);
  }

  private existingIssue(issue: ListedIssue, occurrenceCount: number): GitHubLessonQueueResult {
    return {
      kind: "existing",
      issueNumber: issue.number,
      occurrenceCount,
      possibleRegression: issue.labels.includes("possible-regression"),
    };
  }

  private async storedOccurrenceState(
    issue: ListedIssue,
    input: GitHubLessonSubmission,
    reportKey: string | undefined,
  ): Promise<{ highestCount: number; incidentAlreadyRecorded: boolean; reportCommentId?: number }> {
    let highestCount = issue.metadata.occurrence_count;
    let incidentAlreadyRecorded = false;
    let reportCommentId: number | undefined;

    for (const occurrence of issue.metadata.incident_occurrences ?? []) {
      const comparison = compareIncidentOccurrence(occurrence, input.candidate);
      if (comparison === "conflict") {
        throw new GitHubApiError("github_service_unavailable", false);
      }
      if (comparison === "same") incidentAlreadyRecorded = true;
    }

    for (let page = 1; ; page += 1) {
      const response = await this.request(
        `${ISSUES_PATH}/${issue.number}/comments?per_page=100&page=${page}`,
        { method: "GET" },
      );
      if (!Array.isArray(response)) throw new GitHubApiError("github_service_unavailable", true);
      for (const value of response) {
        if (!isRecord(value) || typeof value.body !== "string") {
          throw new GitHubApiError("github_service_unavailable", true);
        }
        if (hasReportKey(value.body, reportKey)) {
          if (!isPositiveInteger(value.id)) throw new GitHubReportUnverifiedError(false);
          reportCommentId = value.id;
        }
        const metadata = parseOccurrenceMetadata(value.body);
        if (metadata?.fingerprint !== issue.metadata.fingerprint) continue;
        highestCount = Math.max(highestCount, metadata.occurrence_count);
        if (metadata.incident_occurrence !== undefined) {
          const comparison = compareIncidentOccurrence(metadata.incident_occurrence, input.candidate);
          if (comparison === "conflict") {
            throw new GitHubApiError("github_service_unavailable", false);
          }
          if (comparison === "same") incidentAlreadyRecorded = true;
        }
      }
      if (response.length < 100) break;
    }
    return { highestCount, incidentAlreadyRecorded, ...(reportCommentId === undefined ? {} : { reportCommentId }) };
  }

  private async createIssue(
    input: GitHubLessonSubmission,
    observedAt: string,
    terminal: ListedIssue | undefined,
    reportKey: string | undefined,
  ): Promise<GitHubLessonQueueResult> {
    const possibleRegression = terminal?.labels.includes("incorporated") ?? false;
    const labels = [
      "lesson-candidate",
      possibleRegression ? "possible-regression" : "needs-review",
      `source-${input.source ?? "custom-gpt"}`,
      `category:${input.candidate.category}`,
    ];
    const issueNumber = await this.writeBody(ISSUES_PATH, {
      title: issueTitle(input.candidate),
      body: buildIssueBody(
        input.candidate,
        {
          fingerprint: input.fingerprint,
          occurrence_count: 1,
          first_seen: observedAt,
          last_seen: observedAt,
          ...(input.candidate.incident_provenance === undefined
            ? {}
            : { incident_occurrences: [incidentOccurrence(input.candidate, observedAt)] }),
        },
        terminal?.number,
        input.relatedIssue,
        input.detailedReport,
        input.checkReport,
        input.correctionRule,
        input.diagnostics,
      ),
      labels,
    }, "number", reportKey);
    return {
      kind: "created",
      issueNumber,
      occurrenceCount: 1,
      possibleRegression,
    };
  }

  private async verifyPriorReport(
    issue: ListedIssue,
    key: string | undefined,
    commentId: number | undefined,
    input: ApprovedReportFields,
  ): Promise<boolean> {
    if (key === undefined) return false;
    if (hasReportKey(issue.body, key)) {
      await this.verifyReportReadback("number", issue.number, key, undefined, input);
      return true;
    }
    if (commentId === undefined) return false;
    await this.verifyReportReadback("id", commentId, key, issue.number, input);
    return true;
  }

  private async writeBody(
    path: string,
    payload: { body: string; title?: string; labels?: string[] },
    idField: StoredBodyId,
    key: string | undefined,
    issueNumber?: number,
  ): Promise<number> {
    const body = key === undefined ? payload.body : sealReportBody(payload.body, key);
    let created: unknown;
    try {
      created = await this.request(path, { method: "POST", body: JSON.stringify({ ...payload, body }) });
    } catch (error) {
      if (key === undefined || error instanceof GitHubWriteConflictError ||
          (error instanceof GitHubApiError &&
            (error.code === "github_auth_unavailable" || error.code === "github_scope_invalid"))) throw error;
      this.rememberReportAttempt(key, body, issueNumber);
      throw unverifiedReport(error);
    }
    const id = isRecord(created) ? created[idField] : undefined;
    if (key !== undefined) {
      this.rememberReportAttempt(key, body, idField === "number" && isPositiveInteger(id) ? id : issueNumber);
      if (!isPositiveInteger(id)) throw new GitHubReportUnverifiedError(true);
      await this.verifyReportReadback(idField, id, key, issueNumber);
    }
    if (!isPositiveInteger(id)) throw new GitHubApiError("github_service_unavailable", true);
    return id;
  }

  private rememberReportAttempt(key: string, body: string, issueNumber: number | undefined): void {
    this.reportAttempts.delete(key);
    this.reportAttempts.set(key, { bodyDigest: reportDigest(body), ...(issueNumber === undefined ? {} : { issueNumber }) });
    if (this.reportAttempts.size > MAX_REMEMBERED_REPORTS) {
      const first = this.reportAttempts.keys().next().value;
      if (first !== undefined) this.reportAttempts.delete(first);
    }
  }

  private async verifyReportReadback(
    idField: StoredBodyId,
    id: number,
    key: string,
    issueNumber?: number,
    input?: ApprovedReportFields,
  ): Promise<void> {
    try {
      const path = ISSUES_PATH + (idField === "id" ? "/comments/" : "/") + id;
      const value = await this.request(path, { method: "GET", cache: "no-store" });
      const issueUrl = GITHUB_API_ROOT + ISSUES_PATH + "/" + issueNumber;
      if (!isRecord(value) || value[idField] !== id || typeof value.body !== "string" ||
        (idField === "id" && (typeof value.issue_url !== "string" || value.issue_url.toLowerCase() !== issueUrl.toLowerCase()))) {
        throw new GitHubReportUnverifiedError(false);
      }
      const expectedDigest = this.reportAttempts.get(key)?.bodyDigest;
      const matches = expectedDigest !== undefined ? reportDigest(value.body) === expectedDigest :
        input !== undefined && verifiesReportBody(value.body, key, input);
      if (!matches) throw new GitHubReportUnverifiedError(false);
    } catch (error) {
      throw unverifiedReport(error);
    }
  }

  private async request(path: string, init: RequestInit): Promise<unknown> {
    return (await this.requestResponse(path, init)).value;
  }

  private async requestResponse(path: string, init: RequestInit): Promise<GitHubJsonResponse> {
    let token: string;
    try {
      token = await this.options.tokenProvider.getToken();
    } catch (error) {
      if (error instanceof GitHubApiError) throw error;
      throw new GitHubApiError("github_auth_unavailable", false);
    }
    const headers = new Headers(init.headers);
    headers.set("authorization", `Bearer ${token}`);
    return await githubRequestJsonResponse(this.options.fetch, `${GITHUB_API_ROOT}${path}`, {
      ...init,
      headers,
    });
  }

  private safeTimestamp(): string {
    let value: Date;
    try {
      value = this.now();
    } catch {
      throw new GitHubApiError("github_service_unavailable", false);
    }
    if (!(value instanceof Date) || !Number.isFinite(value.getTime())) {
      throw new GitHubApiError("github_service_unavailable", false);
    }
    return value.toISOString();
  }
}

function buildIssueBody(
  candidate: GeneralizedLesson,
  metadata: PrivateMetadata,
  priorIssueNumber: number | undefined,
  relatedIssue: number | undefined,
  detailedReport: DetailedLessonReport | undefined,
  checkReport?: CheckReport,
  correctionRule?: GitHubLessonSubmission["correctionRule"],
  diagnostics?: ConnectorLessonDiagnostics,
): string {
  const versionContext = [
    `AskRigor: ${candidate.askrigor_version ? escapeMarkdown(candidate.askrigor_version) : "Not supplied"}`,
    ...(candidate.protocol_identities?.length
      ? [
          "Protocols:",
          ...candidate.protocol_identities.map((identity) =>
            `- ${escapeMarkdown(identity.name)} ${escapeMarkdown(identity.version)}` +
            (identity.sha256 ? ` \\(sha256: ${identity.sha256}\\)` : "")
          ),
        ]
      : ["Protocols: Not supplied"]),
  ].join("\n");
  const sections = [
    ...(diagnostics === undefined ? [] : [existingRulesSection(diagnostics)]),
    section("General lesson", escapeMarkdown(candidate.general_lesson)),
    ...(diagnostics === undefined ? [] : [section("Observed behavior", escapeMarkdown(diagnostics.observed_behavior))]),
    section("Expected behavior", escapeMarkdown(candidate.expected_behavior)),
    ...(diagnostics === undefined ? [] : [partToChangeSection(diagnostics)]),
    section("Failure reason", escapeMarkdown(candidate.failure_reason)),
    section("Synthetic regression", escapeMarkdown(candidate.synthetic_regression_example)),
    section("Evidence basis", escapeMarkdown(candidate.evidence_basis)),
    section("Version context", versionContext),
    section("Privacy gate", escapeMarkdown("Passed the server's privacy screen.")),
    ...(priorIssueNumber === undefined
      ? []
      : [section("Prior candidate", escapeMarkdown(publicCandidateId(priorIssueNumber)))]),
    ...(relatedIssue === undefined
      ? []
      : [section("Related AskRigor issue", relatedIssueReference(relatedIssue))]),
    ...(checkReport === undefined ? [] : [checkReportSection(checkReport)]),
    ...(correctionRule === undefined ? [] : [correctionRuleSection(correctionRule)]),
    ...(detailedReport === undefined ? [] : [detailedReportSection(detailedReport)]),
    ...(metadata.incident_occurrences?.length
      ? [section(
          "Opaque incident provenance",
          metadata.incident_occurrences.map(formatIncidentOccurrence).join("\n"),
        )]
      : []),
    section("Anonymous occurrence count", ownedValue(
      GENERATED_COUNT_START,
      String(metadata.occurrence_count),
      GENERATED_COUNT_END,
    )),
    section("First seen", metadata.first_seen),
    section("Last seen", ownedValue(
      GENERATED_LAST_SEEN_START,
      metadata.last_seen,
      GENERATED_LAST_SEEN_END,
    )),
  ];
  return `${sections.join("\n\n")}\n\n${metadataMarker(metadata)}`;
}

function buildOccurrenceComment(
  metadata: OccurrenceMetadata,
  input: GitHubLessonSubmission,
): string {
  const { relatedIssue, detailedReport, checkReport, correctionRule, diagnostics, candidate } = input;
  return [
    ...(diagnostics === undefined ? [] : [existingRulesSection(diagnostics), "",
      section("General lesson", escapeMarkdown(candidate.general_lesson)), "",
      section("Observed behavior", escapeMarkdown(diagnostics.observed_behavior)), "",
      section("Expected behavior", escapeMarkdown(candidate.expected_behavior)), "",
      partToChangeSection(diagnostics), "",
      section("Failure reason", escapeMarkdown(candidate.failure_reason)), "",
      section("Synthetic regression", escapeMarkdown(candidate.synthetic_regression_example)), ""]),
    "## Anonymous lesson occurrence",
    "",
    `Occurrence count: ${metadata.occurrence_count}`,
    `Observed at: ${metadata.observed_at}`,
    ...(relatedIssue === undefined
      ? []
      : [`Related AskRigor issue: ${relatedIssueReference(relatedIssue)}`]),
    ...(metadata.incident_occurrence === undefined
      ? []
      : ["", "Opaque incident provenance:", formatIncidentOccurrence(metadata.incident_occurrence)]),
    ...(checkReport === undefined ? [] : ["", checkReportSection(checkReport)]),
    ...(correctionRule === undefined ? [] : ["", correctionRuleSection(correctionRule)]),
    ...(detailedReport === undefined ? [] : ["", detailedReportSection(detailedReport)]),
    "",
    occurrenceMetadataMarker(metadata),
  ].join("\n");
}

function existingRulesSection({ existing_rules: inventory }: ConnectorLessonDiagnostics): string {
  return section("Existing rules", "rules" in inventory
    ? inventory.rules.map(({ name, status, reason }) =>
      `- ${escapeMarkdown(name)}: ${escapeMarkdown(status)} — ${escapeMarkdown(reason)}`).join("\n")
    : `none: ${escapeMarkdown(inventory.none)}`);
}

function partToChangeSection({ part_to_change: part }: ConnectorLessonDiagnostics): string {
  return section("Part to change", `${escapeMarkdown(part.kind)}: ${escapeMarkdown(part.name)}`);
}

// Owner question 154: rendered from the validated fields only, each text escaped as the lesson's are. The privacy
// screen admits no line break in any of them, so none can start a heading, a list item or a marker of its own.
function detailedReportSection(report: DetailedLessonReport): string {
  const numbered = (values: readonly string[]) => values.map((value, index) => `${index + 1}. ${value}`).join("\n");
  return section("Detailed report", [
    subsection("Steps", numbered(report.steps.map(escapeMarkdown))),
    subsection("What happened", escapeMarkdown(report.observed)),
    subsection("What was expected", escapeMarkdown(report.expected)),
    subsection("Causes", report.causes.map(({ cause, confidence }) =>
      `- ${escapeMarkdown(cause)} \\(confidence: ${escapeMarkdown(confidence)}\\)`).join("\n")),
    subsection("Parts to change", report.parts_to_change.map((part) => `- ${escapeMarkdown(part)}`).join("\n")),
    subsection("Proposed change", escapeMarkdown(report.proposed_change)),
    subsection("Invented test cases", report.test_cases.length === 0
      ? "None supplied"
      : numbered(report.test_cases.map((testCase) =>
          `${testCase.negative_control ? "Negative control: " : ""}${escapeMarkdown(testCase.case)}`))),
    subsection("What stays uncertain", escapeMarkdown(report.uncertain)),
  ].join("\n\n"));
}

// Built only from the server's repository name and an integer the queue has
// validated, so it holds no submitted text; GitHub links it to the public issue.
function relatedIssueReference(issueNumber: number): string {
  return `${PUBLIC_ASKRIGOR_REPOSITORY}#${issueNumber}`;
}

function issueTitle(candidate: GeneralizedLesson): string {
  const prefix = `[${candidate.category}] `;
  const codePoints = [...candidate.general_lesson];
  const available = MAX_ISSUE_TITLE_CHARACTERS - [...prefix].length;
  if (codePoints.length <= available) return `${prefix}${candidate.general_lesson}`;
  return `${prefix}${codePoints.slice(0, available - 1).join("")}…`;
}

function ownedValue(startMarker: string, value: string, endMarker: string): string {
  return `${startMarker}\n${value}\n${endMarker}`;
}

function parseMatchingIssue(value: Record<string, unknown>, metadata: PrivateMetadata): ListedIssue | undefined {
  if (!isPositiveInteger(value.number) || typeof value.body !== "string") return undefined;
  if (value.state !== "open" && value.state !== "closed") return undefined;
  if (!Array.isArray(value.labels)) return undefined;
  const labels: string[] = [];
  for (const label of value.labels) {
    if (typeof label === "string") labels.push(label);
    else if (isRecord(label) && typeof label.name === "string") labels.push(label.name);
    else return undefined;
  }
  if (!isParseableTimestamp(value.created_at)) return undefined;
  const createdAtMilliseconds = Date.parse(value.created_at);
  return {
    number: value.number,
    body: value.body,
    state: value.state,
    labels,
    createdAtMilliseconds,
    metadata,
  };
}

function parseMetadata(body: string): PrivateMetadata | undefined {
  const match = METADATA_PATTERN.exec(body);
  if (!match) return undefined;
  try {
    const decoded = Buffer.from(match[1]!, "base64url").toString("utf8");
    const value: unknown = JSON.parse(decoded);
    if (!isRecord(value) || !metadataKeysAreValid(value, [
      "fingerprint",
      "occurrence_count",
      "first_seen",
      "last_seen",
      "incident_occurrences",
    ])) {
      return undefined;
    }
    if (!FINGERPRINT_PATTERN.test(String(value.fingerprint)) ||
      !isPositiveInteger(value.occurrence_count) ||
      !isCanonicalTimestamp(value.first_seen) ||
      !isCanonicalTimestamp(value.last_seen)) {
      return undefined;
    }
    const metadata: PrivateMetadata = {
      fingerprint: value.fingerprint as string,
      occurrence_count: value.occurrence_count,
      first_seen: value.first_seen,
      last_seen: value.last_seen,
      ...(parseIncidentOccurrences(value.incident_occurrences, value.last_seen) === undefined
        ? {}
        : { incident_occurrences: parseIncidentOccurrences(value.incident_occurrences, value.last_seen) }),
    };
    return metadataMarker(metadata) === `${METADATA_PREFIX}${match[1]} -->` ? metadata : undefined;
  } catch {
    return undefined;
  }
}

function metadataMarker(metadata: PrivateMetadata): string {
  return `${METADATA_PREFIX}${Buffer.from(JSON.stringify(metadata), "utf8").toString("base64url")} -->`;
}

function parseOccurrenceMetadata(body: string): OccurrenceMetadata | undefined {
  const prefixCount = body.split(OCCURRENCE_PREFIX).length - 1;
  if (prefixCount === 0) return undefined;
  if (prefixCount !== 1) throw new GitHubApiError("github_service_unavailable", false);
  const match = OCCURRENCE_PATTERN.exec(body);
  if (!match) throw new GitHubApiError("github_service_unavailable", false);
  try {
    const decoded = Buffer.from(match[1]!, "base64url").toString("utf8");
    const value: unknown = JSON.parse(decoded);
    if (!isRecord(value) || !metadataKeysAreValid(value, [
      "fingerprint",
      "occurrence_count",
      "observed_at",
      "incident_occurrence",
    ])) {
      throw new GitHubApiError("github_service_unavailable", false);
    }
    if (!FINGERPRINT_PATTERN.test(String(value.fingerprint)) ||
      !isPositiveInteger(value.occurrence_count) ||
      !isCanonicalTimestamp(value.observed_at)) {
      throw new GitHubApiError("github_service_unavailable", false);
    }
    const metadata: OccurrenceMetadata = {
      fingerprint: value.fingerprint as string,
      occurrence_count: value.occurrence_count,
      observed_at: value.observed_at,
      ...(parseIncidentOccurrence(value.incident_occurrence, value.observed_at) === undefined
        ? {}
        : { incident_occurrence: parseIncidentOccurrence(value.incident_occurrence, value.observed_at) }),
    };
    if (occurrenceMetadataMarker(metadata) !== `${OCCURRENCE_PREFIX}${match[1]} -->`) {
      throw new GitHubApiError("github_service_unavailable", false);
    }
    return metadata;
  } catch (error) {
    if (error instanceof GitHubApiError) throw error;
    throw new GitHubApiError("github_service_unavailable", false);
  }
}

function occurrenceMetadataMarker(metadata: OccurrenceMetadata): string {
  return `${OCCURRENCE_PREFIX}${Buffer.from(JSON.stringify(metadata), "utf8").toString("base64url")} -->`;
}

function isActive(issue: ListedIssue): boolean {
  return issue.state === "open" && !issue.labels.some((label) => TERMINAL_LABELS.has(label));
}

function newestIssue(issues: ListedIssue[]): ListedIssue | undefined {
  return issues.reduce<ListedIssue | undefined>((newest, issue) => {
    if (!newest) return issue;
    if (issue.createdAtMilliseconds !== newest.createdAtMilliseconds) {
      return issue.createdAtMilliseconds > newest.createdAtMilliseconds ? issue : newest;
    }
    return issue.number > newest.number ? issue : newest;
  }, undefined);
}

function section(heading: string, value: string): string {
  return `## ${heading}\n\n${value}`;
}

function subsection(heading: string, value: string): string {
  return `### ${heading}\n\n${value}`;
}

function escapeMarkdown(value: string): string {
  return value
    .replace(/&/gu, "&amp;")
    .replace(/</gu, "&lt;")
    .replace(/>/gu, "&gt;")
    .replace(/([\\`*_[\]{}()#+\-.!|~])/gu, "\\$1");
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 1;
}

function isCanonicalTimestamp(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const milliseconds = Date.parse(value);
  return Number.isFinite(milliseconds) && new Date(milliseconds).toISOString() === value;
}

function incidentOccurrence(candidate: GeneralizedLesson, observedAt: string): IncidentOccurrenceMetadata {
  const provenance = candidate.incident_provenance!;
  return {
    incident_id: provenance.incident_id,
    incident_sha256: provenance.incident_sha256,
    preservation_status: provenance.preservation_status,
    observed_at: observedAt,
  };
}

function compareIncidentOccurrence(
  metadata: IncidentOccurrenceMetadata,
  candidate: GeneralizedLesson,
): "same" | "conflict" | "different" {
  const provenance = candidate.incident_provenance;
  if (provenance === undefined || metadata.incident_id !== provenance.incident_id) {
    return "different";
  }
  return metadata.incident_sha256 === provenance.incident_sha256 &&
    metadata.preservation_status === provenance.preservation_status
    ? "same"
    : "conflict";
}

function formatIncidentOccurrence(metadata: IncidentOccurrenceMetadata): string {
  return [
    `- Incident: ${escapeMarkdown(metadata.incident_id)}`,
    `digest ${metadata.incident_sha256}`,
    `status ${escapeMarkdown(metadata.preservation_status)}`,
    `observed ${metadata.observed_at}`,
  ].join("; ");
}

function parseIncidentOccurrences(
  value: unknown,
  fallbackObservedAt: unknown,
): IncidentOccurrenceMetadata[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) throw new GitHubApiError("github_service_unavailable", false);
  return value.map((item) => parseIncidentOccurrence(item, fallbackObservedAt) ??
    raiseInvalidIncidentMetadata());
}

function parseIncidentOccurrence(
  value: unknown,
  fallbackObservedAt: unknown,
): IncidentOccurrenceMetadata | undefined {
  if (value === undefined) return undefined;
  if (!isRecord(value) || !metadataKeysAreValid(value, [
    "incident_id",
    "incident_sha256",
    "preservation_status",
    "observed_at",
  ])) {
    throw new GitHubApiError("github_service_unavailable", false);
  }
  const observedAt = value.observed_at ?? fallbackObservedAt;
  if (
    typeof value.incident_id !== "string" ||
    !/^[A-Za-z0-9_-]{16,96}$/u.test(value.incident_id) ||
    typeof value.incident_sha256 !== "string" ||
    !/^[a-f0-9]{64}$/u.test(value.incident_sha256) ||
    ![
      "EXACT_TRANSCRIPT_PRESERVED",
      "PARTIAL_TRANSCRIPT_PRESERVED",
      "LESSON_ONLY_NO_TRANSCRIPT",
      "RAW_INCIDENT_NOT_PRESERVED",
    ].includes(String(value.preservation_status)) ||
    !isCanonicalTimestamp(observedAt)
  ) {
    throw new GitHubApiError("github_service_unavailable", false);
  }
  return {
    incident_id: value.incident_id,
    incident_sha256: value.incident_sha256,
    preservation_status: String(value.preservation_status),
    observed_at: observedAt,
  };
}

function metadataKeysAreValid(value: Record<string, unknown>, allowed: readonly string[]): boolean {
  const allowedSet = new Set(allowed);
  return Object.keys(value).every((key) => allowedSet.has(key));
}

function raiseInvalidIncidentMetadata(): never {
  throw new GitHubApiError("github_service_unavailable", false);
}

function isParseableTimestamp(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

function correctionRuleSection(rule: NonNullable<GitHubLessonSubmission["correctionRule"]>): string {
  return section("Rule that should have prevented the error", escapeMarkdown(rule.name === "no_rule"
    ? `no_rule: ${rule.missing}` : rule.name));
}
