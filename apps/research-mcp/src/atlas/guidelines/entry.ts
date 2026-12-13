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
const note = z.object({ text, refs });
const interest = z.object({
  kind: z.enum(["personal", "employer", "study", "practice", "position", "other"]),
  payer: text, purpose: text, countingNote: note.optional(), dates: text, inField: answer, inPeriod: answer, inThreeYears: answer,
  // Each item is one listed payment. A record can name several, or give no amount or currency.
  payments: z.array(z.object({
    amount: z.string().regex(/^\d+(?:\.\d{1,2})?$/u).nullable(),
    currency: z.string().regex(/^[A-Z]{3}$/u).nullable(),
    date: text.optional(), record: text.optional(),
  })).optional(),
  industryPayer: answer.optional(), afterDecision: z.boolean().optional(), checkedAgainst: text, refs: cited,
});
const member = z.object({
  name: text, role: text, chair: z.boolean(), decided: answer, leftDiscussion: answer, leftDecision: answer,
  registerYears: z.array(z.string().regex(/^\d{4}$/u)).optional(),
  declarationRead: z.enum(["yes", "no", "none published"]), recusal: text, refs: cited, ties: z.array(interest),
  // A register line about this member that is not a link the steps count, shown on the member's own entry.
  notes: z.array(note).optional(),
});
const processCheck = z.object({
  status: z.enum(["Documented", "Falls short", "Unclear", "Does not apply"]), reason: text, refs,
});
const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100);

export const guidelineSchema = z.object({
  slug, title: text, issuer: text, topic: text, country: text, edition: text, publicationDate: day,
  language: text, url, lastSearch: text, wording: text.nullable(), translation: z.object({ text, by: text }).nullable(),
  population: text, strength: text, certainty: text, recommendationRefs: refs,
  sources: z.record(text, z.object({
    url, page: text, date: day, quote: text.nullable(),
    depth: z.enum(["extract", "abstract", "full text", "not read"]),
    access: z.enum(["opened", "official index", "labelled copy", "indexed extract", "not reached"]),
    makerUrl: url.optional(),
  }).superRefine((source, ctx) => {
    if (source.access === "labelled copy" && !source.makerUrl)
      ctx.addIssue({ code: "custom", message: "A labelled copy needs its maker's record" });
    if (source.access === "not reached" ? source.quote !== null || source.depth !== "not read"
      : source.quote === null || source.depth === "not read")
      ctx.addIssue({ code: "custom", message: "Read depth and quotation must agree with the access route" });
  })),
  checks: z.record(z.enum(Object.keys(CHECKS) as [keyof typeof CHECKS, ...(keyof typeof CHECKS)[]]), processCheck),
  period: text,
  coverage: z.object({ roster: coverage, money: coverage, study: coverage, wider: coverage, funders: coverage,
    threeYears: coverage }),
  people: z.array(member), payers: z.array(z.object({ name: text, control: text, direct: answer, indirect: answer.default("unknown"), refs: cited })),
  issuerPrior: z.object({ status: answer, reason: text, refs }), widerNotes: z.array(note), studies: z.array(note),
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
  for (const check of Object.values(entry.checks)) verify(check.refs, check.status !== "Unclear", check.status === "Documented");
  for (const item of Object.values(entry.coverage)) verify(item.refs, item.complete, item.complete);
  verify(entry.issuerPrior.refs, entry.issuerPrior.status !== "unknown");
  if (entry.coverage.roster.complete && !entry.people.length) problem("Complete roster needs named members");
  if (entry.coverage.money.complete && (!entry.coverage.roster.complete || entry.people.some(p => p.declarationRead !== "yes")))
    problem("Complete money records need a complete roster and a declaration read in full for every member");
  if (entry.coverage.funders.complete && !entry.payers.length) problem("Identify the funding, including self-funding");
  if (new Set(entry.people.map(p => p.name)).size !== entry.people.length) problem("Duplicate panel member");
  for (const p of entry.people) {
    verify(p.refs, true, true);
    for (const n of p.notes ?? []) verify(n.refs, true, true);
    if (p.decided === "yes" && p.leftDecision === "yes") problem("Contradictory decision for " + p.name);
    for (const tie of p.ties) {
      verify(tie.refs, true, true);
      if (tie.countingNote) verify(tie.countingNote.refs, true, true);
    }
  }
  for (const payer of entry.payers) verify(payer.refs, true, true);
  for (const n of [...entry.widerNotes, ...entry.studies]) verify(n.refs, true, true);
  if (entry.recheckBy < entry.checked) problem("Recheck date precedes check");
});
export type GuidelineEntry = z.infer<typeof guidelineSchema>;
export type Member = GuidelineEntry["people"][number];
export type Tie = Member["ties"][number];
