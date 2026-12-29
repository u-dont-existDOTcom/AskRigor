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
  // Preserve an unreadable field as null through salvage and re-parsing. Only a missing field gets its default.
  against_interest: z.array(sourceId).max(30).nullable().catch(null).default([])
    .describe("Those of its sources whose result goes against the stake of the party behind the study."),
  independent_search: z.enum(["found", "none_found", "not_searched"]),
  registry_count: z.union([z.literal("not_counted"), registryCount]).nullable().catch(null).default("not_counted"),
}).strict()).max(20).describe("Each recommendation or main conclusion, its key sources, and search and registry declarations.");

export const UNCLEAR_FUNDER_GUIDANCE = "Declare a known interested party or lesser tie even if another funder's stake is unclear. " +
  "Use funder_stake_unclear only when a named funder's link to the question is unresolved and no other tie determines " +
  "the study's classification. State the unresolved link beside the source in either case.";

export const FUNDING_DECLARATION_GUIDANCE = "On the first finalize_research call give the key_sources list in " +
  "later_inputs.key_sources, with read_depth and each key study's funding: " + FUNDING_STATUSES.join(", ") +
  ". Use paper_doesnt_say or no_stake_found only with a full read, and include funding_quote with the paper's exact words when available. " +
  UNCLEAR_FUNDER_GUIDANCE + " A forum thread already read here needs no funding declaration.";

export const FUNDING_READING_POINTER = "Use the first research menu's complete later_inputs.key_sources declaration (funding: not_checked if unchecked).";

// A keyed pass already checked the declaration; the pre-check guide and the refusal retain the input instructions.
export const FUNDING_PASS_POINTER = FUNDING_READING_POINTER + " Funding quote notes and evidence limits need no further call.";

export const FUNDING_INPUT_GUIDANCE = FUNDING_DECLARATION_GUIDANCE +
  " A re-analysis or pooled review does not change who had a stake in the underlying studies. For each recommendation " +
  "or main conclusion that rests on a key study give later_inputs.funding_recommendations with {recommendation: short label in the answer's " +
  "language, sources: supporting key_sources ids, against_interest: ids from sources whose results go against their " +
  "backers' stake, independent_search: found, none_found or not_searched, registry_count: not_counted or " +
  "{registry: ctgov, search_query: exact query, party, found, with_results, ended_without_results, set_aside}}. " +
  "Count ended_without_results only for trials ended over two years ago with neither posted results nor a paper. " +
  "Pass the registry search receipt in receipts. Give an empty list if none does. " +
  "Funding quote notes and evidence limits need no further call.";

type Source = { id: string; name: string; handles: string[]; fullRead: boolean; userFile?: boolean;
  status: FundingStatus | undefined; quote: string | undefined };
type Recommendations = z.output<typeof fundingRecommendationsSchema>;

type RegistryCount = z.output<typeof registryCount>;
type RegistrySearchPassed = (registry: RegistryCount["registry"], query: string) => boolean;

const FILE_FUNDING_LIMIT = "AskRigor didn't check who paid for ";
const FUNDING_NOT_CHECKED = "Who paid wasn't checked for ";
const FUNDING_NOT_CHECKED_RECOMMENDATION = "Who paid was not checked for at least one study cited for ";
const FUNDING_NOT_REPORTED = "The AI found no statement of who paid in ";
const FUNDER_STAKE_UNCLEAR = "The AI reports a named funder for ";
const NO_INDEPENDENT_STUDY = "No study cited for ";
const SEARCH_OUTCOME = {
  found: "The AI reports finding a study it judged independent, but none of the cited studies was declared independent.",
  none_found: "The AI reports finding no study shown to be independent.",
  not_searched: "The AI reports that it did not search for an independent study.",
};
const TRIALS_NOT_COUNTED = "No count of trials run by interested parties was reported for ";
const TRIALS_COUNTED = "The reported trial count for ";
const TRIAL_COUNTS_DONT_ADD_UP = "The four trial counts don't add up for ";
const FUNDING_DIRECTION_UNREADABLE = "The direction of the result for ";
const FUNDING_COUNT_UNREADABLE = "The trial count supplied for ";
const TRIAL_SEARCH_UNMATCHED = "The count of trials run by ";

function describeRegistryCount(count: RegistryCount | "not_counted", label: string, searchPassed: RegistrySearchPassed): string[] {
  if (count === "not_counted") return [TRIALS_NOT_COUNTED + label + "."];
  const { registry, search_query, party, found, with_results, ended_without_results, set_aside } = count;
  const remainder = found - with_results - ended_without_results - set_aside;
  const arithmetic = remainder >= 0 ? [] : [TRIAL_COUNTS_DONT_ADD_UP + label + "."];
  if (!searchPassed(registry, search_query)) return [
    TRIAL_SEARCH_UNMATCHED + party + " for " + label + " could not be checked against the registry search.",
    ...arithmetic,
  ];
  const report = TRIALS_COUNTED + party + " in ClinicalTrials.gov is " +
    found + " found, " + with_results + " with posted results or a paper, " +
    ended_without_results + " ended over two years ago with neither, " + set_aside + " set aside" +
    (remainder >= 0 ? ", and " + remainder + " in none of those three groups." : ".");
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
  sources: allSources, recommendations, normalizeId, textOf, registrySearchPassed, isForumThread = () => false
}: {
  sources: Source[];
  recommendations: Recommendations | undefined;
  normalizeId: (id: string) => string;
  textOf: ((handle: string) => SourceLineDocument | undefined) | undefined;
  registrySearchPassed: RegistrySearchPassed;
  isForumThread?: (id: string) => boolean;
}) {
  const sources = allSources.filter(({ id }) => !isForumThread(id));
  const entries = new Map<string, FundingStatus>();
  const notes: string[] = [];
  const limits: string[] = [];
  for (const source of sources) {
    const { status, quote } = source;
    if (status === undefined || (needsFullFundingRead(status) && !source.fullRead)) continue;
    entries.set(normalizeId(source.id), status);
    if (status === "not_checked") limits.push(source.userFile === true
      ? `${FILE_FUNDING_LIMIT}${source.name}. What the answer says about that from your file is the AI's own reading.` : `${FUNDING_NOT_CHECKED}${source.name}.`);
    if (status === "paper_doesnt_say") limits.push(`${FUNDING_NOT_REPORTED}${source.name}.`);
    if (status === "funder_stake_unclear") {
      limits.push(`${FUNDER_STAKE_UNCLEAR}${source.name}, but couldn't establish whether that funder had a stake in the result.`);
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
  const interested = sources.filter(({ status }) => status === "interested_party").length;
  const lesser = sources.filter(({ status }) => status === "lesser_tie").length;
  // This is a count of declarations, not a material limit or a judgment of independence.
  const declarationCount = interested + lesser === 0 ? undefined :
    `Study funding as declared: ${interested} of ${sources.length} key studies by parties with a stake in the result; ` +
    `${lesser} of ${sources.length} with a weaker tie to such a party.`;
  const statusesFor = (ids: readonly string[]) => ids.filter((id) => !isForumThread(id)).map((id) => entries.get(normalizeId(id)) ?? "not_checked");
  const againstInterest = new Map<string, boolean>();

  for (const recommendation of recommendations ?? []) {
    const { recommendation: label, sources: cited, against_interest, independent_search, registry_count } = recommendation;
    if (cited.length === 0) {
      notes.push(`The funding recommendation for ${label} was left out because it names no supporting key source.`);
      continue;
    }
    const sources = cited.filter((id) => !isForumThread(id));
    if (sources.length === 0) continue;
    const sourceIds = new Set(sources.map(normalizeId));
    const directionReadable = against_interest !== null && against_interest.every((id) => {
      const normalized = normalizeId(id);
      const status = entries.get(normalized);
      return sourceIds.has(normalized) && (status === "interested_party" || status === "lesser_tie");
    });
    if (!directionReadable) {
      limits.push(`${FUNDING_DIRECTION_UNREADABLE}${label} could not be read from the declaration.`);
    }
    const againstIds = new Set(directionReadable ? against_interest.map(normalizeId) : []);
    // Every recommendation citing an interested source must be readable and name it against interest.
    // A contradictory or unreadable direction cannot be overwritten by a later recommendation.
    for (const id of sourceIds) {
      againstInterest.set(id, againstInterest.get(id) !== false && againstIds.has(id));
    }
    const statuses = statusesFor(sources);
    const noStakeFound = statuses.includes("no_stake_found");
    if (!noStakeFound && statuses.includes("not_checked")) {
      limits.push(`${FUNDING_NOT_CHECKED_RECOMMENDATION}${label}.`);
    }
    if (!noStakeFound && statuses.includes("paper_doesnt_say")) {
      limits.push(`${FUNDING_NOT_REPORTED}some of the papers behind ${label}.`);
    }
    const assessSupport = !noStakeFound && againstIds.size === 0;
    const hasInterested = statuses.includes("interested_party");
    if (assessSupport) {
      const report = [`${NO_INDEPENDENT_STUDY}${label} was shown to be independent.`];
      if (hasInterested) {
        report.push(statuses.every((status) => status === "interested_party")
          ? "The AI counted all the cited studies as by parties who gain from the result."
          : "The AI named a party that gains from the result behind at least one cited study.");
      }
      if (statuses.includes("lesser_tie")) {
        report.push("The AI reported a tie in at least one study through a free product, fees for other work, payments from a company in the same field " +
          "or authors with no stated role in the study's design, analysis or writing.");
      }
      report.push(SEARCH_OUTCOME[independent_search]);
      limits.push(report.join(" "));
    }
    if (registry_count === null) {
      limits.push(`${FUNDING_COUNT_UNREADABLE}${label} could not be verified.`);
    } else if ((assessSupport && hasInterested) || registry_count !== "not_counted") {
      limits.push(...describeRegistryCount(registry_count, label, registrySearchPassed));
    }
  }
  const allAgainstInterest = (ids: readonly string[]): boolean => {
    const interestedIds = ids.filter((id) => statusesFor([id]).some((status) =>
      status === "interested_party" || status === "lesser_tie"));
    return interestedIds.length > 0 && interestedIds.every((id) => againstInterest.get(normalizeId(id)) === true);
  };
  return { notes, limits, declarationCount, statusesFor, allAgainstInterest };
}

export const isFundingLimit = (limit: string): boolean =>
  [FILE_FUNDING_LIMIT, FUNDING_NOT_CHECKED, FUNDING_NOT_REPORTED, FUNDING_NOT_CHECKED_RECOMMENDATION,
    FUNDER_STAKE_UNCLEAR, NO_INDEPENDENT_STUDY,
    TRIALS_NOT_COUNTED, TRIALS_COUNTED, TRIAL_COUNTS_DONT_ADD_UP, TRIAL_SEARCH_UNMATCHED,
    FUNDING_DIRECTION_UNREADABLE, FUNDING_COUNT_UNREADABLE].some((prefix) => limit.startsWith(prefix));

type FundingFlag = z.output<typeof atlasFundingFlagSchema>;

export function signedFundingFlags(
  findings: ReadonlyArray<{ sources: readonly string[] }>,
  statusesFor: (ids: readonly string[]) => FundingStatus[],
  allAgainstInterest: (ids: readonly string[]) => boolean
): string[] {
  return findings.flatMap(({ sources }, index) => {
    const flag = fundingFlag(statusesFor(sources));
    return flag === undefined || ((flag === "interested_party_only" || flag === "independence_unconfirmed") && allAgainstInterest(sources)) ? [] : [`${index + 1}:${flag}`];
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
