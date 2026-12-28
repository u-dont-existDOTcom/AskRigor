import { officialWarningsEnabledFromEnv } from "../config.js";

export const OFFICIAL_WARNINGS_OMITTED = "Official warnings are switched off, so they were left out of the findings card.";
export const OFFICIAL_WARNINGS_RECHECK = "Official warnings are switched off. Check the card once more without them before saving it with the new receipt.";
export const OFFICIAL_WARNINGS_REVIEW_REFUSAL = "Official warnings are switched off; leave them out of this edit.";

const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/**
 * New cards only, including malformed cards kept for a second look. Remove the field before any parser,
 * privacy screen or digest sees it; do not retain its value or replace it with null. A stack rather than
 * recursion handles deeply nested malformed JSON. Never call this on existing stored records/refiles.
 */
export function withoutNewOfficialWarnings(raw: unknown): { card: unknown; omitted: boolean } {
  if (officialWarningsEnabledFromEnv() || raw === null || typeof raw !== "object") {
    return { card: raw, omitted: false };
  }
  const copyOf = (value: object): object => Array.isArray(value) ? [...value] : { ...value };
  const card = copyOf(raw);
  const seen = new WeakMap<object, object>([[raw, card]]);
  const pending: Array<[object, object]> = [[raw, card]];
  let omitted = false;
  while (pending.length > 0) {
    const [source, target] = pending.pop()!;
    for (const [key, value] of Object.entries(source)) {
      if (key === "official_warnings") {
        Reflect.deleteProperty(target, key);
        omitted = true;
        continue;
      }
      if (value === null || typeof value !== "object") continue;
      let copy = seen.get(value);
      if (copy === undefined) {
        copy = copyOf(value);
        seen.set(value, copy);
        pending.push([value, copy]);
      }
      Object.defineProperty(target, key, { value: copy, enumerable: true, configurable: true, writable: true });
    }
  }
  return { card: omitted ? card : raw, omitted };
}

/** A fresh caller may give the card at either input location. Preserve the normal precedence and duplicate rules. */
export function withoutNewOfficialWarningsInCall<T>(raw: T): { input: T; omitted: boolean } {
  if (!object(raw) || officialWarningsEnabledFromEnv()) return { input: raw, omitted: false };
  const top = withoutNewOfficialWarnings(raw.findings_card);
  const later = object(raw.later_inputs) ? withoutNewOfficialWarnings(raw.later_inputs.findings_card) : undefined;
  if (!top.omitted && !later?.omitted) return { input: raw, omitted: false };
  return { input: {
    ...raw,
    ...(top.omitted ? { findings_card: top.card } : {}),
    ...(later?.omitted ? { later_inputs: { ...raw.later_inputs as Record<string, unknown>, findings_card: later.card } } : {}),
  } as unknown as T, omitted: true };
}
