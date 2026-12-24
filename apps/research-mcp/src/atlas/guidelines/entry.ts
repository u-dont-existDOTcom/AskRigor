import { z } from "zod";

export const CHECKS = {
  scope: "Does it say who the advice is for and which choices were compared?", search: "Does it say how and when the studies were searched for?", outcomes: "Does it weigh the benefits against the harms and the burden on patients?",
  certainty: "Does it say how sure the panel is and how strongly it advises?", values: "Does it say how patients' own priorities were taken into account?", interests: "Are each panel member's money ties published?",
  voting: "Does it say who could vote and who stepped aside?", funding: "Does it say who paid for the guideline and whether the payer could change it?", review: "Was it reviewed by outsiders, and are disagreements shown?",
  currency: "Is there a plan to keep the advice up to date?",
} as const;
const text = z.string().trim().min(1);
const day = z.iso.date();
const url = z.url({ protocol: /^https?$/ });
const refs = z.array(text);
const cited = refs.min(1);
const answer = z.enum(["yes", "no", "unknown"]);
const coverage = z.object({ complete: z.boolean(), refs, reason: text });
const identityPlaces = z.array(z.object({text,refs:cited}));
const note = z.object({ text, refs, identityPlaces: identityPlaces.optional() });
// A researcher records these judgments against the cited record; never infer them from wording.
const provenance = z.enum(["guideline declaration", "register", "other record"]);
const declarationTiming = z.object({
  undated: z.boolean(),
  window: z.enum(["unknown", "within", "wider", "past decision", "outside"]),
  cleared: z.object({
    reason: z.enum(["dated record", "statement window", "mandatory register"]),
    refs: cited,
    register: text.optional(),
    mandatory: z.literal(true).optional(),
    coversMemberAndPaymentEveryYear: z.literal(true).optional(),
  }).superRefine((v, ctx) => {
    if (v.reason === "mandatory register" && (!v.register || !v.mandatory || !v.coversMemberAndPaymentEveryYear))
      ctx.addIssue({ code: "custom", message: "Register clearance requires mandatory reporting, member and link coverage in every reporting year, and its name" });
  }).optional(),
});
const ownership = z.object({
  healthCompany: answer, personalStake: answer,
  relationship: z.enum(["same", "different", "too vague", "unknown"]),
  publicRecord: note,
});
const earlierStance = z.object({
  kind: z.enum(["other guideline", "earlier edition", "signed article"]),
  direction: z.enum(["same", "opposite"]),
});
const recordGap = z.object({
  group: z.enum(["maker", "askrigor", "no public register"]),
  text, refs,
  checks: z.array(z.string()).optional(),
  short: text.optional(),
  // The gap's consequences are recorded as facts, not inferred from its text.
  leader: z.boolean().optional(), funder: z.boolean().optional(),
  funderIndirect: z.boolean().optional(),
  unidentifiedMembers: z.number().int().nonnegative().optional(),
});
const earlierChecks = z.object({ checked: z.array(note), notChecked: z.array(note) });
const interest = z.object({
  kind: z.enum(["personal", "employer", "study", "practice", "position", "other", "ownership", "earlier stance"]),
  provenance, declarationTiming: declarationTiming.optional(),
  missingDate: z.enum(["form date","decision date","reporting years","link date"]).optional(),
  ownership: ownership.optional(), earlierStance: earlierStance.optional(),
  relatedResearchRole: z.boolean().optional(),
  // For otherwise unclassified declarations, record whether a financial interest is established or remains possible.
  financialInterest: answer.optional(),
  // Unresolved kind, separate from the mildest kind established for the assigned result.
  kindUnestablished: z.object({
    fact: z.enum(["study leadership", "personal payment"]),
    readRefs: cited,
    settlingRecord: z.object({text, refs}),
  }).optional(),
  payer: text, purpose: text,
  // Short plain description of a link for the reader overview, supported by its existing refs.
  readerDescription: text.optional(), readerKind: text.optional(),
  readerReportingNote: z.object({text,refs:cited}).optional(),
  relatedProductCompanies: z.array(text).optional(),
  namedCompanies: z.array(text).optional(),
  // A researcher identifies actual organization names and whether the record leaves additional payers unnamed.
  readerPayers: z.object({names:z.array(text), moreUnnamed:z.boolean()}).superRefine((v,ctx)=>{
    if(new Set(v.names).size!==v.names.length)ctx.addIssue({code:"custom",message:"Duplicate reader payer name"});
  }).optional(),
  companyProductChecks: z.array(z.object({company:text,status:answer,text,refs:cited})).optional(),
  // Explicit source judgment: the member, not AskRigor, described the link as unrelated.
  declaredUnrelated: z.literal(true).optional(),
  // Verbatim form language is source-bound, separate from the editorial description.
  declarationQuote: z.object({ text, refs: cited }).optional(), countingNote: note.optional(), dates: text, inField: answer, inPeriod: answer, inThreeYears: answer,
  // Each item is one listed payment. A record can name several, or give no amount or currency.
  payments: z.array(z.object({
    amount: z.string().regex(/^\d+(?:\.\d{1,2})?$/u).nullable(),
    currency: z.string().regex(/^[A-Z]{3}$/u).nullable(),
    date: text.optional(), record: text.optional(),
  })).optional(),
  industryPayer: answer.optional(), afterDecision: z.boolean().optional(), checkedAgainst: text, refs: cited,
}).superRefine((tie, ctx) => {
  const issue = (message: string) => ctx.addIssue({ code: "custom", message });
  if (tie.kindUnestablished && tie.kind !== "other") issue("Unestablished kind belongs to a recorded other link");
  if (tie.declaredUnrelated && (tie.inField !== "no" || tie.provenance !== "guideline declaration")) issue("An unrelated declaration requires a declaration record and a different field");
  if (tie.declarationQuote && tie.provenance !== "guideline declaration") issue("A declaration quotation requires guideline declaration provenance");
  if (tie.declarationTiming && tie.provenance !== "guideline declaration") issue("Declaration timing requires guideline declaration provenance");
  if ((tie.kind === "ownership") !== !!tie.ownership) issue("Ownership details belong to an ownership link");
  if ((tie.kind === "earlier stance") !== !!tie.earlierStance) issue("Earlier stance direction and kind are required only for an earlier stance link");
});
const member = z.object({
  name: text, role: text, chair: z.boolean(), decided: answer, leftDiscussion: answer, leftDecision: answer,
  registerSearch: z.object({status:z.enum(["searched","not covered","not searched"]),npi:z.string().regex(/^\d{10}$/u).optional(),refs:cited}).optional(),
  registerYears: z.array(z.string().regex(/^\d{4}$/u)).optional(),
  // Drafting exclusion is not proof of withdrawal from discussion or final decision.
  draftingExclusion: note.optional(),
  declarationRead: z.enum(["yes", "no", "none published"]), recusal: text, refs: cited, ties: z.array(interest),
  // A published declaration summary is distinct from reading the individual form or checking payment records.
  declarationStatement: z.object({ text, refs: cited }).optional(),
  // A possible earlier guideline role is not an established earlier stance or a step-setting link.
  possibleEarlierRole: z.object({ text, refs: cited }).optional(),
  // A register line about this member that is not a link the steps count, shown on the member's own entry.
  notes: z.array(note).optional(),
  // An outside record can be attributed only with cited evidence beyond a matching name.
  memberMatches: z.array(z.object({ records: cited, text, refs: cited, identityPlaces: identityPlaces.optional() })).optional(),
});
const checkDocumentKinds = ["guideline", "methods", "supplement", "maker page"] as const;
const notTrueBasis = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("the record says so"), part: text, refs: cited }),
  z.object({ kind: z.literal("read in full"), part: text, documents: z.array(z.object({
    kind: z.enum(checkDocumentKinds), status: z.enum(["read in full", "none exists"]), refs: cited,
  })).min(1) }),
]);
const processCheck = z.object({
  status: z.enum(["Documented", "Falls short", "Unclear", "Does not apply"]), reason: text, refs,
  notTrueBasis: notTrueBasis.optional(),
});
const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100);

export const guidelineSchema = z.object({
  slug, title: text, issuer: text, topic: text, country: text, edition: text, publicationDate: day,
  language: text, url, lastSearch: text, wording: text.nullable(), translation: z.object({ text, by: text }).nullable(),
  population: text, strength: text, certainty: text, recommendationRefs: refs,
  readerTerms: z.record(text,text).optional(),
  // Reader display aliases never replace the original payer or source wording.
  readerPayerNames: z.array(z.object({name:text, aliases:z.array(text)})).optional(),
  readerNonCompanyPayers: z.array(text).optional(),
  readerContext: z.object({ maker: z.object({ text, refs: cited }), advice: z.object({ text, refs: cited }), strengthMeaning: z.object({ text, refs: cited }) }).optional(),
  sources: z.record(text, z.object({
    url, page: text, date: day, quote: text.nullable(),
    depth: z.enum(["extract", "abstract", "full text", "not read"]),
    access: z.enum(["opened", "official index", "labelled copy", "indexed extract", "not reached"]),
    makerUrl: url.optional(),
    // For sources cited by a member link: maker record, external member record, or context only.
    memberRecord: z.enum(["maker", "outside", "context"]).optional(),
  }).superRefine((source, ctx) => {
    if (source.access === "labelled copy" && !source.makerUrl)
      ctx.addIssue({ code: "custom", message: "A labelled copy needs its maker's record" });
    if (source.access === "not reached" ? source.quote !== null || source.depth !== "not read"
      : source.quote === null || source.depth === "not read")
      ctx.addIssue({ code: "custom", message: "Read depth and quotation must agree with the access route" });
  })),
  checks: z.record(z.enum(Object.keys(CHECKS) as [keyof typeof CHECKS, ...(keyof typeof CHECKS)[]]), processCheck),
  // The process judgment date is separate from the link/record review date.
  processCheckDate: day.optional(),
  // Distinguish unread individual forms from obtaining only a published summary.
  // A published row for each member is not a separately signed form.
  declarationRecordKind: z.literal("published list").optional(),
  unreadForms: z.enum(["not obtained","obtained but not read in full"]).optional(),
  period: text, periodRefs: refs.optional(),
  coverage: z.object({ roster: coverage, money: coverage, study: coverage, wider: coverage, funders: coverage,
    threeYears: coverage }),
  people: z.array(member), payers: z.array(z.object({ name: text, control: text, direct: answer, indirect: answer.default("unknown"), refs: cited })),
  issuerPrior: z.object({ status: answer, reason: text, refs }), widerNotes: z.array(note), studies: z.array(note),
  // Legacy narrative gaps are preserved as evidence until the reader migration is complete.
  recordGaps: z.array(recordGap).optional(),
  earlierChecks: earlierChecks.optional(),
  issuerEarlierDirection: z.enum(["same", "opposite"]).optional(),
  votingCount: z.number().int().positive().optional(),
  // A maker's published financial-interest voting rule; membership is derived from the recorded links.
  votingRule: z.object({ text, refs: cited, memberNote: text, tally: z.object({ for: z.number().int().nonnegative(), against: z.number().int().nonnegative(), refs: cited }).optional() }).optional(),
  gaps: z.array(text), checked: day, recheckBy: day, minutes: z.number().nonnegative(),
  timing: z.literal("single-entry fix").optional(),
  history: z.array(z.object({ date: day, text })).min(1),
}).superRefine((entry, ctx) => {
  const problem = (message: string) => ctx.addIssue({ code: "custom", message });
  const verify = (ids: string[], required = false, needsRecord = false) => {
    if (required && !ids.length) problem("Evidence reference required");
    if (needsRecord && !ids.some(id => {
      const source = entry.sources[id];
      return source && ["opened", "official index", "labelled copy"].includes(source.access);
    })) problem("An opened record, official index or labelled copy is required");
    for (const id of ids) if (!Object.hasOwn(entry.sources, id)) problem("Unknown evidence reference: " + id);
  };
  verify(entry.recommendationRefs, entry.wording !== null);
  if (entry.periodRefs) verify(entry.periodRefs, true);
  if (entry.readerContext) for (const fact of Object.values(entry.readerContext)) verify(fact.refs, true, true);
  for (const check of Object.values(entry.checks)) {
    verify(check.refs, check.status !== "Unclear", check.status === "Documented");
    if (!entry.processCheckDate) continue; // Existing unreviewed entries and legacy fixtures.
    if (check.status === "Does not apply") problem("A reviewed check must be judged True, Not true or Can't tell");
    const basis = check.notTrueBasis;
    if (check.status === "Falls short" && !basis) problem("Not true requires an explicit record or full-reading basis");
    if (check.status !== "Falls short" && basis) problem("Not true basis belongs only to a Not true judgment");
    if (!basis) continue;
    if (basis.kind === "the record says so") {
      verify(basis.refs, true, true);
      if (!basis.refs.every(id => check.refs.includes(id) && entry.sources[id]?.quote))
        problem("The explicit record must be quoted among the check references");
    } else {
      if (!checkDocumentKinds.every(kind => basis.documents.some(doc => doc.kind === kind)))
        problem("Full-reading basis must cover guideline, methods, supplement and maker page");
      for (const doc of basis.documents) {
        verify(doc.refs, true, true);
        if (!doc.refs.every(id => check.refs.includes(id) && entry.sources[id]?.quote))
          problem("Full-reading basis needs quoted evidence among the check references");
        if (doc.status === "read in full" && !doc.refs.every(id => entry.sources[id]?.depth === "full text"))
          problem("A partially read document cannot support a full-reading basis");
      }
    }
  }
  for (const item of Object.values(entry.coverage)) verify(item.refs, item.complete, item.complete);
  verify(entry.issuerPrior.refs, entry.issuerPrior.status !== "unknown");
  if (entry.coverage.roster.complete && !entry.people.length) problem("Complete roster needs named members");
  if (entry.coverage.money.complete && (!entry.coverage.roster.complete || entry.people.some(p => p.declarationRead !== "yes")))
    problem("Complete money records need a complete roster and a declaration read in full for every member");
  if (entry.coverage.funders.complete && !entry.payers.length) problem("Identify the funding, including self-funding");
  if (new Set(entry.people.map(p => p.name)).size !== entry.people.length) problem("Duplicate panel member");
  if (entry.votingRule) {
    verify(entry.votingRule.refs, true, true);
    if (entry.votingRule.tally) { verify(entry.votingRule.tally.refs, true, true); if (entry.votingCount !== entry.votingRule.tally.for + entry.votingRule.tally.against) problem("Voting tally must agree with the reported vote count"); }
  }
  const placeWords = (value:string) => value.toLowerCase().replace(/[’‘]/gu,"'");
  const verifyIdentityPlaces = (n:{text:string;refs:string[];identityPlaces?:{text:string;refs:string[]}[]}) => {
    for(const place of n.identityPlaces??[]){
      if(!placeWords(n.text).includes(placeWords(place.text))) problem("Identity place is not in the note");
      if(!place.refs.every(id=>n.refs.includes(id)&&placeWords(entry.sources[id]?.quote??"").includes(placeWords(place.text))))
        problem("Identity institution or place needs a literal quotation in a cited source");
    }
  };
  for (const p of entry.people) {
    verify(p.refs, true, true);
    if (p.registerSearch) verify(p.registerSearch.refs,true);
    if (p.draftingExclusion) verify(p.draftingExclusion.refs, true, true);
    if (p.declarationStatement) verify(p.declarationStatement.refs, true, true);
    if (p.possibleEarlierRole) verify(p.possibleEarlierRole.refs, true, true);
    for (const n of p.notes ?? []) { verify(n.refs, true, true); verifyIdentityPlaces(n); }
    if (p.decided === "yes" && p.leftDecision === "yes") problem("Contradictory decision for " + p.name);
    const matched = new Set<string>();
    for (const match of p.memberMatches ?? []) {
      verifyIdentityPlaces(match);
      verify(match.records, true);
      verify(match.refs, true, true);
      if (!match.refs.some(id => !match.records.includes(id))) problem("Identity match needs corroborating evidence beyond the outside record");
      for (const id of match.records) {
        if (entry.sources[id]?.memberRecord !== "outside" || !match.refs.includes(id)) problem("Identity match must cite the external member record: " + id);
        matched.add(id);
      }
    }
    for (const tie of p.ties) {
      if(entry.readerContext&&!tie.readerPayers)problem("Reader link needs explicit organizations and unnamed-payer flag");
      verify(tie.refs, true, true);
      if (tie.declarationQuote) {
        verify(tie.declarationQuote.refs, true, true);
        if (!tie.declarationQuote.refs.some(id => tie.refs.includes(id) && entry.sources[id]?.quote?.includes(tie.declarationQuote!.text))) problem("Declaration quotation must be verbatim in a cited source");
      }
      const linkRefs = [...tie.refs, ...(tie.countingNote?.refs ?? []), ...(tie.ownership?.publicRecord.refs ?? []), ...(tie.declarationTiming?.cleared?.refs ?? [])];
      if (entry.sources[tie.refs[0]!]?.memberRecord === "context") problem("A contextual source cannot be the member's link record");
      for (const id of linkRefs) {
        const kind = entry.sources[id]?.memberRecord;
        if (!kind) problem("Member link source needs a record classification: " + id);
        if (kind === "outside" && !matched.has(id)) problem("External member record needs a cited identity match beyond the name: " + id);
      }
      if (tie.readerReportingNote) verify(tie.readerReportingNote.refs,true,true);
      if (tie.kindUnestablished) {
        verify(tie.kindUnestablished.readRefs, true, true);
        verify(tie.kindUnestablished.settlingRecord.refs);
      }
      if (tie.countingNote) verify(tie.countingNote.refs, true, true);
      if (tie.ownership) verify(tie.ownership.publicRecord.refs);
      for(const product of tie.companyProductChecks??[]) verify(product.refs,true);
      if (tie.declarationTiming?.cleared) verify(tie.declarationTiming.cleared.refs, true, true);
    }
  }
  for (const gap of entry.recordGaps ?? []) verify(gap.refs);
  for (const n of [...(entry.earlierChecks?.checked ?? []), ...(entry.earlierChecks?.notChecked ?? [])]) verify(n.refs);
  if (entry.issuerEarlierDirection && entry.issuerPrior.status !== "yes") problem("An earlier issuer direction requires a recorded earlier position");
  for (const payer of entry.payers) verify(payer.refs, true, true);
  for (const n of [...entry.widerNotes, ...entry.studies]) verify(n.refs, true, true);
  const processRefs = new Set(Object.values(entry.checks).flatMap(check => check.refs));
  if (Object.entries(entry.sources).some(([id, source]) => source.date > (entry.processCheckDate && processRefs.has(id) && id.startsWith("process-") ? entry.processCheckDate : entry.checked)))
    problem("Entry checked date precedes a source check");
  if (entry.history.at(-1)?.date !== entry.checked || entry.history.some((h, i) => i > 0 && h.date < entry.history[i - 1]!.date)) problem("Check history must be ordered and end on the entry check date");
  if (entry.recheckBy < entry.checked) problem("Recheck date precedes check");
});
export type GuidelineEntry = z.infer<typeof guidelineSchema>;
export type Member = GuidelineEntry["people"][number];
export type Tie = Member["ties"][number];
