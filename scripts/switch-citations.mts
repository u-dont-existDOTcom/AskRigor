import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import MarkdownIt from "markdown-it";
import { parseSync, Visitor } from "vite";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const markdown = new MarkdownIt("commonmark");
const RELEASE = /^docs\/audits\/\d{4}-\d{2}-\d{2}-[^/#:]+-production-release\.md#[a-z][a-z0-9-]*$/u;

type Registry = {
  switches: { id: string; since: string | null; code: string[] }[];
  configuration: { setting: string; code: string[] }[];
};

/** Count explicit anchors and simple heading slugs. Examples in code spans and fences do not count. */
export function markdownAnchors(source: string, includeHeadings = true): string[] {
  const anchors: string[] = [];
  const tokens = markdown.parse(source, {});
  for (const [index, token] of tokens.entries()) {
    if (includeHeadings && token.type === "heading_open") {
      const heading = tokens[index + 1]!.content;
      anchors.push(heading.toLowerCase().replace(/[^\p{L}\p{N}_ -]/gu, "").replaceAll(" ", "-"));
    }
    for (const child of token.children ?? []) {
      if (child.type !== "html_inline") continue;
      const anchor = /^<a\s+(?:id|name)=["']([^"']+)["']\s*>$/iu.exec(child.content);
      if (anchor) anchors.push(anchor[1]!);
    }
  }
  return anchors;
}

/** Match identifiers, exact string keys and the same switch markers as the account-check scanner. */
function codeSymbols(file: string, source: string): Set<string> {
  const names = new Set<string>();
  if (file.endsWith(".workflow.json")) {
    for (const match of source.matchAll(/\$env\.([A-Z][A-Z0-9_]*)/gu)) names.add(match[1]!);
    return names;
  }
  const parsed = parseSync(file, source);
  if (parsed.errors.length) throw new Error(`Cannot parse ${file}: ${parsed.errors[0]!.message}`);
  new Visitor({
    Identifier(node) { names.add(node.name); },
    Literal(node) { if (typeof node.value === "string") names.add(node.value); },
  }).visit(parsed.program);
  for (const comment of parsed.comments) {
    if (comment.type === "Line" && comment.value.startsWith(" switch: ")) {
      for (const id of comment.value.slice(" switch: ".length).split(",")) names.add(id.trim());
    }
  }
  return names;
}

/** The report and the registry tests use the same resolver. Parse a cited file at most once per run. */
export function switchCitationProblems(
  registry: Registry,
  readSource = (file: string) => readFileSync(join(ROOT, file), "utf8"),
): string[] {
  const problems: string[] = [];
  const documents = new Map<string, string[]>();
  const symbols = new Map<string, Set<string>>();
  function resolveSwitchCitation(at: string, citation: string, field: string) {
    const match = /^((?:[\w-]+\/)*[\w.-]+\.(md|[cm]?[jt]sx?|json))#([a-zA-Z_$][\w$-]*)$/u.exec(citation);
    if (!match || match[1] === "docs/design-decisions.md" ||
      (field === "since" && !RELEASE.test(citation)) || (field === "code" && match[2] === "md")) {
      problems.push(`${at}: invalid citation ${citation}`);
      return;
    }
    const file = match[1]!;
    const name = match[3]!;
    try {
      if (match[2] === "md") {
        if (!documents.has(file)) {
          // Cite the individual decision, never the area heading.
          const source = readSource(file);
          documents.set(file, markdownAnchors(source, !file.startsWith("docs/design-decisions/")));
        }
        const count = documents.get(file)!.filter((id) => id === name).length;
        if (count !== 1) problems.push(`${at}: ${citation} has ${count} matching anchors, expected one`);
      } else {
        if (!symbols.has(file)) symbols.set(file, codeSymbols(file, readSource(file)));
        if (!symbols.get(file)!.has(name)) problems.push(`${at}: symbol missing in ${citation}`);
      }
    } catch (error) {
      problems.push(`${at}: cannot resolve ${citation} (${String(error)})`);
    }
  }

  for (const entry of [...registry.switches, ...registry.configuration]) {
    const key = "id" in entry ? entry.id : entry.setting;
    for (const citation of entry.code) resolveSwitchCitation(`${key}.code`, citation, "code");
    if ("since" in entry && entry.since !== null) resolveSwitchCitation(`${key}.since`, entry.since, "since");
    // Notes, costs, owner decisions and next steps can contain several references in one sentence.
    for (const [field, value] of Object.entries(entry)) {
      if (field === "since" || typeof value !== "string") continue;
      const references = /[\w./-]+\.(?:md|[cm]?[jt]sx?|json)\b(?:#[\w$#-]*|:\d+(?:-\d+)?)?/gu;
      for (const [citation] of value.matchAll(references)) {
        // A note can mention the index itself when explaining that a decision has no entry.
        if (citation === "docs/design-decisions.md") continue;
        resolveSwitchCitation(`${key}.${field}`, citation, field);
      }
    }
  }
  return problems;
}
