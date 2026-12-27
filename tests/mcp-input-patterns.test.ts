import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import { createAskRigorServer } from "../apps/research-mcp/src/server.js";
import { laterInputNames, mergeLaterInputs } from "../apps/research-mcp/src/later-inputs.js";
import { RESEARCH_OPERATIONS } from "../apps/research-mcp/src/register-tools.js";

// A SICI-form DOI, raw and escaped: the published pattern takes only the escaped form, a later shape both (the owner
// regressions on #412's build). Synthetic; it names no paper.
const SICI = "10.1002/(SICI)1099-0000(19990101)1:1<1::AID-SYN1>3.0.CO;2-X";
const SICI_ESCAPED = SICI.replaceAll("<", "%3C").replaceAll(">", "%3E");
// The review of #421: no sample used a published DOI character other than "-._/", so a runtime pattern narrowed to those
// passed. Each character the published pattern takes, in a DOI of its own.
const DOI_CHARACTER_SAMPLES = [..."!#$%&'*+;():"].map((character) => `10.1000/a${character}b`)
  .concat(["10.1000/a-b._c/d", "10.1000/a#b%c", SICI_ESCAPED]);
const UPPERCASE_DOIS = ["10.1002/14651858.CD014682.pub2", "10.23736/S1128-9155.18.00455-7"];
const DOI_SAMPLES = [...UPPERCASE_DOIS.flatMap((doi) => [
  doi, doi.toLowerCase(), `https://doi.org/${doi}`, `HTTPS://DOI.ORG/${doi}`, `HtTpS://Dx.DoI.OrG/${doi}`,
  `HTTP://DX.DOI.ORG/${doi}`
]), ...DOI_CHARACTER_SAMPLES];
const SAMPLES = [
  ...DOI_SAMPLES, SICI,
  "", "invalid value", "é", "a", "en", "en-US", "zh-Hant-TW", "12345", "0",
  "2026-10-17", "2024-02-29", "2025-02-29", "2026-13-01",
  "2026-10-17T12:00:00Z", "2026-10-17T12:00:00.5+02:00", "2026-10-17T12:00:00", "2025-02-29T12:00:00Z",
  "PMC12345", "pmc12345", "PmC12345", "PMC0", "PMC12345678901234567",
  "NCT12345678", "nct12345678", "NCT1234567",
  "a".repeat(64), "A".repeat(64), `aft1_${"a".repeat(32)}`, `aft1_${"a".repeat(31)}`,
  "jats_000001_abcdef012345", "pdf_000001_abcdef012345", "direct_000001_abcdef012345",
  "free-contributor-v2-2026-09-30", "free-contributor-v3-2026-10-22", "free-contributor-v4-2026-10-25",
  "free-contributor-v5-2026-11-05", "free-contributor-v6-2026-11-15", "free-contributor-v7-2026-12-27", "hip-oa", "aaaaaaaaaaa",
  "123e4567-e89b-42d3-a456-426614174000", "123E4567-E89B-42D3-A456-426614174000",
  "00000000-0000-0000-0000-000000000000", "ffffffff-ffff-ffff-ffff-ffffffffffff",
  "10.1002/", "https://example.org/10.1002/test", "10.123/test", "10.1234567890/test",
  // Atlas phase 2: a findings card's id and an accepted finding's number, in any case.
  "ARF-0142", "arf-0042", "ARF-1234567890", "ARF-", "F-1007", "f-1001", "F-0999", "F-100",
  // Decision 171: a publication's number, in any case.
  "P-1003", "p-1001", "P-0999", "P-100",
  // Decision 171, section 4E: a comment's number and a commenter's tag, in any case.
  "C-1003", "c-1001", "C-0999", "C-100", "U-1a2b3c4d5e6f", "u-1A2B3C4D5E6F", "U-1a2b3c4d5e6", "U-1a2b3c4d5e6g"
];

type JsonObject = Record<string, unknown>;
const isObject = (value: unknown): value is JsonObject => typeof value === "object" && value !== null;

function visitJson(value: unknown, visit: (node: JsonObject, path: string) => void, path = "input"): void {
  if (!isObject(value)) return;
  visit(value, path);
  for (const [key, child] of Object.entries(value)) visitJson(child, visit, `${path}.${key}`);
}

// Inspect the schemas the real server registered, including wrappers, arrays,
// unions, raw shapes, and string-format checks (not only .regex() literals).
function inspectZod(input: unknown, tool: string): Map<string, z.ZodType<string>[]> {
  const byPattern = new Map<string, z.ZodType<string>[]>();
  const seen = new Set<object>();
  const visit = (value: unknown): void => {
    if (!isObject(value) || seen.has(value)) return;
    seen.add(value);
    if (value instanceof RegExp) {
      expect(value.flags, `${tool}: ${value}`).not.toMatch(/[ismy]/u);
      return;
    }
    const definition = isObject(value._zod) && isObject(value._zod.def) ? value._zod.def : value;
    if (definition.type === "string" && typeof value.safeParse === "function") {
      const checks = Array.isArray(definition.checks) ? definition.checks : [];
      for (const pattern of [definition.pattern, ...checks.map((check) => check._zod?.def?.pattern)]) {
        if (pattern instanceof RegExp) {
          byPattern.set(pattern.source, [...byPattern.get(pattern.source) ?? [], value as unknown as z.ZodType<string>]);
        }
      }
    }
    for (const child of Object.values(definition)) visit(child);
  };
  visit(input);
  return byPattern;
}

describe("published MCP input patterns", () => {
  it("keeps the complete study and review audits available through later_inputs for older MCP/Claude tool lists", () => {
    expect(laterInputNames("validate_study_method_audit")).toContain("audit");
    expect(laterInputNames("validate_review_method_audit")).toContain("audit");
    const audit = { review_decision_map: { map_version: "1.0", scope: "review_synthesis" } };
    const merged = mergeLaterInputs(
      "validate_review_method_audit",
      { document_handle: "doc_handle", later_inputs: { audit } },
      new Set(["document_handle", "audit"]),
    );
    expect(merged.problems).toEqual([]);
    expect(merged.input).toEqual({ document_handle: "doc_handle", audit });
  });

  it.each(["/mcp", "/mcp/claude", "/mcp/gemini"] as const)(
    "preserves registered Zod matching on %s without unpublishable flags",
    async (surface) => {
      // Every SDK parser is permissive (189a); exact pattern matching belongs to the separate runtime schema.
      // tools/list still comes from the real server and its surface-specific catalog projection.
      const server = createAskRigorServer(surface === "/mcp/gemini" ? "gemini" : "standard", { mcpSurface: surface });
      const inputs = new Map(RESEARCH_OPERATIONS.map(({ name, runtimeInputSchema }) => [name, runtimeInputSchema]));
      const publishedInputs = new Map(RESEARCH_OPERATIONS.map(({ name, publishedInputSchema }) => [name, publishedInputSchema]));
      const client = new Client({ name: "input-pattern-test", version: "0.1.0" });
      const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
      try {
        await server.connect(serverTransport);
        await client.connect(clientTransport);
        const { tools } = await client.listTools();
        expect(tools).toHaveLength(surface === "/mcp/gemini" ? 23 : 35);
        // Gemini deliberately publishes pattern constraints as prose hints.
        // Check every registered input even when its pattern is not published.
        const patterns = new Map([...inputs].map(([name, input]) => [name, inspectZod(input, `${surface} ${name}`)]));
        const publishedForms = new Map([...publishedInputs].map(([name, input]) => [name, inspectZod(input, `${surface} ${name}`)]));
        let publishedPatterns = 0;
        let doiFields = 0;
        for (const tool of tools) {
          expect(inputs.has(tool.name)).toBe(true);
          visitJson(tool.inputSchema, (node, path) => {
            if (typeof node.pattern === "string") {
              publishedPatterns++;
              const published = new RegExp(node.pattern, "u");
              const runtime = patterns.get(tool.name)?.get(node.pattern) ?? [];
              // A later shape may relax a published pattern, as a newer form of an existing input (owner answer 189a):
              // the published form then stays registered in the published schema, and the runtime form, named among the
              // tool's later inputs, refuses nothing the published pattern takes (the owner regressions on #412's build:
              // acquire_open_full_text's doi with the "<" and ">" of older SICI-form DOIs).
              const relaxed = runtime.length === 0 ? publishedForms.get(tool.name)?.get(node.pattern) ?? [] : [];
              const originals = [...runtime, ...relaxed];
              expect(originals.length, `${surface} ${tool.name} ${path}: registered pattern`).toBeGreaterThan(0);
              expect(SAMPLES.some((sample) => published.test(sample)), `${tool.name} ${path}: positive sample`).toBe(true);
              for (const original of originals) {
                for (const sample of SAMPLES) {
                  expect(published.test(sample), `${surface} ${tool.name} ${path}: ${sample}`)
                    .toBe(original.safeParse(sample).success);
                }
              }
              if (relaxed.length > 0) {
                const field = path.split(".").at(-1)!;
                expect(path, `${surface} ${tool.name}: a relaxed pattern at the input root`).toBe(`input.properties.${field}`);
                expect(laterInputNames(tool.name), `${surface} ${tool.name}.${field}`).toContain(field);
                const runtimeField = (inputs.get(tool.name) as z.ZodObject).shape[field] as z.ZodType<string>;
                for (const sample of SAMPLES.filter((value) => published.test(value))) {
                  expect(runtimeField.safeParse(sample).success, `${surface} ${tool.name}.${field}: ${sample}`).toBe(true);
                }
                // What the newer form adds: the raw SICI-form DOI, which the published pattern refuses.
                expect(published.test(SICI), `${surface} ${tool.name}.${field}: published ${SICI}`).toBe(false);
                expect(runtimeField.safeParse(SICI).success, `${surface} ${tool.name}.${field}: ${SICI}`).toBe(true);
                expect(runtimeField.safeParse("10.1000/two words").success, `${surface} ${tool.name}.${field}: space`).toBe(false);
              }
            }
            if (isObject(node.properties)) {
              const input = inputs.get(tool.name);
              const schema = input instanceof z.ZodObject ? input : z.object(input as z.ZodRawShape);
              for (const [field, fieldSchema] of Object.entries(node.properties)) {
                if (field !== "doi" && !field.endsWith("_doi")) continue;
                doiFields++;
                // The catalog currently has one DOI field, at the input root.
                // Fail visibly if a new nested DOI needs samples and a binding.
                expect(path).toBe("input");
                const original = schema.shape[field] as z.ZodType<string>;
                expect(original).toBeDefined();
                for (const doi of DOI_SAMPLES) {
                  expect(original.safeParse(doi).success, `${surface} ${tool.name}.${field}: ${doi}`).toBe(true);
                  if (isObject(fieldSchema) && typeof fieldSchema.pattern === "string") {
                    expect(new RegExp(fieldSchema.pattern, "u").test(doi)).toBe(true);
                  }
                }
              }
            }
          });
        }
        expect(doiFields).toBeGreaterThan(0);
        if (surface === "/mcp/gemini") expect(publishedPatterns).toBe(0);
        else expect(publishedPatterns).toBeGreaterThan(0);
      } finally {
        await client.close();
        await server.close();
      }
    }
  );
});
