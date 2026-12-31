export {
  ALLOWED_UPSTREAM_HOSTS,
  fetchDiscoveredDocument,
  DiscoveredDocumentError,
  type DiscoveredDocumentFetchRuntime,
  fetchJson,
  fetchText,
  withUpstreamRequestObserver,
  type UpstreamFetchOptions,
} from "./http.js";
export { FullTextBudget, fullTextSignal, withFullTextRequest, fullTextReplyRemaining, FULL_TEXT_REPLY_MS, FULL_TEXT_RETRIEVAL_MS, FULL_TEXT_PAGE_MS } from "./full-text-budget.js";
export { decodeCursor, encodeCursor } from "./cursor.js";
export { FORUM_READER_USER_AGENT, pagePickedAfterFirst, readForumPage, type ForumPage, type ForumPageRuntime } from "./forum-page.js";
export { parseRobotsTxt, robotsTxtAllows, robotsResponseAllows, type RobotsGroup, type RobotsRule } from "./robots-txt.js";
export {
  fetchPubmedRecord,
  pubmedAbstractSections,
  pubmedRegistryByline,
  pubmedNoticeMetadata, pubmedNoticeIndex, lookupPubmedNoticeRecords, PubmedNoticeIndex,
  type PubmedNoticeRecord, type PubmedNoticeLookup, type PubmedCorrectionLink,
  searchPubmed,
  type PubmedAbstractSection,
  type PubmedConfig,
  type PubmedDateRange,
  type PubmedRecord,
  type PubmedRecordDate,
  type PubmedSearchRecord,
  type SearchPubmedInput
} from "./pubmed.js";
export {
  searchEuropePmc,
  type EuropePmcDateRange,
  type EuropePmcRecord,
  type SearchEuropePmcInput
} from "./europe-pmc.js";
export {
  fetchEuropePmcFullText,
  fetchNcbiPmcFullText,
  type EuropePmcFullTextArticle
} from "./europe-pmc-full-text.js";
export {
  abstractFromInvertedIndex,
  OPENALEX_ABSTRACT_MAX_CHARACTERS,
  OPENALEX_DEFAULT_PAGE_SIZE,
  OPENALEX_LIMITATIONS,
  OPENALEX_MAX_PAGE_SIZE,
  searchOpenAlex,
  type OpenAlexRecord,
  type SearchOpenAlexInput
} from "./openalex.js";
export {
  resolveUnpaywallOpenAccess,
  type UnpaywallConfig,
  type UnpaywallOpenAccessData,
  type UnpaywallOpenLocation
} from "./unpaywall.js";
export {
  acquireUnpaywallFullText,
  extractAuditablePdf,
  type AcquireUnpaywallFullTextRuntime,
  type UnpaywallFullTextData
} from "./unpaywall-full-text.js";
export {
  acquireOpenFullText,
  type OwnerLibraryPdf,
  type OwnerLibraryErrorCode,
  type AcquireOpenFullTextInput,
  type AcquireOpenFullTextRuntime,
  type OpenFullTextAcquisitionData
} from "./open-full-text.js";
export {
  buildHtmlTableFacts,
  buildJatsTableFacts,
  unavailableTableFacts,
  TABLE_FACTS_VERSION,
  TABLE_FACT_LIMITS,
  TABLE_FACT_REASONS,
  TABLE_STATUSES,
  type TableFact,
  type TableFactsCell,
  type TableFactsDocument,
  type TableFactsTable,
  type TableRefusal
} from "./publisher-table-facts.js";
export { TableWork } from "./publisher-table-work.js";
export { TABLE_LIMITS, type HtmlTableBinding } from "./publisher-table-index.js";
export {
  indexJatsStudyDocument,
  jatsStudyBlockSchema,
  jatsStudyIndexSchema,
  type JatsStudyBlock,
  type JatsStudyIndex
} from "./jats-study-index.js";
export {
  auditableDocumentBlockSchema,
  auditableDocumentIndexSchema,
  documentDeclaredDoi,
  PDF_ARTICLE_BODY_SECTION,
  toAuditableDocumentIndex,
  type AuditableDocumentBlock,
  type AuditableDocumentIndex
} from "./auditable-document-index.js";
export {
  fetchClinicalTrial,
  searchClinicalTrials,
  type ClinicalTrial,
  type ClinicalTrialEnrollment,
  type ClinicalTrialIntervention,
  type ClinicalTrialOutcome,
  type ClinicalTrialReference,
  type ClinicalTrialRegistration,
  type ClinicalTrialSecondaryId,
  type ClinicalTrialSite,
  type SearchClinicalTrialsInput
} from "./clinical-trials.js";
export { projectPostedTrialResults, type PostedTrialResults, type PostedTrialOutcome, type PostedTrialEvent } from "./clinical-trial-posted-results.js";
export {
  checkCrossrefPublicationIntegrity,
  checkCrossrefPublicationIntegrityBatch,
  retractionStatusFromIntegrity,
  checkRetractionStatus,
  resolveDoi,
  crossrefRegistryByline,
  type CrossrefConfig,
  type CrossrefPublicationIntegrityData,
  type CrossrefCandidate,
  type ResolveDoiData,
  type RetractionEvidence,
  type RetractionStatus,
  type RetractionStatusData
} from "./crossref.js";
export { decodedDoi, DOI_PATTERN, doiFromInput, doiUrl, escapedDoi, normalizeDoiIdentifier } from "./doi.js";
export {
  lookupForrtReplicationRelationships,
  type ForrtReplicationLookupData,
} from "./forrt-replication.js";
export {
  adaptPubpeerAuthorizedRecord,
  pubpeerAuthorizedFailureSchema,
  pubpeerAuthorizedRecordSchema,
  pubpeerAuthorizedResponseSchema,
  type PubpeerPostPublicationLookupData,
} from "./pubpeer-postpublication.js";
export {
  adaptEpistemonikosAuthorizedRecord,
  epistemonikosAuthorizedFailureSchema,
  epistemonikosAuthorizedRecordSchema,
  epistemonikosAuthorizedResponseSchema,
  type EpistemonikosReviewAncestryLookupData,
} from "./epistemonikos-ancestry.js";
export {
  RETRACTION_WATCH_GITLAB_PROJECT_ID,
  RETRACTION_WATCH_HEADERS,
  RETRACTION_WATCH_SOURCE_PATH,
  RETRACTION_WATCH_SOURCE_REF,
  RETRACTION_WATCH_SOURCE_REPOSITORY,
  buildRetractionWatchSnapshot,
  derivePublicationRecordState,
  fetchOfficialRetractionWatchSource,
  installRetractionWatchSnapshot,
  loadVerifiedRetractionWatchSnapshot,
  retractionWatchSnapshotIdForSource,
  retractionWatchSnapshotManifestSchema,
  retractionWatchSnapshotPointerSchema,
  rollbackRetractionWatchSnapshot,
  type BuildRetractionWatchSnapshotInput,
  type InstallRetractionWatchSnapshotInput,
  type LoadRetractionWatchSnapshotInput,
  type OfficialRetractionWatchSource,
  type RetractionWatchNormalizedRecord,
  type RetractionWatchPmidLookupData,
  type RetractionWatchPublicationIntegrityData,
  type RetractionWatchSnapshotManifest,
  type RetractionWatchSnapshotPointer,
  type RetractionWatchSnapshotReader,
  type RetractionWatchSnapshotSourceIdentity,
} from "./retraction-watch-snapshot.js";
export {
  getYoutubeComments,
  getYoutubeVideo,
  parseYoutubeVideoId,
  searchYoutube,
  searchYoutubeComments,
  youtubeCommentDataSchema,
  youtubeCommentFailureDataSchema,
  youtubeCommentManifestSchema,
  youtubeCommentSchema,
  youtubeCommentContentAccessShape,
  unreadYoutubeCommentContent,
  youtubeCommentContentReadable,
  youtubeCountSchema,
  youtubeDurationSchema,
  youtubeLiveStateSchema,
  youtubePrivacyStatusSchema,
  youtubeSearchRecordListSchema,
  youtubeSearchRecordSchema,
  youtubeTimestampSchema,
  youtubeVideoDataSchema,
  youtubeVideoFailureDataSchema,
  youtubeVideoIdSchema,
  YOUTUBE_SEARCH_QUOTA_EXHAUSTED_CODE,
  DEFAULT_YOUTUBE_COMMENT_RETRIEVAL_BUDGETS,
  MIN_YOUTUBE_COMMENT_OUTPUT_BYTES,
  type GetYoutubeCommentsInput,
  type SearchYoutubeCommentsInput,
  type SearchYoutubeInput,
  type YoutubeComment,
  type YoutubeCommentData,
  type YoutubeCommentManifest,
  type YoutubeCommentRetrievalBudgets,
  type YoutubeCommentRetrievalRuntime,
  type YoutubeConfig,
  type YoutubeRequestRuntime,
  type YoutubeReplyCountMismatch,
  type YoutubeSearchRecord,
  type YoutubeVideo
} from "./youtube.js";
export {
  getYoutubeCommentSegment,
  getYoutubeCommentsByIds,
  type YoutubeCommentSegmentCursor,
  type YoutubeCommentRefetchRuntime,
  type YoutubeCommentSegmentResult,
  type YoutubeCommentSegmentRuntime
} from "./youtube-comment-segment.js";
export {
  lookupRedditThread,
  lookupRedditThreads,
  redditPostId,
  type RedditThreadLookup
} from "./reddit-thread.js";
export {
  GEMINI_YOUTUBE_CANDIDATE_CONTRACT,
  GEMINI_YOUTUBE_CANDIDATE_LEGACY_CONTRACT,
  GEMINI_YOUTUBE_CANDIDATE_LEGACY_PACKET_VERSION,
  GEMINI_YOUTUBE_CANDIDATE_MODE,
  GEMINI_YOUTUBE_CANDIDATE_PACKET_NAME,
  GEMINI_YOUTUBE_CANDIDATE_PACKET_VERSION,
  GEMINI_YOUTUBE_SUMMARY_BASIS,
  LEGACY_SPARK_YOUTUBE_SUMMARY_BASIS,
  MAX_GEMINI_YOUTUBE_CANDIDATE_RESPONSE_BYTES,
  GeminiYoutubeCandidateHandoffError,
  geminiTitleOnlyCandidateSchema,
  geminiYoutubeCandidatePacketSchema,
  geminiYoutubeCandidateV2PacketSchema,
  geminiYoutubeCandidateFrontierSchema,
  geminiYoutubeCandidateValidationReceiptSchema,
  geminiYoutubeDiscoveryPurposeSchema,
  geminiYoutubeInterventionFamilySchema,
  GEMINI_YOUTUBE_OFFERED_TREATMENT_KINDS,
  GEMINI_YOUTUBE_TREATMENT_KIND_MESSAGE,
  geminiYoutubeSummaryBasisSchema,
  parseGeminiYoutubeCandidateHandoff,
  deriveGeminiYoutubeCandidateFrontier,
  validateGeminiYoutubeCandidateHandoff,
  checkYoutubeCandidateIdentities,
  youtubeChannelsEqual,
  youtubeTitleLookupKey,
  youtubeTitlesEqual,
  type DeclaredYoutubeCandidate,
  type YoutubeCandidateIdentityCheck,
  type GeminiYoutubeCandidateHandoffErrorCode,
  type GeminiYoutubeCandidateHandoffIssue,
  type GeminiYoutubeCandidatePacket,
  type GeminiYoutubeCandidateValidationDependencies,
  type GeminiYoutubeCandidateValidationReceipt
} from "./gemini-youtube-candidate-handoff.js";
export {
  GEMINI_YOUTUBE_SCOUT_MAX_OUTPUT_TOKENS,
  GEMINI_YOUTUBE_SCOUT_MODEL,
  GEMINI_YOUTUBE_SCOUT_MAX_SEARCH_QUERIES,
  GEMINI_YOUTUBE_SCOUT_MAX_TITLE_ONLY_CANDIDATES,
  GEMINI_YOUTUBE_SCOUT_MAX_REDISCOVERY_LEADS,
  GEMINI_YOUTUBE_SCOUT_MAX_LEAD_CHARACTERS,
  GEMINI_YOUTUBE_BACKGROUND_REQUEST_TIMEOUT_MS,
  advanceGeminiYoutubeScoutBackground,
  deleteGeminiYoutubeScoutInteraction,
  geminiYoutubeScoutBackgroundCheckpointSchema,
  geminiYoutubeScoutLanguageSchema,
  scoutGeminiYoutubeCandidates,
  type GeminiYoutubeScoutBackgroundAdvance,
  type GeminiYoutubeScoutBackgroundCheckpoint,
  type GeminiYoutubeScoutConfig,
  type GeminiYoutubeScoutData,
  type GeminiYoutubeScoutInput,
  type GeminiYoutubeScoutNeverStarted
} from "./gemini-youtube-scout.js";
export {
  GEMINI_VIDEO_BOUNDARY_CODES,
  GEMINI_VIDEO_MAX_CLAIMS,
  GEMINI_VIDEO_MAX_POLLS,
  GEMINI_VIDEO_MODEL,
  GEMINI_VIDEO_MOMENT_SPAN_SECONDS,
  GEMINI_VIDEO_REQUEST_TIMEOUT_MS,
  VIDEO_RELATIONSHIP_TYPES,
  VIDEO_RELATIONSHIP_SCOPES,
  advanceGeminiVideoPass,
  buildGeminiVideoRequest,
  deleteGeminiVideoInteraction,
  formatVideoTime,
  geminiVideoCheckpointSchema,
  geminiVideoClaimSchema,
  geminiVideoRelationshipSchema,
  geminiVideoCaveatSchema,
  geminiVideoClaimsReportSchema,
  geminiVideoMomentReportSchema,
  geminiVideoRequestSchema,
  geminiVideoWatchUrl,
  parseVideoTime,
  type GeminiVideoAdvance,
  type GeminiVideoBoundaryCode,
  type GeminiVideoCheckpoint,
  type GeminiVideoClaimsReport,
  type GeminiVideoConfig,
  type GeminiVideoMomentReport,
  type GeminiVideoRequest,
  type GeminiVideoUsage
} from "./gemini-video-claims.js";
export {
  DEFAULT_GEMINI_MODEL_SETTING,
  GEMINI_MODEL_IDS,
  GEMINI_MODEL_TRIAL_ARMS,
  GEMINI_SEARCH_QUERY_NANO_USD,
  GEMINI_THINKING_LEVELS,
  geminiModelIdSchema,
  geminiModelTrialSetting,
  geminiThinkingLevelSchema,
  geminiTokenPrices,
  geminiUsageNanoUsd,
  type GeminiModelId,
  type GeminiModelSetting,
  type GeminiModelTrialArm,
  type GeminiThinkingLevel
} from "./gemini-models.js";
export {
  createYoutubeTranscriptProvider,
  getYoutubeTranscript,
  youtubeTranscriptEnvelopeSchema,
  youtubeTranscriptInputSchema,
  youtubeTranscriptSegmentSchema,
  youtubeTranscriptTrackSchema,
  type YoutubeTranscriptEnvelope,
  type YoutubeTranscriptInput,
  type YoutubeTranscriptProvider,
  type YoutubeTranscriptProviderOptions,
  type YoutubeTranscriptProvenance,
  type YoutubeTranscriptRuntime
} from "./youtube-transcript.js";

export { publicBasisSchema, type PublicBasis, acquisitionStateSchema, candidateUrlsSchema, candidateTextsSchema, fullTextCandidateSchema, publicCopySearchSchema, publicCopySearchResultSchema, hasFailedFullTextAcquisition, canSignFullTextLead, failedPrimaryRoutes, isTerminalPmcAbstract, admitFullText, sectionKind, FULL_TEXT_BODY_MIN_CHARACTERS, type AcquisitionState, type CandidateText, type FullTextCandidate, type FrozenArticleIdentity } from "./full-text-admission.js";
export * from "./product-identity.js";
export { requestTableFigures, TABLE_FIGURE_GUIDANCE, tableFigureRequestsSchema, tableFiguresOutputSchema } from "./publisher-table-requests.js";
export { requestStudyChecks, studyCheckInput, studyCheckOutput, STUDY_CHECK_GUIDANCE } from "./study-checks.js";

export type { RegistryByline } from "./registry-byline.js";
export { acquireStudyVisual } from "./study-visuals.js";

export { replaceAngleMarkup } from "./angle-markup.js";
