import { scryptSync, timingSafeEqual } from "node:crypto";
import type Anthropic from "@anthropic-ai/sdk";
import { openAiChat } from "./openai-chat.js";

type ClaudeRequest = Anthropic.MessageCreateParamsNonStreaming | Anthropic.Beta.MessageCreateParamsNonStreaming;
type ClaudeMessage = Anthropic.Message | Anthropic.Beta.BetaMessage;
type Operation = CallRecord["operation"];
type Provider = CallRecord["provider"];
type Bypass = NonNullable<CallRecord["venice_bypass"]>;

interface RequestOptions {
  ownerDev: boolean;
  timeoutMs: number;
  signal: AbortSignal;
}

interface CallOptions extends RequestOptions {
  operation: "research_planner" | "research_reviewer" | "meaning_judge" | "person_reading" |
    "dossier_privacy" | "dossier_conflicts";
}

interface SenseCheckCallOptions extends RequestOptions {
  operation: "sense_check_first" | "sense_check_second" | "sense_check_repair";
}

/** Operational log fields are separate from the final check's tool-result vocabulary. */
interface CallRecord {
  operation: CallOptions["operation"] | SenseCheckCallOptions["operation"];
  provider: "venice" | "anthropic";
  requested_model: string;
  served_model: string | null;
  fallback_model?: string;
  cost_usd: number | null;
  cost_diem?: number | null;
  outcome: "answered" | "refused" | "unreadable" | "failed";
  venice_bypass?: "off" | "scope" | "unsupported_request" | "budget" | "credit" | "quota" | "unavailable";
}

interface VeniceUsdCharge {
  event: "venice_unexpected_usd_charge";
  operation: Operation;
  usd_charged: number;
}

export interface ClaudeProvider {
  readonly enabled: boolean;
  call<M extends ClaudeMessage>(body: ClaudeRequest, options: CallOptions, direct: () => PromiseLike<M>,
    costOf: (message: M) => number): Promise<{ message: M; provider: Provider; costUsd: number }>;
  readOnVeniceCredit(body: ClaudeRequest, options: SenseCheckCallOptions): Promise<VeniceResult>;
}

/** An upstream attempt may be billable even when its reply never arrives. A local failure cannot be. */
export class ClaudeNotSent extends Error {
  constructor(readonly reason: "daily_budget" | "account_limit" | "timeout" | "off") { super(reason); }
}

const VENICE_API = "https://api.venice.ai/api/v1";
// Owner's daily ceiling in governance/chat-work-authority-policy.json (OWNER_VENICE_FIRST_W8).
const VENICE_DAILY_CREDIT_CEILING = 5;
const MODEL_CACHE_MS = 60 * 60 * 1000;
const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const dollars = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;

// Venice exposes configured key limits only to its dashboard or an admin key. Keep admin access out of
// the MCP server. The operator records the observed limits and binds them to the exact inference secret.
function hasVerifiedVeniceLimits(key: string, dailyCap: number, verification: string | undefined): boolean {
  if (!verification) return false;
  try {
    const limits: unknown = JSON.parse(verification);
    if (!object(limits) || !object(limits.consumptionLimits) ||
      limits.apiKeyType !== "INFERENCE" || limits.limitPeriod !== "EPOCH" ||
      limits.consumptionLimits.usd !== 0 || limits.consumptionLimits.diem !== dailyCap) return false;
    const { keySalt, keyFingerprint } = limits;
    if (typeof keySalt !== "string" || !/^[a-f0-9]{32}$/u.test(keySalt) ||
      typeof keyFingerprint !== "string" || !/^[a-f0-9]{64}$/u.test(keyFingerprint)) return false;
    const fingerprint = scryptSync(key, Buffer.from(keySalt, "hex"), 32);
    return timingSafeEqual(fingerprint, Buffer.from(keyFingerprint, "hex"));
  } catch { return false; }
}

interface VeniceModel { input: number; output: number; responseSchema: boolean; reasoningEffort: boolean }
type VeniceResult =
  | { bypass: Bypass }
  | { message: Anthropic.Message; costUsd: number };

function completionBody(body: ClaudeRequest, privateReading = false) {
  // Venice's chat API does not expose Anthropic's hosted search tool and its per-call search limits. Never
  // translate it into retrieval with different behavior, flatten non-text input or guess at beta features.
  if (body.tools?.length || ("fallbacks" in body && body.fallbacks) || ("betas" in body && body.betas?.length) ||
    body.thinking || body.tool_choice || body.stop_sequences?.length) return undefined;
  const messages: { role: string; content: string }[] = [];
  if (typeof body.system === "string") messages.push({ role: "system", content: body.system });
  else for (const part of body.system ?? []) messages.push({ role: "system", content: part.text });
  for (const part of body.messages) {
    if (typeof part.content !== "string") return undefined;
    messages.push({ role: part.role, content: part.content });
  }
  const format = body.output_config?.format;
  return {
    model: body.model,
    max_completion_tokens: body.max_tokens,
    messages,
    ...("temperature" in body && typeof body.temperature === "number" ? { temperature: body.temperature } : {}),
    ...(body.output_config?.effort === undefined ? {} : { reasoning_effort: body.output_config.effort }),
    ...(privateReading ? { store: false, response_format: { type: "json_object" } }
      : format?.type === "json_schema" ? { response_format: {
      type: "json_schema",
      json_schema: { name: "askrigor_result", strict: true, schema: format.schema },
    } } : {}),
  };
}

function veniceMessage(reply: unknown, model: string): Anthropic.Message | undefined {
  if (!object(reply) || reply.model !== model || !Array.isArray(reply.choices)) return undefined;
  const choice: unknown = reply.choices[0];
  if (!object(choice) || !object(choice.message)) return undefined;
  const refusal = choice.finish_reason === "content_filter" || choice.finish_reason === "refusal" ||
    (typeof choice.message.refusal === "string" && choice.message.refusal.length > 0);
  const text = choice.message.content;
  const usage = object(reply.usage) ? reply.usage : {};
  const input = dollars(usage.prompt_tokens) ?? 0;
  const cached = object(usage.prompt_tokens_details) ? dollars(usage.prompt_tokens_details.cached_tokens) ?? 0 : 0;
  const thinking = object(usage.completion_tokens_details)
    ? dollars(usage.completion_tokens_details.reasoning_tokens) : undefined;
  // Only the fields consumed by AskRigor leave this adapter.
  return {
    id: "",
    type: "message",
    role: "assistant",
    model: model as Anthropic.Model,
    content: refusal || typeof text !== "string" ? [] : [{ type: "text", text, citations: null }],
    stop_reason: refusal ? "refusal" : choice.finish_reason === "stop" && typeof text === "string" ? "end_turn" : "max_tokens",
    stop_sequence: null,
    stop_details: null,
    container: null,
    diagnostics: null,
    usage: {
      input_tokens: Math.max(0, input - cached),
      output_tokens: dollars(usage.completion_tokens) ?? 0,
      cache_creation_input_tokens: 0,
      cache_read_input_tokens: cached,
      cache_creation: null,
      server_tool_use: null,
      service_tier: null,
      inference_geo: null,
      speed: null,
      output_tokens_details: thinking === undefined ? null : { thinking_tokens: thinking },
    },
  };
}

export function createClaudeProvider({ env = process.env, fetcher = globalThis.fetch, now = Date.now,
  log = (record: CallRecord | VeniceUsdCharge) => console.info(
    "event" in record ? "askrigor model billing alert" : "askrigor model call", JSON.stringify(record),
  ) }: {
  env?: NodeJS.ProcessEnv;
  fetcher?: typeof fetch;
  now?: () => number;
  log?: (record: CallRecord | VeniceUsdCharge) => void;
} = {}): ClaudeProvider {
  const key = env.ASKRIGOR_VENICE_API_KEY?.trim() ?? "";
  const cap = Number(env.ASKRIGOR_VENICE_DAILY_CAP_USD ?? VENICE_DAILY_CREDIT_CEILING);
  const enabled = env.ASKRIGOR_VENICE_DATA_FLOW_APPROVED === "on" &&
    key.length > 0 && !/\s/u.test(key) && Number.isFinite(cap) && cap > 0 && cap <= VENICE_DAILY_CREDIT_CEILING &&
    hasVerifiedVeniceLimits(key, cap, env.ASKRIGOR_VENICE_KEY_VERIFICATION);
  // Venice enforces the key's daily cap across processes and restarts. The local reservations avoid
  // submitting calls above the remaining reported credit or above the process's daily allowance.
  let epoch = "";
  let chargedDiem = 0;
  let pending = 0;
  let cashChargeDetected = false;
  let catalog: { models: Map<string, VeniceModel>; until: number } | undefined;
  const hasKey = (value: unknown) => key !== "" && JSON.stringify(value)?.includes(key);
  const modelName = (name: unknown) =>
    typeof name === "string" && /^[A-Za-z0-9._:-]{1,100}$/u.test(name) && !hasKey(name) ? name : null;
  const record = (entry: CallRecord | VeniceUsdCharge) => {
    try { log(entry); } catch { /* A logging error must not retry a charged call. */ }
  };

  async function models(signal: AbortSignal): Promise<Map<string, VeniceModel>> {
    if (catalog && catalog.until > now()) return catalog.models;
    const response = await fetcher(`${VENICE_API}/models`, { redirect: "error", signal,
      headers: { Authorization: `Bearer ${key}` } });
    if (!response.ok) { void response.body?.cancel().catch(() => {}); throw new Error(); }
    const result: unknown = await response.json();
    if (!object(result) || !Array.isArray(result.data)) throw new Error();
    const found = new Map<string, VeniceModel>();
    for (const entry of result.data as unknown[]) {
      if (!object(entry) || typeof entry.id !== "string" || !object(entry.model_spec)) continue;
      const spec = entry.model_spec;
      if (spec.offline === true || !object(spec.pricing) || !object(spec.pricing.input) ||
        !object(spec.pricing.output)) continue;
      const input = dollars(spec.pricing.input.diem);
      const output = dollars(spec.pricing.output.diem);
      const capabilities = object(spec.capabilities) ? spec.capabilities : {};
      if (input !== undefined && output !== undefined) found.set(entry.id, { input, output,
        responseSchema: capabilities.supportsResponseSchema === true,
        reasoningEffort: capabilities.supportsReasoningEffort === true });
    }
    catalog = { models: found, until: now() + MODEL_CACHE_MS };
    return found;
  }

  async function venice(chat: NonNullable<ReturnType<typeof completionBody>>,
    options: CallOptions | SenseCheckCallOptions, privateReading = false): Promise<VeniceResult> {
    const blockedFunding = privateReading ? "unavailable" : "credit";
    if (cashChargeDetected) return { bypass: blockedFunding };
    // A Venice-only read has no direct call to leave time for.
    const signal = privateReading ? options.signal
      : AbortSignal.any([options.signal, AbortSignal.timeout(Math.max(1, Math.floor(options.timeoutMs * 0.6)))]);
    let hold = 0;
    let limitEpoch = "";
    let costDiem = 0;
    let sent = false;
    try {
      const price = (await models(signal)).get(chat.model);
      const hasSchema = "response_format" in chat && chat.response_format.type === "json_schema";
      if (price === undefined || (hasSchema && !price.responseSchema) ||
        (chat.reasoning_effort !== undefined && !price.reasoningEffort)) return { bypass: "unsupported_request" };
      const response = await fetcher(`${VENICE_API}/api_keys/rate_limits`, { redirect: "error", signal,
        headers: { Authorization: `Bearer ${key}` } });
      if (!response.ok) { void response.body?.cancel().catch(() => {}); return { bypass: "unavailable" }; }
      const reply: unknown = await response.json();
      const access = object(reply) && object(reply.data) ? reply.data : {};
      const balance = object(access.balances) ? access.balances : {};
      const credit = dollars(balance.DIEM);
      // Use only expiring credit. An account with other funding could pay for a request after DIEM runs out.
      const otherCredits = [balance.BUNDLED_CREDITS, balance.EARNED_CREDITS];
      if (credit === 0) return { bypass: "credit" };
      if (access.accessPermitted !== true || credit === undefined || balance.USD !== 0 ||
        otherCredits.some((value) => value !== undefined && value !== 0 && value !== null)) {
        return { bypass: blockedFunding };
      }
      const nextEpoch = typeof access.nextEpochBegins === "string" ? Date.parse(access.nextEpochBegins) : NaN;
      if (!Number.isFinite(nextEpoch) || nextEpoch <= now()) return { bypass: "unavailable" };
      limitEpoch = new Date(nextEpoch).toISOString();
      if (limitEpoch < epoch) return { bypass: "unavailable" }; // A slower reply from the previous credit day.
      if (limitEpoch !== epoch) { epoch = limitEpoch; chargedDiem = 0; }
      // Include full (uncached) input and the output limit. Count input conservatively in bytes, plus framing.
      const estimate = ((Buffer.byteLength(JSON.stringify(chat)) + 128) * price.input +
        chat.max_completion_tokens * price.output) / 1e6;
      if (cashChargeDetected) return { bypass: blockedFunding };
      if (pending + estimate > credit) return { bypass: "credit" };
      if (chargedDiem + pending + estimate > cap) return { bypass: "budget" };
      if (signal.aborted) return { bypass: "unavailable" };
      hold = estimate;
      pending += hold;
      sent = true;
      const completion = await openAiChat(fetcher, `${VENICE_API}/chat/completions`, key, chat,
        privateReading ? "private-reading" : true, signal);
      if (!completion.ok) {
        void completion.body?.cancel().catch(() => {});
        const status = completion.status;
        const mayHaveCharged = status === 408 || status >= 500;
        if (mayHaveCharged) costDiem = hold;
        record({ operation: options.operation, provider: "venice", requested_model: modelName(chat.model) ?? "unknown",
          served_model: null, cost_diem: mayHaveCharged ? null : 0, cost_usd: mayHaveCharged ? null : 0,
          outcome: "failed" });
        if (status === 402) return { bypass: "credit" };
        if (status === 429) return { bypass: "quota" };
        if (status === 401 || status === 404 || status === 408 || status >= 500) return { bypass: "unavailable" };
        // A rejected request can be a content or privacy decision. Keep the existing failed-call path.
        throw new ClaudeRequestRejected();
      }
      const result: unknown = await completion.json();
      const cost = object(result) && object(result.cost) ? result.cost : {};
      const diem = dollars(cost.diem);
      const usd = dollars(cost.usd);
      costDiem = diem ?? hold;
      if (usd !== undefined && usd > 0) {
        cashChargeDetected = true;
        record({ event: "venice_unexpected_usd_charge", operation: options.operation, usd_charged: usd });
      }
      const safe = !hasKey(result);
      const message = safe ? veniceMessage(result, chat.model) : undefined;
      const unverifiedCost = privateReading && (diem === undefined || usd !== 0);
      record({ operation: options.operation, provider: "venice", requested_model: modelName(chat.model) ?? "unknown",
        served_model: object(result) ? modelName(result.model) : null, cost_diem: diem ?? null, cost_usd: usd ?? null,
        outcome: message === undefined || unverifiedCost ? "unreadable" : outcomeOf(message) });
      if (unverifiedCost) return { bypass: "unavailable" };
      if (message === undefined) throw new ClaudeRequestRejected();
      return { message, costUsd: usd ?? 0 };
    } catch (error) {
      if (error instanceof ClaudeRequestRejected) throw error;
      if (sent) {
        costDiem = hold;
        record({ operation: options.operation, provider: "venice", requested_model: modelName(chat.model) ?? "unknown",
          served_model: null, cost_diem: null, cost_usd: null, outcome: "failed" });
      }
      return { bypass: "unavailable" };
    } finally {
      pending -= hold;
      if (epoch === limitEpoch) chargedDiem += costDiem;
    }
  }

  return {
    enabled,
    async readOnVeniceCredit(body, options) {
      if (!enabled) return { bypass: "off" };
      if (!options.ownerDev) return { bypass: "scope" };
      const chat = hasKey(body) ? undefined : completionBody(body, true);
      return chat === undefined ? { bypass: "unsupported_request" } : venice(chat, options, true);
    },
    async call<M extends ClaudeMessage>(body: ClaudeRequest, options: CallOptions, direct: () => PromiseLike<M>,
      costOf: (message: M) => number) {
      if (hasKey(body)) throw new ClaudeNotSent("off");
      const inScope = options.ownerDev && (options.operation === "meaning_judge" || options.operation === "dossier_conflicts");
      const chat = enabled && inScope && body.model.startsWith("claude-") ? completionBody(body) : undefined;
      // Keep the SDK call synchronous up to its first await when a request cannot go to Venice.
      const first: VeniceResult = chat === undefined
        ? { bypass: !enabled ? "off" : !inScope ? "scope" : "unsupported_request" }
        : await venice(chat, options);
      if ("message" in first) {
        // The text-only reply uses the common Messages fields. Anthropic's beta-only fields are optional at the
        // consumers, and there is no hosted search or provider-managed fallback in this translation.
        return { message: first.message as M, provider: "venice" as const, costUsd: first.costUsd };
      }
      const safeModel = modelName(body.model) ?? "unknown";
      if (options.signal.aborted) throw new ClaudeNotSent("timeout");
      try {
        const message = await direct();
        const costUsd = costOf(message);
        const fallback = "iterations" in (message.usage ?? {}) ? (message.usage as Anthropic.Beta.BetaUsage)
          .iterations?.findLast((entry) => entry.type === "fallback_message") : undefined;
        record({ operation: options.operation, provider: "anthropic", requested_model: safeModel,
          served_model: modelName(fallback?.model ?? message.model), cost_usd: costUsd, outcome: outcomeOf(message),
          ...(fallback === undefined ? {} : { fallback_model: modelName(fallback.model) ?? "unnamed" }),
          ...(first.bypass === "off" ? {} : { venice_bypass: first.bypass }) });
        if (hasKey(message)) throw new ClaudeRequestRejected();
        return { message, provider: "anthropic" as const, costUsd };
      } catch (error) {
        if (!(error instanceof ClaudeNotSent) && !(error instanceof ClaudeRequestRejected)) {
          record({ operation: options.operation, provider: "anthropic", requested_model: safeModel,
            served_model: null, cost_usd: null, outcome: "failed",
            ...(first.bypass === "off" ? {} : { venice_bypass: first.bypass }) });
        }
        throw error;
      }
    },
  };
}

class ClaudeRequestRejected extends Error {}

function outcomeOf(message: ClaudeMessage): CallRecord["outcome"] {
  return message.stop_reason === "refusal" ? "refused" : message.stop_reason === "end_turn" ? "answered" : "unreadable";
}

let shared: ClaudeProvider | undefined;
export function claudeProviderFromEnv(env: NodeJS.ProcessEnv): ClaudeProvider {
  if (env !== process.env) return createClaudeProvider({ env });
  return shared ??= createClaudeProvider({ env });
}
