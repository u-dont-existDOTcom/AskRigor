import { describe, expect, it, vi } from "vitest";
import type { YoutubeComment } from "@askrigor/sources";
import { z } from "zod";
import { auditYoutubeVideoCommunity, type YoutubeVideoCommunityAuditDependencies } from "../apps/research-mcp/src/youtube-video-community-audit.js";
import { compactYoutubeAuditForMcp } from "../apps/research-mcp/src/youtube-mcp-sample.js";
import { boundYoutubeAuditForAction } from "../apps/research-mcp/src/actions/research-output.js";
import { matchTargetedComments, targetCommentWordsSchema, TARGETED_MAX_BYTES, TARGETED_MAX_ROWS } from "../apps/research-mcp/src/youtube-targeted-comments.js";
import { rankYoutubeCommentIdentifier } from "../apps/research-mcp/src/youtube-audit-continuation.js";
import { withLaterInputs } from "../apps/research-mcp/src/later-inputs.js";
import { geminiResultEvidence } from "../apps/research-mcp/src/gemini-result-evidence.js";
import { communityReadingNotes } from "../apps/research-mcp/src/community-reading.js";

const video = "w146FakeAbC";
const config = { youtube: { apiKey: "unused-invented-key" }, continuation_secret: "invented-only-test-secret".repeat(3) };
const now = () => 1_700_000_000_000;
const words = ["brighter lantern", "worse lantern", "unchanged lantern"];
const row = (id: string, text: string, author?: string): YoutubeComment => ({
  video_id: video, comment_id: id, parent_id: null, top_level_comment_id: id, is_reply: false,
  text, like_count: 0, published_at: "2025-01-01T00:00:00Z", updated_at: "2025-01-01T00:00:00Z",
  ...(author === undefined ? {} : { author_channel_id: author })
});
const rows = (n: number) => Array.from({ length: n }, (_, i) => row("invented-" + i, "unrelated lantern " + "x ".repeat(180)));
const bytes = (value: unknown) => Buffer.byteLength(JSON.stringify(value), "utf8");
function deps(first: YoutubeComment[], second?: YoutubeComment[], deleted?: string): YoutubeVideoCommunityAuditDependencies {
  const all = [...first, ...(second ?? [])];
  return {
    get_video: vi.fn(async () => ({
      provider: "youtube", record_type: "youtube_video", primary_identifier: video,
      retrieved_at: "2025-01-01T00:00:00Z", source_identity: { canonical_url: "https://www.youtube.com/watch?v=" + video },
      pagination: { returned: 1, exhausted: true }, access_status: "api_visible_complete" as const,
      limitations: [], data: { video_id: video, title: "Invented lantern experiment" }
    })),
    get_segment: vi.fn(async input => {
      const current = input.cursor === undefined ? first : second!;
      const continuing = input.cursor === undefined && second !== undefined;
      return {
        video_id: video, comments: current, top_level_comments_retrieved: current.length, replies_retrieved: 0,
        comment_thread_pages: 1, reply_pages: 0, reply_count_mismatches: [],
        exhausted: !continuing, access_status: continuing ? "partial" as const : "api_visible_complete" as const,
        limitations: continuing ? ["Invented partial page"] : [],
        ...(continuing ? { next_cursor: { top_level_page_token: "invented-next", thread_offset: 0, top_level_emitted: false } } : {})
      };
    }),
    get_comments_by_ids: vi.fn(async (_video, ids) => {
      const seen = new Map(all.map(c => [c.comment_id, c]));
      const comments = ids.flatMap(id => id === deleted
        ? [] : seen.has(id) ? [seen.get(id)!] : []);
      return { comments, access_status: comments.length === ids.length ? "api_visible_complete" as const : "partial" as const, limitations: [] };
    })
  };
}

describe("W146 literal comment leads", () => {
  it("counts only readable literal matches (including decomposed accents and scripts without spaces), not meaning", () => {
    const list = [
      row("a", "CAFE\u0301 and 明るい灯"), row("b", "cafe without accent"),
      row("c", "Brighter lantern; brighter lantern", "invented-author"),
      row("d", "brighter lantern, a joke", "invented-author"),
      row("e", "brighter lantern BUY NOW"), row("f", "worse lantern"),
      row("g", ""), { ...row("h", "brighter lantern"), content_read: false as const }
    ];
    const found = matchTargetedComments(list, ["café", "明るい灯", ...words]);
    expect(found).toMatchObject({ readable_inspected: 6, matched: 5, shown: 5, not_shown: 0 });
    expect(found.matches.map(c => c.id)).not.toContain("b");
    expect(found.matches.find(c => c.id === "c")?.author).toBe(found.matches.find(c => c.id === "d")?.author);
    expect(found.matches.find(c => c.id === "e")?.author_identity_unknown).toBe(true);
    expect(found.guidance).toContain("never a share");
    expect(matchTargetedComments(list, ["not-present"]).note).toBe("None of these words stood in the readable comments of this step.");
    expect(targetCommentWordsSchema.safeParse(["  "]).success).toBe(false);
    expect(targetCommentWordsSchema.safeParse([]).success).toBe(false);
  });

  it("counts all matching records but keeps at most twelve and bounds a long original-text excerpt", () => {
    const all = Array.from({ length: 85 }, (_, i) => row("common-"+i, "brighter lantern"));
    const result = matchTargetedComments(all, words);
    expect(result).toMatchObject({ readable_inspected: 85, matched: 85, shown: TARGETED_MAX_ROWS, not_shown: 85 - TARGETED_MAX_ROWS });
    const original = "é\u0301🐱\\\"".repeat(1500) + " worse lantern " + "界".repeat(1500);
    const long = matchTargetedComments([row("long", original)], words);
    const shown = long.matches[0]!;
    expect(shown.excerpt).toBe("The rest of this comment is not shown.");
    expect(shown.text).toContain("worse lantern");
    expect(original).toContain(shown.text);
    expect(bytes(long)).toBeLessThanOrEqual(TARGETED_MAX_BYTES);
  });

  it("finds a rare literal hit omitted by the blind ranking by combining the refetch with the blind selection without changing corpus digest", async () => {
    const corpus = rows(523);
    const rare = [...corpus].sort((a,b) => rankYoutubeCommentIdentifier(b.comment_id).localeCompare(rankYoutubeCommentIdentifier(a.comment_id)))[0]!;
    rare.text = "a brighter lantern after an invented trial";
    const plainDeps = deps(corpus), targetDeps = deps(corpus);
    const plain = await auditYoutubeVideoCommunity({ video_id_or_url: video }, config, { dependencies: plainDeps, now });
    const targeted = await auditYoutubeVideoCommunity({ video_id_or_url: video, comment_search_words: words }, config, { dependencies: targetDeps, now });
    expect(plain.targeted_comments).toMatchObject({ status: "not_searched" });
    expect(targeted.sample).toEqual(plain.sample);
    expect(targeted.sample?.comments.map(c => c.comment_id)).not.toContain(rare.comment_id);
    expect(targeted.receipt).toEqual(plain.receipt);
    expect(targeted.corpus_rolling_sha256).toBe(plain.corpus_rolling_sha256);
    for (const key of ["get_video", "get_segment"] as const) {
      expect(vi.mocked(targetDeps[key]).mock.calls).toEqual(vi.mocked(plainDeps[key]).mock.calls);
    }
    expect(vi.mocked(targetDeps.get_comments_by_ids).mock.calls).toHaveLength(1);
    expect(vi.mocked(targetDeps.get_comments_by_ids).mock.lastCall?.[1]).toEqual([...vi.mocked(plainDeps.get_comments_by_ids).mock.lastCall![1], rare.comment_id]);
    expect(targeted.targeted_comments).toMatchObject({ matched: 1, shown: 1, matches: [{ id: rare.comment_id }] });
    const bare = { ...plain }; delete bare.targeted_comments;
    const old = compactYoutubeAuditForMcp(bare, 40_000, "bounded");
    const mcp = compactYoutubeAuditForMcp(targeted, 40_000, "bounded");
    expect(mcp.targeted_comments).toMatchObject({ matched: 1, shown: 1, matches: [{ id: rare.comment_id }] });
    expect(bytes(mcp)).toBeLessThanOrEqual(40_000);
    expect(bytes(mcp.targeted_comments)).toBeLessThanOrEqual(Math.floor((bytes(old.sample!.comments) - 2) / 5));
    const oldIds = new Set(old.sample!.comments.map(c => c.id));
    expect(mcp.sample!.comments.every(c => oldIds.has(c.id))).toBe(true);
    expect(mcp.records_returned_for_analysis).toBe(mcp.sample!.comments.length);
    expect(geminiResultEvidence("audit_youtube_video_community", {}, mcp, false).sources)
      .toEqual(geminiResultEvidence("audit_youtube_video_community", {}, { ...mcp, targeted_comments: undefined }, false).sources);
    const action = boundYoutubeAuditForAction(targeted, 40_000);
    expect(bytes(action)).toBeLessThanOrEqual(40_000);
    expect(action.records_returned_for_analysis).toBe(action.sample!.comments.length);
    expect(action.targeted_comments).toMatchObject({ matched: 1, shown: 1 });
  });

  it("repeats the words, carries sought IDs, and never counts a repeated record twice", async () => {
    const first = [row("earlier","brighter lantern"), ...rows(24)];
    const later = [first[0]!, row("later","worse lantern")];
    const d = deps(first, later), baseline = deps(first, later);
    const start = await auditYoutubeVideoCommunity({ video_id_or_url: video, comment_search_words: words }, config, { now, dependencies: d });
    const plain = await auditYoutubeVideoCommunity({ video_id_or_url: video }, config, { now, dependencies: baseline });
    expect(start.continuation_token).not.toBe(plain.continuation_token);
    expect(start.extraction_coverage).toBe("partial");
    const view = compactYoutubeAuditForMcp(start, 40_000, "bounded");
    expect(view.sample).toBeUndefined();
    expect(view.records_returned_for_analysis).toBe(0);
    expect(view.next_call).toEqual({ later_inputs: { comment_search_words: words } });
    expect(view.targeted_comments).toMatchObject({ matched: 1, shown: 0, matches: [] });
    const next = await auditYoutubeVideoCommunity({ continuation_token: start.continuation_token, comment_search_words: words }, config, { now, dependencies: d });
    expect(next.targeted_comments).toMatchObject({ readable_inspected: 1, matched: 1, matched_so_far: 2, matches: expect.arrayContaining([expect.objectContaining({ id: "earlier" }), expect.objectContaining({ id: "later" })]) });
    expect(next.records_retrieved_this_call).toBe(1);
    const forgotten = await auditYoutubeVideoCommunity({ continuation_token: plain.continuation_token }, config, { now, dependencies: baseline });
    expect(forgotten.targeted_comments).toMatchObject({ status: "not_searched", note: "The comments of this step were not searched for any words." });
    expect(next.receipt).toEqual(forgotten.receipt);
    expect(vi.mocked(d.get_comments_by_ids).mock.calls).toEqual(vi.mocked(baseline.get_comments_by_ids).mock.calls);
  });

  it("does not show a sought record when refetch cannot find it", async () => {
    const corpus = [row("deleted-id", "brighter lantern"), row("still-there", "other")];
    const audit = await auditYoutubeVideoCommunity({ video_id_or_url: video, comment_search_words: words }, config,
      { now, dependencies: deps(corpus, undefined, "deleted-id") });
    expect(audit.targeted_comments).toMatchObject({ matched: 1, matches: [], refetch_unresolved: 1 });
    expect(audit.sample?.comments.map(c => c.comment_id)).not.toContain("deleted-id");
    expect(audit.extraction_coverage).not.toBe("api_visible_complete");
  });

  it("keeps a huge continuation whole without a second copy and never claims unseen comments were read", async () => {
    const first = [row("long-token-hit", "brighter lantern")];
    const start = await auditYoutubeVideoCommunity({ video_id_or_url: video, comment_search_words: words }, config, { now, dependencies: deps(first, []) });
    const huge = "a".repeat(25_000);
    const clamped = compactYoutubeAuditForMcp({ ...start, continuation_token: huge,
      next_call: { later_inputs: { comment_search_words: words } } }, 40_000, "bounded");
    expect(clamped.continuation_token).toBe(huge);
    expect(clamped.next_call).toEqual({ later_inputs: { comment_search_words: words } });
    expect(clamped.targeted_comments).toMatchObject({ words, matched: 1 });
    expect(bytes(clamped)).toBeLessThanOrEqual(40_000);
    expect(communityReadingNotes([{ source: "video:"+video, receipt_index: 0, records_read: 1, reports_used: 1 }],
      [{ index: 0, kind: "youtube_video_audit", claims: { video, ret: "0" } }])[0]).toContain("counts more");
  });

  it("accepts the old published later_inputs shape and rejects duplicate top-level words", async () => {
    const run = vi.fn(async (_input: unknown) => ({ content: [] }));
    const wrap = withLaterInputs("audit_youtube_video_community", z.object({ continuation_token: z.string() }), run);
    expect((await wrap.execute({ continuation_token: "invented", later_inputs: { comment_search_words: words } })).isError).not.toBe(true);
    expect(run.mock.lastCall?.[0]).toMatchObject({ continuation_token: "invented", comment_search_words: words });
    expect((await wrap.execute({ continuation_token: "invented", comment_search_words: words, later_inputs: { comment_search_words: words } })).isError).toBe(true);
    expect(run).toHaveBeenCalledTimes(1);
  });
});
