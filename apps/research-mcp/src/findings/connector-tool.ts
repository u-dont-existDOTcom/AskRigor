import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";

import {
  findingsSaveResultSchema,
  type FindingsSaveReason,
  type FindingsSaveResult
} from "./contracts.js";

export const SAVE_RESEARCH_FINDINGS_DESCRIPTION =
  "In paid private mode, save the findings card of the final checked answer to AskRigor's private findings " +
  "library, for the owner's review, when the user said yes to saving it: after the answer offered the save, or " +
  "when the user asked for it. Send the card " +
  "exactly as the last finalize_research call checked it, with its finalization_receipt; never include claims the " +
  "user corrected, and no personal details. A card whose public_value declares its findings personal_only is not " +
  "saved. (Free contributor findings are saved by finalize_research.) Returns a receipt, never the stored card.";

const UNAVAILABLE: FindingsSaveResult = {
  status: "queue_unavailable",
  retryable: false,
  reason_code: "queue_service_unavailable",
};

// The next action depends on what was refused. These are recovery instructions, not authorization.
const SAVE_RECOVERY_CAUTION =
  " Do not repeat a save if it already succeeded or is unconfirmed. Keep any findings_save off choice. " +
  "If a final check has stopped this turn, report its blocker and do not retry this turn. Follow full_research_next when present. " +
  "For not_ready, finish next_steps; repeat missing or expired retrievals only as authorized, then " +
  "resubmit finalize_research with the earlier valid receipts and any new ones. " +
  "Use round_token only within the same turn. Save only after a pass, with permission for this card and saving enabled.";

const RECOVER_INVALID_RECEIPT =
  "Recover the valid finalization_receipt for the exact checked card from this run and use it for save_research_findings. " +
  "If none exists, resume the matching unfinished check on this account. Do not repeat an unchanged pass in the same turn just to obtain another receipt. " +
  "On a later authorized save request, recheck the matching draft and card if necessary.";

const RECOVER_RECEIPT: Record<"receipt_invalid" | "receipt_expired" | "card_not_in_receipt" | "card_changed", string> = {
  receipt_invalid: RECOVER_INVALID_RECEIPT,
  receipt_expired: "This receipt is more than 24 hours old: check the same draft and card again with finalize_research now, " +
    "then save with the new receipt.",
  card_not_in_receipt: "Call finalize_research on the same draft once with the findings_card included, using its matching receipts. " +
    "Adding the card is a new input, not a repeat of the same check. Use the returned receipt only if it checks that card.",
  card_changed: "Restore the exact checked card and its matching valid finalization_receipt in save_research_findings. " +
    "If the changed card is intended, check it first with finalize_research and obtain permission for that card."
};

// Also used by the input envelope when no usable signed receipt reached the save handler.
export const FINDINGS_RECEIPT_RECOVERY = RECOVER_INVALID_RECEIPT + SAVE_RECOVERY_CAUTION;

// Why a card was not saved as checked, for the user.
const NOT_CHECKED: Partial<Record<FindingsSaveReason, string>> = {
  receipts_unavailable: "this AskRigor server cannot verify research receipts",
  receipt_invalid: "the finalization receipt is not valid",
  receipt_expired: "the finalization receipt has expired, so run finalize_research again",
  card_not_in_receipt: "that finalize_research call did not check a findings card",
  card_changed: "the card is not the one finalize_research checked",
  public_value_missing: "the card does not say whom its findings would help, so check it again with finalize_research, " +
    "with public_value in the card",
  invalid_request: "the request is not a findings card with its receipt",
};

const NOT_CHECKED_RECOVERY: Partial<Record<FindingsSaveReason, string>> = {
  receipts_unavailable: "field: none; this server cannot verify receipts. Keep the answer without saving; do not retry until verification is available.",
  receipt_invalid: "finalization_receipt is invalid. Use the valid receipt from the check of this exact card, or call finalize_research again with the card; save only the newly checked card and its receipt.",
  card_not_in_receipt: "findings_card was not checked by that receipt. Call finalize_research with findings_card and save only the checked card with its finalization_receipt.",
  invalid_request: "findings_card or finalization_receipt is invalid. Use the exact card and receipt from finalize_research and the person's consent; if that call still refuses, stop rather than repeating it.",
};

/** What the model and the user see after a save. */
export function findingsSaveToolResult(raw: FindingsSaveResult): CallToolResult {
  const parsed = findingsSaveResultSchema.safeParse(raw);
  const result = parsed.success ? parsed.data : UNAVAILABLE;
  switch (result.status) {
    case "saved":
      return receipt(`Saved for review as ${result.card_id}.`, result, false);
    case "existing_card":
      return receipt(
        `Saved for review as ${result.card_id}, which already holds these findings; they have now been saved ` +
          `${result.occurrence_count} time(s).`,
        result,
        false,
      );
    case "privacy_rejected":
      return receipt(
        "The privacy check stopped the whole save. Remove personal details from your own words. For a record " +
          "quotation that cannot be kept, choose a safe exact excerpt without the link or private details. " +
          "Check the whole card again with finalize_research and ask the user before saving.",
        result,
        true,
      );
    case "rate_limited":
      return receipt(
        `Not saved: the findings library's limit is reached; try again in about ${result.retry_after_seconds} seconds.`,
        result,
        true,
      );
    case "card_not_checked": {
      const reason = result.reason_code ?? "invalid_request";
      if (reason === "receipt_invalid" || reason === "receipt_expired" ||
          reason === "card_not_in_receipt" || reason === "card_changed") {
        const accepted = NOT_CHECKED_RECOVERY[reason] ?? NOT_CHECKED[reason] ?? NOT_CHECKED.invalid_request;
        return receipt("Not saved: " + accepted + " " + RECOVER_RECEIPT[reason] + SAVE_RECOVERY_CAUTION, result, true);
      }
      if (reason === "public_value_missing") return receipt(
        "Not saved: " + NOT_CHECKED.public_value_missing + ". Give the card public_value, check the draft and card once with finalize_research, then save only after a pass and permission." + SAVE_RECOVERY_CAUTION,
        result, true);
      const recovery = NOT_CHECKED_RECOVERY[reason];
      if (recovery !== undefined) return receipt("Not saved: " + recovery, result, true);
      return receipt(
        `Not saved: ${NOT_CHECKED[result.reason_code ?? "invalid_request"] ?? NOT_CHECKED.invalid_request}. Save the ` +
          "card exactly as the last finalize_research call checked it, with the finalization_receipt it returned.",
        result,
        true,
      );
    }
    // Owner answers 170 and 173: a card whose findings all rest on YouTube comments is not saved as a card; its
    // findings are held for the owner's review.
    case "youtube_findings_only":
      return receipt(
        "Not saved as a card: its findings all rest on YouTube comments, which AskRigor keeps only for its owner's " +
          "review.",
        result,
        true,
      );
    // The free Claude test of 5 Nov 2026: a test run's check is marked findings_save "off", and its card stays unsaved.
    case "call_saving_off":
      return receipt(
        "Not saved: the finalize_research call that checked this card was marked findings_save \"off\", as a test run " +
          "is, so its card is never saved.",
        result,
        true,
      );
    // Owner answer 156a (2026-10-22): personal-only findings are never saved for the Atlas, even when the user asks.
    case "personal_only":
      return receipt(
        "Not saved: the card declares its findings personal only, and AskRigor's findings library keeps only findings " +
          "that would help other people.",
        result,
        true,
      );
    default:
      return receipt(
        result.reason_code === "library_closed"
          ? "Not saved: AskRigor's findings library is not open yet. field: none; keep the answer; do not retry until it opens."
          : result.reason_code === "research_account_required"
            ? "Not saved: findings are saved only from a connected AskRigor research account. field: none; connect AskRigor and call manage_research_access with action inspect; follow its account instructions before saving."
            : result.retryable
              ? "Not saved: field: none; the findings library is temporarily unavailable. Retry later with the same checked findings_card and finalization_receipt; if expired, check again."
              : "Not saved: field: none; the findings library is unavailable here. Keep the answer; do not retry until its service is available.",
        result,
        true,
      );
  }
}

function receipt(text: string, result: FindingsSaveResult, isError: boolean): CallToolResult {
  return {
    content: [{ type: "text", text }],
    structuredContent: { ...result, ...(result.status === "card_not_checked" ? { recovery_guidance: text } : {}) },
    ...(isError ? { isError: true } : {}),
  };
}
