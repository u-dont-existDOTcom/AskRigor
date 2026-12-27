import { AsyncLocalStorage } from "node:async_hooks";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { AUDIT_STEP_HEADINGS, AUDIT_STEP_INTRO } from "./audit-step-text.js";
import { MCP_RESULT_MAX_BYTES } from "./config.js";
import { CLAUDE_CODE_DEFAULT_RESULT_CHARACTERS } from "./result-size-limits.js";
import type { ResearchOperationHandler } from "./research-operation.js";
import { clientResultBytes, guidanceText, resultForClient } from "./tool-result.js";

export type AuditStepSet = "ten" | "three";
export type AuditStepMode = "off" | "page" | "form";

export interface AuditStepSetting {
  mode: AuditStepMode;
  set: AuditStepSet;
}

/** W200: the measurement kit starts separate closed processes. Never enable on the server.
 * No account, window, call input, request header or per-account cache entry controls this. */
export function auditStepSettingFromEnv(env: NodeJS.ProcessEnv = process.env): AuditStepSetting {
  const mode = env.ASKRIGOR_AUDIT_STEPS;
  const set = env.ASKRIGOR_AUDIT_STEPS_SET;
  if ((mode !== "form" && mode !== "page") || (set !== undefined && set !== "three")) {
    return { mode: "off", set: "ten" };
  }
  return { mode, set: set === "three" ? "three" : "ten" };
}

const THREE_HEADINGS = new Set([
  "denominators_crossover_attrition_and_missing_data",
  "outcomes_measurement_and_selective_reporting",
  "comparator_program_and_competence",
]);

/** Same authored strings in both places, and exactly the prescribed three when selected. */
export function auditStepText(set: AuditStepSet, mode: "form" | "page"): string {
  const lines: string[] = [AUDIT_STEP_INTRO];
  for (const [heading, steps] of Object.entries(AUDIT_STEP_HEADINGS)) {
    if (set === "three" && !THREE_HEADINGS.has(heading)) continue;
    if (mode === "form") lines.push(heading);
    lines.push(...(set === "three" ? steps.slice(0, 1) : steps));
  }
  return lines.join("\n");
}

export function auditStepDescription(name: string, description: string, setting: AuditStepSetting): string {
  if (setting.mode !== "form" || name !== "validate_study_method_audit") return description;
  const suffix = "\n\n" + auditStepText(setting.set, "form");
  // The reference list projects the current list, then may replace its description.
  return description.endsWith(suffix) ? description : description + suffix;
}

/** The transition is reported by the executor while it owns the cursor, not guessed from
 * an exhausted receipt (table-only continuations can report the same receipt again).
 * The flag belongs to one MCP page call only; it never enters a source or receipt. */
const endingPage = new AsyncLocalStorage<{ ended: boolean }>();

export function noteAuditStepTextEnd(wasExhausted: boolean, isExhausted: boolean): void {
  const state = endingPage.getStore();
  if (state && !wasExhausted && isExhausted) state.ended = true;
}

/** Run after all ordinary processing, including #871's notices and call recording.
 * Both projected views must fit their existing limits without displacing any original text. */
export function appendAuditStepPage(
  tool: string, result: CallToolResult, set: AuditStepSet,
): CallToolResult {
  if (result.isError === true || result.structuredContent?.status !== "full_text_available" ||
      (result.structuredContent.coverage_receipt as { exhausted?: boolean } | undefined)?.exhausted !== true) return result;
  try {
    const candidate = { ...result, content: [...result.content, guidanceText(auditStepText(set, "page"))] };
    if (clientResultBytes(candidate, false) > MCP_RESULT_MAX_BYTES) return result;
    const projected = resultForClient(tool, candidate, false);
    const textChars = projected.content.reduce((n, block) => n + (block.type === "text" ? block.text.length : 0), 0);
    const structuredChars = JSON.stringify(projected.structuredContent).length;
    if (Math.max(textChars, structuredChars) > CLAUDE_CODE_DEFAULT_RESULT_CHARACTERS) return result;
    return candidate;
  } catch { return result; } // Optional measurement text may never interrupt reading.
}

export function withAuditStepsAtTextEnd(
  tool: string, execute: ResearchOperationHandler, setting: AuditStepSetting,
): ResearchOperationHandler {
  if (setting.mode !== "page" || (tool !== "acquire_open_full_text" && tool !== "continue_open_full_text")) return execute;
  return (input, extra) => endingPage.run({ ended: false }, async () => {
    const result = await execute(input, extra);
    return endingPage.getStore()?.ended ? appendAuditStepPage(tool, result, setting.set) : result;
  });
}
