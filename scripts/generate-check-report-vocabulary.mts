import { readFile, readdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { z } from "zod";
import { RESEARCH_OPERATIONS } from "../apps/research-mcp/src/register-tools.js";

const root = new URL("../", import.meta.url);
/**
 * Table facts, figures and study checks live only on full-text tools, outside finalize_research.
 * Its codes (statuses, reasons, metrics, methods, cell forms) stay out of the report vocabulary, so the final check's
 * stopped report and bug report keep or mask exactly the values they did before the field existed.
 */
// W109/W245: presentation preferences, answer layout and account-edit actions are outside the final check too.
const RUNTIME_ONLY_FIELDS_OUTSIDE_REPORTS = new Set(["table_facts", "table_figures", "study_checks", "answerPreferences", "preferencesConfirmation", "answer_layout", "research_request_offer", "research_request_problems", "researchRequest", "repair_plan", "recovery_guidance"]);
const ACCOUNT_EDIT_ACTIONS_OUTSIDE_REPORTS = new Set(["prepare_answer_preferences","confirm_answer_preferences"]);
const SOURCES_OUTSIDE_REPORTS = new Set(["publisher-table-facts.ts", "publisher-table-requests.ts", "publisher-table-index.ts",
  "publisher-table-numbers.ts", "publisher-table-statistics.ts", "table-facts-delivery.ts",
  "posted-trial-results.ts", "study-checks.ts", "study-check-literal.ts", "study-check-math.ts", "research-request-contract.ts", "finalization-repairs.ts", "practical-first.ts"]);
/** Extract only structural declarations: JSON Schema enums/consts, z.enum/z.literal, literal unions and named code arrays. */
export async function checkReportVocabulary(): Promise<{ tools: string[]; codes: string[] }> {
  const inventory = JSON.parse(await readFile(new URL("docs/tool-inventory-v0.1.0.json", root), "utf8"));
  const codes = new Set<string>();
  const code = (value: unknown) => { if (typeof value === "string" && /^[A-Za-z][A-Za-z0-9_]*$/u.test(value) && !ACCOUNT_EDIT_ACTIONS_OUTSIDE_REPORTS.has(value)) codes.add(value); };
  const walk = (node: unknown, excluded = RUNTIME_ONLY_FIELDS_OUTSIDE_REPORTS): void => {
    if (typeof node !== "object" || node === null) return;
    if (Array.isArray(node)) { for (const child of node) walk(child, excluded); return; }
    const object = node as Record<string, unknown>;
    if (Array.isArray(object.enum)) object.enum.forEach(code);
    if ("const" in object) code(object.const);
    for (const [key, value] of Object.entries(object)) {
      if (key === "properties" && typeof value === "object" && value !== null && !Array.isArray(value)) {
        for (const [name, child] of Object.entries(value)) if (!excluded.has(name)) walk(child, excluded);
      } else {
        walk(value, excluded);
      }
    }
  };
  walk(inventory);
  // Published values are open (189a); diagnostics still name exact runtime enum/literal values. Reading their
  // structural declarations preserves codes imported from other packages without scraping descriptive prose.
  for (const tool of RESEARCH_OPERATIONS) {
    // W425: public registry row selection is not a final-check diagnostic.
    const excluded = tool.name === "fetch_clinical_trial"
      ? new Set([...RUNTIME_ONLY_FIELDS_OUTSIDE_REPORTS, "events", "outcomes"]) : RUNTIME_ONLY_FIELDS_OUTSIDE_REPORTS;
    walk(z.toJSONSchema(tool.runtimeInputSchema, { target: "draft-7", io: "input" }), excluded);
    walk(z.toJSONSchema(tool.runtimeOutputSchema, { target: "draft-7" }));
  }
  const files = async (directory: URL): Promise<URL[]> => {
    const found: URL[] = [];
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const path = new URL(entry.name + (entry.isDirectory() ? "/" : ""), directory);
      if (entry.isDirectory()) found.push(...await files(path));
      else if (entry.name.endsWith(".ts") && entry.name !== "check-report-vocabulary.ts" &&
        !SOURCES_OUTSIDE_REPORTS.has(entry.name)) found.push(path);
    }
    return found;
  };
  const sources = [...await files(new URL("apps/research-mcp/src/", root)),
    ...await files(new URL("packages/contracts/src/", root)), ...await files(new URL("packages/sources/src/", root))];
  for (const path of sources) {
    const text = await readFile(path, "utf8");
    const declarations = [
      ...text.matchAll(/\bz\.enum\(\s*\[([^\]]*)\]/gu),
      ...text.matchAll(/\b(?:code|reason_code|reasonCode|errorCode)\s*(?:=|:)\s*("[^"\n]*"|'[^'\n]*')/gu),
      ...text.matchAll(/\bz\.literal\(\s*("[^"\n]*"|'[^'\n]*')\s*\)/gu),
      ...text.matchAll(/\btype\s+\w+\s*=((?:\s*(?:\|\s*)?(?:"[^"\n]*"|'[^'\n]*'))+)\s*;/gu),
      ...text.matchAll(/\b(?:const|let)\s+\w*(?:CODES|STATUSES|KINDS|REASONS|STATES)\s*(?::[^=;]+)?=\s*(?:new Set(?:<[^>]+>)?\(\s*)?\[([^\]]*)\]/gu),
    ];
    // Resolve z.enum(NAME)'s static array in the same source. No evaluation of source code or caller data.
    for (const [, name] of text.matchAll(/\bz\.enum\(([A-Za-z_$][\w$]*)\)/gu)) {
      const declaration = new RegExp(`\\b(?:const|let)\\s+${name}\\s*=\\s*\\[([^\\]]*)\\]`, "u").exec(text);
      if (declaration !== null) declarations.push(declaration as RegExpMatchArray);
    }
    for (const declaration of declarations) {
      for (const match of declaration[1]!.matchAll(/"([A-Za-z][A-Za-z0-9_]*)"|'([A-Za-z][A-Za-z0-9_]*)'/gu)) code(match[1] ?? match[2]);
    }
  }
  return { tools: inventory.tools.map((tool: { name: string }) => tool.name).sort(), codes: [...codes].sort() };
}

export async function renderedCheckReportVocabulary(): Promise<string> {
  const vocabulary = await checkReportVocabulary();
  const versions: Record<string, string> = {};
  for (const [name, file] of [["hrp", "HRP_Full.xml"], ["universal", "Universal_Instructions.xml"]]) {
    const text = await readFile(new URL(`protocols/${file}`, root), "utf8");
    versions[name!] = /<Protocol\b[^>]*\bversion="([^"]+)"/u.exec(text)![1]!;
  }
  return '// Generated by scripts/generate-check-report-vocabulary.mts; exact server-owned names only.\n' +
    `export const REPORT_PROTOCOL_VERSIONS = ${JSON.stringify(versions)} as const;\n` +
    `export const REPORT_TOOL_NAMES: ReadonlySet<string> = new Set(${JSON.stringify(vocabulary.tools, null, 2)});\n` +
    `export const REPORT_CODE_NAMES: ReadonlySet<string> = new Set(${JSON.stringify(vocabulary.codes, null, 2)});\n`;
}
if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const text = await renderedCheckReportVocabulary();
  if (process.argv.includes("--write")) await writeFile(new URL("apps/research-mcp/src/check-report-vocabulary.ts", root), text);
  else process.stdout.write(text);
}
