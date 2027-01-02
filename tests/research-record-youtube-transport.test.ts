import { uncoveredLines } from "./helpers/w142-result-inventory.js";
import { createHash, createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import {
  FULL_CALL_LOG_PAYLOAD_BYTES, FULL_CALL_LOG_TRUNCATED, PostgresResearchFullCallLogStore, PostgresResearchRecordStore, InMemoryResearchContributorAccessStore, ResearchContributorAccessService,
  RESEARCH_USE_NOTICE_VERSION, researchInputFingerprint, type ResearchFullCallLogEntry, type ResearchRecordEntry, type ResearchRecordStep, type ResearchRecordStore,
} from "@askrigor/evidence-repository";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { CallToolRequestSchema, type CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import type { Pool, PoolClient } from "pg";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createControlledResearchRoutes } from "../apps/research-mcp/src/actions/controlled-research-route.js";
import { createResearchSessionRuntimeDependencies } from "../apps/research-mcp/src/research-session-runtime.js";
import { createResearchActionRoutes } from "../apps/research-mcp/src/actions/research-routes.js";
import { createActionOnlyResearchRoutes } from "../apps/research-mcp/src/actions/youtube-transcript-route.js";
import { addResearchRecordStep, createResearchRecordDigest, decodeResearchRecordAttachment, verifyResearchRecordDownload, RESEARCH_RECORD_FORMAT, researchRecordAttachment } from "../apps/research-mcp/src/atlas/research-record-download.js";
import { recordDeletion, renderResearchRecord } from "../apps/research-mcp/src/atlas/research-record-pages.js";
import { reconstructResearchStep } from "../apps/research-mcp/src/atlas/research-record-reconstruction.js";
import { extractYoutubeVideoClaims, extractYoutubeVideoClaimsInputSchema } from "../apps/research-mcp/src/gemini-video-tool.js";
import { encodeVideoContinuation } from "../apps/research-mcp/src/gemini-video-continuation.js";
import { encodeScoutContinuation } from "../apps/research-mcp/src/scout-continuation.js";
import { createYoutubeAuditIdentifierMembership, encodeYoutubeAuditContinuation } from "../apps/research-mcp/src/youtube-audit-continuation.js";
import { createYoutubeMcpAuditHandleStore } from "../apps/research-mcp/src/youtube-mcp-audit-handle-store.js";
import { fullCallLogPayload } from "../apps/research-mcp/src/research-full-call-log.js";
import { printResearchLogs, errorLogReaderWindow } from "../scripts/read-research-error-log.mts";
import { withObservedToolResult } from "../apps/research-mcp/src/research-error-log-attempts.js";
import { issueResearchReceipt, researchTargetDigest } from "../apps/research-mcp/src/research-receipts.js";
import { ResearchRecordCapture, researchRecordGrouping } from "../apps/research-mcp/src/research-record-capture.js";
import { createAskRigorHttpServer } from "../apps/research-mcp/src/server.js";
import { registerTools } from "../apps/research-mcp/src/register-tools.js";
import { createRawCommentPageStore } from "../apps/research-mcp/src/youtube-raw-comment-pages.js";
import { isYoutubeResearchTool, storedResearchResult } from "../packages/evidence-repository/src/research-stored-result.js";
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
const title = "Thistledrift lantern test film";
const channel = "Flannel moonrise test studio";
const tokenLine = "A continuation token was sent; it is not kept.";
const video = "ThistleFaKe";
const started = Date.now();
const checkpoint = { interaction_id: "invented-thistle-interaction", poll_attempts: 1 };
const tokenByTool: Record<string, string> = {
  extract_youtube_video_claims: encodeVideoContinuation({ request: { mode: "claims", video_id: video },
    video: { title, channel, duration_seconds: 47 }, checkpoint, charged_seconds: 47,
    expires_at_ms: started + 60_000 }, signing.secret),
  scout_gemini_youtube_candidates: encodeScoutContinuation({ research_target: asked, diagnosis_status: "diagnosis_not_specified",
    rediscovery_leads: [title + " " + channel], checkpoint: { ...checkpoint, phase: "INITIAL", provider_interaction_count: 1,
      executed_search_queries: [] }, accounted_nano_usd: 0, expires_at_ms: started + 60_000 }, signing.secret),
  audit_youtube_video_community: encodeYoutubeAuditContinuation({ version: 1, video_id: video, analysis_limit: 7,
    started_at_ms: started, expires_at_ms: started + 3_600_000, segment_index: 1, cursor: { thread_offset: 2, top_level_emitted: false },
    provider_reported_comments: "88273", top_level_comments_retrieved: 2, replies_retrieved: 0, comment_thread_pages: 1,
    reply_pages: 0, pagination_overlaps_reconciled: 0, continuation_reply_overlaps_reconciled: 0, records_retrieved_cumulative: 2,
    rolling_sha256: hash("invented audit"), sample_identifiers: [title, channel],
    seen_identifier_membership: createYoutubeAuditIdentifierMembership([title, channel]), reply_count_mismatches: [] }, signing.secret),
};
const identity = Buffer.from("a synthetic identity key for a fixture");
const fixtureKey = new ResearchContributorAccessService({
  store: new InMemoryResearchContributorAccessStore(), identitySecret: identity,
}).accountKeyForSubject("invented-thistledrift-account");
const marker = (token: string, key = fixtureKey) => ({ fingerprint: researchInputFingerprint(identity, key)("continuation_token", token) });
const receiptMarker = (key: string) => ({ fingerprint: researchInputFingerprint(identity, key)("youtube_receipt", receipt) });
function expectSafe(value: unknown, token?: string) {
  const bytes = JSON.stringify(value);
  for (const privateText of [planted, title, channel, ...(token ? [token, token.slice(0, 18)] : [])]) {
    expect(bytes).not.toContain(privateText);
  }
}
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
type Route = (typeof routes)[keyof typeof routes] | "/mcp/lean";
const matrix = Object.entries(routes).flatMap(([catalog, route]) => {
  const catalogFile = new URL("./fixtures/frozen-tool-lists/" + catalog + ".json", import.meta.url);
  const tools = JSON.parse(readFileSync(catalogFile, "utf8")) as Array<{ name: string; inputSchema: { properties: Record<string, unknown> } }>;
  return tools.filter(tool => isYoutubeResearchTool(tool.name)).map(({ name, inputSchema }) => {
    const acceptsToken = Object.hasOwn(inputSchema.properties, "continuation_token");
    expect(Object.hasOwn(tokenByTool, name)).toBe(acceptsToken);
    return { route, name };
  });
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
  const received: unknown[] = [];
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
        received.push(request.params.arguments);
        return handler();
      }));
      return mcp;
    },
  });
  await new Promise<void>((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolve); });
  const url = "http://127.0.0.1:" + (server.address() as AddressInfo).port + route;
  const token = tokenByTool[tool];
  const requestInputs = token ? { continuation_token: token } : { query: asked };
  const args = route === "/mcp/gemini" ? { ...requestInputs, run, research_note: note }
    : { ...requestInputs, later_inputs: { research_note: note } };
  const keptArgs = token ? { ...args, continuation_token: marker(token) } : args;
  const controller = new AbortController();
  async function call(meta?: Record<string, unknown>, argumentsForCall: Record<string, unknown> = args) {
    const response = await fetch(url, { method: "POST", signal: controller.signal,
      headers: { authorization: "Bearer fake-test-token", "content-type": "application/json",
        accept: "application/json, text/event-stream", "user-agent": (route === "/mcp" || route === "/mcp/lean") ? "openai-mcp/synthetic" : "synthetic" },
      body: JSON.stringify({ jsonrpc: "2.0", id: "invented-request", method: "tools/call", params: { name: tool, arguments: argumentsForCall, _meta: meta } }),
    });
    expect(response.status).toBe(200);
    const wire = await response.text();
    const data = wire.split("\n").find(line => line.startsWith("data: "))?.slice(6) ?? wire;
    return JSON.parse(data) as { result: CallToolResult; error: { code: number; message: string } };
  }
  const close = () => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  return { key, args, keptArgs, received, rows, full, call, close, controller };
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
  const token = tokenByTool[row.tool];
  expectSafe([page, file, decodeResearchRecordAttachment(file), reconstruction, reconstructResearchStep(step)], token);
  if (token) {
    expect(page).toContain(tokenLine);
    expect(file.split("Complete data (JSON)")[0]).toContain(tokenLine);
    expect(file).toContain(row.arguments && typeof row.arguments === "object" && "continuation_token" in row.arguments && typeof row.arguments.continuation_token === "string"
      ? "fingerprint_key_unavailable" : marker(token).fingerprint);
  }
  expect(reconstruction.notes.map(item => item.text)).toEqual([note]);
  expect(page).toContain("What YouTube returned for this step is not kept.");
  expect(file.split("Complete data (JSON)")[0]).toContain("What YouTube returned for this step is not kept.");
}

async function verifyHistoricalRows(row: ResearchRecordEntry, full: ResearchFullCallLogEntry,
  freshGrouping = expectedGrouping(row.route as Route)) {
  const token = tokenByTool[row.tool];
  const rawArgs = token ? { ...row.arguments as object, continuation_token: token } : row.arguments;
  const original = JSON.stringify({ arguments: rawArgs, result: body });
  const base = { call_id: null, received_at: row.receivedAt, route: row.route, tool: row.tool, outcome: row.outcome,
    account_key: row.accountKey, app: row.app, dev_default: false };
  const page = [
    { ...base, id: "1", payload: original },
    { ...base, id: "3", payload: full.payload },
    { ...base, id: "2", payload: original.slice(0, original.indexOf(planted) + planted.length) + FULL_CALL_LOG_TRUNCATED },
  ];
  if (token) {
    page.push({ ...base, id: "4", payload: original.slice(0, original.indexOf(token) + 18) + FULL_CALL_LOG_TRUNCATED },
      { ...base, id: "5", payload: '{"arguments":{"continuation_token":' + JSON.stringify(token) + ',"option":"partial' + FULL_CALL_LOG_TRUNCATED },
      { ...base, id: "6", payload: fullCallLogPayload({ option: "large".repeat(70_000), continuation_token: token }, body, [],
        { tool: row.tool, grouping: freshGrouping, fingerprint: researchInputFingerprint(identity, row.accountKey) }) });
  }
  const writes: unknown[][] = [];
  const query = async (sql: string, values: unknown[]) => {
    if (sql.includes("FROM research_full_call_log l")) return { rows: page.splice(0) };
    if (sql.includes("SELECT append_research_record(")) { writes.push(values); return { rows: [{ saved: true }] }; }
    return { rows: [] };
  };
  await backfillResearchRecord({ query } as unknown as PoolClient,
    { storageFingerprintSecret: identity, groupHistoricalResearchCall: call => researchRecordGrouping(call, undefined, env) });
  expect(writes).toHaveLength(token ? 6 : 3);
  expectSafe(writes, token);
  expect(writes[2]![8]).toEqual(JSON.stringify(row.arguments));
  if (token) {
    expect(writes[3]!.slice(8, 12)).toEqual(["{}", JSON.stringify(row.result), {}, true]);
    for (const cut of writes.slice(4)) {
      expect(JSON.parse(String(cut[8]))).toEqual({ continuation_token: marker(token) });
      expect(cut[11]).toBe(true);
    }
  }
  expect(writes[0]![8]).toEqual(JSON.stringify(row.arguments));
  expect(writes[0]![10]).toMatchObject(expectedGrouping(row.route as Route));
  expect(writes[1]![10]).toMatchObject(freshGrouping);
  for (const write of writes) expect(JSON.parse(String(write[9]))).toEqual(row.result);
}

it("delivers the graph to the live reader while omitting its pixels from both persistent stores", async () => {
  const image = { type: "image" as const, mimeType: "image/jpeg", data: Buffer.from("fixture page pixels").toString("base64") };
  const pending: CallToolResult = { isError: false, structuredContent: { status: "visual_inspection_required", synthetic_projection_control: { source_video_id: video, research_receipt: receipt } },
    content: [{ type: "text", text: "Figure 7 retrieved but not inspected" }, image] };
  const { rows, full, call, close } = await openTransport("/mcp", "validate_study_method_audit", async () => pending);
  try {
    const { result } = await call();
    await vi.waitFor(() => expect(full).toHaveLength(1));
    expect(result.isError).toBe(false);
    expect(result.structuredContent).toMatchObject({status:"visual_inspection_required"});
    expect(result.structuredContent).not.toHaveProperty("research_receipt");
    expect(result.structuredContent).not.toHaveProperty("audit_receipt");
    expect(result.content).toContainEqual(image);
    expect(rows).toHaveLength(1);
    for (const stored of [rows[0]!.result, full[0]!.payload]) {
      const saved = JSON.stringify(stored);
      expect(saved).not.toContain(image.data);
      expect(saved).not.toContain(video);
      expect(saved).not.toContain(receipt);
      expect(saved).toContain("fingerprint");
      expect(saved).toContain("retrieved but not inspected");
      expect(saved).toContain("image omitted");
    }
    const row = rows[0]!;
    const step: ResearchRecordStep = { id: "1", receivedAt: row.receivedAt, route: row.route, app: row.app,
      tool: row.tool, outcome: row.outcome, arguments: row.arguments, result: row.result, cut: false };
    const parts: string[] = [];
    for await (const part of researchRecordAttachment("all", 1, null, async function* () { yield step; })) parts.push(part);
    const download = parts.join("");
    for (const raw of [image.data, video, receipt]) expect(download).not.toContain(raw);
    expect(download).toContain("image omitted");
  } finally { await close(); }
});

describe.each(matrix)("$route / $name", ({ route, name }) => {
  it("keeps both stores, every download and both historical imports free of the provider result", async () => {
    const { args, keptArgs, received, rows, full, call, close, key } = await openTransport(route, name, async () => body);
    try {
      const { result: sent } = await call();
      await vi.waitFor(() => expect(full).toHaveLength(1));
      expect(sent.content).toContainEqual(body.content[0]);
      expect(sent.structuredContent?.data).toEqual(body.structuredContent?.data);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ accountKey: key, app: route === "/mcp" ? "chatgpt" : route.split("/").at(-1),
        tool: name, receivedAt: expect.any(String), route, arguments: keptArgs, outcome: "answered", grouping: expectedGrouping(route) });
      expect(full[0]).toMatchObject({ account_key: key, received_at: rows[0]!.receivedAt, tool: name, route, outcome: "answered" });
      expect(JSON.stringify([rows, full])).not.toContain(planted);
      const payload = JSON.parse(full[0]!.payload);
      expect(payload.result).toEqual(rows[0]!.result);
      const token = tokenByTool[name];
      const request = token ? { continuation_token: marker(token) } : { query: asked };
      expect(payload.arguments).toEqual(route === "/mcp/gemini" ? { ...request, run } : request);
      expectSafe([rows, full], token);
      if (token) {
        expect(received).toEqual([expect.objectContaining({ continuation_token: token })]);
        await readers({ ...rows[0]!, arguments: args });
        const legacy = { ...rows[0]!, arguments: args, result: body, id: "1", cut: false };
        const mixedCut = { ...legacy, id: "2", arguments: null, cut: true,
          result: '{"arguments":{"continuation_token":' + JSON.stringify(token) + ',"option":"' + FULL_CALL_LOG_TRUNCATED };
        const digest = createResearchRecordDigest("all", 2);
        addResearchRecordStep(digest, legacy);
        addResearchRecordStep(digest, mixedCut);
        const oldFile = JSON.stringify({ research: "all", stepCount: 2, steps: [legacy, mixedCut],
          integrity: { format: RESEARCH_RECORD_FORMAT, sha256: digest.digest("hex") } });
        const decoded = decodeResearchRecordAttachment(oldFile);
        expectSafe(decoded, token);
        verifyResearchRecordDownload(decoded);
        expectSafe(reconstructResearchRecord(oldFile), token);
        expect(() => reconstructResearchRecord(oldFile.replace(token, "altered"))).toThrow();
      }
      const notice = sent.structuredContent?.research_record_guidance;
      expect(notice).toBe(route === "/mcp/gemini" ? "Step kept without YouTube results. AI note kept." :
        "This step was kept in your research record without YouTube results.\nUse later_inputs.research_note for your own conclusions and next steps.");
      expect(sent.content).toContainEqual({ type: "text", text: notice });
      expect(uncoveredLines({ content: [{ type: "text", text: String(notice) }], structuredContent: sent.structuredContent }, [])).toEqual([]);
      expect(JSON.stringify(sent.structuredContent?.ai_guidance ?? [])).not.toContain(String(notice));
      await readers(rows[0]!);
      await verifyHistoricalRows(rows[0]!, full[0]!);
    } finally { await close(); }
  });

  it("keeps the pending and late writes clean when the client drops the HTTP connection during execution", async () => {
    const entered = Promise.withResolvers<void>();
    const resume = Promise.withResolvers<void>();
    const { rows, full, keptArgs, call, close, controller } = await openTransport(route, name, async () => {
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
      expect(rows[0]).toMatchObject({ tool: name, arguments: keptArgs, outcome: "interrupted", result: { omitted: "youtube_result" },
        grouping: { replyState: "disconnected" } });
      await readers(rows[0]!);
      resume.resolve();
      await vi.waitFor(() => expect(rows).toHaveLength(2));
      expect(rows[1]).toMatchObject({ callId: rows[0]!.callId, receivedAt: rows[0]!.receivedAt, tool: name, arguments: keptArgs, outcome: "answered",
        grouping: { ...expectedGrouping(route), replyState: "completed_after_disconnect" } });
      expectSafe([rows, full], tokenByTool[name]);
      await readers(rows[1]!);
    } finally { resume.resolve(); controller.abort(); await close(); }
  });
});

it.each(Object.entries(tokenByTool))("projects %s before the SQL writes and the diagnostic byte cut", async (tool, token) => {
  const args = { continuation_token: token, option: "invented-option", receipts: [receipt] };
  const scrub = token.slice(2, 10);
  const append = vi.fn<ResearchRecordStore["append"]>(async () => true);
  const fingerprint = researchInputFingerprint(identity, "b".repeat(64));
  const record = new ResearchRecordCapture(recordFixture(append), { fingerprint: () => fingerprint });
  const notice = await record.finished({ tool, arguments: args, result: body, accountKey: "b".repeat(64),
    receivedAt: "2026-12-03T00:00:00Z", outcome: "answered", app: "chatgpt", route: "/mcp" }, undefined, [scrub]);
  expect(notice).toContain("This step was kept");
  expect(append.mock.calls[0]![0].arguments).toEqual({ ...args, receipts: [receiptMarker("b".repeat(64))], continuation_token: marker(token, "b".repeat(64)) });
  expect(JSON.parse(fullCallLogPayload(args, body, [scrub], { tool, fingerprint })).arguments).toEqual({ ...args, receipts: [receiptMarker("b".repeat(64))], continuation_token: marker(token, "b".repeat(64)) });
  const query = vi.fn().mockResolvedValue({ rows: [{ saved: true }] });
  const pool = { query } as unknown as Pool;
  await new PostgresResearchRecordStore(pool, "living_evidence", pool, identity).append({ tool, arguments: args, result: body, accountKey: "b".repeat(64),
    callId: "invented-call", receivedAt: "2026-12-03T00:00:00Z", outcome: "answered", app: "chatgpt", route: "/mcp" }, false);
  expect(JSON.parse(query.mock.calls[0]![1][8])).toEqual({ ...args, receipts: [receiptMarker("b".repeat(64))], continuation_token: marker(token, "b".repeat(64)) });

  query.mockResolvedValueOnce({ rows: [{ id: "1", tool, cut: false, disconnected: false,
    arguments_text: JSON.stringify(args), result_text: JSON.stringify({ ...body, next: token }) }] });
  const historical = await new PostgresResearchRecordStore(pool, "living_evidence", pool, identity).stepsById("b".repeat(64), ["1"]);
  expectSafe(historical, token);
  expect(historical[0]?.arguments).toEqual({ ...args, receipts: [receiptMarker("b".repeat(64))], continuation_token: marker(token, "b".repeat(64)) });

  const store = new PostgresResearchFullCallLogStore(pool, "living_evidence", identity);
  const entry = { tool, account_key: "b".repeat(64), received_at: "2026-12-03T00:00:00Z", duration_ms: 0,
    route: "/mcp" as const, app: "chatgpt" as const, outcome: "answered" as const };
  const oversized = { ...args, option: "invented-option".repeat(25_000) };
  const clipped = fullCallLogPayload(oversized, body, [], { tool, fingerprint });
  expectSafe(clipped, token);
  expect(clipped).toContain(marker(token, "b".repeat(64)).fingerprint);
  expect(Buffer.byteLength(clipped)).toBeLessThanOrEqual(FULL_CALL_LOG_PAYLOAD_BYTES);
  const oldFragment = JSON.stringify(args).slice(0, JSON.stringify(args).indexOf(token) + 18);
  const oldCut = JSON.stringify({ arguments: null, result: { omitted: "youtube_result" },
    arguments_fragment: oldFragment }) + FULL_CALL_LOG_TRUNCATED;
  const completeTokenPrefix = JSON.stringify({ arguments: null, result: { omitted: "youtube_result" },
    arguments_fragment: '{"continuation_token":' + JSON.stringify(token) + ',"option":"invented-option' }) + FULL_CALL_LOG_TRUNCATED;
  for (const payload of [JSON.stringify({ arguments: args, result: body }), clipped, oldCut, completeTokenPrefix]) {
    await store.record({ ...entry, payload }, false);
    const saved = query.mock.lastCall![1][10];
    expectSafe(saved, token);
    if (payload !== oldCut) expect(saved).toContain(marker(token, "b".repeat(64)).fingerprint);

    const read = vi.fn().mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({ rows: [
      { ...entry, payload, id: "1", cursor_time: entry.received_at, utc_day: entry.received_at.slice(0, 10) },
    ] }).mockResolvedValueOnce({ rows: [] });
    const print = vi.fn();
    await printResearchLogs({ query: read }, "living_evidence", errorLogReaderWindow(
      ["full", entry.account_key, "2026-12-03T00:00:00Z", "2026-12-04T00:00:00Z"], true), print);
    expectSafe(print.mock.calls, token);
    if (payload !== oldCut) expect(print.mock.calls[0]![0]).toContain(tokenLine);
  }
});

it.each(["get_youtube_comments", "search_youtube_comments"])("%s sends numbered comments but no original names or IDs to either log", async tool => {
  const display = "Invented-Metadata-Only-Name-Aster";
  const channelId = "UC" + "k".repeat(22);
  const words = "@An-Invented-Name-In-Text is part of the report";
  const originalFetch = globalThis.fetch;
  let fail = false;
  vi.stubEnv("YOUTUBE_API_KEY", "invented-author-fixture-key");
  vi.stubGlobal("fetch", vi.fn(async (input: URL | RequestInfo, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.hostname === "127.0.0.1") return originalFetch(input, init);
    if (url.hostname !== "www.googleapis.com" || !url.pathname.endsWith("/commentThreads")) {
      throw new Error("Unexpected fixture request");
    }
    if (fail) return Response.json({ error: { message: display + channelId, errors: [{ reason: "forbidden" }] } }, { status: 403 });
    return Response.json({ kind: "youtube#commentThreadListResponse", pageInfo: { totalResults: 1, resultsPerPage: 1 },
      items: [{ kind: "youtube#commentThread", id: "invented-thread-fixture",
        snippet: { videoId: video, totalReplyCount: 0, topLevelComment: { kind: "youtube#comment", id: "invented-comment-fixture",
          snippet: { videoId: video, textDisplay: words, authorDisplayName: display, authorChannelId: { value: channelId },
            likeCount: 0, publishedAt: "2025-01-01T00:00:00Z", updatedAt: "2025-01-01T00:00:00Z" } } } }] });
  }));
  const errors = vi.spyOn(console, "error").mockImplementation(() => {});
  const warnings = vi.spyOn(console, "warn").mockImplementation(() => {});
  const diagnostics = vi.spyOn(console, "log").mockImplementation(() => {});
  const f = await openTransport("/mcp", tool, async () => { throw new Error("fixture must use real tool"); },
    mcp => registerTools(mcp, { rawCommentPageStore: createRawCommentPageStore() }));
  try {
    const args = { video_id_or_url: video, ...(tool === "search_youtube_comments" ? { query: "invented query" } : {}) };
    const { result } = await f.call(undefined, args);
    expect(result.isError).not.toBe(true);
    expect(result.structuredContent?.data).toMatchObject({ comments: [{ author: 1, text: words }] });
    fail = true;
    const refused = await f.call(undefined, args);
    expect(refused.result.isError).toBe(true);
    await vi.waitFor(() => { expect(f.rows).toHaveLength(2); expect(f.full).toHaveLength(2); });
    const wire = JSON.stringify([result, refused]);
    const saved = JSON.stringify([f.rows, f.full, errors.mock.calls, warnings.mock.calls, diagnostics.mock.calls]);
    for (const value of [display, channelId, "author_display_name", "author_channel_id"]) {
      expect(wire).not.toContain(value);
      expect(saved).not.toContain(value);
    }
    expect(wire).toContain(words);
    expect(saved).not.toContain(words);
    expect(f.rows[0]?.result).toEqual({ omitted: "youtube_result" });
    expect(JSON.parse(f.full[0]!.payload).result).toEqual(f.rows[0]?.result);
  } finally {
    await f.close();
    errors.mockRestore(); warnings.mockRestore(); diagnostics.mockRestore(); vi.unstubAllGlobals();
  }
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

it("preserves ordinary forum fields and projects copied YouTube receipts without changing the reply on the wire", async () => {
  const { key, rows, full, call, close } = await openTransport("/mcp", "read_forum_thread", async () => body);
  try {
    const args = { query: asked, continuation_token: tokenByTool.extract_youtube_video_claims, receipts: [receipt] };
    const { result } = await call(undefined, args);
    await vi.waitFor(() => expect(full).toHaveLength(1));
    const fingerprint = researchInputFingerprint(identity, key);
    const projectedArgs = { ...args, receipts: [receiptMarker(key)] };
    expect(rows[0]?.arguments).toEqual(projectedArgs);
    expect(rows[0]?.result).toEqual(storedResearchResult("read_forum_thread", result, undefined, fingerprint));
    expect(result.content[0]).toEqual(body.content[0]);
    expect(result.structuredContent?.data).toEqual(body.structuredContent?.data);
    expect(result._meta).toEqual(body._meta);
    expect(full[0]?.payload).toBe(JSON.stringify({ arguments: projectedArgs,
      result: storedResearchResult("read_forum_thread", { content: body.content, structuredContent: body.structuredContent }, undefined, fingerprint) }));
  } finally { await close(); }
});

it("projects a whole copied YouTube receipt in an authored field in both stores, preserving adjacent authored prose", async () => {
  const { key, rows, full, call, close } = await openTransport("/mcp", "finalize_research", async () => body);
  try {
    const args = { answer_draft: receipt, research_target: note };
    await call(undefined, args);
    await vi.waitFor(() => expect(full).toHaveLength(1));
    expect(rows).toHaveLength(1);
    const projectedArgs = { ...args, answer_draft: receiptMarker(key) };
    expect(rows[0]?.arguments).toEqual(projectedArgs);
    expect(JSON.parse(full[0]!.payload!).arguments).toEqual(projectedArgs);
    expect(JSON.stringify([rows, full])).not.toContain(receipt);
    expect(JSON.stringify([rows, full])).toContain(note);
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
    const { result } = await call(undefined, { video: 42 });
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

it.each(["/mcp", "/mcp/lean", "/mcp/claude", "/mcp/gemini"] as const)("keeps typed YouTube video and page inputs off both private writers on %s", async route => {
  vi.stubEnv("ASKRIGOR_LEAN_CHATGPT", "dev");
  vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", fixtureKey);
  vi.stubEnv("YOUTUBE_API_KEY", "");
  const f = await openTransport(route, "get_youtube_comments", async () => body);
  const values = { video_id_or_url: "https://www.youtube.com/watch?v=" + video, cursor: "synthetic-private-cursor", include_replies: true };
  try {
    const { result } = await f.call(undefined, values);
    // Lean uses its native registrar, not the injected MCP fixture. With no API key the native handler refuses locally.
    if (route === "/mcp/lean") {
      expect(result).toBeDefined();
      expect(f.received).toEqual([]);
    } else {
      expect(result.structuredContent?.data).toEqual(body.structuredContent?.data);
      expect(f.received).toEqual([values]);
    }
    await vi.waitFor(() => expect(f.full).toHaveLength(1));
    const fingerprint = researchInputFingerprint(identity, f.key);
    const expected = { video_id_or_url: { fingerprint: fingerprint("video_address", values.video_id_or_url) },
      cursor: { fingerprint: fingerprint("page_marker", values.cursor) }, include_replies: true };
    expect(f.rows[0]?.arguments).toEqual(expected);
    expect(JSON.parse(f.full[0]!.payload).arguments).toEqual(expected);
  } finally { await f.close(); }
});

it.each(Object.values(routes))("W146 %s: targeted rows reach the caller but never either private store", async route => {
  const words = ["lantern brighter", "lantern worse", "unchanged lantern"];
  const canaries = ["W146-invented-target-text", "W146-invented-target-ID", "W146-invented-target-author"];
  const targeted = { status: "searched_this_step", words, matched: 1, shown: 1,
    matches: [{ id: canaries[1], author: canaries[2], text: canaries[0] }] };
  const sentBody: CallToolResult = { content: [{ type: "text", text: JSON.stringify(targeted) }],
    structuredContent: { targeted_comments: targeted } };
  const { args, rows, full, call, close } = await openTransport(route, "audit_youtube_video_community", async () => sentBody);
  try {
    const input = route === "/mcp/gemini" ? { ...args, comment_search_words: words }
      : { ...args, later_inputs: { research_note: note, comment_search_words: words } };
    const { result } = await call(undefined, input);
    expect(result.structuredContent?.targeted_comments).toEqual(targeted);
    await vi.waitFor(() => { expect(full).toHaveLength(1); expect(rows).toHaveLength(1); });
    const saved = JSON.stringify([rows, full]);
    for (const value of canaries) expect(saved).not.toContain(value);
    for (const word of words) expect(saved).toContain(word);
    expect(rows[0]!.result).toEqual({ omitted: "youtube_result" });
    expect(JSON.parse(full[0]!.payload).result).toEqual(rows[0]!.result);
  } finally { await close(); }
});

it.each(Object.values(routes))("W151 %s: short and full continuation values receive the same typed fingerprint treatment", async route => {
  const tool = "audit_youtube_video_community";
  const long = tokenByTool[tool]!;
  const short = createYoutubeMcpAuditHandleStore({ now: () => started }).remember(long, started + 3_600_000, { accountKey: fixtureKey })!;
  expect(short).toMatch(/^ayh1_[A-Za-z0-9_-]{32}$/u);
  let sending = short;
  const { args, key, rows, full, call, close } = await openTransport(route, tool, async () => ({
    content: [{ type: "text", text: sending + " " + planted }],
    structuredContent: { continuation_token: sending, comments: [{ text: planted }] }
  }));
  try {
    for (const [index, value] of [short, long].entries()) {
      sending = value;
      const wire = await call(undefined, { ...args, continuation_token: value });
      expect(wire.result.structuredContent?.continuation_token).toBe(value);
      await vi.waitFor(() => { expect(rows).toHaveLength(index + 1); expect(full).toHaveLength(index + 1); });
      expect(rows[index]!.arguments).toMatchObject({ continuation_token: marker(value, key) });
      expect(JSON.parse(full[index]!.payload).arguments).toMatchObject({ continuation_token: marker(value, key) });
      expect(rows[index]!.result).toEqual({ omitted: "youtube_result" });
      expect(JSON.parse(full[index]!.payload).result).toEqual(rows[index]!.result);
    }
    expectSafe([rows, full], short);
    expectSafe([rows, full], long);
  } finally { await close(); }
});
