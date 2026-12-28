import { z } from "zod";

import { RESEARCH_RECEIPT_MAX_CHARACTERS } from "../research-receipts.js";
import { findingsCardSchema, laterFindingsCardSchema } from "./card.js";

/**
 * The save a paid-private user accepts for one answer (owner decision Q11,
 * 2026-09-30: paid-private findings are saved when the user accepts saving
 * them for that answer; free contributor findings are saved by
 * finalize_research itself).
 */
export const saveResearchFindingsInputSchema = z.object({
  findings_card: findingsCardSchema.describe("The card exactly as the last finalize_research call checked it."),
  finalization_receipt: z.string().trim().min(1).max(RESEARCH_RECEIPT_MAX_CHARACTERS)
    .describe("The finalization_receipt that call returned."),
  user_consent: z.literal("yes_to_this_save").describe("Only after the user said yes to saving these findings."),
  reported_model: z.string().trim().min(1).max(80).optional()
    .describe("Your model's name as your app reports it; stored as reported, not verified.")
}).strict();

/**
 * What the findings library saves from: finalize_research for a free
 * contributor account, or save_research_findings after a paid-private user's
 * yes, with the caller's account key from its OAuth token.
 */
export const findingsSaveInputSchema = z.object({
  // The card as checked, with each finding's YouTube-comments declaration when it gave one (owner answer 219b).
  findings_card: laterFindingsCardSchema,
  finalization_receipt: z.string().trim().min(1).max(RESEARCH_RECEIPT_MAX_CHARACTERS),
  /** The pseudonymous research-use account key; only a keyed hash of it with the research target is stored. */
  contributor: z.string().regex(/^[a-f0-9]{64}$/u),
  reported_model: z.string().trim().min(1).max(80).optional()
}).strict();

export type FindingsSaveInput = z.output<typeof findingsSaveInputSchema>;

/**
 * What a stored card leaves out of the checked card: YouTube video IDs and links, and findings drawn from YouTube
 * comments (owner answer 170); the findings' declarations of whether they draw on YouTube comments, which decided only
 * whether they were held (owner answer 219b); and, owner answer 252a, the backing lines' quotes not kept (not found word
 * for word in a text AskRigor fetched itself, or failing the privacy screen) and the forum threads' links as the card
 * gave them: a forum signal keeps the communities, how many threads were read and, since notice version 5 (owner
 * answer 253a), each link as the Atlas publishes it. Owner answer 307b: the named videos' links as the card gave them,
 * when a finding's stored links differ from them: each is stored as its watch page, and only when the final check
 * signed it (Codex's review of 15 November: a card stored that way without this read as tampered with).
 */
export const STORED_WITHOUT = [
  "youtube_video_ids_and_links", "youtube_comment_findings", "youtube_comment_declarations", "backing_quotes_not_kept",
  "forum_thread_links", "named_video_links_as_given",
] as const;
export type StoredWithout = typeof STORED_WITHOUT[number];

export const FINDINGS_SAVE_STATUSES = [
  "saved",
  "existing_card",
  "privacy_rejected",
  "rate_limited",
  "card_not_checked",
  // Owner answer 156a (2026-10-22): the checked card declares its findings personal only, so nothing is saved.
  "personal_only",
  // Owner answers 170 and 173: every finding rests on YouTube comments, so no card is saved; the findings are held for
  // the owner's review.
  "youtube_findings_only",
  // The free Claude test of 5 Nov 2026: the finalize_research call that checked the card was marked findings_save
  // "off", as a test run is, and its receipt signs that, so its card is never saved (the review of 5 Nov 2026).
  "call_saving_off",
  // The receipt authorizes only the save paired with the research dossier.
  "paired_receipt",
  "queue_unavailable"
] as const;

export const FINDINGS_SAVE_REASONS = [
  "invalid_request",
  "receipts_unavailable",
  "receipt_invalid",
  "receipt_expired",
  "card_not_in_receipt",
  "card_changed",
  // A card checked before the final check asked whom its findings would help (owner answer 156a).
  "public_value_missing",
  "unsafe_card",
  "hourly_limit",
  "daily_limit",
  "library_closed",
  "research_account_required",
  "queue_not_configured",
  "queue_auth_unavailable",
  "queue_service_unavailable"
] as const;

/** A receipt: no issue number, link, card text or fingerprint. */
export const findingsSaveResultSchema = z.object({
  status: z.enum(FINDINGS_SAVE_STATUSES),
  retryable: z.boolean(),
  card_id: z.string().regex(/^ARF-[0-9]{4,}$/u).optional(),
  occurrence_count: z.number().int().positive().optional(),
  /** Earlier open cards of the same research thread that this card replaced. */
  replaced_count: z.number().int().positive().optional(),
  retry_after_seconds: z.number().int().positive().optional(),
  reason_code: z.enum(FINDINGS_SAVE_REASONS).optional()
}).strict();

export type FindingsSaveResult = z.output<typeof findingsSaveResultSchema>;
export type FindingsSaveReason = typeof FINDINGS_SAVE_REASONS[number];
