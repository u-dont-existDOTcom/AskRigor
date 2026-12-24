import { resolve } from "node:path";
import { realpathSync, statSync } from "node:fs";
import { openAiFallbackEnabled, type PaidProvider } from "./paid-model-policy.js";

export const ANTHROPIC_ORIGIN = "https://api.anthropic.com";
export const OPENAI_RESPONSES_URL = "https://api.openai.com/v1/responses";

/** Only one private file per provider on the new chain. Never include a value or path in diagnostics. */
export function providerFiles(env: NodeJS.ProcessEnv, canonical: (path: string) => string = resolve, lane: "planner" | "reviewer" = "planner"):
  { anthropic: string; openai?: string } | undefined {
  const anthropic = (lane === "reviewer" ? env.ASKRIGOR_RESEARCH_REVIEWER_KEY_FILE?.trim() : undefined) ||
    env.ASKRIGOR_RESEARCH_PLANNER_KEY_FILE?.trim();
  const openai = env.ASKRIGOR_PAID_OPENAI_KEY_FILE?.trim();
  if (!anthropic) return undefined;
  try {
    if (openai && (resolve(anthropic) === resolve(openai) || canonical(anthropic) === canonical(openai))) return undefined;
  } catch {
    // If both paths are configured but cannot be resolved, do not guess whether they alias.
    if (openai && openAiFallbackEnabled(env)) return undefined;
  }
  return { anthropic, ...(openai && openAiFallbackEnabled(env) ? { openai } : {}) };
}

export function resolveProviderFiles(env: NodeJS.ProcessEnv, lane: "planner" | "reviewer" = "planner") {
  return providerFiles(env, (path) => {
    const actual = realpathSync(path);
    const stat = statSync(actual);
    return stat.dev + ":" + stat.ino;
  }, lane);
}

export function readProviderAuth(provider: PaidProvider, path: string, read: (path: string) => string): string | undefined {
  let value: string;
  try { value = read(path).trim(); } catch { return undefined; }
  if (!/^[A-Za-z0-9_-]{20,400}$/u.test(value)) return undefined;
  return provider === "anthropic" ? (value.startsWith("sk-ant-") ? value : undefined)
    : (value.startsWith("sk-") && !value.startsWith("sk-ant-") ? value : undefined);
}

/** All provider exceptions are reduced to a fixed class, never propagated, inspected for text, or logged raw. */
export function providerErrorClass(signal: AbortSignal): "timeout" | "error" {
  return signal.aborted ? "timeout" : "error";
}
