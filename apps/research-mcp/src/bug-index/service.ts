import { createHash } from "node:crypto";

import type { BugIndexIssue, BugIndexPriority, BugIndexSnapshot, BugIndexSourceIssue, BugIndexStore } from "@askrigor/evidence-repository";

import { atlasSearchFold, atlasSearchWords } from "../atlas/search.js";

export const BUG_INDEX_PATH = "/atlas/bugs";
export const BUG_INDEX_REVIEW_PATH = `${BUG_INDEX_PATH}/review`;

export const bugVoterKey = (participantKey: string) => createHash("sha256")
  .update(`askrigor:bug-index-voter:v1\0${participantKey}`).digest("hex");

export class BugIndexService {
  private refreshInProgress: Promise<void> | undefined;

  constructor(readonly store: BugIndexStore, private readonly readSource: (previous: readonly number[]) => Promise<{ issues: BugIndexSourceIssue[]; removed: number[] }>) {}

  async view(voter: string | null, review = false): Promise<BugIndexSnapshot | null> {
    await this.refreshIfNeeded();
    return await this.store.read(voter, review);
  }

  refreshIfNeeded(): Promise<void> {
    this.refreshInProgress ??= this.refresh().finally(() => { this.refreshInProgress = undefined; });
    return this.refreshInProgress;
  }

  private async refresh(): Promise<void> {
    const lease = await this.store.claimRefresh();
    if (lease === null) return;
    try {
      const snapshot = await this.readSource(await this.store.trackedIssueNumbers());
      await this.store.replaceSnapshot(lease, snapshot.issues, snapshot.removed);
    } catch {
      // A failed or partial response changes no list. The store refuses to show an expired snapshot.
    }
  }
}

export function bugIndexOrders<T extends BugIndexPriority>(issues: readonly T[]) {
  const community = [...issues].sort((left, right) => right.votes - left.votes || left.number - right.number);
  const pins = issues.flatMap((issue) => issue.ownerPosition === null ? [] : [{ issue, slot: issue.ownerPosition }]);
  pins.sort((left, right) => left.slot - right.slot || left.issue.number - right.issue.number);
  const unpinned = community.filter(({ ownerPosition }) => ownerPosition === null).values();
  const slots = new Map<number, T>();
  pins.forEach(({ issue, slot }, index) => slots.set(Math.min(slot - 1, issues.length - pins.length + index), issue));
  const effective = Array.from({ length: issues.length }, (_, index) => slots.get(index) ?? unpinned.next().value!);

  let lowerVoteCount: T | undefined;
  let disagreement: { ownerFirst: T; communityFirst: T } | undefined;
  for (const issue of effective) {
    if (lowerVoteCount === undefined || issue.votes < lowerVoteCount.votes) lowerVoteCount = issue;
    if (issue.votes > lowerVoteCount.votes) {
      disagreement = { ownerFirst: lowerVoteCount, communityFirst: issue };
      break;
    }
  }
  return { community, effective, disagreement };
}

export function reviewedBugs(issues: readonly BugIndexIssue[]): (BugIndexIssue & { title: string })[] {
  return issues.filter((issue): issue is BugIndexIssue & { title: string } => issue.title !== null);
}

export function bugComparison(issues: readonly BugIndexIssue[]) {
  const reviewed = reviewedBugs(issues);
  const orders = bugIndexOrders(reviewed);
  if (orders.disagreement === undefined) return null;
  const packet = {
    reports: reviewed.sort((left, right) => left.number - right.number).map(({ number, title, votes }) => ({
      number, title, votes,
    })),
    ownerOrder: orders.effective.map(({ number }) => number),
    voteOrder: orders.community.map(({ number }) => number),
  };
  const code = createHash("sha256").update("askrigor:bug-index-comparison:v1\0").update(JSON.stringify(packet)).digest("hex");
  return { code, packet };
}

export function matchingBugs(issues: readonly BugIndexIssue[], query: string): BugIndexIssue[] {
  const words = atlasSearchWords(query);
  if (words.length === 0) return query === "" ? [...issues] : [];
  return issues.filter((issue) => {
    const text = atlasSearchFold([issue.title ?? "Bug report", ...issue.fixes.map(({ label }) => label)].join(" "));
    return words.every((word) => /^\d+$/u.test(word) ? String(issue.number) === word || text.includes(word) : text.includes(word));
  });
}
