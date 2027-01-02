import { createHash } from "node:crypto";
import type {
  ResearchRecordGroup, ResearchRecordNotice, ResearchRecordStep, ResearchRecordStore,
} from "@askrigor/evidence-repository";
import { readableResearchArguments, readableResearchStep, YOUTUBE_RECORD_RESULT_LINE } from "./research-record-result-view.js";
import { DISCONNECTED_REPLY, REGISTRATION_TIME_ORDER, registrationQuestion } from "./research-record-reconstruction.js";
import { atlasPageProblems } from "./page-guard.js";
import type { GeminiFinalCheckMode } from "../config.js";
import { ACCOUNT_PATH, FULL_CALL_LOG_DELETION_NOTICE, hiddenFields, html, page, type AtlasPageReader, type SafeHtml } from "./pages.js";

export const RECORD_PATH = "/atlas/account/research-record";
export const RECORD_ALL_DOWNLOAD_PATH = `${RECORD_PATH}/all/download`;
export const RECORD_PAGE_SIZE = 25;

export type AtlasResearchRecord = Pick<ResearchRecordStore, "setPreference" | "list" | "steps" | "exportIds" | "stepsById" |
  "deleteConfirmed" | "ungroupedTimelineIds"> & {
  isDevAccount(accountKey: string): boolean;
  readonly geminiFinalCheckMode: GeminiFinalCheckMode;
  enabled(accountKey: string): Promise<boolean>;
};

const groupPath = (id: string) => `${RECORD_PATH}/${id}`;

const appNames: Record<string, string> = {
  chatgpt: "ChatGPT", claude: "Claude", gemini: "Gemini", other: "Other app", unknown: "Unknown app",
};

// In a private record a paper reference or a video address is part of the person's own data.
// Keep it as escaped, inert text. Check the rest of the page, including all links, in the usual way.
// The pattern cannot skip a tag: only plain character data inside our fixed elements is set aside.
export function privateRecordPageProblems(rendered: string) {
  return atlasPageProblems(rendered.replace(/<(bdi|pre) class="record-text">[^<]*<\/\1>/gu, ""));
}

function firstWords(value: string, length = 100): string {
  const trimmed = value.trim().replace(/\s+/gu, " ");
  if (trimmed.length <= length) return trimmed;
  const prefix = trimmed.slice(0, length);
  return `${prefix.slice(0, prefix.lastIndexOf(" ") > 0 ? prefix.lastIndexOf(" ") : length)}…`;
}

function groupTitle(group: ResearchRecordGroup) {
  if (group.id === "ungrouped") return "Ungrouped steps";
  return group.question ? firstWords(group.question) : "Research without a recorded question";
}

export function recordDeletion(groups: ResearchRecordGroup[], scope: string) {
  const expected = groups.filter((group) => scope === "all" || group.id === scope)
    .map(({ id, stepCount }) => ({ id, stepCount })).sort((a, b) => a.id.localeCompare(b.id));
  const researches = expected.filter(({ id }) => id !== "ungrouped").length;
  const ungrouped = expected.find(({ id }) => id === "ungrouped")?.stepCount ?? 0;
  const summary = `${researches} ${researches === 1 ? "research" : "researches"}` +
    (ungrouped ? ` and ${ungrouped} ungrouped ${ungrouped === 1 ? "step" : "steps"}` : "");
  const snapshot = createHash("sha256").update(JSON.stringify(expected)).digest("hex");
  return { expected, summary, snapshot, purpose: `record-delete:${scope}:${snapshot}` };
}

function deleteForm(path: string, token: string, deletion: ReturnType<typeof recordDeletion>, label: string,
  includesNotices = false) {
  return html`<form method="post" action="${path}">
${hiddenFields(token, ACCOUNT_PATH)}
<input type="hidden" name="snapshot" value="${deletion.snapshot}">
<label><input type="checkbox" name="confirm" value="yes" required> Delete ${deletion.summary}${includesNotices ? " and any incomplete-step notices" : ""}. ${FULL_CALL_LOG_DELETION_NOTICE}</label>
<button type="submit" class="quiet">${label}</button>
</form>`;
}

export function recordSection(enabled: boolean, groups: ResearchRecordGroup[], notices: ResearchRecordNotice[],
  { isDevAccount, geminiOffersNotes, learningNotice }: { isDevAccount: boolean; geminiOffersNotes: boolean; learningNotice?: boolean },
  token: (purpose: string) => string, deletion: ReturnType<typeof recordDeletion>, hasContextOnlyTimeline: boolean): SafeHtml {
  return html`<section aria-labelledby="my-research-record">
<h2 id="my-research-record">My research record</h2>
<p>Save what your app sends to each AskRigor tool and what the tool returns, including private details.
Results of YouTube tools are never kept, here or in the call log. When a step names a YouTube video, a channel or a page of results in a tool's fields, AskRigor keeps a code in its place that can't be turned back into the original. It does the same with tool receipts that can identify a video. Your AI’s search words and notes stay, even if they contain a video address or ID. You cannot pick up such a step again from the saved record. AskRigor keeps your record
until you delete it${isDevAccount ? ". Revoking research access stops recording and keeps your saved steps."
      : " or revoke research access. Revoking research access deletes your saved steps."}
Turning this off stops recording. You can keep the steps already saved or delete them separately below.</p>
${learningNotice ? html`<p>If you let AskRigor learn from what you say later in a chat, those words are left out of this record. This covers the separate follow-up contribution, not ordinary questions or answers sent to other tool fields.</p>` : ""}
<p>AskRigor sees what your app sends in a tool call. When recording is on, your record can include a plain answer
your AI registers before the research or a draft it sends in a research note. Either can be saved even if your AI
never runs the final check. AskRigor cannot see your AI's own reasoning, the text it writes between calls, or pages
it reads with its own browser.</p>
<p>ChatGPT and Claude can include a note with a step about a conclusion, a next step, or something read outside AskRigor.
${geminiOffersNotes ? html`Gemini's tool list offers that note only with six of its tools: its two literature searches,
reading a paper in full and continuing it, and its study and review audits.` : ""} Gemini links steps with its signed run.
Without it, AskRigor cannot tell two parallel Gemini chats apart.</p>
<form method="post" action="${RECORD_PATH}/preference">
${hiddenFields(token("record-preference"), ACCOUNT_PATH)}
<label for="record-choice">Keep my research record</label>
<select name="keep" id="record-choice">
${enabled ? html`<option value="on" selected>On</option><option value="off">Off</option>` :
    html`<option value="on">On</option><option value="off" selected>Off</option>`}
</select><button type="submit" class="quiet">Save preference</button>
</form>
${enabled || groups.length || notices.length
    ? html`<p><a href="${RECORD_ALL_DOWNLOAD_PATH}" download>Download my entire research record</a></p>` : ""}
${notices.length ? html`<h3>Incomplete steps</h3><ul>${notices.map((notice) =>
    html`<li>${notice.day} (UTC) · ${notice.count} ${notice.count === 1 ? "step" : "steps"} ${notice.kind === "cut"
      ? "with only part of the call saved" : "that could not be saved"}</li>`)}</ul>` : ""}
${groups.length ? html`<ul class="finding-list">${groups.map((group) => html`<li class="finding">
<a href="${groupPath(group.id)}"><bdi class="record-text">${groupTitle(group)}</bdi></a>
<p>${group.day} (UTC) · ${appNames[group.app] ?? group.app} · ${group.stepCount} ${group.stepCount === 1 ? "step" : "steps"}${
    group.id === "ungrouped" ? " · No exact research link" :
      ` · ${group.finalized ? "Reached final check" : "No final check recorded"} · ${group.findingsSaved
        ? "Findings saved" : "No saved findings recorded"}`}</p></li>`)}</ul>` : html`<p>No steps saved.</p>`}
${hasContextOnlyTimeline ? html`<p><a href="${groupPath("ungrouped")}">View registration times</a></p>` : ""}
${groups.length || notices.length
    ? deleteForm(`${RECORD_PATH}/delete-all`, token(deletion.purpose), deletion, "Delete my entire research record", true) : ""}
</section>`;
}

function object(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function stepSummary(step: ResearchRecordStep): string {
  const args = object(step.arguments);
  const result = object(object(step.result).structuredContent);
  const data = object(result.data);
  const source = object(result.source);
  const paperOrQuery = [args.query, data.title, source.title, source.primary_identifier, result.primary_identifier,
    args.pmid, args.pmcid, args.doi, args.identifier, args.action]
    .find((value): value is string => typeof value === "string" && value.trim().length > 0);
  const pagination = object(result.pagination);
  const rawCount = object(result.raw_metadata).total_count;
  const returned = pagination.returned ?? (Array.isArray(result.data) ? result.data.length : undefined);
  const counts = [typeof returned === "number" ? `${returned} returned` : null,
    typeof rawCount === "number" ? `${rawCount} found` : null,
    Array.isArray(result.blocks) ? `${result.blocks.length} text blocks` : null];
  return [step.tool, paperOrQuery && firstWords(paperOrQuery), ...counts, step.outcome,
    step.replyDelivery === "disconnected" ? DISCONNECTED_REPLY : null, step.cut ? "Partly saved" : null]
    .filter(Boolean).join(" · ");
}

export function renderResearchRecord(groupId: string, steps: ResearchRecordStep[], offset: number, more: boolean,
  deletion: ReturnType<typeof recordDeletion>, deleteToken: string, reader: AtlasPageReader, registrationIds: ReadonlySet<string> = new Set()): string {
  const path = groupPath(groupId);
  const title = groupId === "ungrouped" ? "Ungrouped steps" : "Research steps";
  return page({
    path: null, noindex: true, noReferrer: true, current: "account", reader,
    title: `${title} | AskRigor Atlas`, description: "Steps in your private AskRigor research record.",
    body: html`<p><a href="${ACCOUNT_PATH}#my-research-record">My research record</a></p>
<h1>${title}</h1>
<p><a href="${path}/download" download>Download ${groupId === "ungrouped" ? "these steps" : "this research"} as a text file for a new chat</a></p>
<ol start="${offset + 1}">${steps.map(readableResearchStep).map((step) => registrationIds.has(step.id) ? html`<li><strong>${REGISTRATION_TIME_ORDER}</strong>
<p>${step.receivedAt} · ${appNames[step.app] ?? step.app} · <bdi class="record-text">${registrationQuestion(step) ?? "No recorded question"}</bdi></p></li>`
  : html`<li><details>
<summary><bdi class="record-text">${stepSummary(step)}</bdi></summary>
<p>${step.receivedAt} · ${appNames[step.app] ?? step.app} · ${step.route}</p>
${step.cut ? html`<p>Only part of this call was saved.</p>` : ""}
<h2>Arguments</h2><pre class="record-text">${JSON.stringify(readableResearchArguments(step.tool, step.arguments), null, 2)}</pre>
<h2>Result</h2>${step.resultOmitted === "youtube" ? html`<p>${YOUTUBE_RECORD_RESULT_LINE}</p>` : html`<pre class="record-text">${JSON.stringify(step.result, null, 2)}</pre>`}
${step.errorCode === undefined ? "" : html`<p>Error code · <bdi class="record-text">${step.errorCode}</bdi></p>`}
</details></li>`)}</ol>
<nav aria-label="Research steps">${offset === 0 ? "" :
  html`<a href="${path}?offset=${Math.max(0, offset - RECORD_PAGE_SIZE)}">Previous steps</a> `}
${more ? html`<a href="${path}?offset=${offset + steps.length}">Next steps</a>` : ""}</nav>
${groupId === "ungrouped" ? "" : html`<p>Deleting this research keeps any steps also used by another saved research.</p>`}
${deletion.expected.length ? deleteForm(`${path}/delete`, deleteToken, deletion,
    groupId === "ungrouped" ? "Delete the ungrouped steps" : "Delete this research") : ""}`,
  });
}
