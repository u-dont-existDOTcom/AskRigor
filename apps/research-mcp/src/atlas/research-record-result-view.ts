import { omittedYoutubeResult, isYoutubeResearchTool, type ResearchRecordStep } from "@askrigor/evidence-repository";

export const YOUTUBE_RECORD_RESULT_LINE = "What YouTube returned for this step is not kept.";

export interface ReadableResearchStep extends ResearchRecordStep {
  resultOmitted?: "youtube";
  errorCode?: string;
}

/** Keep the reason machine-readable in the download even when the displayed wording changes. */
export function readableResearchStep(step: ReadableResearchStep): ReadableResearchStep {
  if (!isYoutubeResearchTool(step.tool)) return step;
  // Older rows and verified downloads may still carry the original tool response.
  const errorCode = omittedYoutubeResult(step.result, step.errorCode).error_code;
  const { errorCode: _previous, ...fields } = step;
  return { ...fields, result: YOUTUBE_RECORD_RESULT_LINE, resultOmitted: "youtube",
    ...(errorCode === undefined ? {} : { errorCode }) };
}
