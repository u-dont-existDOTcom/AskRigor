import type Anthropic from "@anthropic-ai/sdk";
import { FALLBACK_BETA } from "./research-planner.js";

interface ReviewRequest {
  model: string;
  effort: string;
  prompt: string;
  schema: Record<string, unknown>;
  bundle: object;
  searches: number;
}

/** The same structured-output request for ordinary reviews and each stage of a long review. */
export function reviewRequest(request: ReviewRequest): Anthropic.Beta.MessageCreateParamsNonStreaming {
  return {
    model: request.model,
    max_tokens: 8_000,
    betas: [FALLBACK_BETA],
    fallbacks: "default",
    output_config: {
      effort: request.effort as "low" | "medium" | "high",
      format: { type: "json_schema", schema: request.schema },
    },
    ...(request.searches ? { tools: [{ type: "web_search_20260209" as const, name: "web_search" as const,
      max_uses: request.searches }] } : {}),
    system: [{ type: "text", text: request.prompt, cache_control: { type: "ephemeral" } }],
    messages: [{ role: "user", content: JSON.stringify(request.bundle) }],
  };
}
