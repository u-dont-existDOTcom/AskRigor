import { createHash } from "node:crypto";

import type { ProtocolName } from "./index.js";

/** Largest protocol text a single tool result may carry. */
export const PROTOCOL_PAGE_MAX_BYTES = 40_000;

const SUMMARY_MAX_CHARACTERS = 240;

/**
 * Sections kept in the canonical files but not needed by a model doing
 * ordinary research (index `runtime: false`): maintainer material (revision
 * history, release and version process, regression cases that restate rules
 * found elsewhere) and HRP's audit-record forms, which its own Purpose says to
 * load only for a technical audit or debug export.
 */
const NON_RUNTIME_SECTIONS: Record<ProtocolName, ReadonlySet<string>> = {
  hrp: new Set([
    "RevisionHistory",
    "VersionDiscipline",
    "ReleasePackagingRequirements",
    "StressTestExpectations",
    "ResearchAuditTemplates"
  ]),
  universal: new Set(["revision_history"])
};

/**
 * Publication groups used for source history and exact-byte replay.
 * Runtime delivery uses protocol-delivery.ts to select the initial sections
 * and the client chooses the remaining rules for the question at hand.
 */
const CORE_SECTIONS: Record<ProtocolName, readonly string[]> = {
  hrp: [
    "Purpose",
    "CoreHierarchy",
    "Architecture",
    "SafetyAndScopeGate",
    "HeterodoxEpistemology",
    "EvidenceLayers",
    "EpistemicSafetyRules"
  ],
  universal: [
    "priority",
    "epistemics",
    "sources",
    "untrusted_content",
    "reasoning_style",
    "corrections_and_calibration",
    "health_labs_supplements_environmental_health",
    "null_evidence_and_safety_language",
    "output_style"
  ]
};

export interface ProtocolSection {
  name: string;
  ordinal: number;
  byte_start: number;
  byte_end_exclusive: number;
  bytes: number;
  pages: number;
  sha256: string;
  core: boolean;
  runtime: boolean;
  summary: string;
}

export interface ProtocolTextPage {
  page: number;
  page_count: number;
  byte_start: number;
  byte_end_exclusive: number;
  scope_bytes: number;
  scope_sha256: string;
  text: string;
  complete: boolean;
}

/** One element inside a top-level section, such as an HRP Rule, Case or Template. */
export interface ProtocolElement {
  tag: string;
  /** Top-level section that holds the element. */
  section: string;
  byte_start: number;
  byte_end_exclusive: number;
}

interface SectionSpan {
  name: string;
  start: number;
  end: number;
}

/** Top-level sections of a canonical protocol, as exact byte ranges of its file. */
export function protocolSections(
  protocolName: ProtocolName,
  text: string
): ProtocolSection[] {
  const bytes = Buffer.from(text, "utf8");
  const core = new Set(CORE_SECTIONS[protocolName]);
  const nonRuntime = NON_RUNTIME_SECTIONS[protocolName];

  return topLevelSpans(text).map((span, ordinal) => {
    const byteStart = Buffer.byteLength(text.slice(0, span.start), "utf8");
    const byteEnd = byteStart + Buffer.byteLength(text.slice(span.start, span.end), "utf8");
    const sectionBytes = bytes.subarray(byteStart, byteEnd);
    return {
      name: span.name,
      ordinal,
      byte_start: byteStart,
      byte_end_exclusive: byteEnd,
      bytes: sectionBytes.length,
      pages: pageBoundaries(sectionBytes).length - 1,
      sha256: sha256(sectionBytes),
      core: core.has(span.name),
      runtime: !nonRuntime.has(span.name),
      summary: sectionSummary(text.slice(span.start, span.end))
    };
  });
}

/**
 * Elements below the root whose `name` or `id` attribute is exactly `name`,
 * plus elements nested inside a section whose own tag is `name`, as exact byte
 * ranges of the file in document order. Rules, cases, checks and templates
 * are named this way, so one can be loaded without its whole section.
 */
export function protocolNamedElements(text: string, name: string): ProtocolElement[] {
  return scanElements(text, (tag, names, depth) => names.includes(name) || (depth >= 2 && tag === name));
}

/** Names that can be requested individually, including nested steps. No rule text.
 * The legacy bare-name menu excludes names duplicated across sections. For a
 * qualified menu, uniqueness is scoped to the parent section and named checks
 * are discoverable as leaves. */
export function protocolRuleMenu(text: string, qualified = false): Map<string, string[]> {
  const candidates = new Map<string, string[]>();
  const counts = new Map<string, number>();
  scanElements(text, (tag, names, depth, section) => {
    if (depth >= 2 && (["Rule", "rule", "Step", "step"].includes(tag) ||
        qualified && ["Check", "check"].includes(tag)) && names.length) {
      const leaf = names.at(-1)!;
      const name = qualified ? section + "/" + leaf : leaf;
      counts.set(name, (counts.get(name) ?? 0) + 1);
      const group = candidates.get(section) ?? [];
      group.push(name);
      candidates.set(section, group);
    }
    return false;
  });
  for (const [section, names] of candidates) candidates.set(section, names.filter((name) => counts.get(name) === 1));
  return candidates;
}

function scanElements(text: string,
  select: (tag: string, names: string[], depth: number, section: string) => boolean): ProtocolElement[] {
  const found: Array<{ tag: string; section: string; start: number; end: number }> = [];
  const open: Array<{ tag: string; start: number; match: boolean }> = [];
  let section = "";
  let index = 0;

  while (index < text.length) {
    const lessThan = text.indexOf("<", index);
    if (lessThan < 0) {
      break;
    }
    if (text.startsWith("<!--", lessThan)) {
      index = requiredIndex(text, "-->", lessThan) + 3;
      continue;
    }
    if (text.startsWith("<![CDATA[", lessThan)) {
      index = requiredIndex(text, "]]>", lessThan) + 3;
      continue;
    }
    if (text.startsWith("<?", lessThan) || text.startsWith("<!", lessThan)) {
      index = requiredIndex(text, ">", lessThan) + 1;
      continue;
    }
    const close = tagEnd(text, lessThan);
    const tag = text.slice(lessThan, close);
    if (tag.startsWith("</")) {
      const element = open.pop();
      if (element === undefined) {
        throw new Error("Protocol sections are not balanced");
      }
      if (element.match) {
        found.push({ tag: element.tag, section, start: element.start, end: close });
      }
    } else {
      const tagName = /^<([^\s/>]+)/u.exec(tag)?.[1];
      if (tagName === undefined) {
        throw new Error("Protocol tag has no name");
      }
      // Depth 0 is the root, 1 a top-level section, 2 or more inside one.
      const depth = open.length;
      if (depth === 1) {
        section = tagName;
      }
      const match = depth >= 1 && select(tagName, namingAttributeValues(tag), depth, section);
      if (tag.endsWith("/>")) {
        if (match) {
          found.push({ tag: tagName, section, start: lessThan, end: close });
        }
      } else {
        open.push({ tag: tagName, start: lessThan, match });
      }
    }
    index = close;
  }

  if (open.length !== 0) {
    throw new Error("Protocol sections are not balanced");
  }
  return found
    .sort((left, right) => left.start - right.start)
    .map(({ tag, section: holder, start, end }) => {
      const byteStart = Buffer.byteLength(text.slice(0, start), "utf8");
      return {
        tag,
        section: holder,
        byte_start: byteStart,
        byte_end_exclusive: byteStart + Buffer.byteLength(text.slice(start, end), "utf8")
      };
    });
}

/** Names in the published core group (for source audits). */
export function coreSectionNames(protocolName: ProtocolName): readonly string[] {
  return CORE_SECTIONS[protocolName];
}

/** One page of `scope`, cut on UTF-8 character boundaries. Pages are 1-based. */
export function protocolTextPage(scope: Buffer, page: number): ProtocolTextPage {
  const boundaries = pageBoundaries(scope);
  const pageCount = boundaries.length - 1;
  if (!Number.isInteger(page) || page < 1 || page > pageCount) {
    throw new RangeError(`Page ${page} is outside 1-${pageCount}`);
  }
  const start = boundaries[page - 1]!;
  const end = boundaries[page]!;
  return {
    page,
    page_count: pageCount,
    byte_start: start,
    byte_end_exclusive: end,
    scope_bytes: scope.length,
    scope_sha256: sha256(scope),
    text: scope.subarray(start, end).toString("utf8"),
    complete: page === pageCount
  };
}

function pageBoundaries(bytes: Buffer): number[] {
  const boundaries = [0];
  if (bytes.length === 0) {
    return [0, 0];
  }
  while (boundaries.at(-1)! < bytes.length) {
    const start = boundaries.at(-1)!;
    let end = Math.min(start + PROTOCOL_PAGE_MAX_BYTES, bytes.length);
    // Prefer ending a page at a line break so XML elements stay readable.
    if (end < bytes.length) {
      const newline = bytes.lastIndexOf(0x0a, end - 1);
      if (newline > start + PROTOCOL_PAGE_MAX_BYTES / 2) {
        end = newline + 1;
      }
    }
    while (end < bytes.length && (bytes[end]! & 0xc0) === 0x80) {
      end -= 1;
    }
    if (end <= start) {
      throw new Error("Protocol page boundary did not advance");
    }
    boundaries.push(end);
  }
  return boundaries;
}

/**
 * Spans of the root element's children. The text has already passed XML
 * validation, so a tag scanner that honors comments, CDATA, processing
 * instructions, and quoted attribute values is sufficient.
 */
function topLevelSpans(text: string): SectionSpan[] {
  const spans: SectionSpan[] = [];
  let index = 0;
  let depth = 0;
  let current: { name: string; start: number } | undefined;

  while (index < text.length) {
    const open = text.indexOf("<", index);
    if (open < 0) {
      break;
    }
    if (text.startsWith("<!--", open)) {
      index = requiredIndex(text, "-->", open) + 3;
      continue;
    }
    if (text.startsWith("<![CDATA[", open)) {
      index = requiredIndex(text, "]]>", open) + 3;
      continue;
    }
    if (text.startsWith("<?", open) || text.startsWith("<!", open)) {
      index = requiredIndex(text, ">", open) + 1;
      continue;
    }
    const close = tagEnd(text, open);
    const tag = text.slice(open, close);
    if (tag.startsWith("</")) {
      depth -= 1;
      if (depth === 1 && current !== undefined) {
        spans.push({ ...current, end: close });
        current = undefined;
      }
    } else {
      const selfClosing = tag.endsWith("/>");
      if (depth === 1) {
        const name = /^<([^\s/>]+)/u.exec(tag)?.[1];
        if (name === undefined) {
          throw new Error("Protocol section tag has no name");
        }
        if (selfClosing) {
          spans.push({ name, start: open, end: close });
        } else {
          current = { name, start: open };
        }
      }
      if (!selfClosing) {
        depth += 1;
      }
    }
    index = close;
  }

  if (depth !== 0 || current !== undefined) {
    throw new Error("Protocol sections are not balanced");
  }
  return spans;
}

interface ChildElement {
  tag: string;
  name?: string;
  contentStart: number;
  contentEnd: number;
}

/** The direct children of a section's own element, scanned like the sections themselves. */
function sectionChildren(sectionText: string): ChildElement[] {
  const children: ChildElement[] = [];
  const open: Array<{ tag: string; name?: string; contentStart: number; child: boolean }> = [];
  let index = 0;

  while (index < sectionText.length) {
    const lessThan = sectionText.indexOf("<", index);
    if (lessThan < 0) {
      break;
    }
    if (sectionText.startsWith("<!--", lessThan)) {
      index = requiredIndex(sectionText, "-->", lessThan) + 3;
      continue;
    }
    if (sectionText.startsWith("<![CDATA[", lessThan)) {
      index = requiredIndex(sectionText, "]]>", lessThan) + 3;
      continue;
    }
    if (sectionText.startsWith("<?", lessThan) || sectionText.startsWith("<!", lessThan)) {
      index = requiredIndex(sectionText, ">", lessThan) + 1;
      continue;
    }
    const close = tagEnd(sectionText, lessThan);
    const tag = sectionText.slice(lessThan, close);
    if (tag.startsWith("</")) {
      const element = open.pop();
      if (element?.child) {
        children.push({ tag: element.tag, name: element.name, contentStart: element.contentStart, contentEnd: lessThan });
      }
    } else {
      const tagName = /^<([^\s/>]+)/u.exec(tag)?.[1] ?? "";
      // The section's own tag is the only open element when one of its children starts.
      const child = open.length === 1;
      const name = attributeValue(tag, "name");
      if (tag.endsWith("/>")) {
        if (child) {
          children.push({ tag: tagName, name, contentStart: close, contentEnd: close });
        }
      } else {
        open.push({ tag: tagName, name, contentStart: close, child });
      }
    }
    index = close;
  }
  return children;
}

function attributeValue(tag: string, attribute: string): string | undefined {
  const match = [...tag.matchAll(/\s([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/gu)]
    .find(([, name]) => name === attribute);
  return match === undefined ? undefined : decodeEntities(match[2] ?? match[3] ?? "");
}

function tagEnd(text: string, open: number): number {
  let quote: string | undefined;
  for (let index = open + 1; index < text.length; index += 1) {
    const character = text[index]!;
    if (quote !== undefined) {
      if (character === quote) {
        quote = undefined;
      }
    } else if (character === '"' || character === "'") {
      quote = character;
    } else if (character === ">") {
      return index + 1;
    }
  }
  throw new Error("Protocol tag is not closed");
}

function requiredIndex(text: string, token: string, from: number): number {
  const index = text.indexOf(token, from);
  if (index < 0) {
    throw new Error("Protocol markup is not closed");
  }
  return index;
}

/**
 * Values of a start tag's `name` and `id` attributes, entities decoded. Every
 * attribute is matched in turn, so text inside another attribute's quoted
 * value is never read as an attribute.
 */
function namingAttributeValues(tag: string): string[] {
  return [...tag.matchAll(/\s([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/gu)]
    .filter(([, attribute]) => attribute === "name" || attribute === "id")
    .map((match) => decodeEntities(match[2] ?? match[3] ?? ""));
}

const SUMMARY_TAGS = new Set(["Purpose", "purpose", "Activation", "activation"]);

/**
 * The section's own purpose or activation; a nested block's does not describe the section. A section without one
 * names its rules before its opening words, so a rule that reaches beyond the first one's subject can still be found
 * from the index (owner question 123).
 */
function sectionSummary(sectionText: string): string {
  const children = sectionChildren(sectionText);
  const own = children.find(({ tag }) => SUMMARY_TAGS.has(tag));
  const rules = children.flatMap(({ tag, name }) => (tag === "Rule" || tag === "rule") && name !== undefined ? [name] : []);
  const lead = own !== undefined
    ? sectionText.slice(own.contentStart, own.contentEnd)
    : rules.length > 0 ? `Rules: ${rules.join(", ")}. ${sectionText}` : sectionText;
  const plain = decodeEntities(lead.replace(/<[^>]*>/gu, " "))
    .replace(/\s+/gu, " ")
    .trim();
  return plain.length <= SUMMARY_MAX_CHARACTERS
    ? plain
    : `${plain.slice(0, SUMMARY_MAX_CHARACTERS - 1).trimEnd()}…`;
}

function decodeEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);/giu, (_, hex: string) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#([0-9]+);/gu, (_, decimal: string) => String.fromCodePoint(Number.parseInt(decimal, 10)))
    .replace(/&lt;/gu, "<")
    .replace(/&gt;/gu, ">")
    .replace(/&quot;/gu, '"')
    .replace(/&apos;/gu, "'")
    .replace(/&amp;/gu, "&");
}

function sha256(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}
