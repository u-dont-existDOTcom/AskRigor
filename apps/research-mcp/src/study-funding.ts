import { atlasFundingFlagSchema } from "@askrigor/evidence-repository";
import { z } from "zod";

import type { SourceLineDocument } from "./source-lines.js";

export const FUNDING_STATUSES = ["interested_party", "independent", "mixed", "paper_doesnt_say", "not_checked"] as const;
type FundingStatus = typeof FUNDING_STATUSES[number];
const sourceId = z.string().trim().min(1).max(600);

export const fundingQuoteSchema = z.string().min(1).max(1500).refine((value) => value.trim() !== "");

export const fundingRecommendationsSchema = z.array(z.object({
  recommendation: z.string().trim().min(1).max(400),
  sources: z.array(sourceId).max(30),
  independent_search: z.enum(["none_found", "not_searched"]).optional()
}).strict()).max(20).describe("Each recommendation, the key source IDs it rests on, and whether an independent study was searched for.");

export const FUNDING_DECLARATION_GUIDANCE = "On the first finalize_research call give the key_sources list in " +
  "later_inputs.key_sources, with each source's read_depth and funding: " + FUNDING_STATUSES.join(", ") +
  ". Use paper_doesnt_say only with a full read, and include funding_quote with the paper's exact words when available.";

export const FUNDING_INPUT_GUIDANCE = FUNDING_DECLARATION_GUIDANCE +
  " Use independent only for evidence independently obtained on the same claim. A re-analysis or pooled review " +
  "does not turn the underlying studies into independent studies. Give later_inputs.funding_recommendations with " +
  "{recommendation: short label in the answer's language, sources: the supporting key_sources ids, independent_search: " +
  "none_found if searched and none found, or not_searched}. Give an empty list if there are no recommendations. " +
  "Funding quote notes and evidence limits need no further call.";

type Source = { id: string; name: string; handles: string[]; fullRead: boolean;
  status: FundingStatus | undefined; quote: string | undefined };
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
  sources, recommendations, normalizeId, textOf
}: {
  sources: Source[];
  recommendations: Recommendations | undefined;
  normalizeId: (id: string) => string;
  textOf: ((handle: string) => SourceLineDocument | undefined) | undefined;
}) {
  const entries = new Map<string, FundingStatus>();
  const notes: string[] = [];
  const limits: string[] = [];
  for (const source of sources) {
    const { status, quote } = source;
    if (status === undefined || (status === "paper_doesnt_say" && !source.fullRead)) continue;
    entries.set(normalizeId(source.id), status);
    if (status === "not_checked") limits.push(`Who paid wasn't checked for ${source.name}.`);
    if (status === "paper_doesnt_say") limits.push(`The paper didn't say who paid for ${source.name}.`);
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
  ["Who paid wasn't checked for ", "The paper didn't say who paid for ", "Who paid for the studies behind ", "Some of the papers behind ", "No study independent of the maker was found for ",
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
  if (statuses.every((status) => status === "interested_party")) return "interested_party_only";
  if (statuses.includes("not_checked")) return "funding_not_checked";
  if (statuses.includes("paper_doesnt_say")) return "funding_not_reported";
  return "independence_unconfirmed";
}
