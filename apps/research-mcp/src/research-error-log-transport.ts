import { withoutDeliveryGuidance } from "./tool-result.js";
import { liveFollowUpRuleNames, withoutFollowUpNotesForLogs } from "./conversation-learning.js";
import { FULL_TEXT_REPLY_MS, withFullTextRequest } from "@askrigor/sources";
import { withinDeadline } from "./deadline.js";
import { randomUUID } from "node:crypto";
import type { ServerResponse } from "node:http";
import { researchRecordMessage, researchRecordReplyText, type ResearchRecordReply, withoutResearchRecordInputs } from "./research-record-note.js";
import type {
  ResearchContributorAccessService, ResearchErrorLogKind, ResearchErrorLogStore, ResearchFullCallLogEntry,
  ResearchFullCallLogStore, ResearchLogRoute, SignInChallenge, SignInLogFacts,
} from "@askrigor/evidence-repository";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import {
  ErrorCode, isJSONRPCErrorResponse, isJSONRPCRequest, isJSONRPCResponse,
  type JSONRPCMessage, type MessageExtraInfo, type RequestId,
} from "@modelcontextprotocol/sdk/types.js";
import { buildResearchErrorLogEntry, sdkValidationFailure } from "./research-error-log-entry.js";
import { keepFailedSearchesByDefault } from "./failed-search-preference.js";
import { observeSearchAttempts, type SearchDiagnostics } from "./research-error-log-attempts.js";
import { RESEARCH_OPERATIONS } from "./register-tools.js";
import { authorizedSubject } from "./research-contributor-access-tool.js";
import { isChatGptCall } from "./tool-result.js";
import { GEMINI_COMPATIBLE_MCP_PATH } from "./config.js";
import { researchRecordGrouping, type ResearchRecordCapture } from "./research-record-capture.js";
import { followUpForLogs } from "./follow-up-log-input.js";
import { recordFullResearchCall } from "./research-full-call-log.js";
import { isYoutubeResearchTool } from "@askrigor/evidence-repository";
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

type ToolReply = {
  result?: unknown; rpcKind?: ResearchErrorLogKind; rpcError?: unknown; httpChallenge?: SignInChallenge;
};
type CallWrite = { callId: string; replyState?: "disconnected" | "completed_after_disconnect" };
type ProjectReply = (reply: ToolReply, write: CallWrite) => Promise<ResearchRecordReply | undefined>;

/** One request ID is local to one HTTP transport. A separate UUID identifies its one durable step. */
class ObservedCall {
  readonly diagnostics: SearchDiagnostics = { attemptedSources: new Set() };
  private readonly callId = randomUUID();
  private partial?: Promise<ResearchRecordReply | undefined>;
  private upgrade?: Promise<ResearchRecordReply | undefined>;
  private reply?: ToolReply;
  private sdkClosed = false;
  private savingReply = false;
  handedToTransport = false;
  readonly cancellation = new AbortController();
  fullTextStarted?: number;

  constructor(private readonly project: ProjectReply, trackHandler: boolean) {
    if (trackHandler) this.diagnostics.handlerFinished = (result) => {
      this.reply ??= { result };
      // After close the SDK suppresses send(), even for a handler that returns a complete result.
      if (this.sdkClosed && this.partial) void this.saveCompleted();
    };
  }

  private saveCompleted() {
    const reply = this.reply!;
    this.upgrade ??= this.partial!.then(() => this.project(reply, {
      callId: this.callId, replyState: "completed_after_disconnect",
    }));
    return this.upgrade;
  }

  complete(reply: ToolReply) {
    this.reply = reply;
    this.savingReply = true;
    return this.partial ? this.saveCompleted() : this.project(reply, { callId: this.callId });
  }

  disconnected(sdkClosed: boolean) {
    this.cancellation.abort();
    this.sdkClosed ||= sdkClosed;
    this.partial ??= this.project({ rpcKind: "internal_error" }, { callId: this.callId, replyState: "disconnected" });
    if (this.sdkClosed && this.reply && !this.savingReply) void this.saveCompleted();
  }
}

export class ResearchErrorLogTransport extends StreamableHTTPServerTransport {
  private readonly calls = new Map<RequestId, ObservedCall>();
  private response?: ServerResponse;

  constructor(
    private readonly store: ResearchErrorLogStore | undefined,
    private readonly route: ResearchLogRoute,
    private readonly access?: ResearchContributorAccessService,
    private readonly httpTiming?: { receivedAt: Date; started: number },
    private readonly fullLog?: ResearchFullCallLogStore,
    private readonly identity: CallLogIdentity = {},
    private readonly researchRecord?: ResearchRecordCapture,
  ) {
    super({ sessionIdGenerator: undefined });
  }

  private call(id: RequestId, params?: Record<string, unknown>, extra?: MessageExtraInfo) {
    const prior = this.calls.get(id);
    if (prior) return prior;
    if (!params) return;
    const timing = this.httpTiming ?? { receivedAt: new Date(), started: performance.now() };
    const call: ObservedCall = new ObservedCall((reply, write) => {
      return this.observe(params, extra, call.diagnostics, timing, reply, write);
    }, this.researchRecord !== undefined);
    this.calls.set(id, call);
    return call;
  }

  /** Attach after identity verification, before server setup or SDK dispatch can yield. */
  watchResponse(body: unknown, response: ServerResponse): void {
    const cancelFullText = () => {
      if (response.writableFinished) return;
      for (const message of Array.isArray(body) ? body : [body]) {
        if (isJSONRPCRequest(message) && message.method === "tools/call" && message.params?.name === "acquire_open_full_text") {
          this.call(message.id, message.params)?.cancellation.abort();
        }
      }
    };
    response.once("close", cancelFullText);
    if (response.destroyed) cancelFullText();
    if (!this.researchRecord || !this.identity.accountKey) return;
    this.response = response;
    const disconnected = () => {
      if (response.writableFinished) return;
      for (const message of Array.isArray(body) ? body : [body]) {
        if (isJSONRPCRequest(message) && message.method === "tools/call") {
          const call = this.call(message.id, message.params);
          call?.cancellation.abort();
          if (this.researchRecord && this.identity.accountKey) call?.disconnected(false);
        }
      }
    };
    response.once("finish", () => {
      for (const call of this.calls.values()) if (!call.handedToTransport) {
        call.cancellation.abort();
        if (this.researchRecord && this.identity.accountKey) call.disconnected(true);
      }
      this.calls.clear();
    });
    response.once("close", disconnected);
    if (response.destroyed) disconnected();
  }

  override start(): Promise<void> {
    const dispatch = this.onmessage;
    this.onmessage = (message, extra) => {
      if (isJSONRPCRequest(message) && message.method === "tools/call") {
        const call = this.call(message.id, message.params, extra);
        // Gemini has strict, app-specific validators. Observe the original request, then hand the SDK only tool inputs.
        if (this.route === "/mcp/gemini" && message.params) {
          const args = withoutResearchRecordInputs(message.params.arguments);
          if (args !== message.params.arguments) message = { ...message, params: { ...message.params, arguments: args } };
        }
        if (call !== undefined) {
          if (message.params?.name === "acquire_open_full_text") {
            call.fullTextStarted = this.httpTiming?.started ?? performance.now();
            withFullTextRequest(call.fullTextStarted, call.cancellation.signal, () =>
              observeSearchAttempts(call.diagnostics, () => dispatch?.(message, extra)));
          } else observeSearchAttempts(call.diagnostics, () => dispatch?.(message, extra));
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
        const requestId = message.id;
        const call = this.calls.get(requestId);
        if (isJSONRPCResponse(message)) {
          const recording = call?.complete({ result: message.result });
          const warning = recording !== undefined && call?.fullTextStarted !== undefined
            ? await withinDeadline(recording, Math.max(0, FULL_TEXT_REPLY_MS - 250 - (performance.now() - call.fullTextStarted)), undefined)
            : await recording;
          if (warning !== undefined) message = { ...message, result: researchRecordMessage(message.result, warning) };
        } else {
          const warning = await call?.complete({ rpcKind: message.error.code === ErrorCode.InvalidParams ? "validation_error" : "internal_error",
            rpcError: message.error });
          if (warning !== undefined) message = { ...message, error: { ...message.error, message: message.error.message + " " + researchRecordReplyText(warning) } };
        }
        // An awaited record write and the SDK send both precede Node's response finish.
        // Keep the event reachable if the socket disappears in either window.
        try {
          if (call) call.handedToTransport = true;
          await super.send(message, options);
        } catch (error) {
          if (this.response) call?.disconnected(false);
          throw error;
        } finally {
          if (!this.response) this.calls.delete(requestId);
        }
        return;
      }
    }
    return super.send(message, options);
  }

  override close(): Promise<void> {
    for (const call of this.calls.values()) {
      if (!call.handedToTransport || (this.response?.destroyed && !this.response.writableFinished)) {
        call.disconnected(true);
      }
    }
    return super.close();
  }

  /** Also records a known tool refused before the SDK by the route's sign-in gate. */
  async refuse(body: unknown, kind: "auth_refused" | "internal_error" = "auth_refused"): Promise<string | undefined> {
    let warning: string | undefined;
    for (const message of Array.isArray(body) ? body : [body]) {
      if (!isJSONRPCRequest(message) || message.method !== "tools/call") continue;
      try {
        const call = this.call(message.id, message.params);
        if (!call) continue;
        if (kind === "auth_refused") {
          const failed = await call.complete({ rpcKind: kind,
            rpcError: { error: "invalid_token", error_description: "Authentication required" }, httpChallenge: "invalid_token" });
          if (failed !== undefined) warning ??= researchRecordReplyText(failed);
        } else {
          const failed = await call.complete({ rpcKind: kind,
            rpcError: { code: -32603, message: "Internal server error" } });
          if (failed !== undefined) warning ??= researchRecordReplyText(failed);
        }
        call.handedToTransport = true;
      } catch { /* Keep the original HTTP response. */ }
    }
    return warning;
  }

  private async observe(params: Record<string, unknown>, extra: MessageExtraInfo | undefined, diagnostics: SearchDiagnostics,
    { receivedAt, started }: { receivedAt: Date; started: number }, { result, rpcKind, rpcError, httpChallenge }: ToolReply,
    write: CallWrite): Promise<ResearchRecordReply | undefined> {
    const name = typeof params.name === "string" ? params.name : "";
    const schema = inputSchemas.get(name);
    const tool = schema === undefined ? "unknown_tool" : name;
    const app = this.identity.chatgpt || isChatGptCall({ _meta: params._meta, requestInfo: extra?.requestInfo }) ? "chatgpt"
      : this.route === "/mcp/claude" ? "claude" : this.route === "/mcp/gemini" ? "gemini" : "unknown";
    const auth = extra?.authInfo === undefined ? undefined : authorizedSubject(extra, undefined);
    const service = this.access;
    let accountKey: string | undefined;
    try {
      if (auth !== undefined && "subject" in auth) accountKey = service?.accountKeyForSubject(auth.subject);
    } catch { /* A malformed subject cannot identify an account. Keep the anonymous diagnostic. */ }
    const fullAccountKey = this.identity.accountKey ?? accountKey;
    const fullLog = this.fullLog;
    const errorLog = this.store;
    let saved: Promise<ResearchRecordReply | undefined> | undefined;
    try {
      const projection = followUpForLogs(params.arguments);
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
        const refused = signInRefused || rpcKind !== undefined || response.isError === true;
        const ruleNames = refused && projection.mayEcho
          ? await withinDeadline(liveFollowUpRuleNames().catch(() => undefined), 250, undefined) : undefined;
        const projectReply = (reply: unknown) => projection.replyForLog(reply, refused, ruleNames);
        const savedResult = projectReply(withoutFollowUpNotesForLogs(withoutDeliveryGuidance(result)));
        const savedRpcError = projectReply(rpcError);
        let err = challenge ?? resultCode ?? recordObject(rpcError).code;
        if (err === undefined && isYoutubeResearchTool(tool)) {
          const failure = diagnostics.textOnlyFailure;
          err = structured.error_code ?? (failure && response.isError === true && summary === failure.text ? failure.code : undefined) ??
            (response.isError === true && sdkValidationFailure(tool, structured, summary) ? ErrorCode.InvalidParams : undefined);
        }
        const cleanError = projectReply(err);
        const errorCode = typeof cleanError === "number" || typeof cleanError === "string" ? String(cleanError).toLowerCase() : "";
        const outcome = signInRefused || rpcKind === "validation_error" || response.isError === true
          ? "refused" : rpcKind !== undefined ? "failed" : "answered";
        const fullEntry: Omit<ResearchFullCallLogEntry, "payload"> = {
          account_key: fullAccountKey, call_id: write.callId, received_at: receivedAt.toISOString(),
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
        if (write.replyState === undefined && fullLog !== undefined && service !== undefined) {
          const args = withoutResearchRecordInputs(projection.args);
          void recordFullResearchCall(service, fullLog, fullEntry, args, projectReply(withoutFollowUpNotesForLogs(withoutDeliveryGuidance(payloadResult))), this.identity.scrub ?? [],
            () => researchRecordGrouping({ tool, accountKey: fullAccountKey, app, receivedAt: fullEntry.received_at,
              arguments: projection.args, result: savedResult }, params._meta)).catch(() => undefined);
        }
        saved = this.researchRecord?.finished({ accountKey: fullAccountKey, receivedAt: fullEntry.received_at,
          app, route: this.route, tool, outcome, arguments: projection.args, result: savedRpcError ?? savedResult ?? null },
        params._meta, this.identity.scrub ?? [], { ...write, errorCode: fullEntry.error_code });
      }
      if (write.replyState !== undefined) return saved;
      // Preserve the anonymous log's Gemini draft exclusion, including its tool and argument shape.
      // A credential refusal can still be diagnosed from an auth-gate row.
      const geminiDraft = tool === "finalize_research" && this.route === GEMINI_COMPATIBLE_MCP_PATH;
      if (errorLog === undefined || !signInRefused && (schema === undefined || geminiDraft)) return saved;
      const entry = buildResearchErrorLogEntry({ receivedAt, durationMs, tool: geminiDraft ? "auth_gate" : tool,
        input: geminiDraft ? undefined : projection.args, schema: geminiDraft ? emptyInputSchema : schema ?? emptyInputSchema,
        // The diagnostic builder stores only fixed classes and identifiers verified against the projected ordinary input.
        app, result: geminiDraft ? undefined : result, rpcKind: signInRefused ? "auth_refused" : rpcKind,
        keepWords: accountKey !== undefined && !geminiDraft, ...diagnostics });
      if (entry === undefined) return saved;
      entry.route = this.route;
      if (signInRefused && facts !== undefined) entry.sign_in = facts;
      // Only the projected entry and, for the existing preference read, a transient key leave this boundary.
      void writeEntry(errorLog, entry, accountKey).catch(() => undefined);
    } catch { /* The independent diagnostic projection does not cancel a record write. */ }
    return saved;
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
