import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { expect } from "vitest";
import { withoutGuidanceField } from "../../apps/research-mcp/src/tool-result.js";

export function checkDelivery(result: CallToolResult) {
  const directions = result.structuredContent?.ai_guidance as string[] | undefined ?? [];
  if (result.isError && directions.length) {
    // W152: only the explicitly authored internal source-call recovery can be delivered for an error.
    const code = (result.structuredContent?.error as { code?: string } | undefined)?.code;
    expect.soft(["pubmed_tool_failed", "europe_pmc_tool_failed", "clinical_trials_tool_failed",
      "openalex_tool_failed", "crossref_tool_failed", "youtube_tool_failed"]).toContain(code);
    expect.soft(directions).toHaveLength(1);
    expect.soft(directions[0]).toMatch(/^AskRigor's own .+ call broke, so this shows nothing about /u);
    expect.soft(result.content.some(block => block.type === "text" && block.text.includes(directions[0]!))).toBe(true);
  }
  const old = withoutGuidanceField(result.structuredContent ?? {});
  for (const direction of directions) {
    expect.soft(direction, "direction must start with a capital or quote").toMatch(/^[\p{Lu}"'“‘]/u);
    expect.soft(direction, "direction must not end with an empty colon").not.toMatch(/:\s*$/u);
    for (const [, path] of direction.matchAll(/`([a-zA-Z_][a-zA-Z_0-9.]*)`/gu)) {
      const value = path!.split(".").reduce<unknown>((parent, key) =>
        parent !== null && typeof parent === "object" ? (parent as Record<string, unknown>)[key] : undefined, old);
      expect.soft(value, `Missing field ${path} in direction: ${direction}`).toBeDefined();
    }
    expect.soft(JSON.stringify(old)).not.toContain(JSON.stringify(direction));
  }
  expect.soft(new Set(directions).size).toBe(directions.length);
}
