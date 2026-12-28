import { createHash } from "node:crypto";
import pg from "pg";
import { describe, expect, it } from "vitest";
import { PostgresEvidenceRepository } from "@askrigor/evidence-repository";
import { publicDossierOf } from "../apps/research-mcp/src/findings/dossier-publication.js";

// Disposable database from scripts/run-postgres-test-files.sh. All content is synthetic.
const connectionString = process.env.ASKRIGOR_PERSON_PG_URL;
const schema = "living_evidence";
const canary = "SYNTHETIC_PRIVATE_CANARY";

describe.skipIf(connectionString === undefined)("full dossier report SQL projection", () => {
  it("preserves complete reports, leaves legacy copies identical and removes nested unlisted content",
    { timeout: 120_000 }, async () => {
      const db = new pg.Client({ connectionString });
      const repo = new PostgresEvidenceRepository({ connectionString: connectionString!, schema });
      await db.connect();
      try {
        await db.query("DO $$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='askrigor_reader') THEN CREATE ROLE askrigor_reader NOLOGIN; END IF; END $$");
        await repo.migrate();
        const project = async (value: unknown) => (await db.query(
          "SELECT living_evidence.research_dossier_public_projection($1::jsonb) AS projected",
          [JSON.stringify(value)])).rows[0].projected;
        const stored = {
          question: "Synthetic archive query",
          topic: { key: "synthetic-archive", name: "Synthetic archive", related: ["other-topic", "other-topic"] },
          forms: [], searches: [], studies: [], results: [], findings: [], coverage: {}, open_trails: [],
          value: { quick_answer: "Synthetic answer", reason: "Synthetic reason", adds: [] },
          stamp: { saved_at: "2026-01-02T00:00:00Z", askrigor_version: "synthetic", hrp: "synthetic",
            receipts_checked: 0, checks: [], not_checked: [], privacy_reading: "pass", privacy_reader: "own_reader" },
        };
        const legacy = publicDossierOf(stored);
        expect(await project(stored)).toEqual(legacy);
        expect(legacy).not.toHaveProperty("research_report");
        expect(legacy).not.toHaveProperty("dataset_reports");

        const research_report = {
          executive_summary: "Synthetic summary.", methods: ["First method.", "Second method."],
          checks: ["First check."], interpretation: "Synthetic interpretation.", limitations: ["Synthetic limitation."],
          next_steps: ["Synthetic next step."],
          source_refs: [{ kind: "doi", value: "10.1000/synthetic", label: "Invented source", locator: "Appendix" },
            { kind: "doi", value: "10.1000/other", label: "Other invented source" }],
        };
        const source = "print('synthetic demonstration')\n";
        const evidence = {
          family: "nchs_multiple_cause_mortality_public_use", year: 2021, revision_date: "2022-01-01",
          archive_sha256: "a".repeat(64), analysis_script_sha256: createHash("sha256").update(source).digest("hex"),
          analysis: "caller_computed",
          metrics: [
            { residency: "all_occurrences", age_years: null, all_of: [], records_in_scope: 9, matching_records: 9 },
            { residency: "us_residents", age_years: { minimum: 18, maximum: 64 }, records_in_scope: 6,
              matching_records: 2, all_of: [
                { cause_field: "entity_axis", any_of: [{ mode: "exact", code: "Y590" }] },
                { cause_field: "record_axis", any_of: [{ mode: "category", code: "I60" }, { mode: "exact", code: "I676" }] },
              ] },
          ],
        };
        const { analysis_script_sha256: _optionalHash, ...withoutScriptHash } = evidence;
        const dataset_reports = [
          { id: "d1", evidence, reproduction_steps: ["Step one.", "Step two."],
            original_script: { language: "python", filename: "scan.py", source } },
          { id: "d2", evidence: withoutScriptHash, reproduction_steps: ["Other step."] },
        ];
        const complete = { ...stored, research_report, dataset_reports };
        const expected = { ...legacy, research_report, dataset_reports };
        expect(await project(complete)).toEqual(expected);

        // Unlisted nested keys cannot leave the stored dossier.
        const contaminated = JSON.parse(JSON.stringify(complete));
        const report = contaminated.dataset_reports[0];
        for (const object of [contaminated.research_report, contaminated.research_report.source_refs[0],
          report, report.evidence, report.evidence.metrics[1], report.evidence.metrics[1].age_years,
          report.evidence.metrics[1].all_of[1], report.evidence.metrics[1].all_of[1].any_of[1], report.original_script]) {
          object.unlisted = canary;
        }
        expect(await project(contaminated)).toEqual(expected);
        // A key allowlist alone isn't enough: objects and arrays used as scalar values must not leak either.
        contaminated.research_report.executive_summary = { unlisted: canary };
        contaminated.research_report.methods.push({ unlisted: canary });
        contaminated.research_report.source_refs[0].locator = { unlisted: canary };
        report.evidence.metrics[1].age_years.minimum = { unlisted: canary };
        report.evidence.metrics[1].all_of[0].any_of[0].code = { unlisted: canary };
        report.reproduction_steps.push([canary]);
        report.original_script.source = { unlisted: canary };
        expect(JSON.stringify(await project(contaminated))).not.toContain(canary);

        for (const signature of [
          "research_dossier_report_scalars(jsonb,text[],text)", "research_dossier_report_strings(jsonb,text[])",
          "research_dossier_research_report_projection(jsonb)", "research_dossier_dataset_evidence_projection(jsonb)",
          "research_dossier_dataset_report_projection(jsonb)", "research_dossier_public_projection(jsonb)",
        ]) {
          const result = await db.query("SELECT has_function_privilege('askrigor_reader', $1, 'EXECUTE') AS granted",
            [schema + "." + signature]);
          expect(result.rows[0].granted, signature).toBe(false);
        }
        await repo.migrate();
        expect(await project(stored)).toEqual(legacy);
        expect(await project(complete)).toEqual(expected);
        const migrations = await db.query(
          "SELECT migration_id FROM living_evidence.schema_migrations WHERE migration_id = '0091_dossier_report_projection'");
        expect(migrations.rows).toEqual([{ migration_id: "0091_dossier_report_projection" }]);
      } finally {
        await repo.close();
        await db.end();
      }
    });
});
