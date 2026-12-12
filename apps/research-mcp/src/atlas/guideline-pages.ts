import { createHash } from "node:crypto";
import { html, page } from "./pages.js";
import { disputeForm } from "./person-dispute-pages.js";
import { PERSON_DISPUTE_LINK } from "./person-claims.js";
import type { GuidelineEntry } from "./guidelines/entry.js";
import { INTRO, MARK_NOTE, MONEY_QUESTION, STUDY_QUESTION } from "./guidelines/derive.js";
import { EMPTY_SECTION, guidelineView, memberView, OVERDUE, PAGE_LIST, pathOf, PEOPLE_NOTE, sourceAccess, sourceDepth, type Line } from "./guidelines/view.js";

const frame = (title: string, body: ReturnType<typeof html>) => page({ title: title + " | AskRigor Atlas",
  description: "How the guideline advice was made and who was paid.", path: null, noindex: true, noReferrer: true, body: html`<div class="guideline-preview">${body}</div>` });
const refs = (e: GuidelineEntry, ids: string[]) => ids.map(id => {
  const s = e.sources[id]!;
  return html` <a href="#src-${id}">[${s.page}]</a>`;
});
const item = (e: GuidelineEntry, l: Line) => html`<li>${l.text}${refs(e, l.refs)}</li>`;
const categories = ["topic", "issuer", "country"] as const;
const labels = { topic: "Topic", issuer: "Who published the advice", country: "Country" };
const position = (v: ReturnType<typeof guidelineView>) => html`<p><strong>${v.position}</strong>
<span class="guideline-scale" aria-hidden="true">${v.step ? [1,2,3,4,5].map(n =>
  html`<i class="step-${n}">${n === v.step ? "●" : ""}</i>`) : html`<i class="step-0">?</i>`}</span></p>`;
const resultLines = (e: GuidelineEntry, v: ReturnType<typeof guidelineView>, detail = false) => html`${!v.mark ? html`<p><strong>${v.summary}</strong></p>` : ""}
${v.reasons.length ? html`<ul>${v.reasons.map(reason => html`<li>${reason}</li>`)}</ul>` : ""}
${position(v)}
${v.explanation.map(l => html`<p>${l.text}${detail ? refs(e, l.refs) : l.refs.map(id => html` <a href="${pathOf(e)}#src-${id}">[${e.sources[id]!.page}]</a>`)}</p>`)}
${v.mark ? html`<p><strong>${v.summary}</strong></p><p>${MARK_NOTE}</p>` : ""}
<p>${v.disclaimer}</p>`;

export function renderGuidelineList(entries: readonly GuidelineEntry[], query: URLSearchParams, day: string,
  reopened: ReadonlySet<string> | undefined) {
  const filtered = entries.filter(e => categories.every(k => !query.get(k) || e[k] === query.get(k)));
  return frame(PAGE_LIST, html`<h1>${PAGE_LIST}</h1><p>${INTRO}</p>
<form action="/atlas/guidelines" method="get">${categories.map(k => html`<label>${labels[k]} <select name="${k}">
<option value="">All</option>${[...new Set(entries.map(e => e[k]))].sort().map(val =>
    html`<option value="${val}"${query.get(k) === val ? html` selected` : ""}>${val}</option>`)}</select></label> `)}
<button type="submit">Filter</button></form><p>${filtered.length} recommendation${filtered.length === 1 ? "" : "s"}</p>
${filtered.map(e => { const v = guidelineView(e, day, reopened?.has(e.slug) ?? "unavailable"); return html`<article><h2><a href="${pathOf(e)}">${e.title}</a></h2>
<p>${e.topic} · ${e.issuer} · ${e.country}</p>${resultLines(e, v)}<p>${v.dates} ${v.overdue ? OVERDUE : ""}</p></article>`; })}`);
}
export function renderGuideline(e: GuidelineEntry, day: string, reopened: boolean | "unavailable") {
  const v = guidelineView(e, day, reopened);
  return frame(e.title, html`<p><a href="/atlas/guidelines">${PAGE_LIST}</a></p>
<h1>${e.title}</h1><p>${INTRO}</p>
${resultLines(e, v, true)}
<p>${e.issuer} · ${e.publicationDate}</p><blockquote>${v.wording}</blockquote><p>${v.dates} ${v.overdue ? html`<strong>${OVERDUE}</strong>` : ""}</p>
<p><a href="${e.url}">Original guideline</a>${refs(e, e.recommendationRefs)}</p>
${e.translation && html`<p>Translation by ${e.translation.by}: ${e.translation.text}</p>`}
<p>${v.details}</p><p>${v.applicability}</p>
<p>${MONEY_QUESTION} <strong>${v.industry}</strong></p><p>${v.moneyBasis}</p>
<p>${STUDY_QUESTION} <strong>${v.ranStudy}</strong></p>
${v.sections.map(s => html`<section><h2>${s.title}</h2>${"members" in s
  ? s.members.length ? html`<p>${PEOPLE_NOTE}</p>${s.members.map(m => html`<details><summary>${m.summary}</summary><ul>${m.lines.map(l => item(e, l))}</ul></details>`)}` : html`<p>${EMPTY_SECTION}</p>`
  : s.lines.length ? html`<ul>${s.lines.map(l => item(e, l))}</ul>` : html`<p>${EMPTY_SECTION}</p>`}</section>`)}
<h2>Source quotations</h2><details><summary>Read the source quotations</summary><ul>${Object.entries(e.sources).map(([id,s]) => html`<li id="src-${id}">${s.quote === null ? "" : `“${s.quote}” `}
<a href="${s.url}">${s.page}</a>${s.makerUrl ? html` · <a href="${s.makerUrl}">Publisher’s source</a>` : ""} · ${sourceAccess[s.access]} · ${sourceDepth[s.depth]} · checked ${s.date}</li>`)}</ul></details>
<p><a href="${pathOf(e)}/person">${PERSON_DISPUTE_LINK}</a></p>`);
}

export function guidelineSubjects(e: GuidelineEntry) {
  const subjects = e.people.flatMap(p => {
    const member = memberView(p);
    return [member.summary, ...member.lines.map(l => l.text)].map(text => ({
      text: text.startsWith(p.name + " — ") ? text : `${p.name} — ${text}`,
      names: [p.name.normalize("NFKC").toLowerCase()],
    }));
  });
  for (const note of e.widerNotes) {
    const names = e.people.filter(p => note.text.includes(p.name)).map(p => p.name.normalize("NFKC").toLowerCase());
    if (names.length) subjects.push({ text: note.text, names });
  }
  subjects.push({ text: "Something about a person on this page is missing or wrong.", names: [] });
  return subjects.map(s => ({ ...s, key: createHash("sha256").update(e.slug + "\n" + s.text).digest("hex") }));
}
export function renderGuidelineDispute(e: GuidelineEntry, token: string) {
  return frame(PERSON_DISPUTE_LINK, html`<p><a href="${pathOf(e)}">${e.title}</a></p><h1>${PERSON_DISPUTE_LINK}</h1>
<p>If you report an error, AskRigor will check this page again. Nobody else sees your message, link or email address.
AskRigor keeps your message while the report is open. After 90 days it deletes the link and email, and deletes the message once the report is closed. It keeps the date, the sentence and what was done.</p>
${disputeForm(pathOf(e) + "/person", token, guidelineSubjects(e).map(s => ({ key: s.key, label: s.text.length > 180 ? s.text.slice(0, 179) + "…" : s.text })))}
<p>You can also write to <a href="mailto:joel@askrigor.com">joel@askrigor.com</a>.</p>`);
}
export const GUIDELINE_CSS = `
.guideline-preview select, .guideline-preview textarea, .guideline-preview input { box-sizing: border-box; max-width: 100%; }
.guideline-preview { overflow-wrap: anywhere; }
.guideline-preview summary { padding-block: 0.3rem; cursor: pointer; }
.guideline-scale { display: inline-flex; vertical-align: middle; gap: 2px; }
.guideline-scale i { width: 1.4rem; line-height: 1.1; text-align: center; min-height: 1.1rem; color: #111; }
.step-0 { background: #bbb; } .step-1 { background: #df706c; } .step-2 { background: #ffa650; }
.step-3 { background: #edd765; } .step-4 { background: #b5d992; } .step-5 { background: #68ae85; }
`;
