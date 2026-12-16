import { createHmac } from "node:crypto";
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

function discoveryKey({ kind, claims }: Receipt): string | undefined {
  if (claims.dv !== "1" || typeof claims.q !== "string") return undefined;
  if (kind === "forum_search" && claims.h === undefined) return "reddit-" + claims.q;
  if (kind === "youtube_search" && (claims.access === "complete" || claims.access === "api_visible_complete")) return "youtube-" + claims.q;
  if (kind !== "literature_search") return undefined;
  const source = claims.src === "europepmc" ? "europe_pmc" : claims.src === "ctgov" ? "clinical_trials" : claims.src;
  return source + "-" + claims.q;
}

export function unconfirmedTasks(plan: readonly string[], verified: readonly Receipt[],
  completedThreads: Set<string>): string[] {
  const queries = new Set(verified.map(discoveryKey));
  const work = new Map<string, Set<string>>();
  // Use the gate’s continuity check. A final page alone does not establish a complete read.
  work.set("forum_thread", completedThreads);
  for (const receipt of verified) {
    const kind = evidenceKind(receipt);
    if (kind === undefined) continue;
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
    const [kind, sources] = row.split(".");
    requested.set(kind!, (requested.get(kind!) ?? 0) + Number(sources));
  }
  return plan.flatMap((row, index) => {
    const [kind, , ...searches] = row.split(".");
    const task = `Task ${index + 1} (${kind})`;
    if (searches.some((key) => !queries.has(key))) return [task + " lacks a matching discovery search receipt."];
    // Discovery-tagged reading tasks require both the search and the planned distinct readings.
    if (searches.length > 0 && (kind === "study_search" || kind === "trial_registry")) return [];
    if (kind === "other") return [task + " has no receipt type. Check whether it still applies."];
    const count = work.get(kind!)?.size ?? 0;
    if (count >= requested.get(kind!)!) return [];
    if (count > 0) return [task + " needs review. Too few distinct receipts cover tasks of this kind."];
    return [task + (kind === "study_search" || kind === "trial_registry"
      ? " has no matching search receipt." : " has no matching reading receipt.")];
  });
}

// Keep only keyed fingerprints of quotations from a checked card, never the card or its words.
// A new check in this turn replaces this turn's draft. Earlier turns' quotations survive a missing card.
type Marks = NonNullable<CarriedState["work_findings"]>;
const sentences = new Intl.Segmenter(undefined, { granularity: "sentence" });
export function findingWork(secret: string, account: string, target: string, turn: string, carried: CarriedState | undefined,
  checkedQuotes: readonly string[], draft?: string): { marks?: Marks; lines: string[] } {
  const key = createHmac("sha256", secret).update(JSON.stringify(["open-work", account, target])).digest();
  const fingerprint = (value: string) => createHmac("sha256", key).update(value.normalize("NFC").trim()).digest("hex").slice(0, 24);
  const scope = fingerprint("scope");
  const previous = carried?.work_findings;
  const prior = previous?.scope !== scope ? [] : [...new Set([...previous.prior,
    ...(carried?.turn === turn ? [] : previous.current)])].slice(-20);
  if (!prior.length && !checkedQuotes.length) return { lines: [] };
  const current = checkedQuotes.map(fingerprint);
  const shown = new Set(current);
  if (prior.length && draft) {
    for (const { segment } of sentences.segment(draft)) shown.add(fingerprint(segment));
  }
  return { marks: { scope, prior, current },
    lines: prior.flatMap((mark, i) => shown.has(mark) ? []
      : [`Earlier finding ${i + 1} has no exact sentence match. Check for a paraphrase or an omission.`]) };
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
