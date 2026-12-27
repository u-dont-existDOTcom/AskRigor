import { readFile } from "node:fs/promises";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getYoutubeComments, type YoutubeCommentData } from "../packages/sources/src/index.js";
import { createAskRigorServer } from "../apps/research-mcp/src/server.js";
import { createRawCommentPageStore, RAW_COMMENT_PAGE_BYTES } from "../apps/research-mcp/src/youtube-raw-comment-pages.js";
import { resultForClient } from "../apps/research-mcp/src/tool-result.js";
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
const getData = (result: CallToolResult) => result.structuredContent?.data as YoutubeCommentData;
const pagination = (result: CallToolResult) => result.structuredContent?.pagination as { cursor: string; next_cursor?: string; returned: number };
const receipt = (result: CallToolResult) => result.structuredContent?.research_receipt as string;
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

function syntheticProvider(count: number, commentText = 'An invented observation. Café, 日本語, and "quoted text". '.repeat(5)) {
  return vi.fn(async (input: URL | RequestInfo) => {
    const url = new URL(String(input));
    const offset = Number(url.searchParams.get("pageToken")?.replace("provider-", "") ?? "0");
    const end = Math.min(offset + 100, count);
    const items = Array.from({ length: end - offset }, (_, j) => {
      const i = offset + j;
      return { kind: "youtube#commentThread", id: "fixture-thread-" + i,
        snippet: { videoId: video, totalReplyCount: 0, topLevelComment: {
          kind: "youtube#comment", id: "fixture-comment-" + i,
          snippet: { videoId: video, textDisplay: commentText + i, authorDisplayName: "Invented " + i,
            likeCount: 0, publishedAt: "2025-01-01T00:00:00Z", updatedAt: "2025-01-01T00:00:00Z" }
        } } };
    });
    return Response.json({ kind: "youtube#commentThreadListResponse", items,
      pageInfo: { totalResults: count, resultsPerPage: items.length },
      ...(end < count ? { nextPageToken: "provider-" + end } : {}) });
  });
}
describe("raw YouTube delivery pages", () => {
  it.each([100, 745, 5000])("reassembles exactly the old %i-record result, counting actual client bytes and calls", async (count) => {
    const fetcher = syntheticProvider(count);
    vi.stubGlobal("fetch", fetcher);
    const old = await getYoutubeComments({ video }, { apiKey: key });
    expect(old.pagination.returned).toBe(count);
    const call = await clientForTest();
    const oldBytes = bytes(old);
    let result = await call();
    const sourceCalls = fetcher.mock.calls.length;
    const comments: YoutubeCommentData["comments"] = [];
    const sizes: number[] = [], chatSizes: number[] = [], actionSizes: number[] = [];
    for (;;) {
      expect(result.isError).not.toBe(true);
      const p = pagination(result);
      expect(p.cursor).toMatch(/^ycp1\./);
      expect(bytes(result)).toBeLessThanOrEqual(RAW_COMMENT_PAGE_BYTES);
      sizes.push(bytes(result));
      const shown = getData(result).comments;
      expect(shown).toHaveLength(p.returned);
      comments.push(...shown);
      expect(receipt(result)).toBeTruthy();
      const replay = await call(p.cursor);
      expect(replay).toEqual(result);
      const chat = await call(p.cursor, true);
      expect(getData(chat).comments).toEqual(shown);
      expect(receipt(chat)).toBe(receipt(result));
      chatSizes.push(bytes(chat));
      const { research_receipt: _receipt, ...action } = chat.structuredContent!;
      actionSizes.push(bytes(action));
      expect(fetcher.mock.calls.length).toBe(sourceCalls);
      if (p.next_cursor === undefined) break;
      expect(p.next_cursor).toMatch(/^ycp1\./);
      result = await call(p.next_cursor);
    }
    expect(comments).toEqual((old.data as YoutubeCommentData).comments);
    console.log("W198_PAGES", JSON.stringify({ count, oldBytes, pages: sizes.length,
      maxMcpWithMirror: Math.max(...sizes), maxChatGpt: Math.max(...chatSizes), maxActionBody: Math.max(...actionSizes) }));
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
    expect((whole.data as YoutubeCommentData).comments).toEqual((old.data as YoutubeCommentData).comments);
    provider.mockClear();
    const bounded = await getYoutubeComments({ video }, { apiKey: key }, { snapshotTargetBytes: 1 });
    expect(bounded.pagination).toMatchObject({ next_cursor: "thread-page-2", exhausted: false, returned: 4 });
    expect(provider.mock.calls).toHaveLength(3);
    expect((bounded.data as YoutubeCommentData).manifest.reply_count_mismatches).toHaveLength(1);
    const call = await clientForTest();
    const result = await call();
    expect(getData(result).comments).toEqual((old.data as YoutubeCommentData).comments);
    expect(getData(result).manifest.reply_count_mismatches[0]?.parent_comment_id).toBe("UgxTop00000000000000001");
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
    now += 1000;
    expect(store.read(binding, cursor)).toMatchObject({ unavailable: expect.stringContaining("provider-100") });
    expect(provider.mock.calls).toHaveLength(calls);
  });
});
