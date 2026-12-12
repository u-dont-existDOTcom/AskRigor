import { createHash } from "node:crypto";
import { html, page } from "./pages.js";
import { disputeForm } from "./person-dispute-pages.js";
import { PERSON_DISPUTE_LINK } from "./person-claims.js";
import type { GuidelineEntry } from "./guidelines/entry.js";
import { guidelineView, moneyQuestion, pathOf, memberLines, type Line } from "./guidelines/view.js";

const frame = (title: string, body: ReturnType<typeof html>) => page({ title: title + " | AskRigor Atlas",
  description: "Recommendation-level process and disclosure checks.", path: null, noindex: true, noReferrer: true, body: html`<div class="guideline-preview">${body}</div>` });
const refs = (e: GuidelineEntry, ids: string[]) => ids.map(id => {
  const s = e.sources[id]!;
  return html` <a href="#src-${id}">[${s.page}]</a>`;
});
const item = (e: GuidelineEntry, l: Line) => html`<li>${l.text}${refs(e, l.refs)}</li>`;
const categories = ["topic", "issuer", "country"] as const;
const labels = { topic: "Topic", issuer: "Issuer", country: "Country" };
const position = (v: ReturnType<typeof guidelineView>) => html`<p><strong>${v.position}</strong>
<span class="guideline-scale" aria-hidden="true">${v.step ? [1,2,3,4,5].map(n =>
  html`<i class="step-${n}">${n === v.step ? "●" : ""}</i>`) : html`<i class="step-0">?</i>`}</span></p>`;
const resultLines = (e: GuidelineEntry, v: ReturnType<typeof guidelineView>, detail = false) => html`${!v.mark ? html`<p><strong>${v.summary}</strong></p>` : ""}
${v.reasons.length ? html`<ul>${v.reasons.map(reason => html`<li>${reason}</li>`)}</ul>` : ""}
${position(v)}
${v.explanation.map(l => html`<p>${l.text}${detail ? refs(e, l.refs) : l.refs.map(id => html` <a href="${pathOf(e)}#src-${id}">[${e.sources[id]!.page}]</a>`)}</p>`)}
${v.mark ? html`<p><strong>${v.summary}</strong></p>` : ""}
<p>${v.disclaimer}</p>`;

export function renderGuidelineList(entries: readonly GuidelineEntry[], query: URLSearchParams, day: string,
  reopened: ReadonlySet<string> | undefined) {
  const filtered = entries.filter(e => categories.every(k => !query.get(k) || e[k] === query.get(k)));
  return frame("Checked guideline recommendations", html`<h1>Checked guideline recommendations</h1>
<form action="/atlas/guidelines" method="get">${categories.map(k => html`<label>${labels[k]} <select name="${k}">
<option value="">All</option>${[...new Set(entries.map(e => e[k]))].sort().map(val =>
    html`<option value="${val}"${query.get(k) === val ? html` selected` : ""}>${val}</option>`)}</select></label> `)}
<button type="submit">Filter</button></form><p>${filtered.length} recommendations</p>
${filtered.map(e => { const v = guidelineView(e, day, reopened?.has(e.slug) ?? "unavailable"); return html`<article><h2><a href="${pathOf(e)}">${e.title}</a></h2>
<p>${e.topic} · ${e.issuer} · ${e.country}</p>${resultLines(e, v)}<p>${v.dates} ${v.overdue ? "Overdue for recheck" : ""}</p></article>`; })}`);
}
export function renderGuideline(e: GuidelineEntry, day: string, reopened: boolean | "unavailable") {
  const v = guidelineView(e, day, reopened);
  return frame(e.title, html`<p><a href="/atlas/guidelines">Checked guideline recommendations</a></p>
<h1>${e.title}</h1>
${resultLines(e, v, true)}
<p>${e.issuer} · ${e.publicationDate}</p><blockquote>${v.wording}</blockquote><p>${v.dates} ${v.overdue ? html`<strong>Overdue for recheck</strong>` : ""}</p>
<p><a href="${e.url}">Original guideline</a>${refs(e, e.recommendationRefs)}</p>
${e.translation && html`<p>Translation by ${e.translation.by}: ${e.translation.text}</p>`}
<p>${v.details}</p><p>${v.applicability}</p>
<p>${moneyQuestion} <strong>${v.industry}</strong></p><p>${v.moneyBasis}</p>
<p>Did a panel member run or pay for a study weighed here? <strong>${v.ranStudy}</strong></p>
${v.sections.map(s => html`<section><h2>${s.title}</h2>${s.title === "Panel members and recusals" && e.people.length
  ? html`<table class="guideline-members"><thead><tr><th scope="col">Panel member</th><th scope="col">Role, decision and interests</th></tr></thead>
<tbody>${e.people.map(p => html`<tr><th scope="row">${p.name}</th><td><ul>${memberLines(p).map(l => item(e, l))}</ul></td></tr>`)}</tbody></table>`
  : s.lines.length ? html`<ul>${s.lines.map(l => item(e, l))}</ul>` : html`<p>No record entered.</p>`}</section>`)}
<h2>Source quotations</h2><ul>${Object.entries(e.sources).map(([id,s]) => html`<li id="src-${id}">${s.quote === null ? "" : `“${s.quote}” `}${s.access === "labelled copy" ? "Copy read at " : ""}
<a href="${s.url}">${s.page}</a>${s.makerUrl ? html` · <a href="${s.makerUrl}">Maker’s record</a>` : ""} · ${s.access} · ${s.depth} · checked ${s.date}</li>`)}</ul>
<p><a href="${pathOf(e)}/person">${PERSON_DISPUTE_LINK}</a></p>`);
}

export function guidelineSubjects(e: GuidelineEntry) {
  const subjects = e.people.flatMap(p => memberLines(p).map(l => ({ text: l.text,
    names: [p.name.normalize("NFKC").toLowerCase()] })));
  for (const note of e.widerNotes) {
    const names = e.people.filter(p => note.text.includes(p.name)).map(p => p.name.normalize("NFKC").toLowerCase());
    if (names.length) subjects.push({ text: note.text, names });
  }
  subjects.push({ text: "A missing or incorrect statement about a person on this recommendation.", names: [] });
  return subjects.map(s => ({ ...s, key: createHash("sha256").update(e.slug + "\n" + s.text).digest("hex") }));
}
export function renderGuidelineDispute(e: GuidelineEntry, token: string) {
  return frame(PERSON_DISPUTE_LINK, html`<p><a href="${pathOf(e)}">${e.title}</a></p><h1>${PERSON_DISPUTE_LINK}</h1>
<p>Your report reopens this recommendation for review. Nobody else sees your message, link or email address.
AskRigor keeps your message while the report is open. After 90 days it deletes the link and email, and deletes the message once the report is closed. It keeps the date, the sentence and what was done.</p>
${disputeForm(pathOf(e) + "/person", token, guidelineSubjects(e).map(s => ({ key: s.key, label: s.text.length > 180 ? s.text.slice(0, 179) + "…" : s.text })))}
<p>You can also write to <a href="mailto:joel@askrigor.com">joel@askrigor.com</a>.</p>`);
}
export const GUIDELINE_CSS = `
.guideline-preview select, .guideline-preview textarea, .guideline-preview input { box-sizing: border-box; max-width: 100%; }
.guideline-preview { overflow-wrap: anywhere; }
.guideline-members { width: 100%; table-layout: fixed; overflow-wrap: anywhere; }
.guideline-members td, .guideline-members th { text-align: left; }
.guideline-members th:first-child { width: 24%; } .guideline-members td ul { padding-inline-start: 1.2rem; }
.guideline-scale { display: inline-flex; vertical-align: middle; gap: 2px; }
.guideline-scale i { width: 1.4rem; line-height: 1.1; text-align: center; min-height: 1.1rem; color: #111; }
.step-0 { background: #bbb; } .step-1 { background: #df706c; } .step-2 { background: #ffa650; }
.step-3 { background: #edd765; } .step-4 { background: #b5d992; } .step-5 { background: #68ae85; }
`;
