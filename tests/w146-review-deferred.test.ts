import { expect, it, vi } from "vitest";
import { auditYoutubeVideoCommunity } from "../apps/research-mcp/src/youtube-video-community-audit.js";
import { decodeYoutubeAuditContinuation, encodeYoutubeAuditContinuation } from "../apps/research-mcp/src/youtube-audit-continuation.js";
import { compactYoutubeAuditForMcp } from "../apps/research-mcp/src/youtube-mcp-sample.js";
import { boundYoutubeAuditForAction } from "../apps/research-mcp/src/actions/research-output.js";
import { config, video, words, row, deps, now } from "./helpers/w146-review-audit.js";

it("defers the sought texts, counts words so far, and refetches the earlier IDs with the last blind selection", async () => {
  const first = [row("early", "brighter lantern"), row("deleted", "unchanged lantern"), ...Array.from({ length: 60 }, (_, i) => row("ordinary-"+i, "ordinary "+ "x ".repeat(90)))];
  const last = [row("late", "worse lantern")];
  const d = deps(first, last, "deleted");
  const meta = await d.get_video(video, config.youtube);
  vi.mocked(d.get_video).mockResolvedValue({ ...meta, data: { ...meta.data!, statistics: { comment_count: "63" } } });
  vi.mocked(d.get_comments_by_ids).mockImplementation(async (_video, ids) => {
    const comments = [...first, ...last].filter(c => ids.includes(c.comment_id) && c.comment_id !== "deleted");
    return { comments, access_status: comments.length === ids.length ? "api_visible_complete" : "partial",
      limitations: [], missing_comment_ids: ids.includes("deleted") ? ["deleted"] : [] };
  });
  const start = await auditYoutubeVideoCommunity({ video_id_or_url: video, comment_search_words: words }, config, { now, dependencies: d });
  for (const view of [start, compactYoutubeAuditForMcp(start, 40_000, "bounded"), boundYoutubeAuditForAction(start, 40_000)]) {
    expect(view.targeted_comments).toMatchObject({ matched: 2, shown: 0, matches: [], comments_still_unread: "1",
      matched_by_word: [{ word: words[0], matched_this_step: 1, matched_so_far: 1 }, { word: words[1], matched_this_step: 0, matched_so_far: 0 }, { word: words[2], matched_this_step: 1, matched_so_far: 1 }] });
    expect(view.targeted_comments?.guidance).toContain("1 comments are still unread");
  }
  const state = decodeYoutubeAuditContinuation(start.continuation_token!, config.continuation_secret, now());
  expect(state).toHaveProperty("targeted_identifiers", expect.arrayContaining(["early", "deleted"]));
  expect(JSON.stringify(state)).not.toContain("brighter lantern");
  const end = await auditYoutubeVideoCommunity({ continuation_token: start.continuation_token, comment_search_words: words }, config, { now, dependencies: d });
  expect(end.targeted_comments).toMatchObject({ matched: 1, matched_so_far: 3, no_longer_there: 1, refetch_unresolved: 0, shown: 2,
    matches: expect.arrayContaining([expect.objectContaining({ id: "early" }), expect.objectContaining({ id: "late" })]) });
  expect(vi.mocked(d.get_comments_by_ids).mock.calls).toHaveLength(2);
  expect(vi.mocked(d.get_comments_by_ids).mock.lastCall?.[1]).toEqual(expect.arrayContaining(["early", "late", "deleted"]));
});

it("has no finished-looking matches before exhaustion even when the provider total is unknown", async () => {
  const d = deps([row("early", "brighter lantern")], []);
  const start = await auditYoutubeVideoCommunity({ video_id_or_url: video, comment_search_words: words }, config, { now, dependencies: d });
  expect(start.targeted_comments).toMatchObject({ comments_still_unread: "unknown", shown: 0, matches: [] });
  expect(start.targeted_comments?.guidance).toContain("unknown");
});

it("keeps the signed ID set bounded and admits late steps; old values without targeted fields still work", async () => {
  const first = Array.from({ length: 50 }, (_, i) => row("first-"+i, "brighter lantern"));
  const last = [row("late-rare", "unchanged lantern")];
  const d = deps(first, last);
  const plain = await auditYoutubeVideoCommunity({ video_id_or_url: video }, config, { now, dependencies: d });
  const legacy = decodeYoutubeAuditContinuation(plain.continuation_token!, config.continuation_secret, now());
  expect(legacy).not.toHaveProperty("targeted_identifiers");
  expect(encodeYoutubeAuditContinuation(legacy, config.continuation_secret)).toBe(plain.continuation_token);
  const initial = await auditYoutubeVideoCommunity({ video_id_or_url: video, comment_search_words: words }, config, { now, dependencies: d });
  const selected = decodeYoutubeAuditContinuation(initial.continuation_token!, config.continuation_secret, now());
  expect(selected.targeted_identifiers).toHaveLength(12);
  const end = await auditYoutubeVideoCommunity({ continuation_token: initial.continuation_token, comment_search_words: words }, config, { now, dependencies: d });
  expect(end.targeted_comments).toMatchObject({ matched_so_far: 51, matched_by_word: [
    { word: words[0], matched_this_step: 0, matched_so_far: 50, searched_steps: 2 },
    { word: words[1], matched_this_step: 0, matched_so_far: 0, searched_steps: 2 },
    { word: words[2], matched_this_step: 1, matched_so_far: 1, searched_steps: 2 }
  ], matches: expect.arrayContaining([expect.objectContaining({ id: "late-rare" })]) });
  expect(() => encodeYoutubeAuditContinuation({ ...selected, targeted_identifiers: Array.from({ length: 25 }, (_, i) => "fake-"+i) }, config.continuation_secret)).toThrow();
  const oldEnd = await auditYoutubeVideoCommunity({ continuation_token: plain.continuation_token, comment_search_words: words }, config, { now, dependencies: d });
  expect(oldEnd.targeted_comments).toMatchObject({ matched_so_far: 1, matched_by_word: [
    { searched_steps: 1 }, { searched_steps: 1 }, { searched_steps: 1 }
  ] });
});
