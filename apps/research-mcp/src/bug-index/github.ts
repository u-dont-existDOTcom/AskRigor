import { createHmac } from "node:crypto";

import { BUG_INDEX_MAX_FIXES, BUG_INDEX_MAX_ISSUES, BUG_INDEX_MAX_WORDING,
  type BugIndexFixSource, type BugIndexSourceIssue } from "@askrigor/evidence-repository";
import MarkdownIt from "markdown-it";

import { contactDetailKinds, hasDirectionControl, linkKinds } from "../atlas/contact-check.js";

import { ISSUE_PAGE_LENGTH, issueHasLabel, readGitHubIssueSnapshot, readSelectedGitHubIssue } from "../atlas/github-bug-issues.js";

export { githubIssueLink, issueNumber } from "../atlas/github-bug-issues.js";

const MARKDOWN = new MarkdownIt({ html: true });
const BUG_DECLARATION = /^(?:bug(?: report)?|regression):\s/iu;
const FIX_HEADING = "Proposed fixes";

/** Syntax checks only. The owner reads the source for meaning and personal or research details. */
export function reviewedWording(value: string): string | null {
  const wording = value.trim();
  if (wording.length === 0 || wording.length > BUG_INDEX_MAX_WORDING || /[\p{Cc}\p{Zl}\p{Zp}<>]/u.test(wording) ||
      hasDirectionControl(wording) || contactDetailKinds(wording).length > 0 || linkKinds(wording).length > 0) return null;
  return wording;
}

export function wordingDigest(secret: Uint8Array, kind: "title" | "fix", wording: string): string {
  return createHmac("sha256", secret).update(`askrigor:bug-index:${kind}:v1\0${wording}`).digest("hex");
}

/** Read visible, single-line bullets under the first top-level heading of that name. */
function publicFixLines(body: string): string[] {
  const tokens = MARKDOWN.parse(body, {});
  const heading = tokens.findIndex((token, index) => token.type === "heading_open" && token.level === 0 &&
    tokens[index + 1]?.content === FIX_HEADING);
  const list = heading + 3;
  if (heading < 0 || tokens[list]?.type !== "bullet_list_open" || tokens[list]?.level !== 0) return [];
  const end = tokens.findIndex((token, index) => index > list && token.type === "bullet_list_close" && token.level === 0);
  const lines = new Set<string>();
  for (let index = list + 1; index < end && lines.size < BUG_INDEX_MAX_FIXES; index++) {
    const item = tokens[index];
    const inline = tokens[index + 2];
    if (item?.type !== "list_item_open" || item.level !== 1 || tokens[index + 1]?.type !== "paragraph_open" ||
        inline?.type !== "inline" || inline.children?.length !== 1 || inline.children[0]?.type !== "text" ||
        tokens[index + 4]?.type !== "list_item_close") continue;
    const wording = reviewedWording(inline.children[0].content);
    if (wording !== null) lines.add(wording);
  }
  return [...lines];
}

export async function readPublicBugIndexSource(secret: Uint8Array, request: typeof fetch = fetch,
  previous: readonly number[] = []): Promise<{ issues: BugIndexSourceIssue[]; removed: number[] }> {
  const snapshot = await readGitHubIssueSnapshot(request, previous, BUG_INDEX_MAX_ISSUES / ISSUE_PAGE_LENGTH);
  const prior = new Set(previous);
  const issues: BugIndexSourceIssue[] = [];
  for (const issue of snapshot.issues) {
    if (issueHasLabel(issue, "bug-index-hide")) {
      if (prior.has(issue.number)) snapshot.removed.push(issue.number);
      continue;
    }
    const title = reviewedWording(issue.title);
    issues.push({ number: issue.number, declaredBug: issueHasLabel(issue, "bug") || BUG_DECLARATION.test(issue.title),
      titleDigest: title === null ? null : wordingDigest(secret, "title", title), updatedAt: issue.updated_at });
  }
  return { issues, removed: snapshot.removed };
}

/** Only an explicit owner review requests proposal wording, from that one issue. */
export async function readPublicBugFixes(secret: Uint8Array, number: number, request: typeof fetch = fetch):
  Promise<BugIndexFixSource | null> {
  const issue = await readSelectedGitHubIssue(number, request);
  if (issue === null || issueHasLabel(issue, "bug-index-hide")) return null;
  return { updatedAt: issue.updated_at,
    digests: publicFixLines(issue.body ?? "").map((wording) => wordingDigest(secret, "fix", wording)) };
}
