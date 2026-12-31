import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { parseAst } from "rolldown/parseAst";
import type { Node } from "@oxc-project/types";
import { expect, it, vi } from "vitest";
import { z } from "zod";
import { RESEARCH_OPERATIONS } from "../apps/research-mcp/src/register-tools.js";
import { laterInputShape, finalizeResearchLaterShape } from "../apps/research-mcp/src/later-inputs.js";
import { carriedStateSchema } from "../apps/research-mcp/src/carried-state.js";
import { finalizeResearchRuntimeInputSchema, CLOSING_COMPARISON_LATER_INPUTS } from "../apps/research-mcp/src/research-finalization-gate.js";
import { RESEARCH_RECEIPT_KINDS, issueResearchReceipt } from "../apps/research-mcp/src/research-receipts.js";
import { GEMINI_RUN_TOOLS } from "../apps/research-mcp/src/gemini-run-receipts.js";
import { researchStorageInventory, retiredResearchStorageInventory, receiptStorageDecisions, geminiReceiptStorageDecisions, storageDecisionEntries, candidateRowAuthoredPositions, recordingAuthoredFields, type StorageFields, type StorageDecision } from "../packages/evidence-repository/src/research-storage-inventory.js";
import { callerCandidateListSchema } from "../apps/research-mcp/src/caller-candidate-list.js";
import * as wholeValueNet from "../packages/evidence-repository/src/research-storage-whole-value.js";
import { storedResearchQuestion } from "../packages/evidence-repository/src/research-record.js";
import { researchInputFingerprint } from "../packages/evidence-repository/src/research-input-fingerprint.js";
import { EXTRACT_YOUTUBE_VIDEO_CLAIMS } from "../apps/research-mcp/src/gemini-video-tool.js";
import { createResearchActionRoutes } from "../apps/research-mcp/src/actions/research-routes.js";
import { createActionOnlyResearchRoutes } from "../apps/research-mcp/src/actions/youtube-transcript-route.js";
import {
  isOmittedYoutubeResult, isYoutubeResearchTool, storedResearchArguments, storedResearchResult,
} from "../packages/evidence-repository/src/research-stored-result.js";

// Inspect call expressions, not mentions in descriptions or guidance. A new neutral-named
// registration that calls one of these providers/adapters must obey the storage policy too.
const providerCalls = new Set([
  "searchYoutube", "getYoutubeVideo", "getYoutubeComments", "searchYoutubeComments",
  "surveyYoutubeCommunity", "auditYoutubeCommunity", "auditYoutubeVideoCommunity", "extractYoutubeVideoClaims",
  "executeResumableAutomatedGeminiScout", "lookUpScoutTitles", "callerCandidateListResult",
]);

function syntaxTree(path: string) {
  return parseAst(readFileSync(new URL(path, import.meta.url), "utf8"), { lang: "ts" }, path);
}

function walk(node: Node, visit: (child: Node) => void): void {
  visit(node);
  for (const child of Object.values(node).flat()) {
    if (child && typeof child === "object" && "type" in child) walk(child as Node, visit);
  }
}

it("classifies registered MCP handlers that call a YouTube result producer", () => {
  const file = syntaxTree("../apps/research-mcp/src/register-tools.ts");
  const detected = new Set<string>();
  walk(file, (node) => {
    if (node.type !== "CallExpression" || node.callee.type !== "MemberExpression" ||
        node.callee.property.type !== "Identifier" || node.callee.property.name !== "registerTool") return;
    const [name, , handler] = node.arguments;
    if (!name || !handler) return;
    walk(handler, (part) => {
      if (part.type !== "CallExpression" || part.callee.type !== "Identifier" || !providerCalls.has(part.callee.name)) return;
      const tool = name.type === "Literal" ? String(name.value) :
        name.type === "Identifier" && name.name === "EXTRACT_YOUTUBE_VIDEO_CLAIMS" ? EXTRACT_YOUTUBE_VIDEO_CLAIMS : undefined;
      expect(tool, "resolve the new tool name at its registration").toBeDefined();
      expect(isYoutubeResearchTool(tool!), tool + " calls " + part.callee.name).toBe(true);
      detected.add(tool!);
    });
  });
  for (const { name } of RESEARCH_OPERATIONS) {
    if (name.includes("youtube")) expect(detected, name).toContain(name);
  }
});

it("classifies registered responses with YouTube provider envelopes, candidate packets or video metadata", () => {
  const contracts = [
    ...RESEARCH_OPERATIONS.map((op) => ({
      name: op.name, schema: z.toJSONSchema(op.runtimeOutputSchema, { unrepresentable: "any" }),
    })),
    ...[...createResearchActionRoutes(), ...createActionOnlyResearchRoutes()].map((route) => ({
      name: route.operationId, schema: route.responseSchemas[200],
    })),
  ];
  for (const { name, schema } of contracts) {
    const fields = (schema as { properties?: {
      provider?: { const?: string }; packet_name?: { const?: string }; video?: { properties?: object };
      title_lookup?: { properties?: object }; validation?: unknown;
    } } | undefined)?.properties;
    if (fields?.provider?.const === "youtube" ||
        fields?.packet_name?.const === "askrigor_gemini_youtube_candidate_validation" ||
        fields?.packet_name?.const === "askrigor_automated_gemini_youtube_scout" ||
        (fields?.validation && Object.hasOwn(fields.title_lookup?.properties ?? {}, "found")) ||
        Object.hasOwn(fields?.video?.properties ?? {}, "video_id") || name.includes("youtube")) {
      expect(isYoutubeResearchTool(name), name).toBe(true);
    }
  }
});

it("classifies controlled Actions whose handlers serve the evidence package or the final reader report", () => {
  const file = syntaxTree("../apps/research-mcp/src/actions/controlled-research-route.ts");
  const returningEvidence = new Set<string>();
  walk(file, (node) => {
    if (node.type !== "FunctionDeclaration" || !node.id || !node.body) return;
    const handler = node.id.name;
    for (const statement of node.body.body) {
      // Ignore nested declarations: the outer route factory itself never returns a worker payload.
      if (statement.type === "FunctionDeclaration") continue;
      walk(statement, (part) => {
        if (part.type === "CallExpression" && part.callee.type === "Identifier" &&
            ["projectWithWork", "evaluateResearchFinalization"].includes(part.callee.name)) returningEvidence.add(handler);
      });
    }
  });
  let routes = 0;
  walk(file, (node) => {
    if (node.type !== "CallExpression" || node.callee.type !== "Identifier" || node.callee.name !== "route") return;
    const [name, , , , handler] = node.arguments;
    if (name?.type !== "Literal" || typeof name.value !== "string" ||
        handler?.type !== "Identifier" || !returningEvidence.has(handler.name)) return;
    expect(isYoutubeResearchTool(name.value), name.value).toBe(true);
    routes++;
  });
  expect(routes).toBeGreaterThanOrEqual(2);
});

it("omits the whole result and carries a sanitized error code through repeated writes", () => {
  const provider = { content: [{ type: "text", text: "saffron-probe" }], structuredContent: { body: "saffron-probe" } };
  const marker = storedResearchResult("get_youtube_video", provider, "synthetic_provider_failure");
  expect(marker).toEqual({ omitted: "youtube_result", error_code: "synthetic_provider_failure" });
  expect(storedResearchResult("get_youtube_video", marker)).toEqual(marker);
  expect(isOmittedYoutubeResult(marker)).toBe(true);
  expect(storedResearchResult("get_youtube_video", provider, "private response words")).toEqual({ omitted: "youtube_result" });
  expect(storedResearchResult("get_youtube_video", { omitted: "youtube_result", text: "saffron-probe" }))
    .toEqual({ omitted: "youtube_result" });
  expect(storedResearchResult("read_forum_thread", provider)).toBe(provider);
});

// Inventory is checked against the actual runtime and four published catalogs.
 // A schema change must add a deliberate path decision; it cannot default to keep.
function leaves(schema: unknown, prefix = ""): string[] {
  if (!schema || typeof schema !== "object") return [prefix];
  const node = schema as { properties?: Record<string, unknown>; additionalProperties?: unknown;
    items?: unknown; anyOf?: unknown[]; oneOf?: unknown[]; allOf?: unknown[]; prefixItems?: unknown[]; $ref?: string };
  expect(node.$ref, "resolve schema refs before classifying leaves").toBeUndefined();
  const paths = Object.entries(node.properties ?? {}).flatMap(([k, v]) => leaves(v, prefix ? prefix + "." + k : k));
  if (node.additionalProperties && typeof node.additionalProperties === "object") paths.push(...leaves(node.additionalProperties, prefix + ".{key}"));
  for (const variant of [...node.anyOf ?? [], ...node.oneOf ?? [], ...node.allOf ?? []]) paths.push(...leaves(variant, prefix));
  if (Array.isArray(node.items)) paths.push(...node.items.flatMap((v, i) => leaves(v, prefix + "." + i)));
  else if (node.items && typeof node.items === "object") paths.push(...leaves(node.items, prefix + ".*"));
  paths.push(...(node.prefixItems ?? []).flatMap((v, i) => leaves(v, prefix + "." + i)));
  return paths.length ? paths : [prefix];
}

it("requires one storage decision for every declared input/output leaf in all four lists and runtime variants", () => {
  const actual = new Map<string, Set<string>>();
  function add(tool: string, direction: "input" | "output", schema: unknown, prefix = "") {
    const key = tool + ":" + direction;
    const paths = actual.get(key) ?? new Set<string>();
    for (const path of leaves(schema, prefix)) paths.add(path);
    actual.set(key, paths);
  }
  function later(tool: string, schema: unknown) {
    add(tool, "input", schema);
    add(tool, "input", schema, "later_inputs");
  }
  const json = (schema: z.ZodType) => z.toJSONSchema(schema, { unrepresentable: "any" });
  for (const catalog of ["mcp", "lean", "claude", "gemini"]) {
    const tools = JSON.parse(readFileSync(new URL("./fixtures/frozen-tool-lists/" + catalog + ".json", import.meta.url), "utf8"));
    for (const tool of tools) {
      add(tool.name, "input", tool.inputSchema);
      if (tool.outputSchema) add(tool.name, "output", tool.outputSchema);
    }
  }
  for (const op of RESEARCH_OPERATIONS) {
    add(op.name, "input", json(op.runtimeInputSchema));
    add(op.name, "output", json(op.runtimeOutputSchema));
    const late = laterInputShape(op.name);
    if (Object.keys(late).length) later(op.name, json(z.object(late)));
  }
  add("search_youtube", "input", json(callerCandidateListSchema), "candidate_list");
  add("search_youtube", "input", json(callerCandidateListSchema), "later_inputs.candidate_list");
  add("finalize_research", "input", json(finalizeResearchRuntimeInputSchema({ findingsLedger: true, closingComparison: true, evidenceMatch: true })));
  later("finalize_research", json(z.object(CLOSING_COMPARISON_LATER_INPUTS)));
  later("finalize_research", json(z.object(finalizeResearchLaterShape(true, true))));
  later("manage_research_access", json(z.object({learn_from_conversation:z.literal(true).optional()})));
  add("$carried_state", "input", json(carriedStateSchema));
  // Inventory covers the strict decoded carried_state itself; it has no receipt or protected typed field.
  expect(storageDecisionEntries(researchStorageInventory.$carried_state!.input).every(([, decision]) =>
    decision === "keep" || decision === "authored")).toBe(true);
  const errors: string[] = [];
  for (const [key, leaves] of actual) {
    const [tool, direction] = key.split(":") as [string, "input" | "output"];
    const declared = researchStorageInventory[tool]?.[direction] ?? {};
    const paths = storageDecisionEntries(declared).map(([path]) => path);
    errors.push(...authoredReasonErrors(declared.authored, key));
    if (new Set(paths).size !== paths.length) errors.push(key + ": duplicated decisions");
    for (const path of leaves) if (!paths.includes(path)) errors.push(key + ": no decision for " + path);
    for (const path of paths) if (!leaves.has(path)) errors.push(key + ": stale decision for " + path);
    if (direction === "output" && isYoutubeResearchTool(tool)) expect(Object.keys(declared)).toEqual(["omit_result"]);
  }
  // Retired classifications are separate and must never overlap a declared schema.
  let retired = 0;
  for (const [tool, directions] of Object.entries(retiredResearchStorageInventory)) {
    for (const direction of ["input", "output"] as const) {
      const key = tool + ":" + direction;
      const entries = storageDecisionEntries(directions[direction]);
      expect(actual.has(key), key).toBe(true);
      expect(new Set(entries.map(([path]) => path)).size, key).toBe(entries.length);
      errors.push(...authoredReasonErrors(directions[direction].authored, key + " retired"));
      for (const [path] of entries) {
        retired++;
        if (actual.get(key)?.has(path)) errors.push(key + ": retired path is active: " + path);
      }
    }
  }
  expect(retired).toBe(19);
  for (const tool of Object.keys(researchStorageInventory)) expect(actual.has(tool + ":input"), tool).toBe(true);
  errors.push(...authoredReasonErrors(recordingAuthoredFields, "recording metadata"),
    ...authoredReasonErrors(candidateRowAuthoredPositions, "candidate row"));
  expect(errors).toEqual([]);
  expect(Object.keys(receiptStorageDecisions).sort()).toEqual([...RESEARCH_RECEIPT_KINDS].sort());
  expect(Object.keys(geminiReceiptStorageDecisions).sort()).toEqual([...GEMINI_RUN_TOOLS].sort());
});

it("projects structured aliases, ordinary and Gemini YouTube receipts and result echoes, not free text", () => {
  const fp = researchInputFingerprint(Buffer.alloc(32, 19), "b".repeat(64));
  const id = "FakeVid1234", url = "https://www.youtube.com/watch?v=" + id;
  const query = "search " + url;
  const raw = { query, cursor: "synthetic-page", later_inputs: JSON.stringify({ channel_id: "UC" + "x".repeat(22),
    candidate_list: { candidate_rows: [[id, url, "caller title", ...Array(9).fill("caller words")]] }, research_note: query }) };
  const projected = storedResearchArguments("search_youtube", raw, undefined, fp) as typeof raw;
  expect(projected.query).toBe(query);
  expect(JSON.parse(projected.later_inputs).research_note).toBe(query);
  expect(JSON.parse(projected.later_inputs).candidate_list.candidate_rows[0].slice(0, 3)).toEqual([
    { fingerprint: fp("video_id", id) }, { fingerprint: fp("video_address", url) }, "caller title",
  ]);
  expect(projected.cursor).toEqual({ fingerprint: fp("page_marker", raw.cursor) });
  expect(storedResearchArguments("search_youtube", projected, undefined, fp)).toEqual(projected);
  expect(raw.cursor).toBe("synthetic-page");

  const ordinary = "rr1~youtube_search~video=" + id + "~123~" + "a".repeat(22);
  const literature = "rr1~literature_search~q=synthetic~123~" + "a".repeat(22);
  const gemini = "ar-ge1." + Buffer.from(JSON.stringify({ tool: "get_youtube_video", video: id })).toString("base64url") + "." + "a".repeat(43);
  const inputs = { receipts: [ordinary, gemini, literature, "rr1~youtube_search~partial"], named_target: { video_id: id }, answer_draft: query };
  const expected = { ...inputs, receipts: [{ fingerprint: fp("youtube_receipt", ordinary) }, { fingerprint: fp("youtube_receipt", gemini) },
    literature, { omitted: "youtube_input", kind: "youtube_receipt", reason: "incomplete_or_invalid" }],
    named_target: { video_id: { fingerprint: fp("video_id", id) } } };
  expect(storedResearchArguments("finalize_research", inputs, undefined, fp)).toEqual(expected);
  const result = { structuredContent: { arguments: inputs }, content: [{ type: "text", text: JSON.stringify({ arguments: inputs }) }] };
  const safe = storedResearchResult("finalize_research", result, undefined, fp);
  expect(safe).toEqual({ structuredContent: { arguments: expected }, content: [{ type: "text", text: JSON.stringify({ arguments: expected }) }] });
  expect(storedResearchResult("finalize_research", safe, undefined, fp)).toEqual(safe);
});

it("keeps the old same-depth storage privacy decisions for both raw input forms", () => {
  const fp = researchInputFingerprint(Buffer.alloc(32, 19), "b".repeat(64));
  const id = "FakeVid1234";
  const reason = "https://www.youtube.com/watch?v=" + id;
  const balance = { reason, sources: [{ id, side: "benefit" }] };
  const projectedBalance = { reason, sources: [{ id: { fingerprint: fp("video_id", id) }, side: "benefit" }] };
  expect(storedResearchArguments("finalize_research", { balance, later_inputs: { balance } }, undefined, fp))
    .toEqual({ balance: projectedBalance, later_inputs: { balance: projectedBalance } });
});

it("projects cross-tool typed sources, finalization outputs and signed receipts while retaining exact authored text", () => {
  const fp = researchInputFingerprint(Buffer.alloc(32, 19), "b".repeat(64));
  const id = "FakeVid1234", other = "OtherVid123", paper = "PMC12345678";
  const url = "https://www.youtube.com/watch?v=" + id;
  const prose = "I mentioned " + id + " and " + url + " in the answer.";
  const opts = { secret: "synthetic signing secret for the inventory test", now: () => new Date(123000) };
  const final = issueResearchReceipt("finalization", { nv: ["1." + other] }, opts);
  const plain = issueResearchReceipt("plain_answer", { source_first_id: url }, opts);
  const args = { answer_draft: prose, later_inputs: { findings_card: { findings: [{ sources: [id, paper], named_videos: [url], answer_quote: prose }] },
      plain_answer_comparison: [{ claim: prose, sources: [id, paper], source_sentence: prose }],
      source_lines: [{ source: id, sentence: prose }], balance: { sources: [{ id, side: "benefit" }] },
      evidence_match: [{ source_ids: [id, paper], chance: { source_ids: [id, paper] }, claim_quote: prose }],
      community_leads: [{ from: ["video:" + id, "https://example.invalid/forum"] }] }, receipts: [plain] };
  const safeArgs = storedResearchArguments("finalize_research", args, undefined, fp) as any;
  expect(safeArgs.answer_draft).toBe(prose);
  expect(safeArgs.later_inputs.findings_card.findings[0].sources).toEqual([{ fingerprint: fp("video_id", id) }, paper]);
  expect(safeArgs.later_inputs.plain_answer_comparison[0].sources).toEqual([{ fingerprint: fp("video_id", id) }, paper]);
  expect(safeArgs.later_inputs.plain_answer_comparison[0].source_sentence).toBe(prose);
  expect(safeArgs.later_inputs.source_lines[0]).toEqual({ source: { fingerprint: fp("video_id", id) }, sentence: prose });
  expect(safeArgs.later_inputs.balance.sources[0].id).toEqual({ fingerprint: fp("video_id", id) });
  expect(safeArgs.later_inputs.evidence_match[0].source_ids).toEqual([{ fingerprint: fp("video_id", id) }, paper]);
  expect(safeArgs.later_inputs.evidence_match[0].chance.source_ids).toEqual([{ fingerprint: fp("video_id", id) }, paper]);
  expect(safeArgs.later_inputs.community_leads[0].from[0]).toEqual({ fingerprint: fp("video_id", id) });
  expect(safeArgs.receipts).toEqual([{ fingerprint: fp("youtube_receipt", plain) }]);
  const saved = storedResearchArguments("save_research_findings", { findings_card: args.later_inputs.findings_card, finalization_receipt: final }, undefined, fp) as any;
  expect(saved.findings_card.findings[0].sources[1]).toBe(paper);
  expect(saved.finalization_receipt).toEqual({ fingerprint: fp("youtube_receipt", final) });
  const structuredContent = { community: { audited_videos: [id], material_videos: [id] },
    source_lines: [{ source: id, label: "Source " + id }],
    unwatched_videos: [{ video_id: id }], finalization_receipt: final,
    next_steps: ["Read " + other + " before checking " + id, prose, "Quoted: " + JSON.stringify(prose)] };
  const result = { structuredContent, content: [
    { type: "text", text: "Read " + other + " and " + id + "; " + prose },
    { type: "text", text: JSON.stringify(structuredContent) },
  ] };
  const projected = storedResearchResult("finalize_research", result, undefined, fp, args) as any;
  expect(projected.structuredContent.community.audited_videos).toEqual([{ fingerprint: fp("video_id", id) }]);
  expect(projected.structuredContent.unwatched_videos[0].video_id).toEqual({ fingerprint: fp("video_id", id) });
  expect(projected.structuredContent.source_lines[0]).toEqual({ source: { fingerprint: fp("video_id", id) }, label: "Source " + fp("video_id", id) });
  expect(projected.structuredContent.finalization_receipt).toEqual({ fingerprint: fp("youtube_receipt", final) });
  expect(projected.structuredContent.next_steps[0]).toBe("Read " + fp("video_id", other) + " before checking " + fp("video_id", id));
  expect(projected.structuredContent.next_steps[1]).toBe(prose);
  expect(projected.structuredContent.next_steps[2]).toBe("Quoted: " + JSON.stringify(prose));
  expect(projected.content[0].text).toBe("Read " + fp("video_id", other) + " and " + fp("video_id", id) + "; " + prose);
  expect(projected.content[1].text).toBe(JSON.stringify(projected.structuredContent));
  expect(storedResearchResult("finalize_research", projected, undefined, fp, args)).toEqual(projected);
  expect(result.structuredContent.community.audited_videos).toEqual([id]);
  const bytes = (value: unknown) => Buffer.byteLength(JSON.stringify(value));
  console.log("W142_STORAGE_BYTES " + JSON.stringify({
    finalization_arguments: {before:bytes(args),after:bytes(safeArgs)},
    finalization_result:{before:bytes(result),after:bytes(projected)}
  }));

});

it("retains panel metadata while scrubbing protected echoes in disclosures like other server text", () => {
  const fp = researchInputFingerprint(Buffer.alloc(32, 19), "b".repeat(64));
  const id = "FakeVid1234";
  const draft = "The checked draft.";
  const panel = { state: "checked", fingerprint: createHash("sha256").update(draft, "utf8").digest("hex"),
    checked_at: "2026-12-26T00:00:00Z", guidance: "A fixed direction.", disclosures: ["Source " + id, "A fixed disclosure."] };
  const structuredContent = { checked_answer: draft, community: { audited_videos: [id] }, panel_answer: panel };
  const result = { structuredContent, content: [{ type: "text", text: JSON.stringify(structuredContent) }] };
  const projected = storedResearchResult("finalize_research", result, undefined, fp, { answer_draft: draft });
  const expected = { ...structuredContent, community: { audited_videos: [{ fingerprint: fp("video_id", id) }] },
    panel_answer: { ...panel, disclosures: ["Source " + fp("video_id", id), "A fixed disclosure."] } };
  expect(projected).toEqual({ structuredContent: expected, content: [{ type: "text", text: JSON.stringify(expected) }] });
  expect(result.structuredContent.panel_answer.disclosures).toEqual(["Source " + id, "A fixed disclosure."]);
});

// Authored is a reasoned exception, not a catch-all for strings. This check also
// fails on an empty reason if a field is transferred out of keep.
function authoredReasonErrors(authored: Readonly<Record<string | number, string>> | undefined, where: string): string[] {
  return Object.entries(authored ?? {}).flatMap(([path, reason]) =>
    typeof reason === "string" && reason.trim().length > 0 ? [] : [where + "." + path + ": authored exception has no reason"]);
}

const probeId = "F18TestVid1";
const probeUrl = "https://www.youtube.com/watch?v=" + probeId;
const probeFingerprint = researchInputFingerprint(Buffer.alloc(32, 61), "d".repeat(64));
const protectedProbeReceipt = issueResearchReceipt("finalization", { nv: ["1." + probeId] },
  { secret: "invented inventory mutation test key", now: () => new Date(123000) });
const protectedGeminiReceipt = "ar-ge1." + Buffer.from(JSON.stringify({ tool: "get_youtube_video",
  sources: [{ ids: ["youtube:" + probeId] }] })).toString("base64url") + "." + "a".repeat(43);

type WholeProbe = { tool: string; direction: "input" | "output"; path: string; decision: StorageDecision; position?: number };
function probeFields(): WholeProbe[] {
  const probes: WholeProbe[] = [];
  for (const [tool, directions] of Object.entries(researchStorageInventory)) {
    for (const direction of ["input", "output"] as const) {
      for (const [path, decision] of storageDecisionEntries(directions[direction])) {
        if (decision === "candidate_row") {
          for (let pos = 0; pos < 12; pos++) probes.push({ tool, direction, path, position: pos,
            decision: candidateRowAuthoredPositions[pos]?.trim() ? "authored" : decision });
        } else probes.push({ tool, direction, path, decision });
      }
    }
    if (tool !== "$carried_state") for (const path of Object.keys(recordingAuthoredFields)) {
      if (!probes.some(probe => probe.tool === tool && probe.direction === "input" && probe.path === path)) {
        probes.push({ tool, direction: "input", path, decision: "authored" });
      }
    }
  }
  // The review's camelCase later alias is admitted through an open later_inputs map;
  // explicitly exercise it rather than only an invented dynamic key.
  probes.push({ tool: "submit_research_contribution", direction: "input", path: "later_inputs.finalizationReceipt", decision: "keep" });
  return probes;
}
function fixtureAt(path: string, value: string, position?: number): unknown {
  const parts = path ? path.split(".") : [];
  let result: unknown = value;
  for (let i = parts.length - 1; i >= 0; i--) {
    const part = parts[i]!;
    if (part === "*" || /^\d+$/u.test(part)) {
      const index = part === "*" ? i === parts.length - 1 ? position ?? 0 : 0 : Number(part);
      const arr: unknown[] = Array(index + 1).fill(null);
      arr[index] = result;
      result = arr;
    } else result = { [part === "{key}" ? "invented_map_key" : part]: result };
  }
  return result;
}
function projectedProbe(probe: WholeProbe, value: string): string {
  const raw = fixtureAt(probe.path, value, probe.position);
  const result = probe.direction === "input"
    ? storedResearchArguments(probe.tool, raw, undefined, probeFingerprint)
    // Include the real MCP JSON mirror as well as the structured output.
    : storedResearchResult(probe.tool, { structuredContent: raw,
        content: [{ type: "text", text: JSON.stringify(raw) }] }, undefined, probeFingerprint);
  return JSON.stringify(result);
}
function wholeProbeFailures(probes: WholeProbe[]): { errors: string[]; authored: number; input: number; output: number } {
  const errors: string[] = [];
  let authored = 0, input = 0, output = 0;
  for (const probe of probes) {
    const where = probe.tool + ":" + probe.direction + "." + probe.path +
      (probe.position === undefined ? "" : "[" + probe.position + "]");
    if (probe.direction === "input") input++; else output++;
    if (probe.decision === "authored") authored++;
    for (const receipt of [protectedProbeReceipt, protectedGeminiReceipt]) {
      const saved = projectedProbe(probe, receipt);
      if (saved.includes(receipt)) errors.push(where + ": retained protected receipt");
      else if (probe.decision !== "omit_result" && !saved.includes(probeFingerprint("youtube_receipt", receipt))) {
        errors.push(where + ": protected receipt was not fingerprinted as a receipt");
      }
    }
    const saved = projectedProbe(probe, probeUrl);
    if (probe.decision === "authored") {
      if (!saved.includes(probeUrl)) errors.push(where + ": lost authored address");
    } else if (saved.includes(probeUrl)) errors.push(where + ": retained address outside authored text");
    else if (probe.decision !== "omit_result" && !saved.includes(probeFingerprint("video_address", probeUrl))) {
      errors.push(where + ": whole address was not fingerprinted as an address");
    }
  }
  return { errors, authored, input, output };
}
function requireNoFailures(errors: string[]): void {
  if (errors.length) throw new Error(errors.join("\n"));
}

it("probes every declared leaf in both directions, including all string leaves, with whole receipts and a watch URL", () => {
  // A superset of string leaves intentionally exercises invalid calls too: those
  // arrive at storage even when the runtime schema refuses them. No valid string
  // leaf is exempt by type, and opaque frozen-list leaves are tested as well.
  const probes = probeFields();
  const { errors, authored, input, output } = wholeProbeFailures(probes);
  console.log("W137 whole-value net: " + input + " input, " + output + " output leaf probes; " +
    authored + " reasoned authored exceptions kept the address; no receipt exception.");
  requireNoFailures(errors);
});

it("rejects both requested mutations: removing the net and a keep-to-authored move without a reason", () => {
  // Disable the real shared classifier (no test-only branch in the projector),
  // then apply the same independent oracle to the three actual review escapes.
  const examples = probeFields().filter(probe => probe.direction === "input" && (
    probe.tool === "submit_research_contribution" && /(?:^|\.)finalizationReceipt$/u.test(probe.path) ||
    probe.tool === "finalize_research" && /(?:study_map\.studies\.\*\.source|textual_absences\.\*\.documents\.\*\.identifier)$/u.test(probe.path)));
  expect(examples.length).toBe(6);
  const spy = vi.spyOn(wholeValueNet, "wholeProtectedKind").mockReturnValue(undefined);
  try {
    const failures = wholeProbeFailures(examples).errors;
    expect(() => requireNoFailures(failures)).toThrow(/finalizationReceipt[^\n]*retained protected receipt/u);
    expect(failures.some(item => item.includes("study_map.studies.*.source: retained address"))).toBe(true);
    expect(failures.some(item => item.includes("textual_absences.*.documents.*.identifier: retained address"))).toBe(true);
    console.log("W137 mutation, net removed: " + failures.length + " detected violations across the six review paths.");
  } finally { spy.mockRestore(); }

  const original = researchStorageInventory.submit_research_contribution!.input;
  expect(original.keep).toContain("finalizationReceipt");
  const changed: StorageFields = { ...original, keep: original.keep!.filter(path => path !== "finalizationReceipt"),
    authored: { ...original.authored, finalizationReceipt: "" } };
  const missing = authoredReasonErrors(changed.authored, "submit_research_contribution:input");
  expect(() => requireNoFailures(missing)).toThrow("finalizationReceipt: authored exception has no reason");
  expect(storageDecisionEntries(changed)).toContainEqual(["finalizationReceipt", "keep"]);
  console.log("W137 mutation, unexplained authored field: " + missing[0]);
});

it("protects only whole values, preserves authored echoes and bare IDs, and covers record display titles", () => {
  const fp = probeFingerprint, url = probeUrl, receipt = protectedProbeReceipt;
  const words = "Search " + url + " and mention " + receipt + " in these words.";
  const args = { query: url, later_inputs: { research_note: url, unknown: receipt }, unknown: probeId };
  expect(storedResearchArguments("search_pubmed", args, undefined, fp)).toEqual({
    ...args, later_inputs: { research_note: url, unknown: { fingerprint: fp("youtube_receipt", receipt) } },
  });
  expect(storedResearchArguments("search_pubmed", { query: receipt, other: words, id: probeId }, undefined, fp)).toEqual({
    query: { fingerprint: fp("youtube_receipt", receipt) }, other: words, id: probeId,
  });
  const embedded = { structuredContent: { query: { query: url }, arbitrary: url }, content: [
    { type: "text", text: url }, { type: "text", text: receipt }, { type: "text", text: JSON.stringify({ query: { query: url }, arbitrary: url }) },
  ] };
  const safeBody = { query: { query: url }, arbitrary: { fingerprint: fp("video_address", url) } };
  expect(storedResearchResult("search_pubmed", embedded, undefined, fp, args)).toEqual({
    structuredContent: safeBody, content: [{ type: "text", text: url }, { type: "text", text: { fingerprint: fp("youtube_receipt", receipt) } },
      { type: "text", text: JSON.stringify(safeBody) }],
  });
  const normalReceipt = issueResearchReceipt("literature_search", { q: "invented" },
    { secret: "invented inventory mutation test key", now: () => new Date(123000) });
  const outside = "https://youtube.com.example.invalid/watch?v=" + probeId;
  const embeddedAddress = url + " in words";
  expect(storedResearchArguments("search_pubmed", { other: [outside, normalReceipt, embeddedAddress] }, undefined, fp))
    .toEqual({ other: [outside, normalReceipt, embeddedAddress] });
  for (const address of ["https://youtu.be/" + probeId, "https://www.youtube-nocookie.com/embed/" + probeId, " " + url + " "]) {
    expect(storedResearchArguments("search_pubmed", { outside: address }, undefined, fp))
      .toEqual({ outside: { fingerprint: fp("video_address", address) } });
  }
  // Schemeless addresses in a keep field use the same whole-address rule.
  for (const address of ["youtu.be/" + probeId, "www.youtube.com/watch?v=" + probeId, "youtube.com?v=" + probeId]) {
    const raw = { textual_absences: [{ documents: [{ identifier: address }] }] };
    expect(storedResearchArguments("finalize_research", raw, undefined, fp)).toEqual({
      textual_absences: [{ documents: [{ identifier: { fingerprint: fp("video_address", address) } }] }],
    });
  }
  for (const address of ["youtube.com.example.invalid/watch?v=" + probeId, "youtu.be", "youtu.be/" + probeId + " in words"]) {
    const raw = { textual_absences: [{ documents: [{ identifier: address }] }] };
    expect(storedResearchArguments("finalize_research", raw, undefined, fp)).toEqual(raw);
  }
  expect(storedResearchArguments("search_pubmed", { query: " " + receipt + " " }, undefined, fp))
    .toEqual({ query: { fingerprint: fp("youtube_receipt", " " + receipt + " ") } });
  expect(storedResearchQuestion(receipt, fp)).toBe(fp("youtube_receipt", receipt));
  const longReceipt = issueResearchReceipt("finalization", { nv: ["1." + probeId], q: "x".repeat(220) },
    { secret: "invented inventory mutation test key", now: () => new Date(123000) });
  expect(longReceipt.length).toBeGreaterThan(160);
  expect(storedResearchQuestion(longReceipt.slice(0, 160), fp, { research_target: longReceipt })).toBe(fp("youtube_receipt", longReceipt));
  expect(storedResearchQuestion(url, fp)).toBe(url);
});

it("records selected public trial fields by the existing rules", () => {
  const selection = { events: "serious", from: 3, term_contains: "invented" };
  const posted_results = { outcomes: [{ number: 2, groups: [{ title: "Invented arm", value: 7 }] }] };
  const body = { data: { nct_id: "NCT00000000" }, posted_results };
  const result = { structuredContent: body, content: [{ type: "text", text: JSON.stringify(body) }] };
  expect(storedResearchArguments("fetch_clinical_trial", selection)).toEqual(selection);
  expect(storedResearchArguments("fetch_clinical_trial", { later_inputs: { outcomes: [2] } })).toEqual({ later_inputs: { outcomes: [2] } });
  expect(storedResearchResult("fetch_clinical_trial", result)).toEqual(result);
});
