import type { BugIndexChange, BugIndexItem } from "@askrigor/evidence-repository";
import {
  BUG_REPORT_INDEX_PATH as PATH, GITHUB_BUG_REPOSITORY as GITHUB, MAX_ISSUE_NUMBER, rankBugReports, searchBugReports,
} from "./bug-report-index.js";
import { escapeHtml, passesPageGuard } from "./page-guard.js";

export const MAX_BUG_PRIORITY = 9999;
export const MAX_BUG_QUERY = 300;
const REPORTS_PER_PAGE = 25;
type FormToken = (purpose: string) => string;

function positiveInteger(value: string | null, max: number): number | undefined {
  if (value === null || !/^[1-9][0-9]{0,9}$/u.test(value)) return undefined;
  const parsed = Number(value);
  return parsed <= max ? parsed : undefined;
}

export function bugIndexChangeOf(form: URLSearchParams, voter: string): BugIndexChange | undefined {
  const issue = positiveInteger(form.get("issue"), MAX_ISSUE_NUMBER);
  if (issue === undefined) return undefined;
  switch (form.get("action")) {
    case "vote": {
      const choice = form.get("vote");
      return choice === "yes" || choice === "no" ? { kind: "vote", issue, voter, voted: choice === "yes" } : undefined;
    }
    case "priority": {
      const raw = form.get("priority");
      const priority = raw === "" ? null : positiveInteger(raw, MAX_BUG_PRIORITY);
      return priority === undefined ? undefined : { kind: "priority", issue, priority };
    }
    case "review": {
      const raw = form.get("fix_for");
      const fixFor = raw === "" ? null : positiveInteger(raw, MAX_ISSUE_NUMBER);
      const title = form.get("title");
      if (fixFor === undefined || title === null || title.length > 256 || fixFor === issue ||
        (fixFor !== null && title === "") ||
        (title !== "" && (form.get("checked") !== "yes" || title.trim() === "" || /[\p{Cc}\p{Cf}]/u.test(title) ||
          !passesPageGuard(title)))) return undefined;
      return { kind: "review", issue, title: title === "" ? null : title, fixFor };
    }
    case "withdraw":
      return form.get("confirm") === "yes" ? { kind: "withdraw", issue } : undefined;
    default:
      return undefined;
  }
}

export function bugIndexFormPurpose(kind: BugIndexChange["kind"], issue?: number): string {
  return `bug-index:${kind}${kind === "vote" || kind === "priority" ? `:${issue}` : ""}`;
}

function hidden(name: string, value: string | number): string {
  return `<input type="hidden" name="${name}" value="${escapeHtml(String(value))}">`;
}

function formFields(kind: BugIndexChange["kind"], token: FormToken, issue?: number): string {
  return hidden("action", kind) + hidden("csrf", token(bugIndexFormPurpose(kind, issue))) +
    (issue === undefined ? "" : hidden("issue", issue));
}

function layout(body: string): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow">
<title>Bug reports · AskRigor</title><link rel="stylesheet" href="/atlas/atlas.css">
</head><body><header><nav aria-label="AskRigor"><a href="/atlas">AskRigor Atlas</a> ·
<a href="/atlas/account">Your account</a></nav></header><main><h1>Bug reports</h1>
${body}</main></body></html>`;
}

function link(item: BugIndexItem): string {
  const text = item.checkedTitle ?? (item.fixFor === null ? "Bug report on GitHub" : "Proposed fix on GitHub");
  return `<a href="${GITHUB}/issues/${item.issueNumber}">${escapeHtml(text)}</a> (GitHub issue #${item.issueNumber})`;
}

function voteCount(count: number): string {
  return `${count} ${count === 1 ? "vote" : "votes"}`;
}

function voteForm(item: BugIndexItem, token: FormToken): string {
  const target = item.fixFor === null ? "bug" : "fix";
  return `<form method="post" action="${PATH}">${formFields("vote", token, item.issueNumber)}
<span>${voteCount(item.votes)}.</span>
<button name="vote" value="${item.voted ? "no" : "yes"}">${item.voted ? "Remove my vote" : `Vote for this ${target}`}</button>
</form>`;
}

function priorityForm(item: BugIndexItem, token: FormToken): string {
  return `<form method="post" action="${PATH}">${formFields("priority", token, item.issueNumber)}
<label>Owner position <input type="number" name="priority" min="1" max="${MAX_BUG_PRIORITY}" value="${item.priority ?? ""}"></label>
<button>Save position</button></form>`;
}

function withdrawalForm(token: FormToken): string {
  return `<details><summary>Withdraw a report or fix</summary><form method="post" action="${PATH}">
${formFields("withdraw", token)}
<label>GitHub issue number <input type="number" name="issue" min="1" max="${MAX_ISSUE_NUMBER}" required></label>
<label><input type="checkbox" name="confirm" value="yes" required> Remove it and its votes from this index</label>
<button>Withdraw</button></form></details>`;
}

function reviewForm(token: FormToken): string {
  return `<details><summary>Review a GitHub issue</summary>
<p>Open the <a href="${GITHUB}/issues">AskRigor issues on GitHub</a> to check for unmarked bug reports and proposed fixes.</p>
<form method="post" action="${PATH}">${formFields("review", token)}
<p><label>GitHub issue number <input type="number" name="issue" min="1" max="${MAX_ISSUE_NUMBER}" required></label></p>
<p><label>Exact title from GitHub <input name="title" maxlength="256"></label>
Leave the title blank to list a bug with a neutral link.</p>
<p><label>Bug this issue proposes to fix <input type="number" name="fix_for" min="1" max="${MAX_ISSUE_NUMBER}"></label>
Leave this blank when reviewing a bug report.</p>
<p><label><input type="checkbox" name="checked" value="yes"> I checked that the title contains only software details.</label></p>
<button>Save review</button></form></details>`;
}

export function renderBugIndexUnavailable(owner: boolean, token: FormToken): string {
  return layout(`<p>AskRigor couldn't refresh the open reports. Try again shortly.</p>
${owner ? withdrawalForm(token) : ""}`);
}

export function renderBugIndex(items: BugIndexItem[], params: URLSearchParams, owner: boolean, token: FormToken): string {
  const { reports, community, disagreement } = rankBugReports(items);
  const raw = params.get("q")?.trim() ?? "";
  const query = raw.length <= MAX_BUG_QUERY ? raw : "";
  const visible = searchBugReports(reports, query);
  const last = Math.max(1, Math.ceil(visible.length / REPORTS_PER_PAGE));
  const page = positiveInteger(params.get("page"), last) ?? 1;
  const pageUrl = (number: number) => `${PATH}?${new URLSearchParams({ q: query, page: String(number) })}`;
  const communityPositions = new Map(community.map((item, index) => [item.issueNumber, index + 1]));
  const reminder = owner && disagreement !== undefined ? `<section aria-labelledby="priority-reminder">
<h2 id="priority-reminder">Your priorities differ from the votes</h2>
<p>${link(disagreement.preferred)} received ${voteCount(disagreement.preferred.votes)}.
Your order puts ${link(disagreement.earlier)} ahead of it with ${voteCount(disagreement.earlier.votes)}.</p>
</section>` : "";
  const rows = visible.slice((page - 1) * REPORTS_PER_PAGE, page * REPORTS_PER_PAGE).map((report) => `
<li value="${report.rank}"><h3>${link(report)}</h3>
<p>Community position ${communityPositions.get(report.issueNumber)}${report.priority === null ? "" : " · Owner priority"}.</p>
${voteForm(report, token)}${owner ? priorityForm(report, token) : ""}
${report.fixes.length === 0 ? "" : `<h4>Proposed fixes</h4><ul>${report.fixes.map((fix) =>
    `<li>${link(fix)}${voteForm(fix, token)}</li>`).join("")}</ul>`}</li>`).join("");
  const pages = last === 1 ? "" : `<nav aria-label="Report pages">
${page > 1 ? `<a href="${escapeHtml(pageUrl(page - 1))}">Previous page</a> · ` : ""}
Page ${page} of ${last}${page < last ? ` · <a href="${escapeHtml(pageUrl(page + 1))}">Next page</a>` : ""}</nav>`;
  return layout(`<p>Development preview. Votes guide priorities and help compare proposed fixes. A fix can go ahead at any vote total.</p>
${params.get("saved") === "yes" ? '<p role="status">Saved.</p>' : ""}
${reminder}
<form method="get" action="${PATH}"><label>Search titles or GitHub issue numbers
<input type="search" name="q" maxlength="${MAX_BUG_QUERY}" value="${escapeHtml(query)}"></label> <button>Search</button>
${query === "" ? "" : `<a href="${PATH}">Clear search</a>`}</form>
${raw.length > MAX_BUG_QUERY ? `<p>Use up to ${MAX_BUG_QUERY} characters.</p>` : ""}
<h2>Priority list</h2>
${owner ? "<p>Set a position to put a bug ahead of the vote order. Clear the field to return it to the vote order.</p>" : ""}
${rows === "" ? `<p>${query === "" ? "There are no open reports in the index." : "No reports matched this search."}</p>` :
    `<p>${visible.length} ${visible.length === 1 ? "report" : "reports"}.</p><ol>${rows}</ol>${pages}`}
${owner ? `<h2>Review reports</h2>${reviewForm(token)}${withdrawalForm(token)}` : ""}
<p>To remove your report, close it on GitHub or <a href="/privacy">contact AskRigor</a> for help.</p>`);
}
