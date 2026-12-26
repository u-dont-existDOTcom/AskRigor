import { describe, expect, it } from "vitest";
import { atlasPublishedFindingSchema, atlasResearchSchema } from "@askrigor/evidence-repository";
import { findingsCardDigest, findingsCardFingerprint } from "../apps/research-mcp/src/findings/card.js";
import { cardIssueBody } from "../apps/research-mcp/src/findings/github-findings.js";
import { parseFindingsRecordBody } from "../apps/research-mcp/src/findings/github-findings-review.js";
import { publishedFindingOf } from "../apps/research-mcp/src/atlas/publication.js";
import { recordOf } from "./helpers/atlas-participation-fixture.js";
import { VELMOR_CARD } from "./helpers/atlas-scenario.js";

// This fixture deliberately uses only APIs available at #813, so the exact same test can be copied to
// that detached checkout and run with W72_ROLLBACK_BASELINE=1, without asking a shallow CI clone for Git history.
const precedingBuild = process.env.W72_ROLLBACK_BASELINE === "1";
const official_warnings = { entries: [{ status: "not_looked_for" as const }] };
const original = recordOf(VELMOR_CARD);
const first = original.card.findings[0]!;
const newRecord = { ...original, card: { ...original.card, findings: [
  { ...first, official_warnings }, ...original.card.findings.slice(1),
] } };
newRecord.card_sha256 = findingsCardDigest(newRecord.card);
const metadata = { fingerprint: findingsCardFingerprint(original.card), receipt_sha256: "a".repeat(64), saved_at: original.stamp.saved_at };
const plain = publishedFindingOf(original, 1)!;
const publication = { ...plain, official_warnings };
const baseResearch = { ai_readings: "caller" as const };
const research = { ...baseResearch, official_warnings: { ...official_warnings, reviewer: {read_by: "person" as const, chosen_by: "person" as const} } };

describe("W72 rollback compatibility: exact stored rows, no data rewrite", () => {
  it("reads rows without the field in either build", () => {
    expect(parseFindingsRecordBody(cardIssueBody(original, metadata), "card")).toMatchObject({record: original});
    expect(atlasPublishedFindingSchema.safeParse(plain).success).toBe(true);
    expect(atlasResearchSchema.safeParse(baseResearch).success).toBe(true);
  });

  it("reads or refuses the new field according to the running build", () => {
    const card = parseFindingsRecordBody(cardIssueBody(newRecord, metadata), "card");
    const published = atlasPublishedFindingSchema.safeParse(publication);
    const version = atlasResearchSchema.safeParse(research);
    if (precedingBuild) {
      expect(card).toBe("tampered");
      for (const result of [published, version]) {
        expect(result.success).toBe(false);
        if (result.success) throw new Error("old strict schema read a new field");
        expect(result.error.issues).toContainEqual(expect.objectContaining({ code: "unrecognized_keys", keys: ["official_warnings"] }));
      }
    } else {
      expect(card).toMatchObject({record: newRecord});
      expect(published).toMatchObject({success: true, data: publication});
      expect(version).toMatchObject({success: true, data: research});
    }
  });
});
