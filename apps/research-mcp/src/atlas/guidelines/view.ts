import { CHECKS, type GuidelineEntry, type Member, type Tie } from "./entry.js";
import { derive, DISCLAIMER, MARK, MISSING_WORDING, participated, RECUSAL_NOTE, STATUS, tieLevel, TIE_NOTE } from "./derive.js";

export const pathOf = (entry: GuidelineEntry) => "/atlas/guidelines/" + entry.slug;
export type Line = { text: string; refs: string[] };
const line = (text: string, refs: string[] = []): Line => ({ text, refs });
const words = { yes: "Yes", no: "No", unknown: "Can't tell" };
const tookPart = { yes: "No", no: "Yes", unknown: "Can't tell" };
const tieKinds = { personal: "paid to the person (money, travel, meals or gifts)",
  employer: "paid to the person's employer (for example for a study the person runs)",
  study: "linked to a study this advice rests on", practice: "earns income from doing the treatment",
  position: "had already spoken or written about this in public", other: "other link to the subject" };
const end = (s: string) => /[.!?]$/u.test(s) ? s : s + ".";
export const EMPTY_SECTION = "AskRigor has no details to list here.";
export const PEOPLE_NOTE = "AskRigor's note: AskRigor counts listed members in the decision unless the record says they did not take part in that decision. Each count below covers listed payments, including money or goods for a workplace, research or another recipient. A form may group several fees together. Amounts in a payment register may relate to a tie the person also reported on a form. Totals add only the amounts shown, separately for each currency.";
export const PAGE_LIST = "Guidelines: how the advice was made and who was paid";
export const OVERDUE = "AskRigor’s next check is overdue.";
export const sourceAccess = { opened: "AskRigor opened the source", "official index": "Listed in the publisher’s index",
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
  const parts = [`${rows.length} payment${rows.length === 1 ? "" : "s"} listed`];
  for (const [currency, cents] of [...totals].sort(([a], [b]) => a.localeCompare(b))) {
    parts.push(`${currency} ${(cents / 100n).toLocaleString("en-US")}.${String(cents % 100n).padStart(2, "0")} (${currencyNames.of(currency)})`);
  }
  for (const [currency, count] of unknownAmounts) {
    const unit = currency ? ` (${currency}, ${currencyNames.of(currency)})` : "";
    parts.push(`${count} with amount unknown${unit}`);
  }
  if (noCurrency) parts.push(`${noCurrency} with currency unknown`);
  return parts.join(" · ");
}
function tieLines(p: Member, t: Tie, introduceRegister = false): Line[] {
  // The short result can appear alone on the listing, before the section on sources.
  const source = introduceRegister ? t.checkedAgainst
    .replace(/^CMS Open Payments\b/u, "CMS Open Payments (the US government register of payments from health companies)")
    .replace(/^Disclosure UK\b/u, "Disclosure UK (a public list of payments reported by drug companies)")
    .replace(/^Medicines Australia register\b/u, "Medicines Australia’s list of payments from drug companies to health professionals")
    : t.checkedAgainst;
  const payerStatus = t.industryPayer ? `Paid by a drug, device or other health company: ${words[t.industryPayer]}. ` : "";
  const rows = payments(t);
  const employerMention = t.kind === "employer" && !rows.length;
  const leadWithPurpose = employerMention || t.kind === "study";
  const link = t.kind === "study" && t.inField !== "yes" ? "linked to a study" : tieKinds[t.kind];
  const kind = employerMention ? "" : end(link) + " ";
  return (rows.length ? rows : [null]).map(payment => line(`${p.name} — ${kind}${leadWithPurpose ? end(t.purpose) + " " : ""}Company or study: ${end(t.payer)} Dates: ${end(payment?.date ?? t.dates)} ` +
    (payment ? `${paymentText(payment)}. ` : "") + (payment?.record ? `Payment record ${payment.record}. ` : "") +
    `${leadWithPurpose ? "" : end(t.purpose) + " "}${payerStatus}About the same illness or treatment as this advice: ${words[t.inField]}. In the years the guideline's makers asked members to report: ${words[t.inPeriod]}. ` +
    (t.afterDecision ? "This link began after the panel decided on the advice. " : "") +
    `Source AskRigor checked: ${end(source)}`, [...new Set([...t.refs, ...p.refs])]));
}
export function memberView(p: Member) {
  const form = p.declarationRead === "none published" ? "AskRigor could not find a published form" : p.declarationRead;
  const decision = p.decided === "no" || p.leftDecision === "yes" ? "No"
    : p.leftDecision === "unknown" ? words.unknown : words[p.decided];
  const vote = p.leftDecision === "no" ? words[p.decided] : tookPart[p.leftDecision];
  const entries = p.ties.flatMap(t => payments(t).map(payment => ({ payment, refs: t.refs })));
  const register = (p.registerYears ?? []).map(year => {
    const rows = entries.filter(({ payment }) => payment.record && payment.date?.startsWith(year + "-"));
    return line(`CMS Open Payments, general payments in ${year}: ${paymentSummary(rows.map(r => r.payment))}.`,
      [...new Set(rows.flatMap(r => r.refs))]);
  });
  const paymentCount = entries.length ? paymentSummary(entries.map(r => r.payment))
    : p.declarationRead === "yes" ? "no payments on the form AskRigor read"
    : "payments not known: AskRigor could not read this person's form";
  const summary = `${p.name} — ${p.role} · ${paymentCount}`;
  const allUnknown = decision === words.unknown && tookPart[p.leftDiscussion] === words.unknown && vote === words.unknown;
  const participation = allUnknown
    ? "AskRigor's note: The list names this person, but the record does not say whether they took part in the discussion or voted, and AskRigor counts them in the decision because it found no record that they stepped aside."
    : `Took part in deciding: ${decision}. Took part in the discussion: ${tookPart[p.leftDiscussion]}. Voted: ${vote}.`;
  const record = allUnknown && p.recusal === "The panel list names this person. AskRigor found no record saying the person stepped aside from this decision."
    ? "" : p.recusal + " ";
  return { summary, lines: [line(participation, p.refs),
    line(`${record}AskRigor read the whole form on which this person reported payments: ${form}.`, p.refs),
    ...(register.length ? [line("AskRigor's note: The yearly totals include payments for any product. A payment can fall outside the dates the form asks about.")] : []),
    ...register, ...p.ties.flatMap(t => [
      ...tieLines(p, t), ...(t.countingNote ? [line("AskRigor's note: " + t.countingNote.text, t.countingNote.refs)] : []),
    ])] };
}

type Section = { title: string; lines: Line[] } | { title: string; members: ReturnType<typeof memberView>[] };
export function guidelineView(e: GuidelineEntry, day: string, reopened: boolean | "unavailable" = false) {
  const result = derive(e, day);
  const reasons = [...result.unmet, ...result.otherReasons];
  if (reopened) reasons.push(reopened === "unavailable" ? "AskRigor could not check right now whether an error has been reported on this page, so the mark is on hold."
    : "Someone reported an error on this page. AskRigor is checking it again, so the mark is on hold.");
  const mark = result.mark && !reopened;
  const explanation: Line[] = [];
  const payer = result.step === 1 ? e.payers.find(p => p.direct === "yes") : e.payers.find(p => p.indirect === "yes");
  const ties = e.people.flatMap(person => person.ties.map(tie => ({ person, tie, level: tieLevel(tie) })));
  const example = result.step === 1 ? ties.find(t => t.person.chair && t.level === "direct")
    ?? ties.find(t => participated(t.person) && t.level === "direct")
    : result.step === 2 ? ties.find(t => participated(t.person) && t.level === "direct")
    : result.step === 3 ? ties.find(t => participated(t.person) && t.level === "indirect")
    : ties.find(t => t.level === "direct") ?? ties.find(t => t.level === "indirect");
  if (!result.step) explanation.push(line("What was published does not show which of the five levels applies."));
  if (result.step === 5) {
    explanation.push(line("In the records AskRigor checked, no panel member had a money tie about this advice in the years the guideline's makers asked members to report."));
    const outside = ties.find(({ tie }) => (tie.kind === "personal" || tie.kind === "employer") && tie.inPeriod === "no");
    if (outside) {
      const who = outside.tie.kind === "personal" ? outside.person.name : outside.person.name + "’s employer";
      explanation.push(line(`${who} was paid by ${outside.tie.payer} outside those dates (${outside.tie.dates}).`, outside.tie.refs));
    }
  }
  if (result.step === 4 && result.industry === "Yes") explanation.push(line(RECUSAL_NOTE));
  if (payer && (result.step === 1 || result.step === 3))
    explanation.push(line(`${payer.name} paid for this guideline and ${payer.direct === "yes" ? "gains directly" : "could benefit indirectly"} if the advice is followed. ${payer.control}`, payer.refs));
  else if (example) explanation.push(tieLines(example.person, example.tie, true)[0]!);
  if ([1, 2, 3].includes(result.step) && Object.entries(e.coverage).some(([key, c]) => key !== "threeYears" && !c.complete))
    explanation.push(line(example && !["personal", "employer"].includes(example.tie.kind) ? "This level is based on a published link to the subject. AskRigor could not check every other possible tie." : "This level is based on a money tie written in what was published. AskRigor could not check every other possible tie."));
  if (payer || example?.tie.kind === "personal" || example?.tie.kind === "employer" || (result.step === 4 && result.industry === "Yes")) explanation.push(line(TIE_NOTE));
  const sections: Section[] = [
    { title: "How the panel worked", lines: Object.entries(CHECKS).map(([k, label]) => {
      const c = e.checks[k as keyof typeof CHECKS];
      return line(`${label} — ${STATUS[c.status]}. ${c.reason}`, c.refs);
    }) },
    { title: "Who wrote the advice, and who stepped aside", members: e.people.map(memberView) },
    { title: "Who paid for the guideline, and what say they had", lines: e.payers.map(p => line(`${p.name}. ${p.control} ` +
      `Gains directly if the advice is followed: ${words[p.direct]}. Could benefit indirectly if the advice is followed: ${words[p.indirect]}.`, p.refs)) },
    { title: "What AskRigor was able to read", lines: [line(`Years the guideline's makers asked members to report: ${e.period}`), ...Object.entries(e.coverage)
      .map(([k, c]) => line(`${coverageNames[k as keyof typeof coverageNames]} — ${c.complete ? "Complete" : "Incomplete"}. ${c.reason}`, c.refs))] },
    { title: "Other personal interests", lines: [line(`${e.issuer} had already given the same advice before: ${words[e.issuerPrior.status]}. ${e.issuerPrior.reason}`, e.issuerPrior.refs), ...e.widerNotes] },
    { title: "The research summaries and studies the advice rests on", lines: e.studies },
    { title: "What was not checked", lines: e.gaps.map(gap => line(gap)) },
    { title: "When AskRigor checked this page", lines: e.history.map(h => line(`${h.date} — ${h.text}`)) },
  ];
  const missing = result.unmet.length;
  const count = missing ? `${12 - missing} ${missing === 11 ? "is" : "are"} met and ${missing} ${missing === 1 ? "is" : "are"} not (listed next).`
    : "all 12 checks are met. See below for why the mark is on hold.";
  return { ...result, mark, position: result.label, explanation, summary: mark ? MARK :
    `For this advice, ${count} This says nothing about whether the advice itself is right.`,
    reasons, disclaimer: DISCLAIMER,
    moneyBasis: e.coverage.money.complete ? "This answer about payments comes from what the panel members reported themselves. " + e.coverage.money.reason : e.coverage.money.reason,
    dates: `Checked by AskRigor on ${e.checked}. Next check by ${e.recheckBy}.`,
    details: `${e.issuer} · ${e.edition} · Published ${e.publicationDate} · ${e.country} · ${end(e.language)} Last search for studies: ${end(e.lastSearch)}`,
    applicability: `Who the advice is for: ${end(e.population)} How strongly the panel advises it: ${end(e.strength)} How sure the panel says it is of the evidence: ${end(e.certainty)}`,
    wording: e.wording ?? MISSING_WORDING, sections };
}
const coverageNames = { roster: "The list of panel members, with its leaders and patient members", money: "Payments to panel members from companies",
  study: "Panel members' roles in the studies the advice rests on", wider: "Other personal interests", funders: "Who paid for the guideline",
  threeYears: "Payments in the three years before the guideline was published (the same window for every guideline)" };
