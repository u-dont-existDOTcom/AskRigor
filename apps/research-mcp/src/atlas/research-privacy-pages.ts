import { createHash } from "node:crypto";
import { RESEARCH_PRIVACY_LEVELS, type ResearchPrivacy } from "@askrigor/evidence-repository";
import { passesPageGuard } from "./page-guard.js";
import { ACCOUNT_PATH, hiddenFields, html, page, queryText, type AtlasPageReader, type SafeHtml } from "./pages.js";
import type { suggestPassages } from "./research-preview.js";

export const PRIVACY_PATH = `${ACCOUNT_PATH}/research-privacy`;
export const PREVIEW_PATH = `${PRIVACY_PATH}/preview`;
export const SELECTION_PATH = `${PRIVACY_PATH}/select`;
export const TOPIC_LIMIT = 320;

const names: Record<ResearchPrivacy, string> = { minimal: "Minimal", balanced: "Balanced", personalized: "Personalized" };

// A native range reports numbers as it moves. Keep the number-to-name key visible and read it on focus.
// Without a script, a fixed aria-valuetext would announce the saved value even after the thumb moved.
export function privacySection(level: ResearchPrivacy | undefined | null, token: (purpose: string) => string,
  planner: boolean | undefined, records: "available" | "empty" | "unavailable"): SafeHtml {
  if (level == null) return html`<h2 id="research-privacy">Research privacy</h2>
<p>${level === null ? "AskRigor couldn’t read your privacy level. Reload this page to try again."
    : "Research privacy settings are unavailable for this account."}</p>`;
  return html`<section aria-labelledby="research-privacy">
<h2 id="research-privacy">Research privacy</h2>
<form method="post" action="${PRIVACY_PATH}" autocomplete="off">
${hiddenFields(token("research-privacy"), ACCOUNT_PATH)}
<label for="privacy-level">Privacy level</label>
<p>Saved level: <strong>${names[level]}</strong></p>
<input type="range" id="privacy-level" name="level" min="1" max="3" step="1" value="${RESEARCH_PRIVACY_LEVELS.indexOf(level) + 1}"
 list="privacy-stops" aria-describedby="privacy-labels">
<datalist id="privacy-stops">${RESEARCH_PRIVACY_LEVELS.map((choice, i) =>
    html`<option value="${i + 1}" label="${names[choice]}"></option>`)}</datalist>
<div id="privacy-labels">${RESEARCH_PRIVACY_LEVELS.map((choice, i) => html`<span>${i + 1} ${names[choice]}</span>`)}</div>
<ol>
<li><strong>Minimal</strong> uses only the essentials for planning. It leaves out the source glossary.
On ordinary requests, the planner also gets no choices learned from your earlier research, even if Learn Mode is on.</li>
<li><strong>Balanced</strong> (default) lets your AI send Claude a glossary after reading a source.
It can include technical terms and definitions in your AI’s own words, up to 400 characters in total.
Even a paraphrase can reveal private details. Claude may use these words in web searches.
You can ask your AI to leave out the glossary for one question.</li>
<li><strong>Personalized</strong> also lets you privately search recent saved answers and choose passages to copy into this question.
Nothing from an earlier answer is added automatically.</li>
</ol>
<p>Only eligible development accounts use Anthropic’s Claude for planning.
${planner === false ? "This planner is off for your account." : planner === true ? "This planner is on for your account." : ""}
When it runs, Claude still receives your question and clarifications, your AI’s interpretation, revised quick answer and claims at every level.
When the planner revisits a source, AskRigor leaves out your earlier menu choices at every level.</p>
<p>Your research record, failed searches and full call log have separate storage controls.
Changing levels doesn’t grant access, start recording or change what gets stored, published or reviewed by other models.</p>
<button type="submit">Save privacy level</button>
</form>
${level !== "personalized" ? "" : html`<h3>Find related passages</h3>
${records === "unavailable" ? html`<p>Your research record is unavailable, so you can’t preview passages right now.</p>`
    : records === "empty" ? html`<p>You have no saved research to preview.</p>`
      : html`<form method="post" action="${PREVIEW_PATH}" autocomplete="off">
${hiddenFields(token("research-preview"), ACCOUNT_PATH)}
<label for="preview-topic">Topic to look for in recent saved answers</label>
<input type="text" id="preview-topic" name="topic" maxlength="${TOPIC_LIMIT}" required spellcheck="false">
<p>AskRigor looks for matching words in checked answers from the last four steps of up to ten recent finalized research records.
This can miss earlier answers and different wording. AskRigor doesn’t send your search to an AI or the web.</p>
<button type="submit" class="quiet">Preview passages</button>
</form>`}`}</section>`;
}

type Suggestions = Awaited<ReturnType<typeof suggestPassages>>;

// The selection token signs this snapshot for one session. Recompute it on submit, without storing the topic or text.
export function previewSnapshot(topic: string, suggestions: Suggestions): string {
  return createHash("sha256").update(JSON.stringify([topic, suggestions])).digest("hex");
}

function privatePage(reader: AtlasPageReader, title: string, body: SafeHtml, referrerPolicy: "same-origin" | "no-referrer"): string {
  return page({ path: null, current: "account", reader, noindex: true, referrerPolicy,
    title: `${title} | AskRigor Atlas`, description: "Private passages from your saved research.",
    body: html`<h1>${title}</h1>${body}<p><a href="${ACCOUNT_PATH}#research-privacy">Back to research privacy</a></p>` });
}

// As on the Atlas search page, use numeric entities for inert values that could look like a prohibited public link.
const privateText = (value: string) => passesPageGuard(value) ? value : queryText(value);

export function renderPreview(reader: AtlasPageReader, topic: string, suggestions: Suggestions, snapshot: string, csrf: string) {
  return privatePage(reader, "Related passages", suggestions.length === 0
    ? html`<p>No matching passages found in the recent steps checked. Other saved answers may still be relevant.</p>`
    : html`<p>Choose the passages to prepare for copying. Check for private details or outdated information before sharing.</p>
<form method="post" action="${SELECTION_PATH}" autocomplete="off">
${hiddenFields(csrf, ACCOUNT_PATH)}
<input type="hidden" name="topic" value="${privateText(topic)}">
<input type="hidden" name="snapshot" value="${snapshot}">
<ul class="finding-list">${suggestions.map(({ id, title, text }, i) => html`<li class="finding">
<label for="passage-${i}"><input type="checkbox" id="passage-${i}" name="passage" value="${id}" aria-describedby="passage-text-${i}">
<bdi class="record-text">${title}</bdi></label>
<p id="passage-text-${i}"><bdi class="record-text">${text}</bdi></p></li>`)}</ul>
<button type="submit">Prepare selected passages</button>
</form>`, "same-origin");
}

export function renderSelection(reader: AtlasPageReader, text: string) {
  return privatePage(reader, "Selected passages", html`<p>Nothing has been sent to your AI.
To use these passages for this question only, copy and paste them into your question.
Your AI will receive whatever you paste. AskRigor won’t reuse this selection automatically.</p>
<label for="selected-passages">Copy the text you want to use</label>
<textarea id="selected-passages" rows="12" readonly autocomplete="off" spellcheck="false">${privateText(text)}</textarea>`, "no-referrer");
}
