import { type CHECKS, type GuidelineEntry, type Member, type Tie } from "./entry.js";
import { stepLinks, decisionGroup, decisionGroupWords, countedInDecision, countedByDate, countedByVagueness, dateAssumptionApplies, effectivePeriod, derive, isEarlierStance, money, participated, tieLevel, type Scenario } from "./derive.js";

import { checkGaps, checkGapOwnerSentence, firstCheckUnrelatedSentence, adviceSummary, countSentence, formCoverage, missingMoney, moneyStatement, OUTCOME, type Outcome, plainContext, plainRole, quoteGloss, readings, STATEMENTS, STUDY, DATE_MARK, OVERLAP_MARK, specificLinkKind } from "./reader-copy.js";

const formatDay = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
export function datesInWords(text: string) {
  return text.replace(/\b\d{4}-\d{2}-\d{2}\b/gu, day => {
    const date = new Date(day + "T00:00:00Z");
    return Number.isFinite(date.getTime()) && date.toISOString().startsWith(day) ? formatDay.format(date) : day;
  });
}
export const pathOf = (entry: GuidelineEntry) => "/atlas/guidelines/" + entry.slug;
export type Line = { text: string; refs: string[] };
const line = (text: string, refs: string[] = []): Line => ({ text, refs: [...new Set(refs)] });
const words = { yes: "Yes", no: "No", unknown: "Can't tell" };
const otherFunding = (t: Tie) => t.kind === "other" && !!t.payments?.length;
const tieKinds = { personal: "paid to the person (money, travel, meals or gifts)",
  employer: "paid to the person's workplace or research organisation (for example for a study the person runs)",
  study: "linked to a study this advice rests on", practice: "earns income from doing the treatment",
  position: "had already spoken or written about this in public", other: "other link to the subject",
  ownership: "company founding, set-up or ownership link", "earlier stance": "earlier position" };
const end = (s: string) => /[.!?]$/u.test(s) ? s : s + ".";
export const EMPTY_SECTION = "AskRigor has no details to list here.";
const DECLARATION_ENTRY_NOTE = "A declaration entry can list several fees, grants or companies; it is not a count of actual payments.";
export const TOTALS_NOTE = "The totals include listed payments to people and workplaces, including goods and research support. Only amounts given are added, separately for each currency. A declared amount is never added to a register amount.";
export const PAGE_LIST = "Guidelines: how the advice was made and what links were recorded";
export const OVERDUE = "AskRigor’s next check is overdue.";
export const sourceAccess = { opened: "AskRigor opened the source", "official index": "Listed in an official index",
  "labelled copy": "AskRigor read a copy", "indexed extract": "Found in an index", "not reached": "AskRigor could not open the source" };
export const sourceDepth = { extract: "Read part of the text", abstract: "Read the study summary", "full text": "Read the full text", "not read": "Text not read" };

type Payment = NonNullable<Tie["payments"]>[number] & { basis: "declaration" | "register" | "other" };
function payments(t: Tie): Payment[] {
  const basis: Payment["basis"] = t.provenance === "guideline declaration" ? "declaration" : t.provenance === "register" ? "register" : "other";
  if (t.payments) return t.payments.map(row => ({ ...row, basis }));
  // Older register entries store one or more complete transaction records in the dates field.
  const records = t.dates.split(", ").map(row => /^(\d{4}-\d{2}-\d{2}) ([A-Z]{3}) (\d{1,3}(?:,\d{3})*|\d+)\.(\d{2}) \(record (\d+)\)$/u.exec(row));
  if (records.every(m => m !== null)) return records.map(m => ({
    basis, date: m[1]!, currency: m[2]!, amount: m[3]!.replaceAll(",", "") + "." + m[4], record: m[5]!,
  }));
  return t.kind === "personal" || t.kind === "employer" ? [{ amount: null, currency: null, basis }] : [];
}
function paymentRecordNote(e: GuidelineEntry) {
  const rows = e.people.flatMap(p => p.ties.flatMap(payments));
  return rows.some(row => row.basis === "declaration") ? DECLARATION_ENTRY_NOTE +
    (rows.some(row => row.basis === "register") ? " A register and a form can describe the same link." : "") : "";
}
function paymentText(p: Payment) {
  if (p.amount === null) return p.currency ? `Amount unknown (${p.currency})` : "Amount unknown";
  return p.currency ? `${p.currency} ${p.amount}` : `${p.amount} (currency unknown)`;
}
const currencyNames = new Intl.DisplayNames("en", { type: "currency" });
function paymentSummary(rows: Payment[]) {
  // A declaration and a register (or another record) can describe the same payment.
  // Keep the amounts and counts in their recorded kind, even when currency matches.
  const totalsByKind = new Map<Payment["basis"], Map<string, { cents: bigint; count: number }>>();
  const unknownAmounts = new Map<string | null, number>();
  let noCurrency = 0;
  for (const { amount, currency, basis } of rows) {
    if (amount === null) {
      unknownAmounts.set(currency, (unknownAmounts.get(currency) ?? 0) + 1);
      continue;
    }
    if (currency === null) { noCurrency++; continue; }
    const [whole, fraction = ""] = amount.split(".");
    const cents = BigInt(whole!) * 100n + BigInt(fraction.padEnd(2, "0"));
    let totals = totalsByKind.get(basis);
    if (!totals) {
      totals = new Map();
      totalsByKind.set(basis, totals);
    }
    const previous = totals.get(currency);
    totals.set(currency, { cents: (previous?.cents ?? 0n) + cents, count: (previous?.count ?? 0) + 1 });
  }
  const parts = [
    ...(["declaration", "register", "other"] as const).flatMap(basis => {
      const n = rows.filter(row => row.basis === basis).length;
      return n ? [basis === "declaration" ? `${n} declaration entr${n === 1 ? "y" : "ies"} listed` :
        `${n} ${basis === "register" ? "register" : "other"} payment record${n === 1 ? "" : "s"} listed`] : [];
    }),
  ];
  if (!rows.length) parts.push("0 register payment records listed");
  const separate = totalsByKind.size > 1;
  const labels = { declaration: "Declared", register: "Payment registers", other: "Other records" } as const;
  for (const basis of ["declaration", "register", "other"] as const) {
    const totals = totalsByKind.get(basis);
    if (!totals) continue;
    const figures = [...totals].sort(([a], [b]) => a.localeCompare(b)).map(([currency, { cents, count }]) =>
      `${currency} ${(cents / 100n).toLocaleString("en-US")}.${String(cents % 100n).padStart(2, "0")} (${currencyNames.of(currency)})${count > 1 ? " total of " + count + " records" : ""}`);
    if (separate) parts.push(labels[basis] + ": " + figures.join("; "));
    else parts.push(...figures);
  }
  for (const [currency, count] of unknownAmounts) {
    const unit = currency ? ` (${currency}, ${currencyNames.of(currency)})` : "";
    parts.push(`${count} record${count === 1 ? "" : "s"} with amount unknown${unit}`);
  }
  if (noCurrency) parts.push(`${noCurrency} record${noCurrency === 1 ? "" : "s"} with currency unknown`);
  if (separate) parts.push("Not added together: one payment can appear in more than one of these, and each can leave some out.");
  return { text: parts.join(" · "), hasTotals: [...totalsByKind.values()].some(totals => [...totals.values()].some(total => total.count > 1)) };
}
export function sourceLead(e: GuidelineEntry, id: string) {
  const page = e.sources[id]!.page;
  if (page.startsWith("Participant form") || page.startsWith("ASH participant declaration") || id.startsWith("signed-form-") ||
      (e.slug === "bmj-2025-radicular-epidural-injection" && page.startsWith("Archive PDF"))) return "The form says";
  if (/^(?:register-|archive-|cms(?:-|\d|$)|uk-\d|australian-register)/u.test(id)) return "The payment register says";
  if (page.startsWith("Interests register") || (e.slug.startsWith("nice-") &&
    ["register", "partial", "head", "carole", "alan", "lewis", "patient", "carer"].includes(id))) return "The interests register says";
  if (e.slug.startsWith("who-") && (page.startsWith("Annex 2, development group") || id.startsWith("member-"))) return "The published list of interests says";
  return "The source says";
}

// The WHO summary gives a single record of institutional funding, not a
// transaction count. Keep the forms, quotations and stored evidence unchanged.
function fundingWords(e: GuidelineEntry, text: string): string {
  return e.slug === "who-meningitis-gram-stain-2025"
    ? text.replace("The institute received the payments, not the individual.", "The record lists funding to the institute, not a payment to the individual.")
      .replace("dates of payments to the institute", "dates of funding to the institute")
      .replace("dates of payments absent", "dates of funding absent")
    : text;
}

function tieLines(e: GuidelineEntry, p: Member, t: Tie): Line[] {
  const rows = payments(t);
  const id = t.refs[0]!;
  const quote = e.sources[id]?.quote;
  const form = t.checkedAgainst === "The participant’s ASH declaration of interests";
  const register = t.checkedAgainst.startsWith("CMS Open Payments");
  const kind = specificLinkKind(t) ?? (otherFunding(t) ? "other reported funding or payment record" : t.kind === "study" && t.inField !== "yes" ? "linked to a study" : t.kind === "earlier stance" && !isEarlierStance(t) ? tieKinds.other : tieKinds[t.kind]);
  const refs = [...t.refs, ...p.refs];
  // Transaction dates from the US register are month/day/year. Free-form declarations can use
  // other conventions, so preserve their spelling inside the quotation.
  const registerDate = (date: string) => datesInWords(date.replace(/^(\d\d)\/(\d\d)\/(\d{4})$/u, "$3-$1-$2"));
  const date = form ? "" : ` Dates: ${end(register ? registerDate(t.dates) : datesInWords(fundingWords(e, t.dates)))}`;
  const source = t.checkedAgainst.replace(/^CMS Open Payments, /u, "CMS Open Payments (the US government register of payments from health companies), ");
  const lead = line(`${p.name} — ${t.kind === "employer" && !rows.length ? "workplace link" : kind}. Company, organisation or study: ${end(t.payer)}${rows.some(row => row.date) ? "" : date}`, refs);
  const lines = [lead];
  if (t.declarationQuote) {
    const attribution = e.declarationRecordKind === "published list" ? "The published declaration list says" : "The member’s form says";
    lines.push(line(`${attribution}: “${t.declarationQuote.text}”`, t.declarationQuote.refs));
    lines.push(line("AskRigor’s note: " + end(t.purpose), t.refs));
  } else if (form && quote) {
    lines.push(line(`The form says: “${quote}”`, [id]));
    // Keep editorial qualifications that aren't parts of this verbatim row.
    const purpose = t.purpose.split(" Role on the form:")[0]!.replace(/; amount .+$/u, "").replace(/\.$/u, "");
    if (id === "form-1-105-1") lines.push(line("The drug label names Celgene as the sponsor of azacitidine for continued treatment after intensive initial treatment.", t.refs));
    else if (!quote.includes(purpose) || t.payments?.length === 0) lines.push(line(`AskRigor’s entry: “${t.purpose}”`, t.refs));
    if (!quote.includes(t.dates)) lines.push(line(`Dates in AskRigor’s entry: “${t.dates}”`, t.refs));
  } else if (register && quote) {
    // A register extract may contain many transactions. Quote only the row(s) cited by this tie.
    let records: Record<string, string>[] = [];
    try {
      // Some older extracts contain comma-separated objects without array brackets.
      const data: unknown = JSON.parse(quote.startsWith("[") ? quote : "[" + quote + "]");
      if (Array.isArray(data)) records = data.filter(r => r !== null && typeof r === "object");
    } catch { /* Free-text register extracts remain verbatim in the cited source. */ }
    const ids = new Set(rows.map(row => row.record));
    const types = new Set(records.filter(record => records.length === 1 || ids.has(record.record_id ?? record.Record_ID))
      .map(record => record.nature_of_payment_or_transfer_of_value ?? record.Nature_of_Payment_or_Transfer_of_Value).filter(Boolean));
    let note = t.purpose;
    for (const type of types) {
      lines.push(line(`The payment register says: “${type}”`, [id]));
      if (note.startsWith(type + ". ")) note = note.slice(type.length + 2);
    }
    if (note) lines.push(line(`AskRigor’s entry: “${note}”`, t.refs));
  } else {
    const lead = sourceLead(e, id);
    if (quote && (lead !== "The source says" || t.checkedAgainst.startsWith("The published form"))) {
      const label = lead === "The source says" ? "The published statement of interests says" : lead;
      lines.push(line(`${label}: “${quote}”`, [id]));
    }
    lines.push(line(end(t.purpose), t.refs));
  }
  for (const row of rows) lines.push(line([row.date && datesInWords(row.date), paymentText(row),
    row.record && "Payment record " + row.record].filter(Boolean).join(" · "), t.refs));
  const payer = t.industryPayer ? `Paid by a health company: ${words[t.industryPayer]}. ` : "";
  lines.push(line(`${payer}${t.kind === "ownership" ? "" : `About the same illness or treatment: ${words[t.inField]}. `}Within the reporting period: ${dateAssumptionApplies(t) ? "Assumed yes (dates not published)" : words[effectivePeriod(t)]}. ` +
    (t.afterDecision ? "This link began after the panel decided on the advice. " : "") + `AskRigor checked: ${end(source)}`, t.refs));
  lines.push(line("Record origin: " + t.provenance + ".", t.refs));
  if (countedByDate(t)) lines.push(line("Counted because the dates were not published.", t.refs));
  if (t.declarationTiming?.window === "wider" || t.declarationTiming?.window === "past decision") lines.push(line("The statement’s window extends beyond the reporting years or decision.", t.refs));
  if (t.declarationTiming?.cleared) lines.push(line("Not counted: " + (t.declarationTiming.cleared.register ?? t.declarationTiming.cleared.reason) + ".", t.declarationTiming.cleared.refs));
  if (t.ownership) lines.push(line("Ownership: " + t.ownership.relationship + "; personal stake: " + words[t.ownership.personalStake] +
    ". " + (countedByVagueness(t) ? "Counted because the declaration does not rule out an overlap. " : "") + t.ownership.publicRecord.text, [...t.refs, ...t.ownership.publicRecord.refs]));
  if (isEarlierStance(t)) lines.push(line("Earlier position: " + t.earlierStance!.kind + ", " + t.earlierStance!.direction + " direction; not counted for the step.", t.refs));
  if (t.countingNote) lines.push(line("AskRigor's note: " + t.countingNote.text, t.countingNote.refs));
  return lines;
}
// A possible direct link is not a finding: only unknown facts may be resolved in this
// counterfactual, never a link recorded as outside the subject, reporting period or payer type.
function unknownDirectTies(p: Member) {
  return p.ties.filter(t => (t.kind === "study" || t.kind === "personal") && tieLevel(t) === "unknown" &&
    t.inField !== "no" && (t.kind === "study" || (effectivePeriod(t) !== "no" && t.industryPayer !== "no")));
}
/** Unknown direct-link facts are grouped by record, not merged across records with different evidence. */
function unknownFacts(ties: Tie[], includeCount = false) {
  const groups = new Map<string, { field: boolean; period: boolean; payer: boolean; ties: Tie[] }>();
  for (const tie of ties) {
    const field = tie.inField === "unknown";
    const period = tie.kind === "personal" && effectivePeriod(tie) === "unknown";
    const payer = tie.kind === "personal" && tie.industryPayer === "unknown";
    const key = `${field}:${period}:${payer}`;
    if (!groups.has(key)) groups.set(key, { field, period, payer, ties: [] });
    groups.get(key)!.ties.push(tie);
  }
  const labels = (group: { field: boolean; period: boolean; payer: boolean; ties: Tie[] }) => [
    group.field && "relevance to this advice",
    group.period && (group.ties.length === 1 ? "whether the payment falls within the reporting years" : "whether the payments fall within the reporting years"),
    group.payer && "whether the payer was a health company",
  ].filter(Boolean) as string[];
  const listing = new Intl.ListFormat("en");
  if (groups.size === 1) {
    const group = [...groups.values()][0]!;
    return `the records leave ${listing.format(labels(group))} unknown` +
      (includeCount ? ` for ${ties.length} ${unknownLinkKind(ties)}` : "");
  }
  return [...groups.values()].map(group => {
    const facts = labels(group);
    return `for ${group.ties.length} of the ${ties.length} ${unknownLinkKind(ties)}, ` +
      (facts.length === 1 ? "the only unresolved direct-link fact is " : "the unresolved direct-link facts are ") + listing.format(facts);
  }).join("; ");
}
function unknownLinkKind(ties: Tie[]) {
  const kind = ties.every(t => t.kind === "personal") ? "personal payment record"
    : ties.every(t => t.kind === "study") ? "study role record" : "personal payment and study role record";
  return kind + (ties.length === 1 ? "" : "s");
}
// Supplement 2 lists the 20 panel members; the methodology co-chair is
// separately recorded. These population labels do not change the rules' group.
export const separateMethodologyChair = (e: GuidelineEntry, p: Member) =>
  e.slug === "ash-aml-treatment-duration-2026" && p.role.startsWith("Methodology co-chair");
export function rosterScope(e: GuidelineEntry, people: readonly Member[] = e.people) {
  return people.some(p=>separateMethodologyChair(e,p))
    ? (people.length-1)+" listed panel members and the methodology co-chair"
    : people.length+" "+(e.coverage.roster.complete?"listed":"identified")+" "+(people.length===1?"member":"members");
}
export function majorityPopulation(e: GuidelineEntry) {
  const counted=e.people.filter(countedInDecision);
  return counted.some(p=>separateMethodologyChair(e,p))
    ? "The majority is counted among "+(counted.length-1)+" of the listed panel members and the methodology co-chair."
    : "";
}
// A recorded restriction is not proof of actual withdrawal from the final decision.
// Keep the counting fields and their rule unchanged, but use the documented action
// for every reader-facing account of participation.
export function memberDecisionFact(e: GuidelineEntry, p: Member) {
  if (p.leftDecision === "yes" && e.slug === "nice-falls-risk-prediction-2025" && p.refs.includes("withdraw"))
    return { kind: "required" as const, text: "NICE required this member to withdraw from the decision; whether they did is not recorded." };
  if (p.leftDecision === "yes" && e.slug === "who-sickle-cell-transfusion-2025" && p.refs.includes("member-oteng-ntim"))
    return { kind: "development" as const, text: "WHO records withdrawal from developing the transfusion recommendation. The record does not separately establish withdrawal from the final decision." };
  if (p.leftDecision === "yes") return { kind: "withdrawn" as const, text: "The member stepped aside from the decision." };
  if (p.decided === "yes" && p.leftDecision === "no") return { kind: "recorded" as const, text: "The member took part in the decision." };
  if (p.decided === "no") return { kind: "not-deciding" as const, text: "The member did not take part in the decision." };
  return { kind: "unknown" as const, text: "The record does not say whether the member took part in the final decision." };
}
export function withdrawalCountingLine(e: GuidelineEntry, p: Member) {
  const kind = memberDecisionFact(e,p).kind;
  return kind === "required" || kind === "development"
    ? "Under the counting rule, this member is not counted among those who decided, but still counts toward the step because withdrawal from discussion is not recorded."
    : "A member who left the decision still counts toward the step, because the record shows no withdrawal from the discussion; this member is not counted among those who decided.";
}
// Use the same declaration status in the member header and the source-backed line.
function declaredLink(e: GuidelineEntry, t: Tie) {
  const id = t.refs[0]!;
  return t.provenance === "guideline declaration" || (t.provenance === "register" && e.sources[id]?.memberRecord === "maker") ||
    sourceLead(e, id) === "The form says" || t.checkedAgainst === "Person’s form";
}
export function memberDeclaration(e: GuidelineEntry, p: Member): Line {
  const declared = p.ties.filter(t => declaredLink(e, t));
  const record = p.declarationStatement ?? line(declared.length
    ? "declared links to " + [...new Set(declared.map(t => t.payer))].join("; ")
    : "no declared link recorded here", declared.length ? declared.flatMap(t => t.refs) : p.refs);
  const form = p.declarationRead === "yes" ? (e.declarationRecordKind==="published list"?"published declaration read from the saved list":"individual form read in full") : p.declarationRead === "none published" ? (e.declarationRecordKind==="published list"?"no declaration in the saved list":"individual form not published in the records reached") : e.unreadForms==="not obtained"?"individual form not obtained":e.unreadForms==="obtained but not read in full"?"individual form obtained but not read in full":"individual form not read in full; access not established";
  const coverage = e.coverage.money.complete ? "payment records cover the reporting years" : "payment records not established as complete";
  return line(record.text + " · " + form + " · " + coverage, [...record.refs, ...p.refs]);
}
// Each register transaction is grouped by the recorded company, calendar year
// and currency. Never add unlike currencies or infer missing amounts.
export function registerPaymentGroups(e:GuidelineEntry,p:Member) {
  const groups=new Map<string,{company:string;year:string;currency:string|null;records:{tie:Tie;payment:Payment}[]}>();
  for(const tie of p.ties.filter(t=>t.provenance==="register")) for(const payment of payments(tie)){
    const date=payment.date??tie.dates;
    const year=/^(\d{4})-\d{2}-\d{2}/u.exec(date)?.[1]??/^\d{2}\/\d{2}\/(\d{4})$/u.exec(date)?.[1]??"year not stated";
    const key=JSON.stringify([tie.payer,year,payment.currency]);
    if(!groups.has(key))groups.set(key,{company:tie.payer,year,currency:payment.currency,records:[]});
    groups.get(key)!.records.push({tie,payment});
  }
  return [...groups.values()].sort((a,b)=>a.company.localeCompare(b.company)||a.year.localeCompare(b.year)||(a.currency??"").localeCompare(b.currency??"")).map(g=>{
    const refs=g.records.flatMap(r=>r.tie.refs);
    const summary=line(g.company+" — "+g.year+": "+paymentSummary(g.records.map(r=>r.payment)).text+".",refs);
    const details=[...new Set(g.records.map(r=>r.tie))].flatMap(t=>tieLines(e,p,t));
    return {...g,summary,details};
  });
}
export function memberView(e: GuidelineEntry, p: Member, step = derive(e, e.checked).step, groupedRegister = false) {
  const entries = p.ties.flatMap(t => payments(t).map(payment => ({ payment, refs: t.refs })));
  const register = (p.registerYears ?? []).map(year => {
    const rows = entries.filter(({ payment }) => payment.basis === "register" && payment.record && payment.date?.startsWith(year + "-"));
    return line(`CMS Open Payments (the US government register of payments from health companies), general payments in ${year}: ${paymentSummary(rows.map(r => r.payment)).text}.`,
      rows.flatMap(r => r.refs));
  });
  const paymentCount = entries.length ? paymentSummary(entries.map(r => r.payment)).text : "";
  const disclosure = memberDeclaration(e, p);
  const name = p.name === "F.A. “Eric” Klok" ? "Frederikus A. Klok (listed as F.A. “Eric” Klok)" : p.name;
  const unknown = p.chair ? unknownDirectTies(p) : [];
  const unresolved = unknown.length && step > 1
    ? [line(`${unknownFacts(unknown, true).replace(/^./u, c => c.toUpperCase())}; AskRigor has not counted an unconfirmed link as direct when setting the step.`, unknown.flatMap(t => t.refs))] : [];
  return { summary: [`${name} — ${p.role}`, disclosure.text, paymentCount].filter(Boolean).join(" · "), lines: [line(participation(e, p), participationRefs(e, p)), line(p.recusal, p.refs), disclosure, ...(p.registerSearch ? [line("CMS Open Payments search: "+p.registerSearch.status+".",p.registerSearch.refs)] : []), ...(p.notes ?? []).map(n => line(n.text, n.refs)),
    ...(p.memberMatches ?? []).map(n => line("Identity match: " + n.text, n.refs)),
    ...(register.length ? [line("The yearly totals include payments for any product. Some may fall outside the reporting period.")] : []),
    ...register, ...unresolved, ...p.ties.filter(t=>!groupedRegister||t.provenance!=="register"||!payments(t).length).flatMap(t => tieLines(e, p, t))] };
}

type Result = ReturnType<typeof derive>;
export type Check = Line & { statement: string; outcome: Outcome };
const checkOutcome = (answer: Result["industry"]): Outcome => answer === "No" ? OUTCOME.met : answer === "Yes" ? OUTCOME.unmet : OUTCOME.unknown;
function checks(e: GuidelineEntry, result: Result): Check[] {
  const explainGap = (key:string,reason:string,refs:string[]) => { const gaps=checkGaps(e,key); return gaps.length ? line(reason+" "+checkGapOwnerSentence(gaps),[...refs,...gaps.flatMap(g=>g.refs)]) : line(reason,refs); };
  const panelCheck = (statement: string, answer: Result["industry"], reason: string, refs: string[]): Check => ({
    statement, outcome: checkOutcome(answer),
    ...(answer !== "Yes" && answer !== "No" ? explainGap(statement===moneyStatement()?"first":"second",reason,refs) : line(reason,refs)),
  });
  const personal = e.people.flatMap(p => p.ties.filter(t => money(t) === "yes"));
  const studies = e.people.flatMap(p => p.ties.filter(t => t.kind === "study" && tieLevel(t) === "direct"));
  const c = e.coverage;
  // Prefer a dated ordinary personal payment: the check does not need an ownership extension or a relatedness judgment.
  const first = personal.find(t => t.kind === "personal" && !dateAssumptionApplies(t)) ??
    personal.find(t => !dateAssumptionApplies(t)) ?? personal[0];
  const moneyReason = result.industry === "Yes" ? (first && dateAssumptionApplies(first) ?
    `The records identify ${first?.kind === "ownership" ? "a personal ownership interest in" : "at least one personal payment from"} ${end(first?.payer ?? "a health company")} Its dates were not published; it is assumed to fall within the reporting years.` :
    `The records identify ${first?.kind === "ownership" ? "a personal ownership interest in" : "at least one personal payment in those years from"} ${end(first?.payer ?? "a health company")}`)
    + firstCheckUnrelatedSentence(first)
    : result.industry === "No" ? "The declarations checked for the whole panel show no such payment."
    : missingMoney[e.slug] ?? (!c.roster.complete ? "The list of members is incomplete, so the records cannot answer for everyone." : c.money.reason);
  let studyReason = c.study.reason;
  if (e.slug === "nice-falls-risk-prediction-2025") studyReason = "One panel member did have a study role. That member led work on a tool the panel assessed. AskRigor could not check every other member’s study roles.";
  if (result.ranStudy === "Yes" && e.slug === "who-sickle-cell-transfusion-2025") studyReason = "One member led a blood transfusion study the panel used. AskRigor did not check every other investigator against the panel list.";
  if (result.ranStudy === "Yes" && ["nice-pneumonia-early-discharge-2025", "ash-aml-treatment-duration-2026"].includes(e.slug))
    studyReason += " AskRigor counts this role as a study link.";
  if (result.ranStudy === "No") studyReason = "The records checked for the whole panel show no such role. " + studyReason;
  return [panelCheck(moneyStatement(), result.industry, moneyReason, [...(first ? first.refs : [...c.money.refs, ...c.roster.refs]), ...result.industryCounted.flatMap(t => t.refs)]),
    panelCheck(STUDY, result.ranStudy, studyReason, [...studies.flatMap(t => t.refs), ...c.study.refs]),
    ...Object.entries(STATEMENTS).map(([key, statement]) => {
      const c = e.checks[key as keyof typeof CHECKS];
      const shown = c.status === "Documented" || (c.status === "Does not apply" && c.reason.trim());
      const explanation = e.processCheckDate ? c.reason : key === "voting" && e.slug === "nice-falls-risk-prediction-2025"
        ? "NICE required one member to withdraw from the decision. It does not say who else could vote or whether a vote took place."
        : key === "funding" && e.slug.startsWith("uspstf-") && c.status === "Falls short"
          ? "The first condition is met: AHRQ, a US federal agency, is named as the funder. The second is not met. " + c.reason + " This result concerns its role in drafting, not a finding of commercial influence."
          : key === "funding" ? "Both conditions must be met for this check. " + c.reason : c.reason;
      return { statement, outcome: shown ? OUTCOME.met : c.status === "Falls short" ? OUTCOME.unmet : OUTCOME.unknown,
        ...(c.status==="Unclear" ? explainGap(key,explanation,c.refs) : line((c.status === "Does not apply" ? "The record explains why this does not apply. " : "") + explanation, c.refs)) };
    })];
}

type Witness = Line & { name: string; role: string; action: string };
const howMany = (n: number, singular: string, plural = singular + "s") => n === 1 ? "One " + singular : n + " " + plural;
export function votingRuleApplies(e: GuidelineEntry, p: Member) {
  return !!e.votingRule && p.ties.some(t => t.provenance === "guideline declaration" && t.inField !== "no" &&
    (["personal", "employer", "ownership"].includes(t.kind) || (t.financialInterest === "yes" || t.financialInterest === "unknown")));
}
function participationRefs(e: GuidelineEntry, p: Member) {
  return [...p.refs, ...(votingRuleApplies(e, p) ? e.votingRule!.refs : [])];
}
export function participation(e: GuidelineEntry, p: Member) {
  if (votingRuleApplies(e, p)) return e.votingRule!.text + " " + e.votingRule!.memberNote + " " + (p.leftDiscussion === "no" ? "The member joined the discussion. A qualifying link can affect the step through discussion without an established individual vote." : "The record does not establish individual participation in the discussion.");
  const decision = memberDecisionFact(e,p);
  if (decision.kind === "unknown" && p.leftDecision === "unknown" && p.leftDiscussion === "unknown") return "The record does not say whether this member joined the discussion or decision.";
  const discussion = { yes: "The member left the discussion.", no: "The member took part in the discussion.",
    unknown: "The record does not say whether the member left the discussion." };
  return decision.text + " " + discussion[p.leftDiscussion];
}
// Reader overview: records of links and gaps are different kinds of evidence.
type MemberTie = { member: Member; tie: Tie };
const memberTies = (e: GuidelineEntry): MemberTie[] => e.people.flatMap(member => member.ties.map(tie => ({ member, tie })));
const distinctPeople = (rows: MemberTie[]) => [...new Set(rows.map(r => r.member))];
const relatedCompanyPayment = (t: Tie) => t.kind === "personal" && t.inField === "yes" && (t.industryPayer ?? "yes") === "yes";
function roles(rows: MemberTie[]) {
  const members = distinctPeople(rows);
  const leaders = members.filter(p => p.chair).length;
  return [leaders && howMany(leaders, "panel leader"), members.length > leaders && howMany(members.length - leaders, "panel member")]
    .filter(Boolean).join(" and ").replace(/\bOne\b/gu, "one");
}
// The stored gap describes a search across two statements, not a roster count for either.
const sharedUsSearch = "AskRigor checked US records of general payments, research payments and ownership for 13 clinicians named across these two Task Force statements, for 2020–2025.";
function sharedUsSearchSummary(e: GuidelineEntry) {
  if (!e.slug.startsWith("uspstf-") || !e.gaps.some(g => g.startsWith(sharedUsSearch))) return "";
  if(e.people.some(p=>p.registerSearch)) return `AskRigor searched for ${e.people.filter(p=>p.registerSearch?.status==="searched").length} of ${e.people.length} members; the register does not cover ${e.people.filter(p=>p.registerSearch?.status==="not covered").length} in their recorded roles; ${e.people.filter(p=>p.registerSearch?.status==="not searched").length} were not searched.`;
  return `AskRigor checked US records of general payments, research payments and ownership for 2020–2025 for only some of the ${e.people.length} members listed on this page.`;
}
// Access and publication are separate, sourced limits, not implied by a
// boolean coverage flag. Never infer absence from an unsuccessful search.
function sourceGapLines(e: GuidelineEntry): Line[] {
  const label = { maker: "Not published by the guideline maker", askrigor: "Not checked by AskRigor or could not be opened", "no public register": "Outside public payment register coverage" };
  return (e.recordGaps ?? []).map(g => line(label[g.group] + ": " + g.text + (g.group === "askrigor" && sharedUsSearchSummary(e) ? " " + sharedUsSearchSummary(e) : ""), g.refs));
}
function benefitGaps(e: GuidelineEntry) {
  return e.payers.filter(p => p.direct === "unknown" || p.indirect === "unknown").map(p => line(
    `The records checked do not establish ${p.direct === "unknown" && p.indirect === "unknown" ? "direct or indirect benefit" : p.direct === "unknown" ? "direct benefit" : "indirect benefit"} for ${p.name}.`, p.refs));
}
function readerEvidence(e: GuidelineEntry, result: Result) {
  const rows = memberTies(e).filter(r => !isEarlierStance(r.tie));
  const known: Line[] = [];
  const gaps: Line[] = [...sourceGapLines(e), ...benefitGaps(e)];
  if (!e.payers.length && !e.people.some(p => p.chair)) gaps.push(line("The records do not identify the funder or who led the panel.", [...e.coverage.funders.refs, ...e.coverage.roster.refs]));
  const groups = new Map<string, MemberTie[]>();
  // Every link named below a result must also be visible in the overview, even
  // when its relationship is unknown or the group has many rows.
  const named = [...result.stepCounted, ...result.industryCounted, ...(result.step !== result.withoutStep ? result.withoutStepBasis : []), ...(result.result === "Link found, not placed" ? result.unplaced : [])];
  const witnessTies = new Set(stepLinks(e, result.step).counted.map(m => m.ties[0]));
  const namedUnderResult = ({ member, tie }: MemberTie) => witnessTies.has(tie) || named.some(a => a.person === member.name && a.payer === tie.payer && a.purpose === tie.purpose);
  // The subject is separate from the reporting period and payment recipient.
  // A record of related fees with unknown dates is still a known fact, not a proved direct link.
  const kindLabel = (t: Tie) => otherFunding(t) ? "Other reported funding or payment records" : t.kind === "personal" ? "Personal payments"
    : t.kind === "employer" ? "Workplace funding or support"
    : t.kind === "study" ? "Study roles" : "Other reported links";
  const timing = (t: Tie) => t.kind !== "study" && !isEarlierStance(t)
    ? t.afterDecision ? "after the decision" : dateAssumptionApplies(t) ? "assumed within the reporting years (dates not published)" : effectivePeriod(t) === "yes" ? "within the reporting years"
      : effectivePeriod(t) === "no" ? "outside the reporting years" : "whether within reporting years is unknown" : "";
  for (const r of rows) {
    const t = r.tie;
    if (t.kind === "ownership") {
      const label=specificLinkKind(t) ?? "company founding, set-up or ownership link";
      known.push(line(`${label.charAt(0).toUpperCase()+label.slice(1)} (${t.payer}); ${tieLevel(t)} link. ${t.ownership!.publicRecord.text}` + (countedByVagueness(t) ? " "+OVERLAP_MARK.charAt(0).toUpperCase()+OVERLAP_MARK.slice(1)+"." : ""), [...t.refs, ...t.ownership!.publicRecord.refs]));
      continue;
    }
    if (t.inField === "unknown" && !namedUnderResult(r)) continue;
    if (t.inField === "no" && t.kind !== "personal" && t.kind !== "employer" && !otherFunding(t) && !namedUnderResult(r)) continue;
    const payer = t.kind === "personal" ? (t.industryPayer === "unknown" ? "payer type unknown"
      : t.industryPayer === "no" ? "not from a health company" : "from health companies") : "";
    const label = kindLabel(t) + (t.inField === "yes" ? " related to this advice" : t.inField === "no" ? " unrelated to this advice" : " whose relevance to this advice is unknown");
    const key = [label, payer].filter(Boolean).join(" · ");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(r);
  }
  // Related payments first; place unrelated money after the records about the advice.
  const ordered = [...groups.entries()].sort(([a], [b]) => Number(a.includes(" unrelated")) - Number(b.includes(" unrelated")) ||
    Number(!a.startsWith("Personal payments")) - Number(!b.startsWith("Personal payments")));
  for (const [label, group] of ordered) {
    const periods = [...new Set(group.map(r => timing(r.tie)).filter(Boolean))];
    const when = periods.length === 1 ? " · " + periods[0]
      : "";
    const breakdown = periods.length > 1 ? " By timing (a person can appear more than once): " + periods.map(period =>
      `${period} — ${roles(group.filter(r => timing(r.tie) === period))}`).join("; ") + "." : "";
    const namedRows = group.length <= 3 ? group : group.filter(namedUnderResult);
    const evidence = namedRows.length ? " " + [...new Set(namedRows.map(({ tie }) => `${tie.payer}: ${end(tie.purpose)}`))].join(" ") : "";
    known.push(line(`${label}${when} — ${roles(group)}.${breakdown}${evidence}`, group.flatMap(r => r.tie.refs)));
  }
  // An explicit counting note on a non-payment, other link records a known
  // disclosure whose relevance/classification has not been established.
  for (const { tie } of rows.filter(r => r.tie.kind === "other" && r.tie.inField === "unknown" && !otherFunding(r.tie) && r.tie.countingNote)) {
    known.push(line("Other reported link; relevance to this advice not established — " + end(tie.purpose) + " " + end(tie.countingNote!.text), [...tie.refs, ...tie.countingNote!.refs]));
  }
  if (!rows.some(r => r.tie.inField === "yes" || tieLevel(r.tie) === "direct" || tieLevel(r.tie) === "indirect"))
    known.unshift(line("No reported member link was established as relating to this advice in the records checked. This does not establish that there were no such links.", e.coverage.wider.refs));
  if (groups.size) known.push(line("The counts above include distinct listed people with each kind of record, whether or not they took part in the decision. Leaders are counted separately from other members; a person can appear in more than one group."));
  for (const payer of e.payers) known.push(line(`Guideline funder: ${payer.name}. ${end(payer.control)}`, payer.refs));
  const unlinked = rows.filter(r => r.tie.inField === "unknown" && !r.tie.afterDecision);
  if (unlinked.length) {
    const kinds = new Intl.ListFormat("en").format([...new Set(unlinked.map(r => kindLabel(r.tie).toLowerCase()))]);
    gaps.push(line(`The records list ${kinds} for ${roles(unlinked)} but do not establish whether they relate to this advice.`, unlinked.flatMap(r => r.tie.refs)));
  }
  const dated = rows.filter(r => (r.tie.kind === "personal" || r.tie.kind === "employer") && r.tie.inField === "yes" && effectivePeriod(r.tie) === "unknown" && !r.tie.afterDecision);
  if (dated.length) gaps.push(line(`The records do not establish whether related payments or workplace support fell within the reporting years for ${roles(dated)}. These records have not established a direct link within the reporting years.`, dated.flatMap(r => r.tie.refs)));
  const payerUnknown = rows.filter(r => r.tie.kind === "personal" && r.tie.industryPayer === "unknown" && !r.tie.afterDecision && r.tie.inField !== "no" && r.tie.inPeriod !== "no");
  if (payerUnknown.length) gaps.push(line(`The records do not establish whether the payer was a health company for payment records for ${roles(payerUnknown)}.`, payerUnknown.flatMap(r => r.tie.refs)));
  const missing = Object.entries(e.coverage).filter(([key, coverage]) => key !== "threeYears" && !coverage.complete);
  const names = { roster: "who was on the panel", money: "payments and reporting years", study: "roles in the studies used", wider: "other links to this subject", funders: "the funder’s role or benefit", threeYears: "three-year payment history" };
  if (missing.length) {
    gaps.push(line("Incomplete evidence about " + new Intl.ListFormat("en").format(missing.map(([key]) => names[key as keyof typeof names])) + ".", missing.flatMap(([, coverage]) => coverage.refs)));
  }
  if (e.people.some(p => p.decided === "unknown" || p.leftDecision === "unknown"))
    gaps.push(line("Decision participation: " + end(e.checks.voting.reason), e.checks.voting.refs));
  if (!gaps.length) gaps.push(line("The coverage records do not identify a missing area in these checks. This does not rule out undisclosed links."));
  return { known, gaps };
}

function stepEvidence(e: GuidelineEntry, step: number) {
  const witnesses: Witness[] = [];
  const incomplete = Object.entries(e.coverage).filter(([key,c]) => key !== "threeYears" && !c.complete);
  const refs = incomplete.flatMap(([, c]) => c.refs);
  if (step === 0) {
    const gaps = incomplete.map(([key]) => coverageNames[key as keyof typeof coverageNames].toLowerCase());
    const limits = sourceGapLines(e);
    const reason = limits.length ? [...limits, ...benefitGaps(e)].map(l => l.text).join(" ") : (gaps.length ? "The records leave gaps about " + new Intl.ListFormat("en").format(gaps) + "."
      : "The records do not establish a step for the listed members and funders.");
    return { witnesses, headline: line(reason, [...refs, ...limits.flatMap(l => l.refs), ...benefitGaps(e).flatMap(l => l.refs)]) };
  }
  if (step === 5) return { witnesses, headline: line("The records checked show no qualifying link for any panel member or funder during the period covered.",
    Object.values(e.coverage).flatMap(c => c.refs)) };
  const { members, leaders, payers, linkedGroup, majority, counted } = stepLinks(e, step);
  for (const { p, ties } of counted) {
    const t = ties[0]!;
    const key = t.refs[0]!;
    const reading = readings[e.slug]?.[key];
    const declaration = reading?.declaration ?? (declaredLink(e, t)
      ? "The member declared this link." : "The record does not say whether the member declared this link.");
    witnesses.push({ name: p.name, role: plainRole[p.role] ?? p.role,
      ...line(reading?.link ?? `The record lists a link to ${t.payer}: ${end(t.purpose)}`, [...t.refs, ...participationRefs(e, p)]),
      action: declaration + " " + participation(e, p) });
  }
  for (const p of payers) witnesses.push({ name: p.name, role: "Guideline funder",
    ...line(`This funder paid for this guideline and ${step === 1 ? "gains directly" : "could benefit indirectly"} if the advice is followed.`, p.refs), action: p.control });
  const n = counted.length;
  let reason: string;
  if (step === 1) {
    const reasons = [];
    if (leaders.length) reasons.push(howMany(leaders.length, "panel leader") +
      (leaders.every(m => m.ties.some(t => t.kind === "personal")) ? " received a personal payment from a health company linked to this advice."
        : (leaders.length === 1 ? " has" : " have") + " a direct link to a company or study."));
    if (payers.length) reasons.push(howMany(payers.length, "funder") + (payers.length === 1 ? " stands" : " stand") + " to gain directly.");
    if (majority) reasons.push(decisionGroupWords(linkedGroup) + " had a direct link to a company or study.", majorityPopulation(e));
    reason = reasons.join(" ");
  } else if (step === 4) reason = howMany(n, "member") + " with a link stepped aside from both the discussion and the decision.";
  else if (step === 2 && n === 1 && counted[0]!.p.leftDecision === "yes") {
    const link = counted[0]!.ties[0]!.kind === "study" ? "a study" : "a health company";
    const decision = memberDecisionFact(e,counted[0]!.p);
    reason = "One member with a direct link to " + link + " sets this step. " + decision.text + " " +
      (counted[0]!.p.leftDiscussion === "no" ? "The member took part in the discussion." : "The record does not show whether the member left the discussion.");
  } else if (step === 2 && n && counted.every(m => m.ties.some(t => t.kind === "personal"))) {
    const decided = counted.filter(m => m.p.decided === "yes" && m.p.leftDecision === "no").length;
    reason = howMany(n, "member") + " with qualifying personal payments from health companies " + (n === 1 ? "counts" : "count") + " for this step." +
      (decided ? ` The record shows that ${decided} took part in the decision.` : "");
  } else if (step === 2 && n === 1 && counted[0]!.ties[0]!.kind === "study" && counted[0]!.p.leftDecision === "unknown") {
    reason = "One member has a direct link to a study the panel used. The record does not show whether the member stepped aside from the final decision.";
  } else {
    const parts = [];
    if (n) parts.push(howMany(n, "panel member") + (n === 1 ? " has" : " have") + (step === 2 ? " a direct" : " an indirect") +
      (step !== 2 ? " link." : counted.some(m => m.ties.some(t => countedByVagueness(t))) ? " link under the counting rules." : counted.every(m => m.ties[0]!.kind === "study" || ["self-trial", "inputs"].includes(m.ties[0]!.refs[0]!)) ? " research link." : " link to the subject of the advice."));
    if (n === 1 && counted[0]!.p.leftDecision === "unknown") {
      parts.push(counted[0]!.p.leftDiscussion === "no" ? "The member joined the discussion. The record does not identify the member’s vote."
        : "The record does not show whether the member joined the discussion or the decision.");
    }
    if (payers.length) parts.push(howMany(payers.length, "funder") + " could benefit indirectly.");
    reason = parts.join(" ");
  }
  // Reconcile the all-records group with the qualifying links and the
  // participation set used above. The same member/record objects and rule
  // predicates drive both displays; no separately maintained counts.
  const allRows = memberTies(e);
  const related = allRows.filter(({ tie }) => relatedCompanyPayment(tie));
  const directRows = allRows.filter(({ tie }) => tieLevel(tie) === "direct");
  const directPeople = distinctPeople(directRows);
  const directPayments = distinctPeople(directRows.filter(({ tie }) => tie.kind === "personal"));
  const studyPeople = distinctPeople(directRows.filter(({ tie }) => tie.kind === "study"));
  const personCount = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;
  const join = `Known related personal payment records from health companies: ${personCount(distinctPeople(related).length)}; ${directPayments.length} meet the direct payment rule (a payment within or counted as within the reporting years, not after the decision). Qualifying study roles established in the records checked: ${personCount(studyPeople.length)}.` +
    (directPeople.length ? ` Counting each person once gives ${directPeople.length} distinct ${directPeople.length === 1 ? "person" : "people"} with direct links.` : "");
  const ownershipPeople = distinctPeople(directRows.filter(({ tie }) => tie.kind === "ownership"));
  const ownershipCount = ownershipPeople.length ? ` Qualifying company founding, set-up or ownership links: ${personCount(ownershipPeople.length)}.` : "";
  const used = step === 1 ? ` ${directPeople.filter(countedInDecision).length} of those people could have decided; a leader’s direct link can set step 1 whether or not that leader decided.`
    : step === 2 ? ` ${n} of those people count for this step: they could have decided or were not recorded as leaving the discussion after withdrawing from the decision.`
    : step === 3 ? ` Indirect links: ${personCount(members.length)}; ${n} ${n === 1 ? "counts" : "count"} for this step because they could have decided or were not recorded as leaving the discussion after withdrawing from the decision.`
    : ` ${personCount(n)} with direct or indirect links count for this step because they sat out both the discussion and the decision.`;
  return { witnesses, headline: line(reason + " " + join + ownershipCount + used, [...witnesses.flatMap(w => w.refs), ...related.flatMap(r => r.tie.refs), ...directRows.flatMap(r => r.tie.refs)]) };
}

const coverageNames = { roster: "Who was on the panel", money: "Company payments", study: "Members’ roles in studies",
  wider: "Members’ other links to the subject", funders: "Who funded or controlled the work", threeYears: "Payments in the three years before publication" };
export const GUIDELINE_HOLDS = {
  unavailable: "AskRigor could not check right now whether an error has been reported on this page, so the mark is on hold.",
  reopened: "Someone reported an error on this page. AskRigor is checking it again, so the mark is on hold.",
  unavailableWithoutMark: "AskRigor could not check right now whether an error has been reported on this page.",
  reopenedWithoutMark: "Someone reported an error on this page. AskRigor is checking it again.",
} as const;

export function guidelineView(e: GuidelineEntry, day: string, reopened: boolean | "unavailable" = false) {
  const result = derive(e, day);
  const rows = checks(e, result);
  const groupLabels = { maker: "the guideline maker", askrigor: "AskRigor", "no public register": "outside public payment register coverage" };
  const groups = [...new Set((e.recordGaps ?? []).map(g => groupLabels[g.group]))];
  const completeness = result.recordsComplete ? "Records complete" : "Records incomplete" + (groups.length ? " — gaps: " + groups.join("; ") : "");
  const recordResult = result.step ? "Step " + result.step : result.result + (!e.coverage.roster.complete && e.people.length ? " among " + e.people.length + (e.people.length === 1 ? " identified member" : " identified members") : "");
  const assumptionLine = (t: Result["stepCounted"][number]) => line(t.person + " — " + t.payer + ": " +
    [t.undated && DATE_MARK, t.vague && OVERLAP_MARK].filter(Boolean).join("; ") + ".", t.refs);
  const assumptionLines = result.stepCounted.map(assumptionLine);
  const checkAssumptionLines = result.industryCounted.map(assumptionLine);
  if (result.step !== result.withoutStep || result.result !== result.withoutResult) {
    const basis = result.withoutStep ? result.withoutStepBasis : result.withoutUnplaced;
    const names = [...new Set(basis.map(t => (t.person ? t.person + " — " : "") + t.payer))].join("; ");
    const reason = result.withoutStep ? names ? "based on " + names : "no qualifying link in the complete records" :
      names ? "these links would remain recorded but could not set a step on the available evidence: " + names : "no remaining link could set a step in the records checked";
    assumptionLines.push(line("Without those links: " + (result.withoutStep ? "step " + result.withoutStep : result.withoutResult) + ", " + reason + ".", [...result.stepCounted.flatMap(t => t.refs), ...basis.flatMap(t => t.refs)]));
  }
  if (result.industry !== result.withoutIndustry) checkAssumptionLines.push(line("Without those links, the first check would answer " + checkOutcome(result.withoutIndustry) + (result.withoutIndustry === "Can\u0027t tell" ? ": the remaining records do not establish whether the whole panel was free of such payments or stakes during the reporting years." : result.withoutIndustry === "No" ? ": the remaining records establish no such payment or stake." : ": a qualifying payment or stake remains."), result.industryCounted.flatMap(t => t.refs)));
  const earlier = e.people.flatMap(p => p.ties.filter(t => isEarlierStance(t)).map(t => ({ p, t })));
  const earlierPeople = [...new Set(earlier.map(({p}) => p))];
  const possibleRoles = e.people.flatMap(p => p.possibleEarlierRole ? [{ p, note: p.possibleEarlierRole }] : []);
  const unresolvedPositions = e.people.flatMap(p => p.ties.filter(t => t.kind === "position").map(t => ({ p, t })));
  const unresolvedPeople = [...new Set(unresolvedPositions.map(({ p }) => p))];
  const leaders = earlierPeople.filter(p => p.chair);
  const earlierGroup = decisionGroup(e, p => earlierPeople.includes(p));
  const decision = decisionGroup(e, () => true);
  const decisionAssumption = e.people.length ? (majorityPopulation(e) ? "For the scale, "+(decision.listed-1)+" of the listed panel members and the methodology co-chair are counted as able to decide; the others are not counted among those who decide." : decision.listed === e.people.length ? "For the scale, every listed member is treated as someone who could have decided." : `For the scale, ${decision.listed} of the ${e.people.length} listed ${e.people.length === 1 ? "member" : "members"} could have decided; the others are not counted among those who decide.`) + (e.votingCount !== undefined ? ` The report gives ${decision.total} ${decision.total === 1 ? "voter" : "voters"}; the scale uses that number to work out whether a majority had links. It does not establish who voted.` : " It does not establish who voted.") + (decision.missing ? ` The records also leave ${decision.missing} unidentified ${decision.missing === 1 ? "member" : "members"} possible.` : "") : "";
  const earlierDecision = (p: Member) => {
    const fact=memberDecisionFact(e,p);
    return fact.kind==="unknown"?"Present decision: participation unknown"+(countedInDecision(p)?"; counted as able to decide.":"."):fact.kind==="recorded"?"Present decision: recorded as taking part.":fact.text;
  };
  const oneIdentified = !e.coverage.roster.complete && e.people.length === 1 && earlierPeople.length === 0;
  const earlierLines = [
    ...(leaders.length || (earlierGroup.total && earlierGroup.minimum > earlierGroup.total / 2) ? [line((leaders.length ? "Leader: " + leaders.map(p => p.name).join(", ") + ". " : "") + decisionGroupWords(earlierGroup) + " held earlier positions (" + [...new Set(earlier.map(({t}) => t.earlierStance!.kind))].join(", ") + ").", earlier.flatMap(({ t }) => t.refs))] : []),
    line((oneIdentified ? "No earlier position was established for the one identified member" : earlierPeople.length + " member" + (earlierPeople.length === 1 ? "" : "s") + " with an established earlier position") +
      (possibleRoles.length ? "; " + possibleRoles.length + " possible earlier guideline role" + (possibleRoles.length === 1 ? "" : "s") + " could not be confirmed" : "") +
      (unresolvedPeople.length ? "; " + unresolvedPeople.length + " member" + (unresolvedPeople.length === 1 ? " has" : "s have") + " an earlier role or text on record, direction on this advice unknown" : "") +
      "." + (oneIdentified ? (e.people[0]!.chair ? " The identified member is a panel leader." : "") : !e.people.some(p => p.chair) ? " Leader not identified." : leaders.length ? " A leader held one." : " No leader with an established earlier position."),
      [...earlier.flatMap(({t}) => t.refs), ...possibleRoles.flatMap(({note}) => note.refs), ...unresolvedPositions.flatMap(({t}) => t.refs), ...(oneIdentified ? [...e.coverage.roster.refs, ...e.people[0]!.refs] : [])]),
    ...possibleRoles.map(({p, note}) => line(p.name + " — possible earlier guideline role, not confirmed. " + note.text + " " + earlierDecision(p), [...note.refs,...p.refs])),
    ...unresolvedPositions.map(({p,t}) => line(p.name + " — prior role or text recorded, direction unknown. " + t.purpose + " " + earlierDecision(p), [...t.refs,...p.refs])),
    ...earlier.map(({p,t}) => line(p.name + " — " + t.earlierStance!.kind + ", " + t.earlierStance!.direction + " recommendation. " + participation(e,p) + " " + t.purpose, t.refs)),
    ...(e.issuerEarlierDirection ? [line(e.issuer + " — earlier recommendation, " + e.issuerEarlierDirection + " direction. " + e.issuerPrior.reason, e.issuerPrior.refs)] : []),
    ...(e.earlierChecks?.checked.length ? e.earlierChecks.checked : [{text:"No earlier-position checks recorded.", refs:[]}]).map(n => line("Checked: " + n.text, n.refs)),
    ...(e.earlierChecks?.notChecked.length ? e.earlierChecks.notChecked : [{text:e.earlierChecks?.checked.length ? "No specific unchecked areas recorded." : "No prior-position search recorded.", refs:[]}]).map(n => line("Not checked: " + n.text, n.refs)),
  ];
  const unplacedLines = (result.result === "Link found, not placed" ? result.unplaced : []).map(t => line(t.person + " — " + t.payer + ": " + (t.reason || "could set " + t.levels.map(l => l === "direct" ? "step 2 (step 1 for a leader or majority)" : "step 3").join(" or ") + " if the missing facts are established."), t.refs));
  const c = e.coverage;
  const coverageText = formCoverage[e.slug] ?? c.money.reason;
  const studyCoverage = rows[1]!;
  const coverageLabel = (key: keyof typeof c) => !c[key].complete ? "Evidence incomplete" : key === "roster" ? "Named roster identified" : key === "funders" ? "Funder and role identified" : "Evidence for this coverage check recorded";
  const sections = [
    { title: "Who funded the guideline and what did they control?", lines: e.payers.map(p => line(`${p.name}. ${p.control} Gains directly if the advice is followed: ${words[p.direct]}. Could benefit indirectly if the advice is followed: ${words[p.indirect]}.`, p.refs)) },
    { title: "What AskRigor was able to check", lines: [...Object.entries(c).filter(([key]) => key !== "money" && key !== "threeYears")
      .map(([key, v]) => line(`${coverageNames[key as keyof typeof c]} — ${coverageLabel(key as keyof typeof c)}. ${key === "study" && e.slug === "nice-falls-risk-prediction-2025" ? studyCoverage.text : fundingWords(e, v.reason)}`, v.refs))] },
    { title: "Earlier advice and other links", lines: [line(`${e.issuer} — ${e.issuerEarlierDirection ? "earlier recommendation, " + e.issuerEarlierDirection + " direction" : e.issuerPrior.status === "yes" ? "earlier recommendation recorded; direction not established" : "earlier advice established: " + words[e.issuerPrior.status]}. ${e.issuerPrior.reason}`, e.issuerPrior.refs), ...e.widerNotes.map(note =>
      e.slug === "bmj-2025-colonoscopy-polyp-detection" && note.refs.includes("registry-byline")
        ? line("Joseph C Anderson helped write the guideline article, which lists this coauthor’s workplaces as White River Junction VAMC and the University of Connecticut. CMS Open Payments (the US government register of payments from health companies) has food and drink entries for a gastroenterologist named Joseph Anderson, recorded in Windsor, Vermont, and Farmington, Connecticut. The entries name Lenvima and VIO3 APC3. AskRigor did not establish that the entries are this coauthor’s, and the documents do not establish that this author was on the decision panel, so these entries do not set the step.", note.refs)
        : note)] },
    { title: "Studies and research summaries", lines: e.studies.map(l => line(l.text.replace("The contributor statement identifies PW’s study-design, data and analysis roles. Pu Wang is a guideline coauthor.", "Guideline coauthor Pu Wang helped design that study and worked on its data and analysis."), l.refs)) },
    { title: "Gaps in the record", lines: e.gaps.map(g => line(g.endsWith("; the three years are counted back from the issue date.") && e.coverage.threeYears.reason.startsWith("The separate three-year check") ? g.replace("; the three years are counted back from the issue date.",". The issue date anchors only the separate three-year comparison, not the main reporting years. "+e.coverage.threeYears.reason) : sharedUsSearchSummary(e) && g.startsWith(sharedUsSearch) ? g.replace(sharedUsSearch, sharedUsSearchSummary(e)) : g, g.endsWith("; the three years are counted back from the issue date.") ? e.coverage.threeYears.refs : [])) },
    { title: "When AskRigor checked this page", lines: e.history.map(h => line(datesInWords(h.date) + " — " + h.text.replace("AskRigor first reviewed this edition for the Atlas pilot. The pilot scheduled the next check.", "AskRigor first reviewed this edition and scheduled the next check.").replace("For the pilot, AskRigor first checked", "AskRigor first checked"))) },
  ];
  // List rows remain anonymous; named record lines and source folds are on the detail page.
  const anonymous = (l: Line) => line(e.people.reduce((text,p) => text.replaceAll(p.name, "a panel member"), l.text), l.refs);
  return { ...result, recordResult, completeness, earlierLines, assumptionLines, checkAssumptionLines, unplacedLines,
    listEarlierLines: earlierLines.map(anonymous), listAssumptionLines: assumptionLines.map(anonymous), listCheckAssumptionLines: checkAssumptionLines.map(anonymous), listUnplacedLines: unplacedLines.map(anonymous), mark: result.mark && !reopened, hold: reopened === "unavailable" ? (result.mark ? GUIDELINE_HOLDS.unavailable : GUIDELINE_HOLDS.unavailableWithoutMark)
    : reopened ? (result.mark ? GUIDELINE_HOLDS.reopened : GUIDELINE_HOLDS.reopenedWithoutMark) : "",
    advice: adviceSummary(e), gloss: e.wording && quoteGloss[e.slug], checks: rows,
    summary: countSentence(rows.map(r => r.outcome)), readerEvidence: readerEvidence(e, result),
    reportingPeriod: line("Reporting years for this recommendation: " + e.period, e.periodRefs ?? [...c.money.refs, ...c.threeYears.refs]),
    decisionAssumption,
    ...stepEvidence(e, result.step), possibleHigherStep: result.openSteps.length ? line("The gaps leave open worse " + (result.openSteps.length === 1 ? "step " : "steps ") + result.openSteps.join(", ") + ".", (e.recordGaps ?? []).flatMap(g => g.refs)) : undefined, sections,
    moneyCoverage: line(coverageText + (e.slug === "who-meningitis-gram-stain-2025" ? " " + fundingWords(e, c.money.reason) : ""), c.money.refs), paymentRecordNote: paymentRecordNote(e), hasPaymentTotals: e.people.some(p => paymentSummary(p.ties.flatMap(payments)).hasTotals),
    dates: datesInWords(`Checked by AskRigor on ${e.checked}. Next check by ${e.recheckBy}.`),
    details: datesInWords(`${e.issuer} · ${e.edition} · Published ${e.publicationDate} · ${e.country} · ${end(e.language)} Last search for studies: ${end(e.lastSearch)}`),
    applicability: plainContext[e.slug] ?? `Who the advice covers: ${end(e.population)} How strongly the panel advises it: ${end(e.strength)} How sure the panel is of the evidence: ${end(e.certainty)}` };
}

function sensitivity(entries: readonly GuidelineEntry[], scenario: Scenario, title: string) {
  let mark = 0, step = 0, either = 0, uncertain = 0;
  for (const e of entries) {
    const base = derive(e, e.checked);
    const other = derive(e, e.checked, scenario);
    if (base.mark !== other.mark) mark++;
    if (base.step !== other.step) step++;
    if (base.mark !== other.mark || base.step !== other.step) either++;
    if (!base.step || !other.step || base.industry === "Can't tell" || other.industry === "Can't tell" ||
        other.ranStudy === "Can't tell" || (scenario === "wider" && !e.coverage.wider.complete)) uncertain++;
  }
  return [title, mark, step, either, uncertain];
}

export const COMPARISON_TITLE = "What would change under different rules?";
export const MARK_RULE = "A process and disclosure mark may appear on a recommendation. It means the recommendation passed AskRigor’s checks on how it was made and what was disclosed. It requires all 12 checks to be true, the original advice to be available to read and an assigned step of 3, 4 or 5. A page is at step 2 only when a member has a direct link, so one of the first two checks cannot be true. Step 1 and no assigned step also rule out the mark. Other personal interests and the publisher’s earlier advice are recorded on each page but do not by themselves withhold the mark.";
// The notice describes only marks actually displayed in this list, including
// filtering and temporary holds, rather than implying a global rule outcome.
export function markListNote(views: readonly { mark: boolean }[]) {
  return views.length && !views.some(v => v.mark) ? "None of the recommendations on this list currently displays the mark." : "";
}
export const COMPARISON_NOTE = "This comparison asks what would change if one calculation rule changed, not which recommendation is better. Each row changes one rule at a time. The change columns count recommendations whose final mark or step changes, not changes to each individual check or link. A zero in a change column does not mean there was no workplace funding or that no individual check changed. The last column counts recommendations with no assigned step or an unanswered payment or study-role check under either rule. In the row about other personal interests it also counts recommendations where evidence for those interests is incomplete. The third row therefore includes recommendations with incomplete evidence for other personal interests, even when they have an assigned step and both answers; this is why that row can include every recommendation listed.";
export const COMPARISON_COLUMNS = ["Rule changed", "Mark changes", "Step changes", "Mark, step or both change", "Unresolved step or link evidence under either rule"];
export function markExplanation(views: readonly { mark: boolean }[]) {
  return views.some(v=>v.mark) ? MARK_RULE : views.length ? "In the comparison, a mark means all 12 checks were met, the original advice was readable and step 3, 4 or 5 was assigned. "+markListNote(views) : "";
}
export function comparisons(entries: readonly GuidelineEntry[]) {
  return [
    sensitivity(entries, "threeYears", "Use the three years before publication for payments"),
    sensitivity(entries, "employer", "Treat payments to a workplace as payments to the person"),
    sensitivity(entries, "wider", "Also withhold the mark for other personal interests"),
  ];
}
