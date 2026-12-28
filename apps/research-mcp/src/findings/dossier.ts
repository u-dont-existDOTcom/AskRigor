import { createHash, createHmac, randomUUID } from "node:crypto";

import {
  researchUseNoticeCovered, publicDossierNoticeCovered,
  atlasMortalityDatasetSchema,
  stableJson,
  type ResearchDossierIdentifierScheme,
  type ResearchDossierPublisher,
  type ResearchDossierStore,
} from "@askrigor/evidence-repository";
import { z } from "zod";

import { atlasSourceDigest, checkedAtlasSources, type AtlasReuse } from "../atlas/reuse.js";
import { sourceIdentifierOf } from "../atlas/page-data.js";
import { forumThreadDigest, publishedThreadOf } from "../forum-thread-links.js";
import { devAccountKeysFromEnv, DEV_ACCOUNT_REFERENCE_CHARACTERS } from "../config.js";
import { discoveryQueryDigest, plainAnswerAccountBinding, receiptIssueOrder, verifyResearchReceipt, RESEARCH_RECEIPT_MAX_AGE_MS } from "../research-receipts.js";
import { FINDING_CERTAINTIES, heldFindingsFromReceipt, holdsYouTubeReference } from "./card.js";
import { dossierYouTubeSources, YOUTUBE_SOURCES, type YouTubeSource } from "./dossier-youtube.js";
import type { ResearchDossierDisposition } from "./dossier-disposition.js";
import { DOSSIER_PRIVACY_PROBLEMS, dossierHasYouTubeReference, dossierPrivacyRule, type DossierPrivacyRule } from "./dossier-privacy.js";
import {
  DOSSIER_PRIVACY_REFUSALS, DOSSIER_PRIVACY_READING_RUBRIC, DOSSIER_PRIVACY_READING_OUTPUT_SCHEMA,
  dossierPrivacyReadingRequest, type DossierPrivacyReader, type DossierPrivacyReading, type DossierText,
} from "./dossier-privacy-reading.js";
import { findingsQuestionKey, findingsThreadKey, type PendingPairedCard } from "./service.js";
import {
  dossierPublicationNote, dossierPublicationSentence, OWN_READER, publicDossierOf, publicSizeProblems, publishResearchDossier,
  resultSizes, type PublicDossier, type DossierPublication,
} from "./dossier-publication.js";
import { dossierReportFields, dossierReportBundle, hasDossierReport, reportDigest, datasetEvidenceDigest, privateReportScript, screenReportScript, reportSourceSchema, DOSSIER_REPORT_SHAPE } from "./dossier-report.js";
import type { DossierConflictReader } from "./dossier-conflict-reading.js";

/**
 * AskRigor#477, stage 1 (owner answer 329a, 16 November 2026): a research run's dossier, saved privately for the
 * owner's review under free contributor notice v6, which the owner decided covers exactly these twelve parts: the
 * question, the topic, the forms, the searches, the studies, the results, the conclusions (findings), what was covered,
 * people's reports as cards hold them (counts only here), open trails, the AI's value statement and the server's stamp.
 * Never the answer, the plain answer, the person's words, anything about the person, quotes from papers, or anything
 * from YouTube comments.
 *
 * The AI sends the dossier in finalize_research's later_inputs.research_dossier with a passing final check. The server
 * saves it whole or not at all. Only a prospective grant on a designated owner's account also covers useful routine
 * work. Other accounts keep the substantial-work test, including for syntheses of familiar results. What is exact is
 * checked here, with no model: each study is read by a receipt of this call (or held by a checked Atlas finding used
 * here) before results or conclusions rest on it, each study is one paper the receipts confirm, entered once; each
 * search matches its own receipt; counts, numbers needed to treat or harm, and calculated figures add up; every
 * reference points at an entry; every area of coverage is answered; each conclusion keeps its form; people's reports
 * come only from forum threads read here, and nothing from YouTube comments; every text passes the dossier's privacy
 * screen (dossier-privacy.ts). Whether a paper says what a figure or a conclusion claims is the AI's reading, and the
 * stored dossier says so. Never a blocking step of the final check. The hard limits are starting values to revisit as
 * topics need (the owner's note on 329a). Codex's review of 16 Nov 2026 set the paper, forum, YouTube and privacy rules.
 */

// The helper and the two HTTP routes share this protocol. These are not final-check report codes.
export const READER_ACTION = {
  start: "start", exchange: "exchange", peek: "peek", claim: "claim", verdict: "verdict",
} as const;
export const READER_RUBRIC = researchDossierDigest({
  purpose: "dossier-privacy-v1", rubric: DOSSIER_PRIVACY_READING_RUBRIC, schema: DOSSIER_PRIVACY_READING_OUTPUT_SCHEMA,
});
export const readerEnabled = () => process.env.ASKRIGOR_OWN_DOSSIER_READER === "on";
export const readerTrial = (account: string) =>
  readerEnabled() && devAccountKeysFromEnv().has(account.slice(0, DEV_ACCOUNT_REFERENCE_CHARACTERS));

export const RESEARCH_DOSSIER_SCHEMA = "askrigor.research-dossier.v1" as const;

export const RESEARCH_DOSSIER_LIMITS = Object.freeze({
  question: 300, topicName: 200, otherNames: 10, otherName: 80, forms: 12, form: 80, searches: 40, query: 300,
  studies: 40, identifiers: 4, identifier: 300, studyField: 120, design: 200, reason: 200, results: 60, outcome: 200,
  unit: 40, findings: 30, claim: 500, appliesTo: 300, change: 300, restsOn: 20, trails: 10, trail: 200,
  quickAnswer: 400, valueReason: 400, adds: 8, threads: 20, related: 10,
});

export const DOSSIER_STUDY_KINDS = ["human_trial", "human_observational", "case_report", "animal", "lab", "review"] as const;
export const DOSSIER_FINDING_KINDS = [
  "helps", "harms", "no_difference", "mixed", "not_known", "correction", "overlooked_option", "tested_vs_sold",
] as const;
export const DOSSIER_IMPORTANCE = ["decision_changing", "important", "context"] as const;
export const DOSSIER_COVERAGE_AREAS = [
  "benefits", "harms", "null_results", "conflicts", "mainstream_options", "people_reports",
] as const;

// Control characters, which neither a page nor the database's JSON can keep.
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u;
const text = (max: number) => z.string().trim().min(1).max(max).refine((value) => !CONTROL.test(value));
const localId = z.string().regex(/^[a-z][a-z0-9_-]{0,31}$/u);
const count = z.number().int().nonnegative().max(1_000_000_000);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/u);
const finite = z.number().finite();
const L = RESEARCH_DOSSIER_LIMITS;

const valueSchema = z.object({
  saves_work: z.enum(["substantial", "some", "none"]),
  quick_answer: text(L.quickAnswer).optional(),
  adds: z.array(localId).max(L.adds).default([]),
  reason: text(L.valueReason).optional(),
  // AskRigor#477 stage 2 (owner answer 332a): how sure the researching AI is that the dossier is right and complete;
  // anything but high sends a public copy for AskRigor's check instead of the pages.
  confidence: z.enum(["high", "moderate", "low"]).optional(),
}).strict();

const searchSchema = z.object({
  id: localId,
  database: z.enum(["pubmed", "europepmc", "openalex", "ctgov"]),
  query: text(L.query),
  date_range: z.object({ start: isoDate, end: isoDate }).strict().optional(),
}).strict();

const studySchema = z.object({
  id: localId,
  identifiers: z.array(text(L.identifier)).min(1).max(L.identifiers),
  kind: z.enum(DOSSIER_STUDY_KINDS),
  form: text(L.studyField).optional(),
  dose: text(L.studyField).optional(),
  route: text(L.studyField).optional(),
  population: text(L.studyField).optional(),
  comparator: text(L.studyField).optional(),
  design: text(L.design).optional(),
  // Stage 2: the people studied, so every comparison a page shows carries its size (the owner's standing rule).
  participants: count.min(1).optional(),
  decision: z.enum(["used", "set_aside"]),
  decision_reason: text(L.reason).optional(),
}).strict();

const countsFigureSchema = z.object({
  kind: z.literal("counts"),
  option_events: count,
  option_total: count.min(1),
  comparator_events: count,
  comparator_total: count.min(1),
  nnt: z.number().int().positive().optional(),
  nnh: z.number().int().positive().optional(),
}).strict();

const valueFigureSchema = z.object({
  kind: z.literal("value"),
  value: finite,
  unit: text(L.unit),
  measure: text(L.studyField).optional(),
}).strict();

const resultSchema = z.object({
  id: localId,
  study: localId,
  outcome: text(L.outcome),
  comparator: text(L.studyField).optional(),
  follow_up: text(L.studyField).optional(),
  direction: z.enum(["benefit", "harm", "no_difference", "mixed", "unclear"]),
  certainty: z.enum(FINDING_CERTAINTIES),
  figure: z.discriminatedUnion("kind", [countsFigureSchema, valueFigureSchema]).optional(),
  provenance: z.enum(["reported", "calculated", "from_table"]).optional(),
  calculation: z.object({
    operation: z.enum(["difference", "ratio", "percent_change"]),
    from: z.tuple([finite, finite]),
  }).strict().optional(),
  // Stage 2: the people in each group compared; a counts figure gives them already.
  group_sizes: z.object({ option: count.min(1), comparator: count.min(1).optional() }).strict().optional(),
}).strict();

const youtubeUseSchema = z.union([
  z.literal("none"),
  z.array(z.enum(YOUTUBE_SOURCES)).min(1).max(YOUTUBE_SOURCES.length)
    .refine(values => new Set(values).size === values.length),
]).optional();

const findingSchema = z.object({
  id: localId,
  claim: text(L.claim),
  certainty: z.enum(FINDING_CERTAINTIES),
  kind: z.enum(DOSSIER_FINDING_KINDS),
  applies_to: text(L.appliesTo),
  form: text(L.form).optional(),
  rests_on: z.array(localId).min(1).max(L.restsOn),
  what_would_change_it: text(L.change),
  importance: z.enum(DOSSIER_IMPORTANCE),
  // Any YouTube material, including material obtained outside AskRigor.
  youtube_use: youtubeUseSchema,
  // As the findings card's own (owner answer 219b): required once this research read YouTube comments, and a finding
  // that draws on them refuses the whole dossier, which has no holding place for it (Codex's review, finding 3).
  draws_on_youtube_comments: z.boolean().optional(),
  // Codex's final check: once the same check held card findings apart as drawn from YouTube comments, each conclusion
  // says which card finding it is, by its place on the card (1 for the first), or none; one that is a held finding
  // refuses the dossier. An explicit declaration bound to the receipt's signed places, never a comparison of words.
  card_finding: z.union([z.number().int().min(1).max(5), z.literal("none")]).optional(),
  // Stage 2 (Codex's review of stage 2, finding 7): the people it applies to as a short key, the same key wherever the
  // same people are meant, so the ranking's rule 3 compares the declared people as well as the declared form.
  population_key: z.string().trim().regex(/^[a-z0-9][a-z0-9._-]{0,79}$/u).optional(),
}).strict();

const coverageEntrySchema = z.object({
  status: z.enum(["entries", "none_found", "not_researched"]),
  search: localId.optional(),
  reason: text(L.reason).optional(),
}).strict();

// People's reports, only from forum threads AskRigor's reader read in this research: each thread is checked against its
// read's receipt and kept only as a count; the communities stored are those the receipts name (Codex's review, 3).
const communitySchema = z.object({
  threads: z.array(z.string().trim().url().max(2_048)).min(1).max(L.threads),
  people: z.object({ better: count, no_change: count, worse: count, mixed: count }).strict(),
  report_quality: z.object({ detailed: count, measured: count, bare: count }).strict(),
}).strict();

const topicSchema = z.object({
  key: z.string().trim().regex(/^[a-z0-9][a-z0-9._-]{0,199}$/u),
  name: text(L.topicName),
  other_names: z.array(text(L.otherName)).max(L.otherNames).default([]),
  // Stage 2: the keys of related topics, which the topic page links (one navigable collection, AskRigor#477).
  related: z.array(z.string().trim().regex(/^[a-z0-9][a-z0-9._-]{0,199}$/u)).max(L.related).optional(),
}).strict();

/**
 * The dossier with stage 2's declarations (AskRigor#477 stage 2), taken only while public dossiers are on
 * (ASKRIGOR_PUBLIC_DOSSIERS=enabled); otherwise RELEASED_RESEARCH_DOSSIER_INPUT_SCHEMA, stage 1 as released under
 * notice 6, takes the dossier (Codex's review of stage 2, finding 6).
 */
export const researchDossierInputSchema = z.object({
  scope: z.enum(["public", "personal_only"]),
  value: valueSchema,
  question: text(L.question),
  topic: topicSchema,
  forms: z.array(text(L.form)).max(L.forms).default([]),
  searches: z.array(searchSchema).max(L.searches).default([]),
  studies: z.array(studySchema).max(L.studies),
  ...dossierReportFields,
  results: z.array(resultSchema).max(L.results).default([]),
  findings: z.array(findingSchema).min(1).max(L.findings),
  coverage: z.object(Object.fromEntries(DOSSIER_COVERAGE_AREAS.map((area) => [area, coverageEntrySchema])) as
    Record<typeof DOSSIER_COVERAGE_AREAS[number], typeof coverageEntrySchema>).strict(),
  community: communitySchema.optional(),
  open_trails: z.array(text(L.trail)).max(L.trails).default([]),
  // Stage 2: whether any text makes a claim about a named living person; such a dossier waits for the owner, and one
  // that does not say waits for AskRigor's check (the owner's standing rule: those claims are out of scope).
  names_living_people: z.boolean().optional(),
  // Stage 2 (owner answer 332a: "we should mark what came from plugin vs runner"): runner, sent only by AskRigor's own
  // research runner. The server records the connector surface itself.
  run: z.literal("runner").optional(),
}).strict();

export type ResearchDossierInput = z.output<typeof researchDossierInputSchema>;

/** Stage 1's dossier as released under notice 6: none of stage 2's declarations, each refused by name if sent. */
export const RELEASED_RESEARCH_DOSSIER_INPUT_SCHEMA = researchDossierInputSchema
  .omit({ names_living_people: true, run: true, research_report: true, dataset_reports: true })
  .extend({
    value: valueSchema.omit({ confidence: true }),
    topic: topicSchema.omit({ related: true }),
    studies: z.array(studySchema.omit({ participants: true })).min(1).max(L.studies),
    results: z.array(resultSchema.omit({ group_sizes: true })).max(L.results).default([]),
    findings: z.array(findingSchema.omit({ population_key: true })).min(1).max(L.findings),
  });

/**
 * What the AI is told the dossier holds, in the result that asks for one. The first real dossier (16 Nov 2026) failed
 * twice on rules this did not state: its adds' id format ("shape"), then 13 forms not listed and 17 conclusions whose
 * form was not their studies' (form_not_listed, form_mismatch); and once for good on a trial's registry number that the
 * privacy screen read as a phone number. So the ids, the forms and the citing of papers and trials are said plainly.
 */
export const RESEARCH_DOSSIER_SHAPE = "later_inputs.research_dossier: {scope: public or personal_only; value: " +
  "{saves_work: substantial, some or none, compared with one ordinary AI answer; quick_answer, what that answer would " +
  "give; adds, the ids of up to 8 findings that save the most work; reason}; question, in general terms; topic: {key " +
  "(lower-case letters, digits, ., - or _), name, other_names}; forms, each form or formulation covered, once; " +
  "searches: [{id, database (pubmed, europepmc, openalex or ctgov), query exactly as searched in this research, " +
  "date_range ({start, end}, each YYYY-MM-DD) when it had one}]; studies: [{id, identifiers (DOI, PMID, PMCID or " +
  "NCT), kind (human_trial, human_observational, case_report, animal, lab or review), form, dose, route, population, " +
  "comparator, design, decision (used or set_aside), decision_reason}]; results: [{id, study, " +
  "outcome, comparator, follow_up, direction (benefit, harm, no_difference, mixed or unclear), certainty, figure " +
  "({kind: counts, option_events, option_total, comparator_events, comparator_total, nnt or nnh} or {kind: value, " +
  "value, unit, measure}), provenance (reported, calculated or from_table), calculation ({operation: difference, " +
  "ratio or percent_change, from: [a, b]}, with calculated)}]; findings: [{id, claim, certainty, kind (helps, harms, " +
  "no_difference, mixed, not_known, correction, overlooked_option or tested_vs_sold), applies_to, form, rests_on " +
  "(study, result or search ids, or community), what_would_change_it, importance (decision_changing, important or " +
  'context), youtube_use ("none" or a nonempty array of distinct "search", "details", "claim", "comments"), ' +
  "draws_on_youtube_comments (required once this research read YouTube comments; true refuses the dossier), " +
  "card_finding (the place on the card, 1 for the first, of the card finding this conclusion is, or none; " +
  "declare it for each decision-changing finding when also sending a card; required for every finding when this " +
  "check held card findings apart; a held one refuses the dossier)}]; " +
  "coverage: {benefits, harms, null_results, conflicts, mainstream_options, people_reports: each {status: entries, " +
  "none_found with search, or not_researched with reason}}; community: {threads, the forum threads read here with " +
  "read_forum_thread, by their links; people: {better, no_change, worse, mixed}, report_quality: {detailed, measured, " +
  "bare}}, never from YouTube comments; open_trails}. " +
  "Ids: each search, study, result and finding has its own, a lower-case letter then up to 31 lower-case letters, " +
  "digits, - or _ (s1, f2); adds, rests_on, study and search give these ids exactly. " +
  "Forms: list each form in forms; once it lists any, a study's form and a finding's form, when given, are each one of " +
  "them, written the same way; a finding's form is also the form of every study it rests on that gives one, directly " +
  "or through a result, so a finding across studies of different forms leaves its form out. " +
  "In any text, cite a paper or a trial by its DOI, PMID with its number (PMID 12345678), PMCID or registry number " +
  "with the registry's prefix (NCT01234567, ACTRN12620000032954, EudraCT 2010-012345-12), with punctuation, not a " +
  "bare space, before a number that follows it: any other long run of digits reads as a phone number, which refuses " +
  "the dossier. " +
  "Everything in general terms: never the person, the chat, the answer, quotes from papers or YouTube comments.";

/**
 * Stage 2's declarations (AskRigor#477 stage 2), asked for only while public dossiers are on; with them off the shape
 * is stage 1's as released (Codex's review of stage 2, finding 6).
 */
export const RESEARCH_DOSSIER_PUBLIC_DECLARATIONS = "Also give, wherever they apply: value.confidence (high, moderate " +
  "or low: how sure you are that the dossier is right and complete, judged truthfully); names_living_people (true " +
  "when any text makes a claim about a named living person, else false); topic.related (keys of up to 10 related " +
  "topics); each study's participants (the people studied); each comparing result's group_sizes ({option, " +
  "comparator}, the people in each group; a counts figure gives them already); each finding's population_key (a " +
  "short lower-case key for the people it applies to, such as adults-metabolic-syndrome, the same key wherever the " +
  "same people are meant); run: runner only from AskRigor's own research runner.";

/** The shape the AI is given: stage 1's, and stage 2's declarations after it while public dossiers are on. */
export function researchDossierShape(publicDossiers: boolean): string {
  return publicDossiers ? `${RESEARCH_DOSSIER_SHAPE} ${RESEARCH_DOSSIER_PUBLIC_DECLARATIONS} ${DOSSIER_REPORT_SHAPE}` : RESEARCH_DOSSIER_SHAPE;
}

export interface DossierProblem {
  path: string;
  rule: string;
}

/**
 * What each check's rule asks for, in a clause the AI can act on, as the final check names a card's privacy problems
 * (FINDINGS_PRIVACY_PROBLEMS). The first real dossier (16 Nov 2026) came back with 13 form_not_listed and 17
 * form_mismatch problems, by path and rule only, and its AI could not tell what either asked. Each rule is explained
 * once, in the note and in research_dossier.explanations, however many paths break it, so a long list stays short.
 */
const DOSSIER_CHECK_PROBLEMS = {
  shape: "not in the form the shape gives (its type, its allowed values, its length or the list's size); an id, and " +
    "each reference to one in adds, rests_on, study or search, is a lower-case letter then up to 31 lower-case " +
    "letters, digits, - or _",
  report_missing: "include a complete research_report (summary, methods, checks, interpretation, limits, and source references) before automatic publication",
  report_not_bound: "the complete report must be part of this final check and cite its canonical dataset sources",
  dataset_report_missing: "include every dataset declaration signed on the checked card in dataset_reports",
  dataset_not_linked: "link every dataset to a finding by its id in rests_on",
  no_evidence: "a dossier must include studies or a public aggregate dataset",
  report_script_private: "remove private local paths or credentials from the public reproduction script",
  reserved_id: "community stands for people's reports in rests_on, so it is no entry's id",
  duplicate_id: "each search, study, result and finding has an id of its own",
  search_not_in_receipts: "no search this call's receipts show has this database, this query exactly as searched and " +
    "this date range; use the exact tool-returned search data, including the date range, or leave it out",
  identifier_not_recognized: "a study's identifiers are DOIs, PMIDs, PMCIDs or NCT numbers",
  set_aside_reason_missing: "a study set aside says why, in decision_reason",
  form_not_listed: "once forms lists any, a study's or a finding's form must be one of them, written the same way " +
    "(capitals aside): add it to forms, or write it as listed",
  identifiers_not_one_paper: "a study's identifiers must all name one paper, as this call's receipts link them; give a " +
    "paper no receipt read here by one identifier",
  duplicate_paper: "this paper is already another study, under this identifier or another of its own; enter each " +
    "paper once",
  unknown_reference: "it names no entry of this dossier: rests_on gives study, result or search ids (or community, " +
    "with a community section), study a study's id, adds findings' ids, a coverage area's search a search's id, and " +
    "card_finding a place on the card",
  result_study_not_read: "a result's study must have been read in this research (its abstract at least) or be held " +
    "by a checked Atlas finding used here; name the exact version the reading's receipt identifies, not a search hit " +
    "or a different version",
  provenance_missing: "a result with a figure says whether the figure is reported, calculated or from_table",
  calculation_missing: "a calculated figure is a value figure with its calculation: the operation and the two " +
    "numbers it was done on",
  calculation_mismatch: "the calculation's operation on its two numbers does not give the figure's value, at the " +
    "figure's own rounding",
  calculation_unexpected: "only a figure whose provenance is calculated has a calculation",
  group_sizes_mismatch: "a counts figure's totals are its group sizes: group_sizes, when given too, gives the same",
  counts_exceed_total: "a group's events cannot outnumber its people",
  nnt_and_nnh: "a figure gives nnt or nnh, not both",
  no_difference_no_nnt: "with the same event rate in both groups there is no number needed to treat or harm",
  nnt_mismatch: "nnt is 1 divided by the difference in event rates, rounded up",
  nnh_mismatch: "nnh is 1 divided by the difference in event rates, rounded up",
  community_thread_not_read: "each thread is a discussion thread read with read_forum_thread in this research, by " +
    "the link it was read at; a generic web page read counts only when you list its link as a discussion, not an " +
    "article, in community_searches[].threads_read[].url, community_leads[].from or " +
    "later_inputs.findings_card.findings[].forum_signal.threads, and a verified reading receipt supports the link",
  finding_rests_on_unread_study: "a finding rests only on studies read in this research (their abstract at least) " +
    "or held by a checked Atlas finding used here; use the exact version actually read, not an identifier for a " +
    "different version",
  form_mismatch: "a finding's form must be the form of every study it rests on, directly or through a result: when " +
    "its studies' forms differ, leave the finding's form out",
  finding_without_backing: "a finding rests on at least one study or result read here, or on community; a search " +
    "alone backs only a not_known finding",
  youtube_use_required: "give youtube_use as ‘none’ or a nonempty list of distinct source types",
  youtube_material: "a conclusion draws on YouTube material",
  youtube_mismatch: "The sources you declared disagree with the receipts or comment declaration",
  youtube_origin_undeclared: "once this research read YouTube comments, each finding says draws_on_youtube_comments, " +
    "true or false",
  youtube_comment_material: "a finding drawn from YouTube comments refuses the dossier, for good in this research",
  card_finding_undeclared: "once this check held card findings apart, each finding says card_finding: its place on " +
    "the card, or none",
  held_card_finding: "this finding is a card finding held apart for YouTube comments, which refuses the dossier, for " +
    "good in this research",
  coverage_search_missing: "none_found names, by its id, a search of this dossier that looked for entries",
  coverage_reason_missing: "not_researched says why, in reason",
  coverage_community_missing: "people_reports with entries needs the community section",
  dossier_missing: "submit the complete deidentified research_dossier with the same receipts and checked answer",
  value_incomplete: "give an ordinary-answer baseline, a short reason, the findings it rests on and honest confidence",
  value_none: "a routine investigation still needs to save some work, even on the owner's account",
  study_set_aside: "a conclusion or result cannot rely on a study excluded from the comparison",
  outcome_larger_than_study: "a group size for an outcome cannot exceed the whole sample",
  comparison_sizes_missing: "give both group sizes measured for this outcome, or the totals in a counts figure",
  finding_sizes_missing: "link the finding to a result with group sizes, a study with its sample size or counted reports",
  value_not_substantial: "a dossier is saved only when its value statement says it saves a reader substantial work",
} as const;

type DossierCheckRule = keyof typeof DOSSIER_CHECK_PROBLEMS;

/** A problem's rule in plain words, or undefined for a rule no table names. */
export function dossierProblemExplanation(rule: string): string | undefined {
  if (Object.hasOwn(DOSSIER_CHECK_PROBLEMS, rule)) return DOSSIER_CHECK_PROBLEMS[rule as DossierCheckRule];
  if (Object.hasOwn(DOSSIER_PRIVACY_PROBLEMS, rule)) {
    return `it looks like it holds ${DOSSIER_PRIVACY_PROBLEMS[rule as DossierPrivacyRule]}, which blocks this submission`;
  }
  const reading = /^privacy_reading_([a-z_]+)$/u.exec(rule)?.[1];
  return reading !== undefined && (DOSSIER_PRIVACY_REFUSALS as readonly string[]).includes(reading)
    ? `AskRigor's privacy reading found ${reading.replaceAll("_", " ")}, which blocks this submission`
    : undefined;
}

/** Each rule the problems break, once, with its explanation. */
export function dossierProblemExplanations(problems: readonly DossierProblem[]): Record<string, string> {
  return Object.fromEntries([...new Set(problems.map(({ rule }) => rule))].flatMap((rule) => {
    const explanation = dossierProblemExplanation(rule);
    return explanation === undefined ? [] : [[rule, explanation]];
  }));
}

/** The problems for the note: by rule, each rule once with its paths and what it asks for. */
function problemsByRule(problems: readonly DossierProblem[]): string {
  const paths = new Map<string, string[]>();
  for (const { path, rule } of problems) paths.set(rule, [...paths.get(rule) ?? [], path]);
  return [...paths].map(([rule, at]) => {
    const explanation = dossierProblemExplanation(rule);
    return `${rule} at ${at.join(", ")}${explanation === undefined ? "" : `: ${explanation}`}.`;
  }).join(" ");
}

/** Shape errors name only schema-known paths and static constraints. Zod messages and unrecognized keys can
 * contain rejected personal details, so never copy them or the issue's input into a result. */
function dossierShapePath(issue: z.core.$ZodIssue): string {
  return issue.path.map((part, index) => typeof part === "number" ? `[${part}]` :
    `${index === 0 ? "" : "."}${String(part)}`).join("") || "research_dossier";
}

function dossierShapeHint(issue: z.core.$ZodIssue): string {
  let expected: string;
  switch (issue.code) {
    case "invalid_type": expected = `expected ${issue.expected}`; break;
    case "invalid_value": expected = `use one of ${issue.values.map((value) => String(value)).join(", ")}`; break;
    case "too_small":
    case "too_big": {
      const low = issue.code === "too_small";
      const bound = low ? issue.minimum : issue.maximum;
      const units = issue.origin === "string" ? " characters" : issue.origin === "array" ? " items" : "";
      const relation = issue.exact ? "exactly" : low
        ? issue.inclusive === false ? "more than" : "at least"
        : issue.inclusive === false ? "fewer than" : "at most";
      expected = `expected ${relation} ${bound}${units}`;
      break;
    }
    case "unrecognized_keys": expected = "remove fields not in the shape"; break;
    case "invalid_format": expected = `use the ${issue.format} format specified in the shape`; break;
    case "invalid_union": expected = "use one of the forms specified in the shape"; break;
    default: expected = "use the field's form in the dossier shape";
  }
  return `${dossierShapePath(issue)}: ${expected}`;
}

// This is a repair instruction, not authority to research or to retry. No submitted values or tokens are echoed.
const DOSSIER_RECEIPT_REPAIR_RULES = new Set([
  "search_not_in_receipts", "identifiers_not_one_paper", "result_study_not_read",
  "finding_rests_on_unread_study", "finding_without_backing", "community_thread_not_read",
]);
const DOSSIER_RECEIPT_REPAIR = "Copy the original receipt strings from structured tool results; never reconstruct " +
  "a receipt or digest. Use the exact identifiers, source version, query and read depth actually returned. " +
  "If a source or query cannot be verified, leave the unsupported result or claim out and record the open trail; " +
  "do not invent a read, search, or complete record.";

/** A receipt this call verified, as the dossier's checks read it. */
export interface DossierReceipt {
  kind: string;
  claims: Readonly<Record<string, string | string[]>>;
}

export type DossierReading =
  | "full_text_audited" | "search_copy_audited" | "full_text_read" | "search_copy_read" | "abstract" | "record_only"
  | "from_atlas" | "found_in_search" | "not_in_receipts";

// Deepest first; the first five and from_atlas back results and conclusions.
const READING_ORDER: readonly DossierReading[] = [
  "full_text_audited", "search_copy_audited", "full_text_read", "search_copy_read", "abstract", "record_only",
];
const BACKING_READINGS: ReadonlySet<DossierReading> = new Set([
  "full_text_audited", "search_copy_audited", "full_text_read", "search_copy_read", "abstract", "from_atlas",
]);

type DossierIdentifier = { scheme: ResearchDossierIdentifierScheme; value: string };

interface CheckedStudy {
  identifiers: DossierIdentifier[];
  read: DossierReading;
}

export interface CheckedDossier {
  input: ResearchDossierInput;
  privacyReferrals: DossierProblem[];
  verifiedSearchPmids: string[];
  studies: Map<string, CheckedStudy>;
  searches: Map<string, { recordsFound: number | null }>;
  /** The communities the forum reads' receipts name, as the Atlas would name them; none for a person's profile. */
  communities: string[];
  /** The forum threads read here that people's reports come from, each once. */
  threadsRead: number;
}

const identifierKey = ({ scheme, value }: { scheme: string; value: string }) => `${scheme}:${value}`;
const list = (value: string | string[] | undefined): string[] => value === undefined ? [] : Array.isArray(value) ? value : [value];

function identifiersOf(value: string): { scheme: ResearchDossierIdentifierScheme; value: string } | undefined {
  const identifier = sourceIdentifierOf(value);
  return identifier === undefined ? undefined : { scheme: identifier.scheme as ResearchDossierIdentifierScheme, value: identifier.value };
}

function readingOf(receipt: DossierReceipt): DossierReading | undefined {
  const client = receipt.claims.retrieval_provider === "client_search_index";
  switch (receipt.kind) {
    case "study_audit":
    case "review_audit":
      return client ? "search_copy_audited" : "full_text_audited";
    case "full_text_read":
      return client ? "search_copy_read" : "full_text_read";
    case "pubmed_record":
      return receipt.claims.abs === "1" ? "abstract" : "record_only";
    default:
      return undefined;
  }
}

/**
 * Repair only a trailing, bare citation in public prose. A search hit, a record without a reading
 * or another identifier for the same paper is insufficient. Keep every word and the identifier.
 * This produces a candidate for the full checks and independent reading, never a privacy pass.
 */
function correctVerifiedDossierLinks(input: ResearchDossierInput, receipts: readonly DossierReceipt[],
  problems: readonly DossierProblem[]): ResearchDossierInput | undefined {
  if (input.scope !== "public" || problems.length === 0 ||
      problems.some(({ rule }) => rule !== "contact_details" && rule !== "direct_identifier")) return undefined;
  const named = (value: string) => {
    if (!/^[\x20-\x7e]+$/u.test(value)) return undefined;
    const id = identifiersOf(value);
    return id && identifierKey(id);
  };
  const studies = new Set(input.studies.filter(({ decision }) => decision === "used")
    .flatMap(({ identifiers }) => identifiers.map(named)));
  const read = new Set<string>();
  for (const receipt of receipts) {
    const reading = readingOf(receipt);
    if (!reading || !BACKING_READINGS.has(reading)) continue;
    for (const field of ["id", "pmid", "doi"]) {
      for (const raw of list(receipt.claims[field])) {
        const key = named(raw);
        if (key && studies.has(key) && (field === "id" || key.startsWith(field + ":"))) read.add(key);
      }
    }
  }
  if (!read.size) return undefined;

  // Do not parse as URL. Host aliases, escapes, query strings, trailing punctuation, fragments,
  // path extensions and Unicode normalization must not turn a different token into a citation.
  const correct = (text: string | undefined): string | undefined => {
    if (!text) return undefined;
    const start = text.lastIndexOf(" ") + 1;
    const prefix = text.slice(0, start);
    if (prefix && !/[A-Za-z][.:]? $/u.test(prefix)) return undefined;
    const token = text.slice(start);
    const pmid = /^https:\/\/pubmed\.ncbi\.nlm\.nih\.gov\/([1-9][0-9]{0,8})\/$/u.exec(token)?.[1];
    const doi = /^https:\/\/doi\.org\/(10\.[0-9]{4,9}\/[A-Za-z0-9]+(?:[._-][A-Za-z0-9]+)*)$/u.exec(token)?.[1];
    const citation = pmid && read.has("pmid:" + pmid) ? "PMID:" + pmid
      : doi && read.has("doi:" + doi.toLowerCase()) ? "DOI:" + doi : undefined;
    if (!citation || dossierPrivacyRule(prefix + citation) !== undefined) return undefined;
    return prefix + citation;
  };

  const candidate = structuredClone(input);
  for (const { path } of problems) {
    if (path === "value.reason" || path === "value.quick_answer") {
      const field = path === "value.reason" ? "reason" : "quick_answer";
      const fixed = correct(candidate.value[field]);
      if (!fixed) return undefined;
      candidate.value[field] = fixed;
    } else {
      const match = /^findings\[([0-9]+)\]\.claim$/u.exec(path);
      const finding = match && candidate.findings[Number(match[1])];
      if (!finding) return undefined;
      const fixed = correct(finding.claim);
      if (!fixed) return undefined;
      finding.claim = fixed;
    }
  }
  return candidate;
}


function decimalsOf(value: number): number {
  const [, fraction = ""] = String(value).split(".");
  return /e/iu.test(String(value)) ? 6 : fraction.length;
}

// A complete Boolean operand only. In particular, a number continuing after a space or dash stays visible.
const EUROPE_PMC_ID_OPERAND = /(?<=^|\(\s*|\b(?:AND|OR|NOT)\s+)EXT_ID:(?:"([1-9]\d{0,8})"|([1-9]\d{0,8})|\((\s*[1-9]\d{0,8}(?:\s+OR\s+[1-9]\d{0,8})*\s*)\))(?=\)*(?:\s*$|\s+(?:AND|OR|NOT)\b))/giu;
const PUBMED_ID_OPERAND = /(?<=^|\(\s*|\b(?:AND|OR|NOT)\s+)([1-9]\d{0,8})\[(?:pmid|uid)\](?=\)*(?:\s*$|\s+(?:AND|OR|NOT)\b))/giu;

// Use the same operand grammar in the initial and own-reader screens; only the source of confirmation differs.
function screenSearchIdentifiers(value: string, database: string | undefined, confirmed: (id: string) => boolean) {
  let unconfirmed = false;
  const screenedId = (operand: string, id: string) => {
    if (confirmed(id)) return `PMID:${id}`;
    unconfirmed = true;
    return operand;
  };
  const screened = database === "pubmed"
    ? value.replace(PUBMED_ID_OPERAND, screenedId)
    : database === "europepmc"
      ? value.replace(EUROPE_PMC_ID_OPERAND, (operand, quoted: string | undefined, bare: string | undefined,
        group: string | undefined) => group === undefined
          ? screenedId(operand, (quoted ?? bare)!)
          : `EXT_ID:(${group.replace(/[1-9]\d{0,8}/gu, (id) => screenedId(id, id))})`)
      : value;
  return { screened, unconfirmed };
}

// Only the AI decides what a conclusion used. Receipts require a declaration, and
// categories can explain a mismatch. No category or missing receipt permits a use.
function youtubeDeclarations(
  findings: readonly unknown[], sources: ReadonlySet<YouTubeSource>, held: ReadonlySet<number>,
): DossierProblem[] {
  const problems: DossierProblem[] = [];
  findings.forEach((raw, index) => {
    if (!raw || typeof raw !== "object") return;
    const finding = raw as Record<string, unknown>;
    const at = `findings[${index}]`;
    const path = `${at}.youtube_use`;
    const use = youtubeUseSchema.safeParse(finding.youtube_use);
    const flag = finding.draws_on_youtube_comments;
    if (!use.success || (use.data === undefined && sources.size > 0)) {
      problems.push({ path, rule: "youtube_use_required" });
    } else if (use.data !== undefined) {
      const listed = use.data === "none" ? [] : use.data;
      if (listed.length > 0) problems.push({ path, rule: "youtube_material" });
      if (listed.some(category => !sources.has(category)) ||
          (typeof flag === "boolean" && flag !== listed.includes("comments"))) {
        problems.push({ path, rule: "youtube_mismatch" });
      }
    }
    if (flag === true) problems.push({ path: `${at}.draws_on_youtube_comments`, rule: "youtube_comment_material" });
    if (typeof finding.card_finding === "number" && held.has(finding.card_finding)) {
      problems.push({ path: `${at}.card_finding`, rule: "held_card_finding" });
    }
  });
  return problems;
}

function youtubeMarks(problems: DossierProblem[]): DossierProblem[] {
  return problems.filter(({ rule }) => rule === "youtube_reference" || rule === "youtube_material" ||
    rule === "youtube_comment_material" || rule === "held_card_finding")
    .map(problem => problem.rule === "youtube_material" ? { ...problem, rule: "youtube_reference" } : problem);
}

/** The exact checks; problems name a path and a rule, never a value. */
export function checkResearchDossier(
  input: ResearchDossierInput,
  context: {
    receipts: readonly DossierReceipt[];
    reportDigest?: string;
    requiredDatasetDigests?: readonly string[];
    /** Server-configured reading that must pass the exact text before storage. */
    privacyReading?: DossierPrivacyReader;
    atlasSources: ReadonlySet<string>;
    /** Whether this research read YouTube comments, as the final check itself decides it (owner answer 219b). */
    commentsRead: boolean;
    youtubeSources?: ReadonlySet<YouTubeSource>;
    /** The places on the card (1 for the first) the same check signed as held apart for YouTube comments (219b). */
    heldCardPlaces?: ReadonlySet<number>;
    /** How many findings the call's card has, when one came with it. */
    cardFindings?: number;
    /** The same final check's receipt-backed discussion thread digests, never every returned web page. */
    discussionThreadsRead?: ReadonlySet<string>;
  },
): { problems: DossierProblem[]; checked?: CheckedDossier; final: boolean; refusalMarks: DossierProblem[] } {
  const problems: DossierProblem[] = [];
  // Every rule a check names has its explanation (DOSSIER_CHECK_PROBLEMS, DOSSIER_PRIVACY_PROBLEMS).
  const problem = (path: string, rule: DossierCheckRule | DossierPrivacyRule) => problems.push({ path, rule });

  const bundle = dossierReportBundle(input);
  if (hasDossierReport(input) && (!bundle || context.reportDigest !== reportDigest(bundle))) problem("research_report", "report_not_bound");
  const datasets = bundle?.dataset_reports ?? [];
  const digests = new Set(datasets.map(({evidence}) => datasetEvidenceDigest(evidence)));
  if (context.requiredDatasetDigests?.some(digest => !digests.has(digest))) problem("dataset_reports", "dataset_report_missing");
  if (input.studies.length === 0 && datasets.length === 0) problem("studies", "no_evidence");
  datasets.forEach((dataset,index) => {
    if (!input.findings.some(finding => finding.rests_on.includes(dataset.id))) problem(`dataset_reports[${index}].id`, "dataset_not_linked");
    if (dataset.original_script && privateReportScript(dataset.original_script.source)) problem(`dataset_reports[${index}].original_script.source`, "report_script_private");
  });
  // Identities: one id per entry, across every list.
  const ids = new Map<string, "search" | "study" | "result" | "finding" | "dataset">();
  const claimId = (id: string, kind: "search" | "study" | "result" | "finding" | "dataset", path: string) => {
    if (id === "community") problem(path, "reserved_id");
    else if (ids.has(id)) problem(path, "duplicate_id");
    else ids.set(id, kind);
  };
  input.searches.forEach(({ id }, index) => claimId(id, "search", `searches[${index}].id`));
  input.studies.forEach(({ id }, index) => claimId(id, "study", `studies[${index}].id`));
  input.results.forEach(({ id }, index) => claimId(id, "result", `results[${index}].id`));
  input.findings.forEach(({ id }, index) => claimId(id, "finding", `findings[${index}].id`));
  datasets.forEach(({id}, index) => claimId(id, "dataset", `dataset_reports[${index}].id`));

  // Searches: each one this call's literature-search receipt signed, by its database, query and date range.
  const searchReceipts = context.receipts.filter(({ kind }) => kind === "literature_search");
  const searches = new Map<string, { recordsFound: number | null }>();
  const signedQueryDatabases = new Map<string, string>();
  const verifiedSearchPmids = new Set<string>();
  input.searches.forEach((search, index) => {
    const digest = discoveryQueryDigest([search.query]);
    const range = search.date_range === undefined ? undefined : `${search.date_range.start}/${search.date_range.end}`;
    const receipt = searchReceipts.find(({ claims }) => claims.src === search.database && claims.q === digest &&
      claims.dr === range);
    if (receipt === undefined) {
      problem(`searches[${index}]`, "search_not_in_receipts");
      return;
    }
    signedQueryDatabases.set(`searches[${index}].query`, search.database);
    const total = Number(receipt.claims.n ?? receipt.claims.ret);
    searches.set(search.id, { recordsFound: Number.isSafeInteger(total) && total >= 0 ? total : null });
  });

  // Studies (Codex's review, finding 6, and its second pass): a study is a paper the receipts confirm. A reading
  // receipt names one paper by each identifier it signs, so identifiers that receipts link, directly or through one
  // another (a PMID and a DOI on one, the DOI and a PMCID on another), are one paper, read as deeply as its deepest
  // receipt. Every identifier a study gives must belong to one such paper; one no receipt links to it is another paper.
  // A study no receipt read gives one identifier. No paper is entered twice, under any of its identifiers.
  const papersRead = new Map<string, { identifiers: Map<string, DossierIdentifier>; readings: DossierReading[] }>();
  const paperOf = new Map<string, string>();
  const rootOf = (key: string): string => {
    let root = key;
    while (paperOf.get(root) !== root) root = paperOf.get(root)!;
    return root;
  };
  for (const receipt of context.receipts) {
    const reading = readingOf(receipt);
    if (reading === undefined) continue;
    const named = ["id", "doi", "pmid", "pmcid"].flatMap((key) => list(receipt.claims[key]))
      .flatMap((value) => identifiersOf(value) ?? []);
    if (named.length === 0) continue;
    for (const identifier of named) {
      const key = identifierKey(identifier);
      if (!paperOf.has(key)) {
        paperOf.set(key, key);
        papersRead.set(key, { identifiers: new Map([[key, identifier]]), readings: [] });
      }
    }
    const root = rootOf(identifierKey(named[0]!));
    for (const identifier of named.slice(1)) {
      const other = rootOf(identifierKey(identifier));
      if (other === root) continue;
      const joined = papersRead.get(other)!;
      const into = papersRead.get(root)!;
      for (const [key, alias] of joined.identifiers) into.identifiers.set(key, alias);
      into.readings.push(...joined.readings);
      papersRead.delete(other);
      paperOf.set(other, root);
    }
    papersRead.get(root)!.readings.push(reading);
  }
  const found = new Set(searchReceipts.flatMap(({ claims }) => list(claims.ids))
    .flatMap((value) => { const identifier = identifiersOf(value); return identifier === undefined ? [] : [identifierKey(identifier)]; }));
  const forms = new Set(input.forms.map((form) => form.toLowerCase()));
  const studies = new Map<string, CheckedStudy>();
  const papers = new Map<string, number>();
  const reviewedDescriptions = new Set<string>();
  const privacyReferrals: DossierProblem[] = [];
  input.studies.forEach((study, index) => {
    const own = study.identifiers.map((value, at) => {
      const identifier = identifiersOf(value);
      if (identifier === undefined) problem(`studies[${index}].identifiers[${at}]`, "identifier_not_recognized");
      else {
        // An identifier is stored as given when no receipt names it, so its words pass the privacy screen too; its
        // digits and separators are no words (a DOI's runs of digits would read as a phone number).
        const rule = dossierPrivacyRule(identifier.value.replace(/[0-9]+/gu, " ").replace(/[-_/()]+/gu, " "));
        if (rule !== undefined) problem(`studies[${index}].identifiers[${at}]`, rule);
      }
      return identifier;
    }).flatMap((identifier) => identifier ?? []);
    if (study.decision === "set_aside" && study.decision_reason === undefined) {
      problem(`studies[${index}].decision_reason`, "set_aside_reason_missing");
    }
    if (study.form !== undefined && forms.size > 0 && !forms.has(study.form.toLowerCase())) {
      problem(`studies[${index}].form`, "form_not_listed");
    }
    const keys = [...new Set(own.map(identifierKey))];
    const paperRoots = new Set(keys.map((key) => paperOf.has(key) ? rootOf(key) : undefined));
    const paper = keys.length > 0 && paperRoots.size === 1 && !paperRoots.has(undefined)
      ? papersRead.get([...paperRoots][0]!) : undefined;
    const all = new Map(own.map((identifier) => [identifierKey(identifier), identifier]));
    let read: DossierReading;
    if (paper !== undefined) {
      for (const [key, identifier] of paper.identifiers) all.set(key, identifier);
      read = [...paper.readings].sort((left, right) => READING_ORDER.indexOf(left) - READING_ORDER.indexOf(right))[0]!;
    } else {
      if (keys.length > 1 || [...paperRoots].some((root) => root !== undefined)) {
        problem(`studies[${index}].identifiers`, "identifiers_not_one_paper");
      }
      read = own.some((identifier) => context.atlasSources.has(atlasSourceDigest(identifier))) ? "from_atlas"
        : own.some((identifier) => found.has(identifierKey(identifier))) ? "found_in_search" : "not_in_receipts";
    }
    const duplicate = [...all.keys()].map((key) => papers.get(key)).find((other) => other !== undefined);
    if (duplicate !== undefined) problem(`studies[${index}]`, "duplicate_paper");
    for (const key of all.keys()) if (!papers.has(key)) papers.set(key, index);
    studies.set(study.id, { identifiers: [...all.values()], read });
    if (context.privacyReading !== undefined && paper !== undefined && BACKING_READINGS.has(read) &&
      study.decision === "used" && (study.kind === "human_trial" || study.kind === "human_observational")) {
      reviewedDescriptions.add(`studies[${index}].design`);
      reviewedDescriptions.add(`studies[${index}].decision_reason`);
    }
  });
  const backed = (studyId: string) => {
    const study = studies.get(studyId);
    return study !== undefined && BACKING_READINGS.has(study.read);
  };
  const studyForm = (studyId: string) => input.studies.find(({ id }) => id === studyId)?.form?.toLowerCase();

  // Results: a study read here, and figures that add up.
  input.results.forEach((result, index) => {
    const at = `results[${index}]`;
    if (ids.get(result.study) !== "study") problem(`${at}.study`, "unknown_reference");
    else if (!backed(result.study)) problem(`${at}.study`, "result_study_not_read");
    const figure = result.figure;
    if (figure !== undefined && result.provenance === undefined) problem(`${at}.provenance`, "provenance_missing");
    if (result.provenance === "calculated") {
      if (result.calculation === undefined || figure?.kind !== "value") problem(`${at}.calculation`, "calculation_missing");
      else {
        const [a, b] = result.calculation.from;
        const computed = result.calculation.operation === "difference" ? a - b
          : b === 0 ? Number.NaN
          : result.calculation.operation === "ratio" ? a / b : (a - b) / b * 100;
        const tolerance = 0.5 * 10 ** -decimalsOf(figure.value) + 1e-9;
        if (!Number.isFinite(computed) || Math.abs(computed - figure.value) > tolerance) {
          problem(`${at}.calculation`, "calculation_mismatch");
        }
      }
    } else if (result.calculation !== undefined) problem(`${at}.calculation`, "calculation_unexpected");
    if (figure?.kind === "counts" && result.group_sizes !== undefined &&
      (result.group_sizes.option !== figure.option_total || (result.group_sizes.comparator !== undefined &&
        result.group_sizes.comparator !== figure.comparator_total))) {
      problem(`${at}.group_sizes`, "group_sizes_mismatch");
    }
    if (figure?.kind === "counts") {
      if (figure.option_events > figure.option_total) problem(`${at}.figure.option_events`, "counts_exceed_total");
      if (figure.comparator_events > figure.comparator_total) problem(`${at}.figure.comparator_events`, "counts_exceed_total");
      if (figure.nnt !== undefined && figure.nnh !== undefined) problem(`${at}.figure`, "nnt_and_nnh");
      const difference = figure.option_events / figure.option_total - figure.comparator_events / figure.comparator_total;
      for (const field of ["nnt", "nnh"] as const) {
        const given = figure[field];
        if (given === undefined) continue;
        if (difference === 0) problem(`${at}.figure.${field}`, "no_difference_no_nnt");
        else if (given !== Math.ceil(1 / Math.abs(difference) - 1e-9)) problem(`${at}.figure.${field}`, `${field}_mismatch`);
      }
    }
  });

  // People's reports: every thread one AskRigor's reader read here; the communities are the receipts' own.
  const forumReads = context.receipts.filter(({ kind }) => kind === "forum_thread_read");
  const communities = new Set<string>();
  const threadsRead = new Set<string>();
  input.community?.threads.forEach((thread, index) => {
    if (holdsYouTubeReference(thread) || /youtu\.?be/iu.test(thread)) {
      problem(`community.threads[${index}]`, "youtube_reference");
      return;
    }
    const digest = forumThreadDigest(thread);
    const read = forumReads.find(({ claims }) => typeof claims.u === "string" &&
      (claims.u === digest || claims.ur === digest) &&
      // On the connector the final check has already distinguished generic articles from discussions. A direct
      // caller without that classification can rely only on the reader that specifically signs Reddit threads.
      (context.discussionThreadsRead === undefined ? claims.v === "reddit" : context.discussionThreadsRead.has(claims.u)));
    if (read === undefined || typeof read.claims.u !== "string") {
      problem(`community.threads[${index}]`, "community_thread_not_read");
      return;
    }
    threadsRead.add(read.claims.u);
    // Named as the Atlas names a thread read here: r/<subreddit> from the reader's signed subreddit, a forum's
    // registrable host, or "another website"; nothing for a post on a person's profile.
    const named = publishedThreadOf(thread, typeof read.claims.c === "string" ? read.claims.c : undefined)?.community;
    if (named !== undefined) communities.add(named);
  });
  // Once this research read YouTube comments, or its check held card findings apart as drawn from them, each conclusion
  // says whether it draws on them, and one that does refuses the dossier (Codex's second pass: bound to the dossier's
  // own conclusions, never every dossier of such a check). After a hold, each also says which card finding it is, or
  // none, and one that is a held finding is refused (Codex's final check: declared and bound, never matched by words).
  const heldPlaces = context.heldCardPlaces ?? new Set<number>();
  const declarationsDue = context.commentsRead || heldPlaces.size > 0;
  const sources = context.youtubeSources ?? new Set<YouTubeSource>(context.commentsRead ? ["comments"] : []);
  problems.push(...youtubeDeclarations(input.findings, sources, heldPlaces));
  // Discard before the text screens, reader, digest, owner copy and storage.
  input = { ...input, findings: input.findings.map(({ youtube_use: _use, ...finding }) => finding) };

  // Conclusions: what each rests on exists and was read; a positive or negative finding rests on a paper read here or on
  // people's reports, a search alone backing only what is not known; its form is listed and is its studies' form.
  input.findings.forEach((finding, index) => {
    const at = `findings[${index}]`;
    if (finding.form !== undefined && forms.size > 0 && !forms.has(finding.form.toLowerCase())) {
      problem(`${at}.form`, "form_not_listed");
    }
    let backing = false;
    finding.rests_on.forEach((reference, place) => {
      const path = `${at}.rests_on[${place}]`;
      if (reference === "community") {
        if (input.community === undefined) problem(path, "unknown_reference");
        else backing = true;
        return;
      }
      const kind = ids.get(reference);
      if (kind === undefined || kind === "finding") {
        problem(path, "unknown_reference");
        return;
      }
      if (kind === "dataset") { backing = true; return; }
      if (kind === "search") {
        if (finding.kind === "not_known" && searches.has(reference)) backing = true;
        return;
      }
      const studyId = kind === "study" ? reference : input.results.find(({ id }) => id === reference)?.study;
      if (studyId === undefined) return;
      if (!backed(studyId)) {
        // A result's own study is checked with the result.
        if (kind === "study") problem(path, "finding_rests_on_unread_study");
      } else backing = true;
      const form = studyForm(studyId);
      if (finding.form !== undefined && form !== undefined && form !== finding.form.toLowerCase()) {
        problem(path, "form_mismatch");
      }
    });
    if (!backing) problem(at, "finding_without_backing");
    if (declarationsDue && finding.draws_on_youtube_comments === undefined) {
      problem(`${at}.draws_on_youtube_comments`, "youtube_origin_undeclared");
    }
    const place = finding.card_finding;
    // Preserve the existing YouTube hold checks. Ordinary card-place faults are informational,
    // not a reason to lose an otherwise valid dossier.
    if (heldPlaces.size > 0) {
      if (place === undefined) problem(`${at}.card_finding`, "card_finding_undeclared");
      else if (place !== "none" && context.cardFindings !== undefined && place > context.cardFindings) {
        problem(`${at}.card_finding`, "unknown_reference");
      }
    }
  });

  // What was covered: entries, none found with the search that looked, or not researched with why.
  for (const area of DOSSIER_COVERAGE_AREAS) {
    const entry = input.coverage[area];
    const at = `coverage.${area}`;
    if (entry.status === "none_found" && (entry.search === undefined || ids.get(entry.search) !== "search")) {
      problem(`${at}.search`, "coverage_search_missing");
    }
    if (entry.status === "not_researched" && entry.reason === undefined) problem(`${at}.reason`, "coverage_reason_missing");
    if (area === "people_reports" && entry.status === "entries" && input.community === undefined) {
      problem(at, "coverage_community_missing");
    }
  }
  input.value.adds.forEach((id, index) => {
    if (ids.get(id) !== "finding") problem(`value.adds[${index}]`, "unknown_reference");
  });

  // Inspect original fields, including identifiers and links, before normalizing operands or
  // splitting slugs. Keep a more specific diagnostic even when the YouTube exclusion also applies.
  const youtubePaths = new Set(dossierTexts(input, "", false, true, true)
    .filter(([, text]) => dossierHasYouTubeReference(text)).map(([path]) => path));
  // Every supplied text, the topic key and the ids included, through the dossier's privacy screen; identifiers are
  // papers the receipts named, and thread links are checked against their reads and never stored.
  for (const [path, value] of dossierScreenTexts(input)) {
    // Confine record-number exemptions to exact signed operands in the right database and only a paper a receipt
    // confirms. The original stays intact for the privacy reader, storage, and replay.
    const { screened, unconfirmed } = screenSearchIdentifiers(screenReportScript(path, value, bundle), signedQueryDatabases.get(path), (id) => {
      const key = identifierKey({ scheme: "pmid", value: id });
      if (!paperOf.has(key) && !found.has(key)) return false;
      verifiedSearchPmids.add(id);
      return true;
    });
    const review = reviewedDescriptions.has(path);
    const rule = dossierPrivacyRule(screened, review) ?? (unconfirmed ? "direct_identifier" : undefined);
    if (rule !== undefined) problem(path, rule);
    else if (review && dossierPrivacyRule(screened) === "personal_relation") {
      privacyReferrals.push({ path, rule: "personal_relation" });
    }
  }
  for (const path of youtubePaths) {
    if (!problems.some((problem) => problem.path === path)) problem(path, "youtube_reference");
  }
  // Decide from all problems, before the response is shortened. Only the YouTube exclusion applies
  // to the whole research run. A fresh submission must still pass every check.
  const finalCauses = youtubeMarks(problems);
  // A more specific field diagnostic can hide a second cause from the correction note.
  // Use the same complete set for finality and the private refusal stamp.
  for (const path of youtubePaths) {
    if (!finalCauses.some(cause => cause.path === path && cause.rule === "youtube_reference")) {
      finalCauses.push({ path, rule: "youtube_reference" });
    }
  }
  const final = finalCauses.length > 0;
  const refusalMarks = [...problems.filter(({ rule }) => rule !== "youtube_reference" &&
    Object.hasOwn(DOSSIER_PRIVACY_PROBLEMS, rule)), ...finalCauses];
  return problems.length > 0 ? { problems, final, refusalMarks }
    : { problems, final, refusalMarks, checked: { input, privacyReferrals, verifiedSearchPmids: [...verifiedSearchPmids],
      studies, searches, communities: [...communities].sort(), threadsRead: threadsRead.size } };
}

// Every string a dossier holds is screened but its fixed values; a key or an id is read as words.
const NOT_TEXT_KEYS: ReadonlySet<string> = new Set([
  "identifiers", "threads", "scope", "saves_work", "database", "kind", "decision", "direction", "certainty",
  "provenance", "operation", "status", "importance", "start", "end", "confidence", "run",
]);
const SLUG_KEYS: ReadonlySet<string> = new Set(["id", "study", "rests_on", "adds", "search", "key", "related",
  "population_key"]);

function dossierTexts(value: unknown, path = "", slug = false, idsToo = true, raw = false): Array<[string, string]> {
  if (typeof value === "string") return [[path, !raw && slug ? value.replace(/[-_.]+/gu, " ") : value]];
  if (Array.isArray(value)) return value.flatMap((item, index) => dossierTexts(item, `${path}[${index}]`, slug, idsToo, raw));
  if (value === null || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, item]) => {
    const child = path === "" ? key : `${path}.${key}`;
    if (!raw && /^dataset_reports\[\d+\]\.evidence$/u.test(child) && atlasMortalityDatasetSchema.safeParse(item).success) return [];
    if (!raw && idsToo && /^research_report\.source_refs\[\d+\]\.value$/u.test(child) && reportSourceSchema.safeParse(value).success && typeof item === "string")
      return [[child, item.replace(/[0-9]+/gu, " ").replace(/[-_/()]+/gu, " ")] as [string,string]];
    return (!raw && NOT_TEXT_KEYS.has(key)) || (!idsToo && SLUG_KEYS.has(key) && key !== "key") ? []
      : dossierTexts(item, child, SLUG_KEYS.has(key), idsToo, raw);
  });
}

export function dossierScreenTexts(input: ResearchDossierInput): Array<[string, string]> {
  return dossierTexts(input);
}

/** The dossier's text fields as the privacy reading reads them: the screen's, its ids and references left out. */
export function dossierReadingTexts(input: ResearchDossierInput): DossierText[] {
  return dossierTexts(input, "", false, false).map(([path, text]) => ({ path, text }));
}

/**
 * A public copy's text fields as a privacy reading made later reads them (Codex's re-review of stage 2): what its
 * pages show in words, without its ids, references, fixed codes or the server's own stamp.
 */
export function publicDossierReadingTexts(payload: Record<string, unknown>): DossierText[] {
  const { schema: _schema, checked: _checked, ...shown } = payload;
  return dossierTexts(shown, "", false, false)
    .filter(([path]) => !/(?:^|\.)(?:read|judged_by|scheme)$/u.test(path))
    .map(([path, text]) => ({ path, text }));
}

/** Repeat the fixed screen on the exact copy after digest verification. Only the server's
 * saved referrals and receipt-verified search operands retain their original exceptions. */
export function passesOwnReaderScreen(dossier: PublicDossier, stamp: Record<string, unknown>): boolean {
  const { schema: _schema, checked: _checked, ...shown } = dossier;
  const pmids = new Set(Array.isArray(stamp.verified_search_pmids) ? stamp.verified_search_pmids : []);
  const referrals = new Set(Array.isArray(stamp.privacy_reading_referrals)
    ? stamp.privacy_reading_referrals.filter(mark => mark?.rule === "personal_relation").map(mark => mark.path) : []);
  const queries = new Map(dossier.searches.map((search, index) => [`searches[${index}].query`, search.database]));
  if (dossierTexts(shown, "", false, true, true).some(([, text]) => dossierHasYouTubeReference(text))) return false;
  for (const study of dossier.studies) {
    for (const id of study.identifiers) {
      if (dossierPrivacyRule(id.value.replace(/[0-9]+/gu, " ").replace(/[-_/()]+/gu, " "))) return false;
    }
  }
  return dossierTexts(shown).every(([path, value]) => {
    const { screened, unconfirmed } = screenSearchIdentifiers(screenReportScript(path, value, dossierReportBundle(shown)), queries.get(path), id => pmids.has(id));
    return !unconfirmed && dossierPrivacyRule(screened, referrals.has(path)) === undefined;
  });
}

/** The dossier as stored: the checked input, what the server read of each study and search, and its stamp. */
export function storedResearchDossier(checked: CheckedDossier, stamp: Record<string, unknown>): Record<string, unknown> {
  const { input } = checked;
  return {
    schema: RESEARCH_DOSSIER_SCHEMA,
    ...(stamp.publication_epoch === undefined ? {} : { scope: input.scope }),
    question: input.question,
    topic: input.topic,
    forms: input.forms,
    searches: input.searches.map((search) => ({
      ...search,
      records_found: checked.searches.get(search.id)?.recordsFound ?? null,
    })),
    studies: input.studies.map((study) => {
      const read = checked.studies.get(study.id)!;
      const { identifiers: _given, ...rest } = study;
      return { ...rest, identifiers: read.identifiers, read: read.read };
    }),
    results: input.results,
    // A conclusion's YouTube-comments and card declarations decided only whether the dossier could be saved, so, as the
    // card's (card.ts, StoredFinding), they are not stored.
    findings: input.findings.map(({ draws_on_youtube_comments: _declared, card_finding: _place, ...finding }) => finding),
    coverage: input.coverage,
    // People's reports as counts, from the threads read here, by the communities their reads' receipts name: never a
    // thread's link, title or words.
    ...(input.community === undefined ? {} : {
      community: {
        communities: checked.communities,
        threads_read: checked.threadsRead,
        people: input.community.people,
        report_quality: input.community.report_quality,
      },
    }),
    open_trails: input.open_trails,
    ...(dossierReportBundle(input) ?? {}),
    // Stage 2: the AI's declaration on named living people decides only whether a public copy waits for the owner.
    ...(input.names_living_people === undefined ? {} : { names_living_people: input.names_living_people }),
    value: { ...input.value, judged_by: "researching_ai" },
    stamp,
  };
}

export function researchDossierDigest(value: unknown): string {
  return createHash("sha256").update(stableJson(value), "utf8").digest("hex");
}

/** One dossier per account, research target and question: an HMAC under the receipt secret, as the card's thread. */
export function researchDossierKey(secret: string, accountKey: string, targetDigest: string, question: string): string {
  return createHmac("sha256", secret)
    .update("askrigor:research-dossier:v1\0", "utf8")
    .update(accountKey, "utf8")
    .update("\0", "utf8")
    .update(targetDigest, "utf8")
    .update("\0", "utf8")
    .update(findingsQuestionKey(question), "utf8")
    .digest("hex");
}

/** A retry of the same save: the same dossier, for the same checked answer, of the same research. */
export function researchDossierRequestKey(dossierKey: string, answerDigest: string, inputSha256: string): string {
  return createHash("sha256")
    .update(`askrigor:research-dossier-request:v1\0${dossierKey}\0${answerDigest}\0${inputSha256}`, "utf8")
    .digest("hex");
}

/** The dossier a call sent, from later_inputs or the top level, read from the raw call as findings_save is. */
export function researchDossierFromCall(raw: unknown): { given: false } | { given: true; value: unknown } {
  const object = (value: unknown): value is Record<string, unknown> =>
    value !== null && typeof value === "object" && !Array.isArray(value);
  if (!object(raw)) return { given: false };
  const later = raw.later_inputs;
  if (object(later) && Object.hasOwn(later, "research_dossier") && later.research_dossier !== undefined) {
    return { given: true, value: later.research_dossier };
  }
  return Object.hasOwn(raw, "research_dossier") && raw.research_dossier !== undefined
    ? { given: true, value: raw.research_dossier } : { given: false };
}

export interface ResearchDossierAccount {
  mode: "FREE_CONTRIBUTOR" | "PAID_PRIVATE";
  accountKey: string;
  findingsSave: boolean;
  noticeVersion: string | null;
}

/**
 * Whether a research dossier can be asked for and saved for this account and call (Codex's red team of the instruction
 * proposal, item 3: one rule for every ask): the dossiers' store is on, and the account is a free contributor whose yes
 * covers notice v6, with card saving on, in a call not marked findings_save off. A short look-up is the caller's to add.
 */
export function researchDossierAllowed(
  enabled: boolean,
  account: Pick<ResearchDossierAccount, "mode" | "findingsSave" | "noticeVersion"> | undefined,
  callSavingOff = false,
): boolean {
  return enabled && account !== undefined && account.mode === "FREE_CONTRIBUTOR" &&
    researchUseNoticeCovered(account.noticeVersion) && account.findingsSave && !callSavingOff;
}

export interface ResearchDossierSaveRequest {
  /** Only the account's server-side prospective publication grant can supply these values. */
  automatic?: AutomaticDossierMode;
  publicationEpoch?: string;
  publicationSince?: string;
  /** The authenticated card saved alongside this version. */
  cardSha256?: string;
  /** Only a pending paired save. An omitted card and a failed write are different outcomes. */
  resolveCard?: () => Promise<{ cardId: string; cardSha256: string; cardSafetyFindings?: readonly number[] } | undefined>;
  /** Server-produced prepared-card metadata, never caller input. */
  pendingCardBinding?: () => PendingPairedCard | undefined;
  /** Positions in the saved card, after held material is removed. Missing and checked-empty are different. */
  cardSafetyFindings?: readonly number[];
  /** Keep the public declarations for a later explicit decision. This alone cannot publish. */
  prepareOwnerCopy?: boolean;
  dossier: { given: false } | { given: true; value: unknown };
  account: ResearchDossierAccount | undefined;
  /** later_inputs.findings_save "off": a test run's call. */
  callSavingOff: boolean;
  /** The passing check's finalization receipt; undefined when the check did not pass. */
  finalizationReceipt: string | undefined;
  /** finalize_research's short look-up exemption (research-finalization-gate.ts). */
  shortLookup: boolean;
  /** How many sources this check validated. */
  validatedSources: number;
  receipts: readonly string[];
  /** The call's atlas_reuse declarations: a study held by a checked Atlas finding used here reads "from_atlas". */
  atlasReuse: readonly AtlasReuse[];
  /** The findings card saved in the same call, as ARF-####. */
  cardId: string | undefined;
  /** Whether this research read YouTube comments, as the final check decided it (its onCommentsRead). */
  commentsRead: boolean;
  /** The final check replaces this set on every pass. Direct callers can use the reverified receipts. */
  youtubeSources?: ReadonlySet<YouTubeSource>;
  /** How many findings the call's card has, when one came: the finalization receipt's held places refer to them. */
  cardFindings?: number;
  /** Same final check's verified canonical discussion thread digests (generic page reads alone do not count). */
  discussionThreadsRead?: ReadonlySet<string>;
  /**
   * AskRigor#477 stage 1, off by default: the meaning-based privacy reading (ASKRIGOR_DOSSIER_PRIVACY_READING=on),
   * made after the dossier's own checks pass and before anything is written; only a pass lets it be saved.
   */
  privacyReading?: DossierPrivacyReader;
  secret: string | undefined;
  versions: { askrigor: string; build: string; hrp?: string; universal?: string };
  /** The connector surface the call came through (/mcp, /mcp/claude, /mcp/gemini): where the research ran (332a). */
  surface?: string;
  /**
   * AskRigor#477 stage 2, behind ASKRIGOR_PUBLIC_DOSSIERS=enabled (off by default): a saved dossier's public copy,
   * shown or held for AskRigor's check, for an account whose notice covers public dossiers (dossier-publication.ts).
   */
  publication?: { publisher: ResearchDossierPublisher; noticeCovering?: readonly string[];
    /** AskRigor's paid conflict reading, on the planner's path while it is on (dossier-conflict-reading.ts). */
    conflictReader?: DossierConflictReader };
  now?: () => Date;
  newVersionId?: () => string;
}

export interface ResearchDossierSaveOutcome {
  /** Undefined when no dossier came and there is only a note: a check not ready yet, reminded of one. */
  disposition?: ResearchDossierDisposition;
  /** What the AI is told about it, among the result's notes. */
  note?: string;
}

/**
 * The instruction for the AI (Codex's red team of the instruction proposal, 16 Nov 2026, item 1), given with a research
 * plan that goes on, for an account a dossier can be saved for: when to send one, and what keeps it truthful.
 */
export const RESEARCH_DOSSIER_REQUEST = "For the AI: before the first final check, judge whether the completed research " +
  "would save a later reader substantial searching, checking or comparison beyond a good ordinary one-turn answer. If " +
  "yes, include its research dossier in later_inputs.research_dossier with that call, whether or not a findings card " +
  "qualifies; AskRigor saves it only if the check passes. Carry it forward with later checks already needed until one " +
  "passes. Include only work actually done. Do not add research or filler to fill the dossier, invent value, or lower " +
  "the comparison standard. It is saved privately for AskRigor's owner to review, never published by this save. Do not " +
  "ask the person for permission to save it. If this research is personal to the conversation, send no dossier. This " +
  "does not change any separate question AskRigor asks the person or delay urgent help.";

export function hasFinalYoutubeRefusal(problems: readonly DossierProblem[]): boolean {
  return problems.some(({ rule }) => rule === "youtube_reference" || rule === "youtube_comment_material" ||
    rule === "held_card_finding");
}

export const YOUTUBE_REFUSAL = "A YouTube refusal is final for this research. Leave the dossier unsaved.";
const PRIVACY_RECHECK = "Never disguise or resubmit personal details. For a verified false positive, check the " +
  "flagged field against the public source. After correcting the public description or fixing the screen, you may " +
  "submit the dossier for the same research with a fresh final check. All checks apply again. Never retry " +
  "automatically or keep submitting an unchanged refusal.";

const COMMON_DOSSIER_GUARDS = "Include all approved parts supplied by the AI; let AskRigor add its stamp. " +
  "Preserve material benefits, harms, measured null results, conflicts and limits; describe missing work honestly. " +
  "Compare the decision-changing findings with the checked answer and any card before sending: keep the primary " +
  "result as well as distinct secondary results, including uncertain adverse or unintended effects, at the " +
  "certainty and reading depth actually supported. The limited card is not the whole dossier. " +
  "Include no person's details, even reworded in the third person. Describe the ordinary-answer baseline afresh; never " +
  "copy the registered plain answer or the person's answer. Include nothing drawn from YouTube comments, and no video " +
  "IDs or links. Declare YouTube material however obtained, including through other tools. If this research saw " +
  "YouTube material, give youtube_use for every conclusion. Count a search snippet used as evidence as search, " +
  "a title or description as details, a video claim as claim and comments as comments. If a result only led to " +
  'an independently checked paper and the conclusion uses only that paper, give "none". Any use refuses the dossier. ' +
  `Declare origin truthfully. ${YOUTUBE_REFUSAL} `;

/** What follows the shape wherever the shape is given (the same red team, item 1). */
export const RESEARCH_DOSSIER_GUARDS = COMMON_DOSSIER_GUARDS + PRIVACY_RECHECK;

/** The reminder at a check that is not ready, and after a passing one without a dossier (the same red team, item 2). */
export const RESEARCH_DOSSIER_REMINDER = researchDossierReminder(false);

/** The reminder with the shape the setting gives (researchDossierShape). */
export function researchDossierReminder(publicDossiers: boolean): string {
  return "At the next final check already needed for this research, include later_inputs.research_dossier only if " +
    "the completed research saves a later reader substantial work beyond a good ordinary one-turn answer and saving " +
    "remains allowed. A card need not qualify. A missing or rejected dossier does not change the check's result. " +
    "Except for a verified false positive, do not make another check solely to add or repair it. " +
    `${researchDossierShape(publicDossiers)} ` +
    RESEARCH_DOSSIER_GUARDS;
}


export type AutomaticDossierMode = "owner" | "contributor";

/** Only send this request for a prospective grant. It supersedes the legacy private-save instructions. */
export function automaticDossierRequest(mode: AutomaticDossierMode): string {
  return "For the AI, collect a deidentified dossier as you research. Keep the original signed receipts. " +
    "Use later_inputs.research_dossier with finalize_research, without waiting for a request to save. " +
    "Keep the research private if asked. Exclude personal material, blind evaluations and one-fact lookups. " +
    (mode === "owner"
      ? "Include every useful shareable investigation, even routine results or credible null findings. " +
        "Report some or substantial work saved honestly. "
      : "Include a dossier when the synthesis saves substantial searching, verification or comparison work. " +
        "Individual facts can all be familiar. A standalone card can qualify separately. ") +
    "Compare with a strong ordinary single answer. Write that baseline afresh in value.quick_answer, give a short " +
    "reason in value.reason and link it through value.adds to supported finding IDs. Judge confidence honestly. " +
    "Only high confidence can qualify automatically. Neither length, elapsed time nor paper count decides. " +
    "Include a standalone public research_report with the complete methods, checks, interpretation, limitations and reproduction materials, not merely a list of findings. " +
    "Keep each search and exclusion, actual reading depth, results, uncertainty, harms, null findings, disagreements, " +
    "mainstream alternatives and unanswered questions. Separate each full sample from the people measured for each " +
    "outcome. Count people separately from posts. Selected reports cannot give incidence. Preserve forms, populations " +
    "and related topics. Exclude personal or private references, uploads, copied text and restricted comments. " +
    "The server checks and publishes eligible work without a supervisor label. A hold does not delay the answer.";
}

const AUTOMATIC_REPAIR = "Preserve the same target, approved answer and signed receipts. Correct only the missing " +
  "or rejected fields, then resubmit the complete dossier in later_inputs.research_dossier with finalize_research " +
  "for this run. Keep the answer usable. Do not repeat the investigation or claim publication while it is pending.";
const AUTOMATIC_PRIVACY_REPAIR = "Do not retry personal material or repeat an unchanged refusal. For a verified " +
  "false positive, check the field against the public source and correct the description or recheck after the " +
  "screen is fixed. All privacy and evidence checks still apply. " + AUTOMATIC_REPAIR;
export const AUTOMATIC_DOSSIER_GUARDS = COMMON_DOSSIER_GUARDS +
  "AskRigor retries recoverable publication failures for saved research. If a privacy check rejects a field, " +
  "never disguise a personal detail or repeat an unchanged refusal. For a verified false positive, check the " +
  "public source, repair the field or wait for the screen fix, then resubmit with the original target and receipts.";

function automaticPublicationNote(publication: DossierPublication): string | undefined {
  if (publication.status === "not_published" && publication.reason === "sizes_missing") {
    return "The dossier was saved privately. Publication needs the numbers actually measured for each comparison. " +
      problemsByRule(publication.problems ?? []) + " " + AUTOMATIC_REPAIR;
  }
  if (publication.status === "held" && publication.hold_reasons?.includes("privacy_reading_pending")) {
    return "The dossier was saved privately. Publication is waiting for a privacy check. " +
      "Let AskRigor finish that check. If it flags a public fact incorrectly, follow these instructions. " +
      AUTOMATIC_PRIVACY_REPAIR;
  }
  return dossierPublicationNote(publication);
}

type Verified = Extract<ReturnType<typeof verifyResearchReceipt>, { ok: true }>;
const EPOCH = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
const SHA256 = /^[0-9a-f]{64}$/u;

/** Same pre-research registration order as registeredPlainAnswer. A grant cannot cover an older run on replay. */
function prospectiveRegistration(request: ResearchDossierSaveRequest, final: Verified, receipts: Verified[]): string | undefined {
  if (!request.account || !request.secret || !EPOCH.test(request.publicationEpoch ?? "") ||
    typeof final.claims.target !== "string" || !final.claims.target ||
    (final.claims.status !== "ready" && final.claims.status !== "ready_with_limits")) return undefined;
  const since = Date.parse(request.publicationSince ?? "");
  if (!Number.isFinite(since)) return undefined;
  const binding = plainAnswerAccountBinding(request.secret, request.account.accountKey);
  let firstRead = Math.min(...receipts.filter(({ kind }) =>
    kind !== "plain_answer" && kind !== "finalization" && kind !== "protocol_core").map(receiptIssueOrder));
  // External public aggregate calculations may have no literature receipt. Bind to the exact
  // final-checked dataset report, and require registration before finalization. The caller's
  // calculation time itself is not independently attested; never claim that it is.
  if (!Number.isFinite(firstRead) && request.dossier.given) {
    const report = dossierReportBundle(request.dossier.value);
    if (report?.dataset_reports?.length && final.claims.dossier_report === reportDigest(report)) firstRead = receiptIssueOrder(final);
  }
  if (!Number.isFinite(firstRead) || firstRead >= Date.parse(final.issued_at) + 1000) return undefined;
  const before = receipts.filter(({ kind, claims }) => kind === "plain_answer" &&
    claims.acct === binding && claims.target === final.claims.target && list(claims.claims).length > 0)
    .map(receiptIssueOrder).filter((issued) => issued < firstRead && issued >= since);
  return before.length === 0 ? undefined : new Date(Math.max(...before)).toISOString();
}

function automaticProblems(checked: CheckedDossier): DossierProblem[] {
  const { input } = checked;
  const problems: DossierProblem[] = [];
  if (!input.research_report) problems.push({path:"research_report",rule:"report_missing"});
  for (const field of ["quick_answer", "reason", "adds", "confidence"] as const) {
    if (!input.value[field]?.length) problems.push({ path: "value." + field, rule: "value_incomplete" });
  }
  const studies = new Map(input.studies.map((study) => [study.id, study]));
  input.studies.forEach((study, i) => {
    if (study.decision === "used" && !BACKING_READINGS.has(checked.studies.get(study.id)!.read)) {
      problems.push({ path: "studies[" + i + "].identifiers", rule: "finding_rests_on_unread_study" });
    }
  });
  input.results.forEach((result, i) => {
    const study = studies.get(result.study);
    const sizes = resultSizes(result);
    if (study?.decision === "set_aside") problems.push({ path: "results[" + i + "].study", rule: "study_set_aside" });
    if (study?.participants !== undefined && sizes &&
      (sizes.option > study.participants || (sizes.comparator ?? 0) > study.participants)) {
      problems.push({ path: "results[" + i + "].group_sizes", rule: "outcome_larger_than_study" });
    }
    if (study?.comparator && !result.comparator && sizes?.comparator === undefined) {
      problems.push({ path: "results[" + i + "].group_sizes", rule: "comparison_sizes_missing" });
    }
  });
  input.findings.forEach(({ rests_on }, i) => {
    if (rests_on.some((id) => studies.get(id)?.decision === "set_aside")) {
      problems.push({ path: "findings[" + i + "].rests_on", rule: "study_set_aside" });
    }
  });
  return [...problems, ...publicSizeProblems(publicDossierOf(storedResearchDossier(checked, {})))];
}

export interface AutomaticDossierRecheck {
  store: ResearchDossierStore;
  publisher: ResearchDossierPublisher;
  accountKey: string;
  noticeVersion: string | null;
  versionId: string;
  publicationEpoch: string;
  payloadSha256: string;
  conflictReader?: DossierConflictReader;
  now?: () => Date;
}

/**
 * The outbox carries identifiers, never a copy of research. Read the authorized private version again.
 * The store rechecks latest-version status and current consent under lock when committing publication.
 */
export async function recheckAutomaticDossier(request: AutomaticDossierRecheck): Promise<DossierPublication> {
  const blocked: DossierPublication = { status: "not_published", reason: "version_not_publishable" };
  if (!EPOCH.test(request.publicationEpoch) || !SHA256.test(request.payloadSha256)) return blocked;
  try {
    const read = await request.store.readVersion(request.accountKey, request.versionId);
    if (read?.payload?.scope !== "public" || read.payloadSha256 !== request.payloadSha256 ||
      researchDossierDigest(read.payload) !== request.payloadSha256) return blocked;
    const stamp = read.payload.stamp;
    if (!stamp || typeof stamp !== "object" || !("publication_epoch" in stamp) ||
      stamp.publication_epoch !== request.publicationEpoch || !("privacy_reading" in stamp) ||
      stamp.privacy_reading !== "pass") return blocked;
    return await publishResearchDossier({
      publisher: request.publisher, accountKey: request.accountKey, noticeVersion: request.noticeVersion,
      publicationEpoch: request.publicationEpoch, versionId: request.versionId,
      dossierNumber: read.dossierNumber, stored: read.payload, at: (request.now ?? (() => new Date()))(),
      ...(request.conflictReader === undefined ? {} : { conflictReader: request.conflictReader }),
    });
  } catch {
    return { status: "unconfirmed", reason: "store_unavailable" };
  }
}

const PROBLEMS_SHOWN = 50;

/**
 * The save, end to end: the account and the call first, then the dossier's own checks, then the store's append under
 * its account check, then the readback of exactly the version written. Undefined when there is nothing to say: no
 * dossier came, and none was due.
 */
export async function saveResearchDossier(
  store: ResearchDossierStore,
  request: ResearchDossierSaveRequest,
): Promise<ResearchDossierSaveOutcome | undefined> {
  const given = request.dossier.given;
  const quiet = (disposition: ResearchDossierDisposition) => given ? { disposition } : undefined;
  // Every ask and every save goes by the same account and call (Codex's red team, item 3): a free contributor whose yes
  // covers notice v6, with card saving on, in a call not marked findings_save off, after research that was not a short
  // look-up and validated a source.
  const account = request.account;
  const allowed = researchDossierAllowed(true, account, request.callSavingOff);
  let researched = !request.shortLookup && request.validatedSources > 0;
  // Stage 2's declarations, its guidance and its connector record only while public dossiers are on (a publisher is
  // given); otherwise stage 1 exactly as released under notice 6 (Codex's review of stage 2, finding 6).
  const automatic = request.automatic;
  const publicDossiers = automatic !== undefined || request.publication !== undefined || request.prepareOwnerCopy === true;
  const reminderText = automatic === undefined ? researchDossierReminder(publicDossiers) :
    automaticDossierRequest(automatic) + " " + researchDossierShape(true);
  if (request.finalizationReceipt === undefined) {
    // Not ready: a dossier waits for the check that passes, and the run is reminded of one, whether or not one came.
    const reminder = allowed && researched ? { note: `Research dossier: ${reminderText}` } : undefined;
    return given ? { disposition: { status: "insufficient", reason: "final_check_not_passed" }, ...reminder } : reminder;
  }
  if (request.secret === undefined) return quiet({ status: "unavailable", reason: "receipts_unavailable" });
  const now = request.now ?? (() => new Date());
  const receipt = verifyResearchReceipt(request.finalizationReceipt, { secret: request.secret, now });
  if (!receipt.ok || receipt.kind !== "finalization") {
    return quiet({ status: "insufficient", reason: "final_check_not_passed" });
  }
  const signedReport = typeof receipt.claims.dossier_report === "string" ? receipt.claims.dossier_report : undefined;
  const requiredDatasets = Array.isArray(receipt.claims.dossier_data_required) ? receipt.claims.dossier_data_required.filter((v): v is string => typeof v === "string") : [];
  researched ||= !request.shortLookup && (requiredDatasets.length > 0 || (signedReport !== undefined && request.dossier.given && !!dossierReportBundle(request.dossier.value)?.dataset_reports?.length));
  if (request.callSavingOff || receipt.claims.fs === "off") return quiet({ status: "consent_blocked", reason: "call_saving_off" });
  if (account === undefined) return quiet({ status: "private", reason: "no_research_account" });
  if (account.mode !== "FREE_CONTRIBUTOR") return quiet({ status: "consent_blocked", reason: "paid_private" });
  if (!researchUseNoticeCovered(account.noticeVersion)) return quiet({ status: "consent_blocked", reason: "notice_not_current" });
  if (!account.findingsSave) return quiet({ status: "consent_blocked", reason: "saving_off" });
  if (automatic !== undefined && !researched) {
    return quiet({ status: "insufficient", reason: request.shortLookup ? "short_lookup" : "no_validated_sources" });
  }
  if (request.dossier.given && z.object({ scope: z.literal("personal_only") }).safeParse(request.dossier.value).success) {
    return { disposition: { status: "private", reason: "personal_only" } };
  }
  const verified = request.receipts.flatMap((token) => {
    const result = verifyResearchReceipt(token, { secret: request.secret!, now });
    return result.ok ? [result] : [];
  });
  const registered = automatic === undefined ? undefined : prospectiveRegistration(request, receipt, verified);
  if (automatic !== undefined && !registered) {
    return { disposition: { status: "consent_blocked", reason: "no_prospective_registration" },
      note: "No dossier was saved. This run lacks a signed registration for this account and target that predates " +
        "the research and falls within the current publication permission. Do not re-register older work." };
  }
  if (!request.dossier.given && automatic !== undefined) {
    const problems = [{ path: "later_inputs.research_dossier", rule: "dossier_missing" }];
    const searches = verified.filter(({ kind }) => kind === "literature_search").length;
    return {
      disposition: { status: "not_sent", reason: "dossier_missing", problems, explanations: dossierProblemExplanations(problems) },
      note: "Research dossier missing. Nothing was saved or published for the dossier. This check has " +
        request.validatedSources + " validated source(s) and " + searches + " verified literature search receipt(s). " +
        reminderText + " " + AUTOMATIC_REPAIR,
    };
  }
  if (!request.dossier.given) {
    return researched
      ? {
          disposition: { status: "not_sent" },
          note: "Research dossier: No research dossier was sent, so none was saved. This does not establish whether " +
            `the research would save a later reader substantial work. ${reminderText}`,
        }
      : undefined;
  }

  // Each problem by path and rule, and each rule's explanation once, in the disposition and in the note.
  const insufficient = (problems: DossierProblem[], reason = "checks_failed", final = false,
    shapeHints: readonly string[] = []): ResearchDossierSaveOutcome => {
    // Keep one path for each declaration failure, even if other diagnostics fill the response.
    const priority = new Map<string, DossierProblem>();
    for (const problem of problems) {
      if ((problem.path.endsWith(".youtube_use") || problem.rule === "held_card_finding" ||
        problem.rule === "youtube_comment_material") && !priority.has(problem.rule)) priority.set(problem.rule, problem);
    }
    const shown = problems.length <= PROBLEMS_SHOWN ? problems :
      [...new Set([...priority.values(), ...problems])].slice(0, PROBLEMS_SHOWN);
    const declarationAdvice = final && (priority.has("youtube_material") || priority.has("held_card_finding") ||
      priority.has("youtube_comment_material"))
      ? "Dossier not saved. A conclusion uses YouTube material. Leave this dossier unsaved for this research."
      : !final && priority.has("youtube_use_required")
        ? "Dossier not saved. For each conclusion, set youtube_use to ‘none’ or list the YouTube source types used. " +
          "Correct this only at the next final check already needed."
        : undefined;
    const explanations = dossierProblemExplanations(shown);
    const shapeDetail = shapeHints.length === 0 || final ? "" : ` Field corrections: ${shapeHints.join("; ")}.`;
    if (explanations.shape !== undefined) explanations.shape += shapeDetail;
    const receiptRepair = shown.some(({ rule }) => DOSSIER_RECEIPT_REPAIR_RULES.has(rule)) ? ` ${DOSSIER_RECEIPT_REPAIR}` : "";
    return {
      disposition: { status: "insufficient", reason: automatic && final ? "youtube_refusal" : reason, problems: shown, explanations },
      note: reason === "value_not_substantial"
        ? "Research dossier not saved: its value statement does not say it saves a reader substantial work."
        : `${declarationAdvice ?? "Research dossier not saved, nothing of it was stored."} ${problemsByRule(shown)}${shapeDetail}` +
          (final ? ` ${YOUTUBE_REFUSAL}`
            : automatic !== undefined ? " " + (problems.some(({ rule }) => Object.hasOwn(DOSSIER_PRIVACY_PROBLEMS, rule))
              ? AUTOMATIC_PRIVACY_REPAIR : AUTOMATIC_REPAIR)
            : problems.some(({ rule }) => Object.hasOwn(DOSSIER_PRIVACY_PROBLEMS, rule)) ? ` ${PRIVACY_RECHECK}`
            : declarationAdvice ? receiptRepair
            : receiptRepair + " Correct them and send it again only with a final check already needed for this research; do not make " +
              "another check solely to repair it."),
    };
  };
  const declared = z.object({ scope: z.enum(["public", "personal_only"]),
    value: publicDossiers ? valueSchema : valueSchema.omit({ confidence: true }) }).safeParse(request.dossier.value);
  if (automatic === "owner" && declared.success && declared.data.value.saves_work === "none") {
    return { disposition: { status: "insufficient", reason: "value_none" },
      note: "No dossier was saved. The assessment reported no work saved. Do not inflate its value." };
  }
  if (automatic !== "owner" && declared.success && declared.data.value.saves_work !== "substantial") {
    return insufficient([{ path: "value.saves_work", rule: "value_not_substantial" }], "value_not_substantial");
  }
  const parsed = (publicDossiers ? researchDossierInputSchema : RELEASED_RESEARCH_DOSSIER_INPUT_SCHEMA)
    .safeParse(request.dossier.value);
  const target = receipt.claims.target;
  const answer = receipt.claims.answer;
  if (typeof target !== "string" || target === "" || typeof answer !== "string" || answer === "") {
    return { disposition: { status: "insufficient", reason: "final_check_not_passed" } };
  }
  const threadKey = findingsThreadKey(request.secret, account.accountKey, target);
  let firstReceipt = Date.parse(receipt.issued_at);
  const receipts = request.receipts.flatMap((token) => {
    const verified = verifyResearchReceipt(token, { secret: request.secret!, now });
    if (verified.ok) firstReceipt = Math.min(firstReceipt, Date.parse(verified.issued_at));
    return verified.ok ? [{ kind: verified.kind, claims: verified.claims }] : [];
  });
  const atlasSources = checkedAtlasSources(receipts, target, request.atlasReuse);
  // The held places the receipt signs, 1 for the first, within the call's card (or a card's most, five, without one).
  const heldCardPlaces = new Set([...heldFindingsFromReceipt(receipt.claims.held, request.cardFindings ?? 5)]
    .map((index) => index + 1));
  // Look up enrollment even with the switch off. A missing policy reply never authorizes a paid call.
  const accountKey = account.accountKey;
  const policy = async () => store.readerCommand ?
    (await store.readerCommand("policy", { account: accountKey })).status : "ordinary";
  const readerUnavailable = (reason: string): ResearchDossierSaveOutcome => ({
    disposition: { status: "unavailable", reason: "own_reader_" + reason },
    note: readerProblem(reason),
  });
  let enrolled: boolean;
  try {
    const route = await policy();
    if (route !== "ordinary" && route !== "reader_enrolled") return readerUnavailable("route_unavailable");
    enrolled = route === "reader_enrolled";
  } catch { return readerUnavailable("route_unavailable"); }
  if (enrolled && !readerTrial(accountKey)) return readerUnavailable("reader_switched_off");
  if (enrolled && automatic !== undefined) return readerUnavailable("route_unavailable");
  const { privacyReading } = request;
  const youtubeSources = request.youtubeSources ?? dossierYouTubeSources(receipts, target, request.commentsRead);
  // A malformed sibling must not change a final refusal into advice to try again.
  const invalidShape = (error: z.ZodError, raw: unknown) => {
    const findings = raw && typeof raw === "object" && "findings" in raw ? raw.findings : undefined;
    const problems = youtubeDeclarations(Array.isArray(findings) ? findings.slice(0, L.findings) : [],
      youtubeSources, heldCardPlaces);
    const refusalMarks = youtubeMarks(problems);
    const shapeHints: string[] = [];
    for (const issue of error.issues) {
      if (issue.path[0] === "findings" && issue.path[2] === "youtube_use" &&
          typeof issue.path[1] === "number" && issue.path[1] < L.findings) continue;
      problems.push({ path: dossierShapePath(issue), rule: "shape" });
      if (shapeHints.length < 12) shapeHints.push(dossierShapeHint(issue));
    }
    return { problems, checked: undefined, final: refusalMarks.length > 0, refusalMarks, shapeHints };
  };
  const check = (data: ResearchDossierInput) => checkResearchDossier(data, {
      receipts, atlasSources, commentsRead: request.commentsRead, heldCardPlaces, youtubeSources,
      ...(signedReport === undefined ? {} : {reportDigest: signedReport}), requiredDatasetDigests: requiredDatasets,
      ...(request.discussionThreadsRead === undefined ? {} : { discussionThreadsRead: request.discussionThreadsRead }),
      ...(enrolled ? { privacyReading: async () => ({ status: "unavailable" as const, reason: "off" as const }) }
        : privacyReading === undefined ? {} : { privacyReading }),
      ...(request.cardFindings === undefined ? {} : { cardFindings: request.cardFindings }),
    });
  let assessment = !parsed.success ? invalidShape(parsed.error, request.dossier.value)
    : { ...check(parsed.data), shapeHints: [] as string[] };
  if (automatic && !enrolled && privacyReading && parsed.success && !assessment.checked && !assessment.final) {
    const corrected = correctVerifiedDossierLinks(parsed.data, receipts, assessment.problems);
    if (corrected) assessment = { ...check(corrected), shapeHints: [] };
  }
  const { problems, checked, final, refusalMarks, shapeHints } = assessment;
  // The thread already binds the account and target. Keep the same thread-wide key
  // across fresh plain-answer registrations, omitted receipts and corrected answers.
  const runKey = createHmac("sha256", request.secret)
    .update(stableJson(["dossier-recheck-v1", threadKey, null])).digest("hex");
  const history = (marks: DossierProblem[]) =>
    store.privacyHistory({ accountKey: account.accountKey, threadKey, runKey, at: now(), marks });
  const accountRefused = (error: unknown) =>
    error instanceof Error && error.message === "RESEARCH_DOSSIER_ACCOUNT_REFUSED";
  const recordRefusal = async (marks: DossierProblem[], result: ResearchDossierSaveOutcome): Promise<ResearchDossierSaveOutcome> => {
    if (marks.length === 0) return result;
    try {
      await history(marks);
    } catch (error) {
      if (accountRefused(error)) {
        return { disposition: { status: "consent_blocked", reason: "account_not_eligible" },
          ...(final ? { note: YOUTUBE_REFUSAL } : {}) };
      }
      // Keep the refusal (especially a final YouTube exclusion) even if diagnostics cannot be written.
      return { ...result, note: result.note + " The private refusal mark could not be confirmed." };
    }
    return result;
  };
  if (checked === undefined) {
    return recordRefusal(refusalMarks, insufficient(problems, "checks_failed", final, shapeHints));
  }
  if (hasDossierReport(checked.input) && automatic === undefined &&
      !publicDossierNoticeCovered(account.noticeVersion, request.publication?.noticeCovering)) {
    return {disposition:{status:"consent_blocked",reason:"notice_not_current"},note:"Full public report fields require a current publication grant. No full report was stored."};
  }
  if (automatic !== undefined) {
    const missing = automaticProblems(checked);
    if (missing.length > 0) return insufficient(missing, "dossier_incomplete");
    if (request.resolveCard) {
      const card = await request.resolveCard();
      if (card) Object.assign(request, card);
    }
    const safety = request.cardSafetyFindings;
    if (request.cardId === undefined ? request.cardSha256 !== undefined || safety !== undefined
      : !/^ARF-0*[1-9][0-9]*$/u.test(request.cardId) || !Number.isSafeInteger(Number(request.cardId.slice(4))) ||
        !SHA256.test(request.cardSha256 ?? "") || request.cardSha256 !== receipt.claims.findings ||
        (safety !== undefined && (new Set(safety).size !== safety.length ||
          safety.some((place) => !Number.isInteger(place) || place < 1 || place > (request.cardFindings ?? 5))))) {
      return { disposition: { status: "unconfirmed", reason: "card_binding_unconfirmed" },
        note: "No dossier was saved. Its associated findings card could not be matched to this final check." };
    }
    if (privacyReading === undefined) {
      return { disposition: { status: "unavailable", reason: "privacy_reading_off" },
        note: "No dossier was saved. The required privacy reading is unavailable. Do not publish it." };
    }
  }

  // A reader's verdict covers exactly this submission. Never persist a failed attempt or reuse
  // an earlier pass on a new one, even when the store might later return a duplicate.
  if (hasDossierReport(checked.input) && !enrolled && privacyReading === undefined) return quiet({status:"unavailable",reason:"privacy_reading_off"});
  // One bounded retry of transient failures, only for prospective submissions. Never retry
  // refused content or a budget denial. The store also checks the grant under lock on append.
  const attempt = async <T>(run: () => Promise<T>): Promise<T> => {
    try { return await run(); } catch (error) {
      if (!automatic) throw error;
      await new Promise((resolve) => setTimeout(resolve, 150));
      return run();
    }
  };
  let privacyPassed = false;
  if (!enrolled && privacyReading !== undefined) {
    const assess = async (): Promise<DossierPrivacyReading> => {
      try {
        const value = await privacyReading(dossierReadingTexts(checked.input));
        return value.status === "pass" || value.status === "refuse" || value.status === "unavailable"
          ? value : { status: "unavailable", reason: "unreadable" };
      } catch {
        return { status: "unavailable", reason: "error" };
      }
    };
    let reading = await assess();
    if (automatic && reading.status === "unavailable" && (reading.reason === "timeout" || reading.reason === "error")) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      if (store.publicationConsent) {
        const fresh = await attempt(() => store.publicationConsent!(account.accountKey)).catch(() => undefined);
        if (!fresh || fresh.epoch !== request.publicationEpoch || fresh.route !== automatic) {
          return { disposition: fresh ? { status: "consent_blocked", reason: "account_not_eligible" }
            : { status: "unavailable", reason: "store_unavailable" } };
        }
      }
      reading = await assess();
    }
    if (reading.status === "refuse") {
      const path = dossierReadingTexts(checked.input).find((field) => field.path === reading.path)?.path;
      const reason = DOSSIER_PRIVACY_REFUSALS.includes(reading.reason) ? reading.reason : "other_personal_detail";
      const refused = [{ path: path ?? "research_dossier", rule: `privacy_reading_${reason}` }];
      return recordRefusal(refused, {
        disposition: { status: "insufficient", reason: "privacy_reading", problems: refused,
          explanations: dossierProblemExplanations(refused) },
        note: `Research dossier not saved, nothing of it was stored: AskRigor's privacy reading found ${
          reason.replaceAll("_", " ")}${path === undefined ? "" : ` in ${path}`}. ${automatic === undefined ? PRIVACY_RECHECK : AUTOMATIC_PRIVACY_REPAIR}`,
      });
    }
    if (reading.status === "unavailable") {
      return {
        disposition: { status: "unavailable", reason: `privacy_reading_${reading.reason}` },
        note: "Research dossier not saved, nothing of it was stored: AskRigor reads every dossier for personal details " +
          `before it is stored, and that reading could not be made (${reading.reason.replaceAll("_", " ")}). ` +
          (automatic === undefined ? "Do not make another check solely for it." :
            "Retry once the reader is available. " + AUTOMATIC_REPAIR),
      };
    }
    privacyPassed = reading.status === "pass";
  }

  const cardNumber = request.cardId === undefined ? null : Number(/^ARF-0*([1-9][0-9]*)$/u.exec(request.cardId)?.[1]);
  let prior: DossierProblem[];
  try {
    prior = await history([]);
  } catch (error) {
    if (accountRefused(error)) {
      return { disposition: { status: "consent_blocked", reason: "account_not_eligible" } };
    }
    return { disposition: { status: "unavailable", reason: "store_unavailable" } };
  }
  const savedAt = now();
  // Bind the exact prepared (possibly redacted) card to the signed final check, not just to a self-reported hash.
  const prepared = automatic && cardNumber === null && request.resolveCard ? request.pendingCardBinding?.() : undefined;
  const pending = prepared && prepared.cardSha256 === receipt.claims.findings && SHA256.test(prepared.cardSha256) &&
    SHA256.test(prepared.recordSha256) && prepared.receiptSha256 === createHash("sha256").update(request.finalizationReceipt!).digest("hex") &&
    prepared.thread === findingsThreadKey(request.secret, account.accountKey, target) &&
    (prepared.safety === undefined || (new Set(prepared.safety).size === prepared.safety.length &&
      prepared.safety.every((place) => Number.isInteger(place) && place > 0 && place <= (request.cardFindings ?? 5))))
      ? prepared : undefined;
  const payload = storedResearchDossier(checked, {
    ...(enrolled && checked.verifiedSearchPmids.length ? { verified_search_pmids: checked.verifiedSearchPmids } : {}),
    ...(enrolled ? { written_at: savedAt.toISOString() } : { saved_at: savedAt.toISOString() }),
    ...(prior.length ? { prior_privacy_refusals: prior.map(({ rule, path }) => ({ rule, path })) } : {}),
    ...((privacyPassed || enrolled) && checked.privacyReferrals.length ? { privacy_reading_referrals: checked.privacyReferrals } : {}),
    askrigor_version: request.versions.askrigor,
    askrigor_build: request.versions.build,
    ...(request.versions.hrp === undefined ? {} : { hrp: request.versions.hrp }),
    ...(request.versions.universal === undefined ? {} : { universal: request.versions.universal }),
    finalized_at: receipt.issued_at,
    ...(automatic === undefined ? {} : { publication_epoch: request.publicationEpoch, research_started_at: registered,
      ...(cardNumber === null && request.resolveCard ? {
        card_pending: true, ...(pending ? {
          pending_card: { cardSha256: pending.cardSha256, recordSha256: pending.recordSha256,
            receiptSha256: pending.receiptSha256, thread: pending.thread },
          ...(pending.safety === undefined ? {} : { card_safety_findings: [...pending.safety] }),
        } : {}),
      } : {}),
      ...(cardNumber === null ? {} : { card_sha256: request.cardSha256,
        ...(request.cardSafetyFindings === undefined ? {} : { card_safety_findings: [...request.cardSafetyFindings] }) }) }),
    receipts_checked: receipts.length,
    checks: ["receipts", "papers", "searches", "arithmetic", "references", "coverage", "forms", "forum_reads",
      "youtube_comments", "privacy_screen", ...(hasDossierReport(checked.input) ? ["report_binding"] : [])],
    not_checked: ["papers_support_claims", "figures_match_papers", "value_judgement", ...(checked.input.dataset_reports ? ["dataset_archive_and_calculation"] : [])],
    ...(cardNumber === null || !Number.isSafeInteger(cardNumber) ? {} : { card_number: cardNumber }),
    ...(receipt.claims.ar === "caller" ? { ai_readings: "caller" } : {}),
    // Owner answer 332a: where the research ran, the plugin, ChatGPT or the runner; private, never on a page. Recorded
    // only while public dossiers are on, for their review.
    ...(publicDossiers ? { origin: researchOrigin(request.surface, checked.input.run, receipt.claims.ar === "caller") } : {}),
    // Stage 2: the semantic privacy reading passed exactly this content, kept in the saved record itself, so a public
    // copy reads the pass from what was saved and nothing else (Codex's review of stage 2, finding 1).
    // This is the proposed saved object. Only the locked pass branch may append it.
    ...(enrolled ? { privacy_reading: "pass", privacy_reader: OWN_READER }
      : publicDossiers && privacyPassed ? { privacy_reading: "pass" } : {}),
  });
  const payloadSha256 = researchDossierDigest(payload);
  // New consent is prospective. Identical content from a previous grant or a private save cannot be replayed
  // into the new permission. A new card also needs its own binding. Avoid including the clock in the retry key.
  const inputSha256 = researchDossierDigest(automatic === undefined ? checked.input :
    { dossier: checked.input, epoch: request.publicationEpoch, card: cardNumber, digest: request.cardSha256 ?? null,
      safety: request.cardSafetyFindings ?? null,
      ...(cardNumber === null && request.resolveCard ? { card_pending: true, pending_digest: receipt.claims.findings ?? null } : {}) });
  const dossierKey = researchDossierKey(request.secret, account.accountKey, target, checked.input.question);
  const identifiers = [...new Map([...checked.studies.values()].flatMap(({ identifiers: own }) => own)
    .map((identifier) => [identifierKey(identifier), identifier])).values()];
  // No version is written before the append. From the append on, a failure
  // may come after the write landed, so the save is unconfirmed, never unavailable (Codex's review, finding 10).
  let latest: Awaited<ReturnType<ResearchDossierStore["latestVersion"]>>;
  try {
    latest = await attempt(() => store.latestVersion(account.accountKey, dossierKey));
    if (latest && automatic !== undefined) {
      // A slow card or reading for a previous final check cannot overwrite newer research.
      const current = await attempt(() => store.readVersion(account.accountKey, latest!.versionId));
      const stamp = current?.payload?.stamp as Record<string, unknown> | undefined;
      if (!current?.payload || (typeof stamp?.finalized_at === "string" && stamp.finalized_at > receipt.issued_at)) {
        return { disposition: { status: "unconfirmed", reason: "version_changed" },
          note: "A newer or unavailable version prevented the delayed save. Check the latest research before retrying." };
      }
    }
  } catch {
    return { disposition: { status: "unavailable", reason: "store_unavailable" } };
  }
  const unconfirmed = (reason: string): ResearchDossierSaveOutcome => ({
    disposition: { status: "unconfirmed", reason },
    note: automatic !== undefined ? "The dossier save was not confirmed. A retry of the same dossier returns the " +
      "existing version if it was saved. " + AUTOMATIC_REPAIR :
      "Research dossier: its save was not confirmed, so it may or may not have been saved. If a final check is " +
      "already needed for this research, send the same dossier with it: if this one was saved, its version is " +
      "returned. Do not make another check solely for it.",
  });
  if (enrolled) {
    const fields = dossierReadingTexts(checked.input);
    if (!dossierPrivacyReadingRequest(fields)) return readerUnavailable("too_long");
    const candidate = {
      accountKey, dossierKey, threadKey, runKey, inputSha256, fields, payload, identifiers,
      correctUntil: new Date(firstReceipt + RESEARCH_RECEIPT_MAX_AGE_MS).toISOString(),
      requestKey: researchDossierRequestKey(dossierKey, answer, inputSha256),
      cardNumber: cardNumber !== null && Number.isSafeInteger(cardNumber) ? cardNumber : null,
      expectedPreviousVersionId: latest?.versionId ?? null, versionId: (request.newVersionId ?? randomUUID)(),
    };
    try {
      const reply = await store.readerCommand!("queue", { account: accountKey, candidate,
        digest: researchDossierDigest(candidate) });
      if (reply.status === "stored" || reply.status === "duplicate") {
        return { disposition: { status: "duplicate", dossier_id: String(reply.number), version: Number(reply.version) } };
      }
      if (reply.status !== "waiting") {
        const reason = String(reply.status);
        return readerUnavailable(readerProblems.has(reason) ? reason : "unavailable");
      }
      return { disposition: { status: "unconfirmed", reason: "waiting_for_reader" },
        note: `Your dossier is waiting for your reader until ${reply.expires}. See Atlas → Readings for the result.` };
    } catch { return unconfirmed("reader_queue_unconfirmed"); }
  }
  let appended: Awaited<ReturnType<ResearchDossierStore["append"]>>;
  try {
    const write: Parameters<ResearchDossierStore["append"]>[0] = {
      accountKey: account.accountKey,
      dossierKey,
      threadKey,
      requestKey: researchDossierRequestKey(dossierKey, answer, inputSha256),
      inputSha256,
      payload,
      payloadSha256,
      cardNumber: cardNumber === null || !Number.isSafeInteger(cardNumber) ? null : cardNumber,
      identifiers,
      expectedPreviousVersionId: latest?.versionId ?? null,
      versionId: (request.newVersionId ?? randomUUID)(),
      at: savedAt,
    };
    appended = await attempt(() => store.append(write));
  } catch {
    return unconfirmed("write_not_confirmed");
  }
  if (appended.outcome === "account_refused") return { disposition: { status: "consent_blocked", reason: "account_not_eligible" } };
  // Exactly the version written (or replayed), read back and digested again.
  let read: Awaited<ReturnType<ResearchDossierStore["readVersion"]>>;
  try {
    read = await attempt(() => store.readVersion(account.accountKey, appended.versionId));
  } catch {
    return unconfirmed("readback_failed");
  }
  if (read === null || read.payload === null || read.payloadSha256 !== appended.payloadSha256 ||
    researchDossierDigest(read.payload) !== appended.payloadSha256 || read.dossierNumber !== appended.dossierNumber ||
    read.versionNumber !== appended.versionNumber) {
    return unconfirmed("readback_mismatch");
  }
  // Stage 2: the saved version's public copy, from exactly what was read back, shown or held, or why not.
  const publication = request.publication === undefined || await policy().catch(() => "unavailable") !== "ordinary"
    ? undefined : await publishResearchDossier({
    publisher: request.publication.publisher,
    accountKey: account.accountKey,
    noticeVersion: account.noticeVersion,
    ...(automatic === undefined ? {} : { publicationEpoch: request.publicationEpoch! }),
    ...(request.publication.noticeCovering === undefined ? {} : { noticeCovering: request.publication.noticeCovering }),
    ...(request.publication.conflictReader === undefined ? {} : { conflictReader: request.publication.conflictReader }),
    versionId: appended.versionId,
    dossierNumber: appended.dossierNumber,
    stored: read.payload,
    at: savedAt,
  });
  const publicationNote = publication === undefined ? undefined :
    automatic === undefined ? dossierPublicationNote(publication) : automaticPublicationNote(publication);
  // AskRigor#546: this is a review of explicit declarations, not a semantic comparison. A card is limited to five,
  // and a dossier can qualify without a card. Never infer missing findings from overlapping words or block an answer.
  const declaredAbsent: string[] = [];
  const undeclared: string[] = [];
  if (request.cardId !== undefined && request.cardFindings !== undefined) {
    for (const [index, finding] of checked.input.findings.entries()) {
      if (finding.importance !== "decision_changing") continue;
      const path = `findings[${index}].card_finding`;
      if (finding.card_finding === "none") declaredAbsent.push(path);
      else if (finding.card_finding === undefined) undeclared.push(path);
    }
  }
  const coverageNote = declaredAbsent.length === 0 && undeclared.length === 0 ? undefined : [
    "Card coverage not established: the saved dossier includes these decision-changing findings.",
    ...(declaredAbsent.length === 0 ? [] : [`Declared not on the saved card: ${declaredAbsent.join(", ")}.`]),
    ...(undeclared.length === 0 ? [] : [`No card place declared, so coverage is unknown: ${undeclared.join(", ")}.`]),
    "A declared card place does not establish that the claims mean the same thing. This note reports the declarations; " +
      "it does not change the checked answer or saved card, or authorize another check.",
  ].join(" ");
  // Undefined means the checked card did not come through (including a dropped card).
  // Keep that distinct from its signed hold-place bound above; do not truncate held places to zero.
  const unresolved = checked.input.findings.flatMap((finding, index) =>
    typeof finding.card_finding === "number" &&
      (request.cardFindings !== undefined ? finding.card_finding > request.cardFindings : request.cardId === undefined)
      ? [`findings[${index}].card_finding`] : []);
  const placeNote = unresolved.length === 0 ? undefined :
    `Card place did not resolve: ${unresolved.join(", ")}. The dossier was saved independently of the card.`;
  const linkNote = automatic && request.resolveCard && cardNumber === null ?
    (pending ? "The dossier was saved. Its findings card could not be confirmed. AskRigor will retry locating the exact checked card; publication remains held meanwhile."
      : "The dossier was saved. Its findings card could not be confirmed. Retry the same evidence and card with the original receipts to restore the link.") : undefined;
  const note = [coverageNote, automatic === undefined ? placeNote : undefined, linkNote ?? publicationNote].filter((value) => value !== undefined).join(" ");
  return {
    disposition: {
      status: appended.outcome === "inserted" ? "saved" : "duplicate",
      dossier_id: appended.dossierNumber,
      version: appended.versionNumber,
      visibility: "private_review",
      digest: appended.payloadSha256.slice(0, 16),
      ...(appended.writtenAlongside ? { written_alongside: true } : {}),
      ...(publication === undefined ? {} : { publication }),
    },
    ...(note === "" ? {} : { note }),
  };
}

const readerProblems = new Map([
  ["full", "Ten dossiers already wait for your reader. Run it, then send this one again."],
  ["refused", "Your reader refused this version. Check Atlas → Readings for the field to correct."],
  ["superseded", "A newer dossier from this research replaced this version. Check Atlas → Readings."],
  ["reader_switched_off", "The reader trial is off for this account. No paid reading will replace it."],
  ["too_long", "This dossier is too long for your reader. Shorten it before sending it again."],
  ["route_unavailable", "AskRigor could not check which reader to use. Check Atlas → Readings."],
  ["unavailable", "AskRigor could not queue this dossier. Check Atlas → Readings and your saving preference."],
]);
function readerProblem(reason: string) {
  return "Not stored as a dossier. " + (readerProblems.get(reason) ?? readerProblems.get("unavailable")) +
    " Your call log or research record still holds what you sent if you keep it.";
}

/**
 * Where the research ran (owner answer 332a: "we should mark what came from plugin vs runner"): the connector surface
 * the server saw, whether the caller made the final check's AI readings, and the runner's own declaration.
 */
export function researchOrigin(surface: string | undefined, run: "runner" | undefined, callerReadings: boolean):
  { surface: string; run: "runner" | "chat"; readings: "askrigor" | "caller" } {
  return {
    surface: surface === "/mcp" || surface === "/mcp/claude" || surface === "/mcp/gemini" ? surface : "unknown",
    run: run ?? "chat",
    readings: callerReadings ? "caller" : "askrigor",
  };
}

/**
 * The line the answer ends with, before the check line: one for every outcome of a dossier that was sent, and for a
 * dossier that was due and not sent (the design's 3.3; Codex's review, finding 10).
 */
export function researchDossierLine(disposition: ResearchDossierDisposition,
  audience: "reviewer" | "contributor" = "contributor"): string {
  switch (disposition.status) {
    case "saved":
    case "duplicate": {
      const published = dossierPublicationSentence(disposition.publication);
      const saved = disposition.status === "duplicate" ? "already saved" : "saved";
      const purpose = audience === "reviewer" ? "" : " for AskRigor's owner to review";
      return `Research dossier ${disposition.dossier_id} was ${saved} privately${purpose} ` +
        `(version ${disposition.version})${published === undefined ? "; it is not public." : `. ${published}`}`;
    }
    case "insufficient":
      if (disposition.reason === "value_none") return "No dossier was saved. The assessment reported no work saved.";
      if (disposition.reason === "short_lookup") return "A brief lookup was not saved as a research dossier.";
      return disposition.reason === "final_check_not_passed"
        ? "No research dossier was saved: one is saved only with a final check that passed."
        : disposition.reason === "value_not_substantial"
          ? "No research dossier was saved: this research was judged not to save a reader substantial work."
          : "No research dossier was saved: it did not pass AskRigor's checks.";
    case "private":
      return disposition.reason === "personal_only"
        ? "No research dossier was saved: this research was declared personal to this conversation."
        : "No research dossier was saved: one is saved only for an account that contributes research to AskRigor.";
    case "consent_blocked":
      switch (disposition.reason) {
        case "paid_private":
          return "No research dossier was saved: this is a private paid account.";
        case "saving_off":
          return "No research dossier was saved: saving research is switched off for this account.";
        case "call_saving_off":
          return "No research dossier was saved: this check was marked not to save research.";
        case "no_prospective_registration":
          return "No dossier was saved. This research could not be tied to the current permission to publish.";
        case "notice_not_current":
          return "No research dossier was saved: this account's agreement with AskRigor does not cover it yet.";
        default:
          return "No research dossier was saved: this account no longer allows research to be saved.";
      }
    case "not_sent":
      return "No research dossier was saved: none was sent.";
    case "unconfirmed":
      if (disposition.reason === "waiting_for_reader") return "Your dossier is waiting for your reader. See Atlas → Readings.";
      if (disposition.reason === "reader_queue_unconfirmed") return "Check Atlas → Readings to see whether your dossier is waiting.";
      return "The research dossier's save was not confirmed, so it may or may not have been saved.";
    case "unavailable":
      if (disposition.reason?.startsWith("own_reader_")) return readerProblem(disposition.reason.slice("own_reader_".length));
      return "No research dossier was saved: AskRigor could not save it just now.";
  }
}
