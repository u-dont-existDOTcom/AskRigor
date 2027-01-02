import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { expect } from "vitest";
import { readFileSync } from "node:fs";
import { serverDirectionPaths, serverDirectionValues, withGuidanceInventory } from "../../apps/research-mcp/src/tool-result.js";
import { checkDelivery } from "./w140-delivery.js";

const inventorySentences = new Intl.Segmenter("en", { granularity: "sentence" });
export function uncoveredLines(raw: CallToolResult, declared: readonly string[]): string[] {
  if (raw.isError) return []; // Claude Code gives errors' original text to its model.
  const values: string[] = [];
  function visit(value: unknown): void {
    if (typeof value === "string" && value.trim()) values.push(value.trim());
    else if (value !== null && typeof value === "object") {
      values.push(JSON.stringify(value));
      Object.values(value).forEach(visit);
    }
  }
  visit(raw.structuredContent);
  const spans = [...new Set([...declared, ...values.filter(value => value.length >= 8)])]
    .sort((a, b) => b.length - a.length);
  return raw.content.flatMap(block => block.type === "text" ? [block.text] : []).flatMap(block => {
    // Keep boundaries: adjoining undeclared words must not become a fabricated sentence.
    const residual = spans.reduce((rest, span) => rest.replaceAll(span, "\n"), block);
    return residual.split("\n").flatMap(line => [...inventorySentences.segment(line)].map(({ segment }) => segment.trim()))
      .filter(line => line && !values.some(value => value.includes(line)))
      .map(line => line.replace(/\d+(?:[.,:/-]\d+)*/gu, "#").replace(/\s+/gu, " ").replace(/^[\s;,.:()[\]-]+|[\s;,.:()[\]-]+$/gu, ""))
      .filter(line => /\p{L}/u.test(line));
  });
}

/** In the synthetic inventory, a declared server direction found in another path
 * must be examined, not silently added to the runtime allowlist. */
export function unlistedDirectionPaths(raw: CallToolResult, declared: readonly string[], tool?: string): string[] {
  if (raw.isError) return [];
  const known = new Set<string>(serverDirectionPaths(tool));
  const found = new Set<string>();
  function visit(value: unknown, path: string): void {
    if (typeof value === "string") {
      if (!known.has(path) && declared.some(direction => direction.length >= 12 && value === direction))
        found.add(path);
    } else if (value !== null && typeof value === "object") {
      for (const [key, child] of Object.entries(value)) {
        const segment = Array.isArray(value) ? "*" : key;
        visit(child, path ? path + "." + segment : segment);
      }
    }
  }
  visit(raw.structuredContent, "");
  return [...found].sort();
}

export async function joinedInventory(label: string, call: () => Promise<CallToolResult>,
  probe?: (raw: CallToolResult) => readonly string[]): Promise<CallToolResult> {
  const exceptions = JSON.parse(readFileSync(new URL("../fixtures/w140-guidance-inventory.json", import.meta.url), "utf8")) as Record<string,string>;
  let observed = false;
  let observedTool: string | undefined;
  const result = await withGuidanceInventory((tool, raw, declared) => {
    observed = true;
    observedTool = tool;
    const probes = probe?.(raw) ?? [];
    const directions = serverDirectionValues(raw.structuredContent, tool);
    for (const value of probes) {
      expect(typeof value === "string" ? value.length : 0, label + " direction probe").toBeGreaterThan(12);
      expect(directions, label + " direction missing from closed paths").toContain(value);
    }
    const missing = uncoveredLines(raw, declared).filter(line => !Object.hasOwn(exceptions, line));
    const unlisted = unlistedDirectionPaths(raw, [...declared, ...probes], tool);
    console.log("W142_INVENTORY " + JSON.stringify({label, tool, missing, unlisted, probes: probes.length}));
    expect(missing, label + "/" + tool).toEqual([]);
    expect(unlisted, label + "/" + tool + " unlisted direction fields").toEqual([]);
  }, call);
  expect(observed, label).toBe(true);
  checkDelivery(result, observedTool);
  return result;
}
