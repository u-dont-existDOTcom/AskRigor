import {
  sha256,
  type BugIndexChange,
  type BugIndexItem,
  type BugReportIndexStore,
  type PublicIssueMarker,
} from "@askrigor/evidence-repository";
import { z } from "zod";
import { atlasSearchWords } from "./search.js";

export const BUG_REPORT_INDEX_PATH = "/atlas/bug-reports";
export const GITHUB_BUG_REPOSITORY = "https://github.com/u-dont-existDOTcom/AskRigor";
const API_REPOSITORY = "https://api.github.com/repos/u-dont-existDOTcom/AskRigor";
const REPOSITORY_ID = 1329486598;
const PER_PAGE = 100;
const MAX_PAGES = 30;
const REFRESH_MS = 5 * 60_000;
const RETRY_MS = 30_000;
export const MAX_ISSUE_NUMBER = 2_147_483_647;

const repoSchema = z.object({ id: z.literal(REPOSITORY_ID), private: z.literal(false), visibility: z.literal("public") });
const issueSchema = z.object({
  number: z.int().positive().max(MAX_ISSUE_NUMBER),
  state: z.literal("open"),
  title: z.string().min(1).max(256),
  repository_url: z.string().refine((url) => url.toLowerCase() === API_REPOSITORY.toLowerCase()),
  labels: z.array(z.union([z.string(), z.object({ name: z.string() })])),
  pull_request: z.object({}).optional(),
});
const pageSchema = z.array(issueSchema).max(PER_PAGE);

/** Keep only what the index needs. Use no credential, provider search, issue bodies, or comment endpoint. */
export async function readPublicBugIssues(request: typeof fetch = fetch): Promise<PublicIssueMarker[]> {
  const signal = AbortSignal.timeout(12_000);
  const read = async (url: string) => {
    const response = await request(url, {
      credentials: "omit",
      redirect: "error",
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": "AskRigor bug index",
        "X-GitHub-Api-Version": "2022-11-28",
      },
      signal,
    });
    if (!response.ok) throw new Error("BUG_INDEX_SOURCE_UNAVAILABLE");
    return response;
  };
  const checkRepository = async () => repoSchema.parse(await (await read(API_REPOSITORY)).json());
  await checkRepository();
  const markers: PublicIssueMarker[] = [];
  const seen = new Set<number>();
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const response = await read(`${API_REPOSITORY}/issues?state=open&sort=created&direction=asc&per_page=${PER_PAGE}&page=${page}`);
    const entries = pageSchema.parse(await response.json());
    for (const issue of entries) {
      if (seen.has(issue.number)) throw new Error("BUG_INDEX_SNAPSHOT_CHANGED");
      seen.add(issue.number);
      if (issue.pull_request === undefined) markers.push({
        issueNumber: issue.number,
        titleDigest: sha256(issue.title),
        // Read GitHub's bug label and literal declarations. The owner classifies unmarked reports.
        declaredBug: issue.labels.some((label) => (typeof label === "string" ? label : label.name).toLowerCase() === "bug") ||
          /^(?:bug(?: report)?|regression):/iu.test(issue.title),
      });
    }
    if (entries.length < PER_PAGE && !/\brel="next"/u.test(response.headers.get("link") ?? "")) {
      await checkRepository();
      return markers;
    }
  }
  throw new Error("BUG_INDEX_SNAPSHOT_TOO_LARGE");
}

export class BugReportIndex {
  private refreshing: Promise<void> | undefined;
  private retryAfter = 0;

  constructor(
    private readonly store: BugReportIndexStore,
    private readonly readIssues: () => Promise<PublicIssueMarker[]> = readPublicBugIssues,
  ) {}

  private async refresh(now: Date): Promise<void> {
    if (this.refreshing !== undefined) return this.refreshing;
    this.refreshing = (async () => {
      const checked = await this.store.checkedAt();
      if (checked !== null && now.getTime() - checked.getTime() < REFRESH_MS) return;
      if (now.getTime() < this.retryAfter) throw new Error("BUG_INDEX_SOURCE_UNAVAILABLE");
      try {
        await this.store.refresh(await this.readIssues(), now);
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

  async change(change: BugIndexChange, now: Date): ReturnType<BugReportIndexStore["change"]> {
    if (change.kind !== "withdraw" && !(change.kind === "vote" && !change.voted)) await this.refresh(now);
    return this.store.change(change, new Date(now.getTime() - REFRESH_MS));
  }
}

export interface RankedBugReport extends BugIndexItem {
  rank: number;
  fixes: BugIndexItem[];
}

const mostVotes = (a: BugIndexItem, b: BugIndexItem) => b.votes - a.votes || a.issueNumber - b.issueNumber;
const priorityOrder = (a: BugIndexItem, b: BugIndexItem) =>
  (a.priority ?? Number.MAX_SAFE_INTEGER) - (b.priority ?? Number.MAX_SAFE_INTEGER) || mostVotes(a, b);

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
  const reports = [...community].sort(priorityOrder)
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
