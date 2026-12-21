import { untraceableCitationMarkers } from "../../apps/research-mcp/src/citation-markers.js";
import { sourceLinkProse } from "../../apps/research-mcp/src/source-link-prose.js";
import { askRigorAddress, draftLinks } from "../../apps/research-mcp/src/own-account-readings.js";
import {
  finalizeResearch, normalizeIdentifier, type FinalizeResearchOptions
} from "../../apps/research-mcp/src/research-finalization-gate.js";
import { ANSWER_READING_LABELS, ownBracketWords, type AnswerReading } from "../../apps/research-mcp/src/source-reading.js";

type Entry = { source: string; reading?: string; quote: string };
type KeySource = { id: string; read_depth?: string; other_route?: string };

/** The reading a fixture's answer gives a key source: its declared read_depth, or another tool's for a lead read so. */
export function fixtureReading({ read_depth, other_route }: KeySource): AnswerReading {
  return other_route === "read" ? "other_tool"
    : read_depth !== undefined && Object.hasOwn(ANSWER_READING_LABELS, read_depth)
      ? read_depth as AnswerReading : "found_in_search";
}

/** The words a fixture's answer gives for a key source: its declared reading's, or plain words when it declares none. */
export function fixtureReadingWords(source: KeySource): string {
  return source.other_route !== "read" && (source.read_depth === undefined ||
    !Object.hasOwn(ANSWER_READING_LABELS, source.read_depth))
    ? "read for this answer" : ANSWER_READING_LABELS[fixtureReading(source)];
}

export function withFixtureFunding<T>(input: T): T {
  if (input === null || typeof input !== "object") return input;
  const raw = input as Record<string, unknown>;
  const later = raw.later_inputs as Record<string, unknown> | undefined;
  const funded = (keys: unknown[]) => keys.map((entry) =>
    entry !== null && typeof entry === "object" ? { funding: "lesser_tie", ...entry } : entry);
  if (Array.isArray(later?.key_sources)) {
    return { ...raw, later_inputs: { ...later, key_sources: funded(later.key_sources) } } as T;
  }
  return Array.isArray(raw.key_sources) ? { ...raw, key_sources: funded(raw.key_sources) } as T : input;
}

/**
 * The owner, 5 Nov 2026: an answer citing a key source says beside it how it was read, and source_reading gives that
 * reading and copies those words, or the read_depth check holds the answer back. Fixtures that isolate other checks
 * get, for each key source without an entry, an entry in later_inputs giving its declared read_depth as its reading and
 * quoting that reading's words, and those words, when the draft
 * doesn't show them yet, in a paragraph of their own at its end, so the reading check changes no other check. Entries a
 * fixture gives itself, at the top level or in later_inputs, are kept, and so is a call without key sources or a draft.
 * A fixture whose test sets later_inputs aside takes the entries at the top level, which the runtime also reads.
 */
export function withSourceReading<T>(
  input: T,
  { topLevel = false, check }: { topLevel?: boolean; check?: FinalizeResearchOptions } = {}
): T {
  const secret = process.env.ASKRIGOR_FINALIZATION_SIGNING_SECRET;
  const options = check ?? (secret === undefined ? undefined : { secret });
  return withOwnReadings(withKeySourceReading(input, { topLevel, check }), options, topLevel);
}

/**
 * Owner answer 493 1c (10 Dec 2026): each link no verified receipt ties to a source, and each ChatGPT source marker,
 * needs the AI's own account of how it was read, beside it and in later_inputs.source_reading, or the read_depth check
 * holds the answer back. As for key sources (5 Nov 2026), fixtures that isolate other checks get, with the check's
 * options, an entry for each such source, reading own_search_result and quoting that reading's words, which a
 * paragraph of their own at the draft's end shows, so 1c changes no other check. Which links have a record is the
 * check's to say: give each candidate an entry first, then keep the candidates in its reported readings. Entries a fixture gives itself are kept.
 */
function withOwnReadings<T>(input: T, options: FinalizeResearchOptions | undefined, topLevel: boolean): T {
  if (options === undefined || input === null || typeof input !== "object") return input;
  const raw = input as Record<string, unknown>;
  if (typeof raw.answer_draft !== "string" || raw.answer_draft.trim() === "") return input;
  const draft = raw.answer_draft;
  const later = raw.later_inputs !== null && typeof raw.later_inputs === "object" && !Array.isArray(raw.later_inputs)
    ? raw.later_inputs as Record<string, unknown> : {};
  const atTop = Array.isArray(raw.source_reading) || (topLevel && !Array.isArray(later.source_reading));
  const given = (Array.isArray(raw.source_reading) ? raw.source_reading
    : Array.isArray(later.source_reading) ? later.source_reading : []) as Entry[];
  const named = new Set(given.map(({ source }) => String(source).trim()));
  const lines = sourceLinkProse(draft);
  const candidates = [...new Set([...draftLinks(lines), ...untraceableCitationMarkers(draft)])]
    .filter((source) => !named.has(source) && !askRigorAddress(source, process.env.ASKRIGOR_ATLAS_PUBLIC_ORIGIN));
  if (candidates.length === 0) return input;
  const words = ownBracketWords("own_search_result");
  const build = (sources: readonly string[]): T => {
    if (sources.length === 0) return input;
    const entries = [...given, ...sources.map((source) => ({ source, reading: "own_search_result", quote: words }))];
    return {
      ...input,
      ...(draft.toLowerCase().includes(words.toLowerCase()) ? {}
        : { answer_draft: `${draft}\n\nHow each other source was read: ${words}.` }),
      ...(atTop ? { source_reading: entries } : { later_inputs: { ...later, source_reading: entries } })
    };
  };
  try {
    const checked = finalizeResearch(build(candidates), options).own_reading;
    if (checked === undefined) return build(candidates);
    const unrecorded = new Set(checked.readings.map(({ source }) => source));
    return build(candidates.filter((source) => unrecorded.has(source)));
  } catch {
    return input;
  }
}

function withKeySourceReading<T>(
  input: T,
  { topLevel = false, check }: { topLevel?: boolean; check?: FinalizeResearchOptions } = {}
): T {
  if (input === null || typeof input !== "object") return input;
  input = withFixtureFunding(input);
  const raw = input as Record<string, unknown>;
  const later = raw.later_inputs !== null && typeof raw.later_inputs === "object" && !Array.isArray(raw.later_inputs)
    ? raw.later_inputs as Record<string, unknown> : {};
  const keys = later.key_sources ?? raw.key_sources;
  const keySources = Array.isArray(keys) ? keys as KeySource[] : [];
  if (typeof raw.answer_draft !== "string" || raw.answer_draft.trim() === "" || keySources.length === 0) return input;
  const atTop = Array.isArray(raw.source_reading) || (topLevel && !Array.isArray(later.source_reading));
  const given = (Array.isArray(raw.source_reading) ? raw.source_reading
    : Array.isArray(later.source_reading) ? later.source_reading : []) as Entry[];
  const named = new Set(given.map(({ source }) => normalizeIdentifier(String(source))));
  // With the check's options (by default, the receipts' secret the server reads), each added entry gives the reading
  // the check verifies, read from a check of the call as it stands, so a fixture declaring a lower read_depth than its
  // receipts show draws no note that it claims less.
  const secret = process.env.ASKRIGOR_FINALIZATION_SIGNING_SECRET;
  const options = check ?? (secret === undefined ? undefined : { secret });
  const verified = new Map<string, AnswerReading>();
  if (options !== undefined) {
    try {
      for (const { source, reading } of finalizeResearch(input, options).source_reading ?? []) {
        verified.set(normalizeIdentifier(source), reading);
      }
    } catch {
      // A fixture the check can't read keeps its declared readings.
    }
  }
  const unread = new Set<string>();
  const build = (): T => {
    const added: Entry[] = [];
    for (const source of keySources) {
      const key = typeof source?.id === "string" ? normalizeIdentifier(source.id) : undefined;
      if (key === undefined || named.has(key) || added.some(({ source: id }) => normalizeIdentifier(id) === key)) continue;
      const reading = unread.has(key) ? "inaccessible" as const : verified.get(key);
      added.push(reading === undefined
        ? { source: source.id, reading: fixtureReading(source), quote: fixtureReadingWords(source) }
        : { source: source.id, reading, quote: ANSWER_READING_LABELS[reading] });
    }
    if (added.length === 0) return input;
    const shown = (raw.answer_draft as string).toLowerCase();
    const words = [...new Set(added.map(({ quote }) => quote))].filter((quote) => !shown.includes(quote.toLowerCase()));
    const entries = [...given, ...added];
    return {
      ...input,
      ...(words.length === 0 ? {} : { answer_draft: `${raw.answer_draft as string}\n\nHow each study was read: ${words.join("; ")}.` }),
      ...(atTop ? { source_reading: entries } : { later_inputs: { ...later, source_reading: entries } })
    };
  };
  const first = build();
  if (options === undefined) return first;
  // A source the check verifies no reading for (its read_depth refused, or left out) is held to what its receipts show
  // (the recheck of 5 Nov 2026): where its declared reading claims more than they show, the fixture gives a reading of
  // nothing, which claims no more than any, so the reading check changes no other check.
  try {
    const steps = finalizeResearch(first, options).next_steps;
    for (const source of keySources) {
      if (typeof source?.id !== "string" || source.other_route === "read") continue;
      const step = `source_reading gives ${source.id} the reading `;
      if (steps.some((text) => text.startsWith(step))) unread.add(normalizeIdentifier(source.id));
    }
  } catch {
    return first;
  }
  return unread.size === 0 ? first : build();
}
