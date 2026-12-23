import { z } from "zod";

/** A caller's declaration is advisory, never an account or consent decision. */
export interface CallerModel {
  model: string;
  effort: string;
}

function object(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined;
}

/** Exact values only; never trim, case-fold, infer from an app, or match a prefix. */
export function callerModelOf(input: unknown): CallerModel | undefined {
  const raw = object(input);
  const value = object(object(raw?.later_inputs)?.caller_model ?? raw?.caller_model);
  if (typeof value?.model !== "string" || typeof value.effort !== "string" ||
    !value.model.length || value.model.length > 120 || !value.effort.length || value.effort.length > 24) return undefined;
  return { model: value.model, effort: value.effort };
}

export interface ModelScores {
  names: readonly string[];
  scores: Readonly<Record<string, number>>;
}

/** Scores in a snapshot use one benchmark/version; compare at the declared and configured efforts. */
export function strictlyStronger(candidate: ModelScores, effort: string, caller: CallerModel | undefined,
  known: readonly ModelScores[]): boolean {
  if (caller === undefined) return false;
  const matches = known.filter((entry) => entry.names.includes(caller.model));
  if (matches.length !== 1) return false;
  const own = Object.hasOwn(matches[0]!.scores, caller.effort) ? matches[0]!.scores[caller.effort] : undefined;
  const target = Object.hasOwn(candidate.scores, effort) ? candidate.scores[effort] : undefined;
  return typeof own === "number" && Number.isFinite(own) && typeof target === "number" &&
    Number.isFinite(target) && target > own;
}

export type PaidProvider = "anthropic" | "openai";
export function modelListEnabled(env: NodeJS.ProcessEnv): boolean {
  return env.ASKRIGOR_PAID_MODEL_LIST === "on";
}
export function openAiFallbackEnabled(env: NodeJS.ProcessEnv): boolean {
  return env.ASKRIGOR_PAID_OPENAI_FALLBACK === "on";
}
export function providerAllowed(provider: unknown, env: NodeJS.ProcessEnv): provider is PaidProvider {
  return provider === "anthropic" || (provider === "openai" && openAiFallbackEnabled(env));
}

/** Fixed server bound, not editable by the weekly model-list publisher. USD per million tokens; search per use. */
export const SERVER_PRICE_CEILING = Object.freeze({ input: 10, output: 50, cacheWrite: 12.5, cacheRead: 1, search: 0.02 });
const priceSchema = z.object({
  input: z.number().finite().nonnegative(), output: z.number().finite().nonnegative(),
  cacheWrite: z.number().finite().nonnegative(), cacheRead: z.number().finite().nonnegative(),
  search: z.number().finite().nonnegative(),
}).strict();
export type PaidPrices = z.infer<typeof priceSchema>;
// Code-reviewed minimums, not a claim about today's provider rates. A genuine price
// reduction requires review and a code change before a weekly file can use it.
export const SEARCH_USD = 0.01;
export const KNOWN_TOKEN_PRICE_FLOORS = Object.freeze({
  "claude-opus-5-5": { input: 4, output: 20, cacheWrite: 5, cacheRead: 0.2 },
  "claude-sonnet-5-5": { input: 2, output: 10, cacheWrite: 2.5, cacheRead: 0.1 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheWrite: 0.125, cacheRead: 0.01 },
} satisfies Record<string, Omit<PaidPrices, "search">>);
const MIN_PRICE = { input: 0.1, output: 0.5, cacheWrite: 0.125, cacheRead: 0.01, search: SEARCH_USD };

const exactName = z.string().regex(/^[A-Za-z0-9._:-]{1,120}$/u).refine((name) => !name.startsWith("sk-"));
const acceptedName = z.string().min(1).max(120).refine((name) => name === name.trim() && !/[\p{Cc}\p{Cf}]/u.test(name) && !name.startsWith("sk-"));
const scoresSchema = z.record(z.string().regex(/^[a-z_]{1,24}$/u), z.number().finite().nonnegative());
const modelSchema = z.object({
  id: exactName,
  provider: z.enum(["anthropic", "openai"]),
  names: z.array(acceptedName).min(1).max(16),
  effort: z.enum(["medium", "high"]),
  scores: scoresSchema,
  prices: priceSchema,
  // Reviewed maximum total input (including retrieved pages and cache tokens) for a single model attempt.
  maxInputTokens: z.number().int().min(10_000).max(2_000_000),
}).strict();
const listSchema = z.object({
  schemaVersion: z.literal(1),
  last_checked_utc: z.string().datetime(),
  benchmark: z.string().min(1).max(160),
  ceiling: priceSchema,
  models: z.array(modelSchema).min(1).max(16),
  chain: z.array(exactName).min(1).max(5),
  callers: z.array(z.object({ names: z.array(acceptedName).min(1).max(16), scores: scoresSchema }).strict()).max(100),
  allowedFallbackPairs: z.array(z.tuple([exactName, exactName])).max(32),
}).strict();
export type PaidModel = z.infer<typeof modelSchema>;
export type PaidModelList = z.infer<typeof listSchema>;
const priceKeys = Object.keys(SERVER_PRICE_CEILING) as (keyof PaidPrices)[];
function boundedPrices(price: PaidPrices, ceiling: PaidPrices): boolean {
  return priceKeys.every((key) => price[key] <= ceiling[key]);
}

function meetsPriceFloor(model: PaidModel): boolean {
  const floors: Readonly<Record<string, Omit<PaidPrices, "search">>> = KNOWN_TOKEN_PRICE_FLOORS;
  const known = [model.id, ...model.names].filter((name) => Object.hasOwn(floors, name))
    .map((name) => ({ ...floors[name]!, search: SEARCH_USD }));
  return [MIN_PRICE, ...known].every((floor) => boundedPrices(floor, model.prices));
}

export function parseModelList(text: string): PaidModelList | undefined {
  let value: unknown;
  try { value = JSON.parse(text); } catch { return undefined; }
  const checked = listSchema.safeParse(value);
  if (!checked.success) return undefined;
  const list = checked.data;
  if (!boundedPrices(list.ceiling, SERVER_PRICE_CEILING) ||
    priceKeys.some((key) => list.ceiling[key] <= 0) ||
    list.models.some((model) => !boundedPrices(model.prices, list.ceiling) ||
      !meetsPriceFloor(model) || (model.provider === "openai" && !Object.hasOwn(model.scores, model.effort)))) return undefined;
  const ids = new Set(list.models.map((model) => model.id));
  const names = [...list.models, ...list.callers].flatMap((model) => model.names);
  if (ids.size !== list.models.length || new Set(names).size !== names.length ||
    new Set(list.chain).size !== list.chain.length || list.chain.some((id) => !ids.has(id))) return undefined;
  const routes = list.chain.map((id) => list.models.find((model) => model.id === id)!);
  const claudes = routes.filter((model) => model.provider === "anthropic");
  const opens = routes.filter((model) => model.provider === "openai");
  const claudeIds = new Set(list.models.filter((model) => model.provider === "anthropic").map((model) => model.id));
  if (list.allowedFallbackPairs.some(([from, to]) => !claudeIds.has(from) || !claudeIds.has(to) || from === to)) return undefined;
  // The cross-company step is never first, and the same-company fallback list must be explicitly reviewed.
  if (routes[0]?.provider !== "anthropic" || claudes.length > 4 || opens.length > 1 ||
    (opens.length > 0 && routes.at(-1)?.provider !== "openai") ||
    claudes.slice(1).some((model, index) => !list.allowedFallbackPairs.some(([from, to]) =>
      from === claudes[index]!.id && to === model.id))) return undefined;
  return list;
}

export interface ModelChain {
  claudes: PaidModel[];
  openai?: PaidModel;
  ceiling: PaidPrices;
}
/** Separate recipient switch is checked at selection and again before dispatch. */
export function selectModelChain(list: PaidModelList, env: NodeJS.ProcessEnv,
  caller: CallerModel | undefined): ModelChain {
  const routes = list.chain.map((id) => list.models.find((model) => model.id === id)!);
  const claudes = routes.filter((model) => model.provider === "anthropic");
  const candidate = routes.find((model) => model.provider === "openai");
  const openai = candidate && providerAllowed(candidate.provider, env) &&
    strictlyStronger(candidate, candidate.effort, caller, [...list.models, ...list.callers]) ? candidate : undefined;
  return { claudes, ceiling: list.ceiling, ...(openai === undefined ? {} : { openai }) };
}
