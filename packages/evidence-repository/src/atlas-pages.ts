import type { Pool, PoolClient } from "pg";
import { z } from "zod";
import { ATLAS_TRADITIONS_READ_SQL, atlasTraditionStateSchema, type AtlasTraditionState, type AtlasTraditionStore } from "./atlas-traditions.js";

import {
  ATLAS_ERASED_TEXT,
  ATLAS_LABELS,
  assertSafeAtlasSchema,
  atlasCurrentLabels,
  atlasPool,
  type AtlasLabel,
  type AtlasLinkRelation,
  type AtlasState,
  type AtlasVersionContent,
  type InMemoryAtlasCanonicalStore,
  type InMemoryAtlasReviewStore,
  type PostgresAtlasStoreOptions,
} from "./atlas-findings.js";
import { postgresPersonClaimReads, type AtlasPersonClaimReads, type InMemoryAtlasPersonClaims } from "./atlas-person-claims.js";
import { readAtlasStateWith } from "./atlas-postgres.js";
import {
  ATLAS_COMMENTS_PER_PAGE,
  ATLAS_OWN_COMMENTS_PER_PAGE,
  ATLAS_OWN_VOTES_PER_PAGE,
  atlasCommentId,
  type AtlasPageOwnComment,
  type AtlasPageOwnVote,
  type AtlasPageParticipation,
  type InMemoryAtlasParticipation,
} from "./atlas-participation.js";
import type { AtlasPlaceKey, InMemoryAtlasPlacements } from "./atlas-placements.js";
import {
  ATLAS_GLANCE_PAGE_SQL,
  atlasGlanceRowOf,
  type AtlasGlanceRow,
  type AtlasGlanceRowRecord,
  type InMemoryAtlasGlanceRows,
} from "./atlas-glance.js";
import {
  atlasReportTextOf,
  type AtlasOwnReport,
  type AtlasPageReport,
  type AtlasReportHoldReason,
  type AtlasReportRefuseReason,
  type AtlasReportState,
  type InMemoryAtlasReports,
} from "./atlas-reports.js";
import {
  ATLAS_CHALLENGE_VERDICTS,
  ATLAS_PUBLICATION_ROUTES,
  atlasPublicationOrder,
  storedAtlasPublishedFindingSchema,
  atlasPublicationTopicSchema,
  atlasTopicReviewSha256,
  validChallengeMark,
  type AtlasChallengeMark,
  type AtlasChallengeVerdict,
  type AtlasPublicationRoute,
  type AtlasPublicationTopic,
  type AtlasPublishedFinding,
  type InMemoryAtlasPublicationStore,
} from "./atlas-publications.js";

// Decision 171, section 4C (plan docs/superpowers/plans/2026-10-25-171-atlas-publishing-votes-comments.md; design
// docs/superpowers/plans/2026-10-25-171-pages-sign-in-design.md, section C): what the public Atlas pages read. A page
// shows a publication that is unreviewed (its published fields, with the label "Not checked by supervisors yet"),
// accepted or edited (its F number's latest version, as the owner accepted it); held, rejected and withdrawn ones are
// never read. The pages read through the public runtime's SELECT-only reader role, in one read-only snapshot, and
// select only a publication's public number, state, F number, published fields and dates: never its card number or
// digest, its finding's place on the card, the owner's private reason, or why it was held or withdrawn. A finding page
// lists its card's other findings (plan docs/superpowers/plans/2026-11-02-atlas-finding-pages-in-context.md) by a read
// that matches the card's digest inside the query and returns only the other publications' numbers.

/** The publication states a page shows. */
export const ATLAS_PAGE_STATES = ["unreviewed", "accepted", "edited"] as const;
export type AtlasPageState = typeof ATLAS_PAGE_STATES[number];
/** The most publications one read returns, and the most F numbers one read of findings takes. */
export const ATLAS_PAGE_PUBLICATIONS_PER_READ = 500;
export const ATLAS_PAGE_FINDINGS_PER_READ = 500;
/** The change kinds the pages list (an erasure's wording_removed is not one of them). */
export const ATLAS_PAGE_CHANGE_KINDS = ["accepted", "edited", "corrected", "withdrawn", "rechecked", "relabeled"] as const;
export type AtlasPageChangeKind = typeof ATLAS_PAGE_CHANGE_KINDS[number];
/** The identifier schemes a page links a source by. */
export const ATLAS_PAGE_SOURCE_SCHEMES = ["doi", "pmid", "pmcid", "nct"] as const;
export type AtlasPageSourceScheme = typeof ATLAS_PAGE_SOURCE_SCHEMES[number];

const PUBLICATION_NUMBER = /^P-[1-9][0-9]{3,}$/u;
const ATLAS_NUMBER = /^F-[1-9][0-9]{3,}$/u;
const TOPIC_KEY = /^[a-z0-9][a-z0-9._-]{0,199}$/u;

/** A publication as the pages read it: nothing that names its card, and nothing the owner keeps private. */
export interface AtlasPagePublication {
  /** P-1001 onward, never an ARF number. */
  publicationNumber: string;
  state: AtlasPageState;
  /** The F number of an accepted or edited publication. */
  atlasNumber: string | null;
  /** Its published fields; null once erased (an unreviewed publication is read only with them). */
  published: AtlasPublishedFinding | null;
  displayTopic?: AtlasPublicationTopic;
  callerReviewedTopic?: AtlasPublicationTopic;
  publishedAt: string;
  stateChangedAt: string;
  /** Kept for AskRigor's research only (owner answers 229a and 231a): its page shows; no list does. */
  kept: boolean;
  /**
   * The owner, 6 Nov 2026: the usual view it challenges, with its source and the quick-answer test's verdict; null when
   * it carries no challenge mark. Never who marked it.
   */
  challenge: AtlasPageChallenge | null;
  /**
   * How it reached the pages (migration 0041; Codex's review of 17 Nov 2026, finding 4, and its re-review): the owner's
   * action, the quick-answer test, or automatic showing; null when not recorded (an older publication, one an earlier
   * image published, or a route this build doesn't know). Its page says the quick-answer test happened only for
   * quick_answer_test, or from a challenge mark's stored verdict.
   */
  shownBy: AtlasPublicationRoute | null;
  /**
   * Codex's third review of 17 Nov 2026, finding 2: the quick-answer test's verdict, as its own showing recorded it,
   * read only with the route quick_answer_test; null otherwise. A page says the test found a quick AI answer misses
   * the finding only for pass.
   */
  shownTestVerdict: AtlasChallengeVerdict | null;
}

/** A publication's challenge mark, as the pages read it (migration 0030). */
export type AtlasPageChallenge = AtlasChallengeMark;

export interface AtlasPagePublicationQuery {
  /** Keyset cursor: older than this publication in the requested order, including equal-time ties. */
  before?: string;
  publicationNumbers?: readonly string[];
  atlasNumbers?: readonly string[];
  /** The display topic when set, otherwise the original published or canonical topic. */
  topicKey?: string;
  /** Candidate rows whose original topic can remain visible while the display topic waits for its reading. */
  includeOriginalTopic?: boolean;
  states?: readonly AtlasPageState[];
  /** published (the default): newest published first; changed: newest state change first. */
  order?: "published" | "changed";
  /** Owner answers 229a and 231a: true reads the publications kept for research too (a page, the lookup). */
  includeKept?: boolean;
  /** The owner, 6 Nov 2026: true reads only the publications that carry a challenge mark. */
  challengedOnly?: boolean;
  /** 1 to ATLAS_PAGE_PUBLICATIONS_PER_READ. */
  limit: number;
}

/** One source of an accepted finding, by its identifiers in canonical form. */
export type AtlasPageSourceIdentifiers = Array<{ scheme: AtlasPageSourceScheme; value: string }>;

/** One source of an accepted finding: its identifiers, and the title and year its newest public-record check read. */
export interface AtlasPageFindingSource {
  identifiers: AtlasPageSourceIdentifiers;
  title: string | null;
  year: number | null;
  /** Owner answers 252a and 255a: the retraction status that check read; null when none is known. */
  retraction: string | null;
  retractionRecordedOn?: string;
}

/** Another publication the pages show from the same card as a named one, by number only. */
export interface AtlasPageSibling {
  publicationNumber: string;
  siblingNumber: string;
}

/** An accepted finding as its pages read it: its F number's latest version, and what its label and dates need. */
export interface AtlasPageFinding {
  atlasNumber: string;
  question: string | null;
  links: Array<{ atlasNumber: string; relation: AtlasLinkRelation; direction: "outgoing" | "incoming" }>;
  entryKind: "finding" | "lead";
  label: AtlasLabel;
  topic: { key: string; label: string } | null;
  versionNumber: number;
  content: AtlasVersionContent;
  /** Whether a redaction erased the latest version's wording (decision 7): the pages then show nothing of it. */
  erased: boolean;
  /** The day the owner accepted it (its accepted change), YYYY-MM-DD; null if no accepted change is recorded. */
  acceptedOn: string | null;
  /** The newest research day: the latest version's, or a later re-check's. */
  researchCheckedOn: string;
  askrigorVersion: string;
  /** The latest version's sources, each by the identifiers its source family holds, with its newest check's title and year. */
  sources: AtlasPageFindingSource[];
  /** The unwithdrawn contradicts links that join it to another finding, with what the two disagree on. */
  contradicts: Array<{ atlasNumber: string; disagreement: string | null }>;
  /** The findings an unwithdrawn replaces link names as replacing it. */
  replacedBy: string[];
}

/** An unwithdrawn contradicts link between two accepted findings. */
export interface AtlasPageContradiction {
  fromNumber: string;
  toNumber: string;
  disagreement: string | null;
  decidedAt: string;
}

/** A change record of an accepted finding, as the "what changed" page lists it. */
export interface AtlasPageChange {
  atlasNumber: string;
  kind: AtlasPageChangeKind;
  labelBefore: AtlasLabel | null;
  labelAfter: AtlasLabel;
  /** The change's public dated note (5a), when it has one whose wording was not erased. */
  publicNote: string | null;
  decidedAt: string;
}

/** One of the owner's picks for the home page (decision 2a), with the owner's public reason. */
export interface AtlasPageHomePick {
  slot: number;
  publicationNumber: string;
  reason: string;
}

/** An item's home and up to two additional places (owner answer 453, migrations 0025 and 0052). */
export interface AtlasPagePlacement {
  /** Only reader-on automatic declarations or explicit review clears set these. */
  automatic?: boolean;
  cleared?: boolean;
  alsoIn?: readonly AtlasPlaceKey[];
  itemNumber: string;
  categoryKey: string;
  subcategoryKey: string;
}

/** The reads one page makes, inside one snapshot. */
export interface AtlasPageReads {
  listTraditions?(): Promise<AtlasTraditionState>;
  /** Publications in a state the pages show: unreviewed with its published fields, accepted or edited. */
  listPublications(query: AtlasPagePublicationQuery): Promise<AtlasPagePublication[]>;
  /** The accepted findings these F numbers name; an F number the canonical writer has not written yet is absent. */
  readFindings(atlasNumbers: readonly string[]): Promise<AtlasPageFinding[]>;
  /** A boolean for a direct missing page only; no intent, decision or card data is returned. */
  awaitingFirstAcceptance?(publicationNumber: string): Promise<boolean>;
  /**
   * The other publications the pages show from the same card as each named one, by their numbers, in number order. The
   * card is matched inside the read; its digest and number are never returned, and a forgotten card's publications,
   * which keep no digest, have none.
   */
  listCardSiblings(publicationNumbers: readonly string[]): Promise<AtlasPageSibling[]>;
  /** Unwithdrawn contradicts links, newest first. */
  listContradictions(limit: number): Promise<AtlasPageContradiction[]>;
  /** Change records of the kinds the pages list, newest first. */
  listChanges(limit: number): Promise<AtlasPageChange[]>;
  /**
   * A publication's vote totals and the comments that show (section 4E), newest first, older than `before` (a comment
   * number) when given, with the signed-in viewer's own vote, display name and comments when a participant key is
   * given; never another participant's key.
   */
  readParticipation(publicationNumber: string, participantKey: string | null, before?: number):
    Promise<AtlasPageParticipation>;
  /** A signed-in reader's own comments in every state and on every publication, newest first, older than `before`. */
  listOwnComments(participantKey: string, before: number | undefined, limit: number): Promise<AtlasPageOwnComment[]>;
  /** A signed-in reader's own votes on every publication, the newest publication first, below `before` (its number). */
  listOwnVotes(participantKey: string, before: number | undefined, limit: number): Promise<AtlasPageOwnVote[]>;
  /** The owner's picks for the home page, in order. */
  listHomePicks(): Promise<AtlasPageHomePick[]>;
  /** Where each item sits in the categories (owner answer 229a), by item number. */
  listTopicTags?(): Promise<Array<{itemNumber:string;topicTags:unknown;correctedAt?:string|null}>>;
  listTopicTagInputs?(): Promise<Array<{itemNumber:string;topicTags:unknown;correctedAt?:string|null}>>;
  listPlacements(options?: { alsoIn?: boolean; items?: readonly string[] }): Promise<AtlasPagePlacement[]>;
  /** A published report (owner answer 229a), with the signed-in viewer's own answer when a key is given; else null. */
  readReport(publicId: string, viewerKey: string | null): Promise<AtlasPageReport | null>;
  /** Every published report, newest first. */
  listReports(): Promise<AtlasPageReport[]>;
  /** A signed-in reader's own reports in every state, newest first. */
  listOwnReports(participantKey: string): Promise<AtlasOwnReport[]>;
  /** The rows the owner said yes to showing at a glance (owner, 3 Nov: "make that prominent"), oldest first. */
  listGlanceRows(readerPlaces?: boolean): Promise<AtlasGlanceRow[]>;
  /**
   * Atlas Release B: the readings that find claims about named people, and the disputed sentences' states, while
   * the mark is on (ASKRIGOR_ATLAS_PERSON_MARK); absent while it is off, when the pages show what Release A showed.
   */
  personClaims?: AtlasPersonClaimReads;
}

/** Where the pages read from: each page's reads run in one read-only snapshot. */
export interface AtlasPageSource {
  read<T>(work: (reads: AtlasPageReads) => Promise<T>): Promise<T>;
}

export class AtlasPageQueryError extends Error {
  constructor() {
    super("ATLAS_PAGE_QUERY_INVALID");
  }
}

function validateLimit(limit: number, max: number): number {
  if (!Number.isInteger(limit) || limit < 1 || limit > max) throw new AtlasPageQueryError();
  return limit;
}

function validatePublicationQuery(query: AtlasPagePublicationQuery): Required<Pick<AtlasPagePublicationQuery, "order">> &
  AtlasPagePublicationQuery {
  validateLimit(query.limit, ATLAS_PAGE_PUBLICATIONS_PER_READ);
  if ((query.publicationNumbers !== undefined && !query.publicationNumbers.every((number) => PUBLICATION_NUMBER.test(number))) ||
    (query.before !== undefined && !PUBLICATION_NUMBER.test(query.before)) ||
    (query.atlasNumbers !== undefined && !query.atlasNumbers.every((number) => ATLAS_NUMBER.test(number))) ||
    (query.topicKey !== undefined && !TOPIC_KEY.test(query.topicKey)) ||
    (query.states !== undefined && !query.states.every((state) => (ATLAS_PAGE_STATES as readonly string[]).includes(state))) ||
    (query.order !== undefined && query.order !== "published" && query.order !== "changed") ||
    (query.includeKept !== undefined && typeof query.includeKept !== "boolean") ||
    (query.includeOriginalTopic !== undefined && typeof query.includeOriginalTopic !== "boolean") ||
    (query.challengedOnly !== undefined && typeof query.challengedOnly !== "boolean")) {
    throw new AtlasPageQueryError();
  }
  return { ...query, order: query.order ?? "published" };
}

function validatePublicationNumbers(publicationNumbers: readonly string[]): string[] {
  const unique = [...new Set(publicationNumbers)];
  if (unique.length > ATLAS_PAGE_PUBLICATIONS_PER_READ || !unique.every((number) => PUBLICATION_NUMBER.test(number))) {
    throw new AtlasPageQueryError();
  }
  return unique;
}

function validateAtlasNumbers(atlasNumbers: readonly string[]): string[] {
  const unique = [...new Set(atlasNumbers)];
  if (unique.length > ATLAS_PAGE_FINDINGS_PER_READ || !unique.every((number) => ATLAS_NUMBER.test(number))) {
    throw new AtlasPageQueryError();
  }
  return unique;
}

/**
 * A publication row as a page reads it, or undefined when it is not one a page shows: an unreviewed one needs
 * published fields that read as the publication schema has them; an accepted or edited one is read without them if
 * they were erased or do not read.
 */
function pagePublicationOf(row: {
  publicationNumber: string;
  state: string;
  atlasNumber: string | null;
  published: unknown;
  displayTopic?: unknown;
  callerTopic?: unknown;
  callerTopicReview?: string | null | undefined;
  publishedAt: string;
  stateChangedAt: string;
  kept: boolean;
  challenge?: Partial<Record<keyof AtlasChallengeMark, unknown>> | null;
  shownBy?: unknown;
  shownTestVerdict?: unknown;
}): AtlasPagePublication | undefined {
  const state = (ATLAS_PAGE_STATES as readonly string[]).includes(row.state) ? row.state as AtlasPageState : undefined;
  if (state === undefined || !PUBLICATION_NUMBER.test(row.publicationNumber)) return undefined;
  const parsed = row.published === null ? undefined : storedAtlasPublishedFindingSchema.safeParse(row.published);
  const published = parsed?.success === true ? parsed.data : null;
  if (state === "unreviewed" && published === null) return undefined;
  if (state !== "unreviewed" && (row.atlasNumber === null || !ATLAS_NUMBER.test(row.atlasNumber))) return undefined;
  const displayTopic = atlasPublicationTopicSchema.safeParse(row.displayTopic);
  const callerTopic = atlasPublicationTopicSchema.safeParse(row.callerTopic);
  return {
    publicationNumber: row.publicationNumber,
    state,
    atlasNumber: state === "unreviewed" ? null : row.atlasNumber,
    published,
    ...(displayTopic.success ? { displayTopic: displayTopic.data } : {}),
    ...(callerTopic.success && row.callerTopicReview === atlasTopicReviewSha256(row.publicationNumber, callerTopic.data)
      ? { callerReviewedTopic: callerTopic.data } : {}),
    publishedAt: row.publishedAt,
    stateChangedAt: row.stateChangedAt,
    kept: row.kept,
    challenge: pageChallengeOf(row.challenge),
    // Read only as migration 0041 holds it; anything else, a later image's route included, reads as not recorded.
    shownBy: (ATLAS_PUBLICATION_ROUTES as readonly unknown[]).includes(row.shownBy) ? row.shownBy as AtlasPublicationRoute : null,
    shownTestVerdict: row.shownBy === "quick_answer_test" &&
      (ATLAS_CHALLENGE_VERDICTS as readonly unknown[]).includes(row.shownTestVerdict)
      ? row.shownTestVerdict as AtlasChallengeVerdict : null,
  };
}

/** A challenge mark as the pages read it, or null for none, or one that does not read as migration 0030 holds it. */
function pageChallengeOf(raw: Partial<Record<keyof AtlasChallengeMark, unknown>> | null | undefined): AtlasPageChallenge | null {
  if (raw === null || raw === undefined || raw.usualView === null || raw.usualView === undefined) return null;
  const mark = { usualView: raw.usualView, sourceUrl: raw.sourceUrl, sourceLabel: raw.sourceLabel,
    verdict: raw.verdict } as AtlasChallengeMark;
  return validChallengeMark(mark) ? mark : null;
}

const laterDay = (left: string, right: string | null) => right !== null && right > left ? right : left;

/**
 * The accepted findings an Atlas state holds for these F numbers, assembled the same way for PostgreSQL and memory:
 * each one's latest version, its label (atlasLabelOf, from the state's links and partners), its topic, its latest
 * version's sources by their families' identifiers with the title and year of each family's newest check, its
 * contradicts partners and what replaces it, and its dates.
 */
export function atlasPageFindingsOf(
  state: AtlasState,
  atlasNumbers: readonly string[],
  dates: ReadonlyMap<string, { acceptedOn: string | null; recheckedOn: string | null }>,
  checks: ReadonlyMap<string, { title: string | null; year: number | null; retraction?: string | null; retractionRecordedOn?: string }> = new Map(),
): AtlasPageFinding[] {
  const wanted = new Set(atlasNumbers);
  const seeds = state.findings.filter((finding) => wanted.has(finding.publicNumber) && finding.versions.length > 0);
  const labels = atlasCurrentLabels(state, seeds.map(({ findingId }) => findingId));
  const numberOf = new Map(state.findings.map((finding) => [finding.findingId, finding.publicNumber]));
  const topics = new Map(state.topics.map((topic) => [topic.topicId, topic]));
  const families = new Map(state.sourceFamilies.map((family) => [family.familyId, family]));
  return seeds.map((finding) => {
    const latest = finding.versions.at(-1)!;
    const topic = topics.get(finding.topicId);
    const familyIds = [...new Set(latest.bindings.map(({ familyId }) => familyId))];
    const sources = familyIds.flatMap((familyId): AtlasPageFindingSource[] => {
      const identifiers = (families.get(familyId)?.identifiers ?? [])
        .filter((identifier): identifier is { scheme: AtlasPageSourceScheme; value: string } =>
          (ATLAS_PAGE_SOURCE_SCHEMES as readonly string[]).includes(identifier.scheme))
        .map(({ scheme, value }) => ({ scheme, value }))
        .sort((left, right) => ATLAS_PAGE_SOURCE_SCHEMES.indexOf(left.scheme) - ATLAS_PAGE_SOURCE_SCHEMES.indexOf(right.scheme) ||
          left.value.localeCompare(right.value));
      const checked = checks.get(familyId);
      return identifiers.length === 0 ? []
        : [{ identifiers, title: checked?.title ?? null, year: checked?.year ?? null, retraction: checked?.retraction ?? null,
          ...(checked?.retractionRecordedOn === undefined ? {} : { retractionRecordedOn: checked.retractionRecordedOn }) }];
    });
    const live = state.links.filter((link) => !link.withdrawn);
    const contradicts = live
      .filter((link) => link.relation === "contradicts" &&
        (link.fromFindingId === finding.findingId || link.toFindingId === finding.findingId))
      .flatMap((link) => {
        const other = numberOf.get(link.fromFindingId === finding.findingId ? link.toFindingId : link.fromFindingId);
        return other === undefined ? [] : [{ atlasNumber: other, disagreement: link.disagreement }];
      });
    const replacedBy = live
      .filter((link) => link.relation === "replaces" && link.toFindingId === finding.findingId)
      .flatMap((link) => {
        const other = numberOf.get(link.fromFindingId);
        return other === undefined ? [] : [other];
      });
    const dated = dates.get(finding.publicNumber);
    return {
      atlasNumber: finding.publicNumber,
      question: state.questions.find(({ questionId }) => questionId === finding.questionId)?.normalizedQuestion ?? null,
      links: live.filter((link) => link.fromFindingId === finding.findingId || link.toFindingId === finding.findingId)
        .flatMap((link) => {
          const outgoing = link.fromFindingId === finding.findingId;
          const other = numberOf.get(outgoing ? link.toFindingId : link.fromFindingId);
          return other === undefined ? [] : [{ atlasNumber: other, relation: link.relation,
            direction: outgoing ? "outgoing" as const : "incoming" as const }];
        }),
      entryKind: finding.entryKind,
      label: labels.get(finding.findingId)!,
      topic: topic === undefined ? null : { key: topic.canonicalKey, label: topic.label },
      versionNumber: latest.versionNumber,
      content: structuredClone(latest.content),
      erased: latest.erased || latest.content.wording === ATLAS_ERASED_TEXT,
      acceptedOn: dated?.acceptedOn ?? null,
      researchCheckedOn: laterDay(latest.researchCheckedOn, dated?.recheckedOn ?? null),
      askrigorVersion: latest.madeWith.askrigorVersion,
      sources,
      contradicts,
      replacedBy,
    };
  }).sort((left, right) => left.atlasNumber.localeCompare(right.atlasNumber, "en", { numeric: true }));
}

const instant = (value: Date | string) => (value instanceof Date ? value : new Date(value)).toISOString();
const noteOf = (note: string | null) => note === null || note === ATLAS_ERASED_TEXT ? null : note;
const labelSchema = z.enum(ATLAS_LABELS);
const changeKindSchema = z.enum(ATLAS_PAGE_CHANGE_KINDS);

// PostgreSQL ---------------------------------------------------------------------------------------------------------

// The only columns of atlas_publications a page reads: since migration 0030, a challenge mark's usual view, source and
// verdict too, never who marked it; since migration 0041, how the publication reached the pages, with the quick-answer
// test's verdict when its own showing showed it.
const PAGE_PUBLICATION_COLUMNS = "listed.publication_number, listed.state, listed.atlas_number, listed.published_json, " +
  "listed.published_at, listed.state_changed_at, listed.kept_for_research_at IS NOT NULL AS kept, " +
  "listed.challenge_usual_view, listed.challenge_source_url, listed.challenge_source_label, listed.challenge_verdict, " +
  "listed.shown_by, listed.shown_test_verdict, listed.display_topic_key, listed.display_topic_label, " +
  "listed.caller_topic_key, listed.caller_topic_label, listed.caller_topic_review_sha256";

function publicationsSql(order: "published" | "changed"): string {
  return `SELECT ${PAGE_PUBLICATION_COLUMNS}
    FROM atlas_publications listed
   WHERE ((listed.state = 'unreviewed' AND listed.published_json IS NOT NULL)
          OR listed.state IN ('accepted', 'edited'))
     AND ($1::text[] IS NULL OR listed.state = ANY($1::text[]))
     AND ($2::text[] IS NULL OR listed.publication_number = ANY($2::text[]))
     AND ($3::text[] IS NULL OR listed.atlas_number = ANY($3::text[]))
     AND ($7::boolean OR listed.kept_for_research_at IS NULL)
     AND (NOT $8::boolean OR listed.challenge_marked_at IS NOT NULL)
     AND ($4::text IS NULL OR coalesce(listed.caller_topic_key, listed.display_topic_key) = $4::text
          OR ($9::boolean AND listed.display_topic_key = $4::text)
          OR (($9::boolean OR coalesce(listed.caller_topic_key, listed.display_topic_key) IS NULL) AND CASE
          WHEN listed.state = 'unreviewed' THEN listed.published_json -> 'topic' ->> 'key' = $4::text
          ELSE EXISTS (
            SELECT 1
              FROM atlas_findings finding
              JOIN claims claim ON claim.claim_id = finding.claim_id
              JOIN questions question ON question.question_id = claim.question_id
              JOIN topics topic ON topic.topic_id = question.topic_id
             WHERE finding.public_number = listed.atlas_number
               AND topic.canonical_key = $4::text)
          END))
     AND ($6::text IS NULL OR
          (${order === "changed" ? "listed.state_changed_at" : "listed.published_at"},
           substring(listed.publication_number FROM 3)::bigint) < (
            SELECT ${order === "changed" ? "anchor.state_changed_at" : "anchor.published_at"},
                   substring(anchor.publication_number FROM 3)::bigint
              FROM atlas_publications anchor WHERE anchor.publication_number = $6::text))
   ORDER BY ${order === "changed" ? "listed.state_changed_at" : "listed.published_at"} DESC,
            substring(listed.publication_number FROM 3)::bigint DESC
   LIMIT $5`;
}

// Newest public metadata, but the start of the present uninterrupted status run. A repeat check
// of an already corrected paper is not a new correction. The first different status closes the run.
export const SOURCE_CHECKS_SQL = `WITH history AS (
  SELECT checked.source_family_id, checked.title, checked.published_year, checked.retraction_status,
         checked.checked_at, checked.inserted_at, checked.check_id,
         first_value(checked.retraction_status) OVER newest AS latest_status
    FROM atlas_source_checks checked
   WHERE checked.source_family_id = ANY($1::uuid[])
  WINDOW newest AS (PARTITION BY checked.source_family_id
                    ORDER BY checked.checked_at DESC, checked.inserted_at DESC, checked.check_id DESC)
), runs AS (
  SELECT *, count(*) FILTER (WHERE retraction_status IS DISTINCT FROM latest_status) OVER (
    PARTITION BY source_family_id ORDER BY checked_at DESC, inserted_at DESC, check_id DESC
    ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS different_checks
  FROM history
)
SELECT DISTINCT ON (source_family_id) source_family_id, title, published_year, retraction_status,
       min(checked_at) OVER (PARTITION BY source_family_id) AS status_started_at
  FROM runs WHERE different_checks = 0
 ORDER BY source_family_id, checked_at DESC, inserted_at DESC, check_id DESC`;

// The other shown publications of each named one's card. The card's digest is matched here and never selected.
const CARD_SIBLINGS_SQL = `SELECT listed.publication_number, sibling.publication_number AS sibling_number
  FROM atlas_publications listed
  JOIN atlas_publications sibling
    ON sibling.card_sha256 = listed.card_sha256
   AND sibling.publication_number <> listed.publication_number
 WHERE listed.publication_number = ANY($1::text[])
   AND listed.card_sha256 IS NOT NULL
   AND ((sibling.state = 'unreviewed' AND sibling.published_json IS NOT NULL) OR sibling.state IN ('accepted', 'edited'))
 ORDER BY substring(listed.publication_number FROM 3)::bigint, substring(sibling.publication_number FROM 3)::bigint`;

const DATES_SQL = `SELECT finding.public_number,
       min(recorded.decided_at) FILTER (WHERE recorded.change_kind = 'accepted') AS accepted_at,
       to_char(max(recorded.research_checked_on) FILTER (WHERE recorded.change_kind = 'rechecked'), 'YYYY-MM-DD')
         AS rechecked_on
  FROM atlas_findings finding
  JOIN atlas_finding_changes recorded ON recorded.finding_id = finding.finding_id
 WHERE finding.public_number = ANY($1::text[])
 GROUP BY finding.public_number`;

const CONTRADICTIONS_SQL = `SELECT from_finding.public_number AS from_number, to_finding.public_number AS to_number,
       link.disagreement, link.decided_at
  FROM atlas_finding_links link
  JOIN atlas_findings from_finding ON from_finding.finding_id = link.from_finding_id
  JOIN atlas_findings to_finding ON to_finding.finding_id = link.to_finding_id
 WHERE link.relation = 'contradicts'
   AND NOT EXISTS (
     SELECT 1 FROM atlas_finding_link_withdrawals withdrawal WHERE withdrawal.link_id = link.link_id
   )
 ORDER BY link.decided_at DESC, link.link_id
 LIMIT $1`;

const CHANGES_SQL = `SELECT finding.public_number, recorded.change_kind, recorded.label_before, recorded.label_after,
       recorded.public_note, recorded.decided_at
  FROM atlas_finding_changes recorded
  JOIN atlas_findings finding ON finding.finding_id = recorded.finding_id
 WHERE recorded.change_kind = ANY($1::text[])
 ORDER BY recorded.decided_at DESC, recorded.inserted_at DESC, recorded.change_id
 LIMIT $2`;

/** readAtlasStateWith takes at most 100 F numbers in one request. */
const STATE_REQUEST_NUMBERS = 100;

// What a finding page reads of its votes and comments (section 4E): totals, and the comments that show with the display
// name each was posted under; a participant's key only to find the signed-in viewer's own rows.
const VOTE_TOTALS_SQL = `SELECT count(*) FILTER (WHERE counted.vote = 'agree') AS agree,
       count(*) FILTER (WHERE counted.vote = 'disagree') AS disagree
  FROM atlas_votes counted
 WHERE counted.publication_number = $1`;
// A comment's mark: six hexadecimal characters of a hash of the author's key, their row's random salt and the name the
// comment was posted under, so it is read out and the key never is.
const SHOWN_COMMENTS_SQL = `SELECT shown.comment_number, shown.display_name, shown.body, shown.posted_at,
       substr(encode(sha256(convert_to('askrigor-atlas-mark:v2:' || author.participant_key || ':' || author.mark_salt || ':' ||
         shown.display_name, 'UTF8')), 'hex'), 1, 6) AS marker
  FROM atlas_comments shown
  JOIN atlas_participants author ON author.participant_key = shown.participant_key
 WHERE shown.publication_number = $1 AND shown.state = 'shown' AND ($2::bigint IS NULL OR shown.comment_number < $2)
 ORDER BY shown.comment_number DESC
 LIMIT $3`;
const OWN_VOTES_SQL = `SELECT own.publication_number, own.vote, own.voted_at,
       publication.state IN ('unreviewed', 'accepted', 'edited') AS publication_listed
  FROM atlas_votes own
  JOIN atlas_publications publication ON publication.publication_number = own.publication_number
 WHERE own.participant_key = $1 AND ($2::bigint IS NULL OR substring(own.publication_number FROM 3)::bigint < $2)
 ORDER BY substring(own.publication_number FROM 3)::bigint DESC
 LIMIT $3`;
const OWN_COMMENTS_SQL = `SELECT own.comment_number, own.publication_number, own.display_name, own.body, own.state, own.posted_at,
       publication.state IN ('unreviewed', 'accepted', 'edited') AS publication_listed
  FROM atlas_comments own
  JOIN atlas_publications publication ON publication.publication_number = own.publication_number
 WHERE own.participant_key = $1 AND ($2::bigint IS NULL OR own.comment_number < $2)
 ORDER BY own.comment_number DESC
 LIMIT $3`;
const VIEWER_SQL = `SELECT viewer.display_name, viewer.stopped_at IS NOT NULL AS stopped
  FROM atlas_participants viewer
 WHERE viewer.participant_key = $1`;
const VIEWER_VOTE_SQL = `SELECT own.vote FROM atlas_votes own WHERE own.publication_number = $1 AND own.participant_key = $2`;
const VIEWER_COMMENTS_SQL = `SELECT own.comment_number FROM atlas_comments own
 WHERE own.publication_number = $1 AND own.participant_key = $2
 ORDER BY own.comment_number`;
const HOME_PICKS_SQL = `SELECT pick.slot, pick.publication_number, pick.reason FROM atlas_home_picks pick ORDER BY pick.slot`;

const PARTICIPANT_KEY = /^[a-f0-9]{64}$/u;

function validateParticipationRead(publicationNumber: string, participantKey: string | null, before?: number): void {
  if (!PUBLICATION_NUMBER.test(publicationNumber) || (participantKey !== null && !PARTICIPANT_KEY.test(participantKey)) ||
    (before !== undefined && (!Number.isSafeInteger(before) || before < 1))) {
    throw new AtlasPageQueryError();
  }
}

function validateOwnCommentsRead(participantKey: string, before: number | undefined, limit: number): void {
  if (!PARTICIPANT_KEY.test(participantKey) || (before !== undefined && (!Number.isSafeInteger(before) || before < 1)) ||
    !Number.isInteger(limit) || limit < 1 || limit > Math.max(ATLAS_OWN_COMMENTS_PER_PAGE, ATLAS_OWN_VOTES_PER_PAGE) + 1) {
    throw new AtlasPageQueryError();
  }
}

function postgresReads(client: PoolClient): AtlasPageReads {
  return {
    async listTraditions() {
      const { rows } = await client.query<{state:unknown}>(ATLAS_TRADITIONS_READ_SQL);
      return atlasTraditionStateSchema.parse(rows[0]?.state);
    },
    async listPublications(raw) {
      const query = validatePublicationQuery(raw);
      const result = await client.query<{
        publication_number: string;
        state: string;
        atlas_number: string | null;
        published_json: unknown;
        published_at: Date | string;
        state_changed_at: Date | string;
        kept: boolean;
        challenge_usual_view?: string | null;
        challenge_source_url?: string | null;
        challenge_source_label?: string | null;
        challenge_verdict?: string | null;
        shown_by?: string | null;
        shown_test_verdict?: string | null;
        display_topic_key: string | null;
        display_topic_label: string | null;
        caller_topic_key: string | null;
        caller_topic_label: string | null;
        caller_topic_review_sha256: string | null;
      }>(publicationsSql(query.order), [
        query.states === undefined ? null : [...query.states],
        query.publicationNumbers === undefined ? null : [...query.publicationNumbers],
        query.atlasNumbers === undefined ? null : [...query.atlasNumbers],
        query.topicKey ?? null,
        query.limit,
        query.before ?? null,
        query.includeKept === true,
        query.challengedOnly === true,
        query.includeOriginalTopic === true,
      ]);
      return result.rows.flatMap((row) => {
        const publication = pagePublicationOf({
          publicationNumber: row.publication_number,
          state: row.state,
          atlasNumber: row.atlas_number,
          published: row.published_json,
          displayTopic: { key: row.display_topic_key, label: row.display_topic_label },
          callerTopic: { key: row.caller_topic_key, label: row.caller_topic_label },
          callerTopicReview: row.caller_topic_review_sha256,
          publishedAt: instant(row.published_at),
          stateChangedAt: instant(row.state_changed_at),
          kept: row.kept === true,
          challenge: { usualView: row.challenge_usual_view ?? null, sourceUrl: row.challenge_source_url ?? null,
            sourceLabel: row.challenge_source_label ?? null, verdict: row.challenge_verdict ?? null },
          shownBy: row.shown_by ?? null,
          shownTestVerdict: row.shown_test_verdict ?? null,
        });
        return publication === undefined ? [] : [publication];
      });
    },

    async awaitingFirstAcceptance(publicationNumber) {
      validatePublicationNumbers([publicationNumber]);
      // The existing SELECT-only reader can test this without reading any intent payload or private decision fields.
      // Match the exact publication and currently bound accept intent, not any pending write to the same F number.
      const result = await client.query<{ waiting: boolean }>(
        `SELECT EXISTS (
          SELECT 1 FROM atlas_publications listed
          JOIN atlas_card_decisions decision
            ON decision.card_number = listed.card_number AND decision.item_kind = 'finding'
            AND decision.item_number = listed.finding_number AND decision.public_number = listed.atlas_number
            AND coalesce(decision.publication_sha256, decision.card_sha256::text) = listed.card_sha256::text
          JOIN atlas_finding_intents intent
            ON intent.intent_id = decision.intent_id AND intent.public_number = listed.atlas_number
          WHERE listed.publication_number = $1
            AND listed.state IN ('accepted', 'edited')
            AND listed.card_forgotten_at IS NULL AND listed.texts_erased_at IS NULL
            AND listed.withdrawn_because IS NULL
            AND decision.decision IN ('accepted', 'accepted_as_lead')
            AND intent.intent_kind = 'accept' AND intent.status = 'PENDING' AND intent.texts_erased_at IS NULL
            AND NOT EXISTS (SELECT 1 FROM atlas_findings finding WHERE finding.public_number = listed.atlas_number)
            AND NOT EXISTS (
              SELECT 1 FROM atlas_finding_intents removal
              WHERE removal.public_number = listed.atlas_number
                AND removal.intent_kind IN ('withdraw', 'erase') AND removal.status <> 'FAILED'
            )
        ) AS waiting`,
        [publicationNumber],
      );
      return result.rows[0]?.waiting === true;
    },

    async readFindings(raw) {
      const atlasNumbers = validateAtlasNumbers(raw);
      if (atlasNumbers.length === 0) return [];
      const dates = new Map<string, { acceptedOn: string | null; recheckedOn: string | null }>();
      const dated = await client.query<{ public_number: string; accepted_at: Date | string | null; rechecked_on: string | null }>(
        DATES_SQL,
        [atlasNumbers],
      );
      for (const row of dated.rows) {
        dates.set(row.public_number, {
          acceptedOn: row.accepted_at === null ? null : instant(row.accepted_at).slice(0, 10),
          recheckedOn: row.rechecked_on,
        });
      }
      const findings: AtlasPageFinding[] = [];
      for (let start = 0; start < atlasNumbers.length; start += STATE_REQUEST_NUMBERS) {
        const chunk = atlasNumbers.slice(start, start + STATE_REQUEST_NUMBERS);
        const state = await readAtlasStateWith(client, { publicNumbers: chunk });
        // State reads already load the question identities. Read only their public wording here, through the same
        // SELECT-only reader and snapshot; never a card's private question or answer quote.
        const questions = await client.query<{ question_id: string; normalized_question: string }>(
          "SELECT question_id, normalized_question FROM questions WHERE question_id = ANY($1::uuid[])",
          [[...new Set(state.findings.map(({ questionId }) => questionId))]],
        );
        state.questions = questions.rows.map((row) => ({
          questionId: row.question_id,
          topicId: state.findings.find(({ questionId }) => questionId === row.question_id)!.topicId,
          normalizedQuestion: row.normalized_question,
        }));
        const familyIds = [...new Set(state.findings.flatMap(({ versions }) =>
          (versions.at(-1)?.bindings ?? []).map(({ familyId }) => familyId)))];
        const checks = new Map<string, { title: string | null; year: number | null; retraction: string | null; retractionRecordedOn?: string }>();
        if (familyIds.length > 0) {
          const checked = await client.query<{ source_family_id: string; title: string | null; published_year: number | null;
            retraction_status: string | null; status_started_at: Date | string }>(
            SOURCE_CHECKS_SQL,
            [familyIds],
          );
          for (const row of checked.rows) {
            checks.set(row.source_family_id, { title: row.title, year: row.published_year === null ? null : Number(row.published_year),
              retraction: row.retraction_status,
              ...(row.retraction_status !== null && ["corrected_or_updated", "expression_of_concern", "retracted"].includes(row.retraction_status)
                ? { retractionRecordedOn: instant(row.status_started_at).slice(0, 10) } : {}) });
          }
        }
        findings.push(...atlasPageFindingsOf(state, chunk, dates, checks));
      }
      return findings;
    },

    async listCardSiblings(raw) {
      const numbers = validatePublicationNumbers(raw);
      if (numbers.length === 0) return [];
      const result = await client.query<{ publication_number: string; sibling_number: string }>(CARD_SIBLINGS_SQL, [numbers]);
      return result.rows.flatMap((row) => PUBLICATION_NUMBER.test(row.sibling_number)
        ? [{ publicationNumber: row.publication_number, siblingNumber: row.sibling_number }] : []);
    },

    async listContradictions(limit) {
      const result = await client.query<{
        from_number: string;
        to_number: string;
        disagreement: string | null;
        decided_at: Date | string;
      }>(CONTRADICTIONS_SQL, [validateLimit(limit, ATLAS_PAGE_PUBLICATIONS_PER_READ)]);
      return result.rows.map((row) => ({
        fromNumber: row.from_number,
        toNumber: row.to_number,
        disagreement: row.disagreement,
        decidedAt: instant(row.decided_at),
      }));
    },

    async listChanges(limit) {
      const result = await client.query<{
        public_number: string;
        change_kind: string;
        label_before: string | null;
        label_after: string;
        public_note: string | null;
        decided_at: Date | string;
      }>(CHANGES_SQL, [[...ATLAS_PAGE_CHANGE_KINDS], validateLimit(limit, ATLAS_PAGE_PUBLICATIONS_PER_READ)]);
      return result.rows.map((row) => ({
        atlasNumber: row.public_number,
        kind: changeKindSchema.parse(row.change_kind),
        labelBefore: row.label_before === null ? null : labelSchema.parse(row.label_before),
        labelAfter: labelSchema.parse(row.label_after),
        publicNote: noteOf(row.public_note),
        decidedAt: instant(row.decided_at),
      }));
    },

    async readParticipation(publicationNumber, participantKey, before) {
      validateParticipationRead(publicationNumber, participantKey, before);
      const totals = (await client.query<{ agree: string | number; disagree: string | number }>(VOTE_TOTALS_SQL,
        [publicationNumber])).rows[0];
      const read = (await client.query<{ comment_number: string | number; display_name: string; body: string;
        posted_at: Date | string; marker: string }>(SHOWN_COMMENTS_SQL,
        [publicationNumber, before ?? null, ATLAS_COMMENTS_PER_PAGE + 1])).rows;
      const comments = read.slice(0, ATLAS_COMMENTS_PER_PAGE);
      let viewer: AtlasPageParticipation["viewer"] = null;
      if (participantKey !== null) {
        const [own] = (await client.query<{ display_name: string | null; stopped: boolean }>(VIEWER_SQL,
          [participantKey])).rows;
        const [vote] = (await client.query<{ vote: string }>(VIEWER_VOTE_SQL, [publicationNumber, participantKey])).rows;
        const ownComments = (await client.query<{ comment_number: string | number }>(VIEWER_COMMENTS_SQL,
          [publicationNumber, participantKey])).rows;
        viewer = {
          displayName: own?.display_name ?? null,
          stopped: own?.stopped === true,
          vote: vote === undefined ? null : z.enum(["agree", "disagree"]).parse(vote.vote),
          ownComments: ownComments.map(({ comment_number: number }) => atlasCommentId(Number(number))),
        };
      }
      return {
        agree: Number(totals?.agree ?? 0),
        disagree: Number(totals?.disagree ?? 0),
        comments: comments.map((row) => ({
          publicId: atlasCommentId(Number(row.comment_number)),
          displayName: row.display_name,
          body: row.body,
          postedAt: instant(row.posted_at),
          marker: z.string().regex(/^[a-f0-9]{6}$/u).parse(row.marker),
        })),
        more: read.length > ATLAS_COMMENTS_PER_PAGE,
        viewer,
      };
    },

    async listOwnVotes(participantKey, before, limit) {
      validateOwnCommentsRead(participantKey, before, limit);
      return (await client.query<{ publication_number: string; vote: string; voted_at: Date | string;
        publication_listed: boolean }>(OWN_VOTES_SQL, [participantKey, before ?? null, limit])).rows.map((row) => ({
        publicationNumber: row.publication_number,
        vote: z.enum(["agree", "disagree"]).parse(row.vote),
        votedAt: instant(row.voted_at),
        publicationListed: row.publication_listed === true,
      }));
    },

    async listOwnComments(participantKey, before, limit) {
      validateOwnCommentsRead(participantKey, before, limit);
      return (await client.query<{ comment_number: string | number; publication_number: string; display_name: string;
        body: string; state: string; posted_at: Date | string; publication_listed: boolean }>(OWN_COMMENTS_SQL,
        [participantKey, before ?? null, limit])).rows.map((row) => ({
        publicId: atlasCommentId(Number(row.comment_number)),
        publicationNumber: row.publication_number,
        displayName: row.display_name,
        body: row.body,
        state: z.enum(["shown", "hidden"]).parse(row.state),
        postedAt: instant(row.posted_at),
        publicationListed: row.publication_listed === true,
      }));
    },

    async listHomePicks() {
      return (await client.query<{ slot: number; publication_number: string; reason: string }>(HOME_PICKS_SQL)).rows
        .map((row) => ({ slot: Number(row.slot), publicationNumber: row.publication_number, reason: row.reason }));
    },

    async readReport(publicId, viewerKey) {
      if (!/^R-[1-9][0-9]{3,}$/u.test(publicId) || (viewerKey !== null && !/^[a-f0-9]{64}$/u.test(viewerKey))) return null;
      const [row] = (await client.query(reportPageSql("$2", " AND stored.report_number = $1::bigint"),
        [Number(publicId.slice(2)), viewerKey])).rows;
      return row === undefined ? null : pageReportOf(row, viewerKey !== null);
    },

    async listReports() {
      return (await client.query(`${reportPageSql("$1")} ORDER BY stored.report_number DESC`, [null])).rows
        .map((row) => pageReportOf(row, false));
    },

    async listOwnReports(participantKey) {
      if (!/^[a-f0-9]{64}$/u.test(participantKey)) return [];
      return (await client.query<{ report_number: string; problem: string | null; tried: string | null;
        state: AtlasReportState; hold_reason: AtlasReportHoldReason | null; refuse_reason: AtlasReportRefuseReason | null;
        received_at: Date | string }>(
        `SELECT report_number, problem, tried, state, hold_reason, refuse_reason, received_at FROM atlas_reports
          WHERE participant_key = $1 ORDER BY report_number DESC`, [participantKey])).rows
        .map((row) => ({ publicId: `R-${Number(row.report_number)}`, problem: row.problem, tried: row.tried,
          state: row.state, holdReason: row.hold_reason, refuseReason: row.refuse_reason,
          receivedAt: instant(row.received_at) }));
    },

    async listGlanceRows(readerPlaces) {
      if (!readerPlaces) return (await client.query<AtlasGlanceRowRecord>(ATLAS_GLANCE_PAGE_SQL)).rows.map(atlasGlanceRowOf);
      const {rows}=await client.query<AtlasGlanceRowRecord & {problem_key: string | null}>(
        `SELECT base.*,places.problem_key FROM (${ATLAS_GLANCE_PAGE_SQL}) base
          LEFT JOIN atlas_glance_reader_places_visible places ON places.row_number=base.row_number ORDER BY base.row_number`);
      return rows.map(row=>atlasGlanceRowOf({...row,subcategory_key:row.problem_key ?? row.subcategory_key}));
    },

    async listTopicTags() {
      const {rows} = await client.query<{item_number:string;topic_tags:unknown;corrected_at:Date|null}>(
        "SELECT item_number,topic_tags,corrected_at FROM atlas_topic_tags_visible");
      return rows.map(row=>({itemNumber:row.item_number,topicTags:row.topic_tags,correctedAt:row.corrected_at?.toISOString() ?? null}));
    },
    async listTopicTagInputs() {
      const {rows} = await client.query<{item_number:string;topic_tags:unknown;corrected_at:Date|null}>(
        "SELECT item_number,topic_tags,corrected_at FROM atlas_topic_tags_for_reading");
      return rows.map(row=>({itemNumber:row.item_number,topicTags:row.topic_tags,correctedAt:row.corrected_at?.toISOString() ?? null}));
    },
    async listPlacements(options) {
      if (options?.alsoIn === true) {
        // Read the manual choices and currently visible declarations in the same snapshot. Do not cache a
        // second visibility index, or expose reasons, suggestions, tags, or the private card identity.
        const { rows } = await client.query<{ item_number: string; category_key: string | null;
          subcategory_key: string | null; also_in: AtlasPlaceKey[]; place_keys: string[] | null; cleared: boolean }>(
          `SELECT home.item_number,home.category_key,home.subcategory_key,home.also_in,NULL::text[] AS place_keys,false AS cleared
             FROM atlas_placements_with_also_in home WHERE ($1::text[] IS NULL OR home.item_number=ANY($1))
               AND NOT EXISTS (SELECT 1 FROM atlas_report_reader_places_visible report WHERE report.item_number=home.item_number)
           UNION ALL SELECT item_number,NULL,NULL,'[]'::jsonb,place_keys,false
             FROM atlas_report_reader_places_visible WHERE ($1::text[] IS NULL OR item_number=ANY($1))
           UNION ALL SELECT item_number,NULL,NULL,'[]'::jsonb,place_keys,false
             FROM atlas_declared_places_visible WHERE ($1::text[] IS NULL OR item_number=ANY($1))
           UNION ALL SELECT item_number,NULL,NULL,'[]'::jsonb,NULL::text[],true
             FROM atlas_cleared_placements WHERE ($1::text[] IS NULL OR item_number=ANY($1))
           ORDER BY item_number`, [options.items ?? null]);
        const keyOf = (key: string) => ({ categoryKey: key === "society-and-history" ? key : "health", subcategoryKey: key });
        return rows.flatMap((row): AtlasPagePlacement[] => {
          if (row.cleared) return [{ itemNumber: row.item_number, categoryKey:"", subcategoryKey:"", cleared:true }];
          if (row.place_keys !== null) {
            const [home,...extra] = row.place_keys;
            return home === undefined ? [] : [{ itemNumber:row.item_number,...keyOf(home),alsoIn:extra.map(keyOf),automatic:true }];
          }
          return [{ itemNumber:row.item_number,categoryKey:row.category_key!,subcategoryKey:row.subcategory_key!,alsoIn:row.also_in }];
        });
      }
      const result = await client.query<{ item_number: string; category_key: string; subcategory_key: string }>(
        `SELECT item_number, category_key, subcategory_key FROM atlas_placements
          WHERE ($1::text[] IS NULL OR item_number = ANY($1)) ORDER BY item_number`, [options?.items ?? null]);
      return result.rows.map(({ item_number: itemNumber, category_key: categoryKey, subcategory_key: subcategoryKey }) =>
        ({ itemNumber, categoryKey, subcategoryKey }));
    },
  };
}

/** Published reports and their totals, with the viewer's key as the parameter named; callers add the order. */
const reportPageSql = (viewer: string, condition = "") => `SELECT stored.report_number, stored.display_name, stored.problem, stored.tried, stored.dose,
       stored.how_used, stored.how_long, stored.what_happened, stored.how_long_lasted, stored.side_effects,
       stored.other_changes, stored.research, stored.ai_warning, stored.checked_at,
       (SELECT count(*) FROM atlas_report_answers answer
         WHERE answer.report_number = stored.report_number AND answer.answer = 'worked') AS worked,
       (SELECT count(*) FROM atlas_report_answers answer
         WHERE answer.report_number = stored.report_number AND answer.answer = 'did_not') AS did_not,
       stored.participant_key = ${viewer}::text AS own,
       (SELECT answer.answer FROM atlas_report_answers answer
         WHERE answer.report_number = stored.report_number AND answer.participant_key = ${viewer}::text) AS viewer_answer
  FROM atlas_reports stored
 WHERE stored.state = 'published'${condition}`;

function pageReportOf(row: Record<string, unknown>, withViewer: boolean): AtlasPageReport {
  const checkedAt = row.checked_at as Date | string;
  return {
    publicId: `R-${Number(row.report_number)}`,
    displayName: typeof row.display_name === "string" ? row.display_name : null,
    text: atlasReportTextOf(row),
    research: (row.research as Record<string, unknown> | null) ?? null,
    aiWarning: typeof row.ai_warning === "string" ? row.ai_warning : null,
    publishedAt: (checkedAt instanceof Date ? checkedAt : new Date(checkedAt)).toISOString(),
    answers: { worked: Number(row.worked), didNot: Number(row.did_not) },
    viewer: withViewer ? { own: row.own === true,
      answer: row.viewer_answer === "worked" || row.viewer_answer === "did_not" ? row.viewer_answer : null } : null,
  };
}

/**
 * The pages' reads in PostgreSQL, through the public runtime's SELECT-only reader role (the reader can select every
 * table; the pages select only what a page may show). Each page's reads run in one REPEATABLE READ READ ONLY
 * transaction, so a page never mixes two states of the Atlas.
 */
export class PostgresAtlasPageSource implements AtlasPageSource {
  readonly schema: string;
  private readonly pool: Pool;

  private readonly personClaimsSince: string | undefined;

  constructor(options: PostgresAtlasStoreOptions & { personClaimsSince?: string }) {
    this.schema = assertSafeAtlasSchema(options.schema ?? "living_evidence");
    this.pool = atlasPool(options);
    this.personClaimsSince = options.personClaimsSince;
  }

  async read<T>(work: (reads: AtlasPageReads) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
      await client.query(`SET LOCAL search_path TO ${this.schema}, public`);
      await client.query("SET LOCAL TIME ZONE 'UTC'");
      const reads = postgresReads(client);
      const since = this.personClaimsSince;
      const result = await work(since === undefined ? reads
        : { ...reads, personClaims: postgresPersonClaimReads(client, since) });
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

// In memory ------------------------------------------------------------------------------------------------------------

/**
 * The pages' reads over the in-memory publication and canonical stores, with the PostgreSQL reads' semantics, for tests
 * and the hermetic scenarios.
 */
export class InMemoryAtlasPageSource implements AtlasPageSource {
  constructor(private readonly stores: {
    publications: InMemoryAtlasPublicationStore;
    canonical?: InMemoryAtlasCanonicalStore;
    /** Optional review metadata for the direct page's pending-first-acceptance check. */
    review?: InMemoryAtlasReviewStore;
    /** Votes, comments and picks (section 4E); none without it. */
    participation?: InMemoryAtlasParticipation;
    /** Where items sit in the categories (owner answer 229a); none without it. */
    placements?: InMemoryAtlasPlacements;
    traditions?: AtlasTraditionStore;
    /** People's reports (owner answer 229a); none without it. */
    reports?: InMemoryAtlasReports;
    /** The rows shown at a glance on the owner's yes; none without it. */
    glance?: InMemoryAtlasGlanceRows;
    /** Atlas Release B's readings and disputes, with when the mark was switched on; the mark is off without it. */
    personClaims?: { since: string; store: InMemoryAtlasPersonClaims };
    topicTags?: () => Array<{itemNumber:string;topicTags:unknown;correctedAt?:string|null}>;
  }) {}

  async read<T>(work: (reads: AtlasPageReads) => Promise<T>): Promise<T> {
    return await work(this.reads());
  }

  private async state(): Promise<AtlasState> {
    return this.stores.canonical === undefined
      ? { findings: [], links: [], replacesLinks: null, topics: [], questions: [], sourceFamilies: [], sourceVersions: [] }
      : await this.stores.canonical.readAtlasState({});
  }

  private rows() {
    return this.stores.canonical?.snapshot();
  }

  private reads(): AtlasPageReads {
    const person = this.stores.personClaims;
    return {
      ...(person === undefined ? {} : { personClaims: person.store.pageReads(person.since) }),
      ...(this.stores.traditions === undefined ? {} : { listTraditions: () => this.stores.traditions!.inspect() }),
      listPublications: async (raw) => {
        const query = validatePublicationQuery(raw);
        const state = await this.state();
        const topicKeyOf = new Map(state.findings.map((finding) =>
          [finding.publicNumber, state.topics.find(({ topicId }) => topicId === finding.topicId)?.canonicalKey]));
        const time = (row: { publishedAt: string; stateChangedAt: string }) =>
          Date.parse(query.order === "changed" ? row.stateChangedAt : row.publishedAt);
        const cursor = query.before === undefined ? undefined
          : this.stores.publications.allRows().find(({ publicationNumber }) => publicationNumber === query.before);
        return this.stores.publications.allRows()
          .filter((row) => query.before === undefined || (cursor !== undefined &&
            (time(row) < time(cursor) || (time(row) === time(cursor) &&
              atlasPublicationOrder(row.publicationNumber) < atlasPublicationOrder(cursor.publicationNumber)))))
          .filter((row) => (row.state === "unreviewed" && row.published !== null) ||
            row.state === "accepted" || row.state === "edited")
          .filter((row) => query.includeKept === true || !this.stores.publications.isKept(row.publicationNumber))
          .filter((row) => query.challengedOnly !== true || this.stores.publications.challengeOf(row.publicationNumber) !== null)
          .filter((row) => (query.states === undefined || (query.states as readonly string[]).includes(row.state)) &&
            (query.publicationNumbers === undefined || query.publicationNumbers.includes(row.publicationNumber)) &&
            (query.atlasNumbers === undefined || (row.atlasNumber !== null && query.atlasNumbers.includes(row.atlasNumber))))
          .filter((row) => {
            if (query.topicKey === undefined) return true;
            const displayTopic = this.stores.publications.displayTopicOf(row.publicationNumber);
            const callerTopic = this.stores.publications.callerTopicOf(row.publicationNumber);
            if ((callerTopic ?? displayTopic)?.key === query.topicKey) return true;
            if (query.includeOriginalTopic === true && displayTopic?.key === query.topicKey) return true;
            if ((callerTopic ?? displayTopic) !== null && query.includeOriginalTopic !== true) return false;
            const originalKey = row.state === "unreviewed" ? row.published?.topic?.key
              : row.atlasNumber === null ? undefined : topicKeyOf.get(row.atlasNumber);
            return originalKey === query.topicKey;
          })
          .sort((left, right) => time(right) - time(left) ||
            atlasPublicationOrder(right.publicationNumber) - atlasPublicationOrder(left.publicationNumber))
          .flatMap((row) => {
            const caller = this.stores.publications.callerTopicOf(row.publicationNumber);
            const publication = pagePublicationOf({ ...row,
              displayTopic: this.stores.publications.displayTopicOf(row.publicationNumber),
              callerTopic: caller === null ? null : { key: caller.key, label: caller.label },
              callerTopicReview: caller?.sha256,
              kept: this.stores.publications.isKept(row.publicationNumber),
              challenge: this.stores.publications.challengeOf(row.publicationNumber),
              shownBy: this.stores.publications.shownByOf(row.publicationNumber),
              shownTestVerdict: this.stores.publications.testVerdictOf(row.publicationNumber) });
            return publication === undefined ? [] : [publication];
          })
          .slice(0, query.limit);
      },

      awaitingFirstAcceptance: async (publicationNumber) => {
        validatePublicationNumbers([publicationNumber]);
        const { review, canonical } = this.stores;
        if (review === undefined || canonical === undefined) return false;
        const row = this.stores.publications.allRows().find((item) => item.publicationNumber === publicationNumber);
        if (row === undefined || row.atlasNumber === null || row.cardSha256 === null ||
          (row.state !== "accepted" && row.state !== "edited") || row.cardForgottenAt !== null ||
          row.textsErasedAt !== null || row.withdrawnBecause !== null ||
          (await this.state()).findings.some(({ publicNumber }) => publicNumber === row.atlasNumber)) return false;
        const decision = (await review.inspectCards([row.cardNumber])).find((item) =>
          item.itemKind === "finding" && item.itemNumber === row.findingNumber && item.publicNumber === row.atlasNumber &&
          (item.publicationSha256 ?? item.cardSha256) === row.cardSha256 &&
          (item.decision === "accepted" || item.decision === "accepted_as_lead"));
        const intents = await review.inspectIntents([row.atlasNumber]);
        return decision !== undefined && intents.some((intent) => intent.intentId === decision.intentId &&
          intent.publicNumber === row.atlasNumber && intent.intentKind === "accept" && intent.status === "PENDING" &&
          intent.textsErasedAt === null) && !intents.some((intent) => intent.publicNumber === row.atlasNumber &&
          (intent.intentKind === "withdraw" || intent.intentKind === "erase") && intent.status !== "FAILED");
      },
      readFindings: async (raw) => {
        const atlasNumbers = validateAtlasNumbers(raw);
        const state = await this.state();
        const rows = this.rows();
        const numberOf = new Map(state.findings.map((finding) => [finding.findingId, finding.publicNumber]));
        const dates = new Map<string, { acceptedOn: string | null; recheckedOn: string | null }>();
        for (const change of rows?.changes ?? []) {
          const number = numberOf.get(change.findingId);
          if (number === undefined) continue;
          const dated = dates.get(number) ?? { acceptedOn: null, recheckedOn: null };
          if (change.changeKind === "accepted") {
            const day = instant(change.decidedAt).slice(0, 10);
            if (dated.acceptedOn === null || day < dated.acceptedOn) dated.acceptedOn = day;
          }
          if (change.changeKind === "rechecked" && change.researchCheckedOn !== null) {
            dated.recheckedOn = laterDay(change.researchCheckedOn, dated.recheckedOn);
          }
          dates.set(number, dated);
        }
        // Sort by check time; a stable sort keeps insertion order for equal times, like the SQL reader.
        // Repeated statuses retain the first day of this run, while every check updates title/year.
        const checks = new Map<string, { title: string | null; year: number | null; retraction: string | null; retractionRecordedOn?: string }>();
        const ordered = [...(rows?.sourceChecks ?? [])].sort((a, b) => Date.parse(a.check.checkedAt) - Date.parse(b.check.checkedAt));
        for (const { familyId, check } of ordered) {
          const previous = checks.get(familyId);
          checks.set(familyId, { title: check.title, year: check.publishedYear, retraction: check.retractionStatus,
            ...(check.retractionStatus !== null && ["corrected_or_updated", "expression_of_concern", "retracted"].includes(check.retractionStatus)
              ? { retractionRecordedOn: previous?.retraction === check.retractionStatus && previous.retractionRecordedOn !== undefined
                ? previous.retractionRecordedOn : instant(check.checkedAt).slice(0, 10) } : {}) });
        }
        return atlasPageFindingsOf(state, atlasNumbers, dates, checks);
      },

      listCardSiblings: async (raw) => {
        const numbers = validatePublicationNumbers(raw);
        const rows = this.stores.publications.allRows();
        const shown = (row: (typeof rows)[number]) =>
          (row.state === "unreviewed" && row.published !== null) || row.state === "accepted" || row.state === "edited";
        return rows
          .filter((row) => numbers.includes(row.publicationNumber) && row.cardSha256 !== null)
          .sort((left, right) => atlasPublicationOrder(left.publicationNumber) - atlasPublicationOrder(right.publicationNumber))
          .flatMap((listed) => rows
            .filter((sibling) => sibling.cardSha256 === listed.cardSha256 &&
              sibling.publicationNumber !== listed.publicationNumber && shown(sibling))
            .sort((left, right) => atlasPublicationOrder(left.publicationNumber) - atlasPublicationOrder(right.publicationNumber))
            .map((sibling) => ({ publicationNumber: listed.publicationNumber, siblingNumber: sibling.publicationNumber })));
      },

      listContradictions: async (limit) => {
        validateLimit(limit, ATLAS_PAGE_PUBLICATIONS_PER_READ);
        const rows = this.rows();
        if (rows === undefined) return [];
        const withdrawn = new Set(rows.linkWithdrawals.map(({ linkId }) => linkId));
        const numberOf = new Map(rows.findings.map((finding) => [finding.findingId, finding.publicNumber]));
        return rows.links
          .filter((link) => link.relation === "contradicts" && !withdrawn.has(link.linkId))
          .sort((left, right) => Date.parse(right.decidedAt) - Date.parse(left.decidedAt) ||
            left.linkId.localeCompare(right.linkId))
          .slice(0, limit)
          .map((link) => ({
            fromNumber: numberOf.get(link.fromFindingId)!,
            toNumber: numberOf.get(link.toFindingId)!,
            disagreement: link.disagreement,
            decidedAt: instant(link.decidedAt),
          }));
      },

      listChanges: async (limit) => {
        validateLimit(limit, ATLAS_PAGE_PUBLICATIONS_PER_READ);
        const rows = this.rows();
        if (rows === undefined) return [];
        const numberOf = new Map(rows.findings.map((finding) => [finding.findingId, finding.publicNumber]));
        return rows.changes
          .map((change, position) => ({ change, position }))
          .filter(({ change }) => (ATLAS_PAGE_CHANGE_KINDS as readonly string[]).includes(change.changeKind))
          .sort((left, right) => Date.parse(right.change.decidedAt) - Date.parse(left.change.decidedAt) ||
            right.position - left.position)
          .slice(0, limit)
          .map(({ change }) => ({
            atlasNumber: numberOf.get(change.findingId)!,
            kind: change.changeKind as AtlasPageChangeKind,
            labelBefore: change.labelBefore,
            labelAfter: change.labelAfter,
            publicNote: noteOf(change.publicNote),
            decidedAt: instant(change.decidedAt),
          }));
      },

      readParticipation: async (publicationNumber, participantKey, before) => {
        validateParticipationRead(publicationNumber, participantKey, before);
        return this.stores.participation?.pageParticipation(publicationNumber, participantKey, before) ?? {
          agree: 0, disagree: 0, comments: [], more: false,
          viewer: participantKey === null ? null : { displayName: null, stopped: false, vote: null, ownComments: [] },
        };
      },

      listOwnVotes: async (participantKey, before, limit) => {
        validateOwnCommentsRead(participantKey, before, limit);
        return this.stores.participation?.ownVotes(participantKey, before, limit) ?? [];
      },

      listOwnComments: async (participantKey, before, limit) => {
        validateOwnCommentsRead(participantKey, before, limit);
        return this.stores.participation?.ownComments(participantKey, before, limit) ?? [];
      },

      listHomePicks: async () => (await this.stores.participation?.inspectHomePicks() ?? [])
        .map(({ slot, publicationNumber, reason }) => ({ slot, publicationNumber, reason })),

      readReport: async (publicId, viewerKey) => await this.stores.reports?.pageReport(publicId, viewerKey) ?? null,
      listReports: async () => await this.stores.reports?.publishedReports() ?? [],
      listOwnReports: async (participantKey) => await this.stores.reports?.ownReports(participantKey) ?? [],

      listGlanceRows: async (readerPlaces) => this.stores.glance?.shownRows(readerPlaces) ?? [],

      listTopicTags: async () => this.stores.topicTags?.() ?? [],
      listTopicTagInputs: async () => this.stores.topicTags?.() ?? [],
      listPlacements: async (options) => {
        const items = options?.items === undefined ? undefined : new Set(options.items);
        const rows: AtlasPagePlacement[] = options?.alsoIn === true
          ? await this.stores.placements?.listReaderPlacements() ?? []
          : await this.stores.placements?.listPlacements() ?? [];
        return rows.filter(({ itemNumber }) => items === undefined || items.has(itemNumber))
          .map(({ itemNumber, categoryKey, subcategoryKey, alsoIn, automatic }) => ({ itemNumber, categoryKey, subcategoryKey,
            ...(options?.alsoIn === true ? { alsoIn: alsoIn ?? [], ...(automatic ? {automatic:true} : {}) } : {}) }));
      },
    };
  }
}
