import { atlasFundingFlagSchema } from "@askrigor/evidence-repository";
import { z } from "zod";

import type { SourceLineDocument } from "./source-lines.js";

const fundingStatuses = ["maker", "independent", "mixed", "paper_doesnt_say", "not_checked"] as const;
type FundingStatus = typeof fundingStatuses[number];
const sourceId = z.string().trim().min(1).max(600);

export const sourceFundingSchema = z.array(z.object({
  source: sourceId,
  status: z.enum(fundingStatuses),
  // Keep the copied words as given. The match is case- and punctuation-sensitive in every language.
  funding_quote: z.string().min(1).max(1500).refine((value) => value.trim() !== "").optional()
}).strict()).max(30);

export const fundingRecommendationsSchema = z.array(z.object({
  recommendation: z.string().trim().min(1).max(400),
  sources: z.array(sourceId).max(30),
  independent_search: z.enum(["none_found", "not_searched"]).optional()
}).strict()).max(20);

export const FUNDING_INPUT_GUIDANCE = "For each key source, use later_inputs.source_funding with " +
  "{source: key_sources id, status: maker, independent, mixed, paper_doesnt_say or not_checked, funding_quote: " +
  "the paper's exact funding words when stated}. Give paper_doesnt_say only after a full read. " +
  "Use independent only for evidence independently obtained on the same claim: a regulator's re-analysis of the " +
  "maker's data or a review pooling the maker's studies does not turn them into independent studies. " +
  "Give later_inputs.funding_recommendations with {recommendation: short label in the answer's language, sources: the " +
  "supporting key_sources ids, independent_search: none_found if searched and none found, or not_searched}. " +
  "Give an empty funding_recommendations list if there are none. Funding notes and limits never need another call.";

type Source = { id: string; name: string; handles: string[]; fullRead: boolean };
type SourceFunding = z.output<typeof sourceFundingSchema>;
type Recommendations = z.output<typeof fundingRecommendationsSchema>;

function containsFundingQuote({ blocks }: SourceLineDocument, quote: string): boolean {
  const foldSpace = (text: string) => text.replace(/\s+/gu, " ").trim();
  const wanted = foldSpace(quote);
  let text = "";
  for (const block of blocks) {
    const part = foldSpace(block.text);
    text = block.runsOn ? `${text} ${part}` : part;
    if (text.includes(wanted)) return true;
  }
  return false;
}

export function checkStudyFunding({
  sources, declared, recommendations, normalizeId, textOf
}: {
  sources: Source[];
  declared: SourceFunding | undefined;
  recommendations: Recommendations | undefined;
  normalizeId: (id: string) => string;
  textOf: ((handle: string) => SourceLineDocument | undefined) | undefined;
}) {
  const keys = new Map(sources.map((source) => [normalizeId(source.id), source]));
  const entries = new Map<string, FundingStatus>();
  const notes: string[] = [];
  const limits: string[] = [];
  const seen = new Set<string>();
  for (const [index, entry] of (declared ?? []).entries()) {
    const id = normalizeId(entry.source);
    const source = keys.get(id);
    const at = `source_funding entry ${index + 1}`;
    if (source === undefined) {
      notes.push(`${at} does not name a key source.`);
      continue;
    }
    if (seen.has(id)) {
      entries.set(id, "not_checked");
      notes.push(`${at} repeats a key source. Its funding declaration was set aside.`);
      continue;
    }
    seen.add(id);
    if (entry.status === "paper_doesnt_say" && !source.fullRead) {
      notes.push(`${at} declares that the paper doesn't say who paid, but the receipts don't show a full reading.`);
      entries.set(id, "not_checked");
      continue;
    }

    entries.set(id, entry.status);
    const quote = entry.funding_quote;
    if (quote !== undefined) {
      // Only stored texts named by this paper's verified receipts. No fetching, interpreting or logging the quote.
      const documents = source.handles.flatMap((handle) => {
        const document = textOf?.(handle);
        return document === undefined ? [] : [document];
      });
      if (documents.length === 0) {
        notes.push(`The funding quote for ${source.name} couldn't be checked in stored source text.`);
      } else if (!documents.some((document) => containsFundingQuote(document, quote))) {
        notes.push(`The funding quote for ${source.name} wasn't found word for word in stored source text.`);
      }
    }
  }
  if ((declared !== undefined || recommendations !== undefined) && keys.size > seen.size) {
    notes.push("Some key sources have no funding declaration.");
  }
  const statusesFor = (ids: readonly string[]) => ids.map((id) => entries.get(normalizeId(id)) ?? "not_checked");

  for (const recommendation of recommendations ?? []) {
    const statuses = recommendation.sources.length === 0 ? ["not_checked"] : statusesFor(recommendation.sources);
    if (statuses.includes("independent")) continue;
    const label = recommendation.recommendation;
    if (statuses.includes("not_checked")) {
      limits.push(`Who paid for the studies behind ${label} wasn't checked.`);
    }
    if (statuses.includes("paper_doesnt_say")) {
      limits.push(`Some of the papers behind ${label} didn't say who paid.`);
    }
    if (recommendation.independent_search === "none_found") {
      limits.push(`No study independent of the maker was found for ${label}.`);
    } else if (!statuses.includes("not_checked")) {
      limits.push(recommendation.independent_search === "not_searched"
        ? `No search for an independent study was done for ${label}.`
        : `The check has no independent study search for ${label}.`);
    }
  }
  return { notes, limits, statusesFor };
}

export const isFundingLimit = (limit: string): boolean =>
  ["Who paid for the studies behind ", "Some of the papers behind ", "No study independent of the maker was found for ",
    "No search for an independent study was done for ", "The check has no independent study search for "].some((prefix) => limit.startsWith(prefix));

type FundingFlag = z.output<typeof atlasFundingFlagSchema>;

export function signedFundingFlags(
  findings: ReadonlyArray<{ sources: readonly string[] }>,
  statusesFor: (ids: readonly string[]) => FundingStatus[]
): string[] {
  return findings.flatMap(({ sources }, index) => {
    const flag = fundingFlag(statusesFor(sources));
    return flag === undefined ? [] : [`${index + 1}:${flag}`];
  });
}

export function fundingFlagsFromReceipt(claim: unknown, findings: number): Map<number, FundingFlag> {
  const flags = new Map<number, FundingFlag>();
  if (!Array.isArray(claim)) return flags;
  for (const entry of claim) {
    if (typeof entry !== "string") continue;
    const [place, value, extra] = entry.split(":");
    const index = Number(place) - 1;
    const flag = atlasFundingFlagSchema.safeParse(value);
    if (extra === undefined && Number.isSafeInteger(index) && index >= 0 && index < findings && flag.success) {
      flags.set(index, flag.data);
    }
  }
  return flags;
}

function fundingFlag(statuses: readonly FundingStatus[]): FundingFlag | undefined {
  if (statuses.length === 0 || statuses.includes("independent")) return undefined;
  if (statuses.every((status) => status === "maker")) return "maker_only";
  if (statuses.includes("not_checked")) return "funding_not_checked";
  if (statuses.includes("paper_doesnt_say")) return "funding_not_reported";
  return "independence_unconfirmed";
}
