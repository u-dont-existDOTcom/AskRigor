import { z } from "zod";
import { forumPageDigest, forumThreadDigest } from "./forum-thread-links.js";
import type { ResearchReceiptKind } from "./research-receipts.js";

const count = z.number().int().min(0).max(10_000_000);
export const communityReadingSchema = z.array(z.object({
  source: z.string().trim().min(1).max(2048),
  receipt_index: z.number().int().min(0).max(299),
  records_read: count.describe("For a video audit, only the blind sample records read; never the separate targeted_comments list."),
  reports_used: count.describe("Count eligible people once for the same video, excluding jokes and promotion. Never include deliberately sought targeted_comments in this count or use them for direction or prevalence.")
}).strict()).max(30);

type Reading = z.output<typeof communityReadingSchema>[number];
interface Receipt {
  index: number;
  kind: ResearchReceiptKind;
  claims: Readonly<Record<string, string | string[]>>;
}

const signedCount = (value: string | string[] | undefined): number | undefined =>
  typeof value === "string" && /^[0-9]{1,8}$/u.test(value) ? Number(value) : undefined;

export function communityReadingNotes(readings: readonly Reading[], receipts: readonly Receipt[]): string[] {
  const byIndex = new Map(receipts.map((receipt) => [receipt.index, receipt]));
  const used = new Set<number | string>();
  return readings.map((reading, index) => {
    const at = `community_reading[${index}]`;
    const receipt = byIndex.get(reading.receipt_index);
    if (receipt === undefined) return `${at} has no verified receipt at receipt_index.`;
    const { kind, claims } = receipt;
    const forum = kind === "forum_thread_read";
    const page = forum && claims.v === "page" && claims.w === forumPageDigest(reading.source);
    const reddit = forum && claims.v === "reddit" &&
      [claims.u, claims.ur].includes(forumThreadDigest(reading.source));
    const video = (kind === "youtube_video_audit" || kind === "youtube_comments_read") &&
      typeof claims.video === "string" && claims.video !== "" && reading.source === `video:${claims.video}`;
    if (!page && !reddit && !video) return `${at} does not match the source covered by its receipt.`;
    const snapshot = kind === "youtube_comments_read" && typeof claims.snapshot === "string" ? claims.snapshot : undefined;
    const unit = snapshot === undefined ? receipt.index : `snapshot:${snapshot}`;
    if (snapshot !== undefined && readings.some(other => {
      const later = byIndex.get(other.receipt_index);
      return other.source === reading.source && later?.kind === kind && later.claims.snapshot === snapshot &&
        (signedCount(later.claims.records) ?? -1) > (signedCount(claims.records) ?? -1);
    })) return `${at} is covered by a later snapshot receipt already declared. Count it once.`;
    if (used.has(unit)) return snapshot === undefined ? `${at} repeats a result already declared. Count it once.`
      : `${at} repeats a snapshot already declared. Count it once; use the latest page receipt.`;
    const returned = signedCount(reddit ? claims.n : kind === "youtube_video_audit" ? claims.ret :
      kind === "youtube_comments_read" ? claims.records : undefined);
    if (reading.reports_used > reading.records_read || (returned !== undefined && reading.records_read > returned)) {
      return `${at} counts more reports than records reviewed, or more records reviewed than this result returned.`;
    }
    used.add(unit);
    const fetched = page ? "one web page with no verified record count" :
      returned === undefined ? "a result with no verified returned-record count" : `${returned} returned records`;
    return `${at} verifies ${fetched}. The reading AI reports reviewing ${reading.records_read} records and ` +
      `using ${reading.reports_used} eligible firsthand reports.` + (kind === "youtube_video_audit"
        ? " Those counts refer to the blind sample only; deliberately sought leads stay separate." : "");
  });
}
