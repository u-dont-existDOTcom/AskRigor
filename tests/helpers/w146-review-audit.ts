import { vi } from "vitest";
import type { YoutubeComment } from "@askrigor/sources";
import type { YoutubeVideoCommunityAuditDependencies } from "../../apps/research-mcp/src/youtube-video-community-audit.js";
export const video = "w146FakeAbC";
export const config = { youtube: { apiKey: "unused-invented-key" }, continuation_secret: "invented-only-test-secret".repeat(3) };
export const now = () => 1_700_000_000_000;
export const words = ["brighter lantern", "worse lantern", "unchanged lantern"];
export const row = (id: string, text: string, author?: string): YoutubeComment => ({
  video_id: video, comment_id: id, parent_id: null, top_level_comment_id: id, is_reply: false,
  text, like_count: 0, published_at: "2025-01-01T00:00:00Z", updated_at: "2025-01-01T00:00:00Z",
  ...(author === undefined ? {} : { author_channel_id: author })
});
const rows = (n: number) => Array.from({ length: n }, (_, i) => row("invented-" + i, "unrelated lantern " + "x ".repeat(180)));
const bytes = (value: unknown) => Buffer.byteLength(JSON.stringify(value), "utf8");
export function deps(first: YoutubeComment[], second?: YoutubeComment[], deleted?: string): YoutubeVideoCommunityAuditDependencies {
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
