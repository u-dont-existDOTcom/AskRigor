import { z } from "zod";

import { opensYouTube, withoutFormatCharacters } from "./atlas-shown-text.js";
import { stableJson } from "./hash.js";

export const ATLAS_RECORD_CITATIONS_PER_FINDING = 3;

const field = (max: number) => z.string().trim().min(1).max(max);
const digest = (length: number) => z.string().length(length).regex(/^[a-f0-9]+$/u);

export const atlasRecordCitationSchema = z.object({
  kind: z.enum(["official_report", "book", "archival_record"]),
  identifier: field(200),
  edition_or_version: field(150),
  issuer: field(200).optional(),
  locator: field(250),
  passage: field(500),
  claim: field(500),
}).strict();

const readReceiptSchema = z.object({
  receipt_sha256: digest(64),
  page_digest: digest(16),
  text_digest: digest(32),
}).strict();

/** Record fields are kept verbatim. Named-video consent applies only to the separate signed link. */
export function recordTextNamesYouTube(value: string): boolean {
  const shown = withoutFormatCharacters(value).normalize("NFKC");
  if (/(?:youtube(?:-nocookie)?\.com|youtu\.be|youtube\.googleapis\.com)/iu.test(shown)) return true;
  return (shown.match(/(?:https?:)?\/\/[^\s<>"')]+/giu) ?? []).some(opensYouTube);
}

export const checkedAtlasRecordCitationSchema = atlasRecordCitationSchema.extend({
  evidence: z.discriminatedUnion("passage", [
    z.object({
      passage: z.literal("found"),
      edition_as_stated_on_page: z.boolean(),
      locator_matches_section: z.boolean(),
      receipt: readReceiptSchema,
    }).strict(),
    z.object({
      passage: z.enum(["not_found", "page_changed", "read_not_confirmed"]),
      receipt: readReceiptSchema,
    }).strict(),
    z.object({ passage: z.literal("unread") }).strict(),
  ]),
}).strict().refine((record) => !atlasRecordCitationTexts(record, "").some(([, value]) => recordTextNamesYouTube(value)),
  { message: "Record citations cannot contain YouTube links." });

export const checkedAtlasRecordCitationsSchema = z.array(checkedAtlasRecordCitationSchema)
  .min(1).max(ATLAS_RECORD_CITATIONS_PER_FINDING);
export type AtlasRecordCitation = z.infer<typeof atlasRecordCitationSchema>;
export type CheckedAtlasRecordCitation = z.infer<typeof checkedAtlasRecordCitationSchema>;

/**
 * A recheck is newer than the stored version. Within a submission keep the supplied order.
 * Select before truncating so a reread cannot occupy two slots or displace a matched passage.
 * The receipt and match describe the check, not the identity of the cited passage.
 */
export function recheckedAtlasRecords(
  previous: readonly CheckedAtlasRecordCitation[],
  incoming: readonly CheckedAtlasRecordCitation[],
): CheckedAtlasRecordCitation[] {
  const newestFirst = [...incoming, ...previous];
  const selected: CheckedAtlasRecordCitation[] = [];
  const seen = new Set<string>();
  for (const matched of [true, false]) {
    for (const record of newestFirst) {
      if ((record.evidence.passage === "found") !== matched) continue;
      const { evidence: _check, ...citation } = record;
      const key = stableJson(citation);
      if (seen.has(key)) continue;
      seen.add(key);
      selected.push(record);
      if (selected.length === ATLAS_RECORD_CITATIONS_PER_FINDING) return selected;
    }
  }
  return selected;
}

export function hasReadAtlasRecord(citations: readonly CheckedAtlasRecordCitation[] | undefined): boolean {
  return citations?.some(({ evidence }) => evidence.passage === "found") === true;
}

export function atlasRecordCitationTexts(citation: AtlasRecordCitation, prefix: string): Array<[string, string]> {
  const texts: Array<[string, string]> = [
    [`${prefix}.identifier`, citation.identifier],
    [`${prefix}.edition_or_version`, citation.edition_or_version],
    [`${prefix}.locator`, citation.locator],
    [`${prefix}.passage`, citation.passage],
    [`${prefix}.claim`, citation.claim],
  ];
  if (citation.issuer !== undefined) texts.push([`${prefix}.issuer`, citation.issuer]);
  return texts;
}

export function atlasRecordEvidenceLabel({ evidence }: CheckedAtlasRecordCitation): string {
  switch (evidence.passage) {
    case "found":
      return "Passage found on the page AskRigor read. " +
        (evidence.edition_as_stated_on_page ? "Edition or version as that page states it." : "Edition or version unverified.") +
        " This checks whether the passage was present, not whether it supports the claim.";
    case "not_found":
      return "Quoted by the researcher. AskRigor did not find a whole-line or whole-sentence match on the page it read. Edition or version unverified.";
    case "page_changed":
      return "Quoted by the researcher. The page changed since AskRigor read it. Edition or version unverified.";
    case "read_not_confirmed":
      return "Quoted by the researcher. AskRigor could not confirm the passage on reread. Edition or version unverified.";
    case "unread":
      return "Quoted by the researcher. AskRigor could not read this source. Edition or version unverified.";
  }
}

export function atlasRecordLocatorLabel({ evidence }: CheckedAtlasRecordCitation): string {
  return evidence.passage === "found" && evidence.locator_matches_section
    ? "The location given in the citation matches the page section." : "The researcher supplied the location in the citation.";
}
