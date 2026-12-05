// In-memory trial with synthetic facts about what was checked. No production consent, authentication, or AI is simulated
// by guessing from submitted text. The caller supplies these facts from a controlled fixture.

type Check = "passed" | "fixed" | "failed" | "unverified";
type Depth = "unread" | "abstract" | "results" | "audited_full_text";
type Coverage = "populationAndOutcome" | "comparator" | "contraryEvidence" | "harmsAndLimits" | "currency";
type ForumStep = "bothDirections" | "threadsAndReplies" | "followUp";

export interface TrialChecking {
  build: string;
  checkVersion: string;
  models: readonly { role: string; model?: string; effort?: string; origin: "verified" | "app_reported" | "unknown" }[];
  /** A name and affected claim identify one applicable check, even when it took several attempts. */
  checks: Readonly<Record<string, Check>>;
  keySources: Readonly<Record<string, readonly { result: string; depth: Depth }[]>>;
  coverage: Readonly<Record<Coverage, boolean>>;
  forums: { applicable: true; work: Readonly<Record<ForumStep, boolean>> } | { applicable: false; reason: string };
}

const depthCredit: Readonly<Record<Depth, number>> = { unread: 0, abstract: 0.25, results: 0.5, audited_full_text: 1 };

export function checkingRecord(input: TrialChecking) {
  const checks = Object.values(input.checks);
  const passed = checks.filter((check) => check === "passed" || check === "fixed").length;
  const fixed = checks.filter((check) => check === "fixed").length;
  const failed = checks.filter((check) => check === "failed").length;
  const depths = Object.values(input.keySources).map((sources) => {
    const best = new Map<string, number>();
    for (const { result, depth } of sources) {
      best.set(result, Math.max(best.get(result) ?? 0, depthCredit[depth]));
    }
    return best.size === 0 ? 0 : [...best.values()].reduce((sum, depth) => sum + depth, 0) / best.size;
  });
  const components = {
    checks: checks.length === 0 ? 0 : 25 * passed / checks.length,
    sourceDepth: depths.length === 0 ? 0 : 35 * depths.reduce((sum, depth) => sum + depth, 0) / depths.length,
    coverage: 5 * Object.values(input.coverage).filter(Boolean).length,
    forums: input.forums.applicable ? 5 * Object.values(input.forums.work).filter(Boolean).length : 0,
  };
  const applicable = input.forums.applicable ? 100 : 85;
  return {
    rubric: "private trial 1",
    score: Math.round(100 * Object.values(components).reduce((sum, value) => sum + value, 0) / applicable),
    components,
    applicablePoints: applicable,
    checks: { applicable: checks.length, passed, fixed, failed, unverified: checks.length - passed - failed },
    coverage: input.coverage,
    forums: input.forums,
    provenance: { build: input.build, checks: input.checkVersion, models: input.models },
  };
}

type Vote = "helpful" | "needs_clarification";
type Moderator = { role: "trusted_reviewer" | "owner" };
type Reader = { role: "reader"; account: string };
type ActionActor = Reader | Moderator;
type ReviewStatus = "visible" | "under_recheck" | "held" | "withdrawn";
type CommentScreen = "passed" | "sensitive" | "unverified";
type Recheck = { targetVersion: string; question: string; requestedBy: string };
type RecheckResult = { summary: string; sourceResults: readonly string[]; screened: CommentScreen };
export type TrialEvidence = { label: "early_signal" | "supported_with_limits" | "conflicting_evidence"; reason: string };

/** One version's private preview. A corrected version starts a new record with its own feedback. */
export class TrialFindingVersion {
  private readonly votes = new Map<string, Vote>();
  private readonly comments = new Map<string, { text: string; screened: CommentScreen; visible: boolean }>();
  private readonly rechecks = new Map<string, Recheck>();
  private readonly recheckResults = new Map<string, { summary: string; sharedSources: number; distinctSources: number }>();
  private readonly moderation: { role: Moderator["role"]; action: ReviewStatus; reason: string; at: string }[] = [];
  private status: ReviewStatus = "visible";

  constructor(
    readonly version: string,
    readonly question: string,
    private readonly evidence: TrialEvidence,
    private readonly checking: ReturnType<typeof checkingRecord>,
    private readonly sourceResults: readonly string[] = [],
  ) {}

  vote(reader: Reader, vote: Vote): boolean {
    if (!this.readable()) return false;
    this.votes.set(reader.account, vote);
    return true;
  }

  stageComment(id: string, text: string, screened: CommentScreen): boolean {
    if (!this.readable() || this.comments.has(id)) return false;
    this.comments.set(id, { text, screened, visible: false });
    return true;
  }

  showComment(actor: ActionActor, id: string): boolean {
    const comment = this.comments.get(id);
    if (actor.role === "reader" || !this.readable() || comment?.screened !== "passed") return false;
    comment.visible = true;
    return true;
  }

  recheck(reader: Reader, version: string): Recheck | undefined {
    if (!this.readable() || version !== this.version) return undefined;
    const prior = this.rechecks.get(reader.account);
    if (prior !== undefined) return prior;
    const request = { targetVersion: this.version, question: this.question, requestedBy: reader.account };
    this.rechecks.set(reader.account, request);
    return request;
  }

  stageRecheck(reader: Reader, version: string, result: RecheckResult): boolean {
    if (!this.readable() || version !== this.version || result.screened !== "passed" ||
      !this.rechecks.has(reader.account) || this.recheckResults.has(reader.account)) return false;
    const sources = [...new Set(result.sourceResults)];
    const sharedSources = sources.filter((source) => this.sourceResults.includes(source)).length;
    this.recheckResults.set(reader.account, { summary: result.summary, sharedSources, distinctSources: sources.length });
    return true;
  }

  moderate(actor: ActionActor, status: ReviewStatus, reason: string, at: string): boolean {
    if (actor.role === "reader" || reason.trim() === "" || this.status === "withdrawn") return false;
    if ((status === "visible" || status === "withdrawn") && actor.role !== "owner") return false;
    // An unresolved safety or privacy hold cannot be demoted to a visible recheck status.
    if (this.status === "held" && status === "under_recheck") return false;
    this.status = status;
    this.moderation.push({ role: actor.role, action: status, reason, at });
    return true;
  }

  reviewQueue(actor: ActionActor) {
    if (actor.role === "reader") return undefined;
    return { moderation: [...this.moderation], recheckResults: [...this.recheckResults.values()] };
  }

  preview() {
    if (!this.readable()) return undefined;
    const votes = [...this.votes.values()];
    return {
      status: this.status,
      label: "AskRigor checks passed · Human review pending",
      evidence: this.evidence,
      checking: this.checking,
      feedback: {
        helpful: votes.filter((value) => value === "helpful").length,
        needsClarification: votes.filter((value) => value === "needs_clarification").length,
        comments: [...this.comments.values()].filter((value) => value.visible).map((value) => value.text),
      },
    };
  }

  private readable(): boolean {
    return this.status === "visible" || this.status === "under_recheck";
  }
}

export type TrialSaveResult =
  | { status: "confirmed_visible"; path: string }
  | { status: "kept_for_research" | "held" | "skipped"; reason: string }
  | { status: "publication_pending" };

/** A public link is permitted only after the exact page has been confirmed in the trial. */
export function trialSaveReceipt(result: TrialSaveResult) {
  switch (result.status) {
    case "confirmed_visible": return { label: "Shown publicly", path: result.path };
    case "kept_for_research": return { label: "Saved for AskRigor research", reason: result.reason };
    case "held": return { label: "Held for review", reason: result.reason };
    case "skipped": return { label: "Skipped", reason: result.reason };
    case "publication_pending": return { label: "Saved · public status pending" };
  }
}
