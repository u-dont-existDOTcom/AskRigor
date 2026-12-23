import type Anthropic from "@anthropic-ai/sdk";
import { providerAllowed, type ModelChain, type PaidModel } from "./paid-model-policy.js";

export type PaidReplyStatus = "answered" | "refusal" | "unreadable" | "error" | "timeout";
export interface PaidReply {
  status: PaidReplyStatus;
  message?: Anthropic.Beta.BetaMessage;
  // A missing bill means the request might have run; the reservation must not be released.
  costUsd?: number;
}

export function claudeReplyStatus(reply: Anthropic.Beta.BetaMessage): PaidReplyStatus {
  if (reply.stop_reason === "refusal") return "refusal";
  if (reply.stop_reason !== "end_turn" ||
    !reply.content.some((block) => block.type === "text" && block.text.trim().length > 0)) return "unreadable";
  return "answered";
}

type RecordValue = Record<string, unknown>;
export function asRecord(value: unknown): RecordValue | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as RecordValue : undefined;
}
export function asArray(value: unknown): unknown[] { return Array.isArray(value) ? value : []; }

/** Only a structured refusal field on a complete response qualifies, never language or keywords. */
export function openAiReplyStatus(value: unknown): PaidReplyStatus {
  const reply = asRecord(value);
  if (reply?.status !== "completed") return "unreadable";
  const blocks = asArray(reply.output).flatMap((item) => {
    const message = asRecord(item);
    return message?.type === "message" ? asArray(message.content).map(asRecord) : [];
  });
  if (blocks.some((block) => block?.type === "refusal" && typeof block.refusal === "string")) return "refusal";
  return blocks.some((block) => block?.type === "output_text" && typeof block.text === "string" &&
    block.text.trim().length > 0) ? "answered" : "unreadable";
}

/** Anthropic handles its own approved fallback list; a separate recipient only follows explicit refusal. */
export async function dispatchPaidChain(chain: ModelChain, env: NodeJS.ProcessEnv,
  sendClaude: (models: readonly PaidModel[]) => Promise<PaidReply>,
  sendOpenAi: (model: PaidModel) => Promise<PaidReply>): Promise<PaidReply[]> {
  const first = await sendClaude(chain.claudes);
  if (first.status !== "refusal" || chain.openai === undefined || !providerAllowed("openai", env)) return [first];
  return [first, await sendOpenAi(chain.openai)];
}
