import { readFileSync, readdirSync } from "node:fs";
import { basename, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseAst } from "rolldown/parseAst";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
export const FIELDS = ["name", "title", "description", "inputSchema", "outputSchema", "annotations", "_meta", "other"] as const;
type Field = typeof FIELDS[number];
type Counts = Record<Field, number>;
type Tool = Record<string, unknown> & { name: string };
type Reference = { tool: string; location: string };
type Source = { path: string; text: string };

const bytes = (value: unknown) => Buffer.byteLength(JSON.stringify(value), "utf8");
const emptyCounts = (): Counts => Object.fromEntries(FIELDS.map(field => [field, 0])) as Counts;

function withTotals(fields: Counts, compactBytes: number) {
  const modelVisible = fields.name + fields.title + fields.description + fields.inputSchema;
  return {
    ...fields, compactBytes,
    framingBytes: compactBytes - Object.values(fields).reduce((sum, size) => sum + size, 0),
    modelVisibleBytes: modelVisible, estimatedModelVisibleTokens: modelVisible / 4,
    estimatedTotalTokens: compactBytes / 4,
  };
}

export function measureCatalog(tools: Tool[]) {
  const totals = emptyCounts();
  const rows = tools.map(tool => {
    const fields = emptyCounts();
    for (const [key, value] of Object.entries(tool)) {
      const bucket = FIELDS.includes(key as Field) ? key as Field : "other";
      // Compact JSON member, without its surrounding braces or separator.
      fields[bucket] += bytes({ [key]: value }) - 2;
    }
    for (const field of FIELDS) totals[field] += fields[field];
    return { tool: tool.name, ...withTotals(fields, bytes(tool)) };
  });
  return { toolCount: tools.length, rows, totals: withTotals(totals, bytes({ tools })) };
}

export function readCatalog(path: string): Tool[] {
  const value: unknown = JSON.parse(readFileSync(path, "utf8"));
  const tools = Array.isArray(value) ? value : (value as { tools?: unknown } | null)?.tools;
  if (!Array.isArray(tools) || tools.some(tool => tool === null || typeof tool !== "object" ||
    typeof tool.name !== "string" || !tool.name.length)) throw new Error(`Invalid tool list: ${path}`);
  if (new Set(tools.map(tool => tool.name)).size !== tools.length) throw new Error(`Duplicate tool name: ${path}`);
  return tools;
}

export function discoverCatalogs(root = ROOT): string[] {
  const directory = join(root, "tests/fixtures/frozen-tool-lists");
  return readdirSync(directory, { withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name.endsWith(".json"))
    .map(entry => join(directory, entry.name)).sort();
}

function mentions(text: string, known: Set<string>): string[] {
  // Exact identifier boundaries; e.g. search_pubmed_extra is not search_pubmed.
  return [...new Set(text.match(/[A-Za-z0-9_]+/gu) ?? [])].filter(word => known.has(word));
}

export function descriptionReferences(tools: Tool[], known: Set<string>): Reference[] {
  const refs: Reference[] = [];
  function visit(value: unknown, location: string) {
    if (value === null || typeof value !== "object") return;
    for (const [key, child] of Object.entries(value)) {
      const next = `${location}.${key}`;
      if (key === "description" && typeof child === "string") {
        for (const tool of mentions(child, known)) refs.push({ tool, location: next });
      } else visit(child, next);
    }
  }
  for (const tool of tools) visit(tool, tool.name);
  return refs;
}

type AstNode = { type?: string; start?: number; [key: string]: unknown };

/**
 * Conservative source inventory, not a runtime reachability analysis.
 * Parse TS/JS with the existing lockfile's Rolldown parser; do not execute it.
 * Find exact tool identifiers in prose literals and template text, including
 * shared result/error/continuation text and descriptions built in source.
 * Also include bare names in guidance-shaped properties/variables, but not
 * ordinary registration, receipt enums, comparisons or comments.
 */
export function sourceReferences(sources: Source[], known: Set<string>): Reference[] {
  const refs: Reference[] = [];
  for (const source of sources) {
    const ast = parseAst(source.text, { lang: source.path.endsWith(".tsx") ? "tsx" : "ts" }, source.path);
    function visit(value: unknown, guidance = false) {
      if (Array.isArray(value)) { for (const child of value) visit(child, guidance); return; }
      if (value === null || typeof value !== "object") return;
      const node = value as AstNode;
      const labelNode = (node.type === "Property" ? node.key : node.type === "VariableDeclarator" ? node.id : null) as AstNode | null;
      const label = labelNode?.name ?? labelNode?.value;
      const guidanceHere = guidance || (typeof label === "string" && /description|guidance|recovery|continuation|next_?tool|next_?step|message|instruction|summary|hint/i.test(label));
      const literal = node.type === "Literal" && typeof node.value === "string" ? node.value :
        node.type === "TemplateElement" ? (node.value as { cooked?: string }).cooked : undefined;
      if (literal !== undefined && (guidanceHere || /\s/u.test(literal))) {
        // Ignore bare identifiers unless they occur in guidance-shaped context.
        // A text segment ending in whitespace can be part of a template/concatenation.
        const line = source.text.slice(0, node.start ?? 0).split("\n").length;
        for (const tool of mentions(literal, known)) refs.push({ tool, location: `${source.path}:${line}` });
      }
      for (const [key, child] of Object.entries(node)) {
        if (key !== "key" && key !== "id") visit(child, guidanceHere);
      }
    }
    visit(ast);
  }
  return [...new Map(refs.map(ref => [`${ref.tool}\0${ref.location}`, ref])).values()];
}

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return entry.isFile() && /\.(?:ts|tsx|mts|js)$/u.test(entry.name) ? [path] : [];
  }).sort();
}

export function readSources(root = ROOT): Source[] {
  const packages = readdirSync(join(root, "packages"), { withFileTypes: true })
    .filter(entry => entry.isDirectory()).map(entry => join(root, "packages", entry.name, "src"));
  return [join(root, "apps/research-mcp/src"), ...packages].flatMap(sourceFiles).map(path => ({
    path: relative(root, path), text: readFileSync(path, "utf8"),
  }));
}

export function checkReferences(tools: Tool[], references: Reference[]) {
  const present = new Set(tools.map(tool => tool.name));
  const missing = references.filter(ref => !present.has(ref.tool));
  return { ok: missing.length === 0, missingTools: [...new Set(missing.map(ref => ref.tool))].sort(), missing };
}

export function reportCatalogs(paths: string[], sources: Source[], baselinePaths = discoverCatalogs()) {
  const catalogs = paths.map(path => ({ path, tools: readCatalog(path) }));
  const known = new Set([...baselinePaths.flatMap(readCatalog), ...catalogs.flatMap(c => c.tools)].map(tool => tool.name));
  const shared = sourceReferences(sources, known);
  return catalogs.map(({ path, tools }) => ({
    catalog: basename(path), ...measureCatalog(tools),
    references: {
      descriptions: checkReferences(tools, descriptionReferences(tools, known)),
      sourceInventory: checkReferences(tools, shared),
    },
  }));
}

function main(args: string[]) {
  const json = args.includes("--json");
  const checkIndex = args.indexOf("--check");
  const path = checkIndex === -1 ? undefined : args[checkIndex + 1];
  if (checkIndex !== -1 && (!path || path.startsWith("--"))) throw new Error("--check requires a catalog path");
  if (args.some((arg, index) => arg !== "--json" && arg !== "--check" && (checkIndex === -1 || index !== checkIndex + 1))) {
    throw new Error("Usage: measure-tool-catalogs.mts [--json] [--check <catalog.json>]");
  }
  const reports = reportCatalogs(path === undefined ? discoverCatalogs() : [resolve(path)], readSources());
  if (json) console.log(JSON.stringify(reports, null, 2));
  else for (const report of reports) {
    console.log(`\n${report.catalog} — ${report.toolCount} tools (UTF-8 bytes; tokens are estimates, bytes / 4)`);
    console.table([...report.rows, { tool: "TOTAL", ...report.totals }]);
    for (const [kind, result] of Object.entries(report.references)) {
      console.log(`${kind}: ${result.ok ? "PASS" : "MISSING " + result.missingTools.join(", ")}`);
      for (const ref of result.missing) console.log(`  ${ref.tool}: ${ref.location}`);
    }
  }
  // The default is a measurement of existing lists, not an assertion that their
  // shared source inventory is reachable on every surface. Explicit check fails.
  if (path !== undefined && reports.some(r => !r.references.descriptions.ok || !r.references.sourceInventory.ok)) process.exitCode = 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) main(process.argv.slice(2));
