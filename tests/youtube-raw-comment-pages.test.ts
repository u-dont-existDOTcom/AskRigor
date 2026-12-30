import { readFile } from "node:fs/promises";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getYoutubeComments, type YoutubeCommentData } from "../packages/sources/src/index.js";
import { registerTools } from "../apps/research-mcp/src/register-tools.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { ResearchOperationHandler } from "../apps/research-mcp/src/research-operation.js";
import { issueGeminiRun, GEMINI_RUN_ROUTE } from "../apps/research-mcp/src/gemini-run-receipts.js";
import { createAskRigorServer } from "../apps/research-mcp/src/server.js";
import { createRawCommentPageStore, type RawCommentPageStore } from "../apps/research-mcp/src/youtube-raw-comment-pages.js";
import { NUMBERED_COMMENT_AUTHORS, type NumberedYoutubeCommentData } from "../apps/research-mcp/src/youtube-comment-authors.js";
import { createResearchActionRoutes } from "../apps/research-mcp/src/actions/research-routes.js";
import { verifyResearchReceipt } from "../apps/research-mcp/src/research-receipts.js";
import { MCP_RESULT_MAX_BYTES } from "../apps/research-mcp/src/config.js";
import { clientResultBytes, resultForClient } from "../apps/research-mcp/src/tool-result.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";

const video = "XpZHKGGCK-o";
const key = "fixture-key";
const signing = "fixture-only-comment-receipt-key-0123456789";
const fixture = async (name: string) => JSON.parse(await readFile(new URL("fixtures/youtube/" + name, import.meta.url), "utf8"));
const clients: Array<{ client: Client; server: ReturnType<typeof createAskRigorServer> }> = [];
afterEach(async () => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  for (const { client, server } of clients.splice(0)) { await client.close(); await server.close(); }
});
const bytes = (value: unknown) => Buffer.byteLength(JSON.stringify(value));
const getData = (result: CallToolResult) => result.structuredContent?.data as NumberedYoutubeCommentData;
const pagination = (result: CallToolResult) => result.structuredContent?.pagination as { cursor: string; next_cursor?: string; returned: number };
const receipt = (result: CallToolResult) => result.structuredContent?.research_receipt as string;
function sameThreadOrderedRecords(actual: YoutubeCommentData["comments"], old: YoutubeCommentData["comments"]) {
  const byId = (a: YoutubeCommentData["comments"][number], b: YoutubeCommentData["comments"][number]) => a.comment_id.localeCompare(b.comment_id);
  expect([...actual].sort(byId)).toEqual([...old].sort(byId));
  expect(new Set(actual.map(comment => comment.comment_id)).size).toBe(actual.length);
  let parent: string | undefined;
  for (const comment of actual) {
    if (!comment.is_reply) parent = comment.comment_id;
    else expect(comment.top_level_comment_id).toBe(parent);
  }
}
// Compare every original non-author field, not just counts or selected text.
function sameNumberedRecords(actual: NumberedYoutubeCommentData["comments"], original: YoutubeCommentData["comments"]) {
  sameThreadOrderedRecords(
    actual.map(({ author: _author, author_identity_unknown: _unknown, ...record }) => record),
    original.map(({ author_channel_id: _channel, author_display_name: _name, ...record }) => record)
  );
  expect(actual.every(comment => Number.isSafeInteger(comment.author) && comment.author > 0)).toBe(true);
}
const plantedName = "Invented-Metadata-Name-Zinnia";
const renamed = "Invented-Metadata-Rename-Jasper";
const firstChannel = "UC" + "q".repeat(22);
const secondChannel = "UC" + "v".repeat(22);
const insideText = "@Invented-Text-Name-Willow remains in the comment";
const plantedIdentity = [plantedName, renamed, firstChannel, secondChannel];
function noAuthorMetadata(value: unknown) {
  const serialized = JSON.stringify(value);
  expect(serialized).not.toMatch(/author_display_name|author_channel_id|authorDisplayName|authorChannelId/u);
  for (const marker of plantedIdentity) expect(serialized).not.toContain(marker);
}
type ProviderAuthor = { authorDisplayName: string; authorChannelId?: { value: string } };
function plantedAuthor(i: number): ProviderAuthor {
  return { authorDisplayName: i === 3 ? renamed : plantedName,
    ...(i === 0 || i === 3 ? { authorChannelId: { value: firstChannel } }
      : i === 1 ? { authorChannelId: { value: secondChannel } } : {}) };
}
function expectPlantedNumbers(comments: NumberedYoutubeCommentData["comments"]) {
  expect(comments.map(({ author, author_identity_unknown }) => [author, author_identity_unknown])).toEqual([
    [1, undefined], [2, undefined], [3, true], [1, undefined], [4, true]
  ]);
  for (const comment of comments) expect(comment.text).toContain(insideText);
  noAuthorMetadata(comments);
}
async function clientForTest() {
  vi.stubEnv("YOUTUBE_API_KEY", key);
  vi.stubEnv("ASKRIGOR_YOUTUBE_CONTINUATION_SECRET", signing);
  vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", signing);
  const server = createAskRigorServer();
  const client = new Client({ name: "raw-pages-test", version: "1" });
  const [ct, st] = InMemoryTransport.createLinkedPair();
  await server.connect(st); await client.connect(ct); clients.push({ client, server });
  return async (cursor?: string, chatGpt = false, include_replies = true, video_id_or_url = video) =>
    await client.callTool({ name: "get_youtube_comments",
      arguments: { video_id_or_url, include_replies, ...(cursor === undefined ? {} : { cursor }) },
      ...(chatGpt ? { _meta: { "openai/test": true } } : {}) }) as CallToolResult;
}

function syntheticProvider(count: number, commentText = 'An invented observation. Café, 日本語, and "quoted text". '.repeat(5),
  authorAt: (index: number) => ProviderAuthor = i => ({ authorDisplayName: "Invented " + i })) {
  return vi.fn(async (input: URL | RequestInfo) => {
    const url = new URL(String(input));
    const offset = Number(url.searchParams.get("pageToken")?.replace("provider-", "") ?? "0");
    const end = Math.min(offset + 100, count);
    const items = Array.from({ length: end - offset }, (_, j) => {
      const i = offset + j;
      return { kind: "youtube#commentThread", id: "fixture-thread-" + i,
        snippet: { videoId: video, totalReplyCount: 0, topLevelComment: {
          kind: "youtube#comment", id: "fixture-comment-" + i,
          snippet: { videoId: video, textDisplay: commentText + i, ...authorAt(i),
            likeCount: 0, publishedAt: "2025-01-01T00:00:00Z", updatedAt: "2025-01-01T00:00:00Z" }
        } } };
    });
    return Response.json({ kind: "youtube#commentThreadListResponse", items,
      pageInfo: { totalResults: count, resultsPerPage: items.length },
      ...(end < count ? { nextPageToken: "provider-" + end } : {}) });
  });
}
describe("raw YouTube delivery pages", () => {
  it.each([100, 745, 5000])("reassembles all %i whole records in thread order, counting house-budget bytes and calls", async (count) => {
    const fetcher = syntheticProvider(count);
    vi.stubGlobal("fetch", fetcher);
    const old = await getYoutubeComments({ video }, { apiKey: key });
    expect(old.pagination.returned).toBe(count);
    const call = await clientForTest();
    const oldBytes = bytes(old);
    let result = await call();
    const sourceCalls = fetcher.mock.calls.length;
    const comments: NumberedYoutubeCommentData["comments"] = [];
    const sizes: number[] = [], budgetSizes: number[] = [], chatSizes: number[] = [], actionSizes: number[] = [];
    let snapshot: string | undefined;
    for (;;) {
      expect(result.isError).not.toBe(true);
      const p = pagination(result);
      expect(p.cursor).toMatch(/^ycp1\./);
      const budget = clientResultBytes({ ...result, content: result.content.slice(0, -1) }, true);
      expect(budget).toBeLessThanOrEqual(MCP_RESULT_MAX_BYTES);
      budgetSizes.push(budget);
      sizes.push(bytes(result));
      const shown = getData(result).comments;
      expect(shown).toHaveLength(p.returned);
      comments.push(...shown);
      const verified = verifyResearchReceipt(receipt(result), { secret: signing });
      expect(verified).toMatchObject({ ok: true, kind: "youtube_comments_read", claims: { video, records: String(comments.length), snapshot: expect.any(String) } });
      if (verified.ok) {
        snapshot ??= String(verified.claims.snapshot);
        expect(verified.claims.snapshot).toBe(snapshot);
      }
      const replay = await call(p.cursor);
      expect(replay).toEqual(result);
      const chat = await call(p.cursor, true);
      expect(getData(chat).comments).toEqual(shown);
      expect(receipt(chat)).toBe(receipt(result));
      expect(chat.content.some(block => block.type === "text" && block.text.includes('"comments":['))).toBe(false);
      expect(result.content.some(block => block.type === "text" && block.text.includes('"comments":['))).toBe(true);
      expect(clientResultBytes(chat, true)).toBeLessThanOrEqual(MCP_RESULT_MAX_BYTES);
      chatSizes.push(bytes(chat));
      const { research_receipt: _receipt, ...action } = chat.structuredContent!;
      actionSizes.push(bytes(action));
      expect(fetcher.mock.calls.length).toBe(sourceCalls);
      if (p.next_cursor === undefined) break;
      expect(p.next_cursor).toMatch(/^ycp1\./);
      result = await call(p.next_cursor);
    }
    sameNumberedRecords(comments, (old.data as YoutubeCommentData).comments);
    expect(comments.map(comment => comment.author)).toEqual(Array.from({ length: count }, (_, index) => index + 1));
    expect(comments.every(comment => comment.author_identity_unknown === true)).toBe(true);
    console.log("W198_PAGES", JSON.stringify({ count, oldBytes, pages: sizes.length,
      maxHouseBytes: Math.max(...budgetSizes), maxMcpWithMirror: Math.max(...sizes), maxChatGpt: Math.max(...chatSizes), maxActionBody: Math.max(...actionSizes) }));
  }, 60_000);

  it("keeps independent replies and mismatch rows with their parent, and hands over the provider cursor at a completed page boundary", async () => {
    const first = await fixture("comment-threads-page-1.json");
    first.items[0].snippet.totalReplyCount = 4; // one missing, not invented
    const second = await fixture("comment-threads-page-2.json");
    const r1 = await fixture("comments-top-1-page-1.json");
    const r2 = await fixture("comments-top-1-page-2.json");
    const r3 = await fixture("comments-top-2-page-1.json");
    const provider = vi.fn(async (input: URL | RequestInfo) => {
      const u = new URL(String(input));
      return Response.json(u.pathname.endsWith("commentThreads")
        ? u.searchParams.has("pageToken") ? second : first
        : u.searchParams.get("parentId") === "UgxTop00000000000000002" ? r3
          : u.searchParams.has("pageToken") ? r2 : r1);
    });
    vi.stubGlobal("fetch", provider);
    const old = await getYoutubeComments({ video }, { apiKey: key });
    const whole = await getYoutubeComments({ video }, { apiKey: key }, { snapshotTargetBytes: 1_000_000 });
    sameThreadOrderedRecords((whole.data as YoutubeCommentData).comments, (old.data as YoutubeCommentData).comments);
    provider.mockClear();
    const bounded = await getYoutubeComments({ video }, { apiKey: key }, { snapshotTargetBytes: 1 });
    expect(bounded.pagination).toMatchObject({ next_cursor: "thread-page-2", exhausted: false, returned: 4 });
    expect(provider.mock.calls).toHaveLength(3);
    expect((bounded.data as YoutubeCommentData).manifest.reply_count_mismatches).toHaveLength(1);
    const store = createRawCommentPageStore();
    const binding = { scope: { accountKey: "boundary" }, video, replies: true, secret: signing };
    const page = store.start(binding, undefined, bounded,
      value => ({ content: [], structuredContent: { ...value.envelope } }), () => undefined, bytes)!;
    expect(page.envelope.pagination.next_cursor).toBe("thread-page-2");
    const held = store.read(binding, page.envelope.pagination.cursor!);
    expect(held).toEqual({ page });
    expect(provider.mock.calls).toHaveLength(3);
    const nextRead = await getYoutubeComments({ video, cursor: page.envelope.pagination.next_cursor! }, { apiKey: key });
    const nextCopy = store.start(binding, page.envelope.pagination.next_cursor, nextRead,
      value => ({ content: [], structuredContent: { ...value.envelope } }), () => undefined, bytes)!;
    expect((nextCopy.envelope.data as NumberedYoutubeCommentData).comments[0]?.author).toBe(1);
    expect((nextCopy.envelope.data as NumberedYoutubeCommentData).comments[0]?.comment_id)
      .not.toBe((page.envelope.data as NumberedYoutubeCommentData).comments[0]?.comment_id);
    const call = await clientForTest();
    const result = await call();
    sameNumberedRecords(getData(result).comments, (old.data as YoutubeCommentData).comments);
    const crossThreadAuthor = (old.data as YoutubeCommentData).comments[0]?.author_channel_id;
    const sameChannel = (old.data as YoutubeCommentData).comments.filter(comment => comment.author_channel_id === crossThreadAuthor);
    expect(crossThreadAuthor).toBeDefined();
    expect(sameChannel.some(comment => comment.is_reply)).toBe(true);
    expect(sameChannel.some(comment => !comment.is_reply)).toBe(true);
    const crossThreadNumbers = sameChannel.map(comment => getData(result).comments.find(row => row.comment_id === comment.comment_id)?.author);
    expect(crossThreadNumbers).toEqual(sameChannel.map(() => 1));
    expect(getData(result).manifest.reply_count_mismatches[0]?.parent_comment_id).toBe("UgxTop00000000000000001");
    // Enlarge the fixture records so a reply starts a later page.
    const enlarged = { ...whole, data: { ...(whole.data as YoutubeCommentData), comments: (whole.data as YoutubeCommentData).comments.map(comment => ({ ...comment, text: comment.text + "x".repeat(22_000) })) } };
    const split = store.start(binding, undefined, enlarged, value => ({ content: [], structuredContent: { ...value.envelope } }), () => undefined, bytes)!;
    const following = store.read(binding, split.envelope.pagination.next_cursor!);
    expect(following).toMatchObject({ page: { sentence: expect.stringContaining("Continues the preceding thread") } });
  });

  it("numbers the entire stored copy before measuring and replaying every serialized page", async () => {
    vi.stubGlobal("fetch", syntheticProvider(5, insideText + "x".repeat(22_000), plantedAuthor));
    const source = await getYoutubeComments({ video }, { apiKey: key });
    expect(JSON.stringify(source)).toContain(plantedName);
    expect(JSON.stringify(source)).toContain(firstChannel);
    const store = createRawCommentPageStore();
    const binding = { scope: { accountKey: "numbered-fixture" }, video, replies: true, secret: signing };
    const render = vi.fn((page: { envelope: object }) => {
      noAuthorMetadata(page);
      return { content: [], structuredContent: { ...page.envelope } };
    });
    const measure = vi.fn((candidate: CallToolResult) => {
      noAuthorMetadata(candidate);
      return bytes(candidate);
    });
    let page = store.start(binding, undefined, source, render, () => undefined, measure)!;
    const rows: NumberedYoutubeCommentData["comments"] = [];
    for (;;) {
      // read() parses the exact Buffer retained by the private snapshot map.
      const replay = store.read(binding, page.envelope.pagination.cursor!);
      expect(replay).toEqual({ page });
      noAuthorMetadata(replay);
      rows.push(...(page.envelope.data as NumberedYoutubeCommentData).comments);
      if (!page.envelope.pagination.next_cursor) break;
      const next = store.read(binding, page.envelope.pagination.next_cursor);
      if (!("page" in next)) throw new Error("fixture page missing");
      page = next.page;
    }
    expectPlantedNumbers(rows);
    expect(render.mock.calls.length).toBeGreaterThan(1);
    expect(measure.mock.calls.length).toBeGreaterThan(1);
    sameNumberedRecords(rows, (source.data as YoutubeCommentData).comments);
    // Numbering does not mutate the request-local source used by other callers.
    expect(JSON.stringify(source)).toContain(plantedName);
    expect(JSON.stringify(source)).toContain(firstChannel);
  });

  it("W341: gives the counting boundary on every page, a fresh reading and a targeted search", async () => {
    const sentence = "Count each person once within a retrieval, across its pages; never add people counts across retrievals, and use audit_youtube_video_community when video-wide counts matter.";
    const oneThreadProvider = (text: string) => {
      const row = (i: number) => ({ kind: "youtube#comment", id: "fixture-comment-" + i,
        snippet: { videoId: video, ...(i === 0 ? {} : { parentId: "fixture-comment-0" }),
          textDisplay: text + i, ...plantedAuthor(i), likeCount: 0,
          publishedAt: "2025-01-01T00:00:00Z", updatedAt: "2025-01-01T00:00:00Z" } });
      return vi.fn(async (input: URL | RequestInfo) => new URL(String(input)).pathname.endsWith("/comments")
        ? Response.json({ kind: "youtube#commentListResponse", pageInfo: { totalResults: 4, resultsPerPage: 4 },
            items: [1, 2, 3, 4].map(row) })
        : Response.json({ kind: "youtube#commentThreadListResponse", pageInfo: { totalResults: 1, resultsPerPage: 1 },
            items: [{ kind: "youtube#commentThread", id: "fixture-thread-0",
              snippet: { videoId: video, topLevelComment: row(0), totalReplyCount: 4 } }] }));
    };
    const provider = oneThreadProvider(insideText + "x".repeat(13_000));
    vi.stubGlobal("fetch", provider);
    const call = await clientForTest();
    const instruction = (result: CallToolResult) => {
      expect(result.isError).not.toBe(true);
      expect(result.content.some(block => block.type === "text" && block.text.includes(sentence))).toBe(true);
      expect(result.structuredContent?.limitations).toContain(NUMBERED_COMMENT_AUTHORS);
    };
    const first = await call();
    const sourceCalls = provider.mock.calls.length;
    let result = first;
    const comments: NumberedYoutubeCommentData["comments"] = [];
    let pages = 0;
    for (;;) {
      instruction(result);
      if (pages > 0) expect(JSON.stringify(result)).toContain("Continues the preceding thread");
      comments.push(...getData(result).comments);
      pages++;
      expect(pages).toBeLessThanOrEqual(5);
      const next = pagination(result).next_cursor;
      if (next === undefined) break;
      expect(next).toMatch(/^ycp1\./);
      result = await call(next);
    }
    expect(pages).toBeGreaterThan(1);
    expectPlantedNumbers(comments);
    expect(comments.map(comment => comment.is_reply)).toEqual([false, true, true, true, true]);
    expect(provider.mock.calls).toHaveLength(sourceCalls);

    // The same provider thread fetched again is a different retrieval, not another snapshot page.
    const again = await call();
    instruction(again);
    expect(pagination(again).cursor).not.toBe(pagination(first).cursor);
    expect(getData(again).comments).toEqual(getData(first).comments);
    expect(provider.mock.calls.length).toBeGreaterThan(sourceCalls);

    // A targeted search may return the very same comment and author; the numbers are not cross-retrieval keys.
    const searchProvider = oneThreadProvider(insideText);
    vi.stubGlobal("fetch", searchProvider);
    const search = await clients.at(-1)!.client.callTool({
      name: "search_youtube_comments", arguments: { video_id_or_url: video, query: "invented query" }
    }) as CallToolResult;
    instruction(search);
    expect(searchProvider).toHaveBeenCalled();
    expect(search.structuredContent?.absence_inference_permitted).toBe(false);
    expect(getData(search).comments[0]).toMatchObject({ comment_id: comments[0]!.comment_id, author: comments[0]!.author });
  });

  it("refuses an unexpected named page on replay without exposing its row or receipt", async () => {
    vi.stubEnv("YOUTUBE_API_KEY", key);
    vi.stubEnv("ASKRIGOR_YOUTUBE_CONTINUATION_SECRET", signing);
    const provider = syntheticProvider(5, insideText, plantedAuthor);
    vi.stubGlobal("fetch", provider);
    const source = await getYoutubeComments({ video }, { apiKey: key });
    const calls = provider.mock.calls.length;
    const store: RawCommentPageStore = {
      ...createRawCommentPageStore(),
      // Simulate a legacy or faulty store violating the numbered-row contract.
      read: () => ({ page: { envelope: source, sentence: "", receipt: "unexpected-old-receipt" } }) as unknown as ReturnType<RawCommentPageStore["read"]>
    };
    const registered = new Map<string, ResearchOperationHandler>();
    registerTools({ registerTool(name: string, _config: unknown, execute: ResearchOperationHandler) {
      registered.set(name, execute);
    } } as unknown as McpServer, { rawCommentPageStore: store });
    const result = await registered.get("get_youtube_comments")!({
      video_id_or_url: video, include_replies: true, cursor: "ycp1.fixture-old-page"
    });
    expect(result.isError).toBe(true);
    expect(result.structuredContent).not.toHaveProperty("research_receipt");
    noAuthorMetadata(result);
    expect(provider.mock.calls).toHaveLength(calls);
  });

  it.each(["get_youtube_comments", "search_youtube_comments"])("%s returns numbers without author metadata on MCP and Action", async name => {
    vi.stubEnv("YOUTUBE_API_KEY", key);
    vi.stubEnv("ASKRIGOR_YOUTUBE_CONTINUATION_SECRET", signing);
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", signing);
    vi.stubGlobal("fetch", syntheticProvider(5, insideText, plantedAuthor));
    const server = createAskRigorServer();
    const client = new Client({ name: "numbered-author-fixture", version: "1" });
    const [ct, st] = InMemoryTransport.createLinkedPair();
    await server.connect(st); await client.connect(ct); clients.push({ client, server });
    const input = { video_id_or_url: video, ...(name === "search_youtube_comments" ? { query: "invented query" } : {}) };
    const result = await client.callTool({ name, arguments: input }) as CallToolResult;
    expect(result.isError).not.toBe(true);
    expectPlantedNumbers(getData(result).comments);
    noAuthorMetadata(result);
    expect(JSON.stringify(result)).toContain(NUMBERED_COMMENT_AUTHORS);
    const route = createResearchActionRoutes().find(value => value.operationId === name)!;
    const response = await route.handle({ request: {} as never, clientIp: "192.0.2.19", body: input });
    expect(response.status).toBe(200);
    expectPlantedNumbers((response.body as { data: NumberedYoutubeCommentData }).data.comments);
    noAuthorMetadata(response.body);
    // The actual Action schema declares the new row; the frozen MCP lists remain unchanged.
    const publicSchema = route.responseSchemas[200] as { properties: { data: { anyOf: [{
      properties: { comments: { items: { properties: Record<string, unknown>; required: string[] } } }
    }] } } };
    const row = publicSchema.properties.data.anyOf[0].properties.comments.items;
    expect(row.properties.author).toMatchObject({ type: "integer", exclusiveMinimum: 0 });
    expect(row.required).toContain("author");
    expect(row.properties).toHaveProperty("author_identity_unknown");
    expect(JSON.stringify(publicSchema)).not.toMatch(/author_channel_id|author_display_name/u);
  });

  it.each(["get_youtube_comments", "search_youtube_comments"])("%s refuses invalid video and does not leak provider identities on a partial retrieval", async name => {
    vi.stubEnv("YOUTUBE_API_KEY", key);
    const success = syntheticProvider(101, insideText, plantedAuthor);
    const provider = vi.fn(async (input: URL | RequestInfo) => {
      if (new URL(String(input)).searchParams.has("pageToken")) {
        return Response.json({ error: { message: plantedName + firstChannel, errors: [{ reason: "forbidden", message: renamed }] } }, { status: 403 });
      }
      return success(input);
    });
    vi.stubGlobal("fetch", provider);
    const server = createAskRigorServer();
    const client = new Client({ name: "numbered-author-errors", version: "1" });
    const [ct, st] = InMemoryTransport.createLinkedPair();
    await server.connect(st); await client.connect(ct); clients.push({ client, server });
    const input = { ...(name === "search_youtube_comments" ? { query: "invented query" } : {}) };
    const invalid = await client.callTool({ name, arguments: { ...input, video_id_or_url: "not-a-valid-youtube-id" } }) as CallToolResult;
    expect(invalid.isError).toBe(true);
    noAuthorMetadata(invalid);
    expect(provider).not.toHaveBeenCalled();
    const partial = await client.callTool({ name, arguments: { ...input, video_id_or_url: video } }) as CallToolResult;
    expect(partial.structuredContent).toMatchObject({ access_status: "partial", data: { manifest: { extraction_coverage: "partial" } } });
    expect(getData(partial).comments.length).toBeGreaterThan(0);
    noAuthorMetadata(partial);
  });

  it("delivers one oversized record whole; cursor is scoped to video and reply choice", async () => {
    const oversized = '\\"日本語'.repeat(5000);
    const provider = syntheticProvider(2, oversized);
    vi.stubGlobal("fetch", provider);
    const call = await clientForTest();
    const first = await call();
    expect(getData(first).comments).toHaveLength(1);
    expect(JSON.stringify(first)).toContain("single whole record is larger");
    expect(getData(first).comments[0]?.text).toHaveLength(oversized.length + 1);
    const p = pagination(first);
    const calls = provider.mock.calls.length;
    expect((await call(p.cursor, false, false)).isError).toBe(true);
    expect((await call(p.cursor, false, true, "dQw4w9WgXcQ")).isError).toBe(true);
    expect((await call(p.cursor.slice(0, -1) + (p.cursor.endsWith("A") ? "B" : "A"))).isError).toBe(true);
    expect(getData(await call(p.next_cursor)).comments).toHaveLength(1);
    expect(provider.mock.calls).toHaveLength(calls);
  });


  it("uses the real Action body without a duplicate text copy and no provider call on replay", async () => {
    vi.stubEnv("YOUTUBE_API_KEY", key);
    vi.stubEnv("ASKRIGOR_YOUTUBE_CONTINUATION_SECRET", signing);
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", signing);
    const provider = syntheticProvider(745);
    vi.stubGlobal("fetch", provider);
    const route = createResearchActionRoutes().find(value => value.operationId === "get_youtube_comments")!;
    const call = async (cursor?: string, clientIp = "192.0.2.10") => {
      const result = await route.handle({ request: {} as never, clientIp, body: { video_id_or_url: video,
        ...(cursor === undefined ? {} : { cursor }) } });
      expect(result.status).toBe(200);
      return result.body as { data: NumberedYoutubeCommentData; pagination: { cursor: string; next_cursor?: string; returned: number } };
    };
    let result = await call();
    const calls = provider.mock.calls.length, sizes: number[] = [];
    let returned = 0;
    for (;;) {
      sizes.push(bytes(result));
      expect(bytes(result)).toBeLessThanOrEqual(MCP_RESULT_MAX_BYTES);
      expect(result).not.toHaveProperty("content");
      expect(result).not.toHaveProperty("research_receipt");
      noAuthorMetadata(result);
      expect(result.data.comments[0]?.author).toBe(returned + 1);
      expect(await call(result.pagination.cursor)).toEqual(result);
      returned += result.pagination.returned;
      if (result.pagination.next_cursor === undefined) break;
      result = await call(result.pagination.next_cursor);
    }
    expect(returned).toBe(745);
    expect(provider.mock.calls).toHaveLength(calls);
    console.log("W198_ACTION", JSON.stringify({ count: returned, pages: sizes.length, maxBytes: Math.max(...sizes), providerCalls: calls }));
  }, 60_000);


  it("sizes the actual Gemini run-receipted result and returns only shown comments", async () => {
    vi.stubEnv("YOUTUBE_API_KEY", key);
    vi.stubEnv("ASKRIGOR_YOUTUBE_CONTINUATION_SECRET", signing);
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", signing);
    const provider = syntheticProvider(745);
    vi.stubGlobal("fetch", provider);
    const registered = new Map<string, ResearchOperationHandler>();
    registerTools({ registerTool(name: string, _config: unknown, execute: ResearchOperationHandler) {
      registered.set(name, execute);
    } } as unknown as McpServer, {
      mcpSurface: GEMINI_RUN_ROUTE, geminiFinalCheckEnabled: true, rawCommentPageStore: createRawCommentPageStore()
    });
    const account = "fixture-only-account";
    const run = issueGeminiRun({ secret: signing, account, route: GEMINI_RUN_ROUTE }, Date.now());
    const call = (cursor?: string) => registered.get("get_youtube_comments")!({
      video_id_or_url: video, include_replies: true, run, ...(cursor === undefined ? {} : { cursor })
    }, { authInfo: { token: "fictional", clientId: "fixture", scopes: ["research:use"],
      expiresAt: Date.now() / 1000 + 3600, extra: { subject: account } } });
    let result = await call();
    const calls = provider.mock.calls.length;
    let returned = 0; const sizes: number[] = [], receiptSizes: number[] = [];
    for (;;) {
      expect(result.isError).not.toBe(true);
      expect(result.structuredContent?.gemini_receipt).toBeTypeOf("string");
      receiptSizes.push(bytes(result.structuredContent?.gemini_receipt));
      sizes.push(bytes(result));
      expect(bytes(result)).toBeLessThanOrEqual(MCP_RESULT_MAX_BYTES);
      expect(getData(result).comments).toHaveLength(pagination(result).returned);
      noAuthorMetadata(result);
      expect(getData(result).comments[0]?.author).toBe(returned + 1);
      returned += pagination(result).returned;
      const replay = await call(pagination(result).cursor);
      expect(getData(replay)).toEqual(getData(result));
      expect(pagination(replay)).toEqual(pagination(result));
      if (pagination(result).next_cursor === undefined) break;
      result = await call(pagination(result).next_cursor);
    }
    expect(returned).toBe(745); expect(provider.mock.calls).toHaveLength(calls);
    console.log("W198_GEMINI", JSON.stringify({ count: returned, pages: sizes.length,
      maxResultBytes: Math.max(...sizes), maxReceiptBytes: Math.max(...receiptSizes), providerCalls: calls }));
  }, 60_000);

  it("reports expiry or restart and the exact original provider cursor without a source read", async () => {
    let now = 100;
    const provider = syntheticProvider(101);
    vi.stubGlobal("fetch", provider);
    const old = await getYoutubeComments({ video, cursor: "provider-100" }, { apiKey: key });
    const store = createRawCommentPageStore({ now: () => now, ttlMs: 1000 });
    const binding = { scope: { accountKey: "fixture-account" }, video, replies: true, secret: signing };
    const first = store.start(binding, "provider-100", old,
      page => ({ content: [], structuredContent: { ...page.envelope } }),
      () => "fixture-receipt", candidate => bytes(resultForClient("get_youtube_comments", candidate, false)))!;
    const cursor = first.envelope.pagination.cursor!;
    const calls = provider.mock.calls.length;
    expect(store.read(binding, cursor)).toEqual({ page: first });
    expect(store.read({ ...binding, scope: { accountKey: "another" } }, cursor)).toHaveProperty("unavailable");
    expect(createRawCommentPageStore().read(binding, cursor)).toMatchObject({ unavailable: expect.stringContaining("provider-100") });
    // An unusually long provider cursor uses the ASCII fallback and is printed on the earlier page.
    const long = "a+/Z".repeat(1024);
    const longResult = { ...old, pagination: { ...old.pagination, cursor: long } };
    const longPage = store.start(binding, long, longResult,
      value => ({ content: [], structuredContent: { ...value.envelope } }), () => undefined, bytes)!;
    const longCursor = longPage.envelope.pagination.cursor!;
    expect(longCursor.length).toBeLessThanOrEqual(4096);
    expect(longCursor).toMatch(/^[\x20-\x7e]+$/u);
    expect(longPage.sentence).toContain(long);
    expect(createRawCommentPageStore().read(binding, longCursor)).toMatchObject({ unavailable: expect.stringContaining("printed on your earlier page") });
    now += 1000;
    expect(store.read(binding, cursor)).toMatchObject({ unavailable: expect.stringContaining("provider-100") });
    expect(provider.mock.calls).toHaveLength(calls);
  });
});
