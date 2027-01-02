import { z } from "zod";

import { joinRules, rule, type CheckRule } from "./check-rules.js";
import { discoveryQueryDigest } from "./research-receipts.js";
import type { NextStepKind } from "./next-step-kinds.js";

/**
 * The open discovery search (AskRigor#527; owner answer 424a, 27 November 2026; HRP 20.6.48 OpenDiscoveryBeforeShortlist).
 * Research on an open question about the best treatments for a condition never searched for a treatment its first
 * answer didn't name: the plan grew out of the options the AI already knew, and nothing recorded whether it looked
 * further. So an open request for ways to address a health problem or goal starts with a search seeded only by the
 * condition, its stage and the outcomes that matter, never by a candidate's name; each family of treatments it turns
 * up that neither the question nor the plain answer named is followed up by name, or the answer says why not.
 *
 * Whether a request is open is meaning, in any language: the planning call's judgment (research-planner.ts) or the
 * person's AI's, never a word list's. What is exact is checked here: a search_pubmed, search_europe_pmc or
 * search_clinical_trials call marked later_inputs.discovery signs it in its literature_search receipt (dv), with its
 * order (so), whether it was a later page (pa) and whether the results ended there (x); and finalize_research reads the
 * AI's declaration, later_inputs.open_discovery, against those receipts. Every finding is a note or a limit: a missing
 * discovery search, one that read only its first page, and a family not followed up by name reach the answer as limits.
 * The six blocking checks stay six (owner answers 193a, 195a and 217b).
 */

/** The orders a discovery search can ask for (later_inputs.sort): newest first, or most cited first. */
export const SEARCH_SORTS = ["date", "citations"] as const;
export type SearchSort = (typeof SEARCH_SORTS)[number];

/**
 * The sources an open discovery search runs in, as AskRigor's own plan names them (the menu's discovery_searches): the
 * literature indexes and the registry, and, when people's reports could matter, Reddit and YouTube (the owner's
 * addition of 27 Nov 2026, below).
 */
export const DISCOVERY_SEARCH_SOURCES = ["pubmed", "europe_pmc", "clinical_trials", "reddit", "youtube"] as const;
/** The sources of people's reports among them. */
export const COMMUNITY_DISCOVERY_SOURCES: ReadonlySet<string> = new Set(["reddit", "youtube"]);
/**
 * The orders a plan's discovery search can name: relevance, the source's own order (no later_inputs.sort), or one of
 * SEARCH_SORTS. The outcome test of 27 Nov 2026 found the literature indexes' own order better at bringing up a missed
 * family than an order by date or citations, and the registry's newest-first order (the plan's record,
 * docs/superpowers/plans/2026-11-27-open-discovery-527.md).
 */
export const DISCOVERY_SORTS = ["relevance", ...SEARCH_SORTS] as const;
/** One search of the open discovery search, as the plan gives it: where, its words and its order. */
export interface DiscoverySearch {
  source: (typeof DISCOVERY_SEARCH_SOURCES)[number];
  query: string;
  sort: (typeof DISCOVERY_SORTS)[number];
}
/** The plan's searches as a menu carries them back to plan_research, exactly as the plan gave them. */
export const discoverySearchSchema = z.object({
  source: z.enum(DISCOVERY_SEARCH_SOURCES),
  query: z.string().trim().min(3).max(500),
  sort: z.enum(DISCOVERY_SORTS),
}).strict();
/** Each source's name as a reader knows it. */
export const DISCOVERY_SEARCH_SOURCE_NAMES: Readonly<Record<DiscoverySearch["source"], string>> = Object.freeze({
  pubmed: "PubMed", europe_pmc: "Europe PMC", clinical_trials: "ClinicalTrials.gov", reddit: "Reddit",
  youtube: "YouTube",
});
/** The tool each source's search runs in. */
export const DISCOVERY_SEARCH_TOOLS: Readonly<Record<DiscoverySearch["source"], string>> = Object.freeze({
  pubmed: "search_pubmed", europe_pmc: "search_europe_pmc", clinical_trials: "search_clinical_trials",
  reddit: "search_reddit_threads", youtube: "scout_gemini_youtube_candidates as research_target, or search_youtube",
});

/**
 * People's reports (the owner, 27 Nov 2026, on question 424: "we already were supposed to have a feedback loop as well
 * between forums and research, looks like that has never worked?"). The forum rules frame people's reports around an
 * intervention: HRP ScopeAxesBeforeSampling defines the forum estimand by the intervention before reports are
 * collected, ForumSignalDefaultTrigger speaks of whether an intervention works, and the screen and the planning call ask
 * for what people who used it report. For an open question no option is named, so the reports read were those about
 * the options the AI already knew, and the loop from reports to studies (community_leads) had nothing new to carry.
 * So a search of people's reports can be marked as the open discovery search too: search_reddit_threads,
 * search_youtube, survey_youtube_community and scout_gemini_youtube_candidates take later_inputs.discovery, and their
 * receipts sign it (dv). The families the reports discuss go to the existing loop: each is searched in studies by name,
 * or not, with why, in later_inputs.community_leads, whose leads not searched are a limit. Only HRP's own words govern
 * the research; none of them changed for this.
 */
export const COMMUNITY_DISCOVERY_RECEIPT_KINDS: ReadonlySet<string> = new Set(["forum_search", "youtube_search",
  "youtube_survey", "youtube_scout"]);
export const COMMUNITY_DISCOVERY_SEARCH_DESCRIPTION = "true when this search is the open discovery search of people's " +
  "reports for an open request for ways to address a health problem or goal (HRP OpenDiscoveryBeforeShortlist): " +
  "seeded only by the condition, its stage and the outcomes that matter, in people's own words, never by a " +
  "treatment's name. Its research_receipt records it.";
/** What a search of people's reports says once it is marked as the open discovery search. */
export const COMMUNITY_DISCOVERY_SEARCH_NOTE = "Recorded as the open discovery search of people's reports (HRP " +
  "OpenDiscoveryBeforeShortlist). Read what it turns up, and its next pages and the communities it leads to, while new " +
  "families of treatments keep appearing; then search in studies, by name, each family people discuss that neither " +
  "the question nor your plain answer named (by the family's own name, not only the one option a person named), or " +
  "say in the answer why not, and declare each in finalize_research's later_inputs.community_leads.";

/** The sources whose searches can be marked as the discovery search, by the literature_search receipt's src. */
export const DISCOVERY_RECEIPT_SOURCES: Readonly<Record<string, string>> = Object.freeze({
  pubmed: "PubMed", europepmc: "Europe PMC", ctgov: "ClinicalTrials.gov", openalex: "OpenAlex (all journals)",
});

export const DISCOVERY_SEARCH_DESCRIPTION = "true when this search is the open discovery search of an open request " +
  "for ways to address a health problem or goal (HRP OpenDiscoveryBeforeShortlist): seeded only by the condition, its " +
  "stage and the outcomes that matter, never by a treatment's name. Its research_receipt records it.";
export const SEARCH_SORT_DESCRIPTION = "date: newest first; citations: most cited first, where the source can " +
  "(Europe PMC and all_journals; PubMed and ClinicalTrials.gov sort by date only). Left out, the source's own order. " +
  "Give the same sort again with the cursor or page_token for the next page.";

/** What a search's result says once it is marked as the open discovery search. */
export const DISCOVERY_SEARCH_NOTE = "Recorded as the open discovery search (HRP OpenDiscoveryBeforeShortlist). Read " +
  "past this page (the next cursor or page_token, with the same query, sort and later_inputs.discovery true) while " +
  "new families of treatments keep appearing. Then follow up by name, in a search of its own, each family it turned " +
  "up that neither the question nor your plain answer named, or say in the answer why not, and declare them in " +
  "finalize_research's later_inputs.open_discovery.";

/** What a search's result says when the source can't give the order asked for; the search keeps its own order. */
export function sortNotAvailableNote(source: string, sort: SearchSort): string {
  return ` ${source} cannot sort by ${sort === "citations" ? "citations" : "date"}, so this page is in its own order.`;
}

export const OPEN_DISCOVERY_LEAD_STATES = ["followed_up", "not_followed_up"] as const;
export const OPEN_DISCOVERY_LIMITS = {
  leads: 12, familyCharacters: 160, queryCharacters: 500, quoteCharacters: 1_000, reasonCharacters: 300,
} as const;

export const openDiscoveryLeadSchema = z.object({
  // A family names something, so it holds a letter or digit in some script.
  family: z.string().trim().min(3).max(OPEN_DISCOVERY_LIMITS.familyCharacters)
    .refine((family) => family.length < 3 || /[\p{L}\p{N}]/u.test(family), "needs at least one letter or digit")
    .describe("A family of treatments the discovery search turned up that neither the question nor your plain " +
      "answer named, as the answer would name it."),
  state: z.enum(OPEN_DISCOVERY_LEAD_STATES)
    .describe("followed_up: searched by name in a search of its own; not_followed_up: not, with reason."),
  search_query: z.string().trim().min(1).max(OPEN_DISCOVERY_LIMITS.queryCharacters).optional()
    .describe("With followed_up: the exact query of the search_pubmed, search_europe_pmc or search_clinical_trials " +
      "call that followed it up by name, whose research_receipt is passed in receipts."),
  answer_quote: z.string().trim().max(OPEN_DISCOVERY_LIMITS.quoteCharacters).optional()
    .describe("With followed_up: the answer's sentence on what that search found, copied from answer_draft."),
  reason: z.string().trim().min(10).max(OPEN_DISCOVERY_LIMITS.reasonCharacters).optional()
    .describe(`With not_followed_up: why, in 10 to ${OPEN_DISCOVERY_LIMITS.reasonCharacters} characters.`),
}).strict();
export type OpenDiscoveryLead = z.output<typeof openDiscoveryLeadSchema>;

export const OPEN_DISCOVERY_ROW_GUIDANCE = 'Each lead is {family, state: "followed_up", search_query, answer_quote} ' +
  "with the exact query of its named literature search (pass that receipt) and the answer's sentence on what it found; " +
  'or {family, state: "not_followed_up", reason} with why (10 to 300 characters).';

export const OPEN_DISCOVERY_DESCRIPTION = "Whether the question was an open request for ways to address a health " +
  "problem or goal (HRP OpenDiscoveryBeforeShortlist), as {open, leads}: open false for a question confined to named " +
  "options, standard care, a diagnosis or a look-up, or an emergency; open true with leads, each family of treatments " +
  "the open discovery search turned up that neither the question nor your plain answer named. " +
  OPEN_DISCOVERY_ROW_GUIDANCE + " An empty list means it turned up nothing new. AskRigor checks the searches " +
  "against this call's receipts; what it finds are notes, and a missing discovery search or a family not followed up " +
  "is a limit.";

// The limits, in the colon form of owner answer "165a" where they name what the AI declared.
export const OPEN_DISCOVERY_NOT_RUN = "No open discovery search was run for this open question (a search by the " +
  "condition, its stage and the outcomes that matter, never by a treatment's name), so a treatment the first answer " +
  "didn't name may be missing.";
export const OPEN_DISCOVERY_FIRST_PAGE_START = "The open discovery search read only the first page of its results, so " +
  "treatments listed further down may be missing:";
export const OPEN_COMMUNITY_DISCOVERY_NOT_RUN = "AskRigor recorded no open discovery search of people's reports " +
  "for this open question (one by the condition, its stage and the outcomes that matter, never by a treatment's " +
  "name), so treatments people discuss that the first answer didn't name may be missing.";
export const OPEN_DISCOVERY_NOT_FOLLOWED_STARTS = {
  one: "A family of treatments the open discovery search turned up that this research did not follow up by name:",
  several: "Families of treatments the open discovery search turned up that this research did not follow up by name:",
} as const;

/** The server's words completed by declared phrases, on one line, ending as a sentence ("165a"'s colon form). */
function completed(start: string, phrases: readonly string[]): string {
  const stated = phrases.map((phrase) => phrase.replace(/\s+/gu, " ").trim()).join("; ");
  return `${start} ${stated}${/\p{STerm}$/u.test(stated) ? "" : "."}`;
}

// The end of a family that only closes it: white space and . , : ; with their full-width and CJK forms, as a lead
// from people's reports is named (community-leads.ts). Structural, the same in any language.
const FAMILY_CLOSING = /(?<![\s.,:;。、：；，．])[\s.,:;。、：；，．]+$/u;

/** A family as a limit names it: on one line, a semicolon inside it a comma, without its closing mark. */
export function familyPhrase(family: string): string {
  return family.replace(/\s+/gu, " ").trim().replace(/;/gu, ",").replace(/；/gu, "，").replace(FAMILY_CLOSING, "");
}

/** What two entries compare by, so one family has one entry: Unicode's compatibility form, lower case, no closing mark. */
export function familyKey(family: string): string {
  return family.normalize("NFKC").toLowerCase().replace(/\s+/gu, " ").trim().replace(FAMILY_CLOSING, "");
}

/** The limit for families not followed up, naming each. */
export function notFollowedUpCaveat(families: readonly string[]): string {
  return completed(OPEN_DISCOVERY_NOT_FOLLOWED_STARTS[families.length === 1 ? "one" : "several"],
    families.map(familyPhrase));
}

interface Receipt {
  kind: string;
  claims: Readonly<Record<string, string | string[] | undefined>>;
}

export interface OpenDiscoveryContext {
  /** This call's verified research receipts. */
  receipts: readonly Receipt[];
  /** finalize_research's treatment_choice, as declared. */
  treatmentChoice?: string | undefined;
  /** Whether the call declares community evidence researched (community_evidence researched): the forum module ran. */
  communityResearched?: boolean;
  /** The internal labels a family would show a reader (the gate's own check), for the limit that names it. */
  internalLabels?: (text: string) => readonly string[];
}

export interface OpenDiscoveryReview {
  /** Notes for the AI, each with its kind; none is a blocking step. */
  notes: Array<{ kind: NextStepKind; note: CheckRule }>;
  /** Limits, as the answer states them and the panel lists them. */
  limits: string[];
  /** The answer's sentences the declaration says it shows, looked up with the other declared quotes. */
  quotes: Array<{ at: string; quote: string }>;
  /** How many literature searches passed here were marked as the open discovery search. */
  discoverySearches: number;
  /** How many searches of people's reports passed here were marked as the open discovery search. */
  communityDiscoverySearches: number;
}

const text = (value: string | string[] | undefined): string | undefined => typeof value === "string" ? value : undefined;
/** The same signed discovery criteria in the gate and the optional open-work list. */
export function isCommunityDiscoveryReceipt({ kind, claims }: Receipt): boolean {
  return COMMUNITY_DISCOVERY_RECEIPT_KINDS.has(kind) &&
    (text(claims.dv) === "1" || (kind === "youtube_scout" && text(claims.q) !== undefined && text(claims.q) === text(claims.target)));
}

const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** How many records a group's first page returned, and its total when the receipt signed one. */
function firstPageCounts(group: readonly Receipt[]): { read: number; total: number | undefined } {
  const read = Math.max(0, ...group.map(({ claims }) => Number(text(claims.ret) ?? "0") || 0));
  const totals = group.map(({ claims }) => Number(text(claims.n))).filter((total) => Number.isFinite(total));
  return { read, total: totals.length === 0 ? undefined : Math.max(...totals) };
}

/**
 * The open discovery declaration and its searches, checked exactly against this call's receipts. Reads the raw value
 * itself, so any value parses at the call's own schema and every problem is a note naming its place.
 */
export function reviewOpenDiscovery(raw: unknown, context: OpenDiscoveryContext): OpenDiscoveryReview {
  const notes: OpenDiscoveryReview["notes"] = [];
  const limits: string[] = [];
  const quotes: OpenDiscoveryReview["quotes"] = [];
  const searches = context.receipts.filter(({ kind }) => kind === "literature_search");
  const discovery = searches.filter(({ claims }) => text(claims.dv) === "1");
  // A search of people's reports marked as the discovery search; and the YouTube scout's first round, which searches by
  // the population target alone (its query digest is the target's, with no rediscovery leads), as its own description
  // asks: a group of people, their condition and their goal, not a list of treatments.
  const community = context.receipts.filter(isCommunityDiscoveryReceipt);
  const marked = discovery.length + community.length;
  const review = (): OpenDiscoveryReview => ({ notes, limits, quotes, discoverySearches: discovery.length,
    communityDiscoverySearches: community.length });

  // The declaration, read field by field: an unusable part is dropped with a note naming its place.
  let open: boolean | undefined;
  let leads: Array<{ lead: OpenDiscoveryLead; place: number }> = [];
  if (raw !== undefined && raw !== null) {
    if (!object(raw)) {
      notes.push({ kind: "declaration", note: rule`open_discovery: dropped: expected an object, {open, leads}.` });
    } else {
      const unknown = Object.keys(raw).filter((key) => key !== "open" && key !== "leads");
      if (unknown.length > 0) {
        notes.push({ kind: "declaration", note: rule`open_discovery: ${unknown.length === 1 ? rule`a field` : rule`fields`} it doesn't take, left out: give only open and leads.` });
      }
      if (typeof raw.open === "boolean") open = raw.open;
      else notes.push({ kind: "declaration", note: rule`open_discovery.open: dropped: expected true or false.` });
      if (raw.leads !== undefined && !Array.isArray(raw.leads)) {
        notes.push({ kind: "declaration", note: rule`open_discovery.leads: dropped: expected a list.` });
      } else if (Array.isArray(raw.leads)) {
        leads = raw.leads.flatMap((item: unknown, place) => {
          const parsed = openDiscoveryLeadSchema.safeParse(item);
          if (parsed.success) return [{ lead: parsed.data, place }];
          const fields = [...new Set(parsed.error.issues.flatMap(({ path }) => path.length === 0 ? [] : [String(path[0])]))];
          notes.push({ kind: "declaration", note: joinRules(rule`open_discovery.leads[${place}]: dropped: `,
            fields.length === 0 ? rule`the entry is not usable; `
              : rule`${fields.join(", ")} ${fields.length === 1 ? rule`is` : rule`are`} not usable; `,
            OPEN_DISCOVERY_ROW_GUIDANCE) });
          return [];
        });
        if (leads.length > OPEN_DISCOVERY_LIMITS.leads) {
          notes.push({ kind: "declaration", note: rule`open_discovery.leads: kept at most ${OPEN_DISCOVERY_LIMITS.leads} entries to stay within the list's size limit.` });
          leads = leads.slice(0, OPEN_DISCOVERY_LIMITS.leads);
        }
      }
    }
  }

  if (open === undefined) {
    // Nothing usable declared. Whether the question was open is the AI's to say, so the check asks; it never decides.
    if (raw === undefined && marked > 0) {
      notes.push({ kind: "declaration", note: joinRules(
        rule`open_discovery is missing: this research marked ${marked} ${marked === 1 ? rule`search` : rule`searches`} as the open discovery search. `,
        "In later_inputs.open_discovery give open true and leads: each family of treatments it turned up that neither ",
        "the question nor your plain answer named, as {family, state, search_query, answer_quote, reason}: followed_up ",
        "gives the exact search_query of the search_pubmed, search_europe_pmc or search_clinical_trials call that ",
        "followed it up by name and the answer's sentence on what it found as answer_quote; not_followed_up gives ",
        "reason. An empty list means it turned up nothing new. The families people's reports discuss go in ",
        "later_inputs.community_leads.") });
    } else if (raw === undefined && context.treatmentChoice === "compared") {
      notes.push({ kind: "declaration", note: joinRules(
        "open_discovery is missing: the answer compares treatment options. When the question was an open request for ",
        "ways to address a health problem or goal (HRP OpenDiscoveryBeforeShortlist), give later_inputs.open_discovery ",
        "{open: true, leads} with the families its open discovery search turned up; when it was confined to named ",
        "options, standard care, a diagnosis or a look-up, or was an emergency, give {open: false}.") });
    }
    return review();
  }
  // A question the AI declares not open is not widened: nothing more is asked of it.
  if (!open) return review();

  // The discovery search itself: at least one search marked as it.
  if (discovery.length === 0) {
    notes.push({ kind: "research", note: joinRules(
      "open_discovery says the question is open, and no search passed here was marked as the open discovery search: ",
      "search PubMed, Europe PMC and ClinicalTrials.gov by the condition, its stage and the outcomes that matter, never ",
      "by a treatment's name, each call with later_inputs.discovery true, sorted by date or citations where the source ",
      "can, reading past the first page, and pass each research_receipt. Until then the answer states the limit.") });
    limits.push(OPEN_DISCOVERY_NOT_RUN);
  } else {
    // Each source searched as discovery, by its receipts' src: did any of its discovery queries read past the first
    // page (a later page's receipt, under the same database and query digest, marked or not), or end there?
    const keys = new Set(discovery.map(({ claims }) => `${text(claims.src)}|${text(claims.q)}`));
    const bySource = new Map<string, Receipt[][]>();
    for (const key of keys) {
      const [src, q] = key.split("|");
      const group = searches.filter(({ claims }) => text(claims.src) === src && text(claims.q) === q);
      bySource.set(src!, [...bySource.get(src!) ?? [], group]);
    }
    const firstPageOnly: string[] = [];
    for (const [src, groups] of bySource) {
      const beyond = groups.some((group) => group.some(({ claims }) => text(claims.pa) === "1" || text(claims.x) === "1"));
      if (beyond) continue;
      const counts = groups.map(firstPageCounts).sort((a, b) => (b.total ?? b.read) - (a.total ?? a.read))[0]!;
      // A page that held every record the search matched read it whole, though the receipt predates x.
      if (counts.total !== undefined && counts.read >= counts.total) continue;
      const name = DISCOVERY_RECEIPT_SOURCES[src] ?? src;
      firstPageOnly.push(counts.total === undefined
        ? `${name}: ${counts.read.toLocaleString("en-US")} records, with more not read`
        : `${name}: ${counts.read.toLocaleString("en-US")} of ${counts.total.toLocaleString("en-US")} records`);
    }
    if (firstPageOnly.length > 0) {
      notes.push({ kind: "research", note: joinRules(
        rule`The open discovery search read only its first page (${firstPageOnly.join("; ")}): read the next page `,
        "(the result's cursor or page_token, with the same query, sort and later_inputs.discovery true) while new ",
        "families of treatments keep appearing, and pass its research_receipt.") });
      limits.push(completed(OPEN_DISCOVERY_FIRST_PAGE_START, firstPageOnly));
    }
  }

  // People's reports, when the call says community evidence was researched: their research starts with a search marked
  // as the open discovery search of people's reports too. Their families go to community_leads, checked there.
  if (context.communityResearched === true && community.length === 0) {
    notes.push({ kind: "research", note: joinRules(
      "open_discovery says the question is open, and no search of people's reports passed here was marked as the open ",
      "discovery search: search them by the condition, its stage and the outcomes that matter, in people's own words, ",
      "never by a treatment's name (search_reddit_threads, scout_gemini_youtube_candidates or search_youtube, each with ",
      "later_inputs.discovery true), and declare each family they discuss that the question and your plain answer ",
      "didn't name in later_inputs.community_leads. Until then the answer states the limit.") });
    limits.push(OPEN_COMMUNITY_DISCOVERY_NOT_RUN);
  }

  // Each family it turned up, followed up by name in a search of its own, or not, with why.
  const discoveryQueries = new Set(discovery.map(({ claims }) => text(claims.q)));
  const seen = new Map<string, number>();
  const notFollowed: string[] = [];
  for (const { lead, place } of leads) {
    const at = `open_discovery.leads[${place}]`;
    const family = familyPhrase(lead.family);
    const first = seen.get(familyKey(lead.family));
    if (first !== undefined) {
      notes.push({ kind: "declaration", note: rule`${at} names the same family as open_discovery.leads[${first}]: give each family one entry.` });
      continue;
    }
    seen.set(familyKey(lead.family), place);
    let followed = false;
    if (lead.state === "followed_up") {
      const query = lead.search_query === undefined ? undefined : discoveryQueryDigest([lead.search_query]);
      const matches = query === undefined ? [] : searches.filter(({ claims }) => text(claims.q) === query);
      // The follow-up is a search of its own: the discovery search's own query, in any database, is not one.
      followed = matches.length > 0 && !discoveryQueries.has(query);
      if (query === undefined) {
        notes.push({ kind: "declaration", note: joinRules(rule`${at} is followed_up without search_query: give the exact query ${family} `,
          "was searched by name with in search_pubmed, search_europe_pmc or search_clinical_trials, and pass that ",
          "search's research_receipt, or declare it not_followed_up with reason.") });
      } else if (matches.length === 0) {
        notes.push({ kind: "research", note: joinRules(rule`${at}.search_query is not the query of any literature search passed here: `,
          rule`search ${family} by name with search_pubmed, search_europe_pmc or search_clinical_trials, give that `,
          "exact query, and pass its research_receipt, or declare it not_followed_up with reason.") });
      } else if (!followed) {
        notes.push({ kind: "research", note: joinRules(rule`${at}.search_query is the open discovery search itself: `,
          rule`follow ${family} up by name in a search of its own, or declare it not_followed_up with reason.`) });
      }
      if (lead.answer_quote === undefined || lead.answer_quote === "") {
        notes.push({ kind: "answer_draft", note: joinRules(rule`${at} is followed_up without answer_quote: say in the answer `,
          rule`what the search for ${family} found, and copy that sentence from answer_draft.`) });
      } else {
        quotes.push({ at: `${at}.answer_quote`, quote: lead.answer_quote });
      }
    } else if (lead.reason === undefined) {
      notes.push({ kind: "declaration", note: rule`${at} is not_followed_up without reason: say why ${family} was not followed up by name, in 10 to 300 characters.` });
    }
    if (followed) continue;
    // The family reaches the reader in the limit, so it shows no internal labels.
    const labels = context.internalLabels?.(lead.family) ?? [];
    if (labels.length > 0) {
      notes.push({ kind: "declaration", note: joinRules(rule`${at}.family shows internal labels (${labels.slice(0, 8).join(", ")}`,
        rule`${labels.length > 8 ? rule`, and more` : rule``}): the answer names this family in its limit, so give it in plain words.`) });
    }
    notFollowed.push(lead.family);
  }
  if (notFollowed.length > 0) limits.push(notFollowedUpCaveat(notFollowed));
  return review();
}
