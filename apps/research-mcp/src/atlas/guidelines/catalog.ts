import { readdirSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { z } from "zod";
import { guidelineSchema, type GuidelineEntry } from "./entry.js";
import { guidelinePageFingerprintText, guidelineSharedReviewText } from "../guideline-pages.js";

// The shipped image includes the source records. Both the built server and the preview script read the same bytes.
const recordsDir = new URL("../../../src/atlas/guidelines/entries/", import.meta.url);
const publicationFile = new URL("../published.json", recordsDir);
export type GuidelineRecord = { entry: GuidelineEntry; bytes: Buffer };
export function readGuidelineRecords(): GuidelineRecord[] {
  return readdirSync(recordsDir).filter(file => file.endsWith(".json")).sort().map(file => {
    const bytes = readFileSync(new URL(file, recordsDir));
    const entry = guidelineSchema.parse(JSON.parse(bytes.toString("utf8")));
    if (file !== entry.slug + ".json") throw new Error("Guideline slug and filename differ: " + file);
    return { entry, bytes };
  });
}
export function readGuidelines(): GuidelineEntry[] {
  return readGuidelineRecords().map(r => r.entry);
}
const digest = z.string().regex(/^[a-f0-9]{64}$/u);
// The owner's yes must be auditable, not merely a matching digest.
const ownerYes = {
  approved: z.iso.date(),
  ownerSaid: z.string().trim().min(1).max(160).regex(/^[^\r\n]+$/u),
};
const publicationSchema = z.strictObject({
  shared: z.strictObject({ fingerprint: digest, ...ownerYes }).optional(),
  entries: z.record(z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u), z.strictObject({ entry: digest, page: digest, ...ownerYes })),
});
export type GuidelinePublication = z.infer<typeof publicationSchema>;
export function readPublication(file: URL = publicationFile): GuidelinePublication {
  return publicationSchema.parse(JSON.parse(readFileSync(file, "utf8")));
}
const sha = (bytes: string | Buffer) => createHash("sha256").update(bytes).digest("hex");
export function guidelineFingerprints(record: GuidelineRecord, shared = guidelineSharedReviewText(), pageText = guidelinePageFingerprintText) {
  return { shared: sha(shared), entry: sha(record.bytes), page: sha(pageText(record.entry)) };
}
// One public set for HTTP and export. Missing, malformed and stale decisions do not
// publish content. A record removal or shared-copy change can never widen the set.
export function publishedGuidelines(pageText = guidelinePageFingerprintText,
  publication = readPublication(), records = readGuidelineRecords(), shared = guidelineSharedReviewText()): GuidelineEntry[] {
  const yes = publicationSchema.parse(publication);
  const sharedMatches = yes.shared?.fingerprint === sha(shared);
  const bySlug = new Map(records.map(r => [r.entry.slug, r]));
  const publicSlugs = new Set<string>();
  for (const [slug, approval] of Object.entries(yes.entries)) {
    const record = bySlug.get(slug);
    if (sharedMatches && record && approval.entry === sha(record.bytes) && approval.page === sha(pageText(record.entry))) {
      publicSlugs.add(slug);
    } else {
      console.error("Atlas guideline approval no longer matches: /atlas/guidelines/" + slug);
    }
  }
  return records.filter(r => publicSlugs.has(r.entry.slug)).map(r => r.entry);
}
