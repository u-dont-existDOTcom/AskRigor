import { createHash } from "node:crypto";
import { z } from "zod";
import { PANEL_ANSWER_GUIDANCE } from "./final-check-messages.js";
import { researchTargetDigest, verifyResearchReceipt } from "./research-receipts.js";
import { readCheckRound, roundBinding } from "./check-rounds.js";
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
export const uncheckedDraftPanelPayloadSchema = z.object({
  state: z.literal("unchecked"),
  fingerprint: z.string().regex(/^[0-9a-f]{64}$/u).optional(),
  checked_at: z.iso.datetime(),
  earlier_panel: z.boolean(),
  guidance: z.string(),
}).strict();
export const panelAnswerRuntimeSchema = z.discriminatedUnion("state", [
  checkedDraftPanelPayloadSchema, uncheckedDraftPanelPayloadSchema,
]);

export const EARLIER_PANEL_WARNING = "The earlier panel for this research no longer stands as the current checked answer.";
export const POSSIBLE_EARLIER_PANEL_WARNING = "If there is an earlier checked panel for this research, it no longer stands as the current checked answer.";

export function previousCheckedDraftPanel(input: {
  research_target?: unknown; round_token?: unknown; receipts?: unknown;
}, secret: string | undefined): boolean {
  if (secret === undefined || typeof input.research_target !== "string") return false;
  const target = input.research_target;
  if (typeof input.round_token === "string" && readCheckRound(input.round_token,
    { secret, bind: roundBinding(target), now: new Date() }).previous?.panel_answer === true) return true;
  // A later turn may carry the signed finalization receipt rather than the same-turn token.
  return Array.isArray(input.receipts) && input.receipts.some((token: unknown) => {
    if (typeof token !== "string" || !token.startsWith("rr1~finalization~")) return false;
    const receipt = verifyResearchReceipt(token, { secret });
    return receipt.ok && receipt.kind === "finalization" && receipt.claims.pa === "panel" &&
      receipt.claims.target === researchTargetDigest(target);
  });
}

export function uncheckedDraftPanelPayload(draft: unknown, earlier: boolean): z.output<typeof uncheckedDraftPanelPayloadSchema> {
  const canonical = typeof draft === "string" ? draft.trim() : "";
  return {
    state: "unchecked", checked_at: new Date().toISOString(), earlier_panel: earlier,
    ...(canonical === "" ? {} : { fingerprint: createHash("sha256").update(canonical, "utf8").digest("hex") }),
    guidance: "This later check did not pass or finish. " +
      (earlier ? EARLIER_PANEL_WARNING : POSSIBLE_EARLIER_PANEL_WARNING) +
      " Say this in chat. Do not point to an earlier panel as the answer; follow the ordinary unfinished/unchecked guidance.",
  };
}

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
