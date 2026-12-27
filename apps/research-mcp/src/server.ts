import { liveFollowUpRuleNames } from "./conversation-learning.js";
import { isChatGptCall } from "./tool-result.js";
import {
  createServer,
  type IncomingMessage,
  type Server as HttpServer,
  type ServerResponse
} from "node:http";
import type { SharedAnswers } from "./shared-answers.js";
import { ResearchRecordCapture } from "./research-record-capture.js";
import { ResearchErrorLogTransport, type CallLogIdentity } from "./research-error-log-transport.js";
import { RESEARCH_CALL_RECORD_SWEEP_INTERVAL_MS, startResearchCallRecordSweep } from "./research-call-recording.js";

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { candidateReferenceCatalog } from "./tool-reference-catalog.js";
import { RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";
import { FINAL_CHECK_PANEL_URI, finalCheckPanelHtml, finalCheckPanelWidgetDomain } from "./final-check-panel.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import type { AuthInfo } from "@modelcontextprotocol/sdk/server/auth/types.js";
import { isJsonContentType } from "@modelcontextprotocol/sdk/shared/mediaType.js";
import type { PublicEvidenceGapIntakeService } from
  "@askrigor/evidence-repository";
import {
  PostgresResearchContributorAccessStore,
  PostgresResearchContributionReviewStore,
  ResearchContributionReviewService,
  ResearchContributorAccessService,
  type ResearchCallRecordStore,
  type ResearchErrorLogStore,
  type ResearchFullCallLogStore,
  type ResearchRecordStore,
  type ResearchDossierPublisher,
  type OwnerDossierPublisher,
  type ResearchDossierStore,
  type TermsPageAnswerStore,
} from "@askrigor/evidence-repository";

import {
  actionApiKeyFromEnv,
  actionsAreEnabled,
  atlasReviewEnabledFromEnv,
  CLAUDE_MCP_PATH,
  devAccountKeysFromEnv,
  geminiFinalCheckModeFromEnv,
  type GeminiFinalCheckMode,
  GEMINI_COMPATIBLE_MCP_PATH,
  GEMINI_COMPATIBLE_SERVICE_NAME,
  HEALTH_PAYLOAD,
  MAX_MCP_REQUEST_BYTES,
  mcpHandshakeDiagnosticsAreEnabled,
  parseTrustedClientIpHeader,
  PRIVATE_ORCHESTRATION_CONCURRENCY_LIMIT,
  BEARER_MCP_CONCURRENCY_LIMIT,
  PRIVATE_ORCHESTRATION_RATE_LIMIT,
  privateResearchOrchestrationApiKeyFromEnv,
  privateResearchOrchestrationIsEnabled,
  PUBLIC_MCP_BROWSER_ORIGINS,
  PUBLIC_MCP_CONCURRENCY_LIMIT,
  PUBLIC_RATE_LIMIT,
  publicServerIsEnabled,
  researchFinalizationSigningConfigFromEnv,
  researchContributorAccessConfigFromEnv,
  researchAccessPoolOptions,
  researchContributionReviewConfigFromEnv,
  researchDossiersEnabledFromEnv,
  publicDossiersEnabledFromEnv,
  ownerDossiersEnabledFromEnv,
  researchSessionCheckpointConfigFromEnv,
  researchActionsAreEnabled,
  SERVER_INSTRUCTIONS, geminiServerInstructions,
  SERVICE_NAME,
  SERVICE_VERSION,
  validatePrivateResearchOrchestrationApiKey
} from "./config.js";
import { createActionOpenApiDocument } from "./actions/openapi.js";
import { hasValidActionAuthorization } from "./actions/auth.js";
import { isCanonicalRawPath } from "./actions/path.js";
import {
  dispatchActionRequest,
  validateActionRoutes
} from "./actions/router.js";
import type { ActionRoute } from "./actions/types.js";
import { createControlledResearchRoutes } from
  "./actions/controlled-research-route.js";
import { validateProtocolActionContinuationSecret } from
  "./actions/protocol-continuation.js";
import { createEnabledActionRoutes } from "./actions/runtime.js";
import {
  isLessonActionJsonContentType,
  LESSON_ACTION_JSON_CONTENT_TYPE_ERROR,
  LESSON_ACTION_PATH
} from "./lessons/action-route.js";
import { createDefaultActionRoutes } from "./lessons/runtime.js";
import {
  addressLimitKey,
  createConcurrencyLimiter,
  createTokenBucketLimiter,
  resolveClientIp,
  type ConcurrencyLimiter,
  type TokenBucketLimiter,
  type TrustedClientIpHeader
} from "./rate-limit.js";
import { createAccountKindCache, createAccountRequestLimiter, requestLimitMessage, type AccountRequestLimiter,
  type AccountKind, type LimitRefusal } from "./account-request-limit.js";
import { dossierConflictReaderOf, dossierPrivacyReaderOf, registerTools, researchOperationsFor } from "./register-tools.js";
import {
  type RunningVersions,
  VERSION_PATH,
  runningVersionsOf,
  versionPayload,
} from "./version.js";
import { geminiCompatibleToolCatalog } from "./gemini-tool-catalog.js";
import { appToolAvailability, registerWithAppToolAvailability } from "./app-tool-availability.js";
import {
  createPrivateResearchOrchestrationHandler,
  type PrivateResearchOrchestrationHandler
} from "./private-research-orchestration.js";
import { createResearchSessionRuntimeDependencies } from
  "./research-session-runtime.js";
import { createResearchSessionStore } from
  "./actions/research-session-store.js";
import { createFileResearchSessionStore } from
  "./actions/file-research-session-store.js";
import type { N8nControlPlaneHandler } from "./n8n-control-plane-route.js";
import {
  createPublicEvidenceGapIntakeHandler,
  createPublicEvidenceGapIntakeServiceFromConfig,
  publicEvidenceGapIntakeConfigFromEnv,
  type PublicEvidenceGapIntakeHandler,
} from "./public-evidence-gap-http.js";
import {
  attachOptionalOAuthIdentity,
  verifiedSignInFor,
  attachRequiredOAuthIdentity,
  claudeOAuthResourceServerFromEnv,
  oauthResourceServerFromEnv,
  writeOAuthChallenge,
  protectedResourceMetadataUrl,
  writeOAuthProtectedResourceMetadata,
  type AskRigorOAuthResourceServer,
  type SignInState,
} from "./oauth-resource-server.js";

import {
  attachGeminiSurfaceIdentity,
  geminiSignInFromEnv,
  writeGeminiChallenge,
  type GeminiSignIn,
} from "./gemini-sign-in/index.js";
import type { InfoAccessClient } from "./infoaccess-client.js";
import type { LessonSubmissionResult } from "./lessons/contracts.js";
import type { FindingsSaveResult } from "./findings/contracts.js";
import type { FindingsSaveContext } from "./findings/service.js";
import type { McpSurface, RegisterToolsOptions } from "./register-tools.js";
import { toolListFromServer, toolListVersionOf } from "./tool-list-currency.js";
import type { AtlasReview } from "./findings/atlas-review.js";
import { createAtlasReviewFromEnv } from "./findings/runtime.js";
import { announcingDossierPublisher } from "./atlas/change-signal.js";
import { READER_ACTION, READER_RUBRIC, readerEnabled } from "./findings/dossier.js";
import { dossierPrivacyReadingOf, type DossierText } from "./findings/dossier-privacy-reading.js";
import { sha256, stableJson } from "@askrigor/evidence-repository";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { startDossierPrivacySweep } from "./atlas/dossier-review.js";
import { atlasReaderAddressFromEnv, createAtlasPagesHandlerFromEnv, type AtlasPagesHandler } from "./atlas/pages-http.js";
import { atlasNewsFromEnv, type AtlasNewsOptions } from "./news/runtime.js";
import { createAccountTermsRoutes, type AccountTermsRoutes } from "./account-terms/routes.js";
import { accountTermsSettingsFromEnv } from "./account-terms/tokens.js";
import { authorizedSubject, isDevAccount } from "./research-contributor-access-tool.js";
import { geminiFinalCheckForAccount } from "./research-trial.js";

export type McpToolCatalogProfile = "standard" | "gemini";

export interface AskRigorMcpServerOptions extends Pick<RegisterToolsOptions, "youtubeAuditAddressBucket" | "youtubeAuditHandleStore" | "publicationNotices"> {
  /** Resolved after verified dev-account sign-in; defaults to the legacy delivery. */
  relevantInstructions?: boolean;
  /** Standard registration with the trial publication, after the HTTP dev check. */
  leanCatalog?: boolean;
  /** W116: selected only after verified account admission; false/absent preserves the actual old catalog. */
  plainReferenceCatalog?: boolean;
  /** The HTTP route resolves account-scoped modes before creating a request's server. */
  geminiFinalCheckMode?: GeminiFinalCheckMode;
  followUpSignals?: import("@askrigor/evidence-repository").FollowUpSignalStore;
  researchCallRecord?: ResearchCallRecordStore;
  /** AskRigor#477 stage 1: where free contributors' research dossiers are saved privately; none without it. */
  researchDossiers?: ResearchDossierStore;
  /** Atlas news, stage 1: its mode and its two roles' stores; news is off without it. */
  atlasNews?: AtlasNewsOptions;
  /** AskRigor#477 stage 2: where a saved dossier's public copy is published; none without it. */
  researchDossierPublisher?: ResearchDossierPublisher;
  ownerDossiers?: OwnerDossierPublisher;
  infoAccess?: InfoAccessClient;
  publicEvidenceGapReviewService?: PublicEvidenceGapIntakeService;
  oauthResourceMetadataUrl?: URL;
  allowedReviewerSubjects?: ReadonlySet<string>;
  additionalFindingsReviewerSubjects?: ReadonlySet<string>;
  researchContributorAccessService?: ResearchContributorAccessService;
  researchContributionReviewService?: ResearchContributionReviewService;
  /** The owner's findings actions for the Atlas; made once per process, from the environment by default. */
  atlasReview?: AtlasReview;
  /** Whether the findings actions are open; defaults to ASKRIGOR_ATLAS_REVIEW. */
  atlasReviewEnabled?: boolean;
  researchAccessRequired?: boolean;
  /** Replaces the production lesson queue, for tests. */
  lessonSubmission?: (raw: unknown) => Promise<LessonSubmissionResult>;
  /** Replaces the production findings library, for tests. */
  findingsSave?: (raw: unknown, context: FindingsSaveContext) => Promise<FindingsSaveResult>;
  /** Whether the findings library is open; defaults to ASKRIGOR_FINDINGS_LIBRARY. */
  findingsLibrary?: boolean;
  /** Shared questions and answers (owner answer 200a); null turns them off; defaults to the server's settings. */
  sharedAnswers?: SharedAnswers | null;
  /** The endpoint this server answers on; saved findings cards record it. */
  mcpSurface?: McpSurface;
  /** The versions this server runs, for MCP version metadata and the manifest result. */
  runningVersions?: RunningVersions;
  /** This surface's tool list version (toolListVersionOf), which a call's tool_list_version is compared with. */
  toolListVersion?: string;
  /** What happened to this request's sign-in on /mcp; undefined without OAuth. */
  signIn?: SignInState;
  /** Gemini's sign-in (owner answer 386b): the account's Gemini links, for manage_research_access. */
  geminiLinks?: import("./research-contributor-access-tool.js").GeminiLinks;
}

export function createAskRigorServer(
  profile: McpToolCatalogProfile = "standard",
  options: AskRigorMcpServerOptions = {},
): McpServer {
  const running = options.runningVersions;
  const geminiFinalCheckEnabled = (options.geminiFinalCheckMode ?? geminiFinalCheckModeFromEnv()) === "on";
  const registrationOptions = profile === "gemini"
    ? { ...options, geminiFinalCheckEnabled, mcpSurface: GEMINI_COMPATIBLE_MCP_PATH } as const : options;
  const operations = researchOperationsFor(registrationOptions);
  const geminiCatalog = profile === "gemini" ? geminiCompatibleToolCatalog(geminiFinalCheckEnabled, options.toolListVersion) : undefined;
  const availability = appToolAvailability(operations, geminiCatalog ?? operations, profile === "gemini" && geminiFinalCheckEnabled);
  const server = new McpServer(
    {
      name: profile === "gemini" ? GEMINI_COMPATIBLE_SERVICE_NAME : SERVICE_NAME,
      // Protocol and build identifiers belong in the semver version field.
      version: running === undefined ? SERVICE_VERSION : `${SERVICE_VERSION}+${semverBuildMetadata(running)}`,
      ...(running === undefined ? {} : { title: "AskRigor" })
    },
    { instructions: availability.opening(profile === "gemini" ? geminiServerInstructions(geminiFinalCheckEnabled) : SERVER_INSTRUCTIONS) }
  );
  registerWithAppToolAvailability(server, availability, () => registerTools(server, registrationOptions, operations));
  if (profile !== "gemini") {
    // Build at registration so a changed bundle fails before serving the catalog.
    const html = finalCheckPanelHtml();
    const widgetDomain = finalCheckPanelWidgetDomain();
    server.registerResource("AskRigor final check", FINAL_CHECK_PANEL_URI, {
      mimeType: RESOURCE_MIME_TYPE,
      description: "Displays AskRigor's final check result in the client's sandboxed frame.",
    }, async () => ({
      contents: [{
        uri: FINAL_CHECK_PANEL_URI,
        mimeType: RESOURCE_MIME_TYPE,
        text: html,
        _meta: {
          ui: { prefersBorder: true, csp: { connectDomains: [], resourceDomains: [] } },
          // The same empty policy under OpenAI's older key, which ChatGPT still reads (Apps SDK reference).
          "openai/widgetCSP": { connect_domains: [], resource_domains: [] },
          ...(widgetDomain === undefined ? {} : { "openai/widgetDomain": widgetDomain }),
        },
      }],
    }));
  }
  if (geminiCatalog !== undefined) {
    server.server.setRequestHandler(ListToolsRequestSchema, () => ({ tools: geminiCatalog }));
  }
  if (options.plainReferenceCatalog === true) {
    const surface = profile === "gemini" ? "gemini" : options.leanCatalog ? "lean"
      : options.mcpSurface === CLAUDE_MCP_PATH ? "claude" : "mcp";
    // List only: obtain the exact old SDK publication from a separate, in-memory server.
    // No tool is invoked and this request's original handlers and validators stay registered.
    server.server.setRequestHandler(ListToolsRequestSchema, async () => {
      const current = await toolListFromServer(createAskRigorServer(profile, { ...options, plainReferenceCatalog: false }));
      return { tools: candidateReferenceCatalog(current, surface, geminiFinalCheckEnabled, options.toolListVersion) };
    });
  }
  return server;
}

const LEAN_PATH = "/mcp/lean";

function leanAccount(request: IncomingMessage, service: ResearchContributorAccessService): boolean {
  const authInfo = (request as IncomingMessage & { auth?: AuthInfo }).auth;
  if (!authInfo) return false;
  const auth = authorizedSubject({ authInfo }, undefined);
  if ("error" in auth) return false;
  const accountKey = service.accountKeyForSubject(auth.subject);
  // switch: lean-chatgpt
  return isDevAccount(accountKey, devAccountKeysFromEnv());
}

/** The SDK's SSE response can replace an earlier Cache-Control header at writeHead.
 * Keep its no-cache/no-transform behavior and forbid storage of the account-specific response.
 * Only a selected candidate request installs this response-local wrapper.
 */
function protectReferenceCache(response: ServerResponse): void {
  const value = "private, no-store, no-cache, no-transform";
  const writeHead = response.writeHead;
  response.setHeader("Cache-Control", value);
  response.writeHead = function (this: ServerResponse, statusCode: number, ...args: unknown[]): ServerResponse {
    // Node's two writeHead overloads accept a header object or a flat raw header array.
    const position = typeof args[0] === "string" ? 1 : 0;
    const headers = args[position];
    if (Array.isArray(headers)) {
      const filtered: unknown[] = [];
      for (let i = 0; i < headers.length; i += 2) {
        if (String(headers[i]).toLowerCase() !== "cache-control") filtered.push(headers[i], headers[i + 1]);
      }
      args[position] = [...filtered, "Cache-Control", value];
    } else if (headers !== null && typeof headers === "object") {
      args[position] = { ...Object.fromEntries(Object.entries(headers).filter(([key]) => key.toLowerCase() !== "cache-control")),
        "Cache-Control": value };
    }
    this.setHeader("Cache-Control", value);
    return Reflect.apply(writeHead, this, [statusCode, ...args]);
  } as typeof response.writeHead;
}

/** W116: one exact full pseudonymous account key, never a reference prefix or caller header. */
export function referenceCatalogForRequest(request: IncomingMessage, signIn: SignInState | undefined,
  service: ResearchContributorAccessService | undefined): boolean {
  if (process.env.ASKRIGOR_TOOL_REFERENCE_CATALOG !== "account" || signIn?.state !== "accepted" || service === undefined) return false;
  const selected = process.env.ASKRIGOR_TOOL_REFERENCE_ACCOUNT_KEY?.trim().toLowerCase();
  if (selected === undefined || !/^[a-f0-9]{64}$/u.test(selected)) return false;
  const authInfo = (request as IncomingMessage & { auth?: AuthInfo }).auth;
  const auth = authorizedSubject({ authInfo }, undefined, signIn);
  if ("error" in auth) return false;
  try {
    const accountKey = service.accountKeyForSubject(auth.subject);
    // switch: tool-reference-catalog
    return accountKey === selected && isDevAccount(accountKey, devAccountKeysFromEnv());
  } catch {
    return false;
  }
}

function geminiFinalCheckForRequest(request: IncomingMessage, service: ResearchContributorAccessService | undefined): boolean {
  const mode = geminiFinalCheckModeFromEnv();
  if (mode === "on" || mode === "off") return mode === "on";
  const authInfo = (request as IncomingMessage & { auth?: AuthInfo }).auth;
  if (authInfo === undefined || service === undefined) return false;
  const auth = authorizedSubject({ authInfo }, undefined);
  if ("error" in auth) return false;
  const accountKey = service.accountKeyForSubject(auth.subject);
  // switch: gemini-final-check
  return geminiFinalCheckForAccount(mode, accountKey, isDevAccount(accountKey, devAccountKeysFromEnv()));
}

/** "hrp.20.6.10.universal.20.5.34.build.5640e6d": semver build identifiers only. */
function semverBuildMetadata(running: RunningVersions): string {
  return [`hrp.${running.hrp}`, `universal.${running.universal}`, `build.${running.build}`]
    .join(".")
    .replace(/[^0-9A-Za-z.-]/gu, "-");
}

export interface AskRigorHttpServerOptions {
  researchErrorLog?: ResearchErrorLogStore;
  researchFullCallLog?: ResearchFullCallLogStore;
  researchRecord?: ResearchRecordStore;
  /** Isolate failed-save notices when running a listener against a test database. */
  researchRecordFailureDirectory?: string;
  /** Replaces Atlas news's mode and stores, for tests; otherwise ASKRIGOR_ATLAS_NEWS decides. */
  atlasNews?: AtlasNewsOptions;
  followUpSignals?: import("@askrigor/evidence-repository").FollowUpSignalStore;
  researchCallRecord?: ResearchCallRecordStore;
  /** Replaces the research dossiers' store, for tests; otherwise ASKRIGOR_RESEARCH_DOSSIERS decides. */
  researchDossiers?: ResearchDossierStore;
  /** Replaces the dossiers' public copies' publisher, for tests; otherwise ASKRIGOR_PUBLIC_DOSSIERS decides. */
  researchDossierPublisher?: ResearchDossierPublisher;
  publicServerEnabled?: boolean;
  actionsEnabled?: boolean;
  researchActionsEnabled?: boolean;
  researchActionContinuationSecret?: string;
  actionApiKey?: string;
  actionRoutes?: readonly ActionRoute[];
  trustedClientIpHeader?: TrustedClientIpHeader;
  rateLimiter?: TokenBucketLimiter;
  /** Counts the MCP requests of a signed-in account; `rateLimiter` counts the others by address. */
  accountRequestLimiter?: AccountRequestLimiter;
  /** Slots for requests that carry a bearer token; `concurrencyLimiter` holds the others. */
  bearerConcurrencyLimiter?: ConcurrencyLimiter;
  concurrencyLimiter?: ConcurrencyLimiter;
  createMcpServer?: (profile?: McpToolCatalogProfile, signIn?: SignInState) => McpServer;
  mcpHandshakeDiagnosticsEnabled?: boolean;
  mcpHandshakeDiagnosticLogger?: (
    record: McpHandshakeDiagnosticRecord
  ) => void;
  privateOrchestrationEnabled?: boolean;
  privateOrchestrationApiKey?: string;
  privateOrchestrationHandler?: PrivateResearchOrchestrationHandler;
  privateOrchestrationRateLimiter?: TokenBucketLimiter;
  privateOrchestrationConcurrencyLimiter?: ConcurrencyLimiter;
  n8nControlPlaneEnabled?: boolean;
  n8nControlPlaneApiKey?: string;
  n8nControlPlaneHandler?: N8nControlPlaneHandler;
  n8nControlPlaneRateLimiter?: TokenBucketLimiter;
  n8nControlPlaneConcurrencyLimiter?: ConcurrencyLimiter;
  publicEvidenceGapIntakeHandler?: PublicEvidenceGapIntakeHandler;
  publicEvidenceGapReviewService?: PublicEvidenceGapIntakeService;
  oauthResourceServer?: AskRigorOAuthResourceServer;
  // Claude custom-connector resource (/mcp/claude). null forces it off.
  claudeOAuthResourceServer?: AskRigorOAuthResourceServer | null;
  /** Gemini's sign-in (owner answer 386b): from the environment by default; null forces it off. */
  geminiSignIn?: GeminiSignIn | null;
  researchContributorAccessService?: ResearchContributorAccessService;
  researchContributionReviewService?: ResearchContributionReviewService;
  /** The owner's findings actions for the Atlas; from the environment by default, and only while they are open. */
  atlasReview?: AtlasReview;
  atlasReviewEnabled?: boolean;
  /** The public Atlas pages under /atlas (decision 171, section 4C); from the environment by default. */
  atlasPagesHandler?: AtlasPagesHandler;
  /**
   * AskRigor's terms page at sign-in, /account/terms (owner answer 419a); by default from ASKRIGOR_AUTH0_TERMS_SECRET,
   * the connector's research accounts and the research-access database, answering 503 while one is missing.
   */
  accountTermsRoutes?: AccountTermsRoutes;
  /**
   * Replaces the answers the free-use notice takes at sign-in (migration 0044), on the terms page and in Gemini's sign-in,
   * for tests; otherwise the research-access database's.
   */
  termsPageAnswers?: TermsPageAnswerStore;
  /** Shared questions and answers (owner answer 200a); null turns them off; defaults to the server's settings. */
  sharedAnswers?: SharedAnswers | null;
}

export interface McpHandshakeDiagnosticRecord {
  event: "askrigor_mcp_handshake";
  route: McpHandshakeDiagnosticRoute;
  method: "GET" | "POST" | "DELETE" | "OPTIONS" | "other";
  origin: "absent" | "gemini" | "other";
  accept: "absent" | "json" | "sse" | "json_and_sse" | "other";
  content_type: "absent" | "json" | "other";
  authorization_present: boolean;
  mcp_protocol_header: "absent" | "known" | "other";
  cors_request_headers:
    | "not_preflight"
    | "absent"
    | "supported_only"
    | "includes_authorization"
    | "includes_google_metadata"
    | "includes_other";
  rpc_method:
    | "not_applicable"
    | "unparsed"
    | "initialize"
    | "notifications/initialized"
    | "tools/list"
    | "tools/call"
    | "other";
  initialize_protocol_version:
    | "not_applicable"
    | "absent"
    | "known"
    | "other";
  outcome: "finished" | "closed";
  status: number;
  response_content_type: "absent" | "json" | "sse" | "other";
}

type McpHandshakeDiagnosticRoute =
  | "mcp"
  | "mcp_gemini"
  | "mcp_claude"
  | "oauth_protected_resource"
  | "oauth_protected_resource_mcp"
  | "oauth_protected_resource_mcp_gemini"
  | "oauth_protected_resource_mcp_claude"
  | "oauth_authorization_server"
  | "oauth_authorization_server_mcp"
  | "openid_configuration"
  | "oauth_registration";

export function createAskRigorHttpServer(
  options: AskRigorHttpServerOptions = {}
): HttpServer {
  const publicServerEnabled = options.publicServerEnabled ?? publicServerIsEnabled();
  const actionsEnabled = options.actionsEnabled ?? actionsAreEnabled();
  const researchActionsEnabled = options.researchActionsEnabled ??
    researchActionsAreEnabled();
  const privateOrchestrationEnabled = options.privateOrchestrationEnabled ??
    privateResearchOrchestrationIsEnabled();
  const researchActionContinuationSecret =
    options.researchActionContinuationSecret ??
    process.env.ASKRIGOR_YOUTUBE_CONTINUATION_SECRET ??
    "";
  if (researchActionsEnabled) {
    validateProtocolActionContinuationSecret(
      researchActionContinuationSecret
    );
  }
  const actionApiKey = options.actionApiKey ?? actionApiKeyFromEnv();
  const controlledRuntime = researchActionsEnabled && options.actionRoutes === undefined
    ? createResearchSessionRuntimeDependencies()
    : undefined;
  const controlledFinalizationSigning = controlledRuntime === undefined
    ? undefined
    : researchFinalizationSigningConfigFromEnv() ?? {
        signingSecret: researchActionContinuationSecret,
        keyId: "controlled-action-v1"
      };
  const controlledCheckpointConfig = controlledRuntime === undefined
    ? undefined
    : researchSessionCheckpointConfigFromEnv();
  const controlledStore = controlledRuntime === undefined
    ? undefined
    : controlledCheckpointConfig === undefined
      ? createResearchSessionStore()
      : createFileResearchSessionStore(controlledCheckpointConfig);
  const configuredActionRoutes = options.actionRoutes ?? [
    ...(researchActionsEnabled
      ? createControlledResearchRoutes({
          store: controlledStore!,
          deterministicAdvanceDependencies: controlledRuntime!.deterministic,
          semanticAdvanceDependencies: controlledRuntime!.semantic,
          continuationSigningSecret: researchActionContinuationSecret,
          finalizationSigningSecret: controlledFinalizationSigning!.signingSecret,
          finalizationKeyId: controlledFinalizationSigning!.keyId
        })
      : []),
    ...createDefaultActionRoutes()
  ];
  validateActionRoutes(configuredActionRoutes);
  const actionRoutes = createEnabledActionRoutes({
    researchEnabled: researchActionsEnabled,
    lessonsEnabled: actionsEnabled,
    research: configuredActionRoutes.filter(({ publicResearch, controlledResearch }) =>
      publicResearch === true || controlledResearch === true
    ),
    lessons: configuredActionRoutes.filter(({ publicResearch, controlledResearch }) =>
      publicResearch !== true && controlledResearch !== true
    )
  });
  const trustedClientIpHeader = options.trustedClientIpHeader ??
    parseTrustedClientIpHeader();
  const rateLimiter = options.rateLimiter ?? createTokenBucketLimiter(PUBLIC_RATE_LIMIT);
  // Signed-out Atlas readers have the same anonymous policy, but cannot spend the connector's count or slots.
  const atlasPublicRateLimiter = createTokenBucketLimiter(PUBLIC_RATE_LIMIT);
  const atlasPublicConcurrencyLimiter = createConcurrencyLimiter(PUBLIC_MCP_CONCURRENCY_LIMIT);
  const accountRequestLimiter = options.accountRequestLimiter ?? createAccountRequestLimiter();
  const concurrencyLimiter = options.concurrencyLimiter ??
    createConcurrencyLimiter(PUBLIC_MCP_CONCURRENCY_LIMIT);
  const bearerConcurrencyLimiter = options.bearerConcurrencyLimiter ??
    createConcurrencyLimiter(BEARER_MCP_CONCURRENCY_LIMIT);
  const mcpHandshakeDiagnosticsEnabled =
    options.mcpHandshakeDiagnosticsEnabled ??
    mcpHandshakeDiagnosticsAreEnabled();
  const mcpHandshakeDiagnosticLogger = options.mcpHandshakeDiagnosticLogger ??
    writeMcpHandshakeDiagnostic;
  const privateOrchestrationApiKey = privateOrchestrationEnabled
    ? validatePrivateResearchOrchestrationApiKey(
      options.privateOrchestrationApiKey ??
      privateResearchOrchestrationApiKeyFromEnv()
    )
    : undefined;
  const privateRuntime = privateOrchestrationEnabled &&
      options.privateOrchestrationHandler === undefined
    ? createResearchSessionRuntimeDependencies()
    : undefined;
  const finalizationSigning = privateRuntime === undefined
    ? undefined
    : researchFinalizationSigningConfigFromEnv();
  const privateOrchestrationHandler = options.privateOrchestrationHandler ??
    (privateOrchestrationEnabled
      ? createPrivateResearchOrchestrationHandler({
          deterministicAdvanceDependencies: privateRuntime!.deterministic,
          semanticAdvanceDependencies: privateRuntime!.semantic,
          ...(finalizationSigning === undefined
            ? {}
            : {
                finalizationSigningSecret: finalizationSigning.signingSecret,
                finalizationKeyId: finalizationSigning.keyId
              })
        })
      : undefined);
  const privateOrchestrationRateLimiter =
    options.privateOrchestrationRateLimiter ??
    createTokenBucketLimiter(PRIVATE_ORCHESTRATION_RATE_LIMIT);
  const privateOrchestrationConcurrencyLimiter =
    options.privateOrchestrationConcurrencyLimiter ??
    createConcurrencyLimiter(PRIVATE_ORCHESTRATION_CONCURRENCY_LIMIT);
  const n8nControlPlaneEnabled = options.n8nControlPlaneEnabled ?? false;
  const n8nControlPlaneApiKey = n8nControlPlaneEnabled
    ? validatePrivateResearchOrchestrationApiKey(options.n8nControlPlaneApiKey)
    : undefined;
  const n8nControlPlaneHandler = options.n8nControlPlaneHandler;
  if (n8nControlPlaneEnabled && n8nControlPlaneHandler === undefined) {
    throw new Error("n8n control-plane handler unavailable");
  }
  const n8nControlPlaneRateLimiter = options.n8nControlPlaneRateLimiter ??
    createTokenBucketLimiter(PRIVATE_ORCHESTRATION_RATE_LIMIT);
  const n8nControlPlaneConcurrencyLimiter =
    options.n8nControlPlaneConcurrencyLimiter ??
    createConcurrencyLimiter(PRIVATE_ORCHESTRATION_CONCURRENCY_LIMIT);
  const publicEvidenceGapIntakeConfig =
    options.publicEvidenceGapIntakeHandler === undefined
      ? publicEvidenceGapIntakeConfigFromEnv()
      : undefined;
  const publicEvidenceGapReviewService =
    options.publicEvidenceGapReviewService ??
    (publicEvidenceGapIntakeConfig === undefined
      ? undefined
      : createPublicEvidenceGapIntakeServiceFromConfig(
          publicEvidenceGapIntakeConfig,
        ));
  const publicEvidenceGapIntakeHandler =
    options.publicEvidenceGapIntakeHandler ??
    (publicEvidenceGapIntakeConfig === undefined
      ? undefined
      : createPublicEvidenceGapIntakeHandler({
          service: publicEvidenceGapReviewService!,
          reviewApiKey: publicEvidenceGapIntakeConfig.reviewApiKey,
        }));
  const oauthResourceServer =
    options.oauthResourceServer ?? oauthResourceServerFromEnv();
  const researchContributorAccessConfig =
    options.researchContributorAccessService === undefined
      ? researchContributorAccessConfigFromEnv()
      : undefined;
  const researchAccessStore = researchContributorAccessConfig === undefined
    ? undefined
    : new PostgresResearchContributorAccessStore({ ...researchAccessPoolOptions(researchContributorAccessConfig),
      storageFingerprintSecret: researchContributorAccessConfig.identitySecret });
  // Owner answer 280a: the content-free call record, on the research-access database and pool.
  const researchCallRecord = options.researchCallRecord ?? researchAccessStore?.callRecordStore();
  const researchErrorLog = options.researchErrorLog ?? researchAccessStore?.errorLogStore();
  const researchFullCallLog = options.researchFullCallLog ?? researchAccessStore?.fullCallLogStore();
  const researchRecord = options.researchRecord ?? researchAccessStore?.researchRecordStore();
  const recordCapture = researchRecord === undefined ? undefined : new ResearchRecordCapture(researchRecord, {
    failureDirectory: options.researchRecordFailureDirectory ?? "/run/askrigor-research-planner/research-record-notices",
    fingerprint: key => researchContributorAccessService?.storageFingerprint(key),
  });
  // AskRigor#477 stage 1 (owner answer 329a): research dossiers, on the research-access database and pool, once enabled.
  const researchDossiers = options.researchDossiers ??
    (researchDossiersEnabledFromEnv() ? researchAccessStore?.dossierStore() : undefined);
  // AskRigor#477 stage 2: their public copies, only with the dossiers themselves and ASKRIGOR_PUBLIC_DOSSIERS=enabled.
  const configuredPublisher = researchDossiers === undefined ? undefined : options.researchDossierPublisher ??
    (publicDossiersEnabledFromEnv() ? researchAccessStore?.dossierPublisher() : undefined);
  // Each publication drops the pages' cache, so a shown dossier shows at once.
  const researchDossierPublisher = configuredPublisher === undefined ? undefined
    : announcingDossierPublisher(configuredPublisher);
  const ownerDossiers = researchDossiers !== undefined && ownerDossiersEnabledFromEnv()
    ? researchAccessStore?.dossierPublisher() : undefined;
  const researchContributorAccessService =
    options.researchContributorAccessService ??
    (researchContributorAccessConfig === undefined || researchAccessStore === undefined
      ? undefined
      : new ResearchContributorAccessService({
          store: researchAccessStore,
          identitySecret: researchContributorAccessConfig.identitySecret,
          // The owner's own login (ASKRIGOR_OAUTH_ALLOWED_SUBJECT), whose free account accepts each new notice by the
          // owner's standing instruction of 6 November 2026; no other account does.
          ...(oauthResourceServer === undefined ? {} : { ownerSubjects: oauthResourceServer.reviewerSubjects }),
        }));
  const accountKinds = createAccountKindCache({
    // switch: account-request-limits
    isDev: key => isDevAccount(key, devAccountKeysFromEnv()),
    readPaid: key => researchContributorAccessService?.hasActivePaidPrivateAccess(key) ?? Promise.resolve(false),
  });
  const keyForSubject = (subject: string): string | undefined => {
    try { return researchContributorAccessService?.accountKeyForSubject(subject); }
    catch { return undefined; }
  };
  const kindFor = (key: string | undefined): { kind: AccountKind; confirmedFree: boolean } => {
    if (key !== undefined) {
      const kind = accountKinds.kind(key);
      return { kind, confirmedFree: kind === "free" && accountKinds.confirmedFree(key) };
    }
    return { kind: "free", confirmedFree: false };
  };
  const atlasRequestLimits = {
    authentication: () => bearerConcurrencyLimiter.tryAcquire(),
    account: (key: string) => {
      const classification = kindFor(key);
      return { admission: accountRequestLimiter.admit(key, classification.kind), confirmedFree: classification.confirmedFree };
    },
    public: (key: string) => {
      const wait = atlasPublicRateLimiter.consumeWithRetry!(key);
      if (wait > 0) return { reason: "rate" as const, retryAfterSeconds: wait };
      const release = atlasPublicConcurrencyLimiter.tryAcquire();
      return release === undefined ? { reason: "concurrency" as const, retryAfterSeconds: 2 } : { release };
    },
  };
  // The answers the free-use notice takes at sign-in, each token once (owner answer 419a, migration 0044): AskRigor's
  // terms page and Gemini's sign-in keep them in the same table.
  const termsPageAnswers = options.termsPageAnswers ?? researchAccessStore?.termsPageAnswers();
  // Owner answer 386b: AskRigor's own authorization server for Google's Gemini app, on the same database and pool. It
  // exists only beside the primary OAuth resource (its settings refuse to load without it). Gemini can't show the
  // free-use notice in its chat, so its sign-in shows it on AskRigor's own page to an account whose yes doesn't cover
  // the current notice, recording a yes as the terms page does (owner answer 419a; the owner, 27 Nov 2026).
  const learningAvailable = (subject: string) => {
    try {
      // switch: conversation-learning, research-privacy
      return atlasPagesHandler.learningControlsConfigured === true && process.env.ASKRIGOR_CONVERSATION_LEARNING === "dev" &&
        process.env.ASKRIGOR_RESEARCH_PRIVACY === "dev" && researchContributorAccessService !== undefined &&
        // switch: conversation-learning
        isDevAccount(researchContributorAccessService.accountKeyForSubject(subject), devAccountKeysFromEnv());
    } catch { return false; }
  };
  const geminiSignIn = options.geminiSignIn === null
    ? undefined
    : options.geminiSignIn ?? geminiSignInFromEnv(researchAccessStore?.geminiSignInRows(), process.env,
      researchContributorAccessService === undefined || termsPageAnswers === undefined
        ? {}
        : { notice: { access: researchContributorAccessService, answers: termsPageAnswers, learningAvailable } });
  const geminiLinks = geminiSignIn?.links;
  const researchContributionReviewConfig =
    options.researchContributionReviewService === undefined
      ? researchContributionReviewConfigFromEnv()
      : undefined;
  const researchContributionReviewService =
    options.researchContributionReviewService ??
    (researchContributionReviewConfig === undefined
      ? undefined
      : new ResearchContributionReviewService(
          new PostgresResearchContributionReviewStore({
            connectionString: researchContributionReviewConfig.connectionString,
            schema: researchContributionReviewConfig.schema,
            ssl: researchContributionReviewConfig.ssl,
          }),
        ));
  // Atlas news, stage 1: off unless ASKRIGOR_ATLAS_NEWS is "shadow". Staging goes through the research-access role, as the
  // dossiers are written; the owner's news actions through the review role, as the Atlas publications are. Each pool is
  // made once per process.
  const atlasNews = options.atlasNews ?? atlasNewsFromEnv(researchContributorAccessConfig);
  // The Atlas review's database pools and GitHub App token: made once per process, and only while it is open.
  const atlasReviewEnabled = options.atlasReviewEnabled ?? atlasReviewEnabledFromEnv();
  const atlasReview = options.atlasReview ?? (atlasReviewEnabled ? createAtlasReviewFromEnv() : undefined);
  // The public Atlas pages: every /atlas path answers 404 unless ASKRIGOR_ATLAS_PAGES=enabled. The account page reads the
  // signed-in reader's research account through the connector's own service, and knows the owner as its review does.
  const readerStore = researchDossiers ?? researchAccessStore?.dossierStore();
  const readerCommand = readerStore?.readerCommand?.bind(readerStore);
  const atlasPagesHandler = options.atlasPagesHandler ?? createAtlasPagesHandlerFromEnv(process.env, {
    ...(readerCommand ? { readerCommand, readerAvailable: !!researchDossiers } : {}),
    ...(researchContributorAccessService === undefined ? {} : { researchAccess: researchContributorAccessService }),
    ...(researchRecord === undefined ? {} : { researchRecord }),
    ...(recordCapture === undefined ? {} : { flushResearchRecordFailures: (key: string) => recordCapture.flushFailures(key) }),
    // The public user count's two aggregates, on the research-access pool (ASKRIGOR_PUBLIC_USER_COUNTS; off by default).
    ...(researchAccessStore === undefined ? {} : { userCounts: researchAccessStore.userCounts() }),
    ...(oauthResourceServer === undefined ? {} : { ownerSubjects: oauthResourceServer.reviewerSubjects }),
  });
  // A rollback can leave research online but remove the only account opt-out. Withhold the writer
  // from both connectors, including calls from chats that received guidance before the restart.
  const followUpSignals = atlasPagesHandler.learningControlsConfigured === true
    ? options.followUpSignals ?? researchAccessStore?.followUpSignalStore(liveFollowUpRuleNames) : undefined;
  // Owner answer 419a: the free-use notice right after a person's first sign-in, between Auth0's post-login Action and
  // Auth0's /continue. It records a yes on the connector's research accounts, keeps each token's one answer on the same
  // database, and answers 503 without them or while ASKRIGOR_AUTH0_TERMS_SECRET is unset.
  const accountTermsRoutes = options.accountTermsRoutes ?? createAccountTermsRoutes({
    settings: accountTermsSettingsFromEnv(),
    access: researchContributorAccessService,
    answers: termsPageAnswers,
    learningAvailable,
    rateLimiter: createTokenBucketLimiter(PUBLIC_RATE_LIMIT),
  });
  const researchAccessRequired = oauthResourceServer !== undefined;
  const effectiveActionRoutes = researchAccessRequired
    ? actionRoutes.filter(({ publicResearch, controlledResearch }) =>
        publicResearch !== true && controlledResearch !== true
      )
    : actionRoutes;
  const oauthResourceMetadataUrl = oauthResourceServer === undefined
    ? undefined
    : protectedResourceMetadataUrl(oauthResourceServer.resourceUrl);
  // The Claude surface exists only alongside the primary OAuth resource.
  const claudeOAuthResourceServer = oauthResourceServer === undefined
    ? undefined
    : options.claudeOAuthResourceServer === null
      ? undefined
      : options.claudeOAuthResourceServer ?? claudeOAuthResourceServerFromEnv();
  // The versions this process runs, read once; a server created before the read
  // settles, or after it failed, simply announces none.
  let runningVersions: RunningVersions | undefined;
  const runningVersionsRead = versionPayload().then(
    (payload) => { runningVersions = runningVersionsOf(payload); },
    () => undefined,
  );
  const mcpServerOptions = (profile?: McpToolCatalogProfile, signIn?: SignInState): AskRigorMcpServerOptions => ({
    researchCallRecord,
    followUpSignals,
    ...(researchDossiers === undefined ? {} : { researchDossiers }),
    ...(atlasNews === undefined ? {} : { atlasNews }),
    ...(researchDossierPublisher === undefined ? {} : { researchDossierPublisher }),
    ...(ownerDossiers === undefined ? {} : { ownerDossiers }),
    publicEvidenceGapReviewService,
    oauthResourceMetadataUrl,
    allowedReviewerSubjects: oauthResourceServer?.reviewerSubjects,
    // This delegated review grant is for the primary connector only, not other owner features or Gemini.
    additionalFindingsReviewerSubjects: profile === "gemini" ? undefined : oauthResourceServer?.additionalFindingsReviewerSubjects,
    researchContributorAccessService,
    researchContributionReviewService,
    atlasReview,
    atlasReviewEnabled,
    researchAccessRequired,
    mcpSurface: profile === "gemini" ? GEMINI_COMPATIBLE_MCP_PATH : "/mcp",
    signIn,
    ...(geminiLinks === undefined ? {} : { geminiLinks }),
    // A tool's sign-in challenge on /mcp/gemini names AskRigor's own authorization server once Gemini's sign-in is on.
    ...(profile === "gemini" && geminiSignIn !== undefined
      ? { oauthResourceMetadataUrl: geminiSignIn.routes.resourceMetadataUrl }
      : {}),
    ...(options.sharedAnswers === undefined ? {} : { sharedAnswers: options.sharedAnswers }),
  });
  const claudeMcpServerOptions = (signIn?: SignInState): AskRigorMcpServerOptions => ({
    researchCallRecord,
    followUpSignals,
    ...(researchDossiers === undefined ? {} : { researchDossiers }),
    ...(atlasNews === undefined ? {} : { atlasNews }),
    ...(researchDossierPublisher === undefined ? {} : { researchDossierPublisher }),
    ...(ownerDossiers === undefined ? {} : { ownerDossiers }),
    publicEvidenceGapReviewService,
    oauthResourceMetadataUrl: claudeOAuthResourceServer === undefined
      ? undefined
      : protectedResourceMetadataUrl(claudeOAuthResourceServer.resourceUrl),
    allowedReviewerSubjects: claudeOAuthResourceServer?.reviewerSubjects,
    researchContributorAccessService,
    researchContributionReviewService,
    atlasReview,
    atlasReviewEnabled,
    researchAccessRequired,
    mcpSurface: CLAUDE_MCP_PATH,
    signIn,
    ...(geminiLinks === undefined ? {} : { geminiLinks }),
    ...(options.sharedAnswers === undefined ? {} : { sharedAnswers: options.sharedAnswers }),
  });
  // Each catalog's tool list version (owner request, 2026-10-22), taken at its first MCP request from a server made
  // without the running versions. Gemini's baseline and final-check catalogs each have their own version.
  // The candidate and current versions are cached separately, including both Gemini modes.
  const toolListVersions = new Map<string, Promise<string | undefined>>();
  const toolListVersionFor = (profile: McpToolCatalogProfile, serverOptions: AskRigorMcpServerOptions) => {
    const catalog = serverOptions.leanCatalog ? "lean" : profile === "gemini" && serverOptions.geminiFinalCheckMode === "on"
      ? "gemini-final-check" : serverOptions.mcpSurface;
    const cacheKey = `${catalog ?? "default"}:${serverOptions.plainReferenceCatalog === true ? "reference" : "current"}`;
    let version = toolListVersions.get(cacheKey);
    if (version === undefined) {
      version = Promise.resolve()
        .then(() => toolListVersionOf(createAskRigorServer(profile, { ...serverOptions, signIn: undefined })))
        .catch(() => undefined);
      toolListVersions.set(cacheKey, version);
    }
    return version;
  };
  const readerLimits = createReaderLimits();
  const httpServer = createServer(async (request, response) => {
    const pathname = exactOriginFormPath(request.url);
    if (pathname === undefined) {
      if (!atlasPagesHandler.refuseTarget(request, response)) response.writeHead(404).end();
      return;
    }

    if (await dispatchReader(request, response, pathname, researchDossiers ? readerCommand : undefined,
      readerLimits, trustedClientIpHeader)) return;

    const updateMcpHandshakeDiagnostic = mcpHandshakeDiagnosticsEnabled
      ? attachMcpHandshakeDiagnostic(
          request,
          response,
          pathname,
          mcpHandshakeDiagnosticLogger
        )
      : undefined;

    if (request.method === "GET" && pathname === "/healthz") {
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify(HEALTH_PAYLOAD));
      return;
    }

    // Which AskRigor is running: build and protocol identities, public and without user data.
    if (request.method === "GET" && pathname === VERSION_PATH) {
      try {
        const payload = await versionPayload();
        response.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
        response.end(JSON.stringify(payload));
      } catch {
        response.writeHead(503, { "content-type": "application/json", "cache-control": "no-store" });
        response.end(JSON.stringify({ status: "unavailable" }));
      }
      return;
    }

    if (
      await accountTermsRoutes.dispatch(request, response, {
        pathname,
        clientIp: resolveClientIp(request, trustedClientIpHeader),
      })
    ) {
      return;
    }

    if (
      await atlasPagesHandler.dispatch(request, response, {
        pathname, requestLimits: atlasRequestLimits,
        clientIp: resolveClientIp(request, trustedClientIpHeader),
      })
    ) {
      return;
    }

    // Gemini's sign-in: /mcp/gemini's resource metadata, the authorization server's metadata and /oauth/gemini/*.
    if (
      geminiSignIn !== undefined &&
      await geminiSignIn.routes.dispatch(request, response, {
        pathname,
        clientIp: resolveClientIp(request, trustedClientIpHeader),
      })
    ) {
      return;
    }

    if (
      request.method === "GET" &&
      oauthResourceServer !== undefined &&
      [
        "/.well-known/oauth-protected-resource",
        "/.well-known/oauth-protected-resource/mcp",
      ].includes(pathname)
    ) {
      writeOAuthProtectedResourceMetadata(response, oauthResourceServer);
      return;
    }

    if (
      request.method === "GET" &&
      claudeOAuthResourceServer !== undefined &&
      pathname === `/.well-known/oauth-protected-resource${CLAUDE_MCP_PATH}`
    ) {
      writeOAuthProtectedResourceMetadata(response, claudeOAuthResourceServer);
      return;
    }

    if (
      publicEvidenceGapIntakeHandler !== undefined &&
      (await publicEvidenceGapIntakeHandler.dispatch(request, response, {
        pathname,
        clientIp: resolveClientIp(request, trustedClientIpHeader),
      }))
    ) {
      return;
    }

    if (
      privateOrchestrationEnabled &&
      privateOrchestrationApiKey !== undefined &&
      privateOrchestrationHandler !== undefined &&
      await privateOrchestrationHandler.dispatch(request, response, {
        pathname,
        clientIp: resolveClientIp(request, trustedClientIpHeader),
        apiKey: privateOrchestrationApiKey,
        rateLimiter: privateOrchestrationRateLimiter,
        concurrencyLimiter: privateOrchestrationConcurrencyLimiter
      })
    ) {
      return;
    }

    if (
      n8nControlPlaneEnabled &&
      n8nControlPlaneApiKey !== undefined &&
      n8nControlPlaneHandler !== undefined &&
      await n8nControlPlaneHandler.dispatch(request, response, {
        pathname,
        clientIp: resolveClientIp(request, trustedClientIpHeader),
        apiKey: n8nControlPlaneApiKey,
        rateLimiter: n8nControlPlaneRateLimiter,
        concurrencyLimiter: n8nControlPlaneConcurrencyLimiter
      })
    ) {
      return;
    }

    if (
      actionsEnabled &&
      request.method === "POST" &&
      pathname === LESSON_ACTION_PATH &&
      effectiveActionRoutes.some((route) =>
        route.method === "POST" &&
        route.path === LESSON_ACTION_PATH &&
        route.operationId === "submit_lesson_candidate" &&
        route.public === false
      ) &&
      !isLessonActionJsonContentType(request.headers["content-type"]) &&
      hasValidActionAuthorization(request, actionApiKey)
    ) {
      response.writeHead(415, { "content-type": "application/json" });
      response.end(JSON.stringify(LESSON_ACTION_JSON_CONTENT_TYPE_ERROR));
      return;
    }

    if (effectiveActionRoutes.length > 0 && await dispatchActionRequest(request, response, {
      pathname,
      clientIp: resolveClientIp(request, trustedClientIpHeader),
      actionApiKey,
      routes: effectiveActionRoutes,
      createOpenApiDocument: () => createActionOpenApiDocument(effectiveActionRoutes),
      publicRateLimiter: rateLimiter,
      publicConcurrencyLimiter: concurrencyLimiter
    })) {
      return;
    }

    const leanSurface = pathname === LEAN_PATH && process.env.ASKRIGOR_LEAN_CHATGPT === "dev" &&
      oauthResourceServer !== undefined && researchContributorAccessService !== undefined;
    const claudeSurface = pathname === CLAUDE_MCP_PATH &&
      claudeOAuthResourceServer !== undefined;
    if (
      pathname !== "/mcp" &&
      pathname !== GEMINI_COMPATIBLE_MCP_PATH &&
      !leanSurface && !claudeSurface
    ) {
      response.writeHead(404).end();
      return;
    }

    if (!publicServerEnabled) {
      writeJsonRpcError(response, 503, -32000, "public_server_disabled", true);
      return;
    }

    const origin = request.headers.origin;
    if (origin !== undefined) {
      if (
        typeof origin !== "string" ||
        !PUBLIC_MCP_BROWSER_ORIGINS.some((allowed) => allowed === origin)
      ) {
        writeJsonRpcError(response, 403, -32000, "origin_not_allowed", true);
        return;
      }

      applyMcpCorsHeaders(response, origin);
      if (request.method === "OPTIONS") {
        writeMcpCorsPreflight(response);
        return;
      }
    }

    // A request with a bearer token is counted after its sign-in is checked: by account when the sign-in is accepted,
    // by address when it isn't. Its slot is taken first, so checking tokens stays bounded too.
    const carriesBearer = request.headers.authorization !== undefined;
    const addressWait = () => {
      const key = addressLimitKey(resolveClientIp(request, trustedClientIpHeader));
      return rateLimiter.consumeWithRetry?.(key) ?? (rateLimiter.consume(key) ? 0 : 60);
    };
    if (!carriesBearer) {
      const wait = addressWait();
      if (wait > 0) {
        writeMcpLimitRefusal(response, { reason: "rate", retryAfterSeconds: wait }, "address");
        return;
      }
    }

    let releasePermit = (carriesBearer ? bearerConcurrencyLimiter : concurrencyLimiter).tryAcquire();
    if (releasePermit === undefined) {
      writeMcpLimitRefusal(response, { reason: "concurrency", retryAfterSeconds: 2 });
      return;
    }

    let releaseAccountPermit: (() => void) | undefined;
    try {
      const logCalls = researchErrorLog !== undefined || researchFullCallLog !== undefined || recordCapture !== undefined;
      const httpTiming = logCalls ? { receivedAt: new Date(), started: performance.now() } : undefined;
      const geminiSurface = pathname === GEMINI_COMPATIBLE_MCP_PATH;
      const checkSignIn = (): Promise<SignInState | undefined> => claudeSurface
        ? attachOptionalOAuthIdentity(request, claudeOAuthResourceServer)
        : geminiSurface && geminiSignIn !== undefined
          ? attachGeminiSurfaceIdentity(request, geminiSignIn.server, oauthResourceServer)
          : attachOptionalOAuthIdentity(request, oauthResourceServer);
      let signIn: SignInState | undefined;
      if (carriesBearer) {
        signIn = await checkSignIn();
        const account = signIn?.state === "accepted"
          ? (request as IncomingMessage & { auth?: AuthInfo }).auth?.extra?.subject
          : undefined;
        if (typeof account !== "string" || account.length === 0) {
          const wait = addressWait();
          if (wait > 0) {
            writeMcpLimitRefusal(response, { reason: "rate", retryAfterSeconds: wait }, "address");
            return;
          }
          // The bearer pool bounds authentication itself, not the anonymous work after a refusal.
          const publicPermit = concurrencyLimiter.tryAcquire();
          if (publicPermit === undefined) {
            writeMcpLimitRefusal(response, { reason: "concurrency", retryAfterSeconds: 2 });
            return;
          }
          const releaseBearer = releasePermit;
          releasePermit = publicPermit;
          releaseBearer();
        } else {
          const key = keyForSubject(account);
          const classification = kindFor(key);
          const admission = accountRequestLimiter.admit(key ?? account, classification.kind);
          if (!("release" in admission)) {
            writeMcpLimitRefusal(response, admission, "account", classification.confirmedFree);
            return;
          }
          releaseAccountPermit = admission.release;
        }
      }

      let parsedBody: unknown;
      if (request.method === "POST" && sdkAcceptsPostBody(request)) {
        try {
          parsedBody = await readBoundedJsonBody(request);
          updateMcpHandshakeDiagnostic?.(parsedBody);
        } catch (error) {
          if (error instanceof RequestBodyTooLargeError) {
            writeJsonRpcError(
              response,
              413,
              -32000,
              "Request body exceeds 1 MiB limit",
              true
            );
            return;
          }

          writeJsonRpcError(response, 400, -32700, "Parse error: Invalid JSON");
          return;
        }
      }

      let server: McpServer | undefined;
      let logTransport: ResearchErrorLogTransport | undefined;
      let dispatchStarted = false;
      const recordRefusal = async (kind?: "internal_error") => {
        const warning = await logTransport?.refuse(parsedBody, kind);
        if (warning !== undefined && !response.headersSent) response.setHeader("X-AskRigor-Research-Record", warning.replaceAll("\n", " "));
      };
      try {
        if (!carriesBearer) signIn = await checkSignIn();
        if (logCalls) {
          const identity: CallLogIdentity = { signIn, chatgpt: isChatGptCall({ requestInfo: { headers: request.headers } }) };
          const proof = verifiedSignInFor(request);
          identity.verified = proof?.facts;
          const auth = (request as IncomingMessage & { auth?: AuthInfo }).auth;
          const claim = auth?.extra?.subject ?? proof?.trustedSubject;
          if (typeof claim === "string" && (researchFullCallLog !== undefined || recordCapture !== undefined)) {
            try {
              identity.accountKey = researchContributorAccessService?.accountKeyForSubject(claim);
            } catch { /* Keep the anonymous diagnostic for a subject that cannot identify an account. */ }
          }
          if (identity.accountKey !== undefined) {
            identity.scrub = [claim, auth?.clientId ?? proof?.clientId, auth?.token, request.headers.authorization,
              request.headers.authorization?.startsWith("Bearer ") ? request.headers.authorization.slice(7) : undefined]
              .filter((value): value is string => typeof value === "string");
          }
          logTransport = new ResearchErrorLogTransport(researchErrorLog, pathname, researchContributorAccessService,
            httpTiming, researchFullCallLog, identity, recordCapture);
          logTransport.watchResponse(parsedBody, response);
        }
        if (response.destroyed) return;
        // Stateless, including discovery and direct calls with a previously cached list.
        // Use the main OAuth resource, then leave all tool-specific checks in place.
        if (leanSurface) {
          response.setHeader("Cache-Control", "private, no-store");
          if (signIn?.state !== "accepted") {
            await recordRefusal();
            writeOAuthChallenge(response, oauthResourceServer);
            return;
          }
          if (!leanAccount(request, researchContributorAccessService)) {
            await recordRefusal();
            response.writeHead(403).end();
            return;
          }
        }
        if (claudeSurface && signIn?.state !== "accepted") {
          await recordRefusal();
          writeOAuthChallenge(response, claudeOAuthResourceServer!);
          return;
        }
        if (geminiSurface && geminiSignIn !== undefined) geminiSignIn.noteResourceCheck(signIn, parsedBody);
        if (geminiSurface && geminiSignIn !== undefined && signIn?.state === "refused") {
          await recordRefusal();
          writeGeminiChallenge(response, geminiSignIn.routes.resourceMetadataUrl);
          return;
        }
        const profile = geminiSurface ? "gemini" : "standard";
        await runningVersionsRead;
        const createMcpServer = options.createMcpServer;
        if (createMcpServer !== undefined && !leanSurface) {
          server = createMcpServer(profile, signIn);
        } else {
          const serverOptions = claudeSurface ? claudeMcpServerOptions(signIn) : mcpServerOptions(profile, signIn);
          if (leanSurface) serverOptions.leanCatalog = true;
          serverOptions.plainReferenceCatalog = referenceCatalogForRequest(request, signIn, researchContributorAccessService);
          if (serverOptions.plainReferenceCatalog) protectReferenceCache(response);
          // switch: relevant-instructions
          // Request-local: never infer the account from an unverified client header or cached catalog.
          serverOptions.relevantInstructions = process.env.ASKRIGOR_RELEVANT_INSTRUCTIONS === "dev" &&
            signIn?.state === "accepted" && researchContributorAccessService !== undefined &&
            leanAccount(request, researchContributorAccessService);
          // Each stateless Gemini request selects its catalog after bearer verification, including tools/list.
          if (geminiSurface) {
            serverOptions.geminiFinalCheckMode = geminiFinalCheckForRequest(request, researchContributorAccessService)
              ? "on" : "off";
          }
          const toolListVersion = await toolListVersionFor(profile, serverOptions);
          server = createAskRigorServer(profile, { ...serverOptions, runningVersions, toolListVersion,
            youtubeAuditAddressBucket: addressLimitKey(resolveClientIp(request, trustedClientIpHeader)) });
        }
        const transport = logTransport ?? new StreamableHTTPServerTransport({
          sessionIdGenerator: undefined
        });
        await server.connect(transport);
        if (response.destroyed) return;
        dispatchStarted = true;
        await transport.handleRequest(request, response, parsedBody);
      } catch {
        if (!dispatchStarted) await recordRefusal("internal_error");
        if (!response.headersSent) {
          writeJsonRpcError(response, 500, -32603, "Internal server error");
        }
      } finally {
        await server?.close();
      }
    } finally {
      releaseAccountPermit?.();
      releasePermit();
    }
  });
  if (researchCallRecord !== undefined) {
    const sweepTimer = startResearchCallRecordSweep(researchCallRecord);
    httpServer.once("close", () => clearInterval(sweepTimer));
  }
  if (researchErrorLog !== undefined) {
    // An hourly sweep needs one interval of headroom to meet the 30-day limit in routine operation.
    const expiry = {
      sweep: (now: Date) => researchErrorLog.sweep(new Date(now.getTime() + RESEARCH_CALL_RECORD_SWEEP_INTERVAL_MS)),
    };
    const sweepTimer = startResearchCallRecordSweep(expiry, { runOnStart: true, name: "error_log" });
    httpServer.once("close", () => clearInterval(sweepTimer));
  }
  if (researchFullCallLog !== undefined) {
    const timer = startResearchCallRecordSweep(researchFullCallLog, { runOnStart: true, name: "full_call_log" });
    httpServer.once("close", () => clearInterval(timer));
  }
  if (recordCapture !== undefined) {
    const replay = async () => { await recordCapture.flushFailures(); return 0; };
    const timer = startResearchCallRecordSweep({ sweep: replay }, { runOnStart: true, name: "research_record_notices" });
    httpServer.once("close", () => clearInterval(timer));
  }
  if (geminiSignIn !== undefined && options.geminiSignIn === undefined) {
    httpServer.once("close", () => geminiSignIn.stop());
  }
  // AskRigor#477 stage 2 (Codex's re-review): the dossier copies held waiting for the privacy reading are read by the
  // server once the reader is available again, while public dossiers, the owner's review and the reading are all on.
  // One held for the reading alone that it passes shows by itself if it otherwise qualifies, after a fresh conflict
  // check on the planner's path (Codex's third review).
  if (readerCommand) {
    const sweep = startReaderSweep(readerCommand, !!researchDossiers);
    httpServer.once("close", () => clearInterval(sweep));
  }
  const dossierPrivacyReader = atlasReview === undefined || !publicDossiersEnabledFromEnv() ? undefined
    : dossierPrivacyReaderOf();
  if (atlasReview !== undefined && dossierPrivacyReader !== undefined) {
    const dossierConflictReader = dossierConflictReaderOf();
    const privacySweep = startDossierPrivacySweep(() => atlasReview.readPendingDossierPrivacy(dossierPrivacyReader,
      dossierConflictReader));
    httpServer.once("close", () => clearInterval(privacySweep));
  }
  return httpServer;
}

function exactOriginFormPath(target: string | undefined): string | undefined {
  if (target === undefined || target.includes("#")) {
    return undefined;
  }
  const queryIndex = target.indexOf("?");
  const path = queryIndex < 0 ? target : target.slice(0, queryIndex);
  return isCanonicalRawPath(path) ? path : undefined;
}

const MCP_HANDSHAKE_DIAGNOSTIC_ROUTES = new Map<
  string,
  McpHandshakeDiagnosticRoute
>([
  ["/mcp", "mcp"],
  [GEMINI_COMPATIBLE_MCP_PATH, "mcp_gemini"],
  [CLAUDE_MCP_PATH, "mcp_claude"],
  ["/.well-known/oauth-protected-resource", "oauth_protected_resource"],
  [
    "/.well-known/oauth-protected-resource/mcp",
    "oauth_protected_resource_mcp"
  ],
  [
    "/.well-known/oauth-protected-resource/mcp/gemini",
    "oauth_protected_resource_mcp_gemini"
  ],
  [
    "/.well-known/oauth-protected-resource/mcp/claude",
    "oauth_protected_resource_mcp_claude"
  ],
  ["/.well-known/oauth-authorization-server", "oauth_authorization_server"],
  [
    "/.well-known/oauth-authorization-server/mcp",
    "oauth_authorization_server_mcp"
  ],
  ["/.well-known/openid-configuration", "openid_configuration"],
  ["/register", "oauth_registration"]
]);

const MCP_SUPPORTED_CORS_REQUEST_HEADERS = new Set([
  "accept",
  "content-type",
  "last-event-id",
  "mcp-protocol-version",
  "mcp-session-id"
]);

const MCP_KNOWN_PROTOCOL_VERSIONS = new Set([
  "2025-11-25",
  "2025-06-18",
  "2025-03-26"
]);

function attachMcpHandshakeDiagnostic(
  request: IncomingMessage,
  response: ServerResponse,
  pathname: string,
  logger: (record: McpHandshakeDiagnosticRecord) => void
): ((parsedBody: unknown) => void) | undefined {
  const route = MCP_HANDSHAKE_DIAGNOSTIC_ROUTES.get(pathname);
  if (route === undefined) {
    return undefined;
  }

  let rpcMethod: McpHandshakeDiagnosticRecord["rpc_method"] =
    (route === "mcp" || route === "mcp_gemini") && request.method === "POST"
      ? "unparsed"
      : "not_applicable";
  let initializeProtocolVersion:
    McpHandshakeDiagnosticRecord["initialize_protocol_version"] =
      "not_applicable";
  let emitted = false;

  const emit = (outcome: McpHandshakeDiagnosticRecord["outcome"]) => {
    if (emitted) {
      return;
    }
    emitted = true;

    const record: McpHandshakeDiagnosticRecord = {
      event: "askrigor_mcp_handshake",
      route,
      method: classifyHttpMethod(request.method),
      origin: classifyOrigin(request.headers.origin),
      accept: classifyAccept(request.headers.accept),
      content_type: classifyContentType(request.headers["content-type"]),
      authorization_present: request.headers.authorization !== undefined,
      mcp_protocol_header: classifyMcpProtocolVersion(
        request.headers["mcp-protocol-version"]
      ),
      cors_request_headers: classifyCorsRequestHeaders(request),
      rpc_method: rpcMethod,
      initialize_protocol_version: initializeProtocolVersion,
      outcome,
      status: response.statusCode,
      response_content_type: classifyResponseContentType(
        response.getHeader("content-type")
      )
    };

    try {
      logger(record);
    } catch {
      // Diagnostics must never affect request handling.
    }
  };

  response.once("finish", () => emit("finished"));
  response.once("close", () => emit("closed"));

  return (parsedBody: unknown) => {
    const classification = classifyRpcRequest(parsedBody);
    rpcMethod = classification.rpcMethod;
    initializeProtocolVersion = classification.initializeProtocolVersion;
  };
}

function classifyOrigin(
  origin: string | readonly string[] | undefined
): McpHandshakeDiagnosticRecord["origin"] {
  if (origin === undefined) {
    return "absent";
  }
  return origin === "https://gemini.google.com" ? "gemini" : "other";
}

function classifyHttpMethod(
  method: string | undefined
): McpHandshakeDiagnosticRecord["method"] {
  return method === "GET" || method === "POST" || method === "DELETE" ||
    method === "OPTIONS"
    ? method
    : "other";
}

function classifyAccept(
  accept: string | readonly string[] | undefined
): McpHandshakeDiagnosticRecord["accept"] {
  if (typeof accept !== "string") {
    return accept === undefined ? "absent" : "other";
  }
  const hasJson = accept.includes("application/json");
  const hasSse = accept.includes("text/event-stream");
  if (hasJson && hasSse) {
    return "json_and_sse";
  }
  if (hasJson) {
    return "json";
  }
  return hasSse ? "sse" : "other";
}

function classifyContentType(
  contentType: string | readonly string[] | undefined
): McpHandshakeDiagnosticRecord["content_type"] {
  if (contentType === undefined) {
    return "absent";
  }
  return typeof contentType === "string" && isJsonContentType(contentType)
    ? "json"
    : "other";
}

function classifyMcpProtocolVersion(
  version: string | readonly string[] | undefined
): McpHandshakeDiagnosticRecord["mcp_protocol_header"] {
  if (version === undefined) {
    return "absent";
  }
  return typeof version === "string" && MCP_KNOWN_PROTOCOL_VERSIONS.has(version)
    ? "known"
    : "other";
}

function classifyCorsRequestHeaders(
  request: IncomingMessage
): McpHandshakeDiagnosticRecord["cors_request_headers"] {
  if (request.method !== "OPTIONS") {
    return "not_preflight";
  }

  const rawHeaders = request.headers["access-control-request-headers"];
  if (typeof rawHeaders !== "string" || rawHeaders.trim() === "") {
    return "absent";
  }
  const headers = rawHeaders.split(",").map((header) => header.trim().toLowerCase());
  const unsupported = headers.filter((header) =>
    !MCP_SUPPORTED_CORS_REQUEST_HEADERS.has(header)
  );
  if (unsupported.length === 0) {
    return "supported_only";
  }
  if (unsupported.includes("authorization")) {
    return "includes_authorization";
  }
  if (unsupported.some((header) => header.startsWith("x-goog-"))) {
    return "includes_google_metadata";
  }
  return "includes_other";
}

function classifyRpcRequest(parsedBody: unknown): {
  rpcMethod: McpHandshakeDiagnosticRecord["rpc_method"];
  initializeProtocolVersion:
    McpHandshakeDiagnosticRecord["initialize_protocol_version"];
} {
  if (
    typeof parsedBody !== "object" ||
    parsedBody === null ||
    Array.isArray(parsedBody) ||
    !("method" in parsedBody) ||
    typeof parsedBody.method !== "string"
  ) {
    return { rpcMethod: "other", initializeProtocolVersion: "not_applicable" };
  }

  const knownMethods = new Set([
    "initialize",
    "notifications/initialized",
    "tools/list",
    "tools/call"
  ]);
  const rpcMethod = knownMethods.has(parsedBody.method)
    ? parsedBody.method as McpHandshakeDiagnosticRecord["rpc_method"]
    : "other";
  if (rpcMethod !== "initialize") {
    return { rpcMethod, initializeProtocolVersion: "not_applicable" };
  }

  const params = "params" in parsedBody ? parsedBody.params : undefined;
  const version = typeof params === "object" && params !== null &&
    !Array.isArray(params) && "protocolVersion" in params
    ? params.protocolVersion
    : undefined;
  const initializeProtocolVersion = version === undefined
    ? "absent"
    : typeof version === "string" && MCP_KNOWN_PROTOCOL_VERSIONS.has(version)
      ? "known"
      : "other";

  return { rpcMethod, initializeProtocolVersion };
}

function classifyResponseContentType(
  contentType: number | string | readonly string[] | undefined
): McpHandshakeDiagnosticRecord["response_content_type"] {
  if (contentType === undefined) {
    return "absent";
  }
  const normalized = Array.isArray(contentType)
    ? contentType.join(",")
    : String(contentType);
  if (normalized.includes("application/json")) {
    return "json";
  }
  return normalized.includes("text/event-stream") ? "sse" : "other";
}

function writeMcpHandshakeDiagnostic(
  record: McpHandshakeDiagnosticRecord
): void {
  console.info(JSON.stringify(record));
}

class RequestBodyTooLargeError extends Error {}

function sdkAcceptsPostBody(request: IncomingMessage): boolean {
  const accept = request.headers.accept;
  return accept?.includes("application/json") === true &&
    accept.includes("text/event-stream") &&
    isJsonContentType(request.headers["content-type"]);
}

function readBoundedJsonBody(request: IncomingMessage): Promise<unknown> {
  const declaredLength = Number(request.headers["content-length"]);
  if (Number.isFinite(declaredLength) && declaredLength > MAX_MCP_REQUEST_BYTES) {
    retainRequestErrorListenerUntilClose(request);
    request.pause();
    return Promise.reject(new RequestBodyTooLargeError());
  }

  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let receivedBytes = 0;
    let settled = false;

    const cleanup = () => {
      request.off("data", onData);
      request.off("end", onEnd);
      request.off("aborted", onAborted);
      request.off("error", onError);
      request.off("close", onClose);
    };
    const stopReading = () => {
      request.off("data", onData);
      request.off("end", onEnd);
      request.off("aborted", onAborted);
      request.pause();
    };
    const rejectOnce = (error: Error) => {
      if (!settled) {
        settled = true;
        reject(error);
      }
    };
    const resolveOnce = (value: unknown) => {
      if (!settled) {
        settled = true;
        resolve(value);
      }
    };
    const onData = (chunk: Buffer | string) => {
      const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      receivedBytes += bytes.byteLength;

      if (receivedBytes > MAX_MCP_REQUEST_BYTES) {
        stopReading();
        rejectOnce(new RequestBodyTooLargeError());
        return;
      }

      chunks.push(bytes);
    };
    const onEnd = () => {
      stopReading();
      try {
        resolveOnce(
          JSON.parse(Buffer.concat(chunks, receivedBytes).toString("utf8"))
        );
      } catch {
        rejectOnce(new Error("Invalid JSON"));
      }
    };
    const onAborted = () => {
      stopReading();
      rejectOnce(new Error("Request aborted"));
    };
    const onError = () => {
      stopReading();
      rejectOnce(new Error("Request read failed"));
    };
    const onClose = () => {
      cleanup();
      rejectOnce(new Error("Request closed"));
    };

    request.on("data", onData);
    request.once("end", onEnd);
    request.once("aborted", onAborted);
    request.on("error", onError);
    request.once("close", onClose);
  });
}

function retainRequestErrorListenerUntilClose(request: IncomingMessage): void {
  const onError = () => {};
  const onClose = () => {
    request.off("error", onError);
  };

  request.on("error", onError);
  request.once("close", onClose);
}

function applyMcpCorsHeaders(response: ServerResponse, origin: string): void {
  response.setHeader("access-control-allow-origin", origin);
  response.setHeader("access-control-expose-headers", "MCP-Session-Id, Retry-After");
  response.setHeader("vary", "Origin");
}

function writeMcpCorsPreflight(response: ServerResponse): void {
  response.setHeader(
    "access-control-allow-methods",
    "GET, POST, DELETE, OPTIONS"
  );
  response.setHeader(
    "access-control-allow-headers",
    "Accept, Content-Type, Last-Event-ID, MCP-Protocol-Version, MCP-Session-Id"
  );
  response.setHeader("access-control-max-age", "600");
  response.setHeader(
    "vary",
    "Origin, Access-Control-Request-Method, Access-Control-Request-Headers"
  );
  response.writeHead(204).end();
}

function writeMcpLimitRefusal(response: ServerResponse, refusal: LimitRefusal, scope?: "account" | "address",
  confirmedFree = false): void {
  const { reason, retryAfterSeconds } = refusal;
  const message = requestLimitMessage(refusal, scope, confirmedFree);
  const busy = reason === "concurrency";
  response.writeHead(busy ? 503 : 429, {
    "content-type": "application/json",
    connection: "close",
    "retry-after": String(retryAfterSeconds),
  });
  response.end(JSON.stringify({
    jsonrpc: "2.0",
    error: { code: -32000, message: busy ? "concurrency_limit_exceeded" : "rate_limit_exceeded",
      data: { message, retryAfterSeconds } },
    id: null,
  }));
}

function writeJsonRpcError(
  response: ServerResponse,
  status: number,
  code: number,
  message: string,
  closeConnection = false
): void {
  response.writeHead(status, {
    "content-type": "application/json",
    ...(closeConnection ? { connection: "close" } : {})
  });
  response.end(JSON.stringify({
    jsonrpc: "2.0",
    error: { code, message },
    id: null
  }));
}

export type ReaderCommand = NonNullable<ResearchDossierStore["readerCommand"]>;
const pair = "/atlas/reader/pair";
const check = "/atlas/reader/check";
const secret = z.string().regex(/^[0-9a-f]{64}$/u);
const ticket = z.object({ ticket: secret }).strict();
const pairInput = z.union([z.object({ action: z.literal(READER_ACTION.start) }).strict(),
  z.object({ action: z.literal(READER_ACTION.exchange), proof: secret }).strict()]);
const jobInput = z.discriminatedUnion("action", [
  z.object({ action: z.literal(READER_ACTION.peek), ticket: secret.optional() }).strict(),
  z.object({ action: z.literal(READER_ACTION.claim), rubric: secret }).strict(),
  ticket.extend({ action: z.literal(READER_ACTION.verdict), rubric: secret.optional(), digest: secret, verdict: z.object({
    decision: z.enum(["pass", "refuse"]), reason: z.string().max(40), path: z.string().max(200),
  }).strict() }),
]);
const unavailable = { status: "unavailable" } as const;
const token = () => randomBytes(32).toString("hex");

// The laptop never specifies a user, an internal operation, a storage payload or a time.
export async function readerRequest(command: ReaderCommand, path: string, authorization: string | undefined,
  input: unknown): Promise<Record<string, unknown>> {
  if (!readerEnabled()) return unavailable;
  const dev = [...devAccountKeysFromEnv()];
  if (path === pair) {
    const data = pairInput.parse(input);
    if (data.action === READER_ACTION.start) {
      const code = randomBytes(5).toString("hex").toUpperCase();
      const proof = token();
      const result = await command("begin_pair", { code: sha256(code), proof: sha256(proof) });
      return result.status === "pairing" ? { status: "pairing", code, proof } : unavailable;
    }
    const key = token();
    const result = await command("exchange", { proof: sha256(data.proof), reader: sha256(key), dev });
    return result.status === "paired" ? { status: "paired", key } : result;
  }
  const key = /^Bearer ([0-9a-f]{64})$/u.exec(authorization ?? "")?.[1];
  if (!key || path !== check) return unavailable;
  const data = jobInput.parse(input);
  const reader = sha256(key);
  if (data.action === READER_ACTION.peek) return command("peek", { reader, dev, ticket: data.ticket && sha256(data.ticket) });
  // Do not take a claim or even prepare the saved candidate for an out-of-date helper.
  if (data.rubric !== READER_RUBRIC) return { status: "rubric_mismatch" };
  if (data.action === READER_ACTION.claim) {
    const claim = token();
    const result = await command("claim", { reader, dev, ticket: sha256(claim) });
    if (result.status !== "claimed") return result;
    return { status: "claimed", fields: result.fields, digest: result.digest, ticket: claim };
  }

  const binding = { reader, dev, ticket: sha256(data.ticket), digest: data.digest };
  const prepared = await command("prepare", binding);
  if (prepared.status !== "prepared") return prepared; // terminal receipt, including a response lost in transit
  const candidate = prepared.candidate as { fields: DossierText[];
    payload: { stamp: Record<string, unknown> } };
  if (sha256(stableJson(candidate)) !== data.digest) return unavailable;
  const verdict = dossierPrivacyReadingOf(data.verdict, new Set(candidate.fields.map(field => field.path)));
  if (!verdict || (verdict.status === "pass" ? data.verdict.path !== "" :
    verdict.status !== "refuse" || !verdict.path)) return unavailable;
  // The only addition to the frozen candidate is the database's save time. SQL checks
  // the locked ticket, account, version and full payload again in the append transaction.
  const savedAt = new Date(String(prepared.at)).toISOString();
  const payload = { ...candidate.payload, stamp: { ...candidate.payload.stamp, saved_at: savedAt } };
  return command("settle", { ...binding, ...data.verdict, ...(verdict.status === "pass"
    ? { payload, savedAt, payloadSha256: sha256(stableJson(payload)) } : {}) });
}

export function startReaderSweep(command: ReaderCommand, available: boolean) {
  let running = false;
  const expire = async () => {
    if (running) return;
    running = true;
    try { await command("sweep", { enabled: readerEnabled() && available, dev: [...devAccountKeysFromEnv()] }); }
    catch { console.warn("askrigor_reader_expiry_failed"); }
    finally { running = false; }
  };
  void expire();
  return setInterval(expire, 60_000).unref();
}

// A single address cannot occupy all 100 pairing slots during their ten-minute lifetime.
// Leave room for polling an issued code. Paired helpers have a separate budget.
export function createReaderLimits() {
  const bounded = { maxKeys: 10_000, idleTtlMs: 15 * 60_000 };
  return {
    pair: createTokenBucketLimiter({ ...bounded, capacity: 8, refillTokensPerMinute: 5 }),
    check: createTokenBucketLimiter({ ...bounded, capacity: 12, refillTokensPerMinute: 12 }),
  };
}

// These two routes bypass MCP and its optional call records. Never echo or log a body or exception.
export async function dispatchReader(request: IncomingMessage, response: ServerResponse, path: string,
  command: ReaderCommand | undefined, limits: ReturnType<typeof createReaderLimits>,
  trustedHeader?: TrustedClientIpHeader): Promise<boolean> {
  if (path !== pair && path !== check) return false;
  response.setHeader("cache-control", "no-store");
  if (!command || !readerEnabled()) { response.writeHead(404).end(); return true; }
  const limit = path === pair ? limits.pair : limits.check;
  // Through askrigor.com the caller's address is the one its proxy sends with its secret, as for the pages beside these
  // routes; a header the caller writes is never the address there.
  if (!limit.consume(addressLimitKey(atlasReaderAddressFromEnv(request, resolveClientIp(request, trustedHeader))))) {
    response.writeHead(429, { "retry-after": "60", connection: "close" }).end();
    return true;
  }
  if (request.method !== "POST" || request.url !== path || request.headers.origin !== undefined ||
      request.headers["content-type"] !== "application/json") {
    response.writeHead(400).end();
    return true;
  }
  try {
    const parts: Buffer[] = [];
    let size = 0;
    for await (const part of request) {
      size += part.length;
      if (size > 4096) { response.writeHead(413).end(); return true; }
      parts.push(part);
    }
    const reply = await readerRequest(command, path, request.headers.authorization, JSON.parse(Buffer.concat(parts).toString()));
    response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(reply));
  } catch {
    response.writeHead(400).end();
  }
  return true;
}
