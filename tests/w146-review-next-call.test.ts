import { expect, it } from "vitest";
import { compactYoutubeAuditForMcp } from "../apps/research-mcp/src/youtube-mcp-sample.js";
import { boundYoutubeAuditForAction } from "../apps/research-mcp/src/actions/research-output.js";
import { auditYoutubeVideoCommunity } from "../apps/research-mcp/src/youtube-video-community-audit.js";
import { config, video, words, row, deps, now } from "./helpers/w146-review-audit.js";

it("W146 review 3 — continuation appears once and words and deferred counts fit even beside a large token", async () => {
  const start = await auditYoutubeVideoCommunity({video_id_or_url:video,comment_search_words:words}, config, {now,dependencies:deps([row("hit","brighter lantern")],[])});
  expect(start.next_call).not.toHaveProperty("continuation_token");
  const huge = "x".repeat(25_000);
  for (const view of [compactYoutubeAuditForMcp({...start,continuation_token:huge},40_000,"bounded"),boundYoutubeAuditForAction({...start,continuation_token:huge},40_000)]) {
    expect(view.continuation_token).toBe(huge);
    expect(view.next_call).toMatchObject({later_inputs:{comment_search_words:words}});
    expect(view.next_call).not.toHaveProperty("continuation_token");
    expect(view.targeted_comments).toMatchObject({matched:1,shown:0,matches:[]});
    expect(JSON.stringify(view.next_call)).not.toContain(huge);
    expect(JSON.stringify(view).split(huge)).toHaveLength(2);
    expect(view.targeted_comments?.note).toContain("send the arguments in next_call with the continuation_token of this result");
  }
});
