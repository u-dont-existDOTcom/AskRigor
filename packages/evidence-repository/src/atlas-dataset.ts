import { z } from "zod";

/**
 * Provenance of a caller-computed, aggregate result. This contract does NOT
 * attest that the archive was downloaded or that the calculation was run.
 * The first adapter uses only public NCHS multiple-cause mortality data.
 * URLs are derived from a closed source family/year; no caller URL is fetched.
 */
const year = z.number().int().min(1999).max(2099);
const date = z.iso.date();
const sha256 = z.string().regex(/^[0-9a-f]{64}$/u);
const count = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);

const ageSchema = z.object({
  minimum: z.number().int().min(0).max(125),
  maximum: z.number().int().min(0).max(125),
}).strict().refine(({ minimum, maximum }) => minimum <= maximum, {
  message: "minimum age must not exceed maximum age",
});

const exactCode = z.object({
  mode: z.literal("exact"),
  code: z.string().regex(/^[A-Z][0-9]{2}[0-9A-Z]?$/u),
}).strict();
const categoryCode = z.object({
  mode: z.literal("category"),
  code: z.string().regex(/^[A-Z][0-9]{2}$/u),
}).strict();
const criterionSchema = z.object({
  cause_field: z.enum(["any_underlying_entity_record", "underlying", "entity_axis", "record_axis"]),
  any_of: z.array(z.discriminatedUnion("mode", [exactCode, categoryCode])).min(1).max(20),
}).strict().superRefine((criterion, context) => {
  const keys = criterion.any_of.map(({ mode, code }) => mode + ":" + code);
  if (new Set(keys).size !== keys.length) {
    context.addIssue({ code: "custom", path: ["any_of"], message: "a code matcher must occur only once" });
  }
});

/** The denominator is the number of records in the scope, not vaccine doses or people at risk. */
export const atlasMortalityAggregateSchema = z.object({
  residency: z.enum(["all_occurrences", "us_residents"]),
  age_years: ageSchema.nullable(),
  // A record must satisfy every criterion, each of which is an OR of code matchers.
  all_of: z.array(criterionSchema).max(10),
  records_in_scope: count,
  matching_records: count,
}).strict().superRefine((metric, context) => {
  if (metric.matching_records > metric.records_in_scope) {
    context.addIssue({ code: "custom", path: ["matching_records"], message: "matches cannot exceed records in scope" });
  }
  if (metric.all_of.length === 0 && metric.matching_records !== metric.records_in_scope) {
    context.addIssue({ code: "custom", path: ["matching_records"], message: "without a code filter all records in scope match" });
  }
});

export const atlasMortalityDatasetSchema = z.object({
  family: z.literal("nchs_multiple_cause_mortality_public_use"),
  year,
  revision_date: date,
  archive_sha256: sha256,
  analysis_script_sha256: sha256.optional(),
  analysis: z.literal("caller_computed"),
  metrics: z.array(atlasMortalityAggregateSchema).min(1).max(40),
}).strict().superRefine((dataset, context) => {
  if (Number(dataset.revision_date.slice(0, 4)) < dataset.year) {
    context.addIssue({ code: "custom", path: ["revision_date"], message: "revision predates mortality year" });
  }
  const byScope = new Map<string, number>();
  for (const [index, metric] of dataset.metrics.entries()) {
    const scope = JSON.stringify([metric.residency, metric.age_years]);
    const previous = byScope.get(scope);
    if (previous !== undefined && previous !== metric.records_in_scope) {
      context.addIssue({ code: "custom", path: ["metrics", index, "records_in_scope"],
        message: "same scope must use the same record denominator" });
    }
    byScope.set(scope, metric.records_in_scope);
  }
});

export type AtlasMortalityDataset = z.infer<typeof atlasMortalityDatasetSchema>;
export type AtlasMortalityAggregate = z.infer<typeof atlasMortalityAggregateSchema>;

/**
 * The canonical public locators for the archive/layout. Never follow these
 * on behalf of arbitrary callers; they are references for a reader.
 */
export function atlasMortalityDatasetLinks(dataset: Pick<AtlasMortalityDataset, "year">) {
  const parsedYear = year.parse(dataset.year);
  return {
    archive: "https://ftp.cdc.gov/pub/Health_Statistics/NCHS/Datasets/DVS/mortality/mort" + parsedYear + "us.zip",
    layout: "https://www.cdc.gov/nchs/data/dvs/multiple-cause-record-layout-" + parsedYear + ".pdf",
  };
}

export const ATLAS_CALLER_DATASET_NOTICE =
  "Caller-computed from a public mortality archive; archive identity and calculation are not independently verified by AskRigor. Counts are certificates, not causal deaths or risks per dose.";
