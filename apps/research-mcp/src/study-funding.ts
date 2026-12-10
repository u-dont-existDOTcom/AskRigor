import { createHash } from "node:crypto";
import { atlasFundingFlagSchema } from "@askrigor/evidence-repository";
import { z } from "zod";

import type { SourceLineDocument } from "./source-lines.js";

// funder_stake_unclear (the review of #631, 8 Dec 2026, point 6): the funder is stated, but its link to what was studied
// could not be established (WhoHasAStake). It is not no_stake_found and never confirms a lead.
export const FUNDING_STATUSES = ["interested_party", "lesser_tie", "no_stake_found", "funder_stake_unclear", "paper_doesnt_say",
  "not_checked"] as const;
type FundingStatus = typeof FUNDING_STATUSES[number];
const sourceId = z.string().trim().min(1).max(600);
const trialCount = z.number().int().nonnegative();
const registryCount = z.object({
  registry: z.literal("ctgov").describe("ClinicalTrials.gov, the registry with search receipts in AskRigor."),
  search_query: z.string().min(1).max(5000).describe("Exact query signed by a successful registry search passed in receipts."),
  party: z.string().trim().min(1).max(300),
  found: trialCount,
  with_results: trialCount,
  ended_without_results: trialCount.describe("Ended over two years ago with no posted results or paper."),
  set_aside: trialCount,
}).strict();

export function needsFullFundingRead(status: FundingStatus | undefined): boolean {
  return status === "paper_doesnt_say" || status === "no_stake_found";
}

export function trialRegistryQueryDigest(query: string): string {
  return createHash("sha256").update(query, "utf8").digest("hex");
}

export const fundingQuoteSchema = z.string().min(1).max(1500).refine((value) => value.trim() !== "");

export const fundingRecommendationsSchema = z.array(z.object({
  recommendation: z.string().trim().min(1).max(400),
  sources: z.array(sourceId).max(30),
  // The review of #631 (8 Dec 2026, point 4): a missing against_interest or registry_count takes its default rather
  // than refusing the call; independent_search stays required.
  against_interest: z.array(sourceId).max(30).default([])
    .describe("Those of its sources whose result goes against the stake of the party behind the study."),
  independent_search: z.enum(["found", "none_found", "not_searched"]),
  registry_count: z.union([z.literal("not_counted"), registryCount]).default("not_counted"),
}).strict()).max(20).describe("Each recommendation or main conclusion, its key sources, and search and registry declarations.");

export const FUNDING_DECLARATION_GUIDANCE = "On the first finalize_research call give the key_sources list in " +
  "later_inputs.key_sources, with each source's read_depth and funding: " + FUNDING_STATUSES.join(", ") +
  ". Use paper_doesnt_say or no_stake_found only with a full read, and include funding_quote with the paper's exact words when available. " +
  "Use funder_stake_unclear, not no_stake_found, when the funder is stated but you could not establish its link to what was studied.";

export const FUNDING_INPUT_GUIDANCE = FUNDING_DECLARATION_GUIDANCE +
  " A re-analysis or pooled review does not change who had a stake in the underlying studies. For each recommendation " +
  "or main conclusion give later_inputs.funding_recommendations with {recommendation: short label in the answer's " +
  "language, sources: supporting key_sources ids, against_interest: ids from sources whose results go against their " +
  "backers' stake, independent_search: found, none_found or not_searched, registry_count: not_counted or " +
  "{registry: ctgov, search_query: exact query, party, found, with_results, ended_without_results, set_aside}}. " +
  "Count ended_without_results only for trials ended over two years ago with neither posted results nor a paper. " +
  "Pass the registry search receipt in receipts. Give an empty list if there are no recommendations or main conclusions. " +
  "Funding quote notes and evidence limits need no further call.";

type Source = { id: string; name: string; handles: string[]; fullRead: boolean;
  status: FundingStatus | undefined; quote: string | undefined };
type Recommendations = z.output<typeof fundingRecommendationsSchema>;

type RegistryCount = z.output<typeof registryCount>;
type RegistrySearchPassed = (registry: RegistryCount["registry"], query: string) => boolean;

const FUNDER_STAKE_UNCLEAR = "The funder of ";
const ONLY_INTERESTED_SUPPORT = "Only studies by parties who gain from the result support ";
// The review of #631 (8 Dec 2026, point 3): the same note when lesser ties make up the rest of the support.
const ONLY_INTERESTED_OR_PAID_AUTHORS_SUPPORT =
  "Only studies by parties who gain from the result, or by authors those parties pay for other work, support ";
const TRIALS_NOT_COUNTED = "The other trials ";
const TRIALS_COUNTED = "The reported trial count for ";
const TRIAL_COUNTS_DONT_ADD_UP = "The four trial counts don't add up for ";
const TRIAL_SEARCH_UNMATCHED = "No verified registry search receipt matched the exact query for ";

function describeRegistryCount(count: RegistryCount | "not_counted", label: string, searchPassed: RegistrySearchPassed): string[] {
  if (count === "not_counted") return [TRIALS_NOT_COUNTED + "by parties who gain from the result weren't counted."];
  const { registry, search_query, party, found, with_results, ended_without_results, set_aside } = count;
  const arithmetic = found === with_results + ended_without_results + set_aside ? []
    : [TRIAL_COUNTS_DONT_ADD_UP + label + "."];
  if (!searchPassed(registry, search_query)) return [
    TRIALS_NOT_COUNTED + party + " ran weren't counted.",
    TRIAL_SEARCH_UNMATCHED + label + ".",
    ...arithmetic,
  ];
  const report = TRIALS_COUNTED + party + " in ClinicalTrials.gov is " +
    found + " found, " + with_results + " with posted results or a paper, " +
    ended_without_results + " ended over two years ago with neither, and " + set_aside + " set aside.";
  return [report, ...arithmetic];
}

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
  sources, recommendations, normalizeId, textOf, registrySearchPassed
}: {
  sources: Source[];
  recommendations: Recommendations | undefined;
  normalizeId: (id: string) => string;
  textOf: ((handle: string) => SourceLineDocument | undefined) | undefined;
  registrySearchPassed: RegistrySearchPassed;
}) {
  const entries = new Map<string, FundingStatus>();
  const notes: string[] = [];
  const limits: string[] = [];
  for (const source of sources) {
    const { status, quote } = source;
    if (status === undefined || (needsFullFundingRead(status) && !source.fullRead)) continue;
    entries.set(normalizeId(source.id), status);
    if (status === "not_checked") limits.push(`Who paid wasn't checked for ${source.name}.`);
    if (status === "paper_doesnt_say") limits.push(`The paper didn't say who paid for ${source.name}.`);
    if (status === "funder_stake_unclear") {
      limits.push(`${FUNDER_STAKE_UNCLEAR}${source.name} is stated, but whether that funder had a stake in the result ` +
        "couldn't be established.");
    }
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
  const againstInterest = new Set<string>();

  for (const recommendation of recommendations ?? []) {
    const { recommendation: label, sources, against_interest, independent_search, registry_count } = recommendation;
    const sourceIds = new Set(sources.map(normalizeId));
    const againstIds = new Set(against_interest.map(normalizeId).filter((id) => sourceIds.has(id)));
    if (against_interest.some((id) => !sourceIds.has(normalizeId(id)))) {
      notes.push("The against_interest IDs must also appear in sources for " + label + ".");
    }
    for (const id of againstIds) if (entries.get(id) === "interested_party") againstInterest.add(id);
    const statuses = sources.length === 0 ? ["not_checked"] : statusesFor(sources);
    const noStakeFound = statuses.includes("no_stake_found");
    if (!noStakeFound && statuses.includes("not_checked")) {
      limits.push(`Who paid for the studies behind ${label} wasn't checked.`);
    }
    if (!noStakeFound && statuses.includes("paper_doesnt_say")) {
      limits.push(`Some of the papers behind ${label} didn't say who paid.`);
    }
    const onlyInterestedInFavor = againstIds.size === 0 && statuses.every((status) => status === "interested_party");
    // Every source is the interested party's or has a lesser tie to it, with at least one of each.
    const interestedOrLesserTieInFavor = againstIds.size === 0 && statuses.includes("interested_party") &&
      statuses.includes("lesser_tie") && statuses.every((status) => status === "interested_party" || status === "lesser_tie");
    if (onlyInterestedInFavor || interestedOrLesserTieInFavor) {
      const search = independent_search === "none_found" ? " No study without that stake was found."
        : independent_search === "not_searched" ? " No search for one was done." : "";
      const support = onlyInterestedInFavor ? ONLY_INTERESTED_SUPPORT : ONLY_INTERESTED_OR_PAID_AUTHORS_SUPPORT;
      limits.push(support + label + "." + search);
    }
    if (onlyInterestedInFavor || interestedOrLesserTieInFavor || registry_count !== "not_counted") {
      limits.push(...describeRegistryCount(registry_count, label, registrySearchPassed));
    }
  }
  return { notes, limits, statusesFor, hasAgainstInterest: (ids: readonly string[]) => ids.some((id) => againstInterest.has(normalizeId(id))) };
}

export const isFundingLimit = (limit: string): boolean =>
  ["Who paid wasn't checked for ", "The paper didn't say who paid for ", "Who paid for the studies behind ",
    "Some of the papers behind ", FUNDER_STAKE_UNCLEAR, ONLY_INTERESTED_SUPPORT, ONLY_INTERESTED_OR_PAID_AUTHORS_SUPPORT,
    TRIALS_NOT_COUNTED, TRIALS_COUNTED, TRIAL_COUNTS_DONT_ADD_UP, TRIAL_SEARCH_UNMATCHED].some((prefix) => limit.startsWith(prefix));

type FundingFlag = z.output<typeof atlasFundingFlagSchema>;

export function signedFundingFlags(
  findings: ReadonlyArray<{ sources: readonly string[] }>,
  statusesFor: (ids: readonly string[]) => FundingStatus[],
  hasAgainstInterest: (ids: readonly string[]) => boolean
): string[] {
  return findings.flatMap(({ sources }, index) => {
    const flag = fundingFlag(statusesFor(sources));
    return flag === undefined || (flag === "interested_party_only" && hasAgainstInterest(sources)) ? [] : [`${index + 1}:${flag}`];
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
  if (statuses.length === 0 || statuses.includes("no_stake_found")) return undefined;
  if (statuses.every((status) => status === "interested_party")) return "interested_party_only";
  if (statuses.includes("not_checked")) return "funding_not_checked";
  if (statuses.includes("paper_doesnt_say")) return "funding_not_reported";
  return "independence_unconfirmed";
}
