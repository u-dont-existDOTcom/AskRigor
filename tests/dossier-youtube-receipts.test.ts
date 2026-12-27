import { ACCESS_STATUSES } from "@askrigor/contracts";
import { expect, it } from "vitest";

import { YOUTUBE_RECEIPT_SOURCES as classify } from "../apps/research-mcp/src/findings/dossier-youtube.js";
import { finalizeResearch } from "../apps/research-mcp/src/research-finalization-gate.js";
import { issueResearchReceipt, researchTargetDigest, RESEARCH_RECEIPT_KINDS } from "../apps/research-mcp/src/research-receipts.js";

it("classifies every YouTube kind the server can sign, even those showing nothing", () => {
  expect(Object.keys(classify).sort()).toEqual(RESEARCH_RECEIPT_KINDS.filter(k => k.startsWith("youtube_")).sort());
});

it("counts visible search results, including alternatives and unresolved scout candidates", () => {
  for (const kind of ["youtube_search", "youtube_survey", "youtube_scout", "youtube_candidate_check",
    "youtube_community_audit"] as const) {
    expect(classify[kind]({ videos: [], alt: [] }, false)).toEqual([]);
    expect(classify[kind]({ videos: ["fixture"], read: [] }, false)).toEqual(["search"]);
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

const options = { secret: "fixture-dossier-receipt-key-3456789", now: () => new Date("2026-12-12T09:00:00Z") };
const research = "Synthetic clearance study in adults";
const target = researchTargetDigest(research);
const sign = (kind: keyof typeof classify, claims: Parameters<typeof issueResearchReceipt>[1]) =>
  issueResearchReceipt(kind, claims, options);

function check(...receipts: string[]) {
  let sources: string[] | undefined;
  let comments: boolean | undefined;
  const result = finalizeResearch({
    receipts, research_target: research, research_depth: "deep", key_sources: [],
    community_evidence: "not_relevant", not_relevant_basis: "no_real_world_outcome",
    not_relevant_reason: "This question asks about a mechanism only.", treatment_choice: "not_compared",
    answer_draft: "An invented example about clearance.",
  }, { ...options, onYouTubeSources: set => { sources = [...set]; }, onCommentsRead: read => { comments = read; } });
  expect(sources, result.status).toBeDefined();
  return { sources, comments, rejected: result.receipts_rejected };
}

it("counts verified unbound material even when discovery gets no credit, and excludes another target", () => {
  const videos = ["fixture"];
  expect(check(sign("youtube_video_metadata", { video: "fixture" })).sources).toEqual(["details"]);
  expect(check(sign("youtube_search", { videos }))).toMatchObject({
    sources: ["search"], rejected: [{ index: 0, reason: "no_research_target" }],
  });
  expect(check(sign("youtube_community_audit", { videos })).sources).toEqual(["search", "comments"]);
  expect(check(sign("youtube_community_audit", { videos, target: researchTargetDigest("Another study") })))
    .toMatchObject({ sources: [], comments: false, rejected: [{ index: 0, reason: "other_research_target" }] });
  const matching = sign("youtube_search", { videos, target });
  expect(check(matching, matching)).toMatchObject({ sources: ["search"], rejected: [] });
});

it("ignores expired and altered receipts, empty searches and unread videos", () => {
  const expired = issueResearchReceipt("youtube_video_pending", { video: "fixture" },
    { ...options, now: () => new Date("2026-12-10T09:00:00Z") });
  const changed = sign("youtube_video_metadata", { video: "fixture" }).replace("fixture", "altered");
  expect(check(expired, changed, sign("youtube_search", { videos: [], target }),
    sign("youtube_video_unread", { video: "fixture" }))).toMatchObject({
    sources: [], rejected: [{ index: 0, reason: "expired" }, { index: 1, reason: "signature_invalid" }],
  });
});

it("an unread refusal shows no title and cannot erase a title shown earlier", () => {
  const video = "fixture";
  const unread = sign("youtube_video_unread", { video, code: "gemini_video_not_completed" });
  expect(check(unread).sources).toEqual([]);
  expect(check(sign("youtube_video_pending", { video }), unread).sources).toEqual(["details"]);
  expect(check(sign("youtube_video_metadata", { video }), unread).sources).toEqual(["details"]);
});

it("follows the gate's direct, terminal, shown and legacy comment decisions", () => {
  const video = "fixture";
  const audit = { video, state: "api_visible_complete", records: 2, ms: "partial" };
  const visible = sign("youtube_video_audit", audit);
  const hidden = sign("youtube_video_audit", { ...audit, shown: 0 });
  expect(check(hidden)).toMatchObject({ sources: [], comments: false });
  expect(check(visible, hidden)).toMatchObject({ sources: ["comments"], comments: true });
  expect(check(sign("youtube_video_audit", { ...audit, state: "pending", shown: 2 })).sources).toEqual([]);
  expect(check(sign("youtube_comments_read", { video, records: 1 })).sources).toEqual(["comments"]);
  expect(check(sign("youtube_community_audit", { target, videos: [video] })).sources).toEqual(["search", "comments"]);
  expect(check(sign("youtube_community_audit", { target, videos: [video], read: [] })).sources).toEqual(["search"]);
});
