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
