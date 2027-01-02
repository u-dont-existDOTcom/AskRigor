import { atlasPlaceByKey, READER_HEALTH } from "./health-tree.js";
import { atlasSearchFold } from "./search.js";
import { contactDetailKinds, linkKinds } from "./contact-check.js";
import { pageGuardProblems } from "./page-guard.js";

export type PlaceChoice = { type: "place"; key: string; reason: string } |
  { type: "does_not_apply" } | { type: "no_fitting_place"; suggested_name: string };
export interface DeclaredPlaces {
  problem: PlaceChoice;
  kind: PlaceChoice;
  further?: { key: string; reason: string };
}
export interface TopicTag { name: string; other_names: string[] }
export interface Classification {
  places?: DeclaredPlaces;
  topic_tags?: TopicTag[];
}
export interface ClassificationEntry {
  /** Zero-based position in the original checked card, before any omissions; null is a card-level diagnostic only. */
  index: number | null;
  declaration: Classification;
  /** Paths and structural reasons only; never echo dropped input. */
  problems: string[];
}
const record = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v);
const exact = (v: Record<string, unknown>, keys: string[]) =>
  Object.keys(v).every(k => keys.includes(k)) && keys.every(k => Object.hasOwn(v, k));
const charCount = (s: string) => [...s].length;

function textProblem(value: unknown, min: number, max?: number): string | undefined {
  if (typeof value !== "string" || value.trim() !== value || charCount(value) < min ||
      (max !== undefined && charCount(value) > max))
    return max === undefined ? `expected at least ${min} trimmed characters` : `expected ${min}–${max} trimmed characters`;
  if (/(?![\u200c\u200d])[\p{Cc}\p{Cf}]/u.test(value)) return "control or format character";
  if (pageGuardProblems(value).length) return "page guard";
  if (contactDetailKinds(value).length) return "contact details";
  if (linkKinds(value).length) return "link";
  return undefined;
}

function placesOf(raw: unknown, problems: string[]): DeclaredPlaces | undefined {
  const fail = (path: string, why: string) => { problems.push(`places.${path}: ${why}`); return undefined; };
  if (!record(raw) || !Object.keys(raw).every(k => ["problem", "kind", "further"].includes(k)))
    return fail("group", "expected problem, kind and optional further");
  const cuts: string[] = [];
  const placeText = (value: unknown, path: string, limit: number): string | undefined => {
    // Screen the whole original string, including the suffix we will not keep.
    const why = textProblem(value, 1);
    if (why) return fail(path, why);
    const points = [...(value as string)];
    if (points.length <= limit) return value as string;
    cuts.push(`places.${path}: cut to ${limit} characters`);
    return points.slice(0, limit).join("");
  };
  const place = (value: unknown, path: string, group?: "problem" | "kind"): { key: string; reason: string } | undefined => {
    if (!record(value) || typeof value.key !== "string") return fail(path, "expected place key");
    const p = atlasPlaceByKey(value.key, true);
    const actualGroup = READER_HEALTH.subcategories.find(entry => entry.key === value.key)?.group;
    if (!p || (group === "problem" && actualGroup !== "problem" && p.key !== "society-and-history") ||
        (group === "kind" && actualGroup !== "kind") || (!group && actualGroup === undefined))
      return fail(path + ".key", "unknown or wrong group");
    // Surrounding whitespace in a reviewer's reason is harmless; interior controls and unsafe text still fail.
    const reason = placeText(typeof value.reason === "string" ? value.reason.trim() : value.reason, path + ".reason", 150);
    return reason === undefined ? undefined : { key: value.key, reason };
  };
  const choice = (v: unknown, path: "problem" | "kind"): PlaceChoice | undefined => {
    if (!record(v)) return fail(path, "expected one choice");
    if (v.type === "does_not_apply" && exact(v, ["type"])) return { type: v.type };
    if (v.type === "no_fitting_place" && exact(v, ["type", "suggested_name"])) {
      const suggested_name = placeText(v.suggested_name, path + ".suggested_name", 40);
      return suggested_name === undefined ? undefined : { type: v.type, suggested_name };
    }
    if (v.type === "place" && exact(v, ["type", "key", "reason"])) {
      const p = place(v, path, path);
      return p && { type: "place", ...p };
    }
    return fail(path, "expected exactly one choice");
  };
  const problem = choice(raw.problem, "problem"), kind = choice(raw.kind, "kind");
  let further: DeclaredPlaces["further"];
  if (Object.hasOwn(raw, "further")) {
    if (!record(raw.further) || !exact(raw.further, ["key", "reason"])) fail("further", "expected key and reason");
    else further = place(raw.further, "further");
  }
  if (!problem || !kind || (Object.hasOwn(raw, "further") && !further)) return undefined;
  if (problem.type === "place" && problem.key === "society-and-history" &&
      (kind.type !== "does_not_apply" || further)) return fail("kind/further", "outside health takes no kind or further place");
  if (further && problem.type !== "place" && kind.type !== "place") return fail("further", "requires a problem or kind place");
  const keys = [problem.type === "place" ? problem.key : undefined, kind.type === "place" ? kind.key : undefined, further?.key].filter(Boolean);
  if (new Set(keys).size !== keys.length) return fail("further", "duplicate place");
  problems.push(...cuts);
  return { problem, kind, ...(further ? { further } : {}) };
}

export function tagsOf(raw: unknown, problems: string[]): TopicTag[] | undefined {
  if (!Array.isArray(raw)) { problems.push("topic_tags: expected zero to five tags"); return undefined; }
  const tags = new Map<string, TopicTag>();
  const checked = (value: unknown, path: string, max: number): string | undefined => {
    const trimmed = typeof value === "string" ? value.trim() : value;
    const why = textProblem(trimmed, 2, max);
    if (why) { problems.push(path + ": " + why); return undefined; }
    if (trimmed !== value) problems.push(path + ": trimmed surrounding whitespace");
    if (!atlasSearchFold(trimmed as string)) { problems.push(path + ": empty folded name"); return undefined; }
    return trimmed as string;
  };
  raw.forEach((v, i) => {
    const path = `topic_tags[${i}]`;
    if (!record(v) || !exact(v, ["name", "other_names"]) || !Array.isArray(v.other_names)) {
      problems.push(path + ": expected name and other_names"); return;
    }
    const name = checked(v.name, path + ".name", 40);
    if (name === undefined) return;
    const folded = atlasSearchFold(name), previous = tags.get(folded);
    if (!previous && tags.size >= 5) { problems.push(path + ": five distinct tags already kept"); return; }
    if (previous) problems.push(path + ": merged duplicate folded tag");
    const tag = previous ?? { name, other_names: [] };
    const aliases = new Set(tag.other_names.map(atlasSearchFold));
    for (const [j, rawAlias] of v.other_names.entries()) {
      const aliasPath = `${path}.other_names[${j}]`;
      const alias = checked(rawAlias, aliasPath, 60);
      if (alias === undefined) continue;
      const f = atlasSearchFold(alias);
      if (f === folded || aliases.has(f)) { problems.push(aliasPath + ": duplicate folded name"); continue; }
      if (tag.other_names.length >= 10) { problems.push(aliasPath + ": ten distinct other names already kept"); continue; }
      aliases.add(f); tag.other_names.push(alias);
    }
    tags.set(folded, tag);
  });
  return tags.size || raw.length === 0 ? [...tags.values()] : undefined;
}

/** Strip the optional group before strict card parsing, hashing, storage or checking. */
export function splitAtlasClassification(card: unknown): { card: unknown; entries: ClassificationEntry[] } {
  if (!record(card) || !Array.isArray(card.findings)) return { card, entries: [] };
  const entries: ClassificationEntry[] = [];
  const { atlas_classification: _misplaced, ...ordinaryCard } = card;
  if (Object.hasOwn(card, "atlas_classification")) entries.push({ index: null, declaration: {},
    problems: ["atlas_classification: belongs inside a finding"] });
  const findings = card.findings.map((f, index) => {
    if (!record(f)) return f;
    const { atlas_classification: raw, topic_tags: _tags, places: _places, ...ordinary } = f;
    const declaration: Classification = {}, problems: string[] = [];
    for (const key of ["topic_tags", "places"]) {
      if (Object.hasOwn(f, key)) problems.push(key + ": belongs inside atlas_classification");
    }
    if (!Object.hasOwn(f, "atlas_classification")) {
      if (problems.length) entries.push({ index, declaration, problems });
      return ordinary;
    }
    if (!record(raw)) problems.push("atlas_classification: expected an object");
    else {
      if (Object.keys(raw).some(k => k !== "places" && k !== "topic_tags")) problems.push("atlas_classification: unknown field");
      if (Object.hasOwn(raw, "places")) {
        const places = placesOf(raw.places, problems);
        if (places) declaration.places = places;
      }
      if (Object.hasOwn(raw, "topic_tags")) {
        const tags = tagsOf(raw.topic_tags, problems);
        if (tags) declaration.topic_tags = tags;
      }
    }
    entries.push({ index, declaration, problems });
    return ordinary;
  });
  return { card: { ...ordinaryCard, findings }, entries };
}

/** Translate through the current tree, ignoring a key removed since the declaration. */
export function declaredPlaceKeys(places: DeclaredPlaces): string[] {
  return [places.problem.type === "place" ? places.problem.key : undefined,
    places.kind.type === "place" ? places.kind.key : undefined, places.further?.key]
    .filter((key): key is string => key !== undefined && atlasPlaceByKey(key, true) !== undefined);
}

/** The later card is authoritative if both forms were sent, matching finalize_research's merge policy.
 * Neither copy may reach the strict card parser with the optional raw group. */
export function splitAtlasClassificationCall(raw: Record<string, unknown>): { input: Record<string, unknown>; entries: ClassificationEntry[] } {
  const top = splitAtlasClassification(raw.findings_card);
  const input = { ...raw };
  if (Object.hasOwn(raw, "findings_card")) input.findings_card = top.card;
  if (record(raw.later_inputs) && Object.hasOwn(raw.later_inputs, "findings_card")) {
    const later = splitAtlasClassification(raw.later_inputs.findings_card);
    input.later_inputs = { ...raw.later_inputs, findings_card: later.card };
    return { input, entries: later.entries };
  }
  return { input, entries: top.entries };
}

export const classificationProblems = (entries: readonly ClassificationEntry[]): string[] =>
  entries.flatMap(e => e.problems.map(p => e.index === null ? `Atlas classification dropped: ${p}.`
    : `Finding ${e.index + 1}, AI Atlas classification ${p.includes(": cut to ") ? "shortened" : p.includes(": trimmed ") || p.includes(": merged ") ? "normalized" : "dropped"}: ${p}.`));
