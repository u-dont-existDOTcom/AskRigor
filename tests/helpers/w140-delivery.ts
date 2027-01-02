import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { expect } from "vitest";
import { serverDirectionValues, withoutGuidanceField } from "../../apps/research-mcp/src/tool-result.js";

export function checkDelivery(result: CallToolResult, tool?: string) {
  const directions = result.structuredContent?.ai_guidance as string[] | undefined ?? [];
  if (result.isError) expect.soft(directions).toEqual([]);
  const old = withoutGuidanceField(result.structuredContent ?? {});
  for (const direction of directions) {
    expect.soft(direction, "direction must start with a capital or quote").toMatch(/^[\p{Lu}"'“‘]/u);
    expect.soft(direction, "direction must not end with an empty colon").not.toMatch(/:\s*$/u);
    for (const [, path] of direction.matchAll(/`([a-zA-Z_][a-zA-Z_0-9.]*)`/gu)) {
      const value = path!.split(".").reduce<unknown>((parent, key) =>
        parent !== null && typeof parent === "object" ? (parent as Record<string, unknown>)[key] : undefined, old);
      expect.soft(value, `Missing field ${path} in direction: ${direction}`).toBeDefined();
    }
    expect.soft(serverDirectionValues(old, tool).some(value => value.includes(direction))).toBe(false);
  }
  expect.soft(new Set(directions).size).toBe(directions.length);
}
