import Anthropic from "@anthropic-ai/sdk";
import { SERVER_PRICE_CEILING, providerAllowed, type ModelChain, type PaidModel, type PaidModelList, type PaidPrices } from "./paid-model-policy.js";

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

type Usage = { input: number; output: number; cacheWrite: number; cacheRead: number; searches: number };
export const nonnegative = (value: unknown) => typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;
function cost(prices: PaidPrices, usage: Usage): number {
  return (usage.input * prices.input + usage.output * prices.output +
    usage.cacheWrite * prices.cacheWrite + usage.cacheRead * prices.cacheRead) / 1e6 + usage.searches * prices.search;
}
function modelPrice(list: PaidModelList, model: unknown, provider: PaidModel["provider"]): PaidPrices {
  return list.models.find((entry) => entry.provider === provider &&
    (entry.id === model || (typeof model === "string" && entry.names.includes(model))))?.prices ?? SERVER_PRICE_CEILING;
}
function claudeUsage(value: unknown): Usage | undefined {
  const u = asRecord(value);
  const input = nonnegative(u?.input_tokens), output = nonnegative(u?.output_tokens);
  if (input === undefined || output === undefined) return undefined;
  return { input, output, cacheWrite: nonnegative(u?.cache_creation_input_tokens) ?? 0,
    cacheRead: nonnegative(u?.cache_read_input_tokens) ?? 0,
    searches: nonnegative(asRecord(u?.server_tool_use)?.web_search_requests) ?? 0 };
}
export function claudeBill(message: Anthropic.Beta.BetaMessage, list: PaidModelList): number | undefined {
  const total = claudeUsage(message.usage);
  if (!total) return undefined;
  const iterations = asArray(message.usage?.iterations).map(asRecord).filter((item) =>
    item?.type === "message" || item?.type === "fallback_message");
  if (!iterations.length) return cost(modelPrice(list, message.model, "anthropic"), total);
  let usd = total.searches * Math.max(list.ceiling.search, ...iterations.map((iteration) =>
    modelPrice(list, iteration?.model ?? message.model, "anthropic").search));
  for (const iteration of iterations) {
    const usage = claudeUsage(iteration);
    if (!usage) return undefined;
    usd += cost(modelPrice(list, iteration?.model ?? message.model, "anthropic"), { ...usage, searches: 0 });
  }
  return usd;
}

export function openAiBill(value: unknown, list: PaidModelList): number | undefined {
  const reply = asRecord(value);
  const usage = asRecord(reply?.usage);
  const input = nonnegative(usage?.input_tokens), output = nonnegative(usage?.output_tokens);
  const cached = nonnegative(asRecord(usage?.input_tokens_details)?.cached_tokens) ?? 0;
  const searches = asArray(reply?.output).map(asRecord).filter((item) => item?.type === "web_search_call").length;
  return input === undefined || output === undefined || cached > input ? undefined :
    cost(modelPrice(list, reply?.model, "openai"), { input: input - cached, output, cacheWrite: 0, cacheRead: cached, searches });
}

/** In list mode, a 4xx or overload/unavailable refusal is definitive; other 5xx may follow billed work. */
export function transportFailure(signal: AbortSignal, error: unknown, httpStatus?: number): PaidReply {
  const status = httpStatus ?? (error instanceof Anthropic.APIError ? error.status : undefined);
  if (typeof status === "number" && ((status >= 400 && status < 500) || status === 503 || status === 529)) {
    return { status: "error", costUsd: 0 };
  }
  return { status: signal.aborted ? "timeout" : "error" };
}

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
function reservationShares(chain: ModelChain): { claude: number; openai: number } {
  // Use the reviewed file ceiling for admission estimates. An unlisted answering model
  // is settled at the server ceiling, so its actual charge can exceed this estimate.
  const p = chain.ceiling;
  const share = (model: PaidModel) => (model.maxInputTokens *
    Math.max(p.input, p.cacheWrite, p.cacheRead) + PAID_OUTPUT_LIMIT * (model.provider === "anthropic" ? PAID_SEARCH_LIMIT + 1 : 1) * p.output) / 1e6 +
    PAID_SEARCH_LIMIT * p.search;
  // Claude's fallbacks form one HTTP request; an unknown bill for that request retains their combined share.
  return { claude: chain.claudes.reduce((total, model) => total + share(model), 0),
    openai: chain.openai === undefined ? 0 : share(chain.openai) };
}
export function chainReservation(chain: ModelChain): number {
  const shares = reservationShares(chain);
  return shares.claude + shares.openai;
}

/** UTC day high-water mark; a wall-clock correction cannot replenish a running cap. */
export function advanceSpendDay(current: string, observed: string, advance: (day: string) => void): void {
  if (observed > current) advance(observed);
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
  const shares = reservationShares(chain);
  const settle = spend.reserveSpend(shares.claude + shares.openai);
  if (!settle) return { status: "error", budgetDenied: true, costUsd: 0 };
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let settledUsd = 0;
  const bounded = async (share: number, send: (waitMs: number) => Promise<PaidReply>): Promise<PaidReply> => {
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
    // Count each attempted step separately: an overrun cannot offset another step’s unknown bill.
    settledUsd += nonnegative(reply.costUsd) ?? share;
    // A reply after the deadline may be billed but is not evidence for another send.
    return now() >= deadline ? { status: "timeout", costUsd: reply.costUsd } : reply;
  };
  try {
    const replies = await dispatchPaidChain(chain, env, (models) => bounded(shares.claude, (ms) => claude(models, controller.signal, ms)),
      (model) => bounded(shares.openai, (ms) => openai(model, controller.signal, ms)));
    const final = replies.at(-1)!;
    return { ...final, costUsd: settledUsd };
  } catch {
    return { status: "error", costUsd: settledUsd };
  } finally {
    controller.abort();
    clearTimeout(timer);
    settle(settledUsd);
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
