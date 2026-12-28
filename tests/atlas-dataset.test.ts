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
