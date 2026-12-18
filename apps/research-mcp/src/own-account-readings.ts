import { z } from "zod";

import { BARE_SOURCE_URL, bareBoundaryBound, declaredBareAddress } from "./bare-source-url.js";
import { BRACKET_FORM } from "./full-protocol.js";
import { atlasOrigin } from "./atlas/lookup-tool.js";
import { joinRules, rule, type CheckRule } from "./check-rules.js";
import { untraceableCitationMarkers } from "./citation-markers.js";
import { LINK_CLOSE, LINK_OPEN, LINK_TARGET } from "./displayed-prose.js";
import {
  isOwnReading, ownReadingRank, OWN_READING_LIST, OWN_READINGS, SOURCE_READING_LIMITS, type OwnReading
} from "./source-reading.js";

/*
 * Owner answer 493 1c (10 December 2026): "Each such link or marker needs a declared reading the answer shows, or the
 * answer is not 'checked'." A source AskRigor has no record of is one of two exact forms in answer_draft: a link no
 * verified receipt in the check ties to a source (AskRigor's own addresses and the Atlas's left out), and one of
 * ChatGPT's source markers, in the form citation-markers.ts already matches. Each needs a later_inputs.source_reading
 * entry, the shape the AI already gives key sources: {source, reading, quote}, with source the link or marker exactly
 * as answer_draft has it, reading one of OWN_READINGS (only a partial or complete reading may be examined), and quote the
 * answer's words saying it, copied from answer_draft. With no entry, or an entry whose quote the draft doesn't show, the
 * read-depth check (rule 2) holds the answer back, naming each source and the three fields, so one round fixes it.
 *
 * What it does not check: where the words sit (the placement hold is the owner's open fourth choice, measured by
 * source-placement.ts and never called here); whether the AI's own account is true (nobody can check it: the panel lists
 * it apart, as the AI's account); and a source the answer names without a link or marker (the gap 1c accepts). Links and
 * markers are matched exactly, by form, in any language and field; no word list judges meaning. Gemini's final check is
 * a different module and takes no new input, so none of this reaches Gemini.
 */

/** A link's own record, as the gate reads it from the check's verified receipts. */
export interface LinkRecord {
  /** Whether any verified receipt in this check ties the link to a source, or the link is a key source's. */
  recorded: boolean;
  /** Whether a receipt shows source content was read, at least an abstract for a paper. */
  read: boolean;
}

/** One own-account reading the check accepted: the source as the draft has it, the reading, and whether a link. */
export const ownReadingCheckSchema = z.object({
  source: z.string(),
  kind: z.enum(["link", "marker"]),
  reading: z.enum(OWN_READINGS)
}).strict();
export type OwnReadingCheck = z.output<typeof ownReadingCheckSchema>;

/** The result's runtime field (owner answer 189a: runtime only): the panel's count line and the declared readings. */
export const ownReadingOutputSchema = z.object({
  linked: z.number().int().nonnegative(),
  read: z.number().int().nonnegative(),
  readings: z.array(ownReadingCheckSchema).max(SOURCE_READING_LIMITS.entries)
}).strict();
export type OwnReadingOutput = z.output<typeof ownReadingOutputSchema>;

/** What the gate's one block hands this module. */
export interface OwnAccountInput {
  draft: string;
  /** The draft's shown lines, as sourceLinkProse gives them with their links marked (draftLinks reads them). */
  lines: readonly string[];
  /** A link's record (recordOf), for a link that isn't AskRigor's own address or the Atlas's. */
  recordOf: (link: string, exact?: boolean) => LinkRecord;
  /** Whether the draft shows these words, as the check's other declared quotes are looked up. */
  shown: (quote: string) => boolean;
  /** later_inputs.source_reading's entries, as given. */
  entries: readonly { source: string; reading: string; quote: string }[];
  /** Whether an entry's source names a key source, as the gate matches key_sources' ids. */
  keySource?: (source: string) => boolean;
  /** The Atlas's public origin (ASKRIGOR_ATLAS_PUBLIC_ORIGIN, by default https://askrigor.com). */
  atlasPublicOrigin?: string | undefined;
}

/** What the gate's block does with it: one blocking step, notes, and the result's field. */
export interface OwnAccountCheck {
  /** The read_depth step, when any source with no record lacks a shown reading. */
  step?: CheckRule;
  notes: CheckRule[];
  output?: OwnReadingOutput;
  /** The sources with no record, exactly as the draft has them, for tests and the placement measure. */
  unrecorded: Array<{ source: string; kind: "link" | "marker" }>;
}

/** The most sources a step names before it counts the rest. */
const NAMED = 60;

/** Whether a link is one of AskRigor's own addresses or the Atlas's, which no reading is asked for. */
export function askRigorAddress(link: string, atlasPublicOrigin?: string): boolean {
  let host: string;
  try {
    host = new URL(link).hostname.toLowerCase();
  } catch {
    return false;
  }
  const atlas = new URL(atlasOrigin(atlasPublicOrigin)).hostname.toLowerCase();
  return host === "askrigor.com" || host.endsWith(".askrigor.com") || host === atlas;
}

// The marks a placeholder for a marked link takes while bare addresses are found around it (never in a shown line).
const PLACE = "\u0005";
/**
 * Every web address the draft's shown lines link, in order: a Markdown link's destination exactly as written (whatever
 * follows it, in any script), and maximal bare candidates up to a structural delimiter. The resolver settles
 * ambiguous candidates, and scanning resumes from a settled end. Without a resolver this only enumerates candidates
 * (for fixtures).
 * A link's own text is not read for addresses, as the check reads links (linkTargets).
 */
export function draftLinks(lines: readonly string[],
  resolveBare: (address: string) => string | undefined = (address) => address): string[] {
  const links: string[] = [];
  for (const line of lines) {
    const marked: string[] = [];
    const parts: string[] = [];
    const starts: number[] = [];
    for (let at = 0; at < line.length; at += 1) {
      const character = line[at]!;
      if (character === LINK_OPEN) starts.push(parts.length);
      else if (character === LINK_TARGET) {
        parts.length = starts.pop() ?? parts.length;
        const close = line.indexOf(LINK_CLOSE, at);
        const end = close < 0 ? line.length : close;
        parts.push(` ${PLACE}${marked.length}${PLACE} `);
        marked.push(line.slice(at + 1, end));
        at = end;
      } else if (character !== PLACE) parts.push(character);
    }
    const pattern = new RegExp(`${PLACE}([0-9]+)${PLACE}|${BARE_SOURCE_URL}`, "giu");
    const text = parts.join("");
    for (let found; (found = pattern.exec(text)) !== null;) {
      const index = found[1];
      const candidate = found[0];
      const link = index === undefined ? resolveBare(candidate) : marked[Number(index)]!.trim();
      if (link !== undefined && /^https?:\/\/[^\s]/iu.test(link)) {
        links.push(link);
        // A settled shorter address leaves neighboring prose, which may include another address.
        if (index === undefined && link.length < candidate.length) pattern.lastIndex = found.index + link.length;
      }
    }
  }
  return links;
}

/**
 * 1c's check of one draft: the sources with no record, the entries that declare them, and what is held back. Exact: a
 * link matches an entry whose source is that link, character for character, and a marker one whose source is that
 * marker.
 */
export function checkOwnAccountReadings(input: OwnAccountInput): OwnAccountCheck {
  const own = input.entries.filter((entry) => isOwnReading(entry.reading));
  const declared = [...new Set(own.map(({ source }) => source.trim()))].sort((a, b) => b.length - a.length);
  const ambiguous = new Set<string>();
  const records = new Map<string, LinkRecord>();
  const record = (link: string) => {
    if (!records.has(link)) records.set(link, input.recordOf(link));
    return records.get(link)!;
  };
  // Class rule: only an explicit delimiter (handled by draftLinks), or an exact declared or receipted
  // address matching here with Gemini's bound settles an ambiguous bare address. No script or punctuation
  // list decides where it ends; no character valid inside an address ends one. If neither settles it, ask
  // the AI to delimit it and never classify a guessed address as unseen or count it as a link.
  const resolveBare = (candidate: string): string | undefined => {
    const bound = bareBoundaryBound(candidate);
    if (declared.includes(candidate) || bound === undefined || askRigorAddress(candidate, input.atlasPublicOrigin)) return candidate;
    const exact = declaredBareAddress(candidate, declared, bound);
    if (exact !== undefined) return exact;
    // The bound can itself match an exact recorded identity (e.g. an NCT or PMID followed by prose).
    // Do not search arbitrary substrings. A receipt's canonicalization may match both spellings;
    // in that case it has not settled the end, so request a delimiter.
    const prefix = candidate.slice(0, bound);
    const fullRecord = input.recordOf(candidate, true).recorded;
    const prefixRecord = input.recordOf(prefix, true).recorded;
    if (fullRecord !== prefixRecord) return fullRecord ? candidate : prefix;
    ambiguous.add(candidate);
    return undefined;
  };
  const links = [...new Set(draftLinks(input.lines, resolveBare))]
    .filter((link) => !askRigorAddress(link, input.atlasPublicOrigin));
  const unrecorded: OwnAccountCheck["unrecorded"] = [
    ...links.filter((link) => !record(link).recorded).map((source) => ({ source, kind: "link" as const })),
    ...untraceableCitationMarkers(input.draft).map((source) => ({ source, kind: "marker" as const }))
  ];
  const notes: CheckRule[] = [];
  const readings: OwnReadingCheck[] = [];
  const missing: CheckRule[] = [];
  for (const { source, kind } of unrecorded) {
    const given = own.filter((entry) => entry.source.trim() === source);
    const shown = given.filter((entry) => input.shown(entry.quote)).sort((a, b) =>
      ownReadingRank(b.reading as OwnReading) - ownReadingRank(a.reading as OwnReading))[0];
    if (shown !== undefined) {
      readings.push({ source, kind, reading: shown.reading as OwnReading });
      if (given.length > 1) notes.push(
        rule`source_reading gives multiple entries for ${source}. The check kept the deepest reading shown in the answer: ${shown.reading}.`);
      continue;
    }
    if (kind === "link" && source.length > SOURCE_READING_LIMITS.linkCharacters) {
      missing.push(rule`${source.slice(0, 160)}… (address exceeds ${SOURCE_READING_LIMITS.linkCharacters} characters; use a shorter exact source link in answer_draft)`);
      continue;
    }
    missing.push(given.length === 0 ? rule`${source}` : rule`${source} (its entry's quote is not in the answer)`);
  }
  // An own-account entry for a source AskRigor has a record of, for a key source named by its id, or for one the draft
  // doesn't hold, is a note: the result already names the words for a recorded source and for a key source (the review
  // of W55's first build: an entry for a key source's id was told the answer doesn't link it), and an entry for nothing
  // in the draft says nothing.
  const named = new Set(unrecorded.map(({ source }) => source));
  for (const entry of own) {
    const source = entry.source.trim();
    if (named.has(source)) continue;
    notes.push(askRigorAddress(source, input.atlasPublicOrigin)
      ? rule`source_reading gives ${source} the declared reading ${entry.reading}, which is an AskRigor address and needs no entry: leave it out.`
      : links.includes(source)
      ? joinRules(rule`source_reading gives ${source} the declared reading ${entry.reading}, but AskRigor has a record `,
        "of it: say beside it the reading AskRigor's result names, and leave the entry out.")
      : input.keySource?.(source) === true
      ? joinRules(rule`source_reading gives ${source} the declared reading ${entry.reading}, but it is a key source, `,
        "which needs a key-source reading: give it the reading finalize_research's result names for it, and ",
        "leave this entry out.")
      : joinRules(rule`source_reading gives ${source} the declared reading ${entry.reading}, but the answer doesn't `,
        "link it or hold it as a source marker: give the link or marker exactly as answer_draft has it, or leave the ",
        "entry out."));
  }
  const unreadStep = missing.length === 0 ? undefined : joinRules(
    rule`The answer uses ${missing.length === 1 ? rule`a source` : rule`${missing.length} sources`} AskRigor has no `,
    rule`record of: ${joinRules(...missing.slice(0, NAMED).flatMap((name, index) => index === 0 ? [name]
      : [rule`; `, name]))}`,
    missing.length > NAMED ? rule`, and ${missing.length - NAMED} more` : rule``,
    rule`. For each, say beside it how you read it, in the answer's language, and give later_inputs.source_reading `,
    rule`an entry {source, reading, quote}: source the link exactly as answer_draft has it; reading one of `,
    rule`${OWN_READING_LIST}; and quote those words, copied from answer_draft. Add "unseen by AskRigor" to the note `,
    "in the answer's language.",
    " If a link is another address of a source AskRigor read, use the address AskRigor's result gave.",
    " If the source is a trial registration, pass the research_receipt from fetch_clinical_trial when it returned that record.",
    " " + BRACKET_FORM,
    unrecorded.some(({ kind }) => kind === "marker")
      ? " Replace each ChatGPT source marker with its source's link and give the entry for that link." : "");
  const candidates = [...ambiguous];
  const delimiterStep = candidates.length === 0 ? undefined : joinRules(
    rule`The end of ${candidates.length === 1 ? rule`this bare address` : rule`these ${candidates.length} bare addresses`} is not settled: `,
    joinRules(...candidates.slice(0, NAMED).flatMap((source, index) => [
      ...(index === 0 ? [] : [rule`; `]),
      rule`${source.length > SOURCE_READING_LIMITS.linkCharacters ? source.slice(0, 160) + "…" : source}`
    ])),
    candidates.length > NAMED ? rule`, and ${candidates.length - NAMED} more` : rule``,
    ". Put the exact address in angle brackets or use a Markdown link. The check has not classified these candidates as read or unread.");
  const step = unreadStep === undefined ? delimiterStep : delimiterStep === undefined ? unreadStep
    : joinRules(unreadStep, " ", delimiterStep);
  const linked = links.length;
  const read = links.filter((link) => record(link).read).length;
  return {
    ...(step === undefined ? {} : { step }),
    notes,
    unrecorded,
    ...(linked === 0 && readings.length === 0 ? {} : { output: { linked, read, readings } })
  };
}
