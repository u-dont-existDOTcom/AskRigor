import { byStrength } from "./page-data.js";
import { findingItem, findingPath, html, page, quickAnswerMisses, unreviewedOnly, type AtlasPageReader } from "./pages.js";
import { readerSummaryNotices } from "./reader-texts.js";
import { SHARE_PATH } from "./report-pages.js";
import { traditionsPath } from "./traditions-tree.js";
import type { TraditionCatalog, TraditionEntry } from "./traditions-data.js";

export function renderAtlasTraditions(catalog: TraditionCatalog, reader?: AtlasPageReader): string {
  return page({path:traditionsPath(),title:"Traditions | AskRigor Atlas",current:"traditions",reader,
    description:"Traditional medicine findings and what modern research shows.",
    body:html`<h1>Traditions</h1>
<p>What traditional medicine systems offer, what modern research corrects and what has not been tested the way the tradition uses it.</p>
<ul class="category-list">${catalog.sections.map(({section,entries})=>html`<li><a href="${traditionsPath(section.key)}">${section.label}</a> <span class="meta">(${entries.length} findings)</span><p>${section.description}</p></li>`)}</ul>`});
}
const ordered = (entries: readonly TraditionEntry[]) => [...entries].sort((a,b)=>
  Number(quickAnswerMisses(b.finding))-Number(quickAnswerMisses(a.finding)) ||
  byStrength(a.finding,b.finding) || Date.parse(b.finding.publishedAt)-Date.parse(a.finding.publishedAt) ||
  a.finding.publicationNumber.localeCompare(b.finding.publicationNumber));
function card(entry: TraditionEntry) {
  const {finding,label}=entry;
  return findingItem(finding,html`${readerSummaryNotices(finding,finding.reader).map(note=>html`<p class="error-line" role="note">${note}</p>`)}
${quickAnswerMisses(finding) ? html`<p class="badge">A quick AI answer misses this</p>` : ""}`,
    {tradition:label.tradition,harm:finding.kind==="harm" || finding.direction==="harm"});
}
export function renderAtlasTradition(catalog: TraditionCatalog,key:string,reader?:AtlasPageReader):string|undefined {
  const current = catalog.sections.find(row=>row.section.key===key);
  if (current === undefined) return undefined;
  const {section,entries}=current;
  const group=(name:TraditionEntry["label"]["group"],heading:string)=>{
    const rows=ordered(entries.filter(entry=>entry.label.group===name));
    return rows.length===0 ? "" : html`<section><h2>${heading}</h2><ul class="finding-list">${rows.map(card)}</ul></section>`;
  };
  return page({path:traditionsPath(section.key),title:`${section.label} | AskRigor Atlas`,
    description:section.description,current:"traditions",reader,
    noindex:unreviewedOnly(entries.map(entry=>entry.finding)),
    body:html`<p class="breadcrumbs"><a href="${traditionsPath()}">Traditions</a></p>
<h1>${section.label}</h1><p>${section.description}</p>
<section class="notice"><h2>People’s reports</h2><p>Tried something from this tradition? <a href="${SHARE_PATH}">Share what happened</a>.</p></section>
${group("useful","Most useful findings")}
${group("correction","Most important corrections from modern science")}
${group("untested","Untested")}
${section.compare && catalog.comparisons.length>0 ? html`<section><h2>Where TCM and CCM disagree</h2>
<ul>${catalog.comparisons.map(({row,tcm,ccm})=>html`<li>${row.line} <a href="${findingPath(tcm.finding.publicationNumber)}">TCM: ${tcm.finding.reader.title}</a> · <a href="${findingPath(ccm.finding.publicationNumber)}">CCM: ${ccm.finding.reader.title}</a></li>`)}</ul></section>` : ""}`});
}
