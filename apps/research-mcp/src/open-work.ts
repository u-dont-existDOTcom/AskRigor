import { createHmac } from "node:crypto";
import { isCommunityDiscoveryReceipt } from "./open-discovery.js";
import type { CarriedState } from "./carried-state.js";
import { discoveryQueryDigest, type ResearchReceiptKind } from "./research-receipts.js";
import type { ResearchMenuInput } from "./research-steering.js";

export const openWorkFor = (devAccount: boolean): boolean =>
  // switch: open-work
  devAccount && process.env.ASKRIGOR_OPEN_WORK?.trim() === "dev";

const GUIDANCE = "Before giving a full conclusion, reconcile each required research step and earlier finding " +
  "with work you completed, a specific reason it does not apply, or an access limit and what it leaves uncertain. " +
  "A planning estimate does not close promised work.";

// Sign only positions (array order), kinds, planned counts and the discovery queries' existing fingerprints.
// Ordinary plan rows have no paper or thread identifiers. A compatible receipt can never prove their relevance.
export function planWork(menu: Pick<ResearchMenuInput, "tasks" | "discovery_searches">): string[] {
  return menu.tasks.map(({ kind, sources, discovery }) => {
    const community = kind === "forum_thread" || kind === "video_comments" || kind === "video_claims";
    const queries = discovery !== true ? [] : (menu.discovery_searches ?? [])
      .filter(({ source }) => community === (source === "reddit" || source === "youtube"))
      .map(({ source, query }) => source + "-" + discoveryQueryDigest([query]));
    return [kind, sources ?? 1, ...queries].join(".");
  });
}

interface Receipt {
  kind: ResearchReceiptKind;
  claims: Record<string, string | string[]>;
}

function evidenceKind({ kind, claims }: Receipt): string | undefined {
  switch (kind) {
    case "literature_search": return claims.src === "ctgov" ? "trial_registry" : "study_search";
    case "pubmed_record": return claims.abs === "0" ? undefined : "abstract_screen";
    case "full_text_read": return "full_text";
    case "study_audit": case "review_audit": return "method_audit";
    case "youtube_video_claims": return "video_claims";
    case "youtube_video_audit": case "youtube_comments_read": return "video_comments";
    default: return undefined;
  }
}

function discoveryKey(receipt: Receipt): string | undefined {
  const { kind, claims } = receipt;
  if (typeof claims.q !== "string") return undefined;
  if (isCommunityDiscoveryReceipt(receipt)) return (kind === "forum_search" ? "reddit-" : "youtube-") + claims.q;
  if (kind !== "literature_search" || claims.dv !== "1") return undefined;
  const source = claims.src === "europepmc" ? "europe_pmc" : claims.src === "ctgov" ? "clinical_trials" : claims.src;
  return source + "-" + claims.q;
}

export function unconfirmedTasks(plan: readonly string[], verified: readonly Receipt[],
  completedThreads: Set<string>): string[] {
  const queries = new Set(verified.map(discoveryKey));
  // A discovery-only paper search is satisfied by its named query, not a further search of this kind.
  const discoverySearches = new Set(plan.flatMap((row) => {
    const [kind, , ...searches] = row.split(".");
    return kind === "study_search" || kind === "trial_registry" ? searches : [];
  }));
  const work = new Map<string, Set<string>>();
  // Use the gate’s continuity check. A final page alone does not establish a complete read.
  work.set("forum_thread", completedThreads);
  for (const receipt of verified) {
    const kind = evidenceKind(receipt);
    if (kind === undefined) continue;
    const discovery = discoveryKey(receipt);
    if ((kind === "study_search" || kind === "trial_registry") &&
        discovery !== undefined && discoverySearches.has(discovery)) continue;
    const records = work.get(kind) ?? new Set<string>();
    // Never credit a second page or a second receipt of the same paper as another task.
    const { src, q, id, pmid, u, v, video } = receipt.claims;
    const key = JSON.stringify([src, q, id ?? pmid, u, v, video]);
    records.add(key);
    work.set(kind, records);
    if (kind === "method_audit") {
      const readings = work.get("full_text") ?? new Set<string>();
      readings.add(key);
      work.set("full_text", readings);
    }
  }
  const requested = new Map<string, number>();
  for (const row of plan) {
    const [kind, sources, ...searches] = row.split(".");
    if (searches.length > 0 && (kind === "study_search" || kind === "trial_registry")) continue;
    requested.set(kind!, (requested.get(kind!) ?? 0) + Number(sources));
  }
  return plan.flatMap((row, index) => {
    const [kind, , ...searches] = row.split(".");
    const task = `Task ${index + 1} (${kind})`;
    if (searches.some((key) => !queries.has(key))) return [task + " lacks a matching discovery search receipt."];
    // Discovery-tagged reading tasks require both the search and the planned distinct readings.
    if (searches.length > 0 && (kind === "study_search" || kind === "trial_registry")) return [];
    if (kind === "other") return [];
    const count = work.get(kind!)?.size ?? 0;
    if (count >= requested.get(kind!)!) return [];
    if (count > 0) return [task + " needs review. Too few distinct receipts cover tasks of this kind."];
    return [task + (kind === "study_search" || kind === "trial_registry"
      ? " has no matching search receipt." : " has no matching reading receipt.")];
  });
}

// Keep only scoped keyed fingerprints and normalized quote lengths from a checked card, never the card or its words.
// A new check in this turn replaces this turn's draft. Earlier turns' quotations survive a missing card.
type Marks = NonNullable<CarriedState["work_findings"]>;
type QuoteForms = (quote: string) => [string, string];
type QuoteBlocks = (draft: string) => [string, string][];
// Two independent 32-bit polynomial rolling hashes serve only as a fast candidate filter.
// Full quote HMACs decide matches. A separate keyed mask hides the rolling values in carried state.
const ROLL_BASE_A = 0x01000193;
const ROLL_BASE_B = 0x9e3779b1;
const INDEX_PREFIX_LENGTH = 12;
const rollingPair = (value: string): [number, number] => {
  let a = 0, b = 0;
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    a = (Math.imul(a, ROLL_BASE_A) + code) >>> 0;
    b = (Math.imul(b, ROLL_BASE_B) + code) >>> 0;
  }
  return [a, b];
};
const hex32 = (value: number): string => (value >>> 0).toString(16).padStart(8, "0");
const wordAt = (value: string, at: number): number => Number.parseInt(value.slice(at, at + 8), 16);

export function findingWork(secret: string, account: string, target: string, turn: string, carried: CarriedState | undefined,
  checkedQuotes: readonly string[], draft: string | undefined, retracted: readonly string[],
  forms: QuoteForms, blocks: QuoteBlocks): { marks?: Marks; lines: string[] } {
  const key = createHmac("sha256", secret).update(JSON.stringify(["open-work", account, target])).digest();
  const fingerprint = (value: string) => createHmac("sha256", key).update(value).digest("hex").slice(0, 24);
  const scope = fingerprint("scope-v3");
  // The mask has a separate derived key: the full-quote HMAC cannot act as an oracle for it.
  // Masked rolling values, full keyed digests and lengths only; no quote text in the signed state.
  const maskKey = createHmac("sha256", key).update("open-work rolling-mask-v3").digest();
  const maskFor = (digest: string) => createHmac("sha256", maskKey).update(digest).digest("hex").slice(0, 24);
  const mark = (quote: string) => forms(quote).map((rawForm) => {
    const form = rawForm.toWellFormed();
    const digest = fingerprint(form);
    const mask = maskFor(digest);
    const [a, b] = rollingPair(form);
    // Preserve the marked state's existing 24-hex-field shape. Scope v3 excludes old prefix marks.
    const [prefix] = rollingPair(form.slice(0, INDEX_PREFIX_LENGTH));
    const rolling = hex32(prefix ^ wordAt(mask, 0)) + hex32(a ^ wordAt(mask, 8)) + hex32(b ^ wordAt(mask, 16));
    return [form.length, rolling, digest].join(":");
  }).join(",");
  const previous = carried?.work_findings;
  const prior = previous?.scope !== scope ? [] : [...new Set([...previous.prior,
    ...(carried?.turn === turn ? [] : previous.current)])].slice(-20);
  const current = checkedQuotes.map(mark);
  if (!prior.length && !current.length) return { lines: [] };
  // Both checks use the same normalized displayed-block views and quote forms as quoteLocator.
  const matches = (marks: readonly string[], views: readonly [string, string][]): Set<string> => {
    const found = new Set<string>();
    if (!marks.length || !views.length) return found;
    const power = (base: number, length: number) => {
      let result = 1;
      for (let i = 0; i < length; i++) result = Math.imul(result, base);
      return result;
    };
    type Entry = { mark: string; length: number; first: number; second: number;
      powerA: number; powerB: number; digest: string };
    for (const side of [0, 1] as const) {
      const byPrefix = new Map<number, Map<number, Entry[]>>();
      for (const mark of marks) {
        const [lengthText, rolling, digest] = mark.split(",")[side]?.split(":") ?? [];
        const length = Number(lengthText);
        if (!length || !rolling || !digest) continue;
        const mask = maskFor(digest);
        const prefix = (wordAt(rolling, 0) ^ wordAt(mask, 0)) >>> 0;
        const first = (wordAt(rolling, 8) ^ wordAt(mask, 8)) >>> 0;
        const second = (wordAt(rolling, 16) ^ wordAt(mask, 16)) >>> 0;
        const prefixLength = Math.min(length, INDEX_PREFIX_LENGTH);
        const index = byPrefix.get(prefixLength) ?? new Map<number, Entry[]>();
        const entries = index.get(prefix) ?? [];
        entries.push({ mark, length, first, second, powerA: power(ROLL_BASE_A, length),
          powerB: power(ROLL_BASE_B, length), digest });
        index.set(prefix, entries);
        byPrefix.set(prefixLength, index);
      }
      for (const view of views) {
        const text = view[side].toWellFormed();
        // Prefix accumulators allow any candidate's full-window pair to be checked in constant time,
        // without rehashing the text or scanning once for every quote length.
        const a = new Uint32Array(text.length + 1), b = new Uint32Array(text.length + 1);
        for (let i = 0; i < text.length; i++) {
          const unit = text.charCodeAt(i);
          a[i + 1] = Math.imul(a[i]!, ROLL_BASE_A) + unit;
          b[i + 1] = Math.imul(b[i]!, ROLL_BASE_B) + unit;
        }
        for (const [prefixLength, index] of byPrefix) {
          const prefixPower = power(ROLL_BASE_A, prefixLength);
          for (let at = 0; at + prefixLength <= text.length; at++) {
            const prefix = (a[at + prefixLength]! - Math.imul(a[at]!, prefixPower)) >>> 0;
            const entries = index.get(prefix);
            if (entries === undefined) continue;
            for (const entry of entries) {
              const end = at + entry.length;
              if (end > text.length || found.has(entry.mark)) continue;
              if (((a[end]! - Math.imul(a[at]!, entry.powerA)) >>> 0) === entry.first &&
                  ((b[end]! - Math.imul(b[at]!, entry.powerB)) >>> 0) === entry.second &&
                  fingerprint(text.slice(at, end)) === entry.digest) found.add(entry.mark);
            }
          }
        }
      }
    }
    return found;
  };
  const removed = matches([...prior, ...current], retracted.flatMap(blocks));
  const kept = prior.filter((value) => !removed.has(value));
  const shown = matches(kept, [...checkedQuotes.map(forms), ...(draft === undefined ? [] : blocks(draft))]);
  const missing = kept.filter((value) => !shown.has(value)).length;
  return { marks: { scope, prior: kept, current: current.filter((value) => !removed.has(value)) },
    lines: missing === 0 ? [] : [
      missing === 1 ? "An earlier checked finding has no matching quote. Check for a paraphrase, an omission or a statement taken back."
        : `${missing} earlier checked findings have no matching quote. Check for a paraphrase, an omission or a statement taken back.`
    ] };
}

export function openWorkList(tasks: readonly string[], earlier: readonly string[], notes: readonly string[],
  digests: readonly string[], digest: (note: string) => string, render: (note: string) => string): string | undefined {
  const repeated = [...new Set(notes)].flatMap((note) => {
    const place = digests.indexOf(digest(note));
    if (place < 0) return [];
    const line = render(note).replace(/\s+/gu, " ").trim();
    return [`Note ${place + 1} from this turn — ${line.length > 180 ? line.slice(0, 179).toWellFormed() + "…" : line}`];
  });
  // One place for each nonempty group before any one group can use all eight places.
  const groups = [tasks, earlier, repeated];
  const rows = [...groups.flatMap((group) => group.slice(0, 1)), ...groups.flatMap((group) => group.slice(1))];
  if (rows.length === 0) return undefined;
  return [GUIDANCE, ...rows.slice(0, 8), ...(rows.length > 8 ? [`and ${rows.length - 8} more.`] : [])].join("\n");
}
