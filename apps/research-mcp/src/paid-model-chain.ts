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

/** The stop reason alone does not establish that fallback actually ran. */
export function completeClaudeRefusal(reply: PaidReply, models: readonly PaidModel[]): boolean {
  const message = reply.message;
  if (reply.status !== "refusal" || message?.stop_reason !== "refusal") return false;
  const recommendation = message.stop_details?.recommended_model;
  if (recommendation !== undefined && recommendation !== null && recommendation !== "") return false;
  const attempted = asArray(message.usage?.iterations).map(asRecord).filter((entry) =>
    entry?.type === "message" || entry?.type === "fallback_message");
  let next = 0;
  for (const entry of attempted) {
    const model = models[next];
    if (model && (entry?.model === model.id ||
      (typeof entry?.model === "string" && model.names.includes(entry.model)))) next++;
  }
  return models.length > 0 && next === models.length;
}

/** Anthropic handles its own approved fallback list; a separate recipient only follows complete refusal. */
export async function dispatchPaidChain(chain: ModelChain, env: NodeJS.ProcessEnv,
  sendClaude: (models: readonly PaidModel[]) => Promise<PaidReply>,
  sendOpenAi: (model: PaidModel) => Promise<PaidReply>): Promise<PaidReply[]> {
  const first = await sendClaude(chain.claudes);
  if (!completeClaudeRefusal(first, chain.claudes) || chain.openai === undefined || !providerAllowed("openai", env)) return [first];
  return [first, await sendOpenAi(chain.openai)];
}

/** Two search uses per provider attempt, including each permitted Claude fallback.
 * Output includes reasoning. The reviewed input estimate includes retrieved pages and cache tokens.
 * Charge the dearest input category for every possible input token; never assume a cache hit.
 */
export const PAID_SEARCH_LIMIT = 2;
export const PAID_OUTPUT_LIMIT = 8_000;
export function chainReservation(chain: ModelChain): number {
  const models = [...chain.claudes, ...(chain.openai === undefined ? [] : [chain.openai])];
  // Use the ceiling for unrecognized response model IDs too. The validated file cannot raise the server ceiling.
  const p = chain.ceiling;
  return models.reduce((total, model) => total + (model.maxInputTokens *
    Math.max(p.input, p.cacheWrite, p.cacheRead) + PAID_OUTPUT_LIMIT * (model.provider === "anthropic" ? PAID_SEARCH_LIMIT + 1 : 1) * p.output) / 1e6 +
    PAID_SEARCH_LIMIT * p.search, 0);
}

export interface ChainSpend {
  reserveSpend(amountUsd: number): ((costUsd: number) => void) | undefined;
}
export interface PaidChainResult extends PaidReply {
  costUsd: number;
  status: PaidReplyStatus;
  budgetDenied?: boolean;
}

/** One deadline and one persisted hold for all potential steps of a chain. Late results cannot launch another step. */
export async function runReservedChain(chain: ModelChain, env: NodeJS.ProcessEnv, deadline: number,
  now: () => number, spend: ChainSpend,
  claude: (models: readonly PaidModel[], signal: AbortSignal, waitMs: number) => Promise<PaidReply>,
  openai: (model: PaidModel, signal: AbortSignal, waitMs: number) => Promise<PaidReply>): Promise<PaidChainResult> {
  if (deadline <= now()) return { status: "timeout", costUsd: 0 };
  const held = chainReservation(chain);
  const settle = spend.reserveSpend(held);
  if (!settle) return { status: "error", budgetDenied: true, costUsd: 0 };
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let charged = 0;
  let uncertain = false;
  const bounded = async (send: (waitMs: number) => Promise<PaidReply>): Promise<PaidReply> => {
    const remaining = deadline - now();
    if (controller.signal.aborted || remaining <= 0) return { status: "timeout", costUsd: 0 };
    let reply: PaidReply;
    try {
      reply = await Promise.race([Promise.resolve().then(() => send(remaining)),
        new Promise<PaidReply>((resolve) => { timer = setTimeout(() => {
          controller.abort(); resolve({ status: "timeout" });
        }, remaining); })]);
    } catch { reply = { status: "error" }; }
    finally { clearTimeout(timer); }
    if (reply.costUsd === undefined || !Number.isFinite(reply.costUsd) || reply.costUsd < 0) uncertain = true;
    else charged += reply.costUsd;
    // A reply after the deadline may be billed but is not evidence for another send.
    return now() >= deadline ? { status: "timeout", costUsd: reply.costUsd } : reply;
  };
  try {
    const replies = await dispatchPaidChain(chain, env, (models) => bounded((ms) => claude(models, controller.signal, ms)),
      (model) => bounded((ms) => openai(model, controller.signal, ms)));
    const final = replies.at(-1)!;
    return { ...final, costUsd: uncertain ? Math.max(held, charged) : charged };
  } catch {
    uncertain = true;
    return { status: "error", costUsd: Math.max(held, charged) };
  } finally {
    controller.abort();
    clearTimeout(timer);
    settle(uncertain ? Math.max(held, charged) : charged);
  }
}

/** Adapter to the existing planner/reviewer state, not an additional ledger.
 * The state's synchronous atomic replacement must succeed before any send.
 * A restart has no settlement closure and therefore retains the outstanding hold.
 */
export function reserveExistingSpend(state: {
  turnDay: () => void; day: () => string; spent: () => number; setSpent: (amount: number) => void;
  persist: () => boolean; cap: number; requirePersistence?: boolean;
}, amount: number): ((costUsd: number) => void) | undefined {
  state.turnDay();
  const before = state.spent();
  if (!Number.isFinite(amount) || amount < 0 || before + amount > state.cap) return undefined;
  const day = state.day();
  state.setSpent(before + amount);
  if (!state.persist() && state.requirePersistence !== false) { state.setSpent(before); return undefined; }
  let settled = false;
  return (costUsd) => {
    if (settled) return;
    settled = true;
    state.turnDay();
    if (state.day() !== day) return;
    const held = state.spent();
    state.setSpent(Math.max(0, held + costUsd - amount));
    // A failed release must not make the next reservation underestimate what is on disk.
    if (!state.persist() && state.requirePersistence !== false) state.setSpent(Math.max(held, state.spent()));
  };
}
