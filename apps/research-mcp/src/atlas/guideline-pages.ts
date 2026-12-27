import { createHash } from "node:crypto";
import { html, page } from "./pages.js";
import { disputeForm, personDisputeReply } from "./person-dispute-pages.js";
import { PERSON_DISPUTE_LINK } from "./person-claims.js";
import type { GuidelineEntry } from "./guidelines/entry.js";
import { anonymousText, readerWords, readerTitle, readerListRow, readerEdition, READER_LIST_INTRO, READER_LIST_SCALE, READER_LIST_ASSUMPTIONS, READER_LIST_LINK_TERM, readerSummary, readerRecommendation, readerScopeLimit, colonoscopyCrossReference, readerChecked, readerDocumentRows, readerDeclarationRead, readerRegisterCoverage, readerFacts, readerPanelFacts, readerTable, readerTally, readerGaps, readerShortGaps, readerMeaning, readerScaleIntro, readerDefinitions, readerParticipationRule, readerChecks, readerCheckReason, readerLinkReasons, readerLinkDefinitions, READER_CHECKS_INTRO } from "./guidelines/reader-first.js";
import { firstResult, firstCompleteness, firstOpenSteps, firstStepAssumptions, firstCheckAssumptions, FIRST_SCALE, FIRST_SCALE_DEFINITIONS, firstScaleKey, firstWho, readerLinkNotes, firstEarlier, firstDocumentCount, readerDateLabel, firstMoves, firstListFact, firstListParticipation, firstParticipation } from "./guidelines/reader-rebuild.js";
import { MARK, MARK_NOTE, MISSING_WORDING } from "./guidelines/derive.js";
import { aboutCopy, CHECK_RESULT_NOTE, LINK_NOTE, listAboutCopy, listTwelveCopy, REPORTING_YEARS, timingRuleCopy, ownershipRuleCopy, SCALE, SCALE_INTRO, SCALE_TITLE, UNKNOWN, methodNote, methodNoteFor, OUTCOME, STATEMENTS } from "./guidelines/reader-copy.js";
import { COMPARISON_COLUMNS, COMPARISON_NOTE, COMPARISON_TITLE, comparisons, datesInWords, EMPTY_SECTION, guidelineView, memberView, registerPaymentGroups, markExplanation, OVERDUE, PAGE_LIST, pathOf, sourceAccess, sourceDepth, sourceLead, votingRuleApplies, TOTALS_NOTE, GUIDELINE_HOLDS, type Line } from "./guidelines/view.js";

const frame = (title: string, body: ReturnType<typeof html>) => page({ title: title + " | AskRigor Atlas",
  description: "How the guideline advice was made and what links were recorded.", path: null, noindex: true, noReferrer: true, body: html`<div class="guideline-preview">${body}</div>` });
const sourceLabel = (s: string) => s.replace("CMS Open Payments API queries", "searches of CMS Open Payments").replace(/CMS Open Payments(?! \(the US government|, the US government)/gu,"CMS Open Payments (the US government register of payments from health companies)")
  .replace("Medicines Australia, healthcare professional payments", "Medicines Australia (payments from drug companies to health professionals)")
  .replace("UK Disclosure, health professional search", "Disclosure UK (a public list of payments reported by drug companies), health professional search")
  .replace("Contributors, PW and XL", "Pu Wang — Contributors, PW and XL")
  .replace("DW (Daniel G Wootton)", "Daniel G Wootton (DW)");
export function guidelineSources(e: GuidelineEntry, ids: string[]) {
  const unique = [...new Set(ids)];
  return unique.length ? html`<details class="guideline-sources"><summary>Source references (${unique.length})</summary><ul>${unique.map(id =>
    html`
<li><a href="#src-${id}">${sourceLabel(e.sources[id]!.page)}</a></li>`)}</ul></details>` : html``;
}
const item = (e: GuidelineEntry, l: Line) => html`
<li>${l.text}${guidelineSources(e, l.refs)}</li>`;
const categories = ["topic", "issuer", "country"] as const;
const labels = { topic: "Topic", issuer: "Who published the advice", country: "Country" };
const NO_STEP = UNKNOWN + ". No step assigned.";
export const stepTitle = (n: number, copy: Copy = publicCopy) => n ? `Step ${n} · ${copy("scale-" + (n - 1)).split(" — ")[0]}` : NO_STEP;
export function scale(selected?: number, copy: Copy = publicCopy) {
  return html`<ol class="guideline-scale">${SCALE.map((label, i) => html`<li>Step ${i + 1}: ${copy("scale-" + i)}${selected === i + 1
    ? html` <strong class="step-${i + 1}">${copy("stepResult")}</strong>` : ""}</li>`)}</ol>${""}`;
}
type View = ReturnType<typeof guidelineView>;
// Shared editorial copy is reviewed once, separately from evidence and per-page results.
// The fingerprint render substitutes stable identifiers at these explicit interpolation
// sites only. It never searches or replaces quotations or entry data.
const sharedCopy = () => ({
  about: aboutCopy(), period: REPORTING_YEARS, timing: timingRuleCopy(),
  ownership: ownershipRuleCopy(), method: methodNoteFor(false), practiceMethod: methodNoteFor(true),
  link: LINK_NOTE, totals: TOTALS_NOTE, checks: CHECK_RESULT_NOTE,
  scaleTitle: SCALE_TITLE, scaleIntro: SCALE_INTRO,
  firstAbout: "AskRigor checks public records of payments, research and other roles, and how advice was made.",
  operator: "AskRigor is a product operated by Mayan Roots LLC.",
  firstStep: "The step describes links, not advice quality or whether to follow it.",
  firstScaleOrder: "Step 1 means greatest concern about links, step 5 least.",
  fundingCaveat: "This does not show that the funder changed the advice.",
  firstChecks: READER_CHECKS_INTRO(), missingWording: MISSING_WORDING,
  resultLabel: "What the records show", completenessLabel: "How complete the records are",
  fullPage: "Full page", checking: "When records were last checked", noGaps: "No recorded gaps.",
  currentResult: "Current result", stepResult: "This recommendation’s step",
  moreDetail: "More detail", fullRecord: "The full record",
  mark: MARK, markNote: MARK_NOTE, overdue: OVERDUE,
  lastCheck: "Last recorded link or record check:", checkLimit: "This was not a recheck of every source.",
  ...Object.fromEntries(SCALE.map((t,i) => ["scale-" + i,t])),
  ...Object.fromEntries(FIRST_SCALE.map((row,i) => ["first-scale-" + i,row.text])),
  ...Object.fromEntries(FIRST_SCALE_DEFINITIONS.map((t,i) => ["first-definition-" + i,t])),
  ...Object.fromEntries(readerDefinitions.map((t,i) => ["definition-" + i,t])),
});
type Copy = (key: string) => string;
const publicCopy: Copy = key => {
  const value = (sharedCopy() as Record<string,string>)[key];
  if (value === undefined) throw new Error("Unknown shared guideline copy: " + key);
  return value;
};
const fingerprintCopy: Copy = key => "[shared:" + key + "]";
const checkCaveat = (c: View["checks"][number], copy: Copy) =>
  c.statement === STATEMENTS.funding && c.outcome === OUTCOME.unmet ? " " + copy("fundingCaveat") : "";
const methodKey = (e: GuidelineEntry) => methodNote([e]) === methodNoteFor(true) ? "practiceMethod" : "method";

function mark(v: View, copy: Copy = publicCopy) {
  return v.mark ? html`<p><strong>${copy("mark")}</strong></p><p>${copy("markNote")}</p>` : v.hold ? html`<p>${v.hold}</p>` : html``;
}
function witnessList(e: GuidelineEntry, v: View, copy: Copy = publicCopy) {
  const n = v.witnesses.length;
  if (!n) return html`<p>${v.step ? "AskRigor checked the panel members and funders listed below." : "AskRigor could not place this recommendation on the scale. The full record below shows what could be checked."}</p><p>${copy("link")}</p>`;
  const funders = v.witnesses.filter(w => w.role === "Guideline funder").length;
  const count = [n > funders && `${n - funders} panel member${n - funders === 1 ? "" : "s"}`,
    funders > 0 && `${funders} funder${funders === 1 ? "" : "s"}`].filter(Boolean).join(" and ");
  const list = (rows: View["witnesses"]) => html`<ul>${rows.map(w => html`
<li><strong>${w.name}</strong> — ${w.role}. ${w.text} ${w.action}${guidelineSources(e, w.refs)}</li>`)}</ul>`;
  return html`<p>${count}.</p>${list(v.witnesses.slice(0, 3))}${n > 3
    ? html`<details><summary>Show ${n - 3} more</summary>${list(v.witnesses.slice(3))}</details>` : ""}<p>${copy("link")}</p>`;
}
// Some public registers supply rows, not narrative quotations. Show every original
// field and value as a labelled record; ordinary quotations remain verbatim.
function sourceRows(quote: string): Record<string, string>[] | undefined {
  if (!/^[\s]*[\[{]/u.test(quote)) return;
  let parsed: unknown;
  try { parsed = JSON.parse(quote); }
  catch { try { parsed = JSON.parse("[" + quote + "]"); } catch { return; } }
  const rows = Array.isArray(parsed) ? parsed : [parsed];
  if (!rows.length || !rows.every(row => row !== null && typeof row === "object" && !Array.isArray(row)
    && Object.values(row).every(value => typeof value === "string"))) return;
  return rows as Record<string, string>[];
}
const sourceFields: Record<string, string> = {
  record_id: "Record identifier", covered_recipient_first_name: "Recipient first name",
  covered_recipient_middle_name: "Recipient middle name", covered_recipient_last_name: "Recipient last name",
  covered_recipient_npi: "Recipient professional identifier", covered_recipient_specialty_1: "Recipient specialty",
  recipient_city: "Recipient city", recipient_state: "Recipient state",
  applicable_manufacturer_or_applicable_gpo_making_payment_name: "Company reporting the payment",
  total_amount_of_payment_usdollars: "Amount in US dollars", date_of_payment: "Payment date",
  nature_of_payment_or_transfer_of_value: "Type of payment or benefit",
  third_party_payment_recipient_indicator: "Third-party recipient indicator",
  third_party_equals_covered_recipient_indicator: "Third party is the listed recipient",
  product_category_or_therapeutic_area_1: "Product category or therapeutic area",
};
const fieldLabel = (field: string) => sourceFields[field.toLowerCase()]
  ?? field.replace(/^name_of_drug_or_biological_or_device_or_medical_supply_(\d+)$/iu, "Product $1").replaceAll("_", " ").replace(/^./u, c => c.toUpperCase());
function sourceQuotation(e: GuidelineEntry, id: string, quote: string) {
  const records = sourceRows(quote);
  // Structured payment extracts may be recorded while identity is unresolved.
  // Attribution comes from a member's recorded link, not a manually maintained flag.
  if (records && !e.people.some(member => member.ties.some(tie => tie.refs.includes(id))))
    return html`<p>Payment row not attributed to the panel member; its fields are not displayed. Record under the same name.</p>`;
  if (e.sources[id]?.memberRecord === "outside" && !e.people.some(member =>
    member.memberMatches?.some(match => match.records.includes(id)) && member.ties.some(tie => tie.refs.includes(id))))
    return html`<p>Record under the same name; not attributed to the panel member.</p>`;
  return records
    ? html`<details><summary>Read source record${records.length === 1 ? "" : "s"} (${records.length})</summary>${sourceLead(e, id)}:${records.map(row =>
      html`<dl class="guideline-source-record">${Object.entries(row).map(([key, value]) => html`<dt data-field="${key}">${fieldLabel(key)}</dt><dd>${value === "" ? "Empty field" : value}</dd>`)}</dl>`)}</details>`
    : html`<details><summary>Read quotation</summary>${sourceLead(e, id)}: <q>${quote}</q></details>`;
}
type ReportHistory = readonly {date:string; text:string}[];
export function recordSections(e: GuidelineEntry, v: View, copy: Copy = publicCopy, reportHistory: ReportHistory = []) {
  const money = v.moneyCoverage;
  const members = e.people.map(p => ({ person: p, ...memberView(e, p, v.step, true) }));
  // The two leading member lines carry participation and withdrawal evidence.
  // Consolidate identical pairs, retaining which people and original sources they cover.
  const groups = new Map<string, typeof members>();
  const participationKey = (m: typeof members[number]) => JSON.stringify([...(votingRuleApplies(e, m.person) ? [m.person.name] : []), ...m.lines.slice(0, 2).map(l => l.text)]);
  for (const m of members) {
    const key = participationKey(m);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(m);
  }
  const shared = [...groups.values()].filter(group => group.length > 1);
  const sharedRecord = html`${shared.map(group => html`<p><strong>${group.length === members.length
    ? "Every listed member shares this participation record."
    : `${group.length} listed members share this participation record: ${group.map(m => m.person.name).join(", ")}.`}</strong></p>
<ul>${group[0]!.lines.slice(0, 2).map((l, i) => item(e, { text: l.text, refs: group.flatMap(m => m.lines[i]!.refs) }))}</ul>`)}`;
  return [
    { title: "About this recommendation", body: html`<p>${v.details}</p><p>${v.applicability}</p><p>${v.dates} ${v.overdue ? copy("overdue") : ""}</p><p><a href="${e.url}">Original guideline</a></p>` },
    { title: e.coverage.roster.complete ? "Every panel member and their reported links" : "Panel members AskRigor could identify, and their reported links", body: html`<p>${money.text}</p>${guidelineSources(e, money.refs)}
${v.paymentRecordNote ? html`<p>${v.paymentRecordNote}</p>` : ""}${v.hasPaymentTotals ? html`<p>${copy("totals")}</p>` : ""}${sharedRecord}${members.length ? members.map(m => {
      const grouped = groups.get(participationKey(m))!.length > 1;
      return html`<details><summary>${m.summary}</summary><ul>${grouped ? item(e, {text: "See the shared participation record above.", refs: m.person.refs}) : ""}${m.lines.slice(grouped ? 2 : 0).map(l => item(e, l))}</ul>${registerPaymentGroups(e,m.person).map(g=>html`<p>${g.summary.text}${guidelineSources(e,g.summary.refs)}</p><details><summary>Individual register records (${g.records.length})</summary><ul>${g.details.map(l=>item(e,l))}</ul></details>`)}</details>`;
    }) : html`<p>${EMPTY_SECTION}</p>`}` },
    ...v.sections.filter(s => s.lines.length).map(s => ({ title: s.title, body: html`<ul>${s.lines.map(l => item(e, l))}</ul>` })),
    ...(reportHistory.length ? [{ title: "Report history", body: html`<ul>${reportHistory.map(r=>html`<li>${datesInWords(r.date)} — ${r.text}</li>`)}</ul>` }] : []),
    { title: "Every source", body: html`<ul>${Object.entries(e.sources).map(([id,s]) => html`
<li id="src-${id}"><a href="${s.url}">${sourceLabel(s.page)}</a>${s.makerUrl ? html` · <a href="${s.makerUrl}">Publisher’s source</a>` : ""} · ${sourceAccess[s.access]} · ${sourceDepth[s.depth]} · checked ${datesInWords(s.date)}${s.quote === null ? "" : sourceQuotation(e, id, s.quote)}</li>`)}</ul>` },
  ];
}
function listEvidence(e: GuidelineEntry, l: Line) {
  return html`${l.text}${l.refs.length ? html` ${l.refs.map(id => html`<a href="${pathOf(e)}#src-${id}">Source</a> `)}` : ""}`;
}
function twoResults(v: View, copy: Copy = publicCopy) {
  return html`<div class="guideline-results"><p><strong>${copy("resultLabel")}</strong> — <span class="${v.step ? "step-" + v.step : "step-0"}">${v.step ? stepTitle(v.step, copy) : v.recordResult}</span></p><p><strong>${copy("completenessLabel")}</strong> — ${v.completeness}</p></div>`;
}
export function readerSections(e: GuidelineEntry, v: View, copy: Copy = publicCopy) {
  return [
    { title: "What the guideline says", body: html`<p>${readerRecommendation(e,v)[0]!.text}</p><p>${v.advice}</p>${readerScopeLimit(e).map(l=>html`<p>${l.text}${guidelineSources(e,l.refs)}</p>`)}<p>${readerRecommendation(e,v)[2]!.text}</p>${colonoscopyCrossReference(e).length?html`<p>${readerRecommendation(e,v)[3]!.text}</p>${colonoscopyCrossReference(e).map(l=>html`<p>${l.text}${guidelineSources(e,l.refs)}</p>`)}`:""}${e.wording ? html`<blockquote>${e.wording}</blockquote>${v.gloss ? html`<p>${v.gloss}</p>` : ""}${guidelineSources(e, e.recommendationRefs)}` : html`<p>${copy("missingWording")}</p>`}
${e.translation && html`<p>Translation by ${e.translation.by}: ${e.translation.text}</p>`}` },
    { title: "What did AskRigor check?", body: html`<p>${copy("about")}</p><p>${copy("period")} ${copy("timing")}</p><p>${copy(methodKey(e))}</p><p>${v.reportingPeriod.text}</p>${guidelineSources(e, v.reportingPeriod.refs)}` },
    { title: "Earlier positions", body: html`<ul>${v.earlierLines.map(l => item(e,l))}</ul>` },
    { title: "Links the records show", body: html`<ul>${v.readerEvidence.known.map(l => item(e, l))}</ul><p>${copy("link")}</p>` },
    { title: "What could not be checked", body: html`<ul>${v.readerEvidence.gaps.map(l => item(e, l))}</ul>` },
    { title: copy("scaleTitle"), body: html`<p>${copy("scaleIntro")} ${copy("ownership")}</p>${twoResults(v, copy)}${scale(v.step || undefined, copy)}<p><strong>${v.headline.text}</strong></p>${v.assumptionLines.length ? html`<p><strong>Assumptions for this step</strong></p><ul>${v.assumptionLines.map(l => item(e,l))}</ul>` : ""}${v.unplacedLines.length ? html`<ul>${v.unplacedLines.map(l => item(e,l))}</ul>` : ""}${guidelineSources(e, v.headline.refs)}${v.possibleHigherStep ? html`<p><strong>${v.possibleHigherStep.text}</strong></p>${guidelineSources(e, v.possibleHigherStep.refs)}` : ""}` },
    { title: v.step === 0 ? "Why the records leave the step uncertain" : v.step === 5 ? "Whose records were checked?" : "Whose links explain this step?", body: html`${witnessList(e, v, copy)}` },
    { title: "12 checks on how the advice was made", body: html`<p>${copy("checks")}</p><p>${v.summary}</p><ol class="guideline-checks">${v.checks.map((c, i) =>
      html`
<li><strong>${c.outcome}</strong> — <em>${c.statement}</em> ${c.text}${checkCaveat(c,copy)}${guidelineSources(e, c.refs)}${i === 0 && v.checkAssumptionLines.length ? html`<p><strong>Assumptions for the first check</strong></p><ul>${v.checkAssumptionLines.map(l => item(e,l))}</ul>` : ""}</li>`)}</ol>` },
  ];
}
const visibleItem = (e: GuidelineEntry, l: Line) => item(e,{...l,text:anonymousText(e,l.text)});
function visibleFacts(e: GuidelineEntry, v: View, words:(text:string)=>string, copy: Copy = publicCopy) {
  const table=readerTable(e,v.step), tally=readerTally(e);
  return html`<ul>${tally.lines.map(l=>visibleItem(e,{...l,text:words(l.text)}))}</ul><p>${words(copy("period").replace("the guideline maker",e.issuer))}</p><p>${words(v.reportingPeriod.text)}${guidelineSources(e,v.reportingPeriod.refs)}</p>
${table.length?html`${readerLinkDefinitions.map((t,i)=>html`<p>${copy("definition-" + i)}</p>`)}<p>${table.some(r=>r.source.includes("Individual interest form"))?"Form means individual interest form.":""} Payment rows report personal payments.</p><div class="guideline-table-scroll"><table class="guideline-link-table"><thead><tr><th scope="col">Row</th><th scope="col">Members</th><th scope="col">Link</th><th scope="col">Record and timing</th><th scope="col">Companies and organizations</th><th scope="col">Outcome</th></tr></thead><tbody>${table.map(r=>html`<tr id="link-${r.letter}"><th scope="row">${r.letter}</th><td>${r.members}</td><td>${words(r.kind)}</td><td>${r.source}${r.timing?"; "+r.timing:""}<ul>${[...new Set(r.rows.map(({t})=>readerDateLabel(t)))].map(d=>html`<li>${datesInWords(d)}</li>`)}</ul></td><td>${words(anonymousText(e,r.companyText))}</td><td>${words(r.outcome.sentence)}${guidelineSources(e,r.refs)}${readerLinkNotes(e,v,r.rows).map(l=>html`<p>${words(anonymousText(e,l.text))}${guidelineSources(e,l.refs)}</p>`)}</td></tr>`)}</tbody></table></div><p>Members may appear in several rows; the tally counts each once.</p>`:html`<p>No links found in the records checked for the ${e.coverage.roster.complete?"listed":"identified"} ${e.people.length===1?"member":"members"}.</p>`}
`;
}
export function firstViewScale(v?:View, copy: Copy = publicCopy) {
  const key=v?firstScaleKey(v):undefined;
  return html`<p>${copy("firstScaleOrder")}</p>${FIRST_SCALE_DEFINITIONS.slice(0,2).map((t,i)=>html`<p>${copy("first-definition-" + i)}</p>`)}<ol class="guideline-scale first-view-scale">${FIRST_SCALE.map((row,i)=>html`<li data-result="${row.key}"${key===row.key?html` aria-current="true"`:""}>${copy("first-scale-" + i)}${key===row.key?html` <strong class="${v?.step?"step-"+v.step:"step-0"}">${copy("currentResult")}</strong>`:""}</li>`)}</ol>${FIRST_SCALE_DEFINITIONS.slice(2).map((t,i)=>html`<p>${copy("first-definition-" + (i+2))}</p>`)}`;
}
function firstSections(e: GuidelineEntry, v: View, foldReasons:boolean, copy: Copy = publicCopy) {
  const words=readerWords(e);words(e.title);
  const displayItem=(l:Line)=>visibleItem(e,{...l,text:words(l.text)});
  const paragraph=(l:Line)=>html`<p>${words(anonymousText(e,l.text))}${guidelineSources(e,l.refs)}</p>`;
  return [
    { title:"What the guideline says", body:html`<p>${words(e.issuer)}, ${readerEdition(e)}.</p>${[...readerRecommendation(e,v).slice(1,2),...readerScopeLimit(e),...readerRecommendation(e,v).slice(2),...colonoscopyCrossReference(e)].map(paragraph)}${e.wording?html`<details><summary>Read the recommendation’s exact wording</summary><blockquote>${e.wording}</blockquote>${guidelineSources(e,e.recommendationRefs)}</details>`:html`<p>${copy("missingWording")}</p>`}${e.translation?html`<p>Translation by ${e.translation.by}: ${e.translation.text}</p>`:""}` },
    { title:"What this page is", body:html`<p>${copy("firstAbout")} ${copy("link")}</p><p><a href="/terms/">${copy("operator")}</a></p>` },
    { title:"The result", body:html`<p>${copy("firstStep")}</p><div class="guideline-results"><p><strong>${copy("resultLabel")}:</strong> ${firstResult(e,v)}</p><p><strong>${copy("completenessLabel")}:</strong> ${firstCompleteness(e,v)}</p></div>${firstParticipation(e,v).map(paragraph)}${firstStepAssumptions(v).map(paragraph)}${firstOpenSteps(e,v).map(paragraph)}` },
    { title:"The scale", body:firstViewScale(v, copy) },
    { title:"Who the result rests on", body:html`${firstWho(e,v).map(paragraph)}<details class="guideline-full-link-table"><summary>All recorded links, in a table</summary>${visibleFacts(e,v,words,copy)}</details>` },
    { title:"Earlier positions", body:html`${firstEarlier(e,v).map(paragraph)}` },
    { title:"What AskRigor checked", body:html`<p>${copy("lastCheck")} ${datesInWords(e.checked)}. ${copy("checkLimit")}</p>${paragraph(readerDeclarationRead(e))}${paragraph(firstDocumentCount(e))}${e.declarationRecordKind!=="published list"&&e.people.some(p=>p.declarationRead==="yes")?html`<p>One document may contain several forms.</p>`:""}<details><summary>Documents read and why (${readerDocumentRows(e).length})</summary><ul>${readerDocumentRows(e).map(l=>visibleItem(e,l))}${readerRegisterCoverage(e).map(l=>visibleItem(e,l))}</ul></details>` },
    { title:"What could not be checked", body:html`${readerShortGaps(e).map(g=>html`<p><strong>${g.heading}</strong></p><ul>${g.lines.map(displayItem)}</ul>`)}` },
    { title:"What would change the result", body:html`<details><summary>Read all conditions that could change the result</summary><ul>${firstMoves(e,v).map(displayItem)}</ul></details><details><summary>Detailed timing and company-role rules</summary>${readerDefinitions.slice(2).map((t,i)=>html`<p>${copy("definition-" + (i+2))}</p>`)}</details>` },
    { title:"The 12 checks", body:html`<p>${copy("firstChecks")}</p>${e.processCheckDate?html`<p>Ten process checks judged ${datesInWords(e.processCheckDate)}.</p>`:""}<ol class="guideline-checks">${v.checks.map((c,i)=>html`<li><strong>${c.outcome}</strong> — ${c.statement} ${foldReasons&&i>0?html`<details><summary>Read the reason</summary><p>${words(anonymousText(e,c.text))}${checkCaveat(c,copy)}${guidelineSources(e,c.refs)}</p></details>`:html`${words(anonymousText(e,c.text))}${checkCaveat(c,copy)}${guidelineSources(e,c.refs)}`}${i===0?firstCheckAssumptions(v).map(paragraph):""}</li>`)}</ol>${mark(v,copy)}` },
  ];
}
// The budget uses the closed-fold projection; source-reference summary labels
// are excluded, exactly as in the existing compact-reader test.
export function firstViewWordCount(markup:string) {
  let depth=0, summary=false, source=false, text="";
  for(const part of markup.split(/(<[^>]*>)/gu)){
    if(part.startsWith("<details")){depth++;if(depth===1)source=part.includes('class="guideline-sources"');continue;}
    if(part==="</details>"){depth--;if(!depth)source=false;continue;}
    if(part==="<summary>"){summary=depth===1;continue;}
    if(part==="</summary>"){if(summary&&!source)text+=" ";summary=false;continue;}
    if(depth&&(!summary||source))continue;
    if(part.startsWith("<")){if(/^<\/?(?:p|li|h[1-4]|section|tr|td|th|ul|ol)\b/u.test(part))text+=" ";}
    else text+=part.replaceAll("&amp;","&").replaceAll("&quot;",'"').replaceAll("&#39;","'").replaceAll("&lt;","<").replaceAll("&gt;",">");
  }
  return (text.match(/[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]+)*/gu)??[]).length;
}
export function readerFirstSections(e: GuidelineEntry,v: View) {
  const full=firstSections(e,v,false);
  const markup=readerTitle(e)+" "+full.map(s=>s.title+" "+s.body.value).join(" ");
  // The pneumonia page already needed compact reasons at the accepted baseline.
  return firstViewWordCount(markup)>(e.slug==="nice-pneumonia-early-discharge-2025"?1620:1800)?firstSections(e,v,true):full;
}
export function moreDetail(e: GuidelineEntry,v: View, copy: Copy = publicCopy, reportHistory: ReportHistory = []) {
  return html`<details><summary>${copy("moreDetail")}</summary>
${readerSections(e,v,copy).map(s=>html`<section><h3>${s.title}</h3>${s.body}</section>`)}
<section><h3>${copy("fullRecord")}</h3>${recordSections(e,v,copy,reportHistory).map(s=>html`<section><h4>${s.title}</h4>${s.body}</section>`)}</section>

</details>`;
}
export function readerListIntro(copy: Copy = publicCopy) {
  return html`${READER_LIST_INTRO.map(t=>html`<p>${t}</p>`)}<p><a href="/terms/">${copy("operator")}</a></p><h2>How to read the result</h2><p>${copy("firstStep")}</p><details><summary>Full scale and counting rules</summary>${firstViewScale(undefined,copy)}<ul>${READER_LIST_ASSUMPTIONS.map(t=>html`<li>${t}</li>`)}</ul></details>`;
}
export function readerListArticle(e:GuidelineEntry,v:View,href:string, copy: Copy = publicCopy) {
  const row=readerListRow(e,v), words=readerWords(e);
  return html`<article><h2>${words(row.title)}</h2><p class="guideline-list-maker">${words(row.maker)} · ${row.year}</p><p class="guideline-list-advice">${words(row.advice)}</p>${[...readerScopeLimit(e),...colonoscopyCrossReference(e)].map(l=>html`<p>${words(l.text)}</p>`)}
<p>${copy("firstStep")}</p><div class="guideline-results"><p><strong>${copy("resultLabel")}:</strong> ${words(firstListFact(e,v))}</p><p>${firstCompleteness(e,v,true)}</p></div>${firstStepAssumptions(v).map(l=>html`<p>${l.text}</p>`)}${firstListParticipation(e,v)?html`<p>${firstListParticipation(e,v)}</p>`:""}<p><a href="${href}">${copy("fullPage")}</a></p><details><summary>${copy("checking")}</summary><p>${copy("lastCheck")} ${row.checked}. ${copy("checkLimit")}</p>${e.processCheckDate?html`<p>Ten process checks judged ${datesInWords(e.processCheckDate)}.</p>`:""}<p>${words(row.forms)} ${row.gaps}</p>${firstParticipation(e,v).filter(l=>l.text.startsWith("Without counting ")).map(l=>html`<p>${l.text}</p>`)}</details></article>`;
}
export function readerListMethod(entries:readonly GuidelineEntry[],views:View[], copy: Copy = publicCopy) {
  const showMarks=views.some(v=>v.mark);
  const markNotice=showMarks?markExplanation(views):"";
  const rows=comparisons(entries);
  const columns=showMarks?COMPARISON_COLUMNS:[COMPARISON_COLUMNS[0]!,COMPARISON_COLUMNS[2]!,COMPARISON_COLUMNS[4]!];
  const visibleRows=showMarks?rows:rows.slice(0,2).map(([title,,step,,uncertain])=>[title,step,uncertain]);
  const note=showMarks?COMPARISON_NOTE:"This comparison asks what would change if one calculation rule changed, not which recommendation is better. Each row changes one rule at a time. The change column counts recommendations whose step changes, not changes to individual checks or links. A zero does not mean there were no links or changes to checks. The last column counts recommendations with no assigned step or an unanswered payment or study-role check under either rule.";
  return html`<details><summary>How these results are worked out</summary><p>${listAboutCopy()}</p><p>${copy("period")} ${copy("timing")}</p><p>${listTwelveCopy()}</p><p>${methodNote(entries)}</p><p>${copy("ownership")}</p><p>Earlier positions are shown separately on detail pages.</p>${markNotice?html`<p>${markNotice}</p>`:""}${views.some(v=>v.mark||v.hold)?html`<ul>${entries.flatMap((e,i)=>views[i]!.mark||views[i]!.hold?[html`<li>${readerTitle(e)}: ${mark(views[i]!)}</li>`]:[])}</ul>`:""}
${entries.length?html`<h2>${COMPARISON_TITLE}</h2><p>${note}</p>
<div class="guideline-table-scroll"><table><thead><tr>${columns.map(h=>html`<th scope="col">${h}</th>`)}</tr></thead><tbody>
${visibleRows.map(([title,...counts])=>html`<tr><th scope="row">${title}</th>${counts.map(n=>html`<td>${n}</td>`)}</tr>`)}</tbody></table></div>`:""}</details>`;

}
export function renderGuidelineList(entries: readonly GuidelineEntry[], query: URLSearchParams, day: string,
  reopened: ReadonlySet<string> | undefined) {
  const filtered = entries.filter(e => categories.every(k => !query.get(k) || e[k] === query.get(k)));
  const rows = filtered.map(e => ({ e, v: guidelineView(e, day, reopened?.has(e.slug) ?? "unavailable") }));
  return frame(PAGE_LIST, html`<h1>${PAGE_LIST}</h1>${readerListIntro()}
<form action="/atlas/guidelines" method="get">${categories.map(k => html`<label>${labels[k]} <select name="${k}">
<option value="">All</option>${[...new Set(entries.map(e => e[k]))].sort().map(val =>
    html`<option value="${val}"${query.get(k) === val ? html` selected` : ""}>${val}</option>`)}</select></label> `)}
<button type="submit">Filter</button></form><p>${filtered.length} recommendation${filtered.length === 1 ? "" : "s"}</p>
${rows.map(({e,v})=>readerListArticle(e,v,pathOf(e)))}
${readerListMethod(filtered,rows.map(r=>r.v))}`);
}
export function renderGuideline(e: GuidelineEntry, day: string, reopened: boolean | "unavailable", reportHistory: ReportHistory = []) {
  const v = guidelineView(e, day, reopened);
  return frame(readerTitle(e), html`<p><a href="/atlas/guidelines">${PAGE_LIST}</a></p><h1>${readerTitle(e)}</h1>
${readerFirstSections(e, v).map(s => html`<section><h2>${s.title}</h2>${s.body}</section>`)}
${moreDetail(e,v,publicCopy,reportHistory)}
<p><a href="${pathOf(e)}/person">${PERSON_DISPUTE_LINK}</a></p>`);
}

const GENERAL_REPORT = "Something about a person on this page is missing or wrong.";
export function guidelineSubjects(e: GuidelineEntry) {
  const view = guidelineView(e, e.checked);
  const subjects = e.people.flatMap(p => {
    const member = memberView(e, p, view.step);
    return [member.summary, ...member.lines.map(l => l.text)].map(text => ({
      text: text.startsWith(p.name + " — ") ? text : `${p.name} — ${text}`,
      names: [p.name.normalize("NFKC").toLowerCase()],
    }));
  });
  for (const w of view.witnesses) {
    subjects.push({ text: w.name + " — " + w.text + " " + w.action, names: [w.name.normalize("NFKC").toLowerCase()] });
  }
  for (const note of e.widerNotes) {
    const names = e.people.filter(p => note.text.includes(p.name)).map(p => p.name.normalize("NFKC").toLowerCase());
    if (names.length) subjects.push({ text: note.text, names });
  }
  subjects.unshift({ text: GENERAL_REPORT, names: [] });
  const unique = new Map<string, { text: string; names: string[]; key: string }>();
  for (const subject of subjects) {
    const key = createHash("sha256").update(e.slug + "\n" + subject.text).digest("hex");
    const previous = unique.get(key);
    if (previous) previous.names = [...new Set([...previous.names, ...subject.names])];
    else unique.set(key, { ...subject, key });
  }
  return [...unique.values()];
}
function reportFormBody(title: string, path: string, token: string, options: {key:string;label:string}[]) {
  return html`<p><a href="${path}">${title}</a></p><h1>${PERSON_DISPUTE_LINK}</h1>
<p>If you report an error, AskRigor will check this page again. Nobody else sees your message, link or email address.
AskRigor keeps your message while the report is open. After 90 days it deletes the link and email, and deletes the message once the report is closed. It keeps the date, the sentence and what was done.</p>
${disputeForm(path + "/person", token, options, true)}
<p>You can also write to <a href="mailto:joel@askrigor.com">joel@askrigor.com</a>.</p>`;
}
function reportOptions(e: GuidelineEntry, forFingerprint = false) {
  return guidelineSubjects(e).map(s => forFingerprint && s.text === GENERAL_REPORT && !s.names.length
    ? { key: "[general-report]", label: "[shared:general-report]" }
    : { key: s.key, label: s.text.length > 180 ? s.text.slice(0, 179) + "…" : s.text });
}
export function renderGuidelineDispute(e: GuidelineEntry, token: string) {
  return frame(PERSON_DISPUTE_LINK, reportFormBody(e.title, pathOf(e), token, reportOptions(e)));
}
export const guidelineReportReply = (status: "closed" | "reopened", reason: string) =>
  "Owner’s reply to a report — " + (status === "closed" ? "AskRigor closed the error report." : "AskRigor reopened the error report.") + " " + reason;

export function guidelineReportReceipt(outcome: Parameters<typeof personDisputeReply>[0], legal: boolean, duplicate: boolean) {
  const reply = personDisputeReply(outcome, legal, false);
  return { status: reply.status, title: duplicate ? "Already received" : reply.title,
    text: duplicate ? "AskRigor already has this report." : outcome === "queued"
      ? "AskRigor will check this page again. " + (legal ? "The notice goes to AskRigor’s owner. " : "") +
        "Nobody else sees your message." : reply.text };
}

// For the owner's review: the actual detail and row, plus the exact report options.
// Keep operational state templates in the shared review, not per-entry fingerprints.
const md = (s: string) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
  .replace(/[\\`*_[\]|]/gu, "\\$&").replace(/\s+/gu, " ").trim();
export function guidelineReviewText(e: GuidelineEntry, copy: Copy = publicCopy, fingerprint = false) {
  const v = guidelineView(e, e.checked);
  const sections = fingerprint ? firstSections(e,v,false,copy) : readerFirstSections(e,v);
  const blocks = ["# " + md(readerTitle(e))];
  for (const section of sections) blocks.push("## " + section.title, section.body.value);
  blocks.push(moreDetail(e,v,copy).value);
  blocks.push(html`<details><summary>List row</summary>${readerListArticle(e,v,pathOf(e),copy)}</details>`.value);
  return blocks.join("\n\n").trimEnd() + "\n";
}
export function guidelinePageFingerprintText(e: GuidelineEntry) {
  // The key binds the full sentence, including text beyond the displayed label.
  return guidelineReviewText(e,fingerprintCopy,true) + JSON.stringify(reportOptions(e,true));
}
export function guidelineOwnerReviewText(e: GuidelineEntry) {
  return guidelineReviewText(e) + reportFormBody(e.title,pathOf(e),"REVIEW_TOKEN",reportOptions(e)).value;
}
export function guidelineSharedReviewText() {
  return [
    JSON.stringify(sharedCopy(), null, 2),
    renderGuidelineList([], new URLSearchParams(), "2000-01-01", new Set()),
    methodNoteFor(true), markExplanation([{mark:true}]), markExplanation([{mark:false}]),
    ...Object.values(GUIDELINE_HOLDS), OVERDUE,
    "Report history", guidelineReportReply("closed", "[owner’s public reply]"),
    guidelineReportReply("reopened", "[owner’s public reply]"),
    reportFormBody("[recommendation]", "/atlas/guidelines/[slug]", "REVIEW_TOKEN", [{key:"[general-report]",label:GENERAL_REPORT}]).value,
    PERSON_DISPUTE_LINK,
    JSON.stringify((["queued","over_ceiling","limited","taken_off","marked_disputed"] as const).flatMap(outcome=>[false,true].flatMap(legal=>[false,true].map(duplicate=>guidelineReportReceipt(outcome,legal,duplicate))))),
  ].join("\n\n");
}

export const GUIDELINE_CSS = `
.guideline-preview select, .guideline-preview textarea, .guideline-preview input { box-sizing: border-box; max-width: 100%; }
.guideline-preview { overflow-wrap: anywhere; }
.guideline-table-scroll { max-width: 100%; overflow-x: auto; }
.guideline-table-scroll table { overflow-wrap: normal; word-break: normal; }
.guideline-results { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 1rem; }
.guideline-results p { margin: .5rem 0; }
@media (max-width: 36rem) { .guideline-results { grid-template-columns: 1fr; gap: 0; } }
.guideline-preview summary { padding-block: 0.3rem; cursor: pointer; }
.guideline-preview li { margin-block: .55rem; }
.guideline-preview .guideline-sources { font-size: .92em; }
.guideline-source-record { border: 1px solid currentColor; padding: .55rem; margin-block: .65rem; }
.guideline-source-record dt { font-weight: 600; }
.guideline-source-record dd { margin: 0 0 .4rem; }
.guideline-scale { list-style: none; padding-inline-start: 0; }
.guideline-scale strong, .guideline-preview .step-0 { display: inline-block; padding: .05em .45em; color: #111; }
.step-0 { background: #bbb; } .step-1 { background: #df706c; color: #111; } .step-2 { background: #ffa650; color: #111; }
.step-3 { background: #edd765; color: #111; } .step-4 { background: #b5d992; color: #111; } .step-5 { background: #68ae85; color: #111; }
`;
