import { createHmac } from "node:crypto";

import {
  sha256,
  type BugIndexChange,
  type BugIndexItem,
  type BugReportIndexStore,
  type BugVoteSession,
  type PublicIssueMarker,
} from "@askrigor/evidence-repository";
import { atlasSearchWords } from "./search.js";
import { issueHasLabel, readGitHubIssueSnapshot } from "./github-bug-issues.js";

export { GITHUB_BUG_REPOSITORY, MAX_ISSUE_NUMBER } from "./github-bug-issues.js";

export const BUG_REPORT_INDEX_PATH = "/atlas/bug-reports";
const MAX_PAGES = 30;
const REFRESH_MS = 5 * 60_000;
const RETRY_MS = 30_000;

export const bugReportVoterKey = (secret: Uint8Array, participantKey: string) =>
  createHmac("sha256", secret).update("askrigor-bug-index-v1\0").update(participantKey).digest("hex");

/** Keep only the fingerprint and the issue metadata needed for the preview. */
export async function readPublicBugIssues(request: typeof fetch = fetch, previous: readonly number[] = []) {
  const snapshot = await readGitHubIssueSnapshot(request, previous, MAX_PAGES);
  const issues: PublicIssueMarker[] = snapshot.issues.map((issue) => ({
    issueNumber: issue.number,
    titleDigest: sha256(issue.title),
    declaredBug: issueHasLabel(issue, "bug") || /^(?:bug(?: report)?|regression):/iu.test(issue.title),
  }));
  return { issues, removed: snapshot.removed };
}

export class BugReportIndex {
  private refreshing: Promise<void> | undefined;
  private retryAfter = 0;

  constructor(
    private readonly store: BugReportIndexStore,
    private readonly readIssues = (previous: readonly number[]) => readPublicBugIssues(fetch, previous),
  ) {}

  private async refresh(now: Date): Promise<void> {
    if (this.refreshing !== undefined) return this.refreshing;
    this.refreshing = (async () => {
      const checked = await this.store.checkedAt();
      if (checked !== null && now.getTime() - checked.getTime() < REFRESH_MS) return;
      if (now.getTime() < this.retryAfter) throw new Error("BUG_INDEX_SOURCE_UNAVAILABLE");
      try {
        const snapshot = await this.readIssues(await this.store.trackedIssueNumbers());
        await this.store.refresh(snapshot.issues, now, snapshot.removed);
      } catch {
        this.retryAfter = now.getTime() + RETRY_MS;
        throw new Error("BUG_INDEX_SOURCE_UNAVAILABLE");
      }
    })().finally(() => { this.refreshing = undefined; });
    return this.refreshing;
  }

  async list(voter: string, now: Date): Promise<BugIndexItem[]> {
    await this.refresh(now);
    return this.store.list(voter);
  }

  async change(change: BugIndexChange, now: Date, session?: BugVoteSession): ReturnType<BugReportIndexStore["change"]> {
    if (change.kind !== "withdraw" && !(change.kind === "vote" && !change.voted)) await this.refresh(now);
    return this.store.change(change, new Date(now.getTime() - REFRESH_MS), session);
  }
}

export interface RankedBugReport extends BugIndexItem {
  rank: number;
  fixes: BugIndexItem[];
}

const mostVotes = (a: BugIndexItem, b: BugIndexItem) => b.votes - a.votes || a.issueNumber - b.issueNumber;

export function rankBugReports(items: BugIndexItem[]): {
  reports: RankedBugReport[];
  community: BugIndexItem[];
  disagreement?: { earlier: BugIndexItem; preferred: BugIndexItem };
} {
  const community = items.filter(({ fixFor }) => fixFor === null).sort(mostVotes);
  const fixesByReport = new Map<number, BugIndexItem[]>();
  for (const fix of items.filter(({ fixFor }) => fixFor !== null).sort(mostVotes)) {
    const parent = fix.fixFor!;
    const fixes = fixesByReport.get(parent) ?? [];
    fixes.push(fix);
    fixesByReport.set(parent, fixes);
  }
  const pins = community.flatMap((report) => report.priority === null ? [] : [{ report, position: report.priority }])
    .sort((a, b) => a.position - b.position || mostVotes(a.report, b.report));
  const slots = new Map<number, BugIndexItem>();
  let nextSlot = 0;
  for (const [index, pin] of pins.entries()) {
    const lastSlot = community.length - pins.length + index;
    const slot = Math.min(Math.max(nextSlot, pin.position - 1), lastSlot);
    slots.set(slot, pin.report);
    nextSlot = slot + 1;
  }
  const unpinned = community.filter((report) => report.priority === null).values();
  const reports = community.map((_, index) => slots.get(index) ?? unpinned.next().value!)
    .map((report, index) => ({ ...report, rank: index + 1, fixes: fixesByReport.get(report.issueNumber) ?? [] }));
  let earlier: BugIndexItem | undefined;
  for (const report of reports) {
    if (earlier !== undefined && earlier.votes < report.votes) {
      return { reports, community, disagreement: { earlier, preferred: report } };
    }
    if (earlier === undefined || earlier.votes > report.votes) earlier = report;
  }
  return { reports, community };
}

export function searchBugReports(reports: RankedBugReport[], query: string): RankedBugReport[] {
  const words = atlasSearchWords(query);
  if (words.length === 0) return reports;
  return reports.filter((report) => {
    const items = [report, ...report.fixes];
    const titles = items.flatMap(({ checkedTitle }) => checkedTitle === null ? [] : atlasSearchWords(checkedTitle));
    return words.every((word) => /^\d+$/u.test(word)
      ? items.some(({ issueNumber }) => String(issueNumber) === word) || titles.includes(word)
      : titles.some((titleWord) => titleWord.includes(word)));
  });
}
