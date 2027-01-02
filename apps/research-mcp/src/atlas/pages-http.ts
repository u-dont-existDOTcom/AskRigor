import { RESEARCH_PROGRESS_STAGES, type AtlasResearchRequestStore, type AtlasResearchRequestModeration } from "@askrigor/evidence-repository";
import { atlasResearchRequestDoorFromEnv, atlasResearchRequestModerationFromEnv } from "./research-request-door.js";
import { requestCategorySchema, researchProgressReference, requestIdSchema } from "./research-request-contract.js";
import { AtlasTraditionCatalogCache, atlasTraditionsContext, catalogForFinding, loadTraditionCatalog, traditionCatalogKey } from "./traditions-data.js";
import { renderAtlasTraditions, renderAtlasTradition } from "./traditions-pages.js";
import { traditionsPath, traditionSectionOf } from "./traditions-tree.js";
import { readerTrial } from "../findings/dossier.js";
import { accountPreferencesEnabled } from "../account-preferences.js";
import { PREFERENCES_PATH, renderPreferences, revisionOf, preferencesOf, checkBackValue } from "./account-preferences.js";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fullCallLogByDefault, fullCallLogPreference } from "../research-full-call-log.js";
import { keepFailedSearches } from "../failed-search-preference.js";
import { randomUUID, timingSafeEqual } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";

import { createRemoteJWKSet } from "jose";
import {
  AtlasParticipationError,
  AtlasReportError,
  PostgresAtlasPageSource,
  PostgresAtlasParticipationStore,
  PostgresAtlasReportStore,
  PostgresResearchContributorAccessStore,
  ResearchContributorAccessService,
  RESEARCH_PRIVACY_LEVELS,
  researchAccountKeyForSubject,
  PostgresPublicDossierPageSource,
  PUBLIC_DOSSIER_TOPIC_LABEL_LIMIT,
  type AtlasPageReads,
  type AtlasPageSource,
  type AtlasParticipationStore,
  type AtlasReportStore,
  type ResearchUserCountsSource,
  type ResearchRecordStore,
  type ResearchDossierStore,
  sha256,
  type PublicDossierPageSource,
} from "@askrigor/evidence-repository";

import {
  PUBLIC_MCP_CONCURRENCY_LIMIT,
  PUBLIC_RATE_LIMIT,
  atlasPagesEnabledFromEnv,
  atlasReaderPagesEnabledFromEnv,
  devAccountKeysFromEnv,
  geminiFinalCheckModeFromEnv,
  livingEvidenceReuseConfigFromEnv,
  dossierPagesEnabledFromEnv,
  researchContributionReviewConfigFromEnv,
  researchContributorAccessConfigFromEnv,
  researchAccessPoolOptions,
} from "../config.js";
import type { Admission, LimitRefusal } from "../account-request-limit.js";
import { geminiFinalCheckForAccount } from "../research-trial.js";
import type { AtlasPersonClaimStore } from "@askrigor/evidence-repository";
import {
  PERSON_DISPUTE_PROBLEMS,
  PERSON_DISPUTE_ROUTE,
  newPersonDisputeToken,
  personDisputeOf,
  personDisputePath,
  personDisputeReply,
  renderAtlasPersonDispute,
} from "./person-dispute-pages.js";
import { personMarkSinceFromEnv, startAtlasPersonClaimsFromEnv, startAtlasPersonRetentionFromEnv } from "./person-reading.js";
import {
  dossierTopicSection,
  fitDossierEntries,
  fitDossierPage,
  loadDossierPage,
  loadDossierTopic,
  loadDossierTopicIndex,
  renderDossierPage,
  renderDossierTopicPage,
} from "./dossier-pages.js";
import {
  addressLimitKey,
  createConcurrencyLimiter,
  createTokenBucketLimiter,
  normalizeClientIp,
  type TokenBucketLimiter,
} from "../rate-limit.js";
import {
  atlasServerFeaturesFromEnv,
  loadAtlasAccountFeatures,
  type AtlasFeaturesRuntime,
} from "./account-features.js";
import { announcingParticipationStore, atlasChanges, type AtlasChangeSignal } from "./change-signal.js";
import { loadAtlasHealth, loadAtlasSubcategory, renderAtlasHealth, renderAtlasSubcategory } from "./health-pages.js";
import { HEALTH, SOCIETY_AND_HISTORY, SOCIETY_AND_HISTORY_PATH } from "./health-tree.js";
import {
  OWN_REPORTS_PATH,
  SHARE_PATH,
  renderAtlasOwnReports,
  renderAtlasReport,
  renderAtlasShare,
  renderAtlasShareSent,
  reportDraftOf,
  reportDraftProblem,
  reportInputOf,
  reportPath,
  reportShowable,
} from "./report-pages.js";
import {
  loadAtlasChanges,
  loadAtlasFinding,
  loadAtlasFindingPage,
  loadAtlasChallenges,
  loadAtlasFindings,
  loadAtlasMap,
  loadAtlasSitemap,
  loadAtlasSearchIndex,
  loadAtlasTopics,
  searchAtlasIndex,
  ATLAS_FINDING_FILTERS,
  ATLAS_SEARCH_MAX_PAGE,
  type AtlasFindingFilter,
  type AtlasSearchIndex,
  loadAtlasHome,
  loadAtlasOwnComments,
  loadAtlasTopic,
  atlasReaderPlacement,
  withReaderTexts,
  type AtlasFindingModel,
  type AtlasFindingParticipationView,
} from "./page-data.js";
import { escapeHtml, passesPageGuard } from "./page-guard.js";
import { createPrivateKey, type KeyObject } from "node:crypto";
import { accountLinkKeyFromEnv, LINK_COMPLETE_URL, LINK_CONSUMER_ORIGIN, LINK_CONSENT_PATH, LINK_COOKIE, LINK_ISSUER_ORIGIN, openLinkChallenge } from "./accountLinkChallenge.js";
import { accountLinkRequestHash, issueAccountLinkGrant } from "./infoaccessAccountGrant.js";

import { renderAtlasCommentMaps } from "./comment-maps-page.js";
import {
  RECORD_PATH, RECORD_ALL_DOWNLOAD_PATH, RECORD_PAGE_SIZE, privateRecordPageProblems, recordDeletion, recordSection, renderResearchRecord,
  type AtlasResearchRecord,
} from "./research-record-pages.js";
import { selectedPassages, suggestPassages } from "./research-preview.js";
import {
  PRIVACY_PATH, PREVIEW_PATH, SELECTION_PATH, TOPIC_LIMIT, previewSnapshot, privacySection, renderPreview, renderSelection,
} from "./research-privacy-pages.js";
import { researchRecordAttachment } from "./research-record-download.js";
import { renderAtlasResearchRequests, renderResearchRequestDirectory, renderResearchRequestDetail, renderResearchRequestReview, researchRequestPath, researchRequestReviewPath } from "./research-requests-page.js";
import { ownerPageProblems, readPrivateCommentMaps, renderAtlasOwnerPages } from "./owner-pages.js";
import {
  ATLAS_CSS, ATLAS_READER_CSS, atlasStylesheetAt,
  ACCOUNT_PATH,
  RESEARCH_REQUESTS_PATH,
  CHALLENGES_PATH,
  COMMENT_MAPS_PATH,
  OWN_COMMENTS_PATH,
  PRIVATE_PAGES_PATH,
  atlasPageProblems,
  atlasReaderLayout, atlasResearchRequests,
  findingPath,
  renderAtlasAccount,
  readerSection,
  html,
  renderAtlasChanges,
  renderAtlasFinding,
  renderAtlasChallenges,
  renderAtlasFindings,
  renderAtlasMap,
  renderAtlasSitemap,
  renderAtlasTopics,
  renderAtlasSearch,
  renderAtlasHome,
  renderAtlasMessage,
  renderAtlasNotFound,
  renderAtlasFindingUpdating,
  renderAtlasOwnComments,
  ATLAS_FORM_NOT_SENT,
  renderAtlasTooManyRequests,
  renderAtlasTopic,
  renderAtlasUnavailable,
  type AtlasPageReader,
} from "./pages.js";
import { atlasSearchQuery } from "./search.js";
import {
  USER_COUNTS_IMAGE_PATH,
  USER_COUNTS_PATH,
  publicUserCountsFromEnv,
  renderUserCountsPage,
  renderUserCountsSvg,
  type PublicUserCounts,
  type UserCountsView,
} from "./user-counts.js";
import {
  ATLAS_LOGIN_COOKIE,
  ATLAS_LOGIN_SECONDS,
  ATLAS_SESSION_COOKIE,
  ATLAS_SESSION_SECONDS,
  AtlasFormError,
  AtlasReportSalt,
  commentProblem,
  cookieHeader,
  csrfToken,
  displayNameProblem,
  newSession,
  normalizedComment,
  normalizedDisplayName,
  openSession,
  openSignInState,
  participantKeyFor,
  publicOriginFrom,
  readCookie,
  readForm,
  reporterKeyFor,
  reportToken,
  safeReturnPath,
  sameSitePost,
  sealSession,
  sealSignInState,
  secretFromBase64Url,
  validCsrfToken,
  validReportToken,
  type AtlasParticipationSettings,
  type AtlasSession,
} from "./participation.js";
import {
  ATLAS_SIGN_IN_PATH,
  AtlasSignInError,
  finishSignIn,
  startSignIn,
  tenantSignOutUrl,
  type AtlasSignInSettings,
} from "./sign-in.js";

/**
 * The public Atlas pages over HTTP (decision 171, sections 4C to 4E; design
 * docs/superpowers/plans/2026-10-25-171-pages-sign-in-design.md, sections C to E). The research server answers /atlas,
 * /atlas/topics/<topic key>, /atlas/findings/P-<n>, /atlas/findings, /atlas/challenges, /atlas/topics, /atlas/map,
 * /atlas/search, /atlas/changes and /atlas/atlas.css; any other /atlas path answers
 * 404, and every path answers 404 unless ASKRIGOR_ATLAS_PAGES=enabled. Every /atlas response carries the pages' own
 * content policy and headers. Nothing about a reader is logged; a reader who does not sign in gets no cookie, and the
 * per-address rate limit keeps a counter in memory, as the evidence-gap page's does, counting an IPv6 address by its
 * /64. The apex site's Caddy proxies /atlas here with the Host askrigor.com, the reader's address, taken from the
 * connection, in X-AskRigor-Client-IP, and the shared secret ASKRIGOR_ATLAS_PROXY_SECRET in X-AskRigor-Proxy-Secret;
 * the address is believed only with that secret and the public origin's Host, so no request that reached
 * mcp.askrigor.com directly can choose its address, whatever the mcp block forwards. Rendered pages are cached in
 * memory for 60 seconds for readers who are not signed in, except search, bounded in number and size, and dropped whenever a
 * publication, an accepted finding, a vote or a comment changes in this process (change-signal.ts). Searches match
 * against the shown findings' public text, kept in memory the same way (AtlasSearchIndexCache); no query is kept.
 *
 * With votes and comments switched on (ASKRIGOR_ATLAS_PARTICIPATION=enabled, every part configured), the sign-in
 * routes (/atlas/auth/login, /atlas/auth/callback, /atlas/auth/logout) and the forms (a finding's /vote and /comments,
 * a comment's /delete and /report, /atlas/account/name and /atlas/account/delete) answer too: every form posts to this
 * origin, passes the Origin check and carries its token; a signed-in reader holds an encrypted session cookie on
 * /atlas, set only at sign-in and cleared at sign-out. Sign-in always starts on the public origin, where the callback
 * and the cookies are.
 */

/** The headers every /atlas response carries, whatever its status. */
export const ATLAS_PAGE_HEADERS = Object.freeze({
  "Content-Security-Policy":
    "default-src 'none'; style-src 'self'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "DENY",
});

/** The header the apex site's Caddy sets to the reader's address, from the connection. */
export const ATLAS_CLIENT_IP_HEADER = "x-askrigor-client-ip";
/** The header that proves a request came through the apex site's Caddy: the shared secret the installer writes there. */
export const ATLAS_PROXY_SECRET_HEADER = "x-askrigor-proxy-secret";

/** The most comment text, as escaped bytes, one page renders; older comments are a link away. */
export const ATLAS_COMMENT_PAGE_BYTES = 64 * 1_024;

export const ATLAS_PAGE_CACHE_LIMITS = {
  ttlMs: 60_000,
  maxEntries: 256,
  maxBytes: 8 * 1_024 * 1_024,
} as const;

/** The shown findings' folded search texts are kept as long as a rendered page, while they take at most maxBytes. */
export const ATLAS_SEARCH_INDEX_LIMITS = {
  ttlMs: 60_000,
  maxBytes: 32 * 1_024 * 1_024,
} as const;

/**
 * Votes and comments (decision 171, section 4E): per participant, 6 comments an hour with 3 at once and 60 votes an
 * hour, as the design sets them; reports, 5 at once and 5 an hour per reporter (a participant, or a day's address
 * hash); display-name changes, 5 at once and 5 an hour. Every post also counts against the address's page limit.
 */
export const ATLAS_PARTICIPATION_LIMITS = {
  comments: { capacity: 3, refillTokensPerMinute: 6 / 60 },
  votes: { capacity: 60, refillTokensPerMinute: 1 },
  reports: { capacity: 5, refillTokensPerMinute: 5 / 60 },
  names: { capacity: 5, refillTokensPerMinute: 5 / 60 },
} as const;

// Downloads stream complete payloads, including full-text results. Bound each read independently of the UI page size.
const RECORD_DOWNLOAD_BATCH_SIZE = 5;
const PUBLICATION_ROUTE = /^\/atlas\/findings\/(P-[1-9][0-9]{3,11})$/u;
const TOPIC_ROUTE = /^\/atlas\/topics\/([a-z0-9][a-z0-9._-]{0,199})$/u;
// AskRigor#477 stage 2: a research dossier's page, by its public number.
const DOSSIER_ROUTE = /^\/atlas\/dossiers\/(D-[1-9][0-9]{3,11})$/u;
const SUBCATEGORY_ROUTE = /^\/atlas\/health\/([a-z][a-z0-9-]{0,59})$/u;
const FINDING_FORM_ROUTE = /^\/atlas\/findings\/(P-[1-9][0-9]{3,11})\/(vote|comments)$/u;
const COMMENT_FORM_ROUTE = /^\/atlas\/comments\/(C-[1-9][0-9]{3,11})\/(delete|report)$/u;
const REPORT_ROUTE = /^\/atlas\/reports\/(R-[1-9][0-9]{3,11})$/u;
const REPORT_ANSWER_ROUTE = /^\/atlas\/reports\/(R-[1-9][0-9]{3,11})\/answer$/u;
const TAKE_DOWN_ROUTE = /^\/atlas\/account\/reports\/(R-[1-9][0-9]{3,11})\/delete$/u;

export type AtlasRoute =
  | { kind: "home" }
  | { kind: "stylesheet" }
  | { kind: "changes" }
  | { kind: "findings"; before?: string; filter?: AtlasFindingFilter; tag?: {from:string;name:string} }
  // The owner, 6 Nov 2026: the findings that challenge the usual view.
  | { kind: "challenges"; before?: string }
  // after: AskRigor#477 stage 2, while dossiers show, the topics after this label and key (?after=&after_label=).
  | { kind: "topics"; after?: { label: string; key: string } }
  | { kind: "health" }
  | { kind: "traditions" }
  | { kind: "tradition"; key: string }
  | { kind: "society-and-history" }
  | { kind: "subcategory"; subcategoryKey: string }
  | { kind: "map" }
  | { kind: "comment-maps" }
  | { kind: "research-requests" }
  | { kind: "research-request"; id: string }
  | { kind: "research-request-action"; id: string }
  | { kind: "research-request-review" }
  | { kind: "search" }
  | { kind: "sitemap" }
  // The public user count (user-counts.ts): its text page, and the image the home page shows.
  | { kind: "users" }
  | { kind: "users-image" }
  // page: AskRigor#477 stage 2, a later page of the topic's research dossiers (?page=2), from the query.
  | { kind: "topic"; topicKey: string; page?: number }
  | { kind: "finding"; publicationNumber: string }
  // AskRigor#477 stage 2: a research dossier's page (it answers 404 while public dossiers are off).
  | { kind: "dossier"; publicNumber: string }
  // Votes and comments (section 4E), only while they are switched on.
  | { kind: "sign-in" }
  | { kind: "callback" }
  | { kind: "sign-out" }
  | { kind: "sign-out-everywhere" }
  | { kind: "vote"; publicationNumber: string }
  | { kind: "comment"; publicationNumber: string }
  | { kind: "delete-comment"; publicId: string }
  | { kind: "report-comment"; publicId: string }
  | { kind: "rename" }
  | { kind: "keep-failed-searches" }
  | { kind: "keep-full-call-log" }
  | { kind: "preferences-save" | "preferences-clear" | "preferences-time" }
  | { kind: "reader-pair" | "reader-revoke" }
  | { kind: "research-privacy" | "research-preview" | "research-select" | "conversation-learning" }
  | { kind: "record-preference" | "record-delete-all" }
  | { kind: "record-steps" | "record-download"; groupId: string }
  | { kind: "record-delete"; groupId: string }
  | { kind: "forget" }
  | { kind: "account" }
  | { kind: "own-comments" }
  // People's reports (owner answer 229a): the page is public; the form, answers and the reader's own list need sign-in.
  | { kind: "report"; publicId: string }
  | { kind: "share" }
  | { kind: "own-reports" }
  | { kind: "report-answer"; publicId: string }
  | { kind: "take-down-report"; publicId: string }
  // The owner's private page (owner-pages.ts): the signed-in owner's alone.
  | { kind: "private-pages" }
  // Atlas Release B: "Is something here wrong about a person?", with no sign-in, while the mark is on.
  | { kind: "person-claim"; publicationNumber: string };

type FormRoute = Extract<AtlasRoute, { kind: "sign-out" | "sign-out-everywhere" | "vote" | "comment" |
  "delete-comment" | "report-comment" | "rename" | "forget" | "keep-failed-searches" | "keep-full-call-log" | "preferences-save" | "preferences-clear" | "preferences-time" | "reader-pair" | "reader-revoke" | "record-preference" | "record-delete-all" |
  "research-privacy" | "research-preview" | "research-select" | "conversation-learning" | "record-delete" | "report-answer" | "take-down-report" }>;
const FORM_KINDS: ReadonlySet<string> = new Set(["sign-out", "sign-out-everywhere", "vote", "comment", "delete-comment",
  "report-comment", "rename", "forget", "keep-failed-searches", "keep-full-call-log", "preferences-save", "preferences-clear", "preferences-time", "reader-pair", "reader-revoke", "record-preference", "record-delete-all",
  "research-privacy", "research-preview", "research-select", "conversation-learning", "record-delete", "report-answer", "take-down-report"]);
const SIGN_IN_KINDS: ReadonlySet<string> = new Set(["sign-in", "callback"]);

/** Whether a path is the Atlas's: /atlas or below it. */
export function isAtlasPath(pathname: string): boolean {
  return pathname === "/atlas" || pathname.startsWith("/atlas/");
}

/** A raw request target under /atlas, before the server checks its form (its own 404 then carries the headers). */
export function isAtlasTarget(target: string | undefined): boolean {
  return target !== undefined && /^\/atlas(?:[/?#]|$)/u.test(target);
}

/**
 * The route an /atlas path names, or undefined for any other path (which answers 404). The sign-in and form routes
 * exist only while votes and comments are switched on. Research requests have their own switch.
 */
export function atlasRouteOf(pathname: string, participation = false, researchRequests = false,
  pluginRequests = false, readerPages = false, traditions = false): AtlasRoute | undefined {
  if (pathname === "/atlas") return { kind: "home" };
  if (pathname === "/atlas/atlas.css" || atlasStylesheetAt(pathname) !== undefined) return { kind: "stylesheet" };
  if (pathname === "/atlas/changes") return { kind: "changes" };
  if (pathname === "/atlas/findings") return { kind: "findings" };
  if (pathname === CHALLENGES_PATH) return { kind: "challenges" };
  if (pathname === "/atlas/topics") return { kind: "topics" };
  if (pathname === "/atlas/health") return { kind: "health" };
  if (readerPages && traditions) {
    if (pathname === traditionsPath()) return {kind:"traditions"};
    const section = /^\/atlas\/traditions\/([a-z][a-z0-9-]*)$/u.exec(pathname);
    if (section && traditionSectionOf(section[1]!) !== undefined) return {kind:"tradition",key:section[1]!};
  }
  if (readerPages && pathname === SOCIETY_AND_HISTORY_PATH) return { kind: "society-and-history" };
  if (pathname === "/atlas/map") return { kind: "map" };
  if (pathname === COMMENT_MAPS_PATH) return { kind: "comment-maps" };
  if (researchRequests && pathname === RESEARCH_REQUESTS_PATH) return { kind: "research-requests" };
  if (researchRequests && pluginRequests) {
    if (participation && pathname === RESEARCH_REQUESTS_PATH + "/review") return { kind: "research-request-review" };
    const matched = /^\/atlas\/research-requests\/(RR-(?:0001|[1-9][0-9]{3,15}))(\/action)?$/u.exec(pathname);
    if (matched) return matched[2] ? (participation ? {kind:"research-request-action",id:matched[1]!} : undefined)
      : {kind:"research-request",id:matched[1]!};
  }
  if (pathname === "/atlas/search") return { kind: "search" };
  if (pathname === "/atlas/sitemap.xml") return { kind: "sitemap" };
  if (pathname === USER_COUNTS_PATH) return { kind: "users" };
  if (pathname === USER_COUNTS_IMAGE_PATH) return { kind: "users-image" };
  const subcategory = SUBCATEGORY_ROUTE.exec(pathname);
  if (subcategory !== null) return { kind: "subcategory", subcategoryKey: subcategory[1]! };
  const topic = TOPIC_ROUTE.exec(pathname);
  if (topic !== null) return { kind: "topic", topicKey: topic[1]! };
  const finding = PUBLICATION_ROUTE.exec(pathname);
  if (finding !== null) return { kind: "finding", publicationNumber: finding[1]! };
  const dossier = DOSSIER_ROUTE.exec(pathname);
  if (dossier !== null) return { kind: "dossier", publicNumber: dossier[1]! };
  const report = REPORT_ROUTE.exec(pathname);
  if (report !== null) return { kind: "report", publicId: report[1]! };
  const personClaim = PERSON_DISPUTE_ROUTE.exec(pathname);
  if (personClaim !== null) return { kind: "person-claim", publicationNumber: personClaim[1]! };
  if (!participation) return undefined;
  if (pathname === ATLAS_SIGN_IN_PATH) return { kind: "sign-in" };
  if (pathname === "/atlas/auth/callback") return { kind: "callback" };
  if (pathname === "/atlas/auth/logout") return { kind: "sign-out" };
  if (pathname === "/atlas/auth/logout-everywhere") return { kind: "sign-out-everywhere" };
  if (pathname === "/atlas/account/keep-failed-searches") return { kind: "keep-failed-searches" };
  if (pathname === "/atlas/account/reader-pair") return { kind: "reader-pair" };
  if (pathname === "/atlas/account/reader-revoke") return { kind: "reader-revoke" };
  if (pathname === "/atlas/account/keep-full-call-log") return { kind: "keep-full-call-log" };
  if (pathname === PREFERENCES_PATH) return { kind: "preferences-save" };
  if (pathname === PREFERENCES_PATH+"/clear") return { kind: "preferences-clear" };
  if (pathname === PREFERENCES_PATH+"/time") return { kind: "preferences-time" };
  if (pathname === "/atlas/account/conversation-learning") return { kind: "conversation-learning" };
  if (pathname === PRIVACY_PATH) return { kind: "research-privacy" };
  if (pathname === PREVIEW_PATH) return { kind: "research-preview" };
  if (pathname === SELECTION_PATH) return { kind: "research-select" };
  if (pathname === `${RECORD_PATH}/preference`) return { kind: "record-preference" };
  if (pathname === RECORD_ALL_DOWNLOAD_PATH) return { kind: "record-download", groupId: "all" };
  if (pathname === `${RECORD_PATH}/delete-all`) return { kind: "record-delete-all" };
  const record = /^\/atlas\/account\/research-record\/([a-f0-9]{64}|ungrouped)(?:\/(download|delete))?$/u.exec(pathname);
  if (record) {
    const kind = record[2] === "download" ? "record-download" : record[2] === "delete" ? "record-delete" : "record-steps";
    return { kind, groupId: record[1]! };
  }
  if (pathname === "/atlas/account/name") return { kind: "rename" };
  if (pathname === "/atlas/account/delete") return { kind: "forget" };
  if (pathname === ACCOUNT_PATH) return { kind: "account" };
  if (pathname === "/atlas/account/comments") return { kind: "own-comments" };
  if (pathname === PRIVATE_PAGES_PATH) return { kind: "private-pages" };
  if (pathname === SHARE_PATH) return { kind: "share" };
  if (pathname === OWN_REPORTS_PATH) return { kind: "own-reports" };
  const answer = REPORT_ANSWER_ROUTE.exec(pathname);
  if (answer !== null) return { kind: "report-answer", publicId: answer[1]! };
  const takeDown = TAKE_DOWN_ROUTE.exec(pathname);
  if (takeDown !== null) return { kind: "take-down-report", publicId: takeDown[1]! };
  const findingForm = FINDING_FORM_ROUTE.exec(pathname);
  if (findingForm !== null) {
    return findingForm[2] === "vote" ? { kind: "vote", publicationNumber: findingForm[1]! }
      : { kind: "comment", publicationNumber: findingForm[1]! };
  }
  const commentForm = COMMENT_FORM_ROUTE.exec(pathname);
  if (commentForm !== null) {
    return commentForm[2] === "delete" ? { kind: "delete-comment", publicId: commentForm[1]! }
      : { kind: "report-comment", publicId: commentForm[1]! };
  }
  return undefined;
}

/**
 * The search index (page-data.ts): what every search matches against, so that searches neither read every publication
 * nor fold its text again. It holds the public text the pages show, never a query. Kept for ttlMs while it takes at most
 * maxBytes (a larger Atlas is read afresh for each search); one load at a time; clear() drops it, and a load that began
 * before it is not kept.
 */
export class AtlasSearchIndexCache {
  private kept: { index: AtlasSearchIndex; expiresAt: number } | undefined;
  private pending: Promise<AtlasSearchIndex> | undefined;
  private generation = 0;

  constructor(private readonly options: { ttlMs: number; maxBytes: number; now?: () => number }) {}

  clear(): void {
    this.generation += 1;
    this.kept = undefined;
    this.pending = undefined;
  }

  async get(load: () => Promise<AtlasSearchIndex>): Promise<AtlasSearchIndex> {
    const now = (this.options.now ?? Date.now)();
    if (this.kept !== undefined && this.kept.expiresAt > now) return this.kept.index;
    this.kept = undefined;
    if (this.pending !== undefined) return await this.pending;
    const generation = this.generation;
    const loading = load().then((index) => {
      if (generation === this.generation && index.bytes <= this.options.maxBytes) {
        this.kept = { index, expiresAt: (this.options.now ?? Date.now)() + this.options.ttlMs };
      }
      return index;
    }).finally(() => {
      if (this.pending === loading) this.pending = undefined;
    });
    this.pending = loading;
    return await loading;
  }
}

export interface RenderedAtlasPage {
  status: 200 | 403 | 404 | 422 | 503;
  html: string;
}

interface CachedAtlasPage extends RenderedAtlasPage {
  bytes: number;
  expiresAt: number;
}

/**
 * Rendered pages by path, for ttlMs; at most maxEntries pages and maxBytes in all, the least recently used dropped
 * first, and only pages that answered 200. One render per path at a time; clear() drops everything, and a render that
 * began before it is not kept.
 */
export class AtlasPageCache {
  private readonly entries = new Map<string, CachedAtlasPage>();
  private readonly pending = new Map<string, Promise<RenderedAtlasPage>>();
  private generation = 0;
  private totalBytes = 0;

  constructor(private readonly options: {
    ttlMs: number;
    maxEntries: number;
    maxBytes: number;
    now?: () => number;
  }) {}

  get size(): number {
    return this.entries.size;
  }

  get bytes(): number {
    return this.totalBytes;
  }

  clear(): void {
    this.generation += 1;
    this.entries.clear();
    this.pending.clear();
    this.totalBytes = 0;
  }

  async get(key: string, render: () => Promise<RenderedAtlasPage>): Promise<RenderedAtlasPage> {
    const now = (this.options.now ?? Date.now)();
    const hit = this.entries.get(key);
    if (hit !== undefined) {
      this.remove(key);
      if (hit.expiresAt > now) {
        this.insert(key, hit);
        return { status: hit.status, html: hit.html };
      }
    }
    const waiting = this.pending.get(key);
    if (waiting !== undefined) return await waiting;
    const generation = this.generation;
    const rendering = render().then((page) => {
      // Only a page that answered 200 is kept, so requests for missing paths cannot crowd real pages out.
      if (generation === this.generation && page.status === 200) {
        const bytes = Buffer.byteLength(page.html, "utf8");
        if (bytes <= this.options.maxBytes) {
          this.insert(key, { ...page, bytes, expiresAt: (this.options.now ?? Date.now)() + this.options.ttlMs });
        }
      }
      return page;
    }).finally(() => {
      if (this.pending.get(key) === rendering) this.pending.delete(key);
    });
    this.pending.set(key, rendering);
    return await rendering;
  }

  private insert(key: string, page: CachedAtlasPage): void {
    this.entries.set(key, page);
    this.totalBytes += page.bytes;
    while (this.entries.size > this.options.maxEntries || this.totalBytes > this.options.maxBytes) {
      const oldest = this.entries.keys().next().value as string | undefined;
      if (oldest === undefined) break;
      this.remove(oldest);
    }
  }

  private remove(key: string): void {
    const page = this.entries.get(key);
    if (page === undefined) return;
    this.entries.delete(key);
    this.totalBytes -= page.bytes;
  }
}

export interface AtlasPagesDispatchOptions {
  pathname: string;
  clientIp: string;
  requestLimits?: {
    authentication(): (() => void) | undefined;
    account(key: string): { admission: Admission; confirmedFree: boolean };
    public(key: string): Admission;
  };
}

export interface AtlasPagesHandler {
  learningControlsConfigured?: boolean;
  /** Answers an /atlas path, and returns whether it did. */
  dispatch(request: IncomingMessage, response: ServerResponse, options: AtlasPagesDispatchOptions): Promise<boolean>;
  /** Answers 404, with the pages' headers, a raw /atlas target the server refuses before routing. */
  refuseTarget(request: IncomingMessage, response: ServerResponse): boolean;
}

/** Votes and comments (section 4E): on only when every part is configured, sign-in included. */
export interface AtlasParticipationRuntime {
  settings: AtlasParticipationSettings;
  /** The access role's participation functions. */
  store: AtlasParticipationStore;
  /** The access role's report functions (owner answer 229a); without them the form and answers are not offered. */
  reports?: AtlasReportStore;
  signIn: AtlasSignInSettings;
  /** Each limit's bucket; ATLAS_PARTICIPATION_LIMITS by default. */
  limiters?: Partial<Record<keyof typeof ATLAS_PARTICIPATION_LIMITS, TokenBucketLimiter>>;
  /** What the account page lists the signed-in reader's AskRigor features with; without it, it lists none. */
  features?: AtlasFeaturesRuntime;
  failedSearches?: {
    read(accountKey: string): Promise<boolean | undefined>;
    write(accountKey: string, enabled: boolean): Promise<boolean>;
  };
  readerCommand?: ResearchDossierStore["readerCommand"];
  readerAvailable?: boolean;
  fullCallLog?: AtlasParticipationRuntime["failedSearches"];
  preferences?: {
    service: Pick<ResearchContributorAccessService, "readAnswerPreferences" | "saveAnswerPreferences" |
      "clearAnswerPreferences" | "setCheckBackMinutesByKey" | "activeAccountByKey">;
    enabled(accountKey:string):boolean;
  };
  privacyChoiceRevision?: (key: string) => Promise<string | undefined>;
  conversationLearning?: { available?(key: string): boolean; read(key: string): Promise<boolean | undefined>; write(key: string, enabled: boolean, expected?: boolean, revision?: string): Promise<boolean> };
  researchPrivacy?: {
    read: ResearchContributorAccessService["storedResearchPrivacy"];
    write: ResearchContributorAccessService["setResearchPrivacy"];
  };
  researchRecord?: AtlasResearchRecord;
  /** The owner's private page; without it, no one is the owner, and the page answers every signed-in reader 404. */
  owner?: AtlasOwnerRuntime;
}

/** Who the owner is on the Atlas, and what the owner's private page reads (owner-pages.ts). */
export interface AtlasOwnerRuntime {
  /** The participant keys of the subjects the owner signs in with (participantKeyFor of each). */
  participantKeys: ReadonlySet<string>;
  /** The private comment maps file on the server (ASKRIGOR_PRIVATE_COMMENT_MAPS_FILE), read for each request; or none. */
  commentMapsFile?: string;
}

export interface CreateAtlasPagesHandlerOptions {
  /** Disabled unless the dedicated encrypted handoff and Ed25519 issuer are configured. */
  infoaccessAccountLink?: { key: Buffer; issuer: KeyObject };

  /**
   * Atlas Release B, while the mark is on (ASKRIGOR_ATLAS_PERSON_MARK): where disputes about a named person go, through
   * the review role's functions. Without it the correction route answers 404; without its store, disputes answer 503.
   */
  personClaims?: { store?: AtlasPersonClaimStore };
  /** ASKRIGOR_ATLAS_PAGES=enabled. */
  enabled: boolean;
  /** ASKRIGOR_ATLAS_RESEARCH_REQUESTS=enabled. */
  researchRequests?: boolean;
  requestStore?: AtlasResearchRequestStore;
  requestModeration?: AtlasResearchRequestModeration;
  requestsPlugin?: boolean;
  requestsReadOnly?: boolean;
  /**
   * ASKRIGOR_ATLAS_READER_PAGES=enabled (the owner's direction 350a, 18 Nov 2026; 1 Dec 2026): findings are listed by
   * their reader texts' takeaways, a finding's page leads with it at a glance, and topic pages link the sites that track
   * their research. Off, the pages are as before.
   */
  readerPages?: boolean;
  /** ASKRIGOR_ATLAS_TRADITIONS=enabled, and only with the reader layout. */
  traditions?: boolean;
  /**
   * Where readers reach the pages (ASKRIGOR_ATLAS_PUBLIC_ORIGIN, https://askrigor.com by default): a request whose Host
   * is its host came through the apex site's proxy, whose X-AskRigor-Client-IP gives the reader's address. Null when it
   * is not usable: then no forwarded address is believed.
   */
  publicOrigin?: string | null;
  /**
   * The secret the apex site's Caddy sends in X-AskRigor-Proxy-Secret (ASKRIGOR_ATLAS_PROXY_SECRET): without it, or
   * when a request's header does not match it, no forwarded address is believed.
   */
  proxySecret?: string | null;
  /** What the pages read; undefined while enabled means they are not configured, and answer 503. */
  source?: AtlasPageSource;
  rateLimiter?: TokenBucketLimiter;
  /** The signal that drops the caches; the process's own by default. */
  signal?: AtlasChangeSignal;
  cache?: Partial<typeof ATLAS_PAGE_CACHE_LIMITS>;
  searchIndex?: Partial<typeof ATLAS_SEARCH_INDEX_LIMITS>;
  now?: () => number;
  /** Votes, comments and sign-in (ASKRIGOR_ATLAS_PARTICIPATION=enabled); without them only GET search forms show. */
  participation?: AtlasParticipationRuntime;
  /** The public user count (ASKRIGOR_PUBLIC_USER_COUNTS); without it, as when it is off. */
  userCounts?: PublicUserCounts;
  /**
   * AskRigor#477 stage 2: the research dossiers' shown copies (ASKRIGOR_PUBLIC_DOSSIERS=enabled), read through the
   * reader role's two views; without them no page shows a dossier and /atlas/dossiers/ answers 404.
   */
  dossiers?: PublicDossierPageSource;
}

function setPageHeaders(response: ServerResponse): void {
  for (const [name, value] of Object.entries(ATLAS_PAGE_HEADERS)) response.setHeader(name, value);
}

function write(
  response: ServerResponse,
  status: number,
  contentType: string,
  body: string,
  extra: Record<string, string> = {},
  cookies: readonly string[] = [],
): void {
  setPageHeaders(response);
  if (cookies.length > 0) response.setHeader("set-cookie", [...cookies]);
  response.writeHead(status, {
    "content-type": contentType,
    "cache-control": "no-cache",
    ...extra,
  });
  response.end(body);
}

/** What a response for one reader carries: no cache, the browser's own or a shared one, keeps it. */
const PRIVATE = "private, no-store";

/** Only the direct pending-finding renderer returns 503; never cache that temporary response. */
function writeRenderedPage(response: ServerResponse, page: RenderedAtlasPage, extra: Record<string, string> = {},
  cookies: readonly string[] = []): void {
  write(response, page.status, HTML, page.html, page.status === 503
    ? { ...extra, "retry-after": "300", "cache-control": PRIVATE } : extra, cookies);
}

/** A redirect, never cached: 303 after a form or a sign-in, 302 to the tenant's sign-in. */
function redirect(response: ServerResponse, status: 302 | 303, location: string, cookies: readonly string[] = []): void {
  write(response, status, TEXT, "", { location, "cache-control": PRIVATE }, cookies);
}

/** The used sign-ins, kept until their 10 minutes are over, so a callback is taken once. */
const USED_SIGN_INS_MAX = 10_000;

const HTML = "text/html; charset=utf-8";
const SVG = "image/svg+xml; charset=utf-8";
const TEXT = "text/plain; charset=utf-8";

/** A GET or HEAD carries no body; one that declares a body is refused before it is read. */
function declaresBody(request: IncomingMessage): boolean {
  const length = request.headers["content-length"];
  return request.headers["transfer-encoding"] !== undefined || (length !== undefined && length !== "0");
}

/** The lines a page shows after a form, by the done= its redirect carries. */
const NOTICES: Readonly<Record<string, string>> = {
  "signed-in": "You are signed in: you can vote and comment.",
  "signed-out": "You are signed out.",
  "signed-out-everywhere": "You are signed out of the Atlas everywhere: in every browser where you were signed in.",
  voted: "Your vote is saved.",
  "vote-cleared": "Your vote is withdrawn.",
  commented: "Your comment is posted.",
  deleted: "Your comment is deleted.",
  reported: "Thank you: the comment is reported to AskRigor's owner.",
  renamed: "Your display name is saved.",
  "failed-searches-saved": "Your failed-search preference is saved.",
  "record-paused": "Recording is off. You can keep your saved steps or delete them below.",
  "record-saved": "Your research record preference is saved.",
  "record-deleted": "The selected research steps have been deleted.",
  "record-cleared": "Your saved research record has been deleted.",
  "reader-paired": "Code confirmed. Keep the helper running until it confirms pairing.",
  "reader-revoked": "Reader access revoked. Waiting copies have been erased.",
  "full-call-log-saved": "Your full call log preference is saved.",
  "preferences-saved": "Your answer preferences are saved.",
  "preferences-cleared": "Cleared. AskRigor will use the defaults.",
  "preferences-time-saved": "Your check-back time is saved.",
  "conversation-learning-saved": "Your conversation learning choice is saved.",
  "research-privacy-saved": "Your research privacy level is saved.",
  forgotten: "Everything you held in the Atlas is deleted: your votes, your comments and your reports.",
  "forgotten-record-kept": "Your votes, comments and reports have been deleted. Your saved research record stays in your account.",
  "forgotten-with-record": "Your votes, comments, reports and saved research record have been deleted.",
  answered: "Your answer is saved.",
  "answer-cleared": "Your answer is taken back.",
  "taken-down": "Your report is taken down and deleted.",
};

const queryOf = (request: IncomingMessage) => new URL(request.url ?? "/", "http://atlas.invalid").searchParams;

/**
 * A page's cursor, ?before=C-1234: only a comment's public id, as its number. One that does not parse, or is past the
 * numbers a page can read, is ignored: the page shows the newest comments.
 */
export function commentCursor(value: string | null): number | undefined {
  return cursorOf(value, "C");
}

/** The own page's votes cursor, ?votes=P-1234: only a publication's number, read as commentCursor reads a comment's. */
export function voteCursor(value: string | null): number | undefined {
  return cursorOf(value, "P");
}

function cursorOf(value: string | null, prefix: "C" | "P"): number | undefined {
  const match = value === null ? null : new RegExp(`^${prefix}-([1-9][0-9]{3,15})$`, "u").exec(value);
  const number = match === null ? undefined : Number(match[1]);
  return number !== undefined && Number.isSafeInteger(number) ? number : undefined;
}

const publicationCursor = (query: URLSearchParams): string | undefined => {
  const number = voteCursor(query.get("before"));
  return number === undefined ? undefined : `P-${number}`;
};

/** A search's results page, from 1 to ATLAS_SEARCH_MAX_PAGE; anything else is the first. */
const searchPage = (query: URLSearchParams): number => {
  const match = /^[1-9][0-9]{0,2}$/u.exec(query.get("page") ?? "");
  const page = match === null ? 1 : Number(match[0]);
  return page <= ATLAS_SEARCH_MAX_PAGE ? page : 1;
};

/** The notice a page's done= names, or null: only a notice's own name, never an object's property. */
const noticeOf = (done: string) => Object.hasOwn(NOTICES, done) ? NOTICES[done]! : null;

/**
 * The reader's address: the apex proxy's X-AskRigor-Client-IP on a request that carries the proxy's secret and whose
 * Host is the public origin's host, else the address the server resolved for the connection.
 */
export function atlasReaderAddress(request: IncomingMessage, publicHost: string | null, connectionAddress: string,
  proxySecret: string | null = null): string {
  const host = request.headers.host;
  const forwarded = request.headers[ATLAS_CLIENT_IP_HEADER];
  if (proxySecret !== null && sameSecret(request.headers[ATLAS_PROXY_SECRET_HEADER], proxySecret) && publicHost !== null &&
    typeof host === "string" && host.toLowerCase() === publicHost && typeof forwarded === "string") {
    const address = normalizeClientIp(forwarded);
    if (address !== undefined) return address;
  }
  return connectionAddress;
}

/** The proxy's secret, as the other secrets: 32 random bytes in canonical base64url, else none. */
const proxySecretFrom = (env: NodeJS.ProcessEnv): string | null =>
  secretFromBase64Url(env.ASKRIGOR_ATLAS_PROXY_SECRET) === undefined ? null : env.ASKRIGOR_ATLAS_PROXY_SECRET!.trim();

/** atlasReaderAddress by the pages' own settings, for a route under /atlas that the pages' handler doesn't serve. */
export function atlasReaderAddressFromEnv(request: IncomingMessage, connectionAddress: string,
  env: NodeJS.ProcessEnv = process.env): string {
  return atlasReaderAddress(request, hostOf(publicOriginFrom(env.ASKRIGOR_ATLAS_PUBLIC_ORIGIN) ?? null), connectionAddress,
    proxySecretFrom(env));
}

/** Whether a header holds exactly the secret, compared in constant time. */
function sameSecret(header: string | string[] | undefined, secret: string): boolean {
  if (typeof header !== "string") return false;
  const left = Buffer.from(header, "utf8");
  const right = Buffer.from(secret, "utf8");
  return left.byteLength === right.byteLength && timingSafeEqual(left, right);
}

function hostOf(origin: string | null | undefined): string | null {
  if (origin === null) return null;
  try {
    return new URL(origin ?? "https://askrigor.com").host.toLowerCase();
  } catch {
    return null;
  }
}

export function createAtlasPagesHandler(options: CreateAtlasPagesHandlerOptions): AtlasPagesHandler {
  // ASKRIGOR_ATLAS_READER_PAGES: each listed or shown finding carries its reader text; off, every model is as loaded.
  const readerModel = <T,>(model: T): T => options.readerPages === true ? withReaderTexts(model) : model;
  const readerLayout = <T extends object>(model: T): T & { readerLayout?: boolean } =>
    options.readerPages === true ? { ...withReaderTexts(model), readerLayout: true } : model;
  const researchRequests = options.researchRequests === true;
  const traditions = options.readerPages === true && options.traditions === true;
  // Standalone handlers use the same anonymous policy, independently of connector admission.
  const rateLimiter = options.rateLimiter ?? createTokenBucketLimiter(PUBLIC_RATE_LIMIT);
  const publicConcurrencyLimiter = createConcurrencyLimiter(PUBLIC_MCP_CONCURRENCY_LIMIT);
  const publicHost = hostOf(options.publicOrigin);
  const proxySecret = options.proxySecret ?? null;
  const cache = new AtlasPageCache({ ...ATLAS_PAGE_CACHE_LIMITS, ...options.cache, now: options.now });
  const traditionCache = new AtlasTraditionCatalogCache(options.now);
  const getTraditionCatalog = (source: AtlasPageSource) => traditionCache.get(() => loadTraditionCatalog(source)).catch(() => undefined);
  const searchIndex = new AtlasSearchIndexCache({ ...ATLAS_SEARCH_INDEX_LIMITS, ...options.searchIndex, now: options.now });
  if (options.enabled) {
    (options.signal ?? atlasChanges).subscribe(() => {
      cache.clear();
      searchIndex.clear();
      traditionCache.clear();
    });
  }
  const participation = options.participation;
  const limiter = (name: keyof typeof ATLAS_PARTICIPATION_LIMITS) => participation?.limiters?.[name] ??
    createTokenBucketLimiter({ ...ATLAS_PARTICIPATION_LIMITS[name], maxKeys: 10_000, idleTtlMs: 2 * 60 * 60_000 });
  const limits = {
    comments: limiter("comments"),
    votes: limiter("votes"),
    reports: limiter("reports"),
    names: limiter("names"),
  };
  const clock = () => options.now === undefined ? new Date() : new Date(options.now());
  const reportSalt = new AtlasReportSalt();
  const usedSignIns = new Map<string, number>();
  const clearSession = cookieHeader(ATLAS_SESSION_COOKIE, "", 0);
  /** Where signing in starts: always the public origin, whose callback and cookies the sign-in uses. */
  const signInHref = (settings: AtlasParticipationSettings, returnPath: string) =>
    `${settings.publicOrigin}${ATLAS_SIGN_IN_PATH}?return=${encodeURIComponent(returnPath)}`;

  const signedOutReader = (path: string): AtlasPageReader | undefined => participation === undefined ? undefined : {
    signInHref: signInHref(participation.settings, path), viewer: null,
  };

  /** A stored name is untrusted and must pass the same last check as a comment's name. */
  const shownName = (name: string | null) => name === null ? null : passesPageGuard(name) ? name : "";

  /** Whether a current session is the owner's: its participant key is one of the owner's (participantKeyFor). */
  const isOwner = (session: AtlasSession | undefined) => session !== undefined &&
    participation?.owner?.participantKeys.has(session.participantKey) === true;

  const readerFor = async (runtime: AtlasParticipationRuntime, path: string, session: AtlasSession | undefined,
    done = ""): Promise<AtlasPageReader> => ({
    signInHref: signInHref(runtime.settings, path),
    viewer: session === undefined ? null : {
      displayName: shownName((await runtime.store.inspectParticipant(session.participantKey))?.displayName ?? null),
      // Only the signed-in owner's header links the private page; a signed-in page is never cached.
      ...(isOwner(session) ? { owner: true } : {}),
    },
    notice: noticeOf(done),
    tenantSignOutHref: session === undefined && (done === "signed-out" || done === "signed-out-everywhere")
      ? tenantSignOutUrl(runtime.settings, runtime.signIn) : null,
  });

  /** Every rendered page passes the last check: no script, no card reference, no YouTube link. */
  const checked = (page: RenderedAtlasPage): RenderedAtlasPage => {
    if (atlasPageProblems(page.html).length > 0) throw new Error("ATLAS_PAGE_REFUSED");
    return page;
  };

  /** The user count's view: off without a count, and unavailable when the count itself fails, never a failed page. */
  const userCountsView = async (): Promise<UserCountsView> => {
    if (options.userCounts === undefined) return { state: "off" };
    try {
      return await options.userCounts.view();
    } catch {
      return { state: "unavailable" };
    }
  };

  /** What a finding page's votes and comments render with, for the viewer and the moment. */
  const participationView = (model: AtlasFindingModel, session: AtlasSession | undefined, now: Date,
    extras: { notice?: string | null; signedOut?: boolean; error?: string | null;
      draft?: { body: string; displayName: string } | null }):
    AtlasFindingParticipationView | undefined => {
    if (participation === undefined || model.participation === null) return undefined;
    const settings = participation.settings;
    const raw = model.participation;
    const publicationNumber = model.finding.publicationNumber;
    const own = new Set(raw.viewer?.ownComments ?? []);
    const token = (purpose: string) => csrfToken(settings, session!, purpose);
    // No one's row can stop a page: a comment or a name the last check would refuse is left out, and a draft that holds
    // one is not written back.
    const viewerName = raw.viewer?.displayName ?? null;
    const draft = extras.draft ?? null;
    // Newest first, as much as the page's byte cap allows (always one); the rest is a link to older comments.
    const shown = raw.comments.filter((comment) => passesPageGuard(comment.body) && passesPageGuard(comment.displayName));
    const fitting: typeof shown = [];
    let bytes = 0;
    for (const comment of shown) {
      bytes += Buffer.byteLength(escapeHtml(comment.body), "utf8") + Buffer.byteLength(escapeHtml(comment.displayName), "utf8");
      if (fitting.length > 0 && bytes > ATLAS_COMMENT_PAGE_BYTES) break;
      fitting.push(comment);
    }
    // The cursor is the last comment read, shown or left out, so the next page starts after it.
    const last = fitting.length < shown.length ? fitting.at(-1) : raw.comments.at(-1);
    const olderHref = (fitting.length < shown.length || raw.more) && last !== undefined
      ? `${findingPath(publicationNumber)}?before=${last.publicId}` : null;
    return {
      totals: { agree: raw.agree, disagree: raw.disagree },
      comments: fitting
        .map((comment) => ({
          ...comment,
          reportToken: session === undefined ? reportToken(settings, comment.publicId, now)
            : token(`report:${comment.publicId}`),
          deleteToken: session !== undefined && own.has(comment.publicId) ? token(`delete:${comment.publicId}`) : null,
        })),
      viewer: session === undefined ? null : {
        displayName: shownName(viewerName),
        stopped: raw.viewer?.stopped ?? false,
        vote: raw.viewer?.vote ?? null,
        tokens: {
          vote: token(`vote:${publicationNumber}`),
          comment: token(`comment:${publicationNumber}`),
        },
      },
      signInHref: signInHref(settings, findingPath(publicationNumber)),
      notice: extras.notice ?? null,
      tenantSignOutHref: extras.signedOut === true ? tenantSignOutUrl(settings, participation.signIn) : null,
      error: extras.error ?? null,
      draft: draft === null ? null : {
        body: passesPageGuard(draft.body) ? draft.body : "",
        displayName: passesPageGuard(draft.displayName) ? draft.displayName : "",
      },
      olderHref,
    };
  };

  /** A finding page, with the viewer's votes and comments and the page's notice or refusal. */
  const findingPage = async (source: AtlasPageSource, publicationNumber: string, session: AtlasSession | undefined,
    now: Date, extras: { status?: 200 | 403 | 422; notice?: string | null; signedOut?: boolean; error?: string | null;
      draft?: { body: string; displayName: string } | null; before?: number } = {}): Promise<RenderedAtlasPage> => {
    // Load outside the detail's transaction (also safe with a one-connection pool). The target's
    // current binding is then checked inside the detail read; old cached labels cannot relabel it.
    const catalog = traditions ? await getTraditionCatalog(source) : undefined;
    const { model, pending, traditions: detailTraditions } = await loadAtlasFindingPage(source, publicationNumber, {
      ...(catalog === undefined ? {} : { readTraditions: (reads: AtlasPageReads) => catalogForFinding(reads, catalog, publicationNumber) }),
      now, includePlacement: options.readerPages === true, includeTags: options.readerPages === true, checkPending: extras.status === undefined,
      ...(participation === undefined ? {} : { participation: { participantKey: session?.participantKey ?? null,
        ...(extras.before === undefined ? {} : { before: extras.before }) } }),
    });
    const traditionContext = atlasTraditionsContext.getStore();
    if (traditionContext !== undefined) traditionContext.catalog = detailTraditions;
    if (pending === true) return checked({ status: 503, html: renderAtlasFindingUpdating() });
    if (model === undefined) return checked({ status: 404, html: renderAtlasNotFound(participation === undefined ? undefined
      : await readerFor(participation, findingPath(publicationNumber), session)) });
    const view = participationView(model, session, now, extras);
    const reader = signedOutReader(findingPath(publicationNumber));
    if (reader !== undefined && view?.viewer) {
      reader.viewer = { displayName: view.viewer.displayName, ...(isOwner(session) ? { owner: true } : {}) };
    }
    return checked({ status: extras.status ?? 200, html: renderAtlasFinding(readerLayout(model), view, reader) });
  };

  /** A published report's page (owner answer 229a): the answer form for a signed-in reader, the sign-in link otherwise. */
  const reportPage = async (source: AtlasPageSource, publicId: string, session: AtlasSession | undefined, done = ""):
    Promise<RenderedAtlasPage> => {
    const path = reportPath(publicId);
    const [report, placements] = await source.read(async (reads) =>
      [await reads.readReport(publicId, session?.participantKey ?? null),
        await reads.listPlacements(options.readerPages === true ? { alsoIn: true, items: [publicId] } : undefined)] as const);
    const reader = participation === undefined ? undefined
      : session === undefined ? signedOutReader(path) : await readerFor(participation, path, session, done);
    // A report with a text a page would refuse is left out, as on the lists (the review of #422, fourth round).
    if (report === null || !reportShowable(report)) return checked({ status: 404, html: renderAtlasNotFound(reader) });
    const placed = placements.find(({ itemNumber }) => itemNumber === publicId);
    const readerPlacement = options.readerPages === true
      ? atlasReaderPlacement([publicId], new Map(placements.map((row) => [row.itemNumber, row]))) : undefined;
    const subcategory = placed?.categoryKey === HEALTH.key
      ? HEALTH.subcategories.find(({ key }) => key === placed.subcategoryKey) ?? null : null;
    const placeView = options.readerPages === true ? { readerPlacement } : { subcategory };
    const answersOn = participation?.reports !== undefined;
    const view = !answersOn ? placeView
      : session === undefined ? { ...placeView, signInHref: signInHref(participation!.settings, path) }
        : { ...placeView, viewer: { csrf: csrfToken(participation!.settings, session, `answer:${publicId}`),
          own: report.viewer?.own ?? false, answer: report.viewer?.answer ?? null } };
    return checked({ status: 200, html: renderAtlasReport(report, view, reader) });
  };

  /**
   * A card topic's label, for a dossier's related-topic link: the label its first listed finding carries, or undefined
   * when no list shows a finding on it.
   */
  const cardTopicLabel = (source: AtlasPageSource) => async (key: string): Promise<string | undefined> =>
    await source.read(async (reads) => {
      const [first] = await reads.listPublications({ topicKey: key, limit: 1 });
      return first?.published?.topic?.key === key ? first.published.topic.label : undefined;
    });

  const render = async (route: Extract<AtlasRoute, { kind: "home" | "changes" | "topic" | "finding" | "findings" | "challenges" |
    "topics" | "health" | "traditions" | "tradition" | "society-and-history" | "subcategory" | "map" | "comment-maps" | "research-requests" | "report" | "dossier" }>, source: AtlasPageSource,
  reader?: AtlasPageReader): Promise<RenderedAtlasPage> => {
    switch (route.kind) {
      case "research-requests":
        return checked({ status: 200, html: renderAtlasResearchRequests(reader) });
      case "comment-maps":
        // Fixed text: it reads nothing from the source.
        return checked({ status: 200, html: renderAtlasCommentMaps(reader) });
      case "home":
        return checked({ status: 200, html: renderAtlasHome(readerLayout(await loadAtlasHome(source)), reader) });
      case "changes":
        return checked({ status: 200, html: renderAtlasChanges(await loadAtlasChanges(source), reader) });
      case "findings":
        return checked({ status: 200, html: renderAtlasFindings(readerModel(await loadAtlasFindings(source, route)), reader) });
      case "challenges":
        return checked({ status: 200, html: renderAtlasChallenges(readerModel(await loadAtlasChallenges(source,
          route.before === undefined ? {} : { before: route.before })), reader) });
      case "topics": {
        const model = await loadAtlasTopics(source);
        // AskRigor#477 stage 2 (Codex's re-review): the topics that research dossiers show join the findings' own, as one
        // list in the order of their labels (Codex's third review), a page at a time after a label and key and within
        // the whole page's size.
        if (options.dossiers !== undefined) {
          const index = await loadDossierTopicIndex(options.dossiers, model.topics, route.after);
          if (route.after !== undefined && index.topics.length === 0) {
            return checked({ status: 404, html: renderAtlasNotFound(reader) });
          }
          const { page: fitted } = fitDossierEntries((count) => renderAtlasTopics({ ...model,
            topics: index.topics.slice(0, count) }, reader, { ...(route.after === undefined ? {} : { after: route.after }),
            ...(count < index.topics.length || index.more ? { next: index.topics[count - 1]! } : {}) }),
          index.topics.length);
          return checked({ status: 200, html: fitted });
        }
        return checked({ status: 200, html: renderAtlasTopics(model, reader) });
      }
      case "traditions":
      case "tradition": {
        const catalog=atlasTraditionsContext.getStore()?.catalog;
        if (catalog===undefined) return checked({status:503,html:renderAtlasUnavailable(reader)});
        const html=route.kind==="traditions" ? (catalog.sections.length ? renderAtlasTraditions(catalog,reader) : undefined)
          : renderAtlasTradition(catalog,route.key,reader);
        return checked(html===undefined ? {status:404,html:renderAtlasNotFound(reader)} : {status:200,html});
      }
      case "health":
        return checked({ status: 200, html: renderAtlasHealth(await loadAtlasHealth(source, options.readerPages === true), reader) });
      case "society-and-history":
      case "subcategory": {
        const model = route.kind === "society-and-history"
          ? await loadAtlasSubcategory(source, SOCIETY_AND_HISTORY.key, true, SOCIETY_AND_HISTORY)
          : await loadAtlasSubcategory(source, route.subcategoryKey, options.readerPages === true);
        return checked(model === undefined ? { status: 404, html: renderAtlasNotFound(reader) }
          : { status: 200, html: renderAtlasSubcategory(readerModel(model), reader) });
      }
      case "map":
        return checked({ status: 200, html: renderAtlasMap(readerModel(await loadAtlasMap(source, clock())), reader) });
      case "topic": {
        // AskRigor#477 stage 2: a later page of the topic's research dossiers is theirs alone (Codex's review, 8).
        if (route.page !== undefined && route.page > 1) {
          const later = options.dossiers === undefined ? undefined
            : await loadDossierTopic(options.dossiers, route.topicKey, cardTopicLabel(source), route.page);
          return checked(later === undefined ? { status: 404, html: renderAtlasNotFound(reader) }
            : { status: 200, html: fitDossierPage((size) => renderDossierTopicPage(later, reader, size)) });
        }
        const loaded = await loadAtlasTopic(source, route.topicKey);
        const model = loaded === undefined ? undefined : readerLayout(loaded);
        // AskRigor#477 stage 2: the topic's research dossiers lead it, or make its page when no finding has the topic.
        const dossiers = options.dossiers === undefined ? undefined
          : await loadDossierTopic(options.dossiers, route.topicKey, cardTopicLabel(source));
        if (model === undefined) {
          return checked(dossiers === undefined ? { status: 404, html: renderAtlasNotFound(reader) }
            : { status: 200, html: fitDossierPage((size) => renderDossierTopicPage(dossiers, reader, size)) });
        }
        if (dossiers === undefined) return checked({ status: 200, html: renderAtlasTopic(model, reader) });
        // The whole page within its size, the card findings' part included (Codex's re-review of stage 2).
        return checked({ status: 200, html: fitDossierPage((size) => renderAtlasTopic(model, reader, {
          section: dossierTopicSection(dossiers, size), anyChecked: dossiers.dossiers.some(({ copy }) => copy.accepted) })) });
      }
      case "dossier": {
        const model = options.dossiers === undefined ? undefined
          : await loadDossierPage(options.dossiers, route.publicNumber, cardTopicLabel(source));
        return checked(model === undefined ? { status: 404, html: renderAtlasNotFound(reader) }
          : { status: 200, html: fitDossierPage((size) => renderDossierPage(model, reader, size)) });
      }
      case "finding":
        return await findingPage(source, route.publicationNumber, undefined, clock());
      case "report":
        return await reportPage(source, route.publicId, undefined);
    }
  };

  /** A form or sign-in that cannot go ahead: a short page with the way back, or on. */
  const messageFor = (reader?: AtlasPageReader) => (response: ServerResponse, status: number, title: string, text: string, back: string,
    cookies: readonly string[] = [], linkText = "Go back") => {
    write(response, status, HTML, renderAtlasMessage(title, text, { href: back, text: linkText }, reader), {
      "cache-control": PRIVATE,
      vary: "Cookie",
    }, cookies);
  };

  /**
   * The session a request carries, if it is current: not ended since by signing out everywhere or deleting everything.
   * When the store cannot say, a page is read as by a reader who is not signed in (no forms, the cookie kept), and a
   * form fails safe: the error reaches the dispatcher, which answers 503 having changed nothing.
   */
  // A request authenticated for the account limiter uses that same verified session for routing.
  const admittedSessions = new WeakMap<IncomingMessage, { session: AtlasSession | undefined; clear: string[] }>();
  const currentSession = async (request: IncomingMessage, runtime: AtlasParticipationRuntime, now: Date,
    unknown: "read-as-signed-out" | "fail" = "fail"): Promise<{ session: AtlasSession | undefined; clear: string[] }> => {
    const admitted = admittedSessions.get(request);
    if (admitted !== undefined) return admitted;
    const cookie = readCookie(request, ATLAS_SESSION_COOKIE);
    const opened = openSession(runtime.settings, cookie, now);
    let current = false;
    if (opened !== undefined) {
      try {
        current = await runtime.store.sessionCurrent(opened.participantKey, new Date(opened.signedInAt).toISOString(),
          now.toISOString());
      } catch (error) {
        if (unknown === "fail") throw error;
        return { session: undefined, clear: [] };
      }
    }
    const present = typeof request.headers.cookie === "string" && request.headers.cookie.includes(`${ATLAS_SESSION_COOKIE}=`);
    return { session: current ? opened : undefined, clear: !current && present ? [clearSession] : [] };
  };

  /** Error pages also carry the header, without turning a failed session lookup into a failed page. */
  const failureReader = async (request: IncomingMessage, path: string) => {
    let reader = signedOutReader(path);
    let clear: string[] = [];
    if (participation !== undefined) {
      try {
        const current = await currentSession(request, participation, clock(), "read-as-signed-out");
        clear = current.clear;
        reader = await readerFor(participation, path, current.session);
      } catch {
        // A failure response must still be writable when the participation store is unavailable.
      }
    }
    return { reader, clear };
  };

  const failurePage = async (request: IncomingMessage, response: ServerResponse, status: number,
    render: (reader?: AtlasPageReader) => string, extra: Record<string, string> = {}) => {
    const { reader, clear } = await failureReader(request, "/atlas");
    write(response, status, HTML, render(reader), {
      ...(participation === undefined ? {} : { "cache-control": PRIVATE, vary: "Cookie" }), ...extra,
    }, clear);
  };

  /** The rate-limit and outage pages: the plain header, no session lookup, so they add no load. */
  const plainFailure = (response: ServerResponse, status: number, page: string, extra: Record<string, string> = {}) => {
    write(response, status, HTML, page, {
      ...(participation === undefined ? {} : { "cache-control": PRIVATE, vary: "Cookie" }), ...extra,
    });
  };

  const requestMessage = async (request: IncomingMessage, response: ServerResponse, status: number, title: string,
    text: string, back: string, cookies: readonly string[] = [], linkText = "Go back") => {
    const { reader } = await failureReader(request, back);
    messageFor(reader)(response, status, title, text, back, cookies, linkText);
  };

  /** A signed-in reader's own comments: every one of theirs, in any state, each with its delete form. */
  /** "Share what worked for you" (owner answer 229a): the form on GET, the report on POST; signed in, as for comments. */
  const shareRoute = async (request: IncomingMessage, response: ServerResponse, runtime: AtlasParticipationRuntime,
    now: Date) => {
    const { session, clear } = await currentSession(request, runtime, now);
    const reader = await readerFor(runtime, SHARE_PATH, session);
    const message = messageFor(reader);
    const reports = runtime.reports;
    if (reports === undefined) {
      message(response, 503, "Reports aren't open yet", "The Atlas can't take reports here yet. Nothing was sent.", "/atlas",
        clear);
      return;
    }
    if (session === undefined) {
      message(response, 200, "Share what worked for you", "Sign in with your AskRigor account to send a report. Only " +
        "what you write is published, under the name you choose or none.", signInHref(runtime.settings, SHARE_PATH), clear,
        "Sign in with your AskRigor account");
      return;
    }
    const key = session.participantKey;
    const participant = await runtime.store.inspectParticipant(key);
    const csrf = csrfToken(runtime.settings, session, "share");
    const show = (status: number, html: string) =>
      write(response, status, HTML, checked({ status: 200, html }).html, { "cache-control": PRIVATE, vary: "Cookie" }, clear);
    if (request.method !== "POST") {
      show(200, renderAtlasShare({ csrf, displayName: participant?.displayName ?? null }, reader));
      return;
    }
    if (!sameSitePost(request, runtime.settings.publicOrigin)) {
      message(response, 403, "Form refused", "The form did not come from the Atlas pages, so nothing was sent.", SHARE_PATH,
        clear);
      return;
    }
    let form: URLSearchParams;
    try {
      form = await readForm(request);
    } catch (error) {
      if (!(error instanceof AtlasFormError)) throw error;
      write(response, error.status, TEXT, error.status === 408 ? "Request timeout\n" : error.status === 413 ? "Request too large\n" : "Bad request\n",
        { connection: "close", "cache-control": PRIVATE });
      return;
    }
    if (!validCsrfToken(runtime.settings, session, "share", form.get("csrf"))) {
      message(response, 403, "This form has expired", "The page was open too long, or you signed in or out since. Nothing " +
        "was sent: reload the page and try again.", SHARE_PATH, clear);
      return;
    }
    if (participant?.stopped === true) {
      message(response, 403, "Report not sent", "Your account can't send reports to the Atlas.", "/atlas", clear);
      return;
    }
    const draft = reportDraftOf(form);
    const problem = reportDraftProblem(draft);
    if (problem !== undefined) {
      show(422, renderAtlasShare({ csrf, displayName: participant?.displayName ?? null, draft, error: problem }, reader));
      return;
    }
    if (!limits.comments.consume(key)) {
      write(response, 429, HTML, renderAtlasTooManyRequests(undefined, undefined, true), { "retry-after": "60", "cache-control": PRIVATE,
        vary: "Cookie" }, clear);
      return;
    }
    try {
      const publicId = await reports.submitReport(key, "form", reportInputOf(draft), now.toISOString());
      show(200, renderAtlasShareSent(publicId, reader));
    } catch (error) {
      if (!(error instanceof AtlasReportError) || (error.code !== "LIMIT" && error.code !== "INPUT_INVALID")) throw error;
      show(error.code === "LIMIT" ? 429 : 422, renderAtlasShare({ csrf, displayName: participant?.displayName ?? null, draft,
        error: error.code === "LIMIT" ? "You can send five reports a day, and twenty can wait for the check at once. " +
          "Nothing was sent: try again tomorrow." : "The report could not be saved as written. Nothing was sent." }, reader));
    }
  };

  /** A signed-in reader's own reports in every state, each with a take-down button (owner answer 229a). */
  const ownReportsRoute = async (request: IncomingMessage, response: ServerResponse, runtime: AtlasParticipationRuntime,
    source: AtlasPageSource, now: Date) => {
    const { session, clear } = await currentSession(request, runtime, now);
    const reader = await readerFor(runtime, OWN_REPORTS_PATH, session, queryOf(request).get("done") ?? "");
    if (session === undefined) {
      messageFor(reader)(response, 200, "Your reports", "Sign in to see the reports you sent and to take any of them down.",
        signInHref(runtime.settings, OWN_REPORTS_PATH), clear, "Sign in with your AskRigor account");
      return;
    }
    const own = await source.read((reads) => reads.listOwnReports(session.participantKey));
    const html = renderAtlasOwnReports(own, (publicId) => csrfToken(runtime.settings, session, `take-down:${publicId}`),
      reader);
    write(response, 200, HTML, checked({ status: 200, html }).html, { "cache-control": PRIVATE, vary: "Cookie" }, clear);
  };

  const ownCommentsRoute = async (request: IncomingMessage, response: ServerResponse, runtime: AtlasParticipationRuntime,
    source: AtlasPageSource, now: Date) => {
    const { session, clear } = await currentSession(request, runtime, now);
    const reader = await readerFor(runtime, OWN_COMMENTS_PATH, session);
    const message = messageFor(reader);
    if (session === undefined) {
      message(response, 200, "Your comments", "Sign in to see every comment you posted in the Atlas and to delete any " +
        "of them.", signInHref(runtime.settings, OWN_COMMENTS_PATH), clear, "Sign in with your AskRigor account");
      return;
    }
    const query = queryOf(request);
    const model = await loadAtlasOwnComments(source, session.participantKey, commentCursor(query.get("before")),
      voteCursor(query.get("votes")));
    const fitting: typeof model.comments = [];
    let bytes = 0;
    for (const comment of model.comments) {
      bytes += Buffer.byteLength(escapeHtml(comment.body), "utf8");
      if (fitting.length > 0 && bytes > ATLAS_COMMENT_PAGE_BYTES) break;
      fitting.push(comment);
    }
    const last = fitting.at(-1);
    const lastVote = model.votes.at(-1);
    const html = renderAtlasOwnComments({
      votes: model.votes.map((vote) => ({
        ...vote,
        // The finding page's own vote form, withdrawing back to this page: its token is the vote form's.
        withdrawToken: csrfToken(runtime.settings, session, `vote:${vote.publicationNumber}`),
      })),
      olderVotesHref: model.moreVotes && lastVote !== undefined ? `${OWN_COMMENTS_PATH}?votes=${lastVote.publicationNumber}` : null,
      comments: fitting.map((comment) => ({
        publicId: comment.publicId,
        publicationNumber: comment.publicationNumber,
        body: passesPageGuard(comment.body) ? comment.body : null,
        state: comment.state,
        postedAt: comment.postedAt,
        publicationListed: comment.publicationListed,
        deleteToken: csrfToken(runtime.settings, session, `delete:${comment.publicId}`),
      })),
      olderHref: (fitting.length < model.comments.length || model.more) && last !== undefined
        ? `${OWN_COMMENTS_PATH}?before=${last.publicId}` : null,
      notice: noticeOf(query.get("done") ?? ""),
    }, reader);
    const page = checked({ status: 200, html });
    writeRenderedPage(response, page, { "cache-control": PRIVATE, vary: "Cookie" }, clear);
  };

  // An unreadable store is not evidence that there are no request contributions to erase.
  const hasRequestData = async (participantKey: string): Promise<boolean> =>
    options.requestStore === undefined ? options.requestsPlugin === true
      : options.requestStore.hasStored(participantKey).catch(() => true);

  const accountRoute = async (request: IncomingMessage, response: ServerResponse, runtime: AtlasParticipationRuntime,
    now: Date) => {
    const { session, clear } = await currentSession(request, runtime, now, "read-as-signed-out");
    const reader = await readerFor(runtime, ACCOUNT_PATH, session, queryOf(request).get("done") ?? "");
    const token = (purpose: string) => csrfToken(runtime.settings, session!, purpose);
    // The signed-in reader's AskRigor features, read for their own account only; a reader who is not signed in gets none.
    const features = session === undefined || runtime.features === undefined ? null
      : await loadAtlasAccountFeatures(runtime.features, session.accountKey, now);
    const key = session?.accountKey;
    // Read this first: if the row changes before its values are read, the save refuses.
    const privacyRevision = typeof key === "string" ? await runtime.privacyChoiceRevision?.(key).catch(() => undefined) : undefined;
    const revisionAvailable = !runtime.privacyChoiceRevision || privacyRevision !== undefined;
    const [preference, fullLog, privacy, learning, recordView, readings] = typeof key !== "string" ? [] : await Promise.all([
      runtime.failedSearches?.read(key).catch(() => undefined),
      runtime.fullCallLog?.read(key).catch(() => undefined),
      runtime.researchPrivacy?.read(key).catch(() => null),
      runtime.conversationLearning?.read(key).catch(() => null),
      runtime.researchRecord === undefined ? undefined : Promise.all([
        runtime.researchRecord.enabled(key), runtime.researchRecord.list(key),
      ]).then(async ([enabled, { groups, notices }]) => {
        const deletion = recordDeletion(groups, "all");
        const record = runtime.researchRecord!;
        // switch: research-record-dev, gemini-final-check
        const isDevAccount = record.isDevAccount(key);
        const geminiOffersNotes = geminiFinalCheckForAccount(record.geminiFinalCheckMode, key, isDevAccount);
        const contextOnly = groups.length > 0 && !groups.some(group => group.id === "ungrouped") &&
          (await record.ungroupedTimelineIds(key, { limit: 1 })).length > 0;
        return {
          hasSavedRecords: groups.some(group => group.finalized && /^[a-f0-9]{64}$/u.test(group.id)),
          researchRecord: recordSection(enabled, groups, notices, { isDevAccount, geminiOffersNotes, learningNotice: runtime.conversationLearning?.available?.(key) === true }, token, deletion, contextOnly),
          forgetRecord: { summary: deletion.summary, snapshot: deletion.snapshot, csrf: token("forget:" + deletion.purpose) },
        };
      }).catch(() => ({ researchRecord: html`<h2 id="my-research-record">My research record</h2>
<p>AskRigor could not read your research record. Reload this page to try again.</p>` })),
      runtime.readerCommand?.("page", { account: key }).then(data =>
        readerSection(data, !!runtime.readerAvailable && readerTrial(key), token, now))
        .catch(() => readerTrial(key) ? html`<p>Reader unavailable. Reload this page to check again.</p>` : undefined),
    ]);
    let preferences;
    const preferenceNotice=queryOf(request).get("done");
    let preferencesReadback=false;
    if (typeof key === "string" && runtime.preferences) {
      const prefs=runtime.preferences;
      const enabled=prefs.enabled(key);
      try {
        const saved=await prefs.service.readAnswerPreferences(key);
        preferencesReadback=preferenceNotice==="preferences-cleared"?saved===null:
          preferenceNotice==="preferences-saved"?saved!==null:false;
        if (enabled || saved) {
          const minutes=enabled?(await prefs.service.activeAccountByKey(key).catch(()=>undefined))?.steering.checkBackMinutes:undefined;
          if (preferenceNotice==="preferences-time-saved") preferencesReadback=minutes!==undefined;
          preferences=renderPreferences({enabled,saved,...(minutes===undefined?{}:{minutes}),
            confirmClear:queryOf(request).get("clear-preferences")==="1",
            tokens:{save:token("preferences-save"),clear:token("preferences-clear"),time:token("preferences-time")}});
        }
      } catch {
        if (enabled) preferences=renderPreferences({enabled,saved:null,failed:true,confirmClear:false,
          tokens:{save:"",clear:"",time:""}});
      }
    }
    const rendered = renderAtlasAccount({
      ...(preferences===undefined?{}:{preferences}),
      ...(session !== undefined && await hasRequestData(session.participantKey) ? { researchRequests: true } : {}),
      readings,
      // Never announce a preference save/clear if the reload cannot read the corresponding state.
      reader: preferenceNotice?.startsWith("preferences-") && !preferencesReadback ? {...reader,notice:null} : reader,
      tokens: session === undefined ? null : { name: token("name"), signOut: token("sign-out"),
        signOutEverywhere: token("sign-out-everywhere"), forget: token("forget") },
      features,
      failedSearches: preference === undefined ? undefined : { enabled: preference, csrf: token("keep-failed-searches") },
      fullCallLog: fullLog === undefined ? undefined : { enabled: fullLog, csrf: token("keep-full-call-log") },
      learningNotice: typeof key === "string" && runtime.conversationLearning?.available?.(key) === true,
      conversationLearning: typeof learning === "boolean" && revisionAvailable ? { enabled: learning, csrf: token("conversation-learning"), revision: privacyRevision } : undefined,
      researchPrivacy: session === undefined || !runtime.researchPrivacy || privacy === undefined ? undefined : privacySection(revisionAvailable ? privacy : null, token,
        typeof learning === "boolean" && revisionAvailable ? learning ? "on" : "off" : learning === null ? "unavailable" : "not-offered",
        !recordView || !("hasSavedRecords" in recordView) ? "unavailable" : recordView.hasSavedRecords ? "available" : "empty", privacyRevision),
      ...recordView,
    });
    if (privateRecordPageProblems(rendered).length) throw new Error("ATLAS_PAGE_REFUSED");
    write(response, 200, HTML, rendered, { "cache-control": PRIVATE, vary: "Cookie" }, clear);
  };

  const recordRoute = async (route: Extract<AtlasRoute, { kind: "record-steps" | "record-download" }>,
    request: IncomingMessage, response: ServerResponse, runtime: AtlasParticipationRuntime, now: Date) => {
    const { session, clear } = await currentSession(request, runtime, now);
    const store = runtime.researchRecord;
    const key = session?.accountKey;
    const privateHeaders = { "cache-control": PRIVATE, vary: "Cookie", "x-robots-tag": "noindex, nofollow",
      "referrer-policy": "no-referrer" };
    const whole = route.kind === "record-download" && route.groupId === "all";
    if (session === undefined) return signInFirst(response, runtime, whole ? RECORD_ALL_DOWNLOAD_PATH : ACCOUNT_PATH, clear);
    if (typeof key !== "string" || !store) {
      write(response, 404, HTML, renderAtlasNotFound(), privateHeaders, clear);
      return;
    }
    const offsetArg = queryOf(request).get("offset");
    const offset = offsetArg === null ? 0 : /^[0-9]{1,9}$/u.test(offsetArg) ? Number(offsetArg) : NaN;
    if (!Number.isSafeInteger(offset) || (route.kind === "record-download" && offset !== 0)) {
      write(response, 400, TEXT, "Invalid step number\n", privateHeaders, clear);
      return;
    }
    const group = route.groupId;
    const notFound = () => write(response, 404, HTML, renderAtlasNotFound(), privateHeaders, clear);
    if (route.kind === "record-download") {
      const timeline = group === "ungrouped" || whole ? await store.ungroupedTimelineIds(key, { allSteps: whole }) : undefined;
      const ids = timeline ? timeline.map(row => row.id) : await store.exportIds(key, group);
      const registrationIds = new Set(timeline?.filter(row => row.registrationDivider).map(row => row.id));
      const memberCount = group === "ungrouped" ? ids.length - registrationIds.size : ids.length;
      const notices = whole ? (await store.list(key)).notices : undefined;
      if (!ids.length && (notices === undefined || (!notices.length && !await store.enabled(key)))) return notFound();
      const question = whole || group === "ungrouped" || request.method === "HEAD" ? null :
        (await store.list(key)).groups.find((entry) => entry.id === group)?.question ?? null;
      const scope = whole ? "whole-record" : group === "ungrouped" ? "ungrouped-steps" : "research";
      const utc = now.toISOString().replaceAll(":", "-");
      const filename = `askrigor-${scope}-${utc}-${randomUUID()}.txt`;
      setPageHeaders(response);
      response.writeHead(200, { ...privateHeaders, "content-type": "text/plain; charset=utf-8",
        "content-disposition": `attachment; filename="${filename}"` });
      if (request.method === "HEAD") { response.end(); return; }
      // Freeze membership, then re-read each batch under this account; deletion takes effect during either pass.
      const read = (batch: string[]) => store.stepsById(key, batch);
      async function* snapshot() {
        for (let start = 0; start < ids.length; start += RECORD_DOWNLOAD_BATCH_SIZE) {
          const batch = ids.slice(start, start + RECORD_DOWNLOAD_BATCH_SIZE);
          const page = await read(batch);
          if (page.length !== batch.length || page.some((row, i) => row.id !== batch[i])) {
            throw new Error("RESEARCH_RECORD_DOWNLOAD_CHANGED");
          }
          yield* page;
        }
      }
      await pipeline(Readable.from(researchRecordAttachment(group, memberCount, question, snapshot, notices, registrationIds)), response);
      return;
    }
    const page = { offset, limit: RECORD_PAGE_SIZE + 1 };
    const timeline = group === "ungrouped" ? await store.ungroupedTimelineIds(key, page) : undefined;
    const [rows, { groups }] = await Promise.all([
      timeline === undefined ? store.steps(key, group, page) : store.stepsById(key, timeline.map(item => item.id)),
      store.list(key),
    ]);
    if (timeline && (rows.length !== timeline.length || rows.some((row, i) => row.id !== timeline[i]!.id))) {
      write(response, 409, TEXT, "Your record changed. Reload this page.\n", privateHeaders, clear);
      return;
    }
    const deletion = recordDeletion(groups, group);
    if (!rows.length || (!timeline && !deletion.expected.length)) return notFound();
    const rendered = renderResearchRecord(group, rows.slice(0, RECORD_PAGE_SIZE), offset,
      rows.length > RECORD_PAGE_SIZE, deletion, csrfToken(runtime.settings, session, deletion.purpose),
      await readerFor(runtime, ACCOUNT_PATH, session), new Set(timeline?.filter(row => row.registrationDivider).map(row => row.id)));
    if (privateRecordPageProblems(rendered).length) throw new Error("ATLAS_PAGE_REFUSED");
    write(response, 200, HTML, rendered, privateHeaders, clear);
  };

  /**
   * The owner's private page (owner-pages.ts): signed out, the account pages' sign-in prompt, with their headers; signed
   * in as anyone but the owner, the Atlas's own "Not found", the page and headers of an address with no page; the owner,
   * the page, read afresh, never cached, kept out of search engines and sending no referrer (the only response that
   * sets Referrer-Policy: no-referrer, which the apex Caddy leaves as it is). Its maps' video links are the one exception
   * to the last check, and on this page alone (ownerPageProblems): a page that still fails it is shown without the maps.
   * It reads no Atlas data, so it answers while the page reader is not configured.
   */
  const ownerPagesRoute = async (request: IncomingMessage, response: ServerResponse, runtime: AtlasParticipationRuntime,
    now: Date) => {
    const { session, clear } = await currentSession(request, runtime, now, "read-as-signed-out");
    const ownerHeaders = { "cache-control": PRIVATE, vary: "Cookie", "x-robots-tag": "noindex, nofollow",
      "referrer-policy": "no-referrer" };
    if (session === undefined) {
      messageFor(await readerFor(runtime, PRIVATE_PAGES_PATH, session))(response, 200, "Your account",
        "Sign in with your AskRigor account to see this page.", signInHref(runtime.settings, PRIVATE_PAGES_PATH), clear,
        "Sign in with your AskRigor account");
      return;
    }
    if (!isOwner(session)) {
      await failurePage(request, response, 404, renderAtlasNotFound);
      return;
    }
    const reader = await readerFor(runtime, PRIVATE_PAGES_PATH, session);
    const readOn = now.toISOString().slice(0, 10);
    const maps = await readPrivateCommentMaps(runtime.owner?.commentMapsFile);
    let rendered = renderAtlasOwnerPages({ maps, readOn }, reader);
    if (ownerPageProblems(rendered).length > 0) {
      rendered = checked({ status: 200, html: renderAtlasOwnerPages({ maps: { state: "unreadable" }, readOn }, reader) }).html;
    }
    write(response, 200, HTML, rendered, ownerHeaders, clear);
  };

  /** A form that needs a sign-in it does not have: the page links to signing in, as a form cannot leave this site. */
  const signInFirst = (response: ServerResponse, runtime: AtlasParticipationRuntime, back: string, cookies: string[]) =>
    messageFor(signedOutReader(back))(response, 403, "Sign in to continue", "You are not signed in, or your sign-in has ended. Nothing was changed.",
      signInHref(runtime.settings, back), cookies, "Sign in with your AskRigor account");

  const signInRoute = async (route: Extract<AtlasRoute, { kind: "sign-in" | "callback" }>, request: IncomingMessage,
    response: ServerResponse, runtime: AtlasParticipationRuntime, now: Date) => {
    const query = queryOf(request);
    if (route.kind === "sign-in") {
      const { state, location } = startSignIn(runtime.settings, runtime.signIn, safeReturnPath(query.get("return")), now);
      redirect(response, 302, location,
        [cookieHeader(ATLAS_LOGIN_COOKIE, sealSignInState(runtime.settings, state), ATLAS_LOGIN_SECONDS)]);
      return;
    }
    const clearLogin = cookieHeader(ATLAS_LOGIN_COOKIE, "", 0);
    try {
      const state = openSignInState(runtime.settings, readCookie(request, ATLAS_LOGIN_COOKIE), now);
      // A sign-in is taken once: a replayed callback is refused before the tenant is asked again.
      if (state !== undefined && query.get("state") === state.state) {
        for (const [used, expiresAt] of usedSignIns) if (expiresAt <= now.getTime()) usedSignIns.delete(used);
        if (usedSignIns.has(state.state)) throw new AtlasSignInError("sign_in_expired");
        if (usedSignIns.size >= USED_SIGN_INS_MAX) usedSignIns.delete(usedSignIns.keys().next().value!);
        usedSignIns.set(state.state, state.expiresAt);
      }
      const signedIn = await finishSignIn({ settings: runtime.settings, signIn: runtime.signIn, query, state, now });
      const session = newSession(signedIn.participantKey, now, signedIn.accountKey);
      redirect(response, 303, `${signedIn.returnPath}?done=signed-in`, [
        cookieHeader(ATLAS_SESSION_COOKIE, sealSession(runtime.settings, session), ATLAS_SESSION_SECONDS),
        clearLogin,
      ]);
    } catch (error) {
      if (!(error instanceof AtlasSignInError)) throw error;
      await requestMessage(request, response, 400, "Sign-in did not complete", error.refusal === "denied"
        ? "The sign-in was cancelled or refused, so you are not signed in."
        : "The sign-in could not be completed, or it took longer than 10 minutes. Nothing about you was kept; you can " +
          "try again.", signInHref(runtime.settings, "/atlas"), [clearLogin], "Try signing in again");
    }
  };

  /**
   * Atlas Release B (design 4.6): the correction form and its dispute, with no sign-in: from these pages only, the same
   * submission once, within the day's limits; an unsupported claim about a person comes off at once.
   */
  const personClaimRoute = async (publicationNumber: string, request: IncomingMessage, response: ServerResponse,
    source: AtlasPageSource, addressKey: string, now: Date) => {
    const back = findingPath(publicationNumber);
    if (options.personClaims === undefined) {
      await failurePage(request, response, 404, renderAtlasNotFound);
      return;
    }
    // A dispute is judged on the page as it stands after its form arrived (Codex's review of B), never an earlier one.
    let form: URLSearchParams | undefined;
    const store = options.personClaims.store;
    if (request.method === "POST") {
      if (store === undefined) {
        await requestMessage(request, response, 503, "Not taken right now", "AskRigor can’t take reports here right now. " +
          "Please write to joel@askrigor.com instead.", back);
        return;
      }
      if (!sameSitePost(request, options.publicOrigin ?? "https://askrigor.com")) {
        await requestMessage(request, response, 403, "Form refused",
          "The form did not come from the Atlas pages, so nothing was changed.", back);
        return;
      }
      try {
        form = await readForm(request);
      } catch (error) {
        if (!(error instanceof AtlasFormError)) throw error;
        write(response, error.status, TEXT, error.status === 408 ? "Request timeout\n" : error.status === 413 ? "Request too large\n" : "Bad request\n",
          { connection: "close", "cache-control": PRIVATE });
        return;
      }
    }
    const loaded = await loadAtlasFinding(source, publicationNumber);
    const model = loaded === undefined ? undefined : readerModel(loaded);
    if (model === undefined || model.finding.personClaims === undefined) {
      await failurePage(request, response, 404, renderAtlasNotFound);
      return;
    }
    if (form === undefined || store === undefined) {
      const rendered = checked({ status: 200, html: renderAtlasPersonDispute(model.finding, newPersonDisputeToken()) });
      write(response, 200, HTML, request.method === "HEAD" ? "" : rendered.html,
        { "cache-control": PRIVATE, "referrer-policy": "no-referrer" });
      return;
    }
    const parsed = personDisputeOf(form, model.finding, addressKey, now);
    if (!parsed.ok) {
      await requestMessage(request, response, 400, "Report not sent", PERSON_DISPUTE_PROBLEMS[parsed.problem],
        personDisputePath(publicationNumber));
      return;
    }
    let result = await store.submitDispute(parsed.input);
    try {
      // Codex's second review of B: an automatic removal stands only if the finding did not change while it was judged.
      // The page is read again after it; a change to its texts or evidence puts the sentence back and hands the dispute
      // to the main session (the transaction itself held the reading's row against a new reading).
      if (result.outcome === "taken_off" && !result.duplicate && result.disputeNumber !== null) {
        // Recorded as unchecked in the same transaction: if this check never runs, the reconciliation pass makes it.
        const after = await loadAtlasFinding(source, publicationNumber);
        const unchanged = parsed.input.contentDigest === parsed.input.sentenceKey ||
          after?.finding.personClaims?.contentDigest === model.finding.personClaims.contentDigest;
        await store.decide({ publicationNumber, sentenceKey: parsed.input.sentenceKey,
          action: unchanged ? "confirm" : "requeue", sentence: null, foldedNames: [], contextKeys: [],
          disputeNumber: result.disputeNumber, resolution: unchanged ? "checked again: unchanged"
            : "the finding changed while the dispute was judged", at: new Date().toISOString() });
        if (!unchanged) result = { ...result, outcome: "queued" };
      }
    } finally {
      // Every newly stored dispute can end a claim-source record, even when it waits for review.
      // A repeated form or a rate-limited report changes nothing.
      if (!result.duplicate && result.disputeNumber !== null) {
        cache.clear();
        searchIndex.clear();
      }
    }
    // The same form sent twice is one dispute: the second changes nothing, whatever it names.
    const reply = result.duplicate ? { status: 200, title: "Already received",
      text: "AskRigor already has this report, so nothing more was changed. To report another sentence, open the form again." }
      : personDisputeReply(result.outcome, parsed.input.legal, parsed.input.kind === "missed",
        model.finding.personClaims.sentences.some(sentence => sentence.key === parsed.input.sentenceKey &&
          sentence.label === "organization" && sentence.checkedByReviewers === true),
        parsed.input.contentDigest === parsed.input.sentenceKey);
    await requestMessage(request, response, reply.status, reply.title, reply.text, back, [], "Back to the finding");
  };

  /** The forms: each from these pages only, with its token, within its limits. */
  const formRoute = async (route: FormRoute, request: IncomingMessage, response: ServerResponse,
    runtime: AtlasParticipationRuntime, source: AtlasPageSource, addressKey: string, now: Date) => {
    const settings = runtime.settings;
    if (!sameSitePost(request, settings.publicOrigin)) {
      await requestMessage(request, response, 403, "Form refused",
        "The form did not come from the Atlas pages, so nothing was changed.", "/atlas");
      return;
    }
    let form: URLSearchParams;
    try {
      form = await readForm(request);
    } catch (error) {
      if (!(error instanceof AtlasFormError)) throw error;
      write(response, error.status, TEXT, error.status === 408 ? "Request timeout\n" : error.status === 413 ? "Request too large\n" : "Bad request\n",
        { connection: "close", "cache-control": PRIVATE });
      return;
    }
    const { session, clear } = await currentSession(request, runtime, now);
    const privacyForm = route.kind === "conversation-learning" || route.kind === "research-privacy" || route.kind === "research-preview" || route.kind === "research-select";
    // A vote withdrawn from the reader's own page goes back there; every other vote and comment to its finding.
    const back = route.kind === "reader-pair" || route.kind === "reader-revoke" ||
      route.kind === "keep-failed-searches" || route.kind === "keep-full-call-log" || privacyForm ||
      route.kind === "preferences-save" || route.kind === "preferences-clear" || route.kind === "preferences-time" ||
      route.kind === "record-preference" || route.kind === "record-delete" || route.kind === "record-delete-all" ? ACCOUNT_PATH
      : route.kind === "vote" && route.publicationNumber !== undefined &&
        safeReturnPath(form.get("return")) === OWN_COMMENTS_PATH ? OWN_COMMENTS_PATH
      : route.kind === "vote" || route.kind === "comment" ? findingPath(route.publicationNumber)
        : route.kind === "report-answer" ? reportPath(route.publicId)
          : route.kind === "take-down-report" ? OWN_REPORTS_PATH
            : safeReturnPath(form.get("return"));
    const message = async (...args: Parameters<ReturnType<typeof messageFor>>) =>
      messageFor(await readerFor(runtime, back, session))(...args);
    const expired = () => message(response, 403, "This form has expired",
      "The page was open too long, or you signed in or out since. Nothing was changed: reload the page and try again.", back,
      clear);
    const done = (notice: keyof typeof NOTICES, anchor: string, cookies: string[] = clear) => {
      cache.clear();
      redirect(response, 303, `${back}?done=${notice}#${anchor}`, cookies);
    };
    const tooMany = async () => write(response, 429, HTML,
      // A refused request costs nothing more: no database read for the header.
      renderAtlasTooManyRequests(undefined, undefined, true),
      { "retry-after": "60", "cache-control": PRIVATE, vary: "Cookie" }, clear);

    if (route.kind === "report-comment") {
      const valid = validReportToken(settings, route.publicId, form.get("csrf"), now) ||
        (session !== undefined && validCsrfToken(settings, session, `report:${route.publicId}`, form.get("csrf")));
      if (!valid) return expired();
      const reporter = reporterKeyFor(reportSalt, session?.participantKey ?? null, addressKey, now);
      if (!limits.reports.consume(reporter)) return tooMany();
      const outcome = await runtime.store.reportComment(reporter, route.publicId, now.toISOString());
      if (outcome === "not_found") {
        await message(response, 404, "Comment not found", "That comment is no longer on the Atlas pages.", back);
        return;
      }
      return done("reported", route.publicId);
    }
    if (session === undefined) {
      if (route.kind === "sign-out" || route.kind === "sign-out-everywhere") {
        return redirect(response, 303, `${back}?done=signed-out`, clear);
      }
      return signInFirst(response, runtime, back, clear);
    }
    const purpose = route.kind === "record-delete" || route.kind === "record-delete-all"
      ? `record-delete:${route.kind === "record-delete" ? route.groupId : "all"}:${form.get("snapshot")}`
      : route.kind === "research-select" ? `research-select:${form.get("snapshot")}`
      : route.kind === "record-preference" || privacyForm || route.kind === "reader-pair" || route.kind === "reader-revoke" ? route.kind
      : route.kind === "vote" ? `vote:${route.publicationNumber}`
      : route.kind === "comment" ? `comment:${route.publicationNumber}`
        : route.kind === "delete-comment" ? `delete:${route.publicId}`
          : route.kind === "report-answer" ? `answer:${route.publicId}`
            : route.kind === "take-down-report" ? `take-down:${route.publicId}`
          : route.kind === "keep-failed-searches" || route.kind === "keep-full-call-log" ||
            route.kind === "preferences-save" || route.kind === "preferences-clear" || route.kind === "preferences-time" ? route.kind
            : route.kind === "rename" ? "name" : route.kind === "forget" ? "forget"
            : route.kind === "sign-out-everywhere" ? "sign-out-everywhere" : "sign-out";
    if (privacyForm && form.getAll("csrf").length !== 1) return expired();
    if (!validCsrfToken(settings, session, purpose, form.get("csrf"))) return expired();
    const key = session.participantKey;
    const at = now.toISOString();
    const deleteConfirmed = async (record: AtlasResearchRecord, account: string, scope: string, snapshot: string | null) => {
      const deletion = recordDeletion((await record.list(account)).groups, scope);
      if (deletion.snapshot === snapshot && await record.deleteConfirmed(account, scope, deletion.expected)) return true;
      await message(response, 409, "Your record changed", "Review the updated counts before confirming deletion.", back);
      return false;
    };
    try {
      switch (route.kind) {
        case "sign-out":
          redirect(response, 303, `${back}?done=signed-out`, [clearSession]);
          return;
        case "sign-out-everywhere":
          await runtime.store.endSessions(key, at);
          redirect(response, 303, `${back}?done=signed-out-everywhere`, [clearSession]);
          return;
        case "vote": {
          const choice = form.get("vote");
          if (choice !== "agree" && choice !== "disagree" && choice !== "clear") {
            await message(response, 400, "Vote not saved", "Choose agree or disagree.", back);
            return;
          }
          if (!limits.votes.consume(key)) return tooMany();
          await runtime.store.setVote(key, route.publicationNumber, choice === "clear" ? null : choice, at);
          return done(choice === "clear" ? "vote-cleared" : "voted", "votes");
        }
        case "comment": {
          const body = normalizedComment(form.get("body"));
          const named = normalizedDisplayName(form.get("displayName"));
          const draft = { body, displayName: named };
          const refuse = async (status: 403 | 422, error: string) => {
            const page = await findingPage(source, route.publicationNumber, session, now, { status, error, draft });
            writeRenderedPage(response, page, { "cache-control": PRIVATE, vary: "Cookie" });
          };
          const participant = await runtime.store.inspectParticipant(key);
          if (participant?.stopped === true) return await refuse(403, "Your account can't comment in the Atlas.");
          const needsName = participant === null || participant.displayName === null;
          const problem = (needsName ? displayNameProblem(named) : undefined) ?? commentProblem(body);
          if (problem !== undefined) return await refuse(422, problem);
          if (!limits.comments.consume(key)) return tooMany();
          // The first comment brings the display name; posting it and the comment is one step, refused as a whole.
          const publicId = await runtime.store.postComment(key, route.publicationNumber, body, at, needsName ? named : null);
          return done("commented", publicId);
        }
        case "report-answer": {
          const choice = form.get("answer");
          if (runtime.reports === undefined || (choice !== "worked" && choice !== "did_not" && choice !== "clear")) {
            await message(response, 400, "Answer not saved", "Choose whether it worked for you.", back);
            return;
          }
          if (!limits.votes.consume(key)) return tooMany();
          try {
            await runtime.reports.setAnswer(key, route.publicId, choice === "clear" ? null : choice, at);
          } catch (error) {
            if (!(error instanceof AtlasReportError)) throw error;
            await message(response, error.code === "OWN" ? 403 : 404, "Answer not saved", error.code === "OWN"
              ? "This is your own report: others answer it." : "That report is no longer on the Atlas pages.", back);
            return;
          }
          return done(choice === "clear" ? "answer-cleared" : "answered", "answers");
        }
        case "take-down-report": {
          if (runtime.reports === undefined || !await runtime.reports.takeDown(key, route.publicId)) {
            await message(response, 404, "Report not found", "That report is not one of yours, or it is already taken down.",
              back);
            return;
          }
          return done("taken-down", "content");
        }
        case "delete-comment": {
          if (!await runtime.store.deleteComment(key, route.publicId)) {
            await message(response, 404, "Comment not found", "That comment is not one of yours, or it is already deleted.", back);
            return;
          }
          return done("deleted", "comments");
        }
        case "record-preference":
        case "record-delete":
        case "record-delete-all": {
          const record = runtime.researchRecord;
          if (!record || session.accountKey === null) {
            await message(response, 404, "Research record unavailable", "Sign in with your research account.", back);
            return;
          }
          if (route.kind === "record-preference") {
            const keep = form.get("keep");
            if (keep !== "on" && keep !== "off") {
              await message(response, 400, "Preference not saved", "Choose on or off.", back);
              return;
            }
            // switch: research-record-dev
            if (!await record.setPreference(session.accountKey, keep === "on", record.isDevAccount(session.accountKey))) {
              await message(response, 404, "Preference not saved", "An active research account is needed.", back);
              return;
            }
            return done(keep === "off" ? "record-paused" : "record-saved", "my-research-record");
          }
          if (form.get("confirm") !== "yes") {
            await message(response, 422, "Nothing was deleted", "Confirm which research steps to delete.", back);
            return;
          }
          const scope = route.kind === "record-delete" ? route.groupId : "all";
          if (!await deleteConfirmed(record, session.accountKey, scope, form.get("snapshot"))) return;
          return done(route.kind === "record-delete" ? "record-deleted" : "record-cleared", "my-research-record");
        }
        case "reader-pair":
        case "reader-revoke": {
          const account = session.accountKey;
          const pair = route.kind === "reader-pair";
          if (!account || !runtime.readerCommand || (pair && (!runtime.readerAvailable || !readerTrial(account)))) {
            return message(response, 404, "Reader unavailable", "Reader access is unavailable for this account.", back);
          }
          const code = form.get("code")?.trim().toUpperCase() ?? "";
          if (pair && (!/^[0-9A-F]{10}$/u.test(code) || form.get("confirm") !== "yes")) {
            return message(response, 400, "Pairing incomplete", "Check the code and confirm access for your reader.", back);
          }
          const result = await runtime.readerCommand(pair ? "confirm" : "revoke",
            pair ? { account, code: sha256(code) } : { account });
          if (result.status !== (pair ? "confirmed" : "revoked")) {
            return message(response, 403, "Reader unavailable",
              "Check the code, your agreement and saving preference. After five attempts wait ten minutes.", back);
          }
          return done(pair ? "reader-paired" : "reader-revoked", "readings");
        }
        case "preferences-save":
        case "preferences-clear":
        case "preferences-time": {
          const prefs=runtime.preferences, account=session.accountKey;
          if (!account || !prefs || (route.kind!=="preferences-clear" && !prefs.enabled(account))) {
            return message(response,404,"Preferences unavailable","Preferences are unavailable for this account.",back);
          }
          const stale=()=>message(response,409,"Preferences changed","These preferences changed while this page was open. Nothing was overwritten. Review the current choices and save again.",back);
          try {
            if (route.kind==="preferences-time") {
              const previous=checkBackValue(form.get("previous")), minutes=checkBackValue(form.get("minutes"));
              if (previous===undefined || minutes===undefined || form.getAll("previous").length!==1 || form.getAll("minutes").length!==1 ||
                [...form.keys()].some(k=>!["csrf","return","previous","minutes"].includes(k))) {
                return message(response,400,"Check-back time not saved","Enter a whole number from 1 to 120.",back);
              }
              if (!await prefs.service.setCheckBackMinutesByKey(account,previous,minutes)) return stale();
              return done("preferences-time-saved","preferences");
            }
            const expected=revisionOf(form);
            if (route.kind==="preferences-clear") {
              if (typeof expected!=="string" || form.getAll("confirm").length!==1 || form.get("confirm")!=="yes" ||
                [...form.keys()].some(k=>!["csrf","return","revision","confirm"].includes(k))) {
                return message(response,400,"Preferences not cleared","Confirm that you want to clear your saved answer preferences.",back);
              }
              if (!await prefs.service.clearAnswerPreferences(account,expected)) return stale();
              return done("preferences-cleared","preferences");
            }
            const choices=preferencesOf(form);
            if (expected===undefined || choices===undefined) {
              return message(response,400,"Preferences not saved","Your preferences were not saved. Check your choices and try again.",back);
            }
            if (!await prefs.service.saveAnswerPreferences(account,expected,choices)) return stale();
            return done("preferences-saved","preferences");
          } catch {
            return message(response,503,route.kind==="preferences-clear"?"Preferences not cleared":"Preferences not saved",
              route.kind==="preferences-clear"?"Your preferences were not cleared. Try again.":route.kind==="preferences-time"?
                "Your check-back time was not saved. Check that research access is active and try again.":
                "Your preferences were not saved. Check your choices and try again.",back);
          }
        }
        case "conversation-learning": {
          const keep = form.get("keep"), previous = form.get("previous");
          const revision = form.get("revision") ?? undefined;
          if (runtime.privacyChoiceRevision && (form.getAll("revision").length !== 1 || !/^[0-9]{1,18}$/u.test(revision ?? "")))
            return message(response, 409, "Preference not saved", "The setting changed or is unavailable. Reload and choose again.", back);
          if (form.getAll("keep").length !== 1 || form.getAll("previous").length !== 1 ||
              (keep !== "on" && keep !== "off") || (previous !== "on" && previous !== "off")) {
            return message(response, 400, "Preference not saved", "Choose on or off.", back);
          }
          if (!session.accountKey || !await runtime.conversationLearning?.write(session.accountKey, keep === "on", previous === "on", revision)) {
            return message(response, 409, "Preference not saved", "The setting changed or is unavailable. Reload and choose again.", back);
          }
          return done("conversation-learning-saved", route.kind);
        }
        case "research-privacy": {
          const revision = form.get("revision") ?? undefined;
          if (runtime.privacyChoiceRevision && (form.getAll("revision").length !== 1 || !/^[0-9]{1,18}$/u.test(revision ?? "")))
            return message(response, 409, "Privacy level not saved", "The setting changed or is unavailable. Reload and choose again.", back);
          const levels = form.getAll("level");
          const expected = RESEARCH_PRIVACY_LEVELS.find(level => level === form.get("previous"));
          const choice = RESEARCH_PRIVACY_LEVELS.find((_, index) => String(index + 1) === levels[0]);
          if (levels.length !== 1 || choice === undefined || !expected || form.getAll("previous").length !== 1) {
            return message(response, 400, "Privacy level not saved", "Choose one privacy level.", back);
          }
          if (session.accountKey === null || !await runtime.researchPrivacy?.write(session.accountKey, choice, expected, revision)) {
            return message(response, 409, "Privacy level not saved", "The setting changed or is unavailable. Reload and choose again.", back);
          }
          return done("research-privacy-saved", route.kind);
        }
        case "research-preview":
        case "research-select": {
          const account = session.accountKey;
          const record = runtime.researchRecord;
          if (account === null || await runtime.researchPrivacy?.read(account) !== "personalized") {
            return message(response, 403, "Preview unavailable", "Save Personalized to preview passages.", back);
          }
          if (!record) return message(response, 404, "Preview unavailable", "Your research record is unavailable.", back);
          const topics = form.getAll("topic");
          const topic = topics[0];
          if (topics.length !== 1 || !topic?.trim() || topic.length > TOPIC_LIMIT || /[\u0000\r\n]/u.test(topic)) {
            return message(response, 400, "Check your topic", `Enter a topic of up to ${TOPIC_LIMIT} characters.`, back);
          }
          // Never trust posted text or a posted account. Read the current record on both submissions.
          const suggestions = await suggestPassages(record, account, topic);
          const snapshot = previewSnapshot(topic, suggestions);
          const reader = await readerFor(runtime, ACCOUNT_PATH, session);
          let rendered: string;
          if (route.kind === "research-preview") {
            rendered = renderPreview(reader, topic, suggestions, snapshot, csrfToken(settings, session, `research-select:${snapshot}`));
          } else {
            if (form.getAll("snapshot").length !== 1 || form.get("snapshot") !== snapshot) {
              return message(response, 409, "Preview changed", "Preview these passages again before choosing.", back);
            }
            const ids = form.getAll("passage");
            const text = selectedPassages(suggestions, ids);
            if (text === undefined) {
              return message(response, 400, "Check your selection", "Select one or more passages from this preview.", back);
            }
            rendered = renderSelection(reader, text);
          }
          if (await runtime.researchPrivacy?.read(account) !== "personalized") return message(response, 403, "Preview unavailable", "Save Personalized to preview passages.", back);
          if (privateRecordPageProblems(rendered).length) throw new Error("ATLAS_PAGE_REFUSED");
          // Preserve the same-origin POST's Origin header for the selection form. Nothing leaves this origin.
          write(response, 200, HTML, rendered, { "cache-control": PRIVATE, vary: "Cookie", "x-robots-tag": "noindex, nofollow",
            "referrer-policy": route.kind === "research-preview" ? "same-origin" : "no-referrer" }, clear);
          return;
        }
        case "keep-failed-searches":
        case "keep-full-call-log": {
          const full = route.kind === "keep-full-call-log";
          const setting = full ? runtime.fullCallLog : runtime.failedSearches;
          const choice = form.get("keep");
          if (choice !== "on" && choice !== "off") {
            await message(response, 400, "Preference not saved", "Choose on or off.", back);
            return;
          }
          if (session.accountKey === null || setting === undefined || !await setting.write(session.accountKey, choice === "on")) {
            await message(response, 404, "Preference not saved", "A research account is needed to change this setting.", back);
            return;
          }
          return done(full ? "full-call-log-saved" : "failed-searches-saved", route.kind);
        }
        case "rename": {
          const named = normalizedDisplayName(form.get("displayName"));
          const problem = displayNameProblem(named);
          if (problem !== undefined) {
            await message(response, 422, "Display name not saved", problem, back);
            return;
          }
          if (!limits.names.consume(key)) return tooMany();
          await runtime.store.setDisplayName(key, named, at);
          return done("renamed", "comments");
        }
        case "forget": {
          if (form.get("confirm") !== "yes") {
            await message(response, 422, "Nothing was deleted", await hasRequestData(key)
              ? "Confirm that you want to delete your votes, comments, reports and research requests, and everyone's comments and progress reports on those requests."
              : "Confirm that you want to delete your votes, comments and reports.", back);
            return;
          }
          const choices = form.getAll("includeResearchRecord");
          if (choices.length > 1 || (choices.length === 1 && choices[0] !== "yes")) {
            await message(response, 422, "Nothing was deleted", "Review the research record checkbox and try again.", back);
            return;
          }
          const includeRecord = choices.length === 1;
          if (includeRecord) {
            const record = runtime.researchRecord;
            const snapshot = form.get("recordSnapshot");
            if (!record || session.accountKey === null || !validCsrfToken(settings, session,
              `forget:record-delete:all:${snapshot}`, form.get("recordCsrf"))) return expired();
            // Resolve a stale count before deleting anything else or ending the session.
            if (!await deleteConfirmed(record, session.accountKey, "all", snapshot)) return;
          }
          // Deleting everything also ends every session signed in with: this browser's included. Reports go first, so
          // a failure leaves the votes and comments to delete again rather than reports nobody can take down.
          await runtime.reports?.forgetReports(key);
          // This data must be erased even when its directory is off; no change to the research-record choice.
          if (options.requestStore && !(await options.requestStore.write(key,"forget",null)).ok) throw new Error("REQUEST_FORGET_FAILED");
          await runtime.store.forgetParticipant(key, at);
          const notice = includeRecord ? "forgotten-with-record" : runtime.researchRecord ? "forgotten-record-kept" : "forgotten";
          return done(notice, "comments", [clearSession]);
        }
      }
    } catch (error) {
      if (!(error instanceof AtlasParticipationError)) throw error;
      switch (error.code) {
        case "NOT_SHOWN":
          await message(response, 404, "Finding not found", "That finding is no longer on the Atlas pages, so nothing was saved.",
            "/atlas");
          return;
        case "STOPPED":
          await message(response, 403, "Comment not posted", "Your account can't comment in the Atlas.", back);
          return;
        case "DISPLAY_NAME_REQUIRED":
          await message(response, 422, route.kind === "rename" ? "Display name not saved" : "Comment not posted",
            route.kind === "rename" ? "Your display name is chosen with your first comment." : "Choose a display name first.",
            back);
          return;
        default:
          await message(response, 400, "Not saved", "The form was not valid, so nothing was changed.", back);
          return;
      }
    }
  };

  /** The authenticated issuer never accepts an identity or destination from a form.
   * InfoAccess seals the original OAuth request and validates its CSRF; the existing
   * Atlas session is checked again at consent; the consumer commits the grant once. */
  const infoaccessLink = async (request:IncomingMessage,response:ServerResponse,pathname:string):Promise<void> => {
    const config=options.infoaccessAccountLink;
    const runtime=participation;
    const headers={"cache-control":PRIVATE,vary:"Cookie","referrer-policy":"strict-origin"};
    const clear=[cookieHeader(LINK_COOKIE,"",0)];
    const document=(body:string)=>'<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Connect InfoAccess</title><main><h1>Connect InfoAccess</h1>'+body+'</main></html>';
    const refuse=(status:number)=>write(response,status,HTML,document("<p>This connection request could not be completed. Start again from your MCP client.</p>"),headers,clear);
    if(!config||!runtime||runtime.settings.publicOrigin!==LINK_ISSUER_ORIGIN){write(response,404,TEXT,"Not found\n");return;}
    const now=clock();
    try {
      if(pathname===LINK_CONSENT_PATH+"/start"){
        if(request.method!=="POST"||request.headers.origin!==LINK_CONSUMER_ORIGIN){refuse(403);return;}
        const form=await readForm(request);
        const token=form.get("challenge");
        const challenge=form.getAll("challenge").length===1&&[...form.keys()].length===1?openLinkChallenge(token,config.key,now):null;
        if(!challenge||!token){refuse(400);return;}
        const remaining=challenge.exp-Math.floor(now.getTime()/1000);
        redirect(response,303,LINK_CONSENT_PATH,[cookieHeader(LINK_COOKIE,token,remaining)]);return;
      }
      if(request.method!=="GET"&&request.method!=="POST"){write(response,405,TEXT,"Method not allowed\n",{allow:"GET, POST"});return;}
      const challenge=openLinkChallenge(readCookie(request,LINK_COOKIE),config.key,now);
      if(!challenge){refuse(400);return;}
      const current=await currentSession(request,runtime,now);
      const session=current.session;
      if(!session){
        if(request.method==="POST"){refuse(403);return;}
        // The challenge arrived through a cross-origin form restricted to /start.
        // A redirect chain to the identity provider would violate that form's CSP.
        // An explicit link starts an independent navigation without forwarding the handoff.
        const login = signInHref(runtime.settings, LINK_CONSENT_PATH);
        write(response, 200, HTML, document('<p>Sign in to review the connection request.</p><p><a href="' +
          escapeHtml(login) + '">Sign in with your AskRigor account</a></p>'), headers, current.clear);
        return;
      }
      if(!session.accountKey){refuse(403);return;}
      const purpose="infoaccess-link:"+accountLinkRequestHash(challenge.requestToken);
      if(request.method==="GET"){
        if(declaresBody(request)){refuse(400);return;}
        const duration={session:"1 hour",days_7:"7 days",days_14:"14 days",days_30:"30 days",persistent:"Until disconnected"}[challenge.retention];
        write(response,200,HTML,document('<p>Allow <strong>'+escapeHtml(challenge.clientName)+'</strong> (client-provided name) to use InfoAccess through your AskRigor account?</p><p>Callback: <strong>'+escapeHtml(challenge.callbackOrigin)+'</strong></p><p>Connection duration: '+duration+'. Requests use your individual account quota. This does not purchase credits or authorize a charge.</p><form method="post" action="'+LINK_CONSENT_PATH+'"><input type="hidden" name="csrf" value="'+escapeHtml(csrfToken(runtime.settings,session,purpose))+'"><label><input type="checkbox" name="consent" value="yes" required>I recognize this client and agree to connect it.</label><p><button type="submit">Authorize connection</button></p></form>'),headers);
        return;
      }
      if(request.headers.origin!==LINK_ISSUER_ORIGIN){refuse(403);return;}
      const form=await readForm(request);
      if([...form.keys()].length!==2||form.getAll("csrf").length!==1||form.getAll("consent").length!==1||
         form.get("consent")!=="yes"||!validCsrfToken(runtime.settings,session,purpose,form.get("csrf"))){refuse(403);return;}
      const proof=issueAccountLinkGrant({accountKey:session.accountKey,requestHash:accountLinkRequestHash(challenge.requestToken),
        clientId:challenge.clientId,retention:challenge.retention},config.issuer,now);
      write(response,200,HTML,document('<p>Return to InfoAccess to complete authorization of your client.</p><form method="post" action="'+LINK_COMPLETE_URL+'"><input type="hidden" name="request" value="'+escapeHtml(challenge.requestToken)+'"><input type="hidden" name="proof" value="'+escapeHtml(proof)+'"><input type="hidden" name="retention" value="'+escapeHtml(challenge.retention)+'"><button type="submit">Complete connection</button></form>'),{...headers,"content-security-policy":"default-src 'none'; form-action "+LINK_COMPLETE_URL+"; frame-ancestors 'none'; base-uri 'none'"},clear);
    } catch(error) {
      refuse(error instanceof AtlasFormError?error.status:503);
    }
  };

  const handler: AtlasPagesHandler = {
    learningControlsConfigured: participation?.conversationLearning !== undefined && participation.researchPrivacy !== undefined,
    refuseTarget(request: IncomingMessage, response: ServerResponse): boolean {
      if (!isAtlasTarget(request.url)) return false;
      write(response, 404, TEXT, "Not found\n");
      return true;
    },

    async dispatch(request: IncomingMessage, response: ServerResponse, dispatchOptions: AtlasPagesDispatchOptions):
      Promise<boolean> {
      const { pathname } = dispatchOptions;
      if (!isAtlasPath(pathname)) return false;
      const method = request.method ?? "";
      if (pathname === USER_COUNTS_IMAGE_PATH) {
        // The home page always shows this image, so it answers even while the pages are off (then empty). Like the
        // stylesheet, it is outside the rate limit: every home page view asks for it, and it reads no session, page or
        // database but the day's one count. When nothing shows, it is an empty image, never an error the home page
        // would show as a broken image.
        if (method !== "GET" && method !== "HEAD") {
          write(response, 405, TEXT, "Method not allowed\n", { allow: "GET, HEAD", connection: "close" });
        } else {
          const view: UserCountsView = options.enabled ? await userCountsView() : { state: "off" };
          write(response, 200, SVG, renderUserCountsSvg(view), { "cache-control": "public, max-age=3600" });
        }
        return true;
      }
      if (!options.enabled) {
        write(response, 404, TEXT, "Not found\n");
        return true;
      }
      const route = atlasRouteOf(pathname, participation !== undefined, researchRequests, options.requestsPlugin === true, options.readerPages === true, traditions);
      if (route?.kind === "stylesheet") {
        if (method !== "GET" && method !== "HEAD") {
          write(response, 405, TEXT, "Method not allowed\n", { allow: "GET, HEAD", connection: "close" });
        } else {
          const hashed = atlasStylesheetAt(pathname);
          write(response, 200, "text/css; charset=utf-8", method === "HEAD" ? "" : hashed ?? (options.readerPages === true ? ATLAS_READER_CSS : ATLAS_CSS),
            { "cache-control": hashed === undefined ? "public, max-age=3600" : "public, max-age=31536000, immutable" });
        }
        return true;
      }
      const addressKey = addressLimitKey(atlasReaderAddress(request, publicHost, dispatchOptions.clientIp, proxySecret));
      const shared = options.rateLimiter === undefined ? dispatchOptions.requestLimits : undefined;
      let releaseRequest: (() => void) | undefined;
      let releaseAuthentication: (() => void) | undefined;
      const refuse = (refusal: LimitRefusal, scope?: "account" | "address") => {
        const seconds = refusal.retryAfterSeconds === 1 ? "1 second" : `${refusal.retryAfterSeconds} seconds`;
        const message = refusal.reason === "concurrency" ? "AskRigor is busy right now. Wait a few seconds, then reload this page."
          : scope === "account"
            ? `Your account has reached its limit for now. AskRigor chats on the same account count too. Wait ${seconds}, then reload this page.`
            : `Too many pages were opened from your connection in a short time. Wait ${seconds}, then reload this page.`;
        plainFailure(response, refusal.reason === "concurrency" ? 503 : 429,
          renderAtlasTooManyRequests(undefined, message, method === "POST"),
          { "retry-after": String(refusal.retryAfterSeconds), ...(method === "POST" ? { connection: "close" } : {}) });
      };
      try {
        if (shared === undefined) {
          // Standalone fixture handlers use the same anonymous table.
          const wait = rateLimiter.consumeWithRetry?.(addressKey) ?? (rateLimiter.consume(addressKey) ? 0 : 60);
          if (wait > 0) {
            refuse({ reason: "rate", retryAfterSeconds: wait }, "address");
            return true;
          }
          releaseRequest = publicConcurrencyLimiter.tryAcquire();
          if (!releaseRequest) {
            refuse({ reason: "concurrency", retryAfterSeconds: 2 });
            return true;
          }
        } else {
          let account: string | null | undefined;
          if (route?.kind !== "search" && participation !== undefined && openSession(participation.settings, readCookie(request, ATLAS_SESSION_COOKIE), clock()) !== undefined) {
            releaseAuthentication = shared.authentication();
            if (releaseAuthentication === undefined) { refuse({reason: "concurrency", retryAfterSeconds: 2}); return true; }
            try {
              const current = await currentSession(request, participation, clock(), method === "POST" ? "fail" : "read-as-signed-out");
              admittedSessions.set(request, current);
              account = current.session?.accountKey;
            } catch {
              plainFailure(response, 503, renderAtlasUnavailable());
              return true;
            }
          }
          if (account) {
            const {admission} = shared.account(account);
            if (!("release" in admission)) { refuse(admission, "account"); return true; }
            releaseRequest = admission.release;
          } else {
            releaseAuthentication?.(); releaseAuthentication = undefined;
            const admission = shared.public(addressKey);
            if (!("release" in admission)) { refuse(admission, "address"); return true; }
            releaseRequest = admission.release;
          }
        }
        if (pathname === LINK_CONSENT_PATH || pathname === LINK_CONSENT_PATH + "/start") {
          await infoaccessLink(request, response, pathname);
          return true;
        }
      if (route === undefined) {
        await failurePage(request, response, 404, renderAtlasNotFound);
        return true;
      }
      const allowed = FORM_KINDS.has(route.kind) || route.kind === "research-request-action" ? ["POST"] : SIGN_IN_KINDS.has(route.kind) ? ["GET"]
        : route.kind === "share" || route.kind === "person-claim" || route.kind === "research-request-review" ? ["GET", "HEAD", "POST"] : ["GET", "HEAD"];
      if (!allowed.includes(method)) {
        write(response, 405, TEXT, "Method not allowed\n", { allow: allowed.join(", "), connection: "close" });
        return true;
      }
      if (method !== "POST" && declaresBody(request)) {
        write(response, 400, TEXT, "Bad request\n", { connection: "close" });
        return true;
      }

      if (route.kind === "research-request-review") {
        const query = queryOf(request);
        const rawKind = query.get("kind");
        const kindFilter = rawKind==="proposal" || rawKind==="comment" || rawKind==="progress" ? rawKind : undefined;
        const rawOffset = Number(query.get("offset") ?? "0");
        const reviewOffset = Number.isSafeInteger(rawOffset) && rawOffset>0
          ? Math.floor(Math.min(rawOffset,2_147_483_600)/100)*100 : 0;
        const back = researchRequestReviewPath(kindFilter, reviewOffset);
        try {
          const runtime = participation;
          const moderation = options.requestModeration;
          if (!runtime || !moderation) { plainFailure(response,404,renderAtlasNotFound()); return true; }
          const {session,clear} = await currentSession(request,runtime,clock(),method==="POST"?"fail":"read-as-signed-out");
          if (!isOwner(session) || !session) { plainFailure(response,404,renderAtlasNotFound(),{"cache-control":PRIVATE}); return true; }
          const reader = await readerFor(runtime,back,session);
          const fail = (status:number,title:string,body:string) => messageFor(reader)(response,status,title,body,back,clear);
          if (method==="POST") {
            if (!sameSitePost(request,runtime.settings.publicOrigin)) { fail(403,"Form refused","Nothing changed."); return true; }
            const form = await readForm(request);
            if (!validCsrfToken(runtime.settings,session,"research-request-review",form.get("csrf"))) { fail(403,"Expired form","Reload the reading page. Nothing changed."); return true; }
            const kind=form.get("kind"), id=form.get("id"), target=form.get("request"), token=form.get("token"), action=form.get("action");
            if ((kind!=="proposal"&&kind!=="comment"&&kind!=="progress") || !id || !/^[1-9][0-9]{0,18}$/u.test(id) ||
                !target || !requestIdSchema.safeParse(target).success || !token || !/^[0-9a-f]{64}$/u.test(token)) {
              fail(400,"Invalid submission","Nothing changed."); return true;
            }
            let ok=false;
            if (action==="approve" && !options.requestsReadOnly) ok=await moderation.approve(kind,id,token);
            else if (action==="remove") ok=kind==="progress"?await moderation.moderateProgress(target,id):
              await moderation.moderate(target,kind==="proposal"?null:id);
            if (!ok) { fail(422,"Nothing changed","The text changed, was removed, or publication is paused. Reload and read the current copy."); return true; }
            redirect(response,303,back,clear); return true;
          }
          const page = checked({status:200,html:renderResearchRequestReview(await moderation.pending(kindFilter,reviewOffset),reader,
            csrfToken(runtime.settings,session,"research-request-review"),!options.requestsReadOnly,kindFilter,reviewOffset)});
          writeRenderedPage(response,page,{"cache-control":PRIVATE,vary:"Cookie","referrer-policy":"no-referrer"},clear);
        } catch (error) {
          if (error instanceof AtlasFormError) write(response,error.status,TEXT,error.status === 408 ? "Request timeout\n" : "Invalid form\n",{"cache-control":PRIVATE,connection:"close"});
          else if (!response.headersSent) plainFailure(response,503,renderAtlasUnavailable(),{"cache-control":PRIVATE});
        }
        return true;
      }
      if ((route.kind === "research-requests" && options.requestsPlugin) || route.kind === "research-request" || route.kind === "research-request-action") {
        try {
          const store = options.requestStore;
          if (!store) { plainFailure(response,503,renderAtlasUnavailable()); return true; }
          const now=clock();
          const runtime=participation;
          const {session,clear}=runtime ? await currentSession(request,runtime,now,method==="POST"?"fail":"read-as-signed-out") : {session:undefined,clear:[]};
          const id=route.kind==="research-requests"?null:route.id;
          const back=id===null?RESEARCH_REQUESTS_PATH:researchRequestPath(id);
          const reader=runtime?await readerFor(runtime,back,session):undefined;
          const fail=(status:number,title:string,body:string)=>messageFor(reader)(response,status,title,body,back,clear);
          if (route.kind==="research-request-action") {
            if (!runtime || !session) { if(runtime) signInFirst(response,runtime,back,clear); else fail(403,"Sign in required","Nothing changed."); return true; }
            if (!sameSitePost(request,runtime.settings.publicOrigin)) {fail(403,"Form refused","Nothing changed.");return true;}
            const form=await readForm(request);
            if(!validCsrfToken(runtime.settings,session,"research-request:"+id,form.get("csrf"))) {fail(403,"Expired form","Reload the proposal. Nothing changed.");return true;}
            const action=form.get("action");
            // A publication pause must not stop contributors from removing their own data.
            if(options.requestsReadOnly && !["withdraw","delete","unvote","delete_progress","moderate","moderate_progress"].includes(action??"")) {
              fail(503,"Discussion temporarily closed","Nothing changed.");return true;
            }
            if (!["withdraw","delete","unvote","delete_progress","moderate","moderate_progress"].includes(action??"") && !limits[action==="comment"||action==="progress"?"comments":action==="flag"||action==="flag_progress"?"reports":"votes"].consume(session.participantKey)) {
              fail(429,"Too many requests","Try again later. " + ATLAS_FORM_NOT_SENT);return true;
            }
            const comment=form.get("comment");
            if (comment!==null && !/^[1-9][0-9]{0,18}$/u.test(comment)) {fail(400,"Invalid comment","Nothing changed.");return true;}
            const progress=form.get("progress");
            if(progress!==null && !/^[1-9][0-9]{0,18}$/u.test(progress)) {fail(400,"Invalid research update","Nothing changed.");return true;}
            let ok=false;
            if(action==="progress") {
              const stage=RESEARCH_PROGRESS_STAGES.find(s=>s===form.get("stage"));
              const body=normalizedComment(form.get("body"));
              const problem=commentProblem(body);
              const rawReference=(form.get("reference")??"").trim();
              const reference=rawReference===""?null:researchProgressReference(rawReference);
              if(!stage||problem!==undefined||reference===undefined||form.get("confirm")!=="yes") {
                fail(422,"Research update refused",problem??"Choose a status, use a public DOI, PMID, PMCID or NCT number if giving a reference, and agree to send the exact text for reading and publication.");
                return true;
              }
              const result=await store.write(session.participantKey,"progress",id,{stage,body,reference});
              if (!result.ok && result.waitingKind==="progress" && typeof result.waiting==="number") {
                fail(422,"Research update not sent",`You have ${result.waiting} progress reports waiting to be read. A place is free again once one has been read.`); return true;
              }
              ok=result.ok;
            } else if(action==="delete_progress") {
              ok=(await store.write(session.participantKey,"delete_progress",id)).ok;
            } else if(action==="flag_progress" && progress!==null) {
              ok=(await store.write(session.participantKey,"flag_progress",id,{progress})).ok;
            } else if(action==="moderate_progress" && progress!==null) {
              if(!isOwner(session)||!options.requestModeration) {fail(403,"Not authorized","Nothing changed.");return true;}
              ok=await options.requestModeration.moderateProgress(id!,progress);
            } else if(action==="moderate") {
              if(!isOwner(session)||!options.requestModeration) {fail(403,"Not authorized","Nothing changed.");return true;}
              ok=await options.requestModeration.moderate(id!,comment);
            } else if(action==="vote"||action==="unvote"||action==="withdraw"||action==="delete"||action==="flag"||action==="comment") {
              const body=normalizedComment(form.get("body"));
              if(action==="comment") {
                const problem=commentProblem(body);
                if(problem!==undefined || form.get("confirm")!=="yes") {fail(422,"Comment refused",problem??"Agree to send this exact comment for reading and publication.");return true;}
              }
              const result=await store.write(session.participantKey,action,id,{...(comment?{comment}:{}),...(action==="comment"?{body}:{})});
              if (!result.ok && result.waitingKind==="comment" && typeof result.waiting==="number") {
                fail(422,"Comment not sent",`You have ${result.waiting} comments waiting to be read. A place is free again once one has been read.`); return true;
              }
              ok=result.ok;
            }
            if(!ok) {fail(422,"Nothing changed","The proposal or requested action is unavailable.");return true;}
            redirect(response,303,action==="withdraw"||(action==="moderate"&&comment===null)?RESEARCH_REQUESTS_PATH:back,clear);
            return true;
          }
          const query=queryOf(request);
          const category=requestCategorySchema.safeParse(query.get("category"));
          const newest=query.get("sort")==="new";
          const offset=Math.min(10000,Math.max(0,Number.parseInt(query.get("offset")??"0",10)||0));
          const rows=(await store.read(session?.participantKey??null,id,id===null&&category.success?category.data:null,newest,offset))
            .filter(row=>row.reviewed||(session!==undefined&&row.owned));
          if(id!==null&&rows.length===0){fail(404,"Proposal not found","This proposal is no longer listed.");return true;}
          const reviewCount = id===null && isOwner(session) && options.requestModeration
            ? (await options.requestModeration.pending()).total : undefined;
          const rendered=id===null?renderResearchRequestDirectory(rows,category.success?category.data:null,newest,offset,reader,!options.requestsReadOnly,reviewCount)
            :renderResearchRequestDetail(rows[0]!,offset,reader,runtime&&session?csrfToken(runtime.settings,session,"research-request:"+id):undefined,isOwner(session)&&options.requestModeration!==undefined,!options.requestsReadOnly);
          const page=checked({status:200,html:rendered});
          writeRenderedPage(response,page,{"cache-control":PRIVATE,vary:"Cookie","referrer-policy":"no-referrer"},clear);
        } catch(error) {
          if(error instanceof AtlasFormError) write(response,error.status,TEXT,error.status === 408 ? "Request timeout\n" : "Invalid form\n",{"cache-control":PRIVATE,connection:"close"});
          else if(!response.headersSent) plainFailure(response,503,renderAtlasUnavailable());
        }
        return true;
      }
      const source = options.source;
      // After the ordinary request admission. Only label-bearing publications are read;
      // a failed optional catalogue never prevents an ordinary Atlas page from loading.
      const traditionContext = atlasTraditionsContext.getStore();
      if (traditionContext !== undefined && source !== undefined && method !== "POST" && route.kind!=="sitemap" && route.kind!=="finding") {
        traditionContext.catalog = await getTraditionCatalog(source);
      }
      if (route.kind === "search") {
        // Queries are transient: no cache key, cached HTML, session inspection, account data, query log or write. The
        // search index they match against holds only the pages' public text. This still uses the common address
        // limiter and method/body checks above.
        const query = queryOf(request);
        const parsed = atlasSearchQuery(query.get("q"));
        try {
          if (parsed.query !== null && source === undefined) throw new Error("ATLAS_READER_UNAVAILABLE");
          const index = parsed.query === null ? null : await searchIndex.get(() => loadAtlasSearchIndex(source!,false,options.readerPages === true,options.readerPages === true));
          const results = parsed.query === null || index === null ? null : searchAtlasIndex(index,
            {search:parsed.query,page:searchPage(query)});
          const page = checked({ status: 200, html: renderAtlasSearch(readerLayout({ ...parsed, results }),
            participation === undefined ? undefined : signedOutReader("/atlas/search")) });
          writeRenderedPage(response, page, { "cache-control": PRIVATE, "referrer-policy": "no-referrer" });
        } catch {
          plainFailure(response, 503, renderAtlasUnavailable(), { "cache-control": PRIVATE, "referrer-policy": "no-referrer" });
        }
        return true;
      }
      if (route.kind === "users") {
        // The count's text page reads no Atlas data and no session: it is the same for every reader.
        const view = await userCountsView();
        if (view.state === "off") {
          // Not found, without the reader's session: this page reads none in any state.
          plainFailure(response, 404, renderAtlasNotFound());
          return true;
        }
        if (view.state === "unavailable") {
          plainFailure(response, 503, renderAtlasUnavailable());
          return true;
        }
        const page = checked({ status: 200,
          html: renderUserCountsPage(view, participation === undefined ? undefined : signedOutReader(pathname)) });
        writeRenderedPage(response, page);
        return true;
      }
      if (participation !== undefined && route.kind === "private-pages") {
        // The owner's page reads no Atlas data (the review of #418, finding 3): it needs no page reader.
        try {
          await ownerPagesRoute(request, response, participation, clock());
        } catch {
          if (!response.headersSent) plainFailure(response, 503, renderAtlasUnavailable());
        }
        return true;
      }
      const unavailable = () => {
        // A lost database reply can follow a committed deletion. Link to a fresh account view without another read.
        const deletion = route.kind === "record-delete" || route.kind === "record-delete-all" || route.kind === "forget";
        const page = deletion ? renderAtlasMessage("Deletion could not be confirmed",
          "Check your account to see what remains before sending another deletion request.",
          { href: ACCOUNT_PATH, text: "View my account" }) : renderAtlasUnavailable();
        plainFailure(response, 503, page);
      };
      if (source === undefined) {
        unavailable();
        return true;
      }
      try {
        const now = clock();
        if (route.kind === "person-claim") {
          await personClaimRoute(route.publicationNumber, request, response, source, addressKey, now);
          return true;
        }
        if (route.kind === "sitemap") {
          // Owner answer 224a: only reviewed findings and the pages that hold them, kept like a page.
          const sitemap = await cache.get(pathname, async () => ({ status: 200,
            html: renderAtlasSitemap(await loadAtlasSitemap(source, options.readerPages === true)) }));
          write(response, 200, "application/xml; charset=utf-8", sitemap.html);
          return true;
        }
        if (participation !== undefined && (route.kind === "sign-in" || route.kind === "callback")) {
          await signInRoute(route, request, response, participation, now);
          return true;
        }
        if (participation !== undefined && FORM_KINDS.has(route.kind)) {
          await formRoute(route as FormRoute, request, response, participation, source, addressKey, now);
          return true;
        }
        if (participation !== undefined && (route.kind === "record-steps" || route.kind === "record-download")) {
          await recordRoute(route, request, response, participation, now);
          return true;
        }
        if (participation !== undefined && route.kind === "account") {
          await accountRoute(request, response, participation, now);
          return true;
        }
        if (participation !== undefined && route.kind === "own-comments") {
          await ownCommentsRoute(request, response, participation, source, now);
          return true;
        }
        if (participation !== undefined && route.kind === "share") {
          await shareRoute(request, response, participation, now);
          return true;
        }
        if (participation !== undefined && route.kind === "own-reports") {
          await ownReportsRoute(request, response, participation, source, now);
          return true;
        }
        let pageRoute = route as Extract<AtlasRoute, { kind: "home" | "changes" | "topic" | "finding" | "findings" |
          "challenges" | "topics" | "health" | "traditions" | "tradition" | "society-and-history" | "subcategory" | "map" | "comment-maps" | "research-requests" | "report" | "dossier" }>;
        let cacheKey = pathname;
        if (pageRoute.kind === "findings") {
          const query = queryOf(request);
          const before = publicationCursor(query);
          const raw = query.get("filter");
          const filter = ATLAS_FINDING_FILTERS.find((value) => value === raw) ?? "all";
          const from = query.get("from"), name = query.get("tag");
          const tag = options.readerPages === true && from !== null && /^P-[1-9][0-9]{3,}$/u.test(from) &&
            name !== null && [...name].length <= 40 && name.trim() === name && name.length > 0
            ? {from,name} : undefined;
          pageRoute = { kind: "findings", filter, ...(before === undefined ? {} : { before }),
            ...(tag === undefined ? {} : {tag}) };
          cacheKey = `${pathname}?filter=${filter}${before === undefined ? "" : `&before=${before}`}${tag === undefined ? "" : `&from=${tag.from}&tag=${encodeURIComponent(tag.name)}`}`;
        }
        if (pageRoute.kind === "challenges") {
          const before = publicationCursor(queryOf(request));
          pageRoute = { kind: "challenges", ...(before === undefined ? {} : { before }) };
          cacheKey = `${pathname}${before === undefined ? "" : `?before=${before}`}`;
        }
        // AskRigor#477 stage 2 (Codex's review, findings 8 and 9): a topic's later page of research dossiers; and every
        // page that shows dossiers is kept under the number that moves with any change to them, in this process or
        // another, so a withdrawal or an erasure is never served from a cache. Unread, the page renders afresh.
        let dossierCache = true;
        // Only while dossiers show (Codex's re-review of stage 2): otherwise a topic's query is not read, as before.
        if (pageRoute.kind === "topic" && options.dossiers !== undefined) {
          const page = /^[1-9][0-9]{0,2}$/u.exec(queryOf(request).get("page") ?? "")?.[0];
          if (page !== undefined && page !== "1") {
            pageRoute = { kind: "topic", topicKey: pageRoute.topicKey, page: Number(page) };
            cacheKey = `${pathname}?page=${page}`;
          }
        }
        // The topics list after a label and key, only while dossiers show (Codex's re-review and third review of stage
        // 2); otherwise as before. A place needs both.
        if (pageRoute.kind === "topics" && options.dossiers !== undefined) {
          const query = queryOf(request);
          const key = /^[a-z0-9][a-z0-9._-]{0,199}$/u.exec(query.get("after") ?? "")?.[0];
          const label = query.get("after_label") ?? "";
          if (key !== undefined && label.length > 0 && label.length <= PUBLIC_DOSSIER_TOPIC_LABEL_LIMIT &&
            !/[\u0000-\u001f\u007f]/u.test(label)) {
            pageRoute = { kind: "topics", after: { label, key } };
            cacheKey = `${pathname}?after=${key}&after_label=${encodeURIComponent(label)}`;
          }
        }
        if (options.dossiers !== undefined &&
          (pageRoute.kind === "topic" || pageRoute.kind === "topics" || pageRoute.kind === "dossier")) {
          try {
            cacheKey = `${cacheKey}#dossiers=${await options.dossiers.generation()}`;
          } catch {
            dossierCache = false;
          }
        }
        // The catalogue key tracks the gated public projection after the next catalogue read
        // (at most ten seconds between processes; immediate on our signal). Detail HTML still
        // reads afresh: the target's label binding and finding must share a snapshot.
        const cachedPage = (key: string, make: () => Promise<RenderedAtlasPage>) =>
          dossierCache && !(traditions && pageRoute.kind==="finding") ? cache.get(
            traditions ? key+"#traditions="+traditionCatalogKey(traditionContext?.catalog) : key,make) : make();
        if (participation !== undefined) {
          const { session, clear: stale } = await currentSession(request, participation, now, "read-as-signed-out");
          const query = queryOf(request);
          const done = query.get("done") ?? "";
          const notice = noticeOf(done);
          const before = pageRoute.kind === "finding" ? commentCursor(query.get("before")) : undefined;
          if (session !== undefined || notice !== null || before !== undefined) {
            // Reader names and form tokens never enter the shared cache; known notices and older comments also
            // render afresh.
            const page = pageRoute.kind === "finding" ? await findingPage(source, pageRoute.publicationNumber, session, now, {
              notice,
              signedOut: (done === "signed-out" || done === "signed-out-everywhere") && session === undefined,
              ...(before === undefined ? {} : { before }),
            }) : pageRoute.kind === "report" ? await reportPage(source, pageRoute.publicId, session, done)
              : await render(pageRoute, source, await readerFor(participation, pathname, session, done));
            writeRenderedPage(response, page, { "cache-control": PRIVATE, vary: "Cookie" }, stale);
            return true;
          }
          const page = await cachedPage(cacheKey, () => render(pageRoute, source, signedOutReader(pathname)));
          writeRenderedPage(response, page, { vary: "Cookie" }, stale);
          return true;
        }
        const page = await cachedPage(cacheKey, () => render(pageRoute, source));
        writeRenderedPage(response, page);
      } catch {
        if (!response.headersSent) unavailable();
      }
      return true;
      } finally { releaseRequest?.(); releaseAuthentication?.(); admittedSessions.delete(request); }
    },
  };
  return Object.freeze({
    learningControlsConfigured: handler.learningControlsConfigured,
    refuseTarget: handler.refuseTarget,
    dispatch: (request: IncomingMessage, response: ServerResponse, dispatchOptions: AtlasPagesDispatchOptions) =>
      atlasReaderLayout.run(options.readerPages === true, () =>
        atlasResearchRequests.run(researchRequests, () => traditions ? atlasTraditionsContext.run({},handler.dispatch,request,response,dispatchOptions) : handler.dispatch(request,response,dispatchOptions))),
  });
}

/** What the research server shares with the pages, so they read as its connector does. */
export interface AtlasPagesSharedParts {
  readerCommand?: ResearchDossierStore["readerCommand"];
  readerAvailable?: boolean;
  /** The connector's research access service; without it the pages make their own, on the same access role. */
  researchRecord?: ResearchRecordStore;
  flushResearchRecordFailures?: (accountKey: string) => Promise<void>;
  researchAccess?: AtlasFeaturesRuntime["research"] &
    Partial<Pick<ResearchContributorAccessService, "failedSearchPreference" | "setKeepFailedSearches" |
      "fullCallLogPreference" | "setKeepFullCallLog" | "readAnswerPreferences" | "saveAnswerPreferences" |
      "clearAnswerPreferences" | "setCheckBackMinutesByKey" | "storedResearchPrivacy" | "setResearchPrivacy" | "conversationLearningPreference" | "setConversationLearning" | "privacyChoiceRevision">>;
  /** The research-access database's two aggregates for the public user count, on the connector's pool. */
  userCounts?: ResearchUserCountsSource;
  /** The subjects the connector's owner review admits (ASKRIGOR_OAUTH_ALLOWED_SUBJECT). */
  ownerSubjects?: ReadonlySet<string>;
}

/**
 * Votes, comments and sign-in from the environment, all or nothing: ASKRIGOR_ATLAS_PARTICIPATION=enabled; the session
 * key and the participant secret (ASKRIGOR_ATLAS_SESSION_KEY_BASE64URL and ASKRIGOR_ATLAS_PARTICIPANT_SECRET_BASE64URL,
 * 32 bytes each, different from each other and from the identity secret); the research access configuration, for the
 * identity secret the connector derives account keys with
 * and the access role's database; the Atlas's Auth0 application (ASKRIGOR_ATLAS_AUTH0_CLIENT_ID and
 * ASKRIGOR_ATLAS_AUTH0_CLIENT_SECRET); and the tenant the connector uses (ASKRIGOR_OAUTH_ISSUER_URL and
 * ASKRIGOR_OAUTH_JWKS_URL). Without any of them, undefined: the pages show no form and no sign-in link. The account
 * page's features read the research account through the connector's service, on the access role the participation
 * store already uses, and the server's settings. The owner's private page comes with them when an owner subject is set
 * (atlasOwnerFromEnv); a bad owner setting leaves only that page without an owner.
 */
export function atlasParticipationFromEnv(env: NodeJS.ProcessEnv = process.env, shared: AtlasPagesSharedParts = {}):
  AtlasParticipationRuntime | undefined {
  if (env.ASKRIGOR_ATLAS_PARTICIPATION?.trim() !== "enabled") return undefined;
  try {
    const sessionKey = secretFromBase64Url(env.ASKRIGOR_ATLAS_SESSION_KEY_BASE64URL);
    const participantSecret = secretFromBase64Url(env.ASKRIGOR_ATLAS_PARTICIPANT_SECRET_BASE64URL);
    const publicOrigin = publicOriginFrom(env.ASKRIGOR_ATLAS_PUBLIC_ORIGIN);
    const access = researchContributorAccessConfigFromEnv(env);
    const clientId = env.ASKRIGOR_ATLAS_AUTH0_CLIENT_ID?.trim();
    const clientSecret = env.ASKRIGOR_ATLAS_AUTH0_CLIENT_SECRET?.trim();
    const issuer = new URL(env.ASKRIGOR_OAUTH_ISSUER_URL?.trim() ?? "");
    const jwks = new URL(env.ASKRIGOR_OAUTH_JWKS_URL?.trim() ?? "");
    if (sessionKey === undefined || participantSecret === undefined || publicOrigin === undefined ||
      access === undefined || clientId === undefined || !/^[A-Za-z0-9._-]{1,200}$/u.test(clientId) ||
      clientSecret === undefined || clientSecret.length < 16 || issuer.protocol !== "https:" || jwks.protocol !== "https:") {
      return undefined;
    }
    // Three secrets for three uses: none may be another.
    const secrets = [sessionKey, participantSecret, access.identitySecret].map((secret) => Buffer.from(secret).toString("hex"));
    if (new Set(secrets).size !== secrets.length) return undefined;
    const settings: AtlasParticipationSettings = { publicOrigin, sessionKey, participantSecret, identitySecret: access.identitySecret };
    const owner = atlasOwnerFromEnv(env, settings);
    // The owner's research account keys, derived once; a subject the derivation refuses is no one's.
    const ownerAccountKeys = new Set([...shared.ownerSubjects ?? []].flatMap((subject) => {
      try {
        return [researchAccountKeyForSubject(access.identitySecret, subject)];
      } catch {
        return [];
      }
    }));
    const poolOptions = researchAccessPoolOptions(access);
    const research = shared.researchAccess ?? new ResearchContributorAccessService({
      store: new PostgresResearchContributorAccessStore(poolOptions),
      identitySecret: access.identitySecret,
      ...(shared.ownerSubjects === undefined ? {} : { ownerSubjects: shared.ownerSubjects }),
    });
    return {
      settings,
      ...(owner === undefined ? {} : { owner }),
      readerCommand: shared.readerCommand,
      readerAvailable: shared.readerAvailable,
      store: announcingParticipationStore(new PostgresAtlasParticipationStore(poolOptions)),
      // Owner answer 229a: people's reports, through the same role's four report functions.
      reports: new PostgresAtlasReportStore(poolOptions),
      signIn: { issuerUrl: issuer, clientId, clientSecret, jwks: createRemoteJWKSet(jwks) },
      ...(research.failedSearchPreference === undefined || research.setKeepFailedSearches === undefined ? {} : {
        failedSearches: {
          read: (accountKey: string) => keepFailedSearches({ failedSearchPreference: research.failedSearchPreference!.bind(research) },
            accountKey, env),
          write: research.setKeepFailedSearches.bind(research),
        },
      }),
      ...(shared.researchRecord === undefined ? {} : {
        researchRecord: {
          get geminiFinalCheckMode() { return geminiFinalCheckModeFromEnv(env.ASKRIGOR_GEMINI_FINAL_CHECK ?? ""); },
          isDevAccount: (key: string) => fullCallLogByDefault(key, env),
          enabled: (key: string) => shared.researchRecord!.preference(key, fullCallLogByDefault(key, env)),
          setPreference: shared.researchRecord.setPreference.bind(shared.researchRecord),
          list: async (key: string) => {
            await shared.flushResearchRecordFailures?.(key);
            return shared.researchRecord!.list(key);
          },
          steps: shared.researchRecord.steps.bind(shared.researchRecord),
          ungroupedTimelineIds: shared.researchRecord.ungroupedTimelineIds.bind(shared.researchRecord),
          exportIds: shared.researchRecord.exportIds.bind(shared.researchRecord),
          stepsById: shared.researchRecord.stepsById.bind(shared.researchRecord),
          deleteConfirmed: shared.researchRecord.deleteConfirmed.bind(shared.researchRecord),
        },
      }),
      // switch: research-privacy
      ...(env.ASKRIGOR_RESEARCH_PRIVACY !== "dev" || research.storedResearchPrivacy === undefined || research.setResearchPrivacy === undefined || research.privacyChoiceRevision === undefined ? {} : {
        privacyChoiceRevision: (key: string) => devAccountKeysFromEnv(env.ASKRIGOR_DEV_ACCOUNT_KEYS).has(key.slice(0, 12)) ? research.privacyChoiceRevision!(key) : Promise.resolve(undefined),
        researchPrivacy: {
          read: (key: string) => devAccountKeysFromEnv(env.ASKRIGOR_DEV_ACCOUNT_KEYS).has(key.slice(0, 12)) ? research.storedResearchPrivacy!(key) : Promise.resolve(undefined),
          write: (key: string, level, expected, revision) => devAccountKeysFromEnv(env.ASKRIGOR_DEV_ACCOUNT_KEYS).has(key.slice(0, 12)) ? research.setResearchPrivacy!(key, level, expected, revision) : Promise.resolve(false),
        },
      }),
      // switch: conversation-learning, research-privacy
      ...(env.ASKRIGOR_CONVERSATION_LEARNING !== "dev" || env.ASKRIGOR_RESEARCH_PRIVACY !== "dev" ||
          research.conversationLearningPreference === undefined || research.setConversationLearning === undefined || research.privacyChoiceRevision === undefined ? {} : {
        conversationLearning: {
          available: (key: string) => devAccountKeysFromEnv(env.ASKRIGOR_DEV_ACCOUNT_KEYS).has(key.slice(0, 12)),
          read: (key: string) => devAccountKeysFromEnv(env.ASKRIGOR_DEV_ACCOUNT_KEYS).has(key.slice(0, 12))
            ? research.conversationLearningPreference!(key) : Promise.resolve(undefined),
          write: (key: string, enabled: boolean, expected?: boolean, revision?: string) => devAccountKeysFromEnv(env.ASKRIGOR_DEV_ACCOUNT_KEYS).has(key.slice(0, 12))
            ? research.setConversationLearning!(key, enabled, expected, revision) : Promise.resolve(false),
        },
      }),
      ...(research.fullCallLogPreference === undefined || research.setKeepFullCallLog === undefined ? {} : {
        fullCallLog: {
          read: (accountKey: string) => fullCallLogPreference({
            fullCallLogPreference: research.fullCallLogPreference!.bind(research),
          }, accountKey, env),
          write: research.setKeepFullCallLog.bind(research),
        },
      }),
      ...(research.readAnswerPreferences && research.saveAnswerPreferences && research.clearAnswerPreferences && research.setCheckBackMinutesByKey ? {
        preferences: {service: {
          readAnswerPreferences:research.readAnswerPreferences.bind(research),
          saveAnswerPreferences:research.saveAnswerPreferences.bind(research),
          clearAnswerPreferences:research.clearAnswerPreferences.bind(research),
          setCheckBackMinutesByKey:research.setCheckBackMinutesByKey.bind(research),
          activeAccountByKey:research.activeAccountByKey.bind(research),
        }, enabled:(accountKey:string)=>accountPreferencesEnabled(accountKey,env)},
      } : {}),
      features: {
        research,
        server: atlasServerFeaturesFromEnv(env),
        ownerAccountKeys,
        devAccountKeys: () => devAccountKeysFromEnv(env.ASKRIGOR_DEV_ACCOUNT_KEYS),
      },
    };
  } catch {
    return undefined;
  }
}

// A subject as the connector binds one (oauth-resource-server.ts): no white space or control character, at most 512.
const OWNER_SUBJECT = /^[^\s\u0000-\u001f\u007f]{1,512}$/u;

/**
 * The owner on the Atlas, from the environment: the subjects the owner signs in with, as participant keys. The
 * connector's owner subject (ASKRIGOR_OAUTH_ALLOWED_SUBJECT, the subject case review is limited to) is the owner's: the
 * Atlas's sign-in checks ID tokens from the same tenant (ASKRIGOR_OAUTH_ISSUER_URL) and takes their subject as it is, so
 * the same login gives the same subject. ASKRIGOR_ATLAS_OWNER_SUBJECT names another login of the owner's, for an owner who
 * signs in to the Atlas otherwise. A value that is not a subject is left out; none, and no one is the owner. The private
 * comment maps file (ASKRIGOR_PRIVATE_COMMENT_MAPS_FILE) is a path on the server, outside the image.
 */
export function atlasOwnerFromEnv(env: NodeJS.ProcessEnv, settings: AtlasParticipationSettings): AtlasOwnerRuntime | undefined {
  const participantKeys = new Set([env.ASKRIGOR_OAUTH_ALLOWED_SUBJECT, env.ASKRIGOR_ATLAS_OWNER_SUBJECT].flatMap((subject) => {
    if (subject === undefined || !OWNER_SUBJECT.test(subject)) return [];
    try {
      return [participantKeyFor(settings, subject)];
    } catch {
      return [];
    }
  }));
  if (participantKeys.size === 0) return undefined;
  const mapsFile = env.ASKRIGOR_PRIVATE_COMMENT_MAPS_FILE?.trim();
  return { participantKeys, ...(mapsFile === undefined || mapsFile === "" ? {} : { commentMapsFile: mapsFile }) };
}

/**
 * The pages from the environment: switched off unless ASKRIGOR_ATLAS_PAGES=enabled, and reading through the
 * living-evidence reader (ASKRIGOR_LIVING_EVIDENCE_REUSE_ENABLED=true with its reader URL, the SELECT-only role); switched
 * on without a usable reader configuration, every page answers 503 and the server runs on. Votes and comments come with
 * them when atlasParticipationFromEnv finds every part configured.
 */
export function infoaccessAccountLinkFromEnv(env:NodeJS.ProcessEnv):CreateAtlasPagesHandlerOptions["infoaccessAccountLink"] {
  if(env.ASKRIGOR_INFOACCESS_ACCOUNT_LINK!=="enabled")return undefined;
  try{
    const key=accountLinkKeyFromEnv(env.ASKRIGOR_INFOACCESS_ACCOUNT_LINK_HANDOFF_KEY??"");
    const encoded=env.ASKRIGOR_INFOACCESS_ACCOUNT_LINK_ISSUER_PKCS8??"";
    if(!key||!/^[A-Za-z0-9_-]+$/.test(encoded))return undefined;
    const issuer=createPrivateKey({key:Buffer.from(encoded,"base64url"),format:"der",type:"pkcs8"});
    return issuer.asymmetricKeyType==="ed25519"?{key,issuer}:undefined;
  }catch{return undefined;}
}
export function createAtlasPagesHandlerFromEnv(env: NodeJS.ProcessEnv = process.env, shared: AtlasPagesSharedParts = {}):
  AtlasPagesHandler {
  // Atlas Release B: the dispute texts' 90-day deletion and the owner's notices run whenever the review role is
  // configured, before the pages' own switch is read (Codex's second review of B): pages or mark off, they still run.
  const retention = startAtlasPersonRetentionFromEnv(env);
  if (!atlasPagesEnabledFromEnv(env.ASKRIGOR_ATLAS_PAGES)) return createAtlasPagesHandler({ enabled: false });
  let source: AtlasPageSource | undefined;
  let dossiers: PublicDossierPageSource | undefined;
  // Atlas Release B: the whole feature is off until ASKRIGOR_ATLAS_PERSON_MARK names when it was switched on.
  const personSince = personMarkSinceFromEnv(env);
  try {
    const reader = livingEvidenceReuseConfigFromEnv(env);
    const readerOptions = reader === undefined ? undefined : {
      connectionString: reader.connectionString,
      schema: reader.schema,
      ssl: reader.ssl,
      connectionTimeoutMillis: reader.connectionTimeoutMillis,
      queryTimeoutMillis: reader.queryTimeoutMillis,
      statementTimeoutMillis: reader.statementTimeoutMillis,
    };
    source = readerOptions === undefined ? undefined : new PostgresAtlasPageSource({
      ...readerOptions,
      ...(personSince === undefined ? {} : { personClaimsSince: personSince }),
    });
    // AskRigor#477 stage 2: the dossiers' shown copies, through the same reader, only with ASKRIGOR_PUBLIC_DOSSIERS.
    dossiers = readerOptions === undefined || !dossierPagesEnabledFromEnv(env.ASKRIGOR_PUBLIC_DOSSIERS) ? undefined
      : new PostgresPublicDossierPageSource(readerOptions);
  } catch {
    source = undefined;
    dossiers = undefined;
  }
  const started = startAtlasPersonClaimsFromEnv(env, source, retention.store, personSince !== undefined);
  const personClaims: { store?: AtlasPersonClaimStore } | undefined = personSince === undefined || source === undefined
    ? undefined : started.store === undefined ? {} : { store: started.store };
  const participation = atlasParticipationFromEnv(env, shared);
  // Keep the erasure path even with the listing switched off. Migration 0088 and grants precede this runtime.
  const requests = atlasResearchRequestDoorFromEnv(env);
  const requestModeration = requests ? atlasResearchRequestModerationFromEnv(env) : undefined;
  return createAtlasPagesHandler({
    enabled: true,
    readerPages: atlasReaderPagesEnabledFromEnv(env.ASKRIGOR_ATLAS_READER_PAGES),
    traditions: env.ASKRIGOR_ATLAS_TRADITIONS === "enabled",
    researchRequests: env.ASKRIGOR_ATLAS_RESEARCH_REQUESTS === "enabled",
    ...(requests ? { requestStore: requests.store } : {}),
    ...(requestModeration ? { requestModeration } : {}),
    requestsPlugin: requests?.enabled === true || requests?.readOnly === true,
    requestsReadOnly: requests?.readOnly === true,
    infoaccessAccountLink: infoaccessAccountLinkFromEnv(env),
    publicOrigin: publicOriginFrom(env.ASKRIGOR_ATLAS_PUBLIC_ORIGIN) ?? null,
    proxySecret: proxySecretFrom(env),
    source,
    ...(participation === undefined ? {} : { participation }),
    userCounts: publicUserCountsFromEnv(env, shared.userCounts),
    ...(dossiers === undefined ? {} : { dossiers }),
    ...(personClaims === undefined ? {} : { personClaims }),
  });
}
