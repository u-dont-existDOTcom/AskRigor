import { guidancePart } from "./tool-result.js";
import { atlasTraditionsSchema } from "./atlas/traditions-review.js";
import { createHash } from "node:crypto";
import { crc32 } from "node:zlib";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import {
  RELATED_PROPOSAL_KEY_KINDS,
  RELATED_RECORDS_SHOWN,
  RESEARCH_CONTRIBUTION_PROMOTION_FAILURE_CODES,
  ResearchContributionReviewError,
  ResearchContributionReviewService,
  type CanonicalIdentityReader,
  type ResearchContributionReviewView,
} from "@askrigor/evidence-repository";
import { z } from "zod";

import {
  ATLAS_REVIEW_ACTIONS,
  ATLAS_REVIEW_ERROR_CODES,
  ATLAS_REVIEW_OUTCOMES,
  atlasCardViewSchema,
  atlasChecksSchema,
  atlasFindingsListSchema,
  atlasForgetSchema,
  atlasHeldWithoutCardSchema,
  atlasRetrySchema,
  atlasReviewInputShape,
  atlasStatusSchema,
  atlasYoutubeFindingsSchema,
  isAtlasReviewAction,
  refineAtlasReviewInput,
  RATING_ACCEPT_FIRST,
  type AtlasProviderConfig,
  type AtlasReview,
  type AtlasReviewRequest,
  type AtlasReviewResult,
} from "./findings/atlas-review.js";
import { atlasParticipationSchema } from "./atlas/participation-review.js";
import { atlasKeptSchema } from "./atlas/kept-review.js";
import { ATLAS_CHALLENGE_MARK_INPUTS, atlasChallengesSchema } from "./atlas/challenge-review.js";
import { atlasDossiersSchema } from "./atlas/dossier-review.js";
import { atlasPersonNoticesSchema } from "./atlas/person-notice-review.js";
import { claimSourceHistorySchema, claimSourceRowsSchema, claimSourcePageSchema, claimSourcePageCursorSchema,
  type ClaimSourceInput } from "./atlas/claim-source-review.js";
import { atlasPlacementsSchema } from "./atlas/placement-review.js";
import { atlasReportsSchema } from "./atlas/report-review.js";
import { atlasGlanceSchema } from "./atlas/glance-review.js";
import { atlasPublicationsSchema, topicPrivacyPreviewSchema } from "./atlas/publication-review.js";
import type { AtlasNewsReviewStore } from "@askrigor/evidence-repository";
import { MCP_RESULT_MAX_BYTES, officialWarningsEnabledFromEnv, type AtlasNewsMode } from "./config.js";
import { OFFICIAL_WARNINGS_REVIEW_REFUSAL } from "./findings/official-warnings-switch.js";
import { clientResultBytes, isChatGptCall, resultForClient } from "./tool-result.js";
import type { PaperStatusLookup } from "./news/day.js";
import { ATLAS_NEWS_ACTIONS, atlasNewsResultSchema, isAtlasNewsAction, runAtlasNewsAction } from "./news/review.js";
import { laterInputShape, proposalPageCursorSchema } from "./later-inputs.js";
import { CASE_REVIEW_SCOPE } from "./oauth-resource-server.js";
import { ownerReviewGates } from "./oauth-resource-server.js";
import type { DossierConflictReader } from "./findings/dossier-conflict-reading.js";
import type { DossierPrivacyReader } from "./findings/dossier-privacy-reading.js";
import type { ResearchOperationExtra } from "./research-operation.js";
import type { SharedAnswerVault } from "./shared-answers.js";

const PROPOSAL_ACTIONS = ["inspect", "status", "accept", "reject"] as const;
// Owner answer 200a: the shared questions and answers, runtime-only actions (owner answer 189a).
const SHARED_ANSWER_REVIEW_ACTIONS = ["list_shared_answers", "read_shared_answer", "delete_shared_answer"] as const;
type SharedAnswerReviewAction = typeof SHARED_ANSWER_REVIEW_ACTIONS[number];
function isSharedAnswerReviewAction(action: string): action is SharedAnswerReviewAction {
  return (SHARED_ANSWER_REVIEW_ACTIONS as readonly string[]).includes(action);
}

export const researchContributionReviewInputSchema = z.object({
  action: z.enum([...PROPOSAL_ACTIONS, ...ATLAS_REVIEW_ACTIONS, ...SHARED_ANSWER_REVIEW_ACTIONS, ...ATLAS_NEWS_ACTIONS])
    .describe("Proposals: inspect, status, accept or reject. Findings for the Atlas: list_findings, inspect_finding, " +
      "accept_finding, edit_finding, reject_finding, withdraw_finding, link_findings or forget_card. Held YouTube " +
      "findings: list_youtube_findings, move_youtube_findings, delete_youtube_findings or delete_all_youtube_findings. " +
      "Publications in the Atlas: " +
      "list_publications, unpublish_finding, publish_cards or set_aside_cards. publish_cards takes topicKey and " +
      "topicLabel for cards that declare no topic; a stored topic's label is reused, and topicless publications " +
      "are withdrawn then published again with their P numbers. Comments and the home page: " +
      "list_comments, hide_comment, show_comment, remove_comment, stop_commenter, restore_commenter or set_picks. " +
      "The owner's notices on claims about named people: list_person_notices, or ack_person_notice with " +
      "later_inputs.personNotice."),
  proposalId: z.string().uuid().optional().describe("Proposals: the proposal's ID."),
  expectedPayloadSha256: z.string().regex(/^[a-f0-9]{64}$/u).optional()
    .describe("Proposals: the payload hash inspect returned."),
  reason: z.string().trim().min(1).max(2_000).optional()
    .describe("The owner's private reason: needed to accept or reject a proposal, to reject a finding, and to " +
      "unpublish one."),
  ...atlasReviewInputShape,
}).strict().superRefine((value, context) => {
  const hasClaimSource = (value as {claimSource?:unknown}).claimSource !== undefined;
  if ((["record_claim_source","remove_claim_source"].includes(value.action) && !hasClaimSource) ||
      (hasClaimSource && !["record_claim_source","remove_claim_source","list_claim_sources"].includes(value.action))) {
    context.addIssue({code:"custom",message:`${value.action}: claimSource is required for record_claim_source or remove_claim_source, optional for list_claim_sources`});
  }

  if ((value as { integrityReviews?: unknown }).integrityReviews !== undefined &&
      !["accept_finding", "edit_finding"].includes(value.action)) {
    context.addIssue({ code: "custom", path: ["integrityReviews"], message: `${value.action} does not take integrityReviews` });
  }
  // Atlas news, stage 1: each news input only with the action that takes it, and nothing else with a news action.
  const news = value as { news_day?: unknown; news_number?: unknown; news_date?: unknown };
  const newsTakes = { news_day: ["publish_news_day"], news_number: ["withdraw_news_item", "list_news_items"],
    news_date: ["list_news_items"] } as const;
  for (const [field, actions] of Object.entries(newsTakes)) {
    if (news[field as keyof typeof news] !== undefined && !(actions as readonly string[]).includes(value.action)) {
      context.addIssue({ code: "custom", path: [field], message: `${value.action} does not take ${field}` });
    }
  }
  if (isAtlasNewsAction(value.action)) {
    const given = (Object.keys(value) as Array<keyof typeof value>).filter((field) => value[field] !== undefined &&
      field !== "action" && !Object.hasOwn(newsTakes, field) && !(field === "reason" && value.action === "withdraw_news_item"));
    for (const field of given) {
      context.addIssue({ code: "custom", path: [field], message: `${value.action} does not take ${String(field)}` });
    }
    if (value.action === "publish_news_day" && news.news_day === undefined) {
      context.addIssue({ code: "custom", message: "publish_news_day needs later_inputs.news_day: the day's publish.json" });
    }
    if (value.action === "withdraw_news_item" && (news.news_number === undefined || value.reason === undefined)) {
      context.addIssue({ code: "custom", message: "withdraw_news_item needs later_inputs.news_number (an N-number, or " +
        "all) and your private reason" });
    }
    if (value.action === "list_news_items" && (news.news_date === undefined) === (news.news_number === undefined)) {
      context.addIssue({ code: "custom", message: "list_news_items takes later_inputs.news_date or " +
        "later_inputs.news_number, not both" });
    }
    return;
  }
  if (isSharedAnswerReviewAction(value.action)) {
    const given = (Object.keys(value) as Array<keyof typeof value>)
      .filter((field) => field !== "action" && field !== ("sharedAnswerId" as keyof typeof value) && value[field] !== undefined);
    for (const field of given) {
      context.addIssue({ code: "custom", path: [field], message: `${value.action} does not take ${String(field)}` });
    }
    const id = (value as { sharedAnswerId?: unknown }).sharedAnswerId;
    if ((value.action === "list_shared_answers") !== (id === undefined)) {
      context.addIssue({ code: "custom", message: value.action === "list_shared_answers"
        ? "list_shared_answers takes no sharedAnswerId" : `${value.action} needs later_inputs.sharedAnswerId` });
    }
    return;
  }
  if ((value as { topicPrivacyReview?: unknown }).topicPrivacyReview !== undefined &&
    (value.action !== "move_publication" || value.topicKey === undefined || value.topicLabel === undefined)) {
    context.addIssue({ code: "custom", path: ["topicPrivacyReview"],
      message: "topicPrivacyReview goes only with a move_publication request that sets a topic" });
  }
  const tradition = value as {traditionEdit?:unknown;traditionPreview?:unknown};
  if ((value.action === "label_traditions") !== (tradition.traditionEdit !== undefined) ||
      (tradition.traditionPreview !== undefined && value.action !== "list_traditions")) {
    context.addIssue({code:"custom",message:"traditionEdit goes only with label_traditions; traditionPreview only with list_traditions."});
  }
  if (isAtlasReviewAction(value.action)) {
    // Owner answers 229a and 231a: later_inputs.items goes only with keep_for_research and show_on_pages, and, since
    // the owner's 6 Nov request, with mark_challenge and clear_challenge.
    if ((value as { items?: unknown }).items !== undefined && value.action !== "keep_for_research" &&
      value.action !== "show_on_pages" && value.action !== "mark_challenge" && value.action !== "clear_challenge") {
      context.addIssue({ code: "custom", message: `${value.action} does not take items` });
    }
    // The owner, 6 Nov: the usual view, its source and the quick-answer verdict go only with mark_challenge; and, since
    // Codex's third review of 17 Nov 2026 (finding 2), the verdict with show_on_pages too, where the quick-answer test
    // says it shows a finding, which is recorded.
    for (const field of ATLAS_CHALLENGE_MARK_INPUTS) {
      if ((value as Record<string, unknown>)[field] !== undefined && value.action !== "mark_challenge" &&
        !(field === "quick_answer_verdict" && value.action === "show_on_pages")) {
        context.addIssue({ code: "custom", message: `${value.action} does not take ${field}` });
      }
    }
    // Codex's fourth review of 17 Nov 2026 (P1s): later_inputs.shown_by goes only with show_on_pages, which needs it,
    // and, since its fifth review, with publish_cards, which needs it too.
    if ((value as { shown_by?: unknown }).shown_by !== undefined && value.action !== "show_on_pages" &&
      value.action !== "publish_cards") {
      context.addIssue({ code: "custom", message: `${value.action} does not take shown_by` });
    }
    if ((value as {classificationSince?:unknown}).classificationSince !== undefined && value.action !== "list_unplaced") {
      context.addIssue({code:"custom", message:"classificationSince goes only with list_unplaced"});
    }
    const tagCorrection = (value as {tagCorrection?:unknown}).tagCorrection;
    if ((value.action === "correct_tags") !== (tagCorrection !== undefined))
      context.addIssue({code:"custom",message:"tagCorrection is required only with correct_tags"});
    // Owner answer 229a: later_inputs.placements goes with place_items, and place_items needs it.
    const placements = (value as { placements?: unknown }).placements;
    if ((value.action === "place_items") !== (placements !== undefined)) {
      context.addIssue({ code: "custom", message: value.action === "place_items"
        ? "place_items needs later_inputs.placements" : `${value.action} does not take placements` });
    }
    // Owner answer 229a: the report inputs go only with the report actions.
    const reportInputs = value as { reportState?: unknown; report?: unknown; verdict?: unknown };
    const reportAction = value.action === "list_reports" || value.action === "check_report" || value.action === "decide_report";
    for (const field of ["reportState", "report", "verdict"] as const) {
      const allowed = field === "reportState" ? value.action === "list_reports" : reportAction && value.action !== "list_reports";
      if (reportInputs[field] !== undefined && !allowed) {
        context.addIssue({ code: "custom", message: `${value.action} does not take ${field}` });
      }
    }
    // AskRigor#477 stage 2: the dossier inputs go only with the dossier actions.
    const dossierInputs = value as { dossier?: unknown; dossierVersion?: unknown; dossierState?: unknown;
      dossierFinding?: unknown; dossierImportance?: unknown; dossierLivingPerson?: unknown;
      dossierOverrideConflicts?: unknown };
    const dossierTakes = { dossier: ["inspect_dossier", "show_dossier", "hold_dossier", "take_down_dossier", "accept_dossier",
      "show_dossier_naming_living_person", "revise_dossier_importance", "state_dossier_living_person",
      "read_dossier_privacy"],
      dossierVersion: ["show_dossier", "hold_dossier", "take_down_dossier", "accept_dossier",
        "show_dossier_naming_living_person", "revise_dossier_importance", "state_dossier_living_person",
        "read_dossier_privacy"],
      dossierState: ["list_dossiers"], dossierFinding: ["revise_dossier_importance"],
      dossierImportance: ["revise_dossier_importance"], dossierLivingPerson: ["state_dossier_living_person"],
      dossierOverrideConflicts: ["show_dossier", "accept_dossier", "show_dossier_naming_living_person"] } as const;
    for (const [field, actions] of Object.entries(dossierTakes)) {
      if (dossierInputs[field as keyof typeof dossierInputs] !== undefined && !(actions as readonly string[]).includes(value.action)) {
        context.addIssue({ code: "custom", message: `${value.action} does not take ${field}` });
      }
    }
    // The rows at a glance: each later input only with the action that takes it.
    const glanceInputs = value as { glanceRow?: unknown; glanceRowId?: unknown; glanceState?: unknown };
    const glanceTakes = { glanceRow: ["propose_glance_row"], glanceRowId: ["show_glance_row", "withdraw_glance_row"],
      glanceState: ["list_glance_rows"] } as const;
    for (const [field, actions] of Object.entries(glanceTakes)) {
      if (glanceInputs[field as keyof typeof glanceInputs] !== undefined && !(actions as readonly string[]).includes(value.action)) {
        context.addIssue({ code: "custom", message: `${value.action} does not take ${field}` });
      }
    }
    // Atlas Release B: later_inputs.personNotice goes with ack_person_notice, which needs it.
    if ((value.action === "ack_person_notice") !== ((value as { personNotice?: unknown }).personNotice !== undefined)) {
      context.addIssue({ code: "custom", message: value.action === "ack_person_notice"
        ? "ack_person_notice needs later_inputs.personNotice" : `${value.action} does not take personNotice` });
    }
    refineAtlasReviewInput({ ...value, action: value.action }, context);
    return;
  }
  const atlasField = (Object.keys(atlasReviewInputShape) as Array<keyof typeof atlasReviewInputShape>)
    .find((field) => value[field] !== undefined);
  if (atlasField !== undefined) {
    context.addIssue({ code: "custom", path: [atlasField], message: `${value.action} does not take ${atlasField}` });
  }
  if (value.action === "inspect") {
    if (value.expectedPayloadSha256 !== undefined || value.reason !== undefined) {
      context.addIssue({
        code: "custom",
        message: "inspect accepts only an optional proposalId",
      });
    }
    return;
  }
  if (value.proposalId === undefined) {
    context.addIssue({ code: "custom", message: "proposalId is required" });
  }
  if (value.action === "status") {
    if (value.expectedPayloadSha256 !== undefined || value.reason !== undefined) {
      context.addIssue({
        code: "custom",
        message: "status accepts only proposalId",
      });
    }
    return;
  }
  if (value.expectedPayloadSha256 === undefined || value.reason === undefined) {
    context.addIssue({
      code: "custom",
      message: "accept and reject require the reviewed payload hash and reason",
    });
  }
});

const promotionSchema = z.object({
  promotionId: z.string().uuid(),
  status: z.enum(["PENDING", "COMPLETED", "FAILED"]),
  createdAt: z.string(),
  completedAt: z.string().nullable(),
  receipt: z.record(z.string(), z.unknown()).nullable(),
  receiptSha256: z.string().regex(/^[a-f0-9]{64}$/u).nullable(),
  failureCode: z.enum(RESEARCH_CONTRIBUTION_PROMOTION_FAILURE_CODES).nullable(),
  failedAt: z.string().nullable(),
}).strict();

const proposalSchema = z.object({
  proposalId: z.string().uuid(),
  proposalKind: z.enum(["RESEARCH_FRONTIER", "SOURCE_ANALYSIS", "TOPIC_LINK"]),
  payloadSha256: z.string().regex(/^[a-f0-9]{64}$/u),
  payload: z.record(z.string(), z.unknown()),
  privacyBoundary: z.record(z.string(), z.boolean()),
  partial: z.boolean(),
  status: z.enum(["PENDING_REVIEW", "ACCEPTED", "REJECTED", "WITHDRAWN"]),
  createdAt: z.string(),
  reviewedAt: z.string().nullable(),
  reviewReason: z.string().nullable(),
  promotion: promotionSchema.nullable(),
  supersedesProposalId: z.string().uuid().nullable(),
  supersededByProposalIds: z.array(z.string().uuid()),
  // Owner answer 138b: what shares this proposal's identities, by ID only, and a dry run of the writer's identity checks.
  related: z.object({
    proposals: z.array(z.object({
      proposalId: z.string().uuid(),
      proposalKind: z.enum(["RESEARCH_FRONTIER", "SOURCE_ANALYSIS", "TOPIC_LINK"]),
      status: z.enum(["PENDING_REVIEW", "ACCEPTED"]),
      promotionStatus: z.literal("PENDING").nullable(),
      shared: z.array(z.enum(RELATED_PROPOSAL_KEY_KINDS)),
    }).strict()).max(RELATED_RECORDS_SHOWN),
    proposalsNotShown: z.number().int().nonnegative(),
    canonical: z.object({
      records: z.array(z.object({
        record: z.enum(["topic", "question", "frontier", "frontier_candidate", "source_family"]),
        id: z.string().uuid(),
        frontierId: z.string().uuid().optional(),
        shared: z.enum(["topic_key", "question_text_and_dimensions", "question_id", "frontier_id", "identifier"]),
      }).strict()).max(RELATED_RECORDS_SHOWN),
      notShown: z.number().int().nonnegative(),
    }).strict().nullable(),
  }).strict(),
  preflight: z.object({
    status: z.enum(["clear", "conflicts", "replay", "unavailable"]),
    conflicts: z.array(z.object({
      code: z.enum(RESEARCH_CONTRIBUTION_PROMOTION_FAILURE_CODES),
      path: z.string().min(1).max(300),
    }).strict()).optional(),
  }).strict().nullable(),
}).strict();

const reviewErrorSchema = z.object({
  code: z.enum([
    "authorization_required",
    "insufficient_scope",
    "owner_reviewer_required",
    "review_service_unavailable",
    "proposal_not_found",
    "payload_mismatch",
    "review_conflict",
    "promotion_intent_missing",
    "invalid_request",
    ...ATLAS_REVIEW_ERROR_CODES,
  ]),
  message: z.string(),
}).strict();

export const researchContributionReviewOutputSchema = z.object({
  ok: z.boolean(),
  outcome: z.enum([
    "pending_review",
    "accepted_pending_promotion",
    "accepted_promoted",
    "accepted_promotion_failed",
    "rejected",
    "withdrawn",
    "no_pending_proposal",
    ...ATLAS_REVIEW_OUTCOMES,
  ]).optional(),
  proposal: proposalSchema.optional(),
  // Atlas phase 2: the findings actions' objects (design section 1).
  findings: atlasFindingsListSchema.optional(),
  card: atlasCardViewSchema.optional(),
  // The earlier-rule flag is private review metadata. Keep it off the published tool list.
  atlas: atlasStatusSchema.omit({ earlierSearchRule: true, officialWarnings: true }).optional(),
  checks: atlasChecksSchema.optional(),
  retry: atlasRetrySchema.optional(),
  // forget_card (decision 7): what was removed, and the steps left for the owner.
  forget: atlasForgetSchema.optional(),
  // move_youtube_findings, delete_youtube_findings and delete_all_youtube_findings (owner answer 173): each card's
  // outcome, the owner's steps, and how many delete_all_youtube_findings deleted.
  youtubeFindings: atlasYoutubeFindingsSchema.optional(),
  // list_youtube_findings, and delete_youtube_findings with cardSha256: the held findings with no card.
  heldWithoutCard: atlasHeldWithoutCardSchema.optional(),
  // Decision 171: the publications listed or changed, and what each card named became.
  publications: atlasPublicationsSchema.optional(),
  // Decision 171: the comments listed or moderated, the commenter changed, the home page's picks set.
  participation: atlasParticipationSchema.optional(),
  // No call of this tool writes canonical evidence: an accepted decision is a hash-bound intent a separate writer applies.
  canonicalEvidenceChangedByThisCall: z.literal(false),
  error: reviewErrorSchema.optional(),
}).strict();

type ReviewErrorCode = z.infer<typeof reviewErrorSchema>["code"];

const sharedAnswerSummarySchema = z.object({
  id: z.string(),
  sharedAt: z.string(),
  expiresAt: z.string(),
  build: z.string().optional(),
  hrp: z.string().optional(),
  universal: z.string().optional(),
  characters: z.object({ question: z.number(), answer: z.number(), improve: z.number() }).strict(),
}).strict();

/** The review tool's results as the server checks them: the published fields and the shared answers' (200a). */
type ProposalPageCursor = z.infer<typeof proposalPageCursorSchema>;

export const researchContributionReviewRuntimeOutputSchema = researchContributionReviewOutputSchema.safeExtend({
  // An oversized exact proposal view is returned as UTF-8 JSON fragments, never as a truncated proposal object.
  // Runtime-only, using the existing later_inputs envelope and status action; no catalog refresh.
  proposalPage: z.object({
    proposalId: z.string().uuid(),
    payloadSha256: z.string().regex(/^[a-f0-9]{64}$/u),
    viewSha256: z.string().regex(/^[a-f0-9]{64}$/u),
    byteStart: z.number().int().nonnegative(),
    byteEndExclusive: z.number().int().positive(),
    totalBytes: z.number().int().positive(),
    json: z.string().min(1),
    guidance: z.string(),
    next: proposalPageCursorSchema.optional(),
    nextCall: z.object({
      action: z.literal("status"), proposalId: z.string().uuid(),
      later_inputs: z.object({ reviewPage: proposalPageCursorSchema }).strict(),
    }).strict().optional(),
  }).strict().optional(),
  // The same exact JSON fragment pager for unusually large owner-only finding inspections.
  inspectionPage: z.object({
    viewSha256: z.string().regex(/^[a-f0-9]{64}$/u),
    byteStart: z.number().int().nonnegative(),
    byteEndExclusive: z.number().int().positive(),
    totalBytes: z.number().int().positive(),
    json: z.string().min(1),
    guidance: z.string(),
    next: proposalPageCursorSchema.optional(),
    nextCall: z.object({
      action: z.literal("inspect_finding"), card: atlasReviewInputShape.card,
      finding: atlasReviewInputShape.finding, lead: atlasReviewInputShape.lead, atlasNumber: atlasReviewInputShape.atlasNumber,
      later_inputs: z.object({ reviewPage: proposalPageCursorSchema }).strict(),
    }).strict().optional(),
  }).strict().optional(),
  atlas: atlasStatusSchema.optional(),
  // Owner answers 229a and 231a: keep_for_research, show_on_pages and list_kept, runtime-only (owner answer 189a).
  kept: atlasKeptSchema.optional(),
  // Owner answer 229a: place_items and list_unplaced, runtime-only (owner answer 189a).
  placements: atlasPlacementsSchema.optional(),
  traditions: atlasTraditionsSchema.optional(),
  // Owner answer 229a: list_reports, check_report and decide_report, runtime-only (owner answer 189a).
  reports: atlasReportsSchema.optional(),
  // The owner, 3 Nov: a problem's rows at a glance, runtime-only.
  glance: atlasGlanceSchema.optional(),
  // The owner, 6 Nov: mark_challenge, clear_challenge and list_challenges, runtime-only (owner answer 189a).
  challenges: atlasChallengesSchema.optional(),
  // Atlas news, stage 1: publish_news_day, withdraw_news_item and list_news_items, runtime-only (owner answer 189a).
  news: atlasNewsResultSchema.optional(),
  // AskRigor#477 stage 2: the research dossiers' public copies, runtime-only (owner answer 189a).
  dossiers: atlasDossiersSchema.optional(),
  // Atlas Release B: list_person_notices and ack_person_notice, runtime-only.
  personNotices: atlasPersonNoticesSchema.optional(),
  claimSources: claimSourceRowsSchema.optional(),
  claimSourceDetails: claimSourceHistorySchema.optional(),
  claimSourcePage: claimSourcePageSchema.optional(),
  topicPrivacyPreview: topicPrivacyPreviewSchema.optional(),
  sharedAnswers: z.object({
    kept: z.array(sharedAnswerSummarySchema).optional(),
    answer: sharedAnswerSummarySchema.extend({
      question: z.string(), answer: z.string(), improve: z.string().optional(),
    }).strict().optional(),
    deleted: z.boolean().optional(),
  }).strict().optional(),
}).strict();

const researchContributionReviewRuntimeInputSchema = researchContributionReviewInputSchema.safeExtend(
  laterInputShape("review_research_contribution"));

export interface ResearchContributionReviewToolOptions {
  service?: ResearchContributionReviewService;
  resourceMetadataUrl?: URL;
  allowedReviewerSubjects?: ReadonlySet<string>;
  additionalFindingsReviewerSubjects?: ReadonlySet<string>;
  /** The canonical store's read-only identity view, for the related records and the promotion preflight. */
  canonical?: CanonicalIdentityReader;
  /** The owner's findings actions for the Atlas (phase 2). */
  atlas?: {
    /** ASKRIGOR_ATLAS_REVIEW=enabled; while it is off, the findings actions answer atlas_review_closed. */
    enabled: boolean;
    /** The review stores, the canonical reader and the GitHub inbox; undefined when they are not configured. */
    review?: AtlasReview;
    /** The provider settings the source checks use: crossrefConfig() and ncbiConfig(). */
    providers: () => AtlasProviderConfig;
    /**
     * Atlas news, stage 1: ASKRIGOR_ATLAS_NEWS and the review role's news functions; while the mode is off, or the
     * store isn't configured, the news actions say so and record nothing.
     */
    news?: { mode: AtlasNewsMode; store?: AtlasNewsReviewStore; paperStatus: PaperStatusLookup; now?: () => Date };
    /** AskRigor's privacy reading for read_dossier_privacy, while it is on; undefined otherwise. */
    dossierPrivacyReader?: () => DossierPrivacyReader | undefined;
    /** AskRigor's conflict reading for the dossier actions that show a copy (Codex's third review, P1). */
    dossierConflictReader?: () => DossierConflictReader | undefined;
  };
  /** The shared questions and answers (owner answer 200a); undefined when the server keeps none. */
  sharedAnswers?: SharedAnswerVault;
}

export function createResearchContributionReviewHandler(
  options: ResearchContributionReviewToolOptions,
) {
  return async (
    input: Record<string, unknown>,
    extra?: ResearchOperationExtra,
  ): Promise<CallToolResult> => {
    const initial = authorizeOwnerReview(extra, options, input);
    if (typeof initial !== "string") return initial;
    // This is a different step from acceptance, even if a malformed rating was sent with the accepting call.
    if ((Object.hasOwn(input, "rating") || Object.hasOwn(input, "ratingDecidedByOwner")) &&
        (input.action !== "edit_finding" || input.version === undefined || input.lead !== undefined)) {
      return reviewError("invalid_request", RATING_ACCEPT_FIRST);
    }
    if (!officialWarningsEnabledFromEnv() && Object.hasOwn(input, "official_warnings")) {
      return reviewError("invalid_request", OFFICIAL_WARNINGS_REVIEW_REFUSAL);
    }
    const request = researchContributionReviewRuntimeInputSchema.safeParse(input);
    if (!request.success) {
      return reviewError("invalid_request", `The owner-review request is invalid: ${issuesText(request.error)}`);
    }
    const parsed = request.data;
    if (parsed.official_warnings !== undefined && parsed.action !== "edit_finding") {
      return reviewError("invalid_request", "Official warnings can be edited only on an accepted finding; review the finding first, then add the warnings.");
    }
    // Recheck the parsed action as well: an input normalization must not widen a delegated grant.
    const reviewerRole = authorizeOwnerReview(extra, options, parsed);
    if (typeof reviewerRole !== "string") return reviewerRole;
    if (parsed.reviewPage !== undefined && parsed.action !== "status" &&
      !(parsed.action === "inspect_finding" && parsed.reviewPage.mode === "inspect")) {
      return reviewError("invalid_request", "Use later_inputs.reviewPage only with the returned status or inspect_finding nextCall. " +
        "No review decision was recorded.");
    }
    if (parsed.reviewPage !== undefined && parsed.reviewPage.check !== pageMarkerCheck(parsed.reviewPage)) {
      return reviewError("invalid_request", "The review page marker check does not match. " +
        "Copy the exact nextCall from the previous result, or restart the same inspection without the marker.");
    }
    if (isSharedAnswerReviewAction(parsed.action)) {
      return sharedAnswerReview(options.sharedAnswers, parsed.action, parsed.sharedAnswerId);
    }
    if (isAtlasNewsAction(parsed.action)) {
      if (options.atlas?.enabled !== true) {
        return reviewError("atlas_review_closed", "The owner's findings review for the Atlas is not open yet " +
          "(ASKRIGOR_ATLAS_REVIEW); nothing was recorded.");
      }
      const news = options.atlas.news;
      if (news === undefined || news.mode === "off" || news.store === undefined) {
        return reviewError("review_service_unavailable", "Atlas news is off on this server (ASKRIGOR_ATLAS_NEWS), or its " +
          "store isn't configured; nothing was recorded.");
      }
      const result = await runAtlasNewsAction({ ...(parsed as Record<string, unknown>), action: parsed.action } as
        Parameters<typeof runAtlasNewsAction>[0], { store: news.store, now: news.now ?? (() => new Date()),
        paperStatus: news.paperStatus });
      return {
        content: [{ type: "text", text: result.text }],
        structuredContent: researchContributionReviewRuntimeOutputSchema.parse({
          ok: result.ok, news: result.news, canonicalEvidenceChangedByThisCall: false,
        }),
      };
    }
    if (isAtlasReviewAction(parsed.action)) {
      if (options.atlas?.enabled !== true) {
        return reviewError("atlas_review_closed", "The owner's findings review for the Atlas is not open yet " +
          "(ASKRIGOR_ATLAS_REVIEW); nothing was recorded.");
      }
      if (options.atlas.review === undefined) {
        return reviewError("review_service_unavailable", "The Atlas review is not configured: it needs the review " +
          "database, the canonical reader and the findings repository. Nothing was recorded.");
      }
      // The owner, 6 Nov: a challenge mark keeps who marked it, the reviewer login authorizeOwnerReview admitted, only
      // as a digest (challenge-review.ts); it is never an input.
      const reviewer = extra?.authInfo?.extra?.subject;
      // AskRigor#477 stage 2 (Codex's re-review): the privacy reading a held dossier copy may get later, never an input.
      const dossierPrivacyReader = parsed.action === "read_dossier_privacy" ? options.atlas.dossierPrivacyReader?.()
        : undefined;
      // Codex's third review: the conflict reading a show of a held copy is compared with, never an input.
      const dossierConflictReader = parsed.action === "show_dossier" || parsed.action === "accept_dossier" ||
        parsed.action === "show_dossier_naming_living_person" || parsed.action === "read_dossier_privacy"
        ? options.atlas.dossierConflictReader?.() : undefined;
      const atlasResult = atlasToolResult(await options.atlas.review.run(
        { ...parsed, action: parsed.action, reviewerRole,
          ...(!DELEGATED_FINDINGS_REVIEW_ACTIONS.has(parsed.action) && typeof reviewer === "string" ? { reviewer } : {}),
          ...(dossierPrivacyReader === undefined ? {} : { dossierPrivacyReader }),
          ...(dossierConflictReader === undefined ? {} : { dossierConflictReader }) } as AtlasReviewRequest,
        options.atlas.providers(),
      ));
      if (parsed.action === "inspect_finding" && atlasResult.structuredContent?.ok === true) {
        const selector = { ...(parsed.card === undefined ? {} : {card:parsed.card}),
          ...(parsed.finding === undefined ? {} : {finding:parsed.finding}),
          ...(parsed.lead === undefined ? {} : {lead:parsed.lead}),
          ...(parsed.atlasNumber === undefined ? {} : {atlasNumber:parsed.atlasNumber}) };
        return pageOwnerAtlasInspection(atlasResult, isChatGptCall(extra), selector, parsed.reviewPage);
      }
      return parsed.action === "list_claim_sources" && atlasResult.structuredContent?.ok === true
        ? pageOwnerClaimSources(atlasResult, isChatGptCall(extra), parsed.claimSource) : atlasResult;
    }
    if (options.service === undefined) {
      return reviewError(
        "review_service_unavailable",
        "The research contribution review service is not configured. Field: none. This call recorded nothing; do not retry until the service is available.",
      );
    }
    try {
      const proposal = parsed.action === "accept" || parsed.action === "reject"
        ? await options.service.decide({
            proposalId: parsed.proposalId!,
            expectedPayloadSha256: parsed.expectedPayloadSha256!,
            decision: parsed.action === "accept" ? "ACCEPT" : "REJECT",
            reason: parsed.reason!,
          })
        : await options.service.inspect(parsed.proposalId, {
            // A decision response has the store's view, not the later canonical preflight. Continue read-only,
            // reproducing that view if it is still current; never repeat the decision to get a later page.
            canonical: parsed.reviewPage?.mode === "decision" ? undefined : options.canonical,
          });
      if (proposal === null) {
        if (parsed.action === "status") {
          return reviewError(
            "proposal_not_found",
            "The research contribution proposal does not exist.",
          );
        }
        return successfulResult(
          "There is no pending research contribution proposal to review.",
          { outcome: "no_pending_proposal" },
        );
      }
      const outcome = proposal.status === "PENDING_REVIEW"
        ? "pending_review"
        : proposal.status === "REJECTED"
          ? "rejected"
          : proposal.status === "WITHDRAWN"
            ? "withdrawn"
            : proposal.promotion?.status === "COMPLETED"
              ? "accepted_promoted"
              : proposal.promotion?.status === "FAILED"
                ? "accepted_promotion_failed"
                : "accepted_pending_promotion";
      const text = outcome === "accepted_pending_promotion"
        ? "The exact reviewed proposal was accepted and queued for the separate canonical promotion runner. This call did not change canonical evidence."
        : outcome === "accepted_promoted"
          ? "The accepted proposal has a completed canonical promotion receipt."
          : outcome === "accepted_promotion_failed"
            ? `The accepted proposal's promotion failed: the canonical writer refused it with ${proposal.promotion!.failureCode}, ` +
              "a conflict with what the append-only canonical store already holds, so nothing from it was written and " +
              "it no longer holds back later accepted proposals. " + guidancePart("Filing the research again needs a corrected proposal.")
            : outcome === "rejected"
              ? "The proposal was rejected and no promotion intent exists."
              : outcome === "withdrawn"
                ? "The contributor withdrew this proposal before review."
                : "Loaded the proposal for owner review; it remains non-authoritative and pending.";
      const result = successfulResult(`${text}${reviewAidText(proposal)}`, { outcome, proposal });
      return pageOwnerReviewProposal(result, isChatGptCall(extra),
        parsed.reviewPage?.mode ?? (parsed.action === "accept" || parsed.action === "reject" ? "decision" : "inspect"),
        parsed.reviewPage);
    } catch (error) {
      if (error instanceof ResearchContributionReviewError) {
        const code = {
          PROPOSAL_NOT_FOUND: "proposal_not_found",
          PAYLOAD_MISMATCH: "payload_mismatch",
          REVIEW_CONFLICT: "review_conflict",
          PROMOTION_INTENT_MISSING: "promotion_intent_missing",
        }[error.code] as ReviewErrorCode;
        return reviewError(code, error.message);
      }
      return reviewError(
        "review_service_unavailable",
        parsed.action === "accept" || parsed.action === "reject"
          ? "The review operation failed; field: none. It is unknown whether the decision was recorded. Call review_research_contribution with action status and the same proposalId before any repeat."
          : "The review read failed; field: none. Call review_research_contribution again with the same read-only inspect or status request when the service is available.",
      );
    }
  };
}

/** The owner's shared answers (owner answer 200a): listed without their text, read one by one, deleted by ID. */
function sharedAnswerReview(
  vault: SharedAnswerVault | undefined,
  action: SharedAnswerReviewAction,
  id: string | undefined,
): CallToolResult {
  if (vault === undefined) {
    return reviewError("review_service_unavailable", "This AskRigor server keeps no shared answers.");
  }
  const result = (text: string, sharedAnswers: Record<string, unknown>): CallToolResult => ({
    content: [{ type: "text", text }],
    structuredContent: researchContributionReviewRuntimeOutputSchema.parse({
      ok: true, sharedAnswers, canonicalEvidenceChangedByThisCall: false,
    }),
  });
  if (action === "list_shared_answers") {
    const kept = vault.list();
    return result(kept.length === 0 ? "No shared answers are kept." : `${kept.length} shared answer(s) kept, newest ` +
      "first, without their text; " + guidancePart("read_shared_answer shows one: ", "Use read_shared_answer to show one of the answers in `sharedAnswers.kept`.") + kept.map((item) =>
        `${item.id} (shared ${item.sharedAt}, expires ${item.expiresAt}${item.build === undefined ? "" : `, build ` +
          item.build.slice(0, 12)}; ${item.characters.question} + ${item.characters.answer} characters` +
          `${item.characters.improve > 0 ? ", with what to improve" : ""})`).join("; "), { kept });
  }
  if (action === "delete_shared_answer") {
    const deleted = vault.deleteById(id!);
    return result(deleted ? "The shared answer is deleted." : "No shared answer with that ID is kept.", { deleted });
  }
  const answer = vault.read(id!);
  if (answer === undefined) return result("No shared answer with that ID is kept.", {});
  return result(`Shared answer ${answer.id}, shared ${answer.sharedAt}, expires ${answer.expiresAt}. ` +
    guidancePart("It is participant-given and unverified, for regression cases and fixes only; never publish it.") + "\n\nQuestion:\n" +
    `${answer.question}\n\nAnswer:\n${answer.answer}` +
    (answer.improve === undefined ? "" : `\n\nWhat to improve:\n${answer.improve}`), { answer });
}

/** What shares the proposal's identities and what promotion would meet, in a sentence or two (IDs only). */
function reviewAidText(proposal: ResearchContributionReviewView): string {
  const parts: string[] = [];
  if (proposal.proposalKind === "TOPIC_LINK" && proposal.status === "PENDING_REVIEW") {
    // Owner answer 138b: whether two wordings name one topic is the model's declaration and the owner's judgment.
    const link = proposal.payload as { relation: string; fromTopic: { canonicalKey: string }; toTopic: { canonicalKey: string } };
    parts.push(`It declares topic ${link.fromTopic.canonicalKey} ${link.relation === "same" ? "the same as" : link.relation === "related" ? "related to" : `${link.relation} than`} ` +
      `topic ${link.toTopic.canonicalKey}; whether that is so is your judgment. Accepting it writes ` +
      (link.relation === "same" ? "each topic's label as the other's alias" : "one topic edge") +
      " and moves, changes or deletes nothing filed under either topic.");
  }
  if (proposal.supersedesProposalId !== null && proposal.status === "PENDING_REVIEW") {
    parts.push(`It replaces this account's draft ${proposal.supersedesProposalId}; accepting it rejects that draft as superseded.`);
  }
  const pending = proposal.related.proposals.length + proposal.related.proposalsNotShown;
  const canonical = proposal.related.canonical === null
    ? 0
    : proposal.related.canonical.records.length + proposal.related.canonical.notShown;
  if (pending > 0 || canonical > 0) {
    parts.push(`Related (proposal.related): ${pending} other pending or queued proposal${pending === 1 ? "" : "s"} and ` +
      `${canonical} canonical record${canonical === 1 ? "" : "s"} share its topic, question, frontier or identifiers.`);
  }
  const preflight = proposal.preflight;
  if (preflight !== null) {
    parts.push(preflight.status === "clear"
      ? "Promotion preflight: the canonical writer's identity checks find no conflict."
      : preflight.status === "replay"
        ? "Promotion preflight: the canonical store already holds this exact payload, so promotion replays it."
        : preflight.status === "unavailable"
          ? "Promotion preflight: the canonical store could not be read just now."
          : `Promotion preflight: promotion would end FAILED with ${preflight.conflicts[0]!.code} at ` +
            `${preflight.conflicts[0]!.path}` +
            (preflight.conflicts.length > 1 ? ` (${preflight.conflicts.length} conflicts in proposal.preflight).` : "."));
  }
  return parts.length === 0 ? "" : ` ${parts.join(" ")}`;
}

// The additional grant covers the five findings actions on every card, including the owner's own cards.
// General owner administration, raw shared answers, canonical proposals, arbitrary publication and erasure stay excluded.
const DELEGATED_FINDINGS_REVIEW_ACTIONS = new Set([
  "list_findings", "inspect_finding", "accept_finding", "edit_finding", "reject_finding",
]);
function authorizeOwnerReview(
  extra: ResearchOperationExtra | undefined,
  options: ResearchContributionReviewToolOptions,
  request: Record<string, unknown>,
): CallToolResult | "primary" | "findings_only" {
  const authInfo = extra?.authInfo;
  if (
    authInfo === undefined || authInfo.expiresAt === undefined ||
    authInfo.expiresAt <= Date.now() / 1_000
  ) {
    return oauthError(
      "authorization_required",
      "Connect the owner reviewer account to inspect research proposals.",
      options.resourceMetadataUrl,
      "invalid_token",
    );
  }
  const primaryGates = ownerReviewGates(authInfo, options.allowedReviewerSubjects);
  const delegated = !primaryGates.subjectAllowed &&
    ownerReviewGates(authInfo, options.additionalFindingsReviewerSubjects).subjectAllowed;
  if (delegated && (typeof request.action !== "string" ||
      !DELEGATED_FINDINGS_REVIEW_ACTIONS.has(request.action) || request.eraseWording === true)) {
    return reviewError("owner_reviewer_required",
      "This login is authorized only to list, inspect, accept, edit or reject Atlas findings without erasing wording. " +
      "Reconnecting will not grant other owner privileges.");
  }
  const gates = { ...primaryGates, subjectAllowed: primaryGates.subjectAllowed || delegated };
  // An OAuth scope challenge cannot repair an identity mismatch. Refuse before asking for any broader consent.
  if (!gates.subjectAllowed) {
    return reviewError("owner_reviewer_required",
      "The connected account is not an allowed AskRigor owner reviewer. " +
      (gates.hasScope ? "" : "It also lacks the cases:review permission. ") +
      "Reconnecting this same account will not repair its reviewer identity. Do not retry authorization; " +
      "the maintainer must verify the exact owner login and its review configuration. Field: none. " +
      "For ordinary research use search_research_frontiers for public lookup; free contributors save through finalize_research, and paid private accounts through save_research_findings after consent, not owner review.");
  }
  if (!gates.hasScope) {
    return reviewError("insufficient_scope",
      "The connected login is on the exact owner-reviewer allowlist, but its token lacks cases:review. " +
      "This is an Auth0 API/client-grant configuration issue, not a sign-in failure. Do not reconnect or retry " +
      "authorization: the maintainer must verify the API permission and the ChatGPT client's user-delegated grant first.");
  }
  return delegated ? "findings_only" : "primary";
}

function successfulResult(
  text: string,
  content: Record<string, unknown>,
): CallToolResult {
  return {
    content: [{ type: "text", text }],
    structuredContent: researchContributionReviewOutputSchema.parse({
      ok: true,
      ...content,
      canonicalEvidenceChangedByThisCall: false,
    }),
  };
}

/**
 * Keep ordinary results as they were when they fit the actual client. Otherwise page the exact normalized proposal
 * JSON (all fields, including payload, related, preflight and promotion). Bound the client-visible view: ChatGPT takes both original parts, other clients take the text copy or data.
 * Reserve 1 KiB for outer transport/wrapper metadata; the full non-ChatGPT wire reply fits the 150 KB app limit.
 * A cursor binds the view hash and UTF-8 offset, not an array index or a mutable cache. Every status call reauthorizes
 * the owner and rereads the proposal. If the view changed, the old pages cannot be mixed with the new view.
 */
const OWNER_REVIEW_PAGE_BUDGET = MCP_RESULT_MAX_BYTES - 1_024;

function ownerReviewResultFits(result: CallToolResult, chatGpt: boolean): boolean {
  // Bound inline structured/text views and the actual shaped wire result just as proposal review does.
  if (clientResultBytes(result) > OWNER_REVIEW_PAGE_BUDGET) return false;
  const shaped = resultForClient("review_research_contribution", result, chatGpt);
  return Buffer.byteLength(JSON.stringify(shaped), "utf8") <=
    (chatGpt ? OWNER_REVIEW_PAGE_BUDGET : 150_000);
}

/** A bounded byte slice of exact JSON, ending at a Unicode scalar boundary. Shared by both review pagers. */
function fitReviewJsonFragment(json: Buffer, start: number, make: (end: number) => CallToolResult,
  chatGpt: boolean): CallToolResult {
  let lo = start + 1;
  let hi = Math.min(json.length, start + OWNER_REVIEW_PAGE_BUDGET);
  let best: CallToolResult | undefined;
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    let end = mid;
    while (end > start && continuationByte(json,end)) end--;
    if (end === start) { lo = mid + 1; continue; }
    const candidate = make(end);
    if (ownerReviewResultFits(candidate,chatGpt)) { best = candidate; lo = mid + 1; }
    else hi = mid - 1;
  }
  if (best === undefined) throw new Error("OWNER_REVIEW_PAGE_ENVELOPE_TOO_LARGE");
  return best;
}

function continuationByte(json: Buffer, offset: number): boolean {
  return offset < json.length && (json[offset]! & 0xc0) === 0x80;
}

type ClaimSourcePageCursor = z.infer<typeof claimSourcePageCursorSchema>;

function claimSourceMarkerCheck(marker: Omit<ClaimSourcePageCursor,"check">): string {
  return crc32(Buffer.from(JSON.stringify([marker.mode,marker.viewSha256,marker.offset]),"utf8"))
    .toString(16).padStart(8,"0");
}

/**
 * Short rows must stay whole, so owners can withdraw a record without reconstructing a JSON fragment.
 * Private detail is scoped to one P-number; reuse proposal-style exact JSON fragments if its full view is too large.
 * The cursor binds the selected mode, P-number and view, not just an offset into changing history.
 */
function pageOwnerClaimSources(full: CallToolResult, chatGpt: boolean, input?: ClaimSourceInput): CallToolResult {
  const fields = full.structuredContent!;
  const publicationNumber = input?.publicationNumber;
  const mode = publicationNumber === undefined ? "rows" : "details";
  const rows = mode === "rows" ? claimSourceRowsSchema.parse(fields.claimSources)
    : claimSourceHistorySchema.parse(fields.claimSourceDetails);
  const cursor = input?.page;
  const json = Buffer.from(JSON.stringify(rows),"utf8");
  const viewSha256 = createHash("sha256").update(JSON.stringify([mode,publicationNumber ?? null])).update(json).digest("hex");
  const start = cursor?.offset ?? 0;
  const total = rows.length;
  const totalUnits = mode === "rows" ? total : json.length;
  if (cursor !== undefined) {
    if (cursor.mode !== mode || cursor.check !== claimSourceMarkerCheck(cursor)) {
      return reviewError("invalid_request","Invalid claim source page marker. Copy claimSourcePage.nextCall exactly, or restart the list.");
    }
    if (cursor.viewSha256 !== viewSha256) {
      return reviewError("payload_mismatch","The claim source list changed since the previous page. Discard previous pages and restart without the page marker.");
    }
    if (start >= totalUnits || (mode === "details" && continuationByte(json,start))) {
      return reviewError("invalid_request","Invalid claim source page offset. Copy claimSourcePage.nextCall exactly, or restart the list.");
    }
  }
  const make = (endExclusive:number, fragment=false):CallToolResult => {
    const marker = {mode,viewSha256,offset:endExclusive} as const;
    const next = endExclusive < totalUnits ? {...marker,check:claimSourceMarkerCheck(marker)} : undefined;
    const nextCall = next === undefined ? undefined : {action:"list_claim_sources",later_inputs:{claimSource:{
      ...(publicationNumber===undefined?{}:{publicationNumber}),page:next,
    }}};
    const guidance = (mode === "rows"
      ? "Short rows have no private detail. For details call list_claim_sources with later_inputs.claimSource.publicationNumber. To withdraw a record with no end date, use its P-number and sentenceKey. Ended rows are history. Keep pages with the same viewSha256, with each start equal to the preceding endExclusive."
      : fragment ? "Collect claimSourcePage.json unchanged, starting at byte 0. Each start must equal the preceding endExclusive and the final endExclusive must equal totalUnits. Parse the joined JSON; do not combine different viewSha256 values."
      : "Private details for the requested P-number.") +
      (next === undefined ? " This is the last page." : " Call review_research_contribution with claimSourcePage.nextCall exactly as given.");
    const page = {mode,...(publicationNumber===undefined?{}:{publicationNumber}),total,viewSha256,start,endExclusive,totalUnits,guidance,
      ...(fragment?{json:json.subarray(start,endExclusive).toString("utf8")}:{}),
      ...(next===undefined?{}:{next,nextCall})};
    const summary = full.content[0]?.type === "text" ? full.content[0].text : "";
    return {content:[{type:"text",text:`${summary} ${guidance}`}],
      structuredContent:researchContributionReviewRuntimeOutputSchema.parse({ok:true,canonicalEvidenceChangedByThisCall:false,
        ...(mode==="rows"?{claimSources:rows.slice(start,endExclusive)}:fragment?{}:{claimSourceDetails:rows}),
        claimSourcePage:page})};
  };
  if(mode==="rows") {
    // Bounded complete rows, with a smaller page if serialized size demands it.
    let end=Math.min(total,start+25);
    do {
      const result=make(end);
      if(ownerReviewResultFits(result,chatGpt))return result;
    }while(--end>start);
    throw new Error("OWNER_REVIEW_CLAIM_SOURCE_ROW_TOO_LARGE");
  }
  if(cursor===undefined) {
    const result=make(totalUnits);
    if(ownerReviewResultFits(result,chatGpt))return result;
  }
  return fitReviewJsonFragment(json,start,end=>make(end,true),chatGpt);
}

// CRC32 detects a mistyped marker, not a password or authorization token. The owner gate and
// full SHA-256 view identity still apply.
function pageMarkerCheck(marker: Omit<ProposalPageCursor, "check">): string {
  return crc32(Buffer.from(JSON.stringify([marker.viewSha256, marker.byteStart, marker.mode]), "utf8"))
    .toString(16).padStart(8, "0");
}

/**
 * The unpaged owner inspection can exceed the client limit with maximum-length topic tags. Keep small inspections
 * unchanged. If necessary, collect the exact original result as JSON; each call reauthorizes and rereads the view.
 */
function pageOwnerAtlasInspection(full: CallToolResult, chatGpt: boolean,
  selector: Pick<AtlasReviewRequest,"card"|"finding"|"lead"|"atlasNumber">, cursor?: ProposalPageCursor): CallToolResult {
  if (cursor === undefined && ownerReviewResultFits(full,chatGpt)) return full;
  const fields = full.structuredContent!;
  const json = Buffer.from(JSON.stringify({ selector, result: full }), "utf8");
  const viewSha256 = createHash("sha256").update(json).digest("hex");
  const start = cursor?.byteStart ?? 0;
  if (cursor !== undefined && cursor.viewSha256 !== viewSha256) {
    return reviewError("payload_mismatch", "The finding inspection changed since the previous page. Discard its fragments " +
      "and restart the same inspection without reviewPage. No review decision was recorded.");
  }
  if (start >= json.length || continuationByte(json,start)) {
    return reviewError("invalid_request", "The finding inspection offset is invalid. Copy inspectionPage.nextCall unchanged, " +
      "or restart without reviewPage.");
  }
  return fitReviewJsonFragment(json,start,(end):CallToolResult=>{
    const marker = {viewSha256,byteStart:end,mode:"inspect" as const};
    const next = end < json.length ? {...marker,check:pageMarkerCheck(marker)} : undefined;
    const nextCall = next === undefined ? undefined : {action:"inspect_finding" as const,...selector,later_inputs:{reviewPage:next}};
    const guidance = "Collect inspectionPage.json unchanged, starting at byte 0. Each byteStart must equal the preceding " +
      "byteEndExclusive, the final byteEndExclusive must equal totalBytes, and all viewSha256 values must match. " +
      "Parse the joined JSON for the exact original result. If the view changes, discard the fragments and restart. " +
      (next === undefined ? "This is the final fragment. " : "Call review_research_contribution with inspectionPage.nextCall exactly as given. ") +
      "Do not decide until all fragments have been read.";
    const page = {viewSha256,byteStart:start,byteEndExclusive:end,totalBytes:json.length,
      json:json.subarray(start,end).toString("utf8"),guidance,...(next===undefined?{}:{next,nextCall})};
    return {content:[{type:"text",text:"The finding inspection is paged, not truncated. "+guidance}],
      structuredContent:researchContributionReviewRuntimeOutputSchema.parse({ok:true,outcome:fields.outcome,
        canonicalEvidenceChangedByThisCall:false,inspectionPage:page})};
  },chatGpt);
}

function pageOwnerReviewProposal(
  full: CallToolResult, chatGpt: boolean, mode: ProposalPageCursor["mode"], cursor?: ProposalPageCursor,
): CallToolResult {
  if (cursor === undefined && ownerReviewResultFits(full,chatGpt)) return full;

  const fields = full.structuredContent!;
  const proposal = proposalSchema.parse(fields.proposal);
  const json = Buffer.from(JSON.stringify(proposal), "utf8");
  const viewSha256 = createHash("sha256").update(json).digest("hex");
  const byteStart = cursor?.byteStart ?? 0;
  // The caller already has the proposal ID and must pass it to status. A changed view (including related or
  // promotion state) needs a fresh inspection rather than a page that would silently splice incompatible bytes.
  if (cursor !== undefined && cursor.viewSha256 !== viewSha256) {
    return reviewError("payload_mismatch", "The proposal review view changed since the previous page. " +
      "Discard its fragments and call status with this proposalId without later_inputs.reviewPage to start again. " +
      "This status call recorded no decision.");
  }
  if (byteStart >= json.length || continuationByte(json,byteStart)) {
    return reviewError("invalid_request", "The proposal review page offset is invalid. Copy proposalPage.next unchanged, " +
      "or call status without it to start again.");
  }
  const make = (byteEndExclusive: number): CallToolResult => {
    const marker = { viewSha256, byteStart: byteEndExclusive, mode };
    const next = byteEndExclusive < json.length ? { ...marker, check: pageMarkerCheck(marker) } : undefined;
    const nextCall = next === undefined ? undefined : { action: "status" as const, proposalId: proposal.proposalId,
      later_inputs: { reviewPage: next } };
    const guidance = "Collect proposalPage.json unchanged, with the same viewSha256. First byteStart must be 0; " +
      "each next byteStart must equal the previous byteEndExclusive, and the last byteEndExclusive must equal totalBytes. " +
      "If any number or viewSha256 disagrees, discard fragments and call status with this proposalId and no reviewPage. " +
      (nextCall === undefined ? "This is the final fragment. " :
        "Call review_research_contribution with proposalPage.nextCall exactly as given. ") +
      (mode === "decision" ? "The decision has already been recorded; do not repeat it."
        : "Do not decide until all fragments have been read.");
    const page = { proposalId: proposal.proposalId, payloadSha256: proposal.payloadSha256, viewSha256,
      byteStart, byteEndExclusive, totalBytes: json.length, json: json.subarray(byteStart, byteEndExclusive).toString("utf8"),
      guidance, ...(next === undefined ? {} : { next, nextCall }) };
    const summary = full.content[0]?.type === "text" ? full.content[0].text : "";
    return {
      content: [{ type: "text", text: summary + " This proposal is paged, not truncated. " + guidance }],
      structuredContent: researchContributionReviewRuntimeOutputSchema.parse({
        ok: fields.ok, outcome: fields.outcome, canonicalEvidenceChangedByThisCall: false, proposalPage: page,
      }),
    };
  };
  return fitReviewJsonFragment(json,byteStart,make,chatGpt);
}

function oauthError(
  code: "authorization_required",
  message: string,
  resourceMetadataUrl: URL | undefined,
  oauthCode: "invalid_token",
): CallToolResult {
  const result = reviewError(code, message);
  if (resourceMetadataUrl !== undefined) {
    result._meta = {
      "mcp/www_authenticate": [
        `Bearer resource_metadata="${resourceMetadataUrl.href}", scope="${CASE_REVIEW_SCOPE}", error="${oauthCode}", error_description="${message}"`,
      ],
    };
  }
  return result;
}

function reviewError(
  code: ReviewErrorCode,
  message: string,
): CallToolResult {
  return {
    content: [{ type: "text", text: message }],
    structuredContent: researchContributionReviewOutputSchema.parse({
      ok: false,
      error: { code, message },
      canonicalEvidenceChangedByThisCall: false,
    }),
    isError: true,
  };
}

/**
 * A findings action's result. An error is a tool error; an outcome that recorded nothing (needs_confirmation,
 * checks_not_passed, try_again_later) has ok false and is an answer the AI acts on, not an error.
 */
function atlasToolResult(result: AtlasReviewResult): CallToolResult {
  // The rating is delivered in the inspection's explicitly declared guidance, not a new tool-list field.
  let atlas;
  if (result.atlas !== undefined) {
    const { currentRating: _currentRating, ratingCorrectable: _ratingCorrectable, ...view } = result.atlas;
    atlas = view;
  }
  const structuredContent = researchContributionReviewRuntimeOutputSchema.parse({
    ok: result.ok,
    ...(result.outcome === undefined ? {} : { outcome: result.outcome }),
    ...(result.findings === undefined ? {} : { findings: result.findings }),
    ...(result.card === undefined ? {} : { card: result.card }),
    ...(atlas === undefined ? {} : { atlas }),
    ...(result.checks === undefined ? {} : { checks: result.checks }),
    ...(result.retry === undefined ? {} : { retry: result.retry }),
    ...(result.forget === undefined ? {} : { forget: result.forget }),
    ...(result.youtubeFindings === undefined ? {} : { youtubeFindings: result.youtubeFindings }),
    ...(result.heldWithoutCard === undefined ? {} : { heldWithoutCard: result.heldWithoutCard }),
    ...(result.publications === undefined ? {} : { publications: result.publications }),
    ...(result.topicPrivacyPreview === undefined ? {} : { topicPrivacyPreview: result.topicPrivacyPreview }),
    ...(result.participation === undefined ? {} : { participation: result.participation }),
    ...(result.kept === undefined ? {} : { kept: result.kept }),
    ...(result.placements === undefined ? {} : { placements: result.placements }),
    ...(result.traditions === undefined ? {} : { traditions: result.traditions }),
    ...(result.reports === undefined ? {} : { reports: result.reports }),
    ...(result.glance === undefined ? {} : { glance: result.glance }),
    ...(result.challenges === undefined ? {} : { challenges: result.challenges }),
    ...(result.dossiers === undefined ? {} : { dossiers: result.dossiers }),
    ...(result.personNotices === undefined ? {} : { personNotices: result.personNotices }),
    ...(result.claimSources === undefined ? {} : { claimSources: result.claimSources }),
    ...(result.claimSourceDetails === undefined ? {} : { claimSourceDetails: result.claimSourceDetails }),
    canonicalEvidenceChangedByThisCall: false,
    ...(result.error === undefined ? {} : { error: result.error }),
  });
  return {
    content: [{ type: "text", text: result.text }],
    structuredContent,
    ...(result.error === undefined ? {} : { isError: true }),
  };
}

/** A request's problems by field, for the AI to correct: the schema's messages, which name the field and the rule. */
function issuesText(error: z.ZodError): string {
  const issues = error.issues.slice(0, 8).map((issue) =>
    `${issue.path.length === 0 ? "request" : issue.path.join(".")}: ${issue.message}`);
  return `${issues.join("; ")}${error.issues.length > 8 ? `; and ${error.issues.length - 8} more` : ""}.`;
}
