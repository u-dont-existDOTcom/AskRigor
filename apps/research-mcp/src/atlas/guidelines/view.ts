import { type CHECKS, type GuidelineEntry, type Member, type Tie } from "./entry.js";
import { countedInDecision, countedByDate, countedByVagueness, effectivePeriod, derive, METHOD_EXTENSIONS, participated, tieLevel, type Scenario } from "./derive.js";

import { adviceSummary, countSentence, formCoverage, missingMoney, MONEY, OUTCOME, type Outcome, plainContext, plainRole, quoteGloss, readings, STATEMENTS, STUDY } from "./reader-copy.js";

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
const tookPart = { yes: "No", no: "Yes", unknown: "Can't tell" };
const otherFunding = (t: Tie) => t.kind === "other" && !!t.payments?.length;
const tieKinds = { personal: "paid to the person (money, travel, meals or gifts)",
  employer: "paid to the person's employer (for example for a study the person runs)",
  study: "linked to a study this advice rests on", practice: "earns income from doing the treatment",
  position: "had already spoken or written about this in public", other: "other link to the subject",
  ownership: "ownership interest", "earlier stance": "earlier position" };
const end = (s: string) => /[.!?]$/u.test(s) ? s : s + ".";
export const EMPTY_SECTION = "AskRigor has no details to list here.";
export const PEOPLE_NOTE = "AskRigor counts a listed member in the decision unless the record says they did not take part. Being counted does not establish who voted or how. Where no vote is recorded, do not infer one from this count.";
export const PAYMENT_RECORD_NOTE = "A payment record may represent more than one actual payment, for example a form entry that names several fees or grants. A register and a form can describe the same link.";
export const TOTALS_NOTE = "The totals include listed payments to people and workplaces, including goods and research support. Only amounts given are added, separately for each currency.";
export const PAGE_LIST = "Guidelines: how the advice was made and who was paid";
export const OVERDUE = "AskRigor’s next check is overdue.";
export const sourceAccess = { opened: "AskRigor opened the source", "official index": "Listed in an official index",
  "labelled copy": "AskRigor read a copy", "indexed extract": "Found in an index", "not reached": "AskRigor could not open the source" };
export const sourceDepth = { extract: "Read part of the text", abstract: "Read the study summary", "full text": "Read the full text", "not read": "Text not read" };

type Payment = NonNullable<Tie["payments"]>[number];
function payments(t: Tie): Payment[] {
  if (t.payments) return t.payments;
  // Older register entries store one or more complete transaction records in the dates field.
  const records = t.dates.split(", ").map(row => /^(\d{4}-\d{2}-\d{2}) ([A-Z]{3}) (\d{1,3}(?:,\d{3})*|\d+)\.(\d{2}) \(record (\d+)\)$/u.exec(row));
  if (records.every(m => m !== null)) return records.map(m => ({
    date: m[1]!, currency: m[2]!, amount: m[3]!.replaceAll(",", "") + "." + m[4], record: m[5]!,
  }));
  return t.kind === "personal" || t.kind === "employer" ? [{ amount: null, currency: null }] : [];
}
function paymentText(p: Payment) {
  if (p.amount === null) return p.currency ? `Amount unknown (${p.currency})` : "Amount unknown";
  return p.currency ? `${p.currency} ${p.amount}` : `${p.amount} (currency unknown)`;
}
const currencyNames = new Intl.DisplayNames("en", { type: "currency" });
function paymentSummary(rows: Payment[]) {
  const totals = new Map<string, bigint>();
  const unknownAmounts = new Map<string | null, number>();
  let noCurrency = 0;
  for (const { amount, currency } of rows) {
    if (amount === null) {
      unknownAmounts.set(currency, (unknownAmounts.get(currency) ?? 0) + 1);
      continue;
    }
    if (currency === null) { noCurrency++; continue; }
    const [whole, fraction = ""] = amount.split(".");
    const cents = BigInt(whole!) * 100n + BigInt(fraction.padEnd(2, "0"));
    totals.set(currency, (totals.get(currency) ?? 0n) + cents);
  }
  const parts = [`${rows.length} payment record${rows.length === 1 ? "" : "s"} listed`];
  for (const [currency, cents] of [...totals].sort(([a], [b]) => a.localeCompare(b))) {
    parts.push(`${currency} ${(cents / 100n).toLocaleString("en-US")}.${String(cents % 100n).padStart(2, "0")} (${currencyNames.of(currency)})`);
  }
  for (const [currency, count] of unknownAmounts) {
    const unit = currency ? ` (${currency}, ${currencyNames.of(currency)})` : "";
    parts.push(`${count} record${count === 1 ? "" : "s"} with amount unknown${unit}`);
  }
  if (noCurrency) parts.push(`${noCurrency} record${noCurrency === 1 ? "" : "s"} with currency unknown`);
  return parts.join(" · ");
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
  const kind = otherFunding(t) ? "other reported funding or payment record" : t.kind === "study" && t.inField !== "yes" ? "linked to a study" : tieKinds[t.kind];
  const refs = [...t.refs, ...p.refs];
  // Transaction dates from the US register are month/day/year. Free-form declarations can use
  // other conventions, so preserve their spelling inside the quotation.
  const registerDate = (date: string) => datesInWords(date.replace(/^(\d\d)\/(\d\d)\/(\d{4})$/u, "$3-$1-$2"));
  const date = form ? "" : ` Dates: ${end(register ? registerDate(t.dates) : datesInWords(fundingWords(e, t.dates)))}`;
  const source = t.checkedAgainst.replace(/^CMS Open Payments, /u, "CMS Open Payments (the US government register of payments from health companies), ");
  const lead = line(`${p.name} — ${t.kind === "employer" && !rows.length ? "workplace link" : kind}. Company, organisation or study: ${end(t.payer)}${rows.some(row => row.date) ? "" : date}`, refs);
  const lines = [lead];
  if (form && quote) {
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
  lines.push(line(`${payer}About the same illness or treatment: ${words[t.inField]}. Within the reporting period: ${words[effectivePeriod(t)]}. ` +
    (t.afterDecision ? "This link began after the panel decided on the advice. " : "") + `AskRigor checked: ${end(source)}`, t.refs));
  if (t.provenance) lines.push(line("Record origin: " + t.provenance + ".", t.refs));
  if (countedByDate(t)) lines.push(line("Counted because the dates were not published.", t.refs));
  if (t.declarationTiming?.window === "wider" || t.declarationTiming?.window === "past decision") lines.push(line("The statement’s window extends beyond the reporting years or decision.", t.refs));
  if (t.declarationTiming?.cleared) lines.push(line("Not counted: " + (t.declarationTiming.cleared.register ?? t.declarationTiming.cleared.reason) + ".", t.declarationTiming.cleared.refs));
  if (t.ownership) lines.push(line("Ownership: " + t.ownership.relationship + "; personal stake: " + words[t.ownership.personalStake] +
    ". " + (countedByVagueness(t) ? "Counted because the declaration does not rule out an overlap. " : "") + t.ownership.publicRecord.text, [...t.refs, ...t.ownership.publicRecord.refs]));
  if (t.earlierStance) lines.push(line("Earlier position: " + t.earlierStance.kind + ", " + t.earlierStance.direction + " direction; not counted for the step.", t.refs));
  if (t.countingNote) lines.push(line("AskRigor's note: " + t.countingNote.text, t.countingNote.refs));
  return lines;
}
// A possible direct link is not a finding: only unknown facts may be resolved in this
// counterfactual, never a link recorded as outside the subject, reporting period or payer type.
function unknownDirectTies(p: Member) {
  return p.ties.filter(t => (t.kind === "study" || t.kind === "personal") && tieLevel(t) === "unknown" &&
    t.inField !== "no" && (t.kind === "study" || (t.inPeriod !== "no" && t.industryPayer !== "no")));
}
/** Unknown direct-link facts are grouped by record, not merged across records with different evidence. */
function unknownFacts(ties: Tie[], includeCount = false) {
  const groups = new Map<string, { field: boolean; period: boolean; payer: boolean; ties: Tie[] }>();
  for (const tie of ties) {
    const field = tie.inField === "unknown";
    const period = tie.kind === "personal" && tie.inPeriod === "unknown";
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
function possibleHigherStep(e: GuidelineEntry, day: string, step: number): Line | undefined {
  if (step < 2) return;
  const candidates = e.people.filter(p => (p.chair || participated(p)) && unknownDirectTies(p).length &&
    !p.ties.some(t => tieLevel(t) === "direct"));
  const leaders = candidates.filter(p => p.chair);
  const members = candidates.filter(p => !p.chair);
  const funders = e.payers.filter(p => p.direct === "unknown");
  // Derive on copies for display alone. Resolving several unknown member links can
  // create a majority even when resolving any one would not change the current step.
  const hypothetical = (group: Member[], resolveFunders = false) => derive({
    ...e,
    people: e.people.map(p => group.includes(p) ? { ...p, ties: p.ties.map(t =>
      unknownDirectTies(p).includes(t) ? { ...t, inField: "yes" as const,
        ...(t.kind === "personal" ? { inPeriod: "yes" as const, industryPayer: "yes" as const } : {}) } : t) } : p),
    payers: e.payers.map(p => resolveFunders && funders.includes(p) ? { ...p, direct: "yes" as const } : p),
  }, day).step;
  const clauses: { step: number; condition: string; refs: string[] }[] = [];
  const candidateSets: string[] = [];
  if (funders.length) {
    const n = hypothetical([], true);
    if (n > 0 && n < step) clauses.push({ step: n, condition: funders.length === 1
      ? "the funder were found to benefit directly (the records do not establish this)"
      : "any of the funders with unknown direct benefit were found to benefit directly", refs: funders.flatMap(p => p.refs) });
  }
  for (const [group, role] of [[leaders, "panel leader"], [members, "panel member"]] as const) {
    if (!group.length) continue;
    const n = hypothetical(group);
    if (n === 0 || n >= step) continue;
    const ties = group.flatMap(unknownDirectTies);
    const leaderCount = e.people.filter(p => p.chair).length;
    const who = group.length === 1 ? (role === "panel leader" && leaderCount > 1
      ? `one of the panel’s ${leaderCount} leaders` : "one " + role) : group.length + " " + role + "s";
    const records = ties.length === 1 ? "the " + unknownLinkKind(ties) : group.length === 1
      ? "any of the " + ties.length + " " + unknownLinkKind(ties) : "any of the " + unknownLinkKind(ties);
    const majority = role === "panel member" && n === 1;
    const condition = majority
      ? `enough of the ${unknownLinkKind(ties)} for ${who} established direct links to put more than half of those counted in the decision at a direct link`
      : `${records} for ${who} established a direct link`;
    const refs = [...group.flatMap(p => p.refs), ...ties.flatMap(t => t.refs)];
    // The gaps above separate known relevance from unknown relevance. The
    // possible-step set is their union, not another finding of related links.
    const related = group.filter(p => unknownDirectTies(p).some(t => t.inField === "yes")).length;
    if (related > 0 && related < group.length) candidateSets.push(
      `Of these ${group.length} possible candidates, ${related} have records already known to relate to the advice and ${group.length - related} ${group.length - related === 1 ? "has" : "have"} only records whose relevance is unknown.`);
    clauses.push({ step: n, condition: condition + ` (${unknownFacts(ties)})`, refs });
    if (majority && step > 2) {
      // A possible majority does not hide the intermediate consequence of only one additional direct link.
      const singleSteps = group.map(p => hypothetical([p]));
      if (singleSteps.includes(2)) clauses.push({ step: 2, condition:
        (singleSteps.every(single => single === 2)
          ? `any one of the ${unknownLinkKind(ties)} for ${who} established a direct link`
          : `one of the ${unknownLinkKind(ties)} for ${who} established a direct link without creating a majority`) +
        ` (${unknownFacts(ties)})`, refs });
    }
  }
  if (!clauses.length) return;
  clauses.sort((a, b) => a.step - b.step);
  return line("This could be " + clauses.map(c => `step ${c.step} if ${c.condition}`).join("; or ") + "." + (candidateSets.length ? " " + candidateSets.join(" ") : ""),
    clauses.flatMap(c => c.refs));
}

// This register records the instruction, with no separate attendance or ballot record.
function withdrawalInstruction(e: GuidelineEntry, p: Member) {
  return e.slug === "nice-falls-risk-prediction-2025" && p.leftDecision === "yes" && p.refs.includes("withdraw");
}
const requiredWithdrawal = "NICE required this member to withdraw from the decision.";
export function memberView(e: GuidelineEntry, p: Member, step = derive(e, e.checked).step) {
  const decision = p.decided === "no" || p.leftDecision === "yes" ? "No"
    : p.leftDecision === "unknown" ? words.unknown : words[p.decided];
  const entries = p.ties.flatMap(t => payments(t).map(payment => ({ payment, refs: t.refs })));
  const register = (p.registerYears ?? []).map(year => {
    const rows = entries.filter(({ payment }) => payment.record && payment.date?.startsWith(year + "-"));
    return line(`CMS Open Payments (the US government register of payments from health companies), general payments in ${year}: ${paymentSummary(rows.map(r => r.payment))}.`,
      rows.flatMap(r => r.refs));
  });
  const paymentCount = entries.length ? paymentSummary(entries.map(r => r.payment))
    : p.declarationRead === "yes" ? "company payments: none on the form AskRigor read" : "company payments: not fully checked";
  const name = p.name === "F.A. “Eric” Klok" ? "Frederikus A. Klok (listed as F.A. “Eric” Klok)" : p.name;
  const allUnknown = decision === words.unknown && tookPart[p.leftDiscussion] === words.unknown;
  const participation = withdrawalInstruction(e, p)
    ? requiredWithdrawal + " The register does not show whether a vote took place."
    : allUnknown
    ? "The record does not say whether this member joined the discussion or decision."
    : `Took part in deciding: ${decision}. Took part in the discussion: ${tookPart[p.leftDiscussion]}.`;
  const unknown = p.chair ? unknownDirectTies(p) : [];
  const unresolved = unknown.length && step > 1
    ? [line(`${unknownFacts(unknown, true).replace(/^./u, c => c.toUpperCase())}; AskRigor has not counted an unconfirmed link as direct when setting the step.`, unknown.flatMap(t => t.refs))] : [];
  return { summary: `${name} — ${p.role} · ${paymentCount}`, lines: [line(participation, p.refs), line(p.recusal, p.refs), ...(p.notes ?? []).map(n => line(n.text, n.refs)),
    ...(register.length ? [line("The yearly totals include payments for any product. Some may fall outside the reporting period.")] : []),
    ...register, ...unresolved, ...p.ties.flatMap(t => tieLines(e, p, t))] };
}

type Result = ReturnType<typeof derive>;
export type Check = Line & { statement: string; outcome: Outcome };
function checks(e: GuidelineEntry, result: Result): Check[] {
  const panelCheck = (statement: string, answer: Result["industry"], reason: string, refs: string[]): Check => ({
    statement, outcome: answer === "No" ? OUTCOME.met : answer === "Yes" ? OUTCOME.unmet : OUTCOME.unknown,
    ...line(reason, refs),
  });
  const personal = e.people.flatMap(p => p.ties.filter(t => !t.afterDecision && effectivePeriod(t) === "yes" && ((t.kind === "personal" && (t.industryPayer ?? "yes") === "yes") || (t.kind === "ownership" && t.ownership?.healthCompany === "yes" && t.ownership.personalStake === "yes"))));
  const studies = e.people.flatMap(p => p.ties.filter(t => t.kind === "study" && tieLevel(t) === "direct"));
  const c = e.coverage;
  const moneyReason = result.industry === "Yes" ? `The records identify ${personal[0]?.kind === "ownership" ? "a personal ownership interest in" : "at least one personal payment from"} ${end(personal[0]?.payer ?? "a health company")}`
    : result.industry === "No" ? "The declarations checked for the whole panel show no such payment."
    : missingMoney[e.slug] ?? (!c.roster.complete ? "The list of members is incomplete, so the records cannot answer for everyone." : c.money.reason);
  let studyReason = c.study.reason;
  if (e.slug === "nice-falls-risk-prediction-2025") studyReason = "One panel member did have a study role. That member led work on a tool the panel assessed. AskRigor could not check every other member’s study roles.";
  if (result.ranStudy === "Yes" && e.slug === "who-sickle-cell-transfusion-2025") studyReason = "One member led a blood transfusion study the panel used. AskRigor did not check every other investigator against the panel list.";
  if (result.ranStudy === "Yes" && ["nice-pneumonia-early-discharge-2025", "ash-aml-treatment-duration-2026"].includes(e.slug))
    studyReason += " AskRigor counts this role as a study link.";
  if (result.ranStudy === "No") studyReason = "The records checked for the whole panel show no such role. " + studyReason;
  return [panelCheck(MONEY, result.industry, moneyReason + (result.counted.length ? ` Without the links counted because of undated declarations or unresolved overlap, the first check would answer ${result.withoutIndustry}.` : ""), [...(personal.length ? personal[0]!.refs : [...c.money.refs, ...c.roster.refs]), ...result.counted.flatMap(t => t.refs)]),
    panelCheck(STUDY, result.ranStudy, studyReason, [...studies.flatMap(t => t.refs), ...c.study.refs]),
    ...Object.entries(STATEMENTS).map(([key, statement]) => {
      const c = e.checks[key as keyof typeof CHECKS];
      const shown = c.status === "Documented" || (c.status === "Does not apply" && c.reason.trim());
      const explanation = key === "voting" && e.slug === "nice-falls-risk-prediction-2025"
        ? "NICE required one member to withdraw from the decision. It does not say who else could vote or whether a vote took place."
        : key === "funding" && e.slug.startsWith("uspstf-") && c.status === "Falls short"
          ? "The first condition is met: AHRQ, a US federal agency, is named as the funder. The second is not met. " + c.reason + " This result concerns its role in drafting, not a finding of commercial influence."
          : key === "funding" ? "Both conditions must be met for this check. " + c.reason : c.reason;
      return { statement, outcome: shown ? OUTCOME.met : c.status === "Falls short" ? OUTCOME.unmet : OUTCOME.unknown,
        ...line((c.status === "Does not apply" ? "The record explains why this does not apply. " : "") + explanation, c.refs) };
    })];
}

type Witness = Line & { name: string; role: string; action: string };
const howMany = (n: number, singular: string, plural = singular + "s") => n === 1 ? "One " + singular : n + " " + plural;
function participation(e: GuidelineEntry, p: Member) {
  const decision = withdrawalInstruction(e, p) ? requiredWithdrawal
    : p.leftDecision === "yes" ? "The member stepped aside from the decision."
    : p.leftDecision === "no" && p.decided === "yes" ? "The member took part in the decision."
    : p.decided === "no" ? "The member did not take part in the decision." : "The record does not say whether the member took part in the final decision.";
  const discussion = { yes: "The member left the discussion.", no: "The member took part in the discussion.",
    unknown: "The record does not say whether the member left the discussion." };
  return decision + " " + discussion[p.leftDiscussion];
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
    .filter(Boolean).join(" and ").replace(/^One /u, "one ");
}
// The stored gap describes a search across two statements, not a roster count for either.
const sharedUsSearch = "AskRigor checked US records of general payments, research payments and ownership for 13 clinicians named across these two Task Force statements, for 2020–2025.";
function sharedUsSearchSummary(e: GuidelineEntry) {
  if (!e.slug.startsWith("uspstf-") || !e.gaps.some(g => g.startsWith(sharedUsSearch))) return "";
  return `AskRigor checked US records of general payments, research payments and ownership for 2020–2025 for 13 clinicians in total across this and another Task Force statement. That search did not cover all ${e.people.length} members listed on this page.`;
}
// Access and publication are separate, sourced limits, not implied by a
// boolean coverage flag. Never infer absence from an unsuccessful search.
function sourceGapLines(e: GuidelineEntry): Line[] {
  const label = { maker: "Not published by the guideline maker", askrigor: "Not checked by AskRigor or could not be opened", "no public register": "No public payment register covers the member" };
  return (e.recordGaps ?? []).map(g => line(label[g.group] + ": " + g.text, g.refs));
}
function benefitGaps(e: GuidelineEntry) {
  return e.payers.filter(p => p.direct === "unknown" || p.indirect === "unknown").map(p => line(
    `The records checked do not establish ${p.direct === "unknown" && p.indirect === "unknown" ? "direct or indirect benefit" : p.direct === "unknown" ? "direct benefit" : "indirect benefit"} for ${p.name}.`, p.refs));
}
function readerEvidence(e: GuidelineEntry) {
  const rows = memberTies(e).filter(r => r.tie.kind !== "earlier stance");
  const known: Line[] = [];
  const gaps: Line[] = [...sourceGapLines(e), ...benefitGaps(e)];
  if (!e.payers.length && !e.people.some(p => p.chair)) gaps.push(line("The records do not identify the funder or who led the panel.", [...e.coverage.funders.refs, ...e.coverage.roster.refs]));
  const groups = new Map<string, MemberTie[]>();
  // The subject is separate from the reporting period and payment recipient.
  // A record of related fees with unknown dates is still a known fact, not a proved direct link.
  const kindLabel = (t: Tie) => otherFunding(t) ? "Other reported funding or payment records" : t.kind === "personal" ? "Personal payments"
    : t.kind === "employer" ? "Workplace funding or support"
    : t.kind === "study" ? "Study roles" : "Other reported links";
  const timing = (t: Tie) => t.kind === "personal" || t.kind === "employer"
    ? t.afterDecision ? "after the decision" : effectivePeriod(t) === "yes" ? "within the reporting years"
      : effectivePeriod(t) === "no" ? "outside the reporting years" : "whether within reporting years is unknown" : "";
  for (const r of rows) {
    const t = r.tie;
    if (t.kind === "ownership") {
      known.push(line(`${r.member.name}: ownership interest (${t.payer}); ${tieLevel(t)} link. ${t.ownership!.publicRecord.text}` + (countedByVagueness(t) ? " Counted because the declaration does not rule out an overlap." : ""), [...t.refs, ...t.ownership!.publicRecord.refs]));
      continue;
    }
    if (t.inField === "unknown") continue;
    if (t.inField === "no" && t.kind !== "personal" && t.kind !== "employer" && !otherFunding(t)) continue;
    const payer = t.kind === "personal" ? (t.industryPayer === "unknown" ? "payer type unknown"
      : t.industryPayer === "no" ? "not from a health company" : "from health companies") : "";
    const label = kindLabel(t) + (t.inField === "yes" ? " related to this advice" : " unrelated to this advice");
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
    const evidence = group.length <= 3 ? " " + group.map(({ tie }) => `${tie.payer}: ${end(tie.purpose)}`).join(" ") : "";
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
  const members = e.people.map(p => ({ p, ties: p.ties.filter(t => {
    const level = tieLevel(t);
    return step === 4 ? level === "direct" || level === "indirect" : level === (step === 3 ? "indirect" : "direct");
  }) })).filter(m => m.ties.length);
  const leaders = members.filter(m => m.p.chair);
  const payers = e.payers.filter(p => step === 1 ? p.direct === "yes" : step === 3 && p.indirect === "yes");
  const deciders = e.people.filter(countedInDecision).length;
  const linkedDeciders = members.filter(m => countedInDecision(m.p));
  const majority = step === 1 && e.coverage.roster.complete && linkedDeciders.length > deciders / 2;
  const counted = step === 1 ? members.filter(m => m.p.chair || (majority && countedInDecision(m.p)))
    : step === 4 ? members : members.filter(m => participated(m.p));
  for (const { p, ties } of counted) {
    const t = ties[0]!;
    const key = t.refs[0]!;
    const reading = readings[e.slug]?.[key];
    const declaration = reading?.declaration ?? (t.provenance === "guideline declaration" || sourceLead(e, key) === "The form says" || t.checkedAgainst === "Person’s form"
      ? "The member declared this link." : "The record does not say whether the member declared this link.");
    witnesses.push({ name: p.name, role: plainRole[p.role] ?? p.role,
      ...line(reading?.link ?? `The record lists a link to ${t.payer}: ${end(t.purpose)}`, [...t.refs, ...p.refs]),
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
    if (majority) reasons.push(`Of the ${deciders} members counted in the decision, ${linkedDeciders.length} had a direct link to a company or study.`);
    reason = reasons.join(" ");
  } else if (step === 4) reason = howMany(n, "member") + " with a link stepped aside from both the discussion and the decision.";
  else if (step === 2 && n === 1 && counted[0]!.p.leftDecision === "yes") {
    const link = counted[0]!.ties[0]!.kind === "study" ? "a study" : "a health company";
    reason = (withdrawalInstruction(e, counted[0]!.p)
      ? "NICE required one member with a direct link to " + link + " to withdraw from the decision. "
      : "One member with a direct link to " + link + " stepped aside from the decision. ") +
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
      (counted.every(m => m.ties[0]!.kind === "study" || ["self-trial", "inputs"].includes(m.ties[0]!.refs[0]!)) ? " research link." : " link to the subject of the advice."));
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
  const join = `Known related personal payment records from health companies: ${personCount(distinctPeople(related).length)}; ${directPayments.length} meet the direct payment rule (a payment within the reporting years, not after the decision). Qualifying study roles established in the records checked: ${personCount(studyPeople.length)}.` +
    (directPeople.length ? ` Counting each person once gives ${directPeople.length} distinct ${directPeople.length === 1 ? "person" : "people"} with direct links.` : "");
  const ownershipPeople = distinctPeople(directRows.filter(({ tie }) => tie.kind === "ownership"));
  const ownershipCount = ownershipPeople.length ? ` Qualifying ownership interests: ${personCount(ownershipPeople.length)}.` : "";
  const used = step === 1 ? ` ${directPeople.filter(countedInDecision).length} of those people are counted in the assumed decision group; a leader’s direct link can set step 1 whether or not that leader is in this group.`
    : step === 2 ? ` ${n} of those people count for this step: they are in the assumed decision group or withdrew from the decision without a recorded withdrawal from the discussion.`
    : step === 3 ? ` Indirect links: ${personCount(members.length)}; ${n} ${n === 1 ? "counts" : "count"} for this step because they are in the assumed decision group or withdrew from the decision without a recorded withdrawal from the discussion.`
    : ` ${personCount(n)} with direct or indirect links count for this step because they sat out both the discussion and the decision.`;
  return { witnesses, headline: line(reason + " " + join + ownershipCount + used, [...witnesses.flatMap(w => w.refs), ...related.flatMap(r => r.tie.refs), ...directRows.flatMap(r => r.tie.refs)]) };
}

const coverageNames = { roster: "Who was on the panel", money: "Company payments", study: "Members’ roles in studies",
  wider: "Members’ other links to the subject", funders: "Who funded or controlled the work", threeYears: "Payments in the three years before publication" };
export function guidelineView(e: GuidelineEntry, day: string, reopened: boolean | "unavailable" = false) {
  const result = derive(e, day);
  const rows = checks(e, result);
  const groupLabels = { maker: "the guideline maker", askrigor: "AskRigor", "no public register": "no public register covers the member" };
  const groups = [...new Set((e.recordGaps ?? []).map(g => groupLabels[g.group]))];
  const completeness = result.recordsComplete ? "Records complete" : "Records incomplete" + (groups.length ? " — gaps: " + groups.join("; ") : "");
  const recordResult = result.step ? "Step " + result.step : result.result + (!e.coverage.roster.complete && e.people.length ? " among " + e.people.length + " identified members" : "");
  const assumptionLines = result.counted.map(t => line(t.person + " — " + t.payer + ": " +
    [t.undated && "counted because the dates were not published", t.vague && "counted because the declaration does not rule out an overlap"].filter(Boolean).join("; ") + ".", t.refs));
  if (assumptionLines.length) assumptionLines.push(line("Without those links: " + (result.withoutStep ? "step " + result.withoutStep : result.withoutResult) + "; first check: " + result.withoutIndustry + ".", result.counted.flatMap(t => t.refs)));
  const earlier = e.people.flatMap(p => p.ties.filter(t => t.kind === "earlier stance" && (METHOD_EXTENSIONS.countSameBodyEarlierEdition || t.earlierStance?.kind !== "earlier edition")).map(t => ({ p, t })));
  const earlierPeople = [...new Set(earlier.map(({p}) => p))];
  const leaders = earlierPeople.filter(p => p.chair);
  const countEarlier = earlierPeople.filter(countedInDecision).length;
  const countDeciders = e.votingCount ?? e.people.filter(countedInDecision).length;
  const earlierLines = [
    ...(leaders.length || (countDeciders && countEarlier > countDeciders / 2) ? [line((leaders.length ? "Leader: " + leaders.map(p => p.name).join(", ") + ". " : "") + countEarlier + " of " + countDeciders + " members counted in the decision held earlier positions (" + [...new Set(earlier.map(({t}) => t.earlierStance!.kind))].join(", ") + ").", earlier.flatMap(({ t }) => t.refs))] : []),
    line(earlierPeople.length + " member" + (earlierPeople.length === 1 ? "" : "s") + " with an established earlier position." + (!e.people.some(p => p.chair) ? " Leader not identified." : leaders.length ? " A leader held one." : " No leader with a recorded earlier position."), earlier.flatMap(({t}) => t.refs)),
    ...earlier.map(({p,t}) => line(p.name + " — " + t.earlierStance!.kind + ", " + t.earlierStance!.direction + " recommendation. " + participation(e,p) + " " + t.purpose, t.refs)),
    ...(e.issuerEarlierDirection ? [line(e.issuer + " — earlier recommendation, " + e.issuerEarlierDirection + " direction. " + e.issuerPrior.reason, e.issuerPrior.refs)] : []),
    ...(e.people.some(p => p.decided === "unknown") ? [line("Who voted is not published; listed members are counted unless a withdrawal is established.", e.checks.voting.refs)] : []),
    ...(e.earlierChecks?.checked ?? []).map(n => line("Checked: " + n.text, n.refs)),
    ...(e.earlierChecks?.notChecked ?? [{text:"Earlier positions not checked.", refs:[]}]).map(n => line("Not checked: " + n.text, n.refs)),
  ];
  const unplacedLines = result.unplaced.map(t => line(t.person + " — " + t.payer + ": could set " + t.levels.map(l => l === "direct" ? "step 2 (step 1 for a leader or majority)" : "step 3").join(" or ") + " if the missing facts are established.", t.refs));
  const c = e.coverage;
  const coverageText = formCoverage[e.slug] ?? c.money.reason;
  const studyCoverage = rows[1]!;
  const coverageLabel = (key: keyof typeof c) => !c[key].complete ? "Evidence incomplete" : key === "roster" ? "Named roster identified" : key === "funders" ? "Funder and role identified" : "Evidence for this coverage check recorded";
  const sections = [
    { title: "Who funded the guideline and what did they control?", lines: e.payers.map(p => line(`${p.name}. ${p.control} Gains directly if the advice is followed: ${words[p.direct]}. Could benefit indirectly if the advice is followed: ${words[p.indirect]}.`, p.refs)) },
    { title: "What AskRigor was able to check", lines: [...Object.entries(c).filter(([key]) => key !== "money")
      .map(([key, v]) => line(`${coverageNames[key as keyof typeof c]} — ${coverageLabel(key as keyof typeof c)}. ${key === "study" && e.slug === "nice-falls-risk-prediction-2025" ? studyCoverage.text : fundingWords(e, v.reason)}`, v.refs))] },
    { title: "Earlier advice and other links", lines: [line(`${e.issuer} had already given the same advice: ${words[e.issuerPrior.status]}. ${e.issuerPrior.reason}`, e.issuerPrior.refs), ...e.widerNotes.map(note =>
      e.slug === "bmj-2025-colonoscopy-polyp-detection" && note.refs.includes("registry-byline")
        ? line("Joseph C Anderson helped write the guideline article, which lists this coauthor’s workplaces as White River Junction VAMC and the University of Connecticut. CMS Open Payments (the US government register of payments from health companies) has food and drink entries for a gastroenterologist named Joseph Anderson, recorded in Windsor, Vermont, and Farmington, Connecticut. The entries name Lenvima and VIO3 APC3. AskRigor did not establish that the entries are this coauthor’s, and the documents do not establish that this author was on the decision panel, so these entries do not set the step.", note.refs)
        : note)] },
    { title: "Studies and research summaries", lines: e.studies.map(l => line(l.text.replace("The contributor statement identifies PW’s study-design, data and analysis roles. Pu Wang is a guideline coauthor.", "Guideline coauthor Pu Wang helped design that study and worked on its data and analysis."), l.refs)) },
    { title: "Gaps in the record", lines: e.gaps.map(g => line(sharedUsSearchSummary(e) && g.startsWith(sharedUsSearch) ? g.replace(sharedUsSearch, sharedUsSearchSummary(e)) : g)) },
    { title: "When AskRigor checked this page", lines: e.history.map(h => line(datesInWords(h.date) + " — " + h.text.replace("AskRigor first reviewed this edition for the Atlas pilot. The pilot scheduled the next check.", "AskRigor first reviewed this edition and scheduled the next check.").replace("For the pilot, AskRigor first checked", "AskRigor first checked"))) },
  ];
  return { ...result, recordResult, completeness, earlierLines, assumptionLines, unplacedLines, mark: result.mark && !reopened, hold: reopened === "unavailable" ? "AskRigor could not check right now whether an error has been reported on this page, so the mark is on hold."
    : reopened ? "Someone reported an error on this page. AskRigor is checking it again, so the mark is on hold." : "",
    advice: adviceSummary(e), gloss: e.wording && quoteGloss[e.slug], checks: rows,
    summary: countSentence(rows.map(r => r.outcome)), readerEvidence: readerEvidence(e),
    reportingPeriod: line("Reporting years for this recommendation: " + e.period, [...c.money.refs, ...c.threeYears.refs]),
    decisionAssumption: result.step > 0 ? `For the scale calculation only, AskRigor includes ${e.people.filter(countedInDecision).length} of the ${e.people.length} listed members in the assumed decision group; this is not a count of votes.` : "",
    ...stepEvidence(e, result.step), possibleHigherStep: result.openSteps.length ? line("The gaps leave open worse " + (result.openSteps.length === 1 ? "step " : "steps ") + result.openSteps.join(", ") + ".", (e.recordGaps ?? []).flatMap(g => g.refs)) : undefined, sections,
    moneyCoverage: line(coverageText + (e.slug === "who-meningitis-gram-stain-2025" ? " " + fundingWords(e, c.money.reason) : ""), c.money.refs), hasPayments: e.people.some(p => p.registerYears?.length || p.ties.some(t => payments(t).length)), hasPaymentAmounts: e.people.some(p => p.ties.some(t => payments(t).some(row => row.amount !== null && row.currency !== null))),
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
export const COMPARISON_NOTE = "This comparison asks what would change if one calculation rule changed, not which recommendation is better. Each row changes one rule at a time. The change columns count recommendations whose final mark or step changes, not changes to each individual check or link. A zero in a change column does not mean there was no workplace funding or that no individual check changed. The last column counts recommendations where either set of rules leaves a question about links or the step unanswered.";
export const COMPARISON_COLUMNS = ["Rule changed", "Mark changes", "Step changes", "Mark, step or both change", "Information missing under either rule"];
export function comparisons(entries: readonly GuidelineEntry[]) {
  return [
    sensitivity(entries, "threeYears", "Use the three years before publication for payments"),
    sensitivity(entries, "employer", "Treat payments to a workplace as payments to the person"),
    sensitivity(entries, "wider", "Also withhold the mark for other personal interests"),
  ];
}
