import { z } from "zod";

export const GITHUB_BUG_REPOSITORY = "https://github.com/u-dont-existDOTcom/AskRigor";
export const MAX_ISSUE_NUMBER = 2_147_483_647;
export const ISSUE_PAGE_LENGTH = 100;
const repositoryId = 1329486598;
const apiOrigin = "https://api.github.com";
const repositoryPath = "/repos/u-dont-existDOTcom/AskRigor";
const repositoryUrl = `${apiOrigin}${repositoryPath}`;
const nameBasedIssuesPath = `${repositoryPath}/issues`;
const idBasedIssuesPath = `/repositories/${repositoryId}/issues`;
const filters = { state: "open", per_page: String(ISSUE_PAGE_LENGTH), sort: "created", direction: "asc" };
const maxResponseBytes = 8 * 1024 * 1024;
const repositorySchema = z.object({ id: z.literal(repositoryId), private: z.literal(false), visibility: z.literal("public") });
export const issueNumber = z.number().int().min(1).max(MAX_ISSUE_NUMBER);
export const githubIssueLink = (number: number) => `${GITHUB_BUG_REPOSITORY}/issues/${number}`;

const issueSchema = z.object({
  number: issueNumber,
  repository_url: z.string().refine((url) => url.toLowerCase() === repositoryUrl.toLowerCase()),
  html_url: z.string(),
  state: z.enum(["open", "closed"]),
  title: z.string(),
  updated_at: z.iso.datetime(),
  labels: z.array(z.union([z.string(), z.object({ name: z.string() })])),
  pull_request: z.object({}).optional(),
});
const pageSchema = z.array(issueSchema).max(ISSUE_PAGE_LENGTH);

type GitHubIssue = z.infer<typeof issueSchema>;

export const issueHasLabel = (issue: GitHubIssue, label: string) =>
  issue.labels.some((entry) => (typeof entry === "string" ? entry : entry.name).toLowerCase() === label);

function sourceError(): Error {
  return new Error("Bug index source unavailable");
}

function nextPage(linkHeader: string | null): string | undefined {
  let next: string | undefined;
  for (const link of linkHeader?.split(/,\s*(?=<)/u) ?? []) {
    const match = /^\s*<([^<>]+)>\s*;\s*rel="(first|prev|next|last)"\s*$/u.exec(link);
    if (match === null) throw sourceError();
    if (match[2] !== "next") continue;
    if (next !== undefined) throw sourceError();
    const url = new URL(match[1]!);
    if (url.origin !== apiOrigin || url.username || url.password || url.hash ||
        (url.pathname.toLowerCase() !== nameBasedIssuesPath.toLowerCase() && url.pathname !== idBasedIssuesPath)) {
      throw sourceError();
    }
    for (const [key, value] of url.searchParams) {
      if (url.searchParams.getAll(key).length !== 1) throw sourceError();
      if (key === "after" && value !== "") continue;
      if (key === "page" && /^[1-9]\d*$/u.test(value)) continue;
      if (Object.hasOwn(filters, key) && filters[key as keyof typeof filters] === value) continue;
      throw sourceError();
    }
    if (!url.searchParams.has("after") && !url.searchParams.has("page")) throw sourceError();
    for (const [key, value] of Object.entries(filters)) {
      if (!url.searchParams.has(key)) url.searchParams.set(key, value);
    }
    next = url.href;
  }
  return next;
}

/** The unauthenticated REST endpoint sends bodies. Drop them at the JSON boundary during metadata reads. */
async function readJson(response: Response, includeBody = false): Promise<unknown> {
  const reader = response.body?.getReader();
  if (reader === undefined) throw sourceError();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxResponseBytes) throw sourceError();
      chunks.push(value);
    }
    const json = Buffer.concat(chunks).toString("utf8");
    return JSON.parse(json, includeBody ? undefined : (key, value: unknown) => key === "body" ? undefined : value);
  } finally {
    await reader.cancel().catch(() => {});
  }
}

function gitHubReader(request: typeof fetch) {
  const signal = AbortSignal.timeout(12_000);
  return async (url: string, redirect: RequestRedirect = "error") => {
    const response = await request(url, { redirect, credentials: "omit", signal, headers: {
      accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", "user-agent": "AskRigor",
    } });
    if (!response.ok && !(redirect === "manual" && [301, 404, 410].includes(response.status))) {
      await response.body?.cancel().catch(() => {});
      throw sourceError();
    }
    return response;
  };
}

async function checkRepository(read: ReturnType<typeof gitHubReader>): Promise<void> {
  repositorySchema.parse(await readJson(await read(repositoryUrl)));
}

function checkIssueLink(issue: GitHubIssue): void {
  if (issue.pull_request === undefined && issue.html_url !== githubIssueLink(issue.number)) throw sourceError();
}

export async function readGitHubIssueSnapshot(
  request: typeof fetch, previous: readonly number[], maxPages: number,
): Promise<{ issues: GitHubIssue[]; removed: number[] }> {
  const read = gitHubReader(request);
  await checkRepository(read);
  const firstParams = new URLSearchParams({ ...filters, page: "1" });
  let url: string | undefined = `${repositoryUrl}/issues?${firstParams}`;
  const visited = new Set<string>();
  const found = new Map<number, GitHubIssue>();
  while (url !== undefined) {
    if (visited.size >= maxPages || visited.has(url)) throw sourceError();
    visited.add(url);
    const response = await read(url);
    const entries = pageSchema.parse(await readJson(response));
    for (const issue of entries) {
      if (found.has(issue.number)) throw sourceError();
      checkIssueLink(issue);
      found.set(issue.number, issue);
    }
    url = nextPage(response.headers.get("link"));
    if (url !== undefined && entries.length === 0) throw sourceError();
  }

  const removed: number[] = [];
  for (const number of previous) {
    if (!found.has(number)) {
      const response = await read(`${repositoryUrl}/issues/${issueNumber.parse(number)}`, "manual");
      // GitHub documents 301 for a transfer, 404 for an absent issue and 410 for a deletion.
      // Check repository identity again below before accepting any of these statuses.
      if (!response.ok) {
        await response.body?.cancel().catch(() => {});
        removed.push(number);
        continue;
      }
      const issue = issueSchema.parse(await readJson(response));
      if (issue.number !== number) throw sourceError();
      checkIssueLink(issue);
      found.set(number, issue);
    }
    const issue = found.get(number)!;
    if (issue.state === "closed" || issue.pull_request !== undefined) removed.push(number);
  }
  await checkRepository(read);
  const issues = [...found.values()].filter((issue) => issue.state === "open" && issue.pull_request === undefined);
  if (issues.length > maxPages * ISSUE_PAGE_LENGTH) throw sourceError();
  return { issues, removed };
}


export async function readSelectedGitHubIssue(number: number, request: typeof fetch): Promise<(GitHubIssue & {
  body: string | null;
}) | null> {
  const read = gitHubReader(request);
  await checkRepository(read);
  const response = await read(`${repositoryUrl}/issues/${issueNumber.parse(number)}`, "manual");
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    return null;
  }
  const issue = issueSchema.extend({ body: z.string().max(131_072).nullable() }).parse(await readJson(response, true));
  if (issue.number !== number) throw sourceError();
  checkIssueLink(issue);
  await checkRepository(read);
  return issue.state === "open" && issue.pull_request === undefined ? issue : null;
}
