import { createHash } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { afterEach, expect, it, vi } from "vitest";
import * as audit from "../apps/research-mcp/src/youtube-video-community-audit.js";
import { createYoutubeMcpAuditHandleStore, YoutubeAuditHandleUnavailableError } from "../apps/research-mcp/src/youtube-mcp-audit-handle-store.js";
import { verifyResearchReceipt } from "../apps/research-mcp/src/research-receipts.js";
import { RESEARCH_OPERATIONS } from "../apps/research-mcp/src/register-tools.js";
import { createAskRigorServer } from "../apps/research-mcp/src/server.js";
import { config, deps, row, video, words } from "./helpers/w146-review-audit.js";

const clock = 1_700_000_000_000;
const hash = (value: string) => createHash("sha256").update(value).digest("base64url");
const actual = audit.auditYoutubeVideoCommunity;

function fakeAudit() {
  // The coordinator's four steps: three groups of 298 and a final six.
  // Distinct stable opaque IDs approximate the signed state of a real page.
  const counts = [298, 298, 298, 6];
  const pages = counts.map((count, page) => Array.from({ length: count }, (_, i) =>
    row(hash("comment:" + page + ":" + i).slice(0, 27),
      i === 0 && page < 3 ? words[page]! : "A reader describes an invented lantern experiment. ".repeat(3),
      "UC" + hash("person:" + page + ":" + i).slice(0, 22))));
  const all = pages.flat();
  const fixture = deps(pages[0]!);
  vi.mocked(fixture.get_video).mockImplementation(async () => ({
    provider: "youtube", record_type: "youtube_video", primary_identifier: video,
    retrieved_at: new Date(clock).toISOString(),
    source_identity: { canonical_url: "https://www.youtube.com/watch?v=" + video },
    pagination: { returned: 1, exhausted: true }, access_status: "api_visible_complete" as const,
    limitations: [], data: { video_id: video, title: "Invented lantern experiment", statistics: { comment_count: "900" } }
  }));
  vi.mocked(fixture.get_segment).mockImplementation(async input => {
    const page = input.cursor === undefined ? 0 : Number(input.cursor.top_level_page_token);
    const comments = pages[page]!;
    const exhausted = page === pages.length - 1;
    return { video_id: video, comments, top_level_comments_retrieved: comments.length, replies_retrieved: 0,
      comment_thread_pages: 3, reply_pages: 0, reply_count_mismatches: [], exhausted,
      access_status: exhausted ? "api_visible_complete" as const : "partial" as const, limitations: [],
      ...(exhausted ? {} : { next_cursor: { top_level_page_token: String(page + 1),
        previous_top_level_page_sha256: comments.slice(-100).map(c => hash(c.comment_id)),
        thread_offset: 0, top_level_emitted: false } }) };
  });
  vi.mocked(fixture.get_comments_by_ids).mockImplementation(async (_video, ids) => ({
    comments: all.filter(c => ids.includes(c.comment_id)), access_status: "api_visible_complete" as const, limitations: []
  }));
  vi.spyOn(audit, "auditYoutubeVideoCommunity").mockImplementation(async input =>
    actual(input, config, { dependencies: fixture, now: () => clock }).catch(error => { console.info("W151_FIXTURE_ERROR", String(error)); throw error; }));
  return { fixture, targetIds: pages.slice(0, 3).map(p => p[0]!.comment_id) };
}

async function walk(server: ReturnType<typeof createAskRigorServer>) {
  const caller = new Client({ name: "w151-invented-audit", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  const result: CallToolResult[] = [];
  try {
    await server.connect(b); await caller.connect(a);
    await caller.listTools(); // Exercise the published SDK output schema.
    let token: string | undefined;
    for (let step = 0; step < 4; step++) {
      const r = await caller.callTool({ name: "audit_youtube_video_community", arguments: {
        ...(token === undefined ? { video_id_or_url: video } : { continuation_token: token }),
        comment_search_words: words
      } }) as CallToolResult;
      expect(r.isError, "step " + (step + 1) + ": " + JSON.stringify(r.structuredContent?.error ?? r.content)).not.toBe(true);
      result.push(r);
      token = r.structuredContent?.continuation_token as string | undefined;
      expect(r.structuredContent?.records_retrieved_cumulative).toBe([298, 596, 894, 900][step]);
      expect(token !== undefined).toBe(step < 3);
    }
    return result;
  } finally { await caller.close(); await server.close(); }
}
function size(label: string, results: CallToolResult[]) {
  console.log("W151_AUDIT " + JSON.stringify({ label, sizes: results.map(r => ({
    token: String(r.structuredContent?.continuation_token ?? "").length,
    structuredBytes: Buffer.byteLength(JSON.stringify(r.structuredContent), "utf8"),
    resultBytes: Buffer.byteLength(JSON.stringify(r), "utf8")
  })) }));
}
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); vi.useRealTimers(); });

it("continues four results with only short values and all three steps' sought matches in the last", async () => {
  vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(clock);
  vi.stubEnv("ASKRIGOR_YOUTUBE_CONTINUATION_SECRET", config.continuation_secret);
  vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", config.continuation_secret);
  const { targetIds } = fakeAudit();
  const baseline = await walk(createAskRigorServer("standard", {
    youtubeAuditHandleStore: createYoutubeMcpAuditHandleStore({ maxTotalBytes: 1 })
  }));
  const results = await walk(createAskRigorServer("standard", {
    youtubeAuditHandleStore: createYoutubeMcpAuditHandleStore({ now: () => clock })
  }));
  size("before", baseline);
  size("after", results);
  const withoutValue = (r: CallToolResult) => {
    const value = r.structuredContent?.continuation_token;
    const receipt = r.structuredContent?.research_receipt;
    let bytes = JSON.stringify(r);
    if (typeof value === "string") bytes = bytes.replaceAll(value, "CONTINUATION_VALUE");
    if (typeof receipt === "string") bytes = bytes.replaceAll(receipt, "VERIFIED_RECEIPT");
    return bytes;
  };
  // Independent calls have a strictly increasing existing receipt sequence t,
  // even with a fixed clock. Verify both signatures, compare every other
  // signed claim and the issue time, and separately check the sequence.
  const verified = [baseline[3]!, results[3]!].map(r => {
    const signed = verifyResearchReceipt(String(r.structuredContent?.research_receipt), {
      secret: config.continuation_secret, now: () => new Date(clock)
    });
    if (!signed.ok) throw new Error("W151 final audit receipt: " + signed.reason);
    expect(signed.kind).toBe("youtube_video_audit");
    const { t, ...claims } = signed.claims;
    expect(t).toMatch(/^\d+$/u);
    return { sequence: Number(t), claims, issued_at: signed.issued_at, kind: signed.kind };
  });
  expect(verified[1]!.sequence).toBeGreaterThan(verified[0]!.sequence);
  expect({ ...verified[1], sequence: 0 }).toEqual({ ...verified[0], sequence: 0 });
  expect(baseline.slice(0, 3).every(r => String(r.structuredContent?.continuation_token).length > 300)).toBe(true);
  for (let i = 0; i < results.length; i++) {
    expect(withoutValue(results[i]!) === withoutValue(baseline[i]!), "audit result " + (i + 1) + " differs beyond the exact value and verified receipt sequence").toBe(true);
  }
  for (const [i, r] of results.slice(0, 3).entries()) {
    expect(r.structuredContent?.continuation_token).toMatch(/^ayh1_[A-Za-z0-9_-]{32}$/u);
    expect(JSON.stringify(r)).not.toContain(String(baseline[i]!.structuredContent?.continuation_token));
  }
  for (const r of results.slice(0, 3)) expect(r.structuredContent?.targeted_comments).toMatchObject({ shown: 0, matches: [] });
  expect(results[3]!.structuredContent?.targeted_comments).toMatchObject({
    matched_so_far: 3, matches: expect.arrayContaining(targetIds.map(id => expect.objectContaining({ id })))
  });
  expect(results.slice(0, 3).map(r => String(r.structuredContent?.continuation_token).length)).toEqual([37, 37, 37]);
}, 30_000);

it("an unavailable short value stops before any audit or provider work and names the partial-reading boundary", async () => {
  vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(clock);
  vi.stubEnv("ASKRIGOR_YOUTUBE_CONTINUATION_SECRET", config.continuation_secret);
  const { fixture } = fakeAudit();
  const server = createAskRigorServer("standard", {
    youtubeAuditHandleStore: createYoutubeMcpAuditHandleStore({ now: () => clock })
  });
  const caller = new Client({ name: "w151-missing-pointer", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  try {
    await server.connect(b); await caller.connect(a); await caller.listTools();
    const result = await caller.callTool({ name: "audit_youtube_video_community", arguments: {
      continuation_token: "ayh1_" + "A".repeat(32)
    } }) as CallToolResult;
    const message = new YoutubeAuditHandleUnavailableError().message;
    expect(result.isError).toBe(true);
    expect(result.structuredContent?.error).toMatchObject({
      code: "youtube_video_audit_continuation_unavailable", message
    });
    expect(JSON.stringify(result.content)).toContain(message);
    expect(result.structuredContent?.receipt).toMatchObject({ video_comments_lock: "block", comment_retrieval_state: "incomplete" });
    expect(result.structuredContent?.continuation_token).toBeUndefined();
    expect(audit.auditYoutubeVideoCommunity).not.toHaveBeenCalled();
    expect(fixture.get_video).not.toHaveBeenCalled();
    expect(fixture.get_segment).not.toHaveBeenCalled();
  } finally { await caller.close(); await server.close(); }
});

it("the registered operation binds a short value to the verified subject and repeats exactly the same input checkpoint", async () => {
  vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(clock);
  vi.stubEnv("ASKRIGOR_YOUTUBE_CONTINUATION_SECRET", config.continuation_secret);
  const { fixture } = fakeAudit();
  const operation = RESEARCH_OPERATIONS.find(o => o.name === "audit_youtube_video_community")!;
  const auth = (subject: string) => ({ authInfo: {
    token: "invented-oauth-token", clientId: "invented-client", scopes: ["research:use"],
    expiresAt: clock / 1000 + 60, extra: { subject }
  } });
  const a = auth("invented-audit-account-a"), b = auth("invented-audit-account-b");
  const identity = { names: ["lantern"], maker_names: [], other_variant_names: [] };
  const later_inputs = { comment_search_words: words };
  const first = await operation.execute({ video_id_or_url: video, product_identity: identity, later_inputs }, a);
  expect(first.isError, JSON.stringify(first.structuredContent?.error ?? first.content)).not.toBe(true);
  const token = first.structuredContent?.continuation_token;
  expect(token).toMatch(/^ayh1_[A-Za-z0-9_-]{32}$/u);
  const input = { continuation_token: token, product_identity: identity, later_inputs };
  const calls = vi.mocked(fixture.get_segment).mock.calls.length;
  for (const stranger of [b, undefined]) {
    const denied = await operation.execute(input, stranger);
    expect(denied.isError).toBe(true);
    expect(denied.structuredContent?.error).toMatchObject({ code: "youtube_video_audit_continuation_unavailable" });
  }
  expect(fixture.get_segment).toHaveBeenCalledTimes(calls);
  const changed = await operation.execute({ ...input, product_identity: { ...identity, names: ["different"] } }, a);
  expect(changed.isError).toBe(true);
  expect(fixture.get_segment).toHaveBeenCalledTimes(calls);
  const repeated = await Promise.all([operation.execute(input, a), operation.execute(input, a)]);
  const resumeCalls = vi.mocked(audit.auditYoutubeVideoCommunity).mock.calls.slice(-2).map(([i]) => i.continuation_token);
  expect(resumeCalls[0]).toBe(resumeCalls[1]);
  expect(resumeCalls[0]!.length).toBeGreaterThan(300);
  for (const result of repeated) {
    expect(result.isError, JSON.stringify(result.structuredContent?.error ?? result.content)).not.toBe(true);
    expect(result.structuredContent).toMatchObject({ records_retrieved_cumulative: 596, next_call: { product_identity: identity, later_inputs } });
    expect(result.structuredContent?.continuation_token).toMatch(/^ayh1_[A-Za-z0-9_-]{32}$/u);
  }
  expect(repeated[0]!.structuredContent?.corpus_rolling_sha256).toBe(repeated[1]!.structuredContent?.corpus_rolling_sha256);
}, 30_000);
