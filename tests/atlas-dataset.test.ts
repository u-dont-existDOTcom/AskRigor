import { describe, expect, it } from "vitest";
import {
  atlasMortalityDatasetSchema, atlasMortalityDatasetLinks, ATLAS_CALLER_DATASET_NOTICE,
} from "../packages/evidence-repository/src/atlas-dataset.js";

// Invented fixture counts, dates, hashes and code combination. No live data.
const fixture = () => ({
  family: "nchs_multiple_cause_mortality_public_use",
  year: 2020,
  revision_date: "2022-02-12",
  archive_sha256: "a".repeat(64),
  analysis_script_sha256: "b".repeat(64),
  analysis: "caller_computed",
  metrics: [{
    residency: "us_residents", age_years: { minimum: 25, maximum: 60 },
    all_of: [{
      cause_field: "any_underlying_entity_record",
      any_of: [{ mode: "exact", code: "A123" }],
    }, {
      cause_field: "underlying",
      any_of: [{ mode: "category", code: "B23" }, { mode: "exact", code: "C456" }],
    }],
    records_in_scope: 1000, matching_records: 2,
  }],
});

describe("typed public mortality archive provenance", () => {
  it("admits only aggregate queries with caller-computed provenance and derives source links", () => {
    const result = atlasMortalityDatasetSchema.parse(fixture());
    expect(result.metrics[0]?.matching_records).toBe(2);
    expect(atlasMortalityDatasetLinks(result)).toEqual({
      archive: "https://ftp.cdc.gov/pub/Health_Statistics/NCHS/Datasets/DVS/mortality/mort2020us.zip",
      layout: "https://www.cdc.gov/nchs/data/dvs/multiple-cause-record-layout-2020.pdf",
    });
    expect(ATLAS_CALLER_DATASET_NOTICE).toContain("not independently verified");
    expect(ATLAS_CALLER_DATASET_NOTICE).toContain("not causal deaths");
  });

  it("refuses arbitrary URLs, asserted verification, malformed hashes, and personal metadata", () => {
    for (const bad of [
      { ...fixture(), source_url: "http://127.0.0.1/private" },
      { ...fixture(), analysis: "server_verified" },
      { ...fixture(), archive_sha256: "not-a-sha256" },
      { ...fixture(), contributor: "invented personal identifier" },
      { ...fixture(), revision_date: "20220212" },
      { ...fixture(), year: "2020" },
    ]) expect(atlasMortalityDatasetSchema.safeParse(bad).success).toBe(false);
    expect(() => atlasMortalityDatasetLinks({ year: 42 })).toThrow();
  });

  it("rejects impossible counts, inconsistent denominators, invalid code and scope shapes", () => {
    const input = fixture();
    const row = input.metrics[0]!;
    for (const badRow of [
      { ...row, matching_records: 1001 },
      { ...row, matching_records: -1 },
      { ...row, all_of: [] },
      { ...row, age_years: { minimum: 60, maximum: 25 } },
      { ...row, all_of: [{ cause_field: "underlying", any_of: [{ mode: "category", code: "B234" }] }] },
      { ...row, all_of: [{ cause_field: "underlying", any_of: [{ mode: "exact", code: "secret-data" }] }] },
      { ...row, person_id: "synthetic-id" },
    ]) expect(atlasMortalityDatasetSchema.safeParse({ ...input, metrics: [badRow] }).success).toBe(false);
    expect(atlasMortalityDatasetSchema.safeParse({ ...input, metrics: [row, { ...row, records_in_scope: 999 }] }).success).toBe(false);
  });
});

import { findingsCardDigest, laterFindingsCardSchema, withoutYouTubeData } from "../apps/research-mcp/src/findings/card.js";
import { researchBehindProblems, type ResearchBehindContext } from "../apps/research-mcp/src/findings/research-behind.js";
import { publishedFindingOf } from "../apps/research-mcp/src/atlas/publication.js";
import type { FindingsRecord } from "../apps/research-mcp/src/findings/service.js";

const syntheticCard = () => laterFindingsCardSchema.parse({
  question: "How many records matched the code combination?",
  usual_answer: "The archive requires a calculation.",
  public_value: { scope: "public", who_else: "Mortality researchers", what_it_changes: "Shows the scope of the coding result." },
  topic: { key: "record-coding", label: "Record coding" },
  findings: [{
    claim: "The synthetic archive contains two matching certificates.",
    answer_quote: "The synthetic archive contains two matching certificates.",
    certainty: "low", applies_to: "The specified archive and age range",
    why_not_usual: "The aggregate requires filtering the archive.",
    what_would_change_it: "An independent rerun.", kind: "correction",
    subject: "Certificate coding", subject_type: "test", direction: "descriptive",
    tags: [], sources: [], dataset_evidence: fixture(),
  }],
});
const researchBehindContext: ResearchBehindContext = {
  sameSource: (a, b) => a === b, keySource: () => false,
  threadRead: () => false, comparableThread: (url) => url, threadCapacity: () => undefined,
  literatureSearched: () => false, zeroResultSearch: () => false,
  datasetLinksShown: () => true,
};

describe("dataset finding carrier and admission boundary", () => {
  it("preserves the dataset in the card and binds it to the checked digest", () => {
    const card = syntheticCard();
    expect(researchBehindProblems(card, researchBehindContext)).toEqual([]);
    const stored = withoutYouTubeData(card).card;
    expect(stored.findings[0]?.dataset_evidence).toEqual(card.findings[0]?.dataset_evidence);
    expect(stored.findings[0]?.verified_bases).toBeUndefined();
    const changed = structuredClone(card);
    changed.findings[0]!.dataset_evidence!.metrics[0]!.matching_records = 3;
    expect(findingsCardDigest(changed)).not.toBe(findingsCardDigest(card));
  });

  it("requires the declarations and refuses mixing study, forum, and dataset evidence", () => {
    const card = syntheticCard();
    expect(researchBehindProblems(card, { ...researchBehindContext, datasetLinksShown: () => false }))
      .toEqual([expect.stringContaining("both archive and record layout links")]);
    for (const patch of [
      { sources: ["10.0000/synthetic"] }, { certainty: "high" as const },
      { direction: "harm" as const }, { tags: ["full_text_read" as const] },
      { draws_on_youtube_comments: true }, { named_videos: ["https://www.youtube.com/watch?v=aaaaaaaaaaa"] },
    ]) {
      const changed = { ...card, findings: [{ ...card.findings[0]!, ...patch }] };
      expect(researchBehindProblems(changed, researchBehindContext)).toContainEqual(expect.stringContaining("separate low-certainty"));
    }
    const { dataset_evidence: _dataset, ...finding } = card.findings[0]!;
    expect(researchBehindProblems({ findings: [finding] }, researchBehindContext))
      .toContainEqual(expect.stringContaining("sources is empty"));
  });

  it("does not silently publish a source-free claim while the public renderer is absent", () => {
    const card = syntheticCard();
    const record = {
      schema: "askrigor.findings-card.v1", card: withoutYouTubeData(card).card,
      card_sha256: findingsCardDigest(card),
      stamp: { saved_at: "2026-12-28T00:00:00Z", askrigor_version: "fixture" },
    } as FindingsRecord;
    expect(publishedFindingOf(record, 1)).toBeUndefined();
  });
});
