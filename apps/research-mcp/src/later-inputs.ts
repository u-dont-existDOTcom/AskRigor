import { answerPreferencesPatchSchema } from "@askrigor/evidence-repository";
import { traditionItemSchema } from "@askrigor/evidence-repository";
import { traditionEditSchema } from "./atlas/traditions-review.js";
import { splitAtlasClassificationCall } from "./atlas/classification.js";
import { ATLAS_CERTAINTIES, reviewerOfficialWarningsSchema } from "@askrigor/evidence-repository";
import { visualAuditSchema } from "./actions/visual-audit.js";
import { SOURCE_FIRST_START, SOURCE_FIRST_RESULT } from "./source-first.js";
import { RESEARCH_RECEIPT_MAX_CHARACTERS } from "./research-receipts.js";
import { studyCheckInput, tableFigureRequestsSchema } from "@askrigor/sources";
import { withoutResearchRecordInputs } from "./research-record-note.js";
import { HEALTH_QUESTION_DESCRIPTION } from "./health-declaration.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { targetCommentWordsSchema } from "./youtube-targeted-comments.js";
import { fullResearchWorkSchema } from "./full-research.js";
import { communityReadingSchema } from "./community-reading.js";
import { publicationIntegrityAssessmentSchema } from "@askrigor/contracts";

import { permissiveConnectorInputSchema, type ConnectorJsonSchema } from "./connector-input-schema.js";
import { laterUserObservationSchema, openLeadsSchema, researchPlanSchema } from "./carried-state.js";
import { communityLeadsSchema } from "./community-leads.js";
import { runtimeActionDoiSchema } from "./actions/open-full-text-route.js";
import { reviewMethodAuditSubmissionSchema } from "./actions/review-method-audit.js";
import { studyMethodAuditSubmissionSchema } from "./actions/study-method-audit.js";
import { laterFindingsCardSchema } from "./findings/card.js";
import { OFFICIAL_WARNINGS_OMITTED, OFFICIAL_WARNINGS_RECHECK, withoutNewOfficialWarningsInCall } from "./findings/official-warnings-switch.js";
import { FINDINGS_RECEIPT_RECOVERY } from "./findings/connector-tool.js";
import { guidanceText } from "./tool-result.js";
import type { ResearchOperationHandler } from "./research-operation.js";
import { shareCodeSchema, sharedAnswerIdSchema, sharedAnswerInputSchema } from "./shared-answers.js";
import { SOURCE_LINE_LIMITS, sourceLineSchema } from "./source-lines.js";
import { sourceReadingInputSchema, sourceReadingQuoteSchema } from "./source-reading.js";
import { AUDIT_LIMITS_GUIDANCE, AUDIT_LIMITS_LIMITS, auditLimitsInputSchema } from "./audit-limits.js";
import { reportedExecutionSchema } from "./version.js";
import { textualAbsencesSchema } from "./textual-absence.js";
import { materialIdentitySchema } from "./material-identities.js";
import { EXACT_IDENTIFIER_SEARCH_GUIDANCE, exactIdentifierSearchesSchema } from "./exact-identifier-search.js";
import { keyNameSchema, nameFormsSchema, searchCoverageSchema } from "./absence-searches.js";
import { laterKeySourcesSchema } from "./key-source.js";
import { fundingRecommendationsSchema } from "./study-funding.js";
import { studyMapSchema } from "./study-map.js";
import { RESEARCH_COVERAGE_RESULT_GUIDE, researchCoverageSchema } from "./research-coverage.js";
import { EVIDENCE_MATCH_GUIDE, evidenceMatchSchema } from "./claim-evidence-match.js";
import { ATLAS_SHOWN_BY, keepItemsInputSchema } from "./atlas/kept-review.js";
import { topicPrivacyReviewSchema } from "./atlas/publication-review.js";
import { placementsInputSchema } from "./atlas/placement-review.js";
import { reportVerdictSchema } from "./atlas/report-review.js";
import { atlasReportShareSchema, reportNumberSchema } from "./atlas/report-door.js";
import { glanceRowIdSchema, glanceRowInputSchema } from "./atlas/glance-review.js";
import { claimSourceInputSchema, CLAIM_SOURCE_GUIDANCE } from "./atlas/claim-source-review.js";
import { personNoticeNumberSchema } from "./atlas/person-notice-review.js";
import { challengeMarkInputShape } from "./atlas/challenge-review.js";
import { newsDateInputSchema, newsNumberInputSchema } from "./news/inputs.js";
import { dossierFindingInputSchema, dossierImportanceInputSchema, dossierLivingPersonInputSchema, dossierNumberInputSchema,
  dossierOverrideConflictsInputSchema, dossierStateInputSchema, dossierVersionInputSchema } from "./atlas/dossier-review.js";
import { claimCoverageSchema } from "./claim-coverage.js";
import { documentaryEvidenceSchema } from "./documentary-evidence.js";
import { CANDIDATE_LIST_DESCRIPTION } from "./caller-candidate-list.js";
import { COMMUNITY_DISCOVERY_SEARCH_DESCRIPTION, DISCOVERY_SEARCH_DESCRIPTION, OPEN_DISCOVERY_DESCRIPTION, SEARCH_SORTS,
  SEARCH_SORT_DESCRIPTION } from "./open-discovery.js";
import { ASKED_LIMIT, PLANNER_PAUSE_MAX_MINUTES, claimsResearchMenuSchema, framingSchema, researchSteeringInputSchema }
  from "./research-steering.js";
import { RESEARCH_TRIAL_MAX_MINUTES, researchTrialInputSchema } from "./research-trial.js";

/**
 * list_calls' page: the calls received before a time, as a previous listing's next_before gave it (the review of 12 Nov
 * 2026: a position shifted as each listing was itself recorded, so pages repeated a call), and at most limit of them.
 */
export const callsPageSchema = z.object({
  before: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/u,
    "a UTC time such as 2026-11-12T18:39:07.272Z, as calls_page.next_before gave it").optional(),
  limit: z.number().int().min(1).max(500).optional(),
}).strict();

/** search_europe_pmc's later index (owner answer 283a): europe_pmc, the default, or all_journals (OpenAlex). */
export const SEARCH_INDEXES = ["europe_pmc", "all_journals"] as const;

/**
 * AskRigor#527 (owner answer 424a, 27 Nov 2026): a literature search marked as the open discovery search, and its order.
 * Later inputs of the three searches that can be it, so no app's tool list changes (open-discovery.ts).
 */
const DISCOVERY_SEARCH_INPUTS = {
  discovery: z.boolean().optional().describe(DISCOVERY_SEARCH_DESCRIPTION),
  sort: z.enum(SEARCH_SORTS).optional().describe(SEARCH_SORT_DESCRIPTION),
};
/** The owner's addition of 27 Nov 2026: a search of people's reports marked as the open discovery search. */
const COMMUNITY_DISCOVERY_INPUT = {
  discovery: z.boolean().optional().describe(COMMUNITY_DISCOVERY_SEARCH_DESCRIPTION),
};

/**
 * The person's own words about the question, as the AI passes them on in later_inputs.asked (owner answer 298b): one
 * text, or a list with one message each (round 7, 13 Nov 2026: four of the five chats first sent a list). Read so by
 * register_plain_answer, for the planning call, and by finalize_research, for the review of the draft (owner answer
 * 301a).
 */
export const askedInputSchema = z.union([
  z.string().trim().min(1).max(ASKED_LIMIT),
  z.array(z.string().trim().min(1).max(ASKED_LIMIT)).min(1).max(20),
]);

/** The person's words as one text: a list's messages in order, a blank line between them. */
export function askedText(asked: string | readonly string[]): string {
  return typeof asked === "string" ? asked : asked.join("\n\n");
}

/**
 * The newest of the person's messages, when the AI passed on a list of more than one (owner answer 304a, 14 Nov 2026):
 * what AskRigor's own planning call reads to say whether the person told the AI to go on. A single text, or a list of
 * one, has no message that follows the question, so it has none: where one message ends is the list's to say, never a
 * blank line's.
 */
export function latestMessage(asked: string | readonly string[]): string | undefined {
  return typeof asked === "string" || asked.length < 2 ? undefined : asked[asked.length - 1];
}

/**
 * finalize_research's later_inputs.asked (owner answer 301a): read from the raw call on its own, as findings_save is,
 * in later_inputs or else at the top level, and parsed as register_plain_answer parses its own (askedInputSchema, then
 * askedText, at most ASKED_LIMIT characters in all). Undefined when absent or unusable, which is never a problem or a
 * next step: AskRigor's review of the draft then reads the research target alone.
 */
export function finalCheckAsked(raw: unknown): string | undefined {
  const object = (value: unknown): value is Record<string, unknown> =>
    value !== null && typeof value === "object" && !Array.isArray(value);
  if (!object(raw)) return undefined;
  const later = raw.later_inputs;
  const parsed = askedInputSchema.safeParse(object(later) && Object.hasOwn(later, "asked") ? later.asked : raw.asked);
  if (!parsed.success) return undefined;
  const text = askedText(parsed.data);
  return text.length > ASKED_LIMIT ? undefined : text;
}

/**
 * Built under owner answer 189a's freeze (lifted 22 Nov 2026; AGENTS.md): later_inputs stays accepted for apps that
 * hold an older tool list. A new input gets a later shape entry; a newer form
 * of an existing input (enum, nested field or relaxed limit) redeclares that input in the later shape. Either
 * form reaches runtime validation at the top level or through later_inputs, never both. A new action or category
 * goes in the runtime enum only, named in results or the protocol. New guidance belongs in results or the protocol.
 */
// The test marker (the free Claude test of 5 Nov 2026): "off", or another explicit off such as false or ["off"]; the
// value is read from the raw call (findingsSaveMarker), so any value parses here, and one that isn't off gets a note.
const findingsSaveMarkerSchema = z.unknown().optional();

// W185: discard the retired declaration exactly as the switch-off path did.
// Old chats can still submit it; do not validate, echo or hand it to another reader.
export function withoutRetiredBalance(raw: unknown): unknown {
  const record = (item: unknown): item is Record<string, unknown> =>
    item !== null && typeof item === "object" && !Array.isArray(item);
  if (!record(raw)) return raw;
  const { balance: _retired, ...ordinary } = raw;
  if (!record(raw.later_inputs) || !Object.hasOwn(raw.later_inputs, "balance")) return ordinary;
  const { balance: _declaration, ...later_inputs } = raw.later_inputs;
  return { ...ordinary, later_inputs };
}

// The returned cursor and the next-call input must accept the same exact marker representation.
export const proposalPageCursorSchema = z.object({
  viewSha256: z.string().regex(/^[a-f0-9]{64}$/u),
  byteStart: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  mode: z.enum(["inspect", "decision"]),
  check: z.string().regex(/^[a-f0-9]{8}$/u),
}).strict();

const LATER_INPUT_SHAPES = Object.freeze({
  resolve_doi: {
    user_file: z.literal(true).optional().describe("Only when the person supplied a work with a public DOI in this chat: confirm its DOI and registered title, without sending anything from the file."),
  },
  submit_research_contribution: {
    exact_identifier_searches: exactIdentifierSearchesSchema.optional().describe(EXACT_IDENTIFIER_SEARCH_GUIDANCE),
  },
  finalize_research: {
    // Advisory declaration: even malformed values must not affect input validity or finalization.
    effect_review: z.unknown().optional().describe("Optional caller-declared effect magnitude review, as described in HRP loading guidance."),
    key_sources: laterKeySourcesSchema,
    funding_recommendations: fundingRecommendationsSchema.optional(),
    full_research_pending: z.array(fullResearchWorkSchema).max(8).optional(),
    community_reading: communityReadingSchema.optional(),
    material_identity: materialIdentitySchema.optional().describe(
      "For results where exact material identity could change the comparison, declare the links from species or product " +
      "through variety or isolate, batch, sample and assay. Use null for an inapplicable variety or isolate. Copy the " +
      "result's draft quote, give its detection limit when below detection, and declare whether the numerical comparison " +
      "matches the samples. The notes check these declarations and do not judge comparative evidence."),
    reported_execution: reportedExecutionSchema.optional()
      .describe("The runner version when used and the reasoning setting when the surface reports it."),
    textual_absences: textualAbsencesSchema.optional().describe(
      "Use for exact wording in a named text, separately from empirical and clinical absence_claims. Give its exact draft " +
      "quote, corpus, terms and coverage_limits, and each document's identifier, edition where known and full-text " +
      "receipt also passed in receipts. AskRigor checks authenticated extracts while held. The result is advisory."),
    community_evidence: z.enum(["researched", "not_relevant"]).optional()
      .describe("Community research declaration. Missing declarations, coverage and lane-report gaps are notes; material access boundaries remain limits to state in your own words."),
    treatment_choice: z.enum(["compared", "not_compared"]).optional()
      .describe("Treatment comparison declaration. Missing declarations, unfinished research and wording gaps are notes; only the seven final checks can block."),
    open_leads: openLeadsSchema.optional()
      .describe("Optional planning for a later pass: studies or communities not yet reached, with what each could change."),
    another_pass_estimate: researchPlanSchema.shape.another_pass_estimate
      .describe("Optional estimate of what another pass would take, at most 200 characters."),
    // Owner answer 219b: the card's newer form, whose findings each declare whether they draw on YouTube comments.
    findings_card: laterFindingsCardSchema.optional()
      .describe("The findings card, as published, with each finding's draws_on_youtube_comments: true when any part " +
        "of it rests on YouTube comments read in this research, false otherwise. A finding drawing on them is held " +
        "privately for AskRigor's owner and never published; after comments were read, so is one left undeclared. " +
        "For the Atlas's research behind each finding (owner answer 252a), each finding may also give backing (the " +
        "paper's sentence and conclusion, copied exactly, and the strongest thing against it), each figure's source, " +
        "and forum_signal (what people report in the forum threads read here); one resting on its forum_signal alone " +
        "may have no sources, as may a descriptive nothing_found finding with a verified complete zero-record receipt " +
        "for every declared search. A finding about a YouTube video that the person named themselves may give its link in " +
        "named_videos, as they gave it (owner answer 307b); AskRigor links no video found through its own tools."),
    // Owner answer 237a: the one optional field the source line adds.
    source_lines: z.array(sourceLineSchema).min(1).max(SOURCE_LINE_LIMITS.lines).optional()
      .describe("Optional: for each key claim, the key source's id, the claim, the paper's sentence and its own " +
        "conclusion, each copied whole and exactly, and the strongest thing against the claim. AskRigor looks both " +
        "quotes up in the text it fetched; a quote not found is a note, and the panel says so."),
    // Owner answer 249a: the study map, for a conclusion that combines studies.
    study_map: studyMapSchema.optional()
      .describe("Optional, when a conclusion combines studies: the studies, the group of people behind each, the " +
        "links between them and, for each claim, how many independent groups of people it counts, with each study's " +
        "passage it rests on. AskRigor checks what is exact against the research receipts, the texts it fetched and " +
        "ClinicalTrials.gov; what it finds are notes."),
    // 5 Nov 2026: user_observations' newer form, with not_tried.
    user_observations: z.array(laterUserObservationSchema).max(30).optional()
      .describe("user_observations' newer form, given here or at the top level, not both: as the top-level input, " +
        "and not_tried for a report whose writer never tried what it describes, such as a review of a book whose " +
        "exercises the reviewer didn't do."),
    // 5 Nov 2026 (the owner: "make sure that our feedback loop is working between forum signal and studies"): each lead
    // people's reports raised, with the study search that followed it or why none did.
    community_leads: communityLeadsSchema.optional()
      .describe("Each option, form, dose, timing, responder group, harm or way it could work that the forum threads " +
        "or YouTube comments read here raised and the question didn't name: searched, with the exact query of the " +
        "study search that followed, what the studies showed and the answer's sentence on it, or not_searched, with " +
        "why; an empty list when the reports raised nothing new. AskRigor checks the reads, searches and sentences " +
        "against this call's receipts and answer_draft; what it finds are notes, and leads not searched are a limit."),
    // 5 Nov 2026 (the owner: "make sure askrigor is enforcing that the AI tells people what it actually read"): for each
    // key source, the answer's words saying how it was read.
    source_reading: sourceReadingInputSchema.optional()
      .describe("For each key source the answer cites, one entry: source, its id as key_sources gives it, and quote, " +
        "the answer's own words saying how it was read (as this check's result names it, such as abstract only or " +
        "full text read), beside or in the sentence citing it, in the answer's language, copied from answer_draft. " +
        "A cited key source without an entry, or whose quote the answer doesn't show, holds the answer back under the " +
        "reading-depth check."),
    // Owner answer 507a. Both forms use the existing later input.
    audit_limits: auditLimitsInputSchema.optional()
      .describe("For each area a key source's method audit in this research marked (a limit, something it could not " +
        "establish from the paper, or a program the paper does not describe): " + AUDIT_LIMITS_GUIDANCE +
        " Give one entry per marked area. Use the study's id from key_sources and " +
        "the audit's area name. Give either {source, area, quote} with words copied from answer_draft or " +
        `{source, area, reason} with your explanation. A reason can have up to ${AUDIT_LIMITS_LIMITS.reasonCharacters} characters. ` +
        `The check keeps the first ${AUDIT_LIMITS_LIMITS.entries} usable entries. Any uncovered areas stay in a note. ` +
        "None of it holds the answer back."),
    // The free Claude test of 5 Nov 2026 (absence-searches.ts): before saying something was not found, the key name's
    // other spellings, older names and synonyms, each searched, and a source beyond PubMed and Europe PMC.
    name_forms: nameFormsSchema.optional()
      .describe("Before saying something was not found: each other spelling, older name or synonym of the key name " +
        "that was searched, with the exact query of the search_pubmed, search_europe_pmc or search_clinical_trials " +
        "call that searched it. AskRigor checks each query against this call's literature-search receipts and that the " +
        "form's words are in it; what it finds are notes."),
    key_name: keyNameSchema.optional()
      .describe("With name_forms: the key name, as the answer writes it, copied from answer_draft. Only a form other " +
        "than it counts as another name searched."),
    search_coverage: searchCoverageSchema.optional()
      .describe("search_coverage's newer form, given here or at the top level (given in both, this one is used): " +
        "what the searches covered " +
        "beyond the indexed databases, and other_journals when your own web search covered journals PubMed and Europe " +
        "PMC don't index, which AskRigor can't see."),
    research_coverage: researchCoverageSchema.optional().describe(RESEARCH_COVERAGE_RESULT_GUIDE),
    review_reading_targets: z.array(z.object({
      community: z.string().trim().min(1).max(120),
      product: z.string().trim().min(1).max(200),
      target: z.number().int().min(1),
      shortfall: z.string().trim().min(1).max(400).optional(),
    }).strict()).max(12).optional()
      .describe("When rare experiences matter, give a written-review reading target for each relevant site and exact " +
        "product, and the reason for any shortfall. AskRigor compares it with the count you declared in review_corpora."),
    // AskRigor#431: a video fact-check accounts for every claim extract_youtube_video_claims listed (notes only).
    claim_coverage: claimCoverageSchema.optional()
      .describe("For each claim extract_youtube_video_claims listed (its id, such as dQw4w9WgXcQ#3): assessed, " +
        "limited (with reason, a few words), unresolved, or not_addressed. AskRigor checks the ids against this " +
        "call's extraction receipts; a claim with no status or not_addressed is a note, and the answer then calls " +
        "itself partial."),
    documentary_evidence: documentaryEvidenceSchema.optional().describe(
      "For any affirmative financial relationship claim, declare the source's kind, scope, link and exact words; " +
      "copy the visible answer quote and its relationship word or phrase, then declare the kind and scope that " +
      "word asserts (not a relationship the answer denies). AskRigor checks these declarations and visible wording " +
      "exactly, not the meaning or authenticity of the source. Notes only."),
    // The free Claude test of 5 Nov 2026: a test run's cards are never saved. It can only turn saving off.
    findings_save: findingsSaveMarkerSchema
      .describe("off: save no findings card from this call, whatever the account's setting, as a test run does. It " +
        "can only turn saving off; any value other than off leaves the account's setting to decide."),
    // Promise P69 (the owner, 21 Nov 2026): each research step a model's or app's own safety rules limited. Read entry by
    // entry in the final check, only while ASKRIGOR_SAFETY_LIMITS is on (safety-limits.ts), so any value parses here and
    // a call with the switch off gets no note about it (Codex's review of 21 Nov 2026).
    safety_limits: z.unknown().optional()
      .describe("Each research step a model's or app's own safety rules refused, stopped with a model switch, " +
        "narrowed or softened, as you observed it or as the person reported it (such as an app's prompt to switch " +
        "models): what was left out in neutral words, whether it was examined, whether it was done again and recovered, " +
        "what it could change, and the answer's own sentence saying it. No withheld details, links, addresses or ways " +
        "to find them. " +
        "AskRigor lists each as a limit, saying who reports it, and looks the sentence up in answer_draft; what it finds " +
        "are notes. Declare only what you observed or were told; never infer a limit, or its absence."),
    // Owner answer 301a (13 Nov 2026): the person's words, for AskRigor's own review of the draft on a dev account. Read
    // from the raw call (finalCheckAsked), so any value parses here and none is ever a problem or a step; used in memory
    // for that call only, and never signed, stored or logged.
    asked: z.unknown().optional()
      .describe("When a registration result asks for it: the person's own words about this question, word for word " +
        "and in order, as one text or a list with one message each, as given to register_plain_answer, with any later " +
        "message of theirs about this question added. Used only by AskRigor's review of the draft; never kept."),
    // Owner answer 310a (15 Nov 2026): an app that makes the check's AI readings itself, so the server makes none for
    // the call. Read from the raw call (aiReadingsMarker), so any value parses here, and one that isn't caller gets a
    // note.
    ai_readings: z.unknown().optional()
      .describe("caller: the app that sends this call makes the final check's AI readings itself, with AskRigor's " +
        "rubrics (the review of the draft, the second reading and the meaning judge), so AskRigor's server makes " +
        "none for this call. The rule checks run as always. The result, its receipt and the check line say so, and " +
        "no findings card is saved from the call. Any other value leaves the readings to AskRigor."),
    // AskRigor#477, stage 1 (owner answer 329a, 16 Nov 2026): this research's dossier, saved privately for AskRigor's
    // owner to review. Read from the raw call (researchDossierFromCall), so any value parses here and its own checks
    // name every problem: a dossier never holds back the answer.
    research_dossier: z.unknown().optional()
      .describe("When this research would save a later reader substantial work compared with one ordinary AI answer: " +
        "its dossier, in general terms, as this check's result describes it. AskRigor checks it against this call's " +
        "receipts and saves it whole, privately for its owner's review, or says why not."),
    // Atlas news, stage 1 (plan 2026-11-21-atlas-news-stage1.md): the news check's card. Read from the raw call
    // (newsCardFromCall), so any value parses here and its own checks name every problem: a news card never holds back
    // the answer.
    news_card: z.unknown().optional()
      .describe("Only for AskRigor's own news check: the news card, as the news check's instructions give its fields. " +
        "AskRigor checks it, looks its backing lines up in the texts it fetched, signs it into the receipt and, for " +
        "the owner's news run, stages it privately for the day's call."),
    // AskRigor#527 (owner answer 424a): whether the question was open, and the families its open discovery search
    // turned up. Read from the raw call (open-discovery.ts, reviewOpenDiscovery), so any value parses here and every
    // problem is a note: it never holds back the answer.
    open_discovery: z.unknown().optional().describe(OPEN_DISCOVERY_DESCRIPTION),
    // Owner answer 482c: whether the research target touches health or safety, as the AI declares it at this check.
    // Read with usableHealthQuestion (health-declaration.ts), so any value parses here, and one that can't be used is
    // not used, with a note: it never holds back the answer.
    health_question: z.unknown().optional().describe(HEALTH_QUESTION_DESCRIPTION),
  },
  // Owner answer 219b: the card exactly as finalize_research checked it, its findings' declarations included.
  save_research_findings: {
    findings_card: laterFindingsCardSchema
      .describe("The card exactly as the last finalize_research call checked it, with each finding's " +
        "draws_on_youtube_comments as that call had it.")
  },
  // The owner regressions on #412's build (judged 6 Nov 2026): doi's newer form, which takes the "<" and ">" of older
  // SICI-form DOIs, refused by the older published pattern before a call reaches AskRigor. Percent-escaped (%3C, %3E), such
  // a DOI fits that older field too. The published pattern takes them since the research record's refresh (owner answer
  // 484b); this form stays for apps that hold the older list.
  acquire_open_full_text: {
    user_file: z.literal(true).optional().describe("Only if the person gave you the work in this chat; try its public copy using its registered public DOI, not the file."),
    doi: runtimeActionDoiSchema.optional()
      .describe("doi's newer form, given here or at the top level, not both: a DOI with \"<\" or \">\", as older " +
        "SICI-form DOIs have, such as 10.1002/(SICI)1097-0258(19980515)17:9<1083::AID-SIM794>3.0.CO;2-2."),
    table_figures: tableFigureRequestsSchema
  },
  // W48 (owner answer 516a): a later page of the same paper takes the same request.
  continue_open_full_text: { table_figures: tableFigureRequestsSchema, study_checks: studyCheckInput.optional() },
  // Owner answer 283a (9 Nov 2026): the same search over OpenAlex, a free index of nearly all journals, for papers in
  // journals PubMed and Europe PMC don't index (the 1999 Syrian rue oil paper was in one).
  search_europe_pmc: {
    index: z.enum(SEARCH_INDEXES).optional()
      .describe("all_journals: search OpenAlex, a free index of nearly all journals, instead of Europe PMC, for papers " +
        "in journals PubMed and Europe PMC don't index, such as many plant, food, farming and regional journals. " +
        "Only the query, date_range, page_size (up to 50), cursor and sort go to OpenAlex. europe_pmc, the default, " +
        "searches Europe PMC."),
    ...DISCOVERY_SEARCH_INPUTS,
  },
  search_pubmed: { ...DISCOVERY_SEARCH_INPUTS },
  search_clinical_trials: { ...DISCOVERY_SEARCH_INPUTS },
  fetch_clinical_trial: {
    outcomes: z.union([z.literal("all"), z.array(z.number().int().positive()).min(1).max(500)]).optional(),
    events: z.enum(["serious", "other"]).optional(),
    organ_system: z.string().min(1).max(1000).optional(),
    term_contains: z.string().min(1).max(1000).optional(),
    from: z.number().int().positive().max(1000000).optional()
  },
  extract_youtube_video_claims: {
    claim_domain: z.enum(["health", "other"]).optional(),
  },
  search_youtube: {
    channel_id: z.string().regex(/^UC[A-Za-z0-9_-]{22}$/u).optional()
      .describe("The caller's exact YouTube channel id; only matching results are returned, even when the query names a channel."),
    ...COMMUNITY_DISCOVERY_INPUT,
    // Owner answer 456 1a (2 Dec 2026): read by parseCallerCandidateList, which words its own problems.
    candidate_list: z.unknown().optional().describe(CANDIDATE_LIST_DESCRIPTION),
  },
  survey_youtube_community: { ...COMMUNITY_DISCOVERY_INPUT },
  audit_youtube_video_community: { comment_search_words: targetCommentWordsSchema.optional() },
  search_reddit_threads: { ...COMMUNITY_DISCOVERY_INPUT },
  // The recheck of 5 Nov 2026: a test run's audits leave nothing in the review inbox, so a marked check of the method is
  // never held for it.
  validate_study_method_audit: {
    visual_audit: visualAuditSchema.optional(),
    audit: studyMethodAuditSubmissionSchema.optional(),
    findings_save: findingsSaveMarkerSchema
      .describe("off: hold nothing from this audit for AskRigor's review inbox, as a test run does. It changes " +
        "nothing else.")
  },
  validate_review_method_audit: {
    audit: reviewMethodAuditSubmissionSchema,
    review_decision_map: reviewMethodAuditSubmissionSchema.shape.review_decision_map,
    findings_save: findingsSaveMarkerSchema
      .describe("off: hold nothing from this audit for AskRigor's review inbox, as a test run does. It changes " +
        "nothing else.")
  },
  manage_research_access: {
    source_first: z.enum([...SOURCE_FIRST_START, ...SOURCE_FIRST_RESULT]).optional(),
    source_first_id: z.string().trim().min(1).max(300).optional().describe("Exact identifier of the supplied source, as in key_sources."),
    source_first_receipt: z.string().trim().min(1).max(RESEARCH_RECEIPT_MAX_CHARACTERS).optional(),
    ownerDossier: z.object({
      number: z.string().regex(/^ARD-[0-9]{4,12}$/u),
      version: z.number().int().positive().max(2147483647),
      sha256: z.string().regex(/^[a-f0-9]{64}$/u).optional(),
      decision: z.literal("publish_reviewed").optional(),
    }).strict().optional(),
    full_research_authorization: z.string().trim().min(1).max(2_000).optional(),
    // Owner answer 434a: true only on an explicit yes to the question shown with the notice.
    keepFailedSearches: z.boolean().optional(),
    // The one-use code offered only when revoking access would delete this person's research record.
    confirmRecordDeletion: z.string().regex(/^[0-9a-f]{32}$/u).optional(),
    // Owner answer 200a: the person's confirmed, de-identified copy, and the code that deletes it.
    sharedAnswer: sharedAnswerInputSchema.optional()
      .describe("With share_answer: the de-identified copy the person saw and confirmed."),
    shareCode: shareCodeSchema.optional()
      .describe("With delete_shared_answer: the code share_answer returned."),
    // Owner answer 229a: a person's report to the Atlas, and its take-down.
    atlasReport: atlasReportShareSchema.optional()
      .describe("With share_report: the report exactly as the person saw and confirmed it, with its research."),
    reportNumber: reportNumberSchema.optional(),
    // Owner answer 279a (9 Nov 2026): the framing given with the plain answer, the menu of next tasks after a quick
    // screen, and the account's research style.
    framing: framingSchema.optional()
      .describe("With register_plain_answer: the question the person most likely means, premises that look inverted " +
        "or unclear, and questions that could redirect the research."),
    // Owner answer 413a: with the fields that account for the plain answer's claims, which reach this schema only on an
    // account that has them (readResearchMenu).
    researchMenu: claimsResearchMenuSchema.optional()
      .describe("With plan_research, after a quick screen: the research target, the next tasks with their kind and " +
        "what each could change, and the person's allocation once given."),
    // Owner answer 298b (13 Nov 2026): the person's own words, for AskRigor's own planning call on a dev account. Read
    // in memory for that call only; never signed, stored or logged.
    // Round 7 (13 Nov 2026): four of the five chats first sent them as a list, one message each, and were refused
    // once; a list is read as its messages in order.
    asked: askedInputSchema.optional()
      .describe("With register_plain_answer, when inspect asks for it: the person's own words about this question, " +
        "word for word and in order: their question, and after it any answer they gave to a question of yours " +
        "about it; as one text, or as a list with one message each."),
    answerPreferences: answerPreferencesPatchSchema.optional(),
    preferencesConfirmation: z.string().regex(/^[0-9a-f]{32}$/u).optional(),
    researchSteering: researchSteeringInputSchema.optional()
      .describe("With set_research_steering, when the person asks: style, checkBackMinutes and adjustmentDetail, any " +
        "of them."),
    // AskRigor#477 stage 1 (Codex's final check): a test run's plan_research call marked off asks for no research
    // dossier, as its final check saves none.
    findings_save: findingsSaveMarkerSchema
      .describe("off: with plan_research, ask for no research dossier, as a test run does. It changes nothing else."),
    // The review of 12 Nov 2026: list_calls shows what fits one result; its result says where the next ones start.
    callsPage: callsPageSchema.optional()
      .describe("With list_calls: before, the UTC time a previous result's calls_page.next_before gave, for the calls " +
        "received before it, and limit, at most how many to show; a result shows as many as fit and says where the " +
        "next ones start."),
    // The owner, 14 Nov 2026: one of the owner's pointers, by the id a registration's result lists.
    ownerPointer: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9-]{0,63}$/u).optional()
      .describe("With owner_pointer: the pointer's id, as register_plain_answer's askrigor_holds lists it."),
    // Owner answer 395b (21 Nov 2026): a test round's pause of a dev account's planning call, in whole minutes.
    pauseMinutes: z.number().int().min(0).max(PLANNER_PAUSE_MAX_MINUTES).optional()
      .describe(`With pause_research_planner, on a dev account for a test round only: whole minutes from now, at most ` +
        `${PLANNER_PAUSE_MAX_MINUTES}, to pause AskRigor's own planning call; 0 ends the pause.`),
    // Owner answers 413a and 412a, and P90 (24 Nov 2026), and the full-protocol line (28 Nov 2026): a dev account's test
    // window for the changes behind switches.
    researchTrial: researchTrialInputSchema.optional()
      .describe("With set_research_trial, on a dev account for a test round only: claimAccounting, hrpCore and " +
        "indirectEvidence, each true or false, plus optional fullProtocol and geminiFinalCheck (both default to false), and panelAnswer (off if omitted), " +
        "for minutes whole " +
        `minutes from now, at most ${RESEARCH_TRIAL_MAX_MINUTES}; 0 ends the window.`),
    // Owner answer 412a (24 Nov 2026): the AI says it holds HRP's core in this conversation, so it is not sent again. Any
    // value is accepted: one that is not the core's digest says nothing, and never refuses a registration (holdsHrpCore).
    hrpCoreHeld: z.unknown().optional()
      .describe("With register_plain_answer, when an earlier result of this conversation gave HRP's core: the first 16 " +
        "characters of its scope_sha256, as that result gave them, so the core is not sent again."),
    // Owner answer 482c: the same declaration with register_plain_answer. One that can't be used is not signed, and
    // never refuses a registration.
    health_question: z.unknown().optional().describe(HEALTH_QUESTION_DESCRIPTION),
  },
  review_research_contribution: {
    traditionPreview:traditionItemSchema.optional().describe("list_traditions: exact current public P-number to inspect."),
    traditionEdit:traditionEditSchema.optional().describe("label_traditions: revision, exact binding and one reviewed label set and/or comparison list."),
    tagCorrection: z.object({item:z.string().trim().toUpperCase().regex(/^[PF]-[1-9][0-9]{3,}$/u),
      topic_tags:z.unknown()}).strict().optional()
      .describe("With correct_tags: one publication or finding, its topic_tags list (or [] to clear)."),
    classificationSince: z.string().regex(/^\d{4}-\d{2}-\d{2}$/u).optional()
      .describe("With list_unplaced: list AI declarations since this UTC date, with reasons, suggestions, tags and dropped parts."),
    official_warnings: reviewerOfficialWarningsSchema.nullable().optional()
      .describe("edit_finding with the accepted finding's latest version: replace the declaration, or null to remove it; attribute reading and choosing separately. Review the finding first, then add the warnings."),
    rating: z.enum(ATLAS_CERTAINTIES).optional()
      .describe("edit_finding after acceptance only: the new rating the owner decided, with the public note."),
    ratingDecidedByOwner: z.literal(true).optional()
      .describe("With rating: true only after the owner personally chose this exact rating; never choose it yourself."),
    reviewPage: proposalPageCursorSchema.optional().describe("Copy proposalPage.nextCall exactly to read the next exact JSON fragment."),
    topicPrivacyReview: topicPrivacyReviewSchema.optional()
      .describe("move_publication: the calling AI's privacy reading for the exact publication and topic preview."),
    integrityReviews: z.array(publicationIntegrityAssessmentSchema).max(10).optional()
      .describe("accept_finding/edit_finding: exact-source and final-wording publication-integrity audits. Status or owner confirmation alone cannot establish claim usability."),
    sharedAnswerId: sharedAnswerIdSchema.optional()
      .describe("With read_shared_answer or delete_shared_answer: the ID list_shared_answers gave."),
    // Owner answers 229a and 231a: findings kept for AskRigor's research only.
    items: keepItemsInputSchema.optional()
      .describe("With keep_for_research or show_on_pages: P and F numbers, up to 100. With mark_challenge or " +
        "clear_challenge: P numbers, up to 100."),
    // Owner answer 229a: where items sit under Health.
    placements: placementsInputSchema.optional()
      .describe("With place_items: [{item, subcategory, also_in?}], 1 to 200 entries. Use a home key or null, and up to two extra keys from list_unplaced."),
    // Owner answer 229a: people's reports.
    reportState: z.enum(["received", "published", "held", "refused"]).optional()
      .describe("With list_reports: the state to list; received (the check's queue) by default."),
    report: z.string().trim().regex(/^[Rr]-[1-9][0-9]{3,}$/u).optional()
      .describe("With check_report or decide_report: the report, such as R-1001."),
    verdict: reportVerdictSchema.optional()
      .describe("With check_report or decide_report: {verdict, aiWarning?, reason?, subcategory?, research?}."),
    // The owner, 3 Nov: a problem's rows at a glance.
    glanceRow: glanceRowInputSchema.optional()
      .describe("With propose_glance_row: {subcategory, rowClass, what, result, comparison, followUp, limits, sources, namesAPerson}."),
    glanceRowId: glanceRowIdSchema.optional().describe("With show_glance_row or withdraw_glance_row: the row, such as G-1001."),
    glanceState: z.enum(["proposed", "shown", "withdrawn"]).optional()
      .describe("With list_glance_rows: the state to list; proposed by default."),
    // The owner, 6 Nov 2026: findings that challenge the usual view, with mark_challenge (items too, and with
    // clear_challenge).
    ...challengeMarkInputShape,
    // Atlas news, stage 1 (plan 2026-11-21-atlas-news-stage1.md): the day's payload, an item or every item, and a day.
    // news_day is checked by the day call itself, which names every problem.
    news_day: z.unknown().optional()
      .describe("With publish_news_day: the day's publish.json from the news check, unchanged."),
    news_number: newsNumberInputSchema.optional()
      .describe("With withdraw_news_item: an N-number, or all. With list_news_items: one N-number, read in full."),
    news_date: newsDateInputSchema.optional()
      .describe("With list_news_items: the day to list, YYYY-MM-DD."),
    // AskRigor#477 stage 2: research dossiers on the public Atlas.
    dossier: dossierNumberInputSchema.optional()
      .describe("With inspect_dossier, show_dossier, hold_dossier, take_down_dossier, accept_dossier, " +
        "show_dossier_naming_living_person, revise_dossier_importance, state_dossier_living_person or " +
        "read_dossier_privacy: the dossier's public number, such as D-1001."),
    dossierVersion: dossierVersionInputSchema.optional()
      .describe("With show_dossier, hold_dossier, take_down_dossier, accept_dossier, " +
        "show_dossier_naming_living_person, revise_dossier_importance, state_dossier_living_person or " +
        "read_dossier_privacy: the version; its newest by default."),
    dossierState: dossierStateInputSchema.optional()
      .describe("With list_dossiers: shown, held (the check's queue, by default), superseded, taken_down or erased."),
    dossierFinding: dossierFindingInputSchema.optional()
      .describe("With revise_dossier_importance: the finding's id in the dossier, such as f3."),
    dossierImportance: dossierImportanceInputSchema.optional()
      .describe("With revise_dossier_importance: the finding's new mark, decision_changing, important or context; a " +
        "new version of the copy gets it, with your reason."),
    dossierLivingPerson: dossierLivingPersonInputSchema.optional()
      .describe("With state_dossier_living_person: your own statement for a copy whose researching AI did not say " +
        "whether a claim names a living person, names_no_living_person or names_a_living_person; recorded once, with " +
        "who and when."),
    dossierOverrideConflicts: dossierOverrideConflictsInputSchema.optional()
      .describe("With show_dossier, accept_dossier, show_dossier_naming_living_person or revise_dossier_importance of " +
        "a shown copy: the shown dossiers, such as D-1002, whose findings AskRigor's conflict check read as " +
        "contradicting the copy's, in a pair with at least one important finding, or that it could not compare it " +
        "with; naming them all shows it anyway, recorded with who and when, up to 50 of them."),
    // Codex's fourth review of 17 Nov 2026 (P1s): the owner and the scheduled quick-answer test share one login, so a
    // showing says who acts.
    shown_by: z.enum(ATLAS_SHOWN_BY).optional()
      .describe("With show_on_pages, which needs it: owner when AskRigor's owner shows them, or quick_answer_test, " +
        "with quick_answer_verdict, when the quick-answer test does. With publish_cards, which needs it too: owner, " +
        "AskRigor's owner, the only one who publishes cards."),
    // Atlas Release B (Fable's recheck): the owner's notice to acknowledge.
    claimSource: claimSourceInputSchema.optional().describe("record_claim_source: P-number, exact sentence and 1–4 sources " +
      "with fixed name, HTTPS link, place, confirming words and exact part; remove_claim_source: P-number and sentenceKey. " +
      CLAIM_SOURCE_GUIDANCE + " list_claim_sources: omit claimSource for short rows; give publicationNumber for private detail, or copy the returned claimSourcePage.nextCall."),
    personNotice: personNoticeNumberSchema.optional()
      .describe("With ack_person_notice, which needs it: the notice's number, as list_person_notices gives it."),
  },
} satisfies Record<string, z.ZodRawShape>);

type LaterInputShape<Tool extends string> = Tool extends keyof typeof LATER_INPUT_SHAPES
  ? typeof LATER_INPUT_SHAPES[Tool] : {};

/** The same declaration extends strict runtime parsers while their published top-level schemas stay fixed. */
export function laterInputShape<Tool extends string>(tool: Tool): LaterInputShape<Tool> {
  return ((LATER_INPUT_SHAPES as Readonly<Record<string, z.ZodRawShape>>)[tool] ?? {}) as LaterInputShape<Tool>;
}

export const LATER_INPUTS_DESCRIPTION = "Inputs added since this app loaded its tools, named by AskRigor results or the loaded protocol; omitted otherwise.";
const laterInputsField = z.record(z.string(), z.unknown()).optional().describe(LATER_INPUTS_DESCRIPTION);

// These descriptions freeze today's values, independently of later runtime enum growth.
const OPEN_INPUT_ENUMS: Readonly<Record<string, { field: string; description: string }>> = Object.freeze({
  manage_research_access: { field: "action", description: "Research access action: inspect, accept_free_contributor, " +
    "activate_paid_private, revoke, register_plain_answer, set_plain_answer_note, set_detailed_lesson_reports, " +
    "set_findings_save, or another value an AskRigor result names." },
  review_research_contribution: { field: "action", description: "Review action: inspect, status, accept, reject, " +
    "list_findings, inspect_finding, accept_finding, edit_finding, reject_finding, withdraw_finding, link_findings, " +
    "forget_card, list_youtube_findings, move_youtube_findings, delete_youtube_findings, delete_all_youtube_findings, " +
    "list_publications, unpublish_finding, publish_cards, set_aside_cards, list_comments, hide_comment, show_comment, " +
    "remove_comment, stop_commenter, restore_commenter, set_picks, or another value an AskRigor result names." },
  submit_lesson_candidate: { field: "category", description: "Lesson category: missing_sources, conflicting_claims, " +
    "incomplete_research, evidence_weighting, community_corpus, tool_semantics, protocol_execution, privacy_or_safety, " +
    "usability, other, or another value an AskRigor result names." },
});

export function laterInputNames(tool: string): readonly string[] {
  return Object.keys(laterInputShape(tool));
}

/**
 * Enforcing HRP, stage 1 (design-v2 of 17 Nov 2026): the findings ledger and the writer's replies to its findings. Read
 * from the raw call (findings-ledger.ts), so any value parses here and every problem is a note. Later inputs of
 * finalize_research only for a call the ledger is active for (ASKRIGOR_FINDINGS_LEDGER on, and the caller among
 * ASKRIGOR_FINDINGS_LEDGER_ACCOUNTS); for any other they are unknown inputs, named as such, with guidance that lists
 * neither, exactly as before the ledger (Codex's sixth review of 17 Nov 2026, finding 3).
 */
export const FINDINGS_LEDGER_LATER_INPUTS = Object.freeze({
  findings_ledger: z.unknown().optional()
    .describe("When a finalize_research result gave findings_ledger: that value, unchanged, in this research's next " +
      "call."),
  finding_responses: z.unknown().optional()
    .describe("When a finalize_research result lists findings with ids: for each you won't fix, {id, response: " +
      "\"disputed\", reason} with a reason the reader will see; \"fixed\" or \"withdrawn\" (with passage, the words " +
      "withdrawn) count only when the next draft no longer gives the check that finding."),
} satisfies z.ZodRawShape);

export const EVIDENCE_MATCH_LATER_INPUTS = Object.freeze({
  evidence_match: evidenceMatchSchema.optional().describe(EVIDENCE_MATCH_GUIDE),
} satisfies z.ZodRawShape);

/** finalize_research's later inputs for a call, including the inputs of features active for it. */
export function finalizeResearchLaterShape(findingsLedger: boolean, evidenceMatch = false): z.ZodRawShape {
  return {
    ...laterInputShape("finalize_research"),
    ...(findingsLedger ? FINDINGS_LEDGER_LATER_INPUTS : {}),
    ...(evidenceMatch ? EVIDENCE_MATCH_LATER_INPUTS : {}),
  };
}

interface RuntimeInputOptions {
  /** Required when a connector's published shape is already permissive or relaxed. */
  schema?: z.ZodObject;
  /** A tool's existing normalization before validation against the extended runtime schema. */
  normalize?: (input: Record<string, unknown>) => unknown;
  /**
   * A tool that validates its own input and words its own problems (finalize_research's not_ready steps, the
   * contribution service's named problems) keeps doing so: "merges" passes the raw call on, with later_inputs, for
   * the tool's parser to merge with mergeLaterInputs; "validates" merges here and passes the merged call on unparsed.
   * ChatGPT shows an isError result without structuredContent only as "The tool failed internally" (2026-10-03 and
   * 2026-10-06), so those tools' own visible results must not be replaced by this wrapper's.
   */
  handler?: "merges" | "validates";
}

/**
 * A problem with a call's later_inputs, by path: a key left out ("dropped"), or, for a tool that keeps the usable keys, a
 * key given in both places whose later_inputs form was used ("replaced").
 */
export interface LaterInputProblem { path: PropertyKey[]; message: string; kind?: "dropped" | "replaced" | "kept" }

/**
 * Whether a call is marked findings_save, read from the raw call on its own (the review of 5 Nov 2026: a misspelt key
 * beside it once dropped every later input, the marker too, and a test run's card was saved), and the note it needs:
 * in later_inputs, at the top level, where an older app may put it, or in later_inputs sent as a JSON string (its
 * recheck). Only an explicit off reads as off: "off", in any case or separator, false, or a list of those such as
 * ["off"]. Any other value (true, "on") is not read as off, with a note that the account's setting decides: the owner's
 * own research must never lose a card because a model meant true as "save", as set_findings_save's true does (the third
 * check of 5 Nov 2026). Text that isn't JSON is not read for it; its envelope is dropped with its note, as any other.
 */
export function findingsSaveMarker(raw: unknown): { off: boolean; note?: string } {
  const object = (value: unknown): value is Record<string, unknown> =>
    value !== null && typeof value === "object" && !Array.isArray(value);
  if (!object(raw)) return { off: false };
  const values: unknown[] = [];
  let asText = false;
  if (Object.hasOwn(raw, "findings_save")) values.push(raw.findings_save);
  let later = raw.later_inputs;
  if (typeof later === "string") {
    try { later = JSON.parse(later); asText = true; } catch { later = undefined; }
  }
  if (object(later) && Object.hasOwn(later, "findings_save")) values.push(later.findings_save);
  else asText = false;
  const given = values.filter((value) => value !== undefined && value !== null);
  if (given.length === 0) return { off: false };
  const offWord = (value: unknown): boolean => value === false ||
    (typeof value === "string" && value.toLowerCase().replace(/[\s_-]+/gu, "") === "off");
  const explicit = (value: unknown): boolean => offWord(value) ||
    (Array.isArray(value) && value.length > 0 && value.length <= 10 && value.every(offWord));
  if (!given.every(explicit)) {
    return { off: false, note: "findings_save: not read as off. It only turns card saving off, with \"off\"; any other " +
      "value leaves the account's setting to decide." };
  }
  const exact = given.every((value) => typeof value === "string" && offWord(value));
  return {
    off: true,
    ...(asText ? { note: "findings_save: read as \"off\" from later_inputs given as text; give later_inputs as an " +
        "object, with findings_save \"off\"." }
      : exact ? {} : { note: "findings_save: read as \"off\"; give \"off\", its value." })
  };
}

/**
 * Owner answer 310a (15 Nov 2026): whether a finalize_research call leaves the check's AI readings to the app that
 * sends it, and the note it needs. The owner's runner makes the same three readings on the owner's Claude plan with
 * AskRigor's rubrics, and a dev account's check otherwise pays for the review on every call that carries the answer.
 * The owner, the same day: "this should be for all accounts"; the second reading is the one the server makes for every
 * account. Read from the raw call on its own, as findings_save is, in the same three places: in later_inputs, at the
 * top level, where the runtime input takes a later input too (the review of 15 Nov 2026: a mark there was accepted
 * and not read, so a dev account paid for the review it meant to leave out, untold), or in later_inputs sent as a
 * JSON string. Only the word caller, in any case, reads so, and every place that gives a value must say it: any other
 * value leaves the readings to AskRigor, with a note, so a mistyped value never drops a reading without the caller
 * knowing.
 */
export function aiReadingsMarker(raw: unknown): { caller: boolean; note?: string } {
  const object = (value: unknown): value is Record<string, unknown> =>
    value !== null && typeof value === "object" && !Array.isArray(value);
  if (!object(raw)) return { caller: false };
  const values: unknown[] = [];
  let asText = false;
  if (Object.hasOwn(raw, "ai_readings")) values.push(raw.ai_readings);
  let later = raw.later_inputs;
  if (typeof later === "string") {
    try { later = JSON.parse(later); asText = true; } catch { later = undefined; }
  }
  if (object(later) && Object.hasOwn(later, "ai_readings")) values.push(later.ai_readings);
  else asText = false;
  const given = values.filter((value) => value !== undefined && value !== null);
  if (given.length === 0) return { caller: false };
  const callerWord = (value: unknown): boolean => typeof value === "string" && value.trim().toLowerCase() === "caller";
  if (!given.every(callerWord)) {
    return { caller: false, note: "ai_readings: not read as caller. Only \"caller\" leaves the check's AI readings to " +
      "the app that sends the call; with any other value AskRigor makes its own." };
  }
  return {
    caller: true,
    ...(asText ? { note: "ai_readings: read as \"caller\" from later_inputs given as text; give later_inputs as an " +
        "object, with ai_readings \"caller\"." } : {})
  };
}

/** Whether a call is marked findings_save, as findingsSaveMarker reads it. */
export function findingsSaveOff(raw: unknown): boolean {
  return findingsSaveMarker(raw).off;
}

/**
 * Owner answer 493 1c (W55 point 5e, 10 Dec 2026): a source_reading entry left out for its shape (a field name the AI
 * guessed, say) gets the three right fields once, after its field notes, as a source line does (owner answer 237a).
 * Exact: the entry doesn't parse; no name is guessed.
 */
export const SOURCE_READING_SHAPE_NOTE = "source_reading: an entry was left out because of its shape. Give each entry " +
  "with these three fields and no others: source (a key source's id as key_sources gives it, or a link or source " +
  "marker exactly as answer_draft has it), reading (one of the readings named in the final-check step or the invalid-reading note), and quote (the answer's words " +
  "saying how it was read, copied from answer_draft).";
export function sourceReadingShapeNote(given: unknown): string | undefined {
  return given !== undefined && (!Array.isArray(given) ||
    given.some((entry) => !sourceReadingQuoteSchema.safeParse(entry).success)) ? SOURCE_READING_SHAPE_NOTE : undefined;
}

/**
 * The later inputs whose top-level form a final check falls back to when their later_inputs form doesn't parse (the
 * recheck of 5 Nov 2026): ones the check only reads, whose older form is harmless. Anything saved or published, a
 * findings card above all, never falls back (the third check of 5 Nov 2026: a corrected card's unusable later form gave
 * way to the out-of-date top-level card, which was saved): its later form is read, and a card that doesn't parse is
 * kept privately, with its note, as before.
 */
export const TOP_LEVEL_FALLBACK_INPUTS: ReadonlySet<string> = new Set(["source_reading", "name_forms", "key_name",
  "search_coverage"]);

/**
 * Merges a call's later_inputs into its top-level inputs. A key the later shape declares (a new input, or a newer form
 * of a published one) is merged; any other key is a problem: a published top-level input belongs at the top level, and
 * an unknown key is named with the tool's later inputs. By default any problem leaves every later input out, and the
 * wrapper refuses the call. A tool that words its own result keeps the usable keys (keepUsable): it drops only the bad
 * ones, and a key given at the top level too takes its later_inputs form, the newer one, each named in a problem (the
 * review of 5 Nov 2026: one misspelt key lost a final check's source_reading and its test marker).
 */
export function mergeLaterInputs(
  tool: string,
  raw: unknown,
  topLevel: ReadonlySet<string>,
  laterShape: z.ZodRawShape = laterInputShape(tool),
  { keepUsable = false, fallback = new Set<string>() }: { keepUsable?: boolean; fallback?: ReadonlySet<string> } = {},
): { input: unknown; problems: LaterInputProblem[] } {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw) || !Object.hasOwn(raw, "later_inputs")) {
    return { input: raw, problems: [] };
  }
  const { later_inputs: later, ...own } = raw as Record<string, unknown>;
  const envelope = laterInputsField.safeParse(later);
  if (!envelope.success) {
    return { input: own, problems: envelope.error.issues.map((issue) =>
      ({ path: ["later_inputs", ...issue.path], message: issue.message, kind: "dropped" as const })) };
  }
  const additions = envelope.data ?? {};
  const names = Object.keys(laterShape);
  const merged: Record<string, unknown> = { ...own };
  const problems = Object.keys(additions).flatMap((key): LaterInputProblem[] => {
    const path = ["later_inputs", key];
    if (Object.hasOwn(laterShape, key) && key !== "later_inputs") {
      merged[key] = additions[key];
      if (!Object.hasOwn(own, key)) return [];
      if (!keepUsable) {
        return [{ path, kind: "dropped", message: `${key} is also given at the top level; each input may be given only once.` }];
      }
      // The recheck of 5 Nov 2026: a later form that doesn't parse beside a top-level one that does keeps the top-level
      // form, rather than losing a valid declaration to an unusable one, for an input whose older form is harmless
      // (fallback); anything saved or published keeps its later form (the third check of 5 Nov 2026).
      const schema = laterShape[key]!;
      if (fallback.has(key) && !z.safeParse(schema, additions[key]).success && z.safeParse(schema, own[key]).success) {
        merged[key] = own[key];
        return [{ path, kind: "kept", message: `${key} is given both at the top level and in later_inputs, and its ` +
          "later_inputs form doesn't parse: its top-level form is used." }];
      }
      return [{ path, kind: "replaced", message: `${key} is given both at the top level and in later_inputs: its ` +
        "later_inputs form, the newer one, is used." }];
    }
    return [topLevel.has(key)
      ? { path, kind: "dropped", message: `${key} is a published top-level input of ${tool}; give "${key}" at the top level.` }
      : { path, kind: "dropped", message: `Unknown later input ${JSON.stringify(key)} for ${tool}. Its later inputs: ` +
        `${names.join(", ") || "none"}.` }];
  });
  return { input: keepUsable || problems.length === 0 ? merged : own, problems };
}

/**
 * The SDK sees a permissive parser with the exact published JSON. The wrapper merges the envelope, then validates
 * against the original runtime object extended by its later shape, unless the tool validates its own input
 * (RuntimeInputOptions.handler). The optional arguments support isolated evolution tests and tools with separate
 * published schemas; production later shapes come from the map above.
 */
export function withLaterInputs(
  tool: string,
  inputSchema: unknown,
  execute: ResearchOperationHandler,
  laterShape: z.ZodRawShape = laterInputShape(tool),
  runtime: RuntimeInputOptions = {},
): { inputSchema: z.ZodObject; publishedInputSchema: z.ZodObject; runtimeSchema: z.ZodObject; execute: ResearchOperationHandler } {
  const original = inputSchema instanceof z.ZodObject ? inputSchema : z.object(inputSchema as z.ZodRawShape);
  const published = z.toJSONSchema(original, { target: "draft-7", io: "input" }) as ConnectorJsonSchema;
  const properties = { ...published.properties };
  const openEnum = OPEN_INPUT_ENUMS[tool];
  if (openEnum !== undefined) properties[openEnum.field] = { type: "string", description: openEnum.description };
  const topLevel = new Set([...Object.keys(properties), "later_inputs"]);
  const { $schema: _draft, ...laterPublished } = z.toJSONSchema(laterInputsField, { target: "draft-7", io: "input" });
  const publication = original.safeExtend({ later_inputs: laterInputsField }).meta({
    ...published, additionalProperties: published.additionalProperties,
    properties: { ...properties, later_inputs: laterPublished },
  });
  const input = permissiveConnectorInputSchema(z.toJSONSchema(publication, { target: "draft-7", io: "input" }) as ConnectorJsonSchema);
  const runtimeSchema = (runtime.schema ?? original).safeExtend({ ...laterShape, later_inputs: laterInputsField });
  return {
    inputSchema: input,
    publishedInputSchema: publication,
    runtimeSchema,
    execute: async (supplied, extra) => {
      const ordinary = withoutResearchRecordInputs(supplied);
      const classification = tool === "save_research_findings" ? splitAtlasClassificationCall(ordinary) : undefined;
      const warnings = tool === "save_research_findings"
        ? withoutNewOfficialWarningsInCall(classification?.input ?? ordinary) : undefined;
      const raw = warnings?.input ?? classification?.input ?? ordinary;
      if (runtime.handler === "merges") return execute(raw, extra);
      if (tool === "fetch_clinical_trial") {
        for (const field of ["outcomes", "events", "organ_system", "term_contains", "from"])
          if (Object.hasOwn(raw, field)) return inputError([field + ": give this input only in later_inputs."]);
        const later = raw.later_inputs as Record<string, unknown> | undefined;
        if (later?.outcomes !== undefined && later.events !== undefined)
          return inputError(["Select either outcomes or events, not both."]);
        if ((later?.organ_system !== undefined || later?.term_contains !== undefined) && later.events === undefined)
          return inputError(["Select events with organ_system or term_contains."]);
      }
      if (tool === "continue_open_full_text" && Object.hasOwn(raw, "study_checks")) {
        return inputError(["Give study_checks only in later_inputs."]);
      }
      if ((tool === "acquire_open_full_text" || tool === "continue_open_full_text") && Object.hasOwn(raw, "table_figures")) {
        return inputError(["Give table_figures only in later_inputs."]);
      }
      if (tool === "manage_research_access") {
        for (const field of ["keepFailedSearches", ...(Object.hasOwn(laterShape,"learn_from_conversation") ? ["learn_from_conversation"] : []), ...(Object.hasOwn(laterShape, "answer_layout") ? ["answer_layout"] : []), "confirmRecordDeletion", "ownerDossier", "answerPreferences", "preferencesConfirmation"]) {
          if (Object.hasOwn(raw, field)) return inputError([`${field}: give this input only in later_inputs.`]);
        }
      }
      if (tool === "review_research_contribution") {
        for (const field of ["traditionPreview", "traditionEdit"]) {
          if (Object.hasOwn(raw, field)) return inputError([field + ": give this input only in later_inputs."]);
        }
      }
      // The ordinary audit on the wire must retain its original contract. A review can carry the map separately.
      if (tool === "validate_review_method_audit" && Object.hasOwn(raw, "review_decision_map")) {
        return inputError(["review_decision_map: give it only in later_inputs.review_decision_map."]);
      }
      const mapName = tool === "validate_study_method_audit" ? "analysis_decision_map" :
        tool === "validate_review_method_audit" ? "review_decision_map" : undefined;
      if (mapName && raw.audit && typeof raw.audit === "object" && Object.hasOwn(raw.audit, mapName)) {
        const scope = mapName === "analysis_decision_map" ? "individual_study" : "review_synthesis";
        return inputError([`audit.${mapName}: ` + (mapName === "review_decision_map"
          ? "send the map in later_inputs.review_decision_map with the ordinary audit. "
          : "send the complete audit only in later_inputs.audit. ") +
          `For material choices, include ${mapName} with map_version "1.0", scope "${scope}", targets, ` +
          "decision_nodes, constraints, pipelines, results_matrix, dependence_assessment, validation_manifest " +
          "and universe_coverage. Link result rows by target_id and pipeline_id. Give analyst_provenance and " +
          "cite blocks from this document. Omit the map for a routine audit."]);
      }
      const { input, problems } = mergeLaterInputs(tool, raw, topLevel, laterShape);
      if (problems.length > 0) {
        // The discovery menu used to teach this input ambiguously. Do not execute a reading with it, but
        // inspect the remaining input shape so the caller can repair all shape problems in one retry.
        if ((tool === "audit_youtube_video_community" || tool === "read_forum_thread") &&
            problems.some(({ path }) => path.length === 2 && path[0] === "later_inputs" && path[1] === "discovery")) {
          const { discovery: _discovery, ...remaining } = raw.later_inputs as Record<string, unknown>;
          const retry = mergeLaterInputs(tool, { ...raw, later_inputs: remaining }, topLevel, laterShape, { keepUsable: true });
          const checked = runtimeSchema.safeParse(runtime.normalize === undefined ? retry.input : runtime.normalize(retry.input as Record<string, unknown>),
            { reportInput: true });
          const otherProblems = [
            ...retry.problems.map(({ path, message }) => `${issuePath(path)}: ${message}`),
            ...(checked.success ? [] : issueProblems(checked.error.issues, [], new Set(Object.keys(remaining)))),
          ];
          return inputError(["later_inputs.discovery: Leave discovery out and call again; it marks searches, not thread reads or video audits. " +
            (otherProblems.length === 0 ? "No other input shape problem was found." : "Correct the other input problems below too."),
            ...otherProblems]);
        }
        return inputError(problems.map(({ path, message }) => `${issuePath(path)}: ${message}`));
      }
      const merged = input as Record<string, unknown>;
      if (tool === "validate_review_method_audit" && Object.hasOwn(merged, "review_decision_map")) {
        const { audit, review_decision_map: map } = merged;
        if (audit === null || typeof audit !== "object" || Array.isArray(audit)) {
          return inputError(["later_inputs.review_decision_map: give the ordinary review audit too."]);
        }
        if (Object.hasOwn(audit, "review_decision_map")) {
          return inputError(["later_inputs.review_decision_map: the map is also given inside the audit; give it only once."]);
        }
        merged.audit = { ...audit, review_decision_map: map };
        delete merged.review_decision_map;
      }
      if (runtime.handler === "validates") return execute(merged, extra);
      const later = raw.later_inputs;
      const additions = new Set(later !== null && typeof later === "object" ? Object.keys(later) : []);
      const parsed = runtimeSchema.safeParse(runtime.normalize === undefined ? merged : runtime.normalize(merged),
        { reportInput: true });
      if (!parsed.success) {
        const issues = parsed.error.issues;
        if (tool === "save_research_findings" &&
            issues.some(({ path }) => path.length === 1 && path[0] === "finalization_receipt")) {
          // A receipt is signed. Never suggest lengthening or shortening it. Keep the original error envelope
          // for text-only clients and a valid refusal for clients enforcing the published save result schema.
          const consentMissing = issues.some(({ path }) => path[0] === "user_consent");
          const remaining = issues.filter(({ path }) => path[0] !== "finalization_receipt" && path[0] !== "user_consent");
          const recovery = "finalization_receipt: a signed receipt is required. " + (consentMissing
            ? "user_consent: do not attempt a save without permission for this card." : FINDINGS_RECEIPT_RECOVERY);
          return {
            ...inputError([
              recovery,
              ...issueProblems(remaining, [], additions, true),
            ]),
            structuredContent: { status: "card_not_checked", retryable: false, reason_code: "invalid_request", recovery_guidance: recovery },
          };
        }
        const correction = inputCorrection(tool, runtimeSchema, issues);
        return inputError(issueProblems(issues, [], additions, correction !== undefined), correction);
      }
      // The audit repeats the words in the form actually supplied, not the
      // shape of the merged parser output or the client's advertised list.
      const nextExtra = tool === "audit_youtube_video_community" && !Object.hasOwn(raw, "comment_search_words") &&
        additions.has("comment_search_words") ? { ...extra, youtubeAuditWordsInLaterInputs: true } : extra;
      const result = await execute(classification?.entries.length ? { ...parsed.data, atlasClassificationEntries: classification.entries } : parsed.data, nextExtra);
      if (warnings?.omitted) {
        if (result.structuredContent?.reason_code === "card_changed") {
          const old = "Restore the exact checked card and its matching valid finalization_receipt in save_research_findings. " +
            "If the changed card is intended, check it first with finalize_research and obtain permission for that card.";
          const next = OFFICIAL_WARNINGS_RECHECK + " Obtain permission for the changed card.";
          const recovery = result.structuredContent.recovery_guidance;
          if (typeof recovery === "string") result.structuredContent.recovery_guidance = recovery.replace(old, next);
          result.content = result.content.map(block => block.type === "text" ? guidanceText(block.text.replace(old, next)) : block);
        } else {
          result.content.push(guidanceText(OFFICIAL_WARNINGS_OMITTED));
        }
      }
      return result;
    },
  };
}

function issuePath(parts: readonly PropertyKey[]): string {
  return parts.reduce<string>((text, part) => typeof part === "number"
    ? `${text}[${part}]` : `${text}${text ? "." : ""}${String(part)}`, "") || "(input)";
}

function correctionForIssue(issue: z.core.$ZodIssue): string {
  if (issue.code === "invalid_value") {
    const values = issue.values.map((value) => typeof value === "string" ? JSON.stringify(value) : String(value));
    return `Invalid option: expected one of ${values.join(", ")}. Choose an accepted value.`;
  }
  if (issue.code === "invalid_type") {
    return issue.input === undefined ? `This field is required. Supply a ${issue.expected}.`
      : `Expected type ${issue.expected}. Supply a value of the expected type.`;
  }
  if (issue.code !== "too_big" && issue.code !== "too_small") return issue.message;

  const lower = issue.code === "too_small";
  const measure = issue.origin === "string" ? " characters" : issue.origin === "array" || issue.origin === "set" ? " items" : "";
  const bound = lower ? issue.minimum : issue.maximum;
  const relation = issue.exact ? "exactly" : lower
    ? issue.inclusive === false ? "more than" : "at least"
    : issue.inclusive === false ? "fewer than" : "at most";
  const correction = issue.origin === "string" ? lower ? "Lengthen this text." : "Shorten this text."
    : measure === " items" ? lower ? "Add items to this collection." : "Remove items from this collection."
    : "Use a value within the indicated limit.";
  return `Expected ${relation} ${bound}${measure}. ${correction}`;
}

function issueProblems(issues: readonly z.core.$ZodIssue[], prefix: PropertyKey[] = [], later = new Set<string>(),
  hideUnknownKeys = false): string[] {
  return issues.flatMap((issue) => {
    const path = [...prefix, ...issue.path];
    if (issue.code === "invalid_union") return issue.errors.flatMap((branch) => issueProblems(branch, path, later, hideUnknownKeys));
    // A misplaced category or query may itself have been sent as an object key. Both the issue message and its
    // usual path would repeat that key. Keep naming the known container and the missing field separately.
    if (hideUnknownKeys && issue.code === "unrecognized_keys") return [issuePath(path) + ": Remove unrecognized fields."];
    const paths = issue.code === "unrecognized_keys" ? issue.keys.map((key) => [...path, key]) : [path];
    return paths.map((parts) => {
      if (later.has(String(parts[0]))) parts = ["later_inputs", ...parts];
      return `${issuePath(parts)}: ${correctionForIssue(issue)}`;
    });
  });
}

/**
 * These two refusals fit their retained output schemas with an honest status and no receipt. Select by the
 * validator's path components, never by a message or a submitted key. Do not serialize an issue: it includes input.
 */
function inputCorrection(tool: string, runtime: z.ZodObject, issues: readonly z.core.$ZodIssue[]) {
  if (tool === "submit_lesson_candidate") {
    const category = issues.find((issue) => issue.path.length === 1 && issue.path[0] === "category");
    if (category?.code === "invalid_value") {
      return { status: "invalid_input", ok: false, retryable: false,
        error: { code: "invalid_input", field: "category", allowed_values: category.values,
          message: "category: " + correctionForIssue(category) } };
    }
  }
  if (tool !== "acquire_open_full_text") return undefined;
  const query = issues.find(({ code, path }) => path[0] === "public_copy_search" &&
    (code === "invalid_type" || code === "too_small" || code === "too_big") &&
    (path.length === 1 || (path[1] === "queries" && (path.length === 2 || (path.length === 3 && typeof path[2] === "number")))));
  if (query === undefined) return undefined;
  // A validator issue gives just the bound that failed. Read both from the runtime contract, before any surface
  // omits limits from its declaration. A text item can fail even when the collection has an acceptable size.
  const schema = z.toJSONSchema(runtime, { target: "draft-7", io: "input" }) as ConnectorJsonSchema;
  const limits = schema.properties?.public_copy_search?.properties?.queries;
  if (!limits?.items) return undefined;
  return { status: "invalid_input", ok: false, discovery_attempts: [],
    error: { code: "invalid_input", field: "public_copy_search.queries",
      min_items: limits.minItems, max_items: limits.maxItems,
      item_min_length: limits.items.minLength, item_max_length: limits.items.maxLength,
      message: issuePath(query.path) + ": " + correctionForIssue(query) } };
}

function inputError(problems: string[], correction?: ReturnType<typeof inputCorrection>): CallToolResult {
  // Some clients show only the original error text and replace the structured result with a generic code.
  const error = { code: "invalid_input", ...correction?.error, message: problems.join("\n") };
  return {
    isError: true,
    _meta: { "askrigor/errorCode": "invalid_input" },
    // SDK clients check even error results against the published output schema.
    ...(correction === undefined ? {} : { structuredContent: correction }),
    content: [{ type: "text", text: JSON.stringify({ ok: false, error, problems }) }],
  };
}
