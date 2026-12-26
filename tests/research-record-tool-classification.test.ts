import { readFileSync } from "node:fs";
import { parseAst } from "rolldown/parseAst";
import type { Node } from "@oxc-project/types";
import { expect, it } from "vitest";
import { z } from "zod";
import { RESEARCH_OPERATIONS } from "../apps/research-mcp/src/register-tools.js";
import { laterInputShape } from "../apps/research-mcp/src/later-inputs.js";
import { callerCandidateListSchema } from "../apps/research-mcp/src/caller-candidate-list.js";
import { researchInputFingerprint } from "../packages/evidence-repository/src/research-input-fingerprint.js";
import { EXTRACT_YOUTUBE_VIDEO_CLAIMS } from "../apps/research-mcp/src/gemini-video-tool.js";
import { createResearchActionRoutes } from "../apps/research-mcp/src/actions/research-routes.js";
import { createActionOnlyResearchRoutes } from "../apps/research-mcp/src/actions/youtube-transcript-route.js";
import {
  isOmittedYoutubeResult, isYoutubeResearchTool, storedResearchArguments, storedResearchResult, youtubeArgumentPaths,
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

// Explicit reasons, no wildcard that silently classifies a new field.
const kept: Readonly<Record<string, string>> = {
  "product_identity.names.*": "product words", "product_identity.maker_names.*": "maker words",
  "product_identity.other_variant_names.*": "variant words", query: "search words", page_size: "count",
  research_target: "question words", research_question: "question words", "searches.*.direction": "search purpose",
  "searches.*.query": "search words", max_videos: "count", sample_comments_per_video: "count",
  results_per_search: "count", include_replies: "selection", analysis_limit: "count", diagnosis_status: "classification",
  language: "language", "rediscovery_leads.*": "search words", model_trial: "trial selection", at: "time selection",
  run: "Gemini run binding, not a YouTube receipt", later_inputs: "envelope, checked separately",
  research_note: "AI-authored prose", research_id: "record-group binding", discovery: "search purpose", claim_domain: "selection",
  "later_inputs.discovery": "search purpose", "later_inputs.claim_domain": "selection",
  "later_inputs.research_note": "AI-authored prose", "later_inputs.research_id": "record-group binding",
  candidate_list: "envelope, checked separately", "later_inputs.candidate_list": "envelope, checked separately",
  "candidate_list.research_target": "question words", "candidate_list.candidates.*.title": "caller title",
  "candidate_list.candidates.*.channel": "caller channel words", "candidate_list.candidates.*.why_surfaced": "caller reason",
  "candidate_list.title_only_candidates.*.title": "caller title", "candidate_list.title_only_candidates.*.channel": "caller channel words",
  "candidate_list.title_only_candidates.*.why_surfaced": "caller reason",
  "candidate_list.discovery_queries.*": "search words", "candidate_list.discovery_queries.*.purpose": "search purpose",
  "candidate_list.discovery_queries.*.query": "search words", "candidate_list.discovery_query_rows.*.*": "purpose and query",
  "candidate_list.candidate_rows.*.*": "fixed row: first two values are protected and the remaining ten caller text fields",
  "candidate_list.title_only_rows.*.*": "title, channel words, reason",
};
function leaves(schema: unknown, prefix = ""): string[] {
  if (!schema || typeof schema !== "object") return [prefix];
  const node = schema as { properties?: Record<string, unknown>; items?: unknown; anyOf?: unknown[]; oneOf?: unknown[]; prefixItems?: unknown[] };
  if (node.properties) return Object.entries(node.properties).flatMap(([k, v]) => leaves(v, prefix ? prefix + "." + k : k));
  if (node.anyOf || node.oneOf) return (node.anyOf ?? node.oneOf)!.flatMap(v => leaves(v, prefix));
  if (node.prefixItems) return node.prefixItems.flatMap(v => leaves(v, prefix + ".*"));
  if (node.items && typeof node.items === "object") return leaves(node.items, prefix + ".*");
  return [prefix];
}
function covered(tool: string, schema: unknown, prefix = "") {
  const paths = youtubeArgumentPaths[tool];
  expect(paths, tool).toBeDefined();
  for (const path of leaves(schema, prefix)) {
    const alias = path.startsWith("later_inputs.") ? path.slice("later_inputs.".length) : "later_inputs." + path;
    expect(paths!.includes(path) || paths!.includes(alias) || Object.hasOwn(kept, path) || Object.hasOwn(kept, alias),
      tool + ": " + path).toBe(true);
  }
}
it("requires a storage decision for every leaf in all four frozen YouTube lists and accepted later fields", () => {
  for (const catalog of ["mcp", "lean", "claude", "gemini"]) {
    const tools = JSON.parse(readFileSync(new URL("./fixtures/frozen-tool-lists/" + catalog + ".json", import.meta.url), "utf8"));
    for (const tool of tools.filter((t: { name: string }) => isYoutubeResearchTool(t.name))) covered(tool.name, tool.inputSchema);
  }
  for (const op of RESEARCH_OPERATIONS.filter(({ name }) => isYoutubeResearchTool(name))) {
    covered(op.name, z.toJSONSchema(op.runtimeInputSchema, { unrepresentable: "any" }));
    const late = laterInputShape(op.name);
    if (Object.keys(late).length) covered(op.name, z.toJSONSchema(z.object(late), { unrepresentable: "any" }), "later_inputs");
  }
  covered("search_youtube", z.toJSONSchema(callerCandidateListSchema, { unrepresentable: "any" }), "candidate_list");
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
  const literature = "rr1~pubmed_search~q=synthetic~123~" + "a".repeat(22);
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
