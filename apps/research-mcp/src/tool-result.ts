import { fullTextReplyRemaining } from "@askrigor/sources";
import { AsyncLocalStorage } from "node:async_hooks";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import type { ProtocolName } from "@askrigor/protocol";
import type {
  ResearchCallRecordEntry, ResearchCallRecordStore, ResearchPlanDecision, ResearchPlanLane,
} from "@askrigor/evidence-repository";
import { withinDeadline } from "./deadline.js";
import { withAppToolAvailability } from "./app-tool-availability.js";
import type { ResearchOperationExtra } from "./research-operation.js";

export const INSPECT_REMINDER_WAIT_MS = 300;

export interface CallRecordingOptions {
  store: ResearchCallRecordStore;
  awaitInspectWrite?: boolean;
  accountKeyForCall: (extra: unknown) => string | undefined;
  actionForCall: (tool: string, input: unknown) => string | null;
  route: ResearchCallRecordEntry["route"];
}

const pendingCallWrites = new WeakMap<ResearchCallRecordStore, Set<Promise<void>>>();

/** Test/closeout seam: wait for background writes to this store without changing request-path timing. */
export async function waitForPendingCallRecords(store: ResearchCallRecordStore): Promise<void> {
  const pending = pendingCallWrites.get(store);
  while (pending !== undefined && pending.size > 0) await Promise.all([...pending]);
}

function enqueueCallRecord(store: ResearchCallRecordStore, entry: ResearchCallRecordEntry): Promise<void> {
  let pending = pendingCallWrites.get(store);
  if (pending === undefined) {
    pending = new Set();
    pendingCallWrites.set(store, pending);
  }
  // The queued work captures only the disclosed entry, never the input, result, extra, or exception.
  const write = Promise.resolve().then(() => store.record(entry)).catch(() => undefined);
  pending.add(write);
  void write.then(() => pending.delete(write));
  return write;
}

/** plan_research's decision in its own result (researchMenu.next), when it is one of the two fixed values. */
function planDecisionOf(structured: unknown): ResearchPlanDecision | undefined {
  const menu = structured !== null && typeof structured === "object"
    ? (structured as Record<string, unknown>).researchMenu : undefined;
  const next = menu !== null && typeof menu === "object" ? (menu as Record<string, unknown>).next : undefined;
  return next === "ask" || next === "go_on" ? next : undefined;
}

/**
 * The lane AskRigor's own plan gave a register_plain_answer call, in its own result (research_plan.lane, with
 * research_plan.source askrigor_planning_call), when it is one of the three fixed values (owner answer 302; migration
 * 0035, planNext's twin).
 */
function planLaneOf(structured: unknown): ResearchPlanLane | undefined {
  const plan = structured !== null && typeof structured === "object"
    ? (structured as Record<string, unknown>).research_plan : undefined;
  if (plan === null || typeof plan !== "object") return undefined;
  const { source, lane } = plan as Record<string, unknown>;
  return source === "askrigor_planning_call" && (lane === "research" || lane === "light" || lane === "aside")
    ? lane : undefined;
}

function startCallRecord(tool: string, input: unknown, extra: unknown, recording?: CallRecordingOptions) {
  if (recording === undefined) return undefined;
  try {
    const receivedAt = new Date();
    const started = performance.now();
    const request = extra as ResearchOperationExtra | undefined;
    if (request?.surface === "action") return undefined;
    const accountKey = recording.accountKeyForCall(extra);
    if (accountKey === undefined) return undefined;
    const action = recording.actionForCall(tool, input);
    const base = {
      accountKey, receivedAt, tool, action,
      route: recording.route, chatgpt: isChatGptCall(extra),
    };
    return (result: CallToolResult | undefined) => {
      try {
        let code: string | null = null;
        const outcome = result === undefined ? "failed" : result.isError === true ? "refused" : "answered";
        if (outcome === "refused") {
          const structured = result!.structuredContent;
          const error = structured?.error;
          const nested = error !== null && typeof error === "object" ? (error as Record<string, unknown>).code : undefined;
          code = [nested, structured?.code].find((value): value is string =>
            typeof value === "string" && /^[a-z][a-z0-9_]{0,63}$/u.test(value)) ?? "other";
        }
        // Owner answer 289a: an answered plan_research call also keeps the decision AskRigor's own result made, one of
        // two fixed values read from its structured content, never anything the person or the AI wrote.
        const planNext = outcome === "answered" && tool === "manage_research_access" && action === "plan_research"
          ? planDecisionOf(result!.structuredContent) : undefined;
        // And its twin: an answered register_plain_answer call keeps the lane AskRigor's own plan gave it, when it made one.
        const planLane = outcome === "answered" && tool === "manage_research_access" &&
          action === "register_plain_answer" ? planLaneOf(result!.structuredContent) : undefined;
        const write = enqueueCallRecord(recording.store, { ...base, outcome, code,
          durationMs: Math.min(86_400_000, Math.max(0, Math.round(performance.now() - started))),
          ...(planNext === undefined ? {} : { planNext }), ...(planLane === undefined ? {} : { planLane }) });
        // Give the pending inspect record a head start before the next call looks for it.
        if (recording.awaitInspectWrite && tool === "manage_research_access" && action === "inspect") return write;
      } catch { /* A call record must never affect a tool result or emit a log. */ }
    };
  } catch { return undefined; }
}

/*
 * Lesson #59 (7 Nov 2026): some MCP clients give the model only a result's content text, never its structuredContent
 * (a Claude agent harness did), so a payload kept only in structuredContent never reached the AI there: the protocol,
 * its index, PubMed records, full-text pages. Every MCP tool result therefore also carries its payload as text, as the
 * MCP specification asks of a tool that returns structured content, after the summary it already had. ChatGPT is the
 * exception: it shows the model both (OpenAI's Apps SDK reference), so the copy would only cost its context.
 */

/** ChatGPT's client hints in a call's _meta all start so (openai/locale, openai/userAgent, openai/subject and others). */
const CHATGPT_META_KEY_PREFIX = "openai/";
/** The HTTP User-Agent developers report for ChatGPT's MCP connector ("openai-mcp/1.0.0"); OpenAI documents none. */
const CHATGPT_USER_AGENT_PREFIX = "openai-mcp/";
/** The tool whose page result carries the protocol's exact bytes, which go in the text raw rather than as JSON. */
const PROTOCOL_PAGE_TOOL = "load_protocol";

/** The tool whose register_plain_answer result may carry HRP's core (owner answer 412a, hrp-core.ts). */
const HRP_CORE_TOOL = "manage_research_access";

/** load_protocol's page summary, where the client reads text: says where the bytes are. */
export const PROTOCOL_PAGE_IN_TEXT = " This page's exact canonical bytes are the last text block of this result, " +
  "unchanged; the block before it gives the result's other fields as JSON.";
/** load_protocol's page summary for ChatGPT, whose text carries no copy: says where the bytes are instead. */
export const PROTOCOL_PAGE_IN_STRUCTURED_CONTENT = " This page's exact canonical bytes are in this result's " +
  "structuredContent, in its text field, not in this text.";

/**
 * Whether a call comes from ChatGPT, read from exact structural signals of that one call: a key of its _meta that
 * starts with "openai/", or an HTTP User-Agent that starts with "openai-mcp/". Only the key names and the header are
 * read, in memory, for this call; neither is logged, stored or returned (docs/privacy-data-map.md). The server keeps
 * no session, so the initialize request's client name is never seen beside a tool call. A call with neither signal is
 * not ChatGPT's: it gets the payload in its text, as a copy costs tokens where a missing payload breaks research.
 */
export function isChatGptCall(extra: unknown): boolean {
  if (extra === null || typeof extra !== "object") return false;
  const { _meta: meta, requestInfo } = extra as { _meta?: unknown; requestInfo?: { headers?: unknown } };
  if (meta !== null && typeof meta === "object" &&
      Object.keys(meta).some((key) => key.startsWith(CHATGPT_META_KEY_PREFIX))) return true;
  const headers = requestInfo?.headers;
  if (headers === null || typeof headers !== "object") return false;
  const agent = (headers as Record<string, unknown>)["user-agent"];
  const value = Array.isArray(agent) ? agent[0] : agent;
  return typeof value === "string" && value.startsWith(CHATGPT_USER_AGENT_PREFIX);
}

/** A text block's explicitly declared, server-authored directions. No wire metadata, no
 * string matching against user/provider content to decide what is guidance. A declaration
 * may cover a whole block or only the exact directions in a mixed summary. */
const declaredGuidance = new WeakMap<object, readonly string[]>();
// A request-local declaration for authored directions composed into mixed text.
const guidanceScope = new AsyncLocalStorage<{ parts: Map<string, string>; chatGpt: boolean; tool: string }>();
export function guidancePart<T extends string | undefined>(value: T, delivery?: string): T {
  if (value?.trim()) guidanceScope.getStore()?.parts.set(value.trim(), delivery?.trim() ?? value.trim());
  return value;
}
/** A heading in the original text introduces a value that is already structured.
 * Name that field in the structured-only direction, never duplicate its value. */
export function guidanceField<T extends string>(heading: T, field: string): T {
  return guidancePart(heading, heading.trim() + " `" + field + "`.");
}
export const DELIVERY_GUIDANCE_FIELD = "ai_guidance";

export function guidanceText(text: string, ...directions: (string | undefined)[]): { type: "text"; text: string } {
  const block = { type: "text" as const, text };
  declaredGuidance.set(block, directions.length === 0 ? [text] : directions.filter((value): value is string => !!value));
  return block;
}

/** Add declarations to a mixed result without changing even one byte of its existing text. */
export function withGuidance(result: CallToolResult, ...directions: (string | undefined)[]): CallToolResult {
  const content = result.content.map(block => {
    if (block.type !== "text") return block;
    const found = directions.filter((value): value is string => !!value && block.text.includes(value.trim()));
    if (!found.length) return block;
    return guidanceText(block.text, ...(declaredGuidance.get(block) ?? []), ...found);
  });
  return { ...result, content };
}

/** Observe the original result and matching source declarations at the real delivery boundary.
 * Used by the deterministic inventory test; no observation or extra allocation on normal calls. */
type GuidanceInventoryObserver = (tool: string, result: CallToolResult, declared: readonly string[]) => void;
const inventoryObserver = new AsyncLocalStorage<GuidanceInventoryObserver>();
export function withGuidanceInventory<T>(observe: GuidanceInventoryObserver, call: () => T): T {
  return inventoryObserver.run(observe, call);
}
function matchingDeclarations(result: CallToolResult): string[] {
  return result.content.flatMap(block => block.type !== "text" ? [] :
    [...new Set([...(declaredGuidance.get(block) ?? []), ...(guidanceScope.getStore()?.parts.keys() ?? [])])]
      .map(value => value.trim()).filter(value => value && block.text.includes(value)));
}

/** Closed paths whose producers write directions, not source/caller/editorial data.
 * Never infer guidance from a field name, recurse into data, or add a path just because
 * a fixture happens to repeat the words. Keep the inventory audit beside this list.
 * hrp_core.text is specifically the server's canonical instruction bytes, not a paper's text. */
export const SERVER_DIRECTION_PATHS = [
  "next_step", "connection.next_step", "settings_guidance", "plain_answer_request", "selection_guide",
  "full_text_guidance", "audit_limits_guidance", "costly_choice_guidance", "decision_map_guidance",
  "recovery_guidance", "atlas_classification_guidance", "research_record_guidance",
  "repair_plan.guidance", "what_stops.text", "research_dossier_request.instruction",
  "research_dossier_request.guards", "research_dossier_request.shape",
  "research_request_offer.instructions", "traditions.guidance", "claimSourcePage.guidance",
  "sense_check.instruction", "own_ai_planner.instruction", "hrp_core.text",
  "full_research.next_step",
] as const;

// These additional paths are authored by these exact tool producers. For the
// arrays, * means direct string elements only, never a recursive data walk.
/** W152: recovery authored only on internal source-call failures, not provider data or input refusals. */
export const SOURCE_FAILURE_GUIDANCE_FIELD = "source_failure_guidance";
const TOOL_DIRECTION_PATHS: Readonly<Record<string, readonly string[]>> = {
  search_pubmed: [SOURCE_FAILURE_GUIDANCE_FIELD],
  fetch_pubmed_record: [SOURCE_FAILURE_GUIDANCE_FIELD],
  search_europe_pmc: [SOURCE_FAILURE_GUIDANCE_FIELD], // includes OpenAlex
  search_clinical_trials: [SOURCE_FAILURE_GUIDANCE_FIELD],
  fetch_clinical_trial: [SOURCE_FAILURE_GUIDANCE_FIELD],
  resolve_doi: [SOURCE_FAILURE_GUIDANCE_FIELD],
  check_retraction_status: [SOURCE_FAILURE_GUIDANCE_FIELD],
  search_youtube: [SOURCE_FAILURE_GUIDANCE_FIELD],
  get_youtube_video: [SOURCE_FAILURE_GUIDANCE_FIELD],
  // W146: these four producers write the directions themselves; text in
  // targeted_comments.matches and the caller's words are not directions.
  get_youtube_comments: [SOURCE_FAILURE_GUIDANCE_FIELD, "comment_reading_guidance"],
  search_youtube_comments: [SOURCE_FAILURE_GUIDANCE_FIELD, "comment_reading_guidance"],
  audit_youtube_community: ["comment_reading_guidance"],
  audit_youtube_video_community: ["comment_reading_guidance", "targeted_comments.guidance", "targeted_comments.note"],
  finalize_research: ["notes.*", "next_steps.*", "findings_card.problems.*", "panel_answer.guidance", "full_research_next.next_step", "publication_notice_guidance"],
  acquire_open_full_text: ["access_boundary"],
  continue_open_full_text: ["access_boundary"],
  search_research_frontiers: ["limitations.*"],
};
// W92's acquisition/completion picture directions use full_text_guidance above.
// A successful picture handoff uses explicitly declared text -> ai_guidance
// (DELIVERY_GUIDANCE_FIELD), not a source path that can suppress its own delivery.
export function serverDirectionPaths(tool?: string): readonly string[] {
  return [...SERVER_DIRECTION_PATHS, ...(tool !== undefined && Object.hasOwn(TOOL_DIRECTION_PATHS, tool) ? TOOL_DIRECTION_PATHS[tool]! : [])];
}

export function serverDirectionValues(structured: unknown, tool = guidanceScope.getStore()?.tool): string[] {
  return serverDirectionPaths(tool).flatMap(path => {
    const keys = path.split(".");
    const array = keys.at(-1) === "*";
    if (array) keys.pop();
    const value = keys.reduce<unknown>((parent, key) =>
      parent !== null && typeof parent === "object" && !Array.isArray(parent) && Object.hasOwn(parent, key)
        ? (parent as Record<string, unknown>)[key] : undefined, structured);
    if (array) return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
    return typeof value === "string" ? [value] : [];
  });
}

/** The only comparison is exact presence of a declared sentence in an authored direction field.
 * Never segment arbitrary source or user text. */
const sentences = new Intl.Segmenter("en", { granularity: "sentence" });
function missingGuidance(result: CallToolResult, tool?: string): string[] {
  const values = serverDirectionValues(result.structuredContent, tool);
  const missing: string[] = [];
  for (const block of result.content) {
    if (block.type !== "text") continue;
    for (const [declared, delivery] of new Map([...(declaredGuidance.get(block) ?? []).map(value => [value.trim(), value.trim()] as const), ...(guidanceScope.getStore()?.parts ?? [])])) {
      const text = declared.trim();
      // A decorator can remove or replace a block. Only deliver a direction that
      // actually stands in the text, not one from an earlier state of the result.
      if (!text || !block.text.includes(text)) continue;
      const already = (part: string) => values.some(value => value.includes(part)) ||
        missing.some(value => value.includes(part));
      if (already(text)) continue;
      if (delivery !== text) {
        if (!already(delivery)) missing.push(delivery);
        continue;
      }
      const parts = [...sentences.segment(text)].map(({ segment }) => segment.trim()).filter(Boolean);
      const newParts = parts.filter(part => !already(part));
      if (newParts.length === parts.length) missing.push(text);
      else missing.push(...newParts);
    }
  }
  return missing;
}

export function guidanceStructuredContent(result: CallToolResult, tool?: string): CallToolResult["structuredContent"] {
  if (result.isError === true) return result.structuredContent;
  const guidance = missingGuidance(result, tool);
  if (!guidance.length) return result.structuredContent;
  return { ...result.structuredContent, [DELIVERY_GUIDANCE_FIELD]: guidance };
}

/** Delivery-only fields must not add a second stored copy to either private history. */
export function withoutDeliveryGuidance(value: unknown): unknown {
  if (value === null || typeof value !== "object") return value;
  const result = value as Record<string, unknown>;
  const structured = result.structuredContent;
  if (structured === null || typeof structured !== "object" || !Object.hasOwn(structured, DELIVERY_GUIDANCE_FIELD)) return value;
  const { [DELIVERY_GUIDANCE_FIELD]: _guidance, ...fields } = structured as Record<string, unknown>;
  return { ...result, structuredContent: Object.keys(fields).length ? fields : undefined };
}

export function withoutGuidanceField(value: Record<string, unknown>): Record<string, unknown> {
  const { [DELIVERY_GUIDANCE_FIELD]: _guidance, ...fields } = value;
  return fields;
}

/**
 * The result as this client receives it. For ChatGPT, the result as the tool built it, with one sentence added to a
 * protocol page's summary saying the bytes are in structuredContent. For every other client, the same content blocks
 * first, then the payload as text: for a protocol page, the result's other fields as JSON and then the page's exact
 * canonical bytes, raw, so a client that reads only text can hash them against scope_sha256; for a registration that
 * hands over HRP's core (owner answer 412a), the same with the core's bytes; for every other result with structured
 * content, error results included, its JSON. Canonical structured fields are never changed; missing explicitly declared guidance is delivered separately.
 */
export function resultForClient(tool: string, result: CallToolResult, chatGpt: boolean): CallToolResult {
  return withAppToolAvailability(packResultForClient(tool, result, chatGpt));
}

function packResultForClient(tool: string, result: CallToolResult, chatGpt: boolean): CallToolResult {
  const structured = result.structuredContent;
  const protocolPage = tool === PROTOCOL_PAGE_TOOL && result.isError !== true && structured?.ok === true &&
    typeof structured.text === "string";
  if (chatGpt) {
    return protocolPage ? { ...result, content: withSummarySentence(result.content, PROTOCOL_PAGE_IN_STRUCTURED_CONTENT) }
      : result;
  }
  const delivered = guidanceStructuredContent(result, tool);
  const packed = delivered === structured ? result : { ...result, structuredContent: delivered };
  // Keep the original JSON mirror: every added direction is already in the
  // original text. This prevents duplicate guidance in the text-only view.
  if (structured === undefined || structured === null) return packed;
  const core = tool === HRP_CORE_TOOL && result.isError !== true ? structured.hrp_core : undefined;
  if (core !== null && typeof core === "object" && typeof (core as Record<string, unknown>).text === "string") {
    const { text, ...fields } = core as { text: string } & Record<string, unknown>;
    return { ...packed, content: [...result.content, { type: "text", text: JSON.stringify({ ...structured, hrp_core: fields }) },
      { type: "text", text }] };
  }
  if (!protocolPage) {
    return { ...packed, content: [...result.content, { type: "text", text: JSON.stringify(structured) }] };
  }
  const { text, ...fields } = structured as { text: string } & Record<string, unknown>;
  return {
    ...packed,
    content: [
      ...withSummarySentence(result.content, PROTOCOL_PAGE_IN_TEXT),
      { type: "text", text: JSON.stringify(fields) },
      { type: "text", text }
    ]
  };
}

/**
 * What a result costs the client that reads the most of it (the review of 12 Nov 2026): its text, and the JSON copy of
 * its structured content that resultForClient adds for a client that reads only text. A client that reads the
 * structured content alone, as Claude Code does, reads less.
 */
export function clientResultBytes(result: CallToolResult, chatGpt = guidanceScope.getStore()?.chatGpt ?? true): number {
  // Include the same app-availability direction used at delivery when deciding
  // how much optional result text fits. Full-catalog clients get the old bytes.
  const structured = chatGpt ? result.structuredContent : guidanceStructuredContent(result);
  const delivered = withAppToolAvailability(structured === result.structuredContent ? result : { ...result, structuredContent: structured });
  const text = delivered.content.reduce((sum, block) => sum + (block.type === "text" ? Buffer.byteLength(block.text, "utf8") : 0), 0);
  return text + (delivered.structuredContent === undefined ? 0 : Buffer.byteLength(JSON.stringify(delivered.structuredContent), "utf8"));
}

/** The content with a sentence added to its first text block, the summary. */
function withSummarySentence(content: CallToolResult["content"], sentence: string): CallToolResult["content"] {
  const index = content.findIndex((block) => block.type === "text");
  if (index < 0) return [{ type: "text", text: sentence.trimStart() }, ...content];
  return content.map((block, position) =>
    position === index && block.type === "text" ? { ...block, text: `${block.text}${sentence}` } : block);
}

/** Wraps one tool's MCP handler so each result reaches the calling client as resultForClient shapes it. */
export function withCallRecord<Input, Extra>(
  tool: string,
  execute: (input: Input, extra?: Extra) => Promise<CallToolResult>,
  recording?: CallRecordingOptions,
): (input: Input, extra?: Extra) => Promise<CallToolResult> {
  return async (input, extra) => {
    const finish = startCallRecord(tool, input, extra, recording);
    let result: CallToolResult;
    try {
      result = await execute(input, extra);
    } catch (error) {
      finish?.(undefined);
      throw error;
    }
    const inspectWrite = finish?.(result);
    if (inspectWrite !== undefined) await withinDeadline(inspectWrite, tool === "acquire_open_full_text" ? Math.min(INSPECT_REMINDER_WAIT_MS, fullTextReplyRemaining() ?? INSPECT_REMINDER_WAIT_MS) : INSPECT_REMINDER_WAIT_MS, undefined);
    return result;
  };
}

export function forTextClients<Input, Extra>(
  tool: string,
  execute: (input: Input, extra?: Extra) => Promise<CallToolResult>,
  recording?: CallRecordingOptions,
): (input: Input, extra?: Extra) => Promise<CallToolResult> {
  const recorded = withCallRecord(tool, execute, recording);
  return async (input, extra) => guidanceScope.run({ parts: new Map(), chatGpt: isChatGptCall(extra), tool }, async () => {
    const raw = await recorded(input, extra);
    const observe = inventoryObserver.getStore();
    if (observe !== undefined) observe(tool, raw, matchingDeclarations(raw));
    return resultForClient(tool, raw, isChatGptCall(extra));
  });
}

export function successfulToolResult(
  text: string,
  structuredContent: Record<string, unknown>,
  ...guidance: (string | undefined)[]
): CallToolResult {
  return {
    content: [guidanceText(text, ...(guidance.length ? guidance : [undefined]))],
    structuredContent
  };
}

export function protocolRequestError(
  protocol: ProtocolName,
  code: string,
  message: string
): CallToolResult {
  return {
    content: [{ type: "text", text: `Protocol request failed: ${message}` }],
    structuredContent: { ok: false, protocol, error: { code, message } },
    isError: true
  };
}

export function protocolErrorResult(
  protocol: ProtocolName,
  error: unknown
): CallToolResult {
  const message = error instanceof Error ? error.message : "Unknown protocol error";

  return {
    content: [
      {
        type: "text",
        text: `Protocol operation failed: ${message}`
      }
    ],
    structuredContent: {
      ok: false,
      protocol,
      error: {
        code: "protocol_error",
        message
      }
    },
    isError: true
  };
}
