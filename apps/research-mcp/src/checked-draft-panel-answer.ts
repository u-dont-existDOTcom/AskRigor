import { createHash } from "node:crypto";
import { z } from "zod";
import { PANEL_ANSWER_GUIDANCE } from "./final-check-messages.js";
import { verifyResearchReceipt } from "./research-receipts.js";
import type { FinalizeResearchOutput } from "./research-finalization-gate.js";
import { checkedDraftPanelAnswerModeFromEnv } from "./config.js";
import { devFeatureEnabled } from "./research-trial.js";
import { isChatGptCall } from "./tool-result.js";
import type { ResearchOperationExtra } from "./research-operation.js";
import type { SignInState } from "./oauth-resource-server.js";

/**
 * Server-side evidence about availability of the panel for this particular call.
 * No deployed transport supplies this yet: client identity, catalog/resource metadata
 * and a generic UI capability do not establish that this result's panel is available.
 * The offline harness supplies a predicate; do not derive it from caller arguments,
 * headers, _meta or an account setting. A reviewed host integration must provide it.
 */
export type CheckedDraftPanelAvailability = (extra: ResearchOperationExtra | undefined) => boolean;

export function checkedDraftPanelAnswerEnabled(options: {
  surface?: string;
  lean?: boolean;
  signIn?: SignInState;
  developmentAccount: boolean;
  available?: CheckedDraftPanelAvailability;
}, extra: ResearchOperationExtra | undefined): boolean {
  // switch: checked-draft-panel-answer
  if (!devFeatureEnabled(options.developmentAccount, () => checkedDraftPanelAnswerModeFromEnv() === "dev") ||
      options.signIn?.state !== "accepted" || options.surface !== "/mcp" || options.lean === true ||
      extra?.surface === "action" || !isChatGptCall(extra) || options.available === undefined) return false;
  try {
    return options.available(extra) === true;
  } catch {
    return false;
  }
}


// Runtime only; the published tool catalog is unchanged. No second copy of the answer.
export const checkedDraftPanelPayloadSchema = z.object({
  state: z.literal("checked"),
  fingerprint: z.string().regex(/^[0-9a-f]{64}$/u),
  checked_at: z.iso.datetime(),
  guidance: z.string(),
  disclosures: z.array(z.string()),
}).strict();
export type CheckedDraftPanelPayload = z.output<typeof checkedDraftPanelPayloadSchema>;

/** The checked_answer itself must be exactly the bytes covered by the existing receipt. */
export function checkedDraftPanelPayload(result: FinalizeResearchOutput, secret: string | undefined): CheckedDraftPanelPayload | undefined {
  if (secret === undefined || (result.status !== "ready" && result.status !== "ready_with_limits") ||
      result.full_research_next !== undefined || !result.checked_answer?.trim() || result.finalization_receipt === undefined) return;
  const receipt = verifyResearchReceipt(result.finalization_receipt, { secret });
  const hash = createHash("sha256").update(result.checked_answer, "utf8").digest("hex");
  if (!receipt.ok || receipt.kind !== "finalization" || receipt.claims.answer !== hash) return;
  return {
    state: "checked", fingerprint: hash, checked_at: receipt.issued_at, guidance: PANEL_ANSWER_GUIDANCE,
    disclosures: [...new Set([
      ...result.caveats, result.reading_summary?.sentence, result.plain_answer_note,
      result.saved_line, result.check_line, result.share_offer?.line,
    ].filter((line): line is string => typeof line === "string" && line.trim() !== ""))],
  };
}
