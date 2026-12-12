import { createHash, createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import {
  FULL_CALL_LOG_TRUNCATED, InMemoryResearchContributorAccessStore, ResearchContributorAccessService,
  RESEARCH_USE_NOTICE_VERSION, type ResearchFullCallLogEntry, type ResearchRecordEntry, type ResearchRecordStep, type ResearchRecordStore,
} from "@askrigor/evidence-repository";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { CallToolRequestSchema, type CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import type { PoolClient } from "pg";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createControlledResearchRoutes } from "../apps/research-mcp/src/actions/controlled-research-route.js";
import { createResearchSessionRuntimeDependencies } from "../apps/research-mcp/src/research-session-runtime.js";
import { createResearchActionRoutes } from "../apps/research-mcp/src/actions/research-routes.js";
import { createActionOnlyResearchRoutes } from "../apps/research-mcp/src/actions/youtube-transcript-route.js";
import { researchRecordAttachment } from "../apps/research-mcp/src/atlas/research-record-download.js";
import { recordDeletion, renderResearchRecord } from "../apps/research-mcp/src/atlas/research-record-pages.js";
import { reconstructResearchStep } from "../apps/research-mcp/src/atlas/research-record-reconstruction.js";
import { extractYoutubeVideoClaims, extractYoutubeVideoClaimsInputSchema } from "../apps/research-mcp/src/gemini-video-tool.js";
import { withObservedToolResult } from "../apps/research-mcp/src/research-error-log-attempts.js";
import { issueResearchReceipt, researchTargetDigest } from "../apps/research-mcp/src/research-receipts.js";
import { ResearchRecordCapture, researchRecordGrouping } from "../apps/research-mcp/src/research-record-capture.js";
import { createAskRigorHttpServer } from "../apps/research-mcp/src/server.js";
import { isYoutubeResearchTool } from "../packages/evidence-repository/src/research-stored-result.js";
import { backfillResearchRecord } from "../packages/evidence-repository/src/research-record-backfill.js";
import { reconstructResearchRecord } from "../scripts/reconstruct-research-record.mts";

const note = "I will compare the evidence for the invented thistledrift question.";
const asked = "Invented thistledrift research target";
const planted = "SYNTHETIC-PROVIDER-PAYLOAD-flannel-moonrise";
const signing = { secret: "synthetic privacy fixture signing key for thistledrift", now: () => new Date() };
const env = { ASKRIGOR_FINALIZATION_SIGNING_SECRET: signing.secret };
const target = researchTargetDigest(asked);
const receipt = issueResearchReceipt("youtube_search", { target }, signing);
const geminiReceipt = "ar-ge1.invented-flannel-fingerprint";
const run = "ar-gr1.invented-flannel-run";
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const body: CallToolResult = {
  content: [{ type: "text", text: planted + "-text" }],
  structuredContent: { data: { title: planted + "-structured" }, research_receipt: receipt, run, gemini_receipt: geminiReceipt },
  _meta: { extension: planted + "-extension" },
};

async function accessFixture() {
  const service = new ResearchContributorAccessService({
    store: new InMemoryResearchContributorAccessStore(), identitySecret: Buffer.from("a synthetic identity key for a fixture"),
  });
  const subject = "invented-thistledrift-account";
  await service.acceptFreeContributor(subject, { noticeVersion: RESEARCH_USE_NOTICE_VERSION,
    eligibleDeidentifiedResearchContributionRequired: true, prohibitedPrivateAndRawContentExcluded: true,
    proposalReviewAndNoAuthorityAcknowledged: true, paidPrivateAlternativeAcknowledged: true });
  const key = service.accountKeyForSubject(subject);
  expect(await service.setKeepFullCallLog(key, true)).toBe(true);
  return { key, service };
}

const routes = { mcp: "/mcp", claude: "/mcp/claude", gemini: "/mcp/gemini" } as const;
type Route = (typeof routes)[keyof typeof routes];
const matrix = Object.entries(routes).flatMap(([catalog, route]) => {
  const catalogFile = new URL("./fixtures/frozen-tool-lists/" + catalog + ".json", import.meta.url);
  const tools = JSON.parse(readFileSync(catalogFile, "utf8")) as Array<{ name: string }>;
  return tools.filter(tool => isYoutubeResearchTool(tool.name)).map(({ name }) => ({ route, name }));
});

afterEach(() => vi.unstubAllEnvs());

function recordFixture(append: ResearchRecordStore["append"]): ResearchRecordStore {
  return { append, preference: async () => true, noteFailure: vi.fn(), setPreference: vi.fn(),
    list: vi.fn(), steps: vi.fn(), ungroupedTimelineIds: vi.fn(), exportIds: vi.fn(), stepsById: vi.fn(),
    deleteConfirmed: vi.fn(), deleteGroup: vi.fn(), deleteAll: vi.fn() };
}

async function openTransport(route: Route, tool: string, handler: () => Promise<CallToolResult>, register?: (mcp: McpServer) => void) {
  vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", signing.secret);
  const { key, service } = await accessFixture();
  const rows: ResearchRecordEntry[] = [];
  const full: ResearchFullCallLogEntry[] = [];
  const resource = new URL("https://thistledrift.invalid" + route);
  const oauth = { resourceUrl: resource, authorizationServerUrls: [resource], reviewerSubjects: new Set<string>(),
    verifier: { verifyAccessToken: async (token: string) => ({ token, clientId: "thistledrift-client", resource,
      scopes: ["research:use"], expiresAt: Math.floor(Date.now() / 1_000) + 300, extra: { subject: "invented-thistledrift-account" } }) } };
  const server = createAskRigorHttpServer({
    publicServerEnabled: true, oauthResourceServer: oauth, claudeOAuthResourceServer: oauth, geminiSignIn: null,
    researchRecordFailureDirectory: "",
    researchContributorAccessService: service, researchRecord: recordFixture(async row => { rows.push(structuredClone(row)); return true; }),
    researchFullCallLog: { record: async row => { full.push(structuredClone(row)); return true; }, sweep: async () => 0 },
    createMcpServer: () => {
      const mcp = new McpServer({ name: "private-storage-fixture", version: "fixture" }, { capabilities: { tools: {} } });
      if (register) register(mcp);
      else mcp.server.setRequestHandler(CallToolRequestSchema, withObservedToolResult(async request => {
        expect(request.params.name).toBe(tool);
        return handler();
      }));
      return mcp;
    },
  });
  await new Promise<void>((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolve); });
  const url = "http://127.0.0.1:" + (server.address() as AddressInfo).port + route;
  const args = route === "/mcp/gemini" ? { query: asked, run, research_note: note }
    : { query: asked, later_inputs: { research_note: note } };
  const controller = new AbortController();
  async function call(meta?: Record<string, unknown>, argumentsForCall: Record<string, unknown> = args) {
    const response = await fetch(url, { method: "POST", signal: controller.signal,
      headers: { authorization: "Bearer fake-test-token", "content-type": "application/json",
        accept: "application/json, text/event-stream", "user-agent": route === "/mcp" ? "openai-mcp/synthetic" : "synthetic" },
      body: JSON.stringify({ jsonrpc: "2.0", id: "invented-request", method: "tools/call", params: { name: tool, arguments: argumentsForCall, _meta: meta } }),
    });
    expect(response.status).toBe(200);
    const wire = await response.text();
    const data = wire.split("\n").find(line => line.startsWith("data: "))?.slice(6) ?? wire;
    return JSON.parse(data) as { result: CallToolResult; error: { code: number; message: string } };
  }
  const close = () => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  return { key, args, rows, full, call, close, controller };
}

function expectedGrouping(route: Route) {
  return route === "/mcp/gemini" ? { registration: hash(run), receipts: [hash(geminiReceipt)] }
    : { receipts: [hash(receipt)], targetDigest: target };
}

async function readers(row: ResearchRecordEntry) {
  const step: ResearchRecordStep = { id: "1", receivedAt: row.receivedAt, route: row.route, app: row.app,
    tool: row.tool, outcome: row.outcome, arguments: row.arguments, result: row.result, cut: false,
    ...(row.grouping?.replyState ? { replyDelivery: "disconnected" as const } : {}) };
  const page = renderResearchRecord("ungrouped", [step], 0, false, recordDeletion([], "ungrouped"), "synthetic",
    { signInHref: "/synthetic", viewer: null });
  const parts: string[] = [];
  for await (const part of researchRecordAttachment("all", 1, null, async function* () { yield step; })) parts.push(part);
  const file = parts.join("");
  const reconstruction = reconstructResearchRecord(file);
  expect(JSON.stringify([page, file, reconstruction, reconstructResearchStep(step)])).not.toContain(planted);
  expect(reconstruction.notes.map(item => item.text)).toEqual([note]);
  expect(page).toContain("What YouTube returned for this step is not kept.");
  expect(file.split("Complete data (JSON)")[0]).toContain("What YouTube returned for this step is not kept.");
}

async function verifyHistoricalRows(row: ResearchRecordEntry, full: ResearchFullCallLogEntry,
  freshGrouping = expectedGrouping(row.route as Route)) {
  const original = JSON.stringify({ arguments: row.arguments, result: body });
  const base = { call_id: null, received_at: row.receivedAt, route: row.route, tool: row.tool, outcome: row.outcome,
    account_key: row.accountKey, app: row.app, dev_default: false };
  const page = [
    { ...base, id: "1", payload: original },
    { ...base, id: "3", payload: full.payload },
    { ...base, id: "2", payload: original.slice(0, original.indexOf(planted) + planted.length) + FULL_CALL_LOG_TRUNCATED },
  ];
  const writes: unknown[][] = [];
  const query = async (sql: string, values: unknown[]) => {
    if (sql.includes("FROM research_full_call_log l")) return { rows: page.splice(0) };
    if (sql.includes("SELECT append_research_record(")) { writes.push(values); return { rows: [{ saved: true }] }; }
    return { rows: [] };
  };
  await backfillResearchRecord({ query } as unknown as PoolClient,
    { groupHistoricalResearchCall: call => researchRecordGrouping(call, undefined, env) });
  expect(writes).toHaveLength(3);
  expect(JSON.stringify(writes)).not.toContain(planted);
  expect(writes[0]![8]).toEqual(JSON.stringify(row.arguments));
  expect(writes[0]![10]).toMatchObject(expectedGrouping(row.route as Route));
  expect(writes[1]![10]).toMatchObject(freshGrouping);
  for (const write of writes) expect(JSON.parse(String(write[9]))).toEqual(row.result);
}

describe.each(matrix)("$route / $name", ({ route, name }) => {
  it("keeps both stores, every download and both historical imports free of the provider result", async () => {
    const { args, rows, full, call, close, key } = await openTransport(route, name, async () => body);
    try {
      const { result: sent } = await call();
      await vi.waitFor(() => expect(full).toHaveLength(1));
      expect(sent.content).toContainEqual(body.content[0]);
      expect(sent.structuredContent?.data).toEqual(body.structuredContent?.data);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ accountKey: key, app: route === "/mcp" ? "chatgpt" : route.split("/").at(-1),
        tool: name, receivedAt: expect.any(String), route, arguments: args, outcome: "answered", grouping: expectedGrouping(route) });
      expect(full[0]).toMatchObject({ account_key: key, received_at: rows[0]!.receivedAt, tool: name, route, outcome: "answered" });
      expect(JSON.stringify([rows, full])).not.toContain(planted);
      const payload = JSON.parse(full[0]!.payload);
      expect(payload.result).toEqual(rows[0]!.result);
      expect(payload.arguments).toEqual(route === "/mcp/gemini" ? { query: asked, run } : { query: asked });
      const notice = sent.structuredContent?.research_record_guidance;
      expect(notice).toBe(route === "/mcp/gemini" ? "Step kept without YouTube results. AI note kept." :
        "This step was kept in your research record without YouTube results.\nUse later_inputs.research_note for your own conclusions and next steps.");
      expect(sent.content).toContainEqual({ type: "text", text: notice });
      await readers(rows[0]!);
      await verifyHistoricalRows(rows[0]!, full[0]!);
    } finally { await close(); }
  });

  it("keeps the pending and late writes clean when the client drops the HTTP connection during execution", async () => {
    const entered = Promise.withResolvers<void>();
    const resume = Promise.withResolvers<void>();
    const { rows, full, args, call, close, controller } = await openTransport(route, name, async () => {
      entered.resolve();
      await resume.promise;
      return body;
    });
    const request = call();
    try {
      await Promise.race([entered.promise, request.then(() => { throw new Error("Reply preceded handler"); })]);
      const disconnected = expect(request).rejects.toMatchObject({ name: "AbortError" });
      controller.abort();
      await disconnected;
      await vi.waitFor(() => expect(rows).toHaveLength(1));
      expect(rows[0]).toMatchObject({ tool: name, arguments: args, outcome: "interrupted", result: { omitted: "youtube_result" },
        grouping: { replyState: "disconnected" } });
      await readers(rows[0]!);
      resume.resolve();
      await vi.waitFor(() => expect(rows).toHaveLength(2));
      expect(rows[1]).toMatchObject({ callId: rows[0]!.callId, receivedAt: rows[0]!.receivedAt, tool: name, arguments: args, outcome: "answered",
        grouping: { ...expectedGrouping(route), replyState: "completed_after_disconnect" } });
      expect(JSON.stringify([rows, full])).not.toContain(planted);
      await readers(rows[1]!);
    } finally { resume.resolve(); controller.abort(); await close(); }
  });
});

it("keeps the code and outcome of a tool error while dropping all provider error detail", async () => {
  const code = "thistledrift_request_error";
  const errorBody = { ...body, isError: true, structuredContent: { ...body.structuredContent, error: { code, detail: planted } } };
  const { rows, full, call, close } = await openTransport("/mcp", "get_youtube_comments", async () => errorBody);
  try {
    await call();
    await vi.waitFor(() => expect(full).toHaveLength(1));
    expect(JSON.stringify([rows, full])).not.toContain(planted);
    expect(rows[0]).toMatchObject({ outcome: "refused", result: { error_code: code } });
    expect(full[0]).toMatchObject({ outcome: "refused", error_code: code });
  } finally { await close(); }
});

// The Action dispatcher has no account binding. Even when the account stores are configured, an Action reply
// must go straight to the HTTP caller. Replace only the route handler to avoid real YouTube or model requests.
it("returns synchronous, action-only, and controlled Action results without writing them into either account store", async () => {
  const { service } = await accessFixture();
  const deps = createResearchSessionRuntimeDependencies({ env: {} });
  const controlled = createControlledResearchRoutes({ deterministicAdvanceDependencies: deps.deterministic,
    semanticAdvanceDependencies: deps.semantic, continuationSigningSecret: signing.secret,
    finalizationSigningSecret: signing.secret, finalizationKeyId: "synthetic" });
  const research = [...createResearchActionRoutes(), ...createActionOnlyResearchRoutes()]
    .filter(route => isYoutubeResearchTool(route.operationId));
  expect(research.map(route => route.operationId)).toEqual(expect.arrayContaining([
    "get_youtube_transcript", "validate_gemini_youtube_candidate_handoff", "scout_gemini_youtube_candidates",
  ]));
  const routes = [...research, ...controlled].map(route => ({ ...route, handle: async () => ({ status: 200, body }) }));
  const append = vi.fn(async () => true);
  const full = vi.fn(async () => true);
  const record = recordFixture(append);
  const server = createAskRigorHttpServer({
    publicServerEnabled: true, researchActionsEnabled: true, actionsEnabled: false, researchActionContinuationSecret: signing.secret,
    actionApiKey: "invented-action-key", actionRoutes: routes, researchContributorAccessService: service,
    researchRecord: record, researchRecordFailureDirectory: "", researchFullCallLog: { record: full, sweep: async () => 0 },
    rateLimiter: { consume: () => true, size: 0 },
  });
  await new Promise<void>((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolve); });
  try {
    for (const route of routes) {
      const response = await fetch("http://127.0.0.1:" + (server.address() as AddressInfo).port + route.path, {
        method: "POST", headers: { "content-type": "application/json", authorization: "Bearer invented-action-key" },
        body: JSON.stringify({ query: asked }),
      });
      expect(response.status, route.path).toEqual(200);
      expect(await response.json(), route.path).toEqual(body);
    }
    expect(append).not.toHaveBeenCalled();
    expect(full).not.toHaveBeenCalled();
  } finally { await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
});

it("keeps the JSON-RPC code of a failed tool without the provider message", async () => {
  const { rows, full, call, close } = await openTransport("/mcp/claude", "get_youtube_video", async () => {
    throw new Error(planted);
  });
  try {
    const { error } = await call();
    await vi.waitFor(() => expect(full).toHaveLength(1));
    expect(error.message).toContain(planted);
    expect(rows[0]).toMatchObject({ outcome: "failed", result: { error_code: String(error.code) } });
    expect(full[0]).toMatchObject({ outcome: "failed", error_code: String(error.code) });
    expect(JSON.stringify([rows, full])).not.toContain(planted);
  } finally { await close(); }
});

it("preserves a forum tool's complete reply and the established full-log bytes", async () => {
  const { rows, full, call, close } = await openTransport("/mcp", "read_forum_thread", async () => body);
  try {
    const { result } = await call();
    await vi.waitFor(() => expect(full).toHaveLength(1));
    expect(rows[0]?.result).toEqual(result);
    expect(result.content[0]).toEqual(body.content[0]);
    expect(result.structuredContent?.data).toEqual(body.structuredContent?.data);
    expect(result._meta).toEqual(body._meta);
    expect(full[0]?.payload).toBe(JSON.stringify({ arguments: { query: asked },
      result: { content: body.content, structuredContent: body.structuredContent } }));
  } finally { await close(); }
});

it("keeps the text-only video claims refusal code and leaves the refusal on the wire", async () => {
  const code = "gemini_video_continuation_unavailable";
  const input = { video: "invalid synthetic thistledrift video reference" };
  const dependencies = { secret: undefined, geminiKeyUnbilled: false };
  const { rows, full, call, close } = await openTransport("/mcp", "extract_youtube_video_claims", async () =>
    (await extractYoutubeVideoClaims(input, dependencies)).result);
  try {
    const { result } = await call();
    await vi.waitFor(() => expect(full).toHaveLength(1));
    expect(result.structuredContent).toBeUndefined();
    expect(result).toMatchObject({ isError: true, content: expect.arrayContaining([
      { type: "text", text: "extract youtube video claims could not complete: " + code + "." },
    ]) });
    expect(rows[0]).toMatchObject({ outcome: "refused", result: { omitted: "youtube_result", error_code: code } });
    expect(full[0]).toMatchObject({ outcome: "refused", error_code: code });
  } finally { await close(); }
});

it("keeps the validation code when the real SDK rejects YouTube tool arguments before the handler", async () => {
  const handler = vi.fn(async () => body);
  const tool = "extract_youtube_video_claims";
  const { rows, full, call, close } = await openTransport("/mcp", tool, handler,
    mcp => mcp.registerTool(tool, { inputSchema: extractYoutubeVideoClaimsInputSchema }, handler));
  try {
    const { result } = await call();
    await vi.waitFor(() => expect(full).toHaveLength(1));
    expect(handler).not.toHaveBeenCalled();
    expect(result).toMatchObject({ isError: true, content: expect.arrayContaining([
      { type: "text", text: expect.stringContaining("MCP error -32602: Input validation error:") },
    ]) });
    expect(rows[0]).toMatchObject({ outcome: "refused", result: { omitted: "youtube_result", error_code: "-32602" } });
    expect(full[0]).toMatchObject({ outcome: "refused", error_code: "-32602" });
  } finally { await close(); }
});

it.each([
  { label: "no note", args: {}, previousBytes: 100 },
  { label: "ordinary note", args: { research_note: note }, previousBytes: 62 },
  { label: "nontext note", args: { research_note: { invented: true } }, previousBytes: 108 },
  { label: "long note", args: { research_note: note.repeat(180) }, previousBytes: 124 },
])("fits Gemini's existing record notice size for a $label", async ({ args, previousBytes }) => {
  const record = new ResearchRecordCapture(recordFixture(async () => true));
  const notice = await record.finished({ accountKey: "invented-thistledrift-account-key", app: "gemini",
    receivedAt: new Date().toISOString(), route: "/mcp/gemini", tool: "get_youtube_video", outcome: "answered",
    arguments: args, result: body }, undefined, []);
  expect(notice).toEqual(expect.stringContaining("Step kept without YouTube results."));
  expect(Buffer.byteLength(String(notice))).toBeLessThanOrEqual(previousBytes);
});

it("imports a newly omitted call into the same account-bound ChatGPT conversation and portable research", async () => {
  const hintSecret = "invented-flannel-conversation-signing-secret";
  vi.stubEnv("ASKRIGOR_RESEARCH_IDENTITY_SECRET_BASE64URL", hintSecret);
  const { key, rows, full, call, close } = await openTransport("/mcp", "get_youtube_comments", async () => body);
  const chat = "invented-flannel-conversation-raw-session";
  const registration = hash("invented-flannel-portable-registration");
  const signature = createHmac("sha256", signing.secret).update(JSON.stringify(["research-record/id/v1", key, registration])).digest("base64url");
  const researchId = "ar-r1." + registration + "." + signature;
  const conversationDigest = createHmac("sha256", hintSecret).update(JSON.stringify(["research-record/chatgpt/v1", key, chat])).digest("hex");
  try {
    await call({ "openai/session": chat }, { query: asked, later_inputs: { research_id: researchId, research_note: note } });
    await vi.waitFor(() => expect(full).toHaveLength(1));
    const grouping = { ...expectedGrouping("/mcp"), registration, conversationDigest };
    expect(rows[0]?.grouping).toMatchObject(grouping);
    expect(JSON.stringify([rows, full])).not.toContain(chat);
    expect(full[0]!.payload).not.toContain(researchId);
    expect(full[0]!.payload).not.toContain(note);
    await verifyHistoricalRows(rows[0]!, full[0]!, grouping);
  } finally { await close(); }
});
