import { ACCESS_STATUSES } from "@askrigor/contracts";
import { expect, it } from "vitest";

import { YOUTUBE_RECEIPT_SOURCES as classify } from "../apps/research-mcp/src/findings/dossier-youtube.js";
import { RESEARCH_RECEIPT_KINDS } from "../apps/research-mcp/src/research-receipts.js";

it("classifies every YouTube kind the server can sign, even those showing nothing", () => {
  expect(Object.keys(classify).sort()).toEqual(RESEARCH_RECEIPT_KINDS.filter(k => k.startsWith("youtube_")).sort());
});

it("counts visible search results, including alternatives and unresolved scout candidates", () => {
  for (const kind of ["youtube_search", "youtube_survey", "youtube_scout", "youtube_candidate_check",
    "youtube_community_audit"] as const) {
    expect(classify[kind]({ videos: [], alt: [] }, false)).toEqual([]);
    expect(classify[kind]({ videos: ["fixture"] }, false)).toEqual(["search"]);
    expect(classify[kind]({ alt: ["fixture"] }, false)).toEqual(["search"]);
  }
  expect(classify.youtube_scout({ unres: ["fixture"] }, false)).toEqual(["search"]);
  expect(classify.youtube_community_audit({ videos: ["fixture"] }, true)).toEqual(["search", "comments"]);
  expect(classify.youtube_comments_read({}, true)).toEqual(["comments"]);
});

it.each(ACCESS_STATUSES)("counts only metadata actually exposed by a video audit with ms=%s", ms => {
  const details = ms === "complete" || ms === "api_visible_complete" ? ["details"] : [];
  expect(classify.youtube_video_audit({ ms }, false)).toEqual(details);
  expect(classify.youtube_video_audit({ ms }, true)).toEqual([...details, "comments"]);
});

it("distinguishes a title, a claim and an unread video", () => {
  expect(classify.youtube_video_metadata({}, false)).toEqual(["details"]);
  expect(classify.youtube_video_pending({}, false)).toEqual(["details"]);
  expect(classify.youtube_video_claims({ n: "0" }, false)).toEqual(["details"]);
  expect(classify.youtube_video_claims({ n: "1" }, false)).toEqual(["details", "claim"]);
  expect(classify.youtube_video_unread({}, false)).toEqual([]);
});
