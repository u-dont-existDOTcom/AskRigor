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
export function findingWork(secret: string, account: string, target: string, turn: string, carried: CarriedState | undefined,
  checkedQuotes: readonly string[], draft: string | undefined, retracted: readonly string[],
  forms: QuoteForms, blocks: QuoteBlocks): { marks?: Marks; lines: string[] } {
  const key = createHmac("sha256", secret).update(JSON.stringify(["open-work", account, target])).digest();
  const fingerprint = (value: string) => createHmac("sha256", key).update(value).digest("hex").slice(0, 24);
  const scope = fingerprint("scope-v2");
  // The keyed prefix lets us find arbitrary gate-normalized quote spans without hashing every long substring.
  // Length and hashes only; no quote text is put in the signed state.
  const mark = (quote: string) => forms(quote).map((form) =>
    [form.length, fingerprint(form.slice(0, 12)), fingerprint(form)].join(":")).join(",");
  const previous = carried?.work_findings;
  const prior = previous?.scope !== scope ? [] : [...new Set([...previous.prior,
    ...(carried?.turn === turn ? [] : previous.current)])].slice(-20);
  const current = checkedQuotes.map(mark);
  if (!prior.length && !current.length) return { lines: [] };
  // Both checks use the same normalized displayed-block views and quote forms as quoteLocator.
  const matches = (marks: readonly string[], views: readonly [string, string][]): Set<string> => {
    const found = new Set<string>();
    for (const side of [0, 1] as const) {
      const byLength = new Map<number, Map<string, Array<{ mark: string; length: number; digest: string }>>>();
      for (const mark of marks) {
        const [lengthText, prefix, digest] = mark.split(",")[side]!.split(":");
        const length = Number(lengthText);
        if (!length || !prefix || !digest) continue;
        const prefixLength = Math.min(length, 12);
        const index = byLength.get(prefixLength) ?? new Map();
        const entries = index.get(prefix) ?? [];
        entries.push({ mark, length, digest });
        index.set(prefix, entries);
        byLength.set(prefixLength, index);
      }
      for (const view of views) {
        const text = view[side];
        for (const [size, index] of byLength) {
          for (let at = 0; at + size <= text.length; at++) {
            const entries = index.get(fingerprint(text.slice(at, at + size)));
            if (entries === undefined) continue;
            for (const entry of entries) {
              if (!found.has(entry.mark) && at + entry.length <= text.length &&
                  fingerprint(text.slice(at, at + entry.length)) === entry.digest) found.add(entry.mark);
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
