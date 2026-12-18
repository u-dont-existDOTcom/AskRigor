import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";

/** Exact owner login, in addition to the handler's existing authenticated dev-account gate. No public mode. */
export function apifySourceFitEnabledFor(subject: string, env = process.env): boolean {
  return env.ASKRIGOR_APIFY_SOURCE_FIT_SHADOW === "dev" &&
    Boolean(subject) && subject === env.ASKRIGOR_OAUTH_ALLOWED_SUBJECT;
}

/** This is a decision-only experiment for the owner's own AI, not an instruction to call another tool. */
export const APIFY_SOURCE_FIT_SHADOW = [
  "Apify source-fit shadow (owner-only, optional; no action is authorized): After the ordinary research and all existing required steps, assess whether additional public platform-native reports could materially change a conclusion, qualification or decision, even when the baseline is adequate.",
  "Identify the exact subject, version/population, geography and period. Look for residual exceptions, failure modes, actual practices or counterexamples, not more of the same. Prefer exact-scope free sources, synonyms/local names and negative or exception directions within the already-authorized research. Official facts alone usually need official sources; an adjacent product or generic report is not exact evidence.",
  "In the owner's current conversation only, optionally give one short hypothetical verdict: SKIP (no material gain, poor fit or access/privacy bar); FREE_FIRST (a material gap but exact source or free search remains unresolved); or CONSIDER_CAPPED_SAMPLE (material residual gap after free search, plausible exact public source, and separate prior permission, cost limit and access checks would still be required). State the reason and source type, without private details. No extra research, tool invocation, external disclosure, permission request or spend solely for this shadow; do not circumvent access refusals. Reports can reveal experiences and hypotheses; unverified anecdotes alone cannot establish incidence, verified facts or treatment effects. Do not change, skip or delay required research, including Forum Signal, because of this advisory. Do not add this verdict to a findings card, dossier or lesson report.",
].join("\n");

// Keep a static block identity across the result wrappers: even identical ordinary text is never removed.
const shadowBlock = Object.freeze({ type: "text" as const, text: APIFY_SOURCE_FIT_SHADOW });

/** Do not displace, modify or truncate required output for this optional advisory. */
export function withApifySourceFitShadow(result: CallToolResult, enabled: boolean,
  fits: (candidate: CallToolResult) => boolean): CallToolResult {
  if (!enabled || result.isError || result.structuredContent?.ok !== true) return result;
  const menu = result.structuredContent.researchMenu as { next?: unknown; lane?: unknown } | undefined;
  if (menu?.next !== "go_on" || menu.lane === "light") return result;
  const candidate: CallToolResult = { ...result, content: [...result.content, shadowBlock] };
  try { return fits(candidate) ? candidate : result; } catch { return result; }
}

/** Recheck after outer menu-reading corrections have added required text and structured problems. */
export function withoutOversizeApifySourceFitShadow(result: CallToolResult,
  fits: (candidate: CallToolResult) => boolean): CallToolResult {
  if (!result.content.includes(shadowBlock)) return result;
  try { if (fits(result)) return result; } catch { /* Omit the optional block. */ }
  return { ...result, content: result.content.filter((block) => block !== shadowBlock) };
}
