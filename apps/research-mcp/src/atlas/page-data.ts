import { tagsOf, type TopicTag } from "./classification.js";
import { matchAtlasOtherNames } from "./search.js";
import type {
  AtlasForumSignalStudies,
  CheckedAtlasRecordCitation,
  AtlasPublishedRetraction,
  AtlasQuoteText,
  AtlasSourceFigures,
  AtlasSourceReading,
  AtlasFindingDirection,
  AtlasFindingKind,
  AtlasLabel,
  AtlasChallengeVerdict,
  AtlasPageChallenge,
  AtlasPageOwnComment,
  AtlasPageOwnVote,
  AtlasPageParticipation,
  AtlasPagePlacement,
  AtlasPageChangeKind,
  AtlasPageFinding,
  AtlasPagePublication,
  AtlasPageReads,
  AtlasPageSource,
  AtlasPageSourceIdentifiers,
  AtlasPageSourceScheme,
  AtlasGlanceRow,
  AtlasPersonReading,
  AtlasClaimSourceRecord,
  AtlasPersonRemoval,
  AtlasPublicationRoute,
  AtlasPublishedFinding,
  AtlasSubjectType,
} from "@askrigor/evidence-repository";
import {
  ATLAS_NAMED_VIDEO_LINK,
  ATLAS_NAMED_VIDEOS_PER_FINDING, ATLAS_OWN_COMMENTS_PER_PAGE, ATLAS_OWN_VOTES_PER_PAGE } from "@askrigor/evidence-repository";

import { atlasPlaceOf, type AtlasPlace } from "./health-tree.js";
import { shownOfficialWarnings, type ShownOfficialWarningBlock } from "./official-warning-display.js";
import { shownCommunity } from "../forum-thread-links.js";
import { opensYouTube, passesPageGuard, rowPassesPageGuard } from "./page-guard.js";
import { claimStrength, type ClaimStrength } from "./strength.js";
import {
  atlasSearchFold,
  foldAtlasSearchTexts,
  matchFoldedAtlasSearch,
  prepareAtlasSearch,
  atlasSearchQuery,
  type AtlasSearchField,
  type AtlasSearchQuery,
  type AtlasSearchText,
} from "./search.js";

import { ATLAS_TOPIC_FAMILIES, atlasSearchFamily, atlasTopicFamily, type AtlasTopicFamily } from "./topic-families.js";
import { applyPersonClaims, personKeptOutOfSearch, personReadingState, personDigestOf, personSentencesOf, personTopicSentences, relevantRemovalNumbers, foldedPersonNameMatches,
  type PersonClaimContext, type PersonClaimView } from "./person-claims.js";
import { atlasReaderText, readerMoreStrings, type AtlasReaderText } from "./reader-texts.js";

/**
 * What the public Atlas pages show (decision 171, section 4C; plan
 * docs/superpowers/plans/2026-10-25-171-atlas-publishing-votes-comments.md, section 3), read in one snapshot and
 * resolved to one shape for every page:
 * - an unreviewed publication shows its published fields, with the label "Not checked by supervisors yet";
 * - an accepted or edited one shows its F number's latest version (the accepted wording, never the card's), with the
 *   F number, the day it was checked and its label; until the canonical writer has written that F number (its
 *   five-minute timer), or once that version's wording was erased or the finding withdrawn, it shows nowhere;
 * - held, rejected and withdrawn publications are never read.
 * Nothing here names a card, an account or a contributor: the reads select no such field.
 */

export type AtlasCertainty = "high" | "moderate" | "low" | "very_low";
export type AtlasVerifiedBasis = "full_text_audit" | "bounded_absence" | "research_correction" | "forum_read" | "zero_record_search";
export type AtlasSearchDatabase = "pubmed" | "europepmc" | "ctgov";

/** The exact label an unreviewed finding carries, the approved notice's words. */
export const NOT_CHECKED_LABEL = "Not checked by supervisors yet";

/** How a finding stands: published without review, or reviewed, with its F number and canonical label. */
export type ShownStatus =
  | { kind: "unreviewed" }
  | {
    kind: Exclude<AtlasLabel, "withdrawn">;
    atlasNumber: string;
    /** The day the owner checked it (its acceptance), YYYY-MM-DD. */
    checkedOn: string;
  };

/** A two-group yes-or-no figure: the counts only; rates, NNT and NNH are worked out when it renders. */
export interface ShownNumber {
  outcome: string;
  better: "fewer" | "more";
  option: string;
  optionEvents: number;
  optionTotal: number;
  comparator: string;
  comparatorEvents: number;
  comparatorTotal: number;
  followUp: string;
  harmsNoneFound: boolean;
  /** Owner answer 252a: the study the figure comes from, when its publication names one. */
  source: ShownSource | null;
}

export interface ShownSearch {
  database: AtlasSearchDatabase;
  query: string;
  dateRange: { start: string; end: string } | null;
}

/** Another finding a page points to: by its page when it has one shown, else by its F number alone. */
export interface ShownRelated {
  atlasNumber: string;
  publicationNumber: string | null;
}

/** A source: its identifiers in canonical form, with the title and year its public record gives, when known. */
export interface ShownSource {
  identifiers: AtlasPageSourceIdentifiers;
  title: string | null;
  year: number | null;
  /** Status of the canonical source check; date only when it is actually recorded. */
  retraction?: string | null;
  retractionRecordedOn?: string | null;
}

/** One backing line of the research behind a finding: the paper's own words, found word for word (owner answer 252a). */
export interface ShownQuoteLine {
  sentence: string | null;
  sentenceSection: string | null;
  conclusion: string | null;
  conclusionSection: string | null;
  /** Where AskRigor found them: a full text it fetched itself, or the PubMed abstract. */
  text: AtlasQuoteText;
  /** The strongest thing against the finding from this source, in AskRigor's words. */
  against: string;
}

/** One source of the research behind a finding, with how AskRigor read it and its retraction status (owner answer 252a). */
export interface ShownResearchSource {
  source: ShownSource;
  retraction: AtlasPublishedRetraction | null;
  read: AtlasSourceReading | null;
  figures: AtlasSourceFigures | null;
  lines: ShownQuoteLine[];
}

/** What people report in the forum threads read for a finding: AskRigor's counts and words, and the links (252a). */
export interface ShownForumSignal {
  communities: string[];
  /** How many threads AskRigor's reader read for it; the links shown may be fewer. */
  threadsRead: number;
  threads: string[];
  people: { better: number; noChange: number; worse: number; mixed: number };
  quality: { detailed: number; measured: number; bare: number };
  mechanism: string | null;
  studies: AtlasForumSignalStudies;
  studiesMeasured: string | null;
}

export interface ShownFinding {
  publicationNumber: string;
  /**
   * The question its research answered: an accepted finding's canonical public question, or the card's question an
   * unreviewed publication carries (version 2); null for a publication published without it.
   */
  question: string | null;
  /** What a quick, ordinary answer would say: the canonical version's, or the card's (version 2); null when not known. */
  usualAnswer: string | null;
  links: AtlasPageFinding["links"];
  status: ShownStatus;
  topic: { key: string; label: string } | null;
  claim: string;
  fundingFlag?: NonNullable<AtlasPublishedFinding["funding_flag"]>;
  certainty: AtlasCertainty | null;
  appliesTo: string | null;
  kind: AtlasFindingKind | null;
  subject: string | null;
  subjectType: AtlasSubjectType | null;
  direction: AtlasFindingDirection | null;
  numbers: ShownNumber[];
  searches: ShownSearch[];
  /** Each source by its identifiers, parsed by exact patterns (anything else is left out), with its title and year. */
  sources: ShownSource[];
  whyNotUsual: string | null;
  whatWouldChangeIt: string | null;
  verifiedBases: AtlasVerifiedBasis[];
  /** An unreviewed finding: the day its card was saved. */
  savedOn: string | null;
  /** A reviewed finding: its newest research day. */
  researchCheckedOn: string | null;
  askrigorVersion: string | null;
  /** A contested finding: the checked findings that disagree with it, and on what. */
  contested: Array<ShownRelated & { disagreement: string | null }>;
  /** A superseded finding: the findings that replace it. */
  replacedBy: ShownRelated[];
  publishedAt: string;
  stateChangedAt: string;
  /**
   * Kept for AskRigor's research only (owner answers 229a and 231a): its page and the research lookup show it; no list,
   * topic, home page, search, map or sitemap does.
   */
  kept: boolean;
  /**
   * Owner answer 252a: the research behind it, source by source, from its publication's version 3 fields (an accepted or
   * edited finding's too, which an erasure of its wording erases); empty for an older publication.
   */
  research: ShownResearchSource[];
  /** Owner answer 252a: what people report, from its publication's version 3 fields; null when it gives none. */
  forumSignal: ShownForumSignal | null;
  /**
   * Owner answer 307b: the YouTube videos the person named that the finding is about, each as its watch page: an
   * unreviewed finding's from its publication, an accepted one's from its version's research or else its
   * publication. The Atlas holds nothing else of a video.
   */
  namedVideos: string[];
  recordCitations?: CheckedAtlasRecordCitation[];
  /** Display only: a person-claim mark changed the text of these records, never the stored quotation. */
  recordCitationsMarked?: number[];
  /** A declared official warning, separately attributed; not checked evidence. */
  officialWarnings?: ShownOfficialWarningBlock[];
  officialWarningsWithheld?: true;
  /**
   * Owner answer 311a: "caller" when the app that sent the checking call made the final check's AI readings, as the
   * finalization receipt signed it and the card's stamp kept it: the page then says who did what. Null when AskRigor's
   * server made them, and for a finding whose research was erased.
   */
  aiReadings: "caller" | null;
  /**
   * The owner, 6 Nov 2026: the usual view it challenges, with its source and the quick-answer test's verdict, from its
   * publication's challenge mark; null for none, or for a mark whose texts a page would refuse.
   */
  challenge: ShownChallenge | null;
  /**
   * Codex's review of 17 Nov 2026, finding 4, and its re-review: how it reached the pages, as its publication stores it
   * (migration 0041): the owner's action, the quick-answer test, automatic showing, or null when not recorded. Its page
   * says the quick-answer test happened only for quick_answer_test, or from a challenge mark's stored verdict.
   */
  shownBy: AtlasPublicationRoute | null;
  /**
   * Codex's third review of 17 Nov 2026, finding 2: the quick-answer test's verdict when its own showing showed it
   * (shownBy quick_answer_test); null otherwise. The page says a quick AI answer misses it only for pass.
   */
  shownTestVerdict: AtlasChallengeVerdict | null;
  /**
   * Atlas Release B, while the mark is on: the reading's view of its sentences (atlas/person-claims.ts). Its texts
   * above are then the pages' own, each unsupported claim about a named person with its mark before it.
   */
  personClaims?: PersonClaimView;
  /**
   * Atlas Release B, while the mark is on: the owner's own texts shown with it (its public change notes; a curated
   * scorecard row's texts), read with it like its other texts (Codex's second review of B).
   */
  ownerTexts?: Array<{ path: string; text: string }>;
  /**
   * The finding said for a reader (atlas/reader-texts.ts; the owner's direction 350a, 18 Nov 2026), attached by the pages
   * only while ASKRIGOR_ATLAS_READER_PAGES is on (withReaderTexts). With the person mark on, the current reading must
   * be finished and entirely plain before the reader text can be attached.
   */
  reader?: AtlasReaderText;
  /** The exact summary version has been taken off; the research record is unaffected. */
  readerSummaryTakenOff?: true;
}

/** The shared sentence gate for reader texts and tags. The view's read state already binds its reading to the
 * current finding and relevant removals (applyPersonClaims); the content digest alone does not include those removals. */
function plainPersonReading(view: PersonClaimView): boolean {
  return view.state === "read" && view.readingDigest !== null && view.banner === null && !view.noindex &&
    view.sentences.every(sentence => !sentence.disputed && sentence.verdict === "plain" &&
      (sentence.label === "none" || sentence.label === null));
}

/**
 * A page's model with each shown finding's reader text attached, for ASKRIGOR_ATLAS_READER_PAGES (the owner's direction
 * 350a, 18 Nov 2026; 1 Dec 2026). It walks the model's plain objects and arrays and gives every finding in it (an object
 * with a publication number, a claim and a status) its reader text, when it has one and either the person mark is off
 * or the reading is current and entirely plain. The renderers then read finding.reader wherever they list or show a
 * finding. Nothing else in the model changes.
 */
export function visibleReaderText(finding: ShownFinding): AtlasReaderText | undefined {
  return !finding.readerSummaryTakenOff && (finding.personClaims === undefined || plainPersonReading(finding.personClaims))
    ? atlasReaderText(finding) : undefined;
}

export function withReaderTexts<T>(model: T): T {
  const walk = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(walk);
    if (value === null || typeof value !== "object" || Object.getPrototypeOf(value) !== Object.prototype) return value;
    const entries = Object.entries(value).map(([key, child]): [string, unknown] => [key, walk(child)]);
    const object = Object.fromEntries(entries) as Record<string, unknown>;
    if (typeof object.publicationNumber === "string" && typeof object.claim === "string" &&
      object.status !== null && typeof object.status === "object" && Array.isArray(object.sources)) {
      // Re-walking a model must not preserve a reader text whose binding no longer matches (or a person mark).
      delete object.reader;
      const finding = object as unknown as ShownFinding;
      const reader = visibleReaderText(finding);
      if (reader !== undefined) object.reader = reader;
    }
    return object;
  };
  return walk(model) as T;
}

/** A finding's challenge mark as its pages show it: never who marked it. */
export type ShownChallenge = AtlasPageChallenge;

/**
 * A publication's challenge mark, or null when it has none, or one of its texts would stop a page (page-guard.ts) or its
 * link opens YouTube by its host, as a browser reads it (the review of #422).
 */
function shownChallenge(publication: AtlasPagePublication): ShownChallenge | null {
  const mark = publication.challenge ?? null;
  return mark === null || ![mark.usualView, mark.sourceLabel, mark.sourceUrl].every(passesPageGuard) ||
    opensYouTube(mark.sourceUrl) ? null
    : { usualView: mark.usualView, sourceUrl: mark.sourceUrl, sourceLabel: mark.sourceLabel, verdict: mark.verdict };
}

/** The owner's "most important now" pick with its reason (decision 2a). */
export interface AtlasOwnerPick {
  finding: ShownFinding;
  reason: string;
}

export interface AtlasContestedPair {
  disagreement: string | null;
  /** The pair's findings that have a page, one or two. */
  findings: ShownFinding[];
}

export interface AtlasHomeModel {
  /**
   * The owner's picks with their reasons (decision 2a). An owner action that sets them comes later; until then this is
   * empty and the home page renders nothing for it.
   */
  picks: readonly AtlasOwnerPick[];
  recentlyPublished: ShownFinding[];
  recentlyChecked: ShownFinding[];
  /**
   * The home page's top places (the owner, 2 Nov 2026): reviewed findings only, the strongest claims first
   * (strength.ts), so an unreviewed finding never leads the page.
   */
  strongestChecked: ShownFinding[];
  contested: AtlasContestedPair[];
  readerLayout?: boolean;
}

export const TOPIC_SECTIONS = [
  { id: "options", heading: "Options and what they do" },
  { id: "harms", heading: "Harms" },
  { id: "products", heading: "What was tested and what is sold" },
  { id: "corrections", heading: "Common claims corrected" },
  { id: "nothing_found", heading: "Searched, nothing found" },
  { id: "other", heading: "Other findings" },
  { id: "leads", heading: "Leads" },
  { id: "earlier", heading: "Earlier findings" },
] as const;
export type TopicSectionId = typeof TOPIC_SECTIONS[number]["id"];

export interface AtlasTopicModel {
  topic: { key: string; label: string };
  sections: Array<{ id: TopicSectionId; heading: string; findings: ShownFinding[] }>;
  connections: Array<{ from: ShownRelated; to: ShownRelated; relation: AtlasPageFinding["links"][number]["relation"] }>;
  /** A curated, cross-topic research collection: forms grouped without treating one isomer as another. */
  family?: { intro: string; unfinishedResearch: string; groups: Array<{ key: string; heading: string; summary: string; findings: ShownFinding[] }> };
  /** ASKRIGOR_ATLAS_READER_PAGES: the topic page also lists the sites that track its research (atlas/trackers.ts). */
  readerLayout?: boolean;
}

export interface AtlasReaderPlacement {
  home: AtlasPlace;
  alsoIn: AtlasPlace[];
  /** A declaration did not resolve to a known place; keep general safety wording. */
  hasUnknownPlace?: true;
}

export function findingPlacementNumbers(finding: ShownFinding): string[] {
  return [finding.publicationNumber, ...(finding.status.kind === "unreviewed" ? [] : [finding.status.atlasNumber])];
}

/** A valid publication placement takes precedence over the accepted finding's placement. */
export function atlasReaderPlacement(numbers: readonly string[], placements: ReadonlyMap<string, AtlasPagePlacement>):
  AtlasReaderPlacement | undefined {
  let hasUnknownPlace = false;
  for (const number of numbers) {
    const stored = placements.get(number);
    if (stored === undefined) continue;
    if (stored.cleared) return undefined;
    hasUnknownPlace ||= [stored, ...(stored.alsoIn ?? [])].some(({ categoryKey, subcategoryKey }) =>
      atlasPlaceOf(categoryKey, subcategoryKey, true) === undefined);
    const unknown = hasUnknownPlace ? { hasUnknownPlace: true as const } : {};
    if (stored.automatic) {
      const places = [stored, ...(stored.alsoIn ?? [])].flatMap(({categoryKey,subcategoryKey}) => {
        const place = atlasPlaceOf(categoryKey,subcategoryKey,true);
        return place === undefined ? [] : [place];
      });
      const [home,...alsoIn] = places;
      return home === undefined ? undefined : { home, alsoIn, ...unknown };
    }
    const home = atlasPlaceOf(stored.categoryKey, stored.subcategoryKey, true);
    if (home === undefined) continue;
    const alsoIn = (stored.alsoIn ?? []).flatMap(({ categoryKey, subcategoryKey }) => {
      const place = atlasPlaceOf(categoryKey, subcategoryKey, true);
      return place === undefined || place.path === home.path ? [] : [place];
    });
    return { home, alsoIn, ...unknown };
  }
  return undefined;
}

export interface AtlasFindingModel {
  finding: ShownFinding;
  traditionLabels?: Array<{section:string;tradition:string}>;
  placement?: AtlasReaderPlacement;
  topicTagLinks?: string[];
  /** The other findings the pages show from the same card, in number order. */
  siblings: ShownFinding[];
  /**
   * ASKRIGOR_ATLAS_READER_PAGES (the owner's direction 350a, 18 Nov 2026; 1 Dec 2026): the page leads with the finding
   * said for a reader, at a glance, and keeps the research record below it.
   */
  readerLayout?: boolean;
  /**
   * Votes and comments (decision 171, section 4E): the totals, the comments that show and the signed-in viewer's own;
   * null when votes and comments are switched off, and then nothing of them renders.
   */
  participation: AtlasPageParticipation | null;
}

/** What a finding page's votes and comments render with: the model's, with each form's token and the page's notice. */
export interface AtlasFindingParticipationView {
  totals: { agree: number; disagree: number };
  comments: Array<{
    publicId: string;
    displayName: string;
    body: string;
    postedAt: string;
    /** Six hexadecimal characters that tell apart commenters who chose the same name. */
    marker: string;
    /** The report form's token: the session's, or for a reader not signed in, the day's. */
    reportToken: string;
    /** The viewer's own comment's delete token; null for another's. */
    deleteToken: string | null;
  }>;
  /** The signed-in viewer, with their forms' tokens; null for a reader who is not signed in. */
  viewer: null | {
    displayName: string | null;
    stopped: boolean;
    vote: "agree" | "disagree" | null;
    tokens: { vote: string; comment: string };
  };
  /** Where a reader who is not signed in signs in, returning to this page. */
  signInHref: string;
  /** A line confirming the reader's last action, such as their vote being saved. */
  notice: string | null;
  /** Right after signing out: the link that also signs out of the AskRigor login in this browser. */
  tenantSignOutHref: string | null;
  /** Why the reader's last form was refused, such as a comment holding contact details. */
  error: string | null;
  /** What the reader wrote, kept when the form was refused. */
  draft: { body: string; displayName: string } | null;
  /** The next page of older comments, when the page holds only some of them. */
  olderHref: string | null;
}

/** Atlas Release B: a claim about a named person taken off, disputed or put back (the public history, design 4.6). */
export type AtlasPersonChangeEntryKind = "person_taken_off" | "person_disputed" | "person_restored";
export type AtlasChangeEntryKind = "published" | AtlasPageChangeKind | AtlasPersonChangeEntryKind;

export interface AtlasChangeEntry {
  at: string;
  kind: AtlasChangeEntryKind;
  atlasNumber: string | null;
  /** The finding as it shows now; null for a withdrawn one, which shows nowhere. */
  finding: ShownFinding | null;
  labelBefore: AtlasLabel | null;
  labelAfter: AtlasLabel | null;
  note: string | null;
}

export interface AtlasChangesModel {
  entries: AtlasChangeEntry[];
}

/** How many findings each home lane shows, and how many publications it reads to fill itself. */
export const ATLAS_LANE_SIZES = { published: 20, checked: 10, contested: 10, strongest: 10 } as const;

/** A shown finding's claim strength (strength.ts), from its declared fields alone. */
export const strengthOf = (finding: ShownFinding): ClaimStrength => claimStrength(finding);

/** Stronger claims first; findings of equal strength keep the order they had. */
export const byStrength = (left: ShownFinding, right: ShownFinding) => strengthOf(right).total - strengthOf(left).total;
const LANE_READ = 60;
const CONTRADICTIONS_READ = 50;
/** The most findings a topic page shows. */
export const ATLAS_TOPIC_FINDINGS = 200;
/** The most entries the "what changed" page lists, and how many records it reads for them. */
export const ATLAS_CHANGE_ENTRIES = 100;
const CHANGES_READ = 200;
const READ_CHUNK = 500;

// Source identifiers, by exact patterns ------------------------------------------------------------------------------

// A card's source as the card schema admits it (findings/card.ts, isSourceIdentifier): a DOI, with or without its
// doi.org link or doi: prefix; a PMID or PMCID, with or without its label; an NCT number. Only the identifier is kept;
// the pages build every link from it, never from the card's text.
const CARD_DOI = /^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)?(10\.\d{4,9}\/\S{1,300})$/iu;
const CARD_PMID = /^(?:pmid:?\s*)?0*([1-9]\d{0,8})$/iu;
const CARD_PMCID = /^(?:pmcid:?\s*)?pmc0*([1-9]\d{0,8})$/iu;
const CARD_NCT = /^nct(\d{8})$/iu;

// The canonical forms the Atlas stores (atlasSourceIdentifierSchema), checked again before a link is built.
const CANONICAL: Record<AtlasPageSourceScheme, RegExp> = {
  doi: /^10\.\d{4,9}\/\S{1,300}$/u,
  pmid: /^[1-9]\d{0,8}$/u,
  pmcid: /^PMC[1-9]\d{0,8}$/u,
  nct: /^NCT\d{8}$/u,
};

/** A card's source as an identifier in canonical form, or undefined (a video's ID, or anything else, is left out). */
export function sourceIdentifierOf(source: string): { scheme: AtlasPageSourceScheme; value: string } | undefined {
  const text = source.trim();
  const doi = CARD_DOI.exec(text);
  if (doi !== null) return { scheme: "doi", value: doi[1]!.toLowerCase() };
  const nct = CARD_NCT.exec(text);
  if (nct !== null) return { scheme: "nct", value: `NCT${nct[1]!}` };
  const pmcid = CARD_PMCID.exec(text);
  if (pmcid !== null) return { scheme: "pmcid", value: `PMC${pmcid[1]!}` };
  const pmid = CARD_PMID.exec(text);
  if (pmid !== null) return { scheme: "pmid", value: pmid[1]! };
  return undefined;
}

/** Whether an identifier is in the canonical form its scheme has. */
export function canonicalIdentifier(identifier: { scheme: string; value: string }): boolean {
  const pattern = CANONICAL[identifier.scheme as AtlasPageSourceScheme];
  return pattern !== undefined && pattern.test(identifier.value);
}

/** The words a source's link shows before its identifier. */
export const SOURCE_SCHEME_WORDS: Record<AtlasPageSourceScheme, string> = {
  doi: "DOI", pmid: "PMID", pmcid: "PMCID", nct: "ClinicalTrials.gov",
};

// Resolving publications ----------------------------------------------------------------------------------------------

const unique = <T>(values: readonly T[]) => [...new Set(values)];
const numberOf = (publicationNumber: string) => Number(publicationNumber.slice(2));
const byPublicationNumber = (left: AtlasPagePublication, right: AtlasPagePublication) =>
  numberOf(left.publicationNumber) - numberOf(right.publicationNumber);

async function readFindings(reads: AtlasPageReads, atlasNumbers: readonly string[]): Promise<Map<string, AtlasPageFinding>> {
  const numbers = unique(atlasNumbers);
  const found = new Map<string, AtlasPageFinding>();
  for (let start = 0; start < numbers.length; start += READ_CHUNK) {
    for (const finding of await reads.readFindings(numbers.slice(start, start + READ_CHUNK))) {
      found.set(finding.atlasNumber, finding);
    }
  }
  return found;
}

/** Whether an accepted finding shows on the pages: written, its latest wording not erased, and not withdrawn. */
function canonicalShows(finding: AtlasPageFinding | undefined): finding is AtlasPageFinding {
  return finding !== undefined && !finding.erased && finding.label !== "withdrawn";
}

interface RelatedFinding {
  label: AtlasLabel;
  /** The lowest-numbered publication that shows it, if any. */
  publicationNumber: string | null;
}

/** The findings a page points to, each with its label and the publication that shows it, if any. */
async function relatedFindings(reads: AtlasPageReads, atlasNumbers: readonly string[]): Promise<Map<string, RelatedFinding>> {
  const numbers = unique(atlasNumbers);
  const related = new Map<string, RelatedFinding>();
  if (numbers.length === 0) return related;
  const findings = await readFindings(reads, numbers);
  const publications: AtlasPagePublication[] = [];
  for (let start = 0; start < numbers.length; start += READ_CHUNK) {
    let before: string | undefined;
    for (;;) {
      const page = await reads.listPublications({
        atlasNumbers: numbers.slice(start, start + READ_CHUNK), states: ["accepted", "edited"], limit: READ_CHUNK,
        includeKept: true, ...(before === undefined ? {} : { before }),
      });
      publications.push(...page);
      if (page.length < READ_CHUNK) break;
      const next = page.at(-1)!.publicationNumber;
      if (next === before) throw new Error("ATLAS_PAGE_CURSOR_STALLED");
      before = next;
    }
  }
  for (const [atlasNumber, finding] of findings) {
    const publication = canonicalShows(finding)
      ? publications.filter((candidate) => candidate.atlasNumber === atlasNumber).sort(byPublicationNumber)[0]
      : undefined;
    related.set(atlasNumber, { label: finding.label, publicationNumber: publication?.publicationNumber ?? null });
  }
  return related;
}

/** A finding's named videos as its page links them (owner answer 307b): each watch page once, and nothing else. */
function shownNamedVideos(links: readonly string[] | undefined): string[] {
  return [...new Set((links ?? []).filter((link) => ATLAS_NAMED_VIDEO_LINK.test(link)))]
    .slice(0, ATLAS_NAMED_VIDEOS_PER_FINDING);
}

function fromPublished(publication: AtlasPagePublication, published: AtlasPublishedFinding): ShownFinding {
  const warnings = shownOfficialWarnings(published.official_warnings);
  const details = new Map((published.source_details ?? []).map(({ source, title, year }) => [source, { title, year }]));
  const shownSource = (source: string): ShownSource | null => {
    const identifier = sourceIdentifierOf(source);
    return identifier === undefined ? null
      : { identifiers: [identifier], title: details.get(source)?.title ?? null, year: details.get(source)?.year ?? null };
  };
  return {
    publicationNumber: publication.publicationNumber,
    question: published.question ?? null,
    usualAnswer: published.usual_answer ?? null,
    links: [],
    status: { kind: "unreviewed" },
    topic: published.topic === null ? null : { key: published.topic.key, label: published.topic.label },
    claim: published.claim,
    ...(published.funding_flag === undefined ? {} : { fundingFlag: published.funding_flag }),
    certainty: published.certainty,
    appliesTo: published.applies_to,
    kind: published.kind,
    subject: published.subject,
    subjectType: published.subject_type,
    direction: published.direction,
    numbers: (published.numbers ?? []).map((entry) => ({
      outcome: entry.outcome,
      better: entry.better,
      option: entry.option,
      optionEvents: entry.option_events,
      optionTotal: entry.option_total,
      comparator: entry.comparator,
      comparatorEvents: entry.comparator_events,
      comparatorTotal: entry.comparator_total,
      followUp: entry.follow_up,
      harmsNoneFound: entry.harms_none_found === true,
      source: entry.source === undefined ? null : shownSource(entry.source),
    })),
    searches: (published.searches ?? []).map((search) => ({
      database: search.database,
      query: search.query,
      dateRange: search.date_range === undefined ? null : { start: search.date_range.start, end: search.date_range.end },
    })),
    sources: published.sources.flatMap((source) => {
      const shown = shownSource(source);
      const retraction = published.source_details?.find(detail => detail.source === source)?.retraction;
      return shown === null ? [] : [{ ...shown, ...(retraction === undefined ? {} : { retraction }) }];
    }),
    whyNotUsual: published.why_not_usual,
    whatWouldChangeIt: published.what_would_change_it,
    verifiedBases: [...published.verified_bases],
    savedOn: published.saved_on,
    researchCheckedOn: null,
    askrigorVersion: published.askrigor_version === "unknown" ? null : published.askrigor_version,
    contested: [],
    replacedBy: [],
    publishedAt: publication.publishedAt,
    stateChangedAt: publication.stateChangedAt,
    kept: publication.kept,
    challenge: shownChallenge(publication),
    shownBy: publication.shownBy,
    shownTestVerdict: publication.shownTestVerdict,
    namedVideos: shownNamedVideos(published.named_videos),
    ...(warnings === undefined ? {} : { officialWarnings: warnings }),
    ...researchBehind(published, shownSource),
    aiReadings: published.ai_readings ?? null,
  };
}

/**
 * The research behind a finding and what people report, from a version 3 publication's fields (owner answer 252a):
 * each source with a reading, a retraction status or a backing line, in the publication's order, named as the page names
 * its sources; and the forum signal. A text the page guard would refuse is left out, so it never stops a page. Nothing
 * for a version 1 or 2 publication.
 */
function researchBehind(published: AtlasPublishedFinding | null, shownSource: (source: string) => ShownSource | null):
  Pick<ShownFinding, "research" | "forumSignal"> {
  if (published === null || published.schema !== "askrigor.atlas-publication.v3") return { research: [], forumSignal: null };
  return researchShown({
    sources: published.sources,
    backing: published.backing ?? [],
    reading: published.source_reading ?? [],
    retractionOf: (source) => (published.source_details ?? []).find((detail) => detail.source === source)?.retraction ?? null,
    forumSignal: published.forum_signal,
  }, shownSource);
}

/** The research behind a finding in the shape both a publication and an accepted version give it (owner answer 255a). */
interface ResearchFields {
  /** The sources in the order the page lists them. */
  sources: readonly string[];
  backing: NonNullable<AtlasPublishedFinding["backing"]>;
  reading: NonNullable<AtlasPublishedFinding["source_reading"]>;
  retractionOf: (source: string) => string | null;
  forumSignal: AtlasPublishedFinding["forum_signal"];
}

const SHOWN_RETRACTIONS: readonly string[] = ["none_found", "corrected_or_updated", "expression_of_concern", "retracted",
  "not_applicable"];

function researchShown(fields: ResearchFields, shownSource: (source: string) => ShownSource | null):
  Pick<ShownFinding, "research" | "forumSignal"> {
  const guarded = (text: string | undefined) => text === undefined || !passesPageGuard(text) ? null : text;
  const research = fields.sources.flatMap((source): ShownResearchSource[] => {
    const shown = shownSource(source);
    if (shown === null) return [];
    const reading = fields.reading.find((entry) => entry.source === source);
    const status = fields.retractionOf(source);
    const retraction = status !== null && SHOWN_RETRACTIONS.includes(status) ? status as ShownResearchSource["retraction"] : null;
    const lines = fields.backing.filter((line) => line.source === source).flatMap((line): ShownQuoteLine[] => {
      const sentence = guarded(line.sentence);
      const conclusion = guarded(line.conclusion);
      const against = guarded(line.against);
      if ((sentence === null && conclusion === null) || against === null) return [];
      return [{
        sentence,
        sentenceSection: sentence === null ? null : guarded(line.sentence_section),
        conclusion,
        conclusionSection: conclusion === null ? null : guarded(line.conclusion_section),
        text: line.text,
        against,
      }];
    });
    return reading === undefined && retraction === null && lines.length === 0 ? []
      : [{ source: shown, retraction, read: reading?.read ?? null, figures: reading?.figures ?? null, lines }];
  });
  const signal = fields.forumSignal;
  const forumSignal: ShownForumSignal | null = signal === undefined ? null : {
    communities: signal.communities.map(shownCommunity).filter(passesPageGuard),
    threadsRead: signal.threads_read,
    // Each thread link the page writes, left out when its words or the host a browser opens would stop the page (the
    // review of #422, third round), so that no one stored link stops a whole page; the page's last check stays.
    threads: signal.threads.filter((link) => passesPageGuard(link) && !opensYouTube(link)),
    people: { better: signal.people.better, noChange: signal.people.no_change, worse: signal.people.worse,
      mixed: signal.people.mixed },
    quality: { ...signal.report_quality },
    mechanism: guarded(signal.mechanism),
    studies: signal.studies,
    studiesMeasured: guarded(signal.studies_measured),
  };
  return { research, forumSignal };
}

/**
 * An accepted finding's research behind it: its own version's (owner answer 255a), else its publication's version 3
 * fields (owner answer 252a), each erased with its F number's wording. Only the finding's canonical sources show, named
 * as the page names them, each with its newest check's retraction status (the review of 5 November, finding 4): a source
 * the owner dropped at acceptance never shows, whatever the research or the publication holds of it.
 */
function canonicalResearch(content: AtlasPageFinding["content"], publication: AtlasPagePublication,
  sources: readonly ShownSource[], canonicalSources: AtlasPageFinding["sources"]): Pick<ShownFinding, "research" | "forumSignal"> {
  const research = content.research;
  const named = (source: string) => canonicalSourceOnly(source, sources);
  const retractionOf = (source: string) => {
    const identifier = sourceIdentifierOf(source);
    const same = identifier === undefined ? undefined : canonicalSources.find(({ identifiers }) =>
      identifiers.some(({ scheme, value }) => scheme === identifier.scheme && value.toLowerCase() === identifier.value.toLowerCase()));
    return same?.retraction ?? null;
  };
  if (research === undefined) {
    const published = publication.published;
    if (published === null || published.schema !== "askrigor.atlas-publication.v3") return { research: [], forumSignal: null };
    return researchShown({ sources: published.sources, backing: published.backing ?? [],
      reading: published.source_reading ?? [], retractionOf, forumSignal: published.forum_signal }, named);
  }
  const listed = [...new Set([...(research.source_reading ?? []).map(({ source }) => source),
    ...(research.backing ?? []).map(({ source }) => source)])];
  return researchShown({ sources: listed, backing: research.backing ?? [], reading: research.source_reading ?? [],
    retractionOf, forumSignal: research.forum_signal }, named);
}

function fromCanonical(
  publication: AtlasPagePublication,
  finding: AtlasPageFinding,
  related: ReadonlyMap<string, RelatedFinding>,
): ShownFinding {
  const content = finding.content;
  const label = finding.label as Exclude<AtlasLabel, "withdrawn">;
  const sources = finding.sources
    .map((source) => ({ ...source, identifiers: source.identifiers.filter(canonicalIdentifier) }))
    .filter(({ identifiers }) => identifiers.length > 0);
  return {
    publicationNumber: publication.publicationNumber,
    question: finding.question,
    usualAnswer: content.usualAnswer ?? null,
    links: finding.links,
    status: {
      kind: label,
      atlasNumber: finding.atlasNumber,
      checkedOn: finding.acceptedOn ?? publication.stateChangedAt.slice(0, 10),
    },
    topic: finding.topic,
    claim: content.wording,
    // The original card's flag applies only while this exact claim and evidence are still shown.
    ...(publication.published?.funding_flag !== undefined && publication.published.claim === content.wording &&
      publication.published.sources.length === sources.length &&
      publication.published.sources.every((source) => canonicalSourceOnly(source, sources) !== null)
      ? { fundingFlag: publication.published.funding_flag } : {}),
    certainty: content.certainty,
    appliesTo: content.appliesTo,
    kind: content.kind ?? null,
    subject: content.subject ?? null,
    subjectType: content.subjectType ?? null,
    direction: content.direction ?? null,
    numbers: content.numbers.map((entry, index) => ({
      outcome: entry.outcome,
      better: entry.better,
      option: entry.option,
      optionEvents: entry.option_events,
      optionTotal: entry.option_total,
      comparator: entry.comparator,
      comparatorEvents: entry.comparator_events,
      comparatorTotal: entry.comparator_total,
      followUp: entry.follow_up,
      harmsNoneFound: entry.harms_none_found === true,
      source: canonicalFigureSource(entry, index, content.research?.figure_sources, publication.published, sources),
    })),
    searches: (content.searchScope ?? []).map((search) => ({
      database: search.database,
      query: search.query,
      dateRange: search.dateRange === undefined ? null : { start: search.dateRange.start, end: search.dateRange.end },
    })),
    sources,
    whyNotUsual: content.whyNotUsual,
    whatWouldChangeIt: content.whatWouldChangeIt,
    verifiedBases: [...content.verifiedBases],
    savedOn: null,
    researchCheckedOn: finding.researchCheckedOn,
    askrigorVersion: finding.askrigorVersion,
    // Only partners that make it contested (atlasLabelOf): not withdrawn, superseded or a lead.
    contested: label !== "contested" ? [] : finding.contradicts.flatMap(({ atlasNumber, disagreement }) => {
      const partner = related.get(atlasNumber);
      return partner === undefined || ["withdrawn", "superseded", "lead"].includes(partner.label) ? []
        : [{ atlasNumber, publicationNumber: partner.publicationNumber, disagreement }];
    }),
    replacedBy: label !== "superseded" ? [] : finding.replacedBy.map((atlasNumber) =>
      ({ atlasNumber, publicationNumber: related.get(atlasNumber)?.publicationNumber ?? null })),
    publishedAt: publication.publishedAt,
    stateChangedAt: publication.stateChangedAt,
    kept: publication.kept,
    challenge: shownChallenge(publication),
    shownBy: publication.shownBy,
    shownTestVerdict: publication.shownTestVerdict,
    namedVideos: shownNamedVideos(content.research?.named_videos ?? publication.published?.named_videos),
    ...(content.research?.record_citations === undefined ? {} : { recordCitations: content.research.record_citations }),
    ...(() => { const warnings = shownOfficialWarnings(content.research?.official_warnings); return warnings === undefined ? {} : { officialWarnings: warnings }; })(),
    // Owner answers 252a and 255a: an accepted or edited finding shows the research behind it from its own version, or
    // from its publication's fields; both are erased with its F number's wording.
    ...canonicalResearch(content, publication, sources, finding.sources),
    // Owner answer 311a: from the research the page shows: its own version's when it has one, else its publication's
    // fields, as canonicalResearch chooses (the review of #473: a version accepted from a save AskRigor's server read
    // shows that research, so not the mark of the card it came from).
    aiReadings: content.research !== undefined ? content.research.ai_readings ?? null
      : publication.published?.ai_readings ?? null,
  };
}

/**
 * A source of an accepted finding's research as its page names it: the canonical source with the same identifier, or
 * none, so that only the sources the owner accepted show (the review of 5 November, finding 4).
 */
function canonicalSourceOnly(source: string, sources: readonly ShownSource[]): ShownSource | null {
  const identifier = sourceIdentifierOf(source);
  if (identifier === undefined) return null;
  return sources.find(({ identifiers }) => identifiers.some(({ scheme, value }) =>
    scheme === identifier.scheme && value.toLowerCase() === identifier.value.toLowerCase())) ?? null;
}

/**
 * The study an accepted finding's figure comes from: its version's own figure source at the figure's place (owner
 * answer 255a), else its publication's same figure's source, when it names one.
 */
function canonicalFigureSource(
  entry: { outcome: string; option: string; comparator: string; option_events: number; option_total: number;
    comparator_events: number; comparator_total: number; follow_up: string },
  index: number,
  figureSources: ReadonlyArray<string | null> | undefined,
  published: AtlasPublishedFinding | null,
  sources: readonly ShownSource[],
): ShownSource | null {
  if (figureSources !== undefined) {
    const own = figureSources[index];
    return own === undefined || own === null ? null : canonicalSourceOnly(own, sources);
  }
  if (published === null || published.schema !== "askrigor.atlas-publication.v3") return null;
  const same = (published.numbers ?? []).find((figure) => figure.outcome === entry.outcome &&
    figure.option === entry.option && figure.comparator === entry.comparator && figure.follow_up === entry.follow_up &&
    figure.option_events === entry.option_events && figure.option_total === entry.option_total &&
    figure.comparator_events === entry.comparator_events && figure.comparator_total === entry.comparator_total);
  return same?.source === undefined ? null : canonicalSourceOnly(same.source, sources);
}

/**
 * What a publication shows, or undefined when it shows nowhere: a finding with a text a page would refuse is left out
 * of every page, its own included (the review of #422, fourth round: one stored text made every page listing it answer
 * 503), as a comment, a thread link, a glance row or a pick is.
 */
function shownFindingOf(
  publication: AtlasPagePublication,
  findings: ReadonlyMap<string, AtlasPageFinding>,
  related: ReadonlyMap<string, RelatedFinding> = new Map(),
): ShownFinding | undefined {
  const finding = publication.atlasNumber === null ? undefined : findings.get(publication.atlasNumber);
  const shown = publication.state === "unreviewed"
    ? publication.published === null ? undefined : fromPublished(publication, publication.published)
    : canonicalShows(finding) ? fromCanonical(publication, finding, related) : undefined;
  if (shown !== undefined && publication.displayTopic !== undefined) {
    shown.topic = publication.displayTopic;
  }
  // Owner answer 307b: its named videos are watch links of one exact form (shownNamedVideos), which the page writes
  // as the one link the last check sets aside; every text of the row is read as before.
  return shown === undefined || !rowPassesPageGuard({ ...shown, namedVideos: [] }) ? undefined : shown;
}

function originalTopicOf(publication: AtlasPagePublication, findings: ReadonlyMap<string, AtlasPageFinding>):
ShownFinding["topic"] {
  if (publication.state === "unreviewed") return publication.published?.topic ?? null;
  return publication.atlasNumber === null ? null : findings.get(publication.atlasNumber)?.topic ?? null;
}

export async function shownFindings(reads: AtlasPageReads, publications: readonly AtlasPagePublication[], raw = false,
  onWaitingForReading?: (publicationNumber: string) => void):
  Promise<ShownFinding[]> {
  const findings = await readFindings(reads, publications.flatMap(({ atlasNumber }) => atlasNumber === null ? [] : [atlasNumber]));
  const shown = publications.flatMap((publication) => {
    const finding = shownFindingOf(publication, findings);
    return finding === undefined ? [] : [finding];
  });
  // Atlas Release B, while the mark is on: a finding's public change notes are read with it, on every path alike.
  if (reads.personClaims !== undefined) await withChangeNotes(reads, shown);
  if (raw) return shown;
  return await markedFindings(reads, shown, { ...displayTopicsOf(publications, findings),
    ...(onWaitingForReading === undefined ? {} : { onWaitingForReading }) });
}

function displayTopicsOf(publications: readonly AtlasPagePublication[], findings: ReadonlyMap<string, AtlasPageFinding>) {
  const originalTopics = new Map<string, ShownFinding["topic"]>();
  const callerTopics = new Map<string, NonNullable<ShownFinding["topic"]>>();
  for (const publication of publications) {
    if (publication.callerReviewedTopic !== undefined) {
      callerTopics.set(publication.publicationNumber, publication.callerReviewedTopic);
    }
    if (publication.displayTopic !== undefined) {
      originalTopics.set(publication.publicationNumber, originalTopicOf(publication, findings));
    }
  }
  return { originalTopics, callerTopics };
}

/** Where one public change note sits among a finding's owner texts: stable as more notes come. */
export const changeNotePath = (change: { kind: string; decidedAt: string }) => `change.${change.kind}.${change.decidedAt}`;

async function withChangeNotes(reads: AtlasPageReads, shown: ShownFinding[]): Promise<void> {
  if (!shown.some(({ status }) => status.kind !== "unreviewed")) return;
  const notes = new Map<string, Array<{ path: string; text: string }>>();
  for (const change of [...await reads.listChanges(CHANGES_READ)].reverse()) {
    if (change.kind === "withdrawn" || change.publicNote === null || !passesPageGuard(change.publicNote)) continue;
    notes.set(change.atlasNumber, [...(notes.get(change.atlasNumber) ?? []),
      { path: changeNotePath(change), text: change.publicNote }]);
  }
  for (const finding of shown) {
    if (finding.status.kind === "unreviewed") continue;
    const have = new Set((finding.ownerTexts ?? []).map(({ path }) => path));
    const own = (notes.get(finding.status.atlasNumber) ?? []).filter(({ path }) => !have.has(path));
    if (own.length > 0) finding.ownerTexts = [...(finding.ownerTexts ?? []), ...own.map((note) => ({ ...note }))];
  }
}

/** One of the owner's curated scorecard rows as a subject the reading reads like a finding (Codex's second review). */
export function glanceSubjectOf(row: AtlasGlanceRow): ShownFinding {
  const at = row.shownAt ?? row.proposedAt;
  const texts: Array<[string, string | null]> = [["what", row.what], ["result", row.result],
    ["comparison", row.comparison], ["followUp", row.followUp], ["limits", row.limits]];
  return {
    publicationNumber: row.publicId, question: null, usualAnswer: null, links: {} as ShownFinding["links"],
    status: { kind: "unreviewed" }, topic: null, claim: "", certainty: null, appliesTo: null, kind: null, subject: null,
    subjectType: null, direction: null, numbers: [], searches: [], sources: [], whyNotUsual: null, whatWouldChangeIt: null,
    verifiedBases: [], savedOn: at.slice(0, 10), researchCheckedOn: null, askrigorVersion: null, contested: [],
    replacedBy: [], publishedAt: at, stateChangedAt: at, kept: false, research: [], forumSignal: null, namedVideos: [],
    aiReadings: null, challenge: null, shownBy: null, shownTestVerdict: null,
    ownerTexts: texts.flatMap(([path, text]) => text === null ? [] : [{ path: `glance.${path}`, text }]),
  };
}

/**
 * The owner's curated scorecard rows as the pages show them while the mark is on: each read like a finding first (not
 * shown until it is), and an unverified claim about a person in one left out (no dispute form serves these rows).
 */
export async function markedGlanceRows(reads: AtlasPageReads, rows: readonly AtlasGlanceRow[]): Promise<AtlasGlanceRow[]> {
  if (reads.personClaims === undefined || rows.length === 0) return [...rows];
  const marked = new Map((await markedFindings(reads, rows.map(glanceSubjectOf),
    { leaveOutUnverified: true, hideUnread: true })).map((subject) => [subject.publicationNumber, subject]));
  return rows.flatMap((row) => {
    const subject = marked.get(row.publicId);
    if (subject === undefined) return [];
    const text = (path: string) => subject.ownerTexts?.find((owner) => owner.path === `glance.${path}`)?.text;
    const what = text("what");
    const result = text("result");
    const limits = text("limits");
    const comparison = row.comparison === null ? null : text("comparison");
    const followUp = row.followUp === null ? null : text("followUp");
    if (what === undefined || result === undefined || limits === undefined || comparison === undefined ||
      followUp === undefined) return [];
    return [{ ...row, what, result, limits, comparison, followUp }];
  });
}

/**
 * Atlas Release B: every route's findings through the one function that builds their sentences' view
 * (applyPersonClaims), in the page's own snapshot; unchanged while the mark is off. A finding first published after the
 * mark was switched on and not yet read is left out (Fable's recheck, change 1).
 */
export async function markedFindings(reads: AtlasPageReads, shown: readonly ShownFinding[],
  options: Pick<PersonClaimContext, "leaveOutUnverified" | "hideUnread"> & {
    now?: Date;
    inspectClaimSources?: boolean;
    onWaitingForReading?: (publicationNumber: string) => void;
    originalTopics?: ReadonlyMap<string, ShownFinding["topic"]>;
    callerTopics?: ReadonlyMap<string, NonNullable<ShownFinding["topic"]>>;
  } = {}): Promise<ShownFinding[]> {
  const person = reads.personClaims;
  const { now = new Date(), originalTopics, callerTopics, onWaitingForReading, ...rest } = options;
  if (person === undefined) return shown.map((finding) => {
    const topic = callerTopics?.get(finding.publicationNumber);
    return topic === undefined ? finding : { ...finding, topic };
  });
  if (shown.length === 0) return [];
  // The same complete raw view on every path (Codex's third review of B): the direct page's findings carry their change
  // notes too, as the worker's and the lists' do (the notes are attached once).
  await withChangeNotes(reads, shown as ShownFinding[]);
  const numbers = unique(shown.map(({ publicationNumber }) => publicationNumber));
  const readings = new Map<string, AtlasPersonReading>();
  const removals: AtlasPersonRemoval[] = [];
  const claimSources: AtlasClaimSourceRecord[] = [];
  for (let start = 0; start < numbers.length; start += READ_CHUNK) {
    const chunk = numbers.slice(start, start + READ_CHUNK);
    for (const reading of await person.readReadings(chunk)) readings.set(reading.publicationNumber, reading);
    removals.push(...await person.readRemovals(chunk));
    claimSources.push(...await person.readClaimSources?.(chunk) ?? []);
  }
  // A sentence that repeats one taken off elsewhere stays off while that one is off.
  const repeats = [...readings.values()].flatMap(({ sentences }) => sentences.flatMap(({ repeats: removal }) =>
    removal === null ? [] : [removal]));
  const known = new Set(removals.map(({ removalNumber }) => removalNumber));
  if (repeats.some((removal) => !known.has(removal))) {
    removals.push(...(await person.readRemovalsByNumber(unique(repeats))).filter(({ removalNumber }) => !known.has(removalNumber)));
  }
  const memory = await person.listTakenOffMemory();
  const topics = shown.map((finding) => {
    const topic = originalTopics?.get(finding.publicationNumber);
    const callerTopic = callerTopics?.get(finding.publicationNumber);
    return { finding, original: topic === undefined ? undefined : { ...finding, topic },
      callerTopic, callerSentences: callerTopic === undefined ? [] : personTopicSentences(callerTopic) };
  });
  const keys = unique(topics.flatMap(({ finding, original, callerSentences }) => [
    ...personSentencesOf(finding), ...(original === undefined ? [] : personSentencesOf(original)), ...callerSentences,
  ].map(({ key }) => key)));
  const globalRemovals = keys.length === 0 ? [] : await person.readRemovalsBySentenceKeys(keys);
  const takenOff = new Set([...removals, ...globalRemovals].filter(({ state }) => state === "taken_off")
    .map(({ sentenceKey }) => sentenceKey));
  const unread = shown.some((finding) => personReadingState(finding, readings.get(finding.publicationNumber),
    relevantRemovalNumbers(finding, memory)) === "unread");
  const removedNames = unread || topics.some(({ callerTopic }) => callerTopic !== undefined)
    ? await person.listRemovedNames() : [];
  return topics.flatMap(({ finding, original, callerTopic, callerSentences }) => {
    const reading = readings.get(finding.publicationNumber);
    const context = { since: person.since, reading, removals, removedNames, now, memory, globalRemovals, claimSources, ...rest };
    const marked = applyPersonClaims(finding, context);
    // A display-topic change stays behind the privacy reading. Until that reading arrives, retain the
    // original view only if the stored reading still attests to that exact view and its removal context.
    const previous = original !== undefined && marked?.topic == null &&
      personReadingState(original, reading, relevantRemovalNumbers(original, memory)) === "read"
      ? applyPersonClaims(original, context) : undefined;
    const displayed = previous ?? marked;
    if (displayed === undefined) {
      const relevant = relevantRemovalNumbers(finding, memory);
      const parked = reading?.parked === true && reading.attemptDigest === personDigestOf(finding, relevant);
      if (!parked && personReadingState(finding, reading, relevant) === "unread") onWaitingForReading?.(finding.publicationNumber);
      return [];
    }
    // An editorial topic has its own reading. Keep the original finding and its privacy verdicts intact.
    const privacy = displayed.personClaims;
    if (callerTopic !== undefined && privacy?.state === "read" &&
      (finding.topic === null || displayed.topic !== null) &&
      !callerSentences.some(({ key, text }) => takenOff.has(key) ||
        privacy.sentences.some((sentence) => sentence.key === key && (sentence.verdict !== "plain" || sentence.disputed)) ||
        removedNames.some((name) => foldedPersonNameMatches(atlasSearchFold(text), name)))) {
      return [{ ...displayed, topic: callerTopic, personClaims: { ...privacy, callerTopicSentences: callerSentences } }];
    }
    return [displayed];
  });
}

/**
 * Only the pages a reader can actually see for these exact publications, in a single snapshot.
 * Kept findings still have direct pages. The ordinary page checks and person readings still apply.
 */
export async function savedFindingPages(source: AtlasPageSource, publicationNumbers: readonly string[]) {
  return await source.read(async (reads) => {
    const publications = await reads.listPublications({ publicationNumbers, includeKept: true, limit: publicationNumbers.length });
    const waiting = new Set<string>();
    const shown = await shownFindings(reads, publications, false, (number) => waiting.add(number));
    const pages = new Map<string, { kept: boolean; checked: boolean } | "waiting_for_reading">(
      shown.map(({ publicationNumber, kept, status }) =>
        [publicationNumber, { kept, checked: status.kind !== "unreviewed" }]));
    for (const number of waiting) if (!pages.has(number)) pages.set(number, "waiting_for_reading");
    return pages;
  });
}

/** One entry per accepted finding (two publications can show one F number after a re-check): the first in order. */
export function oncePerFinding(findings: readonly ShownFinding[]): ShownFinding[] {
  const seen = new Set<string>();
  return findings.filter((finding) => {
    if (finding.status.kind === "unreviewed") return true;
    if (seen.has(finding.status.atlasNumber)) return false;
    seen.add(finding.status.atlasNumber);
    return true;
  });
}

/** Leads and superseded findings never go in a home lane (organization draft, sections 3 and 4). */
const inLanes = (finding: ShownFinding) => finding.status.kind !== "lead" && finding.status.kind !== "superseded";
/** The same link-derived canonical label defines the home lane and the all-findings contested filter. */
const isContested = (finding: ShownFinding) => finding.status.kind === "contested";

// The pages' models ---------------------------------------------------------------------------------------------------

/** The home page: the owner's picks with their reasons, then recently published, recently checked and contested findings. */
export async function loadAtlasHome(source: AtlasPageSource): Promise<AtlasHomeModel> {
  return await source.read(async (reads) => {
    const pickRows = await reads.listHomePicks();
    let picks: AtlasOwnerPick[] = [];
    if (pickRows.length > 0) {
      const pickPublications = await reads.listPublications({
        publicationNumbers: pickRows.map(({ publicationNumber }) => publicationNumber), limit: pickRows.length,
      });
      const shownPicks = new Map((await shownFindings(reads, pickPublications))
        .map((finding) => [finding.publicationNumber, finding]));
      // A reason the pages' last check would refuse is left out with its pick, so it cannot stop the home page.
      picks = pickRows.flatMap(({ publicationNumber, reason }) => {
        const finding = shownPicks.get(publicationNumber);
        return finding === undefined || !passesPageGuard(reason) ? [] : [{ finding, reason }];
      });
    }

    const published = await shownFindings(reads, await reads.listPublications({ order: "published", limit: LANE_READ }));
    const recentlyPublished = oncePerFinding(published.filter(inLanes)).slice(0, ATLAS_LANE_SIZES.published);

    const checked = await shownFindings(reads, await reads.listPublications({
      states: ["accepted", "edited"], order: "changed", limit: LANE_READ,
    }));
    const recentlyChecked = oncePerFinding(checked.filter(inLanes)
      .sort((left, right) => checkedDay(right).localeCompare(checkedDay(left)) ||
        Date.parse(right.stateChangedAt) - Date.parse(left.stateChangedAt)))
      .slice(0, ATLAS_LANE_SIZES.checked);

    // Every reviewed finding the lanes show, the strongest claims first.
    const reviewed: ShownFinding[] = [];
    for await (const finding of allShown(reads)) {
      if (finding.status.kind !== "unreviewed" && inLanes(finding)) reviewed.push(finding);
    }
    const strongestChecked = oncePerFinding(reviewed).sort(byStrength).slice(0, ATLAS_LANE_SIZES.strongest);

    return { picks, strongestChecked, recentlyPublished, recentlyChecked, contested: await contestedPairs(reads) };
  });
}

const checkedDay = (finding: ShownFinding) => finding.status.kind === "unreviewed" ? "" : finding.status.checkedOn;

/** The contested lane: the newest unwithdrawn contradicts links whose findings show as contested. */
async function contestedPairs(reads: AtlasPageReads): Promise<AtlasContestedPair[]> {
  const contradictions = await reads.listContradictions(CONTRADICTIONS_READ);
  if (contradictions.length === 0) return [];
  const numbers = unique(contradictions.flatMap(({ fromNumber, toNumber }) => [fromNumber, toNumber]));
  const publications = (await reads.listPublications({ atlasNumbers: numbers, states: ["accepted", "edited"], limit: READ_CHUNK }))
    .sort(byPublicationNumber);
  const shown = await shownFindings(reads, publications);
  const byNumber = new Map<string, ShownFinding>();
  for (const finding of shown) {
    if (isContested(finding) && finding.status.kind !== "unreviewed" && !byNumber.has(finding.status.atlasNumber)) {
      byNumber.set(finding.status.atlasNumber, finding);
    }
  }
  const pairs: AtlasContestedPair[] = [];
  const seen = new Set<string>();
  for (const { fromNumber, toNumber, disagreement } of contradictions) {
    const key = [fromNumber, toNumber].sort().join(" ");
    if (seen.has(key)) continue;
    seen.add(key);
    const findings = [fromNumber, toNumber].flatMap((number) => byNumber.get(number) ?? []);
    if (findings.length > 0) pairs.push({ disagreement, findings });
    if (pairs.length === ATLAS_LANE_SIZES.contested) break;
  }
  return pairs;
}

/** Curated substance-family aliases are identity links, not a mechanism or effect inference. */
function matchesFamilyTerm(texts: AtlasSearchText[], term: string): boolean {
  const query = atlasSearchQuery(term).query;
  return query !== null && matchFoldedAtlasSearch(prepareAtlasSearch(query), texts) !== undefined;
}

function inTopicFamily(texts: AtlasSearchText[], family: AtlasTopicFamily): boolean {
  return family.aliases.some((term) => matchesFamilyTerm(texts, term));
}

async function loadAtlasTopicFamily(source: AtlasPageSource, family: AtlasTopicFamily): Promise<AtlasTopicModel | undefined> {
  return source.read(async (reads) => {
    const grouped = family.sections.map((section) =>
      ({ key: section.key, heading: section.heading, summary: section.summary, findings: [] as ShownFinding[] }));
    const seen = new Set<string>();
    for await (const finding of allShown(reads)) {
      if (seen.has(finding.publicationNumber)) continue;
      const texts = foldAtlasSearchTexts(searchTextsOf(finding));
      if (!inTopicFamily(texts, family)) continue;
      seen.add(finding.publicationNumber);
      const section = family.sections.find((candidate) => candidate.key !== "general" &&
        candidate.aliases.some((term) => matchesFamilyTerm(texts, term))) ?? family.sections[0]!;
      grouped[family.sections.indexOf(section)]!.findings.push(finding);
    }
    if (seen.size === 0) return undefined;
    for (const group of grouped) group.findings.sort((left, right) =>
      Number(left.status.kind === "unreviewed") - Number(right.status.kind === "unreviewed") ||
      byStrength(left, right) || Date.parse(right.publishedAt) - Date.parse(left.publishedAt));
    return { topic: { key: family.key, label: family.label }, sections: [], connections: [],
      family: { intro: family.intro, unfinishedResearch: family.unfinishedResearch, groups: grouped } };
  });
}

/** A topic page: the findings on the topic, by section; undefined when none shows. */
export async function loadAtlasTopic(source: AtlasPageSource, topicKey: string, options: { includeKept?: boolean } = {}):
  Promise<AtlasTopicModel | undefined> {
  const family = atlasTopicFamily(topicKey);
  if (family !== undefined) return loadAtlasTopicFamily(source, family);
  return await source.read(async (reads) => {
    const candidates = await shownFindings(reads, await reads.listPublications({
      topicKey, limit: ATLAS_TOPIC_FINDINGS, includeKept: options.includeKept === true,
      includeOriginalTopic: reads.personClaims !== undefined,
    }));
    // A finding shows on just the topic the privacy reading currently allows.
    const shown = oncePerFinding(candidates.filter((finding) => finding.topic?.key === topicKey));
    if (shown.length === 0) return undefined;
    const label = shown.find((finding) => finding.status.kind !== "unreviewed")?.topic?.label ??
      shown[0]!.topic!.label;
    // Checked findings first; then the stronger claims (strength.ts), then the newest.
    const order = (left: ShownFinding, right: ShownFinding) =>
      Number(left.status.kind === "unreviewed") - Number(right.status.kind === "unreviewed") ||
      byStrength(left, right) ||
      Date.parse(right.publishedAt) - Date.parse(left.publishedAt);
    const sections = TOPIC_SECTIONS.map(({ id, heading }) => ({
      id,
      heading,
      findings: shown.filter((finding) => topicSectionOf(finding) === id).sort(order),
    })).filter(({ findings }) => findings.length > 0);
    const byNumber = new Map(shown.flatMap((finding) => finding.status.kind === "unreviewed" ? []
      : [[finding.status.atlasNumber, finding] as const]));
    const related = await relatedFindings(reads, shown.flatMap(({ links }) => links.map(({ atlasNumber }) => atlasNumber)));
    const connections: AtlasTopicModel["connections"] = [];
    const seen = new Set<string>();
    for (const [atlasNumber, finding] of byNumber) {
      for (const link of finding.links) {
        const target = related.get(link.atlasNumber);
        // No node or wording for a held, missing, erased or withdrawn endpoint.
        if (target?.publicationNumber == null || target.label === "withdrawn") continue;
        const self = { atlasNumber, publicationNumber: finding.publicationNumber };
        const other = { atlasNumber: link.atlasNumber,
          publicationNumber: byNumber.get(link.atlasNumber)?.publicationNumber ?? target.publicationNumber };
        const from = link.direction === "outgoing" ? self : other;
        const to = link.direction === "outgoing" ? other : self;
        const key = `${from.atlasNumber} ${link.relation} ${to.atlasNumber}`;
        if (seen.has(key)) continue;
        seen.add(key);
        connections.push({ from, to, relation: link.relation });
      }
    }
    return { topic: { key: topicKey, label }, sections, connections };
  });
}

export const ATLAS_FINDINGS_PER_PAGE = 20;
export const ATLAS_FINDING_FILTERS = ["all", "checked", "unreviewed", "contested"] as const;
export type AtlasFindingFilter = typeof ATLAS_FINDING_FILTERS[number];
export interface AtlasFindingsModel {
  findings: ShownFinding[];
  before: string | null;
  filter: AtlasFindingFilter;
  tag?: {from:string;name:string};
}
export interface AtlasTopicsModel {
  topics: Array<{ key: string; label: string; count: number }>;
  withoutTopic: number;
}

/** Exhaust the public reader in bounded chunks in the same snapshot; never silently stop at its 500-row limit. */
export async function* allShown(reads: AtlasPageReads, before?: string, includeKept = false, raw = false):
  AsyncGenerator<ShownFinding> {
  let cursor = before;
  for (;;) {
    const publications = await reads.listPublications({ limit: READ_CHUNK, includeKept,
      ...(cursor === undefined ? {} : { before: cursor }) });
    for (const finding of await shownFindings(reads, publications, raw)) yield finding;
    if (publications.length < READ_CHUNK) return;
    const next = publications.at(-1)!.publicationNumber;
    if (next === cursor) throw new Error("ATLAS_PAGE_CURSOR_STALLED");
    cursor = next;
  }
}

/** One page of the sitemap: its path on the public origin, and the day it last changed when known. */
export interface AtlasSitemapEntry {
  path: string;
  lastModified: string | null;
}

/**
 * The sitemap (owner answer 224a, 2 Nov 2026): only reviewed findings, and the pages that hold them. Unreviewed findings
 * are kept out of search engines, so their pages carry noindex and are never listed here. The topics index, which shows
 * no finding's text, is always listed.
 */
export async function loadAtlasSitemap(source: AtlasPageSource, readerPages = false): Promise<AtlasSitemapEntry[]> {
  const { entries, personOn } = await source.read(async (reads) => {
    const reviewed: Array<ShownFinding & { status: Exclude<ShownStatus, { kind: "unreviewed" }> }> = [];
    // Atlas Release B: a page kept out of search engines for a claim about a person is never listed, nor a topic page
    // that shows one.
    const outOfSearch = new Set<string>();
    const noindexNumbers = new Set<string>();
    for await (const finding of allShown(reads)) {
      if (finding.personClaims?.noindex === true) {
        noindexNumbers.add(finding.publicationNumber);
        if (finding.topic !== null) outOfSearch.add(finding.topic.key);
        continue;
      }
      if (finding.status.kind !== "unreviewed") reviewed.push(finding as typeof reviewed[number]);
    }
    const once = oncePerFinding(reviewed) as typeof reviewed;
    const entries: AtlasSitemapEntry[] = [{ path: "/atlas/topics", lastModified: null }];
    const personOn = reads.personClaims !== undefined;
    if (once.length === 0) return { entries, personOn };
    // A finding's page also prints its card's other findings: one with a marked claim keeps it out (Codex, B).
    const siblingOut = new Set<string>();
    if (personOn && noindexNumbers.size > 0) {
      for (let start = 0; start < once.length; start += READ_CHUNK) {
        for (const { publicationNumber, siblingNumber } of await reads.listCardSiblings(once.slice(start, start + READ_CHUNK)
          .map((finding) => finding.publicationNumber))) if (noindexNumbers.has(siblingNumber)) siblingOut.add(publicationNumber);
      }
    }
    const modifiedOn = (finding: typeof once[number]) => {
      const written = readerPages ? visibleReaderText(finding)?.written : undefined;
      return written !== undefined && written > finding.status.checkedOn ? written : finding.status.checkedOn;
    };
    const newest = once.reduce((day, finding) => modifiedOn(finding) > day ? modifiedOn(finding) : day, "");
    entries.push({ path: "/atlas", lastModified: newest }, { path: "/atlas/changes", lastModified: newest });
    const topics = new Map<string, string>();
    for (const finding of once) {
      if (finding.topic === null) continue;
      const day = topics.get(finding.topic.key) ?? "";
      if (modifiedOn(finding) > day) topics.set(finding.topic.key, modifiedOn(finding));
    }
    for (const [key, day] of [...topics].sort(([left], [right]) => left.localeCompare(right))) {
      if (!outOfSearch.has(key)) entries.push({ path: `/atlas/topics/${key}`, lastModified: day });
    }
    for (const finding of once.sort((left, right) => numberOf(left.publicationNumber) - numberOf(right.publicationNumber))) {
      if (siblingOut.has(finding.publicationNumber)) continue;
      entries.push({ path: `/atlas/findings/${finding.publicationNumber}`, lastModified: modifiedOn(finding) });
    }
    return { entries, personOn };
  });
  if (!personOn) return entries;
  const home = await loadAtlasHome(source);
  const changes = await loadAtlasChanges(source);
  const out = new Set<string>();
  if (personKeptOutOfSearch([...home.picks.map(({ finding }) => finding), ...home.strongestChecked,
    ...home.recentlyPublished, ...home.recentlyChecked, ...home.contested.flatMap(({ findings }) => findings)])) {
    out.add("/atlas");
  }
  if (personKeptOutOfSearch(changes.entries.flatMap(({ finding }) => finding === null ? [] : [finding]))) {
    out.add("/atlas/changes");
  }
  return entries.filter(({ path }) => !out.has(path));
}

/** Read only projected tags, validate them again, and use the exact current public sentence view.
 * A marked/unread/withdrawn/kept publication never contributes even a shared name. */
function eligibleTagFinding(finding: ShownFinding): boolean {
  return !finding.kept && finding.personClaims !== undefined && plainPersonReading(finding.personClaims);
}
interface ProjectedTags { tags: TopicTag[]; digest?: string }
function exactTags(raw: unknown): TopicTag[] | undefined {
  const problems: string[] = [];
  const tags = tagsOf(raw, problems);
  return problems.length === 0 ? tags : undefined;
}
async function projectedTopicTags(reads:AtlasPageReads): Promise<Map<string,ProjectedTags>> {
  const map = new Map<string,ProjectedTags>();
  const person = reads.personClaims;
  if (person === undefined) return map;
  const rows = await reads.listTopicTags?.() ?? [];
  const memory = await person.listTakenOffMemory();
  const readings = new Map<string, AtlasPersonReading>();
  for (let start = 0; start < rows.length; start += READ_CHUNK) {
    for (const reading of await person.readReadings(rows.slice(start,start+READ_CHUNK).map(row=>row.itemNumber)))
      readings.set(reading.publicationNumber,reading);
  }
  for (const row of rows) {
    const declaration = exactTags(row.topicTags);
    // An explicit clear wins, including a reviewer's empty override. A later nonempty declaration cannot
    // alter the exact list previously read; malformed declarations never supply public wording.
    if (declaration === undefined || declaration.length === 0) continue;
    const reading = readings.get(row.itemNumber);
    const corrected = row.correctedAt != null;
    const tags = corrected ? declaration : reading?.tagReading?.label === "none" ? exactTags(reading.tagReading.tags) : undefined;
    if (!tags?.length || (!corrected && reading?.digest == null)) continue;
    const folded = tags.flatMap(namesOf).map(name=>name.folded);
    if (memory.some(removal => removal.foldedNames.some(name =>
      folded.some(candidate=>foldedPersonNameMatches(candidate, name))) &&
      (!corrected || removal.changedAt === undefined || Date.parse(row.correctedAt!) <= Date.parse(removal.changedAt)))) continue;
    map.set(row.itemNumber,corrected ? {tags} : {tags,digest:reading!.digest!});
  }
  return map;
}
function visibleTagsFor(finding: ShownFinding, projected: ReadonlyMap<string,ProjectedTags> | undefined): TopicTag[] | undefined {
  const row = projected?.get(finding.publicationNumber);
  return row !== undefined && eligibleTagFinding(finding) &&
    (row.digest === undefined || finding.personClaims?.readingDigest === row.digest) ? row.tags : undefined;
}
const namesOf = (tag:TopicTag) => [tag.name,...tag.other_names].map(name=>({name,folded:atlasSearchFold(name)}));
function sharesTag(tag:TopicTag, tags:readonly TopicTag[]): boolean {
  const names = new Set(namesOf(tag).map(n=>n.folded));
  return tags.some(other=>namesOf(other).some(n=>names.has(n.folded)));
}
/** One snapshot; only tag-bearing publications need a current person/visibility read. */
async function taggedFindings(reads:AtlasPageReads, anchor: {from:string;name?:string;onlyLinks?:boolean}) {
  const projected = await projectedTopicTags(reads);
  const tags = new Map<string,TopicTag[]>();
  const origin = projected.get(anchor.from)?.tags.filter(t=>
    anchor.name === undefined || atlasSearchFold(t.name)===atlasSearchFold(anchor.name));
  if (!origin?.length) return {tags,findings:[]};
  const numbers = [...projected.keys()].filter(number=>number===anchor.from ||
    origin.some(tag=>sharesTag(tag,projected.get(number)?.tags ?? [])));
  const i=numbers.indexOf(anchor.from);
  if(i>0) numbers.unshift(...numbers.splice(i,1));
  const findings:ShownFinding[] = [];
  for (let start=0;start<numbers.length;start+=READ_CHUNK) {
    const chunk = numbers.slice(start,start+READ_CHUNK);
    for (const finding of await shownFindings(reads,await reads.listPublications({publicationNumbers:chunk,limit:chunk.length}))) {
      const eligible = visibleTagsFor(finding,projected);
      if (eligible?.length) { tags.set(finding.publicationNumber,eligible); findings.push(finding); }
    }
    if (!tags.has(anchor.from)) return {tags:new Map<string,TopicTag[]>(),findings:[]};
    if (anchor.onlyLinks && origin.every(tag=>findings.some(other=>other.publicationNumber!==anchor.from &&
        sharesTag(tag,tags.get(other.publicationNumber) ?? [])))) break;
  }
  return { tags, findings };
}

/** Every shown publication, including leads and earlier findings; filters never use private or stale card wording. */
export async function loadAtlasFindings(source: AtlasPageSource, options: {
  before?: string; filter?: AtlasFindingFilter; topicKey?: string; tag?: {from:string;name:string};
  /** The research lookup reads the findings kept for research too (owner answers 229a and 231a); the pages never do. */
  includeKept?: boolean;
} = {}): Promise<AtlasFindingsModel> {
  return source.read(async (reads) => {
    if (options.tag !== undefined) {
      const {from,name} = options.tag, {tags,findings} = await taggedFindings(reads,{from,name});
      const origin = findings.find(f=>f.publicationNumber===from);
      const tag = origin && tags.get(from)?.find(t=>atlasSearchFold(t.name)===atlasSearchFold(name));
      const matched = tag === undefined ? [] : findings.filter(f=>f.publicationNumber!==from &&
        sharesTag(tag,tags.get(f.publicationNumber) ?? []))
        .sort((a,b)=>numberOf(b.publicationNumber)-numberOf(a.publicationNumber))
        .filter(f=>options.before===undefined || numberOf(f.publicationNumber)<numberOf(options.before));
      const visible = matched.slice(0,ATLAS_FINDINGS_PER_PAGE);
      return {findings:visible,filter:"all",before: matched.length>visible.length?visible.at(-1)!.publicationNumber:null,
        ...(tag === undefined ? {tag:{from,name:""}} : {tag:{from,name:tag.name}})};
    }
    const filter = options.filter ?? "all";
    const findings: ShownFinding[] = [];
    for await (const finding of allShown(reads, options.before, options.includeKept === true)) {
      if (options.topicKey !== undefined && finding.topic?.key !== options.topicKey) continue;
      if ((filter === "checked" && finding.status.kind === "unreviewed") ||
        (filter === "unreviewed" && finding.status.kind !== "unreviewed") ||
        (filter === "contested" && !isContested(finding))) continue;
      findings.push(finding);
      if (findings.length > ATLAS_FINDINGS_PER_PAGE) break;
    }
    const more = findings.length > ATLAS_FINDINGS_PER_PAGE;
    const visible = findings.slice(0, ATLAS_FINDINGS_PER_PAGE);
    return { findings: visible, filter, before: more ? visible.at(-1)!.publicationNumber : null };
  });
}

/** The findings that challenge the usual view (the owner, 6 Nov 2026), newest first, a page at a time. */
export interface AtlasChallengesModel {
  findings: ShownFinding[];
  before: string | null;
}

/**
 * The shown findings that carry a challenge mark (the owner, 6 Nov 2026: "we should also have a section for results
 * that challenge mainstream consensus even if it's available with a standard ai answer"): never one kept for research,
 * which no list shows, nor one whose mark a page would refuse.
 */
export async function loadAtlasChallenges(source: AtlasPageSource, options: { before?: string } = {}):
  Promise<AtlasChallengesModel> {
  return await source.read(async (reads) => {
    const findings: ShownFinding[] = [];
    let cursor = options.before;
    for (;;) {
      const publications = await reads.listPublications({ limit: READ_CHUNK, challengedOnly: true,
        ...(cursor === undefined ? {} : { before: cursor }) });
      for (const finding of await shownFindings(reads, publications)) {
        if (finding.challenge === null) continue;
        findings.push(finding);
        if (findings.length > ATLAS_FINDINGS_PER_PAGE) break;
      }
      if (findings.length > ATLAS_FINDINGS_PER_PAGE || publications.length < READ_CHUNK) break;
      const next = publications.at(-1)!.publicationNumber;
      if (next === cursor) throw new Error("ATLAS_PAGE_CURSOR_STALLED");
      cursor = next;
    }
    const more = findings.length > ATLAS_FINDINGS_PER_PAGE;
    const visible = findings.slice(0, ATLAS_FINDINGS_PER_PAGE);
    return { findings: visible, before: more ? visible.at(-1)!.publicationNumber : null };
  });
}

// Search (plan docs/superpowers/plans/2026-11-02-atlas-full-text-search-and-findings-map.md) ----------------------------

/**
 * What search reads of a finding: the text its page shows, part by part. Never a label the pages add (kind, direction,
 * certainty), a vote or a comment, or a card's or version's text the pages leave out.
 */
export function searchTextsOf(finding: ShownFinding, includeReaderText = false): AtlasSearchText[] {
  const text = includeReaderText ? visibleReaderText(finding) : undefined;
  const parts: Array<[AtlasSearchField, ReadonlyArray<string | null | undefined>]> = [
    ["wording", [finding.claim, text?.title, text?.howMuchLine, text?.howMuch, text?.sureOf, text?.howSureWhy, text?.means]],
    ["question", [finding.question, text?.question]],
    ["usual_answer", [finding.usualAnswer]],
    ["applies_to", [finding.appliesTo, text?.who]],
    ["subject", [finding.subject]],
    ["topic", [finding.topic?.label]],
    ["why_not_usual", [finding.whyNotUsual]],
    ["what_would_change_it", [finding.whatWouldChangeIt, text?.wouldChange]],
    ["numbers", finding.numbers.flatMap((entry) => [entry.outcome, entry.followUp, entry.option, entry.comparator])],
    // Owner answer 252a: the research behind it and what people report, as the page shows them.
    ["research", [...finding.research.flatMap(({ lines }) => lines.flatMap(({ sentence, conclusion, against }) =>
      [sentence, conclusion, against])), text?.studied, ...(text === undefined ? [] : readerMoreStrings(text)), text?.studies?.scale,
      ...(text?.studies?.rows.flatMap(row => [row.name, row.where, ...row.results.map(result => result.group)]) ?? [])]],
    ["people", finding.forumSignal === null ? []
      : [...finding.forumSignal.communities, finding.forumSignal.mechanism, finding.forumSignal.studiesMeasured]],
    ["searches", finding.searches.map(({ query }) => query)],
    ["sources", finding.sources.flatMap(({ identifiers, title }) => [
      ...(title === null ? [] : [title]),
      ...identifiers.filter(canonicalIdentifier).map(({ scheme, value }) => `${SOURCE_SCHEME_WORDS[scheme]} ${value}`),
    ])],
    ["number", [finding.publicationNumber, finding.status.kind === "unreviewed" ? null : finding.status.atlasNumber]],
  ];
  return parts.flatMap(([field, values]) => {
    const text = values.filter((value): value is string => typeof value === "string" && value !== "").join("\n");
    return text === "" ? [] : [{ field, text }];
  });
}

/** The deepest results page a search answers: the first 2,000 matches are listed, and a narrower search finds the rest. */
export const ATLAS_SEARCH_MAX_PAGE = 100;
export interface AtlasSearchResult { finding: ShownFinding; foundIn: AtlasSearchField[]; relatedForm?: boolean; alsoCalled?: string[] }
export interface AtlasSearchModel {
  results: AtlasSearchResult[];
  /** How many findings match in all. */
  total: number;
  /** This page, from 1, and how many pages the listed matches fill: at least 1, at most ATLAS_SEARCH_MAX_PAGE. */
  page: number;
  pages: number;
}

/**
 * What a search matches against: every shown publication, newest first, with the text its page shows folded once, and
 * roughly how much memory that takes (two bytes a character, for the folded text and the finding's own).
 */
export interface AtlasSearchIndex {
  entries: Array<{ finding: ShownFinding; texts: AtlasSearchText[]; tagNames?: Array<{name:string;folded:string}> }>;
  bytes: number;
}

export async function loadAtlasSearchIndex(source: AtlasPageSource, includeKept = false, includeTags = false, includeReaderText = false): Promise<AtlasSearchIndex> {
  try { return await source.read(async (reads) => {
    const entries: AtlasSearchIndex["entries"] = [];
    let bytes = 0;
    const tags = includeTags ? await projectedTopicTags(reads) : undefined;
    for await (const finding of allShown(reads, undefined, includeKept)) {
      const texts = foldAtlasSearchTexts(searchTextsOf(finding, includeReaderText));
      bytes += 1_024 + texts.reduce((sum, { text }) => sum + 4 * text.length, 0);
      const tagNames = visibleTagsFor(finding,tags)?.flatMap(namesOf);
      entries.push({ finding, texts, ...(tagNames?.length ? {tagNames} : {}) });
      bytes += tagNames?.reduce((sum,n)=>sum+2*(n.name.length+n.folded.length),0) ?? 0;
    }
    return { entries, bytes };
  }); } catch (error) {
    // An optional projection failure can abort its SQL snapshot. Retry ordinary search in a new snapshot.
    if (!includeTags) throw error;
    return await loadAtlasSearchIndex(source,includeKept,false,includeReaderText);
  }
}

function searchPageOf(page: number | undefined): number {
  const value = page ?? 1;
  if (!Number.isSafeInteger(value) || value < 1 || value > ATLAS_SEARCH_MAX_PAGE) throw new Error("ATLAS_SEARCH_PAGE_INVALID");
  return value;
}

/**
 * The publications whose text holds the query's words (search.ts): by rank, those holding the query as typed first
 * within a rank, and the newest first among equals, a page of ATLAS_FINDINGS_PER_PAGE at a time. Each group keeps only
 * the matches the page can reach.
 */
export function searchAtlasIndex(index: AtlasSearchIndex, options: {
  search: AtlasSearchQuery; topicKey?: string; page?: number;
}): AtlasSearchModel {
  const page = searchPageOf(options.page);
  const search = prepareAtlasSearch(options.search);
  const family = options.topicKey === undefined ? atlasSearchFamily(options.search.text) : undefined;
  const reach = page * ATLAS_FINDINGS_PER_PAGE;
  const groups: AtlasSearchResult[][] = Array.from({ length: 8 }, () => []);
  const related: AtlasSearchResult[] = [];
  const aliases: AtlasSearchResult[] = [];
  let total = 0;
  for (const { finding, texts, tagNames } of index.entries) {
    if (options.topicKey !== undefined && finding.topic?.key !== options.topicKey) continue;
    const match = matchFoldedAtlasSearch(search, texts);
    if (match !== undefined) {
      total += 1;
      groups[match.rank * 2 + (match.asTyped ? 0 : 1)]!.push({ finding, foundIn: match.foundIn });
    } else if (family !== undefined) {
      // The umbrella term "inositol" also finds chemically related IP6 / phytate records. Specific searches such as
      // "IP6" are not broadened to other forms, and related matches follow all literal matches.
      const alias = family.aliases.map((term) => atlasSearchQuery(term).query)
        .filter((query): query is AtlasSearchQuery => query !== null)
        .map((query) => matchFoldedAtlasSearch(prepareAtlasSearch(query), texts))
        .find((candidate) => candidate !== undefined);
      if (alias !== undefined) {
        total += 1;
        related.push({ finding, foundIn: alias.foundIn, relatedForm: true });
        continue;
      }
    }
    if (match === undefined && tagNames?.length) {
      const alsoCalled = matchAtlasOtherNames(search,texts,tagNames);
      if (alsoCalled) {total++;aliases.push({finding,foundIn:[],alsoCalled});}
    }
  }
  for (const group of groups) group.sort((left, right) => byStrength(left.finding, right.finding));
  related.sort((left, right) => byStrength(left.finding, right.finding));
  aliases.sort((left,right)=>byStrength(left.finding,right.finding));
  return {
    results: [...groups.flat(), ...related, ...aliases].slice(reach - ATLAS_FINDINGS_PER_PAGE, reach),
    total,
    page,
    pages: Math.min(ATLAS_SEARCH_MAX_PAGE, Math.max(1, Math.ceil(total / ATLAS_FINDINGS_PER_PAGE))),
  };
}

/** A search read afresh, in one snapshot. The research lookup reads the findings kept for research too; the pages never do. */
export async function loadAtlasSearch(source: AtlasPageSource, options: {
  search: AtlasSearchQuery; topicKey?: string; page?: number; includeKept?: boolean;
}): Promise<AtlasSearchModel> {
  searchPageOf(options.page);
  return searchAtlasIndex(await loadAtlasSearchIndex(source, options.includeKept === true), options);
}

export async function loadAtlasTopics(source: AtlasPageSource): Promise<AtlasTopicsModel> {
  return await source.read(async (reads) => {
    const topics = new Map<string, AtlasTopicsModel["topics"][number]>();
    const familyCounts = new Map<string, number>(ATLAS_TOPIC_FAMILIES.map((family) => [family.key, 0]));
    let withoutTopic = 0;
    for await (const finding of allShown(reads)) {
      // Ordinary topic lists retain their prior visibility policy; a curated family can also show research-only
      // findings with their explicit "kept" / unreviewed labels and direct links.
      if (!finding.kept) {
        if (finding.topic === null) withoutTopic += 1;
        else {
          const topic = topics.get(finding.topic.key);
          if (topic === undefined) topics.set(finding.topic.key, { ...finding.topic, count: 1 });
          else {
            topic.count += 1;
            if (finding.status.kind !== "unreviewed") topic.label = finding.topic.label;
          }
        }
      }
      const texts = foldAtlasSearchTexts(searchTextsOf(finding));
      for (const family of ATLAS_TOPIC_FAMILIES) {
        if (inTopicFamily(texts, family)) familyCounts.set(family.key, (familyCounts.get(family.key) ?? 0) + 1);
      }
    }
    for (const family of ATLAS_TOPIC_FAMILIES) {
      const count = familyCounts.get(family.key) ?? 0;
      if (count > 0) topics.set(family.key, { key: family.key, label: family.label, count });
    }
    return { topics: [...topics.values()].sort((a, b) => a.label.localeCompare(b.label, "en") || a.key.localeCompare(b.key)),
      withoutTopic };
  });
}

// The findings map (plan docs/superpowers/plans/2026-11-02-atlas-full-text-search-and-findings-map.md) ---------------

/** The most circles one topic shows on the map; its page lists the rest. */
export const ATLAS_MAP_TOPIC_FINDINGS = 60;
/** A finding published or checked within this many days gets the map's point for being new. */
export const ATLAS_MAP_NEW_DAYS = 30;

/**
 * A finding's points on the map, the rule the page states: 2 if supervisors checked it (checked or contested); 2 for
 * AskRigor's high certainty, 1 for moderate; 1 for counted results; 1 for two or more linked sources; 1 for being new.
 * None depends on what the finding says.
 */
export interface AtlasMapPoints {
  checked: 0 | 2;
  certainty: 0 | 1 | 2;
  numbers: 0 | 1;
  sources: 0 | 1;
  recent: 0 | 1;
  total: number;
}

export interface AtlasMapFinding { finding: ShownFinding; points: AtlasMapPoints }

export interface AtlasMapTopic {
  /** null for the findings with no topic (older cards). */
  topic: { key: string; label: string } | null;
  /** How many of its findings belong on the map; at most ATLAS_MAP_TOPIC_FINDINGS of them are drawn. */
  count: number;
  findings: AtlasMapFinding[];
}

export interface AtlasMapModel {
  topics: AtlasMapTopic[];
  /** The first day that counts as new, YYYY-MM-DD. */
  newSince: string;
}

/** The sources a finding's page links to: those with an identifier in canonical form. */
export const linkedSources = (finding: ShownFinding) =>
  finding.sources.filter(({ identifiers }) => identifiers.some(canonicalIdentifier)).length;

/** The newest of the day a finding was published and the day supervisors checked it, YYYY-MM-DD. */
const latestDay = (finding: ShownFinding) => {
  const published = finding.publishedAt.slice(0, 10);
  const checked = finding.status.kind === "unreviewed" ? "" : finding.status.checkedOn;
  return checked > published ? checked : published;
};

export function atlasMapPoints(finding: ShownFinding, newSince: string): AtlasMapPoints {
  const checked = finding.status.kind === "checked" || finding.status.kind === "contested" ? 2 : 0;
  const certainty = finding.certainty === "high" ? 2 : finding.certainty === "moderate" ? 1 : 0;
  const numbers = finding.numbers.length > 0 ? 1 : 0;
  const sources = linkedSources(finding) >= 2 ? 1 : 0;
  const recent = latestDay(finding) >= newSince ? 1 : 0;
  return { checked, certainty, numbers, sources, recent, total: checked + certainty + numbers + sources + recent };
}

/**
 * The findings map: every shown finding but leads and superseded ones (as the home lanes), once per F number, by topic.
 * Within a topic, more points first, then the newest published; topics with more findings first, then by label, and
 * the findings with no topic last.
 */
export async function loadAtlasMap(source: AtlasPageSource, now: Date): Promise<AtlasMapModel> {
  return await source.read(async (reads) => {
    const newSince = new Date(now.getTime() - ATLAS_MAP_NEW_DAYS * 86_400_000).toISOString().slice(0, 10);
    const shown: ShownFinding[] = [];
    for await (const finding of allShown(reads)) shown.push(finding);
    const groups = new Map<string, { topic: AtlasMapTopic["topic"]; findings: AtlasMapFinding[] }>();
    for (const finding of oncePerFinding(shown).filter(inLanes)) {
      const key = finding.topic?.key ?? "";
      let group = groups.get(key);
      if (group === undefined) {
        group = { topic: finding.topic === null ? null : { ...finding.topic }, findings: [] };
        groups.set(key, group);
      } else if (group.topic !== null && finding.topic !== null && finding.status.kind !== "unreviewed") {
        // As on the topic page, prefer the canonical topic label over a card's earlier spelling.
        group.topic.label = finding.topic.label;
      }
      group.findings.push({ finding, points: atlasMapPoints(finding, newSince) });
    }
    const topics = [...groups.values()].map(({ topic, findings }) => ({
      topic,
      count: findings.length,
      // Stable: findings arrive newest published first.
      // The stronger claims first (strength.ts), then more points, then the newest.
      findings: findings.sort((left, right) => byStrength(left.finding, right.finding) ||
        right.points.total - left.points.total).slice(0, ATLAS_MAP_TOPIC_FINDINGS),
    }));
    topics.sort((left, right) => Number(left.topic === null) - Number(right.topic === null) ||
      right.count - left.count ||
      (left.topic?.label ?? "").localeCompare(right.topic?.label ?? "", "en") ||
      (left.topic?.key ?? "").localeCompare(right.topic?.key ?? ""));
    return { topics, newSince };
  });
}

/** Which section of a topic page a finding goes under: by its label, then its kind. */
export function topicSectionOf(finding: ShownFinding): TopicSectionId {
  if (finding.status.kind === "lead") return "leads";
  if (finding.status.kind === "superseded") return "earlier";
  switch (finding.kind) {
    case "effect":
    case "overlooked_option":
      return "options";
    case "harm":
      return "harms";
    case "tested_vs_sold":
      return "products";
    case "correction":
      return "corrections";
    case "nothing_found":
      return "nothing_found";
    default:
      return "other";
  }
}

/**
 * A finding page; undefined when the publication does not show. With participation, its votes and comments are read in
 * the same snapshot, with the signed-in viewer's own when a participant key is given.
 */
type AtlasFindingLoadOptions = { readTraditions?: (reads: AtlasPageReads) => Promise<import("./traditions-data.js").TraditionCatalog>; inspectClaimSources?: boolean; participation?: { participantKey: string | null; before?: number }; now?: Date; includePlacement?: boolean; includeTags?: boolean };

export async function loadAtlasFinding(
  source: AtlasPageSource,
  publicationNumber: string,
  options: AtlasFindingLoadOptions = {},
): Promise<AtlasFindingModel | undefined> {
  return (await loadAtlasFindingPage(source, publicationNumber, options)).model;
}

/** Direct page reads may ask whether the missing first canonical version is actually waiting, in the same snapshot. */
export async function loadAtlasFindingPage(
  source: AtlasPageSource,
  publicationNumber: string,
  options: AtlasFindingLoadOptions & { checkPending?: boolean } = {},
): Promise<{ model?: AtlasFindingModel; pending?: true; traditions?: import("./traditions-data.js").TraditionCatalog }> {
  try { return await source.read(async (reads) => {
    // A finding kept for research keeps its own page (owner answers 229a and 231a).
    const [publication] = await reads.listPublications({ publicationNumbers: [publicationNumber], limit: 1, includeKept: true });
    if (publication === undefined) return {};
    const findings = publication.atlasNumber === null ? new Map<string, AtlasPageFinding>()
      : await readFindings(reads, [publication.atlasNumber]);
    const finding = publication.atlasNumber === null ? undefined : findings.get(publication.atlasNumber);
    const partners = finding === undefined ? []
      : [...finding.contradicts.map(({ atlasNumber }) => atlasNumber), ...finding.replacedBy];
    const related = await relatedFindings(reads, partners);
    const unmarked = shownFindingOf(publication, findings, related);
    if (unmarked === undefined) {
      return options.checkPending === true && finding === undefined && publication.state !== "unreviewed" &&
        await reads.awaitingFirstAcceptance?.(publicationNumber) === true ? { pending: true } : {};
    }
    const [shown] = await markedFindings(reads, [unmarked], {
      ...(options.inspectClaimSources === true ? { inspectClaimSources:true } : {}),
      ...(options.now === undefined ? {} : { now: options.now }),
      ...displayTopicsOf([publication], findings),
    });
    if (shown === undefined) return {};
    const siblingNumbers = (await reads.listCardSiblings([publicationNumber])).map(({ siblingNumber }) => siblingNumber);
    const siblings = siblingNumbers.length === 0 ? []
      : (await shownFindings(reads, await reads.listPublications({ publicationNumbers: siblingNumbers,
        limit: Math.min(siblingNumbers.length, READ_CHUNK) })))
        .sort((left, right) => numberOf(left.publicationNumber) - numberOf(right.publicationNumber));
    const participation = options.participation === undefined ? null
      : await reads.readParticipation(publicationNumber, options.participation.participantKey, options.participation.before);
    const items = findingPlacementNumbers(shown);
    const placement = options.includePlacement === true && !shown.kept
      ? atlasReaderPlacement(items, new Map((await reads.listPlacements({ alsoIn: true, items }))
        .map((row) => [row.itemNumber, row]))) : undefined;
    let topicTagLinks: string[] | undefined;
    if (options.includeTags && eligibleTagFinding(shown)) {
      const {tags,findings} = await taggedFindings(reads,{from:publicationNumber,onlyLinks:true});
      if (findings.some(f=>f.publicationNumber===publicationNumber)) {
        topicTagLinks = tags.get(publicationNumber)?.filter(tag=>findings.some(other=>
          other.publicationNumber!==publicationNumber && sharesTag(tag,tags.get(other.publicationNumber) ?? []))).map(t=>t.name);
      }
    }
    // The target finding's label binding is checked in this exact public read snapshot.
    // A failure in the optional tradition projection must not make an ordinary finding unavailable.
    const traditions = await options.readTraditions?.(reads).catch(()=>undefined);
    const traditionLabels = traditions?.sections.flatMap(({entries})=>entries.filter(entry=>
      entry.finding.publicationNumber===publicationNumber).map(entry=>({section:entry.label.section,tradition:entry.label.tradition})));
    return { ...(traditions===undefined?{}:{traditions}), model: { finding: shown, siblings, participation,
      ...(traditionLabels?.length ? {traditionLabels} : {}), ...(topicTagLinks?.length ? {topicTagLinks} : {}), ...(placement === undefined ? {} : { placement }) } };
  }); } catch (error) {
    if (!options.includeTags) throw error;
    return await loadAtlasFindingPage(source,publicationNumber,{...options,includeTags:false});
  }
}

/**
 * A signed-in reader's own page: their votes on every publication (the newest publication first) and their comments in
 * every state (newest first), each list a page at a time, with whether more remain.
 */
export interface AtlasOwnCommentsModel {
  comments: AtlasPageOwnComment[];
  more: boolean;
  votes: AtlasPageOwnVote[];
  moreVotes: boolean;
}

export async function loadAtlasOwnComments(source: AtlasPageSource, participantKey: string, before?: number,
  votesBefore?: number): Promise<AtlasOwnCommentsModel> {
  return await source.read(async (reads) => {
    const rows = await reads.listOwnComments(participantKey, before, ATLAS_OWN_COMMENTS_PER_PAGE + 1);
    const votes = await reads.listOwnVotes(participantKey, votesBefore, ATLAS_OWN_VOTES_PER_PAGE + 1);
    return {
      comments: rows.slice(0, ATLAS_OWN_COMMENTS_PER_PAGE),
      more: rows.length > ATLAS_OWN_COMMENTS_PER_PAGE,
      votes: votes.slice(0, ATLAS_OWN_VOTES_PER_PAGE),
      moreVotes: votes.length > ATLAS_OWN_VOTES_PER_PAGE,
    };
  });
}

/**
 * The "what changed" page: each shown finding's publication, and the change records of the accepted findings the
 * pages show (checked, edited, corrected with its public note, checked again, relabeled), newest first. A finding the
 * owner withdrew after acceptance is listed as withdrawn, with its public note and F number, and nothing else of it.
 */
export async function loadAtlasChanges(source: AtlasPageSource): Promise<AtlasChangesModel> {
  return await source.read(async (reads) => {
    const published = await reads.listPublications({ order: "published", limit: ATLAS_CHANGE_ENTRIES });
    const changes = await reads.listChanges(CHANGES_READ);
    const changedNumbers = unique(changes.map(({ atlasNumber }) => atlasNumber));
    const changedPublications: AtlasPagePublication[] = [];
    for (let start = 0; start < changedNumbers.length; start += READ_CHUNK) {
      changedPublications.push(...await reads.listPublications({
        atlasNumbers: changedNumbers.slice(start, start + READ_CHUNK), states: ["accepted", "edited"], limit: READ_CHUNK,
      }));
    }
    const publications = [...new Map([...published, ...changedPublications]
      .map((publication) => [publication.publicationNumber, publication])).values()];
    const shown = new Map((await shownFindings(reads, publications))
      .map((finding) => [finding.publicationNumber, finding]));
    // Atlas Release B, while the mark is on: a note shows only as its finding's reading shows it (Codex's second review).
    const personOn = reads.personClaims !== undefined;
    const noteOf = (finding: ShownFinding | null, change: { kind: string; decidedAt: string; publicNote: string | null }) =>
      !personOn ? change.publicNote : finding === null || change.publicNote === null ? null
        : finding.ownerTexts?.find(({ path }) => path === changeNotePath(change))?.text ?? null;
    const byAtlasNumber = new Map<string, ShownFinding>();
    for (const publication of [...changedPublications].sort(byPublicationNumber)) {
      const finding = shown.get(publication.publicationNumber);
      if (finding !== undefined && !byAtlasNumber.has(publication.atlasNumber!)) {
        byAtlasNumber.set(publication.atlasNumber!, finding);
      }
    }
    const onPages = new Set(changedPublications.map(({ atlasNumber }) => atlasNumber!));
    const entries: AtlasChangeEntry[] = [];
    for (const publication of published) {
      const finding = shown.get(publication.publicationNumber);
      if (finding === undefined) continue;
      entries.push({
        at: publication.publishedAt,
        kind: "published",
        atlasNumber: finding.status.kind === "unreviewed" ? null : finding.status.atlasNumber,
        finding,
        labelBefore: null,
        labelAfter: null,
        note: null,
      });
    }
    for (const change of changes) {
      // A change whose public note a page would refuse is left out, so it can't stop the page (the review of #422).
      if (change.publicNote !== null && !passesPageGuard(change.publicNote)) continue;
      if (change.kind === "withdrawn") {
        // Withdrawn after acceptance: listed only if a publication had put it on the pages.
        if (onPages.has(change.atlasNumber)) {
          entries.push({
            at: change.decidedAt, kind: "withdrawn", atlasNumber: change.atlasNumber, finding: null,
            labelBefore: change.labelBefore, labelAfter: change.labelAfter, note: noteOf(null, change),
          });
        }
        continue;
      }
      const finding = byAtlasNumber.get(change.atlasNumber);
      if (finding === undefined) continue;
      entries.push({
        at: change.decidedAt, kind: change.kind, atlasNumber: change.atlasNumber, finding,
        labelBefore: change.labelBefore, labelAfter: change.labelAfter, note: noteOf(finding, change),
      });
    }
    // Atlas Release B: each claim about a named person taken off, disputed or put back, in fixed words (design 4.6).
    if (reads.personClaims !== undefined) {
      const personChanges = (await reads.personClaims.listPersonChanges(ATLAS_CHANGE_ENTRIES))
        .filter(({ subjectKind }) => subjectKind === "publication");
      const missing = unique(personChanges.map(({ publicationNumber }) => publicationNumber)).filter((number) => !shown.has(number));
      for (let start = 0; start < missing.length; start += READ_CHUNK) {
        const more = await reads.listPublications({ publicationNumbers: missing.slice(start, start + READ_CHUNK),
          limit: READ_CHUNK });
        for (const finding of await shownFindings(reads, more)) shown.set(finding.publicationNumber, finding);
      }
      for (const change of personChanges) {
        const finding = shown.get(change.publicationNumber);
        if (finding === undefined) continue;
        entries.push({ at: change.changedAt, kind: `person_${change.state}`, finding, labelBefore: null, labelAfter: null,
          atlasNumber: finding.status.kind === "unreviewed" ? null : finding.status.atlasNumber, note: null });
      }
    }
    entries.sort((left, right) => Date.parse(right.at) - Date.parse(left.at));
    return { entries: entries.slice(0, ATLAS_CHANGE_ENTRIES) };
  });
}
