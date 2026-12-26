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
  learning: "on" | "off" | "unavailable" | "not-offered", records: "available" | "empty" | "unavailable", revision?: string): SafeHtml | undefined {
  const learningChoice = learning === "on" || learning === "off";
  const hasPreview = records === "available";
  if (!learningChoice && !hasPreview) return undefined;
  if (level == null) return html`<h2 id="research-privacy">Research privacy</h2>
<p>${level === null ? "AskRigor couldn’t read your privacy level. Reload this page to try again."
    : "Research privacy settings are unavailable for this account."}</p>`;
  const choices = RESEARCH_PRIVACY_LEVELS.filter(choice => choice === "minimal" || (choice === "balanced" ? learningChoice : hasPreview));
  const number = (choice: ResearchPrivacy) => RESEARCH_PRIVACY_LEVELS.indexOf(choice) + 1;
  const displayed = choices.includes(level) ? level : level === "personalized" && learningChoice ? "balanced" : "minimal";
  return html`<section aria-labelledby="research-privacy">
<h2 id="research-privacy">Research privacy</h2>
<form method="post" action="${PRIVACY_PATH}" autocomplete="off">
${hiddenFields(token("research-privacy"), ACCOUNT_PATH)}
<input type="hidden" name="previous" value="${level}">
${revision === undefined ? "" : html`<input type="hidden" name="revision" value="${revision}">`}
<label for="privacy-level">Privacy level</label>
<p>Saved level: <strong>${names[level]}</strong></p>
${displayed === level ? "" : html`<p>For your account right now, ${names[level]} works like ${names[displayed]}. Your saved level changes only when you save a choice.</p>`}
<input type="range" id="privacy-level" name="level" min="1" max="${number(choices.at(-1)!)}" step="${choices.length === 2 && hasPreview ? 2 : 1}" value="${number(displayed)}"
 list="privacy-stops" aria-describedby="privacy-labels">
<datalist id="privacy-stops">${choices.map(choice =>
    html`<option value="${number(choice)}" label="${names[choice]}"></option>`)}</datalist>
<div id="privacy-labels">${choices.map(choice => html`<span>${number(choice)} ${names[choice]}</span>`)}</div>
<ul>
<li><strong>Minimal</strong> (default)${learningChoice ? " lets AskRigor keep only category totals if conversation learning is on." : " does not offer passage preview."}</li>
${learningChoice ? html`<li><strong>Balanced</strong> also lets AskRigor keep, if conversation learning is on, the name of an existing protocol rule (or no rule) and why it did not prevent the gap, from fixed choices.</li>` : ""}
${hasPreview ? html`<li><strong>Personalized</strong> ${learningChoice ? "also lets" : "lets"} you privately search recent saved answers and choose passages to copy into a future question. Nothing is added automatically.</li>` : ""}
</ul>
${learningChoice ? html`<p>With learning on at Balanced or Personalized, your AI reads a list of rule names when a follow-up changes an answer, using a little of your own AI allowance.</p>` : ""}
${learning === "off" ? html`<p>Conversation learning is off. Minimal and Balanced keep the same amount unless you turn learning on below.</p>` : ""}
${records === "empty" && learningChoice ? html`<p>You have no saved research to preview, so Personalized is not offered here.</p>` :
  records === "unavailable" && learningChoice ? html`<p>Your research record is unavailable, so passage preview is not offered here.</p>` : ""}
<p>Your full call log, research record, failed searches, shared answers, public findings and Learn Mode for earlier menu choices have separate choices. This level does not turn any of them on, grant access, or publish anything. It does not stop the AI or existing research tools from receiving the question you send them.</p>
<button type="submit">Save privacy level</button>
</form>
${level !== "personalized" || records !== "available" ? "" : html`<h3>Find related passages</h3>
<form method="post" action="${PREVIEW_PATH}" autocomplete="off">
${hiddenFields(token("research-preview"), ACCOUNT_PATH)}
<label for="preview-topic">Topic to look for in recent saved answers</label>
<input type="text" id="preview-topic" name="topic" maxlength="${TOPIC_LIMIT}" required spellcheck="false">
<p>AskRigor looks for matching words in checked answers from the last four steps of up to ten recent finalized research records.
This can miss earlier answers and different wording. AskRigor doesn’t send your search to an AI or the web.</p>
<button type="submit" class="quiet">Preview passages</button>
</form>`}</section>`;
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
