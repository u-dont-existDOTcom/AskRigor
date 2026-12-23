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
