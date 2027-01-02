import { createHash } from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";
import type { AtlasPageReads, AtlasPageSource, AtlasTraditionSet, AtlasTraditionLabel,
  AtlasTraditionDisagreement, AtlasTraditionState } from "@askrigor/evidence-repository";
import { shownFindings, visibleReaderText, type ShownFinding } from "./page-data.js";
import { readerEvidenceDigest, readerSummaryKey } from "./reader-texts.js";
import { rowPassesPageGuard } from "./page-guard.js";
import { textHoldReasons } from "./publication.js";
import { ATLAS_TRADITIONS, traditionSectionOf, TRADITION_MIN_FINDINGS } from "./traditions-tree.js";

export function safeTraditionText(text: string): boolean {
  return rowPassesPageGuard(text) && textHoldReasons(text).length === 0;
}
export interface TraditionCandidate {
  finding: ShownFinding & { reader: NonNullable<ShownFinding["reader"]> };
  identity: Omit<AtlasTraditionSet, "labels">;
}
/** The ordinary public projection and its current reader text are the only authority.
 * No raw read, kept page, stale summary or parallel person-claim policy. */
export async function readTraditionCandidates(reads: AtlasPageReads, items: readonly string[]): Promise<Map<string, TraditionCandidate>> {
  const result = new Map<string, TraditionCandidate>();
  const numbers = [...new Set(items)];
  for (let i = 0; i < numbers.length; i += 100) {
    const chunk = numbers.slice(i, i + 100);
    const pubs = await reads.listPublications({ publicationNumbers: chunk, states: ["accepted", "edited"], limit: chunk.length });
    const canonical = new Map((await reads.readFindings(pubs.flatMap(p => p.atlasNumber === null ? [] : [p.atlasNumber])))
      .map(f => [f.atlasNumber, f]));
    for (const finding of await shownFindings(reads, pubs)) {
      if (finding.kept || finding.status.kind === "unreviewed" || finding.status.kind === "superseded") continue;
      const reader = visibleReaderText(finding);
      const actual = canonical.get(finding.status.atlasNumber);
      if (reader === undefined || actual === undefined) continue;
      const binding = createHash("sha256").update(JSON.stringify([
        "atlas-tradition-v1", finding.publicationNumber, actual.atlasNumber, actual.versionNumber,
        finding.stateChangedAt, finding.status.kind, readerEvidenceDigest(finding),
        readerSummaryKey(finding.publicationNumber, reader), finding.personClaims?.readingDigest ?? null,
      ])).digest("hex");
      result.set(finding.publicationNumber, {
        finding: { ...finding, reader },
        identity: { item: finding.publicationNumber, atlasNumber: actual.atlasNumber, version: actual.versionNumber,
          publicationChangedAt: finding.stateChangedAt, binding },
      });
    }
  }
  return result;
}
export function currentTraditionSet(set: AtlasTraditionSet, candidate: TraditionCandidate | undefined): boolean {
  return candidate !== undefined && candidate.identity.atlasNumber === set.atlasNumber &&
    candidate.identity.binding === set.binding && set.labels.every(label =>
      traditionSectionOf(label.section) !== undefined && safeTraditionText(label.tradition));
}
export interface TraditionEntry { finding: TraditionCandidate["finding"]; label: AtlasTraditionLabel; binding: string }
export interface TraditionComparison { row: AtlasTraditionDisagreement; tcm: TraditionEntry; ccm: TraditionEntry }
export interface TraditionCatalog {
  sections: Array<{ section: typeof ATLAS_TRADITIONS[number]; entries: TraditionEntry[] }>;
  comparisons: TraditionComparison[];
}
export async function readTraditionCatalog(reads: AtlasPageReads): Promise<TraditionCatalog> {
  const state: AtlasTraditionState = await reads.listTraditions?.() ?? { revision: 0, sets: [], disagreements: [] };
  const candidates = await readTraditionCandidates(reads, state.sets.map(set => set.item));
  const entries: TraditionEntry[] = [];
  for (const set of state.sets) {
    const candidate = candidates.get(set.item);
    if (!currentTraditionSet(set, candidate) || candidate === undefined) continue;
    for (const label of set.labels) entries.push({ finding: candidate.finding, label, binding: set.binding });
  }
  const sections = ATLAS_TRADITIONS.flatMap(section => {
    const selected = entries.filter(entry => entry.label.section === section.key);
    return selected.length >= TRADITION_MIN_FINDINGS ? [{ section, entries: selected }] : [];
  });
  const compare = (item: string, section: string, binding: string) =>
    sections.find(row => row.section.key === section)?.entries.find(entry =>
      entry.finding.publicationNumber === item && entry.binding === binding);
  const comparisons = state.disagreements.flatMap(row => {
    const tcm = compare(row.tcmItem,"tcm",row.tcmBinding);
    const ccm = compare(row.ccmItem,"ccm",row.ccmBinding);
    return tcm !== undefined && ccm !== undefined && safeTraditionText(row.line) ? [{ row, tcm, ccm }] : [];
  });
  return { sections, comparisons };
}
export const loadTraditionCatalog = (source: AtlasPageSource) => source.read(readTraditionCatalog);


// A cached catalogue is only the already gated public projection. A direct finding still checks its
// own binding in the same database snapshot as the finding, even while the other sections are cached.
export async function catalogForFinding(reads: AtlasPageReads, catalog: TraditionCatalog, item: string): Promise<TraditionCatalog> {
  if (!catalog.sections.some(section => section.entries.some(entry => entry.finding.publicationNumber === item))) return catalog;
  const candidate = (await readTraditionCandidates(reads, [item])).get(item);
  const stillCurrent = (entry: TraditionEntry) => entry.finding.publicationNumber !== item ||
    candidate?.identity.binding === entry.binding;
  const sections = catalog.sections.flatMap(section => {
    const entries = section.entries.filter(stillCurrent);
    return entries.length >= TRADITION_MIN_FINDINGS ? [{ ...section, entries }] : [];
  });
  const shown = (entry: TraditionEntry) => sections.some(section => section.entries.includes(entry));
  return { sections, comparisons: catalog.comparisons.filter(comparison => shown(comparison.tcm) && shown(comparison.ccm)) };
}

export const TRADITION_CATALOG_TTL_MS = 10_000;
/** Process-local, one load at a time. Age is measured from the start of the database read, not its reply.
 * A change or expiry drops the kept result; a read begun before a change cannot refill the cache. */
export class AtlasTraditionCatalogCache {
  private kept: { catalog: TraditionCatalog; expiresAt: number; timer: ReturnType<typeof setTimeout> } | undefined;
  private pending: { promise: Promise<TraditionCatalog>; expiresAt: number } | undefined;

  constructor(private readonly now: () => number = () => performance.now()) {}

  private dropKept(): void {
    if (this.kept !== undefined) clearTimeout(this.kept.timer);
    this.kept = undefined;
  }

  clear(): void {
    this.dropKept();
    this.pending = undefined;
  }

  async get(load: () => Promise<TraditionCatalog>): Promise<TraditionCatalog> {
    const now = this.now();
    if (this.kept !== undefined && now < this.kept.expiresAt) return this.kept.catalog;
    this.dropKept();
    if (this.pending !== undefined && now < this.pending.expiresAt) return await this.pending.promise;
    const expiresAt = now + TRADITION_CATALOG_TTL_MS;
    const promise = Promise.resolve().then(load).then(catalog => {
      const remaining = expiresAt - this.now();
      if (this.pending?.promise === promise && remaining > 0) {
        const timer = setTimeout(() => {
          if (this.kept?.timer === timer) this.kept = undefined;
        }, Math.min(remaining, TRADITION_CATALOG_TTL_MS));
        timer.unref();
        this.kept = { catalog, expiresAt, timer };
      }
      return catalog;
    }).finally(() => {
      if (this.pending?.promise === promise) this.pending = undefined;
    });
    this.pending = { promise, expiresAt };
    return await promise;
  }
}

/** Per HTTP request, after rate limiting. Never used when the switch is off. */
export const atlasTraditionsContext = new AsyncLocalStorage<{ catalog?: TraditionCatalog }>();
export function traditionCatalogKey(catalog: TraditionCatalog | undefined): string {
  if (catalog === undefined) return "unavailable";
  return createHash("sha256").update(JSON.stringify([
    catalog.sections.map(({section,entries})=>[section.key,entries.map(e=>[e.finding.publicationNumber,e.binding,e.label,e.finding])]),
    catalog.comparisons.map(e=>e.row),
  ])).digest("hex");
}
