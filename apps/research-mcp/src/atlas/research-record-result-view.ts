import { continuationMarker, storedResearchArguments, storedResearchResult, FULL_CALL_LOG_TRUNCATED, readYoutubeFullCallPayload, safeOrdinaryFullCallFragment, omittedYoutubeResult, isYoutubeResearchTool, type ResearchRecordStep } from "@askrigor/evidence-repository";

export const YOUTUBE_RECORD_RESULT_LINE = "What YouTube returned for this step is not kept.";

export const CONTINUATION_TOKEN_LINE = "A continuation token was sent; it is not kept.";

export function readableResearchArguments(tool: string, args: unknown): unknown {
  const stored = storedResearchArguments(tool, args);
  return continuationMarker(tool, stored) ? { ...stored as object, continuation_token: CONTINUATION_TOKEN_LINE } : stored;
}

export interface ReadableResearchStep extends ResearchRecordStep {
  resultOmitted?: "youtube";
  errorCode?: string;
}

/** Keep the reason machine-readable in the download even when the displayed wording changes. */
export function readableResearchStep(step: ReadableResearchStep): ReadableResearchStep {
  const cut = step.cut && typeof step.result === "string" && step.result.endsWith(FULL_CALL_LOG_TRUNCATED) && !safeOrdinaryFullCallFragment(step.tool, step.result)
    ? readYoutubeFullCallPayload(step.tool, step.result) : undefined;
  if (!isYoutubeResearchTool(step.tool)) {
    const args = storedResearchArguments(step.tool, cut ? cut.arguments : step.arguments);
    const result = storedResearchResult(step.tool, cut ? cut.result ?? { omitted: "incomplete_full_call_payload" } : step.result, undefined, undefined, cut ? cut.arguments : step.arguments);
    return args === step.arguments && result === step.result ? step : { ...step, arguments: args, result };
  }
  // Older rows and verified downloads may still carry the original tool response.
  const errorCode = omittedYoutubeResult(step.result, step.errorCode).error_code;
  const args = storedResearchArguments(step.tool, cut ? cut.arguments : step.arguments);
  if (step.resultOmitted === "youtube" && step.result === YOUTUBE_RECORD_RESULT_LINE &&
      args === step.arguments && step.errorCode === errorCode) return step;
  const { errorCode: _previous, ...fields } = step;
  return { ...fields, arguments: args, result: YOUTUBE_RECORD_RESULT_LINE, resultOmitted: "youtube",
    ...(errorCode === undefined ? {} : { errorCode }) };
}
