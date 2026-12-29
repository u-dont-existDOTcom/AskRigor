/** Offline review notes only. No provider execution, receipt issuance or publication writes. */
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

import { externalStudyRelationshipSchema } from "../packages/contracts/src/study-external-evidence.js";
import { normalizeDoiIdentifier } from "../packages/sources/src/doi.js";

const text = z.string().trim().min(1).max(2000);
const doi = text.transform(normalizeDoiIdentifier).pipe(text);
const claim = z.strictObject({
  experiment: text, sample: text, arm: text, outcome: text, time: text, analysis: text,
});
const count = z.strictObject({
  name: text, part: z.int().nonnegative(), total: z.int().positive(),
}).refine(({ part, total }) => part <= total);
const check = z.strictObject({
  forDigest: z.string().regex(/^[0-9a-f]{64}$/u).optional(),
  identity: z.enum(["matched", "mismatch", "unknown"]),
  scope: z.enum(["matched", "different", "unknown"]),
  location: text, finding: text, impact: text, reply: text,
  correction: text.optional(), independence: text.optional(),
  counts: z.array(count).max(50).optional(),
});
// Preserve displayed precision and the source's measure. Do not infer one statistic from another.
const figure = z.strictObject({
  metric: text, value: text.optional(), n: z.int().positive().optional(),
  normalizedR: z.string().max(64).regex(/^[+-]?(?:0?(?:\.\d+)|0|1(?:\.0+)?)$/u).optional(),
});
const common = {
  key: text, kind: z.enum(["replication", "finding"]), original: doi, comparison: doi.optional(),
  observed: z.iso.date(), version: text, source: text,
};
const observation = z.discriminatedUnion("status", [
  z.strictObject({
    ...common, status: z.literal("available"), upstream: text.nullable().optional(),
    stage: z.enum(["provisional", "human_reviewed", "responded", "unknown"]),
    label: text.nullable(), claim, check: check.optional(), response: text.optional(),
    figures: z.strictObject({ original: figure, comparison: figure }).optional(),
  }),
  z.strictObject({ ...common, status: z.enum(["not_run", "no_match", "unavailable", "withdrawn"]) }),
]).refine(row => {
  const site = "https://metascienceobservatory.org/";
  const searchOnly = row.status !== "available" && row.status !== "withdrawn";
  if (row.kind === "replication") {
    return row.source === site + "replications-database"
      && (row.comparison !== undefined || searchOnly) && row.comparison !== row.original;
  }
  const prefix = site + "scaling-forensic-metascience/findings/papers/";
  if (searchOnly && row.source === prefix.slice(0, -1)) return row.comparison === undefined;
  return row.comparison === undefined && !(row.status === "available" && row.figures) && row.source.startsWith(prefix)
    && !/[?#]/u.test(row.source)
    && row.source.slice(prefix.length).toLowerCase() === row.original.replaceAll("/", "--");
});

const input = z.strictObject({
  focus: doi.optional(),
  observations: z.array(observation).min(1).max(5000),
  forrt: z.array(externalStudyRelationshipSchema.refine(r => r.provider === "forrt")).max(2000).optional(),
});

type Row = z.infer<typeof observation>;
type Available = Extract<Row, { status: "available" }>;
type Check = z.infer<typeof check>;
type Count = z.infer<typeof count>;

// Compute ordinary half-up rounding of the original fraction once, even near a tie.
function percentage(value: Count) {
  const divisor = BigInt(value.total);
  const tenths = (BigInt(value.part) * 2000n + divisor) / (2n * divisor);
  return { ...value, percent: String(tenths / 10n) + "." + String(tenths % 10n) };
}

// Zod builds the objects in schema order. Re-reading the same source later or
// amending a local note must not look like a revision by the source.
function digest(row: Row) {
  const { observed, key, ...snapshot } = row;
  const content = { ...snapshot, check: undefined };
  return createHash("sha256").update(JSON.stringify(content)).digest("hex");
}

function reviewHistory(rows: Row[]) {
  let prior: Row | undefined;
  let previous: string | null = null;
  let lastAvailable: Available | null = null;
  let currentCheck: Check | undefined;
  let held = false;
  let changed = false;
  const history = rows.map(row => {
    if (prior && (row.observed < prior.observed || row.kind !== prior.kind ||
      row.original !== prior.original || row.comparison !== prior.comparison)) {
      throw new Error("Use chronological observations and a stable work identity per key");
    }
    const hash = digest(row);
    if (row.status === "available") {
      if (lastAvailable && digest(lastAvailable) !== hash) {
        changed = true;
        currentCheck = undefined;
      }
      // Once revised, a copied note must not vouch for the new bytes.
      // A prior mismatch stays quarantined until a new check explicitly clears it.
      if (row.check && (row.check.forDigest === hash || (!changed && !row.check.forDigest))) {
        currentCheck = row.check;
        held = row.check.identity !== "matched" || row.check.scope !== "matched";
        changed = false;
      } else if (row.check) {
        currentCheck = undefined;
        changed = true;
      }
      lastAvailable = row;
    } else if (row.status === "withdrawn") {
      currentCheck = undefined;
      changed = true;
    }
    const entry = { snapshot: row, digest: hash, previous };
    prior = row;
    previous = hash;
    return entry;
  });
  const latest = rows.at(-1)!;
  function action() {
    if (latest.status === "withdrawn") return "recheck";
    if (latest.status !== "available") return "unknown";
    if (held) return "hold";
    if (changed) return "recheck";
    if (!currentCheck) return "inspect";
    return "review_recorded";
  }
  const active = latest.status === "available" ? currentCheck : undefined;
  return {
    latest, lastAvailable, history, digest: history.at(-1)!.digest, previous: history.at(-1)!.previous,
    action: action(), check: active,
    percentages: active?.counts?.map(percentage) ?? [],
  };
}

type Effect = { claim: Available["claim"]; keys: string[]; labels: string[]; conflict: boolean; recheck: boolean };
type Relationship = z.infer<typeof externalStudyRelationshipSchema>;
const pairKey = (original: string, comparison: string) => JSON.stringify([original, comparison]);

/** A pair indexes possible overlap only. It never supplies an effect verdict or a vote. */
export function review(raw: unknown) {
  const { observations, forrt, focus } = input.parse(raw);
  // Check full histories first. A filtered view must not hide a key reused for another study.
  const all = Array.from(Map.groupBy(observations, row => row.key).values(), reviewHistory);
  const records = all.filter(({ latest }) => !focus || latest.original === focus || latest.comparison === focus);
  const relevant = new Set(records.map(r => r.latest.key));
  const identified = all.map(r => r.latest).filter((row): row is Available =>
    row.status === "available" && !!row.upstream);
  const upstreamConflicts = [];
  for (const [upstream, rows] of Map.groupBy(identified, r => r.upstream!)) {
    const identities = new Set(rows.map(r => JSON.stringify([r.kind, r.original, r.comparison, r.claim])));
    if (identities.size > 1 && rows.some(row => relevant.has(row.key))) {
      upstreamConflicts.push({ upstream, keys: rows.map(r => r.key) });
    }
  }
  const pairs = new Map<string, {
    original: string; comparison: string; effects: Map<string, Effect>; forrt: Relationship[];
  }>();
  for (const { latest, action } of records) {
    if (latest.status !== "available" || !latest.comparison || action === "hold") continue;
    const { original, comparison, claim, label, key } = latest;
    const id = pairKey(original, comparison);
    if (!pairs.has(id)) pairs.set(id, { original, comparison, effects: new Map(), forrt: [] });
    const effects = pairs.get(id)!.effects;
    const effectId = JSON.stringify(claim);
    const effect: Effect = effects.get(effectId) ?? { claim, keys: [], labels: [], conflict: false, recheck: false };
    effect.keys.push(key);
    if (action === "recheck") effect.recheck = true;
    if (label !== null && !effect.labels.includes(label)) effect.labels.push(label);
    effect.conflict = effect.labels.length > 1;
    effects.set(effectId, effect);
  }
  const unmatched: Relationship[] = [];
  const seen = new Map<string, string>();
  for (const relation of forrt ?? []) {
    const prior = seen.get(relation.relationship_hash);
    const serialized = JSON.stringify(relation);
    if (prior && prior !== serialized) throw new Error("Conflicting FORRT records for one hash");
    if (prior) continue;
    seen.set(relation.relationship_hash, serialized);
    const a = relation.original_identity.doi;
    const b = relation.repetition_identity.doi;
    if (focus && a !== focus && b !== focus) continue;
    const pair = a && b && relation.relationship_kind === "replication" ? pairs.get(pairKey(a, b)) : undefined;
    if (!pair) unmatched.push(relation);
    else pair.forrt.push(relation);
  }
  return {
    purpose: "local_review_only", focus, records, upstreamConflicts,
    localStatus: records.length ? "recorded" : "no_local_observation",
    pairs: Array.from(pairs.values(), p => ({ ...p, effects: [...p.effects.values()] })),
    forrtProvided: forrt !== undefined, unmatched,
  };
}

const invalid = { ok: false, error: "Invalid local review input" } as const;
const maxBytes = 4 * 1024 * 1024;
export function run(json: string) {
  try {
    if (Buffer.byteLength(json) > maxBytes) return invalid;
    return { ok: true, report: review(JSON.parse(json)) } as const;
  } catch {
    return invalid;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > maxBytes) break;
    chunks.push(chunk);
  }
  const result = size > maxBytes ? invalid : run(Buffer.concat(chunks).toString("utf8"));
  if (result.ok) console.log(JSON.stringify(result.report, null, 2));
  else {
    console.error(result.error);
    process.exitCode = 1;
  }
}
