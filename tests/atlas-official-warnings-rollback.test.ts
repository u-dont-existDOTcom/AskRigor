import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { storedResearchResult } from "../packages/evidence-repository/src/research-stored-result.js";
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

// W150: rehearse a return to the exact fifth build against the same stored bytes.
// The pull-request workflow already fetches this exact base; no external service is used.
const W150_BASE = "31b9ccfb64c6a3f13167b400be4c2025a22d1cab";
it.runIf(process.env.ASKRIGOR_EXPLORER_BASE === W150_BASE)("W150 exact #855 rollback: warning row and stored figure", async () => {
  const dir = mkdtempSync(resolve(".w150-rollback-"));
  try {
    const archive = join(dir, "base.tar");
    execFileSync("git", ["archive", "--output", archive, W150_BASE, "apps/research-mcp", "packages", "protocols", "tsconfig.base.json"]);
    execFileSync("tar", ["-xf", archive, "-C", dir]);
    const oldPublish: typeof import("../packages/evidence-repository/src/atlas-publications.js") =
      await import(/* @vite-ignore */ join(dir, "packages/evidence-repository/src/atlas-publications.ts"));
    const oldResearch: typeof import("../packages/evidence-repository/src/atlas-findings.js") =
      await import(/* @vite-ignore */ join(dir, "packages/evidence-repository/src/atlas-findings.ts"));
    const oldReview: typeof import("../apps/research-mcp/src/findings/github-findings-review.js") =
      await import(/* @vite-ignore */ join(dir, "apps/research-mcp/src/findings/github-findings-review.ts"));
    const oldStore: typeof import("../packages/evidence-repository/src/research-stored-result.js") =
      await import(/* @vite-ignore */ join(dir, "packages/evidence-repository/src/research-stored-result.ts"));
    const cardBytes = cardIssueBody(newRecord, metadata);
    expect(oldReview.parseFindingsRecordBody(cardIssueBody(original, metadata), "card")).toMatchObject({record: original});
    expect(oldReview.parseFindingsRecordBody(cardBytes, "card")).toBe("tampered");
    expect(oldPublish.atlasPublishedFindingSchema.safeParse(plain).success).toBe(true);
    expect(oldResearch.atlasResearchSchema.safeParse(baseResearch).success).toBe(true);
    for (const rejected of [oldPublish.atlasPublishedFindingSchema.safeParse(publication), oldResearch.atlasResearchSchema.safeParse(research)]) {
      expect(rejected.success).toBe(false);
      if (!rejected.success) expect(rejected.error.issues).toContainEqual(expect.objectContaining({ code: "unrecognized_keys", keys: ["official_warnings"] }));
    }
    expect(parseFindingsRecordBody(cardBytes, "card")).toMatchObject({record:newRecord});
    expect(atlasPublishedFindingSchema.safeParse(publication).success).toBe(true);
    expect(atlasResearchSchema.safeParse(research).success).toBe(true);
    const pixels = Buffer.from("synthetic W150 rollback picture").toString("base64");
    const saved = storedResearchResult("validate_study_method_audit", {
      isError:false, structuredContent:{status:"visual_inspection_required"},
      content:[{type:"text",text:"Figure retrieved but not inspected."},{type:"image",mimeType:"image/png",data:pixels}]
    });
    const bytes = JSON.stringify(saved);
    expect(bytes).not.toContain(pixels);
    expect(bytes).toContain("image omitted");
    expect(oldStore.storedResearchResult("validate_study_method_audit", JSON.parse(bytes))).toEqual(saved);
    expect(JSON.stringify(saved)).toBe(bytes);
    console.log("W150_ROLLBACK old warning card/publication/version refused; field-absent rows and saved figure placeholder read; restored reader accepts unchanged warning rows.");
  } finally { rmSync(dir, { recursive:true, force:true }); }
}, 30_000);
