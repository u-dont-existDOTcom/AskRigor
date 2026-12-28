import { ATLAS_CALLER_READINGS_SENTENCE } from "@askrigor/evidence-repository";

import {
  GITHUB_API_ROOT,
  GitHubApiError,
  githubRequestJson,
  isRecord,
  repositoryFullName,
  type GitHubRepository,
  type GitHubTokenProvider,
} from "../lessons/github-app.js";
import { shownCommunity } from "../forum-thread-links.js";
import type { FindingsRecord } from "./service.js";
import { unsavedClaimKey } from "./unsaved-card.js";

/**
 * The findings library's private review queue: one GitHub issue per card,
 * labeled findings-card and pending-review, for the owner to review. A card
 * whose question and claims match an open card's is added to that card as an
 * occurrence comment instead. A save repeated with the same finalization
 * receipt writes nothing new, so a retry cannot count twice, and the same
 * research thread reaching the same findings again is not another occurrence.
 * A thread's new card replaces its earlier open cards on the same question
 * (owner decision Q9: a corrected answer's findings, not the wrong ones, are
 * what gets reviewed; owner answer 240a: another question is another card).
 * A card with a finding that rests on work a quick answer cannot do is also
 * labeled beyond-quick-answer, and so is an open card such a save joins.
 *
 * A card that wasn't saved is kept here too, as an issue labeled unsaved-card
 * alone, for a second look (findings/unsaved-card.ts). No card list reads that
 * label, so nothing here publishes it. A card saved later closes each copy from
 * the same research whose every claim it carries.
 */

export const FINDINGS_CARD_LABEL = "findings-card";
export const PENDING_REVIEW_LABEL = "pending-review";
// A card with a finding that rests on work a quick answer cannot do, which the owner reviews first (owner answer 139c).
export const BEYOND_QUICK_ANSWER_LABEL = "beyond-quick-answer";
// A card the owner set aside (decision 171, default 5): never published, and left out of the waiting cards' list.
export const SET_ASIDE_LABEL = "set-aside";
// A copy of a card that wasn't saved, for a second look: never a findings card, so no list of cards reads it.
export const UNSAVED_CARD_LABEL = "unsaved-card";

export interface GitHubFindingsSubmission {
  record: FindingsRecord;
  fingerprint: string;
  /** Keep this save with its own dossier. Never turn another thread's save into a later occurrence of it. */
  paired?: true;
  /** After committing the new pair, withdraw each older card before closing its retry record. */
  withdrawReplaced?: (cards: number[]) => Promise<void>;
  /** sha256 of the finalization receipt the save came with. */
  receiptSha256: string;
  /** The research thread's keyed hash (findingsThreadKey). */
  thread: string;
  /** The card's question's hash (findingsQuestionKey): a new card replaces only a thread's cards on the same question. */
  question: string;
  /**
   * Whether the saving account's card is published in the Atlas as soon as it is saved (decision 171, section 4B): a
   * new card's marker records it, so a card whose publishing failed can be found for the owner to retry.
   */
  atlasPublish?: boolean;
  /** Whether the save was made in paid private mode; a new card's marker records it, as atlasPublish is. */
  paidPrivate?: boolean;
  /** Private publication-policy marker; never identifies the contributor or attests review. */
  supervisorReviewRequired?: true;
}

export interface GitHubFindingsQueueResult {
  kind: "created" | "existing";
  issueNumber: number;
  occurrenceCount: number;
  /** A repeated save on the original card’s own research thread, not a later occurrence’s thread. */
  ownExistingCard?: true;
  /** How many of the thread's earlier open cards this save replaced. */
  replaced: number;
  /** The issue numbers of the cards this save replaced, ascending. */
  replacedCards: number[];
  /** Whether the card the save landed on carries the set-aside label (only an open card a save joins can). */
  setAside: boolean;
}

export interface GitHubFindingsQueueOptions {
  tokenProvider: GitHubTokenProvider;
  fetch: typeof fetch;
  repository: GitHubRepository;
}

/** What a card's hidden marker holds: the duplicate fingerprint, the receipt's hash, the save time and the thread key. */
export interface CardMetadata {
  fingerprint: string;
  receipt_sha256: string;
  saved_at: string;
  thread?: string;
  /** The card's question's hash, on cards saved since owner answer 240a; an earlier card has none and is not replaced. */
  question?: string;
  /** A paired save matches only this checked card digest and this thread, independently of its fingerprint. */
  paired_card_sha256?: string;
  /** A re-filed save's: the issue number of the forgotten card it was a later save of (decision 7). */
  refiled_from?: number;
  /** Decision 171, section 4B: the saving account's card is published in the Atlas as soon as it is saved. */
  atlas_publish?: true;
  /** Decision 171: saved in paid private mode, so its findings are published only after the owner accepts them. */
  paid_private?: true;
  /** Developer findings wait for an actual review decision. */
  supervisor_review_required?: true;
}

/** Another person's later save of a card being forgotten, to file as a card of its own (decision 7). */
export interface GitHubFindingsRefile {
  /** The later save's record, as its comment holds it. */
  record: FindingsRecord;
  /** Its comment's marker: its fingerprint, receipt hash, save time and research thread. */
  metadata: OccurrenceMetadata;
  /** The issue number of the card being forgotten. */
  refiledFrom: number;
}

/** What a later save's (an occurrence comment's) hidden marker holds. */
export interface OccurrenceMetadata extends CardMetadata {
  occurrence_count: number;
}

/** What a kept copy's hidden marker holds: its digest, its research thread, its claims' keys and when it was kept. */
export interface UnsavedCardMetadata {
  card_sha256: string;
  thread: string;
  claims: string[];
  kept_at: string;
}

/** A copy of a card that wasn't saved, as it is filed. */
export interface GitHubUnsavedCard {
  metadata: UnsavedCardMetadata;
  question?: string;
  card: Record<string, unknown>;
  why: string;
  problems: string[];
  leftOut: string[];
  build: string;
}

export interface GitHubUnsavedCardResult {
  kind: "created" | "existing";
  issueNumber: number;
}

interface OpenCard {
  number: number;
  /** The issue's comment count; unknown counts as one, so the card is kept. */
  comments: number;
  /** Whether the issue carries the beyond-quick-answer label. */
  beyondQuickAnswer: boolean;
  /** Whether the issue carries the set-aside label. */
  setAside: boolean;
  metadata: CardMetadata;
}

const HEX_64 = /^[a-f0-9]{64}$/u;
/** The hidden markers a card's body and each later save's comment end with; the owner's review reads them too. */
export const CARD_MARKER = "askrigor-findings-card";
export const OCCURRENCE_MARKER = "askrigor-findings-occurrence";
export const UNSAVED_CARD_MARKER = "askrigor-unsaved-card";
const MAX_TITLE_CHARACTERS = 256;
// GitHub refuses an issue or comment body over 65,536 characters.
const MAX_BODY_CHARACTERS = 60_000;

/** The only identifier the save tool shows: the issue number, as ARF-0042. */
export function publicFindingsCardId(issueNumber: number): string {
  if (!Number.isSafeInteger(issueNumber) || issueNumber < 1) {
    throw new GitHubApiError("github_service_unavailable", false);
  }
  return `ARF-${String(issueNumber).padStart(4, "0")}`;
}

/** Where a save landed, before the thread's earlier cards are replaced. */
type SavedOn = Pick<GitHubFindingsQueueResult, "kind" | "issueNumber" | "occurrenceCount">;

function matchesSave(metadata: CardMetadata, input: GitHubFindingsSubmission): boolean {
  if (metadata.fingerprint !== input.fingerprint) return false;
  return input.paired === true
    ? metadata.thread === input.thread && metadata.paired_card_sha256 === input.record.card_sha256
    : metadata.paired_card_sha256 === undefined;
}

/** A single-writer queue: saves run one at a time in this process, each listing before it writes. */
export class GitHubFindingsQueue {
  private writer: Promise<void> = Promise.resolve();
  private readonly issuesPath: string;

  constructor(private readonly options: GitHubFindingsQueueOptions) {
    this.issuesPath = `/repos/${repositoryFullName(options.repository)}/issues`;
  }

  submit(input: GitHubFindingsSubmission): Promise<GitHubFindingsQueueResult> {
    const result = this.writer.then(() => this.submitSerialized(input));
    // After the save has answered, so it never waits for this. The card is saved; a copy left open is one more to read.
    this.writer = result.then(({ issueNumber }) => this.closeUnsaved(input, issueNumber)).then(() => undefined, () => undefined);
    return result;
  }

  /** Resolves once everything started so far has finished, whatever its outcome: for tests. */
  settled(): Promise<void> {
    return this.writer;
  }

  /**
   * Decision 7: files another person's later save of a card being forgotten as a card of its own, as a new card is
   * filed (its labels, readable copy, record and stamp), with a note naming the forgotten card. Its marker keeps the
   * save's own fingerprint, receipt hash, save time and research thread, so a later request from that person finds it,
   * and the forgotten card's number, so a request naming that number finds where the save went. Returns the new card's
   * issue number.
   */
  refile(input: GitHubFindingsRefile): Promise<number> {
    const result = this.writer.then(() => this.refileSerialized(input));
    this.writer = result.then(() => undefined, () => undefined);
    return result;
  }

  /** Files a copy of a card that wasn't saved, once for each card: the same card again writes nothing new. */
  keepUnsaved(input: GitHubUnsavedCard): Promise<GitHubUnsavedCardResult> {
    const result = this.writer.then(() => this.keepUnsavedSerialized(input));
    this.writer = result.then(() => undefined, () => undefined);
    return result;
  }

  private async keepUnsavedSerialized(input: GitHubUnsavedCard): Promise<GitHubUnsavedCardResult> {
    const { metadata } = input;
    if (!HEX_64.test(metadata.card_sha256) || !HEX_64.test(metadata.thread)) {
      throw new GitHubApiError("github_service_unavailable", false);
    }
    const same = (await this.openUnsavedCards()).find((copy) => copy.metadata.card_sha256 === metadata.card_sha256);
    if (same !== undefined) return { kind: "existing", issueNumber: same.number };
    const response = await this.request(this.issuesPath, {
      method: "POST",
      body: JSON.stringify({
        title: issueTitle(`Not saved: ${input.question ?? "question left out"}`),
        body: unsavedCardBody(input),
        labels: [UNSAVED_CARD_LABEL],
      }),
    });
    if (!isRecord(response) || !isPositiveInteger(response.number)) {
      throw new GitHubApiError("github_service_unavailable", true);
    }
    return { kind: "created", issueNumber: response.number };
  }

  private async openUnsavedCards(): Promise<Array<{ number: number; metadata: UnsavedCardMetadata }>> {
    const copies: Array<{ number: number; metadata: UnsavedCardMetadata }> = [];
    for (let page = 1; ; page += 1) {
      const response = await this.request(
        `${this.issuesPath}?state=open&labels=${UNSAVED_CARD_LABEL}&per_page=100&page=${page}`,
        { method: "GET" },
      );
      if (!Array.isArray(response)) throw new GitHubApiError("github_service_unavailable", true);
      for (const issue of response) {
        if (!isRecord(issue) || "pull_request" in issue || typeof issue.body !== "string" ||
          !isPositiveInteger(issue.number)) {
          continue;
        }
        const metadata = parseMarker(issue.body, UNSAVED_CARD_MARKER, parseUnsavedCardMetadata);
        if (metadata !== undefined) copies.push({ number: issue.number, metadata });
      }
      if (response.length < 100) break;
    }
    return copies;
  }

  /**
   * A saved card closes the copies from its research whose every claim it carries, compared exactly. A copy with a
   * finding the saved card dropped or reworded stays open, as that finding is what the second look is for.
   */
  private async closeUnsaved(input: GitHubFindingsSubmission, savedOn: number): Promise<void> {
    const saved = new Set(input.record.card.findings.map(({ claim }) => unsavedClaimKey(claim)));
    for (const copy of await this.openUnsavedCards()) {
      const { thread, claims } = copy.metadata;
      if (thread !== input.thread || claims.length === 0 || !claims.every((claim) => saved.has(claim))) continue;
      await this.request(`${this.issuesPath}/${copy.number}/comments`, {
        method: "POST",
        body: JSON.stringify({ body: `## Saved\n\nEvery finding here was saved on ${publicFindingsCardId(savedOn)}.` }),
      });
      await this.request(`${this.issuesPath}/${copy.number}`, {
        method: "PATCH",
        body: JSON.stringify({ state: "closed", state_reason: "completed" }),
      });
    }
  }

  private async refileSerialized(input: GitHubFindingsRefile): Promise<number> {
    const { metadata } = input;
    if (!HEX_64.test(metadata.fingerprint) || !HEX_64.test(metadata.receipt_sha256) ||
      (metadata.thread !== undefined && !HEX_64.test(metadata.thread)) || !isPositiveInteger(input.refiledFrom)) {
      throw new GitHubApiError("github_service_unavailable", false);
    }
    const card: CardMetadata = {
      fingerprint: metadata.fingerprint,
      receipt_sha256: metadata.receipt_sha256,
      saved_at: metadata.saved_at,
      ...(metadata.thread === undefined ? {} : { thread: metadata.thread }),
      ...(metadata.question === undefined ? {} : { question: metadata.question }),
      ...(metadata.paired_card_sha256 === undefined ? {} : { paired_card_sha256: metadata.paired_card_sha256 }),
      refiled_from: input.refiledFrom,
      ...(metadata.supervisor_review_required === true ? { supervisor_review_required: true as const } : {}),
      ...(metadata.paid_private === true ? { paid_private: true as const } : {}),
    };
    const response = await this.request(this.issuesPath, {
      method: "POST",
      body: JSON.stringify({
        title: issueTitle(input.record.card.question),
        body: cardIssueBody(input.record, card),
        labels: [
          FINDINGS_CARD_LABEL,
          PENDING_REVIEW_LABEL,
          ...(beyondQuickAnswer(input.record) ? [BEYOND_QUICK_ANSWER_LABEL] : []),
        ],
      }),
    });
    if (!isRecord(response) || !isPositiveInteger(response.number)) {
      throw new GitHubApiError("github_service_unavailable", true);
    }
    return response.number;
  }

  private async submitSerialized(input: GitHubFindingsSubmission): Promise<GitHubFindingsQueueResult> {
    if (!HEX_64.test(input.fingerprint) || !HEX_64.test(input.receiptSha256) || !HEX_64.test(input.thread) ||
      !HEX_64.test(input.question) || (input.paired === true &&
        (!HEX_64.test(input.record.card_sha256) || input.supervisorReviewRequired !== true || input.atlasPublish === true))) {
      throw new GitHubApiError("github_service_unavailable", false);
    }
    const open = await this.openCards();
    // Do not coalesce different developer publication policies, including after a role change or a restart.
    // An ordinary occurrence must never publish a developer's card, or vice versa.
    const same = open.filter(({ metadata }) => matchesSave(metadata, input) &&
      (metadata.supervisor_review_required === true) === (input.supervisorReviewRequired === true) &&
      (input.supervisorReviewRequired !== true || (metadata.paid_private === true) === (input.paidPrivate === true)))
      .sort((left, right) => left.number - right.number)[0];
    const saved = same === undefined
      ? await this.createCard(input)
      : await this.addOccurrence(same, input);
    const replacedCards: number[] = [];
    for (const earlier of open) {
      if (earlier.metadata.thread !== input.thread || earlier.metadata.question !== input.question ||
        (earlier.metadata.paired_card_sha256 !== undefined) !== (input.paired === true) ||
        earlier.number === saved.issueNumber) continue;
      try {
        // A retry lists open cards again, even in a new process. If withdrawal fails,
        // leave this card open and untouched so the next identical save retries it.
        if (input.paired) await input.withdrawReplaced?.([earlier.number]);
        await this.replace(earlier, saved.issueNumber);
        replacedCards.push(earlier.number);
      } catch {
        // Neither withdrawal nor GitHub cleanup can undo the new save.
      }
    }
    replacedCards.sort((left, right) => left - right);
    return {
      ...saved,
      ...(saved.kind === "existing" && same?.metadata.thread === input.thread ? { ownExistingCard: true as const } : {}),
      replaced: replacedCards.length,
      replacedCards,
      setAside: same?.setAside === true && same.number === saved.issueNumber,
    };
  }

  private async openCards(): Promise<OpenCard[]> {
    const cards: OpenCard[] = [];
    for (let page = 1; ; page += 1) {
      const response = await this.request(
        `${this.issuesPath}?state=open&labels=${FINDINGS_CARD_LABEL}&per_page=100&page=${page}`,
        { method: "GET" },
      );
      if (!Array.isArray(response)) throw new GitHubApiError("github_service_unavailable", true);
      for (const issue of response) {
        if (!isRecord(issue) || "pull_request" in issue || typeof issue.body !== "string" ||
          !isPositiveInteger(issue.number)) {
          continue;
        }
        const metadata = parseMarker(issue.body, CARD_MARKER, parseCardMetadata);
        if (metadata === undefined) continue;
        const comments = typeof issue.comments === "number" && Number.isSafeInteger(issue.comments) &&
            issue.comments >= 0
          ? issue.comments
          : 1;
        const labeled = (name: string) => Array.isArray(issue.labels) &&
          issue.labels.some((label) => isRecord(label) && label.name === name);
        cards.push({
          number: issue.number,
          comments,
          beyondQuickAnswer: labeled(BEYOND_QUICK_ANSWER_LABEL),
          setAside: labeled(SET_ASIDE_LABEL),
          metadata,
        });
      }
      if (response.length < 100) break;
    }
    return cards;
  }

  /**
   * Points an earlier card of the thread to its replacement, and closes it
   * unless it holds another thread's save or the owner's comment.
   */
  private async replace(earlier: OpenCard, replacement: number): Promise<void> {
    const keep = earlier.comments > 0;
    const posted = await this.request(`${this.issuesPath}/${earlier.number}/comments`, {
      method: "POST",
      body: JSON.stringify({ body: replacedComment(replacement, keep) }),
    });
    if (!isRecord(posted) || !isPositiveInteger(posted.id)) {
      throw new GitHubApiError("github_service_unavailable", true);
    }
    if (keep) return;
    const closed = await this.request(`${this.issuesPath}/${earlier.number}`, {
      method: "PATCH",
      body: JSON.stringify({ state: "closed", state_reason: "not_planned" }),
    });
    if (!isRecord(closed) || closed.state !== "closed") {
      throw new GitHubApiError("github_service_unavailable", true);
    }
  }

  private async addOccurrence(
    open: OpenCard,
    input: GitHubFindingsSubmission,
  ): Promise<SavedOn> {
    const { number: issueNumber, metadata: card } = open;
    if (card.receipt_sha256 === input.receiptSha256) {
      return { kind: "created", issueNumber, occurrenceCount: 1 };
    }
    let highestCount = 1;
    let sameThread = card.thread === input.thread;
    for (let page = 1; ; page += 1) {
      const response = await this.request(
        `${this.issuesPath}/${issueNumber}/comments?per_page=100&page=${page}`,
        { method: "GET" },
      );
      if (!Array.isArray(response)) throw new GitHubApiError("github_service_unavailable", true);
      for (const comment of response) {
        if (!isRecord(comment) || typeof comment.body !== "string") continue;
        const occurrence = parseMarker(comment.body, OCCURRENCE_MARKER, parseOccurrenceMetadata);
        if (occurrence === undefined || !matchesSave(occurrence, input)) continue;
        if (occurrence.receipt_sha256 === input.receiptSha256) {
          return { kind: "existing", issueNumber, occurrenceCount: occurrence.occurrence_count };
        }
        if (occurrence.thread === input.thread) sameThread = true;
        highestCount = Math.max(highestCount, occurrence.occurrence_count);
      }
      if (response.length < 100) break;
    }
    // The same person reaching the same findings again is not another occurrence.
    if (sameThread) return { kind: "existing", issueNumber, occurrenceCount: highestCount };
    const occurrence: OccurrenceMetadata = {
      fingerprint: input.fingerprint,
      receipt_sha256: input.receiptSha256,
      saved_at: input.record.stamp.saved_at,
      thread: input.thread,
      occurrence_count: highestCount + 1,
      ...(input.paired === true ? { paired_card_sha256: input.record.card_sha256 } : {}),
      ...(input.supervisorReviewRequired === true ? { supervisor_review_required: true as const } : {}),
      ...(input.paidPrivate === true ? { paid_private: true as const } : {}),
    };
    const created = await this.request(`${this.issuesPath}/${issueNumber}/comments`, {
      method: "POST",
      body: JSON.stringify({ body: occurrenceComment(input.record, occurrence) }),
    });
    if (!isRecord(created) || !isPositiveInteger(created.id)) {
      throw new GitHubApiError("github_service_unavailable", true);
    }
    // A save beyond a quick answer marks the card it joins, so the owner reviews it first.
    if (beyondQuickAnswer(input.record) && !open.beyondQuickAnswer) {
      try {
        await this.request(`${this.issuesPath}/${issueNumber}/labels`, {
          method: "POST",
          body: JSON.stringify({ labels: [BEYOND_QUICK_ANSWER_LABEL] }),
        });
      } catch {
        // The occurrence is saved; the label only orders the owner's review.
      }
    }
    return { kind: "existing", issueNumber, occurrenceCount: occurrence.occurrence_count };
  }

  private async createCard(input: GitHubFindingsSubmission): Promise<SavedOn> {
    const metadata: CardMetadata = {
      fingerprint: input.fingerprint,
      receipt_sha256: input.receiptSha256,
      saved_at: input.record.stamp.saved_at,
      thread: input.thread,
      question: input.question,
      ...(input.paired === true ? { paired_card_sha256: input.record.card_sha256 } : {}),
      ...(input.atlasPublish === true ? { atlas_publish: true as const } : {}),
      ...(input.paidPrivate === true ? { paid_private: true as const } : {}),
      ...(input.supervisorReviewRequired === true ? { supervisor_review_required: true as const } : {}),
    };
    const response = await this.request(this.issuesPath, {
      method: "POST",
      body: JSON.stringify({
        title: issueTitle(input.record.card.question),
        body: cardIssueBody(input.record, metadata),
        labels: [
          FINDINGS_CARD_LABEL,
          PENDING_REVIEW_LABEL,
          ...(beyondQuickAnswer(input.record) ? [BEYOND_QUICK_ANSWER_LABEL] : []),
        ],
      }),
    });
    if (!isRecord(response) || !isPositiveInteger(response.number)) {
      throw new GitHubApiError("github_service_unavailable", true);
    }
    return { kind: "created", issueNumber: response.number, occurrenceCount: 1 };
  }

  private async request(path: string, init: RequestInit): Promise<unknown> {
    let token: string;
    try {
      token = await this.options.tokenProvider.getToken();
    } catch (error) {
      if (error instanceof GitHubApiError) throw error;
      throw new GitHubApiError("github_auth_unavailable", false);
    }
    const headers = new Headers(init.headers);
    headers.set("authorization", `Bearer ${token}`);
    return await githubRequestJson(this.options.fetch, `${GITHUB_API_ROOT}${path}`, { ...init, headers });
  }
}

/** A card's issue body: its readable copy, then its record and marker; also what a rewritten card holds (owner answer 173). */
export function cardIssueBody(record: FindingsRecord, metadata: CardMetadata): string {
  const tail = `## Full record\n\n${fencedJson(record)}\n\n${marker(CARD_MARKER, metadata)}`;
  // A re-filed save says where it came from (decision 7): a request that names the forgotten card finds it.
  const refiled = metadata.refiled_from === undefined ? "" : `${section("Re-filed", `Re-filed from ` +
    `${publicFindingsCardId(metadata.refiled_from)}, whose contributor asked for it to be forgotten. This was a later ` +
    "save of the same question and claims, from another research thread; it is reviewed here as a card of its own.")}\n\n`;
  const full = `${refiled}${readableCard(record)}\n\n${readableStamp(record)}\n\n## Review\n\nPending the owner's ` +
    `review: nothing in this card is accepted until then.\n\n${tail}`;
  return boundedBody(full, tail);
}

/** A kept copy's issue body: why it wasn't saved, what the copy leaves out, the card, and its marker. */
export function unsavedCardBody(input: GitHubUnsavedCard): string {
  const list = (lines: readonly string[]) => lines.map((line) => `- ${escapeMarkdown(line)}`).join("\n");
  const tail = `## The card\n\n${fencedJson(input.card)}\n\n${marker(UNSAVED_CARD_MARKER, input.metadata)}`;
  const full = [
    section("Not saved", `${input.why} This is a private copy: nothing in it is checked, saved or ` +
      "public. It's kept so that a finding isn't lost on a technicality."),
    section("What stopped it", input.problems.length === 0 ? "Nothing more was given." : list(input.problems)),
    ...(input.leftOut.length === 0 ? [] : [section("Left out of this copy", list(input.leftOut))]),
    section("Kept", `${input.metadata.kept_at}, build ${escapeMarkdown(input.build)}`),
    tail,
  ].join("\n\n");
  return boundedBody(full, tail);
}

/** A later save's comment, with its record and marker; also what a rewritten later save holds (owner answer 173). */
export function occurrenceComment(record: FindingsRecord, metadata: OccurrenceMetadata): string {
  const tail = `## Full record\n\n${fencedJson(record)}\n\n${marker(OCCURRENCE_MARKER, metadata)}`;
  // The card's own copy shows its first save's bases; a later save's, which may have labeled the card, show here.
  const bases = beyondQuickAnswer(record)
    ? `\n\n${section("Beyond a quick answer, as this save's receipts show", record.card.findings.map((finding, index) =>
      `- Finding ${index + 1}: ${(finding.verified_bases ?? []).length === 0
        ? "none"
        : finding.verified_bases!.map(escapeMarkdown).join(", ")}`).join("\n"))}`
    : "";
  // So does each save's own declaration of whom the findings would help (owner answer 156a).
  const full = `## Saved again\n\nOccurrence ${metadata.occurrence_count}: the same question and claims, saved ` +
    `again after another checked answer.${bases}\n\n` +
    `${publicValueSection(record, "Public value, as this save declares it")}\n\n${readableStamp(record)}\n\n${tail}`;
  return boundedBody(full, tail);
}

function replacedComment(replacement: number, kept: boolean): string {
  return `## Replaced\n\nA later checked answer in the same research thread was saved as ` +
    `${publicFindingsCardId(replacement)}; review that card for this thread.` +
    (kept ? " This card stays open because it also holds another save or a comment." : "");
}

/** The readable body if it fits; otherwise the full record alone; otherwise nothing is written. */
function boundedBody(full: string, tail: string): string {
  if (full.length <= MAX_BODY_CHARACTERS) return full;
  const short = `Too long to show here; the full record follows.\n\n${tail}`;
  if (short.length <= MAX_BODY_CHARACTERS) return short;
  throw new GitHubApiError("github_service_unavailable", false);
}

function readableCard(record: FindingsRecord): string {
  const { card } = record;
  return [
    section("Question", escapeMarkdown(card.question)),
    section("Usual answer", escapeMarkdown(card.usual_answer)),
    publicValueSection(record, "Public value, as the AI declared it"),
    // Atlas phase 3: the topic the AI declared, which acceptance takes by default.
    ...(card.topic === undefined ? [] : [section("Topic, as the AI declared it",
      `${escapeMarkdown(card.topic.label)} \\(${escapeMarkdown(card.topic.key)}\\)`)]),
    ...card.findings.map((finding, index) => section(`Finding ${index + 1}`, [
      `- Claim: ${escapeMarkdown(finding.claim)}`,
      `- Certainty: ${escapeMarkdown(finding.certainty)}`,
      `- Applies to: ${escapeMarkdown(finding.applies_to)}`,
      `- In the answer: ${escapeMarkdown(finding.answer_quote)}`,
      `- Sources: ${[
        ...finding.sources.map(escapeMarkdown),
        ...(finding.youtube_videos === undefined
          ? []
          : [`${finding.youtube_videos} YouTube video(s) whose comments were audited`]),
      ].join(", ") || "none stored"}`,
      // Owner answer 307b: the videos the person named, as the save stored their links.
      ...((finding.named_videos ?? []).length === 0 ? []
        : [`- Videos the person named: ${finding.named_videos!.map(escapeMarkdown).join(", ")}`]),
      `- Why the usual answer misses it: ${escapeMarkdown(finding.why_not_usual)}`,
      `- Tags: ${finding.tags.length === 0 ? "none" : finding.tags.map(escapeMarkdown).join(", ")}`,
      `- Beyond a quick answer, as the receipts show: ${(finding.verified_bases ?? []).length === 0
        ? "none"
        : finding.verified_bases!.map(escapeMarkdown).join(", ")}`,
      `- What would change it: ${escapeMarkdown(finding.what_would_change_it)}`,
      ...atlasFieldLines(finding),
    ].join("\n"))),
    ...((card.atlas_basis ?? []).length === 0 ? [] : [section("Built on Atlas findings",
      card.atlas_basis!.map(({ number, relation }) => `- ${number}: ${relation}`).join("\n"))]),
    ...(card.open_leads.length === 0
      ? []
      : [section("Open leads", card.open_leads.map((lead) => `- ${escapeMarkdown(lead)}`).join("\n"))]),
  ].join("\n\n");
}

/**
 * A finding's Atlas fields, as the AI declared them while the papers were open (Atlas phase 3): its kind, subject,
 * direction, each figure of its numbers block with the rates code works out, and each search that found nothing. A
 * field the card leaves out shows no line, so an older card reads as it did.
 */
function atlasFieldLines(finding: FindingsRecord["card"]["findings"][number]): string[] {
  const percent = (events: number, total: number) => `${Number((100 * events / total).toFixed(1))}%`;
  return [
    ...(finding.kind === undefined ? [] : [`- Kind: ${escapeMarkdown(finding.kind)}`]),
    ...(finding.subject === undefined ? [] : [`- Subject: ${escapeMarkdown(finding.subject)}` +
      `${finding.subject_type === undefined ? "" : ` \\(${escapeMarkdown(finding.subject_type)}\\)`}`]),
    ...(finding.direction === undefined ? [] : [`- Direction: ${escapeMarkdown(finding.direction)}`]),
    ...(finding.numbers === undefined ? [] : [`- Numbers: ${finding.numbers.length === 0 ? "none" : finding.numbers
      .map((entry) => escapeMarkdown(`${entry.outcome} at ${entry.follow_up}: ${entry.option_events} of ` +
        `${entry.option_total} with ${entry.option} (${percent(entry.option_events, entry.option_total)}) against ` +
        `${entry.comparator_events} of ${entry.comparator_total} with ${entry.comparator} ` +
        `(${percent(entry.comparator_events, entry.comparator_total)}), ${entry.better} is better` +
        `${entry.nnt === undefined ? "" : `, NNT ${entry.nnt}`}${entry.nnh === undefined ? "" : `, NNH ${entry.nnh}`}` +
        `${entry.harms_none_found === true ? ", no harms found" : ""}` +
        `${entry.source === undefined ? "" : `, from ${entry.source}`}`)).join("; ")}`]),
    ...((finding.searches ?? []).length === 0 ? [] : [`- Searches that found nothing: ${finding.searches!
      .map((search) => escapeMarkdown(`${search.database}: ${search.query}` +
        `${search.date_range === undefined ? "" : `, ${search.date_range.start} to ${search.date_range.end}`}`))
      .join("; ")}`]),
    ...researchBehindLines(finding),
  ];
}

/**
 * The research behind a finding, as the save stored it (owner answer 252a): each backing line's quotes found word for
 * word, with the text and section they were found in, and the strongest thing against it; how each source was read;
 * and what people report in the forum threads read for it. A finding without them shows no line.
 */
function researchBehindLines(finding: FindingsRecord["card"]["findings"][number]): string[] {
  const signal = finding.forum_signal;
  return [
    ...(finding.backing ?? []).map((line) => `- Research behind it, ${escapeMarkdown(line.source)} \\(found in the ` +
      `${line.text === "abstract" ? "PubMed abstract" : "full text AskRigor fetched"}\\): ${[
        ...(line.sentence === undefined ? [] : [`sentence "${escapeMarkdown(line.sentence)}"` +
          `${line.sentence_section === undefined ? "" : ` \\(${escapeMarkdown(line.sentence_section)}\\)`}`]),
        ...(line.conclusion === undefined ? [] : [`conclusion "${escapeMarkdown(line.conclusion)}"` +
          `${line.conclusion_section === undefined ? "" : ` \\(${escapeMarkdown(line.conclusion_section)}\\)`}`]),
        `strongest against it: ${escapeMarkdown(line.against)}`,
      ].join("; ")}`),
    ...((finding.source_reading ?? []).length === 0 ? [] : [`- How each source was read: ${finding.source_reading!
      .map(({ source, read, figures }) => escapeMarkdown(`${source}: ${read}${figures === undefined ? "" : `, figures ${figures}`}`))
      .join("; ")}`]),
    ...(signal === undefined ? [] : [
      `- What people report: better ${signal.people.better}, no change ${signal.people.no_change}, worse ` +
        `${signal.people.worse}, mixed ${signal.people.mixed}; detailed ${signal.report_quality.detailed}, measured ` +
        `${signal.report_quality.measured}, bare one-liners ${signal.report_quality.bare}; studies ` +
        `${escapeMarkdown(signal.studies)}${signal.studies_measured === undefined ? ""
          : `, measured instead: ${escapeMarkdown(signal.studies_measured)}`}` +
        `${signal.mechanism === undefined ? "" : `; a way it could work: ${escapeMarkdown(signal.mechanism)}`}`,
      `- Forum threads read: ${signal.threads_read}` +
        `${signal.communities.length === 0 ? "" : `, in ${signal.communities.map((community) =>
          escapeMarkdown(shownCommunity(community))).join(", ")}`}` +
        `${signal.threads === undefined ? "" : `: ${signal.threads.map(escapeMarkdown).join(", ")}`}`,
    ]),
  ];
}

/**
 * Whom the findings would help, as the model declared it on the card (owner answer 156a, 2026-10-22): the owner's
 * review reads it before accepting a card for the Atlas. A saved card declares public value; a card saved before the
 * declaration was asked for shows that it has none.
 */
function publicValueSection(record: FindingsRecord, heading: string): string {
  const value = record.card.public_value;
  return section(heading, value === undefined ? "Not declared." : [
    `- Scope: ${escapeMarkdown(value.scope)}`,
    ...(value.who_else === undefined ? [] : [`- Who else faces it: ${escapeMarkdown(value.who_else)}`]),
    ...(value.what_it_changes === undefined ? []
      : [`- What it could change for them: ${escapeMarkdown(value.what_it_changes)}`]),
  ].join("\n"));
}

/** Whether a finding of the record rests on work a quick answer cannot do. */
function beyondQuickAnswer(record: FindingsRecord): boolean {
  return record.card.findings.some(({ verified_bases: bases }) => (bases ?? []).length > 0);
}

function readableStamp(record: FindingsRecord): string {
  const { stamp } = record;
  const research = stamp.research;
  const counts = [
    research.receipts_verified === undefined ? undefined : `${research.receipts_verified} receipts verified`,
    research.validated_sources === undefined ? undefined : `${research.validated_sources} validated sources`,
    research.lead_sources === undefined ? undefined : `${research.lead_sources} lead sources`,
    research.material_videos === undefined ? undefined : `${research.material_videos} material videos`,
  ].filter((count): count is string => count !== undefined);
  return section("Version stamp", [
    `- Saved at: ${stamp.saved_at}`,
    `- AskRigor: version ${escapeMarkdown(stamp.askrigor_version)}, build ${escapeMarkdown(stamp.askrigor_build)}`,
    ...stamp.protocols.map((protocol) =>
      `- Protocol: ${escapeMarkdown(protocol.name)} ${escapeMarkdown(protocol.version)} \\(sha256 ${protocol.sha256}\\)`),
    `- Tool catalog sha256: ${stamp.tool_catalog_sha256}`,
    `- Surface: ${escapeMarkdown(stamp.surface)}`,
    `- Model, as the app reported it \\(not verified\\): ` +
      `${stamp.reported_model_unverified === undefined ? "not given" : escapeMarkdown(stamp.reported_model_unverified)}`,
    `- Research: ${escapeMarkdown([research.depth ?? "depth unknown", research.status ?? "status unknown"].join(", "))}` +
      `${counts.length === 0 ? "" : `; ${counts.join(", ")}`}; finalized at ${research.finalized_at}`,
    // Owner answer 311a: who made the final check's AI readings, when it was not AskRigor's server.
    ...(research.ai_readings === "caller" ? [`- Final check: ${escapeMarkdown(ATLAS_CALLER_READINGS_SENTENCE)}`] : []),
  ].join("\n"));
}

/** Fenced JSON whose fence is longer than any run of backticks inside, so no text can close it early. */
function fencedJson(record: object): string {
  const json = JSON.stringify(record, null, 2);
  let longest = 0;
  for (const [run] of json.matchAll(/`+/gu)) longest = Math.max(longest, run.length);
  const fence = "`".repeat(Math.max(3, longest + 1));
  return `${fence}json\n${json}\n${fence}`;
}

function issueTitle(question: string): string {
  const codePoints = [...question];
  return codePoints.length <= MAX_TITLE_CHARACTERS
    ? question
    : `${codePoints.slice(0, MAX_TITLE_CHARACTERS - 1).join("")}…`;
}

function section(heading: string, value: string): string {
  return `## ${heading}\n\n${value}`;
}

/** Markdown-safe text: no formatting, links, HTML or mentions take effect. */
function escapeMarkdown(value: string): string {
  return value
    .replace(/\s+/gu, " ")
    .replace(/([\\`*_[\]{}()#+\-.!|~])/gu, "\\$1")
    .replace(/&/gu, "&amp;")
    .replace(/</gu, "&lt;")
    .replace(/>/gu, "&gt;")
    .replace(/@/gu, "&#64;");
}

/** A hidden marker: its name and its metadata as base64url JSON, in an HTML comment that GitHub does not show. */
export function marker(name: string, metadata: object): string {
  return `<!-- ${name}:${Buffer.from(JSON.stringify(metadata), "utf8").toString("base64url")} -->`;
}

/** The metadata a body ends with, as this queue wrote it; undefined for anything else. */
export function parseMarker<T>(
  body: string,
  name: string,
  parse: (value: Record<string, unknown>) => T | undefined,
): T | undefined {
  // An edit in GitHub's editor may leave a line break after it.
  const match = new RegExp(`\\n<!-- ${name}:([A-Za-z0-9_-]{1,2048}) -->\\s*$`, "u").exec(body);
  if (match === null) return undefined;
  try {
    const value: unknown = JSON.parse(Buffer.from(match[1]!, "base64url").toString("utf8"));
    return isRecord(value) ? parse(value) : undefined;
  } catch {
    return undefined;
  }
}

export function parseCardMetadata(value: Record<string, unknown>): CardMetadata | undefined {
  // A broken pairing must never be mistaken for an ordinary card available to join or publish.
  const paired = value.paired_card_sha256;
  if (paired !== undefined && (typeof paired !== "string" || !HEX_64.test(paired) ||
    typeof value.thread !== "string" || !HEX_64.test(value.thread) ||
    value.supervisor_review_required !== true || value.atlas_publish === true)) return undefined;
  return typeof value.fingerprint === "string" && HEX_64.test(value.fingerprint) &&
    typeof value.receipt_sha256 === "string" && HEX_64.test(value.receipt_sha256) &&
    typeof value.saved_at === "string"
    ? {
        fingerprint: value.fingerprint,
        receipt_sha256: value.receipt_sha256,
        saved_at: value.saved_at,
        ...(typeof value.thread === "string" && HEX_64.test(value.thread) ? { thread: value.thread } : {}),
        ...(paired === undefined ? {} : { paired_card_sha256: paired }),
        ...(typeof value.question === "string" && HEX_64.test(value.question) ? { question: value.question } : {}),
        ...(isPositiveInteger(value.refiled_from) ? { refiled_from: value.refiled_from } : {}),
        ...(value.atlas_publish === true ? { atlas_publish: true as const } : {}),
        ...(value.paid_private === true ? { paid_private: true as const } : {}),
        ...(value.supervisor_review_required === true ? { supervisor_review_required: true as const } : {}),
      }
    : undefined;
}

export function parseUnsavedCardMetadata(value: Record<string, unknown>): UnsavedCardMetadata | undefined {
  const { card_sha256: digest, thread, claims, kept_at: keptAt } = value;
  return typeof digest === "string" && HEX_64.test(digest) && typeof thread === "string" && HEX_64.test(thread) &&
    Array.isArray(claims) && claims.every((claim) => typeof claim === "string") && typeof keptAt === "string"
    ? { card_sha256: digest, thread, claims: claims as string[], kept_at: keptAt }
    : undefined;
}

export function parseOccurrenceMetadata(value: Record<string, unknown>): OccurrenceMetadata | undefined {
  const card = parseCardMetadata(value);
  return card !== undefined && isPositiveInteger(value.occurrence_count)
    ? { ...card, occurrence_count: value.occurrence_count }
    : undefined;
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 1;
}
