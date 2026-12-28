import type { Pool } from "pg";
import { createRuntimePostgresPool, type AccountPostgresPoolOptions } from "./runtime-postgres-pool.js";
import { z } from "zod";
import { publicationIntegrityAssessmentSchema, integrityCapability, type PublicationIntegrityAssessment } from "@askrigor/contracts";

import { atlasMortalityDatasetSchema } from "./atlas-dataset.js";
import { ATLAS_AI_READINGS_CALLER, ATLAS_PUBLISHED_BACKING_PER_FINDING, atlasNamedVideosSchema, atlasResearchSchemas } from "./atlas-research.js";
import { withoutFormatCharacters } from "./atlas-shown-text.js";
import { assertNoProhibitedPersistentKeys } from "./contracts.js";
import { deterministicUuid, sha256, stableJson } from "./hash.js";

// Atlas phase 2, part A (owner answers 159 and 160b, 2026-10-22; design
// docs/superpowers/plans/2026-10-22-atlas-phase-2-design.md, sections 3, 5 and 7). The owner's call records a decision
// and a hash-bound intent; the one-shot admin runner writes the canonical rows through planAtlasWrite(), the one pure
// planner the PostgreSQL and in-memory writers share. Code checks only exact things here: what an intent may hold,
// identities, versions, links and labels. Meaning (topic, numbers, links) is the AI's declaration and the owner's call.

// Vocabulary --------------------------------------------------------------------------------------------------------

export const ATLAS_INTENT_SCHEMA = "askrigor.atlas-finding-intent.v1";
export const ATLAS_INTENT_KINDS = ["accept", "recheck", "revise", "withdraw", "link", "unlink", "erase"] as const;
export type AtlasIntentKind = typeof ATLAS_INTENT_KINDS[number];
/**
 * The kinds this build's canonical writer applies: every kind, the erasure of decision 7 included (part D). A kind a
 * later build adds is left pending by this one, as an older image leaves every Atlas intent pending.
 */
export const ATLAS_INTENT_KINDS_WRITTEN = [
  "accept", "recheck", "revise", "withdraw", "link", "unlink", "erase",
] as const satisfies readonly AtlasIntentKind[];

export const ATLAS_LABELS = ["checked", "lead", "contested", "superseded", "withdrawn"] as const;
export type AtlasLabel = typeof ATLAS_LABELS[number];
export const ATLAS_LINK_RELATIONS = ["same_as", "narrows", "contradicts", "replaces"] as const;
export type AtlasLinkRelation = typeof ATLAS_LINK_RELATIONS[number];
export const ATLAS_DISAGREEMENTS = ["dose", "population", "outcome", "follow_up", "study_quality", "analysis"] as const;
export const ATLAS_CHANGE_KINDS = [
  "accepted", "edited", "corrected", "withdrawn", "rechecked", "relabeled", "wording_removed",
] as const;
export type AtlasChangeKind = typeof ATLAS_CHANGE_KINDS[number];
export const ATLAS_CARD_DECISIONS = ["accepted", "accepted_as_lead", "rechecked", "rejected"] as const;
export type AtlasCardDecision = typeof ATLAS_CARD_DECISIONS[number];
export const ATLAS_CARD_ITEM_KINDS = ["finding", "open_lead"] as const;
export type AtlasCardItemKind = typeof ATLAS_CARD_ITEM_KINDS[number];

/**
 * The work a quick answer cannot do that counts as a verified basis (139c). comment_audit is not one, and is never
 * stored (4a): a finding resting only on audited comments waits for the community rule. forum_read, forum threads
 * AskRigor's own reader read, is one since owner answer 254a (5 November 2026; migration 0029 admits it).
 * Append new bases in order so that older versions keep their signed order. Migration 0072 adds the
 * per-finding proof of complete searches returning zero records.
 */
export const ATLAS_VERIFIED_BASES = ["full_text_audit", "bounded_absence", "research_correction", "forum_read", "zero_record_search"] as const;
/** A card finding's tags without community_checked, which is never stored (4a). */
export const ATLAS_FINDING_TAGS = [
  "full_text_read", "contradicts_common_answer", "overlooked_study", "documented_absence",
] as const;
export const ATLAS_CERTAINTIES = ["high", "moderate", "low", "very_low"] as const;
export const ATLAS_SOURCE_KINDS = ["study", "review", "guideline", "registry", "other"] as const;
export const ATLAS_SOURCE_PROVIDERS = ["crossref", "pubmed", "europe_pmc", "clinicaltrials_gov"] as const;
export const ATLAS_RETRACTION_STATUSES = [
  "none_found", "corrected_or_updated", "expression_of_concern", "retracted", "not_applicable", "unknown",
] as const;
/** The statuses a source is bound under only after the owner confirmed it. */
const FLAGGED_RETRACTION_STATUSES: ReadonlySet<string> = new Set([
  "retracted", "expression_of_concern", "corrected_or_updated",
]);

// Atlas phase 3 (docs/superpowers/plans/2026-10-22-atlas-phase-3-design.md, section 1): the fields a findings card's
// research AI declares for the pages, defined once here for the card (apps/research-mcp/src/findings/card.ts), the
// intents and migration 0018. What each value means is the AI's declaration; code checks only that it is one of these.

/** A finding's kind: the 156 test's six, which decide the page section it goes under. */
export const ATLAS_FINDING_KINDS = [
  "effect", "harm", "overlooked_option", "correction", "nothing_found", "tested_vs_sold",
] as const;
export type AtlasFindingKind = typeof ATLAS_FINDING_KINDS[number];
/** What a finding is about, by type: the 156 test's list. */
export const ATLAS_SUBJECT_TYPES = [
  "condition", "symptom", "test", "treatment", "supplement", "product", "food", "practice",
] as const;
export type AtlasSubjectType = typeof ATLAS_SUBJECT_TYPES[number];
/** A finding's direction, in claim_versions.direction's own values without unclear, which no declaration gives. */
export const ATLAS_FINDING_DIRECTIONS = ["benefit", "harm", "no_effect", "mixed", "descriptive"] as const;
export type AtlasFindingDirection = typeof ATLAS_FINDING_DIRECTIONS[number];
/** The databases whose searches sign a literature_search receipt, by the receipt's own name for each (its src). */
export const ATLAS_SEARCH_DATABASES = ["pubmed", "europepmc", "ctgov"] as const;
export type AtlasSearchDatabase = typeof ATLAS_SEARCH_DATABASES[number];
/** The kinds whose findings declare a numbers block: an empty list when they give no two-group yes-or-no figure. */
export const ATLAS_KINDS_WITH_NUMBERS: readonly AtlasFindingKind[] = ["effect", "harm", "overlooked_option"];
/** The one kind that carries the searches that found nothing, and states no direction. */
export const ATLAS_SEARCH_KIND: AtlasFindingKind = "nothing_found";

interface SearchEvidence {
  kind?: string | null | undefined;
  direction?: string | null | undefined;
  searches?: readonly unknown[] | null | undefined;
  verifiedBases?: readonly string[] | undefined;
}

/** Compatibility contract of the stored v1 intent and v1–3 publication formats.
 * Never impose later admission requirements on a historical read or infer a new basis. */
export function hasStoredAtlasSearchScope(value: SearchEvidence): boolean {
  return value.kind === ATLAS_SEARCH_KIND && value.direction === "descriptive" &&
    (value.searches?.length ?? 0) > 0 && value.verifiedBases?.includes("bounded_absence") === true;
}

/** New decisions require the final check's proof for the exact declared searches. */
export function hasAtlasSearchOnlyBasis(value: SearchEvidence): boolean {
  return hasStoredAtlasSearchScope(value) && value.verifiedBases?.includes("zero_record_search") === true;
}

/**
 * claims.claim_type (migration 0001's values) for each kind, fixed when the finding is accepted: an overlooked option
 * is an effect claim, what was tested against what is sold is one of applicability, and a correction or a search that
 * found nothing is other. A finding without a kind is other, as every phase 2 finding is.
 */
export const ATLAS_KIND_CLAIM_TYPES: Readonly<Record<AtlasFindingKind, "effect" | "harm" | "applicability" | "other">> = {
  effect: "effect",
  harm: "harm",
  overlooked_option: "effect",
  correction: "other",
  nothing_found: "other",
  tested_vs_sold: "applicability",
};
export type AtlasClaimType = typeof ATLAS_KIND_CLAIM_TYPES[AtlasFindingKind];

/** claims.claim_type for a finding whose first version has this kind: other when it has none, as in phase 2. */
export function atlasClaimTypeOf(kind: AtlasFindingKind | undefined): AtlasClaimType {
  return kind === undefined ? "other" : ATLAS_KIND_CLAIM_TYPES[kind];
}

/**
 * The most searches one finding carries, and the longest query: as long as search_pubmed, search_europe_pmc and
 * search_clinical_trials take one, so a long Boolean query a search ran with can be carried (review finding 6).
 */
export const ATLAS_SEARCHES_PER_FINDING = 10;
export const ATLAS_SEARCH_QUERY_MAX_CHARACTERS = 5_000;
export const ATLAS_SUBJECT_MAX_CHARACTERS = 120;

/** What erase_atlas_wording() (migration 0017) writes in place of erased wording, and of an erased wording key. */
export const ATLAS_ERASED_TEXT = "[wording removed]";
export const ATLAS_ERASED_KEY = "0".repeat(64);

const PUBLIC_NUMBER = /^F-[1-9][0-9]{3,}$/u;
// A findings card's id as the library writes it, ARF- and four digits or more (ARF-0042), so a gene such as ARF-6 is
// no card (review finding 11).
const ARF_REFERENCE = /ARF-\d{4}/iu;
const YOUTUBE_REFERENCE = /(?:youtube(?:-nocookie)?\.com|youtu\.be)/iu;
const CONTROL_CHARACTER = /\p{Cc}/u;

// Intent payload schemas ----------------------------------------------------------------------------------------------

const sha256Hex = z.string().regex(/^[a-f0-9]{64}$/u);
const publicNumberSchema = z.string().regex(PUBLIC_NUMBER);
const topicKeySchema = z.string().regex(/^[a-z0-9][a-z0-9._-]{0,199}$/u);
const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/u).refine(
  (value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) &&
    new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value,
  { message: "a calendar date" },
);
/** An instant to the millisecond at most, so it is the same instant in JavaScript and PostgreSQL. */
const instantSchema = z.iso.datetime({ offset: true }).refine(
  (value) => !/\.\d{4,}/u.test(value),
  { message: "at most millisecond precision" },
);

/**
 * A text the Atlas stores. Never a card reference (ARF- and four digits or more) or a YouTube link (4a), read as a reader
 * sees the text, without its format characters (the review of #422, fourth round: a zero-width space inside
 * "youtube.com" hid it from this check, and the pages, which read it so, then refused every page showing it), and no
 * control characters. Whether a text could identify a person is the owner's judgment, and the privacy screen's before
 * this.
 */
const atlasText = (max: number) => z.string().trim().min(1).max(max)
  .refine((value) => !CONTROL_CHARACTER.test(value.replace(/[\n\t]/gu, "")), {
    message: "an Atlas text holds no control characters",
  })
  .refine((value) => !ARF_REFERENCE.test(withoutFormatCharacters(value)),
    { message: "an Atlas text never names a findings card (ARF-…)" })
  .refine((value) => !YOUTUBE_REFERENCE.test(withoutFormatCharacters(value)),
    { message: "an Atlas text holds no YouTube link (4a)" });

/** Source identifiers in canonical form, so one paper always names one source family. */
export const atlasSourceIdentifierSchema = z.discriminatedUnion("scheme", [
  z.object({
    scheme: z.literal("doi"),
    value: z.string().regex(/^10\.\d{4,9}\/\S{1,300}$/u)
      .refine((value) => value === value.toLowerCase(), { message: "a DOI in lower case" }),
  }).strict(),
  z.object({ scheme: z.literal("pmid"), value: z.string().regex(/^[1-9]\d{0,8}$/u) }).strict(),
  z.object({ scheme: z.literal("pmcid"), value: z.string().regex(/^PMC[1-9]\d{0,8}$/u) }).strict(),
  z.object({ scheme: z.literal("nct"), value: z.string().regex(/^NCT\d{8}$/u) }).strict(),
]);
export type AtlasSourceIdentifier = z.infer<typeof atlasSourceIdentifierSchema>;

const identifierOrder = (left: { scheme: string; value: string }, right: { scheme: string; value: string }) =>
  left.scheme.localeCompare(right.scheme) || left.value.localeCompare(right.value);

/** The public record and retraction check of one source, made in the owner's call (part B's checkAtlasSources()). */
export const atlasSourceCheckSchema = z.object({
  provider: z.enum(ATLAS_SOURCE_PROVIDERS),
  title: atlasText(500).nullable(),
  publishedYear: z.number().int().min(1500).max(2200).nullable(),
  retractionStatus: z.enum(ATLAS_RETRACTION_STATUSES),
  notices: z.array(z.object({
    type: z.enum(["retracted", "expression_of_concern", "corrected_or_updated"]),
    date: isoDateSchema.nullable(),
    doi: z.string().regex(/^10\.\d{4,9}\/\S{1,300}$/u).nullable(),
  }).strict()).max(20),
  /** The owner said "accept anyway" for a retracted, corrected or concerned source. */
  ownerConfirmed: z.boolean(),
  envelopeSha256: sha256Hex,
  checkedAt: instantSchema,
}).strict().superRefine((check, context) => {
  if (FLAGGED_RETRACTION_STATUSES.has(check.retractionStatus) && !check.ownerConfirmed) {
    context.addIssue({
      code: "custom",
      path: ["ownerConfirmed"],
      message: "a retracted, corrected or concerned source is bound only after the owner confirmed it",
    });
  }
});

export const atlasSourceSchema = z.object({
  kind: z.enum(ATLAS_SOURCE_KINDS),
  identifiers: z.array(atlasSourceIdentifierSchema).min(1).max(4),
  check: atlasSourceCheckSchema,
  integrityAssessment: publicationIntegrityAssessmentSchema.optional(),
}).strict().superRefine((source, context) => {
  if (source.integrityAssessment !== undefined && !source.identifiers.some(({ scheme, value }) =>
      source.integrityAssessment!.source_identifier === value ||
      source.integrityAssessment!.source_identifier === `${scheme}:${value}`)) {
    context.addIssue({ code: "custom", path: ["integrityAssessment"], message: "The integrity assessment must name this exact source." });
  }
  const schemes = source.identifiers.map(({ scheme }) => scheme);
  if (new Set(schemes).size !== schemes.length) {
    context.addIssue({ code: "custom", path: ["identifiers"], message: "one identifier per scheme" });
  }
  if (source.identifiers.some((identifier, index) =>
    index > 0 && identifierOrder(source.identifiers[index - 1]!, identifier) >= 0)) {
    context.addIssue({ code: "custom", path: ["identifiers"], message: "identifiers sorted by scheme, then value" });
  }
});
export type AtlasSource = z.infer<typeof atlasSourceSchema>;

/**
 * One two-group yes-or-no figure, in binary_results' flat shape without the quote (design section 1): the one
 * definition the owner's tool takes, the intents store and phase 3's card numbers block will reuse. Flat fields only,
 * as binary_results' are, so ChatGPT's app shows the model every field and its description. Whether the wording shows
 * it, and the NNT arithmetic, are part B's exact checks (atlasNumbersProblems()); storage checks shape.
 */
export const atlasNumberEntrySchema = z.object({
  outcome: atlasText(200)
    .describe("The yes-or-no outcome as the wording names it, such as response or any adverse event."),
  better: z.enum(["fewer", "more"])
    .describe("Whether fewer or more people with this outcome is better: fewer for a harm or a relapse, more for a " +
      "response or a remission."),
  option: atlasText(120).describe("The option the figure is about, as the wording names it."),
  option_events: z.number().int().nonnegative().describe("How many people in the option's group had the outcome."),
  option_total: z.number().int().min(1).describe("How many people were in the option's group."),
  comparator: atlasText(120)
    .describe("What the option was compared with, as the wording names it, such as placebo."),
  comparator_events: z.number().int().nonnegative()
    .describe("How many people in the comparator's group had the outcome."),
  comparator_total: z.number().int().min(1).describe("How many people were in the comparator's group."),
  follow_up: atlasText(120)
    .describe("How long people were followed for this outcome, as the wording writes it, such as 12 weeks."),
  nnt: z.number().int().positive().optional()
    .describe("The number needed to treat the wording gives for this outcome, if it gives one: 1 divided by the " +
      "difference in the groups' rates, rounded up."),
  nnh: z.number().int().positive().optional()
    .describe("The number needed to harm the wording gives for this outcome, if it gives one: 1 divided by the " +
      "difference in the groups' rates, rounded up."),
  harms_none_found: z.boolean().optional()
    .describe("With nnt: true when no harms were found over the same follow-up. Otherwise each harm measured over it " +
      "is its own entry, with better set to fewer."),
}).strict().superRefine((entry, context) => {
  if (entry.option_events > entry.option_total) {
    context.addIssue({ code: "custom", path: ["option_events"], message: "events above the group's total" });
  }
  if (entry.comparator_events > entry.comparator_total) {
    context.addIssue({ code: "custom", path: ["comparator_events"], message: "events above the group's total" });
  }
  if (entry.nnt !== undefined && entry.nnh !== undefined) {
    context.addIssue({ code: "custom", path: ["nnh"], message: "a number needed to treat or to harm, not both" });
  }
});
export type AtlasNumberEntry = z.infer<typeof atlasNumberEntrySchema>;

/** The figures a finding's wording gives for two groups: an empty list when it gives none. */
export const atlasNumbersSchema = z.array(atlasNumberEntrySchema).max(20)
  .describe("Each yes-or-no figure the wording gives for two groups, or with a number needed to treat or harm (an " +
    "empty list if none). The wording shows each group's events and total, or its rate as a percentage, in digits of " +
    "any script; nnt (the option did better) or nnh (it did worse) is checked against 1 divided by the difference in " +
    "the groups' rates, rounded up, and the wording shows it with the follow-up. Beside an nnt, an entry for a harm " +
    "(better: fewer) over the same follow-up, or harms_none_found.");

const canonicalSubset = <T extends string>(allowed: readonly T[], values: readonly T[]) =>
  new Set(values).size === values.length &&
  values.every((value, index) => index === 0 || allowed.indexOf(values[index - 1]!) < allowed.indexOf(value));

/**
 * A date of a search's range as the search tools take it, YYYY-MM-DD with no calendar check, so every range a receipt
 * signed, and the final check bound, can be stored as it was searched.
 */
const searchDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/u);

/**
 * A search that found nothing, as the final check bound it to a literature_search receipt of its call (Atlas phase 3):
 * the database, the exact query and, when the search was restricted to publication dates, that range (review finding
 * 8), which the receipt signs. Its date is the version's research day.
 */
export const atlasSearchSchema = z.object({
  database: z.enum(ATLAS_SEARCH_DATABASES),
  query: atlasText(ATLAS_SEARCH_QUERY_MAX_CHARACTERS),
  dateRange: z.object({ start: searchDateSchema, end: searchDateSchema }).strict().optional(),
}).strict();
export type AtlasSearch = z.infer<typeof atlasSearchSchema>;

/**
 * The research behind an accepted finding (owner answers 252a and 255a, 5 November 2026): what a version 3
 * publication shows of it, kept with the version so that an accepted finding from any card, a paid private one's too,
 * shows it. Its backing lines' quotes, found word for word in a text AskRigor fetched itself, and the strongest thing
 * against each; how each source was read; each figure's source by its place in the numbers, null where none is named;
 * the forum signal; and, when the app that sent the checking call made the final check's AI readings, that it did
 * (owner answer 311a). An erasure removes it whole (migration 0029).
 */
const canonicalResearch = atlasResearchSchemas(atlasText);
export const atlasResearchSchema = z.object({
  dataset_evidence: atlasMortalityDatasetSchema.optional(),
  backing: z.array(canonicalResearch.backing).min(1).max(ATLAS_PUBLISHED_BACKING_PER_FINDING).optional(),
  source_reading: z.array(canonicalResearch.reading).min(1).max(10).optional(),
  figure_sources: z.array(atlasText(300).nullable()).min(1).max(20).optional(),
  forum_signal: canonicalResearch.forumSignal.optional(),
  // Owner answer 307b: the videos the person named that the finding is about, each as its watch page.
  named_videos: atlasNamedVideosSchema.optional(),
  // Owner answer 311a: the app that sent the checking call made the final check's AI readings.
  ai_readings: z.literal(ATLAS_AI_READINGS_CALLER).optional(),
}).strict().refine((research) => Object.keys(research).length > 0, { message: "the research behind it holds something" });
export type AtlasResearch = z.infer<typeof atlasResearchSchema>;

/**
 * One version's content: the accepted wording and its fields. Atlas phase 3 adds the kind, subject, subject type,
 * direction and searches the research AI declared on its card, or the AI declared at acceptance for an older card.
 * They are optional, with no default, so an intent queued before phase 3 parses to itself and keeps its SHA-256; a
 * version without them stores none. So is the research behind it (owner answer 255a).
 */
export const atlasVersionContentSchema = z.object({
  wording: atlasText(500),
  appliesTo: atlasText(300).nullable(),
  certainty: z.enum(ATLAS_CERTAINTIES).nullable(),
  usualAnswer: atlasText(400).nullable(),
  whyNotUsual: atlasText(300).nullable(),
  whatWouldChangeIt: atlasText(300).nullable(),
  whoElse: atlasText(300).nullable(),
  whatItChanges: atlasText(300).nullable(),
  tags: z.array(z.enum(ATLAS_FINDING_TAGS)).max(ATLAS_FINDING_TAGS.length),
  verifiedBases: z.array(z.enum(ATLAS_VERIFIED_BASES)).max(ATLAS_VERIFIED_BASES.length),
  numbers: atlasNumbersSchema,
  kind: z.enum(ATLAS_FINDING_KINDS).optional(),
  subject: atlasText(ATLAS_SUBJECT_MAX_CHARACTERS).optional(),
  subjectType: z.enum(ATLAS_SUBJECT_TYPES).optional(),
  direction: z.enum(ATLAS_FINDING_DIRECTIONS).optional(),
  searchScope: z.array(atlasSearchSchema).min(1).max(ATLAS_SEARCHES_PER_FINDING).optional(),
  research: atlasResearchSchema.optional(),
}).strict().superRefine((content, context) => {
  if (content.research?.dataset_evidence !== undefined &&
      (content.kind !== "correction" || content.direction !== "descriptive" ||
      (content.certainty !== "low" && content.certainty !== "very_low") ||
      content.verifiedBases.length !== 0 || content.tags.length !== 0 ||
      content.numbers.length !== 0 || content.searchScope !== undefined ||
      content.research.backing !== undefined || content.research.source_reading !== undefined ||
      content.research.figure_sources !== undefined || content.research.forum_signal !== undefined ||
      content.research.named_videos !== undefined)) {
    context.addIssue({ code: "custom", path: ["research", "dataset_evidence"],
      message: "caller-computed dataset evidence is a separate descriptive lead with no verified basis" });
  }
  // Each figure's source goes with a figure of the version's own numbers.
  if (content.research?.figure_sources !== undefined && content.research.figure_sources.length !== content.numbers.length) {
    context.addIssue({ code: "custom", path: ["research", "figure_sources"], message: "one source or null a figure" });
  }
  if (!canonicalSubset(ATLAS_FINDING_TAGS, content.tags)) {
    context.addIssue({ code: "custom", path: ["tags"], message: "tags once each, in their listed order" });
  }
  if (!canonicalSubset(ATLAS_VERIFIED_BASES, content.verifiedBases)) {
    context.addIssue({ code: "custom", path: ["verifiedBases"], message: "bases once each, in their listed order" });
  }
  // Searches go only with a search that found nothing, which states no direction (design section 2, checks 9 and 10;
  // migration 0018 holds the first too).
  if (content.searchScope !== undefined && content.kind !== ATLAS_SEARCH_KIND) {
    context.addIssue({ code: "custom", path: ["searchScope"], message: "searches go only with kind nothing_found" });
  }
  if (content.kind === ATLAS_SEARCH_KIND && content.direction !== undefined && content.direction !== "descriptive") {
    context.addIssue({ code: "custom", path: ["direction"], message: "a search that found nothing has direction descriptive" });
  }
});
export type AtlasVersionContent = z.infer<typeof atlasVersionContentSchema>;

const atlasProtocolSchema = z.object({
  name: atlasText(100),
  version: atlasText(40),
  sha256: sha256Hex,
}).strict();

/** Which AskRigor made the research (the card stamp, without its save time, surface, model or catalog hash). */
export const atlasMadeWithSchema = z.object({
  askrigorVersion: z.string().regex(/^[0-9A-Za-z][0-9A-Za-z.+-]{0,39}$/u),
  build: z.string().regex(/^(?:[0-9a-f]{7,40}|unknown)$/u),
  protocols: z.array(atlasProtocolSchema).min(1).max(4),
  depth: z.string().regex(/^[a-z_]{1,40}$/u).nullable(),
  status: z.string().regex(/^[a-z_]{1,40}$/u).nullable(),
}).strict();
export type AtlasMadeWith = z.infer<typeof atlasMadeWithSchema>;

/** Which AskRigor recorded a decision that makes no research (a withdrawal, a link or an erasure). */
export const atlasDecidedWithSchema = z.object({
  askrigorVersion: z.string().regex(/^[0-9A-Za-z][0-9A-Za-z.+-]{0,39}$/u),
  build: z.string().regex(/^(?:[0-9a-f]{7,40}|unknown)$/u),
  protocols: z.array(atlasProtocolSchema).min(1).max(4),
}).strict();

const sourcesSchema = z.array(atlasSourceSchema).max(10);

function sharedIdentifier(sources: readonly AtlasSource[]): boolean {
  const seen = new Set<string>();
  for (const { identifiers } of sources) {
    for (const { scheme, value } of identifiers) {
      const key = `${scheme}\u0000${value}`;
      if (seen.has(key)) return true;
      seen.add(key);
    }
  }
  return false;
}

/**
 * accept_finding (and edit_finding before acceptance): a card finding or open lead as the owner accepts it. The
 * database gives it its public number; the payload never names the card, whose SHA-256 binds the decision row only.
 */
const storedAcceptIntentSchema = z.object({
  schema: z.literal(ATLAS_INTENT_SCHEMA),
  kind: z.literal("accept"),
  entryKind: z.enum(["finding", "lead"]),
  leadOrigin: z.enum(["unverified_finding", "open_lead"]).nullable(),
  editedAtAcceptance: z.boolean(),
  topic: z.object({ key: topicKeySchema, label: atlasText(500).nullable() }).strict(),
  question: atlasText(300),
  content: atlasVersionContentSchema,
  sources: sourcesSchema,
  wordingKeys: z.object({ card: sha256Hex, accepted: sha256Hex }).strict(),
  researchCheckedOn: isoDateSchema,
  madeWith: atlasMadeWithSchema,
}).strict().superRefine((intent, context) => {
  const issue = (path: Array<string | number>, message: string) => context.addIssue({ code: "custom", path, message });
  if ((intent.entryKind === "lead") !== (intent.leadOrigin !== null)) {
    issue(["leadOrigin"], "a lead names its origin; a finding has none");
  }
  const dataset = intent.content.research?.dataset_evidence !== undefined;
  if (dataset && (intent.entryKind !== "lead" || intent.leadOrigin !== "unverified_finding" || intent.sources.length !== 0)) {
    issue(["content", "research", "dataset_evidence"], "a dataset result can be accepted only as an unverified lead without study sources");
  }
  const bases = intent.content.verifiedBases.length;
  if (intent.entryKind === "finding" && bases === 0) {
    issue(["content", "verifiedBases"], "a finding without a verified basis is accepted as a lead (3b)");
  }
  if (intent.entryKind === "lead" && bases > 0) {
    issue(["content", "verifiedBases"], "a lead has no verified basis");
  }
  if (intent.leadOrigin === "open_lead") {
    if (intent.sources.length > 0 || intent.content.numbers.length > 0 || intent.content.tags.length > 0) {
      issue(["sources"], "an open lead has no sources, numbers or tags");
    }
    if (intent.content.certainty !== null || intent.content.whyNotUsual !== null ||
      intent.content.whatWouldChangeIt !== null) {
      issue(["content"], "an open lead has no certainty, why-not-usual or what-would-change-it");
    }
  } else {
    // Owner answers 252a and 254a: a finding may rest on its forum signal alone, the threads AskRigor's reader read.
    const forumOnly = intent.content.research?.forum_signal !== undefined &&
      intent.content.verifiedBases.includes("forum_read");
    const searchOnly = hasStoredAtlasSearchScope({ kind: intent.content.kind, direction: intent.content.direction,
      searches: intent.content.searchScope, verifiedBases: intent.content.verifiedBases });
    if (intent.sources.length === 0 && !forumOnly && !searchOnly && !dataset) {
      issue(["sources"], "a card finding rests on a DOI, PMID, PMCID or NCT source, its verified forum signal, " +
        "or a verified bounded search absence (community_only is refused)");
    }
    if (intent.content.appliesTo === null || intent.content.certainty === null ||
      intent.content.whyNotUsual === null || intent.content.whatWouldChangeIt === null) {
      issue(["content"], "a card finding has whom it applies to, its certainty, why it is not usual and what " +
        "would change it");
    }
  }
  if (!intent.editedAtAcceptance && intent.wordingKeys.card !== intent.wordingKeys.accepted) {
    issue(["wordingKeys"], "unedited wording keeps the card's wording key");
  }
  if (intent.topic.key.length === 0) issue(["topic", "key"], "a topic key");
  if (sharedIdentifier(intent.sources)) issue(["sources"], "each source once");
});

/** New evidence rules belong here, outside the versioned decoder. */
export const atlasAcceptIntentSchema = storedAcceptIntentSchema.superRefine((intent, context) => {
  const c = intent.content;
  if (intent.sources.length === 0 && intent.leadOrigin !== "open_lead" && c.research?.dataset_evidence === undefined &&
      !(c.research?.forum_signal && c.verifiedBases.includes("forum_read")) &&
      !hasAtlasSearchOnlyBasis({ kind: c.kind, direction: c.direction, searches: c.searchScope, verifiedBases: c.verifiedBases })) {
    context.addIssue({ code: "custom", path: ["sources"], message: "missing proof of a zero-record search" });
  }
});

/** Admission of a revision depends on the latest stored version, not the versioned intent decoder. */
export function atlasRevisionConflict(
  finding: AtlasStateFinding, content: AtlasVersionContent, sourceCount: number,
): "kind" | "sources" | undefined {
  const latest = finding.versions.at(-1)!;
  const beforeDataset = latest.content.research?.dataset_evidence;
  const afterDataset = content.research?.dataset_evidence;
  // The original query is part of the reviewed evidence. A new or changed query needs a new finding and review.
  if (stableJson(beforeDataset ?? null) !== stableJson(afterDataset ?? null) ||
      (afterDataset !== undefined && sourceCount !== 0)) return "sources";
  const before = latest.content.kind;
  if (before !== undefined && (content.kind === undefined ||
      (before === ATLAS_SEARCH_KIND) !== (content.kind === ATLAS_SEARCH_KIND))) return "kind";
  if (sourceCount === 0 && latest.bindings.length > 0 && finding.leadOrigin !== "open_lead" &&
      !(content.research?.forum_signal && content.verifiedBases.includes("forum_read")) &&
      !hasAtlasSearchOnlyBasis({ kind: content.kind, direction: content.direction,
        searches: content.searchScope, verifiedBases: content.verifiedBases })) return "sources";
  return undefined;
}

/** A later card whose normalized question and claim match an accepted finding: a new research date (design 3). */
export const atlasRecheckIntentSchema = z.object({
  schema: z.literal(ATLAS_INTENT_SCHEMA),
  kind: z.literal("recheck"),
  publicNumber: publicNumberSchema,
  cardWordingKey: sha256Hex,
  verifiedBases: z.array(z.enum(ATLAS_VERIFIED_BASES)).max(ATLAS_VERIFIED_BASES.length),
  sources: sourcesSchema,
  researchCheckedOn: isoDateSchema,
  madeWith: atlasMadeWithSchema,
}).strict().superRefine((intent, context) => {
  if (!canonicalSubset(ATLAS_VERIFIED_BASES, intent.verifiedBases)) {
    context.addIssue({ code: "custom", path: ["verifiedBases"], message: "bases once each, in their listed order" });
  }
  if (sharedIdentifier(intent.sources)) context.addIssue({ code: "custom", path: ["sources"], message: "each source once" });
});

/** edit_finding after acceptance: a correction with a dated note, or a wording fix (5a). */
export const atlasReviseIntentSchema = z.object({
  schema: z.literal(ATLAS_INTENT_SCHEMA),
  kind: z.literal("revise"),
  publicNumber: publicNumberSchema,
  version: z.number().int().min(1),
  changeKind: z.enum(["corrected", "edited"]),
  note: atlasText(600).nullable(),
  content: atlasVersionContentSchema,
  sources: sourcesSchema,
  acceptedWordingKey: sha256Hex,
  researchCheckedOn: isoDateSchema,
  madeWith: atlasMadeWithSchema,
}).strict().superRefine((intent, context) => {
  if (intent.changeKind === "corrected" && intent.note === null) {
    context.addIssue({ code: "custom", path: ["note"], message: "a correction carries a public dated note (5a)" });
  }
  if (sharedIdentifier(intent.sources)) context.addIssue({ code: "custom", path: ["sources"], message: "each source once" });
});

/** withdraw_finding: takes an accepted finding down with a public dated note (5a). */
export const atlasWithdrawIntentSchema = z.object({
  schema: z.literal(ATLAS_INTENT_SCHEMA),
  kind: z.literal("withdraw"),
  publicNumber: publicNumberSchema,
  version: z.number().int().min(1),
  note: atlasText(600),
  decidedWith: atlasDecidedWithSchema,
}).strict();

/** link_findings: a link the AI declared and the owner agreed to. */
export const atlasLinkIntentSchema = z.object({
  schema: z.literal(ATLAS_INTENT_SCHEMA),
  kind: z.literal("link"),
  publicNumber: publicNumberSchema,
  relation: z.enum(ATLAS_LINK_RELATIONS),
  toPublicNumber: publicNumberSchema,
  disagreement: z.enum(ATLAS_DISAGREEMENTS).nullable(),
  rationale: atlasText(500),
  decidedWith: atlasDecidedWithSchema,
}).strict().superRefine((intent, context) => {
  if (intent.publicNumber === intent.toPublicNumber) {
    context.addIssue({ code: "custom", path: ["toPublicNumber"], message: "a link joins two different findings" });
  }
  if ((intent.relation === "contradicts") !== (intent.disagreement !== null)) {
    context.addIssue({
      code: "custom",
      path: ["disagreement"],
      message: "a contradiction names what the two disagree on; other links name nothing",
    });
  }
});

/** link_findings with relation unlink: withdraws a link, with a public note. */
export const atlasUnlinkIntentSchema = z.object({
  schema: z.literal(ATLAS_INTENT_SCHEMA),
  kind: z.literal("unlink"),
  publicNumber: publicNumberSchema,
  relation: z.enum(ATLAS_LINK_RELATIONS),
  toPublicNumber: publicNumberSchema,
  note: atlasText(600),
  decidedWith: atlasDecidedWithSchema,
}).strict().superRefine((intent, context) => {
  if (intent.publicNumber === intent.toPublicNumber) {
    context.addIssue({ code: "custom", path: ["toPublicNumber"], message: "a link joins two different findings" });
  }
});

/**
 * A finding whose wording could identify a person (decision 7). `version` is the finding's latest version when the
 * erasure applies, so one queued with a revision or a withdrawal names the version that one makes. earlier_versions
 * erases the wording of every version before it and keeps it (the owner's general version); all_versions, for a
 * withdrawn finding, erases every version's. Either also erases its links' rationale and withdrawal notes, and its
 * question when nothing else asks it (atlas_question_erasable in migration 0017).
 */
export const atlasEraseIntentSchema = z.object({
  schema: z.literal(ATLAS_INTENT_SCHEMA),
  kind: z.literal("erase"),
  publicNumber: publicNumberSchema,
  version: z.number().int().min(1),
  scope: z.enum(["earlier_versions", "all_versions"]),
  reasonCode: z.literal("could_identify_a_person"),
  decidedWith: atlasDecidedWithSchema,
}).strict();

const otherIntents = [
  atlasRecheckIntentSchema,
  atlasReviseIntentSchema,
  atlasWithdrawIntentSchema,
  atlasLinkIntentSchema,
  atlasUnlinkIntentSchema,
  atlasEraseIntentSchema,
] as const;
const storedIntentSchema = z.discriminatedUnion("kind", [storedAcceptIntentSchema, ...otherIntents]);
export const atlasFindingIntentSchema = z.discriminatedUnion("kind", [atlasAcceptIntentSchema, ...otherIntents]);
export type AtlasFindingIntent = z.infer<typeof atlasFindingIntentSchema>;

export class AtlasIntentMismatchError extends Error {
  constructor(
    readonly code: "ATLAS_INTENT_KIND_MISMATCH" | "ATLAS_INTENT_PUBLIC_NUMBER_MISMATCH" |
      "ATLAS_INTENT_PAYLOAD_SHA256_MISMATCH",
  ) {
    super(code);
  }
}

export interface PreparedAtlasFindingIntent {
  payload: AtlasFindingIntent;
  /** sha256 of the payload's stableJson, the hash the owner's decision and the runner bind. */
  payloadSha256: string;
}

/**
 * Parses an intent payload strictly and hashes it. Given what a stored intent row says (its kind, its public number,
 * its payload hash), it refuses any mismatch. The hash is of the parsed payload as JSON stores it.
 */
export function prepareAtlasFindingIntent(
  input: unknown,
  expected: { kind?: AtlasIntentKind; publicNumber?: string; payloadSha256?: string } = {},
): PreparedAtlasFindingIntent {
  return verifyIntent(atlasFindingIntentSchema.parse(input), expected);
}

function readStoredIntent(input: unknown, expected: { kind: AtlasIntentKind; publicNumber: string; payloadSha256: string }) {
  return verifyIntent(storedIntentSchema.parse(input), expected);
}

/** Only known, deterministic failures of reading the stored payload, not arbitrary runtime errors. */
export function invalidStoredIntent(error: unknown): boolean {
  return error instanceof z.ZodError || error instanceof AtlasIntentMismatchError ||
    (error instanceof Error && error.message.startsWith("PROHIBITED_PERSISTENT_KEY path="));
}

function verifyIntent(parsed: AtlasFindingIntent, expected: NonNullable<Parameters<typeof prepareAtlasFindingIntent>[1]>):
  PreparedAtlasFindingIntent {
  const payload = JSON.parse(JSON.stringify(parsed)) as AtlasFindingIntent;
  assertNoProhibitedPersistentKeys(payload);
  if (expected.kind !== undefined && payload.kind !== expected.kind) {
    throw new AtlasIntentMismatchError("ATLAS_INTENT_KIND_MISMATCH");
  }
  if (expected.publicNumber !== undefined && payload.kind !== "accept" && payload.publicNumber !== expected.publicNumber) {
    throw new AtlasIntentMismatchError("ATLAS_INTENT_PUBLIC_NUMBER_MISMATCH");
  }
  const payloadSha256 = sha256(stableJson(payload));
  if (expected.payloadSha256 !== undefined && payloadSha256 !== expected.payloadSha256) {
    throw new AtlasIntentMismatchError("ATLAS_INTENT_PAYLOAD_SHA256_MISMATCH");
  }
  return { payload, payloadSha256 };
}

// Failure codes -----------------------------------------------------------------------------------------------------

/**
 * Why an Atlas intent ended FAILED: a deterministic conflict with what the append-only store holds, so the same intent
 * would fail on every retry. The list is closed, in step with migration 0017's check, and holds no free text or
 * payload content. Anything else (a lost connection, a timeout, a serialization failure, an unexpected error) leaves
 * the intent pending for the next activation.
 */
export const ATLAS_FINDING_PROMOTION_FAILURE_CODES = [
  "ATLAS_INTENT_APPLICATION_MISMATCH",
  "ATLAS_FINDING_ALREADY_WRITTEN",
  "ATLAS_FINDING_MISSING",
  "ATLAS_FINDING_WITHDRAWN",
  "ATLAS_VERSION_STALE",
  "ATLAS_TOPIC_MISSING",
  "ATLAS_RECHECK_KEY_MISMATCH",
  "ATLAS_LINK_TARGET_MISSING",
  "ATLAS_LINK_TARGET_WITHDRAWN",
  "ATLAS_LINK_LEAD",
  "ATLAS_LINK_PAIR_TAKEN",
  "ATLAS_LINK_ALREADY_RECORDED",
  "ATLAS_LINK_CYCLE",
  "ATLAS_LINK_MISSING",
  // Erasing every version's wording (decision 7) needs the finding withdrawn first.
  "ATLAS_ERASE_NOT_WITHDRAWN",
  "SOURCE_IDENTIFIER_CONFLICT",
  // The canonical store's triggers (migrations 0001 and 0017), raised as check violations with these exact messages.
  "ATLAS_VERSION_LINEAGE_MISMATCH",
  "CLAIM_DEPENDENCY_CYCLE",
  // Any other canonical constraint the write violated, by its class.
  "CANONICAL_UNIQUE_CONFLICT",
  "CANONICAL_REFERENCE_MISSING",
  "CANONICAL_CHECK_VIOLATION",
  "CANONICAL_VALUE_INVALID",
] as const;
export type AtlasFindingPromotionFailureCode = typeof ATLAS_FINDING_PROMOTION_FAILURE_CODES[number];

const ATLAS_TRIGGER_CODES: ReadonlySet<string> = new Set(["ATLAS_VERSION_LINEAGE_MISMATCH", "CLAIM_DEPENDENCY_CYCLE"]);

/** A deterministic conflict the planner found, with its code from the closed list. */
export class AtlasWriteConflict extends Error {
  constructor(readonly code: AtlasFindingPromotionFailureCode) {
    super(code);
  }
}

/**
 * The failure code for an error the canonical writer raised, or undefined when the error is transient or unexpected
 * and the intent stays pending: the planner's own code, or PostgreSQL's SQLSTATE and, for the canonical triggers,
 * their fixed message.
 */
export function atlasPromotionFailureCode(error: unknown): AtlasFindingPromotionFailureCode | undefined {
  if (error instanceof AtlasWriteConflict) return error.code;
  if (!(error instanceof Error)) return undefined;
  const sqlState = "code" in error && typeof error.code === "string" && /^[0-9A-Z]{5}$/u.test(error.code)
    ? error.code
    : undefined;
  if (sqlState === undefined) return undefined;
  if (sqlState === "23514") {
    return ATLAS_TRIGGER_CODES.has(error.message)
      ? error.message as AtlasFindingPromotionFailureCode
      : "CANONICAL_CHECK_VIOLATION";
  }
  if (sqlState === "23505") return "CANONICAL_UNIQUE_CONFLICT";
  if (sqlState === "23503") return "CANONICAL_REFERENCE_MISSING";
  if (sqlState.startsWith("22")) return "CANONICAL_VALUE_INVALID";
  return undefined;
}

// Labels ------------------------------------------------------------------------------------------------------------

export interface AtlasLabelContext {
  /** latestStatus is the status of the finding's latest claim version; verifiedBases are that version's. */
  findings: ReadonlyArray<{ findingId: string; latestStatus: string; verifiedBases: readonly string[] }>;
  links: ReadonlyArray<{ fromFindingId: string; toFindingId: string; relation: string; withdrawn: boolean }>;
}

const VERIFIED_BASIS_SET: ReadonlySet<string> = new Set(ATLAS_VERIFIED_BASES);

/**
 * A finding's label (design section 3). The first rule that applies wins:
 * 1. withdrawn: its latest version is invalidated;
 * 2. superseded: an unwithdrawn replaces link points at it;
 * 3. lead: it has no verified basis;
 * 4. contested: an unwithdrawn contradicts link joins it to a finding that is not withdrawn, superseded or a lead;
 * 5. checked: otherwise.
 * The context must hold the finding, its links and each contradicts partner with the partner's incoming links.
 */
export function atlasLabelOf(findingId: string, context: AtlasLabelContext): AtlasLabel {
  const findings = new Map(context.findings.map((finding) => [finding.findingId, finding]));
  const ruled = (id: string): AtlasLabel | undefined => {
    const finding = findings.get(id);
    if (finding === undefined) throw new Error("ATLAS_LABEL_CONTEXT_INCOMPLETE");
    if (finding.latestStatus === "invalidated") return "withdrawn";
    if (context.links.some((link) => !link.withdrawn && link.relation === "replaces" && link.toFindingId === id)) {
      return "superseded";
    }
    if (!finding.verifiedBases.some((basis) => VERIFIED_BASIS_SET.has(basis))) return "lead";
    return undefined;
  };
  const own = ruled(findingId);
  if (own !== undefined) return own;
  const contested = context.links.some((link) => {
    if (link.withdrawn || link.relation !== "contradicts") return false;
    if (link.fromFindingId !== findingId && link.toFindingId !== findingId) return false;
    return ruled(link.fromFindingId === findingId ? link.toFindingId : link.fromFindingId) === undefined;
  });
  return contested ? "contested" : "checked";
}

/** The claim-version status a label implies: invalidated when withdrawn, superseded when superseded, else current. */
function statusForLabel(label: AtlasLabel): "current" | "superseded" | "invalidated" {
  return label === "withdrawn" ? "invalidated" : label === "superseded" ? "superseded" : "current";
}

// Canonical state ---------------------------------------------------------------------------------------------------

export interface AtlasStateBinding {
  sourceVersionId: string;
  familyId: string;
  locator: string;
  polarity: string;
  capabilityCeiling: string;
  limitations: string[];
}

export interface AtlasStateVersion {
  claimVersionId: string;
  versionNumber: number;
  status: string;
  content: AtlasVersionContent;
  researchCheckedOn: string;
  madeWith: AtlasMadeWith;
  cardWordingKey: string | null;
  acceptedWordingKey: string | null;
  editedAtAcceptance: boolean;
  /** Whether a redaction row names this version: its wording reads as the fixed marker (decision 7). */
  erased: boolean;
  bindings: AtlasStateBinding[];
}

export interface AtlasStateFinding {
  findingId: string;
  publicNumber: string;
  claimId: string;
  questionId: string;
  topicId: string;
  entryKind: "finding" | "lead";
  leadOrigin: "unverified_finding" | "open_lead" | null;
  /** Ascending by version number. */
  versions: AtlasStateVersion[];
}

export interface AtlasStateLink {
  linkId: string;
  fromFindingId: string;
  toFindingId: string;
  relation: AtlasLinkRelation;
  disagreement: string | null;
  withdrawn: boolean;
}

/**
 * What the canonical store holds for an intent or a review: the findings a request names with every finding linked to
 * them and each of those findings' contradicts partners (the context their labels need), their links, the topics and
 * exact questions named, and the source families the identifiers name with their metadata-only versions.
 */
export interface AtlasState {
  findings: AtlasStateFinding[];
  links: AtlasStateLink[];
  /** Every unwithdrawn replaces link in the Atlas, when the request asked for them; otherwise null. */
  replacesLinks: Array<{ fromFindingId: string; toFindingId: string }> | null;
  topics: Array<{ topicId: string; canonicalKey: string; label: string }>;
  /** Questions with no dimensions, which an Atlas finding joins by exact topic and text. */
  questions: Array<{ questionId: string; topicId: string; normalizedQuestion: string }>;
  sourceFamilies: Array<{
    familyId: string;
    sourceKind: string;
    identityHash: string;
    displayTitle: string;
    identifiers: Array<{ scheme: string; value: string }>;
  }>;
  /** Metadata-only versions, with no content hash, of the families the identifiers name. */
  sourceVersions: Array<{ versionId: string; familyId: string; retrievedAt: string }>;
  /**
   * When the request asked for them (questionUsesOf), the questions of those findings, with how many claims of each
   * no Atlas finding holds and how many research frontiers ask it; every Atlas finding that answers one of them is in
   * findings. Otherwise absent.
   */
  questionUses?: Array<{ questionId: string; text: string; nonAtlasUses: number }>;
}

export interface AtlasStateRequest {
  publicNumbers?: string[];
  /** Card or accepted wording keys (part B's atlasWordingKey()). */
  wordingKeys?: string[];
  questions?: Array<{ topicKey: string; normalizedQuestion: string }>;
  identifiers?: Array<{ scheme: string; value: string }>;
  topicKeys?: string[];
  replacesGraph?: boolean;
  /** Findings whose question's other uses an erasure weighs (decision 7). */
  questionUsesOf?: string[];
}

/** The canonical store's read-only Atlas view; the public runtime's reader role is enough. */
export interface AtlasStateReader {
  readAtlasState(request: AtlasStateRequest): Promise<AtlasState>;
}

/**
 * What the writer reads before planning an intent: everything the planner looks up for it. An accept's payload has no
 * public number (the database gives it one), so the stored intent's number is read too, to refuse one already written.
 */
export function atlasStateRequest(intent: { publicNumber: string; payload: AtlasFindingIntent }): AtlasStateRequest {
  const payload = intent.payload;
  const identifiers = (sources: readonly AtlasSource[]) => sources.flatMap(({ identifiers: own }) => own);
  switch (payload.kind) {
    case "accept":
      return {
        publicNumbers: [intent.publicNumber],
        topicKeys: [payload.topic.key],
        questions: [{ topicKey: payload.topic.key, normalizedQuestion: payload.question }],
        identifiers: identifiers(payload.sources),
      };
    case "recheck":
    case "revise":
      return { publicNumbers: [payload.publicNumber], identifiers: identifiers(payload.sources) };
    case "withdraw":
      return { publicNumbers: [payload.publicNumber] };
    case "erase":
      return { publicNumbers: [payload.publicNumber], questionUsesOf: [payload.publicNumber] };
    case "link":
      return { publicNumbers: [payload.publicNumber, payload.toPublicNumber], replacesGraph: payload.relation === "replaces" };
    case "unlink":
      return { publicNumbers: [payload.publicNumber, payload.toPublicNumber] };
  }
}

/** Each finding's current label, for the findings whose label context the state holds in full. */
export function atlasCurrentLabels(state: AtlasState, findingIds: readonly string[]): Map<string, AtlasLabel> {
  const context = labelContextOf(state.findings, state.links);
  return new Map(findingIds.map((id) => [id, atlasLabelOf(id, context)]));
}

/** Who else uses a finding's question, and whether an erasure of the finding may erase it too. */
export interface AtlasQuestionUse {
  questionId: string;
  /** Exactly atlas_question_erasable() in migration 0017. */
  erasable: boolean;
  /** Whether its text already reads as the fixed marker. */
  erased: boolean;
  /** The other Atlas findings that answer it and still show some wording. */
  sharedWith: string[];
  /** Claims of it no Atlas finding holds, and research frontiers that ask it. */
  nonAtlasUses: number;
}

/**
 * The question rule of decision 7's erasure (part D): a finding's question is erased with its wording only when no
 * research frontier asks it and every other claim that answers it is an Atlas finding whose every version's wording is
 * already erased. The state must hold the question's uses (questionUsesOf).
 */
export function atlasQuestionUse(state: AtlasState, findingId: string): AtlasQuestionUse {
  const finding = state.findings.find((candidate) => candidate.findingId === findingId);
  const use = finding === undefined ? undefined :
    state.questionUses?.find(({ questionId }) => questionId === finding.questionId);
  if (finding === undefined || use === undefined) throw new Error("ATLAS_QUESTION_USES_NOT_READ");
  const sharedWith = state.findings
    .filter((other) => other.findingId !== findingId && other.questionId === finding.questionId &&
      other.versions.some(({ erased }) => !erased))
    .map(({ publicNumber }) => publicNumber)
    .sort();
  return {
    questionId: finding.questionId,
    erasable: sharedWith.length === 0 && use.nonAtlasUses === 0,
    erased: use.text === ATLAS_ERASED_TEXT,
    sharedWith,
    nonAtlasUses: use.nonAtlasUses,
  };
}

function labelContextOf(findings: readonly AtlasStateFinding[], links: readonly AtlasStateLink[]): {
  findings: Array<{ findingId: string; latestStatus: string; verifiedBases: string[] }>;
  links: Array<{ fromFindingId: string; toFindingId: string; relation: string; withdrawn: boolean; linkId: string }>;
} {
  return {
    findings: findings.map((finding) => {
      const latest = finding.versions.at(-1)!;
      return { findingId: finding.findingId, latestStatus: latest.status, verifiedBases: [...latest.content.verifiedBases] };
    }),
    links: links.map(({ linkId, fromFindingId, toFindingId, relation, withdrawn }) =>
      ({ linkId, fromFindingId, toFindingId, relation, withdrawn })),
  };
}

// The planner -------------------------------------------------------------------------------------------------------

/** An intent as the queue stores it, before the writer re-validates it. */
export interface AtlasStoredIntent {
  intentId: string;
  intentKind: AtlasIntentKind;
  publicNumber: string;
  payload: unknown;
  payloadSha256: string;
  /** The owner's decision time: the run's time and every change's decided_at. */
  createdAt: string;
}

export interface PreparedAtlasStoredIntent extends AtlasStoredIntent {
  payload: AtlasFindingIntent;
}

/** An intact stored JSON payload can be unreadable to an older or more restrictive writer. */
function intactStoredAtlasIntent(intent: AtlasStoredIntent): boolean {
  const payload = intent.payload;
  if (typeof payload !== "object" || payload === null || Array.isArray(payload) ||
      !PUBLIC_NUMBER.test(intent.publicNumber)) return false;
  const fields = payload as Record<string, unknown>;
  return fields.kind === intent.intentKind &&
    (intent.intentKind === "accept" || fields.publicNumber === intent.publicNumber) &&
    sha256(stableJson(payload)) === intent.payloadSha256;
}

/** Re-validates a stored intent: its payload parses, and its kind, number and hash are the row's. */
export function prepareStoredAtlasIntent(intent: AtlasStoredIntent): PreparedAtlasStoredIntent {
  const prepared = readStoredIntent(intent.payload, {
    kind: intent.intentKind,
    publicNumber: intent.publicNumber,
    payloadSha256: intent.payloadSha256,
  });
  if (!PUBLIC_NUMBER.test(intent.publicNumber)) throw new AtlasIntentMismatchError("ATLAS_INTENT_PUBLIC_NUMBER_MISMATCH");
  return { ...intent, createdAt: isoInstant(intent.createdAt), payload: prepared.payload };
}

/** The canonical writer's receipt: ids and hashes only. */
export interface AtlasWriterReceipt {
  receiptSchema: "askrigor.atlas-writer.v1";
  status: "inserted" | "idempotent_replay";
  intentId: string;
  intentKind: AtlasIntentKind;
  publicNumber: string;
  payloadSha256: string;
  runId: string;
  eventId: string;
  findingIds: string[];
  claimVersionIds: string[];
  changeIds: string[];
  linkIds: string[];
  sourceFamilyIds: string[];
}

export interface AtlasPlannedFindingVersion {
  claimVersionId: string;
  findingId: string;
  claimId: string;
  versionNumber: number;
  supersedesClaimVersionId: string | null;
  status: "current" | "superseded" | "invalidated";
  content: AtlasVersionContent;
  researchCheckedOn: string;
  madeWith: AtlasMadeWith;
  cardWordingKey: string | null;
  acceptedWordingKey: string | null;
  editedAtAcceptance: boolean;
}

export interface AtlasPlannedBinding {
  bindingId: string;
  claimVersionId: string;
  sourceVersionId: string;
  locator: string;
  polarity: "supports" | "context_only";
  capabilityCeiling: "can_support" | "cannot_support" | "uncertain";
  limitations: string[];
}

export interface AtlasPlannedChange {
  changeId: string;
  findingId: string;
  changeKind: AtlasChangeKind;
  claimVersionId: string | null;
  labelBefore: AtlasLabel | null;
  labelAfter: AtlasLabel;
  publicNote: string | null;
  linkId: string | null;
  researchCheckedOn: string | null;
}

/** Every row one intent writes, in the order the writers insert them. */
export interface AtlasWritePlan {
  intent: { intentId: string; intentKind: AtlasIntentKind; publicNumber: string; payloadSha256: string };
  decidedAt: string;
  run: {
    runId: string;
    runKind: "live_research" | "correction";
    protocolManifestSha256s: string[];
    provenanceNote: string;
  };
  topic: { topicId: string; canonicalKey: string; label: string } | null;
  question: { questionId: string; topicId: string; normalizedQuestion: string } | null;
  /** The finding's claim, whose claim_type its first version's kind gives (Atlas phase 3). */
  claim: { claimId: string; questionId: string; claimType: AtlasClaimType } | null;
  finding: {
    findingId: string;
    publicNumber: string;
    claimId: string;
    entryKind: "finding" | "lead";
    leadOrigin: "unverified_finding" | "open_lead" | null;
  } | null;
  sourceFamilies: Array<{ familyId: string; sourceKind: string; identityHash: string; displayTitle: string }>;
  sourceIdentifiers: Array<{ familyId: string; scheme: string; value: string }>;
  sourceVersions: Array<{ versionId: string; familyId: string; retrievedAt: string }>;
  sourceChecks: Array<{
    checkId: string;
    familyId: string;
    check: AtlasSource["check"];
  }>;
  versions: AtlasPlannedFindingVersion[];
  bindings: AtlasPlannedBinding[];
  links: Array<{
    linkId: string;
    fromFindingId: string;
    relation: AtlasLinkRelation;
    toFindingId: string;
    disagreement: string | null;
    rationale: string;
    claimEdge: { edgeId: string; fromClaimVersionId: string; toClaimVersionId: string; relation: string };
  }>;
  linkWithdrawals: Array<{ linkId: string; publicNote: string }>;
  /** An erasure's redaction rows (decision 7): one for each version whose wording it erases, none already erased. */
  redactions: Array<{ redactionId: string; findingId: string; claimVersionId: string }>;
  /**
   * What an erasure's redactions erase besides their versions: the rationale and withdrawal notes of every link that
   * touches the finding, and its question when atlasQuestionUse() finds it erasable. Null when nothing is erased.
   */
  erasure: { findingId: string; linkIds: string[]; questionId: string | null; questionSharedWith: string[] } | null;
  changes: AtlasPlannedChange[];
  event: { eventId: string; eventKind: string; details: Record<string, unknown> };
  receipt: AtlasWriterReceipt;
}

const CLAIM_EDGE_RELATIONS: Record<AtlasLinkRelation, string> = {
  contradicts: "contradicts",
  replaces: "supersedes",
  same_as: "duplicates",
  narrows: "qualifies",
};

const PROVENANCE_NOTE = (kind: AtlasIntentKind) =>
  `AskRigor Atlas owner decision (${kind}) applied by the canonical Atlas writer from its hash-bound intent; no ` +
  "findings card, account, chat, answer quote or community data is stored.";

/** The writer receipt's lists, from the rows one intent wrote. */
export function atlasWriterReceipt(input: {
  status: AtlasWriterReceipt["status"];
  intent: { intentId: string; intentKind: AtlasIntentKind; publicNumber: string; payloadSha256: string };
  findingIds: Iterable<string>;
  claimVersionIds: Iterable<string>;
  changeIds: Iterable<string>;
  linkIds: Iterable<string>;
  sourceFamilyIds: Iterable<string>;
}): AtlasWriterReceipt {
  const sorted = (values: Iterable<string>) => [...new Set(values)].sort();
  return {
    receiptSchema: "askrigor.atlas-writer.v1",
    status: input.status,
    intentId: input.intent.intentId,
    intentKind: input.intent.intentKind,
    publicNumber: input.intent.publicNumber,
    payloadSha256: input.intent.payloadSha256,
    runId: atlasRunId(input.intent.intentId),
    eventId: deterministicUuid(`askrigor:atlas-event:${input.intent.intentId}`),
    findingIds: sorted(input.findingIds),
    claimVersionIds: sorted(input.claimVersionIds),
    changeIds: sorted(input.changeIds),
    linkIds: sorted(input.linkIds),
    sourceFamilyIds: sorted(input.sourceFamilyIds),
  };
}

export function atlasRunId(intentId: string): string {
  return deterministicUuid(`askrigor:atlas-run:${intentId}`);
}

// Erasure (decision 7, part D) -----------------------------------------------------------------------------------------

const erasedOrNull = (value: string | null): string | null => value === null ? null : ATLAS_ERASED_TEXT;

/** A figure with its text labels erased, as atlas_numbers_without_labels() writes it: the counts stay. */
export function atlasNumberEntryWithoutLabels(entry: AtlasNumberEntry): AtlasNumberEntry {
  return { ...entry, outcome: ATLAS_ERASED_TEXT, option: ATLAS_ERASED_TEXT, comparator: ATLAS_ERASED_TEXT,
    follow_up: ATLAS_ERASED_TEXT };
}

/**
 * A search with its query erased, as atlas_search_scope_without_queries() (migration 0018) writes it: the database and
 * any date range stay.
 */
export function atlasSearchWithoutQuery(search: AtlasSearch): AtlasSearch {
  return { ...search, query: ATLAS_ERASED_TEXT };
}

/**
 * A version's content as erase_atlas_wording() leaves it: every text the fixed marker (a missing one stays missing),
 * the numbers' text labels and the searches' queries too (Atlas phase 3, migration 0018), and no research behind it
 * (owner answer 255a, migration 0029); certainty, tags, verified bases, the counts, the kind, the subject type, the
 * direction and each search's database and date range stay.
 */
export function atlasErasedContent(content: AtlasVersionContent): AtlasVersionContent {
  // The research behind it is removed whole (owner answer 255a; migration 0029).
  const { research: _research, ...kept } = content;
  return {
    ...kept,
    wording: ATLAS_ERASED_TEXT,
    appliesTo: erasedOrNull(content.appliesTo),
    usualAnswer: erasedOrNull(content.usualAnswer),
    whyNotUsual: erasedOrNull(content.whyNotUsual),
    whatWouldChangeIt: erasedOrNull(content.whatWouldChangeIt),
    whoElse: erasedOrNull(content.whoElse),
    whatItChanges: erasedOrNull(content.whatItChanges),
    numbers: content.numbers.map(atlasNumberEntryWithoutLabels),
    ...(content.subject === undefined ? {} : { subject: ATLAS_ERASED_TEXT }),
    ...(content.searchScope === undefined ? {} : { searchScope: content.searchScope.map(atlasSearchWithoutQuery) }),
  };
}

/** What an applied erasure removed, for clearing the same texts from the finding's earlier intents. */
export interface AtlasIntentErasure {
  publicNumber: string;
  scope: "earlier_versions" | "all_versions";
  /** The erasure's version: for earlier_versions, the version it kept. */
  version: number;
  /** Whether the finding's question now reads as the fixed marker. */
  questionErased: boolean;
}

/** A failed payload that cannot be read has no trustworthy text fields to erase individually. */
export const ATLAS_ERASED_UNREADABLE_INTENT = {
  schema: "askrigor.atlas-erased-unreadable-intent.v1", wording: ATLAS_ERASED_TEXT,
} as const;
export function isAtlasErasedUnreadableIntent(payload: unknown): boolean {
  return stableJson(payload) === stableJson(ATLAS_ERASED_UNREADABLE_INTENT);
}

/**
 * An earlier intent's payload with the texts an erasure removed set to the fixed marker, or undefined when nothing in
 * it changes (decision 7: the runner clears them from the finding's earlier intent payloads). Every intent that names
 * the finding, as its subject or a link's other side, loses its texts and wording keys, except, for earlier_versions,
 * the completed revision that made the version kept. The question goes only when the erasure erased it; the topic
 * label never does, since it names a condition, not a person. A pending intent is never passed here.
 */
export function atlasErasedIntentPayload(
  intent: { publicNumber: string; status: "PENDING" | "COMPLETED" | "FAILED"; payload: AtlasFindingIntent },
  erasure: AtlasIntentErasure,
): AtlasFindingIntent | undefined {
  const payload = intent.payload;
  const subject = intent.publicNumber === erasure.publicNumber;
  const withoutIntegrityText = (sources: AtlasSource[]) => sources.map(({ integrityAssessment: _review, ...source }) => source);
  let erased: AtlasFindingIntent;
  switch (payload.kind) {
    case "accept":
      if (!subject) return undefined;
      erased = {
        ...payload,
        question: erasure.questionErased ? ATLAS_ERASED_TEXT : payload.question,
        content: atlasErasedContent(payload.content),
        sources: withoutIntegrityText(payload.sources),
        wordingKeys: { card: ATLAS_ERASED_KEY, accepted: ATLAS_ERASED_KEY },
      };
      break;
    case "revise":
      if (!subject) return undefined;
      if (erasure.scope === "earlier_versions" && intent.status === "COMPLETED" &&
        payload.version + 1 === erasure.version) {
        return undefined;
      }
      erased = {
        ...payload,
        note: erasedOrNull(payload.note),
        content: atlasErasedContent(payload.content),
        sources: withoutIntegrityText(payload.sources),
        acceptedWordingKey: ATLAS_ERASED_KEY,
      };
      break;
    case "recheck":
      if (!subject) return undefined;
      erased = { ...payload, cardWordingKey: ATLAS_ERASED_KEY, sources: withoutIntegrityText(payload.sources) };
      break;
    case "withdraw":
      if (!subject) return undefined;
      erased = { ...payload, note: ATLAS_ERASED_TEXT };
      break;
    case "link":
      if (!subject && payload.toPublicNumber !== erasure.publicNumber) return undefined;
      erased = { ...payload, rationale: ATLAS_ERASED_TEXT };
      break;
    case "unlink":
      if (!subject && payload.toPublicNumber !== erasure.publicNumber) return undefined;
      erased = { ...payload, note: ATLAS_ERASED_TEXT };
      break;
    case "erase":
      return undefined;
  }
  return stableJson(erased) === stableJson(payload) ? undefined : erased;
}

function isoInstant(value: string | Date): string {
  const instant = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(instant.getTime())) throw new Error("ATLAS_INSTANT_INVALID");
  return instant.toISOString();
}

interface ResolvedSource {
  familyId: string;
  locator: string;
  retractionStatus: string;
  retrievedAt: string;
  sourceVersionId: string;
  createSourceVersion: boolean;
  integrityAssessment?: PublicationIntegrityAssessment;
}

function limitationsFor(retractionStatus: string): string[] {
  return FLAGGED_RETRACTION_STATUSES.has(retractionStatus) ? [retractionStatus] : [];
}

/**
 * Plans every row one intent writes against the canonical state the writer read under its lock. Pure: the PostgreSQL
 * and in-memory writers share it. A deterministic conflict throws AtlasWriteConflict with its code; nothing is
 * written then. An erasure (decision 7) plans its redaction rows and its wording_removed change; the writers then
 * replace the wording those rows name (erase_atlas_wording() in PostgreSQL).
 */
export function planAtlasWrite(intent: PreparedAtlasStoredIntent, state: AtlasState): AtlasWritePlan {
  const payload = intent.payload;
  const decidedAt = isoInstant(intent.createdAt);
  const intentIdentity = {
    intentId: intent.intentId,
    intentKind: intent.intentKind,
    publicNumber: intent.publicNumber,
    payloadSha256: intent.payloadSha256,
  };
  const protocols = "madeWith" in payload ? payload.madeWith.protocols : payload.decidedWith.protocols;
  const plan: AtlasWritePlan = {
    intent: intentIdentity,
    decidedAt,
    run: {
      runId: atlasRunId(intent.intentId),
      runKind: ["revise", "withdraw", "unlink", "erase"].includes(payload.kind) ? "correction" : "live_research",
      protocolManifestSha256s: protocols.map(({ sha256: digest }) => digest),
      provenanceNote: PROVENANCE_NOTE(payload.kind),
    },
    topic: null,
    question: null,
    claim: null,
    finding: null,
    sourceFamilies: [],
    sourceIdentifiers: [],
    sourceVersions: [],
    sourceChecks: [],
    versions: [],
    bindings: [],
    links: [],
    linkWithdrawals: [],
    redactions: [],
    erasure: null,
    changes: [],
    event: { eventId: deterministicUuid(`askrigor:atlas-event:${intent.intentId}`), eventKind: "", details: {} },
    receipt: undefined as unknown as AtlasWriterReceipt,
  };

  const byNumber = new Map(state.findings.map((finding) => [finding.publicNumber, finding]));
  const before = labelContextOf(state.findings, state.links);
  const after = {
    findings: before.findings.map((finding) => ({ ...finding, verifiedBases: [...finding.verifiedBases] })),
    links: before.links.map((link) => ({ ...link })),
  };
  const afterFinding = (findingId: string) => after.findings.find((finding) => finding.findingId === findingId)!;
  const labelBefore = (findingId: string) => atlasLabelOf(findingId, before);
  const latestOf = (finding: AtlasStateFinding) => finding.versions.at(-1)!;
  const findingFor = (publicNumber: string, missing: AtlasFindingPromotionFailureCode) => {
    const finding = byNumber.get(publicNumber);
    if (finding === undefined) throw new AtlasWriteConflict(missing);
    return finding;
  };
  const versionId = (publicNumber: string, versionNumber: number) =>
    deterministicUuid(`askrigor:atlas-claim-version:${publicNumber}:${versionNumber}`);
  const changeId = (findingId: string, kind: AtlasChangeKind) =>
    deterministicUuid(`askrigor:atlas-change:${intent.intentId}:${findingId}:${kind}`);

  const usedFamilies = new Set<string>();
  const resolveSources = (sources: readonly AtlasSource[]): ResolvedSource[] => sources.map((source) => {
    const identifiers = [...source.identifiers].sort(identifierOrder);
    const named = state.sourceFamilies.filter((family) => family.identifiers.some((stored) =>
      identifiers.some(({ scheme, value }) => scheme === stored.scheme && value === stored.value)));
    let familyId: string;
    if (named.length === 0) {
      familyId = deterministicUuid(`askrigor:source-family:${stableJson(identifiers)}`);
      if (!usedFamilies.has(familyId)) {
        plan.sourceFamilies.push({
          familyId,
          sourceKind: source.kind,
          identityHash: sha256(stableJson(identifiers)),
          displayTitle: (source.check.title ?? `${identifiers[0]!.scheme}:${identifiers[0]!.value}`).slice(0, 500),
        });
        for (const { scheme, value } of identifiers) plan.sourceIdentifiers.push({ familyId, scheme, value });
      }
    } else {
      // As resolveCanonicalSource does: one family, the same kind of source, and no other value for a scheme it has.
      const family = named[0]!;
      const disagrees = identifiers.some(({ scheme, value }) => {
        const stored = family.identifiers.filter((identifier) => identifier.scheme === scheme);
        return stored.length > 0 && !stored.some((identifier) => identifier.value === value);
      });
      if (named.length > 1 || family.sourceKind !== source.kind || disagrees) {
        throw new AtlasWriteConflict("SOURCE_IDENTIFIER_CONFLICT");
      }
      familyId = family.familyId;
      for (const { scheme, value } of identifiers) {
        if (!family.identifiers.some((stored) => stored.scheme === scheme && stored.value === value)) {
          plan.sourceIdentifiers.push({ familyId, scheme, value });
        }
      }
    }
    if (usedFamilies.has(familyId)) throw new AtlasWriteConflict("SOURCE_IDENTIFIER_CONFLICT");
    usedFamilies.add(familyId);
    plan.sourceChecks.push({
      checkId: deterministicUuid(`askrigor:atlas-source-check:${intent.intentId}:${familyId}`),
      familyId,
      check: source.check,
    });
    const retrievedAt = isoInstant(source.check.checkedAt);
    const stored = state.sourceVersions.find((version) =>
      version.familyId === familyId && isoInstant(version.retrievedAt) === retrievedAt);
    return {
      familyId,
      locator: `${identifiers[0]!.scheme}:${identifiers[0]!.value}`,
      retractionStatus: source.check.retractionStatus,
      ...(source.integrityAssessment === undefined ? {} : { integrityAssessment: source.integrityAssessment }),
      retrievedAt,
      sourceVersionId: stored?.versionId ??
        deterministicUuid(`askrigor:atlas-source-version:${familyId}:${retrievedAt}`),
      createSourceVersion: stored === undefined,
    };
  });

  const checkIntegrityBinding = (resolved: ResolvedSource, wording: string) => {
    const review = resolved.integrityAssessment;
    if (review !== undefined && (review.assessed_claim !== wording ||
        review.publication_status !== resolved.retractionStatus)) throw new AtlasWriteConflict("CANONICAL_CHECK_VIOLATION");
  };

  const bindResolved = (claimVersionId: string, resolved: ResolvedSource, hasBases: boolean, wording: string) => {
    if (resolved.createSourceVersion && !plan.sourceVersions.some(({ versionId: id }) => id === resolved.sourceVersionId)) {
      plan.sourceVersions.push({
        versionId: resolved.sourceVersionId,
        familyId: resolved.familyId,
        retrievedAt: resolved.retrievedAt,
      });
    }
    // A publication label is not a validity verdict. Unassessed material concerns stay uncertain, not disproved.
    const review = resolved.integrityAssessment;
    checkIntegrityBinding(resolved, wording);
    const capability = review === undefined
      ? (["retracted", "expression_of_concern", "unknown"].includes(resolved.retractionStatus) || !hasBases
        ? "uncertain" : "can_support")
      : !hasBases && integrityCapability(review) === "can_support" ? "uncertain" : integrityCapability(review);
    const contextOnly = review === undefined
      ? ["retracted", "expression_of_concern", "unknown"].includes(resolved.retractionStatus)
      : review.claim_use !== "usable_with_limits";
    plan.bindings.push({
      bindingId: deterministicUuid(`askrigor:atlas-binding:${claimVersionId}:${resolved.sourceVersionId}`),
      claimVersionId,
      sourceVersionId: resolved.sourceVersionId,
      locator: resolved.locator,
      polarity: contextOnly ? "context_only" : "supports",
      capabilityCeiling: capability,
      limitations: [
        ...limitationsFor(resolved.retractionStatus),
        ...(review === undefined ? (contextOnly ? ["publication_integrity_unresolved"] : [])
          : [`publication_integrity_assessment:${sha256(stableJson(review))}`,
            `publication_integrity_use:${review.claim_use}`]),
      ],
    });
  };
  const copyBinding = (claimVersionId: string, binding: AtlasStateBinding, hasBases: boolean) => {
    const contextOnly = binding.polarity === "context_only";
    plan.bindings.push({
      bindingId: deterministicUuid(`askrigor:atlas-binding:${claimVersionId}:${binding.sourceVersionId}`),
      claimVersionId,
      sourceVersionId: binding.sourceVersionId,
      locator: binding.locator,
      polarity: contextOnly ? "context_only" : "supports",
      capabilityCeiling: contextOnly || hasBases ? z.enum(["can_support", "cannot_support", "uncertain"]).parse(binding.capabilityCeiling) : "uncertain",
      limitations: [...binding.limitations],
    });
  };
  const nextVersion = (
    finding: { findingId: string; claimId: string; publicNumber: string },
    previous: AtlasStateVersion | null,
    fields: Omit<AtlasPlannedFindingVersion, "claimVersionId" | "findingId" | "claimId" | "versionNumber" |
      "supersedesClaimVersionId">,
  ): AtlasPlannedFindingVersion => {
    const versionNumber = (previous?.versionNumber ?? 0) + 1;
    const version = {
      claimVersionId: versionId(finding.publicNumber, versionNumber),
      findingId: finding.findingId,
      claimId: finding.claimId,
      versionNumber,
      supersedesClaimVersionId: previous?.claimVersionId ?? null,
      ...fields,
    };
    plan.versions.push(version);
    return version;
  };
  const statusOnlyVersion = (finding: AtlasStateFinding, status: AtlasPlannedFindingVersion["status"]) => {
    const latest = latestOf(finding);
    const version = nextVersion(finding, latest, {
      status,
      content: latest.content,
      researchCheckedOn: latest.researchCheckedOn,
      madeWith: latest.madeWith,
      cardWordingKey: latest.cardWordingKey,
      acceptedWordingKey: latest.acceptedWordingKey,
      editedAtAcceptance: false,
    });
    const hasBases = latest.content.verifiedBases.length > 0;
    for (const binding of latest.bindings) copyBinding(version.claimVersionId, binding, hasBases);
    return version;
  };
  const assertWritable = (finding: AtlasStateFinding, withdrawnCode: AtlasFindingPromotionFailureCode) => {
    if (labelBefore(finding.findingId) === "withdrawn") throw new AtlasWriteConflict(withdrawnCode);
  };
  const assertVersion = (finding: AtlasStateFinding, version: number) => {
    if (latestOf(finding).versionNumber !== version) throw new AtlasWriteConflict("ATLAS_VERSION_STALE");
  };

  // The finding an accept, re-check, revision or withdrawal changes, with its change; links have none.
  let primary: { findingId: string; change: AtlasPlannedChange; version: AtlasPlannedFindingVersion | null } | null =
    null;
  let touched: string[];
  let linkId: string | null = null;

  switch (payload.kind) {
    case "accept": {
      if (byNumber.has(intent.publicNumber)) throw new AtlasWriteConflict("ATLAS_FINDING_ALREADY_WRITTEN");
      const storedTopic = state.topics.find(({ canonicalKey }) => canonicalKey === payload.topic.key);
      let topicId: string;
      if (storedTopic !== undefined) {
        topicId = storedTopic.topicId;
      } else {
        if (payload.topic.label === null) throw new AtlasWriteConflict("ATLAS_TOPIC_MISSING");
        topicId = deterministicUuid(`askrigor:atlas-topic:${payload.topic.key}`);
        plan.topic = { topicId, canonicalKey: payload.topic.key, label: payload.topic.label };
      }
      const storedQuestion = state.questions.find((question) =>
        question.topicId === topicId && question.normalizedQuestion === payload.question);
      // A new UUID must not fingerprint the question's wording or collide with its erased row on a later accept.
      // The allocated finding number is stable on retry; the lookup above still shares any live exact question.
      const questionId = storedQuestion?.questionId ??
        deterministicUuid(`askrigor:atlas-question:${intent.publicNumber}`);
      if (storedQuestion === undefined) plan.question = { questionId, topicId, normalizedQuestion: payload.question };
      const claimId = deterministicUuid(`askrigor:atlas-claim:${intent.publicNumber}`);
      const findingId = deterministicUuid(`askrigor:atlas-finding:${intent.publicNumber}`);
      plan.claim = { claimId, questionId, claimType: atlasClaimTypeOf(payload.content.kind) };
      plan.finding = {
        findingId,
        publicNumber: intent.publicNumber,
        claimId,
        entryKind: payload.entryKind,
        leadOrigin: payload.leadOrigin,
      };
      const resolved = resolveSources(payload.sources);
      const version = nextVersion({ findingId, claimId, publicNumber: intent.publicNumber }, null, {
        status: "current",
        content: payload.content,
        researchCheckedOn: payload.researchCheckedOn,
        madeWith: payload.madeWith,
        cardWordingKey: payload.wordingKeys.card,
        acceptedWordingKey: payload.wordingKeys.accepted,
        editedAtAcceptance: payload.editedAtAcceptance,
      });
      const hasBases = payload.content.verifiedBases.length > 0;
      for (const source of resolved) bindResolved(version.claimVersionId, source, hasBases, version.content.wording);
      after.findings.push({ findingId, latestStatus: "current", verifiedBases: [...payload.content.verifiedBases] });
      primary = {
        findingId,
        version,
        change: {
          changeId: changeId(findingId, "accepted"),
          findingId,
          changeKind: "accepted",
          claimVersionId: version.claimVersionId,
          labelBefore: null,
          labelAfter: "checked",
          publicNote: null,
          linkId: null,
          researchCheckedOn: null,
        },
      };
      touched = [findingId];
      break;
    }
    case "recheck": {
      const finding = findingFor(intent.publicNumber, "ATLAS_FINDING_MISSING");
      assertWritable(finding, "ATLAS_FINDING_WITHDRAWN");
      if (!finding.versions.some((version) =>
        version.cardWordingKey === payload.cardWordingKey || version.acceptedWordingKey === payload.cardWordingKey)) {
        throw new AtlasWriteConflict("ATLAS_RECHECK_KEY_MISMATCH");
      }
      const latest = latestOf(finding);
      // A recheck must not attach study receipts to or renew a caller-computed dataset lead.
      if (latest.content.research?.dataset_evidence !== undefined) throw new AtlasWriteConflict("CANONICAL_CHECK_VIOLATION");
      if (latest.content.verifiedBases.includes("zero_record_search") &&
          !payload.verifiedBases.includes("zero_record_search")) {
        throw new AtlasWriteConflict("CANONICAL_CHECK_VIOLATION");
      }
      const resolved = resolveSources(payload.sources);
      for (const source of resolved) checkIntegrityBinding(source, latest.content.wording);
      const bound = new Set(latest.bindings.map(({ familyId }) => familyId));
      const newBases = payload.verifiedBases.filter((basis) => !latest.content.verifiedBases.includes(basis));
      let version: AtlasPlannedFindingVersion | null = null;
      // A re-check makes a new version only if it brings sources or a basis (design section 3).
      if (resolved.some(({ familyId }) => !bound.has(familyId)) || newBases.length > 0) {
        const verifiedBases = ATLAS_VERIFIED_BASES.filter((basis) =>
          latest.content.verifiedBases.includes(basis) || payload.verifiedBases.includes(basis));
        version = nextVersion(finding, latest, {
          status: "current",
          content: { ...latest.content, verifiedBases },
          researchCheckedOn: payload.researchCheckedOn,
          madeWith: payload.madeWith,
          cardWordingKey: payload.cardWordingKey,
          acceptedWordingKey: latest.acceptedWordingKey,
          editedAtAcceptance: false,
        });
        const hasBases = verifiedBases.length > 0;
        const rechecked = new Set(resolved.map(({ familyId }) => familyId));
        for (const binding of latest.bindings) {
          if (!rechecked.has(binding.familyId)) copyBinding(version.claimVersionId, binding, hasBases);
        }
        for (const source of resolved) bindResolved(version.claimVersionId, source, hasBases, version.content.wording);
        afterFinding(finding.findingId).verifiedBases = [...verifiedBases];
      }
      primary = {
        findingId: finding.findingId,
        version,
        change: {
          changeId: changeId(finding.findingId, "rechecked"),
          findingId: finding.findingId,
          changeKind: "rechecked",
          claimVersionId: version?.claimVersionId ?? null,
          labelBefore: labelBefore(finding.findingId),
          labelAfter: "checked",
          publicNote: null,
          linkId: null,
          researchCheckedOn: payload.researchCheckedOn,
        },
      };
      touched = [finding.findingId];
      break;
    }
    case "revise": {
      const finding = findingFor(intent.publicNumber, "ATLAS_FINDING_MISSING");
      assertWritable(finding, "ATLAS_FINDING_WITHDRAWN");
      assertVersion(finding, payload.version);
      const latest = latestOf(finding);
      if (atlasRevisionConflict(finding, payload.content, payload.sources.length) !== undefined) {
        throw new AtlasWriteConflict("CANONICAL_CHECK_VIOLATION");
      }
      const resolved = resolveSources(payload.sources);
      const version = nextVersion(finding, latest, {
        status: "current",
        content: payload.content,
        researchCheckedOn: payload.researchCheckedOn,
        madeWith: payload.madeWith,
        cardWordingKey: null,
        acceptedWordingKey: payload.acceptedWordingKey,
        editedAtAcceptance: false,
      });
      const hasBases = payload.content.verifiedBases.length > 0;
      for (const source of resolved) bindResolved(version.claimVersionId, source, hasBases, version.content.wording);
      afterFinding(finding.findingId).verifiedBases = [...payload.content.verifiedBases];
      primary = {
        findingId: finding.findingId,
        version,
        change: {
          changeId: changeId(finding.findingId, payload.changeKind),
          findingId: finding.findingId,
          changeKind: payload.changeKind,
          claimVersionId: version.claimVersionId,
          labelBefore: labelBefore(finding.findingId),
          labelAfter: "checked",
          publicNote: payload.note,
          linkId: null,
          researchCheckedOn: null,
        },
      };
      touched = [finding.findingId];
      break;
    }
    case "withdraw": {
      const finding = findingFor(intent.publicNumber, "ATLAS_FINDING_MISSING");
      assertWritable(finding, "ATLAS_FINDING_WITHDRAWN");
      assertVersion(finding, payload.version);
      const version = statusOnlyVersion(finding, "invalidated");
      afterFinding(finding.findingId).latestStatus = "invalidated";
      primary = {
        findingId: finding.findingId,
        version,
        change: {
          changeId: changeId(finding.findingId, "withdrawn"),
          findingId: finding.findingId,
          changeKind: "withdrawn",
          claimVersionId: version.claimVersionId,
          labelBefore: labelBefore(finding.findingId),
          labelAfter: "withdrawn",
          publicNote: payload.note,
          linkId: null,
          researchCheckedOn: null,
        },
      };
      touched = [finding.findingId];
      break;
    }
    case "link": {
      const from = findingFor(intent.publicNumber, "ATLAS_FINDING_MISSING");
      const to = findingFor(payload.toPublicNumber, "ATLAS_LINK_TARGET_MISSING");
      assertWritable(from, "ATLAS_FINDING_WITHDRAWN");
      assertWritable(to, "ATLAS_LINK_TARGET_WITHDRAWN");
      // A lead takes no part in same_as, narrows or contradicts, and may only be the older side of replaces.
      const isLead = (finding: AtlasStateFinding) => latestOf(finding).content.verifiedBases.length === 0;
      if (isLead(from) || (payload.relation !== "replaces" && isLead(to))) {
        throw new AtlasWriteConflict("ATLAS_LINK_LEAD");
      }
      const pair = (link: AtlasStateLink) =>
        (link.fromFindingId === from.findingId && link.toFindingId === to.findingId) ||
        (link.fromFindingId === to.findingId && link.toFindingId === from.findingId);
      if (state.links.some((link) => !link.withdrawn && pair(link))) throw new AtlasWriteConflict("ATLAS_LINK_PAIR_TAKEN");
      if (state.links.some((link) =>
        link.fromFindingId === from.findingId && link.toFindingId === to.findingId && link.relation === payload.relation)) {
        throw new AtlasWriteConflict("ATLAS_LINK_ALREADY_RECORDED");
      }
      if (payload.relation === "replaces") {
        if (state.replacesLinks === null) throw new Error("ATLAS_REPLACES_GRAPH_NOT_READ");
        // from replaces to: a cycle if to already leads back to from through replaces links.
        const reached = new Set([to.findingId]);
        const queue = [to.findingId];
        while (queue.length > 0) {
          const next = queue.shift()!;
          for (const link of state.replacesLinks) {
            if (link.fromFindingId === next && !reached.has(link.toFindingId)) {
              reached.add(link.toFindingId);
              queue.push(link.toFindingId);
            }
          }
        }
        if (reached.has(from.findingId)) throw new AtlasWriteConflict("ATLAS_LINK_CYCLE");
      }
      linkId = deterministicUuid(`askrigor:atlas-link:${intent.intentId}`);
      plan.links.push({
        linkId,
        fromFindingId: from.findingId,
        relation: payload.relation,
        toFindingId: to.findingId,
        disagreement: payload.disagreement,
        rationale: payload.rationale,
        claimEdge: {
          edgeId: deterministicUuid(`askrigor:atlas-claim-edge:${intent.intentId}`),
          fromClaimVersionId: latestOf(from).claimVersionId,
          toClaimVersionId: latestOf(to).claimVersionId,
          relation: CLAIM_EDGE_RELATIONS[payload.relation],
        },
      });
      after.links.push({
        linkId,
        fromFindingId: from.findingId,
        toFindingId: to.findingId,
        relation: payload.relation,
        withdrawn: false,
      });
      touched = [from.findingId, to.findingId];
      break;
    }
    case "unlink": {
      const from = findingFor(intent.publicNumber, "ATLAS_FINDING_MISSING");
      const to = findingFor(payload.toPublicNumber, "ATLAS_LINK_TARGET_MISSING");
      const symmetric = payload.relation === "same_as" || payload.relation === "contradicts";
      const link = state.links.find((candidate) => !candidate.withdrawn && candidate.relation === payload.relation &&
        ((candidate.fromFindingId === from.findingId && candidate.toFindingId === to.findingId) ||
          (symmetric && candidate.fromFindingId === to.findingId && candidate.toFindingId === from.findingId)));
      if (link === undefined) throw new AtlasWriteConflict("ATLAS_LINK_MISSING");
      linkId = link.linkId;
      plan.linkWithdrawals.push({ linkId: link.linkId, publicNote: payload.note });
      after.links.find((candidate) => candidate.linkId === link.linkId)!.withdrawn = true;
      touched = [from.findingId, to.findingId];
      break;
    }
    case "erase": {
      // Decision 7: a withdrawn finding is erased too, so this is not assertWritable(); the version binds the state.
      const finding = findingFor(intent.publicNumber, "ATLAS_FINDING_MISSING");
      assertVersion(finding, payload.version);
      if (payload.scope === "all_versions" && latestOf(finding).status !== "invalidated") {
        throw new AtlasWriteConflict("ATLAS_ERASE_NOT_WITHDRAWN");
      }
      const erasing = finding.versions.filter((version) => !version.erased &&
        (payload.scope === "all_versions" || version.versionNumber < payload.version));
      plan.redactions = erasing.map((version) => ({
        redactionId: deterministicUuid(`askrigor:atlas-redaction:${intent.intentId}:${version.claimVersionId}`),
        findingId: finding.findingId,
        claimVersionId: version.claimVersionId,
      }));
      // Versions already erased stay as they are; with none left to erase, the intent completes writing nothing more.
      if (erasing.length > 0) {
        const question = atlasQuestionUse(state, finding.findingId);
        plan.erasure = {
          findingId: finding.findingId,
          linkIds: state.links
            .filter((link) => link.fromFindingId === finding.findingId || link.toFindingId === finding.findingId)
            .map(({ linkId: id }) => id)
            .sort(),
          questionId: question.erasable ? question.questionId : null,
          questionSharedWith: question.sharedWith,
        };
        const label = labelBefore(finding.findingId);
        primary = {
          findingId: finding.findingId,
          version: null,
          change: {
            changeId: changeId(finding.findingId, "wording_removed"),
            findingId: finding.findingId,
            changeKind: "wording_removed",
            claimVersionId: null,
            labelBefore: label,
            labelAfter: label,
            publicNote: null,
            linkId: null,
            researchCheckedOn: null,
          },
        };
      }
      touched = [finding.findingId];
      break;
    }
  }

  // Labels: the findings this intent touched and their contradicts partners, before and after (design section 3).
  const relabel = new Set(touched);
  for (const link of [...before.links, ...after.links]) {
    if (link.relation !== "contradicts" || link.withdrawn) continue;
    if (touched.includes(link.fromFindingId)) relabel.add(link.toFindingId);
    if (touched.includes(link.toFindingId)) relabel.add(link.fromFindingId);
  }
  const labels: Record<string, AtlasLabel> = {};
  const findingsById = new Map(state.findings.map((finding) => [finding.findingId, finding]));
  for (const findingId of relabel) {
    const labelAfter = atlasLabelOf(findingId, after);
    const finding = findingsById.get(findingId);
    labels[finding?.publicNumber ?? intent.publicNumber] = labelAfter;
    if (primary !== null && primary.findingId === findingId) {
      primary.change.labelAfter = labelAfter;
      if (primary.version !== null && payload.kind !== "withdraw") primary.version.status = statusForLabel(labelAfter);
      continue;
    }
    const labelBeforeValue = labelBefore(findingId);
    if (labelBeforeValue === labelAfter || finding === undefined) continue;
    const status = statusForLabel(labelAfter);
    const version = latestOf(finding).status === status ? null : statusOnlyVersion(finding, status);
    plan.changes.push({
      changeId: changeId(findingId, "relabeled"),
      findingId,
      changeKind: "relabeled",
      claimVersionId: version?.claimVersionId ?? null,
      labelBefore: labelBeforeValue,
      labelAfter,
      publicNote: null,
      linkId,
      researchCheckedOn: null,
    });
  }
  if (primary !== null) plan.changes.unshift(primary.change);

  const toNumber = "toPublicNumber" in payload ? { to_public_number: payload.toPublicNumber, relation: payload.relation } : {};
  // An erasure's event names its scope and the version numbers it erased, never a text.
  const erased = payload.kind !== "erase" ? {} : {
    scope: payload.scope,
    versions_erased: state.findings.flatMap(({ versions }) => versions)
      .filter(({ claimVersionId }) => plan.redactions.some((redaction) => redaction.claimVersionId === claimVersionId))
      .map(({ versionNumber }) => versionNumber)
      .sort((left, right) => left - right),
  };
  plan.event = {
    eventId: plan.event.eventId,
    eventKind: `atlas_finding_${payload.kind}`,
    details: { public_number: intent.publicNumber, intent_kind: payload.kind, ...toNumber, ...erased, labels },
  };
  plan.receipt = atlasWriterReceipt({
    status: "inserted",
    intent: intentIdentity,
    findingIds: [
      ...(plan.finding === null ? [] : [plan.finding.findingId]),
      ...plan.versions.map(({ findingId }) => findingId),
      ...plan.changes.map(({ findingId }) => findingId),
      ...plan.redactions.map(({ findingId }) => findingId),
    ],
    // The versions an intent wrote, and the versions an erasure erased.
    claimVersionIds: [
      ...plan.versions.map(({ claimVersionId }) => claimVersionId),
      ...plan.redactions.map(({ claimVersionId }) => claimVersionId),
    ],
    changeIds: plan.changes.map(({ changeId: id }) => id),
    linkIds: [...plan.links.map(({ linkId: id }) => id), ...plan.linkWithdrawals.map(({ linkId: id }) => id)],
    sourceFamilyIds: plan.sourceChecks.map(({ familyId }) => familyId),
  });
  return plan;
}

// The owner's review store -------------------------------------------------------------------------------------------

export interface AtlasIntentState {
  intentKind: AtlasIntentKind;
  status: "PENDING" | "COMPLETED" | "FAILED";
  createdAt: string;
  completedAt: string | null;
  failureCode: AtlasFindingPromotionFailureCode | null;
  failedAt: string | null;
  retryOfIntentId: string | null;
}

export type AtlasReviewerRole = "primary" | "findings_only";

export interface AtlasDecisionView {
  /** Null only for decisions made before attribution. */
  reviewerRole: AtlasReviewerRole | null;
  publicationSha256: string | null;
  cardNumber: number;
  itemKind: AtlasCardItemKind;
  itemNumber: number;
  decision: AtlasCardDecision;
  publicNumber: string | null;
  cardSha256: string;
  ownerReason: string | null;
  intentId: string | null;
  decidedAt: string;
  intent: AtlasIntentState | null;
}

export interface AtlasIntentView {
  intentId: string;
  queuePosition: number;
  intentKind: AtlasIntentKind;
  publicNumber: string;
  /** The payload as stored; its wording may have been erased. Null only for an unreadable FAILED item. */
  payload: AtlasFindingIntent | null;
  payloadSha256: string;
  ownerReason: string | null;
  status: "PENDING" | "COMPLETED" | "FAILED";
  createdAt: string;
  completedAt: string | null;
  receipt: AtlasFindingPromotionReceipt | null;
  receiptSha256: string | null;
  failureCode: AtlasFindingPromotionFailureCode | null;
  failedAt: string | null;
  retryOfIntentId: string | null;
  textsErasedAt: string | null;
}

export interface AtlasDecideInput {
  reviewerRole: AtlasReviewerRole;
  /** The signed digest for a supervisor-reviewed card, separate from its inspection snapshot. */
  publicationSha256?: string;
  cardNumber: number;
  itemKind: AtlasCardItemKind;
  itemNumber: number;
  decision: AtlasCardDecision;
  cardSha256: string;
  ownerReason: string | null;
  decidedAt: string;
  /** Present for every decision but a rejection. */
  intent: { intentId: string; payload: AtlasFindingIntent; payloadSha256: string } | null;
  /** The finding a re-check names. */
  recheckedPublicNumber: string | null;
}

export interface AtlasRecordIntentInput {
  intentId: string;
  intentKind: Exclude<AtlasIntentKind, "accept" | "recheck">;
  publicNumber: string;
  payload: AtlasFindingIntent;
  payloadSha256: string;
  ownerReason: string | null;
  createdAt: string;
  retryOfIntentId: string | null;
}

/** One decision row forget_atlas_cards() deleted (decision 7). */
export interface AtlasForgottenDecision {
  cardNumber: number;
  itemKind: AtlasCardItemKind;
  itemNumber: number;
  decision: AtlasCardDecision;
  publicNumber: string | null;
  /** Whether a decision of a card not forgotten still names the same F number. */
  publicNumberNamedElsewhere: boolean;
  forgottenAt: string;
}

/** The most cards one forget_atlas_cards() call takes. */
export const ATLAS_FORGET_CARDS_PER_CALL = 100;

/** The review role's five functions (migration 0017), in TypeScript. */
export interface AtlasReviewStore {
  inspectCards(cardNumbers: readonly number[]): Promise<AtlasDecisionView[]>;
  decide(input: AtlasDecideInput): Promise<AtlasDecisionView>;
  recordIntent(input: AtlasRecordIntentInput): Promise<AtlasIntentView>;
  /**
   * Records intents in one transaction, in their order, each as recordIntent() does: all of them or none (an erasure
   * with the revision or withdrawal it follows, decision 7).
   */
  recordIntents(inputs: readonly AtlasRecordIntentInput[]): Promise<AtlasIntentView[]>;
  /** The intents on these findings, or, given null, every pending intent and every FAILED one not yet retried. */
  inspectIntents(publicNumbers: readonly string[] | null): Promise<AtlasIntentView[]>;
  /**
   * Decision 7: deletes these cards' decision rows, the owner's private reasons with them, and returns each deleted row
   * with whether a card not forgotten still names its F number. Nothing else names a card; findings stay.
   */
  forgetCards(cardNumbers: readonly number[], forgottenAt: string): Promise<AtlasForgottenDecision[]>;
}

export type AtlasReviewErrorCode = "INPUT_INVALID" | "DECISION_CONFLICT" | "FINDING_NOT_FOUND" | "INTENT_CONFLICT";

export class AtlasReviewError extends Error {
  constructor(readonly code: AtlasReviewErrorCode, message: string) {
    super(message);
  }
}

const REVIEW_ERROR_MESSAGES: Record<AtlasReviewErrorCode, string> = {
  INPUT_INVALID: "The Atlas review request is not valid.",
  DECISION_CONFLICT: "The card item already has a different decision.",
  FINDING_NOT_FOUND: "No accepted finding has that number.",
  INTENT_CONFLICT: "That intent ID already names a different intent.",
};

function reviewError(code: AtlasReviewErrorCode): AtlasReviewError {
  return new AtlasReviewError(code, REVIEW_ERROR_MESSAGES[code]);
}

const DESIRED_INTENT_KIND: Record<AtlasCardDecision, "accept" | "recheck" | null> = {
  accepted: "accept",
  accepted_as_lead: "accept",
  rechecked: "recheck",
  rejected: null,
};

/**
 * The exact input checks decide_atlas_card_item() makes, so both stores refuse the same requests. Returns the intent
 * with its payload as parsed, which is what the stores keep.
 */
function validateDecideInput(input: AtlasDecideInput): AtlasDecideInput["intent"] {
  const reasonValid = input.ownerReason === null ||
    (input.ownerReason === input.ownerReason.trim() && input.ownerReason.length >= 1 && input.ownerReason.length <= 2_000);
  const desired = DESIRED_INTENT_KIND[input.decision];
  const itemValid = (input.itemKind === "finding" && input.itemNumber >= 1 && input.itemNumber <= 5) ||
    (input.itemKind === "open_lead" && input.itemNumber >= 1 && input.itemNumber <= 6);
  let valid = Number.isInteger(input.cardNumber) && input.cardNumber >= 1 && Number.isInteger(input.itemNumber) &&
    (input.reviewerRole === "primary" || input.reviewerRole === "findings_only") &&
    (input.publicationSha256 === undefined || /^[a-f0-9]{64}$/u.test(input.publicationSha256)) &&
    itemValid && desired !== undefined && !(input.itemKind === "open_lead" && input.decision === "accepted") &&
    /^[a-f0-9]{64}$/u.test(input.cardSha256) && reasonValid && !Number.isNaN(Date.parse(input.decidedAt));
  let intent: AtlasDecideInput["intent"] = null;
  if (desired === null) {
    valid &&= input.ownerReason !== null && input.intent === null && input.recheckedPublicNumber === null;
  } else if (input.intent === null) {
    valid = false;
  } else {
    const prepared = preparedOrInvalid(input.intent.payload, { payloadSha256: input.intent.payloadSha256 });
    intent = { intentId: input.intent.intentId, payload: prepared.payload, payloadSha256: prepared.payloadSha256 };
    valid &&= prepared.payload.kind === desired;
    if (prepared.payload.kind === "accept") {
      valid &&= input.recheckedPublicNumber === null &&
        prepared.payload.entryKind === (input.decision === "accepted" ? "finding" : "lead") &&
        prepared.payload.leadOrigin === (input.decision === "accepted" ? null
          : input.itemKind === "open_lead" ? "open_lead" : "unverified_finding");
    } else if (prepared.payload.kind === "recheck") {
      valid &&= input.recheckedPublicNumber !== null && PUBLIC_NUMBER.test(input.recheckedPublicNumber) &&
        prepared.payload.publicNumber === input.recheckedPublicNumber;
    }
  }
  if (!valid) throw reviewError("INPUT_INVALID");
  return intent;
}

/** The exact input checks record_atlas_finding_intent() makes; returns the payload as parsed, which the stores keep. */
function validateRecordInput(input: AtlasRecordIntentInput): AtlasFindingIntent {
  const reasonValid = input.ownerReason === null ||
    (input.ownerReason === input.ownerReason.trim() && input.ownerReason.length >= 1 && input.ownerReason.length <= 2_000);
  const valid = (["revise", "withdraw", "link", "unlink", "erase"] as string[]).includes(input.intentKind) &&
    PUBLIC_NUMBER.test(input.publicNumber) && reasonValid && !Number.isNaN(Date.parse(input.createdAt));
  if (!valid) throw reviewError("INPUT_INVALID");
  const prepared = preparedOrInvalid(input.payload, {
    kind: input.intentKind,
    publicNumber: input.publicNumber,
    payloadSha256: input.payloadSha256,
  });
  if (prepared.payload.kind === "accept" || prepared.payload.publicNumber !== input.publicNumber) {
    throw reviewError("INPUT_INVALID");
  }
  return prepared.payload;
}

/** The exact input checks forget_atlas_cards() makes. */
function validateForgetInput(cardNumbers: readonly number[], forgottenAt: string): void {
  if (cardNumbers.length < 1 || cardNumbers.length > ATLAS_FORGET_CARDS_PER_CALL ||
    cardNumbers.some((card) => !Number.isSafeInteger(card) || card < 1) || Number.isNaN(Date.parse(forgottenAt))) {
    throw reviewError("INPUT_INVALID");
  }
}

/** A payload the review stores refuse as input, whatever made it unparseable or mismatched. */
function preparedOrInvalid(
  payload: unknown,
  expected: Parameters<typeof prepareAtlasFindingIntent>[1],
): PreparedAtlasFindingIntent {
  try {
    return prepareAtlasFindingIntent(payload, expected);
  } catch {
    throw reviewError("INPUT_INVALID");
  }
}

interface StoredAtlasIntent {
  dependencyFailed: boolean;
  intentId: string;
  queuePosition: number;
  intentKind: AtlasIntentKind;
  publicNumber: string;
  payload: AtlasFindingIntent;
  payloadSha256: string;
  ownerReason: string | null;
  status: "PENDING" | "COMPLETED" | "FAILED";
  createdAt: string;
  completedAt: string | null;
  receipt: AtlasFindingPromotionReceipt | null;
  receiptSha256: string | null;
  failureCode: AtlasFindingPromotionFailureCode | null;
  failedAt: string | null;
  retryOfIntentId: string | null;
  textsErasedAt: string | null;
}

interface StoredAtlasDecision {
  reviewerRole: AtlasReviewerRole;
  publicationSha256: string | null;
  cardNumber: number;
  itemKind: AtlasCardItemKind;
  itemNumber: number;
  decision: AtlasCardDecision;
  publicNumber: string | null;
  cardSha256: string;
  ownerReason: string | null;
  intentId: string | null;
  decidedAt: string;
}

/**
 * The review store in memory, with the semantics of migration 0017's functions, for tests and the hermetic end-to-end
 * scenario. Its pending intents are also the in-memory runner's queue.
 */
export class InMemoryAtlasReviewStore implements AtlasReviewStore {
  private readonly decisions = new Map<string, StoredAtlasDecision>();
  private readonly intents = new Map<string, StoredAtlasIntent>();
  private nextPublicNumber = 1_001;
  private nextQueuePosition = 1;

  async inspectCards(cardNumbers: readonly number[]): Promise<AtlasDecisionView[]> {
    return [...this.decisions.values()]
      .filter(({ cardNumber }) => cardNumbers.includes(cardNumber))
      .sort((left, right) => left.cardNumber - right.cardNumber || left.itemKind.localeCompare(right.itemKind) ||
        left.itemNumber - right.itemNumber)
      .map((decision) => this.decisionView(decision));
  }

  async decide(raw: AtlasDecideInput): Promise<AtlasDecisionView> {
    const input = { ...raw, intent: validateDecideInput(raw) };
    const key = `${input.cardNumber}\u0000${input.itemKind}\u0000${input.itemNumber}`;
    const desired = DESIRED_INTENT_KIND[input.decision];
    const current = this.decisions.get(key);
    if (current === undefined) {
      let publicNumber: string | null = null;
      if (desired === "recheck" && !this.liveAccept(input.recheckedPublicNumber!)) throw reviewError("FINDING_NOT_FOUND");
      if (desired !== null) {
        publicNumber = desired === "accept" ? `F-${this.nextPublicNumber++}` : input.recheckedPublicNumber!;
        this.insertIntent({
          intentId: input.intent!.intentId,
          intentKind: desired,
          publicNumber,
          payload: input.intent!.payload,
          payloadSha256: input.intent!.payloadSha256,
          ownerReason: null,
          createdAt: input.decidedAt,
          retryOfIntentId: null,
        });
      }
      this.decisions.set(key, {
        cardNumber: input.cardNumber,
        itemKind: input.itemKind,
        itemNumber: input.itemNumber,
        decision: input.decision,
        publicNumber,
        cardSha256: input.cardSha256,
        ownerReason: input.ownerReason,
        intentId: desired === null ? null : input.intent!.intentId,
        reviewerRole: input.reviewerRole,
        publicationSha256: input.publicationSha256 ?? null,
        decidedAt: input.decidedAt,
      });
    } else if (current.decision !== input.decision) {
      throw reviewError("DECISION_CONFLICT");
    } else if (desired === null) {
      if (current.cardSha256 !== input.cardSha256 || current.ownerReason !== input.ownerReason) {
        throw reviewError("DECISION_CONFLICT");
      }
    } else {
      const stored = this.intents.get(current.intentId!)!;
      if (desired === "recheck" && current.publicNumber !== input.recheckedPublicNumber) {
        throw reviewError("DECISION_CONFLICT");
      }
      if (stored.status === "FAILED") {
        this.insertIntent({
          intentId: input.intent!.intentId,
          intentKind: desired,
          publicNumber: current.publicNumber!,
          payload: input.intent!.payload,
          payloadSha256: input.intent!.payloadSha256,
          ownerReason: null,
          createdAt: input.decidedAt,
          retryOfIntentId: stored.intentId,
        });
        this.decisions.set(key, {
          ...current,
          cardSha256: input.cardSha256,
          ownerReason: input.ownerReason,
          intentId: input.intent!.intentId,
          reviewerRole: input.reviewerRole,
          publicationSha256: input.publicationSha256 ?? null,
          decidedAt: input.decidedAt,
        });
      } else if (current.cardSha256 !== input.cardSha256 || stored.payloadSha256 !== input.intent!.payloadSha256 ||
        current.ownerReason !== input.ownerReason) {
        throw reviewError("DECISION_CONFLICT");
      }
    }
    return this.decisionView(this.decisions.get(key)!);
  }

  async recordIntent(raw: AtlasRecordIntentInput): Promise<AtlasIntentView> {
    const input = { ...raw, payload: validateRecordInput(raw) };
    const existing = this.intents.get(input.intentId);
    if (existing !== undefined) {
      if (existing.intentKind !== input.intentKind || existing.publicNumber !== input.publicNumber ||
        existing.payloadSha256 !== input.payloadSha256) {
        throw reviewError("INTENT_CONFLICT");
      }
      return intentView(existing);
    }
    const pending = [...this.intents.values()].find((intent) => intent.intentKind === input.intentKind &&
      intent.publicNumber === input.publicNumber && intent.payloadSha256 === input.payloadSha256 &&
      intent.status === "PENDING");
    if (pending !== undefined) return intentView(pending);
    const to = "toPublicNumber" in input.payload ? input.payload.toPublicNumber : null;
    if (!this.liveAccept(input.publicNumber) || (to !== null && !this.liveAccept(to))) {
      throw reviewError("FINDING_NOT_FOUND");
    }
    if (input.retryOfIntentId !== null) {
      const retried = this.intents.get(input.retryOfIntentId);
      if (retried === undefined || retried.status !== "FAILED" || retried.intentKind !== input.intentKind ||
        retried.publicNumber !== input.publicNumber) {
        throw reviewError("INPUT_INVALID");
      }
    }
    return intentView(this.insertIntent(input));
  }

  async recordIntents(inputs: readonly AtlasRecordIntentInput[]): Promise<AtlasIntentView[]> {
    // One transaction: a refusal of any of them leaves the store as it was.
    const before = new Map(this.intents);
    const position = this.nextQueuePosition;
    try {
      const views: AtlasIntentView[] = [];
      for (const input of inputs) views.push(await this.recordIntent(input));
      return views;
    } catch (error) {
      this.intents.clear();
      for (const [intentId, intent] of before) this.intents.set(intentId, intent);
      this.nextQueuePosition = position;
      throw error;
    }
  }

  async forgetCards(cardNumbers: readonly number[], forgottenAt: string): Promise<AtlasForgottenDecision[]> {
    validateForgetInput(cardNumbers, forgottenAt);
    const forgotten = new Set(cardNumbers);
    const removed = [...this.decisions.entries()].filter(([, decision]) => forgotten.has(decision.cardNumber));
    for (const [key] of removed) this.decisions.delete(key);
    return removed
      .map(([, decision]) => ({
        cardNumber: decision.cardNumber,
        itemKind: decision.itemKind,
        itemNumber: decision.itemNumber,
        decision: decision.decision,
        publicNumber: decision.publicNumber,
        publicNumberNamedElsewhere: decision.publicNumber !== null && [...this.decisions.values()]
          .some((other) => other.publicNumber === decision.publicNumber),
        forgottenAt: isoInstant(forgottenAt),
      }))
      .sort((left, right) => left.cardNumber - right.cardNumber || left.itemKind.localeCompare(right.itemKind) ||
        left.itemNumber - right.itemNumber);
  }

  /**
   * Decision 7, the runner's step after an erasure: sets to the fixed marker, in every intent that is not pending, the
   * texts atlasErasedIntentPayload() names, and marks when. Returns how many intents changed.
   */
  eraseIntentTexts(erasure: AtlasIntentErasure, at: string): number {
    let changed = 0;
    for (const [intentId, intent] of this.intents) {
      if (intent.status === "PENDING") continue;
      const payload = atlasErasedIntentPayload(intent, erasure);
      if (payload === undefined) continue;
      this.intents.set(intentId, { ...intent, payload, textsErasedAt: intent.textsErasedAt ?? isoInstant(at) });
      changed += 1;
    }
    return changed;
  }

  async inspectIntents(publicNumbers: readonly string[] | null): Promise<AtlasIntentView[]> {
    const intents = [...this.intents.values()];
    return intents
      .filter((intent) => publicNumbers === null
        ? intent.status === "PENDING" ||
          (intent.status === "FAILED" && !intents.some(({ retryOfIntentId }) => retryOfIntentId === intent.intentId))
        : publicNumbers.includes(intent.publicNumber) ||
          ((intent.intentKind === "link" || intent.intentKind === "unlink") &&
            "toPublicNumber" in intent.payload && publicNumbers.includes(intent.payload.toPublicNumber)))
      .slice(0, 200)
      .map(intentView);
  }

  /** The oldest pending intent: the in-memory runner's queue head. */
  oldestPending(): (AtlasStoredIntent & { dependencyFailed: boolean }) | undefined {
    const intent = [...this.intents.values()].find(({ status }) => status === "PENDING");
    return intent === undefined ? undefined : {
      intentId: intent.intentId,
      intentKind: intent.intentKind,
      publicNumber: intent.publicNumber,
      dependencyFailed: intent.dependencyFailed,
      payload: structuredClone(intent.payload),
      payloadSha256: intent.payloadSha256,
      createdAt: intent.createdAt,
    };
  }

  completeIntent(intentId: string, receipt: AtlasFindingPromotionReceipt, receiptSha256: string, at: string): void {
    const intent = this.intents.get(intentId);
    if (intent?.status !== "PENDING") throw new Error("ATLAS_PROMOTION_COMPLETION_CONFLICT");
    this.intents.set(intentId, {
      ...intent,
      status: "COMPLETED",
      completedAt: at,
      receipt: structuredClone(receipt),
      receiptSha256,
    });
  }

  failIntent(intentId: string, failureCode: AtlasFindingPromotionFailureCode, at: string): void {
    const intent = this.intents.get(intentId);
    if (intent?.status !== "PENDING") throw new Error("ATLAS_PROMOTION_FAILURE_CONFLICT");
    this.intents.set(intentId, { ...intent, status: "FAILED", failureCode, failedAt: at });
    // A blocked decision does not create a new embargo: fresh decisions after the original failure stay fresh.
    if (!["accept", "revise", "withdraw"].includes(intent.intentKind)) return;
    for (const later of this.intents.values()) {
      if (later.status !== "PENDING" || later.queuePosition <= intent.queuePosition) continue;
      const touches = later.publicNumber === intent.publicNumber ||
        ("toPublicNumber" in later.payload && later.payload.toPublicNumber === intent.publicNumber);
      if (!touches || later.intentKind === "withdraw") continue;
      if (later.payload.kind === "erase") {
        // The review queues an erasure directly behind its version-bound edit or withdrawal (decision 7).
        const failed = intent.payload;
        if ((failed.kind !== "revise" && failed.kind !== "withdraw") ||
          later.payload.scope !== (failed.kind === "revise" ? "earlier_versions" : "all_versions") ||
          (later.createdAt !== intent.createdAt && later.payload.version !== failed.version + 1) ||
          [...this.intents.values()].some((between) => between.publicNumber === intent.publicNumber &&
            between.queuePosition > intent.queuePosition && between.queuePosition < later.queuePosition &&
            (between.intentKind === "revise" || between.intentKind === "withdraw"))) continue;
      } else if (intent.dependencyFailed) continue;
      later.dependencyFailed = true;
    }
  }

  private liveAccept(publicNumber: string): boolean {
    return [...this.intents.values()].some((intent) =>
      intent.publicNumber === publicNumber && intent.intentKind === "accept" && intent.status !== "FAILED");
  }

  private insertIntent(input: {
    intentId: string;
    intentKind: AtlasIntentKind;
    publicNumber: string;
    payload: AtlasFindingIntent;
    payloadSha256: string;
    ownerReason: string | null;
    createdAt: string;
    retryOfIntentId: string | null;
  }): StoredAtlasIntent {
    if (this.intents.has(input.intentId)) throw reviewError("INTENT_CONFLICT");
    if (input.intentKind === "accept" && this.liveAccept(input.publicNumber)) throw reviewError("DECISION_CONFLICT");
    const stored: StoredAtlasIntent = {
      dependencyFailed: false,
      intentId: input.intentId,
      queuePosition: this.nextQueuePosition++,
      intentKind: input.intentKind,
      publicNumber: input.publicNumber,
      payload: structuredClone(input.payload),
      payloadSha256: input.payloadSha256,
      ownerReason: input.ownerReason,
      status: "PENDING",
      createdAt: isoInstant(input.createdAt),
      completedAt: null,
      receipt: null,
      receiptSha256: null,
      failureCode: null,
      failedAt: null,
      retryOfIntentId: input.retryOfIntentId,
      textsErasedAt: null,
    };
    this.intents.set(stored.intentId, stored);
    return stored;
  }

  private decisionView(decision: StoredAtlasDecision): AtlasDecisionView {
    const intent = decision.intentId === null ? undefined : this.intents.get(decision.intentId);
    return structuredClone({
      ...decision,
      decidedAt: isoInstant(decision.decidedAt),
      intent: intent === undefined ? null : {
        intentKind: intent.intentKind,
        status: intent.status,
        createdAt: intent.createdAt,
        completedAt: intent.completedAt,
        failureCode: intent.failureCode,
        failedAt: intent.failedAt,
        retryOfIntentId: intent.retryOfIntentId,
      },
    });
  }
}

function intentView({ dependencyFailed: _dependencyFailed, ...intent }: StoredAtlasIntent): AtlasIntentView {
  return structuredClone(intent);
}

export interface PostgresAtlasStoreOptions extends AccountPostgresPoolOptions {
  schema?: string;
}

export function assertSafeAtlasSchema(schema: string): string {
  if (!/^[a-z][a-z0-9_]{0,62}$/u.test(schema)) throw new Error("INVALID_POSTGRES_SCHEMA");
  return schema;
}

export function atlasPool(options: PostgresAtlasStoreOptions): Pool {
  return createRuntimePostgresPool({
    connectionString: options.connectionString,
    ssl: options.ssl,
    connectionTimeoutMillis: options.connectionTimeoutMillis,
    query_timeout: options.queryTimeoutMillis,
    statement_timeout: options.statementTimeoutMillis,
  }, "atlas");
}

/** The review store through the review role's five SECURITY DEFINER functions; it reads no table directly. */
export class PostgresAtlasReviewStore implements AtlasReviewStore {
  readonly schema: string;
  private readonly pool: Pool;

  constructor(options: PostgresAtlasStoreOptions) {
    this.schema = assertSafeAtlasSchema(options.schema ?? "living_evidence");
    this.pool = atlasPool(options);
  }

  async inspectCards(cardNumbers: readonly number[]): Promise<AtlasDecisionView[]> {
    const result = await this.pool.query<DecisionRow>(
      `SELECT * FROM ${this.schema}.inspect_atlas_cards_with_role($1::integer[])`,
      [[...cardNumbers]],
    );
    return result.rows.map(decisionFromRow);
  }

  async decide(raw: AtlasDecideInput): Promise<AtlasDecisionView> {
    const input = { ...raw, intent: validateDecideInput(raw) };
    const result = await this.call<DecisionRow>(
      `SELECT * FROM ${this.schema}.decide_atlas_card_item_with_role(
         $1::integer, $2::text, $3::integer, $4::text, $5::text, $6::text, $7::timestamptz, $8::uuid, $9::jsonb,
         $10::text, $11::text, $12::text, $13::text
       )`,
      [
        input.cardNumber, input.itemKind, input.itemNumber, input.decision, input.cardSha256, input.ownerReason,
        input.decidedAt, input.intent?.intentId ?? null,
        input.intent === null ? null : JSON.stringify(input.intent.payload),
        input.intent?.payloadSha256 ?? null, input.recheckedPublicNumber, input.reviewerRole, input.publicationSha256 ?? null,
      ],
    );
    if (result.rows.length !== 1) throw new Error("ATLAS_DECISION_RESULT_MISSING");
    return decisionFromRow(result.rows[0]!);
  }

  async recordIntent(raw: AtlasRecordIntentInput): Promise<AtlasIntentView> {
    const input = { ...raw, payload: validateRecordInput(raw) };
    const result = await this.call<IntentRow>(
      `SELECT * FROM ${this.schema}.record_atlas_finding_intent(
         $1::uuid, $2::text, $3::text, $4::jsonb, $5::text, $6::text, $7::timestamptz, $8::uuid
       )`,
      [
        input.intentId, input.intentKind, input.publicNumber, JSON.stringify(input.payload), input.payloadSha256,
        input.ownerReason, input.createdAt, input.retryOfIntentId,
      ],
    );
    if (result.rows.length !== 1) throw new Error("ATLAS_INTENT_RESULT_MISSING");
    return intentFromRow(result.rows[0]!);
  }

  async recordIntents(raw: readonly AtlasRecordIntentInput[]): Promise<AtlasIntentView[]> {
    const inputs = raw.map((input) => ({ ...input, payload: validateRecordInput(input) }));
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const views: AtlasIntentView[] = [];
      for (const input of inputs) {
        const result = await client.query<IntentRow>(
          `SELECT * FROM ${this.schema}.record_atlas_finding_intent(
             $1::uuid, $2::text, $3::text, $4::jsonb, $5::text, $6::text, $7::timestamptz, $8::uuid
           )`,
          [
            input.intentId, input.intentKind, input.publicNumber, JSON.stringify(input.payload), input.payloadSha256,
            input.ownerReason, input.createdAt, input.retryOfIntentId,
          ],
        );
        if (result.rows.length !== 1) throw new Error("ATLAS_INTENT_RESULT_MISSING");
        views.push(intentFromRow(result.rows[0]!));
      }
      await client.query("COMMIT");
      return views;
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw mapAtlasReviewError(error);
    } finally {
      client.release();
    }
  }

  async forgetCards(cardNumbers: readonly number[], forgottenAt: string): Promise<AtlasForgottenDecision[]> {
    validateForgetInput(cardNumbers, forgottenAt);
    const result = await this.call<ForgottenRow>(
      `SELECT * FROM ${this.schema}.forget_atlas_cards($1::integer[], $2::timestamptz)`,
      [[...cardNumbers], forgottenAt],
    );
    return result.rows.map((row) => ({
      cardNumber: Number(row.card_number),
      itemKind: row.item_kind,
      itemNumber: Number(row.item_number),
      decision: row.decision,
      publicNumber: row.public_number,
      publicNumberNamedElsewhere: row.public_number_named_elsewhere,
      forgottenAt: isoInstant(row.forgotten_at),
    }));
  }

  async inspectIntents(publicNumbers: readonly string[] | null): Promise<AtlasIntentView[]> {
    const result = await this.pool.query<IntentRow>(
      `SELECT * FROM ${this.schema}.inspect_atlas_finding_intents($1::text[])`,
      [publicNumbers === null ? null : [...publicNumbers]],
    );
    return result.rows.map(intentFromRow);
  }

  async close(): Promise<void> {
    await this.pool.end();
  }

  private async call<Row extends object>(sql: string, values: unknown[]): Promise<{ rows: Row[] }> {
    try {
      return await this.pool.query(sql, values) as unknown as { rows: Row[] };
    } catch (error) {
      throw mapAtlasReviewError(error);
    }
  }
}

interface DecisionRow {
  reviewer_role: AtlasReviewerRole | null;
  publication_sha256: string | null;
  card_number: number;
  item_kind: AtlasCardItemKind;
  item_number: number;
  decision: AtlasCardDecision;
  public_number: string | null;
  card_sha256: string;
  owner_reason: string | null;
  intent_id: string | null;
  decided_at: Date | string;
  intent_kind: AtlasIntentKind | null;
  intent_status: "PENDING" | "COMPLETED" | "FAILED" | null;
  intent_created_at: Date | string | null;
  intent_completed_at: Date | string | null;
  intent_failure_code: string | null;
  intent_failed_at: Date | string | null;
  intent_retry_of_intent_id: string | null;
}

interface ForgottenRow {
  card_number: number;
  item_kind: AtlasCardItemKind;
  item_number: number;
  decision: AtlasCardDecision;
  public_number: string | null;
  public_number_named_elsewhere: boolean;
  forgotten_at: Date | string;
}

interface IntentRow {
  intent_id: string;
  queue_position: string | number;
  intent_kind: AtlasIntentKind;
  public_number: string;
  payload_json: unknown;
  payload_sha256: string;
  owner_reason: string | null;
  status: "PENDING" | "COMPLETED" | "FAILED";
  created_at: Date | string;
  completed_at: Date | string | null;
  receipt_json: unknown;
  receipt_sha256: string | null;
  failure_code: string | null;
  failed_at: Date | string | null;
  retry_of_intent_id: string | null;
  texts_erased_at: Date | string | null;
}

const failureCodeSchema = z.enum(ATLAS_FINDING_PROMOTION_FAILURE_CODES);

function nullableInstant(value: Date | string | null): string | null {
  return value === null ? null : isoInstant(value);
}

function decisionFromRow(row: DecisionRow): AtlasDecisionView {
  return {
    cardNumber: Number(row.card_number),
    itemKind: row.item_kind,
    itemNumber: Number(row.item_number),
    decision: row.decision,
    publicNumber: row.public_number,
    cardSha256: row.card_sha256,
    ownerReason: row.owner_reason,
    intentId: row.intent_id,
    reviewerRole: row.reviewer_role,
    publicationSha256: row.publication_sha256,
    decidedAt: isoInstant(row.decided_at),
    intent: row.intent_kind === null || row.intent_status === null || row.intent_created_at === null ? null : {
      intentKind: row.intent_kind,
      status: row.intent_status,
      createdAt: isoInstant(row.intent_created_at),
      completedAt: nullableInstant(row.intent_completed_at),
      failureCode: row.intent_failure_code === null ? null : failureCodeSchema.parse(row.intent_failure_code),
      failedAt: nullableInstant(row.intent_failed_at),
      retryOfIntentId: row.intent_retry_of_intent_id,
    },
  };
}

/**
 * An intent row as the review sees it. Its payload is re-validated against its hash unless its wording was erased,
 * and a completed intent's receipt against the receipt hash. A refused unreadable item retains only its trusted
 * row metadata in the view: do not let its invalid payload hide the failure or the other refused items.
 */
function intentFromRow(row: IntentRow): AtlasIntentView {
  const textsErasedAt = nullableInstant(row.texts_erased_at);
  let payload: AtlasFindingIntent | null;
  if (textsErasedAt !== null) {
    // An erased, unreadable failed item still must not be treated as a trusted payload.
    payload = row.status === "FAILED" && isAtlasErasedUnreadableIntent(row.payload_json)
      ? null : row.payload_json as AtlasFindingIntent;
  } else {
    try {
      payload = readStoredIntent(row.payload_json, {
        kind: row.intent_kind,
        publicNumber: row.public_number,
        payloadSha256: row.payload_sha256,
      }).payload;
    } catch (error) {
      if (row.status !== "FAILED" || !invalidStoredIntent(error)) throw error;
      payload = null;
    }
  }
  const receipt = row.receipt_json === null ? null : atlasPromotionReceiptSchema.parse(row.receipt_json);
  if (receipt !== null && sha256(stableJson(receipt)) !== row.receipt_sha256) {
    throw new Error("ATLAS_PROMOTION_RECEIPT_SHA256_MISMATCH");
  }
  return {
    intentId: row.intent_id,
    queuePosition: Number(row.queue_position),
    intentKind: row.intent_kind,
    publicNumber: row.public_number,
    payload,
    payloadSha256: row.payload_sha256,
    ownerReason: row.owner_reason,
    status: row.status,
    createdAt: isoInstant(row.created_at),
    completedAt: nullableInstant(row.completed_at),
    receipt,
    receiptSha256: row.receipt_sha256,
    failureCode: row.failure_code === null ? null : failureCodeSchema.parse(row.failure_code),
    failedAt: nullableInstant(row.failed_at),
    retryOfIntentId: row.retry_of_intent_id,
    textsErasedAt,
  };
}

function mapAtlasReviewError(error: unknown): unknown {
  if (!(error instanceof Error)) return error;
  const mappings: Array<[string, AtlasReviewErrorCode]> = [
    ["ATLAS_REVIEW_INPUT_INVALID", "INPUT_INVALID"],
    ["ATLAS_DECISION_CONFLICT", "DECISION_CONFLICT"],
    ["ATLAS_FINDING_NOT_FOUND", "FINDING_NOT_FOUND"],
    ["ATLAS_INTENT_CONFLICT", "INTENT_CONFLICT"],
  ];
  const matched = mappings.find(([needle]) => error.message.includes(needle));
  return matched === undefined ? error : reviewError(matched[1]);
}

// The canonical store in memory ---------------------------------------------------------------------------------------

/** The canonical writer: applies one owner-decided intent, or replays one it already applied. */
export interface AtlasCanonicalWriter {
  contributeAtlasFinding(intent: AtlasStoredIntent): Promise<AtlasWriterReceipt>;
}

interface InMemoryCanonicalRows {
  applications: Array<{ intentId: string; intentKind: AtlasIntentKind; publicNumber: string; payloadSha256: string;
    runId: string; appliedAt: string }>;
  runs: AtlasWritePlan["run"][];
  topics: Array<{ topicId: string; canonicalKey: string; label: string }>;
  questions: Array<{ questionId: string; topicId: string; normalizedQuestion: string }>;
  claims: Array<{ claimId: string; questionId: string; claimType: AtlasClaimType }>;
  findings: Array<NonNullable<AtlasWritePlan["finding"]> & { runId: string }>;
  versions: Array<AtlasPlannedFindingVersion & { runId: string }>;
  bindings: AtlasPlannedBinding[];
  sourceFamilies: AtlasState["sourceFamilies"];
  sourceVersions: AtlasState["sourceVersions"];
  sourceChecks: Array<AtlasWritePlan["sourceChecks"][number] & { runId: string }>;
  links: Array<AtlasWritePlan["links"][number] & { runId: string; decidedAt: string }>;
  linkWithdrawals: Array<AtlasWritePlan["linkWithdrawals"][number] & { runId: string; decidedAt: string }>;
  redactions: Array<AtlasWritePlan["redactions"][number] & { runId: string; decidedAt: string }>;
  changes: Array<AtlasPlannedChange & { intentId: string; runId: string; decidedAt: string }>;
  events: Array<AtlasWritePlan["event"] & { runId: string; payloadSha256: string }>;
}

/**
 * The canonical Atlas store in memory, for tests and the hermetic end-to-end scenario: the same planner and the same
 * rows as the PostgreSQL writer, and the reader's view of them (all of it, which every request's state includes).
 */
export class InMemoryAtlasCanonicalStore implements AtlasCanonicalWriter, AtlasStateReader {
  private rows: InMemoryCanonicalRows = {
    applications: [], runs: [], topics: [], questions: [], claims: [], findings: [], versions: [], bindings: [],
    sourceFamilies: [], sourceVersions: [], sourceChecks: [], links: [], linkWithdrawals: [], redactions: [],
    changes: [], events: [],
  };

  constructor(private readonly runtime: { now?: () => string } = {}) {}

  /** A canonical topic another writer made, for tests. */
  seedTopic(topic: { topicId: string; canonicalKey: string; label: string }): void {
    this.rows.topics.push({ ...topic });
  }

  /** A canonical source family another writer made, for tests. */
  seedSourceFamily(family: AtlasState["sourceFamilies"][number]): void {
    this.rows.sourceFamilies.push(structuredClone(family));
  }

  /** Every stored row, for tests that scan what the Atlas holds. */
  snapshot(): InMemoryCanonicalRows {
    return structuredClone(this.rows);
  }

  /** A stored finding's question text, as the writer left it (the fixed marker once an erasure erased it). */
  questionTextOf(publicNumber: string): string | undefined {
    const finding = this.rows.findings.find((candidate) => candidate.publicNumber === publicNumber);
    const claim = finding === undefined ? undefined : this.rows.claims.find(({ claimId }) => claimId === finding.claimId);
    return claim === undefined ? undefined
      : this.rows.questions.find(({ questionId }) => questionId === claim.questionId)?.normalizedQuestion;
  }

  async readAtlasState(_request: AtlasStateRequest): Promise<AtlasState> {
    return this.state();
  }

  async contributeAtlasFinding(intent: AtlasStoredIntent): Promise<AtlasWriterReceipt> {
    return this.apply(prepareStoredAtlasIntent(intent), this.runtime.now?.() ?? new Date().toISOString());
  }

  /** Applies a prepared intent atomically: it plans first, and a conflict leaves every row as it was. */
  apply(intent: PreparedAtlasStoredIntent, appliedAt: string, dependencyFailed = false): AtlasWriterReceipt {
    const applied = this.rows.applications.find(({ intentId }) => intentId === intent.intentId);
    if (applied !== undefined) {
      if (applied.intentKind !== intent.intentKind || applied.publicNumber !== intent.publicNumber ||
        applied.payloadSha256 !== intent.payloadSha256) {
        throw new AtlasWriteConflict("ATLAS_INTENT_APPLICATION_MISMATCH");
      }
      return this.replayReceipt(intent);
    }
    if (dependencyFailed) throw new AtlasWriteConflict("ATLAS_VERSION_STALE");
    const plan = planAtlasWrite(intent, this.state());
    const next = structuredClone(this.rows);
    const runId = plan.run.runId;
    next.runs.push(plan.run);
    next.applications.push({ ...plan.intent, runId, appliedAt: isoInstant(appliedAt) });
    if (plan.topic !== null) next.topics.push(plan.topic);
    if (plan.question !== null) next.questions.push(plan.question);
    if (plan.claim !== null) next.claims.push(plan.claim);
    if (plan.finding !== null) next.findings.push({ ...plan.finding, runId });
    for (const family of plan.sourceFamilies) {
      next.sourceFamilies.push({ ...family, identifiers: [] });
    }
    for (const identifier of plan.sourceIdentifiers) {
      next.sourceFamilies.find(({ familyId }) => familyId === identifier.familyId)!.identifiers
        .push({ scheme: identifier.scheme, value: identifier.value });
    }
    for (const family of next.sourceFamilies) family.identifiers.sort(identifierOrder);
    next.sourceVersions.push(...plan.sourceVersions);
    next.sourceChecks.push(...plan.sourceChecks.map((check) => ({ ...check, runId })));
    next.versions.push(...plan.versions.map((version) => ({ ...version, runId })));
    next.bindings.push(...plan.bindings);
    next.links.push(...plan.links.map((link) => ({ ...link, runId, decidedAt: plan.decidedAt })));
    next.linkWithdrawals.push(...plan.linkWithdrawals.map((withdrawal) =>
      ({ ...withdrawal, runId, decidedAt: plan.decidedAt })));
    next.redactions.push(...plan.redactions.map((redaction) => ({ ...redaction, runId, decidedAt: plan.decidedAt })));
    eraseInMemory(next, plan);
    next.changes.push(...plan.changes.map((change) =>
      ({ ...change, intentId: intent.intentId, runId, decidedAt: plan.decidedAt })));
    next.events.push({ ...plan.event, runId, payloadSha256: intent.payloadSha256 });
    this.rows = next;
    return plan.receipt;
  }

  private replayReceipt(intent: PreparedAtlasStoredIntent): AtlasWriterReceipt {
    const runId = atlasRunId(intent.intentId);
    return atlasWriterReceipt({
      status: "idempotent_replay",
      intent,
      findingIds: [
        ...this.rows.findings.filter((row) => row.runId === runId).map(({ findingId }) => findingId),
        ...this.rows.versions.filter((row) => row.runId === runId).map(({ findingId }) => findingId),
        ...this.rows.changes.filter((row) => row.runId === runId).map(({ findingId }) => findingId),
      ],
      claimVersionIds: [
        ...this.rows.versions.filter((row) => row.runId === runId).map(({ claimVersionId }) => claimVersionId),
        ...this.rows.redactions.filter((row) => row.runId === runId).map(({ claimVersionId }) => claimVersionId),
      ],
      changeIds: this.rows.changes.filter((row) => row.runId === runId).map(({ changeId }) => changeId),
      linkIds: [
        ...this.rows.links.filter((row) => row.runId === runId).map(({ linkId }) => linkId),
        ...this.rows.linkWithdrawals.filter((row) => row.runId === runId).map(({ linkId }) => linkId),
      ],
      sourceFamilyIds: this.rows.sourceChecks.filter((row) => row.runId === runId).map(({ familyId }) => familyId),
    });
  }

  private state(): AtlasState {
    const rows = this.rows;
    const withdrawn = new Set(rows.linkWithdrawals.map(({ linkId }) => linkId));
    return structuredClone({
      findings: rows.findings.map((finding) => {
        const claim = rows.claims.find(({ claimId }) => claimId === finding.claimId)!;
        const question = rows.questions.find(({ questionId }) => questionId === claim.questionId)!;
        return {
          findingId: finding.findingId,
          publicNumber: finding.publicNumber,
          claimId: finding.claimId,
          questionId: claim.questionId,
          topicId: question.topicId,
          entryKind: finding.entryKind,
          leadOrigin: finding.leadOrigin,
          versions: rows.versions
            .filter(({ findingId }) => findingId === finding.findingId)
            .sort((left, right) => left.versionNumber - right.versionNumber)
            .map((version) => ({
              claimVersionId: version.claimVersionId,
              versionNumber: version.versionNumber,
              status: version.status,
              content: version.content,
              researchCheckedOn: version.researchCheckedOn,
              madeWith: version.madeWith,
              cardWordingKey: version.cardWordingKey,
              acceptedWordingKey: version.acceptedWordingKey,
              editedAtAcceptance: version.editedAtAcceptance,
              erased: rows.redactions.some(({ claimVersionId }) => claimVersionId === version.claimVersionId),
              bindings: rows.bindings
                .filter(({ claimVersionId }) => claimVersionId === version.claimVersionId)
                .map((binding) => ({
                  sourceVersionId: binding.sourceVersionId,
                  familyId: rows.sourceVersions.find(({ versionId }) => versionId === binding.sourceVersionId)!.familyId,
                  locator: binding.locator,
                  polarity: binding.polarity,
                  capabilityCeiling: binding.capabilityCeiling,
                  limitations: binding.limitations,
                })),
            })),
        };
      }),
      links: rows.links.map((link) => ({
        linkId: link.linkId,
        fromFindingId: link.fromFindingId,
        toFindingId: link.toFindingId,
        relation: link.relation,
        disagreement: link.disagreement,
        withdrawn: withdrawn.has(link.linkId),
      })),
      replacesLinks: rows.links
        .filter((link) => link.relation === "replaces" && !withdrawn.has(link.linkId))
        .map(({ fromFindingId, toFindingId }) => ({ fromFindingId, toFindingId })),
      topics: rows.topics,
      questions: rows.questions,
      sourceFamilies: rows.sourceFamilies,
      sourceVersions: rows.sourceVersions,
      // This store holds the Atlas alone: no claim or frontier another writer made uses its questions.
      questionUses: rows.questions.map(({ questionId, normalizedQuestion }) =>
        ({ questionId, text: normalizedQuestion, nonAtlasUses: 0 })),
    });
  }
}

/**
 * Applies an erasure's plan to the in-memory rows as erase_atlas_wording() does in PostgreSQL: each redacted version's
 * texts, wording keys and numbers' labels, the notes of its change records, the rationale and withdrawal notes of the
 * finding's links, and the question when the plan found it erasable.
 */
function eraseInMemory(rows: InMemoryCanonicalRows, plan: AtlasWritePlan): void {
  const erasure = plan.erasure;
  if (erasure === null) return;
  const redacted = new Set(plan.redactions.map(({ claimVersionId }) => claimVersionId));
  const erasedKey = (key: string | null) => key === null ? null : ATLAS_ERASED_KEY;
  for (const version of rows.versions) {
    if (!redacted.has(version.claimVersionId)) continue;
    version.content = atlasErasedContent(version.content);
    version.cardWordingKey = erasedKey(version.cardWordingKey);
    version.acceptedWordingKey = erasedKey(version.acceptedWordingKey);
  }
  for (const change of rows.changes) {
    if (change.claimVersionId !== null && redacted.has(change.claimVersionId) && change.publicNote !== null) {
      change.publicNote = ATLAS_ERASED_TEXT;
    }
  }
  const links = new Set(erasure.linkIds);
  for (const link of rows.links) if (links.has(link.linkId)) link.rationale = ATLAS_ERASED_TEXT;
  for (const withdrawal of rows.linkWithdrawals) if (links.has(withdrawal.linkId)) withdrawal.publicNote = ATLAS_ERASED_TEXT;
  if (erasure.questionId !== null) {
    const question = rows.questions.find(({ questionId }) => questionId === erasure.questionId);
    if (question !== undefined) question.normalizedQuestion = ATLAS_ERASED_TEXT;
  }
}

// The runner ----------------------------------------------------------------------------------------------------------

export interface AtlasFindingPromotionReceipt {
  receiptSchema: "askrigor.atlas-finding-promotion.v1";
  intentId: string;
  intentKind: AtlasIntentKind;
  publicNumber: string;
  payloadSha256: string;
  writerReceipt: AtlasWriterReceipt;
  promotedAt: string;
}

const uuidSchema = z.string().uuid();
const atlasWriterReceiptSchema = z.object({
  receiptSchema: z.literal("askrigor.atlas-writer.v1"),
  status: z.enum(["inserted", "idempotent_replay"]),
  intentId: uuidSchema,
  intentKind: z.enum(ATLAS_INTENT_KINDS),
  publicNumber: publicNumberSchema,
  payloadSha256: sha256Hex,
  runId: uuidSchema,
  eventId: uuidSchema,
  findingIds: z.array(uuidSchema),
  claimVersionIds: z.array(uuidSchema),
  changeIds: z.array(uuidSchema),
  linkIds: z.array(uuidSchema),
  sourceFamilyIds: z.array(uuidSchema),
}).strict();

export const atlasPromotionReceiptSchema = z.object({
  receiptSchema: z.literal("askrigor.atlas-finding-promotion.v1"),
  intentId: uuidSchema,
  intentKind: z.enum(ATLAS_INTENT_KINDS),
  publicNumber: publicNumberSchema,
  payloadSha256: sha256Hex,
  writerReceipt: atlasWriterReceiptSchema,
  promotedAt: z.iso.datetime({ offset: true }),
}).strict();

export interface AtlasFindingPromotionFailure {
  status: "failed";
  intentId: string;
  intentKind: AtlasIntentKind;
  publicNumber: string;
  failureCode: AtlasFindingPromotionFailureCode;
  failedAt: string;
}

export type AtlasFindingPromotionResult =
  | { status: "no_pending_promotion" }
  | { status: "promoted"; receipt: AtlasFindingPromotionReceipt; receiptSha256: string }
  /** Another activation holds the oldest pending intent; it stays pending for that activation. */
  | { status: "atlas_queue_busy" }
  /** The oldest pending intent is of a kind this build does not apply yet; it stays pending, and so does the queue. */
  | { status: "intent_kind_not_applied"; intentId: string; intentKind: AtlasIntentKind }
  /** An intact payload this writer cannot interpret; a compatible writer can retry the same row. */
  | { status: "intent_payload_not_applied"; intentId: string; intentKind: AtlasIntentKind }
  | AtlasFindingPromotionFailure;

/** One activation: at most one promotion, after any intents that ended FAILED on the way to it. */
export interface AtlasFindingPromotionRun {
  result:
    | Exclude<AtlasFindingPromotionResult, AtlasFindingPromotionFailure>
    | { status: "failure_limit_reached" };
  failed: AtlasFindingPromotionFailure[];
}

/** One pass over the oldest pending intent, atomic with its canonical write in the PostgreSQL store. */
export interface AtlasPromotionUnit {
  readonly intent: AtlasStoredIntent;
  /** Applies the intent to the canonical store; a thrown error leaves nothing written. */
  apply(intent: PreparedAtlasStoredIntent, appliedAt: string): Promise<AtlasWriterReceipt>;
  complete(receipt: AtlasFindingPromotionReceipt, receiptSha256: string, completedAt: string): Promise<void>;
  fail(failureCode: AtlasFindingPromotionFailureCode, failedAt: string): Promise<void>;
  /** Leaves the intent pending and writes nothing; a no-op after complete or fail. */
  abandon(): Promise<void>;
}

export interface AtlasPromotionStore {
  /** The oldest pending intent, strictly first in, first out: "none", or "busy" when another activation holds it. */
  begin(): Promise<AtlasPromotionUnit | "none" | "busy">;
  close(): Promise<void>;
}

/** An activation stops after this many FAILED intents, so a long backlog of conflicts drains over a few runs. */
export const ATLAS_PROMOTION_FAILURES_PER_ACTIVATION = 20;

/**
 * Promotes owner-decided Atlas intents, oldest first (choice 7: at most one promotion per activation). An intent whose
 * canonical write conflicts deterministically ends FAILED with its code and the next one is tried; a transient error
 * stops the activation and leaves its intent pending.
 */
export class AtlasFindingPromotionRunner {
  private readonly now: () => string;

  constructor(private readonly store: AtlasPromotionStore, runtime: { now?: () => string } = {}) {
    this.now = runtime.now ?? (() => new Date().toISOString());
  }

  async promoteAccepted(options: {
    maximumFailures?: number;
    /** Told of each failure as it is recorded, so it is reported even if a later intent stops the activation. */
    onFailed?: (failure: AtlasFindingPromotionFailure) => void;
  } = {}): Promise<AtlasFindingPromotionRun> {
    const failed: AtlasFindingPromotionFailure[] = [];
    while (failed.length < (options.maximumFailures ?? ATLAS_PROMOTION_FAILURES_PER_ACTIVATION)) {
      const result = await this.promoteNext();
      if (result.status !== "failed") return { result, failed };
      failed.push(result);
      options.onFailed?.(result);
    }
    return { result: { status: "failure_limit_reached" }, failed };
  }

  async promoteNext(): Promise<AtlasFindingPromotionResult> {
    const unit = await this.store.begin();
    if (unit === "none") return { status: "no_pending_promotion" };
    if (unit === "busy") return { status: "atlas_queue_busy" };
    try {
      const stored = unit.intent;
      if (!(ATLAS_INTENT_KINDS_WRITTEN as readonly string[]).includes(stored.intentKind)) {
        await unit.abandon();
        return { status: "intent_kind_not_applied", intentId: stored.intentId, intentKind: stored.intentKind };
      }
      const fail = async (failureCode: AtlasFindingPromotionFailureCode): Promise<AtlasFindingPromotionFailure> => {
        const failedAt = this.now();
        await unit.fail(failureCode, failedAt);
        return {
          status: "failed",
          intentId: stored.intentId,
          intentKind: stored.intentKind,
          publicNumber: stored.publicNumber,
          failureCode,
          failedAt,
        };
      };
      let intent: PreparedAtlasStoredIntent;
      try {
        intent = prepareStoredAtlasIntent(stored);
      } catch (error) {
        if (!invalidStoredIntent(error)) throw error;
        // Check the original JSON, not the output of this writer's schema. A matching digest and row identity
        // mean an earlier/newer writer may understand it; do not permanently refuse it or mark dependents.
        if (intactStoredAtlasIntent(stored) &&
            !(error instanceof AtlasIntentMismatchError && error.code !== "ATLAS_INTENT_PAYLOAD_SHA256_MISMATCH")) {
          await unit.abandon();
          return { status: "intent_payload_not_applied", intentId: stored.intentId, intentKind: stored.intentKind };
        }
        return await fail("CANONICAL_VALUE_INVALID");
      }
      let writerReceipt: AtlasWriterReceipt;
      try {
        writerReceipt = await unit.apply(intent, this.now());
      } catch (error) {
        const failureCode = atlasPromotionFailureCode(error);
        if (failureCode === undefined) throw error;
        return await fail(failureCode);
      }
      if (writerReceipt.intentId !== intent.intentId || writerReceipt.payloadSha256 !== intent.payloadSha256 ||
        writerReceipt.publicNumber !== intent.publicNumber) {
        throw new Error("ATLAS_PROMOTION_WRITER_RECEIPT_MISMATCH");
      }
      const promotedAt = this.now();
      const receipt: AtlasFindingPromotionReceipt = {
        receiptSchema: "askrigor.atlas-finding-promotion.v1",
        intentId: intent.intentId,
        intentKind: intent.intentKind,
        publicNumber: intent.publicNumber,
        payloadSha256: intent.payloadSha256,
        writerReceipt,
        promotedAt,
      };
      const receiptSha256 = sha256(stableJson(receipt));
      await unit.complete(receipt, receiptSha256, promotedAt);
      return { status: "promoted", receipt, receiptSha256 };
    } catch (error) {
      await unit.abandon();
      throw error;
    }
  }

  async close(): Promise<void> {
    await this.store.close();
  }
}

/** The runner's queue and canonical store in memory, sharing the review store's intents. */
export class InMemoryAtlasPromotionStore implements AtlasPromotionStore {
  constructor(
    private readonly review: InMemoryAtlasReviewStore,
    private readonly canonical: InMemoryAtlasCanonicalStore,
  ) {}

  async begin(): Promise<AtlasPromotionUnit | "none" | "busy"> {
    const intent = this.review.oldestPending();
    if (intent === undefined) return "none";
    const unit: AtlasPromotionUnit = {
      intent,
      apply: async (prepared, appliedAt) => {
        const receipt = this.canonical.apply(prepared, appliedAt, intent.dependencyFailed);
        // An erasure that erased a version also clears the same texts from the finding's earlier intents (decision 7).
        if (prepared.payload.kind === "erase" && receipt.claimVersionIds.length > 0) {
          this.review.eraseIntentTexts({
            publicNumber: prepared.publicNumber,
            scope: prepared.payload.scope,
            version: prepared.payload.version,
            questionErased: this.canonical.questionTextOf(prepared.publicNumber) === ATLAS_ERASED_TEXT,
          }, appliedAt);
        }
        return receipt;
      },
      complete: async (receipt, receiptSha256, completedAt) => {
        this.review.completeIntent(intent.intentId, receipt, receiptSha256, completedAt);
      },
      fail: async (failureCode, failedAt) => {
        this.review.failIntent(intent.intentId, failureCode, failedAt);
      },
      abandon: async () => undefined,
    };
    return unit;
  }

  async close(): Promise<void> {}
}
