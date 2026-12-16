import { readFileSync } from "node:fs";
import { parseAst } from "rolldown/parseAst";
import type { Node } from "@oxc-project/types";
import { expect, it } from "vitest";
import { z } from "zod";
import { RESEARCH_OPERATIONS } from "../apps/research-mcp/src/register-tools.js";
import { EXTRACT_YOUTUBE_VIDEO_CLAIMS } from "../apps/research-mcp/src/gemini-video-tool.js";
import { createResearchActionRoutes } from "../apps/research-mcp/src/actions/research-routes.js";
import { createActionOnlyResearchRoutes } from "../apps/research-mcp/src/actions/youtube-transcript-route.js";
import {
  isOmittedYoutubeResult, isYoutubeResearchTool, storedResearchResult,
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
