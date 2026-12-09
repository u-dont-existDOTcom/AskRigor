import { researchRecordMessage, researchRecordReplyText, type ResearchRecordReply, withoutResearchRecordInputs } from "./research-record-note.js";
import type {
  ResearchContributorAccessService, ResearchErrorLogKind, ResearchErrorLogStore, ResearchFullCallLogEntry,
  ResearchFullCallLogStore, SignInChallenge, SignInLogFacts,
} from "@askrigor/evidence-repository";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import {
  ErrorCode, isJSONRPCErrorResponse, isJSONRPCRequest, isJSONRPCResponse,
  type JSONRPCMessage, type MessageExtraInfo, type RequestId,
} from "@modelcontextprotocol/sdk/types.js";
import { buildResearchErrorLogEntry } from "./research-error-log-entry.js";
import { keepFailedSearchesByDefault } from "./failed-search-preference.js";
import { observeSearchAttempts, type SearchDiagnostics } from "./research-error-log-attempts.js";
import { RESEARCH_OPERATIONS, type McpSurface } from "./register-tools.js";
import { authorizedSubject } from "./research-contributor-access-tool.js";
import { isChatGptCall } from "./tool-result.js";
import { GEMINI_COMPATIBLE_MCP_PATH } from "./config.js";
import type { ResearchRecordCapture } from "./research-record-capture.js";
import { recordFullResearchCall } from "./research-full-call-log.js";
import type { SignInState } from "./oauth-resource-server.js";
import { z } from "zod";

export interface CallLogIdentity {
  signIn?: SignInState;
  verified?: SignInLogFacts["verified"];
  accountKey?: string;
  scrub?: readonly string[];
  chatgpt?: boolean;
}

const recordObject = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
const emptyInputSchema = z.object({});

function reconnectChallenge(result: Record<string, unknown>): SignInChallenge | undefined {
  const challenges = recordObject(result._meta)["mcp/www_authenticate"];
  if (!Array.isArray(challenges)) return undefined;
  for (const challenge of challenges) {
    if (typeof challenge !== "string" || !challenge.startsWith("Bearer ")) continue;
    const code = /(?:^Bearer |,\s*)error="(invalid_token|insufficient_scope)"(?:,|$)/u.exec(challenge)?.[1];
    if (code === "invalid_token" || code === "insufficient_scope") return code;
  }
  return undefined;
}

function signInFacts(identity: CallLogIdentity, refused: boolean, challenge?: SignInChallenge,
  toolRefusal?: SearchDiagnostics["signInRefusal"]): SignInLogFacts | undefined {
  if (!refused && identity.verified === undefined) return undefined;
  const signIn = identity.signIn;
  const expiredMinutes = signIn?.state === "accepted" ? toolRefusal?.expiredMinutes : undefined;
  let reason: SignInLogFacts["reason"];
  if (signIn?.state === "refused") reason = signIn.refusal;
  else if (signIn?.state !== "accepted") reason = "absent";
  else if (expiredMinutes !== undefined) reason = "expired";
  else if (challenge === "insufficient_scope" || toolRefusal?.scopeMissing) reason = "scope_missing";
  else reason = "invalid_claims";
  const verified = identity.verified === undefined || expiredMinutes === undefined ? identity.verified
    : { ...identity.verified, expired: true, expiredMinutes };
  return {
    ...(refused ? { reason } : {}),
    ...(challenge === undefined ? {} : { challenge }),
    ...(verified === undefined ? {} : { verified }),
  };
}

const inputSchemas = new Map(RESEARCH_OPERATIONS.map((operation) => [operation.name, operation.runtimeInputSchema]));

export class ResearchErrorLogTransport extends StreamableHTTPServerTransport {
  private readonly calls = new Map<RequestId, NonNullable<ReturnType<typeof this.observe>>>();

  constructor(
    private readonly store: ResearchErrorLogStore | undefined,
    private readonly route: McpSurface,
    private readonly access?: ResearchContributorAccessService,
    private readonly httpTiming?: { receivedAt: Date; started: number },
    private readonly fullLog?: ResearchFullCallLogStore,
    private readonly identity: CallLogIdentity = {},
    private readonly researchRecord?: ResearchRecordCapture,
  ) {
    super({ sessionIdGenerator: undefined });
  }

  override start(): Promise<void> {
    // The SDK assigns onmessage before start. Observe the final reply without replacing its validation or handler.
    const dispatch = this.onmessage;
    this.onmessage = (message, extra) => {
      if (isJSONRPCRequest(message) && message.method === "tools/call") {
        const requestId = message.id;
        const diagnostics: SearchDiagnostics = { attemptedSources: new Set() };
        let complete: ReturnType<typeof this.observe> = undefined;
        try {
          complete = this.observe(message.params, extra, diagnostics);
        } catch { /* Diagnostics must leave the call unchanged. */ }
        // Gemini has strict, app-specific validators. Observe the original request, then hand the SDK only tool inputs.
        if (this.route === "/mcp/gemini" && message.params) {
          const args = withoutResearchRecordInputs(message.params.arguments);
          if (args !== message.params.arguments) message = { ...message, params: { ...message.params, arguments: args } };
        }
        if (complete !== undefined) {
          this.calls.set(requestId, complete);
          observeSearchAttempts(diagnostics, () => dispatch?.(message, extra));
          return;
        }
      }
      dispatch?.(message, extra);
    };
    return super.start();
  }

  override async send(message: JSONRPCMessage, options?: { relatedRequestId?: RequestId }): Promise<void> {
    if (isJSONRPCResponse(message) || isJSONRPCErrorResponse(message)) {
      if (message.id !== undefined) {
        const complete = this.calls.get(message.id);
        this.calls.delete(message.id);
        if (isJSONRPCResponse(message)) {
          const warning = await complete?.(message.result);
          if (warning !== undefined) {
            message = { ...message, result: researchRecordMessage(message.result, warning) };
          }
        } else {
          const warning = await complete?.(undefined, message.error.code === ErrorCode.InvalidParams ? "validation_error" : "internal_error",
            message.error);
          if (warning !== undefined) message = { ...message, error: { ...message.error, message: message.error.message + " " + researchRecordReplyText(warning) } };
        }
      }
    }
    return super.send(message, options);
  }

  override close(): Promise<void> {
    this.calls.clear();
    return super.close();
  }

  /** Also records a known tool refused before the SDK by the route's sign-in gate. */
  async refuse(body: unknown, kind: "auth_refused" | "internal_error" = "auth_refused"): Promise<string | undefined> {
    let warning: string | undefined;
    for (const message of Array.isArray(body) ? body : [body]) {
      if (!isJSONRPCRequest(message) || message.method !== "tools/call") continue;
      try {
        if (kind === "auth_refused") {
          const failed = await this.observe(message.params)?.(undefined, kind,
            { error: "invalid_token", error_description: "Authentication required" }, "invalid_token");
          if (failed !== undefined) warning ??= researchRecordReplyText(failed);
        } else {
          const failed = await this.observe(message.params)?.(undefined, kind, { code: -32603, message: "Internal server error" });
          if (failed !== undefined) warning ??= researchRecordReplyText(failed);
        }
      } catch { /* Keep the original HTTP response. */ }
    }
    return warning;
  }

  private observe(params: Record<string, unknown> | undefined, extra?: MessageExtraInfo,
    diagnostics?: SearchDiagnostics) {
    if (params === undefined) return undefined;
    const name = typeof params.name === "string" ? params.name : "";
    const schema = inputSchemas.get(name);
    const tool = schema === undefined ? "unknown_tool" : name;
    const { receivedAt, started } = this.httpTiming ?? { receivedAt: new Date(), started: performance.now() };
    const app = this.identity.chatgpt || isChatGptCall({ _meta: params._meta, requestInfo: extra?.requestInfo }) ? "chatgpt"
      : this.route === "/mcp/claude" ? "claude" : this.route === "/mcp/gemini" ? "gemini" : "unknown";
    const auth = extra?.authInfo === undefined ? undefined : authorizedSubject(extra, undefined);
    const service = this.access;
    const accountKey = auth !== undefined && "subject" in auth ? service?.accountKeyForSubject(auth.subject) : undefined;
    const fullAccountKey = this.identity.accountKey ?? accountKey;
    const fullLog = this.fullLog;
    const errorLog = this.store;
    return async (result?: unknown, rpcKind?: ResearchErrorLogKind, rpcError?: unknown, httpChallenge?: SignInChallenge) => {
      let saved: Promise<ResearchRecordReply | undefined> | undefined;
      try {
        const response = recordObject(result);
        const structured = recordObject(response.structuredContent);
        const resultCode = recordObject(structured.error).code ?? structured.code ?? recordObject(response._meta)["askrigor/errorCode"];
        const challenge = httpChallenge ?? reconnectChallenge(response);
        const summary = Array.isArray(response.content) ? recordObject(response.content[0]).text : undefined;
        const observedRefusal = diagnostics?.signInRefusal;
        const toolRefusal = observedRefusal !== undefined && summary === observedRefusal.summary ? observedRefusal : undefined;
        const signInRefused = challenge !== undefined || rpcKind === "auth_refused" || (
          response.isError === true && (resultCode === "authorization_required" || resultCode === "insufficient_scope" ||
            toolRefusal !== undefined));
        const facts = signInFacts(this.identity, signInRefused, challenge, toolRefusal);
        const durationMs = performance.now() - started;
        if (fullAccountKey !== undefined && (this.researchRecord !== undefined || (fullLog !== undefined && service !== undefined))) {
          const err = challenge ?? resultCode ?? recordObject(rpcError).code;
          const errorCode = typeof err === "number" || typeof err === "string" ? String(err).toLowerCase() : "";
          const outcome = signInRefused || rpcKind === "validation_error" || response.isError === true
            ? "refused" : rpcKind !== undefined ? "failed" : "answered";
          const fullEntry: Omit<ResearchFullCallLogEntry, "payload"> = {
            account_key: fullAccountKey, received_at: receivedAt.toISOString(),
            duration_ms: Math.min(86_400_000, Math.max(0, Math.round(durationMs))),
            route: this.route, app, tool, outcome,
            ...(/^(?:[a-z_][a-z0-9_]{0,63}|-[0-9]{1,10})$/u.test(errorCode) ? { error_code: errorCode } : {}),
            ...(facts === undefined ? {} : { sign_in: facts }),
          };
          const payloadResult = rpcError ?? (result === undefined ? null : {
            ...(response.content === undefined ? {} : { content: response.content }),
            ...(response.structuredContent === undefined ? {} : { structuredContent: response.structuredContent }),
            ...(response.isError === undefined ? {} : { isError: response.isError }),
          });
          if (fullLog !== undefined && service !== undefined) {
            void recordFullResearchCall(service, fullLog, fullEntry, withoutResearchRecordInputs(params.arguments), payloadResult,
              this.identity.scrub ?? []).catch(() => undefined);
          }
          saved = this.researchRecord?.finished({ accountKey: fullAccountKey, receivedAt: fullEntry.received_at,
            app, route: this.route, tool, outcome, arguments: params.arguments, result: rpcError ?? result ?? null },
          params._meta, this.identity.scrub ?? []);
        }
        // Preserve the anonymous log's Gemini draft exclusion, including its tool and argument shape.
        // A credential refusal can still be diagnosed from an auth-gate row.
        const geminiDraft = tool === "finalize_research" && this.route === GEMINI_COMPATIBLE_MCP_PATH;
        if (errorLog === undefined || !signInRefused && (schema === undefined || geminiDraft)) return saved;
        const entry = buildResearchErrorLogEntry({ receivedAt, durationMs, tool: geminiDraft ? "auth_gate" : tool,
          input: geminiDraft ? undefined : params.arguments, schema: geminiDraft ? emptyInputSchema : schema ?? emptyInputSchema,
          app, result: geminiDraft ? undefined : result, rpcKind: signInRefused ? "auth_refused" : rpcKind,
          keepWords: accountKey !== undefined && !geminiDraft, ...diagnostics });
        if (entry === undefined) return saved;
        entry.route = this.route;
        if (signInRefused && facts !== undefined) entry.sign_in = facts;
        // Only the projected entry and, for the existing preference read, a transient key leave this boundary.
        void writeEntry(errorLog, entry, accountKey).catch(() => undefined);
      } catch { /* The independent diagnostic projection does not cancel a record write. */ }
      return saved;
    };
  }
}

async function writeEntry(
  store: ResearchErrorLogStore,
  entry: NonNullable<ReturnType<typeof buildResearchErrorLogEntry>>,
  accountKey?: string,
): Promise<void> {
  if (entry.outcome === "error" && entry.search_words !== undefined) {
    if (accountKey !== undefined && store.recordWithFailedSearchPreference !== undefined) {
      return store.recordWithFailedSearchPreference(entry, accountKey, keepFailedSearchesByDefault(accountKey));
    }
    delete entry.search_words;
  }
  await store.record(entry);
}
