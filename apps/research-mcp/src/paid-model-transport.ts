import type Anthropic from "@anthropic-ai/sdk";
import { OPENAI_RESPONSES_URL, providerErrorClass, readProviderAuth } from "./paid-model-auth.js";
import { asArray, asRecord, claudeReplyStatus, openAiReplyStatus, runReservedChain, PAID_OUTPUT_LIMIT,
  PAID_SEARCH_LIMIT, type ChainSpend, type PaidChainResult, type PaidReply } from "./paid-model-chain.js";
import { modelListEnabled, providerAllowed, selectModelChain, type CallerModel, type PaidModel, type PaidModelList, type PaidPrices } from "./paid-model-policy.js";

type Body = Anthropic.Beta.MessageCreateParamsNonStreaming;
type Message = Anthropic.Beta.BetaMessage;
type SendClaude = (body: Body, options: { signal: AbortSignal; timeout: number; maxRetries: number }) => PromiseLike<Message>;
type Usage = { input: number; output: number; cacheWrite: number; cacheRead: number; searches: number };
const nonnegative = (value: unknown) => typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;
function cost(prices: PaidPrices, usage: Usage): number {
  return (usage.input * prices.input + usage.output * prices.output +
    usage.cacheWrite * prices.cacheWrite + usage.cacheRead * prices.cacheRead) / 1e6 + usage.searches * prices.search;
}
function modelPrice(list: PaidModelList, model: unknown, provider: PaidModel["provider"]): PaidPrices {
  return list.models.find((entry) => entry.provider === provider &&
    (entry.id === model || (typeof model === "string" && entry.names.includes(model))))?.prices ?? list.ceiling;
}
function claudeUsage(value: unknown): Usage | undefined {
  const u = asRecord(value);
  const input = nonnegative(u?.input_tokens), output = nonnegative(u?.output_tokens);
  if (input === undefined || output === undefined) return undefined;
  return { input, output, cacheWrite: nonnegative(u?.cache_creation_input_tokens) ?? 0,
    cacheRead: nonnegative(u?.cache_read_input_tokens) ?? 0,
    searches: nonnegative(asRecord(u?.server_tool_use)?.web_search_requests) ?? 0 };
}
function claudeBill(message: Message, list: PaidModelList): number | undefined {
  const total = claudeUsage(message.usage);
  if (!total) return undefined;
  const iterations = asArray(message.usage?.iterations).map(asRecord).filter((item) =>
    item?.type === "message" || item?.type === "fallback_message");
  if (!iterations.length) return cost(modelPrice(list, message.model, "anthropic"), total);
  let usd = total.searches * list.ceiling.search;
  for (const iteration of iterations) {
    const usage = claudeUsage(iteration);
    if (!usage) return undefined;
    usd += cost(modelPrice(list, iteration?.model ?? message.model, "anthropic"), { ...usage, searches: 0 });
  }
  return usd;
}

/** Only actual response search-source URLs become search-result blocks; generated citations/text are not receipts. */
function openAiMessage(value: unknown, list: PaidModelList): PaidReply {
  const reply = asRecord(value);
  const status = openAiReplyStatus(value);
  const usage = asRecord(reply?.usage);
  const input = nonnegative(usage?.input_tokens), output = nonnegative(usage?.output_tokens);
  const cached = nonnegative(asRecord(usage?.input_tokens_details)?.cached_tokens) ?? 0;
  const searchItems = asArray(reply?.output).map(asRecord).filter((item) => item?.type === "web_search_call");
  const searchCount = searchItems.length;
  const completedSearchCount = searchItems.filter((item) => item?.status === "completed").length;
  const model = typeof reply?.model === "string" && /^[A-Za-z0-9._:-]{1,120}$/u.test(reply.model) ? reply.model : "unknown";
  const charged = input === undefined || output === undefined || cached > input ? undefined
    : cost(modelPrice(list, model, "openai"), { input: input - cached, output, cacheWrite: 0, cacheRead: cached, searches: searchCount });
  const blocks: unknown[] = [];
  for (const item of searchItems) {
    if (item?.status !== "completed") continue;
    const sources = asArray(asRecord(item.action)?.sources).map(asRecord).filter((source) =>
      typeof source?.url === "string" && /^https?:\/\//u.test(source.url));
    blocks.push({ type: "web_search_tool_result", content: sources.map((source) => ({ type: "web_search_result", url: source!.url })) });
  }
  for (const item of asArray(reply?.output).map(asRecord)) {
    if (item?.type !== "message") continue;
    for (const block of asArray(item.content).map(asRecord)) {
      if (block?.type === "output_text" && typeof block.text === "string") blocks.push({ type: "text", text: block.text });
    }
  }
  // Internal adapter for the existing structured parsers only; not a claim of an Anthropic receipt.
  const message = { model, stop_reason: status === "refusal" ? "refusal" : status === "answered" ? "end_turn" : "max_tokens",
    content: blocks, usage: { input_tokens: Math.max(0, (input ?? 0) - cached), output_tokens: output ?? 0,
      cache_creation_input_tokens: 0, cache_read_input_tokens: cached, server_tool_use: { web_search_requests: completedSearchCount } } } as unknown as Message;
  return { status, message, ...(charged === undefined ? {} : { costUsd: charged }) };
}

export interface PaidTransportOptions {
  env: NodeJS.ProcessEnv;
  list: PaidModelList;
  caller: CallerModel | undefined;
  deadline: number;
  now: () => number;
  spend: ChainSpend;
  sendClaude: SendClaude;
  openAiFile: string | undefined;
  readFile: (path: string) => string;
  fetch: typeof fetch;
  log: (category: string) => void;
}

export async function callPaidModelList(body: Body, options: PaidTransportOptions): Promise<PaidChainResult> {
  const { env, list, caller, deadline, now, spend, sendClaude, openAiFile, readFile, log } = options;
  if (!modelListEnabled(env)) return { status: "error", costUsd: 0 };
  const chain = selectModelChain(list, env, caller);
  // Missing separate authentication file cannot be a possible paid step.
  if (openAiFile === undefined) delete chain.openai;
  const maxInput = Math.min(...chain.claudes.map((model) => model.maxInputTokens),
    chain.openai?.maxInputTokens ?? Number.POSITIVE_INFINITY);
  if (Buffer.byteLength(JSON.stringify(body)) > maxInput) return { status: "unreadable", costUsd: 0 };
  const result = await runReservedChain(chain, env, deadline, now, spend, async (models, signal, waitMs) => {
    const head = models[0]!;
    const { fallbacks: _legacy, ...base } = body;
    try {
      const message = await sendClaude({ ...base, model: head.id, max_tokens: PAID_OUTPUT_LIMIT,
        output_config: { ...body.output_config, effort: head.effort },
        ...(models.length > 1 ? { fallbacks: models.slice(1).map((model) => ({ model: model.id,
          max_tokens: PAID_OUTPUT_LIMIT, output_config: { effort: model.effort } })) } : {}),
      }, { signal, timeout: waitMs, maxRetries: 0 });
      const status = claudeReplyStatus(message);
      const costUsd = claudeBill(message, list);
      if (status === "answered") log("paid_answered_anthropic_" +
        (list.models.find((m) => m.provider === "anthropic" && (m.id === message.model || m.names.includes(message.model)))?.id ?? "unknown"));
      return { status, message, ...(costUsd === undefined ? {} : { costUsd }) };
    } catch { return { status: providerErrorClass(signal) }; }
  }, async (model, signal) => {
    // Do not even build the body/client unless the independent, server-owned switch still allows it.
    if (!providerAllowed("openai", env) || !openAiFile) return { status: "refusal", costUsd: 0 };
    const auth = readProviderAuth("openai", openAiFile, readFile);
    if (auth === undefined) { log("openai_auth_unavailable"); return { status: "error", costUsd: 0 }; }
    try {
      const instructions = typeof body.system === "string" ? body.system :
        body.system?.map((part) => part.text).join("\n") ?? "";
      const schema = body.output_config?.format;
      if (schema?.type !== "json_schema") return { status: "unreadable", costUsd: 0 };
      const input = body.messages.map((entry) => ({ role: entry.role, content: typeof entry.content === "string"
        ? entry.content : asArray(entry.content).map(asRecord).filter((part) => part?.type === "text" && typeof part.text === "string").map((part) => part!.text).join("\n") }));
      const response = await options.fetch(OPENAI_RESPONSES_URL, {
        method: "POST", redirect: "error", signal,
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + auth },
        body: JSON.stringify({ model: model.id, instructions, input, store: false,
          reasoning: { effort: model.effort }, max_output_tokens: PAID_OUTPUT_LIMIT,
          tools: [{ type: "web_search" }], max_tool_calls: PAID_SEARCH_LIMIT,
          include: ["web_search_call.action.sources"],
          text: { format: { type: "json_schema", name: "askrigor_result", strict: false, schema: schema.schema } } }),
      });
      if (!response.ok) return { status: "error" };
      const raw: unknown = await response.json();
      const reply = openAiMessage(raw, list);
      // The second provider's credential stays in this adapter. Reject an exact echo, including
      // escaped characters in the nested JSON output text; do not reject ordinary names by prefix.
      const echoesCredential = JSON.stringify(raw)?.includes(auth) || reply.message?.content.some((block) => {
        if (block.type !== "text") return false;
        try { return JSON.stringify(JSON.parse(block.text))?.includes(auth) === true; }
        catch { return false; }
      });
      if (echoesCredential) return { status: "unreadable", costUsd: reply.costUsd };
      if (reply.status === "answered") log("paid_answered_openai_" +
        (reply.message?.model === model.id || model.names.includes(reply.message?.model ?? "") ? model.id : "unknown"));
      return reply;
    } catch { return { status: providerErrorClass(signal) }; }
  });
  return result;
}
