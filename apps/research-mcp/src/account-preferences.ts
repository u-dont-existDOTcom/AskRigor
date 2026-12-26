import { PREFERENCE_SUBJECTS, hasAnswerPreferences, researchAccountReference, type AnswerPreferences } from "@askrigor/evidence-repository";

import { devAccountKeysFromEnv, MCP_RESULT_MAX_BYTES } from "./config.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { clientResultBytes, guidanceText, guidanceStructuredContent } from "./tool-result.js";

export function accountPreferencesEnabled(accountKey: string, env: NodeJS.ProcessEnv = process.env): boolean {
  return env.ASKRIGOR_ACCOUNT_PREFERENCES?.trim()==="dev" &&
    devAccountKeysFromEnv(env.ASKRIGOR_DEV_ACCOUNT_KEYS ?? "").has(researchAccountReference(accountKey));
}

export function answerPreferencesText(value: AnswerPreferences | null, chatEdits = false): string | undefined {
  if (!value || !hasAnswerPreferences(value)) return undefined;
  const parts=["AskRigor answer preferences. Follow the current request and its language."];
  if (value.terms==="more") parts.push("Give more explanation and a brief example when useful.");
  if (value.length==="concise") parts.push("Concise answers.");
  if (value.length==="detailed") parts.push("Detailed answers.");
  if (value.layout==="paragraphs") parts.push("Prefer paragraphs; use tables when needed.");
  if (value.layout==="bullets") parts.push("Prefer bullets; use tables when needed.");
  let hasUnknownExamples = false;
  let hasOverlappingLevels = false;
  for (const subject of PREFERENCE_SUBJECTS) {
    const ticks=value.subjects[subject.id];
    if (ticks===undefined) continue;
    const known=subject.terms.filter(t=>ticks.includes(t[0])).map(t=>t[1]);
    const unknown=subject.terms.filter(t=>!ticks.includes(t[0])).map(t=>t[1]);
    if (unknown.length) hasUnknownExamples = true;
    if (!unknown.length) parts.push(subject.label+": knows all five examples, up to "+known.at(-1)+": explain only rarer terms.");
    else if (!known.length) parts.push(subject.label+": knows none of these examples; doesn't know "+unknown.join(", ")+".");
    else parts.push(subject.label+": knows "+known.join(", ")+"; doesn't know "+unknown.join(", ")+".");
    if (known.length && unknown.length && subject.terms.slice(0,known.length).some(t=>!ticks.includes(t[0]))) {
      hasOverlappingLevels = true;
    }
  }
  if (hasUnknownExamples) parts.push("Before sending, look through the answer for terms at least as hard as the unknown ones, those not listed here included: none may stand without everyday words beside it or in its place.");
  if (hasOverlappingLevels) parts.push("Where those levels overlap, trust the named ticks; explain doubtful unfamiliar terms briefly.");
  if (Object.keys(value.subjects).length) parts.push("Give a few words for a term the decision hangs on unless the person ticked it; follow the rules on important numbers.");
  if (chatEdits) parts.push("For lasting changes the person requests: manage_research_access prepare_answer_preferences, later_inputs.answerPreferences.");
  parts.push("These choices change how the answer is written, never what is checked or what has to be said about limits, harms, money and safety.");
  return parts.join(" ");
}

/** Optional presentation text only; do not alter the canonical fields, receipts, or baseline result. */
export function withAnswerPreferencesBlock(result: CallToolResult, block: string | undefined, chatGpt = true): CallToolResult {
  if (block === undefined || result.isError === true) return result;
  const candidate = { ...result, content: [...result.content, guidanceText(block)] };
  const bytes = (value: CallToolResult) => clientResultBytes(value) + (chatGpt ? 0 :
    Math.max(0, Buffer.byteLength(JSON.stringify(guidanceStructuredContent(value) ?? {})) -
      Buffer.byteLength(JSON.stringify(value.structuredContent ?? {}))));
  if (bytes(candidate) <= MCP_RESULT_MAX_BYTES) return candidate;
  const fallback = { ...result, content: [...result.content, guidanceText("AskRigor could not include your preferences in this result.")] };
  return bytes(fallback) <= MCP_RESULT_MAX_BYTES ? fallback : result;
}
