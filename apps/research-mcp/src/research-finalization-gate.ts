import { screenFindingsText, terminalFindingsPrivacyReason } from "./findings/text-screen.js";
import { FILE_ONLY_FINDINGS_GUIDANCE, cardAmbiguousCountProblem, COUNT_FORM_GUIDANCE, STUDY_FIGURE_GUIDANCE, invalidSourceIsPrivate, LIBRARY_HOUSEKEEPING_GUIDANCE, PRIVACY_OMISSION_GUIDANCE, TERMINAL_PRIVACY_GUIDANCE, recordIdentifierLinkProblem } from "./findings/card-reminder.js";
import { checkResearchRequest, researchRequestDigest, researchRequestCandidateSchema, researchRequestOfferSchema, RESEARCH_REQUEST_CONSENT } from "./atlas/research-request-contract.js";
import { sourceFirstIdDigest } from "./source-first.js";
import { USER_FILE_READING, userFileDepthSchema, userFileReadingSchema, userFileReadingWords, type UserFileReading }
  from "./user-file-reading.js";
import { visualDepth } from "./actions/visual-audit.js";
import { BUG_REPORT_MECHANISM } from "./lessons/connector-tool.js";
import { keySourcesSchema, KEY_SOURCE_STATUSES, READ_DEPTH_VALUES, TARGET_MATCHES } from "./key-source.js";
export { OTHER_ROUTE_VALUES, READ_DEPTH_VALUES, TARGET_MATCHES } from "./key-source.js";
import { checkStudyFunding, fundingRecommendationsSchema, FUNDING_STATUSES, isFundingLimit, needsFullFundingRead,
  signedFundingFlags, trialRegistryQueryDigest } from "./study-funding.js";
import { senseCheckResultSchema } from "./sense-check.js";
import {
  HEALTH_QUESTION_AGAIN_NOTE, HEALTH_QUESTION_NOT_USED, OUTSIDE_HEALTH_BIOMEDICAL_NOTE, OUTSIDE_HEALTH_CHANGED_NOTE,
  OUTSIDE_HEALTH_SAFETY_NOTE_END, OUTSIDE_HEALTH_SAFETY_NOTE_START, usableHealthQuestion,
} from "./health-declaration.js";
import {
  EVIDENCE_MATCH_LATER_INPUTS, FINDINGS_LEDGER_LATER_INPUTS, finalizeResearchLaterShape, findingsSaveMarker, findingsSaveOff, laterInputShape,
  mergeLaterInputs, SOURCE_READING_SHAPE_NOTE, sourceReadingShapeNote, withoutRetiredBalance, TOP_LEVEL_FALLBACK_INPUTS
} from "./later-inputs.js";
import { sourceIdentifierOf } from "./atlas/page-data.js";
import { atlasReuseSchema, checkAtlasReuse, atlasSourceDigest, checkedAtlasSources } from "./atlas/reuse.js";
import { dossierYouTubeSources, type YouTubeSource } from "./findings/dossier-youtube.js";
import { RESEARCH_DOSSIER_CARD_SENTENCE, researchDossierDispositionSchema } from "./findings/dossier-disposition.js";
import { preventingRuleSchema } from "./protocol-rule-names.js";
import { rule, joinRules, ruleText, ruleParts, type RuleInput, type CheckRule } from "./check-rules.js";
import { buildCheckReport, checkReportSchema, issueCheckReportToken, type ReportReceipt } from "./check-report.js";
import { reportValueCheck } from "./check-report-values.js";
import { REPORT_PROTOCOL_VERSIONS } from "./check-report-vocabulary.js";
import { askrigorBuildCommitFromEnv, officialWarningsEnabledFromEnv } from "./config.js";
import { OFFICIAL_WARNINGS_OMITTED, withoutNewOfficialWarningsInCall } from "./findings/official-warnings-switch.js";
import type { RunningVersions } from "./version.js";
import { createHash, createHmac } from "node:crypto";
import { COMPLETE_CHECKS_TIP, FIRST_PASS_LIMIT, repeatPassNote, SOURCE_LINE_SHAPE_NOTE } from "./final-check-messages.js";
import { FULL_RESEARCH_CONTINUE, FULL_RESEARCH_RESTORE, MAX_FULL_RESEARCH_ACTIONS, fullResearchNextSchema,
  type FullResearchWork } from "./full-research.js";
import { findingWork, openWorkList, unconfirmedTasks } from "./open-work.js";
import { communityReadingNotes } from "./community-reading.js";
import { HRP_CORE_CLAIM, HRP_CORE_NOT_SHOWN } from "./hrp-core.js";
import { significanceLanguageNotes, significanceMentions } from "./significance-language-lint.js";
import { communityLeadVideo, leadKey, leadPhrase, readCommunityLeads } from "./community-leads.js";
import { reviewOpenDiscovery } from "./open-discovery.js";
import { reviewResearchCoverage } from "./research-coverage.js";
import { evidenceMatchNotes } from "./claim-evidence-match.js";
import { ABSENCE_SWEEP_RULES, nameFormInQuery, sameName } from "./absence-searches.js";
import {
  answerReadingRule, DECLARABLE_WITHOUT_RECEIPT, declarableReading, deepestRead, deepestShown, identifierShown,
  judgeSourceReading,
  LINKED_READINGS_SHOWN, linkedReading, linkedReadingCheckSchema, readingShown, receiptReadings, sourceReadingCheckSchema,
  verifiedAnswerReading, type AnswerReading, type LinkedReadingCheck, type ShownReading, type SourceReadingCheck,
  type SourceReadingQuote
} from "./source-reading.js";
import { readingSummarySchema, researchReadingSummary, registryBylineCue, searchRecords } from "./reading-summary.js";
import { checkOwnAccountReadings, ownReadingOutputSchema, type LinkRecord, type OwnReadingOutput }
  from "./own-account-readings.js";
import { sourceLinkProse } from "./source-link-prose.js";
import { isOwnReading, otherToolRead, receiptsShowSourceContent, sourceReadingRule } from "./source-reading.js";
import { parseVideoReference } from "./gemini-video-tool.js";
import {
  comparisonSentenceNote, comparisonSentenceSchema, comparisonVerb, comparisonWorkParts, joinedParts, ownTextSentence,
  sentenceInSuppliedCopyNote, sentenceMissingNote, sentenceWithoutStudyNote, SHOWN_SENTENCES_SAY, shownSentenceLine,
  type ComparisonReadings, type ComparisonSentenceLookup, type ComparisonSentenceRequest, type ComparisonSentenceText, type ShownSentence
} from "./closing-comparison.js";

import type { QuoteEvidence, QuoteTextOrigin } from "./source-lines.js";

import { z } from "zod";
import { droppedInputNotes, inputPath, salvageFinalizeInput } from "./salvage-finalize-input.js";
import { decodedDoi, doiFromInput, doiUrl, escapedDoi, normalizeProductName, productNameOccurs } from "@askrigor/sources";

import {
  ADMINISTRATION_ROUTES,
  EVIDENCE_ROUTE_WORDS,
  USE_ROUTE_WORDS
} from "./administration-routes.js";
import {
  CARRIED_STATE_TOO_LARGE, carriedStateSchema, issueCarriedState, publishedCarriedStateSchema, researchPlanSchema,
  TURN_NOTES_KEPT,
  userObservationSchema, verifyCarriedState, type CarriedState
} from "./carried-state.js";
import { analysesSavedSchema } from "./analysis-staging.js";
import { binaryContrast, binaryGroups, figureShown, withoutEndPunctuation } from "./binary-results.js";
import { cardFieldProblems, type AnswerFigure } from "./findings/card-fields.js";
import {
  permissiveConnectorInputSchema,
  relaxedConnectorInputSchema,
  strictConnectorInputSchema,
  type ConnectorJsonSchema
} from "./connector-input-schema.js";
import {
  displayedProse, LINK_CLOSE, LINK_OPEN, LINK_TARGET, linkTargets, visibleText, visibleTextWithLinkEdges
} from "./displayed-prose.js";
import {
  advanceCheckRound,
  checkDeltaSchema,
  checkDeltaText,
  compareCheckRound,
  CHECK_ROUND_LIMIT,
  ROUND_TOKEN_MAX_CHARACTERS,
  readCheckRound,
  roundBinding,
  skipFollowUpOnRetry,
  stoppedCheckBugReport,
  turnPassedBefore,
  warningSignLookSettledBefore,
  type CheckStep
} from "./check-rounds.js";
import { repairPlan, repairPlanSchema, type AdvisoryAction, type RepairAction } from "./finalization-repairs.js";
import {
  WARNING_SIGN_LOOK_NOT_READ, WARNING_SIGN_LOOK_STEP, readWarningSignLook, withoutWarningSignLook
} from "./warning-sign-look.js";
import { NEXT_STEP_KINDS, type NextStepKind } from "./next-step-kinds.js";
import {
  toolListNoticeRule, toolListVersionDescription, toolListVersionOrUndefined, toolListVersionSchema
} from "./tool-list-currency.js";
import type { MeaningJudgeSource, MeaningJudgment } from "./meaning-judge.js";
import {
  quoteShown, sourceLineCheckSchema, sourceLineMissing, sourceLineNotes, sourceLineSchema,
  type SourceLineDocument, type SourceLineLookup, type SourceLineRequest
} from "./source-lines.js";
import {
  checkStudyMap, readStudyMap, studyMapCheckSchema,
  type CheckedStudyMap, type StudyMapCheck, type StudyMapLookup, type StudyMapRequest, type StudyMapRequests
} from "./study-map.js";
import type { SecondReaderFinding, SecondReaderKind } from "./second-reader.js";
import {
  checkFindingsSchema, findingItem, findingsLedger, type FindingChecker, type FindingsLedgerParams, type FindingsLedgerResult,
  type ObservedFinding, type RememberedLedger
} from "./findings-ledger.js";
import { extractUnsignedNumbers, includesAbsoluteNumber } from "./unicode-numbers.js";
import {
  findingsAndMapSaveOffer,
  findingsCardDigest,
  findingsCardSchema,
  cardTexts,
  OFFICIAL_WARNINGS_REQUEST, officialWarningsCardSchema,
  findingsSaveOffer,
  FINDINGS_PRIVACY_PROBLEMS,
  heldByCardFields,
  isYouTubeVideoId,
  isSourceIdentifier,
  namedVideoIdOf,
  PUBLIC_VALUE_SCOPES,
  screenFindingsCard,
  signedFindingBases,
  signedNamedVideos,
  verifiedWorkPhrase,
  type FindingsCard,
  type VerifiedBasis,
  type VerifiedWork
} from "./findings/card.js";
import {
  FORUM_PAGE_CHARACTERS_PER_PERSON,
  researchBehindProblems,
  signedBackingClaims,
  signedReadingClaims,
  signedThreadCommunities,
  signedThreadLinks,
  type BackingLookup,
  type ResearchBehindContext,
  type SourceFigures,
  type SourceReading
} from "./findings/research-behind.js";
// How two links to one thread compare, and the digest a forum_thread_read receipt signs: kept apart, so the save reads them too.
import { comparableUrl, forumPageDigest, forumSiteDigest, forumThreadDigest, isSignedSubreddit, NON_THREAD_PARAMETER } from "./forum-thread-links.js";
import {
  discoveryQueryDigest,
  issueResearchReceipt,
  RESEARCH_RECEIPT_MAX_AGE_MS,
  RESEARCH_RECEIPT_MAX_CHARACTERS,
  RESEARCH_RECEIPT_KINDS,
  readPages,
  receiptIssueOrder,
  researchTargetDigest,
  roundUnreadPages,
  verifyResearchReceipt,
  type ResearchReceiptKind,
  type ResearchReceiptRejection
} from "./research-receipts.js";
import { claimCoverageNotes, extractedClaimIds, videoReadingLimits } from "./claim-coverage.js";
import { documentaryEvidenceNotes } from "./documentary-evidence.js";
import { SAFETY_LIMIT_FOR_JUDGE, isSafetyLimit, reviewSafetyLimits, withoutSafetyLimits } from "./safety-limits.js";
import { untraceableCitationNote } from "./citation-markers.js";
import type { NewsCard } from "./news/card.js";
import { signedNewsClaims } from "./news/claims.js";
import type { NewsLine, NewsLineLookup, NewsLineRequest, NewsWebPage } from "./news/web-page.js";
import { newsStagingSchema } from "./news/staging.js";
import { AuditLimitsByStudy, auditLimitReasonsSchema, reviewAuditLimits } from "./audit-limits.js";

/**
 * Server-side completion gate for MCP research (finalize_research).
 *
 * The model passes the research receipts it received, the research target,
 * and its declarations: whether community evidence was researched, whether
 * the answer compares treatments, and which studies it depends on. Discovery
 * and coverage receipts sign a digest of their research target, so only the
 * research done for this target counts. Only the five named integrity checks create blocking next steps.
 * Other diagnostics are notes; material limits remain available independently of the draft's wording.
 * Completion claims therefore rest on server-issued receipts rather than on
 * the model's own account, which is what the prose gates used to ask for.
 */

// Owner answers 193a and 195 (29 October 2026): only these checks may hold an answer back. Owner answer 217b (2 November
// 2026) adds the sixth: a plain answer registered before the research is compared with the answer, claim by claim, so
// the note showing how the answer differs from a quick one is always there.
export const FINAL_CHECK_BLOCKING_RULES = [
  "source_provenance", "read_depth", "numbers", "harm_screen", "retractions", "plain_answer_comparison", "funding"
] as const;
type FinalCheckBlockingRule = typeof FINAL_CHECK_BLOCKING_RULES[number];

// A blocker and the kind of work it requires are separate from the caller's choice of how to do it.
function requiredRepair(rule: FinalCheckBlockingRule, kind: NextStepKind): RepairAction {
  switch (rule) {
    case "source_provenance": return kind === "research" ? "recover_source_receipt_or_look_up" : "correct_source_link";
    case "read_depth": return kind === "answer_draft" ? "correct_source_reading" : "check_read_depth";
    case "numbers": return "check_numbers";
    case "harm_screen": return "assess_and_search_named_harms";
    case "retractions": return "revise_retracted_statement";
    case "plain_answer_comparison": return "compare_plain_answer";
    case "funding": return "declare_study_funding";
  }
}

const youtubeVideoIdSchema = z.string().regex(/^[A-Za-z0-9_-]{11}$/u);
const communityPlatformSchema = z.enum([
  "youtube", "reddit", "forum", "facebook", "telegram", "discord", "patient_organization", "review_site", "other"
]);
const communityFindingText = z.string().trim().min(1).max(800);
// How the reviews read on a review site were chosen (HRP ReviewCorpusSelectionAndCounts;
// the Forum Signal Module's review_platforms receipt lists the same values). The first
// four are frames not chosen by outcome; the others show which experiences exist, not
// how common each is, so the answer says so in the words below.
export const REVIEW_SELECTIONS = [
  "all", "condition_mentions", "most_recent", "random_or_stratified", "top_ranked", "outcome_keyword", "other_partial"
] as const;
const PARTIAL_REVIEW_SELECTIONS: ReadonlyMap<string, string> = new Map([
  ["top_ranked", "the ones the site ranks first"],
  ["outcome_keyword", "found by searching for outcomes"],
  ["other_partial", "a partial set"]
]);
// How the threads read in a community were chosen (HRP
// DirectionLabelsNeedOutcomeNeutralSelection; lesson #27 by owner question 92),
// with the same partial frames and words as reviews.
export const THREAD_SELECTIONS = [
  "all_found", "most_recent", "random", "top_ranked", "outcome_keyword", "other_partial"
] as const;
const PARTIAL_THREAD_SELECTIONS: ReadonlyMap<string, string> = new Map([
  ["top_ranked", "the ones ranked first"],
  ["outcome_keyword", "found by searching for outcomes"],
  ["other_partial", "a partial set"]
]);
// The answer's own words for a finding, copied from answer_draft: the gate
// checks that the answer shows them, which works in any language, and leaves
// whether they report the finding to the model that wrote both.
const answerQuote = z.string().trim().max(1_000);
const ANSWER_QUOTES_DESCRIPTION = "With answer_draft: the answer's sentence(s) that report each finding, copied from " +
  "it; one may serve several.";

export const FINALIZE_RESEARCH_CONTRACT = "2026-10-07";
// A chat keeps its own copy of the tool list, so a field added in a release can be missing from it. When a required
// declaration is missing, next_steps names the way out once instead of looping (UDA lane item
// 2026-10-07-finalizer-must-not-require-unexposed-schema-fields).
// Owner request (2026-10-22): the user is told, since only the user can refresh the app's copy of the tools.
// When the call sends the version its tool list gives (tool_list_version), the check knows: the same version means the
// field is there, and no refresh is suggested; an older one gets toolListNotice's plain notice. In the 22 Oct
// regressions an answer whose tool list was current told the user to refresh, reading this hint as a finding.
const TOOL_LIST_REFRESH_RULE = joinRules("If this chat's AskRigor tool has no such field, its tool list is outdated: ",
  "tell the user, in their language, that AskRigor has been updated since this app loaded its tools, and that ",
  "refreshing AskRigor in the app's settings and starting a new chat loads the current list. If it has the field, ",
  "this step needs no refresh: give the field.");
export const TOOL_LIST_REFRESH_HINT = ruleText(TOOL_LIST_REFRESH_RULE);

// acquire_open_full_text signs a lead receipt only when the exact public-copy searches are recorded with it
// (canSignFullTextLead), so a step that sends the AI there for one says so, or a retry without them loops.
const LEAD_RECEIPT_SEARCH_RULE = joinRules("A lead receipt needs the public-copy search recorded: search for the exact DOI ",
  "and the exact title, then pass the searches you actually ran as public_copy_search and any public copy found as candidate_urls.");
export const LEAD_RECEIPT_SEARCH = ruleText(LEAD_RECEIPT_SEARCH_RULE);
// The same for a paper without a DOI, which acquire_open_full_text has fetched by PMCID or PMID since #394.
const LEAD_RECEIPT_ID_SEARCH_RULE = joinRules(joinRules("A lead receipt needs the public-copy search recorded: search for the ",
  "exact PMCID (or the PMID, when it has none) and the exact title, as the acquisition result lists them, then pass "),
  "the searches you actually ran as public_copy_search and any public copy found as candidate_urls.");

// A receipt attests to the recorded queries, not that the AI actually ran them.
const LEAD_SEARCH_REMINDER = joinRules("If the exact-title and DOI web search you listed did not actually run, ",
  "run it now and pass any copy found as candidate_urls.");
const LEAD_ID_SEARCH_REMINDER = joinRules("If the exact-title and PMCID (or PMID, when it has no PMCID) web search ",
  "you listed did not actually run, run it now and pass any copy found as candidate_urls.");

// Community evidence declared not relevant because the question has no real-world outcome: the answer says so in this
// sentence, completed by the reason the call declares (owner question 125, from lesson #38, where a question whether
// two product names meant the same thing was answered from chemistry alone and nothing showed the skip).
export const COMMUNITY_SKIP_CAVEAT_START = "I did not search firsthand reports or community discussions for this answer:";
export const COMMUNITY_SKIP_LIMIT = "Firsthand reports and community discussions were not searched, for a question " +
  "declared to have no real-world outcome: say so in the answer, with the reason, as the caveat does.";

// A caveat that quotes a phrase the AI declared puts the server's words first, naming what follows, then a colon and
// the phrase, which ends its sentence; any other server words take a sentence of their own, and two phrases of one
// kind share the colon, separated by "; " (owner answer "165a", 2026-10-23; the 43 sentences are in
// docs/superpowers/plans/2026-10-24-165a-colon-sentences.md).
/** The server's words completed by a declared phrase, on one line, ending as a sentence. */
function completedCaveat(start: string, phrase: string): string {
  const stated = phrase.replace(/\s+/gu, " ").trim();
  return `${start} ${stated}${/\p{STerm}$/u.test(stated) ? "" : "."}`;
}

/** The skip's caveat: the server's words and the declared reason, on one line, ending as a sentence. */
export function communitySkipCaveat(reason: string): string {
  return completedCaveat(COMMUNITY_SKIP_CAVEAT_START, reason);
}

// What a receipt that failed verification needs, by the verifier's reason (UDA lane item
// 2026-10-12-finalizer-bounded-completion-and-receipt-diagnostics): each gets its own step and way out. A step names
// the receipt by its place in receipts and never repeats its contents.
const RECEIPT_REJECTION_STEPS: Readonly<Record<ResearchReceiptRejection, RuleInput>> = {
  signature_invalid: rule`does not verify, because it was changed in copying or issued by another AskRigor server: copy it again exactly as the tool returned it`,
  malformed: rule`is not a whole research receipt: copy the whole research_receipt value exactly as the tool returned it`,
  expired: rule`has expired, since a research receipt is valid for ${RESEARCH_RECEIPT_MAX_AGE_MS / 3_600_000} hours: repeat the call it came from and pass the research_receipt it returns`,
  unknown_kind: rule`is a kind of receipt this AskRigor server does not know, perhaps from another version of AskRigor: repeat the call it came from and pass the research_receipt it returns`
};
const rejectedReceiptStep = (index: number, reason: ResearchReceiptRejection): RuleInput =>
  joinRules(rule`receipts[${index}] ${RECEIPT_REJECTION_STEPS[reason]}. Leaving it out is allowed; work that rests only on it `, rule`then needs its call again.`);

// The safety bases whose evidence gives no rate, by what the note calls it: for them, not_quantified fits only where no
// source here measured or reported the harm at all (the owner regressions on #412's build, judged 6 Nov 2026: r325).
const NO_RATE_BASES: Readonly<Partial<Record<string, string>>> = {
  hazard_measurement: "A laboratory, animal or composition measurement",
  case_reports: "A case report",
  share_of_reports: "A share of selected reports"
};
// What a harm or safety sentence rests on (owner questions 86 and 89; a share of
// selected reports, lesson #25 by owner question 92).
export const SAFETY_BASES = [
  "comparative_rates", "observed_rates", "share_of_reports", "case_reports", "hazard_measurement", "not_quantified"
] as const;

// The serious-harm screen (owner answer "128b", 2026-10-20, from lesson #44): what the screen found for each serious
// harm plausible for the exposure, and the kinds of source searched for it.
export const HARM_SCREEN_STATES = ["label_warning", "reported_signal", "not_found", "not_checked"] as const;
export const HARM_SCREEN_SOURCES = [
  "label", "regulator_warning", "post_marketing", "trial_serious_events", "case_reports", "community"
] as const;
const HARM_SOURCE_DECLARATION = `sources_searched: ${HARM_SCREEN_SOURCES.join(", ")}. Only ones actually read or searched; if none, leave it out.`;
const HARM_SCREEN_MAX_ENTRIES = 20;
const HARM_TEXT_MAX_CHARACTERS = 150;
// The exact query of a literature search a declaration names, as harm_screen and option_classes give it.
const LITERATURE_QUERY_MAX_CHARACTERS = 500;
// A serious harm the screen did not search by name reaches the answer in this sentence, completed by the harm as the
// call declares it (owner answer "128b": "This answer did not check [harm].", in the colon form of owner answer
// "165a").
export const HARM_NOT_CHECKED_CAVEAT_START = "A serious harm this answer did not check:";

/** The caveat for a harm not checked: the server's words and the declared harm, on one line, ending as a sentence. */
export function harmNotCheckedCaveat(harm: string): string {
  return completedCaveat(HARM_NOT_CHECKED_CAVEAT_START, harm);
}

// The classes of treatment an answer comparing treatment options covers (owner answer 153a, from the OCD comparison
// reports AskRigor#354 to #357): each materially plausible class, searched by name, not researched, or out of reach. A
// class not researched or out of reach reaches the answer in these sentences, completed by the class as the call
// declares it ("This answer did not research [class].", in the colon form of owner answer "165a").
export const OPTION_CLASS_STATES = ["researched", "not_researched", "inaccessible"] as const;
const OPTION_CLASSES_MAX_ENTRIES = 20;
const OPTION_CLASS_MAX_CHARACTERS = 120;
export const OPTION_CLASS_CAVEAT_STARTS = {
  not_researched: "A class of treatment this answer did not research:",
  inaccessible: "A class of treatment whose research this answer could not reach:"
} as const;

/** The caveat for a class not researched or out of reach: the server's words and the declared class, ending as a sentence. */
export function optionClassCaveat(state: keyof typeof OPTION_CLASS_CAVEAT_STARTS, optionClass: string): string {
  return completedCaveat(OPTION_CLASS_CAVEAT_STARTS[state], optionClass);
}

// Leads from people's reports that the research did not search in studies (community_leads, 5 November 2026) reach the
// answer in one sentence naming each, in the colon form of owner answer "165a": two phrases of one kind share the colon,
// separated by "; ".
export const NOT_SEARCHED_LEADS_CAVEAT_STARTS = {
  one: "A lead from people's reports that this research did not search in studies:",
  several: "Leads from people's reports that this research did not search in studies:"
} as const;

/**
 * The caveat for the leads not searched in studies: the server's words and each declared lead as leadPhrase gives it
 * (on one line, its closing . , : or ; left out, a semicolon inside it a comma), ending as a sentence; a lead ending in ?
 * or ! keeps it, and the sentence then ends there.
 */
export function notSearchedLeadsCaveat(leads: readonly string[]): string {
  const phrases = leads.map(leadPhrase);
  return completedCaveat(NOT_SEARCHED_LEADS_CAVEAT_STARTS[phrases.length === 1 ? "one" : "several"], phrases.join("; "));
}

// The one thing a question is about, and a video the person gave that AskRigor could not read (AskRigor#359: an answer
// described a video it could not watch as if it had, then judged its 2-minute routine by studies of other exercises).
// named_target gives HRP ExactProgramFingerprint's fields and each key study says how it matches each one; the model
// judges the matches, the check is exact on what it declares, and the caveats state only declared mismatches.
export const NAMED_TARGET_FIELDS = [
  "components", "dose_or_intensity", "frequency_and_duration", "population", "outcome", "time_horizon"
] as const;
type NamedTargetField = typeof NAMED_TARGET_FIELDS[number];
export const NAMED_TARGET_SOURCES = ["video_read", "description_only", "person", "source_text"] as const;
export const UNWATCHED_CONTENT_SOURCES = ["description_only", "person"] as const;
const NAMED_TARGET_LABEL_MAX_CHARACTERS = 160;
const NAMED_TARGET_FIELD_MAX_CHARACTERS = 300;
// The HRP's sentinel for a field the description leaves out.
export const PROGRAM_NOT_DESCRIBED = "program not described";
const TARGET_FIELD_WORDS: Readonly<Record<NamedTargetField, string>> = {
  components: "the components",
  dose_or_intensity: "the dose or intensity",
  frequency_and_duration: "the frequency and duration",
  population: "the population",
  outcome: "the outcome",
  time_horizon: "the time horizon"
};

/** A key source's match with one field of the named target. */
const targetMatchField = <F extends NamedTargetField>(field: F) => `target_${field}` as const;

/**
 * Whether a fingerprint field is the HRP's sentinel "program not described", with the legacy spacing, hyphen,
 * underscore and case variants the HRP normalizes, and any quotation marks or closing stop around it. Exact: the
 * sentinel is an identifier, not a meaning.
 */
export function isProgramNotDescribed(value: string): boolean {
  return value.trim().replace(/^["'\p{Pi}\p{Pf}]+|["'\p{Pi}\p{Pf}.]+$/gu, "").replace(/[\s_-]+/gu, " ").trim()
    .toLowerCase() === PROGRAM_NOT_DESCRIBED;
}

/** The caveat for a video extract_youtube_video_claims did not read, by where the answer's account of it comes from. */
export function unwatchedVideoCaveat(video: string, contentFrom: typeof UNWATCHED_CONTENT_SOURCES[number]): string {
  return `I could not watch ${videoLink(video, "this video")}, so what this answer says about it comes ` +
    (contentFrom === "person" ? "from what you said about it, not from watching it." : "only from its title and description.");
}

/**
 * The caveat for a named target no key study tested as described, for one study or several: the fields they differ
 * in, or, when none differs, the fields that could not be compared.
 */
export function namedTargetCaveat(label: string, studies: number, differing: readonly NamedTargetField[],
  uncompared: readonly NamedTargetField[]): string {
  const target = withoutEndPunctuation(label);
  const one = studies === 1;
  const fields = (list: readonly NamedTargetField[]) => {
    const words = list.map((field) => TARGET_FIELD_WORDS[field]);
    return words.length <= 2 ? words.join(" and ") : `${words.slice(0, -1).join(", ")}, and ${words.at(-1)}`;
  };
  // The 28 Oct regressions: "any study I found" read as if no direct study was found, though the check compares only
  // the key studies declared; the caveat now names what it compared.
  const found = one ? "this answer's key study" : "this answer's key studies";
  if (differing.length > 0) {
    return `${completedCaveat(`Not tested as described in ${found}:`, target)} ` + (one
      ? `The study differs from it in ${fields(differing)}, so it is`
      : `The studies differ from it in ${fields(differing)}, so they are`) + " indirect evidence about it.";
  }
  // The fields start a sentence of their own, so the first takes a capital.
  const unknown = fields(uncompared);
  return `${completedCaveat(`Not known to have been tested as described in ${found}:`, target)} ` +
    `${unknown.charAt(0).toUpperCase()}${unknown.slice(1)} could not be compared, so how directly ` +
    `${one ? "the study applies" : "the studies apply"} is not known.`;
}

// Research results remind the AI, in the turn it researches, that answers using
// the research are checked at the end, in that turn or a later one (owner
// question 86: a "continue" turn dropped AskRigor's final check). Since 11 Nov
// 2026 they also say how a research turn ends: none of the 21 turns of the 10 Nov
// timing runs ended with the question AskRigor said to ask, and six asks were
// followed by 40 to 52 research calls. It is the soft reminder planned with owner
// answer 279a (a research result reminds the AI of an unanswered menu), worded so
// that it needs no stored state. The first sentence stays as it was.
export const FINALIZE_REMINDER = "Answers that use this research are checked with finalize_research before they " +
  "are given, in this turn or a later one; HRP's OutputFormatting section sets a health answer's shape. A research " +
  "turn ends with the answer that check says to give, or with a question an AskRigor result said to ask and wait on, " +
  "never with a progress report: if such a question is still unanswered, stop researching, send it and end your turn.";
// W45 (plain-guidance.ts): the same, where ASKRIGOR_PLAIN_GUIDANCE holds, as the protocol's rule rather than an order,
// no longer than the reminder above (reservedResultBytes budgets a result for that length). The first sentence stays as
// it was. It needs no state either, so it cannot name the account's research style or the question.
export const FINALIZE_REMINDER_PLAIN = "Answers that use this research are checked with finalize_research before " +
  "they are given, in this turn or a later one; HRP's OutputFormatting section sets a health answer's shape. A research " +
  "turn ends with the answer that check says to give or a question an AskRigor result put to the person, never a " +
  "progress report. Research waits for their answer (HRP StructuredUserSteeringAndApproval).";

// The plain answer an active research account registers before research (owner answer 140b, 2026-10-20), and how
// the checked answer compares with each of its claims.
export const PLAIN_ANSWER_LIMITS = { textCharacters: 1_500, claims: 5, claimCharacters: 250 } as const;
export const PLAIN_ANSWER_OUTCOMES = ["confirmed", "corrected", "qualified", "not_checked"] as const;
type PlainAnswerOutcome = typeof PLAIN_ANSWER_OUTCOMES[number];


// One forum report count; a community's report_identity lists one per exposure.
const reportIdentitySchema = z.object({
  exposure: z.string().trim().min(1).max(200)
    .describe("The exact exposure the answer draws on, as reports name it: a form, product, dose or program."),
  reports_read: z.number().int().nonnegative()
    .describe("Reports about it in this community's threads you read: firsthand accounts, advice, hearsay and questions."),
  firsthand_exact: z.number().int().nonnegative()
    .describe("People describing their own use of exactly that exposure."),
  exposure_unclear: z.number().int().nonnegative()
    .describe("Firsthand reports that don't say which form or product was used."),
  other_exposure: z.number().int().nonnegative()
    .describe("Firsthand reports of something else (another form, a food, another product); not counted for the exposure."),
  not_firsthand: z.number().int().nonnegative()
    .describe("Advice, hearsay, questions and speculation; not counted as experiences."),
  measured_after: z.number().int().nonnegative()
    .describe("Of the firsthand_exact reports, those giving a measurement after the change (a laboratory value or test), not only how the person felt.")
}).strict();

// full_text_search and lab_preparation are one object each, not two alternatives: ChatGPT's app shows the model a
// two-branch union only as "unknown" (read-only Codex probes, 2026-10-16), so the model invented their fields and
// the connector rejected the call. The status names the field it needs, which the final check asks for.
export const finalizeResearchInputSchema = z.object({
  receipts: z.array(z.string().max(RESEARCH_RECEIPT_MAX_CHARACTERS)).max(300)
    .describe("Every research_receipt AskRigor tools returned during this research, copied exactly."),
  atlas_reuse: z.array(atlasReuseSchema).max(300).optional().describe(
    "For every finding returned by this research_target's Atlas lookups, one entry by its P or F number: relation " +
    "confirms, updates, narrows, contradicts or not_relevant. Each used finding gives answer_quote copied exactly " +
    "from answer_draft with a link to its own page_url. For an unchecked finding, read at least one source again " +
    "here or declare lead_only true; the answer carries the finding's fixed not-checked-by-supervisors caveat."),
  full_text_search: z.object({
    status: z.enum(["run", "not_needed"]),
    queries: z.array(z.string().min(1).max(500)).min(1).max(10).optional()
      .describe("With status run: the Europe PMC section queries searched."),
    reason: z.string().trim().min(10).max(300).optional()
      .describe("With status not_needed: why no full-text search was needed.")
  }).strict().optional().describe("Records the model's declaration of full-text search: run with the Europe PMC section queries " +
    "searched, or not_needed with its reason. Required when key_sources is non-empty; each run query matches a " +
    "verified Europe PMC section-search receipt."),
  lab_preparation: z.object({
    status: z.enum(["covered", "not_applicable"]),
    answer_quotes: z.array(z.string().trim().min(10).max(500)).min(1).max(5).optional()
      .describe("With status covered: the quotes from answer_draft."),
    reason: z.string().trim().min(10).max(300).optional()
      .describe("With status not_applicable: why no lab result is interpreted and no test planned.")
  }).strict().optional().describe("Records the model's declaration of lab preparation: covered with one to five quotes from " +
    "answer_draft giving collection conditions or preparation advice, or not_applicable with its reason when the " +
    "answer interprets no lab result and plans no test. Required when key_sources is non-empty; each covered quote " +
    "is compared with the answer for this call only. Applicability and advice quality remain the model's declaration."),
  community_evidence: z.enum(["researched", "not_relevant"])
    .describe("researched when firsthand community evidence could plausibly matter; not_relevant needs a basis and a reason."),
  commercial_review_applicability: z.object({
    status: z.enum(["required", "not_applicable"])
      .describe("Whether buyer reviews are required for this question or no product or service people buy is involved."),
    products: z.array(z.string().trim().min(1).max(200)).min(1).max(6).optional()
      .describe("When required: the products or services concerned, each exact product and variant when the user " +
        "named one; for an ingredient, the product forms people buy."),
    reason: z.string().trim().min(10).max(300).optional()
      .describe("When not_applicable: why no product or service people buy is involved.")
  }).strict().optional()
    .describe("Whether the question concerns a product or service people buy (a supplement, consumer health " +
      "product, device, app, formulation, or health service), whose buyers' reviews are then a community lane of " +
      "their own (platform review_site). Records a required declaration when community evidence is researched, " +
      "or when no_real_world_outcome is declared with key studies."),
  not_relevant_basis: z.enum(["no_real_world_outcome", "emergency_before_triage"]).optional()
    .describe("Why firsthand reports cannot matter: no real-world outcome (a definition, calculation, or chemical or " +
      "mechanistic question), or an emergency before triage."),
  not_relevant_reason: z.string().trim().min(1).max(1_000).optional()
    .describe("Needed with not_relevant: why firsthand reports cannot matter, in plain words. With " +
      `no_real_world_outcome the answer states it in the caveat "${COMMUNITY_SKIP_CAVEAT_START} [reason]."`),
  question_about: z.enum(["symptom_or_test_result", "other"]).optional()
    .describe("Needed with not_relevant and no_real_world_outcome: symptom_or_test_result when the question is about " +
      "a symptom or a test result (for example what could explain a low lab value), otherwise other."),
  material_video_ids: z.array(youtubeVideoIdSchema).max(60).optional()
    .describe("Videos worth auditing: each adds an approach or substantial firsthand experience. Defaults to every audited video."),
  no_material_video_reason: z.string().trim().min(1).max(1_000).optional()
    .describe("Why none of the videos found was worth auditing; needed only when discovery found videos but material_video_ids is empty."),
  treatment_choice: z.enum(["compared", "not_compared"])
    .describe("compared when the answer compares, ranks or recommends treatment options. Deep research then needs an " +
      "assess_treatment_landscape_coverage result; a first pass presents the comparison as provisional, with no final " +
      "ranking. With answer_draft, option_classes then lists each plausible class of treatment."),
  // Flat fields only, as binary_results' are: ChatGPT's app shows the model an object nested in an entry only as
  // "unknown" (FINALIZE_RESEARCH_HIDDEN_SHAPES).
  option_classes: z.array(z.object({
    option_class: z.string().trim().min(1).max(OPTION_CLASS_MAX_CHARACTERS)
      .describe(`One materially plausible class of treatment, in at most ${OPTION_CLASS_MAX_CHARACTERS} characters, ` +
        "named as the answer would name it: for example, supplements and botanicals."),
    state: z.enum(OPTION_CLASS_STATES)
      .describe("researched: searched by name in a literature search passed here; not_researched: not searched; " +
        "inaccessible: its research was out of reach here, such as a search that failed or studies that could not " +
        "be read."),
    search_query: z.string().trim().min(1).max(LITERATURE_QUERY_MAX_CHARACTERS).optional()
      .describe("With researched: the exact query the class was searched by name with in search_pubmed, " +
        "search_europe_pmc or search_clinical_trials, whose research_receipt is passed in receipts."),
    answer_quote: answerQuote.optional()
      .describe("With researched: the answer's sentence reporting what that search found, copied from answer_draft.")
  }).strict()).max(OPTION_CLASSES_MAX_ENTRIES).optional()
    .describe("With answer_draft, when treatment_choice is compared, in a first pass too: each materially plausible " +
      `class of treatment, and whether it was searched by name (at least one entry, at most ${OPTION_CLASSES_MAX_ENTRIES}). ` +
      "Each state's own field is checked: a researched class gives search_query, the query of a literature search " +
      "passed here, and answer_quote, shown in the answer; a class not_researched adds the caveat " +
      `"${OPTION_CLASS_CAVEAT_STARTS.not_researched} [class]." and one inaccessible the caveat ` +
      `"${OPTION_CLASS_CAVEAT_STARTS.inaccessible} [class]." Which classes are plausible stays the model's declaration.`),
  research_target: z.string().trim().min(1).max(5_000)
    .describe("The research target, copied exactly as given to the scout, search_youtube and " +
      "assess_treatment_landscape_coverage, and as research_question to surveys and community audits. Discovery " +
      "and coverage receipts made for any other target do not count."),
  research_depth: z.enum(["first_pass", "deep"]).default("first_pass")
    .describe("first_pass unless the user or an automated research brief asked for deep research."),
  open_leads: z.array(z.object({
    direction: z.enum(["studies", "community"]).default("community")
      .describe("studies: a deeper study review (studies whose methods were not audited in full text, or questions not " +
        "yet searched); community: deeper community research (communities, options or subgroups not yet reached)."),
    topic: z.string().trim().min(1).max(200),
    why: z.string().trim().min(1).max(500)
      .describe("What this focus could change in this answer (the conclusion, a ranking, the confidence, or only " +
        "detail) and why it looks promising.")
  }).strict()).max(12).optional()
    .describe("After a first pass: two or three focuses for each way to go deeper, studies and (when community evidence " +
      "was researched) community, each with what it could change in this answer (the conclusion, a ranking, the " +
      "confidence, or only detail) and why it looks promising. When discovery has not saturated, the community " +
      "focuses include the topics where more community signal is likely. Focuses deepen what the answer covers: a " +
      "first pass still covers every plausible option class and the red flags briefly, never leaving them for later."),
  another_pass_estimate: z.string().trim().min(1).max(200).optional()
    .describe("After a first pass: roughly what another pass would take, with a number in digits and a unit, such " +
      "as \"about 20 minutes and 15 YouTube searches\"."),
  community_findings: z.object({
    product_corpora: z.array(z.object({
      product: z.string().trim().min(1).max(200).describe("Records the exact listed product and variant."),
      video_ids: z.array(youtubeVideoIdSchema).max(60).describe("Lists admitted videos covered by this product's comment-audit receipts, possibly empty."),
      exact_product_signal: communityFindingText.describe("Records the signal from comments classified as the exact product."),
      variant_unresolved_signal: communityFindingText.optional().describe("Records signal whose product variant remains unresolved.")
    }).strict()).max(6).optional().describe("Records one corpus per listed product when commercial reviews are required."),
    videos_reviewed: z.array(youtubeVideoIdSchema).min(1).max(60)
      .describe("Every video whose comments you read."),
    benefit_reports: z.string().trim().min(1).max(800),
    no_effect_reports: z.string().trim().min(1).max(800),
    adverse_reports: z.string().trim().min(1).max(800),
    creators_versus_commenters: z.string().trim().min(1).max(500),
    effect_on_answer: z.string().trim().min(1).max(800),
    answer_quotes: z.object({
      benefit_reports: answerQuote,
      no_effect_reports: answerQuote,
      adverse_reports: answerQuote,
      creators_versus_commenters: answerQuote,
      effect_on_answer: answerQuote
    }).strict().optional().describe(ANSWER_QUOTES_DESCRIPTION)
  }).strict().optional()
    .describe("What the YouTube comments you read showed: benefit, no-effect and adverse reports with rough counts, " +
      "how creators differ from independent commenters, and what this changes in the answer. Records summaries without quotations or commenter names. Needed whenever a comment audit ran, even if the signal was weak or neutral; the answer " +
      "must report it (must_report). For video audits, rough counts and direction come from the blind sample only; " +
      "never add the separate targeted_comments list to these counts, community_reading or reading depth. A sought lead may be labelled separately in effect_on_answer."),
  principal_communities: z.array(z.object({
    name: z.string().trim().min(1).max(120).describe("As its users know it, such as r/trt, MESO-Rx or YouTube."),
    platform: communityPlatformSchema,
    named_by_user: z.boolean().optional().describe("true when the user asked for this community to be searched; each such community is searched, or its access boundary recorded (HRP PrincipalPlatformMapping).")
  }).strict()).min(1).max(8).optional()
    .describe("Where people discussing this actually talk, the dominant first: subreddits, specialist forums, " +
      "Facebook groups, patient organizations, YouTube, and for a product people buy, the sites where buyers review " +
      "it (platform review_site). Needed when community evidence is researched; coverage includes the dominant " +
      "community and at least one independent community."),
  single_community_reason: z.string().trim().min(1).max(500).optional()
    .describe("Why only one community discusses this, when principal_communities lists one."),
  community_searches: z.array(z.object({
    community: z.string().trim().min(1).max(120).describe("The community searched, named as in principal_communities."),
    platform: communityPlatformSchema.exclude(["youtube"]),
    queries: z.array(z.string().trim().min(1).max(300)).min(1).max(10),
    threads_read: z.array(z.object({
      url: z.string().trim().url().max(2_048).describe("The thread's full link; on Reddit, reddit.com/r/<name>/comments/<id>/…; " +
        "on a review site, the product's reviews page"),
      title: z.string().trim().min(1).max(300).optional()
    }).strict()).max(30).default([]),
    thread_selection: z.enum(THREAD_SELECTIONS).optional()
      .describe("How you chose the threads you read, outside review sites: every relevant one the searches found; the " +
        "most recent; a random sample; the ones ranked first; ones found by searching for outcomes; or another " +
        "partial set. The last three show which experiences exist, not how common they are."),
    // One exposure may come as one object, which ChatGPT's app shows the model only as "unknown" (lesson #30's
    // 2026-10-16 regression sent one); it counts as a list of one.
    report_identity: z.union([reportIdentitySchema, z.array(reportIdentitySchema).min(1).max(4)])
      .transform((identity) => Array.isArray(identity) ? identity : [identity]).optional()
      .describe("Outside review sites, for each exposure the answer draws on from this community's threads: how the reports you read divide. The four classes add up to reports_read (HRP ScopeAxesBeforeSampling, ObjectiveSubjectiveSeparation)."),
    access_boundary: z.enum([
      "no_web_search", "login_required", "blocked", "retrieval_failed", "no_relevant_results", "not_found", "supplied_by_user"
    ]).optional()
      .describe("What stopped the search: this app has no web search; the site needs a login; the site refused " +
        "access, such as a block page; a search or page fetch failed, such as an error or a timeout; the " +
        "searches found nothing relevant; or the community itself could not be found, with no site, group or forum " +
        "under its name; supplied_by_user: the user pasted the reports and AskRigor did not search the community itself."),
    url: z.string().trim().url().max(2_048).optional()
      .describe("The community's own address (its forum, group or site link). Needed when no thread was read outside " +
        "Reddit, so the community is known by its site rather than its name, unless the community could not be " +
        "found (access_boundary not_found) or the reports were pasted by the user (supplied_by_user)."),
    review_corpora: z.array(z.object({
      product: z.string().trim().min(1).max(200).describe("The exact product and variant, as its label names it."),
      ratings_shown: z.number().int().min(0).optional()
        .describe("Records the star-rating count shown by the site, separate from written reviews."),
      reviews_shown: z.number().int().min(0).optional()
        .describe("Records the written-review count shown by the site, separate from star ratings."),
      reviews_read: z.number().int().min(1),
      outcome_search: z.object({
        queries: z.array(z.string().trim().min(1).max(200)).min(1).max(12)
          .describe("Lists searches run in the site's review text for the outcome, in reviewers' everyday words and languages."),
        directions: z.array(z.enum(["benefit", "no_effect", "worse", "adverse", "stopped"])).min(1).max(5)
          .refine((directions) => new Set(directions).size === directions.length, "Directions must be unique.")
          .describe("Lists distinct searched directions, including benefit, no_effect and worse or adverse.")
      }).strict().optional()
        .describe("Records outcome searches run within this product's written reviews, as the model's declaration. Exactly one of outcome_search or outcome_search_boundary is present."),
      outcome_search_boundary: z.enum(["no_text_search", "search_blocked", "login_required"]).optional()
        .describe("Records why this product's reviews could not be searched for the outcome; the reviews read are a preview, not a measure of how often it helps or harms."),
      item_identity: z.object({
        exact_product: z.number().int().nonnegative(),
        variant_unresolved: z.number().int().nonnegative(),
        other_variant_excluded: z.number().int().nonnegative()
      }).strict().optional().describe("Records item-level product identity counts; their sum equals reviews_read. Other variants are excluded from this product's signal."),
      selection: z.enum(REVIEW_SELECTIONS)
        .describe("How you chose the reviews you read: all of them; every one mentioning the condition; the most " +
          "recent; a random sample or one stratified by rating; the ones ranked first; ones found by searching for " +
          "outcomes; or another partial set. The last three show which experiences exist, not how common they are.")
    }).strict()).min(1).max(6).optional()
      .describe("Records each product's review corpus on a review_site: star ratings when given, written reviews shown, " +
        "reviews read and their selection, and outcome-search queries and directions or the review-text search boundary."),
    benefit_reports: communityFindingText.optional(),
    no_effect_reports: communityFindingText.optional(),
    adverse_reports: communityFindingText.optional(),
    effect_on_answer: communityFindingText.optional(),
    answer_quotes: z.object({
      benefit_reports: answerQuote,
      no_effect_reports: answerQuote,
      adverse_reports: answerQuote,
      effect_on_answer: answerQuote
    }).strict().optional().describe(ANSWER_QUOTES_DESCRIPTION)
  }).strict()).max(12).optional()
    .describe("Each community outside YouTube that you searched with your own web search: the queries, the threads " +
      "you read and what they showed (benefit, no-effect and adverse reports with rough counts, and the effect on " +
      "the answer), or the access boundary that stopped the search. Records summaries without quotations or poster names. " +
      "AskRigor cannot see these searches, so the answer links the threads you read and says they were not verified. " +
      "YouTube goes through its own tools."),
  comparison_claims: z.array(z.object({
    quote: answerQuote.describe("The answer's sentence drawing the comparison, copied from answer_draft."),
    arms: z.array(z.object({
      exposure: z.string().trim().min(1).max(200),
      dose: z.number().nonnegative().nullable(),
      unit: z.string().trim().min(1).max(40).nullable()
    }).strict()).length(2)
      .describe("Each side as the reports give it: the exposure, its daily dose as a number, and the unit; null when a report gives none."),
    same_people: z.boolean()
      .describe("true when the reports behind it come from people who used both sides.")
  }).strict()).max(12).optional()
    .describe("With answer_draft, when treatment_choice is compared and forum threads were read: each comparison the answer draws from community reports, with both sides' doses as numbers; an empty list means the answer draws none from them (HRP ScopeAxesBeforeSampling)."),
  key_sources: keySourcesSchema,
  intervention_identity: z.object({
    status: z.enum(["not_applicable", "checked"]),
    reason: z.string().trim().min(1).max(1_000).optional(),
    interventions: z.array(z.object({
      study_ids: z.array(z.string().trim().min(1).max(300)).min(1).max(60),
      label: z.string().trim().min(1).max(200),
      status: z.enum(["resolved", "unresolved"]),
      identity: z.object({
        registry_code: z.string().trim().min(1).max(300),
        sponsor_or_maker: z.string().trim().min(1).max(300),
        current_product: z.string().trim().min(1).max(200)
      }).strict().optional()
    }).strict()).min(1).max(60).optional()
  }).strict().optional().describe("Records whether key studies tested coded, branded, combination or multi-ingredient interventions, including co-administered drugs (such as L-DOPA given with carbidopa), and their traced whole-intervention identity. Needed when key_sources is nonempty."),
  // AskRigor#359: the one thing the question is about, as HRP ExactProgramFingerprint's fields give it.
  named_target: z.object({
    label: z.string().trim().min(1).max(NAMED_TARGET_LABEL_MAX_CHARACTERS)
      .describe(`What the question is about, as the answer names it, in at most ${NAMED_TARGET_LABEL_MAX_CHARACTERS} ` +
        "characters: for example, the video's 2-minute bouncing routine."),
    described_from: z.enum(NAMED_TARGET_SOURCES)
      .describe("Where its description comes from: video_read, the video as extract_youtube_video_claims read it; " +
        "description_only, the video's title and description only; person, what the person said; " +
        "source_text, a study, a label or another text."),
    video_id: youtubeVideoIdSchema.optional()
      .describe("The video's 11-character ID, when it comes from a video; needed with video_read and " +
        "description_only."),
    components: z.string().trim().min(1).max(NAMED_TARGET_FIELD_MAX_CHARACTERS)
      .describe(`What it is made of, every part its description names, in at most ${NAMED_TARGET_FIELD_MAX_CHARACTERS} ` +
        `characters, or "${PROGRAM_NOT_DESCRIBED}".`),
    dose_or_intensity: z.string().trim().min(1).max(NAMED_TARGET_FIELD_MAX_CHARACTERS)
      .describe(`Its dose or intensity in a few words, or "${PROGRAM_NOT_DESCRIBED}".`),
    frequency_and_duration: z.string().trim().min(1).max(NAMED_TARGET_FIELD_MAX_CHARACTERS)
      .describe(`How often and for how long, in a few words, or "${PROGRAM_NOT_DESCRIBED}".`),
    population: z.string().trim().min(1).max(NAMED_TARGET_FIELD_MAX_CHARACTERS)
      .describe(`Who it is for, in a few words, or "${PROGRAM_NOT_DESCRIBED}".`),
    outcome: z.string().trim().min(1).max(NAMED_TARGET_FIELD_MAX_CHARACTERS)
      .describe(`The outcome it is said to change, in a few words, or "${PROGRAM_NOT_DESCRIBED}".`),
    time_horizon: z.string().trim().min(1).max(NAMED_TARGET_FIELD_MAX_CHARACTERS)
      .describe(`Over what time, in a few words, or "${PROGRAM_NOT_DESCRIBED}".`)
  }).strict().optional()
    .describe("When the question is about one specific intervention, product, program or video routine, and whenever " +
      "extract_youtube_video_claims ran on a video, read or not: what it is, where its description comes from, and " +
      "its fingerprint (HRP ExactProgramFingerprint), each field in a few words or \"program not described\". Each key " +
      "source then gives target_components to target_time_horizon: same, different or not_described. When no key " +
      "study is the same on all six, the answer states the caveat \"Not tested as described in any study I found: " +
      "[label]. The studies differ from it in [fields], so they are indirect evidence about it.\" Which matches hold " +
      "stays the model's declaration."),
  unwatched_videos: z.array(z.object({
    video_id: youtubeVideoIdSchema.describe("The video's 11-character ID."),
    content_from: z.enum(UNWATCHED_CONTENT_SOURCES)
      .describe("Where the answer's account of its content comes from: description_only, its title and description; " +
        "person, what the person said about it.")
  }).strict()).max(20).optional()
    .describe("Videos extract_youtube_video_claims could not read, with where the answer's account of each comes " +
      "from. Each such video adds the caveat \"I could not watch [this video](link), so what this answer says about " +
      "it comes only from its title and description.\", or with person \"…, so what this answer says about it comes " +
      "from what you said about it, not from watching it.\" A video left out counts as description_only, unless " +
      "named_target is described_from person with its video_id."),
  shopping: z.object({
    status: z.enum(["not_requested", "buy_options", "no_live_option_found"]),
    destination: z.string().trim().min(1).max(200).optional(),
    offers: z.array(z.object({
      product: z.string().trim().min(1).max(200),
      url: z.string().trim().url().max(2_048),
      offer_state: z.enum(["identity_only", "domestic_orderable", "international_storefront", "destination_confirmed", "live_destination_orderable", "exporter_lead"])
        .describe("Records the offer's declared orderability state. exporter_lead is a business-to-business supplier lead and can only be context; a buy_option requires live_destination_orderable."),
      role: z.enum(["buy_option", "context"])
    }).strict()).max(30).optional(),
    routes_searched: z.array(z.enum(["international_storefronts", "marketplaces", "exporters", "specialist_sellers", "secondary_marketplaces"])).max(5).optional()
  }).strict().optional().describe("Records destination-bound shopping declarations when commercial reviews are required: no request and no offers, live buy options linked in the draft, or a bounded no-result after at least three distinct international routes. These are model declarations, not provider-verified offers."),
  answer_draft: z.string().min(1).max(60_000).refine((draft) => draft.trim().length > 0,
    "The answer must contain text.").optional()
    .describe("The answer you are about to give, exactly as the user will see it. Needed before the gate reports ready; " +
      "it is checked for internal labels, bare video IDs, a pasted long prompt, the sentences answer_quotes copies " +
      "and the caveats (each as its own sentence, as written or as caveat_renderings gives it), and is not stored."),
  reader_dismissed: z.array(z.object({
    quote: answerQuote,
    reason: z.string().trim().min(1).max(200)
  }).strict()).max(20).optional().describe("Sentences a second reading flagged that you judge are not what it says, each " +
    "with a one-line reason; each quote copied from answer_draft."),
  absence_claims: z.array(z.object({
    quote: answerQuote.describe("The sentence(s), copied from answer_draft."),
    state: z.enum(["support_not_located", "direct_null_evidence", "not_established", "bounded_exclusion"])
      .describe("support_not_located: the searches did not find it; direct_null_evidence: studies found no effect, " +
        "or no difference between the options compared; not_established: studies were found but do not establish the " +
        "effect; bounded_exclusion: precise studies rule out an effect, or a difference between options, above a " +
        "stated size."),
    studies: z.array(z.string().trim().min(1).max(300)).max(20).optional()
      .describe("For direct_null_evidence, not_established and bounded_exclusion: the key sources (DOI, PMID or " +
        "PMCID) it rests on.")
  }).strict()).max(20).optional()
    .describe("With answer_draft: each place the answer says something was not found, not studied, has no evidence or " +
      "has no effect; that an option made no difference compared with another, worked as well as it, or did no " +
      "better or no worse than it; or calls an intervention's evidence unconvincing, weak, not demonstrated or " +
      "showing no benefit (an empty list if none). Evidence-strength sentences are absence claims, declared with " +
      "not_established and their key sources when studies were found, or support_not_located with search coverage " +
      "when none were."),
  scale_results: z.array(z.object({
    quote: answerQuote.describe("Records the sentence(s) reporting and explaining the result, copied from answer_draft."),
    scale: z.string().trim().min(1).max(300).describe("Records the scale's name or abbreviation as the answer writes it."),
    range: z.object({ min: z.number(), max: z.number() }).strict()
      .describe("Records the scale's possible range, with both endpoints in the quote."),
    better: z.enum(["lower", "higher"])
      .describe("Records the model's declaration of which direction means a better outcome."),
    values: z.array(z.number()).min(1).max(4)
      .describe("Lists the numbers the quote reports, such as group scores and their difference."),
    benchmark: z.union([
      z.object({
        value: z.number(),
        kind: z.enum(["minimal_important_difference", "clinical_cutoff", "other"])
      }).strict(),
      z.literal("none_established")
    ]).describe("Records a benchmark value in the quote and its kind, or none_established when no benchmark is established.")
  }).strict()).max(20).optional()
    .describe("Lists each scale or questionnaire result reported in answer_draft (an empty list if none). With " +
      "answer_draft this declaration is required. The quote contains the scale name, both range endpoints, each " +
      "value and any benchmark value as numbers; digits in any script and a decimal dot or comma count, compared " +
      "by absolute value. Direction and magnitude interpretation remain the model's declarations."),
  // Flat fields only: ChatGPT's app shows the model an object nested in an entry only as "unknown"
  // (FINALIZE_RESEARCH_HIDDEN_SHAPES).
  binary_results: z.array(z.object({
    quote: answerQuote.describe("The sentence(s) reporting the result, copied from answer_draft."),
    outcome: z.string().trim().min(1).max(200)
      .describe("The yes-or-no outcome as the answer names it, such as response or any adverse event."),
    better: z.enum(["fewer", "more"])
      .describe("Whether fewer or more people with this outcome is better: fewer for a harm or a relapse, more for a " +
        "response or a remission."),
    option: z.string().trim().min(1).max(120).describe("The option the result is about, as the answer names it."),
    option_events: z.number().int().nonnegative().describe("How many people in the option's group had the outcome."),
    option_total: z.number().int().min(1).describe("How many people were in the option's group."),
    comparator: z.string().trim().min(1).max(120)
      .describe("What the option was compared with, as the answer names it, such as placebo."),
    comparator_events: z.number().int().nonnegative()
      .describe("How many people in the comparator's group had the outcome."),
    comparator_total: z.number().int().min(1).describe("How many people were in the comparator's group."),
    follow_up: z.string().trim().min(1).max(120)
      .describe("How long people were followed for this outcome, as the answer writes it, such as 12 weeks."),
    nnt: z.number().positive().optional()
      .describe("The number needed to treat the answer gives for this outcome, if it gives one: 1 divided by the " +
        "difference in the groups' rates, rounded up."),
    nnh: z.number().positive().optional()
      .describe("The number needed to harm the answer gives for this outcome, if it gives one: 1 divided by the " +
        "difference in the groups' rates, rounded up."),
    harms_quote: answerQuote.optional()
      .describe("With nnt: the answer's sentence giving the harms measured over the same follow-up, or saying that " +
        "none were found, copied from answer_draft.")
  }).strict()).max(20).optional()
    .describe("Lists each yes-or-no outcome answer_draft reports for two groups, or with a number needed to treat or " +
      "harm (an empty list if none). With answer_draft this declaration is required. The quote shows each group's " +
      "events and total, or its rate as a percentage; nnt (the option did better) or nnh (it did worse) is checked " +
      "against 1 divided by the difference in the groups' rates, rounded up, and the quote shows it with the " +
      "follow-up; beside an nnt, harms_quote gives the harms measured over the same follow-up, or says that none were " +
      "found, and is shown in the answer. Whether the counts are the paper's own, and whether harms_quote reports " +
      "harms, remain the model's declarations."),
  safety_claims: z.array(z.object({
    quote: answerQuote.describe("The sentence(s), copied from answer_draft."),
    direction: z.enum(["harm", "safety"])
      .describe("harm: warns that something can cause harm, is unsafe, toxic or risky, or should be avoided; " +
        "safety: calls something safe or harmless."),
    exposure: z.string().trim().min(1).max(300)
      .describe("What the sentence is about: the substance, form, dose and route, as the answer means it."),
    basis: z.enum(SAFETY_BASES)
      .describe("comparative_rates: a controlled comparison reports it in each group; observed_rates: a rate " +
        "without a comparator; share_of_reports: a share of selected reports, posts or passages, not of people; " +
        "case_reports: reports without a denominator; hazard_measurement: a laboratory, animal or composition " +
        "measurement, not observed outcomes in people; not_quantified: no source found gives a rate."),
    measured_exposure: z.string().trim().min(1).max(300).optional()
      .describe("What the cited evidence actually measured; needed for every basis except not_quantified."),
    studies: z.array(z.string().trim().min(1).max(300)).max(20).optional()
      .describe("The key sources (DOI, PMID or PMCID) it rests on; needed for every basis except not_quantified, " +
        "and for share_of_reports when the reports come from a study.")
  }).strict()).max(20).optional()
    .describe("Records each sentence of the answer that warns that something can cause harm, is unsafe, toxic or " +
      "risky, or should be avoided because of a possible harm, or that calls something safe or harmless, with what " +
      "it is about, its basis and the sources it rests on (an empty list if none)."),
  safety_question: z.boolean().optional()
    .describe("Required with answer_draft: true when the user asks whether something is safe, how risky it is or " +
      "what harm it can do, or the answer compares options' safety; false otherwise. When true, harm_screen is " +
      "required, as it is whenever safety_claims lists a sentence or recommendations lists one for long-term use."),
  harm_screen: z.array(z.object({
    harm: z.string().trim().min(1).max(HARM_TEXT_MAX_CHARACTERS)
      .describe(`One serious harm plausible or reported more often with this exposure, in at most ${HARM_TEXT_MAX_CHARACTERS} characters, ` +
        "named as the answer would name it: for example, severe allergic reactions after injections that were " +
        "tolerated before."),
    state: z.enum(HARM_SCREEN_STATES)
      .describe("label_warning: an official label or a regulator's safety warning names it; reported_signal: " +
        "post-marketing reports, serious events in clinical studies or reviews, case reports or community reports describe it, " +
        "with no such warning; not_found: searched by name and not found; not_checked: not searched by name."),
    sources_searched: z.array(z.enum(HARM_SCREEN_SOURCES)).max(HARM_SCREEN_SOURCES.length).optional()
      .describe("The kinds of source read or searched for it: label, regulator_warning (a regulator's safety warnings), " +
        "post_marketing (pharmacovigilance and post-marketing reports), trial_serious_events (serious events and withdrawals in clinical trials, observational studies or " +
        "their reviews), case_reports and community (firsthand reports); needed for every state " +
        "except not_checked."),
    answer_quote: answerQuote.optional()
      .describe("With label_warning or reported_signal: the answer's sentence reporting it, copied from answer_draft. For an excess reported in a study, give the comparison, population and uncertainty."),
    search_query: z.string().trim().min(1).max(LITERATURE_QUERY_MAX_CHARACTERS).optional()
      .describe("With not_found: the exact query it was searched with in search_pubmed, search_europe_pmc or " +
        "search_clinical_trials, whose research_receipt is passed in receipts.")
  }).strict()).max(HARM_SCREEN_MAX_ENTRIES).optional()
    .describe("With answer_draft, when safety_claims lists a sentence, safety_question is true or recommendations " +
      "lists one for long-term use: the serious harms plausible for this exposure, apart from its common side " +
      "effects, each searched by name; also serious outcomes, including deaths from any cause, reported more often with " +
      "the exposure in studies or reviews you read, including studies within reviews. Qualify indirect or uncertain " +
      "findings rather than dropping them; omit unrelated findings. No new search is needed for a result already " +
      `read. Record what was found (at least one entry, at most ${HARM_SCREEN_MAX_ENTRIES}). Each state's own field is checked: ` +
      "answer_quote is shown in the answer, search_query is the query of a literature search passed here, and a " +
      `harm not_checked adds the caveat "${HARM_NOT_CHECKED_CAVEAT_START} [harm]." Whether the list is complete ` +
      "stays the model's declaration."),
  key_terms: z.array(z.object({
    term: z.string().trim().min(1).max(120).describe("The term as the answer writes it."),
    explanation: answerQuote.describe("The sentence that first explains it in plain words, copied from answer_draft.")
  }).strict()).max(20).optional()
    .describe("Records each specialized term that the answer's conclusions depend on, such as a chemical species, a " +
      "test or a statistical measure, with the sentence that first explains it in plain words (an empty list if none)."),
  mechanism_claims: z.array(z.object({
    quote: answerQuote.describe("The sentence(s), copied from answer_draft."),
    use_route: z.enum(ADMINISTRATION_ROUTES).describe("The route of the use the answer describes."),
    evidence_route: z.enum(ADMINISTRATION_ROUTES).describe("The route of the experiment the claim rests on."),
    evidence_in: z.enum(["people", "animals"])
      .describe("Whom the experiment the claim rests on was done in; a test on cells or tissue in a dish is the " +
        "in_vitro route."),
    tissue: z.object({
      measured: z.string().trim().min(1).max(120).describe("Where the response was measured, such as the brain's cortex."),
      claimed: z.string().trim().min(1).max(120).describe("Where the answer applies it, such as the skin.")
    }).strict().optional()
      .describe("Only when the response was measured in a different tissue from the one the answer applies it to."),
    studies: z.array(z.string().trim().min(1).max(300)).min(1).max(20)
      .describe("The key sources (DOI, PMID or PMCID) it rests on.")
  }).strict()).max(20).optional()
    .describe("Records each sentence of the answer that says how an intervention works, or that it does not act " +
      "through a mechanism, with the route of the use it describes, the route of the experiment it rests on, whom " +
      "it was done in, any difference in tissue, and those studies (an empty list if none)."),
  recommendations: z.array(z.object({
    quote: answerQuote.describe("The sentence that puts it forward or ranks it, copied from answer_draft."),
    intervention: z.string().trim().min(1).max(200).describe("What it is, as the answer names it."),
    safety_check: z.enum(["resolved", "conditional", "unresolved"])
      .describe("Whether this person's safety conflicts and missing safety inputs for it are resolved, resolved on " +
        "a condition a clinician should confirm (as for a general ranking with no person-specific inputs), or still " +
        "open."),
    open_inputs: z.string().trim().min(1).max(300).optional()
      .describe("For conditional and unresolved: the conflicts or inputs still open, in a few words."),
    long_term_use: z.boolean()
      .describe("Whether it would likely be taken for months or years; if so, harm_screen lists its serious harms."),
    longest_follow_up: z.string().trim().min(1).max(120).optional()
      .describe("For long-term use: the longest follow-up in its evidence, as the sources state it, such as 12 weeks."),
    follow_up_matches_use: z.boolean().optional()
      .describe("For long-term use: whether that follow-up matches how long it would be taken."),
    stopping_covered: z.boolean().optional()
      .describe("For long-term use: whether the answer covers stopping, withdrawal and lasting harms, or says they " +
        "are unknown.")
  }).strict()).max(20).optional()
    .describe("Records each intervention the answer recommends or puts forward for this person, or ranks among the " +
      "treatments it compares, with the sentence that does so, whether this person's safety conflicts and inputs are " +
      "resolved (a general ranking with no person-specific inputs is conditional, with open_inputs naming what a " +
      "clinician should confirm), and, for long-term use, the longest follow-up in its evidence and whether stopping " +
      "is covered (an empty list if none)."),
  user_observations: z.array(userObservationSchema).max(30).optional()
    .describe("With answer_draft: each observation the user reported, about themselves or others, that the answer relies on or rules out, including attempts where nothing happened and reports withdrawn or called uncertain (HRP UserObservationLedger); an empty list if the user reported none."),
  proposed_tests: z.array(z.object({
    quote: answerQuote.describe("The answer's sentence proposing the test, copied from answer_draft."),
    repeats: z.number().int().nonnegative().optional().describe("The index in user_observations of the attempt this test repeats, when the user already made it; left out otherwise."),
    difference: answerQuote.optional().describe("With repeats: the answer's sentence saying how this test differs in a way that could change the result, copied from answer_draft."),
    blinded: z.boolean().describe("true when the person would not know which condition they are in.")
  }).strict()).max(10).optional()
    .describe("With answer_draft: each test or self-measurement the answer proposes to the user, which attempt in user_observations it repeats (its index in repeats, left out if none), and whether it is blinded (HRP UserObservationLedger, MeasurementIsNotAttribution); an empty list if none."),
  carried_state: z.string().max(48_000).optional()
    .describe("The carry_forward value the last final check in this conversation returned, passed back exactly in this turn or a later one; left out before the conversation's first final check."),
  round_token: z.string().max(ROUND_TOKEN_MAX_CHARACTERS).optional()
    .describe(`The round_token of this turn's previous finalize_research result, passed back exactly; left out on the turn's first call. A turn has at most ${CHECK_ROUND_LIMIT} rounds.`),
  // Owner request (2026-10-22), and the 22 Oct regressions: with it, a missing declaration says whether this app's
  // tools are out of date rather than asking the model to guess. The published schema's description gives the
  // surface's version (finalizeResearchConnectorInputSchema).
  tool_list_version: toolListVersionSchema.optional().describe(toolListVersionDescription(undefined)),
  primary_outcome: z.string().trim().min(1).max(300).optional()
    .describe("The user's main goal for this research, in their words (HRP PrimaryOutcomeContinuity)."),
  primary_outcome_changed: z.boolean().optional()
    .describe("true when the user changed their main goal since the last final check."),
  rejected_options: z.array(z.string().trim().min(1).max(120)).max(12).optional()
    .describe("Every option the user has rejected, earlier ones included, named as the answer names them."),
  reopened: z.array(z.string().trim().min(1).max(120)).max(12).optional()
    .describe("Options from an earlier rejected list that the user has reopened."),
  withdrawn_named_communities: z.array(z.object({
    name: z.string().trim().min(1).max(120).describe("An exact name enforced from an earlier turn in the carried state."),
    reason: z.string().trim().min(10).max(300).describe("Why that earlier-turn name is withdrawn.")
  }).strict()).max(8).optional()
    .describe("Withdrawals of earlier-turn community names; each name matches an enforced carried name exactly."),
  corrections: z.array(z.object({
    retracted: z.string().trim().min(1).max(1_000)
      .describe("The wrong statement as it read before the correction, such as a rate given under the wrong compound."),
    change: answerQuote.describe("The answer's sentence saying what changed, copied from answer_draft."),
    report: answerQuote.optional().describe("With by_user true: the bug report the answer shows the user, a short general sentence with no personal details, copied from answer_draft."),
    preventing_rule: preventingRuleSchema.optional()
      .describe("With by_user true and report: the exact HRP or Universal XML element name that should have prevented the error, or no_rule."),
    missing_rule: z.string().trim().min(1).max(300).regex(/^[^\r\n]+$/u).optional()
      .describe("With preventing_rule no_rule: one line naming the missing rule, with no personal details; show it with the report and pass it to submit_lesson_candidate."),
    by_user: z.boolean().optional()
      .describe("true when the user pointed out the error and a recheck showed the user was right; false when the " +
        "research found it.")
  }).strict()).max(10).optional()
    .describe("Records each material correction made during this research: the wrong statement as it read, the " +
      "answer's sentence saying what changed, and whether the user pointed it out. The wrong statement must appear " +
      "nowhere else in the answer, including its headings, tables and summaries; after a correction the user pointed " +
      "out, the answer shows the bug report it would send and asks whether AskRigor may send it."),
  search_coverage: z.array(z.enum(["historical_terms", "citation_chains", "grey_literature"])).max(3).optional()
    .describe("What the searches covered beyond the indexed databases."),
  answer_language: z.string().trim().regex(/^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{1,8}){0,3}$/u).optional()
    .describe("The answer's language tag, such as fr or pt-BR; needed for caveat_renderings."),
  caveat_renderings: z.array(z.object({
    caveat: z.string().trim().min(1).max(4_000).describe("As the gate returned it."),
    text: z.string().trim().min(1).max(4_000).describe("As the answer states it, with the caveat's links.")
  }).strict()).max(40).optional()
    .describe("In an answer not in English: each caveat in the answer's language."),
  plain_answer_comparison: z.array(z.object({
    claim: z.string().trim().min(1).max(PLAIN_ANSWER_LIMITS.claimCharacters)
      .describe("One claim of the plain answer registered before this research, copied exactly as " +
        "manage_research_access listed it."),
    outcome: z.enum(PLAIN_ANSWER_OUTCOMES)
      .describe("confirmed: the research supports it; corrected: the research shows it is wrong; qualified: it holds " +
        "only in part or under conditions; not_checked: the research did not test it."),
    answer_quote: answerQuote.optional()
      .describe("With confirmed, corrected or qualified: the answer's own sentence stating that item's finding, used for one item only, " +
        "copied from answer_draft."),
    sources: z.array(z.string().trim().min(1).max(300)).max(10).optional()
      .describe("List studies audited in full text here (DOI, PMID or PMCID), videos whose comments were read here (video ID), " +
        "or, for a claim about what people report, forum threads read here (the link community_searches threads_read gives). " +
        "You may omit sources if answer_quote matches the quote in absence_claims and you give its backing. " +
        "For support_not_located, pass the literature search receipt. For other states, list the studies in that claim " +
        "and pass their full-text method audit receipts. For direct_null_evidence or bounded_exclusion, include the " +
        "estimate and its interval in the quote. You may also omit sources if answer_quote matches the change in " +
        "corrections and you declare by_user false because the research found the error.")
  }).strict()).max(PLAIN_ANSWER_LIMITS.claims).optional()
    .describe("With answer_draft, when a plain answer registered with manage_research_access before this research is " +
      "passed in receipts: for each of its claims, copied exactly, whether the research confirmed, corrected or " +
      "qualified it, or did not check it. A confirmation, correction or qualification gives the answer's sentence stating it and " +
      "what backs it, checked against this call's receipts and declarations. " +
      "plain_answer_note is the full comparison of the two, for AskRigor's panel; the result says what the answer's end gives from it."),
  findings_card: findingsCardSchema.optional()
    .describe("With answer_draft, when the answer cites a study or video verified here: the answer's best findings " +
      "for AskRigor's findings library, never claims the user corrected and no personal details, checked against the " +
      "answer and this call's verified sources, with public_value saying whether they would help anyone beyond this " +
      "person. A public card also gives its topic, and each finding the fields the findings description names, " +
      "checked against this call's binary_results, absence_claims and literature searches. Leave it out when the " +
      "answer cites none. In free " +
      "contributor mode a checked card is saved for the owner's review; in paid private mode, when a finding rests " +
      "on work a quick answer cannot do, it adds a caveat offering the save, which also asks to file this research's " +
      "map. Neither a card declared personal_only nor a rejected card is saved or offered, and neither holds back the " +
      "answer."),
  reported_model: z.string().trim().min(1).max(80).optional()
    .describe("Your model's name as your app reports it; kept, unverified, with a saved findings card.")
}).strict();

/**
 * Owner answer 416a (24 Nov 2026), while its switch holds for the account (closing-comparison.ts): the comparison's later
 * form, whose entries may also give the paper's sentence a point rests on. It is the published field with that one field
 * added, so the two cannot differ otherwise. A later input of finalize_research only for a call the switch holds for; for
 * any other it is a published input given in the wrong place, as before the switch. It is declared here, beside the field
 * it extends, since later-inputs.ts can't read this file.
 */
export const CLOSING_COMPARISON_LATER_INPUTS = Object.freeze({
  plain_answer_comparison: z.array(finalizeResearchInputSchema.shape.plain_answer_comparison.unwrap().element
    .extend({ source_sentence: comparisonSentenceSchema.optional() })).max(PLAIN_ANSWER_LIMITS.claims).optional()
    .describe("plain_answer_comparison's newer form, given here or at the top level (given in both, this one is used): " +
      "as the published input, and, for a point resting on a study read here (audited, read in full, or read as its " +
      "abstract), source_sentence: the study's own sentence the point rests on, copied whole and exactly in the " +
      "paper's language. The note shows that sentence when AskRigor finds it in the study's text it holds, and " +
      "otherwise says the AI says the research confirmed, corrected or qualified the point.")
} satisfies z.ZodRawShape);

// Later fields have one declaration, in later-inputs.ts, but for the comparison's later form above. The runtime parser
// sees them after the envelope is merged; the top-level schema used by tools/list is unchanged. The findings ledger's are
// fields only for a call the ledger is active for (Codex's sixth review of 17 Nov 2026, finding 3), and the comparison's
// later form only for a call owner answer 416a's switch holds for; for any other they are as before them.
interface FinalizeResearchInputFeatures {
  findingsLedger?: boolean;
  closingComparison?: boolean;
  evidenceMatch?: boolean;
}

export function finalizeResearchRuntimeInputSchema(
  { findingsLedger = false, closingComparison = false, evidenceMatch = false }: FinalizeResearchInputFeatures = {}) {
  const later = laterInputShape("finalize_research");
  const schema = finalizeResearchInputSchema.extend({
    ...later,
    answer_draft: finalizeResearchInputSchema.shape.answer_draft.describe(
      "The exact answer to check. Only source provenance and links, declared reading depth (with each cited key " +
      "source's reading and the answer's words for it, in later_inputs.source_reading), binary arithmetic and " +
      "shown figures, the named-harm screen, whether a statement taken back earlier in this conversation is still in the answer, " +
      "the quick-answer comparison and who paid for each key " +
      "source (later_inputs.key_sources[].funding) can block. Other " +
      "diagnostics are notes. State in your own words the limits that change what the person should believe or do; " +
      "their exact wording is not checked."),
    caveat_renderings: finalizeResearchInputSchema.shape.caveat_renderings.describe(
      "Optional legacy renderings of answer guidance. Limits may be reworded or translated directly; missing " +
      "or changed limit sentences do not create steps.")
  });
  // The checked input's type has the later form's optional field, which no call the switch doesn't hold for can give.
  const laterComparison = schema.extend(CLOSING_COMPARISON_LATER_INPUTS);
  const compared = closingComparison ? laterComparison : schema as unknown as typeof laterComparison;
  const withMatch = compared.extend(EVIDENCE_MATCH_LATER_INPUTS);
  const enabled = evidenceMatch ? withMatch : compared as typeof withMatch;
  // Read from the raw call (findings-ledger.ts): accepted as given, and never part of the checked input's type.
  return findingsLedger ? enabled.extend(FINDINGS_LEDGER_LATER_INPUTS) as unknown as typeof enabled : enabled;
}
export type FinalizeResearchInput = z.output<ReturnType<typeof finalizeResearchRuntimeInputSchema>>;

/**
 * The inputs ChatGPT's app shows the model only as "unknown": a two-branch union, and an object or array nested below
 * the second level (read-only Codex probes, 2026-10-16). The model sees no parameter description there, only the
 * tool's own, so their JSON goes into it. Tests parse every example with the schema and check that every hidden part
 * of the published schema has one.
 */
export const FINALIZE_RESEARCH_HIDDEN_SHAPES: ReadonlyArray<{
  paths: readonly string[];
  examples: readonly unknown[];
  note?: string;
}> = [
  { paths: ["intervention_identity.interventions"], note: "an unresolved item has no identity", examples: [[{
    study_ids: ["10.1000/example"], label: "…", status: "resolved",
    identity: { registry_code: "…", sponsor_or_maker: "…", current_product: "…" }
  }]] },
  // Atlas phase 3: an effect with its numbers, and a search that found nothing with its searches.
  { paths: ["findings_card.findings"], examples: [[{
    claim: "…", certainty: "moderate", applies_to: "…", answer_quote: "…", sources: ["10.1000/example"],
    why_not_usual: "…", what_would_change_it: "…", kind: "effect", subject: "…", subject_type: "supplement",
    direction: "benefit", numbers: [{
      outcome: "…", better: "more", option: "…", option_events: 30, option_total: 120, comparator: "…",
      comparator_events: 18, comparator_total: 120, follow_up: "12 weeks"
    }]
  }], [{
    claim: "…", certainty: "moderate", applies_to: "…", answer_quote: "…", sources: ["10.1000/example"],
    why_not_usual: "…", what_would_change_it: "…", kind: "nothing_found", subject: "…", subject_type: "treatment",
    direction: "descriptive", searches: [{ database: "pubmed", query: "…" }]
  }]] },
  { paths: ["corrections[].preventing_rule"], examples: ["Rule", "no_rule"] },
  { paths: ["community_searches[].queries"], examples: [["…"]] },
  { paths: ["community_searches[].threads_read"], examples: [[{ url: "https://example.org/t/1", title: "…" }]] },
  { paths: ["community_searches[].report_identity"], note: "or one such object", examples: [[{
    exposure: "…", reports_read: 5, firsthand_exact: 2, exposure_unclear: 1, other_exposure: 1, not_firsthand: 1,
    measured_after: 0
  }]] },
  { paths: ["community_searches[].review_corpora"], examples: [[{
    product: "…", reviews_read: 20, selection: "most_recent",
    outcome_search: { queries: ["…"], directions: ["benefit", "no_effect", "adverse"] },
    item_identity: { exact_product: 18, variant_unresolved: 2, other_variant_excluded: 0 }
  }]] },
  { paths: ["community_searches[].answer_quotes"], examples: [{
    benefit_reports: "…", no_effect_reports: "…", adverse_reports: "…", effect_on_answer: "…"
  }] },
  { paths: ["community_findings.product_corpora"], examples: [[{
    product: "…", video_ids: ["abcdefghijk"], exact_product_signal: "…"
  }]] },
  { paths: ["comparison_claims[].arms"], examples: [[
    { exposure: "…", dose: 6, unit: "mg" }, { exposure: "…", dose: null, unit: null }
  ]] },
  { paths: ["shopping.offers"], examples: [[{
    product: "…", url: "https://example.org/p/1", offer_state: "live_destination_orderable", role: "buy_option"
  }]] },
  { paths: ["scale_results[].range"], examples: [{ min: 0, max: 10 }] },
  { paths: ["scale_results[].values"], examples: [[4.5, 2]] },
  { paths: ["scale_results[].benchmark"], examples: [{ value: 1, kind: "minimal_important_difference" }, "none_established"] },
  { paths: ["mechanism_claims[].tissue"], examples: [{ measured: "…", claimed: "…" }] },
  { paths: ["harm_screen[].sources_searched"], examples: [["label", "case_reports"]] },
  { paths: ["absence_claims[].studies", "safety_claims[].studies", "mechanism_claims[].studies",
    "plain_answer_comparison[].sources"], examples: [["10.1000/example"]] }
];

// Limits the type does not show, which the 2026-10-16 regression's first calls broke.
const FINALIZE_RESEARCH_HIDDEN_LIMITS = "key_sources[].answer_marker is the visible label, 3 to 80 characters, not a " +
  "link; another_pass_estimate has at most 200 characters; answer_language is a language tag such as en or pt-BR.";

/** The tool description's sentence carrying the hidden shapes and limits. */
export const FINALIZE_RESEARCH_SHAPES_DESCRIPTION = "Nested inputs, as JSON: " +
  FINALIZE_RESEARCH_HIDDEN_SHAPES.map(({ paths, examples, note }) =>
    `${paths.join(", ")} ${examples.map((example) => JSON.stringify(example)).join(" or ")}` +
      (note === undefined ? "" : ` (${note})`)).join("; ") +
  `. ${FINALIZE_RESEARCH_HIDDEN_LIMITS}`;

/** The SDK uses draft-7 and input mode for tools/list (zod-json-schema-compat). */
export function finalizeResearchPublishedInputSchema({ relaxed }: { relaxed: boolean }): ConnectorJsonSchema {
  const strict = strictConnectorInputSchema(finalizeResearchInputSchema);
  return relaxed ? relaxedConnectorInputSchema(strict) : strict;
}

/**
 * Runtime acceptance is permissive on both surfaces; only the published schema differs. Its tool_list_version
 * carries the surface's version, which the model sends back.
 */
export function finalizeResearchConnectorInputSchema(relaxed: boolean, toolListVersion?: string) {
  const published = finalizeResearchPublishedInputSchema({ relaxed });
  const field = published.properties?.tool_list_version;
  return permissiveConnectorInputSchema(field === undefined ? published : {
    ...published,
    properties: {
      ...published.properties,
      tool_list_version: { ...field, description: toolListVersionDescription(toolListVersion) }
    }
  });
}

/** Optional empty lists mean none. Clone only the affected containers, preserving the raw call. */
export function normalizeFinalizeResearchInput(rawInput: unknown): unknown {
  const object = (value: unknown): value is Record<string, unknown> =>
    value !== null && typeof value === "object" && !Array.isArray(value);
  const empty = (value: unknown) => Array.isArray(value) && value.length === 0;
  if (!object(rawInput)) return rawInput;
  const input = { ...rawInput };
  if (empty(input.principal_communities)) delete input.principal_communities;
  if (object(input.intervention_identity)) {
    input.intervention_identity = { ...input.intervention_identity };
    if (empty((input.intervention_identity as Record<string, unknown>).interventions)) {
      delete (input.intervention_identity as Record<string, unknown>).interventions;
    }
  }
  if (Array.isArray(input.community_searches)) input.community_searches = input.community_searches.map((entry: unknown) => {
    if (!object(entry)) return entry;
    const copy = { ...entry };
    if (empty(copy.review_corpora)) delete copy.review_corpora;
    if (empty(copy.report_identity)) delete copy.report_identity;
    return copy;
  });
  if (object(input.named_target) && input.named_target.described_from === "video_description_only") {
    input.named_target = { ...input.named_target, described_from: "description_only" };
  }
  if (object(input.findings_card) && empty(input.findings_card.findings)) delete input.findings_card;
  return input;
}

/** Merge later inputs, keep independently usable fields, and return all format problems as notes. */
/**
 * `findingsLedger`: whether the findings ledger is active for this call, so that later_inputs.findings_ledger and
 * later_inputs.finding_responses are inputs of it; otherwise they are unknown inputs, as before the ledger (Codex's sixth
 * review of 17 Nov 2026, finding 3). `closingComparison`: whether owner answer 416a's switch holds for this call, so that
 * plain_answer_comparison takes its later form, at the top level or in later_inputs; otherwise it is as before the switch.
 */
export function parseFinalizeResearchInput(rawInput: unknown,
  { findingsLedger = false, closingComparison = false, evidenceMatch = false }: FinalizeResearchInputFeatures = {}):
  z.ZodSafeParseResult<FinalizeResearchInput> & {
  notes: string[]; droppedFindingsCard: boolean; droppedCard?: unknown; incompleteSafetyClaims?: boolean;
  droppedCarriedState?: true; incompleteFundingRecommendations?: boolean;
  readingConflicts?: { normalized: ReadonlyMap<string, Set<string>>; exact: ReadonlyMap<string, Set<string>> };
  reportedProvenance?: { model: unknown; execution: unknown };
  /** The study map as checked (owner answer 249a): each item at its place as given. */
  studyMap?: CheckedStudyMap;
  /** Each accepted community_leads entry's place as given, in order (5 November 2026). */
  leadPlaces?: number[];
} {
  const warnings = withoutNewOfficialWarningsInCall(rawInput);
  rawInput = warnings.input;
  const topLevel = new Set([...Object.keys(finalizeResearchInputSchema.shape), "later_inputs"]);
  // The usable later inputs are kept, each bad key dropped alone, and a key in both places takes its later form. Owner
  // answer 416a: the comparison is only read, so a later form that doesn't parse beside a top-level one that does gives
  // way to it, as the other inputs the check only reads do: before the switch the later one was set aside, and a usable
  // comparison must never be lost to it, as that would hold the answer back.
  const later = finalizeResearchLaterShape(findingsLedger, evidenceMatch);
  const { input, problems } = mergeLaterInputs("finalize_research", withoutRetiredBalance(rawInput), topLevel,
    closingComparison ? { ...later, ...CLOSING_COMPARISON_LATER_INPUTS } : later, { keepUsable: true,
      fallback: closingComparison ? new Set([...TOP_LEVEL_FALLBACK_INPUTS, "plain_answer_comparison"])
        : TOP_LEVEL_FALLBACK_INPUTS });
  const notes = problems.map(({ path, message, kind }) =>
    kind === "dropped" ? `${inputPath(path)}: dropped. ${message}` : `${inputPath(path)}: ${message}`);
  // The test marker, read from the raw call on its own: a value other than "off", or later_inputs sent as text, is read
  // as off, which a note says (the recheck of 5 Nov 2026).
  if (warnings.omitted) notes.push(OFFICIAL_WARNINGS_OMITTED);
  const marker = findingsSaveMarker(rawInput).note;
  if (marker !== undefined) notes.push(marker);
  const runtime = finalizeResearchRuntimeInputSchema({ findingsLedger, closingComparison, evidenceMatch });
  const object = input !== null && typeof input === "object" && !Array.isArray(input);
  const essential = object ? ["answer_draft", "research_target"].flatMap((key) => {
    const field = key as "answer_draft" | "research_target";
    const value = (input as Record<string, unknown>)[field];
    const checked = finalizeResearchInputSchema.shape[field].safeParse(value);
    return checked.success && value !== undefined ? [] : [{ code: "custom" as const, path: [field],
      message: `The final check needs usable ${field}.` }];
  }) : [{ code: "custom" as const, path: [], message: "The final check needs a call object with answer_draft and research_target." }];
  if (essential.length > 0) return { success: false, error: new z.ZodError(essential) as z.ZodError<FinalizeResearchInput>, notes, droppedFindingsCard: false };
  const normalized = normalizeFinalizeResearchInput(input) as Record<string, unknown>;
  let droppedFindingsCard = false;
  let droppedCard: unknown;
  if (normalized.findings_card !== undefined) {
    // The card's later shape (owner answer 219b), which accepts each finding's YouTube-comments declaration.
    const supplied = normalized.findings_card as { findings?: unknown[] };
    if (Array.isArray(supplied?.findings)) supplied.findings.forEach((f, i) => {
      if (f !== null && typeof f === "object" && "official_warnings" in f &&
          !officialWarningsCardSchema.safeParse(f.official_warnings).success)
        notes.push(`findings_card.findings[${i}].official_warnings: omitted; invalid or unsafe optional declaration. The finding can still be saved.`);
    });
    const card = runtime.shape.findings_card.safeParse(normalized.findings_card);
    if (!card.success) {
      notes.push(...droppedInputNotes(card.error.issues, ["findings_card"]));
      droppedCard = normalized.findings_card;
      delete normalized.findings_card;
      droppedFindingsCard = true;
    }
  }
  // Owner answer 249a: the study map is read an item at a time, so an item left out never moves the others' places in
  // its notes and result; the map as accepted then passes through the parser unchanged.
  let studyMap: CheckedStudyMap | undefined;
  if (normalized.study_map !== undefined) {
    const read = readStudyMap(normalized.study_map);
    notes.push(...read.notes);
    studyMap = read.map;
    if (read.given === undefined) delete normalized.study_map;
    else normalized.study_map = read.given;
  }
  // So are the leads from people's reports (5 November 2026): an entry left out never moves the others' places.
  let leadPlaces: number[] | undefined;
  if (normalized.community_leads !== undefined) {
    const read = readCommunityLeads(normalized.community_leads);
    notes.push(...read.notes);
    if (read.leads === undefined) delete normalized.community_leads;
    else {
      normalized.community_leads = read.leads;
      leadPlaces = read.places;
    }
  }
  const salvaged = salvageFinalizeInput(runtime, normalized, notes);
  // Owner answer 237a: a source line left out for its shape gets the exact shape once, after its field notes, so the next
  // call's lines are looked up (the owner regressions on #412's build, judged 6 Nov 2026: 11 of 12 runs first sent their
  // lines with field names of their own, and each cost a check). Exact: the line doesn't parse; no name is guessed.
  const givenLines = normalized.source_lines;
  if (givenLines !== undefined && (!Array.isArray(givenLines) ||
      givenLines.some((line) => !sourceLineSchema.safeParse(line).success))) {
    notes.push(SOURCE_LINE_SHAPE_NOTE);
  }
  // So does a source_reading entry, with its three fields (owner answer 493 1c, later-inputs.ts).
  const readingShape = sourceReadingShapeNote(normalized.source_reading);
  if (readingShape !== undefined) notes.push(readingShape);
  // Salvage can discard unrecognized keys. Do not let it pick a side when two accounts disagree,
  // or let an honest second entry for the same study hide a conflicting one. Leave other studies intact.
  const conflicts = new Map<string, Set<string>>();
  const exact = new Map<string, Set<string>>();
  const rememberConflict = (map: Map<string, Set<string>>, source: string, fields: string) => {
    const pairs = map.get(source) ?? new Set<string>();
    pairs.add(fields);
    map.set(source, pairs);
  };
  if (readingShape !== undefined && Array.isArray(normalized.source_reading)) {
    for (const [i, entry] of normalized.source_reading.entries()) {
      if (typeof entry?.source !== "string") continue;
      for (const [field, extra] of [["reading", "read_depth"], ["quote", "answer_quote"]] as const) {
        if (Object.hasOwn(entry, field) && Object.hasOwn(entry, extra) && entry[field] !== entry[extra]) {
          rememberConflict(conflicts, normalizeIdentifier(entry.source), `${field} and ${extra}`);
          rememberConflict(exact, entry.source.trim(), `${field} and ${extra}`);
          notes.push(`source_reading[${i}]: ${field} and ${extra} disagree. Left out all readings of this source. Check the source and draft, then give one account.`);
        }
      }
    }
    const clean = salvaged as { source_reading?: SourceReadingQuote[] } | undefined;
    if (conflicts.size && clean?.source_reading) {
      // Own-account links and markers are exact, including the fragment. Key studies use normalized IDs.
      clean.source_reading = clean.source_reading.filter(line => isOwnReading(line.reading)
        ? !exact.has(line.source.trim()) : !conflicts.has(normalizeIdentifier(line.source)));
    }
  }
  const parsed = runtime.safeParse(salvaged);
  // The later list replaces the top-level list. Never let salvage turn a partial funding reply into a pass
  // by dropping a key source, including when the later list is the only list supplied.
  const rawLater = rawInput !== null && typeof rawInput === "object" && !Array.isArray(rawInput)
    ? (rawInput as Record<string, unknown>).later_inputs : undefined;
  if (parsed.success && rawLater !== null && typeof rawLater === "object" && Object.hasOwn(rawLater, "key_sources") &&
      (!Array.isArray(normalized.key_sources) || parsed.data.key_sources.length < normalized.key_sources.length)) {
    return { success: false, error: new z.ZodError([{ code: "custom", path: ["key_sources"],
      message: `Give the complete later_inputs.key_sources list, including id, status (${KEY_SOURCE_STATUSES.join(", ")}), read_depth (${READ_DEPTH_VALUES.join(", ")}) and study funding (${FUNDING_STATUSES.join(", ")}; not_checked if unchecked). Match actual reading and receipts.` }]) as z.ZodError<FinalizeResearchInput>, notes, droppedFindingsCard: false };
  }
  return { ...parsed, notes: [...new Set(notes)], droppedFindingsCard,
    ...(conflicts.size === 0 ? {} : { readingConflicts: { normalized: conflicts, exact } }), ...(droppedFindingsCard ? { droppedCard } : {}),
    ...(parsed.success && normalized.carried_state !== undefined && parsed.data.carried_state === undefined
      ? { droppedCarriedState: true as const } : {}),
    // Salvage can drop an entry or truncate the list. Its surviving quotes still serve the other checks.
    incompleteSafetyClaims: !safetyClaimsComplete(rawInput, parsed.success ? parsed.data.safety_claims : undefined),
    // A malformed recommendation may be dropped or shortened by salvage. Do not sign away any funding caution
    // from the remaining recommendations unless the original effective list was readable.
    incompleteFundingRecommendations: !fundingRecommendationsSchema.safeParse(normalized.funding_recommendations).success,
    reportedProvenance: { model: normalized.reported_model, execution: normalized.reported_execution },
    ...(studyMap === undefined || !parsed.success || parsed.data.study_map === undefined ? {} : { studyMap }),
    ...(leadPlaces === undefined ? {} : { leadPlaces }) };
}

/**
 * Whether a call's safety_claims declaration is complete, so the tie of saved findings to safety claims can rely on it
 * (owner answer 490a with 2b; the review of 12 Dec 2026, finding 2). Decided in this one place, from the raw call:
 * complete only when the top-level safety_claims is a list, every entry of it was kept, and later_inputs is absent,
 * null or a plain object without a safety_claims of its own. Anything else makes every finding of the card wait: a list
 * left out, sent as text, cut at its limit or with an entry dropped, and a list sent in later_inputs, also inside a
 * later_inputs that arrives as text or as a list, which is dropped whole.
 */
function safetyClaimsComplete(raw: unknown, kept: readonly unknown[] | undefined): boolean {
  const plain = (value: unknown): value is Record<string, unknown> =>
    value !== null && typeof value === "object" && !Array.isArray(value);
  if (!plain(raw)) return false;
  const later = raw.later_inputs;
  return Array.isArray(raw.safety_claims) && kept !== undefined && kept.length === raw.safety_claims.length &&
    (later === undefined || later === null || (plain(later) && !Object.hasOwn(later, "safety_claims")));
}

const REPORT_RECEIPT_REASONS = ["unverified", "research_target_mismatch"] as const;
let defaultReportValues: ((value: unknown) => boolean) | undefined;
function stoppedReport(outcome: Extract<ReturnType<typeof advanceCheckRound>, { status: "stopped" }>,
  options: FinalizeResearchOptions, receipts: readonly string[], offTarget: readonly number[] = []) {
  const versions = options.runningVersions ?? { build: askrigorBuildCommitFromEnv(), ...REPORT_PROTOCOL_VERSIONS };
  const allowed = options.runningVersions === undefined
    ? defaultReportValues ??= reportValueCheck(finalizeResearchInputSchema, Object.values(REPORT_PROTOCOL_VERSIONS))
    : reportValueCheck(finalizeResearchInputSchema, [versions.hrp, versions.universal]);
  const passed: ReportReceipt[] = receipts.map((token, index) => {
    const result = verifyResearchReceipt(token, { secret: options.secret!, ...(options.now === undefined ? {} : { now: options.now }) });
    if (result.ok) return { kind: result.kind, ...(offTarget.includes(index) ? { reason: "research_target_mismatch" } : {}) };
    const kind = token.split("~")[1];
    return { kind: RESEARCH_RECEIPT_KINDS.some((name) => name === kind) ? kind! : REPORT_RECEIPT_REASONS[0], reason: result.reason };
  });
  const check_report = buildCheckReport(outcome, { versions, allowed, receipts: passed });
  const bug_report = stoppedCheckBugReport(outcome, allowed);
  return { check_report, check_report_token: issueCheckReportToken(check_report, options.secret!),
    ...(bug_report === undefined ? {} : { bug_report }) };
}

function invalidFinalizeResearchInput(error: z.ZodError, options: FinalizeResearchOptions, notes: string[],
  raw: unknown): FinalizeResearchOutput {
  const fields = [...new Set(error.issues.map(({ path }) => path[0]).filter((field) => typeof field === "string"))];
  const incompleteKeys = error.issues.find((issue) => issue.code === "custom" && issue.path[0] === "key_sources");
  const explanations: Readonly<Record<string, string>> = {
    answer_draft: "answer_draft is the actual answer to check (nonblank text, up to 60,000 characters)",
    research_target: "research_target is the question the research answered (nonblank text, up to 5,000 characters)",
  };
  const message = incompleteKeys?.message ?? (options.legacyMalformedInput === true
    ? fields.length === 0
      ? "The final check needs a call object with answer_draft and research_target."
      : `The final check needs usable ${fields.join(" and ")}: answer_draft is the answer to check; research_target is the question the research answered.`
    : fields.length === 0
    ? "The final check needs a call object: answer_draft is the actual answer to check; research_target is the question the research answered. Send them in a finalize_research call object."
    : `The final check needs usable ${fields.join(" and ")}: ${fields.map((field) =>
      Object.hasOwn(explanations, field) ? explanations[field] : `${field} must follow its input declaration`).join("; ")}. Fix the named fields and call finalize_research again.`);
  const prior = raw !== null && typeof raw === "object" && "round_token" in raw ? raw.round_token : undefined;
  const retry = options.secret === undefined ? undefined : skipFollowUpOnRetry(prior, {
    secret: options.secret, now: options.now?.() ?? new Date(), skipFollowUp: options.skipFollowUp,
  });
  if (retry) notes = [...notes, "Follow-up learning is off for this turn. Use this result's round_token and " +
    "send later_inputs.follow_up = 'off' on every retry."];
  return {
    contract: FINALIZE_RESEARCH_CONTRACT, status: "not_ready", next_steps: [message],
    ...(retry === undefined ? {} : { round_token: retry }),
    repair_plan: repairPlan(["correct_call_inputs"], []),
    next_step_kinds: ["input_invalid"], unchecked_line: uncheckedLine(["input_invalid"]),
    ...(notes.length === 0 ? {} : { notes }),
    limits: [], caveats: [], must_report: [], receipts_verified: 0, receipts_rejected: [], answer_checked: false,
    sources: { validated: [], lead_only: [] },
    community: { decision: "not_declared", surveys: 0, discovery_rounds: 0, saturated: false, depth: "first_pass",
      first_pass_complete: false, open_leads: [], audited_videos: [], material_videos: [], principal_communities: [], communities_searched: [] },
    findings_card: options.findings === "private" ? privateFindings() : options.findings === "closed" ? closedFindingsLibrary() : noFindingsCard(),
    // Owner answer 310a: every result of a marked call says so, also one whose input could not be read.
    ...(options.aiReadings === "caller" ? { ai_readings: { by: "caller" as const } } : {})
  };
}

/** Owner answer 310a: what a marked call's result says: who made the AI readings, and what the call declared. */
function callerReadings(input: FinalizeResearchInput): NonNullable<FinalizeResearchOutput["ai_readings"]> {
  return { by: "caller", declared: {
    ...(input.safety_question === undefined ? {} : { safety_question: input.safety_question }),
    safety_claims: (input.safety_claims ?? []).length,
    harm_screen: (input.harm_screen ?? []).length,
    scale_results: (input.scale_results ?? []).length,
    binary_results: (input.binary_results ?? []).length,
    absence_claims: (input.absence_claims ?? []).length,
    key_terms: (input.key_terms ?? []).length,
    recommendations: (input.recommendations ?? []).length,
  } };
}

function retractedStatementShown(draft: string, statement: string, changes: readonly string[]): boolean {
  const shownText = displayedProse(draft).map((block) => caveatText(visibleText(block))).join("\n");
  const occurrences = (text: string): number[] => {
    const found: number[] = [];
    if (text === "") return found;
    for (let at = shownText.indexOf(text); at >= 0; at = shownText.indexOf(text, at + 1)) found.push(at);
    return found;
  };
  const form = (text: string) => quoteForm(text.replace(MARKDOWN_LINK_TEXT, "$1"));
  const wrong = form(statement);
  if (!/[\p{L}\p{N}]/u.test(wrong)) return false;
  const inChange = changes.flatMap((change) => {
    const changed = form(change);
    return occurrences(changed).map((start) => [start, start + changed.length] as const);
  });
  return occurrences(wrong).some((start) => !inChange.some(([from, to]) => start >= from && start + wrong.length <= to));
}

const optionKey = (text: string) => text.trim().toLowerCase();

// The ledger and the rejected list hold at most this many entries; at that size the model chooses which to keep.
/** A push-only view of the check's steps that files each one under a kind, for a helper that only adds steps. */
function stepSink(addStep: (kind: NextStepKind, ...steps: RuleInput[]) => void, kind: NextStepKind): Pick<RuleInput[], "push"> {
  return {
    push: (...steps: RuleInput[]) => {
      addStep(kind, ...steps);
      return steps.length;
    }
  };
}

// The line an answer given before the final check passes ends with (AskRigor#354). The server never sees which answer
// the user gets, so it cannot hold one back; the answer says itself that the check has not passed, and why, from the
// kinds of step still open.
export const UNCHECKED_LINE_START = "AskRigor's final check has not passed";
const CHECK_LINE = "AskRigor checked a draft of this answer.";
/**
 * Owner answer 310a: what a passing check line adds when the caller made the AI readings, so the person reading the
 * answer knows which part ran where.
 */
export const CALLER_READINGS_CHECK_LINE = " The rule checks ran on AskRigor's server; the app that ran this " +
  "research made the check's AI readings.";
/** The second reading's reason on a call that leaves the AI readings to its caller. */
export const SECOND_READING_LEFT_TO_CALLER = "left_to_caller";
// Owner answer 205a: the answer states only the limits that matter for the person, so the line points to none.
const LIMITED_CHECK_LINE = "AskRigor checked a draft of this answer, with the limits it found.";
const UNCHECKED_ANSWER_KINDS: ReadonlySet<NextStepKind> =
  new Set(["declaration", "answer_draft", "carried_state", "second_reading", "tool_list"]);

// Owner answer 172a: research the check stopped asking for, because it came back unchanged three rounds running, is
// reported as failing rather than unfinished.
function uncheckedReasons(kinds: readonly NextStepKind[], researchStuck: boolean): string[] {
  const open = new Set(kinds);
  return [
    ...(open.has("input_invalid") ? ["the check could not run"] : []),
    ...(open.has("research") ? ["research this answer needs is unfinished"] : []),
    ...(researchStuck ? ["a research step kept failing"] : []),
    ...(open.has("receipt_rejected") ? ["some of its research records did not verify"] : []),
    ...([...open].some((kind) => UNCHECKED_ANSWER_KINDS.has(kind)) ? ["some of its statements were not checked"] : [])
  ];
}

export function uncheckedLine(kinds: readonly NextStepKind[], researchStuck = false): string {
  const reasons = uncheckedReasons(kinds, researchStuck);
  return reasons.length === 0 ? `${UNCHECKED_LINE_START}.` : `${UNCHECKED_LINE_START}: ${listOf(reasons, "and")}.`;
}

/** The kinds a check left open, research it stopped asking for counted apart, for the reasons it gives. */
function roundReasonKinds(open: readonly CheckStep[], stuck: readonly CheckStep[]): { kinds: NextStepKind[]; researchStuck: boolean } {
  return {
    kinds: [...new Set([...open, ...stuck.filter(({ kind }) => kind !== "research")].map(({ kind }) => kind))],
    researchStuck: stuck.some(({ kind }) => kind === "research")
  };
}

const MAX_CARRIED_OBSERVATIONS = 30;
const MAX_CARRIED_REJECTED = 12;

/** Earlier turns are enforced; the current turn's latest declaration is still revisable. */
/**
 * The carried observations from earlier turns. Those a check of the call's own turn first declared are that turn's
 * drafts, which its later checks may reword or drop (5 Nov 2026: a reworded entry was called left out, and runs then
 * declared it twice); a token without turn_observations counts all as earlier.
 */
function earlierObservations(carried: CarriedState | undefined, turn: string): CarriedState["observations"] {
  if (carried === undefined) return [];
  if (carried.turn !== turn) return carried.observations;
  const own = new Set(carried.turn_observations ?? []);
  return carried.observations.filter((_, index) => !own.has(index));
}

/**
 * How the read-depth step names what the receipts show when the bar an entry is held to is only what a full-text lead
 * found readable: the reading they do show read beside the lead, or that they show none (Greptile's review of #441,
 * 13 Nov 2026).
 */
function leadBarRead(read: AnswerReading | undefined): CheckRule {
  return read === undefined
    ? rule`this call's receipts show: they show no reading of it, only a full-text lead that `
    : rule`this call's receipts show: they show ${read} (${answerReadingRule(read)}), and a full-text lead that `;
}

/**
 * The line that stands for the notes an earlier check of this turn gave, which this check does not repeat. After a
 * repeat pass, the turn's last check (`lastCheck`), it also says none of them asks for another check: a note it stands
 * for may have ended "check the answer again" (13 Nov 2026).
 */
export function repeatedNotesLine(count: number, lastCheck = false): string {
  return `${count === 1 ? "One note" : `${count} notes`} an earlier check of this turn gave ${count === 1 ? "is" : "are"} ` +
    `not repeated. ${count === 1 ? "It still stands" : "Each still stands"} unless the draft or this call's declarations ` +
    `already meet it, in your own words; none asks you to remove a source or claim${lastCheck
      ? ", and none asks for another check in this turn" : ""}.`;
}

/**
 * Kinds of note that describe the call's own input or the conversation's continuity, which come back at every check
 * while they stand: their wording can stay the same while the entry they name changes (review of 5 Nov, a withdrawn
 * name given wrongly in two ways).
 */
const ALWAYS_REPEATED_NOTE_KINDS: ReadonlySet<NextStepKind> = new Set(["input_invalid", "receipt_rejected", "carried_state",
  "tool_list"]);

/** A short digest of a note, so a carried state can say which notes its turn has given. */
function noteDigest(note: string): string {
  return createHash("sha256").update(note).digest("hex").slice(0, 12);
}

function earlierNamedCommunities(carried: CarriedState | undefined, turn: string): string[] {
  return [...new Set([...(carried?.named_communities ?? []),
    ...(carried?.turn === turn ? [] : carried?.current_turn_named_communities ?? [])])];
}

function checkCarriedState(input: FinalizeResearchInput, secret: string, turn: string, nextSteps: Pick<RuleInput[], "push">):
  { carried?: CarriedState; invalid: boolean; firstTurn: boolean; previousOpen?: NextStepKind[] } {
  let carried: CarriedState | undefined;
  let invalid = false;
  if (input.carried_state !== undefined) {
    const verified = verifyCarriedState(input.carried_state, { secret });
    if (verified.ok) carried = verified.state;
    // The result gives one continuity note below; the answer's advisory notes must not
    // tell the caller to choose a different token or repeat that instruction.
    else invalid = true;
  }
  const rejected = new Set((input.rejected_options ?? []).map(optionKey));
  const reopened = new Set((input.reopened ?? []).map(optionKey));
  const earlierNames = earlierNamedCommunities(carried, turn);
  const withdrawn = new Set((input.withdrawn_named_communities ?? []).map(({ name }) => name));
  for (const [index, { name }] of (input.withdrawn_named_communities ?? []).entries()) {
    if (!earlierNames.includes(name)) nextSteps.push(rule`withdrawn_named_communities[${index}].name is not an enforced earlier-turn name in carried_state: give an exact enforced name.`);
  }
  if (earlierNames.filter((name) => !withdrawn.has(name)).length > 8) nextSteps.push(
    rule`carried_state has more earlier-turn community names than principal_communities can hold: use withdrawn_named_communities with name and reason to keep at most eight. No name is dropped automatically.`);
  if (carried !== undefined) {
    const declared = input.user_observations ?? [];
    const observations = new Set(declared.map(({ observation }) => observation));
    const dropped = declared.length >= MAX_CARRIED_OBSERVATIONS
      ? []
      : earlierObservations(carried, turn).filter(({ observation }) => !observations.has(observation));
    for (const { observation } of dropped.slice(0, 10)) nextSteps.push(rule`user_observations leaves out ${JSON.stringify(observation)} from an earlier turn of this conversation: keep it in these words, which the check compares exactly, marked withdrawn or uncertain if its source took it back.`);
    if (dropped.length > 10) nextSteps.push(rule`and ${dropped.length - 10} more earlier observations.`);
    if ((input.rejected_options ?? []).length < MAX_CARRIED_REJECTED) {
      for (const option of carried.rejected) {
        if (!rejected.has(optionKey(option)) && !reopened.has(optionKey(option))) nextSteps.push(rule`rejected_options leaves out ${option}, which the user rejected earlier in this conversation: keep it, or list it in reopened if the user reopened it.`);
      }
    }
    if (carried.primary_outcome !== undefined) {
      const goal = carried.primary_outcome;
      if (input.primary_outcome === undefined) nextSteps.push(rule`Give primary_outcome: the user's main goal carried from earlier in this conversation is ${JSON.stringify(goal)}.`);
      else if (input.primary_outcome.trim() !== goal.trim() && input.primary_outcome_changed !== true) nextSteps.push(rule`primary_outcome differs from the main goal carried from earlier in this conversation (${JSON.stringify(goal)}): keep it, or set primary_outcome_changed if the user changed it.`);
    }
    if (input.principal_communities !== undefined) {
      const named = new Set(input.principal_communities.filter(({ named_by_user }) => named_by_user === true).map(({ name }) => name));
      for (const name of earlierNames) if (!withdrawn.has(name) && !named.has(name)) nextSteps.push(rule`principal_communities leaves out ${name}, which the user named earlier in this conversation: keep it with named_by_user, or withdraw it in withdrawn_named_communities with name and reason.`);
    }
  }
  for (const [i, { intervention }] of (input.recommendations ?? []).entries()) {
    if (rejected.has(optionKey(intervention)) && !reopened.has(optionKey(intervention))) nextSteps.push(rule`recommendations[${i}] puts forward ${intervention}, which the user rejected: leave it out, or list it in reopened if the user reopened it.`);
  }
  const sameTurn = carried?.turn === turn;
  const previousOpen = sameTurn ? carried?.previous_open
    : carried?.last_status === "not_ready" ? carried.open_kinds ?? [] : undefined;
  return {
    ...(carried === undefined ? {} : { carried }), invalid,
    firstTurn: input.carried_state === undefined || (sameTurn && carried?.first_turn === true),
    ...(previousOpen === undefined ? {} : { previousOpen })
  };
}

/**
 * Earlier-turn state only grows or changes by declaration: what a call leaves out is carried on (and the check says so), so a
 * later call cannot shed it by passing this call's token. A withdrawn mark, a reopened option or a changed goal
 * changes it. The call's turn id, first-turn flag and earlier turn's open kinds distinguish state passed within
 * this turn from state passed into a later one; the round token alone identifies the call's turn.
 */
function researchPlan(input: FinalizeResearchInput): CarriedState["research_plan"] {
  return input.open_leads === undefined && input.another_pass_estimate === undefined ? undefined : {
    research_target: input.research_target,
    ...(input.open_leads === undefined ? {} : { open_leads: input.open_leads }),
    ...(input.another_pass_estimate === undefined ? {} : { another_pass_estimate: input.another_pass_estimate })
  };
}

function buildCarriedState(input: FinalizeResearchInput, carried: CarriedState | undefined, options: FinalizeResearchOptions,
  check: { status: "ready" | "ready_with_limits" | "not_ready"; open: NextStepKind[]; caveats: readonly string[];
    turn: string; firstTurn: boolean; previousOpen?: NextStepKind[]; notes: readonly string[];
    workFindings?: CarriedState["work_findings"] }):
  { carry_forward: string; carried: CarriedState } | "too_large" | undefined {
  if (options.secret === undefined) return undefined;
  const reopened = new Set((input.reopened ?? []).map(optionKey));
  // Owner 195: retractions persist even when advisory caveats contain the same words.
  const retracted = [...(carried?.retracted ?? []), ...(input.corrections ?? []).map(({ retracted }) => retracted)]
    .map((text) => text.slice(0, 200));
  // Keep the latest occurrence of each statement, then the latest twelve statements.
  const latest = [...new Set([...retracted].reverse())].reverse().slice(-12);
  const given = input.user_observations;
  const kept = new Set((given ?? []).map(({ observation }) => observation));
  const earlier = earlierObservations(carried, check.turn);
  // A call that leaves user_observations out declares nothing new, so the state's observations carry as they were,
  // this turn's drafts with their places (review of 5 Nov: leaving it out, or a later_inputs problem dropping it, erased
  // them). Given, this turn's latest list replaces its drafts, and earlier turns' entries stay.
  const observations = given === undefined ? carried?.observations ?? []
    : [...given, ...earlier.filter(({ observation }) => !kept.has(observation))].slice(0, MAX_CARRIED_OBSERVATIONS);
  const earlierTexts = new Set(earlier.map(({ observation }) => observation));
  const turnObservations = given === undefined ? carried?.turn === check.turn ? carried.turn_observations ?? [] : []
    : observations.flatMap(({ observation }, index) => earlierTexts.has(observation) ? [] : [index]);
  const turnNotes = [...new Set([...(carried?.turn === check.turn ? carried.turn_notes ?? [] : []),
    ...check.notes.map(noteDigest)])].slice(-TURN_NOTES_KEPT);
  const rejectedKeys = new Set<string>();
  const rejected = [...(input.rejected_options ?? []), ...(carried?.rejected ?? [])].filter((option) => {
    const key = optionKey(option);
    if (reopened.has(key) || rejectedKeys.has(key)) return false;
    rejectedKeys.add(key);
    return true;
  }).slice(0, MAX_CARRIED_REJECTED);
  const carriedGoal = carried?.primary_outcome;
  const goal = input.primary_outcome === undefined || (carriedGoal !== undefined &&
      input.primary_outcome.trim() !== carriedGoal.trim() && input.primary_outcome_changed !== true)
    ? carriedGoal ?? input.primary_outcome
    : input.primary_outcome;
  const earlierNames = earlierNamedCommunities(carried, check.turn);
  const withdrawn = new Set((input.withdrawn_named_communities ?? []).map(({ name }) => name)
    .filter((name) => earlierNames.includes(name)));
  const namedCommunities = earlierNames.filter((name) => !withdrawn.has(name));
  if (namedCommunities.length > 8) return "too_large";
  const state: CarriedState = {
    v: 2, issued_at: (options.now?.() ?? new Date()).toISOString(),
    observations, retracted: latest,
    ...(researchPlan(input) === undefined ? {} : { research_plan: researchPlan(input) }),
    ...(goal === undefined ? {} : { primary_outcome: goal }),
    rejected,
    named_communities: namedCommunities,
    current_turn_named_communities: input.principal_communities === undefined
      ? carried?.turn === check.turn ? carried.current_turn_named_communities.filter((name) => !withdrawn.has(name)) : []
      : [...new Set(input.principal_communities.filter(({ name, named_by_user }) => named_by_user === true && !withdrawn.has(name))
        .map(({ name }) => name))],
    last_status: check.status,
    ...(check.status === "not_ready" ? { open_kinds: check.open } : {}),
    turn: check.turn,
    ...(check.workFindings === undefined ? {} : { work_findings: check.workFindings }),
    first_turn: check.firstTurn,
    ...(check.previousOpen === undefined ? {} : { previous_open: check.previousOpen }),
    ...(turnObservations.length === 0 ? {} : { turn_observations: turnObservations }),
    ...(turnNotes.length === 0 ? {} : { turn_notes: turnNotes })
  };
  const token = issueCarriedState(state, { secret: options.secret });
  if (token === undefined) return "too_large";
  const checked = verifyCarriedState(token, { secret: options.secret });
  return checked.ok ? { carry_forward: token, carried: checked.state } : undefined;
}

const finalizationStatusSchema = z.enum([
  "ready",
  "ready_with_limits",
  "not_ready",
  "stopped",
  "receipts_unavailable"
]);
const roundStepSchema = z.object({ kind: z.enum(NEXT_STEP_KINDS), step: z.string() }).strict();

// Retain published descriptions for the frozen catalog; runtime guidance is updated below.
const finalizeResearchRetainedOutputSchema = z.object({
  contract: z.string().describe("Records the server's finalize_research input contract version."),
  status: finalizationStatusSchema,
  research_plan: researchPlanSchema.optional(),
  notes: z.array(z.string()).optional(),
  checked_answer: z.string().optional()
    .describe("When ready or ready_with_limits with answer_draft: the exact answer_draft this check read, byte for " +
      "byte, returned only to its caller and shown in the result panel; not stored or logged."),
  next_steps: z.array(z.string()),
  next_step_kinds: z.array(z.enum(NEXT_STEP_KINDS))
    .describe("Each next step's kind, in the same order: input_invalid, the inputs failed and the check did not run; " +
      "receipt_rejected, a receipt did not verify or is for another research target; research, a search, reading, " +
      "audit or community lane is not done; declaration, a declaration is missing, incomplete or inconsistent; " +
      "answer_draft, the draft does not yet say, show or link what it must; carried_state, the conversation's " +
      "carried state; second_reading, a sentence a second reading found; tool_list, the connector-refresh hint."),
  unchecked_line: z.string().optional()
    .describe("When not_ready or stopped: the line an answer given before this check passes ends with, saying why it is unchecked. " +
      "Such an answer also says at its start that it is partial, and gives no ranking or verdict that a step still " +
      "open could change."),
  previous_check: z.object({
    status: z.literal("not_ready"),
    open: z.array(z.enum(NEXT_STEP_KINDS))
  }).strict().optional()
    .describe("When the carried state shows that the previous final check in this conversation did not pass: the " +
      "kinds of step it left open. An answer given after it went out unchecked."),
  round: z.object({
    number: z.number().int().min(1).max(CHECK_ROUND_LIMIT),
    limit: z.literal(CHECK_ROUND_LIMIT)
  }).strict().optional()
    .describe("Which of this turn's rounds this call was, including a passing check, and the limit."),
  round_token: z.string().optional()
    .describe("When ready, ready_with_limits or not_ready: passed back exactly as round_token in this turn's next finalize_research call."),
  stuck_steps: z.array(roundStepSchema).optional()
    .describe("When not_ready: steps that came back unchanged three rounds running, which the check stopped asking " +
      "for. An answer given now names them as what AskRigor could not do."),
  stopped: z.object({
    reason: z.enum(["limit", "stuck"]),
    could_not: z.array(roundStepSchema),
    next_turn: z.array(roundStepSchema),
    short_reason: z.string()
  }).strict().optional()
    .describe("When stopped: why the check stopped (the round limit, or only steps that kept coming back were left), " +
      "what AskRigor could not do this turn, what the next turn can do, and the short reason the answer's last line " +
      "and the result panel give."),
  bug_report: z.string().optional()
    .describe("When stopped with steps AskRigor could not do: the first masked rule and the number of other steps; shown before " +
      "asking whether AskRigor may send it."),
  check_report: checkReportSchema.optional()
    .describe("When stopped: the server's bounded debug report, with fixed rule wording and only exact server-owned names or whole numbers; all other inserted values are masked."),
  check_report_token: z.string().optional()
    .describe("When stopped: pass verbatim to submit_lesson_candidate as check_report_token only after the user agrees to send the shown bug report."),
  limits: z.array(z.string()).describe(
    "Material limits, all shown beneath a passing checked answer in the panel. That answer states in its own words " +
    "those that change what the person should believe or do; an answer whose check has not passed states them all."),
  caveats: z.array(z.string())
    .describe("Sentences the answer shows as written, in the answer's language, under every check status; missing or reworded text does not block."),
  must_report: z.array(z.string())
    .describe("What the answer must report from each evidence lane researched, even when weak or neutral."),
  check_line: z.string().optional(),
  receipts_verified: z.number().int().nonnegative(),
  receipts_rejected: z.array(z.object({
    index: z.number().int().nonnegative(),
    reason: z.string()
  }).strict()),
  community: z.object({
    decision: z.enum(["researched", "not_relevant", "not_declared"]),
    surveys: z.number().int().nonnegative(),
    discovery_rounds: z.number().int().nonnegative(),
    saturated: z.boolean(),
    depth: z.enum(["first_pass", "deep"]),
    first_pass_complete: z.boolean(),
    open_leads: z.array(z.string()),
    audited_videos: z.array(z.string()),
    material_videos: z.array(z.string()),
    principal_communities: z.array(z.string()),
    communities_searched: z.array(z.string())
  }).strict(),
  sources: z.object({
    validated: z.array(z.string()),
    lead_only: z.array(z.string())
  }).strict(),
  answer_checked: z.boolean().describe("Whether answer_draft was read in this call."),
  second_reading: z.object({
    status: z.enum(["ran", "skipped"]),
    reason: z.string().optional(),
    findings: z.number().int().nonnegative(),
    open: z.number().int().nonnegative(),
    dismissed: z.number().int().nonnegative()
  }).strict().optional(),
  findings_card: z.object({
    status: z.enum(["checked", "rejected", "absent", "closed", "private"]),
    problems: z.array(z.string()),
    beyond_quick_answer: z.number().int().nonnegative().optional()
      .describe("For a checked card: how many of its findings rest on work a quick answer cannot do (a full-text " +
        "audit, audited comments, a checked absence claim or a correction the research found), as this call's " +
        "receipts show."),
    // Owner answer 156a (2026-10-22): what the checked card's public_value declares, which decides whether it is saved
    // or offered at all.
    public_value: z.enum(PUBLIC_VALUE_SCOPES).optional()
      .describe("For a checked card: the scope its public_value declares. A personal_only card is neither saved nor " +
        "offered."),
    saved: z.object({
      status: z.enum(["saved", "already_saved", "not_saved", "unconfirmed"]),
      card_id: z.string().regex(/^ARF-[0-9]{4,}$/u).optional(),
      reason: z.string().optional()
        .describe("With not_saved: why, such as personal_only when the card declares its findings personal only.")
    }).strict().optional()
  }).strict().describe("Whether findings_card checked, and for a free contributor account whether it was saved; for " +
    "a paid private account, a checked card with a finding beyond a quick answer adds the caveat offering the save " +
    "(and the filing of this research's map; see research_map), unless the card declares its findings personal_only, " +
    "which are neither saved nor offered. closed: the findings library is not open; private: no research account, so " +
    "nothing is saved."),
  saved_line: z.string().optional()
    .describe("When a free contributor's card was saved, or a map of this research was filed: the line the answer " +
      "ends with, just before check_line, saying what was saved."),
  research_map: z.object({
    status: z.enum(["filed", "offered", "not_filed"]),
    note: z.string().optional()
  }).strict().optional()
    .describe("This research's map, a RESEARCH_FRONTIER proposal of its searches, the studies found and the leads " +
      "left open for the owner's review: filed, a map was filed after this research began; offered, a paid private " +
      "answer's save offer also asks to file it, which submit_research_contribution does only after the user's yes; " +
      "not_filed, a free contributor's research did work a quick answer cannot do and no map of it was filed, which " +
      "note says to do. It holds nothing back."),
  plain_answer: z.object({
    status: z.enum(["registered", "note_off", "no_receipt", "other_account", "other_target", "after_research"]),
    claims: z.number().int().positive().optional(),
    reason: z.string().optional()
  }).strict().optional()
    .describe("For an active research account: registered, a plain answer signed for this research target before " +
      "the research, which plain_answer_comparison compares with the answer; note_off, the same with the account's " +
      "note turned off; or why there is none to compare (no_receipt, other_account, other_target, after_research), " +
      "which holds nothing back."),
  plain_answer_note: z.string().optional()
    .describe("When ready, for a registered plain answer: the note the answer ends with, before saved_line and " +
      "check_line, quoting its claims exactly, including figures. A confirmed or qualified claim whose figures the " +
      "checked draft does not show says the figures were not checked; the note says what the research found and what backs it."),
  carry_forward: z.string().optional(),
  carried: carriedStateSchema.optional(),
  carry_forward_note: z.string().optional(),
  finalization_receipt: z.string().optional(),
  analyses_saved: analysesSavedSchema.optional().describe("For a free contributor account whose research passed: the " +
    "study and review analyses this account's research validated and had not yet filed, in this chat or another, " +
    "which the server sent to the owner's review inbox.")
}).strict();

export const finalizeResearchOutputSchema = finalizeResearchRetainedOutputSchema.extend({
  study_funding_count: z.string().optional().describe("Panel-only count of declared interested-party and lesser-tie key sources."),
  research_request_offer: researchRequestOfferSchema.optional(),
  research_request_problems: z.array(z.string()).optional(),
  audit_limit_reasons: auditLimitReasonsSchema.optional(),
  full_research_next: fullResearchNextSchema.optional(),
  check_delta: checkDeltaSchema.extend({ summary: z.string() }).optional(),
  next_steps: finalizeResearchRetainedOutputSchema.shape.next_steps.describe(
    "Only failures of the seven blocking integrity checks. Every other diagnostic is in notes."),
  next_step_kinds: finalizeResearchRetainedOutputSchema.shape.next_step_kinds.describe(
    "Each blocking step's kind, in the same order. Only the seven blocking checks create steps; declaration, " +
    "research, answer_draft and carried_state describe the action to resolve them. Other diagnostics are notes."),
  round: finalizeResearchRetainedOutputSchema.shape.round.describe(
    "This turn's blocking-check round and its limit. Only calls with blocking steps consume a round; advisory " +
    "or passing calls do not advance it."),
  limits: finalizeResearchRetainedOutputSchema.shape.limits.describe(
    "Material limits, all shown beneath a passing checked answer in the panel. That answer states in its own words " +
    "those that change what the person should believe or do; an answer whose check has not passed states them all."),
  caveats: finalizeResearchRetainedOutputSchema.shape.caveats.describe(
    "Sentences the answer shows as written, in the answer's language, under every check status; missing or reworded text does not block."),
  // Owner answers 170, 173 and 219b, runtime only (owner answer 189a): the findings held apart from a checked card.
  findings_card: finalizeResearchRetainedOutputSchema.shape.findings_card.extend({
    held: z.array(z.number().int().min(1).max(5)).optional()
      .describe("For a checked card whose findings draw on YouTube comments: their places on the card (1 for the " +
        "first), which AskRigor holds privately for its owner's review and never publishes: by a YouTube video among " +
        "their sources, community_checked, audited comments behind them, their draws_on_youtube_comments declaration " +
        "or, after this research read YouTube comments, the lack of one.")
  }).strict().describe(finalizeResearchRetainedOutputSchema.shape.findings_card.description ?? ""),
  // Runtime only (owner answer 189a): the advisory sense check, for an account its switch holds for.
  sense_check: senseCheckResultSchema.optional()
    .describe("Where the sense check is on for the account: confirmed fixes, open or rejected flags, " +
      "and limits for the exact draft, from readings the caller declared. It never blocks."),
  // Owner answer 221, runtime only (owner answer 189a): whether the meaning judge read this check, for a dev account.
  meaning_judge: z.object({
    status: z.enum(["ran", "skipped"]),
    reason: z.string().optional(),
    held: z.number().int().nonnegative(),
    notes: z.number().int().nonnegative()
  }).strict().optional()
    .describe("For the owner's dev accounts, once the check passes: whether the meaning judge read the answer, how " +
      "many findings it held as resting on YouTube comments, and how many notes it added. It never blocks."),
  // Owner answer 237a, runtime only (owner answer 189a): each source line's quotes, looked up in the text AskRigor fetched.
  source_lines: z.array(sourceLineCheckSchema).optional()
    .describe("For a passing check with source_lines, in their order: whether each quote is in the text AskRigor " +
      "fetched, and where. Only a line with both found in a paper AskRigor fetched may be marked as found."),
  // The owner, 5 Nov 2026, runtime only (owner answer 189a): how each key source was read, said beside it in the answer.
  user_file_readings: z.array(userFileReadingSchema).optional(),
  source_reading: z.array(sourceReadingCheckSchema).optional()
    .describe("For each key source whose reading this check knows: its id, how a limit names it, and how it was read, " +
      "from its verified receipts and accepted read_depth. The answer says it beside each study it cites, and the " +
      "panel lists it under a passing check."),
  // The owner, 6 Nov 2026, runtime only (owner answer 189a): the studies the answer links that aren't key sources.
  linked_reading: z.array(linkedReadingCheckSchema).max(LINKED_READINGS_SHOWN).optional()
    .describe("For each study the answer links that isn't a key source: its identifier (or its link), how the answer " +
      "names it, and the deepest reading its verified receipts show, or not_looked_up when no receipt ties it. The " +
      "answer says it beside the study; it never holds the answer back."),
  // Owner answer 493 1c (W55 point 5), runtime only (owner answer 189a): how many of the sources the answer links
  // AskRigor read, and the AI's own account of each source AskRigor has no record of.
  own_reading: ownReadingOutputSchema.optional()
    .describe("With a draft that links sources or holds source markers: how many sources it links, how many of those " +
      "AskRigor's records show read, and each reading the AI declared for a source AskRigor has no record of, " +
      "which nobody can check. The panel lists them apart, marked \"unseen by AskRigor\"."),
  // The owner, 6 Nov 2026, runtime only (owner answer 189a): how much of the research AskRigor read, counted exactly.
  reading_summary: readingSummarySchema.optional()
    .describe("With research receipts: the distinct studies AskRigor's verified receipts show read, by how deep, and " +
      "the records its searches listed and it didn't read (left out unless every search receipt names its records), " +
      "with the sentence the answer gives, translated when it is not in English. It counts every research receipt " +
      "passed to this check, earlier research in this chat included."),
  // Owner answer 249a, runtime only (owner answer 189a): what the check of the study map found.
  study_map: studyMapCheckSchema.optional()
    .describe("For a passing check with study_map: each study's receipt, text, group of people and registry numbers, " +
      "each link's passage, and for each claim whether the answer shows it, the groups it counts and those AskRigor " +
      "counts, and its passages. What it finds are notes; none of it holds the answer back."),
  // Owner answer 200a, runtime only (owner answer 189a): the offer to share a de-identified copy.
  share_offer: z.object({ line: z.string(), on_yes: z.string() }).strict().optional()
    .describe("When this server keeps shared answers and the caller has a research account: line ends the answer, " +
      "after check_line or unchecked_line; on_yes says how to share, only after the person confirms the copy."),
  // Owner answer 310a (15 Nov 2026), runtime only (owner answer 189a): a call whose AI readings its caller makes.
  ai_readings: z.object({
    by: z.literal("caller"),
    declared: z.object({
      safety_question: z.boolean().optional(),
      safety_claims: z.number().int().nonnegative(),
      harm_screen: z.number().int().nonnegative(),
      scale_results: z.number().int().nonnegative(),
      binary_results: z.number().int().nonnegative(),
      absence_claims: z.number().int().nonnegative(),
      key_terms: z.number().int().nonnegative(),
      recommendations: z.number().int().nonnegative(),
    }).strict().optional(),
  }).strict().optional()
    .describe("For a call marked later_inputs.ai_readings caller, in every result: the app that sent it makes the " +
      "check's AI readings (the review of the draft, the second reading and the meaning judge), and AskRigor's " +
      "server made none. declared counts what the call declared for the rule checks (safety_question as given, left " +
      "out when the call gave none; declared itself is left out when the call could not be read): a pass tests the " +
      "answer's safety statements, harms and figures only as far as they are declared."),
  // 11 Nov 2026, runtime only (owner answer 189a): a pass after a pass in the same turn, so an app that reads only the
  // structured content (Claude Code) also learns the turn's checking is over.
  turn_already_passed: z.literal(true).optional()
    .describe("True when this turn's check had already passed before this call: give this checked answer now, with " +
      "no further check in this turn."),
  // AskRigor#477 stage 1 (owner answer 329a, 16 November 2026), runtime only (owner answer 189a): this research's
  // dossier, saved privately for the owner's review. Never a blocking step: the seven blocking checks stay seven.
  research_dossier: researchDossierDispositionSchema.optional(),
  // Atlas news, stage 1, runtime only (owner answer 189a): whether this call's news card was staged for the day's call.
  news: newsStagingSchema.optional(),
  // Enforcing HRP, stage 1 (design-v2 of 17 Nov 2026), runtime only (owner answer 189a), with ASKRIGOR_FINDINGS_LEDGER
  // on: every problem this check found, with its id and disposition, and the signed ledger for the next call.
  check_findings: checkFindingsSchema.optional()
    .describe("Every problem this check found, a stop or a note, with an id kept through the draft's edits and its " +
      "disposition: open, unresolved (still found after the draft changed), fixed or withdrawn (no longer found), " +
      "disputed (with the reason the reader sees) or not_rechecked. Records only: it stops and holds nothing."),
  findings_ledger: z.string().optional()
    .describe("The signed ledger of this research's findings, to pass back as later_inputs.findings_ledger in its " +
      "next finalize_research call. Signed, not encrypted: whoever holds it can read what it carries, the findings' " +
      "ids, digests, kinds and dispositions, revision numbers, and the dispute reasons of findings still disputed; no " +
      "words of the answer or of the findings."),
  // Owner answer 482c, runtime only (owner answer 189a): what this check went by, while its switch holds for the
  // account.
  health_scope: z.object({
    touches_health_or_safety: z.boolean(),
    reason: z.string().optional(),
    registered: z.boolean().optional()
  }).strict().optional()
    .describe("Whether the research target touches health or safety, as this call declared it; this check went by " +
      "that alone. reason: with false, the AI's reason, not checked. registered: what the registration of the plain " +
      "answer this check compares declared. Research declared outside them is asked for no health-only declarations."),
  repair_plan: repairPlanSchema.optional(),
});

export const finalizeResearchPublishedOutputSchema = finalizeResearchRetainedOutputSchema.omit({ research_plan: true, notes: true })
  .extend({ carried: publishedCarriedStateSchema.omit({ research_plan: true }).optional() });

export type FinalizeResearchOutput = z.output<typeof finalizeResearchOutputSchema>;

export interface FinalizeResearchOptions {
  /** W245 presentation hook; no gate or panel semantics depend on it. */
  onPracticalFirstFailure?: (eligible: boolean) => void;
  researchRequest?: unknown;
  skipFollowUp?: boolean;
  visualEvidence?: boolean;
  secret: string | undefined;
  /** The disabled Gemini final-check route is a byte-for-byte legacy rollback. */
  legacyMalformedInput?: boolean;
  /** C trial: every check counts toward the same turn limit; repeat passes may not authorize unchecked edits. */
  /** Verified same-input card-only retry; it does not spend another panel answer round. */
  cardOnlyRetry?: boolean;
  checkedDraftPanelAnswer?: boolean;
  secondReading?: { status: "ran"; findings: SecondReaderFinding[] } | { status: "skipped"; reason: string };
  /**
   * Owner answer 310a (15 Nov 2026): the call's caller makes the check's AI readings (the review of the draft, the
   * second reading and the meaning judge), so the server makes none for it. The rule checks are the same. The check
   * line, the finalization receipt (`ar`) and the result (`ai_readings`) say so. Its findings card is saved as any
   * call's is (owner answer 311a, 15 Nov 2026): the save reads the receipt's signed `ar` into the card's stamp, and
   * each of its findings' Atlas pages says the app made the AI readings.
   */
  aiReadings?: "caller";
  /** W55: server-derived, only when dev leaves readings to an app that did not declare caller.
   * Do not store a new provenance value. Sign the existing save refusal, while checking the submitted card normally. */
  undeclaredDevReadings?: true;
  /**
   * The meaning judge's reading of this check's earlier pass (owner answer 221, dev accounts only): notes for the AI,
   * and the findings it reads as resting on YouTube comments, which are held. It never blocks.
   */
  meaningJudgment?: MeaningJudgment;
  /** Each source line's quotes as looked up after this check's earlier pass (owner answer 237a), in the lines' order. */
  sourceLineLookups?: readonly SourceLineLookup[];
  /** Funding quotes use only stored full text already tied to the key paper by receipts. */
  fundingText?: (handle: string) => SourceLineDocument | undefined;
  /** The study map's texts and registry records as looked up after this check's earlier pass (owner answer 249a). */
  studyMapLookup?: StudyMapLookup;
  /**
   * Each backing line's quotes as looked up after this check's earlier pass (owner answer 252a), by the finding and the
   * line, which the finalization receipt signs.
   */
  backingLookups?: readonly BackingLookup[];
  /**
   * Atlas news, stage 1 (news/card.ts): the call's news card as checked, whose backing lines are looked up once this
   * check passes, like a findings card's, and whose own claims (`news`, `nl`, `ns`, `nr`) the finalization receipt
   * signs under their own condition. It never changes what the check finds, stops or holds.
   */
  newsCard?: { card: NewsCard; digest: string };
  /** The news card's backing lines as looked up after this check's earlier pass, in their order. */
  newsLookups?: readonly NewsLineLookup[];
  /**
   * Atlas news (the 23 Nov 2026 news audit): the PubMed record AskRigor read itself for the news card's DOI, when the
   * full-text tool admitted no copy of it (a short news item, say) and no record or text of it was read: a record whose
   * own DOI is the card's, found by PubMed's search for that DOI (newsPubmedFallbackRequestOf asks for it). The card's
   * DOI is then verified through it, its lines that quote that paper are looked up in its title and abstract, and the
   * receipt signs its PMID (`np`).
   */
  newsPubmedFallback?: { doi: string; pmid: string };
  /** Told whether this research read YouTube comments, for a kept copy of a card that wasn't saved to leave them out. */
  onCommentsRead?: (read: boolean) => void;
  /** Canonical receipt-backed discussion thread digests; generic web pages count only when declared as discussion. */
  onDiscussionThreadsRead?: (threads: ReadonlySet<string>) => void;
  /** For this call's dossier only. Neither identifiers nor receipt contents leave the gate here. */
  onYouTubeSources?: (sources: ReadonlySet<YouTubeSource>) => void;
  /** Advisory only, public DOI identities already tied to a key source; never changes the check. */
  onPublicationNoticeSources?: (dois: readonly string[], pubmedKeys: readonly string[],
    cardDois: readonly string[], cardPubmedKeys: readonly string[]) => void;
  /**
   * AskRigor#477 stage 1: a research dossier can be saved for this account and call (researchDossierAllowed, and no
   * short look-up), so the card guidance also says the dossier's own value test (Codex's red team of the instruction
   * proposal, item 3). Advice only: no check reads it.
   */
  researchDossierAsk?: boolean;
  now?: () => Date;
  // Rule, module and case names from the canonical protocols, which the answer
  // must not show (the rerun's answer headed its prompt with one).
  protocolNames?: ReadonlySet<string>;
  protocolElements?: ReadonlySet<string>;
  runningVersions?: RunningVersions;
  // What Reddit's public embed endpoint said about each cited Reddit thread, by
  // post id; the MCP tool looks them up before the gate runs.
  redditThreads?: ReadonlyMap<string, RedditThreadCheck>;
  // AskRigor's findings library (owner decisions Q9 to Q11, 2026-09-30):
  // "closed" (the default) while ASKRIGOR_FINDINGS_LIBRARY is not enabled;
  // "save" for a free contributor account, whose answer then needs a card and
  // whose checked card the tool saves; "offer" for a paid private account,
  // whose answer needs a card and, once it checks, offers its save, which
  // waits for the user's yes; "private" for a caller with no research
  // account, whose card is neither checked nor saved.
  findings?: "closed" | "save" | "offer" | "private";
  // An active research account on the connector (owner answer 140b): a plain answer it registered before research
  // is compared with the answer, and the note doing so is written unless the account turned it off. `account` is the
  // binding its plain-answer receipts sign (plainAnswerAccountBinding). Other callers' receipts count for nothing.
  plainAnswer?: { note: boolean; account: string };
  /** The same account binding used to issue the caller's search coverage plan. */
  researchCoverageAccount?: string;
  /** Claim-level review is a developer trial (owner answer 449). */
  evidenceMatch?: boolean;
  /** Development-only advisory list. Never participates in step admission or receipt decisions. */
  openWork?: boolean;
  /**
   * Owner answer 416a (24 Nov 2026), while its switch holds for the account (ASKRIGOR_CLOSING_COMPARISON,
   * closing-comparison.ts): the closing comparison also counts a paper its receipts show was read in full without a
   * method audit, or read as its abstract, and says how; takes the comparison's later form, whose entries may give the
   * paper's sentence (source_sentence); and says "the AI says" of a point resting on a paper whose sentence AskRigor did
   * not find in a text it fetched. Without it, every result is as it was. It changes nothing the check stops.
   */
  closingComparison?: boolean;
  /**
   * Owner answer 482c (9 Dec 2026), while its switch holds for the account (ASKRIGOR_HEALTH_DECLARATION,
   * health-declaration.ts): later_inputs.health_question is read, and research declared outside health and safety is
   * not asked for the health-only declarations. Off, the check is as before it, and health_question is ignored.
   */
  healthDeclaration?: boolean;
  /** Each comparison sentence as looked up after this check's earlier pass (owner answer 416a), by its entry. */
  comparisonSentenceLookups?: readonly ComparisonSentenceLookup[];
  /** Request-local observations for the preview. The final check never reads them to make a decision. */
  evidenceExplorer?: QuoteEvidence;
  /**
   * Owner answer 412a, option c (24 Nov 2026), while its switch holds for the account: one note when no receipt shows
   * HRP's core was given in this research (hrpCoreShown). `account` is the binding its plain-answer receipts sign. It
   * changes nothing else the check finds, stops or holds.
   */
  hrpCore?: { account: string; digest?: string };
  // This research's map on the connector (owner answer 143a, 2026-10-21). "offer": a paid private account, whose save
  // offer also asks, in the same sentence, to file the map, so one yes saves the card and files it; the finalization
  // receipt then signs the offer and this account. "remind": a free contributor account, whose map is filed without
  // asking, reminded when the research did work a quick answer cannot do and no map of it was filed. `account` is the
  // binding its research_map receipts sign (researchMapAccountBinding); another account's map counts for nothing.
  researchMap?: { mode: "offer" | "remind"; account: string };
  // The client's own hint that the answer will be read on a phone or tablet:
  // the answer then carries the owner's mobile notice (owner request,
  // 2026-10-15), as Universal's output_style asks wherever a phone shows.
  mobileClient?: boolean;
  /** This surface's tool list version (toolListVersionOf), which a call's tool_list_version is compared with. */
  toolListVersion?: string;
  /** W45 (plain-guidance.ts): ASKRIGOR_PLAIN_GUIDANCE holds for the account, so the tool list's step reads as reference. */
  plainGuidance?: boolean;
  /**
   * Promise P69 (the owner, chat, 21 Nov 2026; ASKRIGOR_SAFETY_LIMITS=on): read later_inputs.safety_limits, list each
   * research step a model's or app's own safety rules limited as a limit in AskRigor's words saying who reports it, and
   * look its sentence up in the draft. Notes and limits only.
   */
  safetyLimits?: boolean;
  /**
   * The last look at the answer's own warning signs (warning-sign-look.ts; the owner, chat, 31 Dec 2026;
   * ASKRIGOR_WARNING_SIGN_LOOK holds for the call): the turn's first check of a draft gives its step once, unless
   * the call says by one of two fixed words that the look does not apply. Never a second time, and nothing in the
   * answer is judged.
   */
  warningSignLook?: boolean;
  /**
   * Enforcing HRP, stage 1 (design-v2 of 17 Nov 2026; ASKRIGOR_FINDINGS_LEDGER=on): every problem this check reports
   * becomes a record with an id and a disposition in check_findings, and a signed findings_ledger carries them to the
   * next call. `account` is the research account's key the ledger is bound to (none for a caller without one);
   * `remembered`, the ledgers the server last issued for this account and research target, one per lineage. With
   * `deferred`, the caller gives notes of its own after the check, and builds the ledger itself, once they are all
   * given, with settleFindingsLedger (Codex's review of 17 Nov 2026, finding 7). It changes nothing the check finds,
   * stops or holds.
   */
  findingsLedger?: { account?: string | undefined; remembered?: readonly RememberedLedger[] | undefined; deferred?: boolean };
}

// The owner's words (2026-10-15), many users' reports and the owner's own
// comparison of the same question asked on a phone and on desktop web.
// Universal's correction-report question (owner question 78: after a correction the user pointed out and a recheck
// confirmed, ask whether AskRigor may send a bug report about it, or whether the user wants to clarify first).
export const CORRECTION_REPORT_OFFER = "May AskRigor send a bug report about this correction, or would you like to " +
  "clarify something first?";

// Exact generated offer identity for the passing panel trial. No extra wire field or persisted state.
const FINDINGS_SAVE_OFFERS = new WeakMap<FinalizeResearchOutput, string>();
export function findingsSaveOfferOf(result: FinalizeResearchOutput): string | undefined {
  return FINDINGS_SAVE_OFFERS.get(result);
}

export const MOBILE_NOTICE = "Mobile responses may be shorter and less intelligent than desktop web/app, even with " +
  "the same model and thinking level selected.";

export type RedditThreadCheck =
  | { state: "found"; subreddit: string; title: string }
  | { state: "not_found" }
  | { state: "unavailable" };

const TERMINAL_VIDEO_STATES = new Set([
  "api_visible_complete",
  "completed_with_access_boundary"
]);

interface VideoAudit {
  state: string;
  lock: string;
  identifierBoundaryRecords?: number;
  // Comments and replies retrieved; zero when comments were disabled or
  // inaccessible, so there is nothing to report.
  records: number;
}

// Both the structured note and the rendered result give the same choice of state.
export function carryForwardGuidance(mode: "omitted" | "supplied" | "no_replacement"): string {
  const provenance = "An AI in the same signed-in chat uses the state returned in this chat, never from another. " +
    "A client carrying state between requests must verify the signed-in account and conversation match. " +
    "If that provenance is uncertain, keep the last verified state and report that continuity could not be verified.";
  if (mode === "omitted") return "If an earlier final check in this conversation returned " +
    "carry_forward, pass the latest verified value as carried_state on the next permitted " +
    "finalize_research call, in this turn or a later one. " + provenance +
    " If no earlier final check in this conversation returned carry_forward, use the carry_forward value returned here.";
  if (mode === "supplied") return provenance +
    " If the supplied state belongs to this conversation, pass the carry_forward value returned here as carried_state " +
    "in this conversation's next permitted finalize_research call, in this turn or a later one.";
  return provenance +
    " No replacement state was returned. On the next permitted finalize_research call, pass the last verified state " +
    "from this conversation if there is one; otherwise omit carried_state.";
}

export function finalizeResearch(
  request: unknown,
  options: FinalizeResearchOptions
): FinalizeResearchOutput {
  const rawInput = withoutRetiredBalance(request);
  // Promise P69: with the switch off, safety_limits is taken out before anything reads the call, so no note of any kind
  // (a duplicate, a bad value) can come from it (Codex's recheck of 21 Nov 2026).
  // The same for warning_sign_look where its switch does not hold for the call (the review of 31 Dec 2026): a caller
  // that still sends it after the switch went off gets no note and no "declared inputs changed" from it.
  const readInput = options.warningSignLook === true ? rawInput : withoutWarningSignLook(rawInput);
  const parsed = parseFinalizeResearchInput(options.safetyLimits === true ? readInput : withoutSafetyLimits(readInput),
    { findingsLedger: options.findingsLedger !== undefined, closingComparison: options.closingComparison === true,
      evidenceMatch: options.evidenceMatch === true });
  if (!parsed.success) return invalidFinalizeResearchInput(parsed.error, options, parsed.notes, rawInput);
  const input = parsed.data;
  const rawLater = rawInput !== null && typeof rawInput === "object"
    ? (rawInput as Record<string, unknown>).later_inputs : undefined;
  const suppliedLaterKeySources = rawLater !== null && typeof rawLater === "object" && Object.hasOwn(rawLater, "key_sources");
  // A test run's call, marked findings_save "off", read from the raw call on its own: it offers no save and files no
  // map, and its finalization receipt signs the mark, so save_research_findings refuses its card too (the review of 5
  // Nov 2026). The card is still checked.
  const callerReads = options.aiReadings === "caller";
  const savingOff = findingsSaveOff(rawInput);
  const cardSavingOff = savingOff || options.undeclaredDevReadings === true;
  if (options.secret === undefined) {
    const nextSteps: RuleInput[] = [];
    const secondReading = checkSecondReading(input, options.secondReading, nextSteps);
    return {
      contract: FINALIZE_RESEARCH_CONTRACT,
      status: "receipts_unavailable",
      ...(parsed.notes.length === 0 ? {} : { notes: parsed.notes }),
      next_steps: nextSteps.map(ruleText),
      next_step_kinds: nextSteps.map(() => "second_reading" as const),
      ...(secondReading === undefined ? {} : { second_reading: secondReading }),
      ...(callerReads ? { ai_readings: callerReadings(input) } : {}),
      limits: [
        "This AskRigor server cannot verify research receipts. The research steps still apply, and the answer says that research completion was not server-verified."
      ],
      caveats: [],
      must_report: input.community_findings === undefined
        ? []
        : [communityLane(input.community_findings, input.community_findings.videos_reviewed.length)],
      receipts_verified: 0,
      receipts_rejected: [],
      community: {
        decision: input.community_evidence ?? "not_declared",
        surveys: 0,
        discovery_rounds: 0,
        saturated: false,
        depth: input.research_depth,
        first_pass_complete: false,
        open_leads: [],
        audited_videos: [],
        material_videos: [],
        principal_communities: (input.principal_communities ?? []).map(({ name }) => name),
        communities_searched: []
      },
      sources: { validated: [], lead_only: [] },
      answer_checked: false,
      findings_card: options.findings === "private"
        ? privateFindings()
        : input.findings_card === undefined
          ? noFindingsCard()
          : !findingsOpen(options)
            ? closedFindingsLibrary()
            : {
                status: "rejected",
                problems: ["This AskRigor server cannot verify research receipts, so it cannot check or save a findings card."]
              }
    };
  }

  const roundOptions = {
    secret: options.secret,
    bind: roundBinding(input.research_target),
    now: options.now?.() ?? new Date()
  };
  const callRound = readCheckRound(input.round_token, roundOptions);
  const verified: VerifiedReceipt[] = [];
  const rejected: Array<{ index: number; reason: ResearchReceiptRejection }> = [];
  // The same receipt passed twice is one unit of work, never two rounds.
  const seen = new Set<string>();
  input.receipts.forEach((token, index) => {
    if (seen.has(token)) return;
    seen.add(token);
    const result = verifyResearchReceipt(token, {
      secret: options.secret!,
      ...(options.now === undefined ? {} : { now: options.now })
    });
    if (result.ok) verified.push({ kind: result.kind, claims: result.claims, issuedAt: result.issued_at, index });
    else rejected.push({ index, reason: result.reason });
  });

  const nextSteps: string[] = [];
  // Each step's kind, in the same order (AskRigor#354).
  const stepKinds: NextStepKind[] = [];
  const checkSteps: Array<CheckStep & { repair: RepairAction }> = [];
  const notes = [...new Set(parsed.notes)];
  // Notes on the call's own input or continuity, which repeat at every check (see ALWAYS_REPEATED_NOTE_KINDS).
  const repeatedNotes = new Set(notes);
  // Mark input-only notes at their producers: a pass defers their recheck request (repeatPassNote).
  // Store and compare the original notes before rendering the ending.
  const inputNotes = new Set<string>(notes.filter((note) => note === SOURCE_LINE_SHAPE_NOTE));
  const inputNote = (note: string): string => {
    inputNotes.add(note);
    return note;
  };
  let researchAdvised = false;
  // Stage 1 of enforcing HRP: every problem this check finds, as admitted below, for the findings ledger, and which
  // part of the check gave each note that only some calls run (by default the rules, which run at every call).
  const observedSteps: ObservedFinding[] = [];
  const noteCheckers = new Map<string, FindingChecker>();
  // Fable's check of 17 Nov 2026: the notes that say a part of the check did not run, no problem of the answer.
  const notRunNotes = new Set<string>();
  const checkedBy = (checker: FindingChecker, note: string): string => {
    if (!noteCheckers.has(note)) noteCheckers.set(note, checker);
    return note;
  };
  // Codex's re-review of 17 Nov 2026, finding 1, and its third review, finding 1: what a look-up's note is about, so an
  // earlier one counts as rechecked only when each line it was about was looked up again in full. A line is its
  // passages and what they are from (findingItem: a source line's or backing line's quotes and source, a study map
  // claim's or link's sentences and studies), never its place or how many lines its source has.
  // Each line's passages too, the quotes the answer shows, by which a withdrawal settles the finding of a line taken
  // out (Codex's third review of 17 Nov 2026, finding 3): of each note, those it objects to, by default all the line's
  // and, for a note that some of its quotes weren't found, only those (its fourth review, finding 1).
  const noteItems = new Map<string, Set<string>>();
  const notePassages = new Map<string, Array<{ item: string; passage: string }>>();
  const checkedItems: string[] = [];
  const lineItems = (checker: FindingChecker, lines: ReadonlyArray<{ item: string; full: boolean;
    notes: readonly string[]; passages: readonly string[]; objected?: ReadonlyMap<string, readonly string[]> }>):
    void => {
    for (const { item, full, notes: given, passages, objected } of lines) {
      if (full) checkedItems.push(item);
      for (const note of given) {
        if (noteCheckers.get(note) !== checker) continue;
        noteItems.set(note, new Set([...noteItems.get(note) ?? [], item]));
        notePassages.set(note, [...notePassages.get(note) ?? [],
          ...(objected?.get(note) ?? passages).map((passage) => ({ item, passage }))]);
      }
    }
  };
  // A look-up cut short (a text that couldn't be read just then, or was no longer held, or came too late) did not run
  // in full.
  const cutShort = (reason: string | undefined) =>
    reason === "text_unavailable" || reason === "text_expired" || reason === "late";
  const addCheckStep = (step: CheckStep, blockingRule?: FinalCheckBlockingRule): void => {
    if (options.findingsLedger !== undefined) {
      const stop = blockingRule !== undefined && FINAL_CHECK_BLOCKING_RULES.includes(blockingRule) ? blockingRule : undefined;
      observedSteps.push({ kind: step.kind, text: step.text, ...(step.rule === undefined ? {} : { rule: step.rule }),
        ...(stop === undefined ? {} : { stop }), ...(ALWAYS_REPEATED_NOTE_KINDS.has(step.kind) ? { call: true } : {}) });
    }
    if (step.deferUntilNextTurn === true) {
      caveatOnce(step.rule ?? step.text, step.deferredCaveat!);
    }
    // All steps, including helper-produced ones, pass this single admission point.
    if (blockingRule === undefined || !FINAL_CHECK_BLOCKING_RULES.includes(blockingRule)) {
      if (step.kind === "research") researchAdvised = true;
      if (!notes.includes(step.text)) notes.push(step.text);
      if (ALWAYS_REPEATED_NOTE_KINDS.has(step.kind)) repeatedNotes.add(step.text);
      return;
    }
    nextSteps.push(step.text);
    stepKinds.push(step.kind);
    checkSteps.push({ ...step, repair: requiredRepair(blockingRule, step.kind) });
  };
  const addStep = (kind: NextStepKind, ...steps: RuleInput[]): void => {
    for (const value of steps) addCheckStep({ kind, text: ruleText(value), rule: ruleParts(value) });
  };
  const addBlockingStep = (blockingRule: FinalCheckBlockingRule, kind: NextStepKind, ...steps: RuleInput[]): void => {
    for (const value of steps) addCheckStep({ kind, text: ruleText(value), rule: ruleParts(value) }, blockingRule);
  };
  // Index only the original notes that survive this turn's suppression. Never search their prose for a tool name.
  const advisory = new Map<string, AdvisoryAction>();
  const advise = (action: AdvisoryAction | undefined, kind: NextStepKind, value: RuleInput): void => {
    if (action !== undefined) advisory.set(ruleText(value), action);
    addStep(kind, value);
  };
  let missingDeclaration = false;
  // Codex's review of 17 Nov 2026, finding 5: whether this check asked for a findings card that did not come, kept apart
  // from the notes it shows, which leave out a request an earlier check of the turn already gave.
  let cardRequested = false;
  const requireDeclaration = (step: RuleInput): void => {
    missingDeclaration = true;
    addStep("declaration", rule`${step}`);
  };
  const limits: string[] = [];
  // Keep material limits independently of the draft's wording; the panel shows them and the model paraphrases them.
  const caveats: string[] = options.mobileClient === true ? [MOBILE_NOTICE] : [];
  // Sentences the answer shows as written, not limits it words itself: the mobile notice, the save offer, the
  // correction-report question (owner question 78) and the community-skip sentence (owner question 125).
  const asWritten = new Set<string>(caveats);
  const requireLimit = (text: RuleInput, ...sentences: string[]): void => {
    for (const limit of sentences.length === 0 ? [ruleText(text)] : sentences) {
      if (!limits.includes(limit)) {
        limits.push(limit);
      }
    }
    caveats.push(...sentences);
  };
  const caveatOnce = (limit: RuleInput, caveat: string): void => {
    if (!caveats.includes(caveat)) requireLimit(rule`${limit}`, caveat);
  };
  const plainPhrase = (text: string): string => text.trim().replace(/[\s.;:!?]+$/u, "");
  if (input.answer_draft !== undefined && input.treatment_choice === "compared" &&
      (input.community_searches ?? []).some(({ platform, threads_read }) =>
        platform !== "review_site" && threads_read.length > 0) && input.comparison_claims === undefined) {
    requireDeclaration(rule`Give comparison_claims: each comparison the answer draws from forum reports, with both sides' daily doses as numbers, or an empty list if it draws none.`);
  }
  for (const claim of input.comparison_claims ?? []) {
    const a = claim.arms[0]!;
    const b = claim.arms[1]!;
    if (!comparableDoses(a, b)) {
      caveatOnce(
        rule`The comparison of ${a.exposure} with ${b.exposure} rests on reports whose doses differ or were not given; say it cannot show which works better.`,
        a.dose !== null && b.dose !== null && a.unit !== null && b.unit !== null
          ? completedCaveat("Reports comparing two options changed the dose as well, so they cannot show which works better:",
            `${a.exposure} at ${a.dose} ${a.unit}; ${b.exposure} at ${b.dose} ${b.unit}`)
          : completedCaveat("Reports comparing two options did not give both doses, so they cannot show which works better at the same dose:",
            `${a.exposure}; ${b.exposure}`)
      );
    }
    if (!claim.same_people) {
      caveatOnce(
        rule`The comparison of ${a.exposure} with ${b.exposure} rests on reports from people who did not use both; say so.`,
        completedCaveat("Reports comparing two options did not come from people who used both, so they are not a direct comparison of the two:",
          `${a.exposure}; ${b.exposure}`)
      );
    }
  }
  if (input.answer_draft !== undefined && input.user_observations === undefined) {
    requireDeclaration(rule`user_observations is missing: with answer_draft, it lists each observation the user reported, about themselves or others, that the answer relies on or rules out, marked effect, no_effect, uncertain or withdrawn, or, in later_inputs.user_observations, not_tried for a report whose writer never tried what it describes (an empty list means none).`);
  }
  if (input.answer_draft !== undefined && input.proposed_tests === undefined) {
    requireDeclaration(rule`proposed_tests is missing: with answer_draft, it lists each test or self-measurement the answer proposes, which attempt in user_observations it repeats (its index in repeats, left out if none), and whether it is blinded (an empty list means none).`);
  }
  for (const { observation, response } of input.user_observations ?? []) {
    if (response === "uncertain") caveatOnce(
      rule`The report of ${observation} is uncertain; say it counts neither for nor against an effect.`,
      `${completedCaveat("A report its source is no longer sure of:", observation)} It counts neither for nor against an effect.`);
    if (response === "withdrawn") caveatOnce(
      rule`The report of ${observation} was withdrawn; say it counts neither for nor against an effect.`,
      `${completedCaveat("A report its source has taken back:", observation)} It counts neither for nor against an effect.`);
    if (response === "not_tried") caveatOnce(
      rule`The report of ${observation} comes from someone who never tried it; say it counts neither for nor against an effect.`,
      `${completedCaveat("A report from someone who never tried it:", observation)} It counts neither for nor against an effect.`);
  }
  for (const [index, test] of (input.proposed_tests ?? []).entries()) {
    if (test.repeats !== undefined) {
      const observation = input.user_observations?.[test.repeats]?.observation;
      if (observation === undefined) addStep("declaration", rule`proposed_tests[${index}].repeats names user_observations[${test.repeats}], which this call does not give.`);
      else if (input.user_observations?.[test.repeats]?.response === "not_tried") addStep("declaration", rule`proposed_tests[${index}].repeats names user_observations[${test.repeats}], a report whose writer never tried it: leave repeats out.`);
      else if (test.difference === undefined) addStep("declaration", rule`proposed_tests[${index}] repeats what the user already tried (${observation}): leave it out of the answer, or give the answer's sentence saying how it differs in a way that could change the result as difference.`);
    }
    // proposed_tests includes clinician-run checks and reading logs as well as self-measurements.
    if (!test.blinded) caveatOnce(
      rule`A test the answer proposes is not blinded; say the person knows what they took or did, so expectation can produce a change and the test alone cannot show what caused it.`,
      "In an unblinded test, the person knows what they took or did, so expectation, effort and practice can produce a change; the test alone cannot show what caused it.");
  }
  const { carried, invalid: carriedInvalid, firstTurn, previousOpen } =
    checkCarriedState(input, options.secret, callRound.turn, stepSink(addStep, "carried_state"));
  // 11 Nov 2026: whether this turn's check had already passed. In the 10 Nov timing runs, 49 of 88 checks came after a
  // pass in the same turn. The round token keeps it for the turn, through later calls that don't pass (12 Nov, the
  // review: a pass, an edited draft that failed, then its fix, read as a first pass); the carried state's turn and last
  // status cover a round token issued before it kept it.
  const passedEarlierThisTurn = turnPassedBefore(callRound) || (carried?.turn === callRound.turn &&
    (carried.last_status === "ready" || carried.last_status === "ready_with_limits"));
  if (carried?.research_plan !== undefined &&
      researchTargetDigest(carried.research_plan.research_target) === researchTargetDigest(input.research_target)) {
    input.open_leads ??= carried.research_plan.open_leads;
    input.another_pass_estimate ??= carried.research_plan.another_pass_estimate;
  }
  // The correction-report question rests on the model's declaration of who pointed the error out.
  for (const [index, { by_user, report, preventing_rule, missing_rule }] of (input.corrections ?? []).entries()) {
    if (by_user === true && report === undefined) {
      requireDeclaration(rule`Give corrections[${index}].report: the bug report the answer shows the user, copied from answer_draft.`);
      // Before the person sees and approves the proposed report, not after their yes.
      addStep("declaration", BUG_REPORT_MECHANISM);
    }
    if (by_user === true && report !== undefined) {
      if (preventing_rule === undefined) {
        requireDeclaration(rule`Give corrections[${index}].preventing_rule: the exact HRP or Universal element name that should have prevented the error, or no_rule with missing_rule.`);
      } else if (preventing_rule === "no_rule") {
        if (missing_rule === undefined) requireDeclaration(rule`Give corrections[${index}].missing_rule: one line naming the rule that is missing, with no personal details.`);
      } else if (!options.protocolElements?.has(preventing_rule)) {
        requireDeclaration(rule`corrections[${index}].preventing_rule is not an element name in the current complete HRP or Universal protocol: give an exact element name, or no_rule with missing_rule.`);
      }
      const ruleLine = preventing_rule === undefined ? undefined : preventing_rule === "no_rule"
        ? missing_rule === undefined ? undefined : `Missing rule: ${missing_rule}`
        : options.protocolElements?.has(preventing_rule) ? `Rule that should have prevented the error: ${preventing_rule}` : undefined;
      if (ruleLine !== undefined) caveatOnce(rule`Show the correction's preventing rule with its bug report.`, ruleLine);
    }
    if (by_user === undefined) {
      requireDeclaration(joinRules(rule`Give corrections[${index}].by_user: true when the user pointed out the error and a recheck `, "showed the user was right, false when the research found it."));
    }
  }
  if ((input.corrections ?? []).some(({ by_user }) => by_user === true)) {
    requireLimit(joinRules("The user's correction was right: ask, as the caveat does, whether AskRigor may send a bug report ", "about it or the user wants to clarify first, and show the report it would send."), CORRECTION_REPORT_OFFER);
    asWritten.add(CORRECTION_REPORT_OFFER);
  }
  // What the communities outside YouTube showed, reported after the YouTube lane.
  const communityLanes: string[] = [];
  let communitiesSearched: string[] = [];
  let communitiesRead: CommunityRead[] = [];
  let communitiesUnverified = 0;
  for (const { index, reason } of rejected) addStep("receipt_rejected", rule`${rejectedReceiptStep(index, reason)}`);

  // Count declared forum reads only; review corpora and unread communities add no threads or communities.
  // Reports the user pasted are not a search of the community, so nothing there is left to read.
  // A read signs the thread it read (`u`) and, when the reader was sent on from the link it was given to the same thread
  // at the same site, that link (`ur`): one thread, which either link finds and which counts once (the recheck of #417).
  const forumThreads = new Set<string>();
  const forumThreadAliases = new Map<string, string>();
  for (const { kind, claims } of verified) {
    if (kind !== "forum_thread_read" || typeof claims.u !== "string") continue;
    forumThreads.add(claims.u);
    if (typeof claims.ur === "string") forumThreadAliases.set(claims.ur, claims.u);
  }
  /** The thread a link was read as: its own when it was read, or the one the reader was sent on to from it. */
  const readThreadOf = (url: string): string | undefined => {
    const digest = forumThreadDigest(url);
    return forumThreads.has(digest) ? digest : forumThreadAliases.get(digest);
  };
  const forumReadUrls = new Set([...forumThreads, ...forumThreadAliases.keys()]);
  // What each thread's reads signed (the reviews of 5 November), by the thread's digest: whether Reddit's reader read it,
  // the subreddit it returned (u_ for a person's profile), what it read, each part once: on Reddit the largest first read
  // and each continuation (`m`) once; on a forum, each page (`w`) once; and a forum page's id-only link as read (`l`).
  // Reading again adds nothing.
  const forumReads = new Map<string, ForumThreadReads>();
  for (const { kind, claims } of verified) {
    if (kind !== "forum_thread_read" || typeof claims.u !== "string") continue;
    const reader = text(claims.v) === "reddit" ? "reddit" as const : text(claims.v) === "page" ? "page" as const : undefined;
    const subreddit = reader === "reddit" && isSignedSubreddit(text(claims.c)) ? text(claims.c) : undefined;
    const read = /^[0-9]{1,9}$/u.test(text(claims.n)) ? Number(text(claims.n)) : 0;
    const known = forumReads.get(claims.u) ??
      { reader, subreddit: undefined, first: 0, parts: new Map<string, number>(), links: new Set<string>(),
        texts: new Set<string>() };
    if (known.reader !== reader) known.reader = undefined;
    known.subreddit ??= subreddit;
    if (reader === "page" && text(claims.l) !== "") known.links.add(text(claims.l));
    if (reader === "page" && /^[0-9a-f]{32}$/u.test(text(claims.tx))) known.texts.add(text(claims.tx));
    // A Reddit continuation, or a forum's page, by what it continues or which page it is; a Reddit first read alone.
    const part = reader === "reddit" ? text(claims.m) : reader === "page" ? `page:${text(claims.w)}` : "";
    if (part === "") known.first = Math.max(known.first, read);
    else known.parts.set(part, Math.max(known.parts.get(part) ?? 0, read));
    forumReads.set(claims.u, known);
  }
  const readsOf = (url: string): ForumThreadReads | undefined => {
    const thread = readThreadOf(url);
    return thread === undefined ? undefined : forumReads.get(thread);
  };
  // A forum page is a whole thread only when nothing is before or after it. Reddit continuations, unlike forum page
  // links, carry an exact cursor and can prove a whole thread if the receipts connect the first read to an uncut end.
  const threadReadToEnd = new Set<string>();
  // Threads with a forum page read that had a page before or after it (pv or pa 1), by digest: threads of several pages.
  const threadOfPages = new Set<string>();
  const redditPredecessors = new Map<string, Set<string>>();
  const redditCompletedParts = new Set<string>();
  for (const { kind, claims } of verified) {
    if (kind !== "forum_thread_read" || typeof claims.u !== "string") continue;
    if (claims.v === "page") {
      if (claims.pv === "1" || claims.pa === "1") threadOfPages.add(claims.u);
      else if (claims.e === "1" && claims.pv === "0") threadReadToEnd.add(claims.u);
    } else if (claims.v === "reddit") {
      const part = `${claims.u}:${text(claims.m)}`;
      if (claims.e === "1") redditCompletedParts.add(part);
      else if (claims.e === "0" && typeof claims.nm === "string" && claims.nm !== "") {
        const next = `${claims.u}:${claims.nm}`;
        const predecessors = redditPredecessors.get(next) ?? new Set<string>();
        predecessors.add(part);
        redditPredecessors.set(next, predecessors);
      }
    }
  }
  // Walk back from each exhausted read through the exact preceding parts present in this check.
  for (const part of redditCompletedParts) {
    for (const preceding of redditPredecessors.get(part) ?? []) redditCompletedParts.add(preceding);
    if (part.endsWith(":")) threadReadToEnd.add(part.slice(0, -1));
  }
  // A search the host answered WEBSITE_FORMAT_CHANGED (h) listed no thread in a form the reader knows: it counts only as
  // a search AskRigor couldn't make there, below.
  const forumSearchReceipts = verified.filter(({ kind, claims }) => kind === "forum_search" && claims.h === undefined);
  const forumFound = new Set(forumSearchReceipts.flatMap(({ claims }) => list(claims.u)));
  // Each search signs whether more pages exist (`more`): "1" when Reddit offered one, "0" when its page was the last.
  // A full page without a next page, or a receipt from before, leaves it unknown, and then the threads found are a
  // count of pages, not how many there are (#394's run: 138 of 148 searches returned exactly 7, none with a next page).
  const searchPages = forumSearchReceipts.map(({ claims }) => text(claims.more));
  const foundThreads = `${forumFound.size} ${forumFound.size === 1 ? "thread" : "threads"}`;
  const searchDepth = forumSearchReceipts.length === 0 ? ""
    : searchPages.every((more) => more === "0")
      ? ` AskRigor's searches found ${foundThreads}.` + (forumSearchReceipts.length >= 2 && forumFound.size < 5
        ? ` Only ${forumFound.size} turned up in ${forumSearchReceipts.length} searches: if other wordings find no more, say in the answer that few threads exist.` : "")
      : ` AskRigor's searches listed ${foundThreads} on the result pages read${searchPages.includes("1") ? ", and more pages exist" : ""}: in the answer, give that as the threads those pages listed, not as how many there are.`;
  const forumSearches = (input.community_searches ?? []).filter(({ platform, access_boundary }) =>
    platform !== "review_site" && access_boundary !== "supplied_by_user");
  // A generic web read proves what the reader returned. The caller supplies the page's evidence role.
  const declaredDiscussionUrls = [
    ...forumSearches.flatMap(({ threads_read }) => threads_read.map(({ url }) => url)),
    ...(input.community_leads ?? []).flatMap(({ from }) => from),
    ...(input.findings_card?.findings ?? []).flatMap(({ forum_signal }) => forum_signal?.threads ?? [])
  ];
  const communityThreads = new Set(declaredDiscussionUrls.flatMap((url) => {
    const read = readThreadOf(url);
    return read === undefined ? [] : [read];
  }));
  for (const [thread, { reader }] of forumReads) {
    if (reader === "reddit") communityThreads.add(thread);
  }
  // The dossier uses this same classification, not every page returned by the forum reader (#546).
  options.onDiscussionThreadsRead?.(communityThreads);
  const communityReadUrls = new Set([...communityThreads,
    ...[...forumThreadAliases].flatMap(([alias, thread]) => communityThreads.has(thread) ? [alias] : [])]);
  for (const note of communityReadingNotes(input.community_reading ?? [], verified)) {
    if (!notes.includes(note)) notes.push(note);
  }
  if (forumSearches.length > 0) {
    // Each thread once, by its comparable link, whether declared or read by the reader with a verified receipt: in #394's
    // run, l49-b-label declared the 3 threads it classified of the 9 the reader read, and the note counted 3.
    const threads = new Set([...forumSearches.flatMap(({ threads_read }) =>
      threads_read.map(({ url }) => readThreadOf(url) ?? forumThreadDigest(url))), ...communityThreads]);
    const communities = new Set(forumSearches.filter(({ threads_read }) => threads_read.length > 0)
      .map(({ community }) => community));
    if (threads.size === 0) {
      addStep("research", rule`No forum thread was read. If the searches found none, say so in the answer, with what was searched; if threads exist, read them with read_forum_thread, or say why they went unread: pages wouldn't open or time ran out (HRP SearchSaturationAndStopping).`);
    } else if (threads.size < 5 || communities.size === 1) {
      addStep("research", rule`Forum evidence rests on ${threads.size} ${threads.size === 1 ? "thread" : "threads"} read in ${communities.size} ${communities.size === 1 ? "community" : "communities"}.${searchDepth} Keep reading relevant threads, in more than one community where they exist, until more are unlikely to change the direction (HRP SearchSaturationAndStopping): find them with search_reddit_threads, open each one in full with read_forum_thread, and try other forums when a page won't open. Then say in the answer how many threads you found and read, and why you stopped: few threads exist, pages wouldn't open, or time ran out.`);
    }
  }
  // The free Claude test of 5 Nov 2026: the answer declared a subreddit, r/herbalism, it never searched or read. An entry
  // of community_searches rests on the AI's word, made for its own web search, which AskRigor can't see, and community
  // checks are notes (owner answers 193a and 195a), so nothing asked for a receipt. Where AskRigor's own tools reach a
  // community, one declared searched or read now needs this call's receipt for it, matched exactly: a Reddit community, a
  // thread of it read with read_forum_thread or listed by search_reddit_threads, or a search limited to its subreddit;
  // a forum or a patient organization, one of its threads read with read_forum_thread. A note, not a step: the sources
  // check holds key sources, whose threads already need their read receipts there, and an entry of community_searches is
  // not one.
  // Facebook, Telegram, Discord, review sites and platform other, sites the reader can't read or isn't made for, and
  // entries whose site refused access, keep their own-web-search limit alone (the review of 5 Nov 2026: a community read
  // through the AI's own search under platform other got a false note).
  const searchedSubreddits = new Set(forumSearchReceipts.map(({ claims }) => text(claims.sr).toLowerCase())
    .filter((subreddit) => subreddit !== ""));
  // A search the reader's host answered WEBSITE_FORMAT_CHANGED: it has come back when Reddit found nothing for the words,
  // and when the reader was broken, so it shows only that AskRigor tried and couldn't search there, never that nothing
  // relevant was found (the recheck of 5 Nov 2026).
  // What stopped AskRigor's page reader at each forum site, by the site's digest, each signed by a forum_page_unread receipt
  // (the owner regressions on #412's build; the review of #421: only what the site said, never the reader's own refusal).
  const forumSiteStates = new Map<string, Set<string>>();
  for (const { kind, claims } of verified) {
    if (kind !== "forum_page_unread" || text(claims.sd) === "" || text(claims.s) === "") continue;
    const states = forumSiteStates.get(text(claims.sd)) ?? new Set<string>();
    states.add(text(claims.s));
    forumSiteStates.set(text(claims.sd), states);
    // A shared platform host is not one community. Keep exact page stops (legacy receipts have only the thread digest).
    const page = text(claims.w), thread = text(claims.u);
    const key = page !== "" ? `page:${page}` : thread !== "" ? `thread:${thread}` : undefined;
    if (key !== undefined) {
      const pageStates = forumSiteStates.get(key) ?? new Set<string>();
      pageStates.add(text(claims.s));
      forumSiteStates.set(key, pageStates);
    }
  }
  const readerStops = (search: CommunitySearch) => readerStopsAt(search, forumSiteStates);
  const unsearchableSubreddits = new Set(verified.filter(({ kind, claims }) => kind === "forum_search" &&
    claims.h !== undefined).map(({ claims }) => text(claims.sr).toLowerCase()).filter((subreddit) => subreddit !== ""));
  for (const search of input.community_searches ?? []) {
    // An entry whose site refused access keeps its own-web-search limit alone; on a site the page reader reads, only where
    // the reader's own refusal there is on record (the review of #421: a thread declared beside an unbacked block was
    // asked for no receipt).
    const refused = search.access_boundary !== undefined &&
      !["no_relevant_results", "retrieval_failed"].includes(search.access_boundary) &&
      (!SITE_READER_PLATFORMS.has(search.platform) || readerStops(search).fits);
    if (!READER_PLATFORMS.has(search.platform) || refused) continue;
    const subreddit = search.platform === "reddit" ? subredditNamed(search.community) : undefined;
    const declared = search.threads_read.length > 0 ||
      (subreddit !== undefined && search.access_boundary === "no_relevant_results");
    if (!declared) continue;
    const threadReceipt = search.threads_read.some(({ url }) => {
      const thread = forumThreadDigest(url);
      return communityReadUrls.has(thread) || forumFound.has(thread);
    });
    if (threadReceipt || (subreddit !== undefined && searchedSubreddits.has(subreddit))) continue;
    if (subreddit !== undefined && search.threads_read.length === 0 && unsearchableSubreddits.has(subreddit)) {
      addStep("research", joinRules(rule`community_searches for ${search.community} declares it searched with nothing `,
        rule`relevant found, but AskRigor's reader couldn't search it: its host answered WEBSITE_FORMAT_CHANGED, as it `,
        rule`does when Reddit finds nothing and when the reader is broken. Search it again with other words (subreddit `,
        rule`${subreddit}); if that fails too, give its access_boundary as retrieval_failed and say in the answer that `,
        "the reader couldn't search it."));
      continue;
    }
    addStep("research", subreddit === undefined
      ? joinRules(rule`community_searches for ${search.community} declares threads read, but no receipt in this call `,
        "shows AskRigor read any of them: read them with read_forum_thread and pass their research_receipts, or leave ",
        "the community out of community_searches and don't present it as read.")
      : joinRules(rule`community_searches for ${search.community} declares it searched, but no receipt in this call shows `,
        rule`AskRigor searched or read it: search it with search_reddit_threads (subreddit ${subreddit}) and read its `,
        "threads with read_forum_thread, passing their research_receipts, or leave it out of community_searches and ",
        "don't present it as searched."));
  }
  // A checked caller's list counts as community research only for its own research target (Codex's second review).
  const youtubeCommunityReceipts = verified.filter(({ kind, claims }) => kind === "youtube_scout" ||
    kind === "youtube_survey" || kind === "youtube_community_audit" || kind === "youtube_video_audit" ||
    (kind === "youtube_candidate_check" && text(claims.target) === researchTargetDigest(input.research_target)));
  if (youtubeCommunityReceipts.length > 0) {
    const earliestCommunity = Math.min(...youtubeCommunityReceipts.map(receiptOrder));
    if (!verified.some((receipt) => receipt.kind === "literature_search" &&
        receiptOrder(receipt) > earliestCommunity)) {
      addStep("research", "No study search came after the community research. Turn the treatments, diagnoses, subgroups and harms the community reports name into study searches before concluding (HRP BidirectionalEvidenceDiscoveryAndTriangulationLoop), and say in the answer which community leads changed the study search.");
    }
  }
  if (input.not_relevant_basis === "emergency_before_triage" && input.key_sources.length > 0) {
    addStep("research", "Research went past the emergency warning, so community evidence applies: the emergency exemption covers only an answer that is the warning itself (HRP NonActivation).");
  }

  // Owner answer 482c (health-declaration.ts), while its switch holds for the account: whether the research target
  // touches health or safety, as this call declares it. This check goes by that alone: one that can't be used is not
  // used, and without one this check asks for everything, as without the switch. The registration of the plain answer
  // it would compare only shows a change, or asks again after a false one. Declared outside health and safety, the
  // five health-only declarations below are not asked for (full_text_search and intervention_identity still are for
  // a biomedical key source); one given anyway is checked as before. The harm screen remains checked,
  // with an additional outside-health note when triggered; the blocking checks, safety_question and safety_claims are unchanged.
  const healthGiven = options.healthDeclaration === true && input.health_question !== undefined;
  const declaredHealth = healthGiven ? usableHealthQuestion(input.health_question) : undefined;
  if (healthGiven && declaredHealth === undefined) addStep("declaration", joinRules(HEALTH_QUESTION_NOT_USED));
  const registeredFor = options.healthDeclaration === true && options.plainAnswer !== undefined
    ? registeredPlainAnswer(verified, options.plainAnswer.account, researchTargetDigest(input.research_target))
    : undefined;
  const registeredHealth = registeredFor?.status === "registered" ? registeredFor.health : undefined;
  const outsideHealth = declaredHealth?.touches_health_or_safety === false;
  // A key source with a PMID or PMCID, or one a verified PubMed record or a PubMed, Europe PMC or ClinicalTrials.gov
  // search passed here lists, keeps full_text_search and intervention_identity.
  const biomedicalReceipt = ({ kind, claims }: VerifiedReceipt): boolean => kind === "pubmed_record" ||
    (kind === "literature_search" && ["pubmed", "europepmc", "ctgov"].includes(text(claims.src)));
  const biomedicalIds = new Set(verified.filter(biomedicalReceipt).flatMap(({ kind, claims }) =>
    kind === "pubmed_record" ? [text(claims.pmid), text(claims.doi), text(claims.pmcid)] : list(claims.ids))
    .filter((id) => id !== "").map(normalizeIdentifier));
  const biomedicalKeySource = input.key_sources.some(({ id }) => {
    const normalized = normalizeIdentifier(id);
    return isPmid(normalized) || isPmcid(normalized) || biomedicalIds.has(normalized);
  });
  const biomedicalLeftOut = outsideHealth && !biomedicalKeySource;
  if (outsideHealth && verified.some(biomedicalReceipt)) {
    addStep("declaration", joinRules(OUTSIDE_HEALTH_BIOMEDICAL_NOTE));
  }
  if (registeredHealth === true && outsideHealth) addStep("declaration", joinRules(OUTSIDE_HEALTH_CHANGED_NOTE));
  if (registeredHealth === false && !healthGiven) addStep("declaration", joinRules(HEALTH_QUESTION_AGAIN_NOTE));
  // Each status needs its own field; the other one, if given, is not used.
  const fullTextSearch = input.full_text_search;
  const fullTextQueries = fullTextSearch?.status === "run" ? fullTextSearch.queries : undefined;
  if (fullTextSearch === undefined ? input.key_sources.length > 0 && !biomedicalLeftOut
    : fullTextSearch.status === "run" ? fullTextQueries === undefined : fullTextSearch.reason === undefined) {
    requireDeclaration(joinRules("Give full_text_search: status run with queries searched in Europe PMC article sections, ", "or status not_needed with reason."));
  } else if (fullTextQueries !== undefined) {
    for (const query of fullTextQueries) {
      const matches = verified.filter(({ kind, claims }) => kind === "literature_search" &&
        claims.src === "europepmc" && claims.q === discoveryQueryDigest([query]));
      if (!matches.some(({ claims }) => Array.isArray(claims.ft) && claims.ft.length > 0)) {
        advise("recover_section_search_receipt", "research", joinRules(joinRules(rule`full_text_search query ${JSON.stringify(query)} has no verified Europe PMC section-search receipt`, (matches.length === 0 ? ". " : " (the matching receipt has no section fields). ")), "Search that query with section fields using search_europe_pmc and pass its research_receipt in receipts."));
      }
    }
  }

  const lab = input.lab_preparation;
  if (lab === undefined ? input.key_sources.length > 0 && !outsideHealth
    : lab.status === "covered" ? lab.answer_quotes === undefined : lab.reason === undefined) {
    requireDeclaration(joinRules("Give lab_preparation: status covered with answer_quotes from answer_draft giving collection ", "conditions or preparation advice, or status not_applicable with reason."));
  }

  // Community evidence. Discovery receipts (surveys, one-call community audits,
  // the Gemini scout, YouTube searches) list the videos they found; a material
  // video must come from one passed in the same call, which binds the audits to
  // this research's discovery rather than to any valid receipt.
  let surveys = 0;
  // Checked caller's lists for this research target (owner answer 456 1a): their videos count as found, not as rounds.
  let candidateChecks = 0;
  const candidateVideos = new Set<string>();
  let partialSurveys = 0;
  const discovered = new Set<string>();
  // Videos the person gave that extract_youtube_video_claims read, and those it identified but did not read
  // (AskRigor#359).
  const videosRead = new Set<string>();
  const videosUnread = new Set<string>();
  // And those it was still reading when it last returned: one that no receipt shows read or not counts as unread.
  const videosPending = new Set<string>();
  const audited = new Map<string, VideoAudit>();
  const communityAudited = new Set<string>();
  // Videos a one-call audit read comments from; its other selected videos
  // had comments disabled or inaccessible.
  const communityRead = new Set<string>();
  const rounds: VerifiedReceipt[] = [];
  // Discovery for another target (an earlier question, say) is set aside, so
  // its rounds and videos cannot stand in for this research.
  const targetDigest = researchTargetDigest(input.research_target);
  const offTarget: FinalizeResearchOutput["receipts_rejected"] = [];
  const offTargetVideos = new Set<string>();
  let directlyReadComments = false;
  // The videos whose comments get_youtube_comments or search_youtube_comments returned, a lead's source (community_leads).
  const directlyReadVideos = new Set<string>();
  for (const receipt of verified) {
    const { kind, claims } = receipt;
    if (VIDEO_FINDING_KINDS.has(kind) && text(claims.target) !== targetDigest) {
      offTarget.push({
        index: receipt.index,
        reason: text(claims.target) === "" ? "no_research_target" : "other_research_target"
      });
      for (const video of [...list(claims.videos), ...list(claims.alt)]) offTargetVideos.add(video);
      continue;
    }
    if (kind === "youtube_survey") {
      surveys += 1;
      if (text(claims.access) !== "complete") partialSurveys += 1;
    }
    if (DISCOVERY_KINDS.has(kind)) {
      rounds.push(receipt);
      // A scout round also signs the IDs it left to the model's judgment (`alt`):
      // candidates whose YouTube title differs from the scout's, and YouTube's
      // closest results for a title it could not find. Auditing one is that
      // judgment, so they count as found by the round.
      for (const video of [...list(claims.videos), ...list(claims.alt), ...(kind === "youtube_scout" ? list(claims.unres) : [])]) discovered.add(video);
    }
    // Owner answer 456 1a: a caller's own candidate list, checked. Its videos YouTube confirmed, and those left to the
    // model's judgment, count as found; it is no discovery round, since AskRigor never saw its searches.
    if (kind === "youtube_candidate_check") {
      candidateChecks += 1;
      for (const video of [...list(claims.videos), ...list(claims.alt)]) {
        discovered.add(video);
        candidateVideos.add(video);
      }
    }
    if (kind === "youtube_video_claims") {
      // A video the person gave, which Gemini read, counts as found: auditing
      // its comments needs no discovery round to have turned it up. It is no
      // round itself, so community discovery still runs as before.
      discovered.add(text(claims.video));
      videosRead.add(text(claims.video));
    }
    if (kind === "youtube_video_unread") {
      // One it could not read counts as found too: its comments can still be audited.
      discovered.add(text(claims.video));
      videosUnread.add(text(claims.video));
    }
    if (kind === "youtube_video_pending") {
      discovered.add(text(claims.video));
      videosPending.add(text(claims.video));
    }
    if (kind === "youtube_video_audit") {
      // Comments the audit's final view returned; receipts from before `shown`
      // existed count every record retrieved.
      recordVideoAudit(audited, text(claims.video), text(claims.state), text(claims.lock),
        Number(text(claims.shown) || text(claims.records)),
        text(claims.boundary) === "identifier_membership" ? Number(text(claims.records)) : undefined);
    }
    if (kind === "youtube_comments_read") {
      directlyReadComments = true;
      if (text(claims.video) !== "") directlyReadVideos.add(text(claims.video));
    }
    if (kind === "youtube_community_audit") {
      // One call samples comments across its videos, so it counts as a
      // survey; each material video still needs its own video audit.
      surveys += 1;
      for (const video of list(claims.videos)) communityAudited.add(video);
      // Receipts from before `read` existed count every selected video.
      for (const video of list(claims.read ?? claims.videos)) communityRead.add(video);
    }
  }
  // A reading left in progress never reached the answer (AskRigor#359).
  const unfinishedReadings = new Set([...videosPending].filter((video) =>
    !videosRead.has(video) && !videosUnread.has(video)));
  for (const video of unfinishedReadings) videosUnread.add(video);
  const auditedVideos = [...audited.keys()].sort();
  // A missing-evidence caveat cannot contradict comments this call's verified receipts show were read.
  const commentVideos = new Set([
    ...[...audited].filter(([, audit]) => audit.records > 0).map(([video]) => video),
    ...communityRead
  ]);
  // Owner answer 219b: whether this research read YouTube comments, for the findings card, by an audit or outside one.
  const commentsRead = commentVideos.size > 0 || directlyReadComments;
  options.onCommentsRead?.(commentsRead);
  options.onYouTubeSources?.(dossierYouTubeSources(verified, targetDigest, commentsRead));
  const readVideos = new Set([...audited.keys(), ...communityRead]);
  let materialVideos: string[] = [];
  let saturated = false;
  let firstPassComplete = false;
  // A first pass that stopped at its cap before discovery saturated, and the
  // searches a rate limit stopped in it; or discovery that must go on first.
  let firstPassDeferredStep: CheckStep | undefined;
  let discoveryContinues = false;
  const openLeads = (input.open_leads ?? []).map(({ topic }) => topic);
  if (input.community_evidence === "not_relevant") {
    // HRP ForumSignalNonTrigger: nonactivation is an affirmative decision, for
    // one of its listed reasons; a topic with no user-experience corpus is
    // known only by searching, so it is researched with its boundary.
    if (input.not_relevant_basis === undefined || input.not_relevant_reason === undefined) {
      requireDeclaration(
        joinRules(joinRules(joinRules(joinRules(joinRules("Community evidence is not_relevant only for a definition, calculation, or chemical or mechanistic question ", "with no real-world outcome (not_relevant_basis no_real_world_outcome) or an emergency before triage "), "(emergency_before_triage), with not_relevant_reason. Otherwise research it: name where people discussing "), "this talk in principal_communities and search the dominant one and an independent one (YouTube with "), "scout_gemini_youtube_candidates and audit_youtube_video_community, the others with your web search); a "), "topic nobody discusses is searched and its access boundary recorded.")
      );
    }
    if (input.not_relevant_basis === "no_real_world_outcome") {
      const triggers = [
        ...(input.treatment_choice === "compared" ? ["treatment_choice is compared"] : []),
        ...(input.commercial_review_applicability?.status === "required"
          ? ["commercial_review_applicability is required"] : []),
        ...(input.shopping?.status === "buy_options" || input.shopping?.status === "no_live_option_found"
          ? [`shopping is ${input.shopping.status}`] : [])
      ];
      if (triggers.length > 0) {
        addStep("research", 
          joinRules(joinRules(joinRules(rule`community_evidence cannot be not_relevant with no_real_world_outcome when ${triggers.join("; ")}: `, "comparing options' real-world usefulness or a product people buy needs the community and buyer-review "), "layer. Research that layer with community_evidence researched, principal_communities and "), "community_searches, or complete it with an access_boundary.")
        );
      }
      // Owner answer 149a (2026-10-22): a symptom or a test result has a real-world side, what people with it found
      // and tried (HRP EvidenceLayersAreNotAFixedDiscoveryOrder), so its community evidence is not skipped. Which
      // kind the question is stays the model's declaration; the check is exact on what it declares.
      if (input.question_about === undefined) {
        requireDeclaration(joinRules("With community_evidence not_relevant for no_real_world_outcome, say whether the question ", "is about a symptom or a test result (question_about symptom_or_test_result) or not (other)."));
      } else if (input.question_about === "symptom_or_test_result") {
        addStep("research", joinRules(joinRules(joinRules("community_evidence cannot be not_relevant for a question about a symptom or a test ", "result: what people with it found and tried is real-world evidence. Research it with community_evidence "), "researched: name where people discussing it talk in principal_communities and search the dominant one "), "and an independent one, or record the access_boundary that stopped you."));
      }
      if (input.key_sources.length > 0) commercialReviewCoverage(input, { addStep, requireDeclaration });
      // The skip shows in the answer, with the reason this call declares (owner question 125). The reason reaches the
      // reader, so it shows no internal labels; whether it is a good reason stays the model's declaration.
      if (input.not_relevant_reason !== undefined) {
        const labels = internalLabels(input.not_relevant_reason, options.protocolNames ?? new Set());
        if (labels.length > 0) {
          addStep("declaration", joinRules(joinRules(rule`not_relevant_reason shows internal labels (${labels.slice(0, 8).join(", ")}`, rule`${labels.length > 8 ? rule`, and more` : rule``}): the answer states this reason in its caveat, so give it in `), "plain words."));
        }
        const skipped = communitySkipCaveat(input.not_relevant_reason);
        requireLimit(joinRules(COMMUNITY_SKIP_LIMIT), skipped);
        asWritten.add(skipped);
      }
    }
  } else if (input.community_evidence === "researched") {
    const communities = input.principal_communities;
    const youtubeResearched = rounds.length > 0 || audited.size > 0 || communityAudited.size > 0;
    // YouTube is one of the places people talk, not the whole community lane:
    // its checks run when it is the dominant community, when it was researched
    // anyway, when the user named it, or when there is no map yet. Otherwise it is optional, like any
    // other community beyond the dominant one and an independent one.
    // A video from a checked caller's list declared material also opens the YouTube checks, so its audit is asked for,
    // without counting YouTube as a community searched (Codex's second review); a list alone doesn't (its third).
    const candidateMaterial = (input.material_video_ids ?? []).some((video) => candidateVideos.has(video));
    if (communities === undefined || youtubeResearched || candidateMaterial || communities[0]!.platform === "youtube" ||
        communities.some(({ platform, named_by_user }) => platform === "youtube" && named_by_user === true)) {
      // Any discovery round counts: the Gemini scout is the primary route, and
      // YouTube's own search is capped at 100 calls a day per project.
      if (rounds.length === 0) {
        addStep("research", 
          joinRules(joinRules(joinRules("Find community videos with scout_gemini_youtube_candidates (survey_youtube_community only if the scout is ", "unavailable), audit each material video, and pass the remedies its comments name back to the scout as "), "rediscovery_leads (a video or creator as video:<id>)."), (offTarget.length === 0 ? "" : joinRules(rule` ${offTarget.length} discovery receipt(s) passed here were made for another research target or none; `, "give every tool the same research_target (research_question for surveys and community audits).")))
        );
      }
      if (partialSurveys > 0) {
        requireLimit(
          joinRules(rule`${partialSurveys} community survey(s) were only partly completed (some searches failed or hit limits); `, "say the community picture may be incomplete."),
          "Some YouTube searches failed or hit limits, so the community picture may be incomplete."
        );
      }
      materialVideos = [...new Set(input.material_video_ids ?? auditedVideos)].sort();
      const saturation = discoverySaturation(rounds, new Set(materialVideos), input.research_depth, verified, targetDigest);
      saturated = saturation.saturated;
      if (input.research_depth === "first_pass") firstPassDeferredStep = saturation.deferredStep;
      else if (saturation.deferredStep !== undefined) addCheckStep(saturation.deferredStep);
      // A first pass is a broad sweep with a cap: it may stop before saturation
      // once enough is audited or searched, and then hands back its open leads.
      // Its rounds come from new angles, so a repeated query does not count.
      const auditedMaterial = materialVideos.filter((video) => audited.has(video)).length;
      // A round whose searches failed has read nothing, so it does not count toward
      // the round cap; a rate limit ends a first pass on its own below.
      const angles = new Set(rounds.filter((round) => signedCount([round], "inc") === 0)
        .map((round) => text(round.claims.q) || `${round.kind}#${round.index}`)).size;
      // A search YouTube's rate limit or daily quota stopped cannot rerun until
      // it resets, so it is a limit in either depth, with later-turn work in its caveat.
      firstPassComplete = input.research_depth === "first_pass" &&
        (saturated || auditedMaterial >= FIRST_PASS_AUDITED_VIDEOS || angles >= FIRST_PASS_ROUNDS ||
          saturation.rateLimited > 0);
      if (!saturated && !firstPassComplete) {
        discoveryContinues = saturation.nextSteps.length > 0;
        addStep("research", ...saturation.nextSteps);
      }
      if (materialVideos.length === 0 && (saturated || firstPassComplete || saturation.deferredStep !== undefined)) {
        if (discovered.size === 0) {
          if (saturation.rateLimited > 0 && readVideos.size > 0) {
            // Videos read after the quota stopped discovery were found another way (s359 T1b of 23 Oct): saying that
            // no YouTube evidence was checked would be false, and a correction cannot take back the check's own caveat.
            // A video read with no comments still turned up, so it counts here, unlike for the thin-evidence caveats.
            requireLimit(
              joinRules("YouTube's rate limit or daily quota stopped discovery, and the videos read were found another way; say ", "that YouTube discovery was incomplete."),
              readVideos.size === 1
                ? "YouTube's search limit stopped discovery, so the video read here was found another way, not by a " +
                  "complete search."
                : `YouTube's search limit stopped discovery, so the ${readVideos.size} videos read here were found another ` +
                  "way, not by a complete search."
            );
          } else if (saturation.rateLimited > 0) {
            requireLimit(
              joinRules("No video turned up before YouTube's rate limit or daily quota stopped discovery; say that YouTube ", "evidence could not be checked yet, not that it is thin."),
              "YouTube's search limit stopped discovery before any video turned up, so YouTube evidence could not be " +
                "checked yet."
            );
          } else if (commentVideos.size === 0) {
            requireLimit(
              rule`No video turned up in ${rounds.length} discovery rounds; say that YouTube evidence on this is thin.`,
              `No relevant video turned up in ${rounds.length === 1 ? "1 round" : `${rounds.length} rounds`} of ` +
                "searching, so YouTube evidence on this is thin."
            );
          }
        } else if (input.no_material_video_reason === undefined) {
          requireDeclaration(
            joinRules(rule`Discovery found ${discovered.size} video(s) but none is in material_video_ids: audit each one that adds an approach `, "or substantial firsthand experience, or give no_material_video_reason.")
          );
        } else if (commentVideos.size === 0) {
          requireLimit(
            joinRules(candidateChecks === 0
              ? rule`None of the ${discovered.size} video(s) found in ${rounds.length} discovery rounds was worth auditing; `
              : rule`None of the ${discovered.size} video(s) found in ${rounds.length} discovery rounds and ${candidateChecks} checked candidate list(s) was worth auditing; `,
            "say that YouTube evidence on this is thin."),
            discovered.size === 1
              ? "The only video found was not worth a close look, so YouTube evidence on this is thin."
              : `None of the ${discovered.size} videos found was worth a close look, so YouTube evidence on this is thin.`
          );
        }
      }
      const partlyRead: string[] = [];
      const unfinished: string[] = [];
      for (const video of materialVideos) {
        if (!discovered.has(video)) {
          addStep("declaration", offTargetVideos.has(video) ? joinRules(rule`Video ${video} was found only by discovery for another research target; rerun discovery with this `, "research_target, or drop it from material_video_ids.") : joinRules(rule`Video ${video} is not among the videos found by the surveys, scouts or searches whose receipts were passed; `, "pass the receipt of the discovery call that found it, or drop it from material_video_ids."));
        }
        const audit = audited.get(video);
        if (audit === undefined) {
          addStep("research", 
            joinRules((communityAudited.has(video) ? rule`Video ${video} has only a one-call community audit. ` : ""), rule`Audit video ${video} with audit_youtube_video_community and continue until the audit completes.`)
          );
          continue;
        }
        if (audit.state === "completed_with_access_boundary") {
          if (audit.identifierBoundaryRecords !== undefined) {
            caveats.push(`The audit of ${videoLink(video, "this video")} stopped at ${audit.identifierBoundaryRecords} ` +
              "comments, before the end of its comments, so no complete-corpus claim is made.");
            caveatOnce(rule`An identifier-bounded video audit supports only bounded, non-ranking output.`,
              "These comments support only a bounded account, so the answer does not use them to rank or recommend options.");
          } else partlyRead.push(video);
        } else if (audit.lock === "block") {
          requireLimit(
            rule`The comment audit of video ${video} ended with blockers; its community signal cannot carry a conclusion on its own.`
          );
          unfinished.push(video);
        }
      }
      if (partlyRead.length > 0) {
        caveats.push(partlyRead.length === 1
          ? `Some comments on ${videoLink(partlyRead[0]!, "this video")} couldn't be read, so its comments show only part of what people wrote.`
          : `Some comments on ${partlyRead.map((video, index) => videoLink(video, `video ${index + 1}`)).join(", ")} couldn't be read, so their comments show only part of what people wrote.`);
      }
      if (unfinished.length > 0) {
        caveats.push(unfinished.length === 1
          ? `The comment review of ${videoLink(unfinished[0]!, "this video")} ended with problems, so its comments cannot ` +
            "support a conclusion on their own."
          : "The comment reviews of these videos ended with problems, so their comments cannot support a conclusion on " +
            `their own: ${unfinished.map((video, index) => videoLink(video, `video ${index + 1}`)).join(", ")}.`);
      }
    }
    ({ searched: communitiesSearched, read: communitiesRead, unverified: communitiesUnverified } =
      communityCoverage(input, youtubeResearched, { addStep, requireDeclaration, requireLimit, lanes: communityLanes },
        options.redditThreads, communityReadUrls, readerStops));
    commercialReviewCoverage(input, { addStep, requireDeclaration });
  }

  // Comments that were read must reach the answer, even when their signal is
  // weak: a lane that ran early can otherwise vanish behind later sources.
  const mustReport: string[] = [];
  // Findings must cover every video whose comments were read; a video whose
  // comments were disabled or inaccessible may be listed but need not be.
  const auditedAtAll = new Set([...audited.keys(), ...communityAudited]);
  const findings = input.community_findings;
  if (commentVideos.size > 0 && findings === undefined) {
    requireDeclaration(
      joinRules("Say what the comments you read showed: give community_findings (benefit, no-effect and adverse reports, ", "creators versus independent commenters, and the effect on the answer), even if the signal is weak or neutral.")
    );
  } else if (findings !== undefined) {
    const reviewed = new Set(findings.videos_reviewed);
    const unlisted = [...commentVideos].filter((video) => !reviewed.has(video)).sort();
    const unaudited = [...reviewed].filter((video) => !auditedAtAll.has(video)).sort();
    if (unlisted.length > 0) {
      addStep("declaration", 
        joinRules(rule`Add ${unlisted.join(", ")} to community_findings.videos_reviewed: their comments were read, so the `, "findings must account for them.")
      );
    }
    if (unaudited.length > 0) {
      addStep("declaration", 
        joinRules(rule`community_findings.videos_reviewed lists ${unaudited.join(", ")}, but no comment-audit receipt passed here `, "covers them; pass the receipt or drop them.")
      );
    }
    if (unlisted.length === 0 && unaudited.length === 0) {
      mustReport.push(communityLane(findings, findings.videos_reviewed.filter((video) => commentVideos.has(video)).length));
    }
  }

  productIdentityDeclarations(input, rounds, verified, { addStep, requireDeclaration, requireLimit, mustReport }, biomedicalLeftOut);
  mustReport.push(...communityLanes);

  // Treatment coverage. A first pass does not run the coverage lock, so its
  // comparison is provisional, with no final ranking (HRP 20.6.6). In deep
  // research the latest assess_treatment_landscape_coverage result for this
  // research target binds the answer, and a treatment comparison needs one; a
  // check made for another target does not count.
  let coverageBoundary: string | undefined;
  if (input.research_depth === "first_pass") {
    if (input.treatment_choice === "compared") {
      requireLimit(
        rule`The treatment comparison rests on a first pass: present it as provisional, with no final ranking.`,
        "This comparison rests on a first pass through the evidence, so treat it as provisional; it does not rank the " +
          "options."
      );
    }
  } else {
    const coverageChecks = verified.filter(({ kind }) => kind === "treatment_coverage");
    const forTarget = coverageChecks.filter(({ claims }) => text(claims.target) === targetDigest);
    const latest = Math.max(...forTarget.map(receiptOrder));
    // Checks the signed order cannot separate are all the latest; the most
    // restrictive of them binds, whatever order they came in.
    const coverage = forTarget.filter((receipt) => receiptOrder(receipt) === latest)
      .sort((left, right) => coverageRestriction(right) - coverageRestriction(left))
      .at(0);
    if (coverageChecks.length > 0 && coverage === undefined) {
      addStep("research", 
        joinRules("No assess_treatment_landscape_coverage receipt passed here was made for this research_target; pass the one ", "for this question, give research_target exactly as the check received it, or run the check again.")
      );
    }
    coverageBoundary = coverage === undefined ? undefined : text(coverage.claims.boundary);
    // Like a material video, each video the check judged must come from this
    // research's discovery, so a check made for another question cannot pass.
    const foreignCoverageVideos = list(coverage?.claims.videos).filter((video) => !discovered.has(video));
    if (foreignCoverageVideos.length > 0) {
      addStep("research", 
        joinRules(rule`The treatment-coverage check judged video(s) ${foreignCoverageVideos.join(", ")} that no discovery receipt `, "passed here found; pass the receipts of the discovery calls that found them, or rerun the check.")
      );
    }
    if (coverage !== undefined && input.treatment_choice === "compared" && text(coverage.claims.broad) !== "true") {
      addStep("research", 
        joinRules("A treatment comparison needs the coverage check run as a broad treatment choice: call ", "assess_treatment_landscape_coverage again with broad_treatment_choice true.")
      );
    }
    if (coverageBoundary === undefined) {
      if (input.treatment_choice === "compared" && coverageChecks.length === 0) {
        addStep("research", 
          joinRules("The answer compares treatment options: call assess_treatment_landscape_coverage with the treatment ledger ", "and pass its research_receipt.")
        );
      }
    } else if (coverageBoundary === "bounded_nonranking_only") {
      requireLimit(
        rule`The treatment-coverage check allows only a bounded answer: do not rank or recommend among the treatment options.`,
        "The evidence check allows only a limited comparison here, so this answer does not rank or recommend among the " +
          "options."
      );
    } else if (coverageBoundary !== "ledger_consistent_for_synthesis") {
      addStep("research", 
        joinRules(rule`The latest assess_treatment_landscape_coverage result was ${coverageBoundary}: fix its selection and depth `, "blockers and call it again until it allows the answer (deep research needs ledger_consistent_for_synthesis).")
      );
    }
  }

  // The classes of treatment a comparison covers, in a first pass too (owner answer 153a; HRP: "search each materially
  // plausible class by name at least once, or say in the answer that it was not researched"). The model lists each
  // class and what was done, and each state's own field is checked exactly, as harm_screen's are: a class researched
  // was searched with the query of a literature-search receipt passed here, and the answer shows its sentence on what
  // that search found; a class not researched, or whose research was out of reach, reaches the answer in the server's
  // sentence. Which classes are plausible, and so whether the list is complete, stays the model's declaration: no word
  // list reads the classes or the answer.
  const optionClasses = input.option_classes ?? [];
  if (input.answer_draft !== undefined && input.treatment_choice === "compared" && optionClasses.length === 0) {
    (input.option_classes === undefined ? requireDeclaration : (step: RuleInput) => addStep("declaration", step))(
      joinRules(joinRules(joinRules(joinRules(rule`option_classes ${input.option_classes === undefined ? rule`is missing` : rule`lists no class`}: the answer compares `, rule`treatment options, so option_classes lists each materially plausible class of treatment and whether it was `), rule`searched by name: researched, with the exact search_query of a literature search passed here and the `), rule`answer's sentence on what it found as answer_quote; not_researched; or inaccessible, when its research was `), rule`out of reach (at least one entry).`)
    );
  }
  // Each entry's own field, as its state needs it; another state's field, if given, is not used.
  const listedClasses = new Map<string, number>();
  for (const [index, entry] of optionClasses.entries()) {
    const at = `option_classes[${index}]`;
    const optionClass = plainPhrase(entry.option_class).replace(/\s+/gu, " ");
    // One class, one entry: names compared as harms are, so a repeat adds no second caveat.
    const first = listedClasses.get(caveatText(optionClass));
    if (first === undefined) listedClasses.set(caveatText(optionClass), index);
    else addStep("declaration", rule`${at} names the same class as option_classes[${first}]: give each class one entry.`);
    if (entry.state === "researched") {
      // Searched with a query a literature-search receipt in this call signed, compared by its digest as a harm not
      // found is; nothing else shows that the search ran.
      const query = entry.search_query === undefined ? undefined : discoveryQueryDigest([entry.search_query]);
      if (query === undefined) {
        addStep("declaration", joinRules(rule`${at} is researched without search_query: give the exact query ${optionClass} was `, "searched by name with, and pass that search's research_receipt, or declare it not_researched."));
      } else if (!verified.some(({ kind, claims }) => kind === "literature_search" && text(claims.q) === query)) {
        addStep("research", joinRules(joinRules(rule`${at}.search_query is not the query of any literature search passed here: search `, rule`${optionClass} by name with search_pubmed, search_europe_pmc or search_clinical_trials, give that exact `), "query, and pass its research_receipt, or declare it not_researched."));
      }
      if (entry.answer_quote === undefined) {
        addStep("answer_draft", joinRules(rule`${at} is researched without answer_quote: say in the answer what the search for `, rule`${optionClass} found, and copy that sentence from answer_draft.`));
      }
      continue;
    }
    // The class reaches the reader in the caveat, so it shows no internal labels, as a harm not checked does.
    const labels = internalLabels(entry.option_class, options.protocolNames ?? new Set());
    if (labels.length > 0) {
      addStep("declaration", joinRules(joinRules(rule`${at}.option_class shows internal labels (${labels.slice(0, 8).join(", ")}`, rule`${labels.length > 8 ? rule`, and more` : rule``}): the answer names this class in its caveat, so give it in plain `), "words."));
    }
    if (first === undefined) {
      caveatOnce(entry.state === "not_researched" ? rule`A plausible class of treatment, ${optionClass}, was not researched: say so in the answer, as the caveat does.` : joinRules(rule`The research on a plausible class of treatment, ${optionClass}, was out of reach: say so in the answer, as `, "the caveat does."),
      optionClassCaveat(entry.state, entry.option_class));
    }
  }

  // Leads from people's reports, and the study search that followed each (the owner, 5 November 2026: "make sure that
  // our feedback loop is working between forum signal and studies"; HRP CommunityToFormalHypothesisTransfer,
  // FormalAbsenceCannotEraseCommunitySignal and MatchedContradictionAndOutcomeAlignment; community-leads.ts). Judges
  // reading 18 runs found 19 of 98 leads from forum threads or comments searched in studies, and no answer saying a lead
  // went unsearched. As option_classes' are, each part the model declares is checked exactly: where it read a lead, by
  // this call's read receipts or the threads community_searches declares; a search, by a literature-search receipt's
  // query and the records it returned; a sentence, by the draft (with the other declared quotes, below). Which reports
  // raise a lead, and what the studies showed, stay the model's judgment. Every finding is a note; the leads AskRigor
  // saw no study search for are one limit.
  // Each thread once: those the reader read, by the thread it read, and those the call declares from its own web
  // search that the reader didn't read (community_searches outside review sites and reports the user pasted, as the
  // forum note counts them). Each video whose comments the model received.
  const readerThreads: ReadonlySet<string> = communityThreads;
  const ownSearchThreads = new Set(forumSearches.flatMap(({ threads_read }) => threads_read.map(({ url }) =>
    readThreadOf(url) ?? forumThreadDigest(url))).filter((thread) => !readerThreads.has(thread)));
  const leadVideos = new Set([...commentVideos, ...directlyReadVideos]);
  // A lead's source is a video whose comments the model received, a thread the reader read, or any link a
  // community_searches entry declares in threads_read. A declaration only ties the lead to a read the call reports; the
  // limits on reports from the AI's own web search stand as they are.
  const declaredLinks = new Set((input.community_searches ?? []).flatMap(({ threads_read }) =>
    threads_read.map(({ url }) => forumThreadDigest(url))));
  const leadRead = (source: string): boolean => {
    const video = communityLeadVideo(source);
    if (video !== undefined) return leadVideos.has(video);
    const thread = forumThreadDigest(source);
    return communityReadUrls.has(thread) || declaredLinks.has(thread);
  };
  // AskRigor#431: every claim extract_youtube_video_claims listed is accounted for (later_inputs.claim_coverage), and the
  // draft holds none of the app's own citation markers. Both are exact checks, and notes only: the blocking checks
  // do not include these notes.
  for (const limit of videoReadingLimits(verified, videoLink)) caveatOnce(rule`${limit}`, limit);
  for (const note of claimCoverageNotes(extractedClaimIds(verified), input.claim_coverage)) advise("review_claim_coverage", "declaration", note);
  // Documentary relationship mismatch is an advisory exact check, not a seventh blocking or semantic check.
  for (const note of documentaryEvidenceNotes(input.documentary_evidence, input.answer_draft)) addStep("declaration", note);
  // Promise P69 (the owner, 21 Nov 2026: "explain to people in the answer when a guardrail is preventing you from
  // considering something at your max intelligence"), with the switch on: each research step the AI declares a model's
  // or app's own safety rules limited becomes a limit in AskRigor's fixed words saying who reports it, and its sentence
  // in the answer is looked up with the other declared quotes (below). Whether a safety rule did it stays the
  // reporter's judgment, which AskRigor doesn't confirm; nothing asks for a declaration of none. Notes and limits only:
  // the seven blocking checks stay seven.
  const safetyLimits = options.safetyLimits === true ? reviewSafetyLimits(input.safety_limits) : undefined;
  for (const note of safetyLimits?.notes ?? []) addStep("declaration", rule`${note}`);
  for (const limit of safetyLimits?.limits ?? []) caveatOnce(rule`${limit}`, limit);
  const markerNote = untraceableCitationNote(input.answer_draft);
  if (markerNote !== undefined) addStep("declaration", markerNote);
  const communityLeads = input.community_leads ?? [];
  // Each entry by its place as given, though an entry before it was left out.
  const leadAt = (index: number): string => `community_leads[${parsed.leadPlaces?.[index] ?? index}]`;
  if (input.community_leads === undefined && input.answer_draft !== undefined &&
      readerThreads.size + ownSearchThreads.size + leadVideos.size > 0) {
    const [reader, own] = [readerThreads.size, ownSearchThreads.size];
    const threads = (count: number) => count === 1 ? rule`thread` : rule`threads`;
    const threadsRead = own === 0 ? rule`${reader} forum ${threads(reader)}`
      : reader === 0 ? rule`${own} forum ${threads(own)} declared from your own web search`
      : rule`${reader + own} forum threads (${reader} with AskRigor's reader, ${own} declared from your own web search)`;
    const videosRead = rule`the comments of ${leadVideos.size} ${leadVideos.size === 1 ? rule`video` : rule`videos`}`;
    const read = leadVideos.size === 0 ? threadsRead : reader + own === 0 ? videosRead
      : rule`${threadsRead} and ${videosRead}`;
    addStep("declaration", joinRules(rule`community_leads is missing: this research read ${read}. `,
      "In later_inputs.community_leads, list each option, form, dose, timing, responder group, harm or way it could ",
      "work that those reports raised and the question didn't name, as {lead, from, state, search_query, studies, ",
      "answer_quote, reason}: from gives the links of the threads read (with read_forum_thread, or declared in ",
      "community_searches), or video:<id> for the comments read; searched gives the exact search_query of the ",
      "search_pubmed, search_europe_pmc or search_clinical_trials call that followed, studies (corroborated, ",
      "contradicted, outcome_mismatch or support_not_located) and the answer's sentence on what it found as ",
      "answer_quote; not_searched gives reason. An empty list means the reports raised nothing new."));
  }
  // One lead, one entry, as one class has one (leadKey compares them); a repeat is left out of every other check.
  const leadEntries = new Map<string, number>();
  const repeatedLeads = new Set<number>();
  // The leads AskRigor saw no study search for: those declared not_searched, and those declared searched with no
  // literature search passed here under their query. From AskRigor's view this research did not search them, which is
  // what their limit says.
  const leadsNotSearched: string[] = [];
  for (const [index, entry] of communityLeads.entries()) {
    const at = leadAt(index);
    const first = leadEntries.get(leadKey(entry.lead));
    if (first !== undefined) {
      repeatedLeads.add(index);
      addStep("declaration", rule`${at} names the same lead as ${leadAt(first)}: give each lead one entry.`);
      continue;
    }
    leadEntries.set(leadKey(entry.lead), index);
    const lead = leadPhrase(entry.lead);
    const unread = entry.from.flatMap((source, place) => leadRead(source) ? [] : [`from[${place}]`]);
    if (unread.length > 0) {
      addStep("declaration", joinRules(
        rule`${at}.${joinNames(unread)} ${unread.length === 1 ? rule`is not a read` : rule`are not reads`} this call `,
        "shows: give the link of a thread that read_forum_thread read (with its research_receipt in receipts) or that ",
        "community_searches declares in threads_read, or video:<id> for a video whose comments AskRigor read; or leave ",
        "it out of from."));
    }
    // Each state's own field; another state's field, if given, is not used.
    let searchShown = false;
    if (entry.state === "searched") {
      // Searched with a query a literature-search receipt in this call signed, compared by its digest as a class
      // researched is: a forum or YouTube search signing the same query is not a study search.
      const query = entry.search_query === undefined ? undefined : discoveryQueryDigest([entry.search_query]);
      const searches = query === undefined ? []
        : verified.filter(({ kind, claims }) => kind === "literature_search" && text(claims.q) === query);
      searchShown = searches.length > 0;
      if (query === undefined) {
        addStep("declaration", joinRules(rule`${at} is searched without search_query: give the exact query ${lead} `,
          "was searched with in search_pubmed, search_europe_pmc or search_clinical_trials, and pass that search's ",
          "research_receipt, or declare it not_searched with reason."));
      } else if (!searchShown) {
        addStep("research", joinRules(rule`${at}.search_query is not the query of any literature search passed here: `,
          rule`search ${lead} with search_pubmed, search_europe_pmc or search_clinical_trials, give that exact query, `,
          "and pass its research_receipt, or declare it not_searched with reason."));
      }
      if (entry.studies === undefined) {
        addStep("declaration", joinRules(rule`${at} is searched without studies: say what the studies showed about `,
          rule`${lead} as corroborated, contradicted (only when they measured it the way the reports did), `,
          "outcome_mismatch (they measured something else) or support_not_located (the search found no study of it)."));
      }
      // Each receipt under the query signs the records its page returned (ret); when none returned any, the search
      // found no study, whatever the studies field says. A receipt from before ret was signed says nothing.
      if (searchShown && entry.studies !== "support_not_located" &&
          searches.every(({ claims }) => text(claims.ret) === "0")) {
        addStep("declaration", joinRules(rule`${at}'s search returned no records: give support_not_located as studies, `,
          "or, as search_query, the query of the search that found the studies."));
      }
      // A search that found no study is said in the answer too: the quote rule is the same, and nothing reads its words.
      if (entry.answer_quote === undefined) {
        addStep("answer_draft", entry.studies === "support_not_located"
          ? joinRules(rule`${at}'s search found no study of ${lead}, and it gives no answer_quote: say in the answer `,
            "that the search found none, and copy that sentence from answer_draft.")
          : joinRules(rule`${at} is searched without answer_quote: say in the answer what the search for ${lead} `,
            "found, and copy that sentence from answer_draft."));
      }
    } else if (entry.reason === undefined) {
      addStep("declaration", rule`${at} is not_searched without reason: say why ${lead} was not searched in studies, in 10 to 300 characters.`);
    }
    if (searchShown) continue;
    // The lead reaches the reader in the limit, so it shows no internal labels, as a class not researched does.
    const labels = internalLabels(entry.lead, options.protocolNames ?? new Set());
    if (labels.length > 0) {
      addStep("declaration", joinRules(joinRules(rule`${at}.lead shows internal labels (${labels.slice(0, 8).join(", ")}`, rule`${labels.length > 8 ? rule`, and more` : rule``}): the answer names this lead in its caveat, so give it in plain `), "words."));
    }
    leadsNotSearched.push(entry.lead);
  }
  if (leadsNotSearched.length > 0) {
    caveatOnce(joinRules(rule`No study search this call shows followed leads from people's reports (`,
      rule`${joinNames(leadsNotSearched.map(leadPhrase))}): say so in the answer, as the caveat does.`),
    notSearchedLeadsCaveat(leadsNotSearched));
  }
  // AskRigor#527 (owner answer 424a; HRP OpenDiscoveryBeforeShortlist): the open discovery search and the families of
  // treatments it turned up, declared in later_inputs.open_discovery and checked exactly against this call's receipts
  // (open-discovery.ts). Whether the question was open stays the AI's declaration. Notes and limits only: the seven
  // blocking checks stay seven.
  const openDiscovery = reviewOpenDiscovery(input.open_discovery, { receipts: verified,
    treatmentChoice: input.treatment_choice, communityResearched: input.community_evidence === "researched",
    internalLabels: (text) => internalLabels(text, options.protocolNames ?? new Set()) });
  for (const { kind, note } of openDiscovery.notes) addStep(kind, note);
  for (const limit of openDiscovery.limits) caveatOnce(rule`${limit}`, limit);
  if (input.research_coverage !== undefined) {
    const draftQuotes = quoteLocator(displayedProse(input.answer_draft ?? ""));
    const coverage = reviewResearchCoverage(input.research_coverage, {
      target: input.research_target, account: options.researchCoverageAccount ?? "", secret: options.secret,
      receipts: verified,
      forums: (input.community_searches ?? []).map((search) => ({
        community: search.community, platform: search.platform, queries: search.queries, read: search.threads_read.length,
        empty: search.access_boundary === "no_relevant_results",
      })),
      communityKey,
      quoteShown: (quote) => draftQuotes(quote).length > 0,
    });
    for (const note of coverage.notes) advise("review_research_coverage", "declaration", rule`${note}`);
    for (const limit of coverage.limits) caveatOnce(rule`${limit}`, limit);
  } else if (options.researchCoverageAccount !== undefined && verified.some(({ kind, claims }) =>
    kind === "research_coverage" && claims.acct === options.researchCoverageAccount && claims.target === targetDigest)) {
    advise("review_research_coverage", "declaration", "plan_research issued a coverage plan. Pass it unchanged in " +
      "later_inputs.research_coverage.plan and report the searches in later_inputs.research_coverage.results.");
  }
  if (options.evidenceMatch === true && input.evidence_match !== undefined) {
    const keyIds = new Set(input.key_sources.map(({ id }) => normalizeIdentifier(id)));
    const matchNotes = evidenceMatchNotes(input.evidence_match, {
      blocksWith: quoteLocator(displayedProse(input.answer_draft ?? ""), { wholeWords: true }),
      keySource: (id) => keyIds.has(normalizeIdentifier(id)),
    });
    for (const note of matchNotes) addStep("declaration", rule`${note}`);
    if (matchNotes.length > 0) addStep("declaration",
      "Claim-level declaration feedback only: use these notes with an ordinary review or correction already needed, " +
      "or for a later answer. They do not by themselves justify changing a passing draft or another finalize_research call.");
  }

  // Key studies.
  const validatedIds = new Set<string>();
  const leadIds = new Set<string>();
  const leadStates = new Map<string, string>();
  // DOI -> observed service failures, retaining the named PMCID and signed issue time together.
  const routeFailures = new Map<string, Array<{ pmcid: string; issued: number }>>();
  // PMID -> DOI ("" when the PubMed record has none), from fetch_pubmed_record receipts.
  const pubmedDois = new Map<string, string>();
  // PMID -> PMCID when PubMed lists an open copy in PubMed Central.
  const pubmedPmcids = new Map<string, string>();
  // DOI -> the PMCIDs its full_text_lead receipts tried ("" when none was).
  const leadAttempts = new Map<string, Set<string>>();
  const readIds = new Set<string>();
  const searchCopyCaveats = new Map<string, CheckRule>();
  // Identifier -> the figures check its latest study audit signed (owner questions 87 and 89). Receipts
  // signed before audits checked figures carry none; every newer audit signs one, "not_declared" included.
  const studyFigures = new Map<string, { status: string; values: number[]; impossible: string[]; order: number }>();
  // One paper's identifiers and pages, as AskRigor's own receipts tie them: a PubMed record names its PMID, DOI and
  // PMC copy; a full-text reading or audit names the copy's identifiers and, when AskRigor fetched it, its URL; and
  // resolve_doi names the page a DOI is registered to. A link to any of them links the paper (#336's publisher and
  // Europe PMC pages). A lead receipt's PMCID is left out: no copy confirmed it.
  const papers = new PaperLinks();
  const comparisonPapersById = new PaperLinks({ includePages: false });
  // The studies the answer links that aren't key sources (linked_reading) are tied apart, so that rule 1 is fed exactly
  // what it was fed before 6 November 2026 (the review of #422, third round): the same receipts tie them, a Europe PMC
  // search's receipt ties each record's identifiers too, as the database lists them (its record groups), and a page
  // receipts of two papers sign names neither.
  const linkedPapers = new LinkedPapers();
  const explorer = options.evidenceExplorer === undefined ? undefined : {
    declarations: new Map<string, AnswerReading[]>(),
    comparisonPapers: new Map<string, string>(),
    sourceQuotes: [] as EvidenceQuote[],
    comparisonQuotes: [] as EvidenceQuote[],
  };
  const threadReadings = new Map<string, AnswerReading>();
  // Preserve legacy arithmetic and its cautions, without upgrading a reading to a visual audit.
  const numericOnly = (receipt: VerifiedReceipt) => receipt.kind === "study_audit" &&
    (receipt.claims.fig !== undefined || receipt.claims.numbers !== undefined || receipt.claims.vis !== undefined) &&
    visualDepth([receipt]).missing;
  const historical = new Set(options.visualEvidence ? verified.filter(numericOnly) : []);
  const pendingVisualReadings = new Set<number>();
  for (const receipt of verified) {
    const { kind, claims, issuedAt } = receipt;
    if (PAPER_TIE_KINDS.has(kind)) {
      papers.tie(claims);
      comparisonPapersById.tie(claims);
      linkedPapers.tie(claims);
    }
    if (kind === "literature_search") {
      for (const record of searchRecords(claims, normalizeIdentifier) ?? []) linkedPapers.join(record);
    }
    if (kind === "pubmed_record" && typeof claims.pmid === "string") {
      pubmedDois.set(normalizeIdentifier(claims.pmid), typeof claims.doi === "string" ? normalizeIdentifier(claims.doi) : "");
      if (typeof claims.pmcid === "string" && claims.pmcid !== "") {
        pubmedPmcids.set(normalizeIdentifier(claims.pmid), claims.pmcid.toUpperCase());
      }
    }
    if (kind === "full_text_read") {
      for (const key of ["doi", "pmid", "pmcid"]) {
        const value = claims[key];
        if (typeof value === "string" && value.length > 0) readIds.add(normalizeIdentifier(value));
      }
    }
    if (kind === "study_audit" || kind === "review_audit") {
      if (claims.retrieval_provider === "client_search_index" && typeof claims.host === "string") {
        const study = typeof claims.doi === "string" ? claims.doi : text(claims.id);
        const caveat = rule`The full text of ${study} came from the AI's search-index copy of ${claims.host}; AskRigor did not fetch it.`;
        searchCopyCaveats.set(caveat.text, caveat);
      }
      if (!historical.has(receipt)) for (const key of ["id", "doi", "pmid", "pmcid"]) {
        const value = claims[key];
        if (typeof value === "string" && value.length > 0) validatedIds.add(normalizeIdentifier(value));
      }
    }
    if (kind === "full_text_route_failure" && typeof claims.doi === "string" && claims.doi !== "") {
      const doi = normalizeIdentifier(claims.doi);
      const pmcid = typeof claims.pmcid === "string" ? claims.pmcid.toUpperCase() : "";
      const failures = routeFailures.get(doi) ?? [];
      failures.push({ pmcid, issued: Date.parse(issuedAt) });
      routeFailures.set(doi, failures);
    }
    if (kind === "full_text_lead") {
      for (const key of ["doi", "pmcid", "pmid"]) {
        const value = claims[key];
        if (typeof value === "string" && value.length > 0) {
          const id = normalizeIdentifier(value);
          leadIds.add(id);
          if (typeof claims.state === "string") leadStates.set(id, claims.state);
        }
      }
      if (typeof claims.doi === "string" && claims.doi !== "") {
        const doi = normalizeIdentifier(claims.doi);
        const tried = leadAttempts.get(doi) ?? new Set<string>();
        tried.add(typeof claims.pmcid === "string" ? claims.pmcid.toUpperCase() : "");
        leadAttempts.set(doi, tried);
      }
    }
  }
  // Resolve aliases only after every signed identifier tie has been read. A later PubMed record can link
  // two audits that have no identifier in common. A page shared by two papers does not link their IDs.
  const auditKey = (id: string) => linkedPapers.identity(id);
  const studyAuditLimits = new AuditLimitsByStudy(auditKey);
  const attributed = linkedPapers.attributedReceipts(verified);
  const receiptsFor = (id: string) => attributed.get(auditKey(id)) ?? [];
  const restrictVisuals = (id: string, marker: string | CheckRule) => {
    const depth = visualDepth(options.visualEvidence ? receiptsFor(id) : []);
    for (const restriction of depth.restrictions) {
      const limit = rule`Study ${marker}: ${restriction}`;
      requireLimit(limit,limit.text);
    }
    return depth;
  };
  for (const receipt of verified) {
    if (receipt.kind !== "study_audit") continue;
    const { claims } = receipt;
    const order = receiptOrder(receipt);
    studyAuditLimits.add(claims, order);
    const numbers = options.visualEvidence ? claims.numbers ?? claims.fig : claims.fig; // Before visual audits, fig meant arithmetic only.
    if (typeof numbers === "string") {
      const figures = {
        status: numbers,
        values: Array.isArray(claims.figv) ? claims.figv.map(Number).filter(Number.isFinite) : [],
        impossible: Array.isArray(claims.imp) ? [...claims.imp] : [],
        order
      };
      for (const key of PAPER_ID_FIELDS) {
        const value = claims[key];
        if (typeof value !== "string" || value.length === 0) continue;
        const id = auditKey(value);
        const earlier = studyFigures.get(id);
        if (earlier === undefined || earlier.order <= figures.order) studyFigures.set(id, figures);
      }
    }
  }
  for (const caveat of searchCopyCaveats.values()) requireLimit(caveat, caveat.text);
  // The PubMed Central copy PubMed links to a study, by PMID or by DOI.
  const pmcidFor = (id: string): string | undefined => {
    if (isPmid(id)) return pubmedPmcids.get(id);
    const pmid = isDoi(id) ? [...pubmedDois].find(([candidate, doi]) => doi === id && pubmedPmcids.has(candidate))?.[0] : undefined;
    return pmid === undefined ? undefined : pubmedPmcids.get(pmid);
  };
  const needsPubmedCopyAttempt = (
    sourceId: string, id: string, pubmedDoi: string | undefined, attempts: ReadonlyMap<string, ReadonlySet<string>>, read: boolean
  ): boolean => {
    const doi = isDoi(id) ? id : pubmedDoi !== undefined && pubmedDoi !== "" ? pubmedDoi : undefined;
    const openCopy = pmcidFor(id);
    if (doi === undefined || openCopy === undefined || attempts.get(doi)?.has(openCopy)) return false;
    advise(read ? undefined : "try_listed_pmc_copy", "research",
      // A DOI with "<" or ">" is named escaped, the form the published doi pattern takes (the review of #421).
      joinRules(joinRules(rule`PubMed lists an open copy of ${sourceId} in PubMed Central (${openCopy}) that the full-text attempt did not `, rule`try: call acquire_open_full_text with DOI ${escapedDoi(doi)} and pmcid ${openCopy}, then audit it, or pass the new `), rule`research_receipt if it still finds no full text. ${LEAD_RECEIPT_SEARCH_RULE}`)
    );
    return true;
  };
  const validatedSources: string[] = [];
  const leadSources: string[] = [];
  // DOI paths may contain parentheses; displayedProse already resolves a
  // Markdown link's delimiters, so its complete target survives extraction.
  // The text after a target follows it directly, so a link in parentheses
  // ("([label](URL)).") reads "URL))." until its end is trimmed.
  const linksFor = (block: string): string[] =>
    [...linkTargets(block).matchAll(/https?:\/\/[^\s<>]+/giu)].map(([target]) => trimLinkEnd(target));
  const studyLines = input.answer_draft === undefined ? [] : displayedProse(input.answer_draft, true)
    .flatMap((block) => block.split("\n"));
  const studyLinks = studyLines.flatMap(linksFor);
  // Leads: one caveat per reason from the signed lead, or the matching completed reading without an audit.
  const unreadStudies = new Map<string, string | typeof FULL_READ_UNAUDITED | undefined>();
  // Owner answer 147a: a lead the model declares it read through another of this app's tools.
  const readThroughOtherTool = (sourceId: string, id: string): void => {
    addStep("declaration", rule`When citing ${sourceId}, say how much the other tool read and that it was not audited. Add "unseen by AskRigor" in the answer's language.`);
    unreadStudies.set(id, "OTHER_TOOL");
  };
  // Every identifier and page the receipts tie to a key study links it (a PubMed record's page since the
  // 2026-10-15 owner regressions; its other copies and its publisher page since 16 October's).
  const atlasSources = checkedAtlasSources(verified, targetDigest, input.atlas_reuse ?? []);
  const checkedInAtlas = (id: string): boolean => {
    const source = sourceIdentifierOf(id);
    return source !== undefined && atlasSources.has(atlasSourceDigest(source));
  };
  const sourceLinks = (sourceId: string) => {
    const id = normalizeIdentifier(sourceId);
    // A PMID's DOI (from its PubMed record receipt) also identifies the study.
    const pubmedDoi = isPmid(id) ? pubmedDois.get(id) : undefined;
    const ids = pubmedDoi === undefined || pubmedDoi === "" ? [id] : [id, pubmedDoi];
    const linkIds = [...new Set([...ids, ...ids.flatMap((candidate) => papers.identifiers(candidate))])];
    return { id, pubmedDoi, ids, linkIds, linkPages: papers.pages(linkIds) };
  };
  // The search-result, record, full-text, audit, lead and route-failure receipts naming a source's identifiers or pages.
  // Quote searches may need to look inside several copies from a shared
  // landing page. Locating a sentence does not confer reading or audit credit.
  const quoteCandidates = ({ linkIds, linkPages }: { linkIds: readonly string[];
    linkPages?: ReadonlyMap<string, string> }): VerifiedReceipt[] => {
    const receiptIds = new Set([...linkIds, ...(linkPages?.values() ?? [])].map(normalizeIdentifier));
    const fields = linkPages === undefined ? PAPER_ID_FIELDS : PAPER_LINK_FIELDS;
    return verified.filter(({kind, claims}) =>
      (PAPER_TIE_KINDS.has(kind) || kind === "literature_search" || kind === "full_text_lead" ||
        kind === "full_text_route_failure") &&
      [...fields.map((key) => text(claims[key])), ...list(claims.ids)]
        .some((value) => value !== "" && receiptIds.has(normalizeIdentifier(value))));
  };
  const paperReceipts = (links: Parameters<typeof quoteCandidates>[0], provenanceOnly = false): VerifiedReceipt[] => {
    if (!options.visualEvidence) return quoteCandidates(links);
    const exact = new Set(receiptsFor(links.linkIds[0] ?? ""));
    return quoteCandidates(links).filter(receipt => !SOURCE_TEXT_KINDS.has(receipt.kind) ||
      (exact.has(receipt) && (provenanceOnly || !historical.has(receipt))));
  };
  // A forum thread read_forum_thread read: its verified forum_thread_read receipt signs the thread's comparable link,
  // so any link to the same thread matches it (#394's run, 3 Nov: r376-forum-500 and r376-later-phase lost a round each
  // to threads refused here although their receipts were passed and verified).
  const threadReadHere = (sourceId: string): boolean =>
    /^https?:\/\//iu.test(sourceId.trim()) && forumReadUrls.has(forumThreadDigest(sourceId));
  // What the sources check accepts as a key source's provenance, so no note asks for a source it would refuse.
  const foundHere = (sourceId: string): boolean => paperReceipts(sourceLinks(sourceId), true).length > 0 ||
    checkedInAtlas(sourceId) || threadReadHere(sourceId);
  const keyLinks = input.key_sources.map((source) => sourceLinks(source.id));
  if (options.onPublicationNoticeSources !== undefined && input.answer_draft !== undefined) {
    // Bind card papers to the same receipt-linked identities the answer uses. This does not expand the lookup.
    const cardIds = new Set((input.findings_card?.findings ?? []).flatMap(finding =>
      finding.sources.map(source => linkedPapers.identity(source))));
    const targets = input.key_sources.flatMap((source, index) => {
      if (!foundHere(source.id) || threadReadHere(source.id)) return [];
      const {id, pubmedDoi, linkIds} = keyLinks[index]!;
      const doi = isDoi(id) ? id : pubmedDoi || linkIds.find(isDoi);
      const pmid = isPmid(id) ? id : linkIds.find(isPmid);
      return [{doi, pubmed: pmid === undefined ? doi : "pmid:" + pmid,
        cardDoi: doi !== undefined && cardIds.has(linkedPapers.identity(doi)),
        cardPubmed: (pmid ?? doi) !== undefined && cardIds.has(linkedPapers.identity((pmid ?? doi)!))}];
    });
    options.onPublicationNoticeSources(
      [...new Set(targets.flatMap(target => target.doi ?? []))],
      [...new Set(targets.flatMap(target => target.pubmed ?? []))],
      [...new Set(targets.filter(target => target.cardDoi).flatMap(target => target.doi ?? []))],
      [...new Set(targets.filter(target => target.cardPubmed).flatMap(target => target.pubmed ?? []))]);
  }
  // How each key source was read, as this check verifies it, and which ones the draft cites, by a link its receipts tie
  // to it or by its identifier in the prose a reader sees (the owner, 5 Nov 2026; source-reading.ts).
  const readings: Array<AnswerReading | undefined> = [];
  // A paper read elsewhere still needs an accepted lead. Wait for the matching lead, retry and open-copy
  // checks below before requiring a lower depth. Use the source's index so one declaration cannot clear another.
  const outsideDepthChecks = new Map<number, CheckRule>();
  // What each key source's receipts show of it, a forum thread's read among them.
  const shownReadings: Array<ReadonlySet<ShownReading>> = [];
  const citedSources = new Set<number>();
  const userFileReadings = new Map<number, UserFileReading>();
  const fileOnlySources = new Set<string>();
  const fileEntries = (input.source_reading ?? []).filter(entry => entry.reading === USER_FILE_READING);
  const rejectedFileSources = new Set<string>();
  // The displayed blocks (paragraphs, list items, headings), where a declared quote is looked up.
  const shownBlocks = input.answer_draft === undefined ? [] : displayedProse(input.answer_draft);
  const shownProse = shownBlocks.map(visibleText).join("\n");
  const fileQuoteShown = fileEntries.length > 0 ? quoteLocator(shownBlocks) : undefined;
  for (const entry of fileEntries) {
    const id = normalizeIdentifier(entry.source);
    if (input.key_sources.filter(source => normalizeIdentifier(source.id) === id).length !== 1) {
      rejectedFileSources.add(id);
      addBlockingStep("read_depth", "declaration", rule`A user_file reading must name exactly one key source by its public DOI; give the public DOI of the work the person supplied, or leave this reading out of the check.`);
    }
  }
  // The latest signed registration for this account and target is the only authority for this advice.
  const suppliedRegistration = options.plainAnswer === undefined ? undefined : verified
    .filter(({ kind, claims }) => kind === "plain_answer" && claims.acct === options.plainAnswer!.account &&
      claims.target === targetDigest)
    .sort((left, right) => receiptOrder(left) - receiptOrder(right) || left.index - right.index).at(-1);
  for (const [index, source] of input.key_sources.entries()) {
    const { id, pubmedDoi, ids, linkIds, linkPages } = keyLinks[index]!;
    const threadRead = threadReadHere(source.id);
    const linked = (link: string): boolean => keyStudyLinked(link, linkIds, linkPages) ||
      (threadRead && comparableUrl(link) === comparableUrl(source.id));
    const sourceReceipts = paperReceipts(keyLinks[index]!);
    const depth = restrictVisuals(id,keySourceName(source));
    // An old signed audit proves provenance, not current visual-audit depth.
    const historicalOnly = depth.missing && receiptsFor(id).some(r => historical.has(r));
    const needsCurrentAudit = historicalOnly && !sourceReceipts.some(r => r.kind === "review_audit") &&
        (source.status === "validated" || source.read_depth === "full_text_audited");
    if (needsCurrentAudit) {
      pendingVisualReadings.add(index);
      addBlockingStep("read_depth", "research", rule`The study audit for ${source.id} covers text and numbers only. Revalidate with later_inputs.visual_audit on the exhausted document, obtaining material panels or recording failed acquisition. Pass its new receipt. For text-only research use the actual reading receipt, lead_only and full_text_read. Say how it was read beside its link in the answer’s language, and copy those exact words into later_inputs.source_reading for the resulting reading.`);
    }
    if (paperReceipts(keyLinks[index]!, true).length === 0 && !checkedInAtlas(source.id) && !threadRead) {
      // A source no AskRigor tool can look up would otherwise hold the check until its round limit (case r329, 28 Oct).
      const digest = sourceFirstIdDigest(source.id);
      const named = digest !== undefined && suppliedRegistration?.claims.source_before === "supplied" &&
        suppliedRegistration.claims.source_first_id === digest;
      addBlockingStep("source_provenance", "research", joinRules(joinRules(rule`Key source ${source.id} has no receipt showing it was found or looked up in this research: pass its search-result, record, full-text, audit, lead, route-failure or forum-thread research_receipt `,
        "(resolve_doi looks up a DOI, fetch_pubmed_record a PMID, read_forum_thread reads a forum thread). "), named
        ? "If no AskRigor route exists for this source the person asked you to read, say AskRigor could not verify it here. Ask for an accessible copy or pasted text if needed; read it through your own tools if possible and tell the person what was actually read, separately from checked sources. Identify it exactly; do not substitute another source or invent a receipt. If no AskRigor route exists, leave it out of key_sources."
        : "A source no AskRigor tool can look up, such as a page without a DOI that only your own search found, is not a key source: leave it out of key_sources, and say in the answer that AskRigor did not look it up."));
    }
    const audited = sourceReceipts.some(({ kind }) => kind === "study_audit" || kind === "review_audit");
    // Every audit was of a copy the AI found, which AskRigor didn't fetch itself, as the Atlas reads a card's sources.
    const searchCopy = audited && sourceReceipts.every(({ kind, claims }) => (kind !== "study_audit" &&
      kind !== "review_audit") || claims.retrieval_provider === "client_search_index");
    const fullReads = sourceReceipts.filter(({ kind }) => kind === "full_text_read");
    // A forum thread AskRigor's reader read is read as its receipt signs: to its end, the plain full reading, and
    // otherwise part of it; a thread is never method-audited nor read as an abstract (the third check of 5 Nov 2026).
    const threadReading: AnswerReading | undefined = !threadRead ? undefined
      : threadReadToEnd.has(readThreadOf(source.id) ?? forumThreadDigest(source.id)) ? "full_text_read"
        : "partial_text";
    const read = audited || fullReads.length > 0 || threadReading === "full_text_read";
    const declaredFiles = fileEntries.filter(entry => normalizeIdentifier(entry.source) === id);
    let userFile: UserFileReading | undefined;
    if (declaredFiles.length > 0 && !rejectedFileSources.has(id)) {
      const exact = verified.filter(({ claims }) => typeof claims.doi === "string" && normalizeIdentifier(claims.doi) === id);
      const titles = [...new Set(exact.filter(({ kind }) => kind === "doi_resolution")
        .flatMap(({ claims }) => typeof claims.published_title === "string" && claims.published_title.trim() !== "" ? [claims.published_title] : []))];
      // A matched public acquisition receipt must actually be from a public route, not the caller's purported search copy.
      const attempted = exact.some(({ kind, claims }) =>
        (kind === "full_text_read" || kind === "study_audit" || kind === "review_audit" ||
         kind === "full_text_lead" || kind === "full_text_route_failure") && claims.retrieval_provider !== "client_search_index");
      const declaredDepth = userFileDepthSchema.safeParse(source.read_depth);
      const quote = declaredFiles[0]!.quote;
      if (declaredFiles.length !== 1 || parsed.readingConflicts?.normalized.has(id) ||
          !fileQuoteShown?.(quote).length) {
        addBlockingStep("read_depth", "answer_draft", rule`Give one user_file reading for ${source.id} with the words from the draft saying how much you read in this chat from the person's file; copy those words into its quote.`);
      } else if (!isDoi(id) || titles.length !== 1) {
        addBlockingStep("read_depth", "research", rule`If the person gave you this work in this chat, resolve its public DOI with later_inputs.user_file: true and pass the resulting registered-title receipt. If it has no confirmed public DOI, keep the reading in the chat, outside this check.`);
      } else if (!attempted) {
        addBlockingStep("read_depth", "research", rule`If the person gave you ${source.id} in this chat, try acquire_open_full_text for that DOI once and pass its matching public-route reading, lead or failure receipt. A file reading is not a substitute for that attempt.`);
      } else if (!declaredDepth.success || (source.status !== "lead_only" && !audited) || source.other_route === "read") {
        addBlockingStep("read_depth", "declaration", rule`For a user_file reading of ${source.id}, give lead_only and the actual depth read (full_text_read, partial_text or abstract_only), not an audited reading or another-tool declaration.`);
      } else {
        userFile = { source: source.id, name: keySourceName(source).text, depth: declaredDepth.data,
          registered_title: titles[0]!, shown: false };
        userFileReadings.set(index, userFile);
        if (!read) fileOnlySources.add(linkedPapers.identity(id));
        requireLimit(rule`${userFileReadingWords(userFile)}`);
      }
    }
    // The review of 5 Nov 2026: every full reading was of a copy the AI found, which reads so, as an audit's does.
    const readSearchCopy = fullReads.length > 0 &&
      fullReads.every(({ claims }) => claims.retrieval_provider === "client_search_index");
    // Acquisition is now advisory, so a record alone must not erase the declared reading boundary.
    if (!userFile && !read && sourceReceipts.length > 0 && !sourceReceipts.some(({ kind }) =>
      kind === "full_text_lead" || kind === "full_text_route_failure")) {
      if (source.read_depth === "abstract_only" || source.read_depth === "conference_abstract") {
        requireLimit(rule`Only the abstract of ${keySourceName(source)} was read for this answer; its methods were not audited.`);
      } else if (source.read_depth === "partial_text") {
        requireLimit(rule`Only part of the text of ${keySourceName(source)} was read for this answer; its methods were not audited.`);
      }
    }
    if (source.read_depth === "atlas_checked" && !checkedInAtlas(source.id)) {
      addBlockingStep("read_depth", "declaration", rule`Key source ${source.id} has no checked Atlas finding used in atlas_reuse whose lookup receipt names it; pass that lookup and declaration, or give the depth read here.`);
    }
    const fundingNeedsFullRead = needsFullFundingRead(source.funding) &&
      source.read_depth !== "full_text_read" && source.read_depth !== "full_text_audited";
    if (!threadRead && (source.funding === undefined || fundingNeedsFullRead)) {
      // A connector without later_inputs cannot supply the missing declaration; use the existing version-aware refresh note.
      if (source.funding === undefined && !suppliedLaterKeySources) missingDeclaration = true;
      const guidance = joinRules(rule`Give key_sources.funding for ${source.id}: ${FUNDING_STATUSES.join(", ")}.`,
        rule` Send the complete list in later_inputs.key_sources, with id and status (${KEY_SOURCE_STATUSES.join(", ")}) for each source. Match receipts.`);
      addBlockingStep("funding", "declaration", fundingNeedsFullRead
        ? joinRules(guidance, rule` ${source.funding} requires read_depth full_text_read or full_text_audited.`) : guidance);
    }
    if (userFile && !read && (source.funding !== "not_checked" || source.funding_quote !== undefined)) {
      addBlockingStep("funding", "declaration", rule`For ${source.id}, funding from the person's file is the AI's own account: give funding not_checked and omit funding_quote. Report funding in the answer in your own words if it matters.`);
    }
    if (source.read_depth === undefined) {
      requireDeclaration(rule`Give key_sources.read_depth for ${source.id}: ${READ_DEPTH_VALUES.join(", ")}.`);
    } else if (source.read_depth === "full_text_read" && !read && threadRead &&
               threadOfPages.has(readThreadOf(source.id) ?? forumThreadDigest(source.id))) {
      // A page that marks a page before or after it is part read, whatever was read: say what was seen, so a run doesn't
      // guess (the review of #421; such marks may be a pager's or a link to an adjacent topic, so the step names neither).
      addBlockingStep("read_depth", "declaration", joinRules(rule`Key source ${source.id}'s page marks a page before or `,
        "after it, so AskRigor counts it as part read: give read_depth partial_text."));
    } else if (!userFile && !needsCurrentAudit && ((source.read_depth === "full_text_audited" && !audited) ||
               (source.read_depth === "full_text_read" && !read))) {
      let step = joinRules(joinRules(rule`Key source ${source.id} cannot support read_depth ${source.read_depth} with these receipts; `, rule`give read_depth ${read ? rule`full_text_read` : rule`partial_text or another lower value reflecting what was read`}, `), rule`or pass its matching research_receipt.`);
      const fileHint = source.read_depth === "full_text_read" && !read && isDoi(id)
        ? " If the person gave you this paper as a file in this chat, call resolve_doi for its DOI with later_inputs.user_file: true and follow its result." : "";
      if (fileHint !== "") step = joinRules(step, fileHint);
      if (source.read_depth === "full_text_read" && source.status === "lead_only" &&
          source.other_route === "read" && !threadRead && (isDoi(id) || isPmid(id) || isPmcid(id))) {
        outsideDepthChecks.set(index, joinRules(
          rule`Key source ${source.id} cannot support read_depth full_text_read with these receipts. `,
          rule`If it was read in full through another tool, keep that declaration and pass its lead research_receipt from acquire_open_full_text, or two full-text route-failure receipts at least a minute apart, from attempts that include the PubMed open copy when PubMed lists one; if AskRigor's attempt finds an open copy, the receipt from reading it there supports full_text_read.`, fileHint));
      } else {
        addBlockingStep("read_depth", "declaration", !read && !threadRead && needsFullFundingRead(source.funding)
          ? joinRules(step, " If you choose a lower depth for this source, set its funding to not_checked; keep both only by supplying the matching receipt.")
          : step);
      }
    }
    const receiptsShow = receiptReadings(sourceReceipts, checkedInAtlas(source.id));
    readings[index] = threadReading ?? verifiedAnswerReading(userFile ? deepestRead(receiptsShow) : source.read_depth,
      { audited, searchCopy, read, readSearchCopy, atlasChecked: checkedInAtlas(source.id) });
    if (threadReading !== undefined) {
      receiptsShow.add(threadReading);
      if (explorer !== undefined) threadReadings.set(source.id, threadReading);
    }
    shownReadings[index] = receiptsShow;
    if (input.answer_draft !== undefined) {
      if (studyLinks.some(linked) || identifierShown(shownProse, id)) citedSources.add(index);
      const identified = isPmid(id) || isDoi(id) || isPmcid(id);
      const marker = source.answer_marker === undefined ? "" : caveatText(source.answer_marker);
      const markerLinks = marker === "" ? [] : studyLines
        .filter((line) => caveatText(visibleText(line)).includes(marker)).map(linksFor);
      // The label's line links a page no receipt ties to this study, and no line has both: one step names that link,
      // instead of saying there is none (#336's fourth turn kept its publisher links through four such steps). A link
      // naming a DOI, or tied to another key study, is another paper's.
      const untied = identified && !markerLinks.some((links) => links.some(linked))
        ? markerLinks.flat().find((link) => !linkNamesDoi(link) && !keyLinks.some((other, otherIndex) =>
            otherIndex !== index && keyStudyLinked(link, other.linkIds, other.linkPages)))
            ?.replace(/[.,;:!?)\]]+$/u, "")
        : undefined;
      const pages = keyStudyPages(id, linkIds, linkPages);
      if (source.answer_marker === undefined) {
        requireDeclaration(rule`Give key_sources.answer_marker for ${source.id}: the visible label, 3 to 80 characters, on the same line as its link in answer_draft.`);
      } else if (untied !== undefined) {
        addBlockingStep("source_provenance", "answer_draft", joinRules(joinRules(rule`Key study ${source.id} is linked by ${untied}, which no receipt passed here ties to it: `, rule`link ${listOf(pages, "or")} instead`), (isDoi(id) ? joinRules(rule`, or pass the research_receipt that ties that page: resolve_doi with ${id} ties the page the DOI is `, "registered to, and fetch_pubmed_record ties the study's PubMed page.") : ".")));
      } else if (!markerLinks.some((links) => links.some(linked))) {
        addStep("answer_draft", rule`Key source ${source.id} has no answer_marker on the same line as its link in answer_draft; put its answer_marker there.`);
      }
      if (untied === undefined && !studyLinks.some(linked)) {
        addBlockingStep("source_provenance", "answer_draft", pages.length === 0
          ? rule`Key study ${source.id} has no link in the answer; link it to the page AskRigor's tools returned.`
          : rule`Key study ${source.id} has no link in the answer; link it to the page AskRigor's tools returned, such as ${listOf(pages, "or")}.`);
      }
    }
    if (source.read_depth === "atlas_checked" && checkedInAtlas(source.id)) {
      // Accepted provenance is citable as held; it does not enter validatedIds/readIds or earn a fresh-audit basis.
      validatedSources.push(source.id);
      continue;
    }
    if (audited) {
      validatedSources.push(source.id);
      continue;
    }
    // A thread AskRigor's reader read is a community source, cited by its link: no full text, audit or lead applies.
    if (threadRead) continue;
    if (needsCurrentAudit) continue; // The single step above already gives the two ways to proceed.
    if (userFile) {
      leadSources.push(source.id);
      // No second transient attempt is needed to report the private file; retain public evidence separately.
      if (read) unreadStudies.set(id, FULL_READ_UNAUDITED);
      continue;
    }
    if (source.status === "lead_only" && source.read_depth === "full_text_read" && fullReads.length > 0 &&
        depth.missing && receiptsFor(id).some(r => historical.has(r))) {
      leadSources.push(source.id);
      unreadStudies.set(id,FULL_READ_UNAUDITED);
      requireLimit(rule`Only the full text of ${keySourceName(source)} was read. Its figures have no verified visual evidence.`);
      continue;
    }
    const leadSearchReminder = linkIds.some(isDoi) ? LEAD_SEARCH_REMINDER : LEAD_ID_SEARCH_REMINDER;
    if (ids.some((candidate) => leadIds.has(candidate))) {
      if (needsPubmedCopyAttempt(source.id, id, pubmedDoi, leadAttempts, read)) continue;
      leadSources.push(source.id);
      const limits: Record<string, CheckRule> = {
        NO_COPY_FOUND_AFTER_EXPANDED_SEARCH: rule`AskRigor's routes found no open copy they could read in full`,
        PAYWALL_OR_LOGIN_REQUIRED: rule`a copy AskRigor tried needs a login or a subscription`,
        CANDIDATE_FOUND_FETCH_BLOCKED: rule`a possible public copy was found, but AskRigor could not fetch it to check it`,
        ABSTRACT_ONLY: rule`only its abstract was readable`,
        PARTIAL_TEXT_READABLE: rule`only part of its text was readable`,
        IDENTITY_MISMATCH: rule`no copy found could be verified as the same paper`
      };
      if (source.other_route === "read") {
        readThroughOtherTool(source.id, id);
        readings[index] = "other_tool";
        continue;
      }
      // A matching completed reading supersedes the earlier acquisition boundary, not the missing audit.
      // Keep the lead classification and the existing other-route and PubMed-copy checks.
      if (fullReads.length > 0) {
        addStep("declaration", rule`Cite ${keySourceName(source)} as a lead: its full text was read, but its methods were not audited by AskRigor.`);
        unreadStudies.set(id, FULL_READ_UNAUDITED);
        continue;
      }
      const state = ids.map((candidate) => leadStates.get(candidate)).find((state) => state !== undefined);
      const limit = state === undefined ? rule`AskRigor did not obtain its full text` : limits[state] ?? rule`AskRigor did not obtain its full text`;
      const note = rule`Cite ${keySourceName(source)} as a lead: ${limit}, so its methods were not audited.`;
      advise("report_as_unaudited_lead", "declaration", joinRules(note, " ", leadSearchReminder));
      unreadStudies.set(id, state);
      continue;
    }
    const failedForSource = [...routeFailures].flatMap(([doi, failures]) =>
      ids.includes(doi) ? failures : failures.filter(({ pmcid }) => pmcid !== "" && ids.includes(normalizeIdentifier(pmcid))));
    if (source.status === "lead_only" && failedForSource.length > 0) {
      // A matching completed reading supersedes failed acquisitions, even before the retry interval.
      // Keep the existing PubMed-copy and other-route checks.
      const completedReading = fullReads.length > 0 && source.other_route !== "read";
      const times = failedForSource.map(({ issued }) => issued);
      if (!completedReading && Math.max(...times) - Math.min(...times) < 60_000) {
        advise(read ? undefined : "retry_full_text_after_minute", "research", joinRules(rule`A full-text service failed for ${source.id}: call acquire_open_full_text again at least a minute `, "after the first attempt; if it fails again, pass the research_receipt from each attempt and cite it as a lead."));
        continue;
      }
      const failedAttempts = new Map([...routeFailures].map(([doi, failures]) =>
        [doi, new Set(failures.map(({ pmcid }) => pmcid))]));
      if (needsPubmedCopyAttempt(source.id, id, pubmedDoi, failedAttempts, read)) continue;
      leadSources.push(source.id);
      if (source.other_route === "read") {
        readThroughOtherTool(source.id, id);
        readings[index] = "other_tool";
        continue;
      }
      if (completedReading) {
        addStep("declaration", rule`Cite ${keySourceName(source)} as a lead: its full text was read, but its methods were not audited by AskRigor.`);
        unreadStudies.set(id, FULL_READ_UNAUDITED);
        continue;
      }
      const note = joinRules(rule`Cite ${keySourceName(source)} as a lead: a full-text service kept failing when AskRigor tried to fetch it, `,
        "so its methods were not audited.");
      advise(read ? undefined : "report_as_unaudited_lead", "declaration", read ? note : joinRules(note, " ", LEAD_SEARCH_REMINDER));
      unreadStudies.set(id, "ROUTE_FAILED");
      continue;
    }
    if (!isDoi(id) && !isPmid(id) && !isPmcid(id)) {
      addStep("declaration", 
        rule`Identify ${source.id} by DOI, PMID or PMCID, or leave it out of key_sources and label it unverified in the answer.`
      );
      continue;
    }
    if (isPmid(id) && pubmedDoi === undefined) {
      advise(read ? undefined : "fetch_pubmed_record", "research", joinRules(rule`Fetch PMID ${id} with fetch_pubmed_record and pass its research_receipt, then try `,
        "acquire_open_full_text: with its DOI when PubMed lists one, and otherwise with the PMID and any PMCID it lists."));
      continue;
    }
    const knownDoi = isDoi(id) ? id : pubmedDoi || papers.identifiers(id).find(isDoi);
    if (knownDoi === undefined) {
      // Since #394 acquire_open_full_text fetches a paper by PMCID or PMID, so one without a DOI is tried before it is
      // cited as a lead, and its lead receipt then gives the real reason it stayed unread. #394's run was still told the
      // tool requires a DOI (n389-forum-depth), and a limit blamed a missing DOI for a paper never tried
      // (o355-scoped-list). Only identifiers the receipts give are asked for.
      const pmcid = isPmcid(id) ? id : pmcidFor(id);
      const by = [...isPmid(id) ? [`pmid ${id}`] : [], ...pmcid === undefined ? [] : [`pmcid ${pmcid}`]].join(" and ");
      advise(read ? undefined : "acquire_open_full_text", "research", source.status === "validated" ? joinRules(joinRules(rule`For ${source.id}: acquire_open_full_text with ${by}, continue_open_full_text until exhausted, `, "then validate_study_method_audit (or validate_review_method_audit) and pass its research_receipt. If no open full text exists, "), rule`the acquisition receipt lets you list it as lead_only. ${LEAD_RECEIPT_ID_SEARCH_RULE}`) : joinRules(rule`Try acquire_open_full_text for ${source.id} with ${by} `, rule`before treating it as lead_only; pass the research_receipt it returns. ${LEAD_RECEIPT_ID_SEARCH_RULE}`));
      continue;
    }
    const target = isDoi(id) ? source.id : knownDoi;
    advise(read ? undefined : "acquire_open_full_text", "research", source.status === "validated" ? joinRules(joinRules(rule`For ${source.id}: acquire_open_full_text${target === source.id ? rule`` : rule` (DOI ${target})`}, continue_open_full_text until exhausted, `, "then validate_study_method_audit (or validate_review_method_audit) and pass its research_receipt. If no open full text exists, "), rule`the acquisition receipt lets you list it as lead_only. ${LEAD_RECEIPT_SEARCH_RULE}`) : joinRules(rule`Try acquire_open_full_text for ${source.id}${target === source.id ? rule`` : rule` (DOI ${target})`} `, rule`before treating it as lead_only; pass the research_receipt it returns. ${LEAD_RECEIPT_SEARCH_RULE}`));
  }
  for (const [index, step] of outsideDepthChecks) {
    if (readings[index] !== "other_tool") addBlockingStep("read_depth", "declaration", step);
  }
  for (const caveat of unreadStudiesCaveats(unreadStudies)) requireLimit(caveat, caveat);
  // How each cited key source was read, said beside it (the owner, 5 November 2026: "make sure askrigor is enforcing
  // that the AI tells people what it actually read"; HRP StudyReadDepthDisclosure; source-reading.ts). Under the
  // read_depth rule, which already holds each declared reading to its receipts: a key source the draft cites has a
  // source_reading entry whose quote the draft shows, compared as the other declared quotes are, and no entry whose
  // quote the draft shows gives a reading claiming more than the check verifies, or, with no reading verified (no
  // read_depth), more than the receipts show (the review of 5 Nov 2026 and its recheck), exactly, by the fixed readings.
  // An entry whose quote the draft doesn't show is left aside, so an older one does no harm, but an honest entry beside
  // one that claims more doesn't let it pass. Which study an entry's words are about, and whether they say its reading,
  // stay the model's declaration, in any language: AskRigor checks each declared reading exactly against the receipts of
  // the source it names, never the draft's layout (the fourth check of 5 Nov 2026). A key source the draft doesn't cite needs nothing, and every other finding about the entries, a reading
  // claiming less among them, is a note. Each key source's reading goes back in the result, for the answer to say
  // before a check blocks, and for the panel to list under a passing one, apart when AskRigor's receipts don't show it.
  const sourceReadings: SourceReadingCheck[] = [];
  const nonKeyReadingSources: string[] = [];
  {
    const keyIds = input.key_sources.map(({ id }) => normalizeIdentifier(id));
    const entries = new Map<string, Array<SourceReadingQuote & { reading: AnswerReading }>>();
    for (const given of input.source_reading ?? []) {
      // The AI's own account of a source AskRigor has no record of is 1c's (own-account-readings.ts, below).
      if (isOwnReading(given.reading) || given.reading === USER_FILE_READING) continue;
      const entry = given as SourceReadingQuote & { reading: AnswerReading };
      const key = normalizeIdentifier(entry.source);
      if (!keyIds.includes(key)) {
        // Only the separate own-account check can tell whether this exact non-key source needs an own_* entry.
        nonKeyReadingSources.push(entry.source);
      } else {
        entries.set(key, [...(entries.get(key) ?? []), entry]);
      }
    }
    const showing = quoteLocator(shownBlocks);
    const checkedKeys = new Set<string>();
    for (const [index, source] of input.key_sources.entries()) {
      const key = keyIds[index]!;
      if (checkedKeys.has(key)) continue;
      checkedKeys.add(key);
      const reading = readings[index];
      const shownSet = shownReadings[index] ?? new Set<ShownReading>();
      // Owner answer 493 point 2: a reading through another tool says how much that tool read, as read_depth declares.
      const toolRead = reading === "other_tool" && otherToolRead(source.read_depth, outsideDepthChecks.has(index))
        ? source.read_depth : undefined;
      const shown = reading !== undefined && readingShown(reading, shownSet);
      if (reading !== undefined) {
        // A reading is shown when the source's receipts show it, a thread's read among them, and otherwise the panel
        // lists it apart, with what they do show.
        const receipts = shown ? undefined : deepestShown(shownSet);
        sourceReadings.push({ source: source.id, name: keySourceName(source).text, reading, shown,
          ...(receipts === undefined ? {} : { receipts }), ...(toolRead === undefined ? {} : { tool_read: toolRead }) });
      }
      if (!citedSources.has(index) || pendingVisualReadings.has(index)) continue;
      const how = reading === undefined ? rule`` : rule` (${sourceReadingRule(reading, toolRead, shown)})`;
      const given = entries.get(key) ?? [];
      // What each entry's reading is held to: the reading the check verifies, or with none, what the receipts show.
      const deepest = deepestShown(shownSet);
      const bar = reading ?? (deepest === undefined ? undefined : declarableReading(deepest));
      const otherRoute = source.other_route === "read";
      // Each entry whose quote the draft shows counts for the source it declares, and is held to that source's reading:
      // which words are about which study is the AI's declaration, as for every declared quote (the fourth check of 5
      // Nov 2026: tying an entry to the block citing its source misread headings, reference lists, nested bullets and
      // separate source lines). An entry whose quote shows only inside another of this source's shown quotes, as
      // "full text read" sits inside "full text read from a copy the AI found", says nothing of its own and is set
      // aside, and so is one whose quote the draft doesn't show, with a note.
      const placed = given.map((entry) => ({ entry, at: showing(entry.quote) })).filter(({ at }) => at.length > 0);
      const shownEntries = placed.filter(({ entry, at }) => quoteShownBeyond(shownBlocks, entry.quote,
        placed.filter((other) => other.entry !== entry).map((other) => other.entry.quote), at)).map(({ entry }) => ({
        entry,
        verdict: bar === undefined ? "same" as const : judgeSourceReading(entry.reading, bar, shownSet, { otherRoute })
      }));
      explorer?.declarations.set(source.id, shownEntries.map(({ entry }) => entry.reading));
      if (placed.length > 0) {
        for (const entry of given.filter((one) => !placed.some(({ entry: shown }) => shown === one))) {
          addStep("declaration", rule`source_reading's entry claiming ${entry.reading} for ${source.id} quotes words the answer doesn't show, so it is set aside: copy them exactly from answer_draft, or leave the entry out.`);
        }
      }
      const claimsMore = shownEntries.find(({ verdict }) => verdict === "more");
      if (given.length === 0 && userFileReadings.has(index)) continue;
      if (given.length === 0) {
        const fields = parsed.readingConflicts?.normalized.get(key);
        if (fields !== undefined) {
          addBlockingStep("read_depth", "answer_draft", joinRules(
            rule`source_reading for ${source.id}: ${[...fields].sort().join("; ")} disagree. `,
            "All its entries were set aside. Check which reading and quote are accurate, then give one account in ",
            "later_inputs.source_reading with source, reading and quote, using words copied from answer_draft; ",
            "correct the draft if necessary."));
        } else addBlockingStep("read_depth", "answer_draft", reading === undefined
          ? joinRules(rule`Key source ${source.id} is cited in the answer without saying how it was read: give it a `,
            rule`read_depth its receipts support, say beside it how it was read, in the answer's language, and give `,
            rule`later_inputs.source_reading an entry for it, with source ${source.id}, that reading, and quote those `,
            "words copied from answer_draft.")
          : joinRules(rule`Key source ${source.id} is cited in the answer without saying how it was read${how}: say `,
            rule`so beside it, in the answer's language, and give later_inputs.source_reading an entry for it, with `,
            rule`source ${source.id}, reading ${reading}, and quote those words copied from answer_draft.`));
      } else if (shownEntries.length === 0) {
        addBlockingStep("read_depth", "answer_draft", joinRules(
          rule`source_reading's quote for ${source.id} is not in the answer: say beside it how it was read${how}, `,
          "in the answer's language, and copy those words exactly from answer_draft into the entry's quote."));
      } else if (claimsMore !== undefined && bar !== undefined) {
        const given = claimsMore.entry.reading;
        // The recheck of 5 Nov 2026: a lower reading the AI's own search gave it (an abstract it read, say) is one a
        // read_depth declares with no receipt behind it, so the step offers that too, rather than only the words for
        // what AskRigor's receipts show.
        const declarable = DECLARABLE_WITHOUT_RECEIPT.has(given) && source.read_depth !== given;
        addBlockingStep("read_depth", "answer_draft", joinRules(
          rule`source_reading gives ${source.id} the reading ${given} (${answerReadingRule(given)}), more than `,
          reading === undefined
            // Greptile's review of 12 Nov 2026: a lead that found an abstract or part of a text readable gave the AI
            // none of it, so the receipts show no such reading, and the step says what the bar then is: the most an
            // entry may say (declarableReading), not a reading they show. It names what they do show read beside the
            // lead, a PubMed record's abstract say, and never denies it (Greptile's review of #441, 13 Nov 2026: "no
            // reading of it" stood there beside an abstract read, so the AI could have fetched it again).
            ? readingShown(bar, shownSet)
              ? rule`this call's receipts show: they show ${bar} (${answerReadingRule(bar)}). `
              : joinRules(leadBarRead(deepestRead(shownSet)),
                rule`found no more of it readable than ${bar} (${answerReadingRule(bar)}), the most an entry may say. `)
            : rule`this call's receipts show: this check verifies ${bar} (${sourceReadingRule(bar, toolRead, readingShown(bar, shownSet))}). `,
          rule`Remove the source_reading entry claiming ${given} for ${source.id}, or change its reading to ${bar}, with `,
          "the answer's words saying so, in its language, copied into its quote",
          declarable
            ? rule`; or, if it was read so, give key_sources.read_depth ${given} for it, which needs no receipt.`
            // Another tool's reading is the AI's own account only for a source key_sources declares read so.
            : given === "other_tool" && !otherRoute
              ? "; or, if it was read through another tool, give it other_route read in key_sources."
              : "."));
      } else if (bar !== undefined) {
        // A reading claiming less than the check verifies is a note: the answer may say more.
        const less = shownEntries.find(({ verdict }) => verdict === "less")?.entry.reading;
        if (less !== undefined) {
          addStep("declaration", joinRules(rule`source_reading gives ${source.id} the reading ${less} `,
            rule`(${answerReadingRule(less)}), less than this check verifies: `,
            rule`${bar} (${sourceReadingRule(bar, toolRead, readingShown(bar, shownSet))}). `,
            "The answer may say so beside it."));
        }
      }
    }
  }
  let auditLimitReasons: FinalizeResearchOutput["audit_limit_reasons"];
  // W49 (bug reports 103, 119 and 134; audit-limits.ts): what each key source's latest study audit here marked, the
  // areas limitation_identified or unclear and a program the paper does not describe. Each key source with any gets a
  // limit. A cited source gets a note for each group of areas with neither a shown quote nor an AI reason.
  // Only the panel result receives the reasons. The meaning judge still gets the audit's marked areas.
  // The quote must occur in the text the reader sees, including link labels. As quoteLocator compares a quote by its
  // text, a link in the quote counts by its label, so a sentence copied exactly with its link is found, and a link's
  // edges are word boundaries too ("drink[1](…)" ends the word "drink"; the review of #421). Words only in a link's
  // address are not shown, in the quote or in the answer, and are refused (the review of #672, 12 Dec 2026).
  // Notes and limits only: nothing here holds the answer back or counts a round. The marks are those of the paper's
  // latest-issued audit, across the identifiers receipts tie together (auditKey, above), as the figures check's are.
  {
    const blocks = shownBlocks.map((block) =>
      [caveatText(visibleText(block)), caveatText(visibleTextWithLinkEdges(block))] as const);
    const shown = (quote: string) => {
      const words = quoteForm(quote.replace(MARKDOWN_LINK_TEXT, "$1"));
      return /[\p{L}\p{N}]/u.test(words) &&
        blocks.some((forms) => forms.some((block) => wholeOccurrence(block, words)));
    };
    const review = reviewAuditLimits(input.key_sources.map((source, index) => ({
      id: source.id, key: normalizeIdentifier(source.id), name: keySourceName(source),
      marks: studyAuditLimits.get(source.id), cited: citedSources.has(index)
    })), input.audit_limits ?? [], shown, normalizeIdentifier);
    if (review.reasons.length > 0) auditLimitReasons = review.reasons;
    for (const limit of review.limits) requireLimit(limit);
    for (const { kind, note } of review.notes) addStep(kind, note);
  }
  // The studies the draft links that aren't key sources (the owner, 6 November 2026: a ChatGPT answer's "Tanzania
  // cohort" link, a study a claim rests on, gave no reading at all). Only a link that names one paper exactly names a
  // study here (exactLinkPaper; the review of #422, third round): a page receipts of one paper sign, a doi.org link, or
  // a PubMed, PubMed Central or Europe PMC page in those sites' own address forms. Each paper is given once, with the
  // deepest reading its verified receipts show, in the words an answer gives it, or "not looked up by AskRigor" when no
  // receipt names it. A link that holds a DOI in any other address (a publisher's, a preprint server's) gets one note
  // instead, since a version, a view or a longer DOI can follow the DOI there; any other link gets nothing. Exact, in
  // any language: links and identifiers are forms, not meanings. Everything about them is a note: the seven blocking
  // checks don't name them. A link to a key source's own paper is that source's, checked above, and so is a link rule 1
  // gives a key source that names no paper exactly.
  const linkedReadings: LinkedReadingCheck[] = [];
  if (input.answer_draft !== undefined) {
    const pageOf = (link: string): string | undefined => linkedPapers.paperOfPage(link);
    // Each key source's paper as the linked studies tie it: its identifiers, and the paper its web address names.
    const visualPapers = new Set(keyLinks.map(({id})=>auditKey(id)));
    const keyPapers = new Set<string>();
    for (const { ids, linkIds } of keyLinks) {
      for (const id of [...ids, ...linkIds]) {
        const paper = /^https?:\/\//iu.test(id) ? exactLinkPaper(id, pageOf) : id;
        if (paper !== undefined) for (const tied of linkedPapers.identifiers(paper)) keyPapers.add(tied);
      }
    }
    const keyLinked = (url: string): boolean => input.key_sources.some((source, index) =>
      keyStudyLinked(url, keyLinks[index]!.linkIds, keyLinks[index]!.linkPages) ||
      (threadReadHere(source.id) && comparableUrl(url) === comparableUrl(source.id)));
    const listed = new Set<string>();
    const unlooked: string[] = [];
    // Links that hold a DOI but name no paper exactly, by their comparable form.
    const inexact = new Map<string, string>();
    const noteInexact = (label: string, url: string) => {
      if (inexact.size < LINKED_READINGS_SHOWN && !inexact.has(comparableUrl(url))) {
        inexact.set(comparableUrl(url), linkedStudyName(label, url));
      }
    };
    for (const { label, url, clear, bare } of studyLines.flatMap(labeledLinks)) {
      const paper = clear ? exactLinkPaper(url, pageOf) : undefined;
      if (paper === undefined) {
        if (linkHoldsDoi(url) && !keyLinked(url)) noteInexact(label, url);
        continue;
      }
      if (!visualPapers.has(auditKey(paper))) {
        restrictVisuals(paper,linkedStudyName(label,paper));
        visualPapers.add(auditKey(paper));
      }
      if (keyPapers.has(paper) || linkedReadings.length >= LINKED_READINGS_SHOWN) continue;
      const linkIds = linkedPapers.identifiers(paper);
      const linkPages = linkedPapers.pages(linkIds);
      const names = [...linkIds, ...linkPages.keys()];
      if (names.some((name) => listed.has(name))) continue;
      // Greptile's review of 12 Nov 2026: a linked study a lead alone found partly readable is found, not read
      // (linkedReading), where it used to get "abstract only" or "part of the text read".
      const shown = receiptReadings(paperReceipts({ linkIds, linkPages }), checkedInAtlas(paper));
      const deepest = deepestShown(shown);
      // A bare doi.org address whose DOI no receipt names may hold the text after it (a table's "|", an italic "_", a
      // possessive's "'s": the review of #422, fourth round), so it is never "not looked up": it gets the note instead.
      // A Markdown link's or an autolink's end is exact, and so is a PubMed, PubMed Central or Europe PMC address's,
      // whose identifier takes no other character.
      if (deepest === undefined && bare && isDoi(paper)) {
        if (!keyLinked(url)) noteInexact(label, url);
        continue;
      }
      for (const name of names) listed.add(name);
      const name = linkedStudyName(label, paper);
      linkedReadings.push({ source: paper, name, reading: linkedReading(shown) });
      if (deepest === undefined) unlooked.push(name);
    }
    // The first thing to do is to look a study up (the review of #422, fourth round): a PubMed page of a study read by
    // its DOI, with nothing yet tying the two, is "not looked up" only until its record is fetched.
    if (unlooked.length > 0) {
      addStep("answer_draft", joinRules(rule`The answer links ${unlooked.join("; ")}, for which AskRigor has no receipt. `,
        "Look each up (fetch_pubmed_record for a PMID, which ties it to its DOI; resolve_doi for a DOI) and pass its ",
        "research_receipt. Only if you don't, say beside it that AskRigor did not look it up."));
    }
    if (inexact.size > 0) {
      addStep("answer_draft", joinRules(rule`The answer links ${[...inexact.values()].join("; ")}: each holds a DOI, `,
        "but AskRigor can't match it to a study exactly, so link each study by its doi.org or PubMed address in a ",
        "Markdown link, for its reading to show."));
    }
  }
  // W55 point 5 (owner answer 493 1c, 10 Dec 2026): each link no verified receipt ties to a source, and each ChatGPT
  // source marker, needs the AI's own account of how it was read, beside it and in later_inputs.source_reading, or the
  // read-depth check holds the answer back (own-account-readings.ts). This block only reads each link's record from
  // this check's verified receipts: a key source's link; a paper a link names exactly, with receipts or a checked Atlas
  // finding; a forum thread read or found here; a YouTube video a receipt names; a ClinicalTrials.gov trial a search
  // listed or an individually fetched registration. Everything else is the module's.
  let ownReading: OwnReadingOutput | undefined;
  const unrecordedReadingSources = new Set<string>();
  if (input.answer_draft !== undefined) {
    const pageOf = (link: string): string | undefined => linkedPapers.paperOfPage(link);
    const videoReceipts = (video: string) => verified.filter(({ kind, claims }) => kind.startsWith("youtube_") &&
      [text(claims.video), ...list(claims.videos), ...list(claims.alt), ...list(claims.read)].includes(video));
    const threadReceipts = (digest: string) => verified.filter(({ kind, claims }) =>
      ((kind === "forum_thread_read" || kind === "forum_page_unread") && (claims.u === digest || claims.ur === digest)) ||
      (kind === "forum_search" && list(claims.u).includes(digest)));
    const recordOf = (link: string): LinkRecord => {
      const recorded = (receipts: readonly VerifiedReceipt[], atlasChecked = false, video?: string): LinkRecord => ({
        recorded: receipts.length > 0 || atlasChecked, read: atlasChecked || receiptsShowSourceContent(receipts, video)
      });
      const key = input.key_sources.findIndex((source, index) =>
        keyStudyLinked(link, keyLinks[index]!.linkIds, keyLinks[index]!.linkPages) ||
        (threadReadHere(source.id) && comparableUrl(link) === comparableUrl(source.id)));
      if (key >= 0) {
        const { linkIds, linkPages } = keyLinks[key]!;
        const source = input.key_sources[key]!;
        const receipts = threadReadHere(source.id) ? threadReceipts(forumThreadDigest(source.id))
          : paperReceipts({ linkIds, linkPages });
        return { ...recorded(receipts, checkedInAtlas(source.id)), recorded: true };
      }
      const paper = exactLinkPaper(link, pageOf);
      if (paper !== undefined) {
        const linkIds = linkedPapers.identifiers(paper);
        return recorded(paperReceipts({ linkIds, linkPages: linkedPapers.pages(linkIds) }), checkedInAtlas(paper));
      }
      const video = /^https?:\/\/(?:[a-z0-9-]+\.)*(?:youtube\.com|youtu\.be)\//iu.test(link)
        ? parseVideoReference(link) : undefined;
      if (video !== undefined) return recorded(videoReceipts(video), false, video);
      const trial = /^https?:\/\/(?:(?:www|classic)\.)?clinicaltrials\.gov\/(?:study|show|ct2\/show(?:\/record)?)\/(NCT[0-9]{8})(?=[/?#]|$)/iu.exec(link)?.[1];
      if (trial !== undefined) {
        const fetched = verified.some(({ kind, claims }) => kind === "clinical_trial_record" &&
          text(claims.nct).toUpperCase() === trial.toUpperCase());
        return { recorded: fetched || verified.some(({ kind, claims }) => kind === "literature_search" &&
          claims.src === "ctgov" && list(claims.ids).some((id) => id.toUpperCase() === trial.toUpperCase())),
          read: fetched };
      }
      return recorded(threadReceipts(forumThreadDigest(link)));
    };
    // Built only when an entry's quote is looked up, so a draft with no such entry costs nothing more.
    let showing: ((quote: string) => number[]) | undefined;
    const ownLines = sourceLinkProse(input.answer_draft);
    const check = checkOwnAccountReadings({
      draft: input.answer_draft, lines: ownLines, recordOf,
      shown: (quote) => (showing ??= quoteLocator(ownLines))(quote).length > 0,
      entries: input.source_reading ?? [],
      readingConflict: (source) => parsed.readingConflicts?.exact.get(source),
      atlasPublicOrigin: process.env.ASKRIGOR_ATLAS_PUBLIC_ORIGIN,
      keySource: (source) => input.key_sources.some(({ id }) => normalizeIdentifier(id) === normalizeIdentifier(source))
    });
    if (check.step !== undefined) addBlockingStep("read_depth", "answer_draft", check.step);
    for (const note of check.notes) addStep("declaration", note);
    ownReading = check.output;
    for (const { source } of check.unrecorded) unrecordedReadingSources.add(source);
  }
  for (const source of nonKeyReadingSources) {
    addStep("declaration", unrecordedReadingSources.has(source.trim())
      ? rule`source_reading names ${source}, an unrecorded link or source marker: use only an own_* reading for this source, with the exact link or marker and the answer's words about its reading.`
      : rule`source_reading names ${source}, which key_sources does not list: give each key source's id as key_sources gives it, or leave the entry out.`);
  }
  // A key study's headline figures, as its audit recomputed them (owner
  // questions 87 and 89, issues #329 and #331): a study whose own data
  // contradict its figures, a value impossible as printed, and two studies
  // sharing identical results each reach the answer as the server's caveat.
  // Which study is right, and why, stay the model's to say.
  const keyFigures = input.key_sources.flatMap((source) => {
    const figures = studyFigures.get(auditKey(source.id));
    return figures === undefined ? [] : [{ source, figures, marker: source.answer_marker ?? source.id }];
  });
  for (const { source, figures, marker } of keyFigures) {
    if (figures.status === "not_declared") {
      requireDeclaration(joinRules(joinRules(joinRules(joinRules(joinRules(rule`The study audit of ${source.id} lists no reported_figures: validate it again with `, "reported_figures, each headline result (not a dose or group size) as the paper prints it with its source "), "block, recomputed from the paper's own tables or with why that isn't possible, or with an empty list and "), "reported_figures_none_reason when it reports no numeric result; a figure worked out from printed numbers, "), "such as the analyzed group behind a rate, is listed with worked_out, its printed inputs and how; pass the "), "research_receipt it returns."));
      continue;
    }
    // The 27, 28 and 29 to 30 Oct regressions: the caveat said a study's results "stay unreliable until they are
    // reconciled", condemning a whole study for one printed figure its own data contradict. It now says only what
    // the audit found; which values the answer uses, and what the mismatch means for the rest, stay the model's.
    if (figures.status === "internally_inconsistent") {
      caveatOnce(rule`A key study prints figures its own data don't support: say which, give the values its data support, and judge its other results on their own.`,
        completedCaveat("A study whose printed figures don't all match its own data:", marker));
    }
    for (const value of figures.impossible) {
      caveatOnce(rule`A key study reports a value that is impossible as printed: say so, as the caveat does.`,
        `${completedCaveat("A value that is physically impossible as printed, so it is not used:", value)} ` +
          completedCaveat("Study:", marker));
    }
  }
  for (const [index, first] of keyFigures.entries()) {
    for (const second of keyFigures.slice(index + 1)) {
      const shared = new Set(first.figures.values.filter((value) => second.figures.values.includes(value)));
      if (shared.size >= 2) {
        // Two studies the answer labels alike are named by their identifiers instead.
        const [a, b] = first.marker === second.marker
          ? [first.source.id, second.source.id] : [first.marker, second.marker];
        caveatOnce(rule`Two key studies report identical results: count them once, as the caveat does.`,
          `${completedCaveat("Two studies that report identical results:", `${a}; ${b}`)} They are counted once, not ` +
            "as independent replication.");
      }
    }
  }
  if (input.key_sources.length === 0) {
    requireLimit(
      rule`No study was declared decision-critical; say that no study's methods were checked in full text.`,
      "No study's methods were checked in full text for this answer."
    );
  }

  // A video the person gave, and the one thing the question is about (AskRigor#359). The receipts show which videos
  // extract_youtube_video_claims read and which it did not; either kind is the exact trigger for named_target, a video
  // the person gave. Where the answer's account of an unread video comes from, what the question is about and how each
  // key study matches each of its fields are the model's declarations, checked exactly; the caveats state only what
  // the receipts show and the declared mismatches.
  const unwatched = new Map<string, { index: number; from: typeof UNWATCHED_CONTENT_SOURCES[number] }>();
  const listedVideos = new Map<string, number>();
  for (const [index, { video_id: video, content_from: from }] of (input.unwatched_videos ?? []).entries()) {
    const at = `unwatched_videos[${index}]`;
    const first = listedVideos.get(video);
    if (first === undefined) listedVideos.set(video, index);
    if (first !== undefined) {
      addStep("declaration", rule`${at} names the same video as unwatched_videos[${first}]: give each video one entry.`);
    } else if (videosRead.has(video)) {
      addStep("declaration", rule`${at} names video ${video}, which extract_youtube_video_claims read: leave it out.`);
    } else if (!videosUnread.has(video)) {
      addStep("declaration", joinRules(joinRules(rule`${at} names video ${video}, which no research_receipt passed here shows `, "extract_youtube_video_claims could not read: read it with extract_youtube_video_claims and pass the "), "research_receipt it returns, or leave the entry out."));
    } else unwatched.set(video, { index, from });
  }
  const target = input.named_target;
  // An unread video's caveat says where the answer's account of it comes from: its entry, else a named target
  // described from what the person said about that video, else its title and description.
  for (const video of [...videosUnread].filter((video) => !videosRead.has(video)).sort()) {
    const explicit = unwatched.get(video)?.from;
    // The AI may have read a separate text (e.g. the same-cut captions) rather than watched the video.
    // Do not attest that text, or falsely say that it used only the title and description.
    if (target?.video_id === video && target.described_from === "source_text") {
      const limit = `AskRigor did not watch ${videoLink(video, "this video")}; the AI describes the target from text it reports reading, not from an AskRigor video reading.`;
      caveatOnce(rule`${limit}`, limit);
      continue;
    }
    const from = explicit ??
      (target?.video_id === video && target.described_from === "person" ? "person" : "description_only");
    const account = from === "person" ? "from what the person said about it" : "only from its title and description";
    caveatOnce(unfinishedReadings.has(video) ? joinRules(joinRules(joinRules(rule`extract_youtube_video_claims was still reading video ${video} when it last returned, and no research_receipt `, "passed here shows the reading finished: finish it with its continuation_token and pass the research_receipt "), rule`it returns, or say that the video was not watched and that what the answer says about it comes ${account}, `), "as the caveat does.") : rule`Video ${video} was not watched, so what the answer says about it comes ${account}: say so, as the caveat does.`,
    unwatchedVideoCaveat(video, from));
  }
  const matchOf = (source: FinalizeResearchInput["key_sources"][number], field: NamedTargetField) =>
    source[targetMatchField(field)];
  if (target === undefined) {
    if (videosRead.size > 0 || videosUnread.size > 0) {
      requireDeclaration(joinRules(joinRules(joinRules(joinRules(joinRules(joinRules("Give named_target: the person gave a video, which extract_youtube_video_claims read or ", "could not read, so the answer is about what it puts forward. Give its label as the answer names it; "), "described_from, where its description comes from (video_read, description_only, person or "), "source_text), with the video's video_id; and its components, dose_or_intensity, frequency_and_duration, "), "population, outcome and time_horizon, each in a few words or \"program not described\". Each key source "), "then says how it matches each one (target_components to target_time_horizon: same, different or "), "not_described)."));
    }
    if (input.key_sources.some((source) => NAMED_TARGET_FIELDS.some((field) => matchOf(source, field) !== undefined))) {
      addStep("declaration", joinRules("key_sources gives target_components to target_time_horizon without named_target, what ", "they are matched with: give named_target, or leave the matches out."));
    }
  } else {
    const video = target.video_id;
    const describedFrom = target.described_from;
    if (video === undefined && (describedFrom === "video_read" || describedFrom === "description_only")) {
      addStep("declaration", joinRules(rule`named_target is described_from ${describedFrom} without video_id: give the video's `, "11-character ID."));
    } else if (describedFrom === "video_read" && video !== undefined && !videosRead.has(video)) {
      addStep("declaration", unfinishedReadings.has(video) ? joinRules(joinRules(rule`named_target is described_from video_read, but extract_youtube_video_claims had not finished reading video `, rule`${video}: finish the reading with its continuation_token and pass the research_receipt it returns, or give `), "described_from as the case is, description_only, person or source_text (a transcript or captions you read yourself).") : videosUnread.has(video) ? joinRules(rule`named_target is described_from video_read, but extract_youtube_video_claims could not read video `, rule`${video}: give described_from as the case is, description_only, person or source_text (a transcript or captions you read yourself).`) : joinRules(joinRules(rule`named_target is described_from video_read, but no research_receipt passed here shows that `, rule`extract_youtube_video_claims read video ${video}: read it and pass the research_receipt it returns, or `), "give described_from as the case is."));
    }
    const entry = video === undefined ? undefined : unwatched.get(video);
    const declared = describedFrom === "person" ? "person" : describedFrom === "description_only"
      ? "description_only" : undefined;
    if (entry !== undefined && declared !== undefined && entry.from !== declared) {
      // The two fields spell the same source differently, and the app's copy of the schema refuses the other field's
      // word (the 30 Oct rerun's l22: content_from "description_only"), so the step names the matching pair.
      addStep("declaration", joinRules(joinRules(rule`named_target is described_from ${describedFrom} for video ${video}, but `, rule`unwatched_videos[${entry.index}] gives its content_from as ${entry.from}: make the two agree (content_from `), "description_only goes with described_from description_only, and person with person)."));
    }
    // Each key study's match with each field, as the model judges it; a field the target leaves undescribed matches
    // nothing, so no study is the same there or differs there.
    const unmatched = input.key_sources.filter((source) =>
      NAMED_TARGET_FIELDS.some((field) => matchOf(source, field) === undefined));
    if (unmatched.length > 0) {
      requireDeclaration(joinRules(joinRules(joinRules(rule`named_target is given, so each key source says how it matches it: give `, rule`${listOf(unmatched.map(({ id }) => id), "and")} target_components, target_dose_or_intensity, `), "target_frequency_and_duration, target_population, target_outcome and target_time_horizon, each same, "), "different or not_described (the study, or named_target, does not describe it)."));
    }
    const undescribed = NAMED_TARGET_FIELDS.filter((field) => isProgramNotDescribed(target[field]));
    for (const field of undescribed) {
      const matched = input.key_sources.filter((source) => {
        const match = matchOf(source, field);
        return match === "same" || match === "different";
      });
      if (matched.length > 0) {
        addStep("declaration", joinRules(rule`named_target.${field} is "${PROGRAM_NOT_DESCRIBED}", so no study is the same there or `, rule`differs there: give ${listOf(matched.map(({ id }) => id), "and")} ${targetMatchField(field)} not_described.`));
      }
    }
    // A study tested it as described only when it is the same on all six fields.
    const effective = (source: FinalizeResearchInput["key_sources"][number], field: NamedTargetField) =>
      undescribed.includes(field) ? "not_described" : matchOf(source, field);
    if (unmatched.length === 0 && input.key_sources.length > 0 && !input.key_sources.some((source) =>
      NAMED_TARGET_FIELDS.every((field) => effective(source, field) === "same"))) {
      const fieldsWhere = (match: typeof TARGET_MATCHES[number]) => NAMED_TARGET_FIELDS.filter((field) =>
        input.key_sources.some((source) => effective(source, field) === match));
      // The label reaches the reader in the caveat, so it shows no internal labels, as a declared class does.
      const labels = internalLabels(target.label, options.protocolNames ?? new Set());
      if (labels.length > 0) {
        addStep("declaration", joinRules(rule`named_target.label shows internal labels (${labels.slice(0, 8).join(", ")}`, rule`${labels.length > 8 ? rule`, and more` : rule``}): the answer names it in its caveat, so give it in plain words.`));
      }
      caveatOnce(joinRules(rule`No key study is shown to have tested ${withoutEndPunctuation(target.label)} as described: say so, `, "as the caveat does."),
      namedTargetCaveat(target.label, input.key_sources.length, fieldsWhere("different"), fieldsWhere("not_described")));
    }
  }

  // Planning stays in the result and carried state; the answer needs only the first-pass limit.
  const researched = input.community_evidence === "researched" || input.key_sources.length > 0;
  if (input.research_depth === "first_pass" && researched && !discoveryContinues) {
    requireLimit(FIRST_PASS_LIMIT, FIRST_PASS_LIMIT);
  }

  if (firstPassDeferredStep !== undefined) addCheckStep(firstPassDeferredStep);

  // Absence claims. Where the answer says something was not found, not
  // studied, or has no evidence or no effect, or calls an intervention's
  // evidence unconvincing or not demonstrated, it says which it means: not
  // located by the searches made here, studies that do not establish the
  // effect, a direct null result, or a bounded exclusion (HRP
  // NonexistenceVersusNotFound, NoWeaselSafetySubstitution,
  // HistoricalVocabularyAndCitationBackchain, UserNamedInterventionSweep).
  // The model names each such sentence, in whatever language it wrote it;
  // the gate checks that the answer shows it, that a verdict resting on
  // studies names studies whose methods were audited (a null result or an
  // exclusion also gives its numbers), and that what the searches did not
  // find is bounded to the searches made (owner reports, 2026-09-30: "I
  // found no evidence that smelling humic acid treats neuroinflammation";
  // 2026-10-12: an answer judged a remedy to have "no convincing benefit"
  // before searching its exact route). A sentence saying one option worked as
  // well as another, made no difference against it, or did no better or worse
  // is one too, so a null comparison also gives its numbers (AskRigor#355: an
  // answer called saffron "as effective as fluvoxamine" for OCD from a trial
  // that found no significant difference and set no equivalence margin).
  const absenceClaims = input.absence_claims ?? [];
  if (input.answer_draft !== undefined && input.absence_claims === undefined) {
    requireDeclaration(
      joinRules(joinRules(joinRules(joinRules(joinRules("absence_claims is missing: it lists each sentence saying something was not found, not studied, has no ", "evidence or has no effect; that an option made no difference compared with another, worked as well as it, "), "or did no better or no worse than it; or calling an intervention's evidence unconvincing, weak, not "), "demonstrated or showing no benefit (an empty list means none). Evidence-strength sentences are absence "), "claims, declared with not_established and their key sources when studies were found, or support_not_located "), "with search coverage when none were.")
    );
  }
  if (input.answer_draft !== undefined && input.scale_results === undefined) {
    requireDeclaration(
      joinRules("scale_results is missing: with answer_draft, the declaration lists each scale or questionnaire result ", "reported in the answer (an empty list means none).")
    );
  }
  if (input.answer_draft !== undefined && input.binary_results === undefined) {
    requireDeclaration(
      joinRules("binary_results is missing: with answer_draft, it lists each yes-or-no outcome the answer reports for two ", "groups, or with a number needed to treat or harm (an empty list means none).")
    );
  }
  // Yes-or-no results (AskRigor#356; the 21 Oct q136 responders case, whose
  // answer computed a ratio from counts that conflicted with the paper's). For
  // each outcome the answer reports for two groups, the model declares each
  // group's events and total, which direction is better and the follow-up; the
  // gate checks the arithmetic here, exactly, and in answerDraftProblems that
  // the quote shows each group's figure and any number needed to treat or harm
  // with its follow-up (HRP NNTAndNNH). Owner answer 153b adds the reciprocal
  // rounded up, and beside a benefit figure the harms measured over the same
  // follow-up, or that none were found: the model copies that sentence as
  // harms_quote, which the answer must show. Whether the counts are the
  // paper's own stays the model's declaration and the study audit's job, and
  // whether harms_quote reports harms stays the model's declaration.
  for (const [index, result] of (input.binary_results ?? []).entries()) {
    const at = `binary_results[${index}]`;
    const overCounted = binaryGroups(result).filter(({ events, total }) => events > total);
    for (const { field, name } of overCounted) {
      addBlockingStep("numbers", "declaration", joinRules(rule`${at} gives more events than people for ${name}: ${field}_events counts the people in that `, rule`group with the outcome, so it cannot exceed ${field}_total.`));
    }
    const stated = (["nnt", "nnh"] as const).filter((field) => result[field] !== undefined);
    if (overCounted.length > 0 || stated.length === 0) continue;
    const contrast = binaryContrast(result);
    if (contrast === undefined) {
      addBlockingStep("numbers", "declaration", joinRules(rule`${at}'s counts give the same rate in both groups, so there is no number needed to treat or `, rule`harm: leave ${stated.join(" and ")} out.`));
      continue;
    }
    // The option did better when a larger share had an outcome more people should have, or a smaller share one
    // fewer should.
    const optionBetter = contrast.optionHigher === (result.better === "more");
    const supported = optionBetter ? "nnt" : "nnh";
    if (stated.length === 2) {
      addBlockingStep("numbers", "declaration", rule`${at} gives both nnt and nnh: give only ${supported}, the one its counts support.`);
    } else {
      const field = stated[0]!;
      const value = result[field]!;
      if (field !== supported) {
        const [outcome, option, comparator] = [result.outcome, result.option, result.comparator]
          .map(withoutEndPunctuation);
        const share = contrast.optionHigher ? "larger" : "smaller";
        addBlockingStep("numbers", "declaration", joinRules(joinRules(rule`${at} gives ${field}, but by its counts a ${share} share of people had ${outcome} with `, rule`${option} than with ${comparator}, and ${result.better} is better, so it is a number needed to `), rule`${optionBetter ? rule`treat` : rule`harm`}: give it as ${supported}.`));
      }
      // Only the reciprocal rounded up counts (owner answer 153b: "rounding the reciprocal up").
      if (value !== contrast.roundedUp) {
        addBlockingStep("numbers", "declaration", joinRules(joinRules(rule`${at} gives ${field} ${value}, but by its counts 1 divided by the difference in rates `, rule`is ${contrast.reciprocal.toFixed(1)}, which rounds up to ${contrast.roundedUp}: give the reciprocal rounded `), "up, recomputed from the groups' counts the answer uses, or correct the counts."));
      }
    }
    // A number needed to treat the counts support has the harms beside it. An entry whose counts leave no number, or
    // make it a number needed to harm, is not asked for them: its own step changes the number first.
    if (supported === "nnt" && result.nnt !== undefined && result.harms_quote === undefined) {
      addStep("answer_draft", joinRules(rule`${at} gives nnt without harms_quote: give, beside the benefit figure, the harms measured `, "over the same follow-up, or say that none were found, and copy that sentence from answer_draft as harms_quote."));
    }
  }
  // Harm and safety sentences, the terms a conclusion depends on, and
  // mechanism claims (owner questions 86, 88 and 89). HRP and Universal
  // already require rates against a comparator, scoped hazards, plain-language
  // terms and route-matched mechanisms; these declarations are where the final
  // check enforces them. The model names each sentence, in whatever language it
  // wrote it, and the gate checks exactly what it declares: the quote is shown,
  // a rate has its numbers, the studies are key sources, a term is explained at
  // its first use, and each basis or route mismatch carries its caveat.
  // Undeclared sentences are invisible to it, as with absence_claims.
  if (input.answer_draft !== undefined && input.safety_claims === undefined) {
    requireDeclaration(
      joinRules(joinRules("safety_claims is missing: with answer_draft, it lists each sentence warning that something can cause harm, ", "is unsafe, toxic or risky, or should be avoided (direction harm), and each sentence calling something safe or "), "harmless (direction safety), with its exposure, basis, what the evidence measured and its studies (an empty list means none).")
    );
  }
  if (input.answer_draft !== undefined && input.key_terms === undefined) {
    requireDeclaration(
      joinRules("key_terms is missing: with answer_draft, it lists each specialized term the answer's conclusions depend on, ", "with the sentence that first explains it in plain words (an empty list means none).")
    );
  }
  if (input.answer_draft !== undefined && input.mechanism_claims === undefined && !outsideHealth) {
    requireDeclaration(
      joinRules(joinRules("mechanism_claims is missing: with answer_draft, it lists each sentence saying how an intervention works or ", "that it does not act through a mechanism, with the route of the use it describes, the route of the "), "experiment it rests on, whether that experiment was in people or animals, and its studies (an empty list means none).")
    );
  }
  if (input.answer_draft !== undefined && input.recommendations === undefined && !outsideHealth) {
    requireDeclaration(
      joinRules(joinRules(joinRules(joinRules("recommendations is missing: with answer_draft, it lists each intervention the answer recommends or puts ", "forward for this person, or ranks among the treatments it compares, with the sentence that does so, whether "), "this person's safety conflicts and inputs are resolved (for a general ranking, conditional, with what a "), "clinician should confirm), and for long-term use its longest follow-up and whether stopping is covered (an "), "empty list means none).")
    );
  }
  // The key source a declared study names, by its own identifier or its PubMed record's DOI.
  const keySourceFor = (id: string): FinalizeResearchInput["key_sources"][number] | undefined => {
    const wanted = normalizeIdentifier(id);
    return input.key_sources.find((source) => {
      const own = normalizeIdentifier(source.id);
      const doi = isPmid(own) ? pubmedDois.get(own) : undefined;
      return own === wanted || (doi !== undefined && doi !== "" && doi === wanted);
    });
  };
  const markerFor = (id: string): string => {
    const source = keySourceFor(id);
    return source?.answer_marker ?? source?.id ?? id;
  };
  // A study is asked into key_sources only when the sources check would accept it there: in #393's run and #394's
  // n389-forum-depth this step asked for a label and a PMC page that the sources check then refused, costing a round.
  const undeclaredStudies = (at: string, studies: readonly string[]): void => {
    const missing = studies.filter((id) => keySourceFor(id) === undefined);
    const found = missing.filter(foundHere);
    const unfound = missing.filter((id) => !foundHere(id));
    if (found.length > 0) {
      addStep("declaration", joinRules(rule`${at} rests on ${found.join(", ")}, which key_sources does not list: add each to key_sources `, "with its read depth and link, so its reading is checked like any key study."));
    }
    if (unfound.length > 0) {
      addStep("declaration", joinRules(joinRules(joinRules(rule`${at} rests on ${unfound.join(", ")}, which no receipt passed here shows was found or looked up, so `, "key_sources cannot list it yet: look each up with AskRigor first (resolve_doi for a DOI, fetch_pubmed_record for a "), "PMID, acquire_open_full_text for a PMCID, read_forum_thread for a forum thread), pass its research_receipt, then add it to key_sources "), "with its read depth and link. A source no AskRigor tool can look up, such as a page only your own search found, is not a key source: say in the answer that AskRigor did not look it up."));
    }
  };
  for (const [index, claim] of (input.safety_claims ?? []).entries()) {
    const at = `safety_claims[${index}]`;
    const exposure = plainPhrase(claim.exposure);
    if (claim.basis !== "not_quantified") {
      // A share of selected reports may come from posts rather than a study.
      const studiesNeeded = claim.basis !== "share_of_reports";
      const noStudies = studiesNeeded && (claim.studies ?? []).length === 0;
      if (claim.measured_exposure === undefined || noStudies) {
        // What the basis needs comes first, and not_quantified only where it fits. Its exit is for a harm no source here
        // gives a rate for: on 30 Oct r324 took it for a study whose rates its binary_results declared, and its answer
        // then carried the false limit below beside a table of those rates. A measurement, case reports or a share of
        // reports give no rate and need none, so for them that exit fits nearly always: in the owner regressions on #412's
        // build (judged 6 Nov 2026) r325 took it for two hazard_measurement warnings that only lacked what was measured,
        // and lost the measurement's caveat. Exact: the declared basis picks the sentence; nothing reads the answer.
        const give = claim.measured_exposure === undefined
          ? joinRules("give measured_exposure first, ", claim.basis === "hazard_measurement"
            ? "what the laboratory, animal or composition measurement measured: the substance, its form and amount, and the test"
            : "what the cited evidence measured", noStudies ? ", and in studies the key sources it rests on." : ".")
          : "give in studies the key sources it rests on.";
        const noRate = NO_RATE_BASES[claim.basis];
        const exit = noRate === undefined
          ? " Declare basis not_quantified instead only when no source here gives a rate for this harm."
          : ` ${noRate} gives no rate and needs none: declare basis not_quantified only when no source here measured or ` +
            "reported this at all.";
        requireDeclaration(joinRules(rule`${at} has basis ${claim.basis} without ${claim.measured_exposure === undefined ? noStudies ? rule`measured_exposure or studies` : rule`measured_exposure` : rule`studies`}: `, give, exit));
      }
      undeclaredStudies(at, claim.studies ?? []);
    }
    const numbers = extractUnsignedNumbers(claim.quote);
    if (claim.basis === "comparative_rates" && numbers.length < 2) {
      addStep("answer_draft", joinRules(rule`${at} rests on rates against a comparator, but its sentence gives fewer than two numbers: `, "give the rate in each group in that sentence."));
    }
    if (claim.basis === "observed_rates" && numbers.length < 1) {
      addStep("answer_draft", rule`${at} rests on an observed rate, but its sentence gives no number: give the rate in that sentence.`);
    }
    if (claim.basis === "share_of_reports" && numbers.length < 1) {
      addStep("answer_draft", joinRules(rule`${at} rests on a share of selected reports, but its sentence gives no number: give the share `, "in that sentence."));
    }
    const measured = claim.measured_exposure === undefined ? undefined : plainPhrase(claim.measured_exposure);
    if (claim.basis === "share_of_reports") {
      // A share of selected reports, posts or passages is not a share of people
      // (HRP QA3 and QA6; lesson #25 by owner question 92).
      caveatOnce(rule`A figure is a share of selected reports, not of people: say so, as the caveat does.`,
        claim.direction === "harm"
          ? "That figure is a share of selected reports, not of people, so how often this happens isn't known."
          : completedCaveat("That figure is a share of selected reports, not of people, so it doesn't show how safe " +
            "this exposure is:", exposure));
    } else if (claim.direction === "harm") {
      if (claim.basis === "case_reports") {
        caveatOnce(rule`A harm warning rests on case reports: say what they show, as the caveat does.`,
          "Case reports show that this harm can happen, not how often it happens.");
      } else if (claim.basis === "hazard_measurement" && measured !== undefined) {
        caveatOnce(rule`A harm warning rests on a measurement, not on harm observed in people: say so, as the caveat does.`,
          `${completedCaveat("This warning rests on measurements, not on harm observed in people, so how often it " +
            "would cause harm wasn't measured. What was measured:", measured)} ` +
            completedCaveat("What people would use:", exposure));
      } else if (claim.basis === "not_quantified") {
        // Named by its exposure like a safety claim's: the panel lists it apart from the sentence it qualifies.
        caveatOnce(rule`A harm warning has no rate: say so, as the caveat does.`,
          completedCaveat("How often this harm happens wasn't quantified in the sources found here for this exposure:", exposure));
      }
    } else if (claim.basis === "hazard_measurement" && measured !== undefined) {
      caveatOnce(joinRules("A safety claim rests on a measurement or an animal test, not on observed safety in people: say so, ", "as the caveat does."),
        `${completedCaveat("This rests on a measurement or an animal test, not on observed safety in people, so " +
          "long-term or rare harms are unmeasured. What it rests on:", measured)} ` +
          completedCaveat("What people would use:", exposure));
    } else if (claim.basis === "case_reports") {
      caveatOnce(rule`A safety claim rests on case reports: say what they cannot show, as the caveat does.`,
        completedCaveat("Case reports can show that a harm happens, but not that this exposure is safe:", exposure));
    } else if (claim.basis === "not_quantified") {
      caveatOnce(rule`A safety claim has no rate of harms behind it: say so, as the caveat does.`,
        completedCaveat("How often harms occur wasn't quantified in the sources found here for this exposure:", exposure));
    }
  }
  // The serious harms a safety answer screened by name (owner answer "128b", 2026-10-20, from lesson #44: comparing
  // the safety of a prescribed growth hormone with peptides that raise it, an answer searched blood sugar, swelling,
  // joints, the heart and cancer, but never severe allergic reactions after injections tolerated before, and nothing
  // showed the gap). The model lists each serious harm and what its screen found, and each state's own field is
  // checked exactly: a label warning or a reported signal is shown in the answer by its sentence, a harm not found
  // was searched with the query of a literature-search receipt passed here, and a harm not checked reaches the answer
  // in the server's sentence. Which harms are plausible, and so whether the list is complete, stays the model's
  // declaration: no word list reads the harms or the answer. The rule itself is the protocols' serious-harm screen.
  // Every answer says whether its question is about safety (AskRigor#356), so leaving safety_question out cannot
  // skip the screen. An answer that recommends, puts forward or ranks a medicine likely to be taken for months or
  // years screens it too (owner answer 153c), as its recommendations entry declares with long_term_use. The step names
  // one reason: the answer's own safety statements, else the question, else the long-term medicine.
  if (input.answer_draft !== undefined && input.safety_question === undefined) {
    requireDeclaration(
      joinRules(joinRules("safety_question is missing: with answer_draft, say whether the question is about safety: true when the user ", "asks whether something is safe, how risky it is or what harm it can do, or the answer compares options' "), "safety; false otherwise.")
    );
  }
  const harmScreen = input.harm_screen ?? [];
  const harmScreenTrigger = (input.safety_claims ?? []).length > 0
    ? rule`the answer makes safety statements (safety_claims)`
    : input.safety_question === true
      ? rule`the question is about safety (safety_question)`
      : (input.recommendations ?? []).some(({ long_term_use }) => long_term_use)
        ? rule`the answer recommends, puts forward or ranks a medicine likely to be taken for months or years (recommendations)`
        : undefined;
  // Owner answer 482c: research declared outside health and safety whose answer still triggers the harm screen.
  if (outsideHealth && input.answer_draft !== undefined && harmScreenTrigger !== undefined) {
    addStep("declaration", joinRules(OUTSIDE_HEALTH_SAFETY_NOTE_START, harmScreenTrigger, OUTSIDE_HEALTH_SAFETY_NOTE_END));
  }
  if (input.answer_draft !== undefined && harmScreenTrigger !== undefined && harmScreen.length === 0) {
    (step => (input.safety_claims ?? []).length > 0
      ? addBlockingStep("harm_screen", "declaration", step) : requireDeclaration(step))(
      // With safety statements, at least one harm must be searched (the next step), so this step says so: on 30 Oct
      // o356-short-monitoring sent only not_checked, as this step allowed, and the next round refused it.
      joinRules(joinRules(joinRules(joinRules(joinRules(rule`harm_screen ${input.harm_screen === undefined ? rule`is missing` : rule`lists no harm`}: ${harmScreenTrigger}, so `, rule`harm_screen lists the serious harms plausible for this exposure, apart from its common side effects, each searched by name; also serious outcomes, including deaths from any cause, reported more often with the exposure in studies or reviews you read, including studies within reviews. `), rule`Qualify indirect or uncertain findings rather than dropping them; omit unrelated findings. No new search is needed for a result already read. Record what was found: label_warning or reported_signal with the answer's sentence `), rule`as answer_quote (comparison, population and uncertainty for a study's excess), not_found with the exact search_query of a literature search passed here, or not_checked `), (input.safety_claims ?? []).length > 0 ? rule`(at least one entry, and at least one harm searched).` : rule`(at least one entry).`), rule` ${HARM_SOURCE_DECLARATION}`)
    );
  }
  if ((input.safety_claims ?? []).length > 0 && harmScreen.length > 0 &&
      !harmScreen.some(({ state }) => state !== "not_checked")) {
    // A product known only by its kind (the user's unnamed supplement, a hypothetical drug) has the serious harms of
    // that kind: on 30 Oct o356-short-monitoring searched a parsley case report and o356-dropout-nausea imported
    // another drug's label to meet this step.
    addBlockingStep("harm_screen", "declaration", rule`harm_screen names no harm searched: search at least one named serious harm (for a product known only by its kind, one plausible for that kind) and record it in harm_screen: state ${HARM_SCREEN_STATES.filter(state => state !== "not_checked").join(", ")}. ${HARM_SOURCE_DECLARATION}`);
  }
  const searchedHarms = harmScreen.filter(({ state }) => state !== "not_checked");
  if (searchedHarms.length > 0) {
    const sourceNames: Record<string, string> = {
      label: "product labels", regulator_warning: "regulator warnings", case_reports: "case reports",
      trial_serious_events: "serious events in studies", post_marketing: "post-marketing reports", community: "community reports"
    };
    requireLimit(rule`The serious-harm screen covered ${searchedHarms.map(({ harm, sources_searched }) =>
      `${plainPhrase(harm)} (${(sources_searched ?? []).map((source) => sourceNames[source] ?? source.replaceAll("_", " ")).join(", ") || "sources not recorded"})`).join("; ")}. Other serious harms may not have been checked.`);
  }
  // Each entry's own field, as its state needs it; another state's field, if given, is not used.
  const screenedHarms = new Map<string, number>();
  for (const [index, entry] of harmScreen.entries()) {
    const at = `harm_screen[${index}]`;
    const harm = plainPhrase(entry.harm).replace(/\s+/gu, " ");
    // One harm, one entry: names compared as caveats are, so a repeat adds no second caveat.
    const first = screenedHarms.get(caveatText(harm));
    if (first === undefined) screenedHarms.set(caveatText(harm), index);
    else addStep("declaration", rule`${at} names the same harm as harm_screen[${first}]: give each harm one entry.`);
    const sources = new Set(entry.sources_searched ?? []);
    if (entry.state !== "not_checked" && sources.size === 0) {
      addStep("declaration", rule`${at} is ${entry.state} without sources_searched: give the kinds of source read or searched for ${harm}. ${HARM_SOURCE_DECLARATION}`);
    }
    if (entry.state === "label_warning" && sources.size > 0 && !sources.has("label") && !sources.has("regulator_warning")) {
      addStep("declaration", joinRules(rule`${at} is label_warning, but sources_searched lists neither label nor regulator_warning: add the `, rule`one whose warning names ${harm}, or declare it reported_signal.`));
    }
    if ((entry.state === "label_warning" || entry.state === "reported_signal") && entry.answer_quote === undefined) {
      addStep("answer_draft", joinRules(rule`${at} is ${entry.state} without answer_quote: report ${harm} in the answer, and copy that `, "sentence from answer_draft."));
    }
    if (entry.state === "not_found") {
      // A harm not found was searched with a query a literature-search receipt in this call signed, compared by its
      // digest as full_text_search queries are; nothing else shows that the search ran.
      const query = entry.search_query === undefined ? undefined : discoveryQueryDigest([entry.search_query]);
      if (query === undefined) {
        advise("supply_harm_search_query", "declaration", joinRules(rule`${at} is not_found without search_query: give the exact query ${harm} was searched with, and `, "pass that search's research_receipt, or declare it not_checked."));
      } else if (!verified.some(({ kind, claims }) => kind === "literature_search" && text(claims.q) === query)) {
        advise("recover_harm_search_receipt", "research", joinRules(joinRules(rule`${at}.search_query is not the query of any literature search passed here: search ${harm} by `, "name with search_pubmed, search_europe_pmc or search_clinical_trials, give that exact query, and pass its "), "research_receipt, or declare it not_checked."));
      }
    }
    if (entry.state === "not_checked") {
      // The harm reaches the reader in the caveat, so it shows no internal labels, as not_relevant_reason does.
      const labels = internalLabels(entry.harm, options.protocolNames ?? new Set());
      if (labels.length > 0) {
        addStep("declaration", joinRules(joinRules(rule`${at}.harm shows internal labels (${labels.slice(0, 8).join(", ")}`, rule`${labels.length > 8 ? rule`, and more` : rule``}): the answer names this harm in its caveat, so give it in plain `), "words."));
      }
      if (first === undefined) {
        caveatOnce(rule`A serious harm, ${harm}, was not checked: say so in the answer, as the caveat does.`,
          harmNotCheckedCaveat(entry.harm));
      }
    }
  }
  // A mechanism rests on evidence from its route, species and tissue, or the
  // answer says where the evidence came from (FS229; owner questions 88 and
  // 92). Whom an experiment was done in and where it measured stay the
  // model's declarations; the caveats are checked exactly.
  for (const [index, claim] of (input.mechanism_claims ?? []).entries()) {
    const at = `mechanism_claims[${index}]`;
    undeclaredStudies(at, claim.studies);
    const marker = markerFor(claim.studies[0]!);
    const inAnimals = claim.evidence_in === "animals" && claim.evidence_route !== "in_vitro";
    if (claim.use_route !== claim.evidence_route) {
      caveatOnce(rule`A mechanism claim rests on evidence from another route: say which, as the caveat does.`,
        completedCaveat(inAnimals
          ? `This finding comes from ${EVIDENCE_ROUTE_WORDS[claim.evidence_route]} in animals; ` +
            `${USE_ROUTE_WORDS[claim.use_route]} in people was not tested for it. Source:`
          : `This finding comes from ${EVIDENCE_ROUTE_WORDS[claim.evidence_route]}; ` +
            `${USE_ROUTE_WORDS[claim.use_route]} was not tested for it. Source:`, marker));
    } else if (inAnimals) {
      caveatOnce(rule`A mechanism claim rests on animal experiments: say so, as the caveat does.`,
        completedCaveat("This finding comes from animal experiments; it was not tested in people. Source:", marker));
    }
    if (claim.tissue !== undefined) {
      caveatOnce(rule`A mechanism claim applies a finding to another tissue: say where it was measured, as the caveat does.`,
        "This finding was measured in a different tissue from the one this answer applies it to. " +
          `${completedCaveat("Measured in:", plainPhrase(claim.tissue.measured))} ` +
          `${completedCaveat("Applied here to:", plainPhrase(claim.tissue.claimed))} ${completedCaveat("Source:", marker)}`);
    }
  }
  // Question 90 (lesson #23): what the answer puts forward for this person
  // carries its safety check, and a medicine taken long term its follow-up and
  // stopping. Owner answer 153c widens it to the options an answer ranks among
  // the treatments it compares: a general ranking with no person-specific
  // inputs is declared conditional, with what a clinician should confirm, and
  // the caveat below applies (FS231). Whether a sentence recommends or ranks
  // something and whether an input is open stay the model's declarations; the
  // checks and caveats are exact.
  for (const [index, recommendation] of (input.recommendations ?? []).entries()) {
    const at = `recommendations[${index}]`;
    const intervention = plainPhrase(recommendation.intervention);
    if (recommendation.safety_check !== "resolved") {
      if (recommendation.open_inputs === undefined) {
        addStep("declaration", joinRules(rule`${at} is ${recommendation.safety_check} without open_inputs: name the conflicts or safety `, "inputs still open, in a few words."));
      } else {
        const open = plainPhrase(recommendation.open_inputs);
        caveatOnce(recommendation.safety_check === "unresolved" ? rule`A recommendation's safety check is unresolved: say it needs a clinician's review first, as the caveat does.` : rule`A recommendation depends on a condition a clinician should confirm: say so, as the caveat does.`,
        recommendation.safety_check === "unresolved"
          ? `${completedCaveat("An option that needs a clinician's review before it could be recommended for you:", intervention)} ` +
            completedCaveat("What the review covers:", open)
          : `${completedCaveat("An option that depends on something a clinician should confirm first:", intervention)} ` +
            completedCaveat("What to confirm:", open));
      }
    }
    if (!recommendation.long_term_use) continue;
    const missing = [
      ...(recommendation.longest_follow_up === undefined ? ["longest_follow_up"] : []),
      ...(recommendation.follow_up_matches_use === undefined ? ["follow_up_matches_use"] : []),
      ...(recommendation.stopping_covered === undefined ? ["stopping_covered"] : [])
    ];
    if (missing.length > 0) {
      addStep("declaration", joinRules(rule`${at} is for long-term use without ${missing.join(", ")}: give the longest follow-up in its `, "evidence, whether it matches how long it would be taken, and whether the answer covers stopping."));
      continue;
    }
    if (recommendation.stopping_covered === false) {
      addStep("answer_draft", joinRules(joinRules(rule`${at} puts ${intervention} forward for long-term use without `, "covering stopping: say what is known about stopping, withdrawal and lasting harms, or that they are "), "unknown, and mark stopping_covered."));
    }
    if (recommendation.follow_up_matches_use === false) {
      caveatOnce(rule`A medicine for long-term use rests on shorter evidence: say so, as the caveat does.`,
        `${completedCaveat("An option for long-term use whose evidence followed people for less time:", intervention)} ` +
          `${completedCaveat("Longest follow-up in that evidence:", plainPhrase(recommendation.longest_follow_up!))} ` +
          "Its benefits and harms over years of use, and how easily people stop it, aren't established.");
    }
  }
  // A study is audited when a study or review audit receipt names it, or the DOI its PubMed record gives.
  const auditedStudy = (id: string): boolean => {
    const normalized = normalizeIdentifier(id);
    const doi = isPmid(normalized) ? pubmedDois.get(normalized) : undefined;
    return validatedIds.has(normalized) || (doi !== undefined && doi !== "" && validatedIds.has(doi));
  };
  // The absence claims these checks accept, on which a finding's verified basis may rest (owner answer 139c).
  const acceptedAbsences = new Set<number>();
  for (const [index, claim] of absenceClaims.entries()) {
    if (claim.state === "support_not_located") continue;
    const verdict = claim.state === "not_established";
    const stated = joinRules(rule`absence_claims[${index}] states `, (claim.state === "direct_null_evidence"
      ? "a direct null result"
      : verdict ? "that studies do not establish the effect" : "a bounded exclusion"));
    const studies = claim.studies ?? [];
    const unaudited = studies.filter((id) => !auditedStudy(id));
    let accepted = true;
    if (studies.length === 0) {
      accepted = false;
      requireDeclaration(joinRules(rule`${stated} without the studies it rests on: `, (verdict ? "studies lists its key sources (DOI, PMID or PMCID), each covered by a full-text method audit." : "name them in studies, each read with a full-text method audit, or state it as support_not_located.")));
    } else if (unaudited.length > 0) {
      accepted = false;
      addStep("research", joinRules(rule`${stated} on ${unaudited.join(", ")}, which no full-text method audit here covers: `, (verdict ? joinRules("an abstract or a lead cannot establish this evidence-strength verdict. Each listed study needs a ", "full-text method audit.") : "an abstract or a lead cannot show a null result. Audit each, or state it as support_not_located.")));
    }
    // A verdict that studies do not establish an effect states no estimate.
    if (!verdict && !/\p{Nd}/u.test(claim.quote)) {
      accepted = false;
      addStep("answer_draft", 
        joinRules(rule`${stated}: give the estimate and its interval in that sentence, so a reader sees how large an effect the `, "studies could have missed.")
      );
    }
    if (accepted) acceptedAbsences.add(index);
  }
  // The free Claude test of 5 Nov 2026 (absence-searches.ts): each other spelling, older name or synonym of the key
  // name the call declares searched is checked exactly, against a literature search's receipt and its own query's
  // words. Only a form other than the key name, as the answer writes it (key_name, which the answer must show), counts
  // as another name searched, so declaring the usual name alone leaves the ask (the review of 5 Nov 2026). Which forms a
  // name has stays the model's judgment, in any language. Every finding is a note.
  const literatureQueries = new Set(verified.filter(({ kind }) => kind === "literature_search")
    .map(({ claims }) => text(claims.q)));
  const keyName = input.key_name;
  const keyNameShown = keyName !== undefined &&
    quoteLocator(displayedProse(input.answer_draft ?? ""))(keyName).length > 0;
  if (keyName !== undefined && !keyNameShown) {
    addStep("declaration", rule`later_inputs.key_name is not in the answer: give the key name exactly as the answer writes it, copied from answer_draft.`);
  }
  let nameFormsSearched = 0;
  const verifiedNameFormQueries: string[] = [];
  // Forms searched here that wait only for the key name the answer shows (the recheck of 5 Nov 2026: ask just for it).
  let formsAwaitingKeyName = 0;
  for (const [index, entry] of (input.name_forms ?? []).entries()) {
    if (!literatureQueries.has(discoveryQueryDigest([entry.query]))) {
      addStep("research", joinRules(rule`name_forms[${index}].query is not the query of any literature search passed `,
        rule`here: search ${entry.form} with search_pubmed, search_europe_pmc or search_clinical_trials, give that `,
        "exact query, and pass its research_receipt."));
    } else if (!nameFormInQuery(entry)) {
      addStep("declaration", rule`name_forms[${index}].form is not in its query: give the query that searched ${entry.form}, copied exactly.`);
    } else if (keyName !== undefined && sameName(entry.form, keyName)) {
      addStep("declaration", rule`name_forms[${index}].form is the key name as the answer writes it: give the other spellings, older names and synonyms searched.`);
    } else if (keyNameShown) {
      nameFormsSearched += 1;
      verifiedNameFormQueries.push(entry.query);
    } else {
      formsAwaitingKeyName += 1;
    }
  }
  // A serious harm the screen did not find is a claim that something was not found too, so the same caveats bound it
  // to the searches made here; its own step above names a search receipt it lacks.
  const notLocated = absenceClaims.some(({ state }) => state === "support_not_located");
  if (notLocated || harmScreen.some(({ state }) => state === "not_found")) {
    if (fullTextQueries !== undefined) {
      requireLimit(
        rule`The answer says something was not found after full-text searches: bound that to their coverage, as the caveat does.`,
        "Where it says something was not found, the full-text searches covered Europe PMC's full texts only, " +
          "about 30% of PubMed records."
      );
    }
    const searched = new Set(verified.filter(({ kind }) => kind === "literature_search")
      .map(({ claims }) => text(claims.src)));
    const names = LITERATURE_SOURCES.filter(({ id }) => searched.has(id)).map(({ name }) => name);
    // What the searches did not find is accepted once it is bounded to searches passed here.
    if (names.length > 0) {
      absenceClaims.forEach(({ state }, index) => {
        if (state === "support_not_located") acceptedAbsences.add(index);
      });
    }
    if (names.length === 0) {
      if (notLocated) {
        addStep("research", 
          joinRules("The answer says something was not found, but no literature search receipt was passed: search with ", "search_pubmed or search_europe_pmc (and search_clinical_trials for trials) and pass their research receipts.")
        );
      }
    } else {
      // A name form searched here covers older or variant terms, as a declared historical_terms does.
      // Owner answer 283a: a verified OpenAlex search covers journals outside PubMed and Europe PMC, as a declared
      // other_journals does.
      const allJournalsSearched = verified.some(({ kind, claims }) => kind === "literature_search" && claims.src === "openalex");
      const covered = new Set<string>([...(input.search_coverage ?? []), ...(nameFormsSearched > 0 ? ["historical_terms"] : []),
        ...(allJournalsSearched ? ["other_journals"] : [])]);
      // Before something is called not found, the sweep HRP already asks for (absence-searches.ts): the key name's other
      // forms, searched here, and a source beyond PubMed and Europe PMC. A note: no seventh blocking check.
      if (notLocated) {
        const asks = [
          ...(nameFormsSearched > 0 ? []
            : formsAwaitingKeyName > 0 ? [joinRules("give the key name as the answer writes it in later_inputs.key_name, ",
              "copied from answer_draft, so the other names searched in name_forms count")]
            : [joinRules("search the key name's other spellings, older names and synonyms, ",
              "each with search_pubmed or search_europe_pmc, and give each in later_inputs.name_forms as {form, query}, ",
              "with that search's exact query", keyNameShown ? "" : joinRules(", and the key name as the answer writes ",
                "it in later_inputs.key_name"))]),
          ...(covered.has("other_journals") ? [] : [joinRules("search a source beyond PubMed and Europe PMC: ",
            "search_europe_pmc with later_inputs.index all_journals searches OpenAlex, a free index of nearly all journals, ",
            "or your own web search finds journals they don't index (then give other_journals in ",
            "later_inputs.search_coverage), and search_clinical_trials covers trial registries")])
        ];
        if (asks.length > 0) {
          addStep("research", joinRules(`The answer says something was not found: before saying so, ${ABSENCE_SWEEP_RULES} `,
            "ask you to ", ...(asks.length === 1 ? asks : [asks[0]!, "; and ", asks[1]!]), "."));
        }
      }
      const uncovered = SEARCH_COVERAGE.filter(({ id }) => !covered.has(id)).map(({ phrase }) => phrase);
      requireLimit(
        rule`The answer says something was not found: bound that to the searches made here, as the caveat does.`,
        `Where this answer says something was not found, it means the searches made here (${joinNames(names)}) did ` +
          `not find it${uncovered.length === 0 ? "" : `, and they did not cover ${joinNames(uncovered)}`}; that is ` +
          "not evidence that it does not exist."
      );
    }
  }

  // The answer itself, read for this call only. HRP keeps internal states out
  // of the answer and links audited videos by title (ReaderFacingAnswer,
  // FS190), offers a long deeper-research prompt rather than pasting it
  // (LimitsNote), and the comments that were read must reach it (must_report).
  // Whether the answer ranks the options, which a first pass and a bounded
  // coverage result forbid, is not read from its words: no word list decides
  // that in every language, so the caveat saying it does not rank them is
  // what the gate enforces.
  // Same short-lookup and pre-triage exemptions as the existing research/discovery routing. No content matcher
  // decides whether a finding matters: the model declares it, and these checks compare only exact fields.
  const shortLookup = shortLookupDeclared(input);
  const emergency = input.community_evidence === "not_relevant" &&
    input.not_relevant_reason !== undefined && input.not_relevant_basis === "emergency_before_triage";
  const atlasReuse = checkAtlasReuse({ receipts: verified, target: targetDigest,
    required: !emergency && !shortLookup && (input.community_evidence === "researched" ||
      input.key_sources.length > 0 || researchAdvised || stepKinds.includes("research")),
    declarations: input.atlas_reuse ?? [], draft: input.answer_draft });
  for (const step of atlasReuse.steps) {
    if (step.kind === "declaration") requireDeclaration(rule`${step.text}`);
    else addStep("research", rule`${step.text}`);
  }
  // Fixed sentences, or one holding a public Atlas number its schema checked: shown whole in bug reports.
  for (const caveat of atlasReuse.caveats) requireLimit(joinRules(caveat), caveat);
  // The check and receipt use this canonical trimmed draft. C displays those same bytes; legacy returns the submitted text.
  // Some reading boundaries predate requireLimit and were carried only as answer caveats.
  for (const caveat of [...caveats]) {
    if (caveat !== MOBILE_NOTICE && !limits.includes(caveat)) requireLimit(caveat);
  }
  const draft = input.answer_draft?.trim();
  // The lexical linter suggests repairs only. Ordinary English "significant" is not an error;
  // a semantic model judges meaning where enabled. Owner-locked final-check gates are unchanged.
  if (draft !== undefined) {
    for (const note of significanceLanguageNotes(draft)) if (!notes.includes(note)) notes.push(note);
  }
  // A findings card (owner decisions Q9 to Q11, 2026-09-30) is checked with
  // the answer, which needs one for any research account. A free contributor's
  // checked card is saved by the agreement the user accepted, with nothing
  // offered; a paid private answer offers its checked card's save, which waits
  // for the user's yes. A rejected card is reported, not saved or offered, and
  // never holds back the answer, whose research may have nothing a card can cite.
  // A checked card whose findings are declared personal only is signed but
  // neither saved nor offered (owner answer 156a, 2026-10-22).
  let findingsCard: FindingsCardCheck = options.findings === "private"
    ? privateFindings()
    : parsed.droppedFindingsCard
      ? { status: "rejected", problems: ["The malformed findings card was dropped; see the notes about the call."] }
      : input.findings_card === undefined
      ? noFindingsCard()
      : !findingsOpen(options)
        ? closedFindingsLibrary()
        : {
            status: "rejected",
            problems: ["A findings card is checked against the answer: pass answer_draft with it."]
          };
  // Work a quick answer cannot do behind a finding (owner answer 139c), from this call's receipts and declarations
  // only, compared exactly and the same in any language: a source audited in full text (each paper once, whichever
  // identifier cites it), a video whose comments were read, a sentence that is an accepted absence claim, or one that
  // states a correction the research found. Whether the finding is better than a quick answer stays the model's
  // why_not_usual, for the owner's review.
  const paperKey = (id: string): string => papers.identifiers(normalizeIdentifier(id)).sort()[0]!;
  // Owner answer 254a: the forum threads a finding's forum signal names that AskRigor's reader read here, each by its
  // verified forum_thread_read receipt, count as studies AskRigor read do. Each counts once, by the thread the reader
  // read, whether the signal gives that link or the one it was sent on from (`ur`).
  const verifiedWork = (sources: readonly string[], quote: string | undefined, threads: readonly string[] = []) => ({
    studies: new Set(sources.filter(auditedStudy).map(paperKey)),
    videos: new Set(sources.filter((source) => commentVideos.has(source))),
    absences: new Set(quote === undefined ? [] : absenceClaims.flatMap(({ quote: claimed }, index) =>
      acceptedAbsences.has(index) && sameQuote(quote, claimed) ? [index] : [])),
    corrections: new Set(quote === undefined ? [] : (input.corrections ?? []).flatMap(({ change, by_user }, index) =>
      by_user === false && sameQuote(quote, change) ? [index] : [])),
    threads: new Set(threads.flatMap((thread) => {
      const read = readThreadOf(thread);
      return read === undefined ? [] : [read];
    }))
  });
  type Work = ReturnType<typeof verifiedWork>;
  const basesOf = (work: Work): VerifiedBasis[] => [
    ...(work.studies.size > 0 ? ["full_text_audit" as const] : []),
    ...(work.videos.size > 0 ? ["comment_audit" as const] : []),
    ...(work.absences.size > 0 ? ["bounded_absence" as const] : []),
    ...(work.corrections.size > 0 ? ["research_correction" as const] : []),
    ...(work.threads.size > 0 ? ["forum_read" as const] : [])
  ];
  const countWork = (works: readonly Work[]) => ({
    studies: new Set(works.flatMap(({ studies }) => [...studies])).size,
    videos: new Set(works.flatMap(({ videos }) => [...videos])).size,
    absences: new Set(works.flatMap(({ absences }) => [...absences])).size,
    corrections: new Set(works.flatMap(({ corrections }) => [...corrections])).size,
    threads: new Set(works.flatMap(({ threads }) => [...threads])).size
  });
  let cardBases: VerifiedBasis[][] | undefined;
  // The places of a checked card's findings held apart as drawn from YouTube comments (owner answer 219b).
  let heldFindings: number[] = [];
  // Owner answer 490a with 2b: the places of a checked card's findings tied to a safety claim the answer declares, which
  // wait for the daily quick-answer test while saved findings show at once (safetyClaimTies).
  let safetyClaimFindings: number[] = [];
  // What the receipt signs of a checked card's named videos (owner answer 307b): those this call ties to the person.
  let namedVideoClaims: string[] = [];
  // The meaning judge's holds and notes (owner answer 221), added after the check's own notes.
  const judgeHeld: number[] = [];
  const judgeNotes: string[] = [];
  // This research's map (owner answer 143a, 2026-10-21): a map this account filed after the research began, by the
  // binding and issue order its research_map receipt signs, is this research's; one filed before it, or by another
  // account, is not. With no research receipt there is no research to have mapped.
  const researchBegan = Math.min(...verified.filter(({ kind }) => !NOT_RESEARCH_KINDS.has(kind)).map(receiptOrder));
  const mapAccount = options.researchMap?.account;
  const mapFiled = mapAccount !== undefined && verified.some((receipt) => receipt.kind === "research_map" &&
    text(receipt.claims.acct) === mapAccount && receiptOrder(receipt) > researchBegan);
  // Whether the paid private offer also asks to file it, which the finalization receipt then signs.
  let mapOffered = false;
  // The save offer's sentence, which a stopped check takes back: with no finalization receipt there is nothing to save.
  let saveOfferCaveat: string | undefined;
  // What this research did that a quick answer cannot, counted as a card's work is, for the free reminder.
  const researchWork: VerifiedWork = {
    studies: new Set([...validatedIds].map(paperKey)).size,
    videos: commentVideos.size,
    absences: acceptedAbsences.size,
    corrections: (input.corrections ?? []).filter(({ by_user }) => by_user === false).length,
    threads: communityThreads.size
  };
  // Owner answer 140b (2026-10-20): an active research account registers, before research, the short answer it
  // would give without AskRigor's tools. The latest one signed for this research target before every research receipt
  // here is compared with the answer; one signed later or for another target, or none, gives no note and holds
  // nothing back.
  const plainAnswer = options.plainAnswer === undefined
    ? undefined
    : registeredPlainAnswer(verified, options.plainAnswer.account, targetDigest);
  // The caller judges importance. The check retains only opaque keys for the actions backed by verified evidence.
  // A text edit or a dropped declaration cannot replace their new reading or an observed access boundary.
  const fullResearchKey = (...values: string[]): string => createHmac("sha256", options.secret!)
    .update(JSON.stringify(["askrigor full research work", callRound.turn, options.plainAnswer?.account, ...values]), "utf8")
    .digest("hex").slice(0, 16);
  const fullResearchScope = fullResearchKey("scope");
  const earlierFullResearch = callRound.previous?.fullResearch;
  const pendingKeys = new Set(earlierFullResearch?.scope === fullResearchScope ? earlierFullResearch.pending : []);
  const pendingFullResearch = new Map<string, FullResearchWork>();
  const fullResearchOrder = plainAnswer?.status === "registered" ? plainAnswer.fullResearchOrder : undefined;
  if (fullResearchOrder !== undefined && input.research_depth === "deep") {
    const declared = new Set((input.full_research_pending ?? []).map(({ kind, index }) => kind + ":" + index));
    const selected = (key: string, kind: FullResearchWork["kind"], index: number): boolean =>
      pendingKeys.has(key) || declared.has(kind + ":" + index);
    const keep = (key: string, kind: FullResearchWork["kind"], index: number): void => {
      if (!pendingFullResearch.has(key)) pendingFullResearch.set(key, { kind, index });
    };
    for (const [index, paper] of keyLinks.entries()) {
      if (!isDoi(paper.id) && !isPmid(paper.id) && !isPmcid(paper.id)) continue;
      const key = fullResearchKey("key_study", paper.id);
      if (!selected(key, "key_study", index)) continue;
      const receipts = paperReceipts(paper);
      const attempted = receipts.some(({ kind }) => kind === "full_text_read" || kind === "study_audit" ||
        kind === "review_audit" || kind === "full_text_lead" || kind === "full_text_route_failure");
      if (attempted) {
        pendingKeys.delete(key);
        pendingFullResearch.delete(key);
      } else if (input.key_sources[index]?.other_route !== "read" &&
        receipts.some((receipt) => receiptOrder(receipt) > fullResearchOrder)) keep(key, "key_study", index);
    }
    for (const page of verified) {
      if (input.community_evidence !== "researched" || page.kind !== "forum_thread_read" ||
          receiptOrder(page) <= fullResearchOrder || page.claims.e !== "0") continue;
      const next = text(page.claims.v === "reddit" ? page.claims.nm : page.claims.nx);
      const thread = text(page.claims.u);
      if (next === "" || thread === "") continue;
      const key = fullResearchKey("forum_page", thread, next);
      if (!selected(key, "forum_page", page.index)) continue;
      const attempted = verified.some((later) =>
        receiptOrder(later) > receiptOrder(page) &&
        [text(later.claims.u), text(later.claims.ur)].includes(thread) &&
        ((later.kind === "forum_thread_read" && (later.claims.w === next || later.claims.m === next)) ||
         (later.kind === "forum_page_unread" && later.claims.w === next)));
      if (attempted) {
        pendingKeys.delete(key);
        pendingFullResearch.delete(key);
      } else keep(key, "forum_page", page.index);
    }
    // Earlier work gets the available slots, and a completed action frees its slot in this same call.
    for (const key of pendingFullResearch.keys()) {
      if (pendingKeys.has(key) || pendingKeys.size < MAX_FULL_RESEARCH_ACTIONS) pendingKeys.add(key);
      else pendingFullResearch.delete(key);
    }
  }
  const fullResearchPending = pendingKeys.size > 0;
  const fullResearchInputsMissing = pendingFullResearch.size < pendingKeys.size;
  if (fullResearchPending) {
    requireLimit(fullResearchInputsMissing
      ? "Some outstanding research could not be matched to its earlier sources and receipts."
      : "This answer leaves out decision-important evidence that the authorized research can still check.");
  }
  // Each registered claim with what the research found, for the note.
  let compared: ComparedClaim[] | undefined;
  let comparisonClosing: ComparisonClosing | undefined;
  // The comparison entries the note shows with what backs them, by their place in plain_answer_comparison, which the
  // meaning judge reads (owner answer 221); an entry the note gives as not checked is not its question.
  const creditedComparison = new Set<number>();
  // Owner answer 416a: the papers' sentences the comparison gives, looked up once the check passes, where the switch holds.
  const comparisonSentenceRequests: ComparisonSentenceRequest[] = [];
  if (draft === undefined) {
    requireDeclaration(
      rule`Pass the answer you are about to give as answer_draft, exactly as the user will see it; the final check reads it.`
    );
  } else {
    // A card's findings each cite a study audited or read as a lead here, or a
    // video audited here, or rest on forum reports alone: a forum_signal naming
    // threads AskRigor's reader read here, which the card check takes with no
    // study only as support_not_located, by the query of a literature search
    // passed here (findings/research-behind.ts). So an answer resting on none of
    // them (a handoff, a correction, a question about given figures, or a simple
    // question about a thread read here, with no search for studies of what it
    // reports) has nothing a card can hold and is not asked for one (the
    // 2026-10-15 owner regressions). Codex's review of 19 Nov 2026 (AskRigor#491,
    // P1): a forum-only answer was never asked, so AskRigor#475's reminder never
    // ran for it; owner answer 354b, after Codex's recheck: it is asked only when
    // it can hold such a finding, not for every verified read.
    // A search that returned zero records is also evidence in its own right. Do not suppress the card request merely
    // because no paper was returned. Preserve the usual declaration that the finding is a bounded search absence.
    const completeZeroSearch = ({ kind, claims }: VerifiedReceipt): boolean => kind === "literature_search" &&
      ["pubmed", "europepmc", "ctgov"].includes(text(claims.src)) && text(claims.n) === "0" &&
      text(claims.ret) === "0" && text(claims.x) === "1" && text(claims.pa) === "";
    const uncontradictedZeroSearch = (candidate: VerifiedReceipt): boolean =>
      completeZeroSearch(candidate) && !verified.some(({ kind, claims }) => kind === "literature_search" &&
        text(claims.src) === text(candidate.claims.src) && text(claims.q) === text(candidate.claims.q) &&
        text(claims.dr) === text(candidate.claims.dr) &&
        (Number(text(claims.n)) > 0 || Number(text(claims.ret)) > 0 || list(claims.ids).length > 0));
    const citable = validatedIds.size > 0 || leadSources.some(id => !fileOnlySources.has(linkedPapers.identity(id))) || auditedAtAll.size > 0 ||
      materialVideos.length > 0 || (communityThreads.size > 0 && literatureQueries.size > 0) ||
      (notLocated && verified.some(uncontradictedZeroSearch));
    if (!fullResearchPending && findingsOpen(options) && options.undeclaredDevReadings !== true &&
        input.findings_card === undefined && !parsed.droppedFindingsCard && citable) {
      cardRequested = true;
      requireDeclaration(
        joinRules(joinRules(joinRules(joinRules(joinRules((options.findings === "save" ? joinRules("Give findings_card with answer_draft: this account's research is saved to AskRigor's findings library for ", "the owner's review.") : joinRules("Give findings_card with answer_draft: the answer offers to save its findings to AskRigor's findings ", "library, and they are saved only if the user says yes.")), " Put in the answer's best findings, none the user corrected, and no personal details, and say in "), "public_value whether they would help anyone beyond this person. Within the five-finding limit, prioritize the answer's decision-changing findings, including its primary result and distinct secondary results, uncertain adverse or unintended effects included; preserve the actual comparator, certainty and reading depth."), " A public card also gives its topic, and each finding its kind, subject, subject_type, direction, numbers "), "(for an effect, harm or overlooked_option) and searches (for nothing_found), as the findings description "), "says. With no finding that a plain web search of the problem wouldn't already give, send no card.",
          (options.researchDossierAsk === true ? ` ${RESEARCH_DOSSIER_CARD_SENTENCE}` : "") + (officialWarningsEnabledFromEnv() ? ` ${OFFICIAL_WARNINGS_REQUEST}` : "") +
            (fileEntries.length > 0 ? " " + FILE_ONLY_FINDINGS_GUIDANCE : ""),
          // Owner answer 219b: once comments were read, each finding says whether it draws on them.
          !commentsRead ? "" : joinRules(" This research read YouTube comments, so each finding also gives ",
            "draws_on_youtube_comments: true when any part of it rests on what commenters wrote, false when none does; ",
            "send the card in later_inputs.findings_card. A finding drawing on them, or saying nothing, is held privately ",
            "for AskRigor's owner and never published."))
      );
    }
    if (input.findings_card !== undefined && findingsOpen(options)) {
      const showing = quoteLocator(displayedProse(draft));
      // What a card may cite: studies validated or read as leads here (by
      // either of a PMID's identifiers), and videos audited or material here.
      const cardStudies = new Set<string>();
      for (const id of [...validatedSources, ...leadSources]) {
        const normalized = normalizeIdentifier(id);
        if (fileOnlySources.has(linkedPapers.identity(normalized))) continue;
        cardStudies.add(normalized);
        const doi = isPmid(normalized) ? pubmedDois.get(normalized) : undefined;
        if (doi !== undefined && doi !== "") cardStudies.add(doi);
      }
      // Video IDs are case-sensitive, so they are compared as given.
      const videoAudited = (id: string) => auditedAtAll.has(id);
      const zeroResultSearch: ResearchBehindContext["zeroResultSearch"] = ({ database, query, date_range: range }) =>
        verified.some((receipt) => {
          const { claims } = receipt;
          return uncontradictedZeroSearch(receipt) && text(claims.src) === database &&
            text(claims.q) === discoveryQueryDigest([query]) &&
            text(claims.dr) === (range === undefined ? "" : `${range.start}/${range.end}`);
        });
      findingsCard = findingsCardCheck(input.findings_card, {
        shown: (quote) => showing(quote).length > 0,
        studyAudited: auditedStudy,
        verified: (id) => auditedStudy(id) || cardStudies.has(normalizeIdentifier(id)) || videoAudited(id) ||
          materialVideos.includes(id),
        videoAudited,
        // Atlas phase 3: a card's figures are the answer's, its searches this call's, and a search that found nothing
        // is a sentence the answer declares as not found (and one it declares only so is a search that found nothing);
        // each compared exactly, the same in any language.
        answerFigures: input.binary_results ?? [],
        searched: (database, query, dateRange) => verified.some(({ kind, claims }) => kind === "literature_search" &&
          text(claims.src) === database && text(claims.q) === discoveryQueryDigest([query]) &&
          text(claims.dr) === (dateRange === undefined ? "" : `${dateRange.start}/${dateRange.end}`)),
        absenceStates: (quote) => absenceClaims.filter(({ quote: claimed }) => sameQuote(quote, claimed))
          .map(({ state }) => state),
        // Owner answer 252a: the research behind each finding and what people report, checked exactly: a line's source
        // is one of the finding's key sources, a thread was read here by a verified receipt, and the counts add up.
        researchBehind: {
          sameSource: (left, right) => normalizeIdentifier(left) === normalizeIdentifier(right),
          keySource: (source) => input.key_sources.some(({ id }) => normalizeIdentifier(id) === normalizeIdentifier(source)),
          threadRead: (url) => readThreadOf(url) !== undefined,
          // A link the reader was sent on from is the thread it read, so the two links count as one thread.
          comparableThread: (url) => readThreadOf(url) ?? comparableUrl(url),
          threadCapacity: (url) => threadCapacity(readsOf(url)),
          literatureSearched: (query) => verified.some(({ kind, claims }) => kind === "literature_search" &&
            text(claims.q) === discoveryQueryDigest([query])),
          zeroResultSearch
        }
      });
      if (findingsCard.status === "checked") {
        const work = input.findings_card.findings.map(({ sources, answer_quote: quote, forum_signal: signal }) =>
          verifiedWork(sources, quote, signal?.threads));
        // A bounded claim alone says nothing about the number of records returned. Sign the
        // narrower basis per finding, even when papers are also present at the time of checking.
        const findingsInCard = input.findings_card.findings;
        cardBases = work.map((evidence, index) => {
          const bases = basesOf(evidence);
          const finding = findingsInCard[index]!;
          if (bases.includes("bounded_absence") && finding.kind === "nothing_found" &&
            finding.direction === "descriptive" && finding.searches?.length && finding.searches.every(zeroResultSearch)) {
            bases.push("zero_record_search");
          }
          return bases;
        });
        // Owner answer 219b: a finding drawn from YouTube comments is held privately for the owner's review and never
        // published. Beside what the card itself shows (a video among its sources, community_checked, audited comments
        // behind it), that is the AI's declaration, in any language; once this call's receipts show comments were
        // read, a finding without one is held too, the safe direction, and a note asks for it. One declared false is
        // saved as before; a declaration of true holds its finding whether or not comments were read here.
        const heldOtherwise = (index: number) => heldByCardFields(findingsInCard[index]!, cardBases![index]) ||
          findingsInCard[index]!.draws_on_youtube_comments === true ||
          (commentsRead && findingsInCard[index]!.draws_on_youtube_comments === undefined);
        // Owner answer 221: a finding the meaning judge reads as resting on YouTube comments is held too, the safe
        // direction, whatever its declaration; it judges only when comments were read.
        const judged = options.meaningJudgment?.status === "ran" && commentsRead ? options.meaningJudgment.youtube : [];
        for (const { finding: number, rests, why } of judged) {
          const index = number - 1;
          if (!rests || index < 0 || index >= findingsInCard.length || heldOtherwise(index)) continue;
          judgeHeld.push(index);
          judgeNotes.push(`The meaning judge reads findings_card.findings[${index}] as resting on YouTube comments${because(why)}, ` +
            "so AskRigor holds it privately for its owner's review and never publishes it, " +
            (findingsInCard[index]!.draws_on_youtube_comments === false
              ? "though it declares draws_on_youtube_comments false. If it does draw on them, declare it true."
              : "as it would a finding declared to draw on them."));
        }
        heldFindings = findingsInCard.flatMap((_, index) => heldOtherwise(index) || judgeHeld.includes(index) ? [index] : []);
        const undeclared = findingsInCard.flatMap((finding, index) => commentsRead &&
          finding.draws_on_youtube_comments === undefined && !heldByCardFields(finding, cardBases![index]) ? [index] : []);
        if (undeclared.length > 0) {
          const one = undeclared.length === 1;
          notes.push(inputNote(`This research read YouTube comments, and ${joinNames(undeclared.map((index) =>
            `findings_card.findings[${index}]`))} ${one ? "does" : "do"} not say whether ${one ? "it draws" : "they draw"} ` +
            `on them, so AskRigor holds ${one ? "it" : "them"} privately for its owner's review and never publishes ` +
            `${one ? "it" : "them"}. Give each finding draws_on_youtube_comments: true when any part of it rests on what ` +
            "commenters wrote, false when none does. Send the whole card, with that field in each finding, in " +
            "later_inputs.findings_card, and check the answer again."));
        }
        // Owner answer 490a with 2b (10 Dec 2026): which findings state a safety claim the answer declares, for the save.
        // It is signed in the receipt only: nothing else in the result changes.
        const completeClaims = parsed.incompleteSafetyClaims ? undefined : input.safety_claims;
        safetyClaimFindings = safetyClaimTies(draft, findingsInCard, completeClaims);
        const beyond = cardBases.filter((bases) => bases.length > 0).length;
        // A checked card has declared whom its findings would help (findingsCardCheck).
        const scope = input.findings_card.public_value!.scope;
        findingsCard = { ...findingsCard, beyond_quick_answer: beyond, public_value: scope,
          ...(heldFindings.length === 0 ? {} : { held: heldFindings.map((index) => index + 1) }) };
        // Owner answer 252a: the published tool list is fixed (189a), so a result names the card's new fields when they
        // would show something: a finding citing a study gives no backing, or forum threads were read and no finding
        // gives a forum signal. A note only; nothing here holds the card or the answer back.
        const studyWithoutBacking = findingsInCard.some((finding) => finding.backing === undefined &&
          finding.sources.some((source) => !isYouTubeVideoId(source)));
        const signalMissing = communityThreads.size > 0 && findingsInCard.every(({ forum_signal: signal }) => signal === undefined);
        if (scope === "public" && (studyWithoutBacking || signalMissing)) notes.push(inputNote(RESEARCH_BEHIND_NOTE));
        // Owner answer 307b: a finding may link a YouTube video that the person named, and the save keeps the link only
        // for a video this call ties to the person: one their own words linked when the plain answer was registered for
        // this research target (the registration's receipt signs those IDs). Any other link is not signed, so it is not
        // stored, and a note says so. A video read with extract_youtube_video_claims no longer counts by itself: that
        // reading proves the video was read, not who gave it (Codex's review of 15 November 2026, finding 1). Nothing
        // here holds the card or the answer back.
        const registered = videosNamedAtRegistration(verified, options.plainAnswer?.account, targetDigest);
        const namedByPerson = (id: string) => registered.videos.has(id);
        namedVideoClaims = signedNamedVideos(input.findings_card, namedByPerson);
        const notVideos: string[] = [];
        const notNamed: string[] = [];
        findingsInCard.forEach(({ named_videos: links }, index) => (links ?? []).forEach((link, place) => {
          const id = namedVideoIdOf(link);
          if (id === undefined) notVideos.push(`findings_card.findings[${index}].named_videos[${place}]`);
          else if (!namedByPerson(id)) notNamed.push(`findings_card.findings[${index}].named_videos[${place}]`);
        }));
        if (notVideos.length > 0) {
          notes.push(inputNote(`${joinNames(notVideos)} ${notVideos.length === 1 ? "is" : "are"} not stored: a named ` +
            "video is the address of a video's own page on youtube.com or youtu.be, as the person gave it."));
        }
        if (notNamed.length > 0) {
          notes.push(inputNote(`${joinNames(notNamed)} ${notNamed.length === 1 ? "is" : "are"} not stored: AskRigor ` +
            "keeps a video's link only when the person's own words, passed on in later_inputs.asked when the plain " +
            "answer was registered for this research target, link it. " + (registered.wordsPassedOn
            ? "The words passed on with the latest registration link no such video; if the person named it in a later " +
              "message, register the plain answer again with all their messages in later_inputs.asked."
            : "No words of the person were passed on with that registration: register it again with them in " +
              "later_inputs.asked.") +
            " A video found through AskRigor's YouTube tools is never linked."));
        }
        const linkable = registered.videos.size > 0;
        if (scope === "public" && linkable && findingsInCard.every(({ named_videos: links }) => (links ?? []).length === 0)) {
          notes.push(inputNote(NAMED_VIDEOS_NOTE));
        }
        // A paid private answer offers the save only when a finding rests on such work, which the offer names with
        // this call's counts; without one there is no offer line, and the receipt still signs the card, so the user
        // can still ask for the save. Owner answer 156a (2026-10-22): findings declared personal only are never
        // offered, and so neither is this research's map, which is offered only in the same sentence as the card
        // (143a). The receipt still signs the card, so save_research_findings refuses it by its signed declaration.
        if (options.findings === "offer" && beyond > 0 && scope === "public" && !cardSavingOff) {
          // Owner answer 143a: on the connector the offer's one sentence also asks to file this research's map, unless
          // one was filed already, so one yes saves the card and files the map.
          mapOffered = options.researchMap?.mode === "offer" && !mapFiled;
          saveOfferCaveat = mapOffered ? findingsAndMapSaveOffer(countWork(work)) : findingsSaveOffer(countWork(work));
          caveats.push(saveOfferCaveat);
          asWritten.add(saveOfferCaveat);
        }
      }
    }
    // Whether the research confirmed, corrected or qualified each claim, or did not check it, is the model's
    // declaration, in any language. What is checked exactly: every claim has one entry, a change quotes the answer's
    // sentence stating it, and what backs it is work this call's receipts and declarations show, as for a findings card.
    if (plainAnswer?.status === "registered") {
      const registered = plainAnswer.claims;
      const count = registered.length === 1 ? "1 claim" : `${registered.length} claims`;
      const comparison = input.plain_answer_comparison;
      // Owner answer 217b: with the account's note on, a comparison that is missing or leaves a claim out holds the
      // answer back, so the note always shows. With the note off, the account chose not to see it, so it stays a note.
      const noteOn = options.plainAnswer?.note !== false;
      if (comparison === undefined) {
        missingDeclaration = true;
        if (noteOn) {
          addBlockingStep("plain_answer_comparison", "declaration", joinRules(joinRules(joinRules(joinRules(rule`Give plain_answer_comparison: for each of the ${count} of the plain answer registered `, rule`before this research, copied exactly as manage_research_access listed it, with outcome: ${PLAIN_ANSWER_OUTCOMES.join(", ")}. `), "A confirmation, correction or qualification also gives the "), "answer's sentence stating it (answer_quote) and what backs it (sources). The answer then ends with the note "), "comparing the two, which the panel also shows."));
        } else {
          addStep("declaration", joinRules(joinRules(joinRules(joinRules(rule`Give plain_answer_comparison: for each of the ${count} of the plain answer registered `, rule`before this research, copied exactly as manage_research_access listed it, with outcome: ${PLAIN_ANSWER_OUTCOMES.join(", ")}. `), "A confirmation, correction or qualification also gives the "), "answer's sentence stating it (answer_quote) and what backs it (sources). Without that field, leave the "), "plain answer's research_receipt out of receipts: the answer then ends without the note."));
        }
      } else {
        // Registered claim number -> the entry giving it, and what the research found for it.
        const entryFor = new Map<number, number>();
        const found = new Map<number, ComparedClaim>();
        const usedQuotes: Array<{ quote: string; index: number }> = [];
        const showingComparison = quoteLocator(displayedProse(draft));
        // Owner answer 210b: a forum thread this call declares it read can back a claim about what people report. Which
        // claims those are is the model's declaration; the note names the threads, as its own reading, since AskRigor
        // can confirm that a Reddit thread exists but not what it says.
        const threadsRead = new Map<string, { url: string; title?: string | undefined; readHere: boolean }>();
        for (const search of input.community_searches ?? []) {
          if (search.platform === "review_site") continue;
          for (const thread of search.threads_read) threadsRead.set(comparableUrl(thread.url), { ...thread,
            readHere: communityReadUrls.has(forumThreadDigest(thread.url)) });
        }
        const closing = options.closingComparison === true;
        const comparisonIds = (source: string) => comparisonPapersById.identifiers(normalizeIdentifier(source)).sort();
        // Count each paper at the deepest reading signed for its identifiers. A shared page can link to several papers.
        const comparisonReadingCounts = (sources: readonly string[]) => {
          const seen = new Set<string>();
          const counts = { studies: 0, fullTexts: 0, abstracts: 0 };
          for (const source of sources) {
            const id = normalizeIdentifier(source);
            if (!isDoi(id) && !isPmid(id) && !isPmcid(id) && !auditedStudy(source)) continue;
            const linkIds = comparisonIds(source);
            const key = linkIds[0]!;
            if (seen.has(key)) continue;
            seen.add(key);
            const shown = receiptReadings(paperReceipts({ linkIds }), false);
            if (shown.has("full_text_audited") || shown.has("search_copy_audited")) counts.studies += 1;
            else if (shown.has("full_text_read") || shown.has("search_copy_read")) counts.fullTexts += 1;
            else if (shown.has("abstract_only")) counts.abstracts += 1;
          }
          return counts;
        };
        // Use the same source order and receipt links as before when looking up a comparison's sentence.
        const comparisonQuotePapers = (sources: readonly string[]) => {
          const seen = new Set<string>();
          const counted = new Set<string>();
          const paperList: ComparisonSentenceRequest["papers"][number][] = [];
          for (const source of sources) {
            const id = normalizeIdentifier(source);
            if (!isDoi(id) && !isPmid(id) && !isPmcid(id)) continue;
            const links = sourceLinks(source);
            const shown = receiptReadings(paperReceipts(links), false);
            if (!auditedStudy(source) && !shown.has("full_text_read") && !shown.has("search_copy_read") &&
              !shown.has("abstract_only")) continue;
            counted.add(source);
            const key = paperKey(source);
            if (seen.has(key)) continue;
            seen.add(key);
            const receipts = quoteCandidates(links);
            paperList.push({ source,
              handles: [...new Set(receipts.flatMap(({ kind, claims }) =>
                SOURCE_TEXT_KINDS.has(kind) && text(claims.handle) !== "" ? [text(claims.handle)] : []))],
              pmids: [...new Set([...(isPmid(id) ? [id] : []),
                ...receipts.flatMap(({ claims }) => text(claims.pmid) === "" ? [] : [text(claims.pmid)])])] });
          }
          return { counted, papers: paperList };
        };
        // How the note names one of a point's papers: by the answer's label and its identifier, as a limit does.
        const paperName = (source: string): string => {
          const key = input.key_sources.find(({ id }) => normalizeIdentifier(id) === normalizeIdentifier(source));
          const label = key?.answer_marker;
          const id = key?.id ?? normalizeIdentifier(source);
          return label === undefined || label.toLowerCase() === id.toLowerCase() ? id : `"${label}" (${id})`;
        };
        // The entries resting on a study that give no sentence, for one note.
        const withoutSentence: number[] = [];
        for (const [index, entry] of comparison.entries()) {
          const at = `plain_answer_comparison[${index}]`;
          const number = registered.indexOf(plainAnswerClaimDigest(entry.claim));
          if (number < 0) {
            addStep("declaration", joinRules(rule`${at}.claim is not one of the ${count} of the plain answer registered before this `, "research: copy it exactly as manage_research_access listed it."));
            continue;
          }
          const earlier = entryFor.get(number);
          if (earlier !== undefined) {
            addStep("declaration", rule`${at} gives the same claim as plain_answer_comparison[${earlier}]: give each claim one entry.`);
            continue;
          }
          entryFor.set(number, index);
          if (entry.outcome === "not_checked") {
            found.set(number, { claim: entry.claim, outcome: entry.outcome });
            continue;
          }
          const sources = entry.sources ?? [];
          const threads = [...new Map(sources.flatMap((source) => {
            const key = comparableUrl(source);
            const thread = threadsRead.get(key);
            return thread === undefined ? [] : [[key, thread] as const];
          })).values()];
          // Owner answer 416a: where its switch holds, a study read here without an audit backs a point too.
          const studies = closing ? comparisonQuotePapers(sources) : undefined;
          const unbacked = sources.filter((source) => !auditedStudy(source) && studies?.counted.has(source) !== true &&
            !commentVideos.has(source) && !threadsRead.has(comparableUrl(source)));
          if (unbacked.length > 0) {
            addStep("declaration", closing
              ? joinRules(rule`${at}.sources lists ${unbacked.join(", ")}, which no reading, comment audit or `,
                "forum read passed here covers: list studies read here (DOI, PMID or PMCID: audited in full text, read in ",
                "full, or read as an abstract in their PubMed record), videos whose comments were read here (video ID) and ",
                "forum threads read here (the link threads_read gives), or leave sources out. A report or web page doesn't count.")
              : joinRules(joinRules(rule`${at}.sources lists ${unbacked.join(", ")}, which no full-text method audit or comment `, "audit passed here covers and no community_searches threads_read declares: list studies audited in full text here (DOI, PMID or PMCID), videos whose "), "comments were read here (video ID) and forum threads read here (the link threads_read gives), or leave sources out."));
          }
          const work = verifiedWork(sources, entry.answer_quote);
          const workBacked = basesOf(work).length > 0;
          const backed = workBacked || threads.length > 0 || (studies?.counted.size ?? 0) > 0;
          // Owner answer 210b: a claim that cannot be shown as declared goes in the note as not checked, with the step
          // that would show it, and the note stays. Only a claim left out holds the note back, as no text of it is kept.
          let shown = true;
          const notShown = (step: RuleInput): void => {
            shown = false;
            addStep("declaration", joinRules(rule`${step}`, " Until then, the note says the research claims to have checked this claim but did not show what backs it."));
          };
          if (entry.answer_quote === undefined) {
            notShown(rule`${at} is ${entry.outcome} without answer_quote: copy the answer's own sentence for this item from answer_draft.`);
          } else {
            if (showingComparison(entry.answer_quote).length === 0) notShown(rule`${at}.answer_quote gives text the answer does not show: copy each sentence exactly from answer_draft.`);
            const reused = usedQuotes.find(({ quote }) => sameQuote(quote, entry.answer_quote!));
            if (reused !== undefined) notShown(rule`${at}.answer_quote repeats plain_answer_comparison[${reused.index}].answer_quote: one quote backs only one item.`);
            usedQuotes.push({ quote: entry.answer_quote, index });
            if (entry.answer_quote.trimEnd().endsWith(":")) notShown(rule`${at}.answer_quote ends with a colon: give the answer's sentence for this item, rather than its lead-in.`);
            // A correction names what backs it, as a confirmation or qualification does: #394's run printed an unbacked
            // first-turn correction as the research's (l32-negative-controls). A first-turn plain answer was never
            // shown, so its correction is not one the corrections field declares, and the step doesn't ask for that.
            if (!backed) {
              notShown(joinRules(joinRules(joinRules(rule`${at} is ${entry.outcome} with nothing behind it that a quick answer could not have: give `, closing
                ? "in sources a study read here (audited in full text, read in full, or read as an abstract in its PubMed record), a video whose comments were read here or, for a claim about "
                : "in sources a study audited in full text here, a video whose comments were read here or, for a claim about "), "what people report, a forum thread read here (the link community_searches threads_read gives), or quote as "), firstTurn
                ? "answer_quote a sentence that absence_claims also declares."
                : "answer_quote a sentence that absence_claims or corrections (with by_user false) also declare."));
            }
          }
          if (shown) creditedComparison.add(index);
          // Owner answer 416a: the paper's sentence the entry gives, as looked up after this check's earlier pass; shown in
          // the note only when found. Each one not shown is a note for the AI, as is a point resting on a study with none;
          // with the account's note off, nothing shows a sentence, so none is asked about.
          let sentence: ShownSentence | undefined;
          const given = closing ? entry.source_sentence : undefined;
          const tell = (note: string, lookedUp: boolean): void => {
            if (noteOn && !notes.includes(note)) notes.push(lookedUp ? checkedBy("passing", note) : note);
          };
          if (studies !== undefined && shown) {
            const lookup = options.comparisonSentenceLookups?.find((looked) => looked.entry === index);
            if (explorer !== undefined && noteOn) {
              for (const source of studies.counted) explorer.comparisonPapers.set(source, paperName(source));
              if (lookup !== undefined) {
                const source = lookup.source ?? studies.papers[0]?.source;
                if (source !== undefined) explorer.comparisonQuotes.push({ source, lookup,
                  match: given !== undefined && lookup.outcome === "found" && lookup.text !== undefined
                    ? { kind: "comparison", number: number + plainAnswer.first, text: lookup.text, section: lookup.section }
                    : undefined,
                });
              }
            }
            if (studies.papers.length === 0) {
              if (given !== undefined) tell(sentenceWithoutStudyNote(at), false);
            } else if (given === undefined) {
              withoutSentence.push(index);
            } else if (lookup?.outcome === "found" && lookup.text !== undefined) {
              sentence = { sentence: given, text: lookup.text, paper: paperName(lookup.source ?? studies.papers[0]!.source) };
              if (!ownTextSentence(sentence)) tell(sentenceInSuppliedCopyNote(at, entry.outcome), true);
            } else if (lookup !== undefined) {
              tell(inputNote(comparisonSentenceNote(at, entry.outcome, lookup,
                joinNames(studies.papers.map(({ source }) => paperName(source))))), true);
            }
          }
          const read = closing && shown ? comparisonReadingCounts(sources) : undefined;
          const auditCount = read?.studies ?? new Set(sources.filter(auditedStudy).map((source) => comparisonIds(source)[0]!)).size;
          found.set(number, !shown ? { claim: entry.claim, outcome: "not_checked", saidChecked: true } : {
            claim: entry.claim, outcome: entry.outcome,
            ...(options.meaningJudgment?.status === "ran" &&
              options.meaningJudgment.comparison.some(({ item, backed }) => item === index + 1 && !backed)
              ? { judgeDoubted: true } : {}),
            ...(entry.answer_quote === undefined ? {} : { quote: entry.answer_quote }),
            ...(workBacked || auditCount > 0 ? { work: { ...countWork([work]), studies: auditCount } } : {}),
            ...(threads.length > 0 ? { threads } : {}),
            ...(studies === undefined || read === undefined ? {} : { read, papers: studies.papers.length,
              ...(sentence === undefined ? {} : { sentence }) })
          });
          // A point resting on a study whose sentence can be looked up once this check passes (owner answer 416a).
          if (studies !== undefined && shown && given !== undefined && studies.papers.length > 0) {
            comparisonSentenceRequests.push({ entry: index, sentence: given, papers: studies.papers });
          }
        }
        if (noteOn && withoutSentence.length > 0) notes.push(inputNote(sentenceMissingNote(withoutSentence)));
        const left = registered.flatMap((_, number) => entryFor.has(number) ? [] : [number + plainAnswer.first]);
        if (left.length > 0) {
          const leftOut = joinRules(joinRules(joinRules(rule`plain_answer_comparison leaves out ${left.length === 1 ? rule`claim` : rule`claims`} `, rule`${joinNames(left.map(String))} of the plain answer registered before this research, as `), "manage_research_access numbered them: give each, copied exactly, "), rule`with outcome: ${PLAIN_ANSWER_OUTCOMES.join(", ")}.`);
          if (noteOn) addBlockingStep("plain_answer_comparison", "declaration", leftOut);
          else addStep("declaration", leftOut);
        } else {
          compared = registered.map((_, number) => found.get(number)!);
        }
      }
    }
    const lanes: AnswerLane[] = [
      ...(findings === undefined || commentVideos.size === 0 ? [] : [{
        name: "the YouTube comments",
        field: "community_findings",
        findings: YOUTUBE_LANE_FINDINGS,
        quotes: findings.answer_quotes === undefined ? [] : [findings.answer_quotes]
      }]),
      ...communitiesRead.map((community): AnswerLane => ({
        name: community.name,
        field: "its community_searches entry",
        findings: COMMUNITY_FINDINGS,
        quotes: community.quotes,
        urls: community.urls
      }))
    ];
    // A statement taken back earlier in this conversation stays out of the answer, unless a caveat of this check holds it: the
    // caveat stays, so a correction cannot take it back (the 22 Oct regression o354 continue).
    for (const statement of carried?.retracted ?? []) {
      if (retractedStatementShown(draft, statement, (input.corrections ?? []).map(({ change }) => change))) {
        addBlockingStep("retractions", "carried_state", rule`The answer repeats a statement taken back earlier in this conversation: ${JSON.stringify(statement)}. Leave it out.`);
      }
    }
    // On a conversation's first turn the user has seen no answer yet, so a claim of the plain answer registered before
    // the research was never shown as one; plain_answer_comparison records what the research changed in it (the 23 Oct
    // regressions l26, l48 and l49 author reply "corrected" it, and l48 asked the user to approve a bug report about it).
    if (plainAnswer?.status === "registered" && firstTurn) {
      for (const [index, { retracted }] of (input.corrections ?? []).entries()) {
        if (plainAnswer.claims.includes(plainAnswerClaimDigest(retracted))) {
          addStep("declaration", joinRules(joinRules(rule`corrections[${index}] takes back a claim of the plain answer written before this `, "research, which the user has not been shown: leave it out of corrections; plain_answer_comparison records "), "what the research changed."));
        }
      }
    }
    addStep("answer_draft", ...answerDraftProblems(draft, {
      videoIds: [...new Set([...discovered, ...auditedAtAll])],
      protocolNames: new Set([...(options.protocolNames ?? [])].filter((name) => !(input.corrections ?? []).some(({ by_user, report, preventing_rule }) => by_user === true && report !== undefined && preventing_rule === name && options.protocolElements?.has(name)))),
      caveats,
      lanes,
      absenceQuotes: absenceClaims.map(({ quote }) => quote),
      scaleResults: input.scale_results ?? [],
      binaryResults: input.binary_results ?? [],
      declaredQuotes: [
        ...(input.reader_dismissed ?? []).map(({ quote }, index) => ({ at: `reader_dismissed[${index}]`, quote })),
        ...(input.comparison_claims ?? []).map(({ quote }, index) => ({ at: `comparison_claims[${index}]`, quote })),
        // A class researched is shown in the answer by the sentence on what its search found.
        ...optionClasses.flatMap(({ state, answer_quote: quote }, index) => state === "researched" && quote !== undefined
          ? [{ at: `option_classes[${index}].answer_quote`, quote }] : []),
        // So is a lead from people's reports searched in studies, by its sentence on what the search found.
        ...communityLeads.flatMap(({ state, answer_quote: quote }, index) =>
          state === "searched" && quote !== undefined && !repeatedLeads.has(index)
            ? [{ at: `${leadAt(index)}.answer_quote`, quote }] : []),
        // A number needed to treat is shown with its harms, by the sentence the entry copies as harms_quote. Given without
        // one, harms_quote is still the answer's own sentence, so it is checked the same way (the owner regressions on
        // #412's build, judged 6 Nov 2026: o356-ssris-years passed with a harms_quote its answer no longer showed).
        ...(input.binary_results ?? []).flatMap(({ quote, harms_quote: harms }, index) => [
          { at: `binary_results[${index}]`, quote },
          ...(harms === undefined ? [] : [{ at: `binary_results[${index}].harms_quote`, quote: harms }])
        ]),
        ...(input.safety_claims ?? []).map(({ quote }, index) => ({ at: `safety_claims[${index}]`, quote })),
        // Each declared safety limit is said in the answer, by the sentence its entry copies (promise P69).
        ...(safetyLimits?.quotes ?? []),
        // So is each family the open discovery search turned up and followed up by name (AskRigor#527).
        ...openDiscovery.quotes,
        // A harm the screen found is shown in the answer by the sentence the entry copies.
        ...harmScreen.flatMap(({ state, answer_quote: quote }, index) =>
          (state === "label_warning" || state === "reported_signal") && quote !== undefined
            ? [{ at: `harm_screen[${index}].answer_quote`, quote }] : []),
        ...(input.mechanism_claims ?? []).map(({ quote }, index) => ({ at: `mechanism_claims[${index}]`, quote })),
        ...(input.recommendations ?? []).map(({ quote }, index) => ({ at: `recommendations[${index}]`, quote })),
        ...(input.proposed_tests ?? []).flatMap(({ quote, difference }, index) => [
          { at: `proposed_tests[${index}]`, quote },
          ...(difference === undefined ? [] : [{ at: `proposed_tests[${index}].difference`, quote: difference }])
        ]),
        ...(input.corrections ?? []).flatMap(({ report }, index) => report === undefined ? [] :
          [{ at: `corrections[${index}].report`, quote: report }]),
        ...(input.corrections ?? []).map(({ change }, index) => ({ at: `corrections[${index}].change`, quote: change }))
      ],
      corrections: input.corrections ?? [],
      blockingProblem: (blockingRule, problem) => addBlockingStep(blockingRule, "answer_draft", problem),
      communityNames: [...(input.community_searches ?? []).map(({ community }) => community),
        ...(input.principal_communities ?? []).map(({ name }) => name)],
      keyTerms: input.key_terms ?? [],
      labPreparationQuotes: input.lab_preparation?.status === "covered" ? input.lab_preparation.answer_quotes ?? [] : [],
      missingDeclaration: () => { missingDeclaration = true; },
      ...(input.answer_language === undefined ? {} : { answerLanguage: input.answer_language }),
      renderings: input.caveat_renderings ?? []
    }));
  }

  if (missingDeclaration) {
    const current = toolListVersionOrUndefined(options.toolListVersion);
    const declared = toolListVersionOrUndefined(input.tool_list_version);
    if (current === undefined || declared === undefined) addStep("tool_list", TOOL_LIST_REFRESH_RULE);
    else if (declared !== current) addStep("tool_list", toolListNoticeRule(declared, current, options.plainGuidance === true)!);
  }

  // Stage 1 of enforcing HRP: a second-reading finding the writer dismissed is still a finding, disputed with its reason
  // ("the writer replied" is not "it was fixed").
  const secondReading = checkSecondReading(input, options.secondReading, stepSink(addStep, "second_reading"),
    options.findingsLedger === undefined ? undefined : (step, reason) => observedSteps.push({ kind: "second_reading",
      text: ruleText(step), rule: step, disputed: reason }));

  // A coverage receipt records intended searches, not a change in the research records.
  const evidenceReceipts = verified.filter(({ kind }) => kind !== "finalization" && kind !== "research_map" &&
    kind !== "research_coverage");
  const receiptValue = ({ kind, claims }: VerifiedReceipt): string => JSON.stringify([kind,
    Object.fromEntries(Object.entries(claims).filter(([field]) => field !== "t" && field !== "handle"))]);
  const accessRecords = evidenceReceipts.filter(({ kind, claims }) =>
    kind === "full_text_lead" || kind === "full_text_route_failure" || kind === "forum_page_unread" ||
    kind === "youtube_video_unread" || claims.h === "format_changed" || claims.access === "rate_limited" ||
    Number(text(claims.rl)) > 0 || claims.state === "completed_with_access_boundary");
  const transportOnly = new Set(["receipts", "answer_draft", "round_token", "carried_state", "findings_ledger"]);
  // The last look at the answer's own warning signs (warning-sign-look.ts; the owner, chat, 31 Dec 2026), while its
  // switch holds for the call. It is none of FINAL_CHECK_BLOCKING_RULES and judges nothing in the answer, so it does
  // not pass their admission point and is no finding for the ledger. Whether an answer names a warning sign is the
  // AI's to declare, never read here.
  // The look is due at a turn's first check of a draft: not of an answer that is the emergency warning itself, of
  // research declared outside health and safety, of a call without a draft, or of a card-only retry; and not once
  // the turn's round token says it is settled, so the look cannot hold an answer back twice. It is due while
  // authorized research is still pending too: that interim check lets the checked draft go out "without another
  // check" if it still holds (FULL_RESEARCH_CONTINUE), so a look kept for a later check might never come.
  const lookDeclared = options.warningSignLook === true ? readWarningSignLook(input.warning_sign_look) : undefined;
  const lookSettledBefore = warningSignLookSettledBefore(callRound);
  const lookDue = lookDeclared !== undefined && !lookSettledBefore && Boolean(draft) && !emergency &&
    !outsideHealth && options.cardOnlyRetry !== true;
  // Where it is due, only one of the two fixed words settles it without the step: entries that come before the step
  // was given were written without the rule text, so that call gets the step too, once. The step travels with the
  // check's other steps and is never a round of its own: a call it alone holds back is not counted, with the
  // checked-draft panel on too, whose count of passing checks is otherwise kept (lookOnly below; the review of 31 Dec
  // 2026). It is not given in the turn's last round, where it would stop the check or stand among what the check
  // could not do.
  const lookRound = Math.max(1, (callRound.previous?.n ?? 0) +
    ((options.checkedDraftPanelAnswer === true && !options.cardOnlyRetry) || checkSteps.length > 0 ? 1 : 0));
  const askWarningSignLook = lookDue && lookDeclared?.fixedWord !== true && lookRound < CHECK_ROUND_LIMIT;
  if (askWarningSignLook) {
    const look = joinRules(WARNING_SIGN_LOOK_STEP);
    checkSteps.push({ kind: "declaration", text: ruleText(look), rule: ruleParts(look), repair: "correct_call_inputs" });
  }
  // After the step was given, a value that cannot be read is said once in a note; nothing is asked again.
  if (lookDeclared?.came === true && !lookDeclared.readable && lookSettledBefore) {
    notes.push(inputNote(checkedBy("call", WARNING_SIGN_LOOK_NOT_READ)));
  }
  // The trial must not create unlimited passing rewrites. A subsequent check after round ten cannot present a new
  // checked answer, even if no ordinary rule would block it. The legacy round counting remains untouched.
  if (options.checkedDraftPanelAnswer === true && !options.cardOnlyRetry && (callRound.previous?.n ?? 0) >= CHECK_ROUND_LIMIT) {
    const stop = rule`The panel trial reached the check-round limit: this later draft is not checked.`;
    // At the round limit the tracker always stops, so this internal repair label is never returned.
    checkSteps.push({ kind: "answer_draft", text: ruleText(stop), rule: ruleParts(stop), repair: "correct_call_inputs" });
  }
  // Caller-declared advisory feedback is not a research input to the stopping check.
  const comparison = compareCheckRound(callRound, options.secret, checkSteps, {
    ...(options.plainAnswer === undefined ? {} : { account: options.plainAnswer.account }),
    draft: input.answer_draft,
    research_records: {
      verified: [...new Set(evidenceReceipts.map(receiptValue))].sort(),
      rejected: [...rejected, ...offTarget].map(({ reason }) => reason).sort()
    },
    declarations: Object.fromEntries(Object.entries(input).filter(([name]) => !transportOnly.has(name) && name !== "effect_review")),
    limits,
    access: accessRecords.map(receiptValue)
  });

  // Owner answer 172a: at most ten rounds in a turn, and a step that comes back unchanged three rounds running is no
  // longer asked for. The steps left stay in next_steps; a stopped check has none, and says why in `stopped`.
  const lookOnly = askWarningSignLook && checkSteps.length === 1;
  const checkRound = advanceCheckRound(
    checkSteps,
    {
      ...roundOptions,
      skipFollowUp: options.skipFollowUp,
      call: callRound,
      countRound: !lookOnly &&
        ((options.checkedDraftPanelAnswer === true && !options.cardOnlyRetry) || checkSteps.length > 0),
      ...(options.checkedDraftPanelAnswer === true && !fullResearchPending && draft ? { panelAnswer: true } : {}),
      comparison: comparison.comparison,
      ...(fullResearchPending ? { fullResearch: { scope: fullResearchScope, pending: [...pendingKeys] } } : {}),
      ...(askWarningSignLook || (lookDue && lookDeclared?.fixedWord === true) ? { lookSettled: true } : {})
    }
  );
  if (checkRound?.status === "stopped") {
    caveats.push(COMPLETE_CHECKS_TIP);
    asWritten.add(COMPLETE_CHECKS_TIP);

  }
  const roundOpen = checkRound?.status === "open" ? checkRound.open : [];
  // Every step this check leaves open, asked for or not, for the carried state's open kinds.
  const openSteps: CheckStep[] = checkRound === undefined ? []
    : checkRound.status === "open" ? [...checkRound.open, ...checkRound.stuck]
      : [...checkRound.couldNot, ...checkRound.nextTurn];
  if (checkRound !== undefined) {
    nextSteps.splice(0, nextSteps.length, ...roundOpen.map(({ text }) => text));
    stepKinds.splice(0, stepKinds.length, ...roundOpen.map(({ kind }) => kind));
  }
  const funding = checkStudyFunding({
    sources: input.key_sources.map((source, index) => {
        // Use exact paper identifiers: a page can host more than one paper.
        const receipts = paperReceipts({ linkIds: keyLinks[index]!.linkIds });
        const reads = receipts.filter(({ kind }) => SOURCE_TEXT_KINDS.has(kind));
        return { id: source.id, name: keySourceName(source).text, status: source.funding, quote: source.funding_quote,
          userFile: userFileReadings.has(index),
          fullRead: !fileOnlySources.has(linkedPapers.identity(source.id)) &&
            (source.read_depth === "full_text_read" || source.read_depth === "full_text_audited"),
          handles: [...new Set(reads.map(({ claims }) => text(claims.handle)).filter(Boolean))] };
      }),
    recommendations: input.funding_recommendations,
    isForumThread: threadReadHere,
    normalizeId: normalizeIdentifier,
    textOf: options.fundingText,
    registrySearchPassed: (registry, query) => {
      const digest = trialRegistryQueryDigest(query);
      return verified.some(({ kind, claims }) =>
        kind === "literature_search" && claims.src === registry && claims.qe === digest);
    },
  });
  for (const note of funding.notes) notes.push(inputNote(note));
  for (const limit of funding.limits) requireLimit(limit);

  const status = checkRound?.status === "stopped"
    ? "stopped"
    : nextSteps.length > 0
      ? "not_ready"
      : limits.length > 0
        ? "ready_with_limits"
        : "ready";
  const passed = status === "ready" || status === "ready_with_limits";
  // Limits stay in limits under every status; caveats holds only sentences the answer shows as written.
  const materialLimits = limits.filter((limit) => !asWritten.has(limit) && !isFundingLimit(limit));
  if (passed && draft !== undefined && materialLimits.length >= 3) {
    // Exact copying only: retain wording, case and punctuation apart from straight/curly quotes and whitespace.
    const normalizeCopy = (text: string): string => text.replace(/[\u2018\u2019]/gu, "'")
      .replace(/[\u201C\u201D]/gu, '"').replace(/\s+/gu, " ").trim();
    const normalizedDraft = normalizeCopy(draft);
    const repeated = materialLimits.filter((limit) => normalizedDraft.includes(normalizeCopy(limit))).length;
    // The note comes with a passing check, whose answer goes out as checked, so it asks for the check again (the
    // regression run on #389's build: o356-dropout-nausea and q136-weak-lead edited after the check instead).
    // After a pass that followed a pass in this turn, the turn's last check, the change asks for no further call.
    if (repeated >= 3) notes.push(checkedBy("passing", `The draft repeats ${repeated} of the panel's limits word ` +
      "for word; in apps that show AskRigor's panel, it lists every limit beneath the answer. Keep only those that change what this person " +
      `should believe or do, in your own words, ${passedEarlierThisTurn && options.checkedDraftPanelAnswer !== true ? "with no further check in this turn"
        : "and call finalize_research again with the changed draft"}.`));
  }
  // Owner answer 237a: each line's quotes are looked up once the check passes, in the text its key source's verified
  // receipts name, and what came of it goes to the AI as notes, and to the panel. None of it holds the answer back.
  const sourceLines = input.source_lines ?? [];
  // The page a web address was read as here, by its verified forum_thread_read receipts (the address compared as a
  // thread's link is), with the digest of its text each read signed (`tx`). The page reader reads https alone, so an
  // address given as http was read so. Reddit's own reader signs no page, and an address that names a paper is the
  // paper's (the review of #521, F1): its words are never a web page's.
  const webPageRead = (address: string): NewsWebPage | undefined => {
    if (!/^https?:\/\//iu.test(address.trim()) || addressNamesPaper(address)) return undefined;
    const read = readsOf(address);
    return read?.reader !== "page" || read.texts.size === 0 ? undefined
      : { url: address.trim().replace(/^http:/iu, "https:"), texts: [...read.texts] };
  };
  // Where a quote said to come from a source may be looked up: the texts its key source's verified receipts name. For the
  // news card's lines alone (`webPages`), also the page a key source that is a web address was read as, when no receipt
  // of a paper names it.
  const quoteRequest = (source: string, line: number, webPages = false): NewsLineRequest => {
    const key = input.key_sources.find(({ id }) => normalizeIdentifier(id) === normalizeIdentifier(source));
    const receipts = key === undefined ? [] : quoteCandidates(sourceLinks(key.id));
    const handles = [...new Set(receipts.flatMap(({ kind, claims }) =>
      SOURCE_TEXT_KINDS.has(kind) && text(claims.handle) !== "" ? [text(claims.handle)] : []))];
    const pmids = [...new Set([...(key !== undefined && isPmid(normalizeIdentifier(key.id)) ? [normalizeIdentifier(key.id)] : []),
      ...receipts.flatMap(({ claims }) => text(claims.pmid) === "" ? [] : [text(claims.pmid)])])];
    const page = !webPages || key === undefined || receipts.length > 0 ? undefined : webPageRead(key.id);
    return { line, keySource: key !== undefined, handles, pmids, ...(page === undefined ? {} : { page }) };
  };
  const sourceLineRequests: SourceLineRequest[] = sourceLines.map(({ source }, line) => quoteRequest(source, line));
  // Owner answer 252a: a checked card's backing lines are looked up the same way, once the check passes; what came of
  // it is signed into the finalization receipt, so the save keeps only quotes found word for word.
  const backingLines = findingsCard.status === "checked" && input.findings_card !== undefined
    ? input.findings_card.findings.flatMap((finding, index) => (finding.backing ?? []).map((line, place) =>
      ({ finding: index, line: place, source: line.source, sentence: line.sentence, conclusion: line.conclusion })))
    : [];
  const backingRequests: SourceLineRequest[] = backingLines.map(({ source }, line) => quoteRequest(source, line));
  // Atlas news, stage 1: the news card's backing lines are looked up the same way, once the check passes.
  const newsLines = options.newsCard?.card.backing ?? [];
  const newsRequests: NewsLineRequest[] = newsLines.map(({ source }, line) => quoteRequest(source, line, true));
  const backingLookups = options.backingLookups ?? [];
  const backingItems: Array<{ item: string; full: boolean; notes: string[]; passages: string[];
    objected?: Map<string, string[]> }> = [];
  for (const { finding, line, lookup } of backingLookups) {
    const given = notes.length;
    const missing = [
      ...(lookup.sentence === "not_found" ? ["sentence" as const] : []),
      ...(lookup.conclusion === "not_found" ? ["conclusion" as const] : [])
    ];
    const at = `findings_card.findings[${finding}].backing[${line}]`;
    let missingNote: string | undefined;
    if (missing.length > 0) {
      missingNote = `The ${missing.join(" and the ")} of ${at} ` +
        `${missing.length === 1 ? "isn't" : "aren't"} in the text AskRigor fetched, so the Atlas won't show it. Copy ` +
        "each whole and exactly, in the paper's language.";
      notes.push(checkedBy("backing_lines", missingNote));
    } else if (lookup.text === "search_copy" || lookup.text === "library_copy") {
      notes.push(checkedBy("backing_lines", `The quotes of ${at} were found only in ${lookup.text === "search_copy"
        ? "the copy the AI supplied" : "the owner's library copy"}, which the Atlas never quotes; a quote found in a ` +
        "full text AskRigor fetched itself or a PubMed abstract is shown."));
    }
    const backed = backingLines.find((backing) => backing.finding === finding && backing.line === line);
    backingItems.push({ item: backed === undefined ? findingItem("backing_lines", at)
      : findingItem("backing_lines", normalizeIdentifier(backed.source), backed.sentence, backed.conclusion ?? ""),
    full: !cutShort(lookup.reason), notes: notes.slice(given),
    passages: backed === undefined ? [] : [backed.sentence, ...backed.conclusion === undefined ? []
      : [backed.conclusion]],
    // The quotes not found, which alone that note objects to.
    ...(backed === undefined || missingNote === undefined ? {} : { objected: new Map([[missingNote,
      missing.flatMap((quote) => quote === "sentence" ? [backed.sentence] : backed.conclusion === undefined ? []
        : [backed.conclusion])]]) }) });
  }
  if (options.findingsLedger !== undefined) lineItems("backing_lines", backingItems);
  const sourceLineChecks = passed && draft !== undefined ? (options.sourceLineLookups ?? []).flatMap((lookup, index) => {
    const line = sourceLines[index];
    if (line === undefined) return [];
    const key = input.key_sources.find(({ id }) => normalizeIdentifier(id) === normalizeIdentifier(lookup.source));
    if (explorer !== undefined && lookup.text !== undefined) {
      const locations: SourceLineQuoteMatch["locations"] = [];
      if (lookup.sentence === "found") locations.push({ kind: "sentence", section: lookup.sentence_section });
      if (lookup.conclusion === "found") locations.push({ kind: "conclusion", section: lookup.conclusion_section });
      explorer.sourceQuotes.push({ source: line.source, lookup,
        match: locations.length === 0 ? undefined : { kind: "source_line", number: index + 1, text: lookup.text, locations } });
    }
    const label = key?.answer_marker ?? lookup.source;
    if (!quoteShown(draft, line.claim)) {
      const note = checkedBy("source_lines", `The draft does not state the claim declared for ${label}. ` +
        "Copy the exact claim from the draft and link the matching evidence beside it, or remove the unmatched source line.");
      if (!notes.includes(note)) notes.push(note);
    }
    return [{ ...lookup, label,
      shown: quoteShown(draft, line.sentence) && quoteShown(draft, line.conclusion) }];
  }) : [];
  for (const note of sourceLineChecks.flatMap(sourceLineNotes)) {
    if (!notes.includes(note)) notes.push(checkedBy("source_lines", note));
  }
  if (options.findingsLedger !== undefined) {
    // The lines checked, in sourceLineChecks' order.
    const checkedLines = sourceLineChecks.length === 0 ? [] : (options.sourceLineLookups ?? []).flatMap((_, index) =>
      sourceLines[index] === undefined ? [] : [sourceLines[index]!]);
    lineItems("source_lines", sourceLineChecks.map((check, index) => {
      const checked = checkedLines[index]!;
      const missing = sourceLineMissing(check);
      return { item: findingItem("source_lines", normalizeIdentifier(checked.source), checked.sentence,
        checked.conclusion), full: !cutShort(check.reason), notes: sourceLineNotes(check),
      passages: [checked.sentence, checked.conclusion],
      // The quotes not found, which alone that note objects to.
      ...(missing === undefined ? {}
        : { objected: new Map([[missing.note, missing.quotes.map((quote) => checked[quote])]]) }) };
    }));
  }
  // Owner answer 249a: the study map. Each study's source resolves through the verified receipts as a source line's
  // does, so its passages are looked up in its own text only, once the check passes; what the map gives is compared
  // exactly, and what came of it goes to the AI as notes. None of it holds the answer back or consumes a round.
  const studyMap = parsed.studyMap;
  const studyMapLinks = (studyMap?.studies ?? []).map(({ source }) => sourceLinks(source));
  const studyMapRequests: StudyMapRequest[] = studyMapLinks.map((links) => {
    const receipts = paperReceipts(links);
    return {
      tied: receipts.length > 0,
      handles: [...new Set(receipts.flatMap(({ kind, claims }) =>
        SOURCE_TEXT_KINDS.has(kind) && text(claims.handle) !== "" ? [text(claims.handle)] : []))],
      pmids: [...new Set([...(isPmid(links.id) ? [links.id] : []),
        ...receipts.flatMap(({ claims }) => text(claims.pmid) === "" ? [] : [text(claims.pmid)])])]
    };
  });
  let studyMapCheck: StudyMapCheck | undefined;
  if (passed && draft !== undefined && studyMap !== undefined && options.studyMapLookup !== undefined) {
    const showing = quoteLocator(displayedProse(draft));
    const checked = checkStudyMap(studyMap, options.studyMapLookup, {
      requests: studyMapRequests,
      // The identical-results test of the key studies' audited figures, for any study of the map.
      figures: studyMapLinks.map(({ id }) => studyFigures.get(auditKey(id))?.values ?? []),
      shown: (quote) => showing(quote).length > 0,
      absenceClaims: absenceClaims.flatMap(({ quote, studies }, index) => {
        const resting = new Set((studies ?? []).map(normalizeIdentifier)).size;
        return resting >= 2 ? [{ index, quote, studies: resting }] : [];
      }),
      sameQuote
    });
    studyMapCheck = checked.check;
    for (const note of checked.inputNotes) inputNote(note);
    for (const note of checked.notes) if (!notes.includes(note)) notes.push(checkedBy("study_map", note));
    if (options.findingsLedger !== undefined) {
      const full = options.studyMapLookup.done && options.studyMapLookup.studies.every(({ reason }) => !cutShort(reason));
      lineItems("study_map", checked.parts.map(({ about, notes: given, passages }) =>
        ({ item: findingItem("study_map", ...about), full, notes: given, passages })));
    }
  }
  // Owner answer 221: the meaning judge's notes, for the AI only; none of them is a step or holds the answer back.
  const judgment = options.meaningJudgment;
  if (judgment !== undefined && passed) {
    if (judgment.status === "skipped") {
      const notRun = `The meaning judge did not run (${MEANING_JUDGE_SKIP_REASONS[judgment.reason] ?? judgment.reason}); ` +
        "this check is as it would be without it.";
      judgeNotes.push(notRun);
      notRunNotes.add(notRun);
    } else {
      // Only an entry the note credits to its work was the judge's question.
      for (const { item, backed, why } of judgment.comparison) {
        if (backed || !creditedComparison.has(item - 1)) continue;
        judgeNotes.push(`The meaning judge doubts that plain_answer_comparison[${item - 1}] is backed by ` +
          `what it names${because(why)}. Take this credit out of the answer, or name in its sources what shows this change and ` +
          "give the sentence that states what the research found, and check the answer again.");
      }
      for (const { limit, why } of judgment.limits) {
        const text = limits[limit - 1];
        // The judge gets placeholders for these limits, so no verdict on them counts.
        if (text === undefined || isSafetyLimit(text) || isFundingLimit(text)) continue;
        judgeNotes.push(`The meaning judge reads limits[${limit - 1}] (${JSON.stringify(limitOpening(text))}) as not ` +
          `applying to this answer${because(why)}. Leave it out of the answer's own words; the panel still lists it.`);
      }
      for (const { line, backed, why } of judgment.sourceLines) {
        if (backed || sourceLines[line - 1] === undefined) continue;
        judgeNotes.push(`The meaning judge doubts that the quotes of source_lines[${line - 1}] back its claim${because(why)}. ` +
          "Bring the claim into line with what the paper says, or give the sentence that does back it, and check the " +
          "answer again.");
      }
      // Meaning is context-dependent: unlike the lexical scanner, the optional existing semantic judge
      // can distinguish legitimate ordinary English from misleading statistical conclusions.
      const usages = draft === undefined ? [] : significanceMentions(draft);
      for (const { occurrence, misused, why } of judgment.significance ?? []) {
        const usage = usages[occurrence - 1];
        if (!misused || usage === undefined) continue;
        judgeNotes.push("Significance-language linter flags " + JSON.stringify(usage.context) +
          " as potentially misleading" + because(why) +
          ". Clarify whether statistical or ordinary-language importance was intended, and report effect magnitude and uncertainty where relevant.");
      }
      const card = findingsCard.status === "checked" ? input.findings_card : undefined;
      for (const { finding, standsAlone, why } of judgment.standalone) {
        if (standsAlone || card?.findings[finding - 1] === undefined) continue;
        judgeNotes.push(inputNote(`The meaning judge reads findings_card.findings[${finding - 1}] as not making sense on its own ` +
          `to a reader of the public Atlas who never saw the question${because(why)}. Rewrite its claim to say what was found, ` +
          "about what and in whom, and applies_to to say whom it holds for, then send the card and check the answer again."));
      }
    }
    for (const note of judgeNotes) if (!notes.includes(note)) notes.push(checkedBy("meaning_judge", note));
  }
  if ((status === "stopped" || fullResearchPending) && saveOfferCaveat !== undefined) {
    const at = caveats.indexOf(saveOfferCaveat);
    if (at >= 0) caveats.splice(at, 1);
    mapOffered = false;
  }
  // Owner answer 412a, option c: research with no receipt of HRP's core. A note about the call, never a step or a limit.
  if (options.hrpCore !== undefined && verified.some(({ kind }) => !NOT_RESEARCH_KINDS.has(kind)) &&
      !hrpCoreShown(verified, options.hrpCore.account, options.hrpCore.digest)) {
    notes.push(checkedBy("call", HRP_CORE_NOT_SHOWN));
  }
  // Stage 1 of enforcing HRP (design-v2 of 17 Nov 2026): every problem found, admitted as a step or given as a note,
  // for the ledger, which is built once every note is given (settleFindingsLedger). It records; it changes nothing.
  const ledgerSource: FindingsLedgerSource | undefined = options.findingsLedger === undefined ? undefined : (() => {
    const admitted = new Set(observedSteps.map(({ text }) => text));
    const observed: ObservedFinding[] = [...observedSteps, ...notes.filter((note) => !admitted.has(note))
      .map((note) => ({ text: note,
        ...(repeatedNotes.has(note) || noteCheckers.get(note) === "call" ? { call: true } : {}),
        ...(noteCheckers.has(note) ? { checker: noteCheckers.get(note)! } : {}),
        ...(notRunNotes.has(note) ? { notRun: true as const } : {}),
        ...(noteItems.has(note) ? { items: [...noteItems.get(note)!] } : {}),
        ...(notePassages.has(note) ? { passages: notePassages.get(note)! } : {}) }))];
    // Codex's review of 17 Nov 2026, finding 1: the parts of the check that ran in full in this call; an earlier finding
    // of any other part is not rechecked, never fixed.
    const coverage: FindingChecker[] = ["rules", "call",
      ...(passed && draft !== undefined ? ["passing" as const] : []),
      ...(secondReading?.status === "ran" ? ["second_reading" as const] : []),
      ...(passed && judgment?.status === "ran" ? ["meaning_judge" as const] : []),
      ...(passed && draft !== undefined && options.sourceLineLookups !== undefined &&
        options.sourceLineLookups.every(({ reason }) => !cutShort(reason)) ? ["source_lines" as const] : []),
      ...(options.backingLookups !== undefined && options.backingLookups.every(({ lookup }) => !cutShort(lookup.reason))
        ? ["backing_lines" as const] : []),
      ...(passed && draft !== undefined && studyMap !== undefined && options.studyMapLookup?.done === true &&
        options.studyMapLookup.studies.every(({ reason }) => !cutShort(reason)) ? ["study_map" as const] : [])];
    return {
      secret: options.secret!,
      account: options.findingsLedger!.account,
      target: input.research_target,
      versions: options.runningVersions,
      raw: rawInput,
      observed,
      draft,
      coverage,
      checkedItems,
      // Fable's check of 17 Nov 2026: the turns this call carries, so the ledger remembered for this research is used
      // only for a call of its own chat.
      turns: { call: callRound.turn, ...(carried?.turn === undefined ? {} : { carried: carried.turn }) },
      now: options.now?.() ?? new Date()
    } satisfies FindingsLedgerSource;
  })();
  // 5 Nov 2026: a note an earlier check of this turn gave is not given again (runs removed a study to quiet a note
  // their drafts already met in their own words); a note whose words changed is new. A token without turn_notes, or
  // from an earlier turn, repeats nothing.
  const givenNotes = notes.filter((note) => !repeatedNotes.has(note));
  const givenThisTurn = new Set(carried?.turn === callRound.turn ? carried.turn_notes ?? [] : []);
  const newNotes = notes.filter((note) => repeatedNotes.has(note) || !givenThisTurn.has(noteDigest(note)));
  // 13 Nov 2026 (Greptile's review of 12 Nov): a pass after a pass in this turn is the turn's last check, so none of its
  // notes asks for the check again, whichever module wrote them and whether or not an earlier check gave them (on a
  // dev account the meaning judge can raise a new concern at every pass). The notes are compared and carried as a
  // first pass words them, so the turn still gives each once.
  const lastCheck = passed && passedEarlierThisTurn && !fullResearchPending && options.checkedDraftPanelAnswer !== true;
  options.onPracticalFirstFailure?.(!passed && !passedEarlierThisTurn && !options.cardOnlyRetry &&
    checkRound?.status === "open" && checkRound.round === 1 && input.round_token === undefined &&
    carried === undefined && !carriedInvalid && suppliedRegistration?.claims.al === "practical" &&
    !verified.some(receipt => receipt.kind === "finalization" && receipt.claims.target === targetDigest &&
      receiptOrder(receipt) > receiptOrder(suppliedRegistration)));
  const notRepeated = notes.length - newNotes.length;
  if (notRepeated > 0) newNotes.push(repeatedNotesLine(notRepeated, lastCheck));
  const renderNote = (note: string): string => repeatPassNote(note, inputNotes.has(note) ? "input" : "answer",
    !passed ? "not_passed" : lastCheck ? "repeat" : "first");
  const shownNotes = newNotes.map(renderNote);
  const work = options.openWork && options.plainAnswer !== undefined
    ? findingWork(options.secret, options.plainAnswer.account, targetDigest, callRound.turn, carried,
      passed && findingsCard.status === "checked" ? input.findings_card!.findings.map(({ answer_quote }) => answer_quote) : [],
      draft, [...(carried?.retracted ?? []), ...(input.corrections ?? []).map(({ retracted }) => retracted)],
      quoteForms, (text) => quoteComparisonBlocks(displayedProse(text))) : undefined;
  // Reconstruct only notes this check still gives and a signed earlier check of this turn already gave.
  // Keep the list out of the check's own notes, ledger and round comparison so it cannot report itself.
  if (passed && work !== undefined) {
    const tasks = plainAnswer?.status === "registered" && plainAnswer.plan !== undefined
      ? unconfirmedTasks(plainAnswer.plan, verified.filter(({ index }) => !offTarget.some((item) => item.index === index)),
        new Set([...threadReadToEnd].filter((key) => !threadOfPages.has(key))))
      : [];
    const render = (late: readonly string[]) => openWorkList(tasks, work.lines, [...givenNotes, ...late],
      [...givenThisTurn], noteDigest, renderNote);
    const list = render([]);
    if (list !== undefined) shownNotes.push(list);
    if (ledgerSource !== undefined) ledgerSource.updateList = (lines, late) => {
      const next = render(late);
      const position = list === undefined ? -1 : lines.indexOf(list);
      if (position >= 0) lines.splice(position, 1);
      if (next !== undefined) lines.push(next);
    };
  }
  const output: FinalizeResearchOutput = {
    contract: FINALIZE_RESEARCH_CONTRACT,
    status,
    ...(passed && fullResearchPending ? { full_research_next: {
      work: [...pendingFullResearch.values()],
      next_step: fullResearchInputsMissing ? FULL_RESEARCH_RESTORE + " " + FULL_RESEARCH_CONTINUE : FULL_RESEARCH_CONTINUE
    } } : {}),
    ...(comparison.delta === undefined ? {} : { check_delta: { ...comparison.delta,
      summary: checkDeltaText(comparison.delta, { stopped: status === "stopped", stillChecking: status === "not_ready",
        researchPending: fullResearchPending }) } }),
    ...(status === "not_ready" ? {
      // All blocking steps are tagged at admission. The round tracker has already removed stuck and deferred steps.
      repair_plan: repairPlan(roundOpen.map((step) => step.repair), shownNotes.map((note) => advisory.get(note)),
        shownNotes.includes(SOURCE_READING_SHAPE_NOTE) && checkRound.status === "open" &&
          !checkRound.stuck.some((step) => step.repair === "correct_source_reading"))
    } : {}),
    ...(shownNotes.length === 0 ? {} : { notes: shownNotes }),
    ...(auditLimitReasons === undefined ? {} : { audit_limit_reasons: auditLimitReasons }),
    ...(researchPlan(input) === undefined ? {} : { research_plan: researchPlan(input) }),
    next_steps: nextSteps,
    next_step_kinds: stepKinds,
    limits,
    ...(funding.declarationCount === undefined ? {} : { study_funding_count: funding.declarationCount }),
    caveats: caveats.filter((caveat) => asWritten.has(caveat)),
    must_report: mustReport,
    receipts_verified: verified.length,
    receipts_rejected: [...rejected, ...offTarget].sort((left, right) => left.index - right.index),
    community: {
      decision: input.community_evidence ?? "not_declared",
      surveys,
      discovery_rounds: rounds.length,
      saturated,
      depth: input.research_depth,
      first_pass_complete: firstPassComplete,
      open_leads: openLeads,
      audited_videos: auditedVideos,
      material_videos: materialVideos,
      principal_communities: (input.principal_communities ?? []).map(({ name }) => name),
      communities_searched: communitiesSearched
    },
    sources: { validated: validatedSources, lead_only: leadSources },
    answer_checked: draft !== undefined,
    ...(passed && draft && input.answer_draft !== undefined ? {
      checked_answer: options.checkedDraftPanelAnswer === true && !fullResearchPending ? draft : input.answer_draft
    } : {}),
    ...(secondReading === undefined ? {} : { second_reading: secondReading }),
    findings_card: findingsCard,
    // Owner answer 310a: the caller made the AI readings, and what the call declared for the rule checks.
    ...(callerReads ? { ai_readings: callerReadings(input) } : {}),
    // Owner answer 482c, runtime only: what this check went by, while its switch holds for the account.
    ...(declaredHealth === undefined ? {} : { health_scope: {
      touches_health_or_safety: declaredHealth.touches_health_or_safety,
      ...(declaredHealth.touches_health_or_safety ? {} : { reason: declaredHealth.reason }),
      ...(registeredHealth === undefined ? {} : { registered: registeredHealth })
    } }),
    ...(judgment === undefined || !passed ? {} : { meaning_judge: {
      status: judgment.status,
      ...(judgment.status === "skipped" ? { reason: judgment.reason } : {}),
      held: judgeHeld.length,
      notes: judgeNotes.length
    } })
  };
  output.round = { number: checkRound.round, limit: CHECK_ROUND_LIMIT };
  const readingsLine = callerReads ? CALLER_READINGS_CHECK_LINE : options.undeclaredDevReadings === true
    ? " Its rule checks ran on AskRigor's server; no AI readings were recorded for this check." : "";
  if (passed) {
    // parseFinalizeResearchInput rejects a missing or blank draft before any check can pass.
    // Keep the closing line and checked_answer under the same nonblank condition as the panel verdict.
    if (draft) {
      output.check_line = (status === "ready" ? CHECK_LINE : LIMITED_CHECK_LINE) +
        readingsLine;
    }
  } else if (checkRound === undefined) output.unchecked_line = uncheckedLine(stepKinds);
  else {
    // A stopped check's research the next turn can do is unfinished; the research it could not do kept failing.
    const { kinds, researchStuck } = checkRound.status === "open"
      ? roundReasonKinds(checkRound.open, checkRound.stuck)
      : roundReasonKinds(checkRound.nextTurn, checkRound.couldNot);
    output.unchecked_line = uncheckedLine(kinds, researchStuck);
    output.round = { number: checkRound.round, limit: CHECK_ROUND_LIMIT };
    const entry = ({ kind, text }: CheckStep) => ({ kind, step: text });
    if (checkRound.status === "open") {
      if (checkRound.stuck.length > 0) output.stuck_steps = checkRound.stuck.map(entry);
    } else {
      const reasons = output.unchecked_line.slice(UNCHECKED_LINE_START.length).replace(/^: /u, "").replace(/\.$/u, "");
      output.stopped = {
        reason: checkRound.reason,
        could_not: checkRound.couldNot.map(entry),
        next_turn: checkRound.nextTurn.map(entry),
        short_reason: reasons === "" ? "the check stopped before it passed" : reasons
      };
      Object.assign(output, stoppedReport(checkRound, options, input.receipts, offTarget.map(({ index }) => index)));
    }
  }
  if (lastCheck) output.turn_already_passed = true;
  // A check that did not pass, carried from earlier in this conversation (AskRigor#354): whatever answer went out
  // after it went out unchecked, which only the model knows, so the result says so and the model says what changed.
  if (previousOpen !== undefined) {
    output.previous_check = { status: "not_ready", open: previousOpen };
  }
  if (plainAnswer !== undefined) {
    const note = options.plainAnswer?.note !== false;
    output.plain_answer = plainAnswer.status !== "registered"
      ? { status: plainAnswer.status, reason: plainAnswerReason(plainAnswer.status === "no_receipt" &&
          rejected.some(({ index }) => input.receipts[index]?.startsWith("rr1~plain_answer~"))
          ? "receipt_unverified" : plainAnswer.status, lastCheck) }
      : note
        ? { status: "registered", claims: plainAnswer.claims.length }
        : { status: "note_off", claims: plainAnswer.claims.length, reason: plainAnswerReason("note_off", lastCheck) };
    // The account's setting removes the note only: the plain answer is still compared with the answer.
    if (passed && note && compared !== undefined) {
      const rendered = plainAnswerNote(compared, draft!, options.closingComparison === true,
        plainAnswer.status === "registered" && plainAnswer.namedVideoOpenedFirst === true);
      output.plain_answer_note = rendered.note + researchTimeSentence(verified, options.now?.() ?? new Date());
      comparisonClosing = rendered.closing;
    }
  }
  if (sourceLineChecks.length > 0) output.source_lines = sourceLineChecks;
  if (studyMapCheck !== undefined) output.study_map = studyMapCheck;
  if (sourceReadings.length > 0) output.source_reading = sourceReadings;
  if (userFileReadings.size > 0) output.user_file_readings = [...userFileReadings.values()];
  if (linkedReadings.length > 0) output.linked_reading = linkedReadings;
  if (ownReading !== undefined) output.own_reading = ownReading;
  // The owner, 6 Nov 2026: how much of the research AskRigor read, counted exactly from the verified receipts, under
  // every status that has research receipts (reading-summary.ts).
  const readingSummary = researchReadingSummary(verified, normalizeIdentifier);
  if (readingSummary !== undefined) {
    const byPaper = linkedPapers.attributedReceipts(verified.filter(({ kind }) =>
      kind === "pubmed_record" || kind === "doi_resolution"));
    const seen = new Set<string>();
    const bylines = [...input.key_sources.map((source) => ({ source: source.id, name: keySourceName(source).text })),
      ...linkedReadings].flatMap(({ source, name }) => {
      const identity = linkedPapers.identity(source);
      if (seen.has(identity)) return [];
      seen.add(identity);
      const cue = registryBylineCue(source, name, byPaper.get(identity) ?? []);
      return cue === undefined ? [] : [cue];
    });
    output.reading_summary = { ...readingSummary, ...(bylines.length === 0 ? {} : { bylines }) };
  }
  // This research's map (owner answer 143a): filed here; offered with the save, for submit_research_contribution after
  // the user's yes; or, for a free contributor whose research did such work, not filed, which the note says to do.
  // None of them holds back the answer.
  if (options.researchMap !== undefined) {
    if (mapFiled) output.research_map = { status: "filed" };
    else if (!fullResearchPending && mapOffered) output.research_map = { status: "offered", note: RESEARCH_MAP_OFFERED };
    else if (!fullResearchPending && options.researchMap.mode === "remind" && !savingOff && verifiedWorkPhrase(researchWork) !== "") {
      output.research_map = { status: "not_filed", note: researchMapReminder(researchWork) };
    }
  }
  // Owner answer 252a: how each source of a checked card was read, from this call's receipts (an audit or a full reading,
  // of a copy AskRigor fetched or of the AI's search copy), else the depth the AI declared for it; and an audit's check
  // of its printed figures against its own data. Signed into the receipt, so the save stores it as checked here.
  const sourceReadingOf = (source: string): { read: SourceReading; figures?: SourceFigures } | undefined => {
    const id = normalizeIdentifier(source);
    if (!isDoi(id) && !isPmid(id) && !isPmcid(id)) return undefined;
    const links = sourceLinks(source);
    const receipts = paperReceipts(links);
    const audits = receipts.filter(({ kind }) => kind === "study_audit" || kind === "review_audit");
    const figures = audits.flatMap(({ kind, claims }) => {
      const numbers = options.visualEvidence ? claims.numbers ?? claims.fig : claims.fig;
      return kind === "study_audit" && (numbers === "consistent" || numbers === "internally_inconsistent")
        ? [numbers as SourceFigures] : [];
    });
    const shown = figures.includes("internally_inconsistent") ? "internally_inconsistent" as const
      : figures.length > 0 ? "consistent" as const : undefined;
    const withFigures = (read: SourceReading) => ({ read, ...(shown === undefined ? {} : { figures: shown }) });
    if (audits.some(({ claims }) => claims.retrieval_provider !== "client_search_index")) return withFigures("full_text_audited");
    if (audits.length > 0) return withFigures("search_copy_audited");
    // A full reading of a copy the AI found reads so, as an audit's does (the review of 5 Nov 2026).
    const fullReads = receipts.filter(({ kind }) => kind === "full_text_read");
    if (fullReads.some(({ claims }) => claims.retrieval_provider !== "client_search_index")) return withFigures("full_text_read");
    if (fullReads.length > 0) return withFigures("search_copy_read");
    const linked = new Set(links.linkIds.map(normalizeIdentifier));
    const declared = input.key_sources.find((key) => linked.has(normalizeIdentifier(key.id)))?.read_depth;
    // A full reading through another tool belongs to the answer. Sign only what AskRigor read on the card.
    if (declared === "full_text_read") {
      return withFigures(receiptReadings(receipts, false).has("abstract_only") ? "abstract_only" : "not_read");
    }
    return withFigures(declared === "full_text_audited" || declared === "partial_text" ||
      declared === "atlas_checked" || declared === "secondary_only" ? declared
      : declared === "abstract_only" || declared === "conference_abstract" ? "abstract_only" : "not_read");
  };
  const cardReadings = findingsCard.status === "checked" && input.findings_card !== undefined
    ? signedReadingClaims(input.findings_card, sourceReadingOf) : [];
  const backingClaims = findingsCard.status === "checked" && options.backingLookups !== undefined
    ? signedBackingClaims(options.backingLookups) : undefined;
  // The review of 5 November, finding 1: each Reddit thread's subreddit, as its reader's receipt signed it, which the save
  // alone takes a Reddit thread's community and link from.
  const threadCommunities = findingsCard.status === "checked" && input.findings_card !== undefined
    ? signedThreadCommunities(input.findings_card, (url) => {
      const read = readsOf(url);
      return read?.reader === "reddit" ? read.subreddit : undefined;
    }) : [];
  // Atlas news, stage 1: the news card's own claims, signed once its lines are looked up (or it has none), and only for a
  // card whose DOI is the paper this check read: a key source whose own record, full text or audit receipts name that DOI
  // (a DOI resolution or a failed acquisition doesn't count), so the paper the day call checks for retraction is the
  // paper the check read (Codex's reviews of 21 Nov 2026, finding 3 and its second round's B).
  // It must also be the paper the card quotes: a backing line's source is that DOI's paper (Codex's third round, B).
  const newsDoi = options.newsCard?.card.doi;
  const namesNewsDoi = (source: string) => newsDoi !== undefined &&
    sourceLinks(source).linkIds.map(normalizeIdentifier).includes(normalizeIdentifier(newsDoi));
  const newsDoiQuoted = newsDoi !== undefined && input.key_sources.some(({ id }) => namesNewsDoi(id)) &&
    (options.newsCard!.card.backing.length === 0 || options.newsCard!.card.backing.some(({ source }) => namesNewsDoi(source)));
  const newsDoiReceipts = newsDoi === undefined ? [] : paperReceipts(sourceLinks(newsDoi));
  const newsPaperRead = newsDoiReceipts.some(({ kind }) => kind === "pubmed_record" || SOURCE_TEXT_KINDS.has(kind));
  // The 23 Nov 2026 news audit: a short news item the full-text tool tried and admitted no copy of (a lead or a route
  // failure signed for its DOI), with no record or text of it read, is read in its PubMed record, which AskRigor
  // fetches itself (register-tools.ts), for a record whose own DOI is the card's.
  const newsFullTextRefused = newsDoiReceipts.some(({ kind }) =>
    kind === "full_text_lead" || kind === "full_text_route_failure");
  const newsFallback = newsDoi !== undefined && newsDoiQuoted && !newsPaperRead && newsFullTextRefused &&
    options.newsPubmedFallback !== undefined &&
    normalizeIdentifier(options.newsPubmedFallback.doi) === normalizeIdentifier(newsDoi)
    ? options.newsPubmedFallback : undefined;
  const newsDoiVerified = newsDoi === undefined || (newsDoiQuoted && (newsPaperRead || newsFallback !== undefined));
  const newsClaims = options.newsCard !== undefined && newsDoiVerified &&
    (options.newsLookups !== undefined || newsLines.length === 0)
    ? signedNewsClaims(options.newsCard, options.newsLookups ?? [], sourceReadingOf, newsFallback?.pmid) : undefined;
  // The recheck of #417: each forum thread whose id-only link, as the card gives it, is the link its reader read, as the
  // read's receipt signed it (`l`): the save publishes no other page's link.
  const threadLinks = findingsCard.status === "checked" && input.findings_card !== undefined
    ? signedThreadLinks(input.findings_card, (url) => readsOf(url)?.links) : [];
  const fundingFlags = findingsCard.status === "checked" && input.findings_card !== undefined
    ? signedFundingFlags(input.findings_card.findings, funding.statusesFor,
      (ids) => !parsed.incompleteFundingRecommendations && funding.allAgainstInterest(ids)) : [];
  let requestDigest: string | undefined;
  // Owner review of W136: no research-request offer or ineligibility note in a declared
  // pre-triage emergency or beside the correction question. The existing save priority
  // remains; the connector checks sharing before reservation. Do not sign a suppressed offer.
  if (options.researchRequest !== undefined && passed && !fullResearchPending && options.plainAnswer !== undefined &&
      !emergency && !output.caveats.includes(CORRECTION_REPORT_OFFER) && saveOfferCaveat === undefined) {
    const candidate = researchRequestCandidateSchema.safeParse(options.researchRequest);
    if (!candidate.success) output.research_request_problems = ["The proposal is incomplete."];
    else {
      const request = checkResearchRequest(candidate.data, {
        receipts: verified,
        gapQuotes: absenceClaims.filter((claim, index) => claim.state === "support_not_located" && acceptedAbsences.has(index)).map(claim => claim.quote),
        draft: draft ?? "",
        registered: plainAnswer?.status === "registered",
        rejected: output.receipts_rejected.length,
        nameFormsSearched,
        nameFormQueries: verifiedNameFormQueries,
        audited: auditedStudy,
        now: options.now?.() ?? new Date(),
      });
      if (request.ok) {
        requestDigest = researchRequestDigest(request.proposal);
        output.research_request_offer = { proposal: request.proposal, instructions: RESEARCH_REQUEST_CONSENT };
      } else output.research_request_problems = request.problems;
    }
    if (output.research_request_problems) output.research_request_problems.push(
      "The checked answer stands; no further check is needed for this research request. Do not offer it.");
  }
  if (passed && !fullResearchPending) {
    output.finalization_receipt = issueResearchReceipt("finalization", {
      ...(requestDigest === undefined ? {} : { rqd: requestDigest, rqa: options.plainAnswer!.account }),
      status,
      community: input.community_evidence,
      // A saved card's stamp counts research receipts. Plain answers, filed maps, HRP's core and coverage plans are excluded.
      receipts: verified.filter(({ kind }) => kind !== "plain_answer" && kind !== "research_map" &&
        kind !== "protocol_core" && kind !== "research_coverage").length,
      videos: materialVideos.length,
      depth: input.research_depth,
      target: targetDigest,
      coverage: coverageBoundary ?? "none",
      open_leads: openLeads.length,
      validated: validatedSources.length,
      leads: leadSources.length,
      limits: limits.length,
      unverified: communitiesUnverified,
      // The SHA-256 of the answer draft this check read, without leading and trailing white space (AskRigor#354):
      // whoever holds the receipt and the answer the user saw can tell whether that answer is the checked one.
      ...(draft === undefined ? {} : { answer: createHash("sha256").update(draft, "utf8").digest("hex") }),
      ...(options.checkedDraftPanelAnswer === true && draft ? { pa: "panel" } : {}),
      // The findings library saves only the card whose digest this signs, and stamps each finding's bases with it.
      ...(findingsCard.status === "checked" && input.findings_card !== undefined
        ? {
            findings: findingsCardDigest(input.findings_card),
            ...(cardBases === undefined ? {} : { bases: cardBases.map(signedFindingBases) }),
            // Owner answer 219b: the save holds these findings apart, by their places on the card, 1 for the first.
            ...(heldFindings.length === 0 ? {} : { held: heldFindings.map((index) => String(index + 1)) }),
            // Owner answer 490a with 2b: the findings tied to a safety claim the answer declares, by their places on the
            // card, 1 for the first. Signed on every checked card, an empty list included, so the save tells a receipt
            // from before it (which lacks it) apart, and holds that receipt's findings for the quick-answer test.
            sfy: safetyClaimFindings.map((index) => String(index + 1)),
            ...(atlasReuse.basis.length === 0 ? {} : { atlas: atlasReuse.basis.map(({ number, relation }) => `${number}:${relation}`) }),
            // Owner answer 252a: how each source was read, and what the backing lines' lookups found and where.
            ...(cardReadings.length === 0 ? {} : { rd: cardReadings }),
            ...(fundingFlags.length === 0 ? {} : { ff: fundingFlags }),
            ...(backingClaims === undefined || backingClaims.bl.length === 0 ? {} : { bl: backingClaims.bl }),
            ...(backingClaims === undefined || backingClaims.bs.length === 0 ? {} : { bs: backingClaims.bs }),
            ...(threadCommunities.length === 0 ? {} : { ft: threadCommunities }),
            ...(threadLinks.length === 0 ? {} : { fl: threadLinks }),
            // Owner answer 307b: the videos the card links that this call ties to the person, by the finding's place.
            ...(namedVideoClaims.length === 0 ? {} : { nv: namedVideoClaims })
          }
        : {}),
      // An offer that asks to file this research's map, made to this account: a paid private map is filed only with
      // this receipt and the user's yes to it (owner answer 143a).
      ...(mapOffered && mapAccount !== undefined ? { map: "offered", acct: mapAccount } : {}),
      // Atlas news, stage 1: the news card's digest, its lines' lookups and sections, and how its sources were read.
      ...(newsClaims === undefined ? {} : { news: newsClaims.news, nl: newsClaims.nl, ns: newsClaims.ns, nr: newsClaims.nr,
        // The PubMed record AskRigor read itself for the card's DOI, when the full-text tool admitted no copy.
        ...(newsClaims.np === undefined ? {} : { np: newsClaims.np }) }),
      // Both an explicitly saving-off call and an unmarked dev reading sign the existing save refusal. An older build
      // refuses these receipts too; there is no new stored provenance or false ar declaration.
      ...(cardSavingOff ? { fs: "off" } : {}),
      // Owner answer 310a: the check's AI readings were made by the call's caller, not by the server.
      ...(callerReads ? { ar: "caller" } : {})
    }, {
      secret: options.secret,
      ...(options.now === undefined ? {} : { now: options.now })
    });
  }
  // A carried state that does not verify gets no replacement: the model passes the last good one again.
  // A stopped check is carried as one that did not pass, with every kind it left open, asked for or not.
  const carry = carriedInvalid || parsed.droppedCarriedState ? undefined : buildCarriedState(input, carried, options, {
    status: status === "stopped" ? "not_ready" : status,
    open: checkRound === undefined ? [...new Set(stepKinds)] : [...new Set(openSteps.map(({ kind }) => kind))],
    caveats, turn: callRound.turn, firstTurn, workFindings: work?.marks, notes: givenNotes,
    ...(previousOpen === undefined ? {} : { previousOpen })
  });
  // A signature proves the state was issued by AskRigor, not its conversation provenance.
  const stateInputNote = carriedInvalid || parsed.droppedCarriedState
    ? "AskRigor could not verify the information supplied to carry the conversation forward."
    : input.carried_state !== undefined ? "The information supplied to carry the conversation forward has a valid AskRigor signature."
    : input.round_token === undefined ? undefined : "This retry did not include information about the earlier conversation for carrying it forward.";
  const hasReplacement = carry !== undefined && carry !== "too_large";
  if (stateInputNote !== undefined || carry === "too_large") {
    output.carry_forward_note = [
      stateInputNote,
      carry === "too_large" ? CARRIED_STATE_TOO_LARGE : undefined,
      carryForwardGuidance(hasReplacement ? (input.carried_state === undefined ? "omitted" : "supplied") : "no_replacement"),
      "An answer check and a continuation check each report their own result.",
    ].filter(Boolean).join(" ");
  }
  if (hasReplacement) Object.assign(output, carry);
  // Codex's re-review of 17 Nov 2026, finding 7: the ledger's notes, given once every note of the call is, are given
  // once in a turn as the check's own are. settleFindingsLedger leaves out one an earlier check of this turn gave, and
  // gives the carried state again with the ledger's notes among those this turn has given.
  if (ledgerSource !== undefined && carry !== undefined && carry !== "too_large") {
    ledgerSource.turn = { given: givenThisTurn, repeated: notRepeated, lastCheck,
      carry: (given) => buildCarriedState(input, carried, options, {
        status: status === "stopped" ? "not_ready" : status,
        open: checkRound === undefined ? [...new Set(stepKinds)] : [...new Set(openSteps.map(({ kind }) => kind))],
        caveats, turn: callRound.turn, firstTurn, workFindings: work?.marks, notes: [...givenNotes, ...given],
        ...(previousOpen === undefined ? {} : { previousOpen })
      }) };
  }
  if (checkRound?.status === "open") {
    output.round_token = checkRound.token;
  }
  const parsedOutput = finalizeResearchOutputSchema.parse(output);
  if (options.checkedDraftPanelAnswer === true && saveOfferCaveat !== undefined && parsedOutput.caveats.includes(saveOfferCaveat)) {
    FINDINGS_SAVE_OFFERS.set(parsedOutput, saveOfferCaveat);
  }
  if (comparisonClosing !== undefined) COMPARISON_CLOSINGS.set(parsedOutput, comparisonClosing);
  if (passed && draft !== undefined && explorer !== undefined && options.evidenceExplorer !== undefined) {
    const showComparison = output.plain_answer_note !== undefined;
    const sources = [
      ...input.key_sources.map((source) => ({ source: source.id, name: keySourceName(source).text })),
      ...linkedReadings,
      ...(showComparison ? [...explorer.comparisonPapers].map(([source, name]) => ({ source, name })) : []),
    ];
    RESOLVED_EVIDENCE.set(parsedOutput, resolveEvidencePapers(sources, linkedPapers, verified, {
      declarations: explorer.declarations,
      userFiles: [...userFileReadings.values()],
      otherToolReadings: new Map(sourceReadings.flatMap(({ source, tool_read }) => tool_read === undefined ? [] : [[source, tool_read] as const])),
      quotes: [...explorer.sourceQuotes, ...(showComparison ? explorer.comparisonQuotes : [])],
      threadReadings, checkedInAtlas, quoteEvidence: options.evidenceExplorer,
    }));
  }
  if (fullResearchPending) FULL_RESEARCH_PENDING.add(parsedOutput);
  if (cardRequested) FINDINGS_CARD_REQUESTED.add(parsedOutput);
  if (fileOnlySources.size > 0) FILE_ONLY_SOURCES.set(parsedOutput, new Set([...fileOnlySources].flatMap(id => linkedPapers.identifiers(id))));
  if (passed && draft !== undefined && sourceLines.length > 0 && options.sourceLineLookups === undefined) {
    SOURCE_LINE_REQUESTS.set(parsedOutput, sourceLineRequests);
  }
  if (passed && draft !== undefined && studyMap !== undefined && options.studyMapLookup === undefined) {
    STUDY_MAP_REQUESTS.set(parsedOutput, { map: studyMap, requests: studyMapRequests });
  }
  if (passed && backingLines.length > 0 && options.backingLookups === undefined) {
    BACKING_REQUESTS.set(parsedOutput, { lines: backingLines, requests: backingRequests });
  }
  // Owner answer 416a: a passing check whose note is written asks for the comparison's sentences to be looked up.
  if (passed && output.plain_answer_note !== undefined && comparisonSentenceRequests.length > 0 &&
      options.comparisonSentenceLookups === undefined) {
    COMPARISON_SENTENCE_REQUESTS.set(parsedOutput, comparisonSentenceRequests);
  }
  if (options.newsCard !== undefined) NEWS_DOI_VERIFIED.set(parsedOutput, newsDoiVerified);
  // The 23 Nov 2026 news audit: a passing check whose card's DOI only lacks a paper read, after the full-text tool
  // admitted no copy, asks for that DOI's PubMed record; register-tools.ts fetches it and checks again with it.
  if (passed && newsDoi !== undefined && newsDoiQuoted && !newsPaperRead && newsFullTextRefused &&
    options.newsPubmedFallback === undefined) {
    NEWS_PUBMED_FALLBACK_REQUESTS.set(parsedOutput, { doi: newsDoi });
  }
  if (passed && newsLines.length > 0 && options.newsCard !== undefined && options.newsLookups === undefined &&
    newsDoiVerified) {
    NEWS_REQUESTS.set(parsedOutput, { lines: newsLines.map(({ source, quote, field }) => ({ source, sentence: quote, field })),
      // The lines that quote the card's DOI are looked up in the PubMed record read for it, when that is how it was read.
      requests: newsFallback === undefined ? newsRequests : newsRequests.map((request, line) =>
        namesNewsDoi(newsLines[line]!.source)
          ? { ...request, pmids: [newsFallback.pmid, ...request.pmids.filter((pmid) => pmid !== newsFallback.pmid)] }
          : request) });
  }
  // Stage 1 of enforcing HRP: the ledger is built here unless the caller gives notes of its own after the check.
  if (ledgerSource !== undefined) {
    FINDINGS_LEDGER_SOURCES.set(parsedOutput, ledgerSource);
    if (options.findingsLedger!.deferred !== true) {
      settleFindingsLedger(parsedOutput, { remembered: options.findingsLedger!.remembered });
    }
  }
  // Owner answer 221: what the meaning judge may read of a passing check with a draft, for the tool's dev accounts.
  if (passed && draft !== undefined) {
    MEANING_JUDGE_SOURCES.set(parsedOutput, {
      answer: input.answer_draft ?? draft,
      commentsRead,
      ...(sourceLines.length === 0 ? {} : { sourceLines }),
      ...(findingsCard.status === "checked" && input.findings_card !== undefined ? { card: input.findings_card } : {}),
      // Each entry the note credits, with what the check accepted its sentence as, exactly: a declared search that found
      // nothing, or a correction the research found, which backs an entry that names no source.
      ...(plainAnswer?.status === "registered" && input.plain_answer_comparison !== undefined
        ? { comparison: input.plain_answer_comparison.flatMap((entry, place) => {
            if (!creditedComparison.has(place)) return [];
            const quote = entry.answer_quote;
            const result = quote === undefined ? undefined
              : absenceClaims.some(({ quote: claimed }, index) => acceptedAbsences.has(index) && sameQuote(quote, claimed))
                ? "not_found" as const
                : (input.corrections ?? []).some(({ change, by_user }) => by_user === false && sameQuote(quote, change))
                  ? "correction" as const : undefined;
            return [{ ...entry, number: place + 1, ...(result === undefined ? {} : { researchResult: result }) }];
          }) } : {}),
      keySources: input.key_sources.map(({ funding: _funding, funding_quote: _quote, ...source }) => source),
      // A safety limit holds the AI's own words about its research, which stay in this result (promise P69; Codex's
      // review of 21 Nov 2026): the judge reads the answer, which says it, and a fixed line in the limit's place, so the
      // list keeps the numbering the check reads its verdicts by (Codex's recheck).
      limits: parsedOutput.limits.map((limit) => isSafetyLimit(limit) ? SAFETY_LIMIT_FOR_JUDGE
        : isFundingLimit(limit) ? "A study funding limit." : limit)
    });
  }
  return parsedOutput;
}

/** What the card's later shape adds for a video the person named (owner answer 307b), as a note. */
export const NAMED_VIDEOS_NOTE = "The person named a YouTube video in this research. A finding about that video may " +
  "link it: give that finding named_videos, the video's address as the person gave it, and send the whole card in " +
  "later_inputs.findings_card. AskRigor then keeps the link with the saved finding and shows it on the finding's " +
  "page in the Atlas. It links no video found through its own YouTube tools.";

/**
 * The YouTube videos the person's own words named when this account registered its plain answer for this research
 * target (owner answer 307b): the registration's receipt signs the IDs of the videos those words link (`vids`), and
 * whether any words of the person were passed on at all (`asked`). Only the latest registration for this target counts,
 * since its words hold the person's messages so far; another target's, an older one and another account's count for
 * nothing (Codex's review of 15 November 2026, findings 1 and 2).
 */
function videosNamedAtRegistration(
  verified: readonly VerifiedReceipt[],
  account: string | undefined,
  target: string,
): { wordsPassedOn: boolean; videos: Set<string> } {
  const own = account === undefined ? []
    : verified.filter(({ kind, claims }) => kind === "plain_answer" && text(claims.acct) === account &&
      text(claims.target) === target);
  const latest = [...own].sort((left, right) => receiptOrder(left) - receiptOrder(right) || left.index - right.index).at(-1);
  return {
    wordsPassedOn: latest !== undefined && text(latest.claims.asked) === "1",
    videos: new Set(latest === undefined ? []
      : list(latest.claims.vids).filter((id) => /^[A-Za-z0-9_-]{11}$/u.test(id))),
  };
}

/** What the card's later shape adds for the Atlas's research behind each finding (owner answer 252a), as a note. */
export const RESEARCH_BEHIND_NOTE ="The Atlas shows the research behind each finding. Send the whole card in " +
  "later_inputs.findings_card, and give each finding that cites a study backing: up to 3 lines {source, sentence, " +
  "conclusion, against}, the paper's sentence behind the finding and its conclusion each copied whole and exactly (at " +
  "most 300 characters), and the strongest thing against it in your own words; and each figure its source " +
  "(numbers[].source). For a finding people's reports bear on, give forum_signal: {threads read here, people: {better, " +
  "no_change, worse, mixed}, report_quality: {detailed, measured, bare}, mechanism, studies: corroborated, contradicted " +
  "(only when studies measured it the way the reports did), support_not_located or outcome_mismatch, with " +
  "studies_measured for outcome_mismatch}. A finding may rest on its forum_signal alone, with no sources, when the " +
  "reports agree. Then check the answer again.";

/** What the findings ledger of a check is built from, but for the notes its caller gives after it. */
type FindingsLedgerSource = Omit<FindingsLedgerParams, "remembered" | "coverage" | "observed"> & {
  observed: readonly ObservedFinding[];
  updateList?: (lines: string[], late: readonly string[]) => void;
  coverage: readonly FindingChecker[];
  /**
   * The turn's notes, so the ledger's are given once in it (Codex's re-review of 17 Nov 2026, finding 7): the digests
   * of the notes earlier checks of this turn gave, how many of this check's were not repeated and whether it is the
   * turn's last check, and the carried state again with more notes given. Absent without a carried state.
   */
  turn?: {
    given: ReadonlySet<string>;
    repeated: number;
    lastCheck: boolean;
    carry: (given: readonly string[]) => ReturnType<typeof buildCarriedState>;
  };
};
// Stage 1 of enforcing HRP: what each check's findings ledger is built from, by the result it returned.
const FINDINGS_LEDGER_SOURCES = new WeakMap<FinalizeResearchOutput, FindingsLedgerSource>();

/**
 * Enforcing HRP, stage 1 (Codex's review of 17 Nov 2026, finding 7): the one place a check's findings ledger is built,
 * once every note of the call is given. The check's own steps and notes, and `late`, the notes its caller gave after it
 * (the review of the draft, a kept card or dossier, what the call left to its caller), each with the part of the
 * check it came from, are matched with the ledger passed back or `remembered`; `coverage` adds the parts the caller
 * ran in full. It sets check_findings, findings_ledger and the ledger's notes on the result, and returns the ledger;
 * nothing for a result whose check kept none.
 */
export function settleFindingsLedger(result: FinalizeResearchOutput, settle: {
  late?: readonly ObservedFinding[]; coverage?: readonly FindingChecker[]; remembered?: readonly RememberedLedger[] | undefined;
}): FindingsLedgerResult | undefined {
  const source = FINDINGS_LEDGER_SOURCES.get(result);
  if (source === undefined) return undefined;
  const ledger = findingsLedger({
    ...source,
    observed: [...source.observed, ...settle.late ?? []],
    coverage: [...source.coverage, ...settle.coverage ?? []],
    remembered: settle.remembered
  });
  result.check_findings = ledger.checkFindings;
  if (ledger.token === undefined) delete result.findings_ledger;
  else result.findings_ledger = ledger.token;
  const notes = [...result.notes ?? []];
  const { turn } = source;
  // What a ledger could not carry is said at every check of a turn (Codex's fourth review of 17 Nov 2026, finding 2).
  const fresh = turn === undefined ? ledger.notes
    : ledger.notes.filter((note) => ledger.retention.includes(note) || !turn.given.has(noteDigest(note)));
  if (turn !== undefined) {
    // The line that stands for the notes not repeated counts the ledger's too.
    const left = ledger.notes.length - fresh.length;
    const line = notes.indexOf(repeatedNotesLine(turn.repeated, turn.lastCheck));
    if (left > 0 && turn.repeated > 0 && line >= 0) {
      notes[line] = repeatedNotesLine(turn.repeated + left, turn.lastCheck);
    } else if (left > 0) notes.push(repeatedNotesLine(left, turn.lastCheck));
    const carry = turn.carry(ledger.notes);
    if (carry !== undefined && carry !== "too_large") Object.assign(result, carry);
  }
  for (const note of fresh) if (!notes.includes(note)) notes.push(note);
  source.updateList?.(notes, ledger.notes.filter((note) => !fresh.includes(note)));
  if (notes.length > 0) result.notes = notes;
  return ledger;
}

interface ComparisonQuoteMatch {
  kind: "comparison";
  number: number;
  text: ComparisonSentenceText;
  section: string | undefined;
}

interface SourceLineQuoteMatch {
  kind: "source_line";
  number: number;
  text: ComparisonSentenceText;
  locations: Array<{ kind: "sentence" | "conclusion"; section: string | undefined }>;
}

export type VerifiedQuoteMatch = (ComparisonQuoteMatch | SourceLineQuoteMatch) & { unidentifiedOrigin?: true };

/** One source the completed check used, grouped for display by its signed paper identity. */
export interface ResolvedEvidencePaper {
  id: string;
  name: string;
  reading: ShownReading | "not_looked_up" | undefined;
  ambiguous: boolean;
  declarations: readonly AnswerReading[];
  unseenReadings: readonly AnswerReading[];
  otherToolReadings?: readonly AnswerReading[];
  userFiles?: readonly UserFileReading[];
  matches: readonly VerifiedQuoteMatch[];
}

interface EvidenceQuote {
  source: string;
  lookup: SourceLineLookup | ComparisonSentenceLookup;
  match: VerifiedQuoteMatch | undefined;
}

function resolveEvidencePapers(
  sources: readonly { source: string; name: string; reading?: LinkedReadingCheck["reading"] }[],
  linkedPapers: LinkedPapers,
  receipts: readonly VerifiedReceipt[],
  observations: {
    declarations: ReadonlyMap<string, readonly AnswerReading[]>;
    userFiles: readonly UserFileReading[];
    otherToolReadings: ReadonlyMap<string, AnswerReading>;
    threadReadings: ReadonlyMap<string, AnswerReading>;
    checkedInAtlas: (source: string) => boolean;
    quotes: readonly EvidenceQuote[];
    quoteEvidence: QuoteEvidence;
  }
): ResolvedEvidencePaper[] {
  // Start with the completed check's sources. Group rows and attribute receipts by paper, since the check's
  // older comparison graph also joins identifiers through shared pages.
  const ambiguous = linkedPapers.ambiguousIdentities();
  const receiptsByPaper = linkedPapers.attributedReceipts(receipts);
  const rows = new Map<string, {
    name: string;
    shown: Set<ShownReading>;
    declarations: Set<AnswerReading>;
    otherToolReadings: Set<AnswerReading>;
    userFiles: UserFileReading[];
    matches: VerifiedQuoteMatch[];
    linked: boolean;
    atlasChecked: boolean;
  }>();
  const rowFor = (id: string, name = id, linked = false) => {
    let row = rows.get(id);
    if (row === undefined) {
      row = { name, shown: receiptReadings(receiptsByPaper.get(id) ?? [], false),
        declarations: new Set(), otherToolReadings: new Set(), userFiles: [], matches: [], linked, atlasChecked: false };
      rows.set(id, row);
    }
    return row;
  };
  for (const { source, name, reading } of sources) {
    const id = linkedPapers.identity(source);
    const row = rowFor(id, name, reading !== undefined);
    if (observations.checkedInAtlas(source) || linkedPapers.identifiers(id).some(observations.checkedInAtlas)) {
      row.atlasChecked = true;
    }
    const thread = observations.threadReadings.get(source);
    if (thread !== undefined) row.shown.add(thread);
    for (const reading of observations.declarations.get(source) ?? []) row.declarations.add(reading);
    const otherTool = observations.otherToolReadings.get(source);
    if (otherTool !== undefined) row.otherToolReadings.add(otherTool);
    for (const file of observations.userFiles.filter(file => file.source === source)) {
      if (!row.userFiles.some(previous => previous.source === file.source)) row.userFiles.push(file);
    }
  }

  const handlePapers = new Map<string, Set<string>>();
  for (const [id, records] of receiptsByPaper) {
    for (const { kind, claims } of records) {
      const handle = text(claims.handle);
      if (!SOURCE_TEXT_KINDS.has(kind) || handle === "") continue;
      const ids = handlePapers.get(handle) ?? new Set<string>();
      ids.add(id);
      handlePapers.set(handle, ids);
    }
  }
  const originPaper = (origin: QuoteTextOrigin): string | undefined => {
    if ("pmid" in origin) return linkedPapers.identity(origin.pmid);
    const ids = handlePapers.get(origin.handle);
    return ids?.size === 1 ? ids.values().next().value : undefined;
  };
  for (const { source, lookup, match } of observations.quotes) {
    const observed = observations.quoteEvidence.get(lookup);
    const claimed = linkedPapers.identity(source);
    for (const pmid of observed?.abstractPmids ?? []) {
      rowFor(linkedPapers.identity(pmid)).shown.add("abstract_only");
    }
    // The check can look in a different paper through a shared page. Add the paper whose text it actually used.
    // For a new row, show only a bibliographic identifier. A replay may only carry the saved lookup's source.
    const id = observed === undefined ? claimed
      : observed.matchOrigin === undefined ? undefined : originPaper(observed.matchOrigin);
    const row = id === undefined ? undefined : rows.get(id) ??
      (observed !== undefined && (isDoi(id) || isPmid(id) || isPmcid(id)) ? rowFor(id) : undefined);
    if (row === undefined) {
      if (match !== undefined) rows.get(claimed)?.matches.push({ ...match, unidentifiedOrigin: true });
      continue;
    }
    if (lookup.text === "abstract") row.shown.add("abstract_only");
    if (match !== undefined) row.matches.push(match);
  }
  return [...rows].map(([id, row]) => ({
    id, name: row.name, ambiguous: ambiguous.has(id), declarations: [...row.declarations], matches: row.matches,
    ...(row.otherToolReadings.size === 0 ? {} : { otherToolReadings: [...row.otherToolReadings] }),
    ...(row.userFiles.length === 0 ? {} : { userFiles: row.userFiles }),
    unseenReadings: [...row.declarations].filter((reading) =>
      !(reading === "atlas_checked" && row.atlasChecked) && !readingShown(reading, row.shown)),
    reading: deepestRead(row.shown) ?? (row.shown.has("partial_text") ? "partial_text" : undefined) ??
      (row.atlasChecked ? "atlas_checked" : row.linked ? linkedReading(row.shown) : deepestShown(row.shown)),
  }));
}

const RESOLVED_EVIDENCE = new WeakMap<FinalizeResearchOutput, readonly ResolvedEvidencePaper[]>();

/** Request-local evidence from a passing check. Receipts and quote lookup inputs stay server-side. */
export function resolvedEvidenceOf(result: FinalizeResearchOutput): readonly ResolvedEvidencePaper[] | undefined {
  return RESOLVED_EVIDENCE.get(result);
}

// What a passing check gives the meaning judge, by the result it returned; nothing else reads it, and it goes with the
// result object.
const MEANING_JUDGE_SOURCES = new WeakMap<FinalizeResearchOutput, MeaningJudgeSource>();

// The results whose check asked for a findings card that did not come (Codex's review of 17 Nov 2026, finding 5).
const FINDINGS_CARD_REQUESTED = new WeakSet<FinalizeResearchOutput>();
const FILE_ONLY_SOURCES = new WeakMap<FinalizeResearchOutput, ReadonlySet<string>>();

/** Request-local file-only papers and their signed bibliographic aliases; never the uploaded file. */
export function fileOnlySourcesOf(result: FinalizeResearchOutput): ReadonlySet<string> | undefined {
  return FILE_ONLY_SOURCES.get(result);
}
const FULL_RESEARCH_PENDING = new WeakSet<FinalizeResearchOutput>();

/** Publishing or additional optional review waits while verified full-research actions remain. */
export function fullResearchPendingOf(result: FinalizeResearchOutput): boolean {
  return FULL_RESEARCH_PENDING.has(result);
}

/**
 * Whether this result's check asked for a findings card that did not come, whether or not its notes show the request:
 * a request an earlier check of the turn gave is left out of the notes, and the card reminder still needs to know it.
 */
export function findingsCardRequested(result: FinalizeResearchOutput): boolean {
  return FINDINGS_CARD_REQUESTED.has(result);
}

/** What the meaning judge may read of this result's check: a passing check with a draft only. */
export function meaningJudgeSourceOf(result: FinalizeResearchOutput): MeaningJudgeSource | undefined {
  return MEANING_JUDGE_SOURCES.get(result);
}

// What a passing check asks to have looked up, by the result it returned (owner answer 237a).
const SOURCE_LINE_REQUESTS = new WeakMap<FinalizeResearchOutput, SourceLineRequest[]>();

/** Where this result's source lines may be looked up: a passing check whose lines haven't been yet. */
export function sourceLineRequestsOf(result: FinalizeResearchOutput): readonly SourceLineRequest[] | undefined {
  return SOURCE_LINE_REQUESTS.get(result);
}

// W173 proposal: keep only the renderer's choice in memory, by the exact final result object.
interface ComparisonClosing {
  // One-based positions of the checked points in the note, NOT their registration or input order.
  changed: number[];
  limited: number[];
  confirmed: number[];
  allConfirmed: boolean;
}
const COMPARISON_CLOSINGS = new WeakMap<FinalizeResearchOutput, ComparisonClosing>();

/** One instruction for both delivery halves, without changing the note, incoming declarations or published tool list. */
export function comparisonClosingGuidanceOf(result: FinalizeResearchOutput): string | undefined {
  if (result.plain_answer_note === undefined) return undefined;
  if (result.full_research_next !== undefined) {
    return "The full comparison is in `plain_answer_note`; no closing comparison while research continues.";
  }
  const closing = COMPARISON_CLOSINGS.get(result);
  // If no credited comparison was classified, fail closed instead of implying confirmation.
  if (closing === undefined) return "The full comparison is in `plain_answer_note`; no closing comparison.";
  const list = (points: number[]) => points.length < 2 ? points.join("") :
    points.slice(0, -1).join(", ") + " and " + points.at(-1);
  const changes = [...(closing.changed.length ? ["corrected " + list(closing.changed)] : []),
    ...(closing.limited.length ? ["limited " + list(closing.limited)] : [])];
  const selected = changes.length > 0 ? changes.join("; ")
    : closing.confirmed.length > 0 ? "confirmed " + list(closing.confirmed) : undefined;
  if (selected === undefined) {
    return "Say nothing about the quick answer: no change or confirmation in `plain_answer_note` is credited. " +
      "In the answer's language, name one decision-changing unchecked or unbacked point, if any, and call it unchecked or unbacked. " +
      "No new check is needed.";
  }
  // Positions identify precisely which points to use without repeating arbitrarily long claims or quotes.
  const opening = `Before ${result.saved_line === undefined ? "the check line" : "the saved and check lines"}, ` +
    "say in one or two short, plain sentences in the answer's language ";
  const what = changes.length > 0 ? "what this research changed compared with the registered quick answer"
    : closing.allConfirmed ? "that this research confirmed all registered points of the quick answer"
    : "that this research confirmed the following points of the registered quick answer";
  return opening + what + ". Use only these points of `plain_answer_note`, in its order: " + selected + ". " +
    (closing.allConfirmed ? "Don't copy the note or its quotations. " :
      "Don't copy the note, its quotations or the list of unchecked points. " +
      "Name one unchecked or unbacked point only if it changes action, and call it unchecked or unbacked. " +
      "If figures went unchecked, say so in that sentence. ") +
    "This needs no new final check.";
}

// The comparison's sentences a passing check asks to have looked up, by the result it returned (owner answer 416a).
const COMPARISON_SENTENCE_REQUESTS = new WeakMap<FinalizeResearchOutput, ComparisonSentenceRequest[]>();

/**
 * The papers' sentences this result's closing comparison gives, to look up where owner answer 416a's switch holds: a
 * passing check whose note is written and whose sentences haven't been looked up yet. Undefined otherwise.
 */
export function comparisonSentenceRequestsOf(result: FinalizeResearchOutput):
  readonly ComparisonSentenceRequest[] | undefined {
  return COMPARISON_SENTENCE_REQUESTS.get(result);
}

// What a passing check asks to have looked up of its study map, by the result it returned (owner answer 249a).
const STUDY_MAP_REQUESTS = new WeakMap<FinalizeResearchOutput, StudyMapRequests>();

/** The study map of a passing check that hasn't been looked up yet, as checked, and where each study's text may be. */
export function studyMapRequestsOf(result: FinalizeResearchOutput): StudyMapRequests | undefined {
  return STUDY_MAP_REQUESTS.get(result);
}

/** A checked card's backing lines in order, each with its finding and place, and where each may be looked up. */
export interface BackingRequests {
  lines: ReadonlyArray<{ finding: number; line: number; source: string; sentence: string; conclusion?: string | undefined }>;
  requests: readonly SourceLineRequest[];
}

// What a passing check asks to have looked up of its card's backing lines, by the result it returned (owner answer 252a).
const BACKING_REQUESTS = new WeakMap<FinalizeResearchOutput, BackingRequests>();

/** Where this result's card's backing lines may be looked up: a passing check whose lines haven't been yet. */
export function backingRequestsOf(result: FinalizeResearchOutput): BackingRequests | undefined {
  return BACKING_REQUESTS.get(result);
}

/** A checked news card's backing lines, as quotes to look up, and where each may be (Atlas news, stage 1). */
export interface NewsRequests {
  lines: readonly NewsLine[];
  requests: readonly NewsLineRequest[];
}

const NEWS_REQUESTS = new WeakMap<FinalizeResearchOutput, NewsRequests>();
const NEWS_DOI_VERIFIED = new WeakMap<FinalizeResearchOutput, boolean>();
const NEWS_PUBMED_FALLBACK_REQUESTS = new WeakMap<FinalizeResearchOutput, { doi: string }>();

/** Whether this result's news card's DOI is one the call's verified receipts name; undefined without a news card. */
export function newsDoiVerifiedOf(result: FinalizeResearchOutput): boolean | undefined {
  return NEWS_DOI_VERIFIED.get(result);
}

/**
 * The DOI whose PubMed record this passing check's news card needs read (FinalizeResearchOptions.newsPubmedFallback):
 * a key source the card quotes, which the full-text tool admitted no copy of and no record or text of was read.
 */
export function newsPubmedFallbackRequestOf(result: FinalizeResearchOutput): { doi: string } | undefined {
  return NEWS_PUBMED_FALLBACK_REQUESTS.get(result);
}

/** Where this result's news card's backing lines may be looked up: a passing check whose lines haven't been yet. */
export function newsRequestsOf(result: FinalizeResearchOutput): NewsRequests | undefined {
  return NEWS_REQUESTS.get(result);
}

// Why the meaning judge did not run, as its note says it.
const MEANING_JUDGE_SKIP_REASONS: Readonly<Record<string, string>> = {
  off: "it is off",
  daily_budget: "its daily cap is reached",
  error: "the call failed",
  timeout: "it timed out",
  refusal: "the model declined",
  unreadable: "its reply could not be read"
};

/** The meaning judge's reason, as its note gives it: " (reason)", or nothing when it gave none. */
function because(why: string): string {
  const reason = why.replace(/(?<![.\s])[.\s]+$/u, "");
  return reason === "" ? "" : ` (${reason})`;
}

/** A limit's opening words, to name it in a note: at most twelve words. */
function limitOpening(text: string): string {
  const words = text.replace(/\s+/gu, " ").trim().split(" ");
  return words.length <= 12 ? words.join(" ") : `${words.slice(0, 12).join(" ")}…`;
}

/**
 * The compound rule, module, case and section names in protocol texts, such as
 * DeepForumAuditActivationPrompt or NNTAndNNH: at least two capitals and a
 * lowercase letter, so single words (Rule, Purpose) and codes (FS190) are not
 * names an answer could leak.
 */
export function protocolNamesFrom(texts: readonly string[]): Set<string> {
  const names = new Set<string>();
  for (const text of texts) {
    for (const [, name] of [
      ...text.matchAll(/(?:name|id)="([A-Z][A-Za-z0-9]*)"/gu),
      ...text.matchAll(/<([A-Z][A-Za-z0-9]*)[\s>/]/gu)
    ]) {
      if (/[A-Z][^A-Z]*[A-Z]/u.test(name!) && /[a-z]/u.test(name!)) names.add(name!);
    }
  }
  return names;
}

// Retrieval and error codes, tool names and the internal action map's labels
// (REQUIRED_NOW, api_visible_complete, finalize_research) are snake case, which
// ordinary prose never uses; receipt and lock names can also appear as words.
const SNAKE_CASE_LABEL = /(?<![\w.-])[A-Za-z][A-Za-z0-9]*(?:_[A-Za-z0-9]+)+(?![\w-])/gu;
const INTERNAL_PHRASE = /\b(?:synthesis[ -]lock|research[ -]receipts?)\b|\brr1~/giu;
const CAPITALIZED_TOKEN = /(?<![A-Za-z0-9_-])[A-Z][A-Za-z0-9]*(?![A-Za-z0-9_-])/gu;
const ELEVEN_CHARACTERS = /(?<![A-Za-z0-9_-])[A-Za-z0-9_-]{11}(?![A-Za-z0-9_-])/gu;
// YouTube IDs are random: mixed case with a digit or underscore, which words
// (even hyphenated ones such as Self-Report) are not.
const looksLikeVideoId = (token: string) =>
  /^[A-Za-z0-9_-]{11}$/u.test(token) && /[A-Z]/u.test(token) && /[a-z]/u.test(token) && /[0-9_]/u.test(token);
// A sentence only the full deep forum-audit template contains.
const PASTED_FORUM_TEMPLATE = /strict-core cohort and separately labeled adjacent cohorts/iu;
const URL = /https?:\/\/\S+/gu;

/**
 * The internal labels a text would show a reader: snake-case tokens outside links (not a Reddit name after r/ or u/,
 * not a video ID, nor one `exempt` accepts), protocol names, and internal phrases. Exact token checks, the same in any
 * language; what the text means is not read.
 */
function internalLabels(text: string, protocolNames: ReadonlySet<string>,
  exempt: (token: string) => boolean = () => false): string[] {
  // Links may carry IDs and underscores legitimately; the words around them may not.
  const prose = text.replace(URL, " ");
  return [...new Set([
    ...[...prose.matchAll(SNAKE_CASE_LABEL)].filter((match) => {
      const prefix = prose.slice(Math.max(0, match.index - 2), match.index);
      return prefix !== "r/" && prefix !== "u/" && !looksLikeVideoId(match[0]) && !exempt(match[0]);
    }).map(([label]) => label),
    ...[...prose.matchAll(CAPITALIZED_TOKEN)].map(([name]) => name).filter((name) => protocolNames.has(name)),
    ...[...prose.matchAll(INTERNAL_PHRASE)].map(([label]) => label.toLowerCase())
  ])];
}

/** A lane the answer must report, with the answer's sentences the model says report each finding. */
interface AnswerLane {
  // As next steps name it: "the YouTube comments", or the community.
  name: string;
  // Where its quotes go.
  field: string;
  findings: readonly string[];
  // One set per entry that gave them: a community searched twice may quote in either.
  quotes: ReadonlyArray<Readonly<Record<string, string>>>;
  // Threads read there, one of which the answer links where it reports them.
  urls?: readonly string[];
}

// Every finding the YouTube comments lane reports, as community_findings names them.
const YOUTUBE_LANE_FINDINGS = [
  "benefit_reports", "no_effect_reports", "adverse_reports", "creators_versus_commenters", "effect_on_answer"
] as const;

// binaryGroups, binaryContrast and figureShown, which read these, are shared with the Atlas's numbers
// (binary-results.ts).
type BinaryResult = NonNullable<FinalizeResearchInput["binary_results"]>[number];

function answerDraftProblems(
  draft: string,
  context: {
    videoIds: string[];
    protocolNames: ReadonlySet<string>;
    caveats: readonly string[];
    lanes: readonly AnswerLane[];
    absenceQuotes: readonly string[];
    scaleResults: NonNullable<FinalizeResearchInput["scale_results"]>;
    binaryResults: readonly BinaryResult[];
    declaredQuotes: ReadonlyArray<{ at: string; quote: string }>;
    corrections: NonNullable<FinalizeResearchInput["corrections"]>;
    communityNames: readonly string[];
    keyTerms: NonNullable<FinalizeResearchInput["key_terms"]>;
    labPreparationQuotes: readonly string[];
    missingDeclaration: () => void;
    blockingProblem: (blockingRule: FinalCheckBlockingRule, problem: RuleInput) => void;
    answerLanguage?: string;
    renderings: ReadonlyArray<{ caveat: string; text: string }>;
  }
): RuleInput[] {
  const problems: RuleInput[] = [];
  // Links may carry IDs and underscores legitimately; the words around them may not.
  const prose = draft.replace(URL, " ");
  // What the answer must say is read from the prose a reader sees; what it must not show, from the whole draft.
  const shownBlocks = displayedProse(draft);
  const labels = internalLabels(draft, context.protocolNames, (token) =>
    [...context.caveats, ...context.communityNames].some((text) =>
      [...text.matchAll(SNAKE_CASE_LABEL)].some(([caveatToken]) => caveatToken === token)));
  if (labels.length > 0) {
    problems.push(
      joinRules(rule`The answer shows internal labels (${labels.slice(0, 8).join(", ")}${labels.length > 8 ? rule`, and more` : rule``}): `, "say what each means in plain words, or leave it out.")
    );
  }
  // Video IDs are letters, digits, "-" and "_", none of them special here.
  const bareIds = [...new Set([
    ...context.videoIds.filter((id) =>
      /^[A-Za-z0-9_-]{11}$/u.test(id) && new RegExp(`(?<![A-Za-z0-9_-])${id}(?![A-Za-z0-9_-])`, "u").test(prose)),
    ...[...prose.matchAll(ELEVEN_CHARACTERS)].map(([token]) => token).filter(looksLikeVideoId)
  ])].sort();
  if (bareIds.length > 0) {
    problems.push(
      joinRules(rule`The answer names video(s) by bare ID (${bareIds.slice(0, 10).join(", ")}`, rule`${bareIds.length > 10 ? rule`, and ${bareIds.length - 10} more` : rule``}): give each its linked title instead.`)
    );
  }
  if (PASTED_FORUM_TEMPLATE.test(draft)) {
    problems.push(
      joinRules("The answer pastes the full deep forum-audit prompt. Say what the deeper research would focus on and how to ", "start it, and offer the full prompt instead (\"Show me the full deeper-research prompt and help me fine-tune it\").")
    );
  }
  // Each lane researched reaches the answer, even when later sources dominate:
  // for each finding the model copies the answer's sentence(s) that report
  // it, and the gate checks that the answer shows them. Whether a sentence
  // reports its finding is left to the model that wrote both, in whatever
  // language it wrote them; no word list can judge that. A community beyond
  // YouTube is also linked, to a thread that was read, in a paragraph that
  // reports it, so a reader can check it.
  const showing = quoteLocator(shownBlocks);
  for (const lane of context.lanes) {
    if (lane.quotes.length === 0) {
      context.missingDeclaration();
      problems.push(
        joinRules(joinRules(rule`Give answer_quotes for ${lane.name} in ${lane.field}: for each finding, the sentence(s) of the answer that `, rule`report it, copied from answer_draft. The answer must report what ${lane.name} showed, even if the signal `), "is weak.")
      );
      continue;
    }
    const laneBlocks = new Set<number>();
    const unshown = new Set<string>();
    for (const quotes of lane.quotes) {
      for (const finding of lane.findings) {
        const blocks = showing(quotes[finding] ?? "");
        if (blocks.length === 0) unshown.add(finding);
        for (const index of blocks) laneBlocks.add(index);
      }
    }
    if (unshown.size > 0) {
      problems.push(
        joinRules(rule`For ${lane.name}, answer_quotes gives text the answer does not show (${[...unshown].join(", ")}): report `, "each finding in the answer, and copy the sentence(s) that report it exactly, from one paragraph or list item.")
      );
    }
    if (lane.urls !== undefined && laneBlocks.size > 0) {
      const laneLinks = new Set([...laneBlocks].flatMap((index) =>
        [...linkTargets(shownBlocks[index]!).matchAll(LINKED_URL)].map(([url]) => comparableUrl(url))));
      if (!lane.urls.some((url) => laneLinks.has(comparableUrl(url)))) {
        problems.push(rule`Link a thread you read from ${lane.name} in a paragraph that reports it, so a reader can check it.`);
      }
    }
  }
  const unshownAbsence = context.absenceQuotes.flatMap((quote, index) => showing(quote).length === 0 ? [index] : []);
  if (unshownAbsence.length > 0) {
    problems.push(
      joinRules(rule`${unshownAbsence.map((index) => `absence_claims[${index}]`).join(", ")} ${unshownAbsence.length === 1 ? rule`gives` : rule`give`} `, "text the answer does not show: copy each sentence exactly from answer_draft.")
    );
  }
  for (const [index, quote] of context.labPreparationQuotes.entries()) {
    if (showing(quote).length === 0) {
      problems.push(joinRules(rule`lab_preparation.answer_quotes[${index}] gives text the answer does not show: `, "the quote does not occur in answer_draft."));
    }
  }
  // As with absence_claims, undeclared results are invisible to this gate.
  // Meaning, direction and magnitude wording remain the model's declarations;
  // only the quote, scale name and declared numbers are checked here.
  for (const [index, result] of context.scaleResults.entries()) {
    const at = `scale_results[${index}]`;
    if (showing(result.quote).length === 0) {
      problems.push(rule`${at} gives text the answer does not show: the quote does not occur in answer_draft.`);
    }
    if (!result.quote.includes(result.scale)) {
      problems.push(rule`${at} quotes no scale name: the quote does not contain the declared scale name.`);
    }
    const numbers = extractUnsignedNumbers(result.quote);
    const missing = (values: readonly number[]) => values.filter((value) => !includesAbsoluteNumber(numbers, value));
    const missingRange = missing([result.range.min, result.range.max]);
    if (missingRange.length > 0) {
      problems.push(rule`${at} quotes no range: the quote does not contain ${missingRange.join(" and ")}.`);
    }
    const missingValues = missing(result.values);
    if (missingValues.length > 0) {
      problems.push(rule`${at} quotes no declared values: the quote does not contain ${missingValues.join(" and ")}.`);
    }
    if (result.benchmark !== "none_established" && !includesAbsoluteNumber(numbers, result.benchmark.value)) {
      problems.push(rule`${at} quotes no benchmark: the quote does not contain ${result.benchmark.value}.`);
    }
  }
  // Yes-or-no results (AskRigor#356; finalizeResearch checks their arithmetic): the quote shows each group's figure
  // as declared, its events and total or its rate as a percentage, and a number needed to treat or harm with its
  // follow-up (HRP NNTAndNNH). figureShown reads them, the one reading an Atlas finding's numbers get too: each number
  // in every reading and in digits of any script, the follow-up standing as its own number, and its own numbers
  // showing no rate. Whether the quote reports the declared outcome stays the model's declaration.
  for (const [index, result] of context.binaryResults.entries()) {
    const at = `binary_results[${index}]`;
    const shown = figureShown(result, result.quote);
    for (const { name, events, total, rate } of shown.groupsNotShown) {
      context.blockingProblem("numbers", joinRules(rule`${at} quotes no figure for ${name}: the quote contains neither its events and total `, rule`(${events} and ${total}) nor its rate (${Number(rate.toFixed(1))}%).`));
    }
    for (const field of shown.numbersNeededNotShown) {
      context.blockingProblem("numbers", joinRules(rule`${at} quotes no number needed to ${field === "nnt" ? rule`treat` : rule`harm`}: the quote does not `, rule`contain ${result[field]}.`));
    }
    if ((result.nnt !== undefined || result.nnh !== undefined) && !shown.followUpShown) {
      context.blockingProblem("numbers", joinRules(rule`${at} gives a number needed to treat or harm without its follow-up: the quote does not contain `, "the declared follow-up."));
    }
  }
  // A declared sentence is the answer's own words, so it is found only as whole words: not inside a longer word or number.
  const showingWhole = quoteLocator(shownBlocks, { wholeWords: true });
  const unshownDeclared = context.declaredQuotes.filter(({ quote }) => showingWhole(quote).length === 0).map(({ at }) => at);
  if (unshownDeclared.length > 0) {
    problems.push(
      joinRules(rule`${unshownDeclared.join(", ")} ${unshownDeclared.length === 1 ? rule`gives` : rule`give`} text the answer does not show: `, "copy each sentence exactly from answer_draft.")
    );
  }
  // A corrected statement is gone from the whole answer, its headings, tables
  // and summaries included, except inside the sentence saying what changed
  // (HRP CorrectionPropagationIsMandatory; lesson #29 by owner question 92).
  // Which statement was wrong stays the model's declaration; this is exact.
  if (context.corrections.length > 0) {
    for (const [index, { retracted, change }] of context.corrections.entries()) {
      if (retractedStatementShown(draft, retracted, [change])) {
        context.blockingProblem("retractions", joinRules(rule`corrections[${index}]'s wrong statement still appears in the answer outside its change `, "sentence: correct it everywhere, including headings, tables and summaries."));
      }
    }
  }
  // A term is explained where a reader first meets it (HRP
  // AudienceAccessibleTerminologyGate, FS227). Which terms count and whether
  // the explanation is good stay the model's judgment; the gate checks that
  // the declared explanation is shown, contains the term, and holds its first
  // use, compared as quotes are. A term written in capitals only, such as OR
  // for odds ratio or NO for nitric oxide, keeps its case, so the everyday
  // words its letters spell are not uses of it.
  if (context.keyTerms.length > 0) {
    const shownIn = (fold: (text: string) => string) =>
      shownBlocks.map((block) => fold(visibleText(block))).join("\n");
    const shown = { folded: shownIn(caveatText), cased: shownIn(casedCaveatText) };
    for (const [index, { term, explanation }] of context.keyTerms.entries()) {
      const at = `key_terms[${index}]`;
      const capitals = /\p{Lu}/u.test(term) && !/\p{Ll}/u.test(term);
      const fold = capitals ? casedCaveatText : caveatText;
      const shownText = capitals ? shown.cased : shown.folded;
      const termForm = fold(term);
      const explanationForm = quoteForm(explanation.replace(MARKDOWN_LINK_TEXT, "$1"), fold);
      const start = explanationForm === "" ? -1 : shownText.indexOf(explanationForm);
      if (start < 0) {
        problems.push(rule`${at} gives an explanation the answer does not show: copy the sentence exactly from answer_draft.`);
      } else if (termOccurrences(explanationForm, termForm).length === 0) {
        problems.push(joinRules(rule`${at}'s explanation does not contain its term "${term}": give the sentence that explains it `, "where the answer uses it."));
      } else {
        const first = termOccurrences(shownText, termForm)[0]!;
        if (first < start || first >= start + explanationForm.length) {
          problems.push(joinRules(rule`The answer uses "${term}" before ${at}'s explanation: explain it in plain words where the `, "answer first uses it."));
        }
      }
    }
  }

  return problems;
}

/**
 * Where a term occurs in normalized text. In scripts with letter case, which
 * separate words with spaces, an occurrence is a whole word, so "alt" is not
 * found inside "although"; elsewhere, an exact match anywhere counts.
 */
function termOccurrences(text: string, term: string): number[] {
  const characters = Array.from(term);
  const cased = (character: string | undefined): boolean =>
    character !== undefined && character.toLowerCase() !== character.toUpperCase();
  const wordCharacter = /[\p{L}\p{N}\p{M}]/u;
  const boundedStart = cased(characters[0]);
  const boundedEnd = cased(characters.at(-1));
  const found: number[] = [];
  if (term === "") return found;
  for (let index = text.indexOf(term); index >= 0; index = text.indexOf(term, index + 1)) {
    const before = /.$/su.exec(text.slice(Math.max(0, index - 2), index))?.[0];
    const after = /^./su.exec(text.slice(index + term.length, index + term.length + 2))?.[0];
    if (boundedStart && before !== undefined && wordCharacter.test(before)) continue;
    if (boundedEnd && after !== undefined && wordCharacter.test(after)) continue;
    found.push(index);
  }
  return found;
}

/**
 * Where the answer shows a quote: the displayed blocks (paragraphs, list
 * items, headings) that contain it, compared as caveats are, with a link
 * matched by its target or by its text. Exact and the same in any language.
 */
function quoteComparisonBlocks(shownBlocks: readonly string[]): [string, string][] {
  return shownBlocks.map((block) => [caveatText(linkTargets(block)), caveatText(visibleText(block))]);
}

function quoteLocator(shownBlocks: readonly string[], { wholeWords = false }: { wholeWords?: boolean } = {}):
  (quote: string) => number[] {
  const quoteBlocks = quoteComparisonBlocks(shownBlocks).map(([targets, text], index) => ({
    targets,
    text,
    // Compared as whole words, a link's edges are boundaries too (the review of #421).
    edged: wholeWords ? caveatText(visibleTextWithLinkEdges(shownBlocks[index]!)) : undefined
  }));
  const contains = wholeWords ? (text: string, quote: string) => wholeOccurrence(text, quote)
    : (text: string, quote: string) => text.includes(quote);
  return (quote: string): number[] => {
    const [byTarget, byText] = quoteForms(quote);
    if (!/[\p{L}\p{N}]/u.test(byTarget)) return [];
    return quoteBlocks.flatMap(({ targets, text, edged }, index) =>
      contains(targets, byTarget) || contains(text, byText) || (edged !== undefined && contains(edged, byText)) ? [index] : []);
  };
}

/** A rendering's normalized characters, and their places in the marked block when it contains links. */
interface SafetyQuoteView {
  text: string;
  byTarget: boolean;
  source?: number[];
  comparable: boolean;
}

/** Link text and target occupy the same link when comparing different renderings. Keep exact offsets within a rendering. */
function safetyQuoteBlock(block: string) {
  const marked = caveatText(block);
  const links = new Map<number, number>();
  if (!block.includes(LINK_OPEN)) {
    const views = [{ text: marked, byTarget: true, comparable: true }, { text: marked, byTarget: false, comparable: true }];
    return { links, findingViews: views, claimViews: views };
  }
  const render = (form: "target" | "label" | "edges"): SafetyQuoteView => {
    const byTarget = form === "target";
    const edges = form === "edges";
    const plain = byTarget ? linkTargets(block) : edges ? visibleTextWithLinkEdges(block) : visibleText(block);
    const text = caveatText(plain);

    const chars: string[] = [];
    const source: number[] = [];
    const append = (char: string, at: number) => {
      if (char === " " && (!chars.length || chars.at(-1) === " ")) return;
      chars.push(char);
      source.push(at);
    };
    let linkStart = -1;
    let targetMarker = -1;
    for (let at = 0; at < marked.length; at++) {
      const char = marked[at]!;
      if (char === LINK_OPEN) {
        // Nested links or a normalization across link boundaries can erase the correspondence.
        if (linkStart !== -1) return { text, byTarget, comparable: false };
        linkStart = at;
        if (edges) append(" ", at);
      } else if (char === LINK_TARGET) {
        targetMarker = at;
      } else if (char === LINK_CLOSE) {
        if (edges) append(" ", at);
        if (byTarget) {
          // Identical spellings share character offsets. Otherwise only the link itself is common to both views.
          const identical = marked.slice(linkStart + 1, targetMarker) === marked.slice(targetMarker + 1, at);
          for (let offset = linkStart + 1; offset < at; offset++) {
            const labelOffset = offset < targetMarker ? offset : linkStart + (offset - targetMarker);
            links.set(offset, identical ? labelOffset : linkStart);
          }
        }
        linkStart = -1;
        targetMarker = -1;
      } else if (linkStart === -1 || byTarget === (targetMarker !== -1)) {
        append(char, at);
      }
    }
    if (chars.at(-1) === " ") {
      chars.pop();
      source.pop();
    }
    return { text, byTarget, source, comparable: chars.join("") === text };
  };
  const target = render("target");
  const label = render("label");
  const edged = render("edges");
  return { links, findingViews: [target, label], claimViews: edged.text === label.text ? [target, label] : [target, label, edged] };
}

function* quoteOccurrences(text: string, quote: string, wholeWords: boolean): Generator<number> {
  if (quote === "") return;
  if (!wholeWords) {
    for (let at = text.indexOf(quote); at >= 0; at = text.indexOf(quote, at + 1)) yield at;
    return;
  }
  const boundary = wholeQuoteBoundary(quote);
  for (let at = text.indexOf(quote); at >= 0;) {
    if (boundary.start(text, at) && boundary.end(text, at)) yield at;
    // The review of 12 Dec 2026 (finding 1): the start's word boundary is tested before the quote's letters are compared
    // again. A place whose first character runs on from the one before it holds no whole-word occurrence, so the search
    // resumes at the next place that can; in a run of one letter a long quote's letters were compared at every place.
    let next = at + 1;
    while (next < text.length && !boundary.start(text, next)) next++;
    at = text.indexOf(quote, next);
  }
}

/**
 * A quote's places in one rendering of a block, found once, as far as a comparison needs them, and kept as plain start
 * positions: a list no longer than the block (the review of 12 Dec 2026, finding 1: each pair of quotes searched the
 * block again from its start, so five findings and 20 long safety quotes in one paragraph kept the check busy for
 * seconds).
 */
class QuotePlaces {
  private readonly starts: number[] = [];
  private readonly search: Iterator<number>;
  private exhausted = false;

  constructor(text: string, quote: string, wholeWords: boolean) {
    this.search = quoteOccurrences(text, quote, wholeWords);
  }

  /** The start of the quote's place at this index, in order, or undefined past its last place. */
  at(index: number): number | undefined {
    while (!this.exhausted && this.starts.length <= index) {
      const next = this.search.next();
      if (next.done) this.exhausted = true;
      else this.starts.push(next.value);
    }
    return this.starts[index];
  }
}

/** The places of every quote looked up in one block, each rendering and quote searched once. */
function blockQuotePlaces(): (text: string, quote: string, wholeWords: boolean) => QuotePlaces {
  const byText = new Map<string, Map<string, QuotePlaces>>();
  return (text, quote, wholeWords) => {
    let quotes = byText.get(text);
    if (quotes === undefined) byText.set(text, quotes = new Map());
    const key = `${wholeWords ? "w" : "a"}${quote}`;
    let places = quotes.get(key);
    if (places === undefined) quotes.set(key, places = new QuotePlaces(text, quote, wholeWords));
    return places;
  };
}

function safetyQuoteMatches(views: readonly SafetyQuoteView[], forms: [string, string], wholeWords: boolean,
  placesOf: ReturnType<typeof blockQuotePlaces>) {
  if (!/[\p{L}\p{N}]/u.test(forms[0])) return [];
  return views.flatMap((view) => {
    const quote = forms[view.byTarget ? 0 : 1];
    const places = placesOf(view.text, quote, wholeWords);
    return places.at(0) === undefined ? [] : [{ view, length: quote.length, places }];
  });
}

type SafetyQuoteMatch = ReturnType<typeof safetyQuoteMatches>[number];

/** Compare ordered occurrences with two cursors over each quote's places, found once per block and rendering. */
function safetyQuotesOverlap(left: SafetyQuoteMatch, right: SafetyQuoteMatch, links: ReadonlyMap<number, number>): boolean {
  const sameView = left.view === right.view;
  if (!sameView && (!left.view.comparable || !right.view.comparable)) return true;
  const crossLink = left.view.byTarget !== right.view.byTarget;
  const position = (view: SafetyQuoteView, offset: number) => {
    if (sameView || view.source === undefined) return offset;
    const at = view.source[offset]!;
    return crossLink ? links.get(at) ?? at : at;
  };
  let leftIndex = 0;
  let rightIndex = 0;
  let leftAt = left.places.at(leftIndex);
  let rightAt = right.places.at(rightIndex);
  while (leftAt !== undefined && rightAt !== undefined) {
    if (position(left.view, leftAt + left.length - 1) < position(right.view, rightAt)) {
      leftAt = left.places.at(++leftIndex);
    } else if (position(right.view, rightAt + right.length - 1) < position(left.view, leftAt)) {
      rightAt = right.places.at(++rightIndex);
    } else {
      return true;
    }
  }
  return false;
}

/**
 * Owner answer 490a with 2b (10 December 2026): while saved findings show on the Atlas at once, "a finding the AI
 * declares as a safety claim (safe or unsafe, for a use or a group) waits for the daily quick-answer test, as every
 * finding does today". The places (from 0) of a checked card's findings tied to a declared safety claim: a finding is
 * tied when an occurrence of its answer_quote and an occurrence of a safety_claims quote cover at least one of the same
 * characters of one displayed block. A finding's quote is found as the card check finds it (anywhere in the text), a
 * safety quote as the declaration check finds it (as whole words, a link's edges being boundaries), each with a link by
 * its target or by its text. Occurrences are compared by their places in the block; between the two forms, a link whose
 * text and target differ counts as one place. Exact and the same in any language: no word decides it, and a finding's
 * kind and direction are never read, so benefit and harm are treated alike.
 *
 * When in doubt a finding counts as tied. Every finding: with no answer, with no safety_claims (passed as undefined
 * whenever safetyClaimsComplete finds the call's declaration incomplete), or when a safety quote is found nowhere.
 * One finding: when its own quote is found nowhere, or when its places and a safety quote's in one block can't be
 * lined up between the two forms (nested links). Found only in different link forms and clearly apart, they don't tie
 * (the review of 12 Dec 2026, finding 3). An empty list declares no safety claim and ties nothing. Leaving the list
 * out is the build's choice, not the owner's answer (docs/design-decisions.md).
 */
function safetyClaimTies(
  draft: string | undefined,
  findings: ReadonlyArray<{ answer_quote: string }>,
  safetyClaims: ReadonlyArray<{ quote: string }> | undefined
): number[] {
  const every = findings.map((_, index) => index);
  if (draft === undefined || safetyClaims === undefined) return every;
  if (safetyClaims.length === 0) return [];
  const claims = safetyClaims.map(({ quote }) => quoteForms(quote));
  const own = findings.map(({ answer_quote }) => quoteForms(answer_quote));
  const foundClaims = new Set<number>();
  const foundFindings = new Set<number>();
  const tied = new Set<number>();
  for (const block of displayedProse(draft)) {
    const { findingViews, claimViews, links } = safetyQuoteBlock(block);
    const placesOf = blockQuotePlaces();
    const declared = claims.map((forms, index) => {
      const matches = safetyQuoteMatches(claimViews, forms, true, placesOf);
      if (matches.length) foundClaims.add(index);
      return matches;
    });
    for (const [index, forms] of own.entries()) {
      if (tied.has(index)) continue;
      const matches = safetyQuoteMatches(findingViews, forms, false, placesOf);
      if (!matches.length) continue;
      foundFindings.add(index);
      if (declared.some((claim) => matches.some((a) => claim.some((b) => safetyQuotesOverlap(a, b, links))))) {
        tied.add(index);
      }
    }
  }
  if (foundClaims.size !== claims.length) return every;
  return every.filter((index) => tied.has(index) || !foundFindings.has(index));
}

/**
 * Whether a quote occurs in normalized text as whole words (the owner regressions on #412's build, judged 6 Nov 2026): an
 * edge that is a letter of a script with letter case, which separates words with spaces, may not run on into another
 * such letter, a digit or a combining mark, and an edge that is a digit, in any script, into another digit, so "3%" is
 * not found in "13%" nor "harm" in "harmless". A letter of a script without case, which may not separate words, is no
 * run-on ("SSRI" in "はSSRI群"), and neither is a superscript ("placebo¹"), only a decimal digit (the review of #421).
 * Letters of scripts without case match anywhere, as termOccurrences matches a term. Exact and the same in any language.
 */
function wholeOccurrence(text: string, quote: string): boolean {
  return !quoteOccurrences(text, quote, true).next().done;
}

function wholeQuoteBoundary(quote: string): {
  /** Whether a place's start is a word boundary for the quote: the character before it doesn't run on into it. */
  start: (text: string, index: number) => boolean;
  /** Whether the end of the quote placed here is one. */
  end: (text: string, index: number) => boolean;
} {
  const characters = Array.from(quote);
  const digit = /\p{Nd}/u;
  const mark = /\p{M}/u;
  const cased = (character: string): boolean => character.toLowerCase() !== character.toUpperCase();
  const edge = (inside: string, outside: string | undefined): boolean => outside === undefined ||
    (cased(inside) ? !(cased(outside) || digit.test(outside) || mark.test(outside))
      : digit.test(inside) ? !digit.test(outside) : true);
  const first = characters[0]!;
  const last = characters.at(-1)!;
  // The start depends only on the character before it, so each character is judged once.
  const startAfter = new Map<string, boolean>();
  return {
    start: (text, index) => {
      if (index === 0) return true;
      // The code point that ends just before the index, as Array.from reads it.
      const low = text.charCodeAt(index - 1);
      const high = index >= 2 ? text.charCodeAt(index - 2) : 0;
      const before = low >= 0xdc00 && low <= 0xdfff && high >= 0xd800 && high <= 0xdbff
        ? text.slice(index - 2, index) : text[index - 1]!;
      let judged = startAfter.get(before);
      if (judged === undefined) startAfter.set(before, judged = edge(first, before));
      return judged;
    },
    end: (text, index) => edge(last, Array.from(text.slice(index + quote.length, index + quote.length + 2))[0]),
  };
}

/**
 * Whether a quote shows in any of the given blocks outside every longer quote that holds it (the third check of 5 Nov
 * 2026): "full text read", met only inside "full text read from a copy the AI found", says nothing of its own there.
 * Compared as quoteLocator compares, by a link's target and by its text, so exact and the same in any language.
 */
function quoteShownBeyond(shownBlocks: readonly string[], quote: string, others: readonly string[],
  at: readonly number[]): boolean {
  const [byTarget, byText] = quoteForms(quote);
  const longer = others.map(quoteForms).filter(([target, text]) =>
    (target.length > byTarget.length && target.includes(byTarget)) || (text.length > byText.length && text.includes(byText)));
  if (longer.length === 0) return true;
  return at.some((index) => {
    let targets = caveatText(linkTargets(shownBlocks[index]!));
    let text = caveatText(visibleText(shownBlocks[index]!));
    for (const [target, words] of longer) {
      if (target !== "") targets = targets.split(target).join("\u0000");
      if (words !== "") text = text.split(words).join("\u0000");
    }
    return (byTarget !== "" && targets.includes(byTarget)) || (byText !== "" && text.includes(byText));
  });
}

/** Meaning belongs to the reader; this gate compares only shown and declared text. */
function checkSecondReading(input: FinalizeResearchInput | undefined, reading: FinalizeResearchOptions["secondReading"],
  nextSteps: Pick<RuleInput[], "push">, onDismissed?: (step: CheckRule, reason: string) => void
): FinalizeResearchOutput["second_reading"] {
  if (reading === undefined) return undefined;
  if (reading.status === "skipped") return { status: "skipped", reason: reading.reason, findings: 0, open: 0, dismissed: 0 };
  const labels = {
    safety_claims: "a harm or safety statement",
    key_terms: "a specialized term the answer relies on",
    scale_results: "a scale or questionnaire result"
  };
  const showing = quoteLocator(displayedProse(input?.answer_draft ?? ""));
  const findings = reading.findings.filter(({ kind, quote }) => Object.hasOwn(labels, kind) && showing(quote).length > 0);
  const dismissals = (input?.reader_dismissed ?? []).map(({ quote, reason }) => ({ forms: quoteForms(quote), reason }));
  // One wording for the note and for a dismissed finding, so the findings ledger knows them as the same finding.
  const step = (kind: SecondReaderKind, quote: string): CheckRule =>
    rule`A second reading found a sentence that looks like ${labels[kind]} not in the declarations: ${JSON.stringify(quote)}. Declare it in ${kind}, or list it in reader_dismissed with a one-line reason.`;
  let open = 0;
  let dismissed = 0;
  for (const { kind, quote } of findings) {
    const normalized = quoteForms(quote);
    const dismissal = dismissals.find((other) => normalized.some((text, i) => text === other.forms[i]));
    if (dismissal !== undefined) {
      dismissed += 1;
      onDismissed?.(step(kind, quote), dismissal.reason);
      continue;
    }
    const covered = kind === "key_terms"
      ? (input?.key_terms ?? []).some(({ term }) => normalized.some((text, i) =>
        termOccurrences(text, quoteForms(term)[i]!).length > 0))
      : (input?.[kind] ?? []).some((declared) => quoteForms(declared.quote).some((text, i) =>
        text.length > 0 && (text.includes(normalized[i]!) || normalized[i]!.includes(text))));
    if (covered) continue;
    open += 1;
    nextSteps.push(step(kind, quote));
  }
  return { status: "ran", findings: findings.length, open, dismissed };
}

type FindingsCardCheck = FinalizeResearchOutput["findings_card"];

const noFindingsCard = (): FindingsCardCheck => ({ status: "absent", problems: [] });

const closedFindingsLibrary = (): FindingsCardCheck => ({
  status: "closed",
  problems: ["AskRigor's findings library is not open yet, so the card was not checked or saved."]
});

const privateFindings = (): FindingsCardCheck => ({ status: "private", problems: [] });

/** Whether this call's research account has the findings library open: saved (free) or offered (paid private). */
const findingsOpen = (options: FinalizeResearchOptions): boolean =>
  options.findings === "save" || options.findings === "offer";

/**
 * Checks a findings card against this call. Each finding's sentence must be
 * shown in the answer (the answer_quotes check, exact and the same in any
 * language); each source must be one this call verified; a full_text_read or
 * community_checked tag must rest on a source of that kind; the card must
 * declare whom its findings would help, a public declaration saying who else
 * faces them and what they could change (owner answer 156a, 2026-10-22); a
 * public card must give the fields the Atlas pages need, whose exact parts are
 * checked against this call's binary_results, absence claims and literature
 * search receipts (Atlas phase 3, findings/card-fields.ts); and the card must
 * pass the privacy screen its save runs. Whether a sentence states its finding,
 * the other tags, whether the findings would help other people, and a
 * finding's kind, subject, direction and topic are the model's declarations,
 * which the owner reviews before accepting a card.
 */
function findingsCardCheck(
  card: FindingsCard,
  context: {
    shown: (quote: string) => boolean;
    verified: (source: string) => boolean;
    studyAudited: (source: string) => boolean;
    videoAudited: (source: string) => boolean;
    answerFigures: readonly AnswerFigure[];
    searched: (database: string, query: string, dateRange?: { start: string; end: string }) => boolean;
    absenceStates: (quote: string) => readonly string[];
    researchBehind: ResearchBehindContext;
  }
): FindingsCardCheck {
  const problems: RuleInput[] = [];
  card.findings.forEach((finding, index) => {
    const at = `findings_card.findings[${index}]`;
    if (!context.shown(finding.answer_quote)) {
      problems.push(
        joinRules(rule`${at}.answer_quote gives text the answer does not show: copy the sentence that states this finding exactly `, "from answer_draft, from one paragraph or list item.")
      );
    }
    const unverified = finding.sources.filter((source) => !context.verified(source));
    if (unverified.length > 0) {
      const identifiers = unverified.filter(isSourceIdentifier);
      if (identifiers.length > 0) problems.push(
        joinRules(rule`${at}.sources lists ${identifiers.join(", ")}, which this call did not verify: cite key sources validated or `, "read as leads here, by DOI, PMID or PMCID, and videos audited here, by video ID.")
      );
      finding.sources.forEach((source, place) => {
        if (isSourceIdentifier(source)) return;
        if (invalidSourceIsPrivate(source) || terminalFindingsPrivacyReason(source) !== undefined) {
          const terminal = terminalFindingsPrivacyReason(source);
          const reason = terminal ?? screenFindingsText(source);
          problems.push(joinRules(rule`${at}.sources[${place}] looks like it holds ${reason === undefined ? "private material" : FINDINGS_PRIVACY_PROBLEMS[reason]}: the card is refused for privacy. `,
            terminal === undefined ? PRIVACY_OMISSION_GUIDANCE : TERMINAL_PRIVACY_GUIDANCE));
          return;
        }
        problems.push(rule`${at}.sources[${place}] is not a verified source identifier. For a public official report, book or archival record, use record_citations (kind, identifier, edition_or_version, issuer if known, locator, exact passage, claim; for a public page actually read here, url and exact read_receipt). The link goes in url, not sources or identifier. Never move private links or invent a citation.`);
      });
    }
    if (finding.tags.includes("full_text_read") && !finding.sources.some(context.studyAudited)) {
      problems.push(rule`${at} is tagged full_text_read, but none of its sources was read with a full-text method audit here.`);
    }
    if (finding.tags.includes("community_checked") && !finding.sources.some(context.videoAudited)) {
      problems.push(rule`${at} is tagged community_checked, but none of its sources is a video whose comments were audited here.`);
    }
    if (new Set(finding.tags).size < finding.tags.length) problems.push(rule`${at}.tags lists a tag more than once.`);
  });
  // Owner answer 156a (2026-10-22): only the declaration's presence and its fields are checked, exactly; whether the
  // findings would help other people stays the model's judgment, by the test the field describes. A card without it,
  // from an app whose tool list predates it, is reported like any other problem: not saved or offered, and the answer
  // goes ahead. With personal_only, who_else and what_it_changes are not used.
  const declared = card.public_value;
  if (declared === undefined) {
    problems.push(
      joinRules(joinRules("findings_card.public_value is missing: say whether these findings would help other people, as ", '{"scope":"public","who_else":"…","what_it_changes":"…"}, or only this person, as {"scope":"personal_only"}. '), "Without it the card is not saved or offered.")
    );
  } else if (declared.scope === "public") {
    if (declared.who_else === undefined) {
      problems.push(joinRules("findings_card.public_value.who_else is missing: with scope public, say who else faces these ", "findings, in general terms."));
    }
    if (declared.what_it_changes === undefined) {
      problems.push(joinRules("findings_card.public_value.what_it_changes is missing: with scope public, say what these findings ", "could change in what those people do or believe."));
    }
  }
  // Atlas phase 3: the fields the pages need, required on a public card; a card without them, as from an app whose
  // tool list predates them, is reported like any other problem, and the answer goes ahead.
  problems.push(...cardFieldProblems(card, {
    required: declared?.scope === "public",
    answerFigures: context.answerFigures,
    searched: context.searched,
    absenceStates: context.absenceStates
  }));
  // Owner answer 252a: the backing lines, the figures' sources and the forum signals (findings/research-behind.ts).
  problems.push(...researchBehindProblems(card, context.researchBehind));
  // A source that is not an identifier is already unverified above.
  for (const problem of screenFindingsCard(card)) {
    const { field, reasonCode } = problem;
    if (reasonCode === "not_a_source_identifier") continue;
    if (recordIdentifierLinkProblem(card, problem)) {
      problems.push(rule`findings_card.${field} holds the record's page link: the link goes in url with its exact read_receipt; identifier takes the name or number the issuer gives the record. Do not invent an identifier or use a private link.`);
      continue;
    }
    if (cardAmbiguousCountProblem(card, problem)) {
      problems.push(joinRules(rule`findings_card.${field} looks like a phone number or grouped count; the field is refused. `, COUNT_FORM_GUIDANCE));
      continue;
    }
    if (reasonCode === "record_video_link") {
      problems.push(joinRules(rule`AskRigor cannot keep a YouTube link in findings_card.${field}. The whole card is refused. `,
        PRIVACY_OMISSION_GUIDANCE));
      continue;
    }
    const terminal = reasonCode === "secret_like_data" || (reasonCode === "prompt_injection_like_text" &&
      cardTexts(card).some(([at, value]) => at === field && terminalFindingsPrivacyReason(value) !== undefined));
    problems.push(joinRules(rule`findings_card.${field} looks like it holds ${FINDINGS_PRIVACY_PROBLEMS[reasonCode]}: the card is refused for privacy. `,
      terminal ? TERMINAL_PRIVACY_GUIDANCE
        : reasonCode === "direct_identifier" && !field.includes(".record_citations[") ? STUDY_FIGURE_GUIDANCE
        : PRIVACY_OMISSION_GUIDANCE));
  }
  return problems.length === 0 ? { status: "checked", problems: [] } : { status: "rejected", problems: problems.map(ruleText) };
}

/** A plain answer's claim with what the research found and, for a change, what backs it. */
interface ComparedClaim {
  claim: string;
  outcome: PlainAnswerOutcome;
  quote?: string;
  work?: VerifiedWork;
  /** Forum threads read here that back it (owner answer 210b). */
  threads?: ReadonlyArray<{ url: string; title?: string | undefined; readHere: boolean }>;
  /**
   * The comparison gave it as confirmed, corrected or qualified, but the check could not show what backs that, so the
   * note counts it as not checked and says the research claims to have checked it (owner answer 413a).
   */
  saidChecked?: true;
  /** The existing meaning-judge note asks for this credit to be taken out or substantiated. */
  judgeDoubted?: true;
  /**
   * Owner answer 416a, where its switch holds: the studies behind it read without an audit, how many papers back it in
   * all (audited or not), and the paper's sentence AskRigor found, which the note shows.
   */
  read?: ComparisonReadings;
  papers?: number;
  sentence?: ShownSentence;
}

type RegisteredPlainAnswer =
  // first: the number manage_research_access gave the first claim, 1 on an account whose claims the menu accounts for
  // (owner answer 413a), as its receipt signs, and 0 otherwise.
  // health: whether the research target touches health or safety, as its receipt signs it (hq; owner answer 482c).
  | { status: "registered"; claims: string[]; first: 0 | 1; fullResearchOrder?: number; health?: boolean; plan?: string[]; namedVideoOpenedFirst?: true }
  | { status: "no_receipt" | "other_account" | "other_target" | "after_research" };

/**
 * The plain answer this call compares with the answer: of the plain-answer receipts this account signed for this
 * research target, the latest one issued before every research receipt passed here, by the signed issue order. Its
 * claims are their digests (plainAnswerClaimDigest), in the order registered.
 */
function registeredPlainAnswer(
  verified: readonly VerifiedReceipt[],
  account: string,
  target: string
): RegisteredPlainAnswer {
  const plain = verified.filter(({ kind }) => kind === "plain_answer");
  if (plain.length === 0) return { status: "no_receipt" };
  const own = plain.filter(({ claims }) => text(claims.acct) === account);
  if (own.length === 0) return { status: "other_account" };
  const forTarget = own.filter(({ claims }) => text(claims.target) === target && list(claims.claims).length > 0);
  if (forTarget.length === 0) return { status: "other_target" };
  // Research began with the earliest receipt passed here, whatever it was made for: a plain answer written after it,
  // even for a later question, could draw on that research. HRP's core is loaded, as inspect asks, before it.
  const research = verified.filter(({ kind }) => kind !== "plain_answer" && kind !== "finalization" &&
    kind !== "protocol_core" && kind !== "research_coverage");
  // The named video is the person's source, not research elsewhere. Only these exact signed reading kinds
  // qualify and only for the video IDs the candidate registration signed from the person's words.
  const namedReading = (plain: VerifiedReceipt, receipt: VerifiedReceipt): boolean =>
    (receipt.kind === "youtube_video_metadata" || receipt.kind === "youtube_video_claims" ||
      receipt.kind === "youtube_video_pending" || receipt.kind === "youtube_video_unread") &&
    typeof receipt.claims.video === "string" && list(plain.claims.vids).includes(receipt.claims.video);
  const latest = forTarget.filter(plain => research.every(receipt =>
    registrationOrder(plain) < receiptOrder(receipt) || namedReading(plain, receipt)))
    .sort((left, right) => receiptOrder(left) - receiptOrder(right) || left.index - right.index)
    .at(-1);
  return latest === undefined ? { status: "after_research" } : { status: "registered",
    claims: list(latest.claims.claims), first: text(latest.claims.first) === "1" ? 1 : 0,
    ...(latest.claims.plan === undefined ? {} : { plan: list(latest.claims.plan) }),
    ...(research.some(receipt => namedReading(latest, receipt) && receiptOrder(receipt) < registrationOrder(latest))
      ? { namedVideoOpenedFirst: true as const } : {}),
    ...(latest.claims.fr !== "1" ? {} : { fullResearchOrder: registrationOrder(latest) }),
    ...(latest.claims.hq === "1" ? { health: true } : latest.claims.hq === "0" ? { health: false } : {}) };
}

/**
 * How long the research took, for the end of the plain-answer note (owner answer 279a, from the owner's report
 * AskRigor#434: "every user would want to know why that 52 minutes was really worthwhile"): from the earliest research
 * receipt passed here to this check, by the receipts' signed issue times. Nothing under a minute; past three hours, in
 * hours, with the reminder that it may include time spent waiting for the person.
 */
function researchTimeSentence(verified: readonly VerifiedReceipt[], now: Date): string {
  const times = verified.filter(({ kind }) => !NOT_RESEARCH_KINDS.has(kind))
    .map(({ issuedAt }) => Date.parse(issuedAt)).filter(Number.isFinite);
  if (times.length === 0) return "";
  const minutes = Math.round((now.getTime() - Math.min(...times)) / 60_000);
  if (minutes < 1) return "";
  if (minutes > 180) {
    return ` The research ran for about ${Math.round(minutes / 60)} hours from its first research call to this check, ` +
      "which may include time spent waiting for the person's replies.";
  }
  return ` The research took about ${minutes} ${minutes === 1 ? "minute" : "minutes"}, from its first research call ` +
    "to this check.";
}

/**
 * The short look-up the final check exempts from the Atlas lookup (a question with no real-world outcome, about
 * something other than a symptom or a test, comparing no treatments and buying nothing), read from the declarations
 * alone; AskRigor#477's dossier asks for none after one.
 */
export function shortLookupDeclared(input: FinalizeResearchInput): boolean {
  return input.community_evidence === "not_relevant" &&
    input.not_relevant_reason !== undefined && input.not_relevant_basis === "no_real_world_outcome" &&
    input.question_about === "other" && input.treatment_choice !== "compared" &&
    input.commercial_review_applicability?.status !== "required" &&
    input.shopping?.status !== "buy_options" && input.shopping?.status !== "no_live_option_found";
}

// These receipts track the plain answer, final check, research map (owner answer 143a), HRP's core (owner answer 412a)
// and the coverage plan. They do not record research work.
const NOT_RESEARCH_KINDS: ReadonlySet<ResearchReceiptKind> = new Set(["plain_answer", "finalization", "research_map",
  "protocol_core", "research_coverage"]);

/**
 * Whether a receipt passed here shows that HRP's core was given in this research (owner answer 412a, option c): this
 * account's plain answer, whose registration handed it over, or load_protocol's own receipt for it.
 */
function hrpCoreShown(verified: readonly VerifiedReceipt[], account: string, digest?: string): boolean {
  return verified.some(({ kind, claims }) => HRP_CORE_CLAIM.test(text(claims.hrp)) &&
    (digest === undefined || text(claims.hrp) === digest) &&
    (kind === "protocol_core" || (kind === "plain_answer" && text(claims.acct) === account)));
}

// What filing this research's map asks of the model, in the words of the tool that files it.
const RESEARCH_MAP_FILING = "submit_research_contribution, a RESEARCH_FRONTIER proposal of its searches, the studies " +
  "found and the leads left open, deidentified as that tool's description shows, never the chat";

/** A paid private answer whose save offer also asks to file this research's map (owner answer 143a). */
export const RESEARCH_MAP_OFFERED = "The offer also asks to file this research's map. Only after the user's yes to " +
  `it, save the card with save_research_findings and file the map with ${RESEARCH_MAP_FILING}, with userConsent ` +
  '"yes_to_this_save" and finalizationReceipt, the finalization_receipt of this check. If the user accepts only one ' +
  "of the two, do only that one; without a yes, file nothing.";

/**
 * The reminder a free contributor's final check gives when its research did work a quick answer cannot do and no map
 * of it was filed (owner answer 143a: "Free accounts aren't asked: the final check reminds the AI to file the map").
 * Since 11 Nov 2026 the filing's own result says how the answer shows it (its closing line once this turn's check has
 * passed, or its receipt with the others before), so filing asks for no new check of its own.
 */
export function researchMapReminder(work: VerifiedWork): string {
  return `This research includes ${verifiedWorkPhrase(work)}, work a quick answer does not do, and no map of it was ` +
    `filed after it began. File it with ${RESEARCH_MAP_FILING}; the free contributor agreement covers it, so the user ` +
    "is not asked. Its result says how the answer shows the map was filed; filing needs no new final check of its " +
    "own. Nothing here holds back the answer. " + LIBRARY_HOUSEKEEPING_GUIDANCE;
}

// Why an active research account's answer ends without the plain-answer note; nothing is held back for it. Each reason
// says why, then how a call restores the note where one can, then what to do for a later question. After a repeat pass,
// the turn's last check, the way to restore it is left out (13 Nov 2026): it asks for another call in this turn, which
// that result says not to make, and the next turn's first check gives it again.
const NEXT_PLAIN_ANSWER = " For a later question, register its plain answer before researching it.";
const PLAIN_ANSWER_REASONS = {
  no_receipt: ["No plain answer registered with manage_research_access before this research was passed in receipts, " +
    "so the answer ends without the note comparing it with one.", " If its receipt was omitted or failed to verify, " +
    "copy the original research_receipt from manage_research_access exactly into receipts to restore the note " +
    "when the receipt verifies.", NEXT_PLAIN_ANSWER],
  // The receipt marked plain_answer was passed and did not verify.
  receipt_unverified: ["The receipt marked plain_answer did not verify, so the answer ends without the note comparing " +
    "it with the quick answer.", " Copy the original research_receipt from manage_research_access exactly into " +
    "receipts to restore the note when the receipt verifies and the comparison is backed.", ""],
  other_account: ["The plain answer passed was registered by another account, so the answer ends without the note " +
    "comparing it with one.", "", NEXT_PLAIN_ANSWER],
  // #434 (8 Nov 2026): a check given the question in other words after a "continue" lost the comparison, and nothing
  // said how to get it back. Whether two wordings ask the same question is the AI's to judge, not this check's.
  other_target: ["The plain answer passed was registered for another research target, so the answer ends without the " +
    "note comparing it with this research.", " If it is the quick answer to this same question, worded differently " +
    "here, call again with research_target word for word as given to register_plain_answer (only case and spacing " +
    "are ignored); its result quoted it.", NEXT_PLAIN_ANSWER],
  after_research: ["The plain answer passed was registered after a research receipt passed here was issued, so it " +
    "cannot show what a quick answer would have said, and the answer ends without the note.", " If a plain answer for " +
    "this research target was registered before the research began, pass its research_receipt with the others: the " +
    "check compares that one.", " For a later question, register its plain answer before researching it, and pass " +
    "only receipts issued after it."],
  note_off: ["This account has turned off the note comparing the answer with its plain answer, so the answer ends " +
    "without it; manage_research_access with action set_plain_answer_note turns it back on.", "", ""]
} as const;
/** Why no note compares the answer with a plain answer; `lastCheck` leaves out the call that would restore one. */
function plainAnswerReason(status: keyof typeof PLAIN_ANSWER_REASONS, lastCheck: boolean): string {
  const [why, restore, next] = PLAIN_ANSWER_REASONS[status];
  return `${why}${lastCheck ? "" : restore}${next}`;
}

/**
 * What a plain-answer receipt signs for each claim: 16 hex characters of its SHA-256, compared as quotes are, so the
 * receipt holds no text of the plain answer and its size is the same in any language. finalize_research finds each
 * claim the comparison copies by it.
 */
export function plainAnswerClaimDigest(claim: string): string {
  return createHash("sha256").update(`askrigor:plain-answer-claim:v1\0${quoteForms(claim)[1]}`, "utf8")
    .digest("hex").slice(0, 16);
}

/**
 * Whether a claim stands as a sentence of a text, as the answer check reads a caveat: it begins a paragraph or list
 * item or follows a sentence's end, and ends its sentence, by Unicode's sentence-ending punctuation, so "。" and "?"
 * end one too; in a script that ends sentences without punctuation, only a whole paragraph or list item stands alone.
 * Compared as quotes are, so exact and the same in any language.
 */
export function sentencesOf(text: string): (claim: string) => boolean {
  const blocks = displayedProse(text).map((block) => caveatText(linkTargets(block)));
  return (claim) => statesCaveat(blocks, claim);
}

/**
 * Text in quotation marks, exactly as given, ending its sentence. A sentence may end inside closing brackets, quotation
 * marks or Markdown emphasis: a bolded quote's "**" after its full stop drew a stray period in #394's run.
 */
function quotation(text: string): string {
  const quoted = text.trim();
  return `\u201C${quoted}\u201D${/\p{STerm}[\p{Pe}\p{Pf}"'*_]*$/u.test(quoted) ? "" : "."}`;
}

/**
 * The forum threads behind a claim, in the words the note shows (owner answer 210b): the AI's own reading, named, since
 * AskRigor cannot verify what a thread says. Three are named, so a claim with many does not fill the note.
 */
function readThreadsPhrase(threads: ReadonlyArray<{ url: string; title?: string | undefined; readHere: boolean }>): string {
  const named = threads.slice(0, 3).map(({ url, title, readHere }) => {
    const shown = title?.replace(/[[\]]/gu, "").trim();
    return `[${shown === undefined || shown === "" ? "this thread" : shown}](${url})${readHere ? "" : " (unseen by AskRigor)"}`;
  });
  const more = threads.length - named.length;
  const moreUnseen = threads.slice(3).filter(({ readHere }) => !readHere).length;
  const count = threads.length === 1 ? "1 forum thread" : `${threads.length} forum threads`;
  return `${threads.every(({ readHere }) => readHere) ? `${count} read here` : count} ` +
    `(${named.join(", ")}${more > 0 ? ` and ${more} more${moreUnseen > 0 ? `, ${moreUnseen} unseen by AskRigor` : ""}` : ""})`;
}

/** The order the note gives the claims the research checked in (owner answer 413a): what it changed first. */
const NOTE_ORDER: Readonly<Record<PlainAnswerOutcome, number>> = { corrected: 0, qualified: 1, confirmed: 2, not_checked: 3 };

/** Claims as a closing line of the note lists them: each quoted exactly, the last one ending the sentence. */
function quotations(claims: readonly string[]): string {
  return claims.map((claim, index) => index === claims.length - 1 ? quotation(claim) : `\u201C${claim.trim()}\u201D`)
    .join("; ");
}

/**
 * The note a checked answer ends with (owner answer 140b): what the research found in the quick answer it would have
 * given without AskRigor, each claim quoted exactly, including its figures (31 Oct regressions). Owner answer 413a (24
 * Nov 2026, after "it said 'the plain answer would have said X, but askrigor didn't check that' like over and over"):
 * the claims the research corrected come first, then those it qualified, then those it confirmed, in the order
 * registered within each, each with the answer's own sentence and what backs it, for example "Without AskRigor, a
 * quick answer would have said: “X.” This research corrected that, from full-text audits of 2 studies: “Y.”" The rest
 * close the note in one line each: the claims it did not check, then those it says it checked but did not show what
 * backs.
 *
 * Owner answer 416a (24 Nov 2026), where its switch holds (`closing`, closing-comparison.ts): what backs a change also
 * counts the studies read without an audit, saying how ("from the abstract of 1 study", "from the full text of 1 study,
 * methods not audited"); a change resting on a study is the research's only with the paper's sentence AskRigor found in
 * a text it fetched, which the note then shows ("In the study's abstract, AskRigor found: “Z.”"), and otherwise "The AI
 * says this research confirmed that"; and a note that shows a sentence ends by saying what finding one shows.
 */
function plainAnswerNote(compared: readonly ComparedClaim[], draft: string, closing = false, namedVideoFirst = false):
  { note: string; closing: ComparisonClosing } {
  const numbers = extractUnsignedNumbers(displayedProse(draft).map(visibleText).join("\n"));
  // Array.prototype.sort is stable, so claims with one outcome keep the order registered.
  const checked = compared.filter(({ outcome }) => outcome !== "not_checked")
    .sort((left, right) => NOTE_ORDER[left.outcome] - NOTE_ORDER[right.outcome]);
  const unchecked = compared.filter(({ outcome, saidChecked }) => outcome === "not_checked" && saidChecked !== true)
    .map(({ claim }) => claim);
  const unbacked = compared.filter(({ saidChecked }) => saidChecked === true).map(({ claim }) => claim);
  const leadFirst = namedVideoFirst ? "After looking up the video you named, before the rest of the research, the quick answer" :
    "Without AskRigor, a quick answer would have";
  // The full note still shows the original comparison. Its closing instruction cannot re-credit a point
  // that the existing meaning-judge notes ask the answer to take back.
  const selected: ComparisonClosing = { changed: [], limited: [], confirmed: [], allConfirmed: false };
  const lines = checked.map(({ claim, outcome, quote, work, threads, read, papers, sentence, judgeDoubted }, index) => {
    const lead = index === 0 ? leadFirst : namedVideoFirst ? "It also" : "It would also have";
    // Each reaches a passing note only with its checked quote. A confirmed or qualified claim whose figures the
    // checked draft does not show says so, rather than seeming to confirm them (31 Oct).
    const figuresUnchecked = outcome !== "corrected" &&
      extractUnsignedNumbers(claim).some((value) => !includesAbsoluteNumber(numbers, value));
    const onPaper = (papers ?? 0) > 0;
    // A development-variant point attributed only to the AI is not independently backed here.
    // A confirmed point with unchecked figures is limited, not a complete confirmation.
    if (!judgeDoubted && (!closing || !onPaper || ownTextSentence(sentence))) {
      if (outcome === "corrected") selected.changed.push(index + 1);
      else if (outcome === "qualified" || figuresUnchecked) selected.limited.push(index + 1);
      else selected.confirmed.push(index + 1);
    }
    if (!closing) {
      const bases = [...(work === undefined ? [] : [verifiedWorkPhrase(work)]), ...(threads === undefined ? [] : [readThreadsPhrase(threads)])];
      const from = bases.length === 0 ? "" : `, from ${bases.join(" and ")}`;
      return `${lead} said: ${quotation(claim)} This research ${outcome} that${from}${figuresUnchecked ? ", but not its figures" : ""}: ${quotation(quote!)}`;
    }
    const parts = [...comparisonWorkParts(work ?? NO_VERIFIED_WORK, read ?? { fullTexts: 0, abstracts: 0 }),
      ...(threads === undefined ? [] : [readThreadsPhrase(threads)])];
    const from = parts.length === 0 ? "" : `, from ${joinedParts(parts)}`;
    const shown = sentence === undefined ? "" : ` ${shownSentenceLine(sentence, papers === 1, quotation)}`;
    return `${lead} said: ${quotation(claim)} ${comparisonVerb(outcome, onPaper, ownTextSentence(sentence))}${from}` +
      `${figuresUnchecked ? ", but not its figures" : ""}: ${quotation(quote!)}${shown}`;
  });
  const opening = leadFirst + " said:";
  if (unchecked.length > 0) {
    lines.push(lines.length === 0
      ? `${opening} ${quotations(unchecked)} This research did not check ${unchecked.length === 1 ? "that" : "those points"}.`
      : `It did not check ${unchecked.length === 1 ? "one other point" : `${unchecked.length} other points`} of the quick ` +
        `answer: ${quotations(unchecked)}`);
  }
  if (unbacked.length > 0) {
    const them = unbacked.length === 1 ? "it" : "them";
    lines.push(lines.length === 0
      ? `${opening} ${quotations(unbacked)} This research says it checked ${unbacked.length === 1 ? "that" : "those points"}, ` +
        `but did not show what backs ${them}.`
      // "too" only after claims it checked: after unchecked claims alone, it would say something was checked.
      : `It says it checked ${unbacked.length === 1 ? "one more point" : `${unbacked.length} more points`}` +
        `${checked.length > 0 ? " too" : ""}, but did not show what backs ${them}: ${quotations(unbacked)}`);
  }
  // Owner answer 416a: a sentence found shows that its words are in the paper, never that they prove the point.
  if (closing && checked.some(({ sentence }) => sentence !== undefined)) lines.push(SHOWN_SENTENCES_SAY);
  selected.allConfirmed = selected.confirmed.length === compared.length && compared.length > 0;
  return { note: lines.join(" "), closing: selected };
}

/** No work of the kinds a findings card counts, for a point whose note names only other readings (owner answer 416a). */
const NO_VERIFIED_WORK: VerifiedWork = { studies: 0, videos: 0, absences: 0, corrections: 0 };

// Bounded and closed to brackets and parentheses, so a long draft is read in linear time.
const MARKDOWN_LINK = /\[[^[\]\n]{0,500}\]\(([^\s()[\]]{1,2048})\)/gu;
// The same link, by its text.
const MARKDOWN_LINK_TEXT = /\[([^[\]\n]{0,500})\]\([^\s()[\]]{1,2048}\)/gu;

/** A caveat as the check compares it: a link by its target, so its text may change. */
const caveatForm = (caveat: string): string => caveatText(caveat.replace(MARKDOWN_LINK, "$1"));

// Quotation marks a quote may come wrapped in, in any script's style.
const QUOTE_MARK = /["'\p{Pi}\p{Pf}]/u;
const SENTENCE_MARK = /\p{STerm}/u;

/**
 * A quote as the answer check compares it: as a caveat is, without the
 * quotation marks around it or its closing sentence mark. It is read from
 * each end, so its length bounds the work.
 */
function quoteForm(quote: string, fold: (text: string) => string = caveatText): string {
  const text = fold(quote);
  let start = 0;
  let end = text.length;
  while (start < end && QUOTE_MARK.test(text.charAt(start))) start += 1;
  while (end > start && (QUOTE_MARK.test(text.charAt(end - 1)) || SENTENCE_MARK.test(text.charAt(end - 1)) ||
    text.charAt(end - 1) === " ")) end -= 1;
  return text.slice(start, end).trim();
}

/** A quote's two forms as the answer check compares them: each link by its target, and by its text. */
function quoteForms(quote: string): [string, string] {
  return [quoteForm(quote.replace(MARKDOWN_LINK, "$1")), quoteForm(quote.replace(MARKDOWN_LINK_TEXT, "$1"))];
}

/** Whether two declared quotes are one sentence, compared as the answer check compares a quote: by link target or text. */
export function sameQuote(left: string, right: string): boolean {
  const [ours, theirs] = [quoteForms(left), quoteForms(right)];
  return ours.some((form, index) => /[\p{L}\p{N}]/u.test(form) && form === theirs[index]);
}

/** The pages a text links to, compared as two links to one page are. */
const linksIn = (text: string): Set<string> =>
  new Set([...text.replace(MARKDOWN_LINK, " $1 ").matchAll(LINKED_URL)].map(([url]) => comparableUrl(url)));

/** Text as the caveat check compares it: Unicode composition, quotes, dashes, emphasis, spacing and case ignored. */
/**
 * A key source as a limit names it: the label the answer gives it, then its identifier, so a reader of the panel can
 * tell which study the limit means (owner, 30 Oct: it listed "Only part of the text of 29340206", a number the answer
 * never shows). A source with no label, or labelled by its identifier, is named by the identifier alone.
 */
function keySourceName(source: { id: string; answer_marker?: string | undefined }): CheckRule {
  const label = source.answer_marker;
  return label === undefined || label.toLowerCase() === source.id.toLowerCase()
    ? rule`${source.id}`
    : rule`"${label}" (${source.id})`;
}

function caveatText(text: string): string {
  return casedCaveatText(text).toLowerCase();
}

/** caveatText with case kept, for a term written in capitals. */
function casedCaveatText(text: string): string {
  return text
    .normalize("NFC")
    .replace(/[\u2018\u2019\u02BC]/gu, "'")
    .replace(/[\u201C\u201D]/gu, "\"")
    .replace(/[\u2013\u2014]/gu, "-")
    .replace(/[*_`]/gu, "")
    .replace(/\s+/gu, " ")
    .trim();
}

/**
 * Whether a caveat stands as a sentence of its own: it begins a block or
 * follows a sentence's end, and ends its sentence. Embedded ("It is false
 * that …"), quoted or continued, it is not stated. A sentence ends with
 * Unicode's sentence-ending punctuation, so "。", "؟" and "।" end one too, with
 * or without a space after it; in a script that ends sentences without
 * punctuation, a caveat stands alone only as its own paragraph or list item.
 */
function statesCaveat(blocks: readonly string[], caveat: string): boolean {
  const core = caveatForm(caveat).replace(/\p{STerm}$/u, "");
  // A rendering of marks alone states nothing, and an empty one would match everywhere.
  if (!/[\p{L}\p{N}]/u.test(core)) return false;
  return blocks.some((block) => {
    for (let at = block.indexOf(core); at >= 0; at = block.indexOf(core, at + 1)) {
      const before = block.slice(Math.max(0, at - 2), at);
      const after = block.charAt(at + core.length);
      if ((at === 0 || /\p{STerm} ?$/u.test(before)) && (after === "" || /\p{STerm}/u.test(after))) return true;
    }
    return false;
  });
}

const videoLink = (video: string, text: string): string => `[${text}](https://www.youtube.com/watch?v=${video})`;

// An internal reason, not a state that a full-text lead receipt can sign.
const FULL_READ_UNAUDITED = Symbol("full_read_unaudited");

/**
 * The one caveat for unaudited key studies with a lead, each linked by its
 * identifier, so several leads read as one sentence rather than a run of
 * identical ones.
 */
function unreadStudiesCaveats(studies: ReadonlyMap<string, string | typeof FULL_READ_UNAUDITED | undefined>): string[] {
  // A DOI may contain parentheses, which would end a Markdown link, and "<" or ">", which no link carries as they are.
  const link = (id: string) => `[this study](${isDoi(id)
    ? doiUrl(decodedDoi(id)).replace(/\(/gu, "%28").replace(/\)/gu, "%29")
    : isPmid(id) ? `https://pubmed.ncbi.nlm.nih.gov/${id}/` : `https://www.ncbi.nlm.nih.gov/pmc/articles/${id}/`})`;
  // Studies whose lead receipt signed the same reason share one sentence, which
  // says what stopped the reading: a public copy read only in part is not one
  // that was unavailable (the 2026-10-15 owner regressions).
  const groups = new Map<string | typeof FULL_READ_UNAUDITED, string[]>();
  for (const [id, state] of studies) {
    const reason = state === FULL_READ_UNAUDITED || (state !== undefined && Object.hasOwn(UNREAD_STUDY_REASONS, state))
      ? state : "UNAVAILABLE";
    groups.set(reason, [...groups.get(reason) ?? [], link(id)]);
  }
  return [...groups].map(([reason, links]) => {
    const listed = links.length === 1 ? links[0]! : `${links.slice(0, -1).join(", ")} and ${links.at(-1)}`;
    if (reason === FULL_READ_UNAUDITED) return links.length === 1
      ? `The full text of ${listed} was read, but its methods were not audited by AskRigor.`
      : `The full texts of ${listed} were read, but their methods were not audited by AskRigor.`;
    const [one, several] = UNREAD_STUDY_REASONS[reason]!;
    // A study read through another tool was read: the sentence says by what, and that AskRigor did not audit it.
    if (reason === "OTHER_TOOL") return `${(links.length === 1 ? one : several).replace("{links}", () => listed)}.`;
    const mayExistElsewhere = reason === "NO_COPY_FOUND_AFTER_EXPANDED_SEARCH" || reason === "PAYWALL_OR_LOGIN_REQUIRED";
    return links.length === 1
      ? `${one.replace("{links}", () => listed)}, so its methods were not checked${mayExistElsewhere ? "; an open copy may still exist elsewhere" : ""}.`
      : `${several.replace("{links}", () => listed)}, so their methods were not checked${mayExistElsewhere ? "; open copies may still exist elsewhere" : ""}.`;
  });
}

// What stopped a key study's full text from being read, as its lead receipt
// signed it, for one study and for several.
const UNREAD_STUDY_REASONS: Readonly<Record<string, readonly [string, string]>> = {
  ROUTE_FAILED: [
    "AskRigor could not fetch the full text of {links} because a full-text service kept failing",
    "AskRigor could not fetch the full texts of {links} because full-text services kept failing"
  ],
  NO_COPY_FOUND_AFTER_EXPANDED_SEARCH: [
    "AskRigor's routes found no open copy of {links} that they could read in full",
    "AskRigor's routes found no open copies of {links} that they could read in full"
  ],
  PAYWALL_OR_LOGIN_REQUIRED: [
    "A copy of {links} that AskRigor tried needs a login or a subscription",
    "Copies of {links} that AskRigor tried need a login or a subscription"
  ],
  UNAVAILABLE: ["AskRigor did not obtain the full text of {links}", "AskRigor did not obtain the full texts of {links}"],
  OTHER_TOOL: [
    "One key study, {links}, was read through another tool (not audited, unseen by AskRigor)",
    "Key studies {links} were read through another tool (not audited, unseen by AskRigor)"
  ],
  ABSTRACT_ONLY: ["Only the abstract of {links} was readable", "Only the abstracts of {links} were readable"],
  PARTIAL_TEXT_READABLE: ["AskRigor could read only part of {links}", "AskRigor could read only part of {links}"],
  CANDIDATE_FOUND_FETCH_BLOCKED: [
    "A public copy of {links} was found, but AskRigor could not fetch it",
    "Public copies of {links} were found, but AskRigor could not fetch them"
  ],
  IDENTITY_MISMATCH: [
    "No copy of {links} could be verified as the same paper",
    "No copies of {links} could be verified as the same papers"
  ]
};

// Links as the answer shows them: a link's destination or a bare URL.
const LINKED_URL = /https?:\/\/[^\s<>()]+/giu;

/** A page as receipts and links are compared: no fragment, no www., no tracking parameters, no trailing slash. */
function paperPageKey(value: string): string {
  try {
    const url = new globalThis.URL(value);
    url.hash = "";
    url.hostname = url.hostname.replace(/^www\./iu, "");
    for (const key of [...url.searchParams.keys()]) if (NON_THREAD_PARAMETER.test(key)) url.searchParams.delete(key);
    url.pathname = url.pathname.replace(/\/+$/u, "") || "/";
    return url.href;
  } catch {
    return value;
  }
}

/**
 * Structural check of one displayed link: its path contains the study's DOI or has its PMID or PMCID as a segment,
 * or it is a page AskRigor's receipts tied to the study, compared as thread links are. Rule 1 reads links so, as it did
 * before 6 November 2026 (the review of #422, third round). The path is read without its query and fragment, a
 * doi.org link's included. A known limit: a DOI is found as text, so a link to a longer DOI that begins with it counts
 * too (10.1136/bmj.n712 for 10.1136/bmj.n71), and a PMID counts as any whole segment of any address.
 */
function keyStudyLinked(link: string, identifiers: readonly string[], pages: ReadonlyMap<string, string>): boolean {
  if (pages.has(paperPageKey(link)) || identifiers.some((id) => /^https?:\/\//iu.test(id) && paperPageKey(link) === paperPageKey(id))) return true;
  let path: string;
  try { path = decodeURIComponent(new globalThis.URL(link).pathname).toLowerCase(); }
  catch { return false; }
  return identifiers.some((id) => isDoi(id)
    ? path.includes(id.toLowerCase())
    : path.split("/").some((part) => part.replace(/[.,;:!?]+$/u, "") === id.toLowerCase()));
}

/** Whether a link's path or query names a DOI, so names its own paper. */
function linkNamesDoi(link: string): boolean {
  try {
    const url = new globalThis.URL(link);
    return /10\.\d{4,9}\//u.test(decodeURIComponent(`${url.pathname}${url.search}`));
  } catch {
    return false;
  }
}

/**
 * Whether an address names a paper, so that a news card's quote from it is never a web page's (the review of #521, F1): a
 * DOI in its path or query, a PMCID as a part of either, or a PMID in PubMed's, NCBI's or Europe PMC's own addresses,
 * whatever follows it. Read as given and decoded. Any other address names none: a journal's own page that holds no
 * identifier, say, which code can't tell from another site's.
 */
export function addressNamesPaper(address: string): boolean {
  let url: URL;
  try {
    url = new globalThis.URL(address.trim());
  } catch {
    return false;
  }
  const given = `${url.pathname}${url.search}`;
  const forms = [given];
  try {
    forms.push(decodeURIComponent(given));
  } catch {
    // An escape that decodes to no text leaves the address as given.
  }
  if (forms.some((form) => /10\.\d{4,9}\//u.test(form) || /(?:^|[/=])PMC[1-9]\d{0,8}(?![a-z0-9])/iu.test(form))) return true;
  const host = url.hostname.toLowerCase().replace(/^www\./u, "");
  const parts = url.pathname.toLowerCase().split("/").slice(1);
  return parts.some((part) => /^[1-9]\d{0,8}$/u.test(part)) && (host === "pubmed.ncbi.nlm.nih.gov" ||
    (host === "ncbi.nlm.nih.gov" && (parts[0] === "pubmed" || parts[0] === "pmc")) ||
    (host === "europepmc.org" && parts.includes("med")));
}

/**
 * The paper a link names exactly, for the studies an answer links (the review of #422, third round), or undefined:
 * - a page receipts of one paper sign, on any host, compared as receipts' pages are (pageOf), first;
 * - a doi.org or dx.doi.org link's DOI: its path, decoded, without its query or fragment, read as acquisition reads it;
 * - a PubMed, PubMed Central or Europe PMC page in those sites' own address forms, with nothing after the identifier
 *   but a slash: pubmed.ncbi.nlm.nih.gov/PMID, ncbi.nlm.nih.gov/pubmed/PMID, ncbi.nlm.nih.gov/pmc/articles/PMCID or
 *   /pmc/articles/pmid/PMID, pmc.ncbi.nlm.nih.gov/articles/PMCID, europepmc.org/article/ or /abstract/ MED/PMID or
 *   PMC/PMCID, and europepmc.org/articles/PMCID.
 * Any other address names no paper, a publisher's or a preprint server's that holds a DOI included: a version, a view
 * or a longer DOI can follow the DOI there, and code can't tell which. A Europe PMC record of another source (a
 * preprint's PPR page, say) is named only by a receipt that signs it: no receipt ties its own id to a DOI.
 */
export function exactLinkPaper(link: string, pageOf: (link: string) => string | undefined): string | undefined {
  const signed = pageOf(link);
  if (signed !== undefined) return signed;
  let url: URL;
  try {
    url = new globalThis.URL(link);
  } catch {
    return undefined;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return undefined;
  const host = url.hostname.toLowerCase().replace(/^www\./u, "");
  if (host === "doi.org" || host === "dx.doi.org") {
    let path = url.pathname;
    try {
      path = decodeURIComponent(path);
    } catch {
      // An escape that decodes to no text leaves the path as given, as acquisition reads it (doiFromInput).
    }
    const doi = normalizeIdentifier(path.replace(/^\/+/u, "").replace(/\/+$/u, ""));
    return isDoi(doi) ? doi : undefined;
  }
  const parts = url.pathname.replace(/\/$/u, "").split("/").slice(1);
  const lower = parts.map((part) => part.toLowerCase());
  const pmid = (value: string | undefined) => value !== undefined && /^[1-9]\d{0,8}$/u.test(value) ? value : undefined;
  const pmcid = (value: string | undefined) => value !== undefined && /^PMC[1-9]\d{0,8}$/iu.test(value)
    ? value.toUpperCase() : undefined;
  const at = (...path: string[]) => parts.length === path.length + 1 && path.every((part, index) => lower[index] === part);
  const last = parts.at(-1);
  switch (host) {
    case "pubmed.ncbi.nlm.nih.gov":
      return at() ? pmid(last) : undefined;
    case "ncbi.nlm.nih.gov":
      return at("pubmed") ? pmid(last) : at("pmc", "articles") ? pmcid(last)
        : at("pmc", "articles", "pmid") ? pmid(last) : undefined;
    case "pmc.ncbi.nlm.nih.gov":
      return at("articles") ? pmcid(last) : undefined;
    case "europepmc.org":
      return at("articles") ? pmcid(last)
        : at("article", "med") || at("abstract", "med") ? pmid(last)
        : at("article", "pmc") || at("abstract", "pmc") ? pmcid(last) : undefined;
    default:
      return undefined;
  }
}

/**
 * Whether a link holds a DOI as a token: "10.", four to nine digits, "/" and more, at the start of its decoded path or
 * query or after a "/" or "=" in it.
 */
function linkHoldsDoi(link: string): boolean {
  try {
    const url = new globalThis.URL(link);
    return /(?:^|[/=])10\.\d{4,9}\/[^/?#&\s]/u.test(decodeURIComponent(`${url.pathname}${url.search}`));
  } catch {
    return false;
  }
}

// The punctuation a sentence ends a bare address with, in any script: closing quotes and guillemets, an ellipsis, and
// the ideographic and full-width stops, commas, colons and closing brackets of Chinese, Japanese and Korean text, as
// trimLinkEnd trims Latin punctuation. No DOI, PMID or PMCID ends with them.
const SENTENCE_END_AFTER_LINK = /[\u00BB\u2019\u201C\u201D\u203A\u2026\u3001\u3002\u3009\u300B\u300D\u300F\u3011\uFF01\uFF09\uFF0C\uFF0E\uFF1A\uFF1B\uFF1F]+$/u;

/**
 * Each link a displayed line shows, in the line's order, with the words a reader sees for it, for the studies an
 * answer links (rule 1 reads links as before, with linksFor). A Markdown link is its destination exactly as written,
 * backslash escapes read, with its text; it is always clear, and so is an autolink in angle brackets. A bare address
 * is read up to white space and trimmed of the punctuation a sentence ends it with, with no words; it is clear only
 * when white space or the line's end follows it and no character outside ASCII is left in it. Otherwise the sentence
 * may run on into it with no space, as Chinese, Japanese and Korean text does, and code can't tell where the address a
 * reader's link opens ends. Even when clear, a bare address's end is only as exact as its trimming: Markdown's own
 * marks (a table's "|", an italic "_") or a word joined by an apostrophe can still run on into it.
 */
function labeledLinks(line: string): Array<{ label: string; url: string; clear: boolean; bare: boolean }> {
  const found: Array<{ label: string; url: string; clear: boolean; bare: boolean }> = [];
  const bare = (text: string) => {
    const shown = visibleText(text);
    for (const match of shown.matchAll(/https?:\/\/[^\s<>]+/giu)) {
      let url = match[0];
      for (let previous = ""; previous !== url;) {
        previous = url;
        url = trimLinkEnd(url.replace(SENTENCE_END_AFTER_LINK, ""));
      }
      const after = shown[match.index + match[0].length];
      const autolink = after === ">" && shown[match.index - 1] === "<";
      const ended = after === undefined || /\s/u.test(after) || autolink;
      found.push({ label: "", url, clear: ended && /^[\x21-\x7E]+$/u.test(url), bare: !autolink });
    }
  };
  const link = new RegExp(`${LINK_OPEN}([^${LINK_OPEN}${LINK_TARGET}]*)${LINK_TARGET}([^${LINK_CLOSE}]*)${LINK_CLOSE}`, "gu");
  let from = 0;
  for (const match of line.matchAll(link)) {
    bare(line.slice(from, match.index));
    const url = match[2]!.replace(/\\([!-/:-@[-`{-~])/gu, "$1");
    if (/^https?:\/\//iu.test(url)) {
      found.push({ label: visibleText(match[1]!).replace(/\s+/gu, " ").trim(), url, clear: true, bare: false });
    }
    from = match.index + match[0].length;
  }
  bare(line.slice(from));
  return found;
}

/** How a linked study is named: the answer's words for its link, then its identifier, or the identifier alone. */
function linkedStudyName(label: string, id: string): string {
  // A semicolon separates the studies in the result's line and the panel's, so one in a label becomes a comma.
  const words = [...label.replace(/[;；]/gu, ",")].slice(0, 80).join("").trim();
  return words === "" || words.toLowerCase() === id.toLowerCase() || /^https?:\/\//iu.test(words) ? id
    : `"${words}" (${id})`;
}

// Receipts that tie one paper's identifiers, and sometimes a page, together (see PaperLinks).
const PAPER_TIE_KINDS: ReadonlySet<string> = new Set([
  "pubmed_record", "doi_resolution", "full_text_read", "study_audit", "review_audit"
]);
const PAPER_ID_FIELDS = ["id", "doi", "pmid", "pmcid"] as const;
const PAPER_LINK_FIELDS = [...PAPER_ID_FIELDS, "url"] as const;
// The receipts that name the handle of a text AskRigor holds (owner answer 237a).
const SOURCE_TEXT_KINDS: ReadonlySet<string> = new Set(["full_text_read", "study_audit", "review_audit"]);

function paperReceiptNames({ kind, claims }: VerifiedReceipt): string[] {
  if (!PAPER_TIE_KINDS.has(kind) && kind !== "literature_search" && kind !== "full_text_lead" &&
      kind !== "full_text_route_failure") return [];
  return [...["id", "doi", "pmid", "pmcid", "url"].map((key) => text(claims[key])), ...list(claims.ids)]
    .filter(Boolean).map(normalizeIdentifier);
}

/** One paper's identifiers and pages across receipts: each receipt joins the identifiers it names. */
class PaperLinks {
  private readonly parent = new Map<string, string>();
  // Identifier -> the pages a receipt naming it signed, by their comparable form.
  private readonly signedPages = new Map<string, Map<string, string>>();
  private readonly includePages: boolean;

  constructor({ includePages = true } = {}) {
    this.includePages = includePages;
  }

  tie(claims: Readonly<Record<string, string | string[]>>): void {
    const fields = this.includePages ? PAPER_LINK_FIELDS : PAPER_ID_FIELDS;
    const ids = fields.flatMap((key) => {
      const value = claims[key];
      if (typeof value !== "string" || value === "") return [];
      const id = normalizeIdentifier(value);
      return isDoi(id) || isPmid(id) || isPmcid(id) || (this.includePages && /^https?:\/\//iu.test(id)) ? [id] : [];
    });
    if (ids.length === 0) return;
    for (const id of ids.slice(1)) this.parent.set(this.root(id), this.root(ids[0]!));
    if (!this.includePages) return;
    for (const url of [claims.url, ...ids]) {
      if (typeof url !== "string" || !/^https?:\/\//iu.test(url)) continue;
      const pages = this.signedPages.get(ids[0]!) ?? new Map<string, string>();
      pages.set(paperPageKey(url), url);
      this.signedPages.set(ids[0]!, pages);
    }
  }

  /** Every identifier tied to this one, itself included. */
  identifiers(id: string): string[] {
    const root = this.root(id);
    return [id, ...[...this.parent.keys()].filter((other) => other !== id && this.root(other) === root)];
  }

  /** The pages receipts signed for any of these identifiers. */
  pages(ids: readonly string[]): Map<string, string> {
    return new Map(ids.flatMap((id) => [...(this.signedPages.get(id) ?? [])]));
  }

  private root(id: string): string {
    let root = id;
    while (this.parent.has(root) && this.parent.get(root) !== root) root = this.parent.get(root)!;
    if (!this.parent.has(id)) this.parent.set(id, id);
    return root;
  }
}

/**
 * One paper's identifiers and pages across receipts, for the studies an answer links (linked_reading; the review of
 * #422): each receipt joins the DOI, PMID and PMCID it names, a Europe PMC search's record groups join each record's,
 * and each page a receipt signs (a DOI's landing page, the copy AskRigor fetched, a web address it was given) belongs
 * to that receipt's paper. A page receipts of two different papers sign belongs to neither: it names no paper, and ties
 * none. Rule 1 reads PaperLinks, as before 6 November 2026, never this.
 */
class LinkedPapers {
  private readonly parent = new Map<string, string>();
  // Page key -> the page as signed, and one paper identifier for each receipt that signed it naming a paper.
  private readonly signers = new Map<string, { url: string; papers: string[] }>();
  // Each paper's identifiers and pages, by its root, built once all receipts are tied.
  private groups: Map<string, { ids: string[]; pages: Array<[string, string]> }> | undefined;

  tie(claims: Readonly<Record<string, string | string[]>>): void {
    const values = ["id", "doi", "pmid", "pmcid", "url"].flatMap((key) => {
      const value = claims[key];
      return typeof value !== "string" || value === "" ? [] : [normalizeIdentifier(value)];
    });
    const papers = values.filter((id) => isDoi(id) || isPmid(id) || isPmcid(id));
    this.join(papers);
    for (const url of values.filter((id) => /^https?:\/\//iu.test(id))) {
      const key = paperPageKey(url);
      const entry = this.signers.get(key) ?? { url, papers: [] };
      if (papers.length > 0) entry.papers.push(papers[0]!);
      this.signers.set(key, entry);
    }
    this.groups = undefined;
  }

  /** Ties one search record's DOI, PMID and PMCID, as the database lists them together; it signs no page. */
  join(ids: readonly string[]): void {
    const papers = ids.filter((id) => isDoi(id) || isPmid(id) || isPmcid(id));
    for (const id of papers) if (!this.parent.has(id)) this.parent.set(id, id);
    for (const id of papers.slice(1)) {
      const left = this.root(papers[0]!);
      const right = this.root(id);
      if (left !== right) this.parent.set(right, left);
    }
    this.groups = undefined;
  }

  /** A key for grouping a citation or quote. A shared page has its own key, independent of its signers. */
  identity(source: string): string {
    const id = normalizeIdentifier(source);
    if (!/^https?:\/\//iu.test(id)) return this.root(id);
    const page = paperPageKey(id);
    if (this.pageRoots(page).size > 1) return page;
    const paper = exactLinkPaper(id, (link) => this.paperOfPage(link));
    return paper === undefined ? page : this.root(paper);
  }

  /** The shared pages and every distinct paper whose receipts signed them. */
  ambiguousIdentities(): Set<string> {
    const ambiguous = new Set<string>();
    for (const page of this.signers.keys()) {
      const roots = this.pageRoots(page);
      if (roots.size <= 1) continue;
      ambiguous.add(page);
      for (const root of roots) ambiguous.add(root);
    }
    return ambiguous;
  }

  /** Each receipt follows the papers it names. A shared page alone cannot attribute a receipt. */
  attributedReceipts(receipts: readonly VerifiedReceipt[]): Map<string, VerifiedReceipt[]> {
    const byPaper = new Map<string, VerifiedReceipt[]>();
    for (const receipt of receipts) {
      const identities = new Set(paperReceiptNames(receipt)
        .filter((id) => !/^https?:\/\//iu.test(id) || this.pageRoots(paperPageKey(id)).size <= 1)
        .map((id) => this.identity(id)));
      for (const id of identities) {
        const existing = byPaper.get(id) ?? [];
        existing.push(receipt);
        byPaper.set(id, existing);
      }
    }
    return byPaper;
  }

  /** Every identifier tied to this one, itself included: its paper's identifiers and the pages that are its alone. */
  identifiers(id: string): string[] {
    const root = /^https?:\/\//iu.test(id) ? this.pageRoot(paperPageKey(id)) : this.root(id);
    const group = root === undefined ? undefined : this.indexed().get(root);
    return [...new Set([id, ...group?.ids ?? [], ...group?.pages.map(([, url]) => url) ?? []])];
  }

  /** The pages receipts signed for any of these identifiers' papers, each a page of that paper alone. */
  pages(ids: readonly string[]): Map<string, string> {
    const pages = new Map<string, string>();
    for (const id of ids) {
      if (/^https?:\/\//iu.test(id) && this.signers.has(paperPageKey(id))) {
        pages.set(paperPageKey(id), this.signers.get(paperPageKey(id))!.url);
      }
      const root = /^https?:\/\//iu.test(id) ? this.pageRoot(paperPageKey(id)) : this.root(id);
      for (const [key, url] of root === undefined ? [] : this.indexed().get(root)?.pages ?? []) pages.set(key, url);
    }
    return pages;
  }

  /**
   * The paper a page some receipt signed belongs to, named by the first identifier of the first receipt that signed it;
   * none for a page of two papers, or one no receipt naming a paper signed.
   */
  paperOfPage(link: string): string | undefined {
    const key = paperPageKey(link);
    return this.pageRoot(key) === undefined ? undefined : this.signers.get(key)!.papers[0];
  }

  private pageRoots(key: string): Set<string> {
    return new Set(this.signers.get(key)?.papers.map((paper) => this.root(paper)));
  }

  /** The paper a page belongs to: undefined when no receipt naming a paper signed it, or receipts of two papers did. */
  private pageRoot(key: string): string | undefined {
    const entry = this.signers.get(key);
    if (entry === undefined) return undefined;
    const roots = new Set(entry.papers.map((paper) => this.root(paper)));
    return roots.size === 1 ? [...roots][0] : undefined;
  }

  private indexed(): Map<string, { ids: string[]; pages: Array<[string, string]> }> {
    if (this.groups !== undefined) return this.groups;
    const groups = new Map<string, { ids: string[]; pages: Array<[string, string]> }>();
    const group = (root: string) => {
      const found = groups.get(root) ?? { ids: [], pages: [] };
      groups.set(root, found);
      return found;
    };
    for (const id of this.parent.keys()) group(this.root(id)).ids.push(id);
    for (const [key, { url }] of this.signers) {
      const root = this.pageRoot(key);
      if (root !== undefined) group(root).pages.push([key, url]);
    }
    this.groups = groups;
    return groups;
  }

  private root(id: string): string {
    if (!this.parent.has(id)) return id;
    let root = id;
    while (this.parent.get(root) !== root) root = this.parent.get(root)!;
    for (let at = id; at !== root;) {
      const next = this.parent.get(at)!;
      this.parent.set(at, root);
      at = next;
    }
    return root;
  }
}

/**
 * The pages a next step offers for a key study: its own identifier's page, then the pages receipts tied to it,
 * then its tied PMC and PubMed pages; at most three. A web address is its own page; an identifier of no kind
 * AskRigor links has none (the 30 Oct rerun was offered doi.org/ before web addresses, a video ID and a label).
 */
function keyStudyPages(id: string, identifiers: readonly string[], pages: ReadonlyMap<string, string>): string[] {
  const page = (identifier: string): string[] => isPmid(identifier) ? [`https://pubmed.ncbi.nlm.nih.gov/${identifier}/`]
    : isPmcid(identifier) ? [`https://pmc.ncbi.nlm.nih.gov/articles/${identifier}/`]
    : isDoi(identifier) ? [doiUrl(decodedDoi(identifier))]
    : /^https?:\/\//iu.test(identifier) ? [identifier] : [];
  const candidates = [
    ...page(id),
    ...pages.values(),
    ...identifiers.filter((other) => other !== id && isPmcid(other)).flatMap(page),
    ...identifiers.filter((other) => other !== id && isPmid(other)).flatMap(page)
  ];
  const seen = new Set<string>();
  return candidates.filter((candidate) => {
    const key = comparableUrl(candidate);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 3);
}

/** "a", "a or b", "a, b or c". */
function listOf(items: readonly string[], conjunction: "and" | "or"): string {
  return items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} ${conjunction} ${items.at(-1)}`;
}

export { comparableUrl, forumThreadDigest };

/** What a thread's verified reads signed, each part once (finalizeResearch's forumReads). */
interface ForumThreadReads {
  /** Which reader read it: Reddit's, a forum page's, or, for a read whose receipt says neither, none known. */
  reader: "reddit" | "page" | undefined;
  subreddit: string | undefined;
  /** The largest first read of a Reddit thread: its comments read. */
  first: number;
  /** Each Reddit continuation's comments, or each forum page's characters, by the part or the page, its largest read. */
  parts: Map<string, number>;
  /** A forum page's id-only links as its reader read them, by their digests (forumLinkDigest). */
  links: Set<string>;
  /** The digests of a forum page's text as each read of it returned it (forumTextDigest). */
  texts: Set<string>;
}

/**
 * How many people a thread read here can hold (the reviews of 5 November, finding 7 and #417's finding 3): on Reddit,
 * its comments read, each part once, and its poster; on a forum page, whose reader counts no posts, one person for each
 * FORUM_PAGE_CHARACTERS_PER_PERSON characters of each page read, at most 3,000 a page at the reader's limit of 60,000.
 * Undefined for a thread not read here, or read by a receipt that doesn't say which reader.
 */
function threadCapacity(reads: ForumThreadReads | undefined): number | undefined {
  if (reads === undefined || reads.reader === undefined) return undefined;
  const parts = [...reads.parts.values()];
  return reads.reader === "reddit" ? reads.first + parts.reduce((sum, read) => sum + read, 0) + 1
    : parts.reduce((sum, read) => sum + Math.floor(read / FORUM_PAGE_CHARACTERS_PER_PERSON), 0);
}

const REDDIT_HOST = /(?:^|\.)(?:reddit\.com|redd\.it)$/u;
// A thread, not a subreddit's front page, wiki, search or share link:
// /r/<name>/comments/<post id>, a comment permalink within it included.
const REDDIT_THREAD_PATH = /^\/r\/([A-Za-z0-9_]{2,21})\/comments\/([a-z0-9]+)(?:\/|$)/iu;
/**
 * A link without the sentence's punctuation after it or a closing parenthesis it does not open, so a link written
 * inside parentheses keeps only its own; a DOI's balanced parentheses stay (the 30 Oct rerun's o354-work-left,
 * q136 and s360 rating, whose correctly linked key sources were refused).
 */
function trimLinkEnd(link: string): string {
  let end = link;
  for (let previous = ""; previous !== end;) {
    previous = end;
    end = end.replace(/[.,;:!?"'*`\]]+$/u, "");
    if (end.endsWith(")") && (end.match(/\)/gu) ?? []).length > (end.match(/\(/gu) ?? []).length) end = end.slice(0, -1);
  }
  return end;
}

// What the answer does with a community lane; must_report ends with it.
const YOUTUBE_LANE_INSTRUCTION = "Report this lane in the answer even if later sources dominate; if its signal is " +
  "weak, say so. Then copy the sentences that report it into community_findings.answer_quotes.";
const forumLaneInstruction = (community: string): string => `Report this lane in the answer, naming ${community} ` +
  "and linking a thread you read, even if its signal is weak. Then copy the sentences that report it into the " +
  "entry's answer_quotes.";

function communityLane(
  findings: NonNullable<FinalizeResearchInput["community_findings"]>,
  videosRead: number
): string {
  return `YouTube comments (${videosRead} video(s) read): Benefits: ${findings.benefit_reports} ` +
    `No effect: ${findings.no_effect_reports} Adverse: ${findings.adverse_reports} Creators versus commenters: ` +
    `${findings.creators_versus_commenters} Effect on the answer: ${findings.effect_on_answer} ${YOUTUBE_LANE_INSTRUCTION}`;
}

const COMMUNITY_FINDINGS = ["benefit_reports", "no_effect_reports", "adverse_reports", "effect_on_answer"] as const;
const YOUTUBE_HOST = /(?:^|\.)(?:youtube\.com|youtu\.be)$/u;
// Community platforms whose pages live on known hosts.
const PLATFORM_HOSTS: Readonly<Record<string, { host: RegExp; label: string }>> = {
  reddit: { host: REDDIT_HOST, label: "Reddit" },
  facebook: { host: /(?:^|\.)(?:facebook\.com|fb\.com)$/u, label: "Facebook" },
  telegram: { host: /(?:^|\.)(?:t\.me|telegram\.me|telegram\.org|telegram\.dog)$/u, label: "Telegram" },
  discord: { host: /(?:^|\.)(?:discord\.com|discord\.gg|discordapp\.com)$/u, label: "Discord" }
};
// On Facebook, Telegram and Discord a community is a group, a public channel or
// a server, and this is the step when a link names none.
const COMMUNITY_LINK_STEPS: Readonly<Record<string, string>> = {
  facebook: "gives Facebook links outside a group: give the group's link (facebook.com/groups/…) and the posts " +
    "in it you read.",
  telegram: "gives Telegram links that name no channel or group: give a public channel's t.me link and the posts in " +
    "it you read, or a private group's invite (t.me/+…) as url, with the access boundary you hit.",
  discord: "gives Discord links other than a server invite: Discord servers can be read only by joining, so record " +
    "the server's invite (discord.gg/…) as url, with the access boundary you hit."
};
// Facebook's own pages under /groups/, which name no group.
const FACEBOOK_GROUP_ROUTES = new Set([
  "feed", "discover", "create", "joins", "join", "joined", "search", "category", "categories", "notifications",
  "requests", "invites", "invite", "membership", "memberships", "your_groups", "yourgroups", "saved", "manage",
  "browse", "learn", "explore", "for_sale", "buy_and_sell", "buy_sell", "sell", "games", "pending", "admin", "admins",
  "tab", "home", "suggestions", "suggested", "settings", "about", "help", "groups", "you", "all"
]);
const TELEGRAM_RESERVED_PATHS = new Set([
  "addstickers", "addemoji", "addtheme", "addlist", "share", "proxy", "socks", "setlanguage", "login", "confirmphone",
  "invoice", "boost", "giftcode", "contact", "joinchat"
]);

/**
 * The community a Facebook, Telegram or Discord link belongs to: a Facebook
 * group, a public Telegram channel, or, as the entry's own url only, a private
 * Telegram group's or a Discord server's invite, which members alone can open.
 * Undefined for the platform's other pages (help, login, a profile, a message
 * only members can open) and for other platforms.
 */
function communityOf(platform: string, url: string, thread: boolean): string | undefined {
  try {
    const link = new globalThis.URL(url);
    const host = link.hostname.toLowerCase();
    if (platform === "facebook") {
      const group = /^\/groups\/([A-Za-z0-9._-]+)(?:\/|$)/u.exec(link.pathname)?.[1]?.toLowerCase();
      return group === undefined || FACEBOOK_GROUP_ROUTES.has(group) ? undefined : `facebook.com/groups/${group}`;
    }
    if (platform === "telegram" && /(?:^|\.)(?:t\.me|telegram\.me|telegram\.dog)$/u.test(host)) {
      const invite = /^\/(?:\+|joinchat\/)([A-Za-z0-9_-]+)\/?$/u.exec(link.pathname)?.[1];
      if (invite !== undefined) return thread ? undefined : `t.me/+${invite}`;
      const channel = /^\/(?:s\/)?([A-Za-z][A-Za-z0-9_]{4,31})(?:\/\d+)?\/?$/u.exec(link.pathname)?.[1]?.toLowerCase();
      return channel === undefined || TELEGRAM_RESERVED_PATHS.has(channel) ? undefined : `t.me/${channel}`;
    }
    if (platform === "discord" && !thread) {
      const invite = (/(?:^|\.)discord\.gg$/u.test(host) ? /^\/([A-Za-z0-9-]+)\/?$/u : /^\/invite\/([A-Za-z0-9-]+)\/?$/u)
        .exec(link.pathname)?.[1];
      return invite === undefined ? undefined : `discord.gg/${invite}`;
    }
  } catch {
    return undefined;
  }
  return undefined;
}
// A subreddit as a community_searches entry names it, exactly and in any case: r/<name>, with an optional leading slash
// or its reddit.com address before it (the review of 5 Nov 2026: "reddit.com/r/herbalism" and "R/Herbalism" were read
// as no subreddit). A bare name is not one: "Reddit" alone names the site.
const SUBREDDIT_NAME = /^(?:(?:https?:\/\/)?(?:[a-z]+\.)?reddit\.com)?\/?r\/([a-z0-9_]{2,21})\/?$/iu;
/** The subreddit, in lower case, a community name names, or undefined when it names none. */
function subredditNamed(name: string): string | undefined {
  return SUBREDDIT_NAME.exec(name.trim())?.[1]?.toLowerCase();
}
// The platforms whose pages AskRigor's forum tools are made to reach: Reddit, with its search and reader, and public
// forum and patient-organization pages, with the reader. Platform other covers sites the reader can't open, such as
// app-only ones, read through the AI's own search, so its entries rest on the AI's word, as they did (the review of 5
// Nov 2026).
const READER_PLATFORMS: ReadonlySet<string> = new Set(["reddit", "forum", "patient_organization"]);
// The platforms whose sites the page reader reads, so a refusal there is signed by a forum_page_unread receipt; Reddit's
// reader answers for its own host, not the site's. And the declared boundaries that say a read was tried and stopped.
const SITE_READER_PLATFORMS: ReadonlySet<string> = new Set(["forum", "patient_organization"]);
const ATTEMPTED_BOUNDARIES: ReadonlySet<string> = new Set(["blocked", "login_required", "retrieval_failed"]);
// The reader's stops that back each such boundary, by exact signals (the review of #421): a site that refused the reader
// (403, 451, a bot challenge) or whose robots.txt disallows the page blocked it; one that answered 401 asks for a login;
// one that failed to serve, lacked the page or showed too little text to read could not be retrieved.
const FITTING_READER_STOPS: Readonly<Record<string, ReadonlySet<string>>> = {
  blocked: new Set(["blocked", "robots_disallowed"]),
  login_required: new Set(["login_required"]),
  retrieval_failed: new Set(["unavailable", "not_found", "needs_a_browser"])
};
/** What the page reader's receipts show stopped it at an entry's site, and whether that backs the entry's boundary. */
interface ReaderStops { states: string[]; fits: boolean }
function readerStopsAt(search: CommunitySearch, siteStates: ReadonlyMap<string, ReadonlySet<string>>): ReaderStops {
  const sharedHost = PLATFORM_HOSTS[search.platform] !== undefined;
  const sites = new Set([search.url, ...search.threads_read.map(({ url }) => url)]
    .flatMap((url) => url === undefined ? [] : sharedHost
      ? [`page:${forumPageDigest(url)}`, `thread:${forumThreadDigest(url)}`] : [forumSiteDigest(url)])
    .filter((site): site is string => site !== undefined));
  const states = [...new Set([...sites].flatMap((site) => [...siteStates.get(site) ?? []]))].sort();
  const fitting = search.access_boundary === undefined ? undefined : FITTING_READER_STOPS[search.access_boundary];
  return { states, fits: fitting !== undefined && states.some((state) => fitting.has(state)) };
}

/** The post id of a full reddit.com thread link; undefined for short links and other pages. */
function redditPostOf(url: string): string | undefined {
  try {
    const link = new globalThis.URL(url);
    if (!/(?:^|\.)reddit\.com$/u.test(link.hostname.toLowerCase())) return undefined;
    return REDDIT_THREAD_PATH.exec(link.pathname)?.[2]?.toLowerCase();
  } catch {
    return undefined;
  }
}

/**
 * Whether a thread title as the model gave it is Reddit's: equal once case,
 * spacing, punctuation and a subreddit or "Reddit" tag are set aside. It
 * compares characters, so it works alike in every language; a title worded
 * differently, cut short or translated gets Reddit's own title back to use.
 */
function sameTitle(given: string, actual: string): boolean {
  const compact = (value: string) => value.normalize("NFKC").toLowerCase().replace(/\br\/[\w-]+/gu, " ")
    .replace(/\breddit\b/gu, " ").replace(/[^\p{L}\p{M}\p{N}]+/gu, "");
  const left = compact(given);
  const right = compact(actual);
  // Reddit gives no title, or one without letters, for some posts: nothing to compare.
  return left.length === 0 || right.length === 0 || left === right;
}

/**
 * A title from Reddit as next steps quote it: third-party text, so one line
 * without control characters or quotation marks, and at most 150 characters.
 */
function quotedTitle(title: string): string {
  const line = title.replace(/[\p{Cc}\p{Cf}"\u201C\u201D]+/gu, " ").replace(/\s+/gu, " ").trim();
  const characters = [...line];
  return characters.length > 150 ? `${characters.slice(0, 149).join("")}\u2026` : line;
}

/** The subreddit a reddit.com link is in, its front page or any page under it; undefined elsewhere. */
function subredditHomeOf(url: string): string | undefined {
  try {
    const link = new globalThis.URL(url);
    if (!/(?:^|\.)reddit\.com$/u.test(link.hostname.toLowerCase())) return undefined;
    return /^\/r\/([A-Za-z0-9_]{2,21})(?:\/|$)/u.exec(link.pathname)?.[1]?.toLowerCase();
  } catch {
    return undefined;
  }
}

/** The subreddit a full reddit.com thread link is in; undefined for short links and other pages. */
function subredditOf(url: string): string | undefined {
  try {
    const link = new globalThis.URL(url);
    if (!/(?:^|\.)reddit\.com$/u.test(link.hostname.toLowerCase())) return undefined;
    return REDDIT_THREAD_PATH.exec(link.pathname)?.[1]?.toLowerCase();
  } catch {
    return undefined;
  }
}

type CommunitySearch = NonNullable<FinalizeResearchInput["community_searches"]>[number];

/**
 * How one community matches across fields: its platform and its name's letters
 * and digits, lowercased, so a forum search cannot stand for the subreddit of
 * the same name. YouTube is one community however many entries name it, so two
 * YouTube entries cannot stand for independent communities.
 */
function communityKey(name: string, platform: string): string {
  return platform === "youtube"
    ? "youtube"
    : `${platform}:${name.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, "")}`;
}

/**
 * Whether a community listed in principal_communities was searched. One named by its platform alone, such as the user's
 * "Reddit", is searched when any community on that platform is: a Reddit search is recorded by its subreddit, so a
 * record named Reddit is refused (the 22 Oct regression o355 keto thread, where the two held each other). Exact: the
 * name is the platform's own name.
 */
function communitySearched(searched: ReadonlyMap<string, string>, name: string, platform: string): boolean {
  const key = communityKey(name, platform);
  if (searched.has(key)) return true;
  const label = PLATFORM_HOSTS[platform]?.label;
  return label !== undefined && key === communityKey(label, platform) &&
    [...searched.keys()].some((searchedKey) => searchedKey.startsWith(`${platform}:`));
}

/** The declared buyer-review lane cannot be omitted behind forum or YouTube coverage. */
interface DeclarationSteps {
  addStep: (kind: NextStepKind, ...steps: RuleInput[]) => void;
  requireDeclaration: (step: RuleInput) => void;
}

function commercialReviewCoverage(input: FinalizeResearchInput, out: DeclarationSteps): void {
  const applicability = input.commercial_review_applicability;
  if (applicability === undefined) {
    out.requireDeclaration(
      joinRules(joinRules("State in commercial_review_applicability whether the question concerns a product or service people buy ", "(a supplement, consumer health product, device, app, formulation, or health service). If it does, map "), "where its buyers review it and read those reviews as a community lane of their own (HRP PrincipalPlatformMapping).")
    );
    return;
  }
  const sites = (input.principal_communities ?? []).filter(({ platform }) => platform === "review_site");
  const searches = (input.community_searches ?? []).filter(({ platform }) => platform === "review_site");
  if (applicability.status === "not_applicable") {
    if (applicability.reason === undefined) {
      out.requireDeclaration(
        joinRules("Give reason in commercial_review_applicability when status is not_applicable: why no product or service ", "people buy is involved.")
      );
    }
    if (sites.length > 0 || searches.length > 0) {
      out.addStep("declaration", 
        joinRules("commercial_review_applicability is not_applicable, but principal_communities or community_searches lists ", "platform review_site: change the declaration or the review-site entry so they agree.")
      );
    }
    return;
  }
  if (applicability.products === undefined) {
    out.requireDeclaration(
      joinRules(joinRules("Give products in commercial_review_applicability when status is required: the products or services ", "concerned, each exact product and variant when the user named one; for an ingredient, the product forms "), "people buy.")
    );
    return;
  }
  if (sites.length === 0) {
    out.requireDeclaration(
      joinRules(joinRules(rule`Map where buyers review ${applicability.products.join(", ")} in principal_communities as platform `, "review_site, the main one in the user's country and language first; no single retailer is required. "), "A forum, Reddit or YouTube does not stand in for buyer reviews (HRP PrincipalPlatformMapping).")
    );
    return;
  }
  const searched = new Set(searches.map(({ community, platform }) => communityKey(community, platform)));
  const mapped = new Map(sites.map(({ name, platform }) => [communityKey(name, platform), name]));
  // A buyer-review search must belong to a mapped site; the existing coverage
  // rules still determine which other mapped communities must be searched.
  if ([...mapped.keys()].some((key) => searched.has(key))) return;
  for (const name of mapped.values()) {
    out.requireDeclaration(
      joinRules(joinRules(rule`Search ${name} and record it in community_searches under platform review_site: the reviews read, with `, "review_corpora (each product, the reviews shown and read, and how they were chosen), or the access_boundary "), "that stopped the search.")
    );
  }
  // communityCoverage checks matching searches' threads, corpora and access boundaries,
  // and requires the existing boundary and partial-selection limits, including for review_site.
}

type ReviewSearch = NonNullable<FinalizeResearchInput["community_searches"]>[number];
type ReviewCorpus = NonNullable<ReviewSearch["review_corpora"]>[number];

function writtenReviewCountFits({ reviews_shown, reviews_read, selection }: ReviewCorpus): boolean {
  return reviews_shown === undefined ||
    (reviews_read <= reviews_shown && (selection !== "all" || reviews_read === reviews_shown));
}

/** One count rule shared by the target, product and community report paths. */
function reviewTargetCounts(input: FinalizeResearchInput) {
  const reviewSearches = (input.community_searches ?? []).filter(({ platform }) => platform === "review_site");
  const reviewKey = (community: string, product: string) =>
    JSON.stringify([communityKey(community, "review_site"), normalizeProductName(product)]);
  const readingTargets = new Map<string, NonNullable<FinalizeResearchInput["review_reading_targets"]>>();
  for (const entry of input.review_reading_targets ?? []) {
    const key = reviewKey(entry.community, entry.product);
    const group = readingTargets.get(key) ?? [];
    group.push(entry);
    readingTargets.set(key, group);
  }
  const matchingCounts = new Map<string, ReviewCorpus[]>();
  for (const search of reviewSearches) {
    if (search.threads_read.length === 0) continue;
    for (const corpus of search.review_corpora ?? []) {
      if (!writtenReviewCountFits(corpus)) continue;
      const key = reviewKey(search.community, corpus.product);
      const group = matchingCounts.get(key) ?? [];
      group.push(corpus);
      matchingCounts.set(key, group);
    }
  }
  const mayReport = (search: ReviewSearch, corpus: ReviewCorpus): boolean => {
    const key = reviewKey(search.community, corpus.product);
    return writtenReviewCountFits(corpus) && (!readingTargets.has(key) ||
      (search.threads_read.length > 0 && (matchingCounts.get(key)?.length ?? 0) <= 1));
  };
  return { reviewSearches, readingTargets, matchingCounts, mayReport };
}

/** Exact consistency checks of declarations; no web or semantic inference occurs here. */
function productIdentityDeclarations(
  input: FinalizeResearchInput,
  rounds: readonly VerifiedReceipt[],
  verified: readonly VerifiedReceipt[],
  out: DeclarationSteps & { requireLimit: (limit: RuleInput, ...caveats: string[]) => void; mustReport: string[] },
  // Owner answer 482c: research declared outside health and safety, with no biomedical key source.
  identityLeftOut = false
): void {
  const applicability = input.commercial_review_applicability;
  if (applicability?.status === "required" && input.community_findings !== undefined) {
    const corpora = input.community_findings.product_corpora;
    if (corpora === undefined) {
      out.requireDeclaration(rule`Give community_findings.product_corpora: one entry per listed product, its admitted video_ids and exact_product_signal, with variant_unresolved_signal when present.`);
    } else {
      const products = applicability.products ?? [];
      const labels = corpora.map(({ product }) => normalizeProductName(product));
      if (labels.length !== products.length || new Set(labels).size !== labels.length ||
          products.some((product) => !labels.includes(normalizeProductName(product)))) {
        out.addStep("declaration", rule`community_findings.product_corpora needs exactly one entry for each commercial_review_applicability product, with the same product label.`);
      }
      const receipts = [...rounds.filter(({ kind }) => kind === "youtube_community_audit"),
        ...verified.filter(({ kind }) => kind === "youtube_video_audit")];
      for (const corpus of corpora) {
        const uncovered = corpus.video_ids.filter((video) => !receipts.some(({ claims }) => {
          const product = text(claims.product);
          return product !== "" && (productNameOccurs(product, corpus.product) ||
            ([...product].length === 80 && normalizeProductName(corpus.product).includes(product))) &&
            ["exact", "variant_unresolved", "mixed_variants"].some((productClass) => list(claims[productClass]).includes(video)) &&
            (list(claims.videos).includes(video) || text(claims.video) === video);
        }));
        if (uncovered.length > 0) {
          out.addStep("research", rule`The product corpus for ${corpus.product} lists ${uncovered.join(", ")} without a comment-audit receipt for that product that admitted those videos; rerun audit_youtube_video_community for that product or remove them from the corpus.`);
        }
        const unreviewed = corpus.video_ids.filter((video) => !input.community_findings!.videos_reviewed.includes(video));
        if (unreviewed.length > 0) out.addStep("declaration", rule`The product corpus for ${corpus.product} lists ${unreviewed.join(", ")} outside community_findings.videos_reviewed; make the declarations agree.`);
        out.mustReport.push(`${corpus.product}: Exact product signal: ${corpus.exact_product_signal}` +
          (corpus.variant_unresolved_signal === undefined ? "" : ` Variant unresolved signal: ${corpus.variant_unresolved_signal}`));
      }
    }
  }
  const { reviewSearches, readingTargets, matchingCounts, mayReport } = reviewTargetCounts(input);
  for (const search of reviewSearches) {
    for (const corpus of search.review_corpora ?? []) {
      // The target check below names the gap when there is no read entry or several possible counts.
      if (!mayReport(search, corpus)) continue;
      const counts = corpus.item_identity;
      if (counts === undefined) {
        out.requireDeclaration(rule`Give item_identity for ${corpus.product} in ${search.community}: exact_product, variant_unresolved and other_variant_excluded counts, adding up to reviews_read.`);
      } else if (counts.exact_product + counts.variant_unresolved + counts.other_variant_excluded !== corpus.reviews_read) {
        out.addStep("declaration", rule`item_identity for ${corpus.product} in ${search.community} does not add up to reviews_read; count every review in exactly one identity class.`);
      } else {
        out.mustReport.push(`${search.community}, ${corpus.product}: ${counts.exact_product} exact-product review(s), ${counts.variant_unresolved} variant-unresolved review(s), ${counts.other_variant_excluded} other-variant review(s) excluded.`);
      }
      const outcomeSearch = corpus.outcome_search;
      const boundary = corpus.outcome_search_boundary;
      if (outcomeSearch === undefined && boundary === undefined) {
        out.requireDeclaration(rule`Give outcome_search or outcome_search_boundary for ${corpus.product} in ${search.community}: the searches run within the review text for the outcome and their directions, or why that search could not run.`);
      } else if (outcomeSearch !== undefined && boundary !== undefined) {
        out.addStep("declaration", rule`Give exactly one of outcome_search or outcome_search_boundary for ${corpus.product} in ${search.community}, so the declarations agree.`);
      }
      if (outcomeSearch !== undefined) {
        const directions = outcomeSearch.directions;
        const missing = [
          ...(directions.includes("benefit") ? [] : ["benefit"]),
          ...(directions.includes("no_effect") ? [] : ["no_effect"]),
          ...(directions.includes("worse") || directions.includes("adverse") ? [] : ["worse or adverse"])
        ];
        if (missing.length > 0) {
          out.addStep("research", rule`outcome_search.directions for ${corpus.product} in ${search.community} is missing ${missing.join(", ")}; record searches for each missing direction.`);
        }
        // The community's own caveat already says AskRigor could not verify its searches; no second limit here.
      }
      if (boundary !== undefined || (outcomeSearch === undefined && PARTIAL_REVIEW_SELECTIONS.has(corpus.selection))) {
        const preview = joinRules("The reviews on this site could not be searched for the outcome, so the ",
          rule`${corpus.reviews_read} read are a preview, not a measure of how often it helps or harms. `,
          rule`${completedCaveat("Product:", corpus.product)} ${completedCaveat("Site:", search.community)}`);
        out.requireLimit(preview, ruleText(preview));
      }
      out.mustReport.push(`${search.community}, ${corpus.product}: ` +
        (corpus.ratings_shown === undefined ? "" : `${corpus.ratings_shown} star ratings shown; `) +
        (corpus.reviews_shown === undefined ? "written reviews shown: not given; " : `${corpus.reviews_shown} written reviews shown; `) +
        `${corpus.reviews_read} reviews read; selection ${corpus.selection}; ` +
        (outcomeSearch === undefined ? `outcome-search boundary: ${boundary ?? "not given"}.`
          : `outcome-search directions: ${outcomeSearch.directions.join(", ")}.`));
    }
  }
  for (const [key, group] of readingTargets) {
    const { community, product, target, shortfall } = group[0]!;
    if (group.some((entry) => entry.target !== target || entry.shortfall !== shortfall)) {
      out.addStep("declaration", rule`Give one written-review reading target and shortfall for ${product} in ${community}.`);
      const limit = `The AI gave conflicting information about how many written reviews of ${product} in ${community} it planned to read or why it read fewer. AskRigor cannot confirm how many it intended to cover.`;
      out.requireLimit(rule`${limit}`, limit);
      continue;
    }
    const matching = matchingCounts.get(key) ?? [];
    if (matching.length > 1) {
      out.addStep("declaration", rule`Give one combined written-review count for ${product} in ${community} so a review is counted once.`);
      const limit = `The research aimed to read ${target} written reviews of ${product} in ${community}, but AskRigor cannot confirm how many different reviews it reached.`;
      out.requireLimit(rule`${limit}`, limit);
      continue;
    }
    const read = matching[0]?.reviews_read;
    if (read === undefined || read < target) {
      if (shortfall === undefined) {
        out.requireDeclaration(rule`Explain the written-review reading shortfall for ${product} in ${community} in review_reading_targets.`);
      }
      const progress = read === undefined ? "the number reached is unconfirmed" : `${read} were reported read`;
      const limit = `The research aimed to read ${target} written reviews of ${product} in ${community} and ${progress}.` +
        (shortfall === undefined ? "" : ` ${shortfall}`);
      out.requireLimit(rule`${limit}`, limit);
    } else {
      out.mustReport.push(`The research aimed to read ${target} written reviews of ${product} in ${community} and reported reading ${read}.`);
    }
  }
  const intervention = input.intervention_identity;
  // Every answer resting on key studies says what each study actually tested (owner question 47).
  if (input.key_sources.length > 0 && intervention === undefined && !identityLeftOut) {
    out.requireDeclaration(rule`Give intervention_identity for the key studies: not_applicable with a reason, or checked with the coded, branded, combination or multi-ingredient interventions (including co-administered drugs) and their whole-intervention identities.`);
  }
  if (intervention?.status === "not_applicable") {
    if (intervention.reason === undefined) out.requireDeclaration(rule`Give a reason for intervention_identity not_applicable.`);
    if (intervention.interventions !== undefined) out.addStep("declaration", rule`intervention_identity not_applicable cannot list interventions; make the declaration agree.`);
  } else if (intervention?.status === "checked") {
    if (intervention.interventions === undefined) out.requireDeclaration(rule`Give interventions for intervention_identity checked, with study_ids, label and resolved or unresolved status.`);
    const sources = new Set(input.key_sources.map(({ id }) => normalizeIdentifier(id)));
    for (const entry of intervention.interventions ?? []) {
      if (entry.study_ids.some((id) => !sources.has(normalizeIdentifier(id)))) {
        out.addStep("declaration", rule`intervention_identity for ${entry.label} lists study_ids outside key_sources; make the source declarations agree.`);
      }
      if (entry.status === "resolved" && entry.identity === undefined) {
        out.requireDeclaration(rule`Give the resolved identity for ${entry.label}: registry_code, sponsor_or_maker and current_product.`);
      } else if (entry.status === "unresolved") {
        if (entry.identity !== undefined) out.addStep("declaration", rule`The unresolved intervention ${entry.label} cannot also declare a resolved identity.`);
        out.requireLimit(rule`The intervention ${entry.label} has not been traced to a current product.`,
          `${completedCaveat("Tested in a key study but not traced to a current product:", entry.label)} This answer does not present it as something to buy.`);
      }
    }
  }
  const shopping = input.shopping;
  if (applicability?.status === "required" && shopping === undefined) {
    out.requireDeclaration(rule`Give shopping: not_requested with no offers, buy_options for a destination, or no_live_option_found after at least three distinct international routes.`);
  }
  if (shopping === undefined) return;
  if (shopping.status === "not_requested") {
    if ((shopping.offers?.length ?? 0) > 0) out.addStep("declaration", rule`shopping not_requested cannot list offers.`);
    return;
  }
  if (shopping.destination === undefined) out.requireDeclaration(rule`Give the destination for shopping buy_options or no_live_option_found.`);
  const offers = shopping.offers ?? [];
  if (shopping.status === "buy_options" && !offers.some(({ role }) => role === "buy_option")) {
    out.requireDeclaration(rule`shopping buy_options needs at least one buy_option offer.`);
  }
  const links = new Set(input.answer_draft === undefined ? [] : displayedProse(input.answer_draft)
    .flatMap((block) => [...linkTargets(block).matchAll(LINKED_URL)].map(([url]) => comparableUrl(url))));
  for (const offer of offers) {
    if (offer.role !== "buy_option") continue;
    if (offer.offer_state !== "live_destination_orderable") {
      out.addStep("declaration", rule`The buy option for ${offer.product} is ${offer.offer_state}; a buy_option for ${shopping.destination ?? "the destination"} must be live_destination_orderable.`);
    }
    if (input.answer_draft !== undefined && !links.has(comparableUrl(offer.url))) {
      out.addStep("answer_draft", rule`The buy option for ${offer.product} is missing from answer_draft; include its link ${offer.url}.`);
    }
  }
  if (shopping.status === "no_live_option_found") {
    if (offers.some(({ role }) => role === "buy_option")) out.addStep("declaration", rule`shopping no_live_option_found cannot list buy options.`);
    if (new Set(shopping.routes_searched ?? []).size < 3) {
      out.requireDeclaration(rule`shopping no_live_option_found needs at least three distinct routes_searched: international_storefronts, marketplaces, exporters, specialist_sellers or secondary_marketplaces.`);
    }
    if (shopping.destination !== undefined) {
      for (const product of applicability?.products ?? []) out.requireLimit(rule`No live destination offer was found for ${product}.`,
        `${completedCaveat("No seller with a live offer was found for this product:", product)} ` +
          completedCaveat("Destination:", shopping.destination));
    }
  }
}

/** A community read beyond YouTube, as the answer check needs it. */
interface CommunityRead {
  name: string;
  platform: string;
  urls: string[];
  // The answer's sentences that report each finding, one set per entry that gave them.
  quotes: Array<Readonly<Record<string, string>>>;
  // Reddit confirmed every thread listed for it: in its subreddit, under its title.
  confirmed: boolean;
  supplied: boolean;
}

/**
 * The discussion pool a thread link is in: its host without "www." or a mobile
 * or alternate front end ("m.facebook.com" is facebook.com), and on Facebook
 * the group, by the id in its link.
 */
function siteOf(url: string): string {
  try {
    const link = new globalThis.URL(url);
    let host = link.hostname.toLowerCase().replace(/^(?:(?:www|m|mobile|mbasic|touch|web|amp)\.)+/u, "");
    if (host === "fb.com") host = "facebook.com";
    const group = /^\/groups\/([^/]+)/u.exec(link.pathname)?.[1];
    return host === "facebook.com" && group !== undefined ? `${host}/groups/${group.toLowerCase()}` : host;
  } catch {
    return "";
  }
}

function hostOf(url: string): string {
  try {
    // URL in this module is the link pattern, so the constructor comes from globalThis.
    return new globalThis.URL(url).hostname.toLowerCase();
  } catch {
    return "";
  }
}

function boundaryCaveat(name: string, boundary: NonNullable<CommunitySearch["access_boundary"]>): string {
  const left = (start: string) => `${completedCaveat(start, name)} Reports there are not included.`;
  switch (boundary) {
    case "no_web_search": return left("A community I could not search from this app:");
    case "login_required": return left("A community that needs a login to read:");
    case "blocked": return left("A community that blocked access:");
    case "retrieval_failed": return left("A community whose pages could not be retrieved:");
    case "no_relevant_results": return completedCaveat("A community where a search turned up no relevant reports:", name);
    case "not_found": return left("A community I could not find:");
    case "supplied_by_user": return completedCaveat("Reports the user pasted from a community AskRigor did not search itself:", name);
  }
}

/**
 * A boundary's limit for a community whose threads the reader read here: some pages stayed unread, and only their
 * reports are left out. Undefined for a boundary that leaves out no reports (no relevant results, reports supplied).
 */
function pagesLeftCaveat(name: string, boundary: NonNullable<CommunitySearch["access_boundary"]>): string | undefined {
  const starts: Partial<Record<typeof boundary, string>> = {
    no_web_search: "Part of a community I read could not be searched from this app:",
    login_required: "Some pages of a community I read need a login to read:",
    blocked: "Some pages of a community I read blocked access:",
    retrieval_failed: "Some pages of a community I read could not be retrieved:",
    not_found: "Some pages of a community I read could not be found:"
  };
  const start = starts[boundary];
  return start === undefined ? undefined : `${completedCaveat(start, name)} Reports on those pages are not included.`;
}

function forumLane(search: CommunitySearch, mayReport: (corpus: ReviewCorpus) => boolean = () => true): string {
  const unconfirmed = new Set<string>();
  const read = search.review_corpora === undefined
    ? `${search.threads_read.length} thread(s) read`
    : search.review_corpora.flatMap((corpus) => {
      if (mayReport(corpus)) return [`${corpus.reviews_read} review(s) of ${corpus.product} read`];
      const note = `written-review count unconfirmed for ${corpus.product}`;
      if (unconfirmed.has(note)) return [];
      unconfirmed.add(note);
      return [note];
    }).join("; ");
  return `${search.community} (${read}): Benefits: ${search.benefit_reports} ` +
    `No effect: ${search.no_effect_reports} Adverse: ${search.adverse_reports} Effect on the answer: ` +
    `${search.effect_on_answer} ${forumLaneInstruction(search.community)}`;
}

function comparableDoses(
  a: { dose: number | null; unit: string | null },
  b: { dose: number | null; unit: string | null }
): boolean {
  if (a.dose === null || b.dose === null || a.unit === null || b.unit === null) return false;
  const unitA = a.unit.trim().toLowerCase();
  const unitB = b.unit.trim().toLowerCase();
  if (unitA === unitB && a.dose === b.dose) return true;
  const milligrams = new Map([["g", 1_000], ["mg", 1], ["mcg", 0.001], ["µg", 0.001], ["μg", 0.001], ["ug", 0.001]]);
  const factorA = milligrams.get(unitA);
  const factorB = milligrams.get(unitB);
  if (factorA === undefined || factorB === undefined) return false;
  // Scale first so conversion to milligrams cannot overflow for a finite dose.
  const scale = Math.max(a.dose, b.dose);
  if (scale === 0) return true;
  const mgA = a.dose / scale * factorA;
  const mgB = b.dose / scale * factorB;
  return Math.abs(mgA - mgB) / Math.max(mgA, mgB) < 1e-9;
}

/**
 * The community lane beyond YouTube (HRP PrincipalPlatformMapping,
 * MultipleIndependentCommunities, ActualSearchRequired). A YouTube receipt
 * covers YouTube only: research that audited YouTube but never searched where
 * people mostly talk, such as Reddit or a specialist forum, is not done (owner
 * report, 2026-09-29). Those searches run on the client's own web search, so
 * the model records them here. Returns the communities counted as searched.
 */
function communityCoverage(
  input: FinalizeResearchInput,
  youtubeResearched: boolean,
  out: DeclarationSteps & { requireLimit: (text: RuleInput, ...sentences: string[]) => void; lanes: string[] },
  redditThreads?: ReadonlyMap<string, RedditThreadCheck>,
  forumReadUrls: ReadonlySet<string> = new Set(),
  readerStops: (search: CommunitySearch) => ReaderStops = () => ({ states: [], fits: false })
): { searched: string[]; read: CommunityRead[]; unverified: number } {
  const communities = input.principal_communities;
  // Communities read, one entry per community however many searches it had.
  const readByKey = new Map<string, CommunityRead>();
  // Each thread counts for one community only, so one search cannot pass as two.
  const threadOwners = new Map<string, string>();
  if (communities === undefined) {
    out.requireDeclaration(
      joinRules(joinRules(joinRules("Name where people discussing this actually talk in principal_communities, the dominant first (subreddits, ", "specialist forums, Facebook groups, patient organizations, YouTube). Then search the dominant one and at "), "least one independent one: YouTube with its tools, the others with your own web search, recorded in "), "community_searches.")
    );
    return { searched: [], read: [], unverified: 0 };
  }
  // Key -> name as given.
  const searched = new Map<string, string>();
  // Keys of communities recorded as not found (access_boundary not_found).
  const unfound = new Set<string>();
  // Neither an unfound community nor supplied reports establish a community search by AskRigor.
  const unsearched = new Set<string>();
  // One site is one discussion pool, whatever its entries are called: outside
  // Reddit, a community's identity is the site its threads are on (HRP
  // MultipleIndependentCommunities: stable source identifiers, not names).
  const siteOwners = new Map<string, string>();
  if (youtubeResearched) {
    searched.set("youtube", communities.find(({ platform }) => platform === "youtube")?.name ?? "YouTube");
  }
  // Communities with a thread the reader read here, by a verified receipt: an access boundary declared there stopped
  // some of their pages, not their reports. In #394's run the panel said "Reports there are not included" of
  // communities the answer used: q120-sleep-inside-outside's second turn declared a busy read as a second, blocked
  // entry beside four threads read, and q135-low-stakes declared a thread read and retrieval_failed in one entry.
  const readByReader = new Set((input.community_searches ?? []).filter(({ threads_read }) =>
    threads_read.some(({ url }) => forumReadUrls.has(forumThreadDigest(url))))
    .map(({ community, platform }) => communityKey(community, platform)));
  // Buyer-review corpora are declared by the caller. Match them by site even when the failed page has its own entry.
  const targetedCounts = reviewTargetCounts(input);
  const reviewSitesWithReads = new Set((input.community_searches ?? []).flatMap(({ platform, review_corpora, threads_read, url }) => {
    if (platform !== "review_site" || !review_corpora?.some(writtenReviewCountFits)) return [];
    const reviewPage = threads_read[0]?.url ?? url;
    return reviewPage === undefined ? [] : [siteOf(reviewPage)];
  }));
  // Communities with a thread declared read in any entry, the reader's or the AI's own search's: a declared boundary there
  // stopped only some of their pages, which an unbacked boundary's limit says.
  const withThreads = new Set((input.community_searches ?? []).filter(({ threads_read }) => threads_read.length > 0)
    .map(({ community, platform }) => communityKey(community, platform)));
  for (const search of input.community_searches ?? []) {
    const name = search.community;
    if (search.platform === "review_site" && search.report_identity !== undefined) {
      out.addStep("declaration", 
        rule`community_searches for ${name} gives report_identity, which is for threads outside review sites: review sites use review_corpora.`
      );
    }
    // Thread links and the community's own address are checked alike.
    const links = [...search.threads_read.map(({ url }) => url), ...(search.url === undefined ? [] : [search.url])];
    const hosts = links.map(hostOf);
    if (hosts.some((host) => YOUTUBE_HOST.test(host))) {
      out.addStep("declaration", rule`community_searches for ${name} lists YouTube links; research YouTube with its own tools.`);
      continue;
    }
    // A platform with its own hosts links only there, and its hosts' links belong to it.
    const own = PLATFORM_HOSTS[search.platform];
    if (own !== undefined && hosts.some((host) => !own.host.test(host))) {
      out.addStep("declaration", search.platform === "reddit" ? rule`community_searches for ${name} is on Reddit but lists links elsewhere; list the Reddit threads you read.` : joinRules(rule`community_searches for ${name} is on ${own.label} but lists links elsewhere; give the ${own.label} links `, "of the community and the posts you read."));
      continue;
    }
    const foreign = Object.entries(PLATFORM_HOSTS)
      .find(([platform, { host }]) => platform !== search.platform && hosts.some((link) => host.test(link)));
    if (foreign !== undefined) {
      const [platform, { label }] = foreign;
      out.addStep("declaration", platform === "reddit" ? joinRules(rule`community_searches for ${name} lists Reddit links; record them under platform reddit, as the subreddit `, "they are in.") : rule`community_searches for ${name} lists ${label} links; record them under platform ${platform}.`);
      continue;
    }
    // There, a community is a group, a channel or a server, not any page of the platform.
    const community = (url: string, thread: boolean) => communityOf(search.platform, url, thread);
    const communityStep = COMMUNITY_LINK_STEPS[search.platform];
    if (communityStep !== undefined && (search.threads_read.some(({ url }) => community(url, true) === undefined) ||
      (search.url !== undefined && community(search.url, false) === undefined))) {
      out.addStep("declaration", rule`community_searches for ${name} ${communityStep}`);
      continue;
    }
    // A subreddit is one community: its entry names it, and its threads are in it.
    if (search.platform === "reddit") {
      const subreddit = subredditNamed(name);
      if (subreddit === undefined) {
        out.addStep("declaration", rule`Name the Reddit community ${name} by its subreddit, as r/<name>.`);
        continue;
      }
      if (search.url !== undefined && subredditHomeOf(search.url) !== subreddit) {
        out.addStep("declaration", rule`community_searches for ${name} gives a url outside r/${subreddit}; give the subreddit's own link.`);
        continue;
      }
      if (search.threads_read.some(({ url }) => subredditOf(url) !== subreddit)) {
        out.addStep("declaration", 
          joinRules(rule`community_searches for ${name} lists links that are not threads in r/${subreddit}: list each thread you `, rule`read by its full link (reddit.com/r/${subreddit}/comments/…), under its own subreddit's entry.`)
        );
        continue;
      }
      // Reddit's embed endpoint says whether each thread exists, in which
      // subreddit and under which title; a lookup that failed proves nothing.
      if (redditThreads !== undefined) {
        const checks = search.threads_read.map(({ url, title }) =>
          ({ url, title, check: redditThreads.get(redditPostOf(url) ?? "") }));
        const absent = checks.filter(({ check }) => check?.state === "not_found").map(({ url }) => url);
        const elsewhere = checks.filter(({ check }) => check?.state === "found" && check.subreddit !== subreddit)
          .map(({ url }) => url);
        const retitled = checks.flatMap(({ url, title, check }) =>
          check?.state === "found" && title !== undefined && !sameTitle(title, check.title)
            ? [`${url} is "${quotedTitle(check.title)}" on Reddit`]
            : []);
        if (absent.length > 0 || elsewhere.length > 0 || retitled.length > 0) {
          if (absent.length > 0) {
            out.addStep("declaration", 
              joinRules(rule`community_searches for ${name} lists thread(s) Reddit does not have (${absent.join(", ")}): list only `, "threads you read, by the links you read them at.")
            );
          }
          if (elsewhere.length > 0) {
            out.addStep("declaration", 
              joinRules(rule`community_searches for ${name} lists thread(s) that Reddit files under another subreddit `, rule`(${elsewhere.join(", ")}): list each thread under its own subreddit's entry.`)
            );
          }
          if (retitled.length > 0) {
            out.addStep("declaration", 
              joinRules(rule`community_searches for ${name} gives thread title(s) that differ from Reddit's (${retitled.join("; ")}): `, "check that each link is the thread you read, and give its title exactly as Reddit shows it.")
            );
          }
          continue;
        }
      }
    }
    const key = communityKey(name, search.platform);
    const shared = search.threads_read.map(({ url }) => comparableUrl(url))
      .filter((thread) => (threadOwners.get(thread) ?? key) !== key);
    if (shared.length > 0) {
      out.addStep("declaration", 
        joinRules(rule`community_searches for ${name} lists a thread already listed for another community; list each thread under `, "the one community it belongs to.")
      );
      continue;
    }
    for (const { url } of search.threads_read) threadOwners.set(comparableUrl(url), key);
    if (search.threads_read.length === 0 && search.access_boundary === undefined) {
      out.requireDeclaration(
        joinRules(rule`community_searches for ${name} lists no thread read: add the threads you read, or the access_boundary `, "that stopped the search.")
      );
      continue;
    }
    if (search.access_boundary === "no_relevant_results" && search.threads_read.length > 0) {
      out.addStep("declaration", 
        joinRules(rule`community_searches for ${name} gives both threads read and access_boundary no_relevant_results; keep one: `, "the threads and what they showed, or the boundary if nothing relevant turned up.")
      );
      continue;
    }
    // A community that could not be found has no address and no thread (the 22 Oct regressions, where a check
    // asking for the address of communities nobody can find held both book cases and l24).
    if (search.access_boundary === "not_found" && (search.threads_read.length > 0 || search.url !== undefined)) {
      out.addStep("declaration",
        joinRules(joinRules(joinRules(rule`community_searches for ${name} gives access_boundary not_found with `, rule`${search.threads_read.length > 0 ? rule`threads read` : rule`an address`}: a community with `), rule`${search.threads_read.length > 0 ? rule`threads you read` : rule`an address`} was found, so record what stopped `), "the search instead, or the threads and what they showed.")
      );
      continue;
    }
    // A review site's reviews need their counts and selection (HRP ReviewCorpusSelectionAndCounts).
    const corpora = search.review_corpora ?? [];
    if (corpora.length > 0 && search.platform !== "review_site") {
      out.addStep("declaration", 
        joinRules(rule`community_searches for ${name} gives review_corpora, which are for review sites: record the site's product `, "reviews under platform review_site, or leave review_corpora out.")
      );
      continue;
    }
    if (search.platform === "review_site" && search.threads_read.length > 0 && corpora.length === 0) {
      out.requireDeclaration(
        joinRules(rule`community_searches for ${name} lists reviews read on a review site: give review_corpora, with each `, "product, how many reviews the site shows, how many you read and how you chose them. " +
          "When rare experiences matter, give later_inputs.review_reading_targets as a list of " +
          "{community, product, target, shortfall}: name the review site and exact product, give the number of written " +
          "reviews you aimed to read, and explain any shortfall.")
      );
      continue;
    }
    const miscounted = corpora.filter((corpus) => !writtenReviewCountFits(corpus));
    if (miscounted.length > 0) {
      out.addStep("declaration", 
        rule`community_searches for ${name} gives review counts that do not fit (${miscounted.map(({ product }) => product)
          .join(", ")}): reviews_read cannot exceed reviews_shown, and selection all means every review shown was read.`
      );
      continue;
    }
    // Outside Reddit, whose subreddit names it, a community read nowhere is
    // known by its address, never by its name alone.
    if (search.platform !== "reddit" && search.threads_read.length === 0 && search.url === undefined &&
        search.access_boundary !== "not_found" && search.access_boundary !== "supplied_by_user") {
      out.requireDeclaration(
        joinRules(joinRules(rule`community_searches for ${name} records an access boundary but no url: give the community's address (its `, "forum, group or site link), so it is known by its site rather than its name; or record access_boundary "), "not_found when no site by that name could be found.")
      );
      continue;
    }
    const sites = new Set(search.platform === "reddit"
      ? []
      : [
          ...search.threads_read.map(({ url }) => community(url, true) ?? siteOf(url)),
          ...(search.url === undefined ? [] : [community(search.url, false) ?? siteOf(search.url)])
        ]);
    if (sites.size > 1) {
      out.addStep("declaration", 
        joinRules(rule`community_searches for ${name} points to more than one site (${[...sites].join(", ")}); give each site its `, "own entry.")
      );
      continue;
    }
    const site = [...sites][0];
    const owner = site === undefined ? undefined : siteOwners.get(site);
    if (owner !== undefined && owner !== key) {
      out.addStep("declaration", 
        joinRules(rule`community_searches for ${name} is on ${site}, as ${searched.get(owner) ?? "another entry"} is: `, "one site is one discussion pool, so list its threads under one entry and search an independent community.")
      );
      continue;
    }
    if (site !== undefined) siteOwners.set(site, key);
    searched.set(key, name);
    // Recorded, so a community the user named is not asked for again, but no discussion pool of its own.
    if (search.access_boundary === "not_found") unfound.add(key);
    if (search.access_boundary === "not_found" || search.access_boundary === "supplied_by_user") unsearched.add(key);
    // Every attempted-access reason needs a fitting verified stop; a successful read of another page is
    // not evidence of a failed attempt. Keep the existing advisory only on the paths the reader serves.
    const stops = search.access_boundary !== undefined && ATTEMPTED_BOUNDARIES.has(search.access_boundary)
      ? readerStops(search) : undefined;
    const reviewsRead = search.platform === "review_site" && site !== undefined && reviewSitesWithReads.has(site);
    const partial = withThreads.has(key) || reviewsRead;
    if (stops !== undefined && !stops.fits) {
      if (SITE_READER_PLATFORMS.has(search.platform) && !readByReader.has(key)) {
        out.addStep("research", stops.states.length === 0
          ? joinRules(rule`community_searches for ${name} declares access_boundary ${search.access_boundary}, `,
            "but no receipt in this call shows AskRigor's reader tried its site: try one of its pages with read_forum_thread, ",
            "which signs what stops it, and pass that research_receipt; if no read of it was tried, leave it out of ",
            "community_searches and name it in open_leads as a community not reached.")
          : joinRules(rule`community_searches for ${name} declares access_boundary ${search.access_boundary}, but `,
            rule`AskRigor's reader was stopped at its site only as ${stops.states.join(", ")}, which that boundary doesn't fit: `,
            "give the boundary that fits (blocked for blocked or robots_disallowed; login_required for login_required; ",
            "retrieval_failed for unavailable, not_found or needs_a_browser), or try another of its pages."));
      }
      out.requireLimit(rule`${name} was not read here; say so, without a reason no receipt shows.`,
        partial
          ? `${completedCaveat("Some pages of a community were not read here:", name)} Reports on those pages are not included.`
          : `${completedCaveat("A community not read here:", name)} Reports there are not included.`);
    } else if (search.access_boundary !== undefined) {
      const pagesLeft = (stops !== undefined ? partial : readByReader.has(key) || reviewsRead)
        ? pagesLeftCaveat(name, search.access_boundary) : undefined;
      out.requireLimit(
        pagesLeft !== undefined ? rule`Some pages of ${name}, a community read here, stopped at an access boundary (${search.access_boundary}); say so.` : search.access_boundary === "supplied_by_user" ? rule`The user supplied reports from ${name}; AskRigor did not search that community itself.` : search.access_boundary === "no_relevant_results" ? rule`The search of ${name} found no relevant reports; say so.` : search.access_boundary === "not_found" ? rule`${name} could not be found; say so.` : rule`The search of ${name} ended at an access boundary (${search.access_boundary}); say so.`,
        pagesLeft ?? boundaryCaveat(name, search.access_boundary)
      );
    }
    if (search.threads_read.length === 0) continue;
    if (search.platform !== "review_site") {
      if (search.report_identity === undefined) {
        out.requireDeclaration(
          rule`community_searches for ${name} reads threads without report_identity: for each exposure the answer draws on, count the reports you read: firsthand use of exactly it, form not stated, something else, and advice or hearsay, with how many gave a measurement after the change.`
        );
      }
      for (const report of search.report_identity ?? []) {
        const { exposure, reports_read, firsthand_exact, exposure_unclear, other_exposure, not_firsthand, measured_after } = report;
        if (firsthand_exact + exposure_unclear + other_exposure + not_firsthand !== reports_read ||
            measured_after > firsthand_exact) {
          out.addStep("declaration", 
            rule`report_identity for ${exposure} in ${name} does not add up: the four classes must add up to reports_read, and measured_after cannot exceed firsthand_exact.`
          );
          continue;
        }
        out.lanes.push(
          `${name}, ${exposure}: ${reports_read} report(s) read; ${firsthand_exact} firsthand report(s) of exactly this, ${measured_after} with a measurement after the change; ${exposure_unclear} that don't say which form or product, ${other_exposure} about something else and ${not_firsthand} advice or hearsay, not counted.`
        );
        if (firsthand_exact === 0) {
          out.requireLimit(
            rule`No one in ${name} described their own use of ${exposure}; say so.`,
            "No one in this community described their own use of what was asked about, so its reports are not " +
              `evidence about it. ${completedCaveat("Community:", name)} ${completedCaveat("Asked about:", exposure)}`
          );
        }
      }
      const chosen = search.thread_selection === undefined
        ? undefined
        : PARTIAL_THREAD_SELECTIONS.get(search.thread_selection);
      if (search.thread_selection === undefined) {
        out.requireDeclaration(
          joinRules(rule`community_searches for ${name} reads threads without thread_selection: say how they were chosen, such as `, "every relevant one the searches found, the ones ranked first, or ones found by searching for outcomes.")
        );
      } else if (chosen !== undefined) {
        out.requireLimit(
          joinRules(rule`The ${name} threads you read were ${chosen}; say they show which experiences people report, not how `, "common each is."),
          `The threads I read in this community were ${chosen}, so they show which experiences people report, not ` +
            `how common each one is. ${completedCaveat("Community:", name)}`
        );
      }
    }
    const mayReport = (corpus: ReviewCorpus) => targetedCounts.mayReport(search, corpus);
    for (const { product, reviews_shown: shown, reviews_read: read, selection } of corpora.filter(mayReport)) {
      const chosen = PARTIAL_REVIEW_SELECTIONS.get(selection);
      if (chosen === undefined) continue;
      out.requireLimit(
        joinRules(rule`The ${read} ${name} review(s) of ${product} you read${shown === undefined ? rule`` : rule` (of ${shown} shown)`} `, rule`were ${chosen}; say they show which experiences people report, not how common each is.`),
        `The reviews I read on this site were ${chosen}, so they show which experiences people report, not how ` +
          `common each one is. ${completedCaveat("Product:", product)} ${completedCaveat("Site:", name)}`
      );
    }
    const missing = COMMUNITY_FINDINGS.filter((field) => search[field] === undefined);
    if (missing.length > 0) {
      out.requireDeclaration(
        joinRules(rule`Say what ${name} showed: give ${missing.join(", ")} in its community_searches entry, even if the signal is `, "weak or neutral.")
      );
    } else {
      out.lanes.push(forumLane(search, mayReport));
      const urls = search.threads_read.map(({ url }) => url);
      const quotes = search.answer_quotes === undefined ? [] : [search.answer_quotes];
      const supplied = search.access_boundary === "supplied_by_user";
      const confirmed = !supplied && search.platform === "reddit" &&
        urls.every((url) => redditThreads?.get(redditPostOf(url) ?? "")?.state === "found");
      const known = readByKey.get(key);
      if (known === undefined) {
        readByKey.set(key, { name, platform: search.platform, urls, quotes: [...quotes], confirmed, supplied });
      } else {
        known.urls.push(...urls);
        known.quotes.push(...quotes);
        known.confirmed &&= confirmed;
        known.supplied &&= supplied;
      }
    }
  }
  const read = [...readByKey.values()];
  // AskRigor cannot see the client's web search, so these reports carry no
  // receipt: the answer says so and links the threads, which readers can check.
  // Reddit can confirm its threads exist as cited, but not what they report.
  const readHere = (entry: CommunityRead) => entry.urls.every((url) => forumReadUrls.has(forumThreadDigest(url)));
  const unconfirmed = read.filter((entry) => !entry.confirmed && !entry.supplied && !readHere(entry));
  if (unconfirmed.length > 0) {
    const names = unconfirmed.map(({ name }) => name);
    const one = names.length === 1;
    out.requireLimit(
      joinRules(rule`The reports from ${joinNames(names)} come from your own web search, which AskRigor could not verify; say so, `, "link the threads you read and mark each reading without a record “unseen by AskRigor” in the answer's language."),
      `Reports from ${one ? "this community" : "these communities"} come from my own web search, which AskRigor ` +
        `could not verify. ${completedCaveat(one ? "Community:" : "Communities:", names.join("; "))}`
    );
  }
  const confirmedRead = read.filter((entry) => entry.confirmed && !readHere(entry));
  if (confirmedRead.length > 0) {
    const names = confirmedRead.map(({ name }) => name);
    const one = names.length === 1;
    out.requireLimit(
      joinRules(rule`Reddit confirmed that the ${joinNames(names)} threads you cite exist there as cited, but AskRigor could not `, "check what they report. Link the threads you read and mark each reading without a record “unseen by AskRigor” in the answer's language."),
      `Reddit confirms that the threads linked here from ${one ? "this subreddit" : "these subreddits"} exist, but ` +
        "AskRigor could not verify what they report. " +
        completedCaveat(one ? "Subreddit:" : "Subreddits:", names.join("; "))
    );
  }
  const dominant = communities[0]!;
  const named = new Set<string>();
  for (const { name, platform, named_by_user } of communities) {
    const key = communityKey(name, platform);
    if (named_by_user === true && platform !== "youtube" && !communitySearched(searched, name, platform) &&
        !named.has(key)) {
      named.add(key);
      out.requireDeclaration(
        rule`The user named ${name}: search it with your web search and record it in community_searches, or the access boundary that stops you.`
      );
    }
  }
  if (dominant.platform !== "youtube" && !communitySearched(searched, dominant.name, dominant.platform)) {
    out.requireDeclaration(
      joinRules(rule`Search ${dominant.name}, the community listed first, with your web search and record it in `, "community_searches, or the access boundary that stops you.")
    );
  }
  // A community that could not be found is no discussion pool, so it never makes the found one the only one.
  const listed = new Set(communities.map(({ name, platform }) => communityKey(name, platform))
    .filter((key) => !unsearched.has(key)));
  // A Facebook group, Telegram channel or Discord server is known by links the
  // server cannot tie to one identity (a group's name or number, a server's
  // many invites), so each of those platforms counts once toward independence.
  const pools = new Set([...searched.keys()].filter((key) => !unsearched.has(key)).map((key) => {
    const platform = key.split(":")[0]!;
    return COMMUNITY_LINK_STEPS[platform] === undefined ? key : platform;
  }));
  if (listed.size === 1 && pools.size <= 1) {
    if (input.single_community_reason === undefined) {
      out.requireDeclaration(
        joinRules("principal_communities lists one community: name an independent one (another platform, forum or discussion ", "pool) and search it, or give single_community_reason.")
      );
    } else {
      out.requireLimit(
        rule`Only one community discusses this; say that the community evidence rests on it alone.`,
        "Only one community seems to discuss this, so the community evidence rests on a single group."
      );
    }
  } else if (pools.size < 2) {
    const others = [...new Map(communities
      .filter(({ name, platform }) => !communitySearched(searched, name, platform))
      .map(({ name, platform }) => [communityKey(name, platform), name])).values()];
    const found = [...searched].filter(([key]) => !unsearched.has(key)).map(([, name]) => name);
    out.addStep("research", 
      joinRules(joinRules(joinRules(joinRules(joinRules("Search at least one more community, independent of ", rule`${found.length === 0 ? rule`the first` : found.join(", ")}`), rule`${others.length === 0 ? rule`` : rule` (${others.join(", ")})`}: YouTube with its tools, the others with your web `), "search recorded in community_searches, or record the access boundary that stops you."), (pools.size < found.length ? joinRules(" Communities on one of Facebook, Telegram or Discord count once together: their links cannot show that ", "they are separate discussion pools.") : "")), (unfound.size > 0 ? " A community that could not be found is not one of them." : ""))
    );
  }
  // Every community searched outside YouTube rests on the client's word.
  return { searched: [...searched.values()], read, unverified: [...searched.keys()].filter((key) => key !== "youtube").length };
}

// The literature search tools that sign receipts, by the source each claims.
const LITERATURE_SOURCES = [
  { id: "pubmed", name: "PubMed" },
  { id: "europepmc", name: "Europe PMC" },
  { id: "ctgov", name: "ClinicalTrials.gov" },
  // Owner answer 283a: search_europe_pmc with later_inputs.index all_journals.
  { id: "openalex", name: "OpenAlex (all journals)" }
] as const;
// What a search can cover beyond the indexed databases, as the caveat names it.
const SEARCH_COVERAGE = [
  { id: "historical_terms", phrase: "older or variant terms" },
  { id: "citation_chains", phrase: "citation chains" },
  { id: "grey_literature", phrase: "grey literature" },
  // The free Claude test of 5 Nov 2026: a 2022 study in a journal neither index covers.
  { id: "other_journals", phrase: "journals outside PubMed and Europe PMC" }
] as const;

/** "a", "a and b", "a, b and c". */
function joinNames(items: readonly string[]): string {
  return items.length <= 1 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

interface VerifiedReceipt {
  kind: ResearchReceiptKind;
  claims: Record<string, string | string[]>;
  issuedAt: string;
  index: number;
}

// An accepted own-AI plan signs the order of the unchanged registration it answers.
// Its own issue order still selects the latest receipt and the own-AI lane.
function registrationOrder(receipt: VerifiedReceipt): number {
  const original = text(receipt.claims.original_order);
  const order = receiptOrder(receipt);
  return /^\d{1,16}$/u.test(original) && Number(original) <= order ? Number(original) : order;
}

function receiptOrder(receipt: VerifiedReceipt): number {
  return receiptIssueOrder({ claims: receipt.claims, issued_at: receipt.issuedAt });
}

const DISCOVERY_KINDS: ReadonlySet<ResearchReceiptKind> = new Set([
  "youtube_survey",
  "youtube_search",
  "youtube_scout",
  "youtube_community_audit"
]);
/** Receipts whose videos count as found for one research target: the discovery rounds, and a checked caller's list. */
const VIDEO_FINDING_KINDS: ReadonlySet<ResearchReceiptKind> = new Set([...DISCOVERY_KINDS, "youtube_candidate_check"]);

/** A first pass stops at saturation or at this many audited material videos or discovery rounds. */
const FIRST_PASS_AUDITED_VIDEOS = 3;
const FIRST_PASS_ROUNDS = 2;

const NEW_ANGLE_HINT = joinRules(
  "patient phrasing such as \"what finally worked\", a method, product or practitioner named in comments, ",
  "or an alternative framing; a scout or a single search_youtube counts as a round");

/**
 * Discovery stops at saturation, not at a count: the last two rounds, from
 * different angles, found no video worth auditing that earlier rounds had not
 * already found. Rounds are ordered by their signed issue order, never by
 * their position in the call. Rounds the order cannot separate from the last
 * two count as recent too, so a tie can only delay saturation.
 */
function discoverySaturation(
  unordered: readonly VerifiedReceipt[],
  material: ReadonlySet<string>,
  depth: "first_pass" | "deep",
  receipts: readonly VerifiedReceipt[],
  target: string
): { saturated: boolean; nextSteps: RuleInput[]; rateLimited: number; deferredStep?: CheckStep } {
  const stop = depth === "first_pass"
    ? rule` A first pass may also stop once ${FIRST_PASS_AUDITED_VIDEOS} material videos are audited or ${FIRST_PASS_ROUNDS} rounds are done.`
    : rule``;
  const rounds = [...unordered].sort((left, right) =>
    receiptOrder(left) - receiptOrder(right) || left.index - right.index
  );
  const recentFrom = rounds.length < 2 ? -Infinity : receiptOrder(rounds[rounds.length - 2]!);
  const recent = rounds.filter((round) => receiptOrder(round) >= recentFrom);
  // Searches in the latest rounds that did not complete (a rate limit, the
  // daily quota, an error) left their results unread, like an unread page.
  const incomplete = signedCount(recent, "inc");
  const rateLimited = signedCount(recent, "rl");
  if (incomplete > 0) {
    const retryableNow = Math.max(0, incomplete - rateLimited);
    const deferredRule = rule`YouTube's rate limit or daily quota stopped ${rateLimited} search(es) in the latest discovery rounds; a later turn can rerun them after the limit resets.`;
    return {
      saturated: false,
      rateLimited,
      ...(rateLimited === 0 ? {} : { deferredStep: {
        kind: "research" as const, text: ruleText(deferredRule), rule: ruleParts(deferredRule), deferUntilNextTurn: true,
        deferredCaveat: `YouTube's daily search limit stopped ${rateLimited === 1 ? "1 search" : `${rateLimited} searches`} ` +
          (depth === "first_pass"
            ? `in this first pass; another pass can rerun ${rateLimited === 1 ? "it" : "them"} after the limit resets.`
            : `in this research; a later turn can rerun ${rateLimited === 1 ? "it" : "them"} after the limit resets.`)
      } }),
      nextSteps: retryableNow === 0 ? [] : [
        joinRules(rule`${retryableNow} search(es) in the latest discovery rounds did not complete. Rerun them and pass the new research_receipt.`, stop)
      ]
    };
  }
  if (rounds.length < 2) {
    return {
      saturated: false,
      rateLimited,
      nextSteps: [
        joinRules(joinRules(rule`Run another discovery round from a new angle (${NEW_ANGLE_HINT}) and pass its research_receipt. `, rule`Discovery is done when two rounds in a row add no new video worth auditing; a niche topic may end with one video or none.`), rule`${stop}`)
      ]
    };
  }
  // When each video first turned up; the earliest round that found it counts.
  const firstFound = new Map<string, number>();
  for (const round of rounds) {
    const order = receiptOrder(round);
    for (const video of [...list(round.claims.videos), ...list(round.claims.alt), ...(round.kind === "youtube_scout" ? list(round.claims.unres) : [])]) {
      const known = firstFound.get(video);
      if (known === undefined || order < known) firstFound.set(video, order);
    }
  }
  const fresh = [...material].filter((video) => (firstFound.get(video) ?? -Infinity) >= recentFrom).sort();
  // A later page's receipt signs the page it read, which settles the page before it.
  const read = readPages(rounds);
  const unreadPages = recent.some((round) =>
    (round.kind !== "youtube_scout" || round.claims.nx !== undefined) && roundUnreadPages(round.claims, read) > 0);
  const scouts = recent.filter(({ kind }) => kind === "youtube_scout").map((round) => {
    const open = signedCount([round], "open");
    const identified = [...new Set(list(round.claims.unres))];
    const settled = new Set<string>();
    for (const receipt of receipts) {
      if (receiptOrder(receipt) <= receiptOrder(round)) continue;
      const { kind, claims } = receipt;
      if (claims.target !== undefined && text(claims.target) !== target) continue;
      const videos = kind === "youtube_video_audit" && TERMINAL_VIDEO_STATES.has(text(claims.state))
        ? [text(claims.video)]
        : kind === "youtube_video_metadata" && ["complete", "api_visible_complete"].includes(text(claims.access)) ? [text(claims.video)]
          : (kind === "youtube_search" || kind === "youtube_candidate_check") && text(claims.target) === target
            ? list(claims.videos)
            : kind === "treatment_coverage" && text(claims.target) === target ? list(claims.screened) : [];
      for (const video of videos) settled.add(video);
    }
    return {
      open: Math.max(0, open - identified.filter((video) => settled.has(video)).length),
      anonymous: Math.max(0, open - identified.length)
    };
  });
  const uncheckedCandidates = scouts.reduce((sum, scout) => sum + scout.open, 0);
  const angles = recent.map((round) => text(round.claims.q));
  const repeated = angles.includes("") || new Set(angles).size < angles.length;
  const nextSteps: RuleInput[] = [];
  if (fresh.length > 0) {
    nextSteps.push(
      joinRules(joinRules(rule`Discovery has not saturated: ${fresh.join(", ")} first turned up in the last two rounds. `, rule`Run another round from a new angle (${NEW_ANGLE_HINT}) and pass its research_receipt.`), rule`${stop}`)
    );
  } else if (uncheckedCandidates > 0 && !unreadPages) {
    nextSteps.push(joinRules(
      rule`A recent scout left ${uncheckedCandidates} ${uncheckedCandidates === 1 ? "candidate" : "candidates"} unchecked. `,
      "Settle identified videos with audit_youtube_video_community or get_youtube_video, find a named candidate with " +
      "search_youtube using its exact title, or pass a signed screening from assess_treatment_landscape_coverage.",
      scouts.some(({ anonymous }) => anonymous > 0)
        ? " Candidates without signed identities cannot be matched to later receipts." : "",
      stop
    ));
  } else if (unreadPages) {
    nextSteps.push(
      joinRules(joinRules(joinRules("A recent round left results unchecked: unread result pages, or scout candidates it could not verify or look up. ", "Continue a search with its next cursor, search a promising candidate by its exact title with search_youtube, "), rule`or run another round from a new angle (${NEW_ANGLE_HINT}).`), rule`${stop}`)
    );
  } else if (repeated) {
    nextSteps.push(
      joinRules(rule`The last two discovery rounds repeated the same searches; run one from a different angle (${NEW_ANGLE_HINT}).`, rule`${stop}`)
    );
  }
  return { saturated: nextSteps.length === 0, nextSteps, rateLimited };
}

/** The sum of a signed count claim (`inc`, `rl`) across rounds. */
function signedCount(rounds: readonly VerifiedReceipt[], claim: string): number {
  return rounds.reduce((sum, round) => {
    const count = Number(text(round.claims[claim]) || "0");
    return sum + (Number.isSafeInteger(count) && count > 0 ? count : 0);
  }, 0);
}

function recordVideoAudit(
  audited: Map<string, VideoAudit>,
  video: string,
  state: string,
  lock: string,
  records: number,
  identifierBoundaryRecords?: number
): void {
  if (video.length === 0 || !TERMINAL_VIDEO_STATES.has(state)) return;
  const previous = audited.get(video);
  // Comments once read stay read, whatever order the audits come in (a later
  // audit can find them deleted); a complete audit supersedes a bounded one.
  const read = Math.max(previous?.records ?? 0, Number.isSafeInteger(records) ? records : 0);
  if (previous === undefined || previous.state !== "api_visible_complete") {
    audited.set(video, { state, lock, records: read,
      ...(Number.isSafeInteger(identifierBoundaryRecords) && identifierBoundaryRecords! >= 0
        ? { identifierBoundaryRecords } : {}) });
  } else {
    audited.set(video, { ...previous, records: read });
  }
}

/** Lower-cased DOI without resolver prefix, bare PMID digits, or upper-cased PMCID. */
export function normalizeIdentifier(value: string): string {
  const trimmed = value.trim();
  const doi = trimmed.replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/iu, "");
  // Read as acquisition reads it (doiFromInput): a doi.org link decoded in full, a bare DOI's "%3C" and "%3E" read as "<"
  // and ">", so a key source given as either form is the DOI its receipts sign (the review of #421: an escaped DOI, then
  // a doi.org link with other escapes, matched none of its receipts).
  if (/^10\.\d{4,9}\//u.test(doi)) return doiFromInput(/^https?:\/\//iu.test(trimmed) ? trimmed : doi);
  const pmcid = /^(?:pmcid:?\s*)?(pmc\d+)$/iu.exec(trimmed);
  if (pmcid !== null) return pmcid[1]!.toUpperCase();
  const pmid = /^(?:pmid:?\s*)?(\d{1,9})$/iu.exec(trimmed);
  if (pmid !== null) return pmid[1]!;
  if (/^https?:\/\//iu.test(trimmed)) {
    try { const url = new globalThis.URL(trimmed); url.hash = ""; return url.href; } catch { /* Not a URL. */ }
  }
  return trimmed.toLowerCase();
}

function isDoi(normalized: string): boolean {
  return /^10\.\d{4,9}\//u.test(normalized);
}

function isPmid(normalized: string): boolean {
  return /^\d{1,9}$/u.test(normalized);
}

function isPmcid(normalized: string): boolean {
  return /^PMC\d+$/u.test(normalized);
}

function text(value: string | string[] | undefined): string {
  return typeof value === "string" ? value : "";
}

/** Higher is stricter in deep research: a block, then no ranking. */
function coverageRestriction(receipt: VerifiedReceipt): number {
  const boundary = text(receipt.claims.boundary);
  const narrow = text(receipt.claims.broad) !== "true" ? 0.5 : 0;
  if (boundary === "ledger_consistent_for_synthesis") return 1 + narrow;
  if (boundary === "bounded_nonranking_only") return 2 + narrow;
  return 3 + narrow;
}

function list(value: string | string[] | undefined): string[] {
  if (value === undefined) return [];
  return typeof value === "string" ? [value] : value;
}
