import { replyCost, replyTextOf } from "./research-planner.js";
import {
  answerReviewOf, RESEARCH_REVIEWER_LIMITS, RESEARCH_REVIEWER_OUTPUT_SCHEMA, RESEARCH_REVIEWER_RUBRIC,
  type AnswerReview, type ResearchReviewerClient, type ResearchReviewerSource,
} from "./research-reviewer.js";
import { reviewRequest } from "./review-request.js";
import type { ReviewPart } from "./review-sections.js";

export const PART_ADDENDUM = "Review only this part. Its position and the outline show what the other parts cover. " +
  "For a gap of kind missing, name exactly what is missing so it can be looked for elsewhere.";

interface StageRequest {
  prompt: string;
  schema: Record<string, unknown>;
  bundle: object;
  searches: number;
  effort?: "low";
}
type StageReply = { json: unknown; searches: number } | undefined;
export type SectionCall = (request: StageRequest) => Promise<StageReply>;

/** A timeout or cancellation must finish a stage even when its client never answers. */
export function sectionCaller(settings: {
  client: ResearchReviewerClient; model: string; effort: string; timeoutMs: number; signal: AbortSignal;
  recordReply: (costUsd: number) => void;
}): SectionCall {
  return async (request) => {
    if (settings.signal.aborted) return undefined;
    const controller = new AbortController();
    const stop = () => controller.abort();
    const timeoutMs = Math.min(60_000, settings.timeoutMs);
    const timer = setTimeout(stop, timeoutMs);
    settings.signal.addEventListener("abort", stop, { once: true });
    try {
      const stopped = new Promise<undefined>(resolve =>
        controller.signal.addEventListener("abort", () => resolve(undefined), { once: true }));
      const body = reviewRequest({ ...request, model: settings.model, effort: request.effort ?? settings.effort });
      const message = await Promise.race([settings.client.beta.messages.create(body, {
        signal: controller.signal, timeout: timeoutMs, maxRetries: 0,
      }), stopped]);
      if (!message) return undefined;
      const { costUsd, searches } = replyCost(message);
      settings.recordReply(costUsd);
      const text = replyTextOf(message);
      if (message.stop_reason !== "end_turn" || text === undefined) return undefined;
      return { json: JSON.parse(text), searches };
    } catch {
      return undefined;
    } finally {
      clearTimeout(timer);
      settings.signal.removeEventListener("abort", stop);
    }
  };
}

function outlineOf(parts: ReviewPart[]) {
  return parts.map(({ heading, text, bodyStart }, i) =>
    ({ part: i + 1, heading, opening: text.slice(bodyStart, bodyStart + 200) }));
}

/** Up to three workers. Store results at their input indices, regardless of completion order. */
async function mapParts<T>(parts: ReviewPart[], apply: (part: ReviewPart, i: number) => Promise<T>): Promise<T[]> {
  const results: T[] = [];
  let next = 0;
  async function work() {
    while (next < parts.length) {
      const i = next++;
      results[i] = await apply(parts[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(3, parts.length) }, work));
  return results;
}

export async function reviewParts(source: ResearchReviewerSource, today: string, parts: ReviewPart[],
  call: SectionCall, key: string): Promise<Array<AnswerReview | undefined>> {
  const outline = outlineOf(parts);
  return mapParts(parts, async (part, i) => {
    const response = await call({
      prompt: RESEARCH_REVIEWER_RUBRIC + "\n\n" + PART_ADDENDUM,
      schema: RESEARCH_REVIEWER_OUTPUT_SCHEMA,
      searches: RESEARCH_REVIEWER_LIMITS.searches,
      bundle: { today, asked: source.asked ?? null, research_target: source.researchTarget, answer: part.text,
        part: i + 1, total_parts: parts.length, outline },
    });
    return response && answerReviewOf(response.json, response.searches, key);
  });
}
