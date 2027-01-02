// Offline only: JSON is the exact corrected PUBLIC ShownFinding projection used for the legacy digests.
// Run with npx tsx scripts/bind-atlas-reader-evidence.mts public-projection.json [--write].
// Never fetch, infer missing counts from prose, or bind a legacy-unbound entry. Print only P numbers and outcomes.
// Public pages strip a final full stop from outcomes, group names and follow-up. If the underlying
// record contains that punctuation, its exact evidence digest will differ and the summary stays hidden.
import { readFileSync, writeFileSync } from "node:fs";
import { ATLAS_READER_TEXTS, readerEvidenceDigest, readerFindingDigest, type ReaderFinding } from "../apps/research-mcp/src/atlas/reader-texts.js";

const [file, ...flags] = process.argv.slice(2);
if (!file || flags.some(flag => flag !== "--write")) throw new Error("Supply an offline public projection JSON file [--write]");
const records: unknown = JSON.parse(readFileSync(file, "utf8"));
if (!Array.isArray(records)) throw new Error("Expected an array of public ShownFinding records");
const nullableText = (x: unknown) => x === null || typeof x === "string";
const identifiers = (s: unknown): boolean => !!s && typeof s === "object" &&
  Array.isArray((s as { identifiers?: unknown }).identifiers) &&
  (s as { identifiers: Array<{ scheme?: unknown; value?: unknown }> }).identifiers.every(i =>
    i && typeof i.scheme === "string" && typeof i.value === "string");
const complete = (f: ReaderFinding): boolean => typeof f.claim === "string" &&
  [null, "high", "moderate", "low", "very_low"].includes(f.certainty) && nullableText(f.question) && nullableText(f.appliesTo) &&
  Array.isArray(f.sources) && f.sources.every(identifiers) &&
  Array.isArray(f.numbers) && f.numbers.every(n => n && [n.outcome, n.option, n.comparator, n.followUp].every(x => typeof x === "string") &&
    [n.optionEvents, n.optionTotal, n.comparatorEvents, n.comparatorTotal].every(x => Number.isSafeInteger(x) && x >= 0) &&
    n.optionTotal > 0 && n.comparatorTotal > 0 && n.optionEvents <= n.optionTotal && n.comparatorEvents <= n.comparatorTotal &&
    ["fewer", "more"].includes(n.better) && typeof n.harmsNoneFound === "boolean" && (n.source === null || identifiers(n.source)));
const byNumber = new Map<string, ReaderFinding>();
for (const record of records) {
  if (!record || typeof record.publicationNumber !== "string" || byNumber.has(record.publicationNumber)) throw new Error("Invalid or duplicate publication number");
  byNumber.set(record.publicationNumber, record);
}
const target = new URL("../apps/research-mcp/src/atlas/reader-texts.ts", import.meta.url);
let content = readFileSync(target, "utf8");
for (const [number, text] of Object.entries(ATLAS_READER_TEXTS)) {
  if (text.held !== undefined) { console.log(number, "held (skipped)"); continue; }
  if (text.findingDigest === undefined) { console.log(number, "unbound (legacy)"); continue; }
  const f = byNumber.get(number);
  const digest = f !== undefined && complete(f) && readerFindingDigest(f) === text.findingDigest ? readerEvidenceDigest(f, text) : undefined;
  console.log(number, digest ?? "unbound (no complete matching public projection)");
  const pattern = new RegExp(`("${number}": \\{\\s+findingDigest: "${text.findingDigest}",)(?:\\s+evidenceDigest: "[a-f0-9]{64}",)?`);
  // Each old bound entry has the same literal first field; refuse an ambiguous or changed source layout.
  if (!pattern.test(content)) throw new Error(`Could not find exact catalog entry ${number}`);
  content = content.replace(pattern, (_match, old) => digest === undefined ? old : `${old}\n    evidenceDigest: "${digest}",`);
}
if (flags.includes("--write")) writeFileSync(target, content);
