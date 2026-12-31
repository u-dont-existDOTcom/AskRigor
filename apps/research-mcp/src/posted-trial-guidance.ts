import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { MCP_RESULT_MAX_BYTES, RESEARCH_ACTION_RESPONSE_MAX_BYTES } from "./config.js";
import { CLAUDE_CODE_DEFAULT_RESULT_CHARACTERS } from "./result-size-limits.js";
import { clientResultBytes, guidanceText, resultForClient } from "./tool-result.js";

export const POSTED_TRIAL_SEARCH_POINTER = "If a trial marked has_results: true tested what the question asks and group results are needed, open it with fetch_clinical_trial for the sponsor's posted benefits, side effects by severity, serious events and deaths in each group where reported; don't count its record and paper as two studies.";

// Do not make a previously fitting reply cross a limit; do not suppress the hint solely
// because an ordinary reply was already larger. Gemini has a strict wire budget.
const staysWithinOrAlreadyOver = (before: number, after: number, limit: number) => before > limit || after <= limit;

const object = (v: unknown): Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : {};

/** Only exact, complete IDs in source text actually delivered on this page; no reassembly across blocks. */
export function postedTrialPagePointer(body: Record<string, unknown>): string | undefined {
  if (body.status !== "full_text_available" || !Array.isArray(body.blocks)) return undefined;
  const ids = new Set<string>();
  for (const b of body.blocks) {
    const block = object(b);
    const texts = [...(Array.isArray(block.section_path) ? block.section_path : []), block.text];
    for (const text of texts) {
      if (typeof text !== "string") continue;
      for (const m of text.matchAll(/(?<![\p{L}\p{N}_])NCT\d{8}(?![\p{L}\p{N}_])/giu)) ids.add(m[0].toUpperCase());
    }
  }
  if (!ids.size) return undefined;
  const shown = [...ids].slice(0, 2).join(", ");
  const others = ids.size > 2 ? ` and ${ids.size - 2} other trial number(s)` : "";
  return `This page names ${shown}${others}; if a trial tested what the question asks and group results are needed, fetch_clinical_trial by its number may show each group's posted counts, not a second study if its paper reports the same trial.`;
}

/** Public Action full-text path: append only after the existing page is built. */
export function postedTrialActionPage<T extends object>(body: T, enabled: boolean): T & { trial_results_guidance?: string } {
  if (!enabled) return body;
  const pointer = postedTrialPagePointer(body as Record<string, unknown>);
  if (pointer === undefined) return body;
  const candidate = { ...body, trial_results_guidance: pointer };
  return staysWithinOrAlreadyOver(Buffer.byteLength(JSON.stringify(body), "utf8"),
    Buffer.byteLength(JSON.stringify(candidate), "utf8"), RESEARCH_ACTION_RESPONSE_MAX_BYTES) ? candidate : body;
}

/** The optional direction never refits or alters source blocks, receipts, rows or historical replies. */
export function withPostedTrialPointer(
  tool: "search_clinical_trials" | "acquire_open_full_text" | "continue_open_full_text",
  result: CallToolResult, enabled: boolean,
  options: { action?: boolean; strictBytes?: boolean; extraBytes?: (candidate: CallToolResult) => number } = {}
): CallToolResult {
  if (!enabled || result.isError === true || result.structuredContent === undefined) return result;
  const body = result.structuredContent;
  const search = tool === "search_clinical_trials";
  const pointer = search
    ? Array.isArray(body.data) && body.data.some(row => object(row).has_results === true) ? POSTED_TRIAL_SEARCH_POINTER : undefined
    : postedTrialPagePointer(body);
  if (pointer === undefined) return result;
  const structuredContent = search
    ? options.action ? { ...body, ai_guidance: [...(Array.isArray(body.ai_guidance) ? body.ai_guidance : []), pointer] } : body
    : { ...body, full_text_guidance: [body.full_text_guidance, pointer].filter(v => typeof v === "string" && v.length).join(" ") };
  const candidate = { ...result, structuredContent, content: [...result.content, guidanceText(pointer)] };
  // Test each limit independently against the reply without the optional sentence.
  const chars = (r: CallToolResult) => resultForClient(tool, r, false).content.reduce((n, block) =>
    n + (block.type === "text" ? block.text.length : 0), 0);
  const byteFits = (chatGpt: boolean) => {
    const after = clientResultBytes(candidate, chatGpt);
    return options.strictBytes || options.extraBytes !== undefined ? after <= MCP_RESULT_MAX_BYTES
      : staysWithinOrAlreadyOver(clientResultBytes(result, chatGpt), after, MCP_RESULT_MAX_BYTES);
  };
  const fits = options.action
    ? staysWithinOrAlreadyOver(Buffer.byteLength(JSON.stringify(body), "utf8"),
      Buffer.byteLength(JSON.stringify(structuredContent), "utf8"), RESEARCH_ACTION_RESPONSE_MAX_BYTES)
    : byteFits(true) && byteFits(false) &&
      staysWithinOrAlreadyOver(chars(result), chars(candidate), CLAUDE_CODE_DEFAULT_RESULT_CHARACTERS) &&
      (options.extraBytes === undefined || options.extraBytes(candidate) <= MCP_RESULT_MAX_BYTES);
  return fits ? candidate : result;
}
