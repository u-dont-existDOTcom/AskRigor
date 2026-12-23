import type { AccessStatus } from "@askrigor/contracts";

import type { ResearchReceiptKind } from "../research-receipts.js";

export const YOUTUBE_SOURCES = ["search", "details", "claim", "comments"] as const;
export type YouTubeSource = typeof YOUTUBE_SOURCES[number];
type YouTubeKind = Extract<ResearchReceiptKind, `youtube_${string}`>;
type Claims = Readonly<Record<string, string | string[]>>;
type Classifier = (claims: Claims, commentsRead: boolean) => readonly YouTubeSource[];

// youtube-video-community-audit.ts exposes metadata only for these two complete statuses.
// A title, description, channel name or caption text is already material. Other ms values
// expose no such details, even metadata_only. Comments are decided independently.
const auditDetails: Record<AccessStatus, "details" | null> = {
  complete: "details",
  api_visible_complete: "details",
  partial: null,
  abstract_only: null,
  metadata_only: null,
  comments_disabled: null,
  inaccessible: null,
  rate_limited: null,
  not_found: null,
  error: null,
};

function search(...lists: (string | string[] | undefined)[]): YouTubeSource[] {
  return lists.some(list => list?.length) ? ["search"] : [];
}

// The gate already combines terminal audits, legacy receipts and direct comment reads.
// Use that decision for the whole set so a second, empty audit cannot undo a read.
function comments(read: boolean): YouTubeSource[] {
  return read ? ["comments"] : [];
}

export const YOUTUBE_RECEIPT_SOURCES: Record<YouTubeKind, Classifier> = {
  youtube_search: c => search(c.videos, c.alt),
  youtube_survey: c => search(c.videos, c.alt),
  youtube_scout: c => search(c.videos, c.alt, c.unres),
  youtube_candidate_check: c => search(c.videos, c.alt),
  youtube_community_audit: (c, read) => [...search(c.videos, c.alt), ...comments(read)],
  youtube_comments_read: (_, read) => comments(read),
  youtube_video_metadata: () => ["details"],
  youtube_video_audit: (c, read) => {
    const detail = auditDetails[String(c.ms) as AccessStatus];
    return detail === "details" ? [detail, ...comments(read)] : comments(read);
  },
  // Both responses can show the title. A moment can supply a claim even with n=0.
  youtube_video_pending: () => ["details"],
  youtube_video_claims: c => Number(c.n) > 0 || c.mode === "moment" ? ["details", "claim"] : ["details"],
  youtube_video_unread: () => [],
};
