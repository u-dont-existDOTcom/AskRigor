import { bareBoundaryBound, declaredBareAddress, possibleSentenceEnd } from "./bare-source-url.js";
import { untraceableCitationMarkers } from "./citation-markers.js";
import { displayedProse } from "./displayed-prose.js";
import { askRigorAddress, draftLinks } from "./own-account-readings.js";
import {
  ANSWER_READING_LABELS, ANSWER_READINGS, bracketWords, OWN_READING_LABELS, OWN_READINGS, ownBracketWords,
  type AnswerReading
} from "./source-reading.js";

/*
 * Owner answer 493, the open fourth choice (W55 point 7, 10 Dec 2026): may the final check hold an answer back when a
 * source's reading is not beside the source? That is not decided, so nothing here holds anything back, and the final
 * check never calls this module. It measures, on saved drafts, how often each of two exact placement rules would:
 *
 * - same_line: the reading's words sit on a line that shows the source's own label or link, or on the line after one;
 * - first_line: they sit on the first line showing the declared label, or the line after it. A source with no visible
 *   declared label uses its identifier, link or marker.
 *
 * Lines are the draft's own lines, blank ones left out, so "the line after" is the next line with text (a table's next
 * row, a list item's child, the next paragraph). Matching is exact, by form, in any language: both sides are compared
 * after Unicode compatibility folding, lower-casing and turning every run of marks and white space into one space, as a
 * declared quote is compared (a dash for a comma still matches); no word list judges meaning. A source whose label the draft never shows isn't one it uses, and a source whose reading the
 * draft never shows has its bracket missing under both rules.
 */

/** The two placement rules point 7 measures. */
export const PLACEMENT_RULES = ["same_line", "first_line"] as const;
export type PlacementRule = typeof PLACEMENT_RULES[number];

/** Where a source's reading sits under one rule: beside it, only elsewhere in the draft, or nowhere. */
export const PLACEMENTS = ["beside", "elsewhere", "missing"] as const;
export type Placement = typeof PLACEMENTS[number];

/** A source as the measure reads it: what the draft calls it, and the words that would say how it was read. */
export interface PlacementSource {
  /** The source's own label, link or marker, any of which shows it on a line (a name, an identifier, an address). */
  labels: readonly string[];
  firstLabel?: string;
  /** The words that say how it was read (a declared quote, or the bracket words AskRigor gives it). */
  readings: readonly string[];
}

export interface SourcePlacement {
  /** Whether any line shows one of the source's labels; a source the draft never shows is not counted. */
  shown: boolean;
  same_line: Placement;
  first_line: Placement;
}

/** A draft's lines with text, in order; the measure's lines. */
export function placementLines(draft: string): string[] {
  return draft.split(/\r\n|\r|\n/u).filter((line) => line.trim() !== "");
}

const form = (text: string): string => text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** Where one source's reading sits under each rule, read from the draft's lines (placementLines). */
export function sourcePlacement(lines: readonly string[], source: PlacementSource): SourcePlacement {
  const labels = source.labels.map(form).filter((label) => label !== "");
  const readings = source.readings.map(form).filter((reading) => reading !== "");
  const folded = lines.map(form);
  const labelLines = folded.flatMap((line, index) => labels.some((label) => line.includes(label)) ? [index] : []);
  const readingLines = new Set(folded.flatMap((line, index) =>
    readings.some((reading) => line.includes(reading)) ? [index] : []));
  if (labelLines.length === 0) return { shown: false, same_line: "missing", first_line: "missing" };
  if (readingLines.size === 0) return { shown: true, same_line: "missing", first_line: "missing" };
  const beside = (index: number) => readingLines.has(index) || readingLines.has(index + 1);
  const label = form(source.firstLabel ?? "");
  const firstLabel = label === "" ? -1 : folded.findIndex((line) => line.includes(label));
  return {
    shown: true,
    same_line: labelLines.some(beside) ? "beside" : "elsewhere",
    first_line: beside(firstLabel >= 0 ? firstLabel : labelLines[0]!) ? "beside" : "elsewhere"
  };
}

/** One saved draft, as the measure reads it: its text, its key sources and the readings it declares. */
export interface PlacementDraft {
  id?: string;
  answer_draft: string;
  key_sources?: ReadonlyArray<{ id: string; answer_marker?: string; read_depth?: string }>;
  source_reading?: ReadonlyArray<{ source: string; reading?: string; quote: string }>;
  later_inputs?: { source_reading?: ReadonlyArray<{ source: string; reading?: string; quote: string }> };
  /**
   * The links and source markers AskRigor has no record of, as a final check found them. Without it, every link that no
   * key source's id appears in (AskRigor's own addresses and the Atlas's left out), and every source marker.
   */
  unrecorded?: readonly string[];
}

export const PLACEMENT_SOURCE_TYPES = ["key_source", "unrecorded_link", "marker"] as const;
export type PlacementKind = typeof PLACEMENT_SOURCE_TYPES[number];

export interface DraftSourcePlacement {
  kind: PlacementKind;
  source: string;
  same_line: Placement;
  first_line: Placement;
}

export interface DraftPlacement {
  id: string;
  sources: DraftSourcePlacement[];
  /** Whether the rule finds a source whose reading isn't beside it (only elsewhere, or missing). */
  held: Record<PlacementRule, boolean>;
  /** Whether the rule finds a source whose reading the draft shows, but not beside it: what a placement hold adds. */
  held_for_placement: Record<PlacementRule, boolean>;
}

const isLink = (source: string): boolean => /^https?:\/\//iu.test(source);

/** Measurement only: without receipts, prefer an exact declaration; otherwise retain main's
 * prior placement-measure trimming approximation, so distinct Unicode paths do not collapse to
 * one host. This heuristic never classifies a source, enters the final check or holds an answer. */
export function placementBareAddress(candidate: string, declared: readonly string[] = []): string {
  const bound = bareBoundaryBound(candidate);
  if (bound === undefined) return candidate;
  const exact = declaredBareAddress(candidate, declared, bound);
  if (exact !== undefined) return exact;
  const separator = candidate.search(/[\p{Pi}\p{Pf}،（）［］｛｝〈〉《》「」『』【】〔〕、。，．！？：；]/u);
  const run = separator < 0 ? candidate : candidate.slice(0, separator);
  return run.slice(0, possibleSentenceEnd(run));
}

/** The sources a saved draft uses as evidence, each with its labels and reading words, and where its reading sits. */
export function draftPlacement(draft: PlacementDraft, index = 0, atlasPublicOrigin?: string): DraftPlacement {
  const text = draft.answer_draft;
  const lines = placementLines(text);
  const entries = [...(draft.source_reading ?? []), ...(draft.later_inputs?.source_reading ?? [])];
  const quotesFor = (source: string, keySource = false) => entries.filter((entry) => keySource
    ? entry.source.trim().toLowerCase() === source.trim().toLowerCase() : entry.source.trim() === source.trim())
    .map(({ quote }) => quote).filter((quote) => quote.trim() !== "");
  const keySources = draft.key_sources ?? [];
  const keyLinked = (link: string) => keySources.some(({ id }) => id.trim() !== "" &&
    link.toLowerCase().includes(id.trim().toLowerCase()));
  const declared = [...new Set(entries.map(({ source }) => source.trim()))].sort((a, b) => b.length - a.length);
  const links = [...new Set(draftLinks(displayedProse(text, true), (candidate) => placementBareAddress(candidate, declared)))]
    .filter((link) => !askRigorAddress(link, atlasPublicOrigin));
  const unrecorded = draft.unrecorded ?? [...links.filter((link) => !keyLinked(link)),
    ...untraceableCitationMarkers(text)];
  const ownWords = OWN_READINGS.flatMap((reading) => [ownBracketWords(reading), OWN_READING_LABELS[reading]]);
  const sources: DraftSourcePlacement[] = [];
  const add = (kind: PlacementKind, source: string, placement: PlacementSource) => {
    const found = sourcePlacement(lines, placement);
    if (found.shown) sources.push({ kind, source, same_line: found.same_line, first_line: found.first_line });
  };
  for (const { id, answer_marker: label, read_depth: depth } of keySources) {
    const reading = (ANSWER_READINGS as readonly string[]).includes(depth ?? "") ? depth as AnswerReading : undefined;
    const quotes = quotesFor(id, true);
    const defaultWords = reading === undefined ? [] : [bracketWords(reading), ANSWER_READING_LABELS[reading]];
    add("key_source", id, {
      labels: label ? [id, label] : [id], ...(label ? { firstLabel: label } : {}),
      readings: quotes.length > 0 ? quotes : defaultWords
    });
  }
  for (const source of [...new Set(unrecorded)]) {
    const quotes = quotesFor(source);
    add(isLink(source) ? "unrecorded_link" : "marker", source,
      { labels: [source], readings: quotes.length > 0 ? quotes : ownWords });
  }
  const rules = (test: (placement: Placement) => boolean) => Object.fromEntries(PLACEMENT_RULES.map((rule) =>
    [rule, sources.some((source) => test(source[rule]))])) as Record<PlacementRule, boolean>;
  return {
    id: draft.id ?? `draft-${index + 1}`,
    sources,
    held: rules((placement) => placement !== "beside"),
    held_for_placement: rules((placement) => placement === "elsewhere")
  };
}

export interface PlacementSummary {
  drafts: number;
  drafts_with_sources: number;
  held: Record<PlacementRule, number>;
  held_for_placement: Record<PlacementRule, number>;
  /** For each kind of source: how many the drafts use, and where their readings sit under each rule. */
  kinds: Record<PlacementKind, { used: number } & Record<PlacementRule, Record<Placement, number>>>;
}

/** The counts the owner decides the fourth choice with, over a set of measured drafts. */
export function summarizePlacements(drafts: readonly DraftPlacement[]): PlacementSummary {
  const count = (test: (draft: DraftPlacement, rule: PlacementRule) => boolean) => Object.fromEntries(PLACEMENT_RULES
    .map((rule) => [rule, drafts.filter((draft) => test(draft, rule)).length])) as Record<PlacementRule, number>;
  const kinds = Object.fromEntries(PLACEMENT_SOURCE_TYPES.map((kind) => {
    const used = drafts.flatMap(({ sources }) => sources.filter((source) => source.kind === kind));
    return [kind, { used: used.length, ...Object.fromEntries(PLACEMENT_RULES.map((rule) => [rule,
      Object.fromEntries(PLACEMENTS.map((placement) =>
        [placement, used.filter((source) => source[rule] === placement).length]))])) }];
  })) as PlacementSummary["kinds"];
  return {
    drafts: drafts.length,
    drafts_with_sources: drafts.filter(({ sources }) => sources.length > 0).length,
    held: count((draft, rule) => draft.held[rule]),
    held_for_placement: count((draft, rule) => draft.held_for_placement[rule]),
    kinds
  };
}
