import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  FIELDS, checkReferences, descriptionReferences, discoverCatalogs, measureCatalog,
  readCatalog, reportCatalogs, sourceReferences,
} from "../scripts/measure-tool-catalogs.mts";

const script = fileURLToPath(new URL("../scripts/measure-tool-catalogs.mts", import.meta.url));
const byteLength = (value: unknown) => Buffer.byteLength(JSON.stringify(value), "utf8");

describe("offline tool-catalog measurement", () => {
  it("counts UTF-8 compact JSON members, absent fields, other fields, framing and both estimates", () => {
    const tools = [
      { name: "search_papers", title: "Études 🧪", description: 'A "quoted" line\n',
        inputSchema: { type: "object" }, outputSchema: { type: "object" },
        annotations: { readOnlyHint: true }, _meta: { key: "é" }, extension: true, x: 0 },
      { name: "read_paper", inputSchema: { type: "object" } },
    ];
    const result = measureCatalog(tools);
    const first = result.rows[0]!;
    expect(first.title).toBe(byteLength({ title: tools[0]!.title }) - 2);
    expect(first.description).toBe(byteLength({ description: tools[0]!.description }) - 2);
    expect(first.other).toBe(byteLength({ extension: true }) + byteLength({ x: 0 }) - 4);
    expect(result.rows[1]!.title).toBe(0);
    expect(first.compactBytes).toBe(byteLength(tools[0]));
    expect(result.totals.compactBytes).toBe(byteLength({ tools }));
    for (const row of [...result.rows, result.totals]) {
      expect(FIELDS.reduce((sum, field) => sum + row[field], 0) + row.framingBytes).toBe(row.compactBytes);
      expect(row.modelVisibleBytes).toBe(row.name + row.title + row.description + row.inputSchema);
      expect(row.estimatedModelVisibleTokens).toBe(row.modelVisibleBytes / 4);
      expect(row.estimatedTotalTokens).toBe(row.compactBytes / 4);
    }
    for (const field of FIELDS) expect(result.totals[field]).toBe(result.rows.reduce((sum, row) => sum + row[field], 0));
    expect(measureCatalog([]).totals.compactBytes).toBe(byteLength({ tools: [] }));
  });

  it("discovers future fixture JSON and checks a candidate against names from the baseline and source", () => {
    const root = mkdtempSync(join(tmpdir(), "askrigor-catalog-"));
    try {
      const dir = join(root, "tests/fixtures/frozen-tool-lists");
      mkdirSync(dir, { recursive: true });
      const baseline = join(dir, "mcp.json");
      const candidate = join(dir, "candidate.json");
      writeFileSync(baseline, JSON.stringify([{ name: "search_papers" }, { name: "read_paper" }]));
      writeFileSync(candidate, JSON.stringify({ tools: [{ name: "search_papers", description: "Call read_paper." }] }));
      writeFileSync(join(dir, "README.md"), "not a catalog");
      expect(discoverCatalogs(root)).toEqual([candidate, baseline]);
      const reports = reportCatalogs(discoverCatalogs(root), [
        { path: "runtime.ts", text: 'const guidance = "Continue with read_paper."; const unrelated = "read_paper_extra";' },
      ], [baseline]);
      expect(reports[0]!.references.descriptions.missingTools).toEqual(["read_paper"]);
      expect(reports[0]!.references.sourceInventory.missing).toEqual([{ tool: "read_paper", location: "runtime.ts:1" }]);
      expect(reports[1]!.references.sourceInventory.ok).toBe(true);
      writeFileSync(candidate, JSON.stringify([{ name: "duplicate" }, { name: "duplicate" }]));
      expect(() => readCatalog(candidate)).toThrow("Duplicate tool name");
    } finally { rmSync(root, { recursive: true, force: true }); }
  });

  it("finds nested descriptions and source guidance, error and template continuation text, not comments or bare registrations", () => {
    const known = new Set(["search_papers", "read_paper", "finish_answer"]);
    const tools = [{ name: "search_papers", inputSchema: { properties: {
      cursor: { description: "From read_paper, not finish_answer_extra." },
    } } }];
    expect(descriptionReferences(tools, known)).toEqual([
      { tool: "read_paper", location: "search_papers.inputSchema.properties.cursor.description" },
    ]);
    const refs = sourceReferences([{ path: "tool.ts", text: [
      '// Call finish_answer (comment, not runtime text)',
      'register("finish_answer", {});',
      'const name = "finish_answer";',
      'const guidance = "read_paper";',
      'throw new Error("Retry search_papers after signing in.");',
      'const cursor = "x"; const result = { continuation: `Call read_paper with ${cursor}` };',
    ].join("\n") }], known);
    expect(refs).toEqual([
      { tool: "read_paper", location: "tool.ts:4" },
      { tool: "search_papers", location: "tool.ts:5" },
      { tool: "read_paper", location: "tool.ts:6" },
    ]);
    expect(checkReferences(tools, refs).missingTools).toEqual(["read_paper"]);
  });

  it("reports the real frozen catalogs as JSON and fails an explicit missing-reference check", () => {
    const reports = JSON.parse(execFileSync(process.execPath, [script, "--json"], { encoding: "utf8" }));
    for (const path of discoverCatalogs()) {
      const catalog = reports.find((report: { catalog: string }) => path.endsWith("/" + report.catalog));
      const fixture = JSON.parse(readFileSync(path, "utf8"));
      expect(catalog.toolCount).toBe(fixture.length);
      expect(catalog.totals.compactBytes).toBe(byteLength({ tools: fixture }));
    }
    expect(reports.find((report: { catalog: string }) => report.catalog === "mcp.json").references.sourceInventory.ok).toBe(true);
    const root = mkdtempSync(join(tmpdir(), "askrigor-catalog-check-"));
    try {
      const candidate = join(root, "candidate.json");
      writeFileSync(candidate, JSON.stringify([{ name: "get_protocol_manifest" }]));
      const check = spawnSync(process.execPath, [script, "--check", candidate, "--json"], { encoding: "utf8" });
      expect(check.status).toBe(1);
      expect(JSON.parse(check.stdout)[0].references.sourceInventory.missingTools).toContain("load_protocol");
    } finally { rmSync(root, { recursive: true, force: true }); }
  }, 30_000);
});
