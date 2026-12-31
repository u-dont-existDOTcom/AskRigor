import { researchSwitchMode, type ResearchSwitchMode } from "./research-trial.js";

export const SERVICE_NAME = "askrigor-research";
export const GEMINI_COMPATIBLE_SERVICE_NAME = "askrigor_research";
export const SERVICE_VERSION = "0.1.0";
export const DEFAULT_PORT = 3000;
export const MAX_MCP_REQUEST_BYTES = 1_048_576;
export const GEMINI_COMPATIBLE_MCP_PATH = "/mcp/gemini";
// Claude custom-connector surface. Off unless its OAuth client is configured;
// requires a valid bearer on every request so Claude runs its OAuth flow.
export const CLAUDE_MCP_PATH = "/mcp/claude";
export const ACTION_REQUEST_MAX_BYTES = 8_192;
export const RESEARCH_ACTION_RESPONSE_MAX_BYTES = 60_000;
export const PRIVATE_ORCHESTRATION_REQUEST_MAX_BYTES = 256 * 1_024;
export const PRIVATE_ORCHESTRATION_RESPONSE_MAX_BYTES = 512 * 1_024;
export const PROTOCOL_ACTION_TEXT_MAX_BYTES = 48_000;
// Claude clients reject MCP results near 50,000 characters: a result whose size grows with what it lists (a YouTube
// audit's comments, the call record, an all-journals search page) shows what fits within this many bytes of text and
// structured content, and says exactly how much it shows of how much (the review of 12 Nov 2026).
export const MCP_RESULT_MAX_BYTES = 40_000;
/**
 * Account limits (owner answer 586 1c 2a, 26 Dec 2026). These protect processor time per account;
 * the global bearer and public slots still bound concurrent work, not aggregate requests per minute.
 * All MCP surfaces share each verified account's counts. Unaccepted sign-ins stay in the address pool.
 */
export const MCP_REQUEST_LIMITS = {
  anonymous: { capacity: 60, refillTokensPerMinute: 60, concurrency: 16, dailyCapacity: null },
  free: { capacity: 120, refillTokensPerMinute: 60, concurrency: 12, dailyCapacity: 5_000 },
  paid: { capacity: 480, refillTokensPerMinute: 240, concurrency: 24, dailyCapacity: 20_000 },
  dev: { capacity: 600, refillTokensPerMinute: 600, concurrency: 24, dailyCapacity: null },
} as const;
export const PUBLIC_MCP_CONCURRENCY_LIMIT = MCP_REQUEST_LIMITS.anonymous.concurrency;
/** Requests that carry a bearer token have their own slots, so requests without one can't crowd them out. */
export const BEARER_MCP_CONCURRENCY_LIMIT = 32;
export const PUBLIC_MCP_BROWSER_ORIGINS = [
  "https://gemini.google.com"
] as const;
export const RESEARCH_SESSION_IDLE_TTL_MS = 72 * 60 * 60 * 1_000;
export const RESEARCH_SESSION_ABSOLUTE_TTL_MS = 7 * 24 * 60 * 60 * 1_000;
export const RETRACTION_WATCH_MAX_AGE_MS = 72 * 60 * 60 * 1_000;
export const LIVING_EVIDENCE_REUSE_TIMEOUT_MS = 1_500;

export interface ResearchSessionCheckpointConfig {
  rootDirectory: string;
  encryptionKey: Uint8Array;
  keyId: string;
}

export interface ResearchFinalizationSigningConfig {
  signingSecret: string;
  keyId: string;
}

export interface LivingEvidenceReuseConfig {
  connectionString: string;
  schema: string;
  ssl: false | { rejectUnauthorized: false };
  connectionTimeoutMillis: number;
  queryTimeoutMillis: number;
  statementTimeoutMillis: number;
}

export interface ResearchContributorAccessConfig {
  connectionString: string;
  schema: string;
  ssl: false | { rejectUnauthorized: false };
  identitySecret: Uint8Array;
}

/** Keep account checks responsive even while bulk erasure or expiry occupies a writer.
 * PostgreSQL's writer deadline fires before the driver's so an ordinary cancellation can be reported. */
export function researchAccessPoolOptions({ connectionString, schema, ssl }: ResearchContributorAccessConfig) {
  return { connectionString, schema, ssl, connectionTimeoutMillis: 1_500, foregroundReadTimeoutMillis: 1_500,
    statementTimeoutMillis: 60_000, queryTimeoutMillis: 65_000 };
}

export interface ResearchContributionReviewConfig {
  connectionString: string;
  schema: string;
  ssl: false | { rejectUnauthorized: false };
}

export const MCP_LIMIT_MAX_KEYS = 10_000;
export const PUBLIC_RATE_LIMIT = {
  capacity: MCP_REQUEST_LIMITS.anonymous.capacity,
  refillTokensPerMinute: MCP_REQUEST_LIMITS.anonymous.refillTokensPerMinute,
  maxKeys: MCP_LIMIT_MAX_KEYS,
  idleTtlMs: 5 * 60_000
} as const;

export const PRIVATE_ORCHESTRATION_RATE_LIMIT = {
  capacity: 30,
  refillTokensPerMinute: 30,
  maxKeys: 1_000,
  idleTtlMs: 5 * 60_000
} as const;

export const PRIVATE_ORCHESTRATION_CONCURRENCY_LIMIT = 4;

export const PUBLIC_TOOL_LIMITS = {
  pubmedPageSize: 100,
  europePmcPageSize: 100,
  clinicalTrialsPageSize: 100,
  youtubeSearchPageSize: 50,
  maximumPaginationPageSize: 100,
  youtubeCommentProviderRequestAttempts: 1_000,
  youtubeCommentThreadPages: 500,
  youtubeReplyPages: 750,
  youtubeThreads: 50_000,
  youtubeComments: 100_000,
  youtubeNormalizedOutputBytes: 64 * 1_024 * 1_024,
  youtubeTextBytes: 48 * 1_024 * 1_024,
  youtubeElapsedMs: 120_000,
  youtubeCommunityAuditElapsedMs: 15_000,
  youtubeVideoAuditElapsedMs: 15_000,
  youtubeVideoAuditProviderRequests: 50,
  // MCP calls read longer: every top-level comment costs at least one reply
  // request, so 50 requests covered only about 50 comments per call, and each
  // extra call costs the model a turn. 40 seconds stays well inside the 60
  // seconds Claude waits for a tool call. Only a few calls at once read this
  // long, so they cannot fill the shared public pool or multiply upstream
  // requests; the rest use the Action's budget.
  mcpYoutubeVideoAuditElapsedMs: 40_000,
  mcpYoutubeVideoAuditProviderRequests: 300,
  mcpLongYoutubeVideoAuditSlots: 2
} as const;

export function publicServerIsEnabled(
  value = process.env.ASKRIGOR_PUBLIC_SERVER_ENABLED
): boolean {
  return value === "true";
}

export function actionsAreEnabled(
  value = process.env.ASKRIGOR_ACTIONS_ENABLED
): boolean {
  return value === "true";
}

export function researchActionsAreEnabled(
  value = process.env.ASKRIGOR_RESEARCH_ACTIONS_ENABLED
): boolean {
  return value === "true";
}

export function privateResearchOrchestrationIsEnabled(
  value = process.env.ASKRIGOR_PRIVATE_ORCHESTRATION_ENABLED
): boolean {
  return value === "true";
}

export function livingEvidenceReuseConfigFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): LivingEvidenceReuseConfig | undefined {
  if (env.ASKRIGOR_LIVING_EVIDENCE_REUSE_ENABLED !== "true") return undefined;
  const connectionString = env.ASKRIGOR_LIVING_EVIDENCE_READER_DATABASE_URL?.trim();
  const schema = env.ASKRIGOR_LIVING_EVIDENCE_SCHEMA?.trim() || "living_evidence";
  if (connectionString === undefined || connectionString.length === 0) {
    throw new Error("Living-evidence read-only repository configuration unavailable");
  }
  let url: URL;
  try {
    url = new URL(connectionString);
  } catch {
    throw new Error("Living-evidence read-only repository configuration unavailable");
  }
  if (
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    !/^[a-z][a-z0-9_]{0,62}$/u.test(schema)
  ) {
    throw new Error("Living-evidence read-only repository configuration unavailable");
  }
  const sslMode = env.ASKRIGOR_LIVING_EVIDENCE_READER_SSLMODE?.trim() || "disable";
  if (sslMode !== "disable" && sslMode !== "require") {
    throw new Error("Living-evidence read-only repository configuration unavailable");
  }
  return {
    connectionString,
    schema,
    ssl: sslMode === "require" ? { rejectUnauthorized: false } : false,
    connectionTimeoutMillis: LIVING_EVIDENCE_REUSE_TIMEOUT_MS,
    queryTimeoutMillis: LIVING_EVIDENCE_REUSE_TIMEOUT_MS,
    statementTimeoutMillis: LIVING_EVIDENCE_REUSE_TIMEOUT_MS,
  };
}

export function optionalLivingEvidenceReuseConfigFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): LivingEvidenceReuseConfig | undefined {
  try {
    return livingEvidenceReuseConfigFromEnv(env);
  } catch {
    return undefined;
  }
}

export function researchContributorAccessConfigFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): ResearchContributorAccessConfig | undefined {
  if (env.ASKRIGOR_RESEARCH_ACCESS_ENABLED !== "true") return undefined;
  const connectionString = env.ASKRIGOR_RESEARCH_ACCESS_DATABASE_URL?.trim();
  const schema = env.ASKRIGOR_RESEARCH_ACCESS_DATABASE_SCHEMA?.trim() ||
    "living_evidence";
  const encodedSecret =
    env.ASKRIGOR_RESEARCH_IDENTITY_SECRET_BASE64URL?.trim();
  if (
    connectionString === undefined ||
    !/^[a-z][a-z0-9_]{0,62}$/u.test(schema) ||
    encodedSecret === undefined
  ) {
    throw new Error("Research contributor access configuration unavailable");
  }
  let databaseUrl: URL;
  try {
    databaseUrl = new URL(connectionString);
  } catch {
    throw new Error("Research contributor access configuration unavailable");
  }
  const identitySecret = Buffer.from(encodedSecret, "base64url");
  const sslMode = env.ASKRIGOR_RESEARCH_ACCESS_DATABASE_SSLMODE?.trim() ||
    "disable";
  if (
    !["postgres:", "postgresql:"].includes(databaseUrl.protocol) ||
    identitySecret.byteLength < 32 ||
    identitySecret.toString("base64url") !== encodedSecret ||
    !["disable", "require"].includes(sslMode)
  ) {
    throw new Error("Research contributor access configuration unavailable");
  }
  return {
    connectionString,
    schema,
    ssl: sslMode === "require" ? { rejectUnauthorized: false } : false,
    identitySecret: Uint8Array.from(identitySecret),
  };
}

export function researchContributionReviewConfigFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): ResearchContributionReviewConfig | undefined {
  if (env.ASKRIGOR_RESEARCH_REVIEW_ENABLED !== "true") return undefined;
  const connectionString = env.ASKRIGOR_RESEARCH_REVIEW_DATABASE_URL?.trim();
  const schema = env.ASKRIGOR_RESEARCH_REVIEW_DATABASE_SCHEMA?.trim() ||
    "living_evidence";
  const sslMode = env.ASKRIGOR_RESEARCH_REVIEW_DATABASE_SSLMODE?.trim() ||
    "disable";
  if (
    connectionString === undefined || connectionString.length === 0 ||
    !/^[a-z][a-z0-9_]{0,62}$/u.test(schema) ||
    !["disable", "require"].includes(sslMode)
  ) {
    throw new Error("Research contribution review configuration unavailable");
  }
  let databaseUrl: URL;
  try {
    databaseUrl = new URL(connectionString);
  } catch {
    throw new Error("Research contribution review configuration unavailable");
  }
  if (!["postgres:", "postgresql:"].includes(databaseUrl.protocol)) {
    throw new Error("Research contribution review configuration unavailable");
  }
  return {
    connectionString,
    schema,
    ssl: sslMode === "require" ? { rejectUnauthorized: false } : false,
  };
}

export function privateResearchOrchestrationApiKeyFromEnv(
  value = process.env.ASKRIGOR_PRIVATE_ORCHESTRATION_API_KEY
): string | undefined {
  return value;
}

export function validatePrivateResearchOrchestrationApiKey(
  value: string | undefined
): string {
  if (
    value === undefined || value.trim() !== value ||
    /[\r\n]/u.test(value) || Buffer.byteLength(value, "utf8") < 32
  ) {
    throw new Error("Private research orchestration authentication unavailable");
  }
  return value;
}

export function mcpHandshakeDiagnosticsAreEnabled(
  value = process.env.ASKRIGOR_MCP_HANDSHAKE_DIAGNOSTICS
): boolean {
  return value === "true";
}

export function actionApiKeyFromEnv(
  value = process.env.ASKRIGOR_ACTIONS_API_KEY
): string | undefined {
  return value;
}

export function externalEvidenceReceiptSecretFromEnv(
  value = process.env.ASKRIGOR_EXTERNAL_EVIDENCE_RECEIPT_SECRET
): string | undefined {
  return value;
}

export function externalEvidenceReceiptKeyIdFromEnv(
  value = process.env.ASKRIGOR_EXTERNAL_EVIDENCE_RECEIPT_KEY_ID
): string | undefined {
  const normalized = value?.trim();
  return normalized === undefined || normalized.length === 0
    ? undefined
    : normalized;
}

export function researchFinalizationSigningConfigFromEnv(
  env: NodeJS.ProcessEnv = process.env
): ResearchFinalizationSigningConfig | undefined {
  const signingSecret = env.ASKRIGOR_FINALIZATION_SIGNING_SECRET?.trim();
  const keyId = env.ASKRIGOR_FINALIZATION_KEY_ID?.trim();
  if (signingSecret === undefined && keyId === undefined) return undefined;
  if (
    signingSecret === undefined || Buffer.byteLength(signingSecret, "utf8") < 32 ||
    keyId === undefined || !/^[A-Za-z0-9._-]{1,100}$/u.test(keyId)
  ) {
    throw new Error("Research finalization signing configuration unavailable");
  }
  return { signingSecret, keyId };
}

export function researchSessionCheckpointConfigFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): ResearchSessionCheckpointConfig | undefined {
  const rootDirectory = env.ASKRIGOR_RESEARCH_SESSION_DIRECTORY?.trim();
  const encodedKey = env.ASKRIGOR_RESEARCH_SESSION_ENCRYPTION_KEY_BASE64URL?.trim();
  const keyId = env.ASKRIGOR_RESEARCH_SESSION_ENCRYPTION_KEY_ID?.trim();
  if (rootDirectory === undefined && encodedKey === undefined && keyId === undefined) {
    return undefined;
  }
  if (
    rootDirectory === undefined || !rootDirectory.startsWith("/") || rootDirectory === "/" ||
    encodedKey === undefined || keyId === undefined ||
    !/^[A-Za-z0-9._-]{1,100}$/u.test(keyId)
  ) {
    throw new Error("Research session checkpoint configuration unavailable");
  }
  const encryptionKey = Buffer.from(encodedKey, "base64url");
  if (
    encryptionKey.byteLength !== 32 ||
    encryptionKey.toString("base64url") !== encodedKey
  ) {
    throw new Error("Research session checkpoint configuration unavailable");
  }
  return {
    rootDirectory,
    encryptionKey: Uint8Array.from(encryptionKey),
    keyId,
  };
}

export function retractionWatchSnapshotRootFromEnv(
  value = process.env.ASKRIGOR_RETRACTION_WATCH_DIRECTORY,
): string | undefined {
  const normalized = value?.trim();
  if (normalized === undefined || normalized.length === 0) return undefined;
  if (!normalized.startsWith("/") || normalized === "/") {
    throw new Error("Retraction Watch snapshot configuration unavailable");
  }
  return normalized;
}

/**
 * The deployed build's commit, which a deployment may set as
 * ASKRIGOR_BUILD_COMMIT; saved findings cards record it. "unknown" when it is
 * unset or not a plain commit or tag name.
 */
export function askrigorBuildCommitFromEnv(
  value = process.env.ASKRIGOR_BUILD_COMMIT
): string {
  const normalized = value?.trim();
  return normalized !== undefined && /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/u.test(normalized)
    ? normalized
    : "unknown";
}

/**
 * Whether AskRigor's findings library is open: ASKRIGOR_FINDINGS_LIBRARY set to
 * "enabled". It stays closed until the owner has worded the privacy notice for
 * it and created its private review repository (owner decision Q10,
 * 2026-09-30); while closed, finalize_research checks no card and offers no
 * save, and save_research_findings saves nothing.
 */
export function findingsLibraryEnabledFromEnv(
  value = process.env.ASKRIGOR_FINDINGS_LIBRARY
): boolean {
  return value?.trim() === "enabled";
}

/** W353: only new declarations are switched off; existing stored warnings remain readable. */
export function officialWarningsEnabledFromEnv(value = process.env.ASKRIGOR_OFFICIAL_WARNINGS): boolean {
  // switch: official-warnings
  return value?.trim() === "enabled";
}

/**
 * AskRigor#477 stage 1 (owner answer 329a, 16 November 2026): free contributors' research dossiers are saved privately
 * only while ASKRIGOR_RESEARCH_DOSSIERS=enabled, on the research-access database, after migration 0037 and the role
 * scripts' grants are in place.
 */
export function researchDossiersEnabledFromEnv(
  value = process.env.ASKRIGOR_RESEARCH_DOSSIERS
): boolean {
  return value?.trim() === "enabled";
}

/**
 * AskRigor#477 stage 2 (owner answers 331a, 332a and 333a, 16 November 2026), off by default: research dossiers on the
 * public Atlas only while ASKRIGOR_PUBLIC_DOSSIERS=enabled, after migration 0040 and the role scripts' grants. With it
 * on, a saved dossier gets a public copy, shown or held for AskRigor's check, only for an account whose accepted notice
 * covers public dossiers (none until notice v8 is released on the owner's yes); the Atlas pages show the shown copies;
 * the owner's review lists and decides them.
 */
export function publicDossiersEnabledFromEnv(
  value = process.env.ASKRIGOR_PUBLIC_DOSSIERS
): boolean {
  return value?.trim() === "enabled";
}

/** Owner mode enables pages and a separate deliberate action, never publication by the final check. */
export function ownerDossiersEnabledFromEnv(value = process.env.ASKRIGOR_PUBLIC_DOSSIERS): boolean {
  return value?.trim() === "owner";
}

export function dossierPagesEnabledFromEnv(value = process.env.ASKRIGOR_PUBLIC_DOSSIERS): boolean {
  return ownerDossiersEnabledFromEnv(value) || publicDossiersEnabledFromEnv(value);
}

/**
 * AskRigor#477 stage 1, off by default (the owner's decision): ASKRIGOR_DOSSIER_PRIVACY_READING set to "on" has every
 * research dossier read for personal details by the research planner's Claude API path before it is stored
 * (findings/dossier-privacy-reading.ts); with it on, a dossier that is not read, or not passed, is not saved.
 */
export function dossierPrivacyReadingFromEnv(
  value = process.env.ASKRIGOR_DOSSIER_PRIVACY_READING
): boolean {
  return value?.trim() === "on";
}

/**
 * Promise P69 (the owner, chat, 21 Nov 2026), off by default: ASKRIGOR_SAFETY_LIMITS set to "on" has finalize_research
 * read later_inputs.safety_limits, the research steps a model's or app's own safety rules limited, and list each as a
 * limit saying who reports it (safety-limits.ts). Any other value leaves it off.
 */
export function safetyLimitsFromEnv(
  value = process.env.ASKRIGOR_SAFETY_LIMITS
): boolean {
  return value?.trim() === "on";
}

/**
 * Owner answer 413a, its research half: ASKRIGOR_CLAIM_ACCOUNTING, off (the default, and any other value), trial, dev or
 * on (research-trial.ts). Where it holds, the research menu accounts for the plain answer's claims (claim-accounting.ts).
 */
export function claimAccountingModeFromEnv(value = process.env.ASKRIGOR_CLAIM_ACCOUNTING): ResearchSwitchMode {
  return researchSwitchMode(value);
}

/**
 * Owner answer 412a: ASKRIGOR_HRP_CORE, off (the default, and any other value), trial, dev or on (research-trial.ts).
 * Where it holds, registering the plain answer hands over HRP's core (hrp-core.ts).
 */
export function hrpCoreModeFromEnv(value = process.env.ASKRIGOR_HRP_CORE): ResearchSwitchMode {
  return researchSwitchMode(value);
}

/**
 * Promise P90: ASKRIGOR_PLAN_INDIRECT, off (the default, and any other value), trial, dev or on (research-trial.ts). Where
 * it holds, AskRigor's own plan reaches for evidence one step away where it found little direct evidence
 * (research-planner.ts, INDIRECT_RUBRIC_CHANGES); it plans for dev accounts alone, whatever the mode.
 */
export function planIndirectModeFromEnv(value = process.env.ASKRIGOR_PLAN_INDIRECT): ResearchSwitchMode {
  return researchSwitchMode(value);
}

/**
 * The owner's request of 27 November 2026 (full-protocol.ts): ASKRIGOR_FULL_PROTOCOL, off (the default, and any other
 * value), trial, dev or on (research-trial.ts). Where it holds, an active account's inspect, and on /mcp/gemini every
 * successful result but load_protocol's, carry the full-protocol line.
 */
export function fullProtocolModeFromEnv(value = process.env.ASKRIGOR_FULL_PROTOCOL): ResearchSwitchMode {
  return researchSwitchMode(value);
}

/**
 * W45 (plain-guidance.ts): ASKRIGOR_PLAIN_GUIDANCE, off (the default, and any other value, trial included), dev or on.
 * Where it holds, AskRigor's results say what a tool does and whose rule or setting applies instead of giving the AI
 * bare orders; off, every text is as before. It has no test window: a window's switches are part of the tool list.
 */
export function plainGuidanceModeFromEnv(value = process.env.ASKRIGOR_PLAIN_GUIDANCE): "off" | "dev" | "on" {
  const mode = value?.trim();
  return mode === "dev" || mode === "on" ? mode : "off";
}
// Not a literal type alias: scripts/generate-check-report-vocabulary.mts reads those as report codes.
export type PlainGuidanceMode = ReturnType<typeof plainGuidanceModeFromEnv>;
/** W436: experimental audit note, off for absent or unknown values. */
export function costlyChoiceNoteModeFromEnv(value = process.env.ASKRIGOR_COSTLY_CHOICE_NOTE): "off" | "dev-n1" | "dev-n2" | "n1" | "n2" {
  return value === "dev-n1" || value === "dev-n2" || value === "n1" || value === "n2" ? value : "off";
}
/** Whether ASKRIGOR_PLAIN_GUIDANCE holds for an account: on for every account, dev for the dev accounts. */
export function plainGuidanceHolds(mode: PlainGuidanceMode, devAccount: boolean): boolean {
  // switch: plain-guidance
  return mode === "on" || (mode === "dev" && devAccount);
}

/**
 * W13: ASKRIGOR_OWN_AI_PLANNER, a real setting with three values, so a change or a rollback needs no release (the fix
 * round of draft #650, points 3 and 3b; owner answer 494a, 10 December 2026: keep AskRigor's paid planner and the switch
 * while the blind comparison runs).
 * - off (the default, and any other value): as before, AskRigor's own planning call plans for dev accounts where it is
 *   on, and the final check's AI readings run as the server is set.
 * - trial: only a dev account's own test window chooses: its own AI plans (own_ai) or AskRigor's paid planning call does
 *   (paid). These are the comparison's two arms; with no window the account plans as with off.
 * - dev: every dev account plans with its own AI, with no paid planning call and no fallback to one, and its final
 *   check leaves the three AI readings to the app that sends the call (except on the Gemini route). This ends the
 *   first look on dev accounts, since only AskRigor's own planning call makes one.
 */
export function ownAiPlannerModeFromEnv(value = process.env.ASKRIGOR_OWN_AI_PLANNER): "off" | "trial" | "dev" {
  const mode = value?.trim();
  return mode === "trial" || mode === "dev" ? mode : "off";
}

/**
 * Owner answer 457 (2 December 2026; first-look.ts): ASKRIGOR_FIRST_LOOK, off unless it is "enabled", and then only for
 * the dev accounts (ASKRIGOR_DEV_ACCOUNT_KEYS). Where it holds, AskRigor's own planning call may put a question in lane
 * first_look, the registration hands over a first look in a result of its own, a registration the call did not plan for
 * starts with the AI's own decision on a first look, and inspect starts with the urgent-action sentence. Nothing is
 * stored; with it off every text, rubric and result is as before.
 */
export function firstLookEnabledFromEnv(value = process.env.ASKRIGOR_FIRST_LOOK): boolean {
  return value?.trim() === "enabled";
}

/** Owner answer 449: claim-level review is limited to development accounts. */
export function evidenceMatchModeFromEnv(value = process.env.ASKRIGOR_EVIDENCE_MATCH): ResearchSwitchMode {
  const mode = researchSwitchMode(value);
  return mode === "on" ? "off" : mode;
}

/**
 * W48 table facts: ASKRIGOR_TABLE_FACTS, off (the default, and any other value), trial or dev (research-trial.ts). Where it
 * holds for the caller's account at acquisition, acquire_open_full_text reads the tables of a JATS or admitted HTML full
 * text. The result indexes cells, warns on a disagreeing printed percentage and computes explicitly requested figures.
 * Continuation uses the acquired index while the switch is enabled (docs/table-facts.md). "on" acts as off.
 * The cell index expires with the document handle.
 */
export function materialVisualEvidenceModeFromEnv(value = process.env.ASKRIGOR_MATERIAL_VISUAL_EVIDENCE): "off" | "dev" {
  return value?.trim() === "dev" ? "dev" : "off";
}

export function tableFactsModeFromEnv(value = process.env.ASKRIGOR_TABLE_FACTS): ResearchSwitchMode {
  const mode = researchSwitchMode(value);
  return mode === "on" ? "off" : mode;
}

export type GeminiFinalCheckMode = ResearchSwitchMode;

export function geminiFinalCheckModeFromEnv(value = process.env.ASKRIGOR_GEMINI_FINAL_CHECK): GeminiFinalCheckMode {
  return researchSwitchMode(value);
}

/**
 * Owner answer 416a: ASKRIGOR_CLOSING_COMPARISON, off (the default, and any other value), trial, dev or on
 * (research-trial.ts). Where it holds, the closing comparison with the quick answer counts what was read of each study
 * and says how, and shows the paper's sentence AskRigor finds, or says the AI says it (closing-comparison.ts).
 */
export function closingComparisonModeFromEnv(value = process.env.ASKRIGOR_CLOSING_COMPARISON): ResearchSwitchMode {
  return researchSwitchMode(value);
}

/** Optional decision-map invitation, only for development accounts during the paired trial. */
export function decisionMapModeFromEnv(value = process.env.ASKRIGOR_DECISION_MAP): "off" | "dev" {
  return researchSwitchMode(value) === "dev" ? "dev" : "off";
}

/**
 * Owner answer 482c: ASKRIGOR_HEALTH_DECLARATION, off (the default, and any other value), trial, dev or on
 * (research-trial.ts). Where it holds, inspect asks whether the research target touches health or safety, and the
 * final check asks research declared outside them for no health-only declarations (health-declaration.ts).
 */
export function healthDeclarationModeFromEnv(value = process.env.ASKRIGOR_HEALTH_DECLARATION): ResearchSwitchMode {
  return researchSwitchMode(value);
}

/** Owner answer 443 3a: the explorer preview is only for development accounts. */
export function evidenceExplorerModeFromEnv(value = process.env.ASKRIGOR_EVIDENCE_EXPLORER): "off" | "dev" {
  return researchSwitchMode(value) === "dev" ? "dev" : "off";
}

/** C trial: unset, unknown and all values other than trial are off. Only a development account window can activate it. */
export function checkedDraftPanelAnswerModeFromEnv(value = process.env.ASKRIGOR_CHECKED_DRAFT_PANEL_ANSWER): "off" | "trial" {
  return value === "trial" ? "trial" : "off";
}

/**
 * Whether the owner's findings actions for the Atlas are open on review_research_contribution (Atlas phase 2 design,
 * section 3): ASKRIGOR_ATLAS_REVIEW set to "enabled". It stays closed until the release has applied migration 0017,
 * granted the review role its functions, bound the promotion timer to the deployed image and checked the catalog;
 * while closed, list_findings, inspect_finding, accept_finding, edit_finding, reject_finding, withdraw_finding and
 * link_findings answer atlas_review_closed and record nothing. The proposal actions are not affected.
 */
export function atlasReviewEnabledFromEnv(
  value = process.env.ASKRIGOR_ATLAS_REVIEW
): boolean {
  return value?.trim() === "enabled";
}

/**
 * Whether the public Atlas pages answer under /atlas (decision 171, section 4C): ASKRIGOR_ATLAS_PAGES set to
 * "enabled". Otherwise every /atlas path answers 404, so a release can carry the pages switched off. The pages read
 * through the living-evidence reader (ASKRIGOR_LIVING_EVIDENCE_REUSE_ENABLED and its reader URL); switched on without
 * it, they answer 503.
 */
export function atlasPagesEnabledFromEnv(
  value = process.env.ASKRIGOR_ATLAS_PAGES
): boolean {
  return value?.trim() === "enabled";
}

/**
 * Whether the Atlas pages lead with each finding said for a reader (the owner's direction 350a, 18 Nov 2026, and his
 * note of 1 Dec 2026 that the finding pages "aren't readable or useful"): ASKRIGOR_ATLAS_READER_PAGES set to "enabled".
 * Off, the pages are as before, so a release can carry the reader layout switched off until the owner says.
 */
export function atlasReaderPagesEnabledFromEnv(
  value = process.env.ASKRIGOR_ATLAS_READER_PAGES
): boolean {
  return value?.trim() === "enabled";
}

/**
 * Atlas news (plan 2026-11-21-atlas-news-stage1.md): ASKRIGOR_ATLAS_NEWS. "shadow" lets the owner's news run stage its
 * checked cards in finalize_research and commit each day with the owner's news actions, storing everything privately:
 * no page, search, lookup or sitemap reads the news tables. "off", the default, and any other value turn both off:
 * a news card is then neither staged nor signed, and the news actions answer that news is off. "on", the public
 * stage, comes with its own release.
 */
export const ATLAS_NEWS_MODES = ["off", "shadow"] as const;
export type AtlasNewsMode = typeof ATLAS_NEWS_MODES[number];
export function atlasNewsModeFromEnv(value = process.env.ASKRIGOR_ATLAS_NEWS): AtlasNewsMode {
  return value?.trim() === "shadow" ? "shadow" : "off";
}

/**
 * Whether a saved card's findings show on the Atlas's pages as soon as they are published (the owner, 17 Nov 2026:
 * "show all the findings automatically when they pass quality checks like this one, i shouldn't be reviewing everything
 * i already told u that before"): ASKRIGOR_ATLAS_SHOW_SAVED_FINDINGS set to "enabled". Off, the save path keeps each
 * finding it publishes for AskRigor's research until the quick-answer test shows it (owner answer 240a), as before.
 * On, a finding the final check tied to a safety claim the answer declares still waits for that test, and so does
 * every finding of a card whose tie can't be told (owner answer 490a with 2b, 10 Dec 2026; AtlasCardPublisher).
 * Either way a finding stays unreviewed, labelled "Not checked by supervisors yet"; held findings stay held, findings
 * drawn from YouTube comments and paid private cards are never published at the save, and the owner's
 * keep_for_research and unpublish work as before. On, a finding the save shows at once is stored as such (migration
 * 0041), so without a challenge mark its page never says a separate AI found that a quick AI answer misses it, even
 * after the setting is turned off.
 */
export function atlasShowSavedFindingsFromEnv(
  value = process.env.ASKRIGOR_ATLAS_SHOW_SAVED_FINDINGS
): boolean {
  return value?.trim() === "enabled";
}

/**
 * The dev accounts (owner answer 140b, 2026-10-20): ASKRIGOR_DEV_ACCOUNT_KEYS, a comma-separated list of account
 * references, the 12 characters manage_research_access shows a signed-in user (owner question, 2026-10-21), or of the
 * 64-character keys research_use_accounts stores. Like every active research account, a dev account registers a plain answer
 * before research and its checked answer ends with the note comparing the two. Each entry is kept as its reference;
 * references and keys are pseudonymous, not secrets, and an entry that is neither is ignored.
 */
export function devAccountKeysFromEnv(
  value = process.env.ASKRIGOR_DEV_ACCOUNT_KEYS
): ReadonlySet<string> {
  return new Set((value ?? "").split(",").map((key) => key.trim().toLowerCase())
    .filter((key) => /^(?:[a-f0-9]{12}|[a-f0-9]{64})$/u.test(key))
    .map((key) => key.slice(0, DEV_ACCOUNT_REFERENCE_CHARACTERS)));
}

// RESEARCH_ACCOUNT_REFERENCE_CHARACTERS in @askrigor/evidence-repository; a test holds the two equal.
export const DEV_ACCOUNT_REFERENCE_CHARACTERS = 12;

/** The PubMed (NCBI E-utilities) settings the connector's provider tools and the Atlas's source lookups use. */
export function ncbiConfigFromEnv(env: NodeJS.ProcessEnv = process.env): { tool: string; email: string; apiKey?: string } {
  return {
    tool: env.NCBI_TOOL ?? "askrigor",
    email: env.NCBI_EMAIL ?? "",
    ...(env.NCBI_API_KEY === undefined ? {} : { apiKey: env.NCBI_API_KEY }),
  };
}

/** The Crossref settings the connector's provider tools and the Atlas's source lookups use. */
export function crossrefConfigFromEnv(env: NodeJS.ProcessEnv = process.env): { mailto: string } {
  return { mailto: env.CROSSREF_MAILTO ?? "" };
}

export function parseTrustedClientIpHeader(
  value = process.env.ASKRIGOR_TRUSTED_CLIENT_IP_HEADER
): "cf-connecting-ip" | undefined {
  return value === "cf-connecting-ip" ? value : undefined;
}

// The one text ChatGPT always has (owner, 11 Nov 2026: "it's still not asking me any steering questions"): its first 512
// characters name the run's steps, the plain answer, a brief screen, then action plan_research before deep reading (the
// owner's call record of 11 Nov: inspect in 9 of 9 ChatGPT runs, register_plain_answer in 8, plan_research in none),
// say to follow results and to end the turn at an ask (after any urgent action, as the results say), that a research
// turn never ends on a progress report, and the consent rules. The proposals' privacy list moved past the first 512: it
// repeats submit_research_contribution's own description, whose schema requires its eight privacy markers false.
// "widen discovery until finalize_research accepts it" went: it dated from 27 Sep, when the final check still sent a
// first pass back, and since owner answers 193a and 195a only six checks can hold an answer back, none about discovery.
// At most 2,048 bytes, ASCII: Claude clients cut server instructions near 2,048 characters.
export const SERVER_INSTRUCTIONS =
  "Urgent action first. Before research, call manage_research_access action inspect, register the plain answer, read the supplied source or search unclear terms, then screen and call action plan_research; follow results. If told to ask the person and wait, send only its message (after any urgent action) and end your turn. End research turns with answers, never a progress report. If inactive, show the exact notice, never infer consent: let them explicitly accept free contributor mode or use paid access; never claim checkout exists. Proposals: never raw chat, identity, private health narratives, uploads, raw provider bodies or YouTube/community data; only eligible deidentified formal research. After free research, submit its frontier via submit_research_contribution. Paid-private mode submits nothing unasked. Before answering, call finalize_research with every research_receipt, your draft and a findings_card of its best findings; on not_ready do its next steps. If it offers a save, call save_research_findings only after the user's yes. If firsthand community evidence could plausibly matter, search the dominant community and an independent one: forums by web search, YouTube by scout_gemini_youtube_candidates (else survey_youtube_community) and audit_youtube_video_community. An excellent RCT does not remove this requirement. Read unfiltered YouTube comments and replies, paging while continuation_recommended; search_youtube_comments is query-bounded discovery only. Per decision-important full-text chain, call acquire_open_full_text once with exactly one doi and an optional pmcid; bind coverage_receipt.document_handle and coverage_receipt.source_content_sha256; call continue_open_full_text only while exhausted is false; then the method-audit validator with the same bound document_handle. Its returned coverage_receipt.document_handle and coverage_receipt.source_content_sha256 must match the acquisition byte-for-byte; any mismatch blocks synthesis. If expired, discard that chain and reacquire; never combine chains.";

// The Gemini list does not expose the account/plan, contribution, save or scout tools.
export function geminiServerInstructions(finalCheck: boolean): string {
  return "Urgent action first. Read the supplied source or clarify ambiguity if needed; follow results. If told to ask the person and wait, send only its message (after any urgent action) and end your turn. End research turns with answers, never a progress report. If inactive, follow the result's directions to the notice; never infer consent: let them explicitly accept free contributor mode or use paid access; never claim checkout exists. Proposals: never raw chat, identity, private health narratives, uploads, raw provider bodies or YouTube/community data; only eligible deidentified formal research. Paid-private mode submits nothing unasked. " +
    (finalCheck ? "Before sending an answer, call finalize_research with the exact draft, run, receipts, key sources with exact reading disclosures, and required protocol sections. Relay its line. If unavailable or skipped, say so. " : "") +
    "If firsthand community evidence could plausibly matter, search the dominant community and an independent one: forums by web search, YouTube by survey_youtube_community and audit_youtube_video_community. An excellent RCT does not remove this requirement. Read unfiltered YouTube comments and replies, paging while continuation_recommended; search_youtube_comments is query-bounded discovery only. Per decision-important full-text chain, call acquire_open_full_text once with exactly one doi and an optional pmcid; bind coverage_receipt.document_handle and coverage_receipt.source_content_sha256; call continue_open_full_text only while exhausted is false; then the method-audit validator with the same bound document_handle. Its returned coverage_receipt.document_handle and coverage_receipt.source_content_sha256 must match the acquisition byte-for-byte; any mismatch blocks synthesis. If expired, discard that chain and reacquire; never combine chains.";
}

export const HEALTH_PAYLOAD = {
  status: "ok",
  service: SERVICE_NAME,
  version: SERVICE_VERSION
} as const;

