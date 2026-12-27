import { readFileSync, readdirSync } from "node:fs";
import { expect, it } from "vitest";
import { laterInputNames } from "../apps/research-mcp/src/later-inputs.js";

const directory = new URL("./fixtures/frozen-tool-lists/", import.meta.url);
const published = new Set(readdirSync(directory).filter(file => file.endsWith(".json"))
  .flatMap(file => (JSON.parse(readFileSync(new URL(file, directory), "utf8")) as Array<{ name: string }>)
    .map(tool => tool.name)));

// Exact reviewed name occurrences, not a vocabulary for interpreting research.
// The counts also catch a typo in the first part of a name, which the structural
// prefix scan alone cannot distinguish from other underscore identifiers.
// Update them deliberately when adding/removing a reference.
const references = {
  hrp: {
    acquire_open_full_text: 3, assess_treatment_landscape_coverage: 1,
    audit_youtube_video_community: 1, continue_open_full_text: 1, finalize_research: 17,
    load_protocol: 1, read_forum_thread: 1, search_reddit_threads: 1,
    validate_review_method_audit: 1, validate_study_method_audit: 1
  },
  universal: { finalize_research: 6, get_protocol_manifest: 1 }
} as const;
const prefixes = new Set([...published, ...Object.keys(references.hrp), ...Object.keys(references.universal)]
  .map(name => name.split("_")[0]));

function laterTool(before: string): string {
  const named = /\b([a-z][a-z0-9_]*)'s\s+$/u.exec(before);
  if (named) return named[1]!;
  // These are the two existing implicit references, with their exact enclosing
  // elements. The quick answer is manage_research_access/register_plain_answer.
  const obligation = before.lastIndexOf("<InstructionObligationLifecycle ");
  if (obligation > before.lastIndexOf("</InstructionObligationLifecycle>")) {
    return before.lastIndexOf("On the final check") > obligation ? "finalize_research" : "manage_research_access";
  }
  if (before.lastIndexOf('<Rule name="DistinguishCommunityReturnReadAndUse"') > before.lastIndexOf("</Rule>")) {
    return "finalize_research";
  }
  throw new Error("later_inputs reference needs an identified tool");
}

function check(text: string, expected: Readonly<Record<string, number>>): void {
  const found = new Map<string, number>();
  for (const [name] of text.matchAll(/\b[a-z][a-z0-9]*(?:_[a-z0-9]+)+\b/gu)) {
    if (!prefixes.has(name.split("_")[0])) continue;
    if (!published.has(name)) throw new Error(`unknown tool: ${name}`);
    found.set(name, (found.get(name) ?? 0) + 1);
  }
  for (const [name, count] of Object.entries(expected)) {
    if (!published.has(name)) throw new Error(`unknown tool: ${name}`);
    if (found.get(name) !== count) throw new Error(`changed tool reference count: ${name}`);
  }
  for (const match of text.matchAll(/\blater_inputs\.([A-Za-z][A-Za-z0-9_]*)\b/gu)) {
    const tool = laterTool(text.slice(0, match.index));
    if (!published.has(tool) || !laterInputNames(tool).includes(match[1]!)) {
      throw new Error(`unknown field: ${tool}.later_inputs.${match[1]}`);
    }
  }
}

it("checks literal protocol tool names in the frozen lists and later_inputs paths in their runtime schema", () => {
  const hrp = readFileSync(new URL("../protocols/HRP_Full.xml", import.meta.url), "utf8");
  const universal = readFileSync(new URL("../protocols/Universal_Instructions.xml", import.meta.url), "utf8");
  check(hrp, references.hrp);
  check(universal, references.universal);
  // Mutants are in memory only. Assert the error at the exact offending name/path.
  expect(() => check(hrp.replace("finalize_research", "finalize_reseach"), references.hrp))
    .toThrow("unknown tool: finalize_reseach");
  expect(() => check(universal.replace("get_protocol_manifest", "gett_protocol_manifest"), references.universal))
    .toThrow("changed tool reference count: get_protocol_manifest");
  expect(() => check(hrp.replace("later_inputs.study_map", "later_inputs.study_mapp"), references.hrp))
    .toThrow("unknown field: finalize_research.later_inputs.study_mapp");
});

