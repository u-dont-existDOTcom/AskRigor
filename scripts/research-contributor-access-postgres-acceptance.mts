import { verifyResearchRecordSpeed } from "./research-record-speed-acceptance.mts";
import { verifyLargeRecordDeletion } from "./research-record-large-deletion-acceptance.mts";
import { verifyResearchRecord } from "./research-record-postgres-acceptance.mts";
import { readMaintainerSnapshot } from "./read-research-error-log-maintainer.mts";
import { printResearchLogs } from "./read-research-error-log.mts";
import { rejects, deepStrictEqual, throws } from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createManageResearchAccessHandler, manageResearchAccessInputSchema, manageResearchAccessRuntimeOutputSchema } from "../apps/research-mcp/src/research-contributor-access-tool.js";
import { withLaterInputs } from "../apps/research-mcp/src/later-inputs.js";
import { SharedAnswerVault } from "../apps/research-mcp/src/shared-answers.js";
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";

import { Pool, type PoolClient } from "pg";

import {
  ATLAS_PUBLICATION_SCHEMA,
  ATLAS_PUBLICATION_SCHEMA_V2,
  ATLAS_PUBLICATION_SCHEMA_V3,
  AtlasFindingPromotionRunner,
  AtlasNewsError,
  AtlasParticipationError,
  AtlasPublicationError,
  AtlasReviewError,
  AtlasWriteConflict,
  atlasTopicReviewSha256,
  PostgresAtlasModerationStore,
  PostgresAtlasNewsStore,
  PostgresAtlasPageSource,
  PostgresAtlasParticipationStore,
  PostgresAtlasPlacementStore,
  PostgresAtlasClassificationStore,
  PostgresAtlasPromotionStore,
  PostgresAtlasPublicationStore,
  PostgresAtlasReader,
  PostgresAtlasReviewStore,
  PostgresAtlasWriter,
  PostgresEvidenceRepository,
  PostgresHeldYouTubeFindingsStore,
  PostgresResearchContributorAccessStore,
  PostgresResearchCallRecordStore,
  PostgresResearchErrorLogStore,
  PostgresResearchFullCallLogStore,
  FULL_CALL_LOG_DEV_DAILY_CALLS,
  FULL_CALL_LOG_OPT_IN_DAILY_CALLS,
  FULL_CALL_LOG_PAYLOAD_BYTES,
  SIGN_IN_REFUSALS,
  type ResearchFullCallLogEntry,
  PostgresResearchUserCounts,
  PostgresTermsPageAnswerStore,
  PostgresResearchDossierEraser,
  PostgresResearchDossierStore,
  RESEARCH_CALL_RECORD_RETENTION_MS,
  RESEARCH_ERROR_LOG_RETENTION_MS,
  PostgresResearchContributionPromotionRunner,
  PostgresResearchContributionReviewStore,
  RESEARCH_MAP_CONSENT,
  RESEARCH_USE_NOTICE_VERSION,
  ResearchContributionRejectedError,
  ResearchContributionReviewService,
  ResearchContributorAccessService,
  researchAccountReference,
  atlasCommenterMarker,
  atlasCommenterTag,
  atlasCurrentLabels,
  atlasSessionKeyHash,
  deterministicUuid,
  prepareAtlasFindingIntent,
  prepareResearchContributionProposal,
  stableJson,
  type AtlasCardDecision,
  type AtlasCardItemKind,
  type AtlasFindingIntent,
  type AtlasFindingPromotionRun,
  type AtlasIntentView,
  type AtlasPageReads,
  type AtlasNewsDayCommit,
  type AtlasPublicationDraft,
  type AtlasPublishedFinding,
  type ContributionPrivacyBoundary,
  type HeldYouTubeFindingContent,
  type LivingEvidenceContribution,
  type ResearchErrorLogEntry,
} from "../packages/evidence-repository/src/index.js";
import { prepareResearchRecordBackfill, backfillResearchRecord } from "../packages/evidence-repository/src/research-record-backfill.js";
import { atlasReportTextOf } from "../packages/evidence-repository/src/atlas-reports.js";
import { ATLAS_GLANCE_PAGE_SQL, atlasGlanceRowOf, type AtlasGlanceRowRecord } from "../packages/evidence-repository/src/atlas-glance.js";
import { readAtlasStateWith } from "../packages/evidence-repository/src/atlas-postgres.js";
import { buildStagedAnalysis } from "../apps/research-mcp/src/analysis-staging.js";
import { NOT_CHECKED_LABEL, loadAtlasFinding, loadAtlasHome } from "../apps/research-mcp/src/atlas/page-data.js";
import { atlasPageProblems, escapeHtml, renderAtlasFinding, renderAtlasHome } from "../apps/research-mcp/src/atlas/pages.js";
import { personSentenceKey } from "../apps/research-mcp/src/atlas/person-claims.js";
import { participantKeyFor } from "../apps/research-mcp/src/atlas/participation.js";
import { AtlasPlacementReview } from "../apps/research-mcp/src/atlas/placement-review.js";
import { validateStudyMethodAudit } from "../apps/research-mcp/src/index.js";
import {
  livingEvidenceFixture,
  researchFrontierFixture,
  reusableStudyAuditFixture,
} from "./living-evidence-task-acceptance.mts";

const SCHEMA = "living_evidence";
const NOW = "2026-09-01T02:00:00.000Z";
const FREE_SUBJECT = "auth0|synthetic-postgres-free-user";
const PAID_SUBJECT = "auth0|synthetic-postgres-paid-user";
const REVIEW_SUBJECT = "auth0|synthetic-postgres-review-user";
const EARLIER_NOTICES = [
  "free-contributor-v1-2026-09-01",
  "free-contributor-v2-2026-09-30",
  "free-contributor-v3-2026-10-22",
  "free-contributor-v4-2026-10-25",
  "free-contributor-v5-2026-11-05",
] as const;
const IDENTITY_SECRET = new TextEncoder().encode(
  "synthetic-postgres-identity-secret-at-least-thirty-two-bytes",
);
const PRIVACY_BOUNDARY: ContributionPrivacyBoundary = {
  rawChatPersisted: false,
  promptPersisted: false,
  accountIdentityInPayload: false,
  privateHealthNarrativePersisted: false,
  uploadContentPersisted: false,
  rawSourceContentPersisted: false,
  rawProviderResponsePersisted: false,
  communityDataPersisted: false,
};

async function main(): Promise<void> {
  const phase = process.argv[2];
  const adminUrl = requiredEnv("DATABASE_URL");
  if (phase === "migrate") {
    const repository = new PostgresEvidenceRepository({
      connectionString: adminUrl,
      schema: SCHEMA,
    });
    try {
      await repository.migrate();
    } finally {
      await repository.close();
    }
    process.stdout.write(`${JSON.stringify({
      status: "PASS",
      phase: "migrate",
      schema: SCHEMA,
      migration: "0023_research_findings_save_switch",
    })}\n`);
    return;
  }
  if (phase !== "verify") {
    throw new Error("EXPECTED_PHASE_MIGRATE_OR_VERIFY");
  }
  await verify(
    adminUrl,
    requiredEnv("ASKRIGOR_RESEARCH_ACCESS_DATABASE_URL"),
    requiredEnv("ASKRIGOR_RESEARCH_REVIEW_DATABASE_URL"),
    requiredEnv("ASKRIGOR_LIVING_EVIDENCE_READER_DATABASE_URL"),
    requiredEnv("ASKRIGOR_ERROR_LOG_MAINTAINER_DATABASE_URL"),
  );
}

/** Install the exact 588205b5850055bfd03238acc7736fb09412add3 migration list, including 0083 and 0086,
 * in a disposable schema with existing findings. Run the real candidate migrator twice. */
export async function verifyLateAtlasMigrations(adminUrl: string, admin: Pool, checks: string[], live63 = false): Promise<void> {
  const schema = `atlas_reader_upgrade_${process.pid}`;
  const mainIds = [
    "0001_living_evidence", "0002_research_frontier", "0003_community_forum_synthetic_lab",
    "0004_community_forum_composer_frontier_queues", "0005_community_forum_hostile_lifecycle_research", "0006_community_forum_closed_loop_hostile",
    "0007_community_forum_privacy_provenance_matrix", "0008_public_evidence_gap_intake", "0009_research_contributor_access",
    "0010_research_contribution_review", "0011_research_use_notice_v2", "0012_research_contribution_merging",
    "0013_research_plain_answer_note", "0014_research_map_consent", "0015_research_detailed_lesson_reports",
    "0016_research_use_notice_v3", "0017_atlas_findings", "0018_atlas_card_fields",
    "0019_held_youtube_findings", "0020_research_use_notice_v4", "0021_atlas_publications",
    "0022_atlas_votes_comments", "0023_research_findings_save_switch", "0024_atlas_kept_for_research",
    "0025_atlas_placements", "0026_atlas_reports", "0027_atlas_glance_rows",
    "0028_research_use_notice_v5", "0029_atlas_research_behind", "0030_atlas_challenges",
    "0031_research_notice_acceptance", "0032_research_call_record", "0033_research_steering",
    "0034_research_call_record_plan_next", "0035_research_menu_learning", "0036_research_use_notice_v6",
    "0037_research_dossiers", "0038_research_proposal_idempotency_index", "0039_gemini_oauth_store",
    "0040_research_dossier_publications", "0041_atlas_show_saved_findings", "0042_atlas_person_readings",
    "0043_atlas_news_items", "0044_research_notice_sign_in_page", "0045_research_error_log",
    "0046_research_review_identity_index", "0047_atlas_publication_topics", "0048_atlas_caller_topic_review",
    "0049_atlas_reviewed_duplicate", "0053_research_sign_in_diagnostics", "0054_research_full_call_log",
    "0055_research_record", "0056_research_call_record_insertion_order", "0057_research_save_lock_wait",
    "0058_research_record_pending_marker", "0060_atlas_reviewed_duplicate_hash", "0062_lean_chatgpt_log_route",
    "0068_owner_dossier_publication", "0071_dossier_privacy_marks", "0072_zero_record_search",
    "0078_dossier_reader", "0082_research_record_deletion_speed", "0083_atlas_claim_sources", "0086_atlas_queue_dependencies",
  ];
  if (live63) mainIds.splice(mainIds.indexOf("0083_atlas_claim_sources"), 1);
  assert(mainIds.length === (live63 ? 63 : 64), "W142_BASE_LEDGER_COUNT");
  const lateIds = [...(live63 ? ["0083_atlas_claim_sources"] : []), "0087_account_preferences",
    "0088_atlas_research_requests", "0063_research_privacy", "0069_conversation_learning",
    "0052_atlas_also_in", "0079_atlas_classification", "0080_atlas_topic_tags",
    "0081_atlas_report_glance_reader_places", "0089_atlas_traditions", "0090_withdrawal_receipt_counts"];
  const repository = new PostgresEvidenceRepository({ connectionString: adminUrl, schema });
  const client = await admin.connect();
  const ledger = async () => (await client.query(`SELECT migration_id, migration_sha256, applied_at::text
    FROM ${schema}.schema_migrations ORDER BY migration_id`)).rows;
  const homes = async () => (await client.query(`SELECT * FROM ${schema}.atlas_placements ORDER BY item_number`)).rows;
  const placementView = async () => (await client.query(`SELECT * FROM ${schema}.atlas_placements_with_also_in ORDER BY item_number`)).rows;
  const definitions = async () => (await client.query(`SELECT pg_get_viewdef('${schema}.atlas_placements_with_also_in'::regclass) AS view,
    pg_get_functiondef('${schema}.set_atlas_placements_with_also_in(jsonb,timestamptz)'::regprocedure) AS setter,
    pg_get_functiondef('${schema}.inspect_atlas_placements_with_also_in()'::regprocedure) AS inspector,
    (SELECT pg_get_triggerdef(oid) FROM pg_trigger WHERE tgrelid = '${schema}.atlas_placements'::regclass
       AND tgname = 'atlas_home_claims_its_place') AS trigger`)).rows;
  // Compare every old table's rows with its original columns, even where a migration adds nullable columns.
  const columns = async () => (await client.query<{ table_name: string; columns: string[] }>(
    `SELECT c.table_name, array_agg(c.column_name::text ORDER BY c.ordinal_position) AS columns
       FROM information_schema.columns c JOIN information_schema.tables t USING (table_catalog, table_schema, table_name)
      WHERE c.table_schema=$1 AND t.table_type='BASE TABLE' AND c.table_name<>'schema_migrations'
      GROUP BY c.table_name ORDER BY c.table_name`, [schema])).rows;
  const quote = (name: string) => '"' + name.replaceAll('"', '""') + '"';
  const snapshot = async (tables: Awaited<ReturnType<typeof columns>>) => {
    const rows = [];
    for (const table of tables) {
      const result = await client.query(`SELECT to_jsonb(prior) AS row FROM
        (SELECT ${table.columns.map(quote).join(",")} FROM ${schema}.${quote(table.table_name)}) prior
        ORDER BY to_jsonb(prior)::text`);
      rows.push([table.table_name, result.rows]);
    }
    return rows;
  };
  const publications = new PostgresAtlasPublicationStore({ connectionString: adminUrl, schema });
  const review = new PostgresAtlasReviewStore({ connectionString: adminUrl, schema });
  const runner = new AtlasFindingPromotionRunner(new PostgresAtlasPromotionStore({ connectionString: adminUrl, schema }));
  let created = false;
  try {
    // No existing schema is reused. Mirror #813's SQL+ledger order and its 0055 historical import in the empty fixture.
    await client.query(`CREATE SCHEMA ${schema}`);
    created = true;
    await client.query("BEGIN");
    for (const id of mainIds) {
      const sql = await readFile(new URL(`../packages/evidence-repository/migrations/${id}.sql`, import.meta.url), "utf8");
      const hash = createHash("sha256").update(sql).digest("hex");
      await client.query(sql.replaceAll("__SCHEMA__", schema));
      if (id === "0055_research_record") {
        await prepareResearchRecordBackfill(client, hash, {});
        await client.query("COMMIT");
        await backfillResearchRecord(client, {});
      }
      await client.query(`INSERT INTO ${schema}.schema_migrations (migration_id, migration_sha256) VALUES ($1,$2)`, [id, hash]);
    }
    await client.query("COMMIT");
    const before = await ledger();
    assert(isDeepStrictEqual(before.map(({ migration_id }) => migration_id), mainIds) &&
      before.at(-1)?.migration_id === "0086_atlas_queue_dependencies", "ATLAS_READER_0086_BASE_LEDGER");
    assert((await client.query(`SELECT to_regclass('${schema}.atlas_also_in') AS placement,
      to_regclass('${schema}.atlas_classifications') AS classification,
      to_regclass('${schema}.atlas_topic_tag_overrides') AS tags,
      to_regclass('${schema}.atlas_report_reader_places') AS report_places`)).rows
      .every(row => Object.values(row).every(value => value === null)), "ATLAS_READER_LATE_MIGRATIONS_ALREADY_INSTALLED");
    const at = "2026-12-25T00:00:00.000Z";
    const card = 9201, cardSha256 = atlasCardSha256(card);
    const findings = ["Invented zentarine changes a fictional symptom.", "Invented Velmor Example sells an invented product."];
    const pubs = await publications.publish({ cardNumber: card, cardSha256, revive: false, publishedAt: at,
      findings: findings.map((claim, i) => ({ findingNumber: i + 1, state: "unreviewed", atlasNumber: null,
        heldBecause: null, published: { schema: ATLAS_PUBLICATION_SCHEMA, topic: ATLAS_TOPIC, claim, certainty: "low",
          applies_to: "Invented participants", kind: null, subject: null, subject_type: null, direction: null,
          numbers: null, searches: null, sources: ["10.0000/synthetic-late-reader"],
          why_not_usual: "Invented result.", what_would_change_it: "An invented trial.",
          verified_bases: [], saved_on: at.slice(0, 10), askrigor_version: "0.1.0" } })) });
    assert(pubs.length === 2, "ATLAS_READER_BASE_PUBLICATIONS");
    const prepared = prepareAtlasFindingIntent(atlasAccept({ wording: findings[0]!, bases: ["full_text_audit"],
      sources: [atlasSource("10.0000/synthetic-late-reader", at)] }));
    const decision = await review.decide({ reviewerRole: "primary", cardNumber: card, itemKind: "finding",
      itemNumber: 1, decision: "accepted", cardSha256,
      ownerReason: null, decidedAt: at, recheckedPublicNumber: null,
      intent: { intentId: deterministicUuid("synthetic-late-reader"), ...prepared } });
    assert(decision.publicNumber !== null, "ATLAS_READER_BASE_ACCEPT");
    const promoted = await runner.promoteAccepted();
    assert(promoted.result.status === "promoted" && promoted.failed.length === 0, "ATLAS_READER_BASE_PROMOTION");
    await publications.decide({ cardNumber: card, findingNumber: 1, state: "accepted",
      atlasNumber: decision.publicNumber!, decidedAt: at });
    const publication = pubs[1]!.publicationNumber;
    const key = personSentenceKey(findings[1]!);
    const digest = atlasHex("synthetic-late-reader-reading");
    const evidence = atlasHex("synthetic-late-reader-evidence");
    const names = ["velmor example"];
    const reading = { key, evidence, label: "organization", kind: "other", origin: null, backing: null,
      support: "none", everyClaimSupported: false, favourable: false, privateIndividual: false,
      repeats: null, foldedNames: names };
    await client.query(`SELECT ${schema}.save_atlas_person_reading('publication',$1,$2,$3::jsonb,'synthetic',$4)`,
      [publication, digest, JSON.stringify([reading]), at]);
    const sources = [{ name: "the company's own page", link: "https://example.test/invented-declaration" }];
    const details = [{ place: "Invented declaration", words: findings[1]!, part: findings[1]! }];
    const claimRecords = async () => (await client.query(`SELECT * FROM ${schema}.list_atlas_claim_sources()`)).rows;
    if (!live63) {
      const record = await client.query<{ outcome: string }>(
        `SELECT ${schema}.record_atlas_claim_source($1,$2,$3,$4,$5,$6::text[],$7,$8::jsonb,$9::jsonb,$10) AS outcome`,
        [publication, key, digest, "organization", "other", names, evidence, JSON.stringify(sources), JSON.stringify(details), at]);
      assert(record.rows[0]?.outcome === "recorded", "ATLAS_READER_BASE_CLAIM_SOURCE_NOT_RECORDED");
    }
    const oldClaim = live63 ? [] : await claimRecords();
    if (!live63) assert(oldClaim.length === 1 && oldClaim[0]?.ended_at === null &&
      isDeepStrictEqual(oldClaim[0]?.sources, sources) && isDeepStrictEqual(oldClaim[0]?.details, details),
      "ATLAS_READER_BASE_CLAIM_SOURCE_MISSING");
    // An existing, invented home saved by the old image must remain unchanged during the upgrade.
    const item = pubs[0]!.publicationNumber;
    await client.query(`SELECT ${schema}.set_atlas_placements($1::jsonb,$2::timestamptz)`,
      [JSON.stringify([{ item, category: "health", subcategory: "sleep" }]), at]);
    const oldHomes = await homes();
    assert(oldHomes.length === 1, "ATLAS_0052_PREEXISTING_HOME");
    const oldColumns = await columns();
    const oldRows = await snapshot(oldColumns);
    // W142: the new server with the preceding database and reader layout off. The reader's
    // optional tag sidecar must not turn a previously readable safety record into a SQL error.
    if (!live63) {
      const oldSource = new PostgresAtlasPageSource({ connectionString: adminUrl, schema, personClaimsSince: "2026-12-26T00:00:00Z" });
      try {
        const read = await oldSource.read(async reads => reads.personClaims!.readReadings([publication]));
        assert(read.length === 1 && read[0]?.tagReading === undefined && read[0]?.combinedAttemptDigest === undefined,
          "W142_OLD_DB_PERSON_READING");
        assert((await loadAtlasFinding(oldSource, item)) !== undefined, "W142_OLD_DB_DEFAULT_PAGE");
        checks.push("w142_new_reader_reads_old_813_database_with_reader_pages_off");
      } finally { await oldSource.close(); }
    }
    await repository.migrate();
    const upgraded = await ledger();
    assert(isDeepStrictEqual(upgraded.filter(({ migration_id }) => !lateIds.includes(migration_id)), before),
      "ATLAS_READER_0086_BASE_LEDGER_CHANGED");
    const added = upgraded.filter(({ migration_id }) => !mainIds.includes(migration_id));
    assert(isDeepStrictEqual(added.map(({ migration_id }) => migration_id), [...lateIds].sort()),
      "ATLAS_READER_LATE_LEDGER_MISMATCH");
    const appliedOrder = (await client.query<{migration_id: string}>(`SELECT migration_id FROM ${schema}.schema_migrations ORDER BY applied_at, migration_id`)).rows.map(({migration_id}) => migration_id);
    assert(isDeepStrictEqual(appliedOrder, [...mainIds, ...lateIds]), "W142_ACCEPTED_MIGRATION_ORDER");
    for (const row of added) {
      const sql = await readFile(new URL(`../packages/evidence-repository/migrations/${row.migration_id}.sql`, import.meta.url), "utf8");
      assert(row.migration_sha256 === createHash("sha256").update(sql).digest("hex"), "ATLAS_READER_LATE_LEDGER_DIGEST");
    }
    assert(isDeepStrictEqual(await snapshot(oldColumns), oldRows), "ATLAS_READER_OLD_ROWS_CHANGED");
    assert(isDeepStrictEqual(await claimRecords(), oldClaim), "ATLAS_READER_OLD_CLAIM_SOURCE_CHANGED");
    assert((await client.query(`SELECT topic_tag_reading, combined_attempt_digest FROM ${schema}.atlas_person_readings`)).rows
      .every(row => row.topic_tag_reading === null && row.combined_attempt_digest === null), "ATLAS_READER_OLD_READING_TAGS_ADDED");
    assert(isDeepStrictEqual(await homes(), oldHomes) && (await placementView())[0]?.also_in.length === 0,
      "ATLAS_0052_EXISTING_HOME_CHANGED");
    await client.query(`SELECT ${schema}.set_atlas_placements_with_also_in($1::jsonb,$2::timestamptz)`,
      [JSON.stringify([{ item, category: "health", subcategory: "sleep", also_in: [
        { category: "health", subcategory: "vaccines" }, { category: "society-and-history", subcategory: "society-and-history" },
      ] }]), at]);
    const saved = await placementView();
    assert(saved.length === 1 && saved[0]?.also_in.length === 2, "ATLAS_0052_SECONDARIES_NOT_SAVED");
    const layout = await definitions();
    const upgradedColumns = await columns();
    const upgradedRows = await snapshot(upgradedColumns);
    await repository.migrate();
    assert(isDeepStrictEqual(await ledger(), upgraded) && isDeepStrictEqual(await placementView(), saved) &&
      isDeepStrictEqual(await homes(), oldHomes) && isDeepStrictEqual(await definitions(), layout) &&
      isDeepStrictEqual(await snapshot(upgradedColumns), upgradedRows) &&
      isDeepStrictEqual(await claimRecords(), oldClaim), "ATLAS_0052_SECOND_RUN_CHANGED_STATE");
    checks.push("atlas_0052_0079_0080_0081_apply_after_0083_0086_and_replay_preserves_claim_source_all_existing_rows_ledger_homes_and_definitions_" + (live63 ? "live63" : "813_64"));
    if (!live63) {
      // Replay the exact #813 SQL/ledger order, with synthetic rows in each new data family.
      // The old installation calculates the exact same hashes and reruns installed SQL on start;
      // no new migrations are removed and the later runner has to restore its own definitions.
      const actor = "e".repeat(64), other = "f".repeat(64);
      await client.query(`INSERT INTO ${schema}.account_preferences VALUES ($1,$2,$3::jsonb)`, [actor,
        deterministicUuid("w142-rollback-preferences"), JSON.stringify({terms:"plain",length:"standard",layout:"automatic",subjects:{statistics:["median"]}})]);
      const rr = (await client.query<{number:string}>(`INSERT INTO ${schema}.atlas_research_requests(author_key,title_key,proposal,created_at)
        VALUES($1,$2,$3::jsonb,$4) RETURNING number`,[actor,atlasHex("w142-request"),JSON.stringify({question:"Synthetic request"}),at])).rows[0]!.number;
      await client.query(`INSERT INTO ${schema}.atlas_research_request_votes VALUES ($1,$2)`,[rr,other]);
      const comment = (await client.query<{number:string}>(`INSERT INTO ${schema}.atlas_research_request_comments(request_number,participant_key,body,created_at)
        VALUES ($1,$2,'Synthetic comment',$3) RETURNING number`,[rr,actor,at])).rows[0]!.number;
      await client.query(`INSERT INTO ${schema}.atlas_research_request_flags VALUES ($1,$2)`,[comment,other]);
      const progress = (await client.query<{number:string}>(`INSERT INTO ${schema}.atlas_research_request_progress(request_number,participant_key,stage,body,updated_at)
        VALUES($1,$2,'in_progress','Synthetic progress',$3) RETURNING number`,[rr,actor,at])).rows[0]!.number;
      await client.query(`INSERT INTO ${schema}.atlas_research_request_progress_flags VALUES ($1,$2)`,[progress,other]);
      await client.query(`INSERT INTO ${schema}.atlas_research_request_spent VALUES ($1,$2)`,[atlasHex("w142-spent"),at]);
      await client.query(`INSERT INTO ${schema}.atlas_research_request_offers(actor_key,title_key,proposal_key,offered_at)
        VALUES ($1,$2,$3,$4)`,[actor,atlasHex("w142-request"),atlasHex("w142-proposal"),at]);
      await client.query(`INSERT INTO ${schema}.atlas_research_request_submissions VALUES ($1,$2)`,[actor,at]);
      await client.query(`INSERT INTO ${schema}.follow_up_signals(gap,effect) VALUES (1,1)`);
      await client.query(`INSERT INTO ${schema}.follow_up_rule_details(gap,effect,rule_name,reason) VALUES (1,1,'no_rule',1)`);
      await client.query(`INSERT INTO ${schema}.atlas_classifications(card_number,card_sha256,finding_number,places,place_keys,topic_tags,problems,declared_at)
        VALUES($1,$2,2,NULL,ARRAY['sleep'],'[]','[]',$3)`,[card,cardSha256,at]);
      await client.query(`INSERT INTO ${schema}.atlas_placement_overrides VALUES ($1) ON CONFLICT DO NOTHING`,[item]);
      await client.query(`INSERT INTO ${schema}.atlas_topic_tag_overrides VALUES ($1,'[]',$2)`,[item,at]);
      const report = (await client.query<{report_public_id:string}>(`SELECT report_public_id FROM ${schema}.submit_atlas_report($1,'form',$2::jsonb,$3)`,
        [actor,JSON.stringify({problem:"Synthetic symptom",tried:"An invented remedy",whatHappened:"It eased."}),at])).rows[0]!.report_public_id;
      await client.query(`SELECT * FROM ${schema}.decide_atlas_report_with_reader_places($1,'publish_with_warning','Synthetic caution.',NULL,NULL,'health','gut-health',$2,'cancer','medicines')`, [report,at]);
      const glance = (await client.query<{row_public_id:string}>(`SELECT row_public_id FROM ${schema}.propose_atlas_glance_row_with_reader_place($1::jsonb,$2,'cancer')`,
        [JSON.stringify({category:"health",subcategory:"gut-health",rowClass:"lead",what:"An invented historical lead",result:"9 of 10 reported better",comparison:null,followUp:"1 year",limits:"Selected cases; no comparison.",sources:["PMID: 12345678"],namesAPerson:false}),at])).rows[0]!.row_public_id;
      await client.query(`SELECT * FROM ${schema}.set_atlas_glance_row_state($1,'shown',$2)`,[glance,at]);
      const populated = await columns(), populatedRows = await snapshot(populated);
      await client.query("BEGIN");
      for (const id of mainIds) {
        const sql = await readFile(new URL(`../packages/evidence-repository/migrations/${id}.sql`,import.meta.url),"utf8");
        const stored = upgraded.find(row => row.migration_id === id);
        assert(stored?.migration_sha256 === createHash("sha256").update(sql).digest("hex"), "W142_ROLLBACK_813_DIGEST");
        await client.query(sql.replaceAll("__SCHEMA__",schema));
      }
      await client.query("COMMIT");
      assert(isDeepStrictEqual(await snapshot(populated),populatedRows) && isDeepStrictEqual(await ledger(),upgraded),
        "W142_ROLLBACK_813_CHANGED_POPULATED_ROWS");
      await repository.migrate();
      assert(isDeepStrictEqual(await snapshot(populated),populatedRows) && isDeepStrictEqual(await ledger(),upgraded) &&
        isDeepStrictEqual(await definitions(),layout), "W142_RETURN_FROM_813_CHANGED_POPULATED_ROWS");
      checks.push("w142_813_64_sql_rollback_and_forward_keep_populated_preferences_requests_followups_atlas_sidecars_and_ledger");
    }
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    try {
      await Promise.all([repository.close(), publications.close(), review.close(), runner.close()]);
      if (created) await client.query(`DROP SCHEMA ${schema} CASCADE`);
    } finally {
      client.release();
    }
  }
}

async function verify(
  adminUrl: string,
  accessUrl: string,
  reviewUrl: string,
  readerUrl: string,
  maintainerUrl: string,
): Promise<void> {
  const maintainer = new Pool({ connectionString: maintainerUrl });
  const admin = new Pool({ connectionString: adminUrl });
  const restricted = new Pool({ connectionString: accessUrl });
  const reviewRestricted = new Pool({ connectionString: reviewUrl });
  const store = new PostgresResearchContributorAccessStore({
    connectionString: accessUrl,
    schema: SCHEMA,
  });
  const service = new ResearchContributorAccessService({
    store,
    identitySecret: IDENTITY_SECRET,
    now: () => NOW,
    randomUuid: (() => {
      let sequence = 0;
      return () => deterministicUuid(`research-access-postgres:${sequence++}`);
    })(),
  });
  const reviewStore = new PostgresResearchContributionReviewStore({
    connectionString: reviewUrl,
    schema: SCHEMA,
  });
  const reviewService = new ResearchContributionReviewService(reviewStore, {
    now: (() => {
      let second = 0;
      return () => `2026-09-01T03:00:${String(second++).padStart(2, "0")}.000Z`;
    })(),
    randomUuid: (() => {
      let sequence = 0;
      return () => deterministicUuid(`research-review-promotion:${sequence++}`);
    })(),
  });
  const writer = new PostgresEvidenceRepository({
    connectionString: adminUrl,
    schema: SCHEMA,
  });
  const runnerA = new PostgresResearchContributionPromotionRunner(
    { connectionString: adminUrl, schema: SCHEMA },
    writer,
    { now: () => "2026-09-01T03:10:00.000Z" },
  );
  const runnerB = new PostgresResearchContributionPromotionRunner(
    { connectionString: adminUrl, schema: SCHEMA },
    writer,
    { now: () => "2026-09-01T03:10:01.000Z" },
  );
  const checks: string[] = [];
  try {
    const migrationRows = await admin.query<{ migration_id: string }>(
      `SELECT migration_id FROM ${SCHEMA}.schema_migrations
       WHERE migration_id = '0009_research_contributor_access'`,
    );
    assert(migrationRows.rowCount === 1, "MIGRATION_0009_NOT_APPLIED");
    checks.push("migration_0009_applied");
    await verifyLateAtlasMigrations(adminUrl, admin, checks);
    await verifyLateAtlasMigrations(adminUrl, admin, checks, true);

    // A newly signed-in account need not have a research-use row to save preferences.
    const prefKey = service.accountKeyForSubject("auth0|synthetic-W109-pre-enrollment");
    const prefOther = service.accountKeyForSubject("auth0|synthetic-W109-other");
    const defaults = {terms:"plain",length:"standard",layout:"automatic",subjects:{}} as const;
    const saved = await service.saveAnswerPreferences(prefKey,null,{...defaults,length:"concise",subjects:{statistics:["median"]}});
    assert(saved !== null, "W109_PREFS_SAVE_FAILED");
    assert(isDeepStrictEqual(await service.readAnswerPreferences(prefKey),saved), "W109_PREFS_READBACK_FAILED");
    assert(await service.readAnswerPreferences(prefOther) === null, "W109_PREFS_CROSS_ACCOUNT");
    for (const choices of [{...defaults,subjects:{statistics:"median"}},{...defaults,subjects:{statistics:["private words"]}},
      {...defaults,privateText:"forbidden"},{...defaults,terms:null}]) {
      let refused=false;
      try {
        await restricted.query(`INSERT INTO ${SCHEMA}.account_preferences (account_key,revision,choices) VALUES($1,$2,$3::jsonb)`,
          [prefOther,"11111111-1111-4111-8111-111111111111",JSON.stringify(choices)]);
      } catch (error) { refused=(error as {code?:string}).code==="23514"; }
      assert(refused,"W109_PREFS_DB_VALIDATION");
    }
    assert(await service.saveAnswerPreferences(prefKey,null,defaults) === null, "W109_PREFS_STALE_INSERT");
    assert((await service.inspectByAccountKey(prefKey)).status === "UNENROLLED", "W109_PREFS_ENROLLED_ACCOUNT");
    await expectPermissionDenied(() => reviewRestricted.query(`SELECT * FROM ${SCHEMA}.account_preferences`));
    for (const role of ["public","askrigor_reader","askrigor_research_review"]) {
      assert((await admin.query("SELECT has_table_privilege($1,$2,'SELECT') AS allowed",[role,`${SCHEMA}.account_preferences`])).rows[0]?.allowed === false,
        "W109_PREFS_ROLE_LEAK:"+role);
    }
    assert(!await service.clearAnswerPreferences(prefKey,"11111111-1111-4111-8111-111111111111"), "W109_PREFS_STALE_CLEAR");
    assert(await service.clearAnswerPreferences(prefKey,saved!.revision), "W109_PREFS_CLEAR_FAILED");
    assert(await service.readAnswerPreferences(prefKey) === null, "W109_PREFS_CLEAR_READBACK");
    checks.push("account_preferences_private_pre_enrollment_compare_and_clear");

    const canonicalBefore = await canonicalCounts(admin);
    const freeView = await service.acceptFreeContributor(FREE_SUBJECT, {
      noticeVersion: RESEARCH_USE_NOTICE_VERSION,
      eligibleDeidentifiedResearchContributionRequired: true,
      prohibitedPrivateAndRawContentExcluded: true,
      proposalReviewAndNoAuthorityAcknowledged: true,
      paidPrivateAlternativeAcknowledged: true,
    });
    assert(freeView.mode === "FREE_CONTRIBUTOR", "FREE_MODE_NOT_ACTIVE");
    const w109FreeKey = service.accountKeyForSubject(FREE_SUBJECT);
    assert(await service.setCheckBackMinutesByKey(w109FreeKey,10,11), "W109_CHECK_BACK_WRITE_FAILED");
    assert((await service.activeAccountByKey(w109FreeKey)).steering.checkBackMinutes === 11, "W109_CHECK_BACK_READ_FAILED");
    assert(!await service.setCheckBackMinutesByKey(w109FreeKey,10,12), "W109_CHECK_BACK_STALE");
    assert(await service.setCheckBackMinutesByKey(w109FreeKey,11,10), "W109_CHECK_BACK_RESTORE");
    checks.push("account_preferences_check_back_preserves_existing_control");


    const frontier = researchFrontierFixture("research-access-postgres");
    const partialPass = frontier.frontier.passes[0]!;
    partialPass.status = "partial";
    partialPass.accessStatus = "partial";
    partialPass.exhausted = false;
    partialPass.nextCapability = "Continue the synthetic formal-source search.";
    const inserted = await service.submitProposal(FREE_SUBJECT, {
      proposalKind: "RESEARCH_FRONTIER",
      privacyBoundary: PRIVACY_BOUNDARY,
      payload: frontier,
    });
    assert(inserted.status === "inserted", "PROPOSAL_NOT_INSERTED");
    assert(inserted.record.partial, "PARTIAL_CORPUS_LABEL_MISSING");
    assert(inserted.record.status === "PENDING_REVIEW", "PROPOSAL_NOT_PENDING");
    const replay = await service.submitProposal(FREE_SUBJECT, {
      proposalKind: "RESEARCH_FRONTIER",
      privacyBoundary: PRIVACY_BOUNDARY,
      payload: frontier,
    });
    assert(replay.status === "idempotent_replay", "PROPOSAL_REPLAY_NOT_IDEMPOTENT");
    assert(replay.record.proposalId === inserted.record.proposalId, "PROPOSAL_REPLAY_ID_CHANGED");
    assertEqualCounts(await canonicalCounts(admin), canonicalBefore, "PROPOSAL_CHANGED_CANONICAL_TABLES");
    checks.push("free_partial_pending_idempotent_without_canonical_write");

    await expectPermissionDenied(() => restricted.query(
      `UPDATE ${SCHEMA}.research_contribution_proposals
          SET status = 'ACCEPTED', reviewed_at = now(), review_reason = 'forbidden'
        WHERE proposal_id = $1`,
      [inserted.record.proposalId],
    ));
    await expectPermissionDenied(() => restricted.query(
      `SELECT count(*) FROM ${SCHEMA}.analysis_versions`,
    ));
    await expectPermissionDenied(() => restricted.query(
      `CREATE TABLE ${SCHEMA}.forbidden_research_access_table (id integer)`,
    ));
    checks.push("restricted_role_cannot_review_read_canonical_or_create");

    await service.revoke(FREE_SUBJECT);
    const withdrawn = await admin.query<{ status: string; review_reason: string }>(
      `SELECT status, review_reason
         FROM ${SCHEMA}.research_contribution_proposals
        WHERE proposal_id = $1`,
      [inserted.record.proposalId],
    );
    assert(withdrawn.rows[0]?.status === "WITHDRAWN", "PENDING_PROPOSAL_NOT_WITHDRAWN");
    assert(
      withdrawn.rows[0]?.review_reason === "contributor_access_revoked",
      "WITHDRAWAL_REASON_MISMATCH",
    );
    await expectPgErrorMessage(() => restricted.query(
      `INSERT INTO ${SCHEMA}.research_contribution_proposals
        (proposal_id, account_key, proposal_kind, payload_sha256, payload_json,
         privacy_boundary_json, partial, status, created_at, reviewed_at,
         review_reason)
       SELECT $2, account_key, proposal_kind, $3, payload_json,
              privacy_boundary_json, partial, 'PENDING_REVIEW', $4, NULL, NULL
         FROM ${SCHEMA}.research_contribution_proposals
        WHERE proposal_id = $1`,
      [
        inserted.record.proposalId,
        deterministicUuid("late-proposal-after-revoke"),
        "a".repeat(64),
        NOW,
      ],
    ), "RESEARCH_PROPOSAL_ACCOUNT_NOT_FREE_ACTIVE");
    checks.push("atomic_revocation_withdraws_pending_and_database_blocks_late_insert");

    await service.revoke(PAID_SUBJECT);
    const paidKey = service.accountKeyForSubject(PAID_SUBJECT);
    await expectPermissionDenied(() => restricted.query(
      `INSERT INTO ${SCHEMA}.research_private_entitlements
        (entitlement_id, account_key, status, source, external_reference_sha256,
         granted_at, expires_at, revoked_at)
       VALUES ($1, $2, 'ACTIVE', 'OWNER_GRANTED', NULL, $3, NULL, NULL)`,
      [deterministicUuid("forbidden-entitlement"), paidKey, NOW],
    ));
    await admin.query(
      `INSERT INTO ${SCHEMA}.research_private_entitlements
        (entitlement_id, account_key, status, source, external_reference_sha256,
         granted_at, expires_at, revoked_at)
       VALUES ($1, $2, 'ACTIVE', 'OWNER_GRANTED', NULL, $3, NULL, NULL)`,
      [deterministicUuid("verified-entitlement"), paidKey, "2026-08-31T00:00:00.000Z"],
    );
    const paidView = await service.activatePaidPrivate(PAID_SUBJECT);
    assert(paidView.mode === "PAID_PRIVATE", "PAID_MODE_NOT_ACTIVE");
    await expectCode(
      () => service.submitProposal(PAID_SUBJECT, {
        proposalKind: "RESEARCH_FRONTIER",
        privacyBoundary: PRIVACY_BOUNDARY,
        payload: frontier,
      }),
      "PAID_PRIVATE_DOES_NOT_CONTRIBUTE",
    );
    assertEqualCounts(await canonicalCounts(admin), canonicalBefore, "PAID_MODE_CHANGED_CANONICAL_TABLES");
    checks.push("entitlement_admin_only_and_paid_private_contributes_nothing");

    // Owner answer 140b: the plain-answer note is a stored choice on the account row, on by default, which the
    // restricted role turns off and on, and which saving the account again leaves as it is.
    const noteMigrationRows = await admin.query<{ migration_id: string }>(
      `SELECT migration_id FROM ${SCHEMA}.schema_migrations
       WHERE migration_id = '0013_research_plain_answer_note'`,
    );
    assert(noteMigrationRows.rowCount === 1, "MIGRATION_0013_NOT_APPLIED");
    assert((await service.activeAccount(PAID_SUBJECT)).plainAnswerNote, "PLAIN_ANSWER_NOTE_NOT_ON_BY_DEFAULT");
    await service.setPlainAnswerNote(PAID_SUBJECT, false);
    assert(!(await service.activeAccount(PAID_SUBJECT)).plainAnswerNote, "PLAIN_ANSWER_NOTE_NOT_TURNED_OFF");
    await service.activatePaidPrivate(PAID_SUBJECT);
    assert(!(await service.activeAccount(PAID_SUBJECT)).plainAnswerNote, "PLAIN_ANSWER_NOTE_CHANGED_BY_SAVE");
    await service.setPlainAnswerNote(PAID_SUBJECT, true);
    assert((await service.activeAccount(PAID_SUBJECT)).plainAnswerNote, "PLAIN_ANSWER_NOTE_NOT_TURNED_ON");
    checks.push("plain_answer_note_stored_on_by_default_and_kept_by_save");

    // Owner question 154: detailed lesson reports are a stored choice on the account row, off by default, which the
    // restricted role turns on and off, which saving the account again leaves as it is, and which holds no report.
    const reportsMigrationRows = await admin.query<{ migration_id: string }>(
      `SELECT migration_id FROM ${SCHEMA}.schema_migrations
       WHERE migration_id = '0015_research_detailed_lesson_reports'`,
    );
    assert(reportsMigrationRows.rowCount === 1, "MIGRATION_0015_NOT_APPLIED");
    const reportsColumn = await admin.query<{ data_type: string; is_nullable: string; column_default: string }>(
      `SELECT data_type, is_nullable, column_default FROM information_schema.columns
        WHERE table_schema = $1 AND table_name = 'research_use_accounts' AND column_name = 'detailed_lesson_reports'`,
      [SCHEMA],
    );
    assert(
      reportsColumn.rows[0]?.data_type === "boolean" && reportsColumn.rows[0]?.is_nullable === "NO" &&
        reportsColumn.rows[0]?.column_default === "false",
      "DETAILED_LESSON_REPORTS_COLUMN_MISMATCH",
    );
    assert(!(await service.activeAccount(PAID_SUBJECT)).detailedLessonReports, "DETAILED_LESSON_REPORTS_NOT_OFF_BY_DEFAULT");
    await service.setDetailedLessonReports(PAID_SUBJECT, true);
    assert((await service.activeAccount(PAID_SUBJECT)).detailedLessonReports, "DETAILED_LESSON_REPORTS_NOT_TURNED_ON");
    assert((await service.activeAccount(PAID_SUBJECT)).plainAnswerNote, "PLAIN_ANSWER_NOTE_CHANGED_BY_REPORTS");
    await service.activatePaidPrivate(PAID_SUBJECT);
    assert((await service.activeAccount(PAID_SUBJECT)).detailedLessonReports, "DETAILED_LESSON_REPORTS_CHANGED_BY_SAVE");
    await service.setDetailedLessonReports(PAID_SUBJECT, false);
    assert(!(await service.activeAccount(PAID_SUBJECT)).detailedLessonReports, "DETAILED_LESSON_REPORTS_NOT_TURNED_OFF");
    await expectCode(() => service.setDetailedLessonReports(FREE_SUBJECT, true), "RESEARCH_ACCESS_REVOKED");
    const freeReports = await admin.query<{ detailed_lesson_reports: boolean }>(
      `SELECT detailed_lesson_reports FROM ${SCHEMA}.research_use_accounts WHERE account_key = $1`,
      [service.accountKeyForSubject(FREE_SUBJECT)],
    );
    assert(freeReports.rows[0]?.detailed_lesson_reports === false, "REVOKED_ACCOUNT_DETAILED_LESSON_REPORTS_CHANGED");
    checks.push("detailed_lesson_reports_stored_off_by_default_and_kept_by_save");

    // Owner answer 279a: the research style is three stored choices on the account row (0033): balanced, 10 minutes and
    // flagged adjustments by default, which the restricted role changes, which saving the account again leaves as they
    // are, and whose check refuses any other value.
    const steeringMigration = await admin.query(
      `SELECT migration_id FROM ${SCHEMA}.schema_migrations WHERE migration_id = '0033_research_steering'`,
    );
    assert(steeringMigration.rowCount === 1, "MIGRATION_0033_NOT_APPLIED");
    const steeringDefault = (await service.activeAccount(PAID_SUBJECT)).steering;
    assert(
      steeringDefault.style === "balanced" && steeringDefault.checkBackMinutes === 10 &&
        steeringDefault.adjustmentDetail === "flagged",
      "RESEARCH_STEERING_DEFAULTS_MISMATCH",
    );
    await service.setResearchSteering(PAID_SUBJECT, { style: "guided", checkBackMinutes: 30 });
    await service.activatePaidPrivate(PAID_SUBJECT);
    const steeringKept = (await service.activeAccount(PAID_SUBJECT)).steering;
    assert(
      steeringKept.style === "guided" && steeringKept.checkBackMinutes === 30 && steeringKept.adjustmentDetail === "flagged",
      "RESEARCH_STEERING_CHANGED_BY_SAVE",
    );
    await service.setResearchSteering(PAID_SUBJECT, { adjustmentDetail: "all" });
    assert((await service.activeAccount(PAID_SUBJECT)).steering.adjustmentDetail === "all", "RESEARCH_STEERING_NOT_CHANGED");
    let steeringRefused = false;
    try {
      await admin.query(
        `UPDATE ${SCHEMA}.research_use_accounts SET check_back_minutes = 0 WHERE account_key = $1`,
        [service.accountKeyForSubject(PAID_SUBJECT)],
      );
    } catch {
      steeringRefused = true;
    }
    assert(steeringRefused, "RESEARCH_STEERING_CHECK_NOT_ENFORCED");
    // The review of 12 Nov 2026: changes to different parts of the style from chats at once, beside the account's other
    // switches, each keep their own, since every write changes only what it names, in one statement.
    const beforeInterleaved = await service.activeAccount(PAID_SUBJECT);
    await Promise.all([
      service.setResearchSteering(PAID_SUBJECT, { style: "autonomous" }),
      service.setResearchSteering(PAID_SUBJECT, { checkBackMinutes: 45 }),
      service.setResearchSteering(PAID_SUBJECT, { adjustmentDetail: "flagged" }),
      service.setPlainAnswerNote(PAID_SUBJECT, !beforeInterleaved.plainAnswerNote),
      service.setDetailedLessonReports(PAID_SUBJECT, !beforeInterleaved.detailedLessonReports),
    ]);
    const interleaved = await service.activeAccount(PAID_SUBJECT);
    assert(
      interleaved.steering.style === "autonomous" && interleaved.steering.checkBackMinutes === 45 &&
        interleaved.steering.adjustmentDetail === "flagged" &&
        interleaved.plainAnswerNote === !beforeInterleaved.plainAnswerNote &&
        interleaved.detailedLessonReports === !beforeInterleaved.detailedLessonReports,
      "RESEARCH_SETTINGS_INTERLEAVED_CHANGE_LOST",
    );
    await service.setPlainAnswerNote(PAID_SUBJECT, beforeInterleaved.plainAnswerNote);
    await service.setDetailedLessonReports(PAID_SUBJECT, beforeInterleaved.detailedLessonReports);
    checks.push("research_settings_interleaved_changes_each_kept");
    await service.setResearchSteering(PAID_SUBJECT, { style: "balanced", checkBackMinutes: 10, adjustmentDetail: "flagged" });
    checks.push("research_steering_stored_with_defaults_and_kept_by_save");

    // Owner answer 171, default 5: only a setting, on by default; the access role can change it, not identity columns.
    const findingsSaveMigration = await admin.query(
      `SELECT migration_id FROM ${SCHEMA}.schema_migrations
       WHERE migration_id = '0023_research_findings_save_switch'`,
    );
    assert(findingsSaveMigration.rowCount === 1, "MIGRATION_0023_NOT_APPLIED");
    const findingsSaveColumn = await admin.query<{ data_type: string; is_nullable: string; column_default: string }>(
      `SELECT data_type, is_nullable, column_default FROM information_schema.columns
        WHERE table_schema = $1 AND table_name = 'research_use_accounts' AND column_name = 'findings_save'`,
      [SCHEMA],
    );
    assert(
      findingsSaveColumn.rows[0]?.data_type === "boolean" && findingsSaveColumn.rows[0]?.is_nullable === "NO" &&
        findingsSaveColumn.rows[0]?.column_default === "true",
      "FINDINGS_SAVE_COLUMN_MISMATCH",
    );
    assert((await service.activeAccount(PAID_SUBJECT)).findingsSave, "FINDINGS_SAVE_NOT_ON_BY_DEFAULT");
    await service.setFindingsSave(PAID_SUBJECT, false);
    assert(!(await service.activeAccount(PAID_SUBJECT)).findingsSave, "FINDINGS_SAVE_NOT_TURNED_OFF");
    assert((await service.activeAccount(PAID_SUBJECT)).plainAnswerNote, "PLAIN_ANSWER_NOTE_CHANGED_BY_FINDINGS_SAVE");
    assert(!(await service.activeAccount(PAID_SUBJECT)).detailedLessonReports, "LESSON_REPORTS_CHANGED_BY_FINDINGS_SAVE");
    await service.activatePaidPrivate(PAID_SUBJECT);
    assert(!(await service.activeAccount(PAID_SUBJECT)).findingsSave, "FINDINGS_SAVE_CHANGED_BY_SAVE");
    await service.setFindingsSave(PAID_SUBJECT, true);
    assert((await service.activeAccount(PAID_SUBJECT)).findingsSave, "FINDINGS_SAVE_NOT_TURNED_ON");
    await expectCode(() => service.setFindingsSave(FREE_SUBJECT, false), "RESEARCH_ACCESS_REVOKED");
    const freeFindingsSave = await admin.query<{ findings_save: boolean }>(
      `SELECT findings_save FROM ${SCHEMA}.research_use_accounts WHERE account_key = $1`,
      [service.accountKeyForSubject(FREE_SUBJECT)],
    );
    assert(freeFindingsSave.rows[0]?.findings_save === true, "REVOKED_ACCOUNT_FINDINGS_SAVE_CHANGED");
    await expectPermissionDenied(() => restricted.query(
      `UPDATE ${SCHEMA}.research_use_accounts SET account_key = account_key`,
    ));
    await expectPermissionDenied(() => restricted.query(
      `UPDATE ${SCHEMA}.research_use_accounts SET created_at = created_at`,
    ));
    checks.push("findings_save_stored_on_by_default_kept_by_save_and_only_account_columns_updatable");

    // Owner answer 307b: v6 joins the earlier five notices (v5 from owner answer 253a, v4 from owner answer 171), each
    // of which requires reacceptance before research, since every version so far is material.
    const noticeV4MigrationRows = await admin.query<{ migration_id: string }>(
      `SELECT migration_id FROM ${SCHEMA}.schema_migrations
       WHERE migration_id IN ('0020_research_use_notice_v4', '0028_research_use_notice_v5',
         '0036_research_use_notice_v6')`,
    );
    assert(noticeV4MigrationRows.rowCount === 3, "MIGRATION_0020_0028_OR_0036_NOT_APPLIED");
    assert(RESEARCH_USE_NOTICE_VERSION === "free-contributor-v6-2026-11-15", "NOTICE_V6_NOT_CURRENT");
    for (const earlier of EARLIER_NOTICES) {
      const subject = `auth0|synthetic-postgres-${earlier}-user`;
      await service.acceptFreeContributor(subject, FREE_AGREEMENT);
      const earlierKey = service.accountKeyForSubject(subject);
      // A row as an account that accepted an earlier version before this release holds it.
      await admin.query(
        `UPDATE ${SCHEMA}.research_use_accounts
            SET notice_version = $2,
                agreement_json = jsonb_set(agreement_json, '{noticeVersion}', to_jsonb($2::text))
          WHERE account_key = $1`,
        [earlierKey, earlier],
      );
      const earlierView = await service.inspect(subject);
      assert(
        earlierView.status === "UNENROLLED" && earlierView.noticeVersion === RESEARCH_USE_NOTICE_VERSION,
        "EARLIER_ACCOUNT_NOT_SHOWN_V4",
      );
      await expectCode(() => service.requireActive(subject), "RESEARCH_ACCESS_REQUIRED");
      await service.acceptFreeContributor(subject, FREE_AGREEMENT);
      assert(await service.requireActive(subject) === "FREE_CONTRIBUTOR", "NOTICE_V4_NOT_ACCEPTED");
      const noticeV4Row = await admin.query<{ notice_version: string; agreement_json: { noticeVersion?: unknown } }>(
        `SELECT notice_version, agreement_json FROM ${SCHEMA}.research_use_accounts WHERE account_key = $1`,
        [earlierKey],
      );
      assert(
        noticeV4Row.rows[0]?.notice_version === RESEARCH_USE_NOTICE_VERSION &&
          noticeV4Row.rows[0]?.agreement_json.noticeVersion === RESEARCH_USE_NOTICE_VERSION,
        "NOTICE_V4_ROW_MISMATCH",
      );
      await expectPgErrorMessage(() => admin.query(
        `UPDATE ${SCHEMA}.research_use_accounts
            SET notice_version = 'free-contributor-v7-2026-12-31'
          WHERE account_key = $1`,
        [earlierKey],
      ), "research_use_accounts_free_notice_check");
    }
    checks.push("notice_v6_admitted_and_v1_v2_v3_v4_v5_accounts_accept_it_before_research");

    // The owner, 6 November 2026: migration 0031 records how a free account's notice was accepted, by the person or by
    // the owner's standing instruction for the owner's own login, at activated_at; a write that changes activated_at
    // without it (an image from before 0031) clears both, and only the two named ways are admitted.
    await verifyNoticeAcceptance({ admin, restricted, store, adminUrl, checks });
    await verifyCallRecord({ admin, restricted, checks });
    await verifyResearchErrorLog({ admin, restricted, checks });
    await verifyFullCallLogs({ admin, restricted, maintainer, checks, accessUrl });
    // The public user count (the owner's request of 20 Nov 2026): two aggregates, on the access role.
    await verifyUserCounts({ admin, restricted, checks });
    // Owner answer 303a: learn mode, a dev account's own menu choices, and the plan's lane in the call record (0035).
    await verifyMenuLearning({ admin, restricted, store, checks });
    // AskRigor#477 stage 1 (owner answer 329a): the private research dossiers (0037).
    await verifyResearchDossiers({ admin, restricted, service, reviewUrl, readerUrl, checks });
    // 16 Nov 2026: the index for the proposal lookup by idempotency key (0038).
    await verifyProposalIdempotencyIndex({ admin, store, service, checks });
    // Atlas news, stage 1 (0043): staged by the access role, committed whole or not at all by the review role, closed to
    // every role's table reads, the reader's included.
    await verifyAtlasNews({ admin, accessUrl, reviewUrl, readerUrl, checks });

    // Owner answer 143a: a paid private account files only this research's map, and only under the user's yes to the
    // answer's offer. The database stores that finalization receipt's SHA-256, never the receipt, and takes it once;
    // its own guard refuses a paid private row without it and anything but a map with it.
    const consentMigrationRows = await admin.query<{ migration_id: string }>(
      `SELECT migration_id FROM ${SCHEMA}.schema_migrations
       WHERE migration_id = '0014_research_map_consent'`,
    );
    assert(consentMigrationRows.rowCount === 1, "MIGRATION_0014_NOT_APPLIED");
    const consentReceipt = "synthetic-postgres-finalization-receipt";
    const consentSha256 = createHash("sha256").update(consentReceipt).digest("hex");
    const mapInput = {
      proposalKind: "RESEARCH_FRONTIER",
      privacyBoundary: PRIVACY_BOUNDARY,
      payload: frontier,
      userConsent: RESEARCH_MAP_CONSENT,
      finalizationReceipt: consentReceipt,
    };
    await expectCode(() => service.submitProposal(PAID_SUBJECT, mapInput), "PAID_PRIVATE_DOES_NOT_CONTRIBUTE");
    await expectCode(
      () => service.submitProposal(PAID_SUBJECT, mapInput, { paidPrivateConsent: { receiptSha256: "0".repeat(64) } }),
      "PAID_PRIVATE_DOES_NOT_CONTRIBUTE",
    );
    const map = await service.submitProposal(PAID_SUBJECT, mapInput, {
      paidPrivateConsent: { receiptSha256: consentSha256 },
    });
    const mapReplay = await service.submitProposal(PAID_SUBJECT, mapInput, {
      paidPrivateConsent: { receiptSha256: consentSha256 },
    });
    assert(mapReplay.record.proposalId === map.record.proposalId, "PAID_MAP_REPLAY_NOT_IDEMPOTENT");
    const storedMap = await admin.query<{ consent_receipt_sha256: string; proposal_kind: string; status: string }>(
      `SELECT consent_receipt_sha256, proposal_kind, status
         FROM ${SCHEMA}.research_contribution_proposals
        WHERE proposal_id = $1`,
      [map.record.proposalId],
    );
    assert(
      storedMap.rows[0]?.consent_receipt_sha256 === consentSha256 &&
        storedMap.rows[0]?.proposal_kind === "RESEARCH_FRONTIER" &&
        storedMap.rows[0]?.status === "PENDING_REVIEW",
      "PAID_MAP_NOT_STORED_WITH_ITS_CONSENT",
    );
    const copyMap = (proposalId: string, payloadSha256: string, consent: string | null, kind: string) =>
      restricted.query(
        `INSERT INTO ${SCHEMA}.research_contribution_proposals
          (proposal_id, account_key, proposal_kind, payload_sha256, payload_json,
           privacy_boundary_json, partial, status, created_at, reviewed_at,
           review_reason, consent_receipt_sha256)
         SELECT $2, account_key, $5, $3, payload_json,
                privacy_boundary_json, partial, 'PENDING_REVIEW', $6, NULL, NULL, $4
           FROM ${SCHEMA}.research_contribution_proposals
          WHERE proposal_id = $1`,
        [map.record.proposalId, proposalId, payloadSha256, consent, kind, NOW],
      );
    await expectPgErrorMessage(
      () => copyMap(deterministicUuid("paid-map-without-consent"), "b".repeat(64), null, "RESEARCH_FRONTIER"),
      "RESEARCH_PROPOSAL_PAID_PRIVATE_CONSENT_REQUIRED",
    );
    await expectPgErrorMessage(
      () => copyMap(deterministicUuid("paid-analysis-with-consent"), "c".repeat(64), "d".repeat(64), "SOURCE_ANALYSIS"),
      "RESEARCH_PROPOSAL_PAID_PRIVATE_CONSENT_REQUIRED",
    );
    await expectPgCode(
      () => copyMap(deterministicUuid("paid-map-same-consent"), "e".repeat(64), consentSha256, "RESEARCH_FRONTIER"),
      "23505",
    );
    assertEqualCounts(await canonicalCounts(admin), canonicalBefore, "PAID_MAP_CHANGED_CANONICAL_TABLES");
    // Revoking the paid account withdraws its pending map like any other pending proposal.
    await service.revoke(PAID_SUBJECT);
    const withdrawnMap = await admin.query<{ status: string }>(
      `SELECT status FROM ${SCHEMA}.research_contribution_proposals WHERE proposal_id = $1`,
      [map.record.proposalId],
    );
    assert(withdrawnMap.rows[0]?.status === "WITHDRAWN", "PAID_MAP_NOT_WITHDRAWN_ON_REVOKE");
    checks.push("paid_private_map_filed_once_only_under_the_users_yes");

    const identityRows = await admin.query<{ account_key: string; body: string }>(
      `SELECT account_key, row_to_json(a)::text AS body
         FROM ${SCHEMA}.research_use_accounts a
        ORDER BY account_key`,
    );
    const persisted = JSON.stringify(identityRows.rows);
    assert(!persisted.includes(FREE_SUBJECT), "RAW_FREE_SUBJECT_PERSISTED");
    assert(!persisted.includes(PAID_SUBJECT), "RAW_PAID_SUBJECT_PERSISTED");
    assert(identityRows.rows.every(({ account_key }) => /^[a-f0-9]{64}$/u.test(account_key)),
      "ACCOUNT_KEY_NOT_HMAC_SHAPED");
    checks.push("only_hmac_identity_persisted");

    const reviewMigrationRows = await admin.query<{ migration_id: string }>(
      `SELECT migration_id FROM ${SCHEMA}.schema_migrations
       WHERE migration_id = '0010_research_contribution_review'`,
    );
    assert(reviewMigrationRows.rowCount === 1, "MIGRATION_0010_NOT_APPLIED");
    checks.push("migration_0010_applied");

    await expectPermissionDenied(() => reviewRestricted.query(
      `SELECT count(*) FROM ${SCHEMA}.research_contribution_proposals`,
    ));
    await expectPermissionDenied(() => reviewRestricted.query(
      `SELECT count(*) FROM ${SCHEMA}.analysis_versions`,
    ));
    await expectPermissionDenied(() => reviewRestricted.query(
      `UPDATE ${SCHEMA}.research_contribution_proposals
          SET status = 'REJECTED' WHERE true`,
    ));
    checks.push("review_role_has_function_only_no_table_or_canonical_authority");

    await service.acceptFreeContributor(REVIEW_SUBJECT, {
      noticeVersion: RESEARCH_USE_NOTICE_VERSION,
      eligibleDeidentifiedResearchContributionRequired: true,
      prohibitedPrivateAndRawContentExcluded: true,
      proposalReviewAndNoAuthorityAcknowledged: true,
      paidPrivateAlternativeAcknowledged: true,
    });

    const sourceProposal = await service.submitProposal(REVIEW_SUBJECT, {
      proposalKind: "SOURCE_ANALYSIS",
      privacyBoundary: PRIVACY_BOUNDARY,
      payload: livingEvidenceFixture("research-review-source"),
    });
    const inspected = await reviewService.inspect(sourceProposal.record.proposalId);
    assert(inspected !== null, "REVIEW_PROPOSAL_NOT_INSPECTABLE");
    assert(
      !JSON.stringify(inspected).includes(sourceProposal.record.accountKey),
      "REVIEW_PROJECTION_LEAKED_ACCOUNT_KEY",
    );
    const acceptedSource = await reviewService.decide({
      proposalId: sourceProposal.record.proposalId,
      expectedPayloadSha256: sourceProposal.record.payloadSha256,
      decision: "ACCEPT",
      reason: "Synthetic exact-hash source analysis accepted.",
    });
    assert(acceptedSource.status === "ACCEPTED", "SOURCE_PROPOSAL_NOT_ACCEPTED");
    assert(acceptedSource.promotion?.status === "PENDING", "SOURCE_PROMOTION_NOT_PENDING");
    const concurrent = await Promise.all([
      runnerA.promoteNext(),
      runnerB.promoteNext(),
    ]);
    assert(
      concurrent.filter(({ status }) => status === "promoted").length === 1 &&
      concurrent.filter(({ status }) => status === "no_pending_promotion").length === 1,
      "CONCURRENT_PROMOTION_NOT_SINGLE_CLAIM",
    );
    const afterSource = await canonicalCounts(admin);
    assert(afterSource.analyses === canonicalBefore.analyses + 1, "SOURCE_NOT_PROMOTED");
    checks.push("source_accept_atomic_intent_and_concurrent_single_promotion");

    const frontierPayload = researchFrontierFixture("research-review-frontier-retry");
    const frontierProposal = await service.submitProposal(REVIEW_SUBJECT, {
      proposalKind: "RESEARCH_FRONTIER",
      privacyBoundary: PRIVACY_BOUNDARY,
      payload: frontierPayload,
    });
    await reviewService.decide({
      proposalId: frontierProposal.record.proposalId,
      expectedPayloadSha256: frontierProposal.record.payloadSha256,
      decision: "ACCEPT",
      reason: "Synthetic exact-hash frontier accepted for retry proof.",
    });
    await expectMessage(
      () => runnerA.promoteNext("after_writer"),
      "INJECTED_FAILURE_AFTER_PROMOTION_WRITER",
    );
    const afterInjectedFailure = await reviewService.inspect(
      frontierProposal.record.proposalId,
    );
    assert(
      afterInjectedFailure?.promotion?.status === "PENDING",
      "PROMOTION_INTENT_NOT_RETRYABLE_AFTER_FAILURE",
    );
    const retry = await runnerA.promoteNext();
    assert(retry.status === "promoted", "PROMOTION_RETRY_DID_NOT_COMPLETE");
    assert(
      retry.receipt.canonicalWriterReceipt.status === "idempotent_replay",
      "PROMOTION_RETRY_DID_NOT_USE_WRITER_IDEMPOTENCY",
    );
    const afterFrontier = await canonicalCounts(admin);
    assert(afterFrontier.frontiers === canonicalBefore.frontiers + 1, "FRONTIER_NOT_PROMOTED");
    checks.push("writer_commit_before_receipt_recovers_by_idempotent_retry");

    const rejectedPayload = researchFrontierFixture("research-review-rejected");
    const rejectedProposal = await service.submitProposal(REVIEW_SUBJECT, {
      proposalKind: "RESEARCH_FRONTIER",
      privacyBoundary: PRIVACY_BOUNDARY,
      payload: rejectedPayload,
    });
    const rejectedReview = await reviewService.decide({
      proposalId: rejectedProposal.record.proposalId,
      expectedPayloadSha256: rejectedProposal.record.payloadSha256,
      decision: "REJECT",
      reason: "Synthetic rejection retains no promotion intent.",
    });
    assert(rejectedReview.status === "REJECTED", "PROPOSAL_NOT_REJECTED");
    assert(rejectedReview.promotion === null, "REJECTED_PROPOSAL_HAS_PROMOTION");
    assert(
      (await runnerA.promoteNext()).status === "no_pending_promotion",
      "REJECTED_PROPOSAL_WAS_PROMOTABLE",
    );
    checks.push("reject_has_no_promotion_intent");

    await verifyPromotionFailures({
      adminUrl,
      admin,
      reviewRestricted,
      service,
      reviewService,
      writer,
      checks,
    });
    await verifyExactContinuation({ adminUrl, readerUrl, service, reviewService, writer, checks });
    await verifyTwoAuditsOfOneStudy({ adminUrl, readerUrl, admin, service, reviewService, writer, checks });
    await verifySupersession({ admin, reviewRestricted, service, reviewService, checks });
    // The 0038 rollback rehearsal replays an earlier image's functions. Restore the current migrations
    // before exercising the current review query.
    await verifyAtlasMigrations({ adminUrl, schema: SCHEMA, checks });
    await verifyRelatedAndPreflight({ adminUrl, readerUrl, reviewRestricted, service, reviewService, writer, checks });
    await verifyTopicLinks({ adminUrl, readerUrl, admin, service, reviewService, writer, checks });
    await verifyReviewBacklog(admin, checks);
    await verifyAtlasStorage({ adminUrl, reviewUrl, readerUrl, schema: SCHEMA, checks });
    await verifyAtlasQueueFailures({ adminUrl, schema: SCHEMA, checks });
    await verifyAtlasScenario({ adminUrl, schema: SCHEMA, checks });
    await verifyAtlasCardFields({ adminUrl, schema: SCHEMA, checks });
    await verifyHeldYouTubeFindings({ adminUrl, accessUrl, reviewUrl, readerUrl, schema: SCHEMA, checks });
    await verifyAtlasPublications({ adminUrl, reviewUrl, readerUrl, schema: SCHEMA, checks });
    await verifyAtlasPages({ adminUrl, reviewUrl, readerUrl, schema: SCHEMA, checks });
    await verifyAtlasPlacementOverrideOrder({ adminUrl, reviewUrl, readerUrl, schema: SCHEMA, checks });
    await verifyAtlasForgottenUnpublishedClassification({ adminUrl, reviewUrl, schema: SCHEMA, checks });
    await verifyAtlasPendingPage({ adminUrl, reviewUrl, readerUrl, schema: SCHEMA, checks });
    await verifyAtlasParticipation({ adminUrl, accessUrl, reviewUrl, readerUrl, schema: SCHEMA, checks });

    const racePayload = researchFrontierFixture("research-review-withdraw-race");
    const raceProposal = await service.submitProposal(REVIEW_SUBJECT, {
      proposalKind: "RESEARCH_FRONTIER",
      privacyBoundary: PRIVACY_BOUNDARY,
      payload: racePayload,
    });
    await Promise.allSettled([
      reviewService.decide({
        proposalId: raceProposal.record.proposalId,
        expectedPayloadSha256: raceProposal.record.payloadSha256,
        decision: "ACCEPT",
        reason: "Synthetic decision racing contributor withdrawal.",
      }),
      service.revoke(REVIEW_SUBJECT),
    ]);
    const raced = await reviewService.inspect(raceProposal.record.proposalId);
    assert(raced !== null, "RACED_PROPOSAL_MISSING");
    assert(
      (raced.status === "WITHDRAWN" && raced.promotion === null) ||
      (raced.status === "ACCEPTED" && raced.promotion !== null),
      "WITHDRAWAL_REVIEW_RACE_BROKE_ATOMICITY",
    );
    checks.push("withdrawal_review_race_has_atomic_terminal_state");
    await verifyWithdrawalReceipt({ admin, restricted, store, service, reviewService, checks });
    await verifyResearchRecord({ admin, restricted, accessStore: store, checks, adminUrl, schema: SCHEMA });
    await verifyResearchRecordSpeed(adminUrl, checks);
    await verifyLargeRecordDeletion(admin, accessUrl, SCHEMA, checks);

    process.stdout.write(`${JSON.stringify({
      status: "PASS",
      phase: "verify",
      checks,
      proposal_status_after_revoke: "WITHDRAWN",
      canonical_counts_unchanged_before_owner_acceptance: true,
      source_promotions: 1,
      frontier_promotions: 1,
    })}\n`);
  } finally {
    await Promise.allSettled([
      runnerA.close(),
      runnerB.close(),
      writer.close(),
      reviewStore.close(),
      store.close(),
      maintainer.end(),
      reviewRestricted.end(),
      restricted.end(),
      admin.end(),
    ]);
  }
}

const OWNER_SUBJECT = "auth0|synthetic-postgres-owner-login";
const STANDING = "OWNER_STANDING_INSTRUCTION_2026_11_06";

// W169: the real PostgreSQL access role and the actual tool (both response halves).
async function verifyWithdrawalReceipt({ admin, restricted, store, service, reviewService, checks }: {
  admin: Pool; restricted: Pool; store: PostgresResearchContributorAccessStore; service: ResearchContributorAccessService;
  reviewService: ResearchContributionReviewService; checks: string[];
}): Promise<void> {
  // Include UPDATE OF status and all-column UPDATE triggers, including internal
  // state changes. The explicit classification forces a new trigger to be reviewed.
  const catalog = (await admin.query<{ name: string }>(`SELECT t.tgname AS name
    FROM pg_trigger t JOIN pg_attribute a ON a.attrelid = t.tgrelid AND a.attname = 'status'
    WHERE t.tgrelid = $1::regclass AND NOT t.tgisinternal AND (t.tgtype & 16) <> 0
      AND (cardinality(t.tgattr::smallint[]) = 0 OR a.attnum = ANY(t.tgattr::smallint[]))
    ORDER BY t.tgname`, [SCHEMA + ".research_use_accounts"])).rows.map(row => row.name);
  const explained: Record<string, string> = {
    clear_conversation_learning: "Named: automatic follow-up learning is turned off.",
    privacy_choice_revision: "Not named: internal revision advances to invalidate old forms; no person's content is erased.",
    research_dossier_public_on_revocation: "Named: private dossiers awaiting review are withdrawn; approved public copies stay.",
    research_dossiers_withdraw_on_revocation: "Named: private dossiers waiting for review are withdrawn.",
    research_full_call_log_preference_changed: "Named: full call log and saved off choice.",
    research_record_changed: "Named: research record, saved off choice and backups.",
    research_use_accounts_notice_acceptance: "Not separately named: acceptance metadata cleared; the access-revoked line covers ending the agreement.",
    stop_dossier_reader: "Named: reader pairing ends and waiting copies erased.",
  };
  const matchesCatalog = (list: Record<string, string>) => deepStrictEqual(Object.keys(list).sort(), catalog);
  matchesCatalog(explained);
  const incomplete = { ...explained };
  delete incomplete.research_full_call_log_preference_changed;
  throws(() => matchesCatalog(incomplete));
  checks.push("w169_every_status_trigger_classified_missing_full_log_trigger_rejected");
  const root = mkdtempSync(join(tmpdir(), "askrigor-w169-"));
  const vault = new SharedAnswerVault({ directory: join(root, "copies"), key: Buffer.alloc(32, 31) });
  const developer = "auth0|w169-developer";
  const handler = createManageResearchAccessHandler({ service,
    devAccountKeys: () => new Set([researchAccountReference(service.accountKeyForSubject(developer))]),
    sharedAnswers: { vault, allow: () => true, versions: async () => ({}) } });
  const { execute } = withLaterInputs("manage_research_access", manageResearchAccessInputSchema, handler);
  const call = (subject: string, input: Record<string, unknown>) => execute(input, { authInfo: {
    token: "synthetic-token", clientId: "synthetic-client", scopes: ["research:use"],
    expiresAt: Math.floor(Date.now() / 1_000) + 300, extra: { subject },
  } });
  const key = (subject: string) => service.accountKeyForSubject(subject);
  const subjects = ["all", "empty", "pending", "shared", "foreign", "failure", "race", "failure-notice"]
    .map(name => "auth0|w169-" + name);
  const [all, empty, pending, shared, foreign, failure, race, failureNotice] = subjects as
    [string,string,string,string,string,string,string,string];
  const records = store.researchRecordStore();
  const proposal = async (subject: string, label: string, accepted = false) => {
    const { record } = await service.submitProposal(subject, {
      proposalKind: "RESEARCH_FRONTIER", privacyBoundary: PRIVACY_BOUNDARY,
      payload: researchFrontierFixture("w169-" + label),
    });
    if (accepted) await reviewService.decide({ proposalId: record.proposalId, expectedPayloadSha256: record.payloadSha256,
      decision: "ACCEPT", reason: "Synthetic W169 acceptance." });
  };
  const step = async (subject: string, n: number) => {
    const stored = await records.append({
      accountKey: key(subject), callId: deterministicUuid("w169-step-" + subject + n),
      receivedAt: new Date(Date.now() + 1000 + n).toISOString(), route: "/mcp", app: "chatgpt",
      tool: "search_pubmed", outcome: "answered", arguments: { query: "Synthetic W169" },
      result: { content: [{ type: "text", text: "Synthetic result" }] },
    }, false);
    assert(stored, "W169_STEP_NOT_STORED");
  };
  const report = (result: Awaited<ReturnType<typeof call>>) => {
    const parsed = manageResearchAccessRuntimeOutputSchema.parse(result.structuredContent);
    assert(parsed.withdrawal !== undefined, "W169_REPORT_MISSING");
    const text = result.content.flatMap(item => item.type === "text" ? [item.text] : []).join("\n");
    for (const line of [...parsed.withdrawal.lines, ...parsed.withdrawal.aiInstructions])
      assert(text.includes(line), "W169_HALVES_DIFFER");
    assert(parsed.withdrawal.lines.every(line => !/manage_research_access|delete_shared_answer|later_inputs|disconnect_gemini/u.test(line)) &&
      parsed.withdrawal.aiInstructions.some(line => line.includes("delete_shared_answer")) &&
      parsed.withdrawal.lines.some(line => line.includes("delete it sooner with its code")), "W169_AI_IN_PERSON_LINES");
    return { report: parsed.withdrawal, text };
  };
  const preview = async (subject: string) => {
    const result = await call(subject, { action: "revoke" });
    assert(result.isError && (await service.inspect(subject)).status === "ACTIVE", "W169_PREVIEW_CHANGED_ACCESS");
    const shown = report(result);
    const code = shown.text.match(/"confirmRecordDeletion":"([a-f0-9]{32})"/u)?.[1];
    assert(code !== undefined && shown.report.phase === "preview", "W169_CONFIRMATION_MISSING");
    return { ...shown, code };
  };
  const confirm = (subject: string, code: string) => call(subject, { action: "revoke",
    later_inputs: { confirmRecordDeletion: code } });
  const expectCounts = (actual: { pending: number | null; accepted: number | null; record: { outcome: string; steps: number | null } },
    p: number, a: number, outcome: string, steps: number) => deepStrictEqual(
      [actual.pending, actual.accepted, actual.record.outcome, actual.record.steps], [p, a, outcome, steps]);
  const state = async (subject: string) => (await admin.query(
    `SELECT (SELECT count(*)::int FROM ${SCHEMA}.research_contribution_proposals WHERE account_key=$1 AND status='PENDING_REVIEW') AS pending,
      (SELECT count(*)::int FROM ${SCHEMA}.research_contribution_proposals WHERE account_key=$1 AND status='ACCEPTED') AS accepted,
      (SELECT count(*)::int FROM ${SCHEMA}.research_contribution_proposals WHERE account_key=$1 AND status='WITHDRAWN') AS withdrawn,
      (SELECT count(*)::int FROM ${SCHEMA}.research_record_steps WHERE account_key=$1) AS steps`,
    [key(subject)])).rows[0];
  const logs = new PostgresResearchFullCallLogStore(restricted, SCHEMA);
  const logCall = async (subject: string) => {
    const t = (await admin.query<{ t: Date }>("SELECT clock_timestamp()+interval '1 second' AS t")).rows[0]!.t;
    assert(await logs.record({ account_key: key(subject), received_at: t.toISOString(),
      duration_ms: 10, route: "/mcp", app: "chatgpt", tool: "search_pubmed", outcome: "answered",
      payload: '{"arguments":{"query":"synthetic"},"result":{"content":[],"structuredContent":{}}}' }, subject === developer), "W169_FULL_LOG_CALL_NOT_STORED");
  };
  const extraState = async (subject: string) => (await admin.query<{ full_log: number; paired: boolean; pending_pair: boolean;
    waiting: number; learning: boolean | null; keep_full_call_log: boolean | null; keep_research_record: boolean | null }>(
    `SELECT (SELECT count(*)::int FROM ${SCHEMA}.research_full_call_log WHERE account_key=$1) AS full_log,
      EXISTS (SELECT FROM ${SCHEMA}.dossier_reader_account WHERE account_key=$1 AND reader_hash IS NOT NULL) AS paired,
      EXISTS (SELECT FROM ${SCHEMA}.dossier_reader_pair WHERE confirmed_by=$1) AS pending_pair,
      (SELECT count(*)::int FROM ${SCHEMA}.dossier_reader_job WHERE account_key=$1 AND candidate IS NOT NULL) AS waiting,
      conversation_learning AS learning, keep_full_call_log, keep_research_record
      FROM ${SCHEMA}.research_use_accounts WHERE account_key=$1`, [key(subject)])).rows[0]!;
  const seedReader = async (subject: string, n: number, paired: boolean) => {
    if (paired) await admin.query(`INSERT INTO ${SCHEMA}.dossier_reader_account(account_key, reader_hash, paired_at)
      VALUES ($1,$2,now())`, [key(subject), "synthetic-reader-" + subject]);
    else await admin.query(`INSERT INTO ${SCHEMA}.dossier_reader_pair(code_hash, proof_hash, expires_at, confirmed_by)
      VALUES ($2,$3,now()+interval '10 minutes',$1)`, [key(subject), "synthetic-code-" + subject, "synthetic-proof-" + subject]);
    for (let i = 0; i < n; i++) await admin.query(`INSERT INTO ${SCHEMA}.dossier_reader_job
      (id,account_key,thread_key,request_key,created_at,expires_at,correct_until,candidate,digest)
      VALUES ($1,$2,$3,$3,now(),now()+interval '1 day',now()+interval '2 days','{}'::jsonb,'synthetic')`,
      [deterministicUuid("w169-reader-" + subject + i), key(subject), "w169-thread-" + i]);
  };
  const expectEffect = (effect: { outcome: string; count: number | null }, expected: string, count: number) =>
    deepStrictEqual(effect, { outcome: expected, count });
  try {
    for (const subject of [...subjects, developer]) await service.acceptFreeContributor(subject, FREE_AGREEMENT);
    for (const subject of [all, foreign, failure]) {
      assert(await service.setKeepFullCallLog(key(subject), true), "W169_LOG_OPT_IN");
      assert(await service.setConversationLearning(key(subject), true), "W169_LEARNING_OPT_IN");
      await logCall(subject);
    }
    await logCall(all); await logCall(developer); // Developer default on, not a saved opt-in.
    await seedReader(all, 2, true); await seedReader(foreign, 1, true); await seedReader(failure, 1, false);
    assert(await service.setKeepFullCallLog(key(empty), false) && await records.setPreference(key(empty), false) &&
      await service.setConversationLearning(key(empty), false), "W169_OFF_CHOICES");
    const choices = await service.saveAnswerPreferences(key(all), null,
      { terms: "more", length: "detailed", layout: "paragraphs", subjects: {} });
    assert(choices !== null, "W169_ANSWER_PREFS");
    await expectPermissionDenied(() => restricted.query("SELECT payload FROM " + SCHEMA + ".research_full_call_log"));
    await expectPermissionDenied(() => restricted.query("SELECT reader_hash FROM " + SCHEMA + ".dossier_reader_account"));
    await expectPermissionDenied(() => restricted.query("SELECT candidate FROM " + SCHEMA + ".dossier_reader_job"));
    for (const role of ["askrigor_reader", "askrigor_research_review", "askrigor_error_log_reader"])
      assert(!(await admin.query<{ allowed: boolean }>("SELECT has_function_privilege($1,$2,'EXECUTE') AS allowed",
        [role, SCHEMA + ".research_withdrawal_counts(text)"])).rows[0]?.allowed, "W169_COUNT_ROLE_TOO_WIDE");
    await proposal(all, "all-pending-one"); await proposal(all, "all-pending-two");
    await proposal(all, "all-accepted", true);
    await proposal(pending, "pending-only");
    await proposal(foreign, "foreign-one"); await proposal(foreign, "foreign-two"); await proposal(foreign, "foreign-three");
    await proposal(foreign, "foreign-accepted", true);
    await proposal(failure, "failure-pending"); await proposal(race, "race-pending");
    for (const subject of [all, foreign, failure, race, failureNotice, developer]) assert(
      await records.setPreference(key(subject), true), "W169_RECORD_PREFERENCE");
    await step(all, 1); await step(all, 2); await step(all, 3);
    await step(foreign, 1); await step(failure, 1); await step(race, 1); await step(developer, 1);
    await records.noteFailure(key(failureNotice), false, new Date(Date.now() + 1000).toISOString(), "synthetic-w169-notice");
    const sent = await call(shared, { action: "share_answer", later_inputs: { sharedAnswer: {
      question: "What did the synthetic study find?", answer: "Synthetic result.", confirmed: true,
    } } });
    const copy = manageResearchAccessRuntimeOutputSchema.parse(sent.structuredContent).sharedAnswer;
    assert(copy !== undefined && !sent.isError, "W169_SHARED_ONLY_ACCOUNT_COULD_NOT_SEND");

    const allPreview = await preview(all);
    expectCounts(allPreview.report, 2, 1, "would_delete", 3);
    assert(allPreview.text.includes("2 pending contributions would be withdrawn") &&
      allPreview.text.includes("1 accepted contribution would stay") &&
      allPreview.text.includes("3 saved steps): would be deleted"), "W169_PREVIEW_WORDS");
    expectCounts(await service.previewWithdrawal(all, false), 2, 1, "deleted", 3);
    deepStrictEqual(await state(all), { pending: 2, accepted: 1, withdrawn: 0, steps: 3 });
    const beforeExtras = await extraState(all);
    deepStrictEqual(beforeExtras, { full_log: 2, paired: true, pending_pair: false, waiting: 2,
      learning: true, keep_full_call_log: true, keep_research_record: true });
    expectEffect(allPreview.report.fullLog, "would_delete", beforeExtras.full_log);
    expectEffect(allPreview.report.readerPairing, "would_delete", 1);
    expectEffect(allPreview.report.waitingCopies, "would_delete", beforeExtras.waiting);
    expectEffect(allPreview.report.learning, "would_delete", 1);
    assert(allPreview.text.includes("Full call log (2 saved calls): would be deleted.") &&
      allPreview.text.includes("Your dossier reader pairing: would be ended.") &&
      allPreview.text.includes("Dossier copies waiting to be read (2): would be erased.") &&
      allPreview.text.includes("Automatic follow-up learning: would be turned off.") &&
      allPreview.text.includes("research-record/all/download"), "W169_PREVIEW_EXTRA_EFFECTS");
    // Change the pending AND full-log counts between preview and confirmation.
    await proposal(all, "arrived-after-preview"); await logCall(all);
    const atConfirmation = await extraState(all);
    const complete = report(await confirm(all, allPreview.code));
    expectCounts(complete.report, 3, 1, "deleted", 3);
    assert(complete.text.includes("3 pending contributions were withdrawn") && complete.text.includes("1 accepted contribution remains") &&
      complete.text.includes("3 saved steps): was deleted") && complete.text.includes("14 days"), "W169_RESULT_WORDS");
    expectEffect(complete.report.fullLog, "deleted", atConfirmation.full_log);
    assert(atConfirmation.full_log === 3, "W169_LOG_ARRIVED_AFTER_PREVIEW");
    expectEffect(complete.report.readerPairing, "deleted", 1);
    expectEffect(complete.report.waitingCopies, "deleted", atConfirmation.waiting);
    expectEffect(complete.report.learning, "deleted", 1);
    assert(complete.text.includes("Full call log (3 saved calls): was deleted.") &&
      complete.text.includes("Your dossier reader pairing: was ended.") &&
      complete.text.includes("Dossier copies waiting to be read (2): were erased.") &&
      complete.text.includes("Automatic follow-up learning: was turned off.") &&
      complete.text.includes("saved answer preferences") && complete.text.includes("Gemini links stay connected"), "W169_RESULT_EXTRA_EFFECTS");
    deepStrictEqual(await extraState(all), { full_log: 0, paired: false, pending_pair: false, waiting: 0,
      learning: false, keep_full_call_log: null, keep_research_record: null });
    deepStrictEqual(await service.readAnswerPreferences(key(all)), choices);
    deepStrictEqual(await extraState(foreign), { full_log: 1, paired: true, pending_pair: false, waiting: 1,
      learning: true, keep_full_call_log: true, keep_research_record: true });
    throws(() => expectEffect(complete.report.fullLog, "deleted", beforeExtras.full_log));
    checks.push("w169_full_log_actual_count_pairing_waiting_copies_learning_and_other_account_unchanged");
    assert((await service.inspect(all)).status === "REVOKED", "W169_CONFIRMATION_DID_NOT_REVOKE");
    expectCounts(await service.previewWithdrawal(all, false), 0, 1, "none", 0);
    deepStrictEqual(await state(all), { pending: 0, accepted: 1, withdrawn: 3, steps: 0 });
    expectCounts(await service.previewWithdrawal(foreign, false), 3, 1, "deleted", 1);
    // Deliberately wrong receipts: cached preview count, accepted included in withdrawn,
    // another account counted, and an inflated record count must each fail the same oracle.
    for (const wrong of [
      { ...complete.report, pending: allPreview.report.pending },
      { ...complete.report, pending: 4 },
      { ...complete.report, pending: 6, accepted: 2 },
      { ...complete.report, accepted: 0 },
      { ...complete.report, record: { outcome: "deleted", steps: 4 } },
    ]) throws(() => expectCounts(wrong, 3, 1, "deleted", 3));
    checks.push("w169_transaction_counts_preview_changes_foreign_account_and_deliberately_wrong_counts");

    for (const [subject, n] of [[empty, 0], [pending, 1], [shared, 0]] as const) {
      const before = await preview(subject);
      expectCounts(before.report, n, 0, "none", 0);
      assert(!before.text.includes("0 pending contributions") && !before.text.includes("0 accepted contributions") &&
        !before.text.includes("no saved research record") && !before.text.includes("research-record/all/download"), "W169_PREVIEW_LISTS_ABSENT_ITEMS");
      for (const effect of [before.report.fullLog, before.report.readerPairing, before.report.waitingCopies, before.report.learning])
        expectEffect(effect, "none", 0);
      assert(!/Full call log \(|Your dossier reader pairing:|Dossier cop(?:y|ies) waiting|Automatic follow-up learning:/u.test(before.text),
        "W169_PREVIEW_NAMES_ABSENT_EXTRA_ITEMS");
      const after = report(await confirm(subject, before.code));
      expectCounts(after.report, n, 0, "none", 0);
      for (const effect of [after.report.fullLog, after.report.readerPairing, after.report.waitingCopies, after.report.learning])
        expectEffect(effect, "none", 0);
      assert(!/Full call log \(|Your dossier reader pairing:|Dossier cop(?:y|ies) waiting|Automatic follow-up learning:|research-record\/all\/download/u.test(after.text),
        "W169_RESULT_NAMES_ABSENT_EXTRA_ITEMS");
      assert(after.report.sharedCopy === "unknown" && after.text.includes("delete_shared_answer") &&
        after.text.includes("90 days"), "W169_SHARED_COPY_NOT_ACCOUNT_LINKED");
    }
    deepStrictEqual(await extraState(empty), { full_log: 0, paired: false, pending_pair: false, waiting: 0,
      learning: false, keep_full_call_log: false, keep_research_record: false });
    assert(vault.list().length === 1, "W169_REVOKE_ERASED_SHARED_COPY");
    const deleted = await call(shared, { action: "delete_shared_answer", later_inputs: { shareCode: copy.code } });
    assert(deleted.structuredContent?.sharedAnswerDeleted === true && vault.list().length === 0, "W169_CODE_CANNOT_DELETE_AFTER_REVOKE");
    checks.push("w169_empty_pending_only_shared_only_and_real_code_deletion_after_revoke");

    const notice = await preview(failureNotice);
    expectCounts(notice.report, 0, 0, "would_delete", 0);
    expectCounts(report(await confirm(failureNotice, notice.code)).report, 0, 0, "deleted", 0);
    checks.push("w169_failure_notice_without_steps_is_a_saved_record");
    const devPreview = await preview(developer);
    expectCounts(devPreview.report, 0, 0, "would_keep", 1);
    const devBefore = await extraState(developer);
    assert(devBefore.full_log === 1, "W169_DEVELOPER_LOG_FIXTURE");
    expectEffect(devPreview.report.fullLog, "would_delete", devBefore.full_log);
    const devAfter = report(await confirm(developer, devPreview.code));
    expectCounts(devAfter.report, 0, 0, "kept", 1);
    expectEffect(devAfter.report.fullLog, "deleted", devBefore.full_log);
    assert(devAfter.text.includes("Full call log (1 saved call): was deleted.") &&
      (await extraState(developer)).full_log === 0, "W169_DEVELOPER_FULL_LOG_MUST_BE_DELETED");
    deepStrictEqual(await state(developer), { pending: 0, accepted: 0, withdrawn: 0, steps: 1 });
    checks.push("w169_developer_record_kept_full_log_deleted_as_previewed");

    // An actual fault in PostgreSQL after the account update and record purge, before withdrawing its proposal.
    const failedPreview = await preview(failure);
    const failureExtras = await extraState(failure);
    expectEffect(failedPreview.report.readerPairing, "would_delete", 1);
    expectEffect(failedPreview.report.waitingCopies, "would_delete", 1);
    await admin.query(`CREATE FUNCTION ${SCHEMA}.w169_fail_withdrawal() RETURNS trigger LANGUAGE plpgsql AS
      $$ BEGIN RAISE EXCEPTION 'synthetic W169 withdrawal failure'; END $$;
      CREATE TRIGGER w169_fail_withdrawal BEFORE UPDATE OF status ON ${SCHEMA}.research_contribution_proposals
      FOR EACH ROW WHEN (NEW.status = 'WITHDRAWN' AND NEW.account_key = '${key(failure)}')
      EXECUTE FUNCTION ${SCHEMA}.w169_fail_withdrawal()`);
    try {
      const result = await confirm(failure, failedPreview.code);
      assert(result.isError && !result.structuredContent?.withdrawal, "W169_FAILED_TRANSACTION_CLAIMED_SUCCESS");
      assert((await service.inspect(failure)).status === "ACTIVE", "W169_FAILED_TRANSACTION_REVOKED");
      expectCounts(await service.previewWithdrawal(failure, false), 1, 0, "deleted", 1);
      deepStrictEqual(await state(failure), { pending: 1, accepted: 0, withdrawn: 0, steps: 1 });
      deepStrictEqual(await extraState(failure), failureExtras);
    } finally {
      await admin.query(`DROP TRIGGER w169_fail_withdrawal ON ${SCHEMA}.research_contribution_proposals;
        DROP FUNCTION ${SCHEMA}.w169_fail_withdrawal()`);
    }
    checks.push("w169_failed_database_withdrawal_rolls_back_account_record_proposals_and_claims_nothing");
    const outcomes = await Promise.all([1, 2].map(() => service.revokeWithResult(race,
      { developer: false, confirmRecordDeletion: true })));
    const sorted = outcomes.map(result => result.withdrawal).sort((a, b) => a.pending! - b.pending!);
    expectCounts(sorted[0]!, 0, 0, "none", 0);
    expectCounts(sorted[1]!, 1, 0, "deleted", 1);
    expectCounts(await service.previewWithdrawal(foreign, false), 3, 1, "deleted", 1);
    deepStrictEqual(await state(race), { pending: 0, accepted: 0, withdrawn: 1, steps: 0 });
    deepStrictEqual(await state(foreign), { pending: 3, accepted: 1, withdrawn: 0, steps: 1 });
    checks.push("w169_two_database_withdrawals_count_each_pending_contribution_and_record_step_once");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

/**
 * The public user count on the access role: active accounts made by the start of the count's day outside the owner's
 * keys and the dev references, and of those, the accounts with an answered call from 7 days before the count up to the
 * start of its day. Synthetic rows only, removed afterwards.
 */
async function verifyUserCounts(context: { admin: Pool; restricted: Pool; checks: string[] }): Promise<void> {
  const { admin, restricted, checks } = context;
  const at = new Date("2026-11-21T00:30:00.000Z");
  const upTo = new Date("2026-11-21T00:00:00.000Z");
  const day = 24 * 60 * 60 * 1_000;
  const key = (label: string) => createHash("sha256").update(`user-counts:${label}`).digest("hex");
  const [owner, dev, used, quiet, refusedOnly, oldCall, revoked, today] =
    ["owner", "dev", "used", "quiet", "refused-only", "old-call", "revoked", "made-today"].map(key) as [string, string,
      string, string, string, string, string, string];
  const signedInOnly = key("signed-in-only");
  // Earlier checks' accounts are left out by key, so the count sees only this check's rows.
  const earlier = (await admin.query<{ account_key: string }>(`SELECT account_key FROM ${SCHEMA}.research_use_accounts`))
    .rows.map((row) => row.account_key.trim());
  const ours = [owner, dev, used, quiet, refusedOnly, oldCall, revoked, today, signedInOnly];
  const created = new Date(at.getTime() - 10 * day);
  try {
    for (const accountKey of [owner, dev, used, quiet, refusedOnly, oldCall]) {
      await admin.query(`INSERT INTO ${SCHEMA}.research_use_accounts
        (account_key, status, mode, notice_version, agreement_json, activated_at, revoked_at, created_at, updated_at)
        VALUES ($1, 'ACTIVE', 'PAID_PRIVATE', NULL, '{}'::jsonb, $2, NULL, $2, $2)`, [accountKey, created]);
    }
    await admin.query(`INSERT INTO ${SCHEMA}.research_use_accounts
      (account_key, status, mode, notice_version, agreement_json, activated_at, revoked_at, created_at, updated_at)
      VALUES ($1, 'REVOKED', NULL, NULL, '{}'::jsonb, NULL, $2, $2, $2)`, [revoked, created]);
    // Made after the start of the count's day: it waits for the next day's count.
    const madeToday = new Date(upTo.getTime() + 1);
    await admin.query(`INSERT INTO ${SCHEMA}.research_use_accounts
      (account_key, status, mode, notice_version, agreement_json, activated_at, revoked_at, created_at, updated_at)
      VALUES ($1, 'ACTIVE', 'PAID_PRIVATE', NULL, '{}'::jsonb, $2, NULL, $2, $2)`, [today, madeToday]);
    const call = (accountKey: string, receivedAt: Date, outcome: "answered" | "refused") => admin.query(
      `INSERT INTO ${SCHEMA}.research_call_record
        (account_key, received_at, tool, action, route, chatgpt, outcome, code, duration_ms)
        VALUES ($1, $2, 'load_protocol', NULL, '/mcp', false, $3, NULL, 10)`, [accountKey, receivedAt, outcome]);
    await call(owner, new Date(at.getTime() - day), "answered");
    await call(dev, new Date(at.getTime() - day), "answered");
    await call(used, new Date(at.getTime() - day), "answered");
    await call(used, new Date(at.getTime() - 2 * day), "answered");
    await call(revoked, new Date(at.getTime() - day), "answered");
    await call(refusedOnly, new Date(at.getTime() - day), "refused");
    await call(oldCall, new Date(at.getTime() - RESEARCH_CALL_RECORD_RETENTION_MS), "answered");
    await call(quiet, new Date(upTo.getTime() + 1), "answered");
    await call(today, new Date(upTo.getTime() + 2), "answered");
    await call(signedInOnly, new Date(at.getTime() - day), "answered");
    const counts = new PostgresResearchUserCounts(restricted, SCHEMA);
    const result = await counts.counts({
      excludedAccountKeys: [...earlier, owner, "NOT-A-KEY"],
      excludedReferences: [dev.slice(0, 12), "x"],
      at,
      upTo,
    });
    // Counted: used, quiet, refused-only and old-call; of them only used had an answered call in the 7 days before.
    assert(result.accounts === 4 && result.usedLast7Days === 1, "USER_COUNTS_WRONG");
    const withOwner = await counts.counts({ excludedAccountKeys: earlier, excludedReferences: [], at, upTo });
    assert(withOwner.accounts === 6 && withOwner.usedLast7Days === 3, "USER_COUNTS_EXCLUSION_WRONG");
    checks.push("public_user_counts_two_aggregates_without_owner_and_dev_accounts");
  } finally {
    await admin.query(`DELETE FROM ${SCHEMA}.research_call_record WHERE account_key = ANY($1::text[])`, [ours]);
    await admin.query(`DELETE FROM ${SCHEMA}.research_use_accounts WHERE account_key = ANY($1::bpchar[])`, [ours]);
  }
}

async function verifyResearchErrorLog(context: { admin: Pool; restricted: Pool; checks: string[] }): Promise<void> {
  const { admin, restricted, checks } = context;
  const table = `${SCHEMA}.research_error_log`;
  const record = new PostgresResearchErrorLogStore(restricted, SCHEMA);
  const now = (await admin.query<{ now: Date }>("SELECT clock_timestamp() AS now")).rows[0]!.now;
  const cutoff = new Date(now.getTime() - RESEARCH_ERROR_LOG_RETENTION_MS);
  const fresh = now.toISOString();
  const key = (label: string) => createHash("sha256").update(`error-log-acceptance:${label}`).digest("hex");
  const optedIn = key("opted-in");
  const optedOut = key("opted-out");
  const absent = key("absent");
  const entry = { received_at: fresh, duration_ms: 20, tool: "search_pubmed",
    outcome: "error", app: "unknown", route: "/mcp/lean", paper_identifiers: [], kind: "source_timeout", source: "pubmed",
    shape: { fields: ["query"], word_counts: { query: 2 }, options: {} }, search_words: { query: "synthetic fixture" },
  } satisfies ResearchErrorLogEntry;
  const preferenceCases = [
    { label: "OPTED_IN", accountKey: optedIn, enabledByDefault: false, words: entry.search_words },
    { label: "OPTED_OUT", accountKey: optedOut, enabledByDefault: true, words: null },
    { label: "ABSENT_ACCOUNT", accountKey: absent, enabledByDefault: true, words: null },
  ].map((testCase, index) => ({ ...testCase, receivedAt: new Date(now.getTime() + index + 1).toISOString() }));
  const freshStamps = [fresh, ...preferenceCases.map(({ receivedAt }) => receivedAt)];
  const older = new Date(cutoff.getTime() - 1);
  const newer = new Date(cutoff.getTime() + 1);
  const wordsAt = (receivedAt: string) => admin.query<{ search_words: Record<string, string> | null }>(
    `SELECT search_words FROM ${table} WHERE received_at = $1`, [receivedAt]);
  try {
    await record.record(entry);
    await expectPermissionDenied(() => restricted.query(`SELECT search_words FROM ${table}`));
    const current = await wordsAt(fresh);
    assert(current.rows.length === 1 && current.rows[0]?.search_words === null, "ERROR_LOG_INSERT_WRONG");
    assert((await admin.query(`SELECT route FROM ${table} WHERE received_at = $1`, [fresh])).rows[0]?.route === "/mcp/lean",
      "ERROR_LOG_LEAN_ROUTE_WRONG");

    await admin.query(`INSERT INTO ${SCHEMA}.research_use_accounts
      (account_key, status, mode, notice_version, agreement_json, activated_at, revoked_at, created_at, updated_at, keep_failed_searches)
      VALUES ($1, 'ACTIVE', 'PAID_PRIVATE', NULL, '{}'::jsonb, $3, NULL, $3, $3, TRUE),
             ($2, 'ACTIVE', 'PAID_PRIVATE', NULL, '{}'::jsonb, $3, NULL, $3, $3, FALSE)`, [optedIn, optedOut, now]);
    for (const { label, accountKey, enabledByDefault, words, receivedAt } of preferenceCases) {
      await record.recordWithFailedSearchPreference({ ...entry, received_at: receivedAt }, accountKey, enabledByDefault);
      const result = await wordsAt(receivedAt);
      assert(result.rows.length === 1 && isDeepStrictEqual(result.rows[0]?.search_words, words), `ERROR_LOG_${label}_WRONG`);
    }
    checks.push("research_error_log_only_keeps_words_for_an_existing_opted_in_account");

    const canonical = await admin.query<{ allowed: boolean }>(
      "SELECT has_table_privilege('askrigor_reader', $1, 'SELECT') AS allowed", [table]);
    assert(canonical.rows[0]?.allowed === false, "ERROR_LOG_EXPOSED_TO_CANONICAL_READER");

    await admin.query(`INSERT INTO ${table} (received_at, duration_ms, tool, outcome, app, paper_identifiers)
      SELECT stamp, 10001, 'search_pubmed', 'slow', 'unknown', '[]'::jsonb FROM unnest($1::timestamptz[]) AS calls(stamp)`,
    [[older, cutoff, newer]]);
    assert(await record.sweep(now) === 2, "ERROR_LOG_RETENTION_DELETE_WRONG");
    const remaining = await admin.query<{ received_at: Date }>(`SELECT received_at FROM ${table} ORDER BY received_at`);
    assert(isDeepStrictEqual(remaining.rows.map(({ received_at }) => received_at.toISOString()),
      [newer.toISOString(), ...freshStamps]), "ERROR_LOG_RETENTION_REMAINING_WRONG");
    checks.push("research_error_log_restricted_writer_and_exact_30_day_expiry");
  } finally {
    await admin.query(`DELETE FROM ${table} WHERE tool = 'search_pubmed' AND received_at = ANY($1::timestamptz[])`,
      [[...freshStamps, older, cutoff, newer]]);
    await admin.query(`DELETE FROM ${SCHEMA}.research_use_accounts WHERE account_key IN ($1, $2)`, [optedIn, optedOut]);
  }
}

async function verifyFullCallLogs(context: { admin: Pool; restricted: Pool; maintainer: Pool; checks: string[]; accessUrl: string }): Promise<void> {
  const { admin, restricted, maintainer, checks, accessUrl } = context;
  const table = SCHEMA + ".research_full_call_log";
  const store = new PostgresResearchFullCallLogStore(restricted, SCHEMA);
  const accountStore = new PostgresResearchContributorAccessStore({ connectionString: accessUrl, schema: SCHEMA });
  const service = new ResearchContributorAccessService({ store: accountStore, identitySecret: Buffer.alloc(32, 72) });
  const subject = "auth0|synthetic-log-db-fixture";
  const key = service.accountKeyForSubject(subject);
  const devSubject = "auth0|synthetic-log-db-dev";
  const dev = service.accountKeyForSubject(devSubject);
  const now = async () => (await admin.query<{ t: Date }>("SELECT clock_timestamp() AS t")).rows[0]!.t;
  const entry = (account_key: string, t: Date): ResearchFullCallLogEntry => ({
    account_key, received_at: t.toISOString(), duration_ms: 71, route: "/mcp", app: "chatgpt", tool: "search_pubmed",
    outcome: "answered", payload: '{"arguments":{"query":"synthetic"},"result":{"content":[],"structuredContent":{}}}',
  });
  const count = async (key: string) => Number((await admin.query("SELECT count(*) AS n FROM " + table +
    " WHERE account_key = $1", [key])).rows[0]!.n);
  const earlier = await now();
  const errorStore = new PostgresResearchErrorLogStore(restricted, SCHEMA);
  const errorTable = SCHEMA + ".research_error_log";
  const errorTimes: Date[] = [];
  try {
    await admin.query("INSERT INTO " + SCHEMA + ".research_use_accounts " +
      "(account_key,status,mode,activated_at,created_at,updated_at) " +
      "VALUES ($1,'ACTIVE','PAID_PRIVATE',$3,$3,$3),($2,'ACTIVE','PAID_PRIVATE',$3,$3,$3)", [key, dev, earlier]);
    assert(!await store.record(entry(key, earlier), false), "FULL_LOG_DEFAULT_OFF");
    assert(await store.record({ ...entry(dev, earlier), route: "/mcp/lean" }, true), "FULL_LOG_DEV_DEFAULT_ON");
    assert((await admin.query(`SELECT route FROM ${table} WHERE account_key = $1`, [dev])).rows[0]?.route === "/mcp/lean",
      "FULL_LOG_LEAN_ROUTE_WRONG");
    assert(await service.setKeepFullCallLog(dev, false) && await count(dev) === 0, "FULL_LOG_OFF_DELETES");
    assert(!await store.record(entry(dev, await now()), true), "FULL_LOG_EXPLICIT_OFF_OVERRIDES_DEV");

    assert(await service.setKeepFullCallLog(key, true), "FULL_LOG_OPT_IN");
    assert(!await store.record(entry(key, earlier), false), "FULL_LOG_HONORS_CONSENT_TIME");
    const fresh = new Date((await now()).getTime() + 100);
    const row = entry(key, fresh);
    let rejectedOversize = false;
    try {
      await store.record({ ...row, payload: "x".repeat(FULL_CALL_LOG_PAYLOAD_BYTES + 1) }, false);
    } catch (error) {
      rejectedOversize = (error as { code?: string }).code === "23514" || (error as Error).message === "RESEARCH_RECORD_BACKFILL_INVALID_PAYLOAD";
    }
    assert(rejectedOversize, "FULL_LOG_SQL_BYTE_CAP");
    const accepted = await Promise.all(Array.from({ length: FULL_CALL_LOG_OPT_IN_DAILY_CALLS + 2 }, () => store.record(row, false)));
    assert(accepted.filter(Boolean).length === FULL_CALL_LOG_OPT_IN_DAILY_CALLS &&
      await count(key) === FULL_CALL_LOG_OPT_IN_DAILY_CALLS, "FULL_LOG_OPT_IN_UTC_DAY_CAP");
    assert(await service.setKeepFullCallLog(dev, true), "FULL_LOG_DEV_REENABLE");
    const devRow = entry(dev, new Date(Math.max(fresh.getTime() + 100, (await now()).getTime() + 1)));
    const devAccepted = await Promise.all(Array.from({ length: FULL_CALL_LOG_DEV_DAILY_CALLS + 2 }, () => store.record(devRow, true)));
    assert(devAccepted.filter(Boolean).length === FULL_CALL_LOG_DEV_DAILY_CALLS &&
      await count(dev) === FULL_CALL_LOG_DEV_DAILY_CALLS, "FULL_LOG_DEV_UTC_DAY_CAP");
    await expectPermissionDenied(() => restricted.query("SELECT payload FROM " + table));
    await expectPermissionDenied(() => restricted.query("DELETE FROM " + table));
    assert((await admin.query("SELECT relpersistence FROM pg_class WHERE oid = $1::regclass", [table]))
      .rows[0]?.relpersistence === "u", "FULL_LOG_UNLOGGED");
    assert((await admin.query("SELECT has_table_privilege('askrigor_reader', $1, 'SELECT') AS allowed", [table]))
      .rows[0]?.allowed === false, "FULL_LOG_CANONICAL_READER_EXCLUDED");
    // Insert an old row as the administrator to exercise retention independent of append's time guard.
    await admin.query("INSERT INTO " + table + " (account_key,received_at,duration_ms,route,app,tool,outcome,payload,daily_cap)" +
      " VALUES ($1,clock_timestamp()-interval '720 hours',0,'/mcp','chatgpt','search_pubmed','answered','{}',$2)",
      [key, FULL_CALL_LOG_OPT_IN_DAILY_CALLS]);
    assert(await store.sweep() === 1 && await count(key) === FULL_CALL_LOG_OPT_IN_DAILY_CALLS, "FULL_LOG_EXPIRY");

    const reasons = [...SIGN_IN_REFUSALS, "absent", "scope_missing", "expired"] as const;
    for (const [index, reason] of reasons.entries()) {
      const stamp = new Date(fresh.getTime() + index);
      errorTimes.push(stamp);
      await errorStore.record({
        received_at: stamp.toISOString(), duration_ms: 20, tool: "manage_research_access", app: "chatgpt", route: "/mcp",
        outcome: "error", kind: "auth_refused", source: "server", paper_identifiers: [],
        shape: { fields: [], word_counts: {}, options: {} },
        sign_in: { reason, challenge: reason === "scope_missing" ? "insufficient_scope" : "invalid_token",
          ...(reason === "expired" ? { verified: { expired: true, expiredMinutes: index === 0 ? 2 : 8,
            researchUse: true, offlineAccess: false } } : {}) },
      });
    }
    const stored = (await admin.query("SELECT * FROM " + errorTable + " WHERE received_at = ANY($1::timestamptz[]) " +
      "AND tool = 'manage_research_access' ORDER BY received_at", [errorTimes])).rows;
    assert(isDeepStrictEqual(stored.map(({ sign_in }) => sign_in.reason), [...reasons]), "SIGN_IN_LOG_REASONS");
    const storedText = JSON.stringify(stored);
    assert(!/synthetic-log-db-fixture|account_key|client_id|authorization|access_token/.test(storedText), "SIGN_IN_LOG_PRIVATE_FIELDS");

    const reader = await maintainer.connect();
    try {
      assert((await reader.query("SELECT current_user AS name")).rows[0]?.name === "askrigor_error_log_maintainer",
        "ACTUAL_MAINTAINER_LOGIN");
      assert((await reader.query("SHOW default_transaction_read_only")).rows[0]?.default_transaction_read_only === "on",
        "MAINTAINER_READ_ONLY_DEFAULT");
      await reader.query("BEGIN READ ONLY");
      // Exercise all four inherited migration-0055 functions on the same login. The existing
      // test data below exercises the error and full-call readers through their real CLI formatter.
      const reference = key.slice(0, 12);
      await reader.query(`SELECT * FROM ${SCHEMA}.resolve_research_record_account($1)`, [reference]);
      const record = await reader.query(`SELECT ${SCHEMA}.list_research_record($1) AS record`, [key]);
      assert(Array.isArray(record.rows[0]?.record.groups), "MAINTAINER_RECORD_LIST");
      await reader.query(`SELECT * FROM ${SCHEMA}.read_research_record_steps($1,'all',NULL,NULL,NULL,NULL,10,0,NULL,false)`, [key]);
      const hints = await reader.query(`SELECT * FROM ${SCHEMA}.research_record_hint_counts($1,$2,$3)`,
        [key, earlier, new Date(Date.parse(devRow.received_at) + 1_000)]);
      assert(hints.rowCount === 5, "MAINTAINER_RECORD_HINTS");
      const printed: string[] = [];
      const window = { from: earlier, to: new Date(Date.parse(devRow.received_at) + 1_000) };
      const coordinator = await readMaintainerSnapshot(reader, [window.from, window.to]);
      const signInEntries = coordinator.entries!.filter(({ tool, kind }) => tool === "manage_research_access" && kind === "auth_refused");
      assert(signInEntries.length === reasons.length &&
        signInEntries.every((entry) => !Object.hasOwn(entry, "route") && !Object.hasOwn(entry, "sign_in")),
        "COORDINATOR_WINDOW_RETURNS_LOG_ROWS_WITHOUT_SIGN_IN_DETAIL");
      const weekly = await readMaintainerSnapshot(reader, []);
      assert(weekly.entries === undefined && weekly.counts.length > 0 &&
        weekly.counts.every((entry) => !Object.hasOwn(entry, "search_words") && !Object.hasOwn(entry, "shape") &&
          !Object.hasOwn(entry, "paper_identifiers")), "COORDINATOR_WEEKLY_ONLY_COUNTS");
      await printResearchLogs(reader, SCHEMA, window, (line) => printed.push(line));
      const expiredGroups = JSON.parse(printed[0]!).counts.filter(({ reason }: { reason?: string }) => reason === "expired");
      assert(expiredGroups.length === 1 && expiredGroups[0].calls === "2" &&
        expiredGroups[0].expired_minutes_min === 2 && expiredGroups[0].expired_minutes_median === 5 &&
        expiredGroups[0].expired_minutes_max === 8, "ERROR_LOG_READER_GROUPS_DIFFERENT_EXPIRY_MINUTES");
      printed.length = 0;
      await printResearchLogs(reader, SCHEMA, { ...window, account: key.slice(0, 12) }, (line) => printed.push(line));
      const capMessage = "This day reached the daily cap; later calls were not kept.";
      assert(printed.length === FULL_CALL_LOG_OPT_IN_DAILY_CALLS + 1 && printed[0] === capMessage &&
        printed.slice(1).every((line) => JSON.parse(line).payload === row.payload), "FULL_LOG_READER_SINGLE_ACCOUNT_PAGINATION");
      printed.length = 0;
      await printResearchLogs(reader, SCHEMA, { from: new Date(devRow.received_at), to: window.to, account: dev },
        (line) => printed.push(line));
      assert(printed.length === FULL_CALL_LOG_DEV_DAILY_CALLS + 1 && printed[0] === capMessage &&
        printed.slice(1).every((line) => JSON.parse(line).received_at === devRow.received_at), "FULL_LOG_READER_DEV_CAP_NOTICE");
      printed.length = 0;
      await printResearchLogs(reader, SCHEMA, { from: new Date(fresh.getTime() + 1), to: window.to, account: key.slice(0, 12) },
        (line) => printed.push(line));
      assert(isDeepStrictEqual(printed, [capMessage]), "FULL_LOG_READER_CAP_NOTICE_WITHOUT_DISPLAYED_ROWS");
      await reader.query("COMMIT");
      // Default read-only alone is insufficient: ask for a read-write transaction and prove
      // the login lacks table writes, raw record access, record erasure and SET ROLE.
      for (const sql of [
        `UPDATE ${errorTable} SET duration_ms = 1 WHERE false`,
        `DELETE FROM ${table} WHERE false`,
        `SELECT * FROM ${SCHEMA}.research_record_steps LIMIT 0`,
        `SELECT * FROM ${SCHEMA}.research_use_accounts LIMIT 0`,
        `SELECT ${SCHEMA}.delete_research_record('invalid','all',NULL)`,
        "SET ROLE askrigor_error_log_reader",
      ]) {
        await reader.query("BEGIN READ WRITE");
        try { await expectPermissionDenied(() => reader.query(sql)); }
        finally { await reader.query("ROLLBACK"); }
      }
      checks.push("maintainer_real_login_reconciles_error_full_call_and_four_record_reads_without_writes");
    } finally { reader.release(); }

    await service.revoke(subject);
    assert(await count(key) === 0 && !await store.record(entry(key, await now()), false), "FULL_LOG_REVOKE_DELETES");
    await service.acceptFreeContributor(subject, FREE_AGREEMENT);
    assert(!await store.record(entry(key, await now()), false), "FULL_LOG_REACCEPT_STARTS_OFF");
    assert(await service.setKeepFullCallLog(key, true) &&
      await store.record(entry(key, new Date((await now()).getTime() + 1)), false), "FULL_LOG_REACCEPT_CAN_OPT_IN_AGAIN");
    assert(await service.setKeepFullCallLog(dev, false), "FULL_LOG_DEV_EXPLICIT_OPT_OUT");
    await service.revoke(devSubject);
    await service.acceptFreeContributor(devSubject, FREE_AGREEMENT);
    assert(!await store.record(entry(dev, await now()), true), "FULL_LOG_DEV_OPT_OUT_SURVIVES_REVOKE");

    const bounded = await restricted.query<{ saved: boolean }>(
      "SELECT " + SCHEMA + ".append_research_full_call_log($1,false,clock_timestamp(),0," +
      "'/mcp','chatgpt','search_pubmed','answered',NULL,NULL,'{}',9999) AS saved", [key]);
    const caps = (await admin.query<{ daily_cap: number }>("SELECT daily_cap FROM " + table +
      " WHERE account_key = $1 ORDER BY id", [key])).rows.map((row) => row.daily_cap);
    assert(bounded.rows[0]?.saved === true && isDeepStrictEqual(caps, [FULL_CALL_LOG_OPT_IN_DAILY_CALLS, 5000]),
      "FULL_LOG_CAP_BOUNDED_IN_POSTGRES");
    checks.push("full_call_log_consent_utc_quota_payload_cap_expiry_revoke_and_scoped_reader");
  } finally {
    await admin.query("DELETE FROM " + errorTable + " WHERE received_at = ANY($1::timestamptz[])", [errorTimes]);
    await admin.query("DELETE FROM " + table + " WHERE account_key IN ($1,$2)", [key, dev]);
    await admin.query("DELETE FROM " + SCHEMA + ".research_use_accounts WHERE account_key IN ($1,$2)", [key, dev]);
    await accountStore.close();
  }
}

async function verifyCallRecord(context: { admin: Pool; restricted: Pool; checks: string[] }): Promise<void> {
  const { admin, restricted, checks } = context;
  const applied = await admin.query(`SELECT migration_id FROM ${SCHEMA}.schema_migrations
    WHERE migration_id = '0032_research_call_record'`);
  assert(applied.rowCount === 1, "MIGRATION_0032_NOT_APPLIED");
  const record = new PostgresResearchCallRecordStore(restricted, SCHEMA);
  const at = new Date("2026-11-09T11:52:03.000Z");
  const before = new Date(at.getTime() - RESEARCH_CALL_RECORD_RETENTION_MS);
  const accountKey = "synthetic-call-record-own-key";
  const otherKey = "synthetic-call-record-other-key";
  const entry = { accountKey, receivedAt: at, tool: "manage_research_access", action: "inspect",
    route: "/mcp" as const, chatgpt: true, outcome: "answered" as const, code: null, durationMs: 400 };
  await record.record(entry);
  await record.record({ ...entry, accountKey: otherKey, route: "/mcp/lean" });
  assert((await record.list(otherKey, at))[0]?.route === "/mcp/lean", "CALL_RECORD_LEAN_ROUTE_WRONG");
  const snapshot = async () => JSON.stringify({
    rows: (await admin.query(`SELECT * FROM ${SCHEMA}.research_call_record ORDER BY account_key, received_at`)).rows,
    table: (await admin.query(`SELECT c.oid, c.relfilenode, c.relacl, a.attname, a.atttypid, a.attnotnull
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace JOIN pg_attribute a ON a.attrelid = c.oid
      WHERE n.nspname = $1 AND c.relname = 'research_call_record' ORDER BY a.attnum`, [SCHEMA])).rows,
    constraints: (await admin.query(`SELECT conname, pg_get_constraintdef(oid) AS definition FROM pg_constraint
      WHERE conrelid = '${SCHEMA}.research_call_record'::regclass ORDER BY conname`)).rows,
    indexes: (await admin.query(`SELECT indexname, indexdef FROM pg_indexes
      WHERE schemaname = $1 AND tablename = 'research_call_record' ORDER BY indexname`, [SCHEMA])).rows,
  });
  const original = await snapshot();
  const migration = (await readFile(resolve("packages/evidence-repository/migrations/0032_research_call_record.sql"), "utf8"))
    .replaceAll("__SCHEMA__", SCHEMA);
  await admin.query(migration);
  await admin.query(migration);
  assert(await snapshot() === original, "CALL_RECORD_MIGRATION_NOT_IDEMPOTENT");

  for (const privilege of ["INSERT", "SELECT", "DELETE", "UPDATE", "TRUNCATE", "REFERENCES", "TRIGGER"]) {
    const result = await restricted.query<{ allowed: boolean }>(
      `SELECT has_table_privilege(current_user, $1, $2) AS allowed`, [`${SCHEMA}.research_call_record`, privilege]);
    assert(result.rows[0]?.allowed === ["INSERT", "SELECT", "DELETE"].includes(privilege),
      "CALL_RECORD_ROLE_PRIVILEGES_WRONG");
  }
  await expectPermissionDenied(() => restricted.query(`UPDATE ${SCHEMA}.research_call_record SET duration_ms = 1`));
  await expectPermissionDenied(() => restricted.query(`TRUNCATE ${SCHEMA}.research_call_record`));
  await expectPermissionDenied(() => restricted.query(`ALTER TABLE ${SCHEMA}.research_call_record ADD COLUMN forbidden text`));
  const reader = await admin.query<{ allowed: boolean }>(
    `SELECT has_table_privilege('askrigor_reader', $1, 'SELECT') AS allowed`, [`${SCHEMA}.research_call_record`]);
  assert(reader.rows[0]?.allowed === false, "CALL_RECORD_EXPOSED_TO_CANONICAL_READER");

  const values: unknown[] = [accountKey, at, "load_protocol", null, "/mcp", false, "answered", null, 0];
  for (const [index, bad] of [[2, "Bad tool"], [2, "a".repeat(65)], [3, "Bad action"], [7, "Bad code"],
    [4, "/actions"], [6, "unknown"], [8, -1], [8, 86_400_001]] as const) {
    const invalid = [...values];
    invalid[index] = bad;
    await expectCode(() => restricted.query(`INSERT INTO ${SCHEMA}.research_call_record
      (account_key, received_at, tool, action, route, chatgpt, outcome, code, duration_ms)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, invalid), "23514");
  }
  const own = await record.list(accountKey, at);
  assert(own.length === 1 && own[0]?.accountKey === accountKey && own[0]?.tool === entry.tool,
    "CALL_RECORD_ACCOUNT_ISOLATION_FAILED");
  await record.record({ ...entry, receivedAt: new Date(before.getTime() - 1) });
  await record.record({ ...entry, accountKey: otherKey, receivedAt: new Date(before.getTime() - 1) });
  await record.record({ ...entry, receivedAt: before });
  await record.record({ ...entry, receivedAt: new Date(before.getTime() + 1) });
  assert((await record.list(accountKey, at)).length === 2, "CALL_RECORD_SEVEN_DAY_BOUNDARY_WRONG");
  // Greptile's review of 12 Nov 2026: list_calls pages by time, and the bound is strict, so a page starting at the last
  // call shown repeats none.
  const [newest, older] = await record.list(accountKey, at);
  const paged = await record.list(accountKey, at, newest!.receivedAt);
  assert(paged.length === 1 && paged[0]!.receivedAt.getTime() === older!.receivedAt.getTime(),
    "CALL_RECORD_BEFORE_BOUND_WRONG");
  assert(await record.sweep(at) === 2, "CALL_RECORD_SWEEP_COUNT_WRONG");
  assert(await record.sweep(at) === 0, "CALL_RECORD_SWEEP_NOT_IDEMPOTENT");
  assert(await record.sweep(new Date(at.getTime() + 1)) === 1, "CALL_RECORD_SWEEP_BOUNDARY_WRONG");

  // Owner answer 289a (0034): plan_research's decision, ask or go_on, kept on its own rows only; the migration is safe to
  // run again, and the check refuses any other value or any other call.
  const planApplied = await admin.query(`SELECT migration_id FROM ${SCHEMA}.schema_migrations
    WHERE migration_id = '0034_research_call_record_plan_next'`);
  assert(planApplied.rowCount === 1, "MIGRATION_0034_NOT_APPLIED");
  const planMigration = (await readFile(
    resolve("packages/evidence-repository/migrations/0034_research_call_record_plan_next.sql"), "utf8"))
    .replaceAll("__SCHEMA__", SCHEMA);
  const beforePlan = await snapshot();
  await admin.query(planMigration);
  assert(await snapshot() === beforePlan, "CALL_RECORD_PLAN_MIGRATION_NOT_IDEMPOTENT");
  const planKey = "synthetic-call-record-plan-key";
  // A NULL action leaves a comparison NULL, which a check admits, so the check requires one (the review of 12 Nov).
  for (const [tool, action, planNext] of [["manage_research_access", "plan_research", "maybe"],
    ["manage_research_access", "inspect", "ask"], ["manage_research_access", null, "ask"],
    ["load_protocol", null, "go_on"], ["load_protocol", "plan_research", "ask"]] as const) {
    await expectCode(() => restricted.query(`INSERT INTO ${SCHEMA}.research_call_record
      (account_key, received_at, tool, action, route, chatgpt, outcome, code, duration_ms, plan_next)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`, [planKey, at, tool, action, "/mcp", false, "answered", null, 0, planNext]),
    "23514");
  }
  await record.record({ ...entry, accountKey: planKey, action: "plan_research", planNext: "ask" });
  await record.record({ ...entry, accountKey: planKey, receivedAt: new Date(at.getTime() - 1), planNext: "go_on" });
  const planRows = await record.list(planKey, at);
  assert(planRows.length === 2 && planRows[0]?.planNext === "ask" && !Object.hasOwn(planRows[1]!, "planNext"),
    "CALL_RECORD_PLAN_DECISION_WRONG");
  // The tool can complete two plans in the same millisecond. The second write must lead that tie,
  // and the inspect inserted between them still sorts last because it has an earlier timestamp.
  await record.record({ ...entry, accountKey: planKey, action: "plan_research", planNext: "go_on" });
  const tied = await record.list(planKey, at);
  assert(isDeepStrictEqual(tied.map((row) => [row.action, row.planNext]), [
    ["plan_research", "go_on"], ["plan_research", "ask"], ["inspect", undefined],
  ]), "CALL_RECORD_EQUAL_TIMESTAMPS_NOT_NEWEST_INSERTION_FIRST");
  checks.push("list_calls_equal_timestamps_order_by_newest_insertion_under_restricted_role");
  await restricted.query(`DELETE FROM ${SCHEMA}.research_call_record WHERE account_key IN ($1, $2, $3)`,
    [accountKey, otherKey, planKey]);
  checks.push("call_record_kept_7_days_own_account_only");
  checks.push("call_record_plan_decision_on_its_rows_only");
}

async function verifyMenuLearning(context: {
  admin: Pool;
  restricted: Pool;
  store: PostgresResearchContributorAccessStore;
  checks: string[];
}): Promise<void> {
  const { admin, restricted, store, checks } = context;
  const applied = await admin.query(`SELECT migration_id FROM ${SCHEMA}.schema_migrations
    WHERE migration_id = '0035_research_menu_learning'`);
  assert(applied.rowCount === 1, "MIGRATION_0035_NOT_APPLIED");
  // Safe to run again: the columns, table, checks, index and grants are as they were after two more runs.
  const snapshot = async () => JSON.stringify({
    table: (await admin.query(`SELECT c.oid, c.relfilenode, c.relacl, a.attname, a.atttypid, a.attnotnull
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace JOIN pg_attribute a ON a.attrelid = c.oid
      WHERE n.nspname = $1 AND c.relname = 'research_menu_choices' ORDER BY a.attnum`, [SCHEMA])).rows,
    columns: (await admin.query(`SELECT table_name, column_name, data_type, is_nullable, column_default
      FROM information_schema.columns WHERE table_schema = $1
        AND ((table_name = 'research_use_accounts' AND column_name = 'learn_menu_choices')
          OR (table_name = 'research_call_record' AND column_name = 'plan_lane'))
      ORDER BY table_name`, [SCHEMA])).rows,
    constraints: (await admin.query(`SELECT conrelid::regclass::text AS relation, conname,
        pg_get_constraintdef(oid) AS definition FROM pg_constraint
      WHERE conrelid IN ('${SCHEMA}.research_menu_choices'::regclass, '${SCHEMA}.research_call_record'::regclass)
      ORDER BY relation, conname`)).rows,
    indexes: (await admin.query(`SELECT indexname, indexdef FROM pg_indexes
      WHERE schemaname = $1 AND tablename = 'research_menu_choices' ORDER BY indexname`, [SCHEMA])).rows,
  });
  const migration = (await readFile(resolve("packages/evidence-repository/migrations/0035_research_menu_learning.sql"),
    "utf8")).replaceAll("__SCHEMA__", SCHEMA);
  const original = await snapshot();
  await admin.query(migration);
  await admin.query(migration);
  assert(await snapshot() === original, "MENU_LEARNING_MIGRATION_NOT_IDEMPOTENT");

  // The access role inserts, reads and deletes the rows and nothing more; the canonical reader and the review role
  // read none of them.
  const table = `${SCHEMA}.research_menu_choices`;
  for (const privilege of ["INSERT", "SELECT", "DELETE", "UPDATE", "TRUNCATE", "REFERENCES", "TRIGGER"]) {
    const result = await restricted.query<{ allowed: boolean }>(
      `SELECT has_table_privilege(current_user, $1, $2) AS allowed`, [table, privilege]);
    assert(result.rows[0]?.allowed === ["INSERT", "SELECT", "DELETE"].includes(privilege),
      "MENU_CHOICES_ROLE_PRIVILEGES_WRONG");
  }
  await expectPermissionDenied(() => restricted.query(`UPDATE ${table} SET reason = NULL`));
  await expectPermissionDenied(() => restricted.query(`TRUNCATE ${table}`));
  for (const role of ["askrigor_reader", "askrigor_research_review"]) {
    const exists = await admin.query(`SELECT 1 FROM pg_roles WHERE rolname = $1`, [role]);
    if (exists.rowCount === 0) continue;
    const read = await admin.query<{ allowed: boolean }>(
      `SELECT has_table_privilege($1, $2, 'SELECT') AS allowed`, [role, table]);
    assert(read.rows[0]?.allowed === false, "MENU_CHOICES_EXPOSED_TO_ANOTHER_ROLE");
  }

  // The store, through the access role: off by default, kept only while on, the newest 20, deleted when off.
  let clock = Date.parse("2026-11-14T10:00:00.000Z");
  const learner = new ResearchContributorAccessService({ store, identitySecret: IDENTITY_SECRET,
    now: () => new Date(clock).toISOString() });
  const subject = "auth0|synthetic-postgres-learner";
  await learner.acceptFreeContributor(subject, {
    noticeVersion: RESEARCH_USE_NOTICE_VERSION,
    eligibleDeidentifiedResearchContributionRequired: true,
    prohibitedPrivateAndRawContentExcluded: true,
    proposalReviewAndNoAuthorityAcknowledged: true,
    paidPrivateAlternativeAcknowledged: true,
  });
  const key = learner.accountKeyForSubject(subject);
  const rows = async () => Number((await admin.query<{ count: string }>(
    `SELECT count(*) AS count FROM ${table} WHERE account_key = $1`, [key])).rows[0]!.count);
  const choice = { lane: "research" as const, youDecide: false, reason: "Synthetic reason in the person's words.",
    tasks: [{ kind: "full_text", could_change: "conclusion" as const, recommended: true, minutes: 4 },
      { kind: "forum_thread", could_change: "detail" as const, recommended: false, minutes: 0 }] };
  assert((await learner.activeAccount(subject)).steering.learnMenuChoices === false, "LEARN_MODE_NOT_OFF_BY_DEFAULT");
  assert(await learner.recordMenuChoice(key, choice) === false && await rows() === 0, "MENU_CHOICE_KEPT_WHILE_OFF");
  const on = await learner.setResearchSteering(subject, { learnMenuChoices: true });
  assert(on.learnMenuChoices && on.style === "balanced", "LEARN_MODE_NOT_SET");
  assert((await learner.activeAccount(subject)).steering.learnMenuChoices, "LEARN_MODE_NOT_READ_BACK");
  for (let index = 1; index <= 24; index += 1) {
    clock += 60_000;
    assert(await learner.recordMenuChoice(key, { ...choice, reason: `reason ${index}` }), "MENU_CHOICE_NOT_KEPT");
  }
  const kept = await learner.menuChoices(key);
  assert(await rows() === 20 && kept.length === 20 && kept[0]!.reason === "reason 24" && kept[19]!.reason === "reason 5" &&
    kept[0]!.tasks.length === 2 && kept[0]!.chosenAt === new Date(clock).toISOString(), "MENU_CHOICES_NEWEST_20_WRONG");
  // Saving the account anew keeps the switch and the choices.
  await learner.acceptFreeContributor(subject, {
    noticeVersion: RESEARCH_USE_NOTICE_VERSION,
    eligibleDeidentifiedResearchContributionRequired: true,
    prohibitedPrivateAndRawContentExcluded: true,
    proposalReviewAndNoAuthorityAcknowledged: true,
    paidPrivateAlternativeAcknowledged: true,
  });
  assert((await learner.activeAccount(subject)).steering.learnMenuChoices && await rows() === 20,
    "LEARN_MODE_CHANGED_BY_SAVE");
  // Six answers kept at the same moment still leave the newest 20: writers go one after the other on the account's
  // row (with a shared lock two could insert and neither prune; the review of 14 Nov 2026).
  clock += 60_000;
  const together = await Promise.all(Array.from({ length: 6 }, (_, index) =>
    learner.recordMenuChoice(key, { ...choice, reason: `together ${index}` })));
  assert(together.every(Boolean) && await rows() === 20, "MENU_CHOICES_CONCURRENT_PRUNE_WRONG");
  assert((await learner.menuChoices(key)).slice(0, 6).every(({ reason }) => reason?.startsWith("together ") === true),
    "MENU_CHOICES_CONCURRENT_NEWEST_WRONG");
  // The table's checks refuse a lane, tasks or reason that is not one.
  for (const [lane, tasks, reason] of [["aside", "[]", null], ["research", "{}", null],
    ["research", "[]", "x".repeat(301)]] as const) {
    await expectCode(() => restricted.query(`INSERT INTO ${table} (account_key, chosen_at, lane, you_decide, tasks, reason)
      VALUES ($1, $2, $3, false, $4::jsonb, $5)`, [key, new Date(clock).toISOString(), lane, tasks, reason]), "23514");
  }
  // Off deletes them all, in the same transaction as the switch, and nothing is kept after it.
  const off = await learner.setResearchSteering(subject, { learnMenuChoices: false });
  assert(!off.learnMenuChoices && await rows() === 0, "MENU_CHOICES_NOT_DELETED_WHEN_OFF");
  assert(await learner.recordMenuChoice(key, choice) === false && (await learner.menuChoices(key)).length === 0,
    "MENU_CHOICE_KEPT_AFTER_OFF");
  // A choice kept at the moment learn mode goes off never outlives the switch, in either order.
  for (let round = 0; round < 5; round += 1) {
    await learner.setResearchSteering(subject, { learnMenuChoices: true });
    clock += 60_000;
    await Promise.all([learner.recordMenuChoice(key, choice), learner.setResearchSteering(subject, {
      learnMenuChoices: false })]);
    assert(await rows() === 0, "MENU_CHOICE_OUTLIVED_LEARN_MODE_OFF");
  }

  // Learn mode is turned off, and what was kept deleted, for an account whose access was revoked: revoked access
  // must not leave a person's choices and reasons with no way to delete them (the review of 14 Nov 2026).
  await learner.setResearchSteering(subject, { learnMenuChoices: true });
  clock += 60_000;
  assert(await learner.recordMenuChoice(key, choice) && await rows() === 1, "MENU_CHOICE_NOT_KEPT_BEFORE_REVOKE");
  await learner.revoke(subject);
  assert(await rows() === 1, "REVOKE_CHANGED_MENU_CHOICES");
  const forgotten = await learner.forgetMenuChoices(subject);
  assert(forgotten?.learnMenuChoices === false && await rows() === 0, "MENU_CHOICES_NOT_DELETED_AFTER_REVOKE");

  // The call record's plan_lane: only on a register_plain_answer row, only research, light or aside.
  const record = new PostgresResearchCallRecordStore(restricted, SCHEMA);
  const at = new Date();
  const laneKey = "synthetic-call-record-lane-key";
  for (const [tool, action, lane] of [["manage_research_access", "register_plain_answer", "heavy"],
    ["manage_research_access", "plan_research", "light"], ["manage_research_access", null, "light"],
    ["load_protocol", null, "aside"]] as const) {
    await expectCode(() => restricted.query(`INSERT INTO ${SCHEMA}.research_call_record
      (account_key, received_at, tool, action, route, chatgpt, outcome, code, duration_ms, plan_lane)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`, [laneKey, at, tool, action, "/mcp", false, "answered", null, 0, lane]),
    "23514");
  }
  const entry = { accountKey: laneKey, receivedAt: at, tool: "manage_research_access", action: "register_plain_answer",
    route: "/mcp" as const, chatgpt: true, outcome: "answered" as const, code: null, durationMs: 400 };
  await record.record({ ...entry, planLane: "aside" });
  await record.record({ ...entry, receivedAt: new Date(at.getTime() - 1), action: "inspect", planLane: "light" });
  const laneRows = await record.list(laneKey, at);
  assert(laneRows.length === 2 && laneRows[0]?.planLane === "aside" && !Object.hasOwn(laneRows[1]!, "planLane"),
    "CALL_RECORD_PLAN_LANE_WRONG");
  await restricted.query(`DELETE FROM ${SCHEMA}.research_call_record WHERE account_key = $1`, [laneKey]);
  checks.push("learn_mode_off_by_default_newest_20_while_on_deleted_when_off");
  checks.push("learn_mode_concurrent_answers_keep_20_and_off_works_after_revoke");
  checks.push("call_record_plan_lane_on_its_rows_only");
}

async function verifyNoticeAcceptance(context: {
  admin: Pool;
  restricted: Pool;
  store: PostgresResearchContributorAccessStore;
  adminUrl: string;
  checks: string[];
}): Promise<void> {
  const { admin, restricted, store, adminUrl, checks } = context;
  const applied = await admin.query(
    `SELECT migration_id FROM ${SCHEMA}.schema_migrations WHERE migration_id = '0031_research_notice_acceptance'`,
  );
  assert(applied.rowCount === 1, "MIGRATION_0031_NOT_APPLIED");
  const columns = await admin.query<{ column_name: string; data_type: string; is_nullable: string }>(
    `SELECT column_name, data_type, is_nullable FROM information_schema.columns
      WHERE table_schema = $1 AND table_name = 'research_use_accounts'
        AND column_name IN ('notice_accepted_by', 'notice_accepted_at')
      ORDER BY column_name`,
    [SCHEMA],
  );
  assert(JSON.stringify(columns.rows) === JSON.stringify([
    { column_name: "notice_accepted_at", data_type: "timestamp with time zone", is_nullable: "YES" },
    { column_name: "notice_accepted_by", data_type: "text", is_nullable: "YES" },
  ]), "MIGRATION_0031_COLUMNS_MISMATCH");
  const row = async (subject: string, service: ResearchContributorAccessService) => (await admin.query<{
    notice_version: string | null; notice_accepted_by: string | null; same_time: boolean | null; activated_at: Date | null;
  }>(
    `SELECT notice_version, notice_accepted_by, notice_accepted_at = activated_at AS same_time, activated_at
       FROM ${SCHEMA}.research_use_accounts WHERE account_key = $1`,
    [service.accountKeyForSubject(subject)],
  )).rows[0];
  const at = (iso: string) => () => iso;
  const person = new ResearchContributorAccessService({ store, identitySecret: IDENTITY_SECRET, now: at(NOW) });
  const owner = new ResearchContributorAccessService({
    store, identitySecret: IDENTITY_SECRET, now: at("2026-09-01T02:30:00.000Z"), ownerSubjects: new Set([OWNER_SUBJECT]),
  });

  // The person's own yes, written through the access role.
  await person.acceptFreeContributor(OWNER_SUBJECT, FREE_AGREEMENT);
  const own = await row(OWNER_SUBJECT, person);
  assert(own?.notice_accepted_by === "PERSON" && own.same_time === true, "PERSON_ACCEPTANCE_NOT_RECORDED");
  // Owner answer 419a: a yes on AskRigor's terms page at sign-in is the same record, noted PERSON_SIGN_IN_PAGE, which
  // migration 0044 admits; the access role writes it, and inspect shows it as the person's own.
  const pageSubject = "auth0|synthetic-postgres-terms-page";
  assert(await person.signInNoticeStatus(pageSubject) === "ask", "SIGN_IN_PAGE_DID_NOT_ASK");
  await person.acceptFreeContributor(pageSubject, FREE_AGREEMENT, "PERSON_SIGN_IN_PAGE");
  const onPage = await row(pageSubject, person);
  assert(onPage?.notice_version === RESEARCH_USE_NOTICE_VERSION && onPage.notice_accepted_by === "PERSON_SIGN_IN_PAGE" &&
    onPage.same_time === true, "SIGN_IN_PAGE_ACCEPTANCE_NOT_RECORDED");
  assert((await person.inspect(pageSubject)).acceptance?.acceptedBy === "PERSON_SIGN_IN_PAGE",
    "SIGN_IN_PAGE_ACCEPTANCE_NOT_SHOWN");
  assert(await person.signInNoticeStatus(pageSubject) === "covered", "SIGN_IN_PAGE_ACCEPTANCE_NOT_COVERED");
  checks.push("sign_in_page_acceptance_written_through_access_role");
  // The security review of 26 Nov 2026: each of the Action's tokens answers once, kept by its SHA-256 through the access
  // role, which can't change an answer; six concurrent first claims leave exactly one winner.
  const answers = new PostgresTermsPageAnswerStore(restricted, SCHEMA);
  const answeredAt = new Date(NOW);
  const usableUntil = new Date(answeredAt.getTime() + 690_000);
  assert(isDeepStrictEqual(await answers.claim("c".repeat(64), "decline", usableUntil, answeredAt), { claimed: true }),
    "TERMS_ANSWER_NOT_CLAIMED");
  assert(isDeepStrictEqual(await answers.claim("c".repeat(64), "accept", usableUntil, answeredAt),
    { claimed: false, decision: "decline" }), "TERMS_DECLINE_BECAME_ANOTHER_ANSWER");
  const raced = await Promise.all(Array.from({ length: 6 }, () =>
    answers.claim("d".repeat(64), "accept", usableUntil, answeredAt)));
  assert(raced.filter(({ claimed }) => claimed).length === 1, "TERMS_ANSWER_CLAIMED_TWICE");
  await expectPermissionDenied(() => restricted.query(`UPDATE ${SCHEMA}.research_terms_page_answers SET decision = 'accept'`));
  await admin.query(`DELETE FROM ${SCHEMA}.research_terms_page_answers`);
  checks.push("terms_page_token_answers_once_through_access_role");

  // Under the notice before the current one, v5 (as the v1 to v5 loop above sets one), the owner's login accepts the
  // current one, v6 (owner answer 307b, material), by the standing instruction, recorded with its time; another
  // person's login under the same service is asked as before.
  const earlier = async (subject: string) => admin.query(
    `UPDATE ${SCHEMA}.research_use_accounts
        SET notice_version = $2, agreement_json = jsonb_set(agreement_json, '{noticeVersion}', to_jsonb($2::text))
      WHERE account_key = $1`,
    [owner.accountKeyForSubject(subject), EARLIER_NOTICES[4]],
  );
  await earlier(OWNER_SUBJECT);
  assert((await row(OWNER_SUBJECT, owner))?.notice_accepted_by === "PERSON", "NOTICE_CHANGE_ALONE_CLEARED_ACCEPTANCE");
  const ownerView = await owner.inspect(OWNER_SUBJECT);
  assert(ownerView.status === "ACTIVE" && ownerView.acceptance?.acceptedBy === STANDING &&
    ownerView.acceptance.acceptedAt === "2026-09-01T02:30:00.000Z", "OWNER_STANDING_ACCEPTANCE_NOT_SHOWN");
  const standing = await row(OWNER_SUBJECT, owner);
  assert(standing?.notice_version === RESEARCH_USE_NOTICE_VERSION && standing.notice_accepted_by === STANDING &&
    standing.same_time === true && standing.activated_at?.toISOString() === "2026-09-01T02:30:00.000Z",
  "OWNER_STANDING_ACCEPTANCE_NOT_RECORDED");
  const otherSubject = "auth0|synthetic-postgres-not-the-owner";
  await person.acceptFreeContributor(otherSubject, FREE_AGREEMENT);
  await earlier(otherSubject);
  assert((await owner.inspect(otherSubject)).status === "UNENROLLED", "OTHER_PERSON_ACCEPTED_BY_OWNER_INSTRUCTION");
  await expectCode(() => owner.requireActive(otherSubject), "RESEARCH_ACCESS_REQUIRED");
  const other = await row(otherSubject, owner);
  assert(other?.notice_version === EARLIER_NOTICES[4] && other.notice_accepted_by === "PERSON",
    "OTHER_PERSON_ROW_CHANGED");

  // A write from an image that knows neither column moves activated_at alone: the trigger clears the pair.
  await admin.query(
    `UPDATE ${SCHEMA}.research_use_accounts
        SET activated_at = activated_at + interval '1 minute', updated_at = updated_at + interval '1 minute'
      WHERE account_key = $1`,
    [owner.accountKeyForSubject(OWNER_SUBJECT)],
  );
  const stale = await row(OWNER_SUBJECT, owner);
  assert(stale?.notice_accepted_by === null && stale.same_time === null, "STALE_ACCEPTANCE_NOT_CLEARED");
  assert((await owner.inspect(OWNER_SUBJECT)).acceptance?.acceptedBy === null, "UNRECORDED_ACCEPTANCE_NOT_SHOWN_AS_NULL");
  await expectPgErrorMessage(() => admin.query(
    `UPDATE ${SCHEMA}.research_use_accounts SET notice_accepted_by = 'SOMEONE_ELSE', notice_accepted_at = activated_at
      WHERE account_key = $1`,
    [owner.accountKeyForSubject(OWNER_SUBJECT)],
  ), "research_use_accounts_notice_acceptance_check");
  // The access role writes the pair, and still no account key.
  await restricted.query(
    `UPDATE ${SCHEMA}.research_use_accounts SET notice_accepted_by = 'PERSON', notice_accepted_at = activated_at
      WHERE account_key = $1`,
    [owner.accountKeyForSubject(OWNER_SUBJECT)],
  );
  assert((await row(OWNER_SUBJECT, owner))?.notice_accepted_by === "PERSON", "ACCESS_ROLE_CANNOT_WRITE_ACCEPTANCE");
  await expectPermissionDenied(() => restricted.query(`UPDATE ${SCHEMA}.research_use_accounts SET account_key = account_key`));

  // The standing acceptance is saved only onto the row as it was read (the review of 7 Nov), through the access role:
  // an unchanged row takes it; a revoke that lands between the read and the save is kept, and nothing is written.
  const ownerKey = owner.accountKeyForSubject(OWNER_SUBJECT);
  const acceptedFrom = (read: NonNullable<Awaited<ReturnType<typeof store.getAccount>>>, time: string) => ({
    ...read, noticeVersion: RESEARCH_USE_NOTICE_VERSION, activatedAt: time, updatedAt: time,
    noticeAcceptedBy: STANDING as typeof read.noticeAcceptedBy,
  });
  await earlier(OWNER_SUBJECT);
  const unchanged = await store.getAccount(ownerKey);
  assert(unchanged !== null, "OWNER_ROW_MISSING");
  assert(await store.saveAccountIfUnchanged(acceptedFrom(unchanged!, "2026-09-01T02:35:00.000Z"), unchanged!),
    "GUARDED_SAVE_REFUSED_AN_UNCHANGED_ROW");
  await earlier(OWNER_SUBJECT);
  const read = await store.getAccount(ownerKey);
  await person.revoke(OWNER_SUBJECT);
  assert(!await store.saveAccountIfUnchanged(acceptedFrom(read!, "2026-09-01T02:40:00.000Z"), read!),
    "GUARDED_SAVE_UNDID_A_REVOKE");
  const kept = await admin.query<{ status: string; mode: string | null }>(
    `SELECT status, mode FROM ${SCHEMA}.research_use_accounts WHERE account_key = $1`, [ownerKey]);
  assert(kept.rows[0]?.status === "REVOKED" && kept.rows[0].mode === null, "REVOKE_UNDONE_BY_STANDING_ACCEPTANCE");
  await expectCode(() => owner.requireActive(OWNER_SUBJECT), "RESEARCH_ACCESS_REVOKED");
  checks.push("standing_acceptance_saved_only_onto_the_row_as_read");

  // Revoking clears it; migrating again changes no row and backfills nothing.
  await owner.revoke(OWNER_SUBJECT);
  const revoked = await row(OWNER_SUBJECT, owner);
  assert(revoked?.notice_accepted_by === null && revoked.same_time === null, "REVOKED_ACCEPTANCE_NOT_CLEARED");
  const before = await admin.query(
    `SELECT account_key, notice_accepted_by, notice_accepted_at FROM ${SCHEMA}.research_use_accounts ORDER BY account_key`,
  );
  const repository = new PostgresEvidenceRepository({ connectionString: adminUrl, schema: SCHEMA });
  try {
    await repository.migrate();
  } finally {
    await repository.close();
  }
  const after = await admin.query(
    `SELECT account_key, notice_accepted_by, notice_accepted_at FROM ${SCHEMA}.research_use_accounts ORDER BY account_key`,
  );
  assert(JSON.stringify(after.rows) === JSON.stringify(before.rows), "MIGRATION_0031_RERUN_CHANGED_ROWS");
  checks.push("notice_acceptance_recorded_by_person_or_owner_standing_instruction_cleared_when_stale");
}

/**
 * Migration 0038 (16 Nov 2026): the index for the research-access role's lookup of an account's own proposal by its
 * idempotency key (findOwnProposalByIdempotencyKey), which every server-built analysis runs before it is filed; nine of
 * them, without it, were cancelled by the role's statement timeout. Applied once and safe to run again; among thousands of
 * one account's proposals (written in a transaction that is rolled back, so no other check sees them) the lookup's own
 * query is answered from the index; an earlier image's migrate, every migration but 0038 in one transaction as
 * migrate() runs them, leaves it in place; and the store's lookup still finds a filed proposal by its key.
 */
async function verifyProposalIdempotencyIndex(context: {
  admin: Pool;
  store: PostgresResearchContributorAccessStore;
  service: ResearchContributorAccessService;
  checks: string[];
}): Promise<void> {
  const { admin, store, service, checks } = context;
  const index = "research_contribution_proposals_idempotency_idx";
  const applied = await admin.query(`SELECT migration_id FROM ${SCHEMA}.schema_migrations
    WHERE migration_id = '0038_research_proposal_idempotency_index'`);
  assert(applied.rowCount === 1, "MIGRATION_0038_NOT_APPLIED");
  const definition = async () => (await admin.query<{ indexdef: string }>(
    "SELECT indexdef FROM pg_indexes WHERE schemaname = $1 AND indexname = $2", [SCHEMA, index])).rows
    .map(({ indexdef }) => indexdef);
  const original = await definition();
  assert(original.length === 1 &&
    original[0]!.includes("(account_key, proposal_kind, ((payload_json ->> 'idempotencyKey'::text)))") &&
    original[0]!.includes("WHERE (status = ANY (ARRAY['PENDING_REVIEW'::text, 'ACCEPTED'::text, 'REJECTED'::text]))"),
  "PROPOSAL_IDEMPOTENCY_INDEX_DEFINITION");
  const migrationsDirectory = resolve("packages/evidence-repository/migrations");
  const migration = (await readFile(resolve(migrationsDirectory, "0038_research_proposal_idempotency_index.sql"), "utf8"))
    .replaceAll("__SCHEMA__", SCHEMA);
  await admin.query(migration);
  await admin.query(migration);
  assert(isDeepStrictEqual(await definition(), original), "PROPOSAL_IDEMPOTENCY_INDEX_NOT_IDEMPOTENT");
  checks.push("proposal_idempotency_index_0038_applied_and_safe_to_run_again");

  // The lookup's own query, as the store sends it, among 3,000 proposals of one free contributor.
  const subject = "auth0|synthetic-postgres-idempotency-index-user";
  await service.acceptFreeContributor(subject, FREE_AGREEMENT);
  const accountKey = service.accountKeyForSubject(subject);
  const source = await readFile(resolve("packages/evidence-repository/src/research-contributor-access.ts"), "utf8");
  const lookupSource = source.slice(source.lastIndexOf("async findOwnProposalByIdempotencyKey("));
  const lookupSql = /`(SELECT \$\{PROPOSAL_COLUMNS\}[\s\S]*?LIMIT 1)`/u.exec(lookupSource)?.[1]
    ?.replace("${PROPOSAL_COLUMNS}", "proposal_id").replace("${this.schema}", SCHEMA);
  assert(lookupSql?.includes("payload_json ->> 'idempotencyKey' = $3") === true, "PROPOSAL_LOOKUP_SQL_NOT_FOUND");
  const client = await admin.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      `INSERT INTO ${SCHEMA}.research_contribution_proposals
        (proposal_id, account_key, proposal_kind, payload_sha256, payload_json, privacy_boundary_json, partial, status,
         created_at)
       SELECT gen_random_uuid(), $1, 'SOURCE_ANALYSIS', encode(sha256(convert_to('idempotency-index:' || n, 'UTF8')), 'hex'),
              jsonb_build_object('idempotencyKey', 'study-audit:synthetic-' || n, 'analysis', repeat(md5(n::text), 60)),
              '{}'::jsonb, false, 'PENDING_REVIEW', now() - make_interval(mins => n)
         FROM generate_series(1, 3000) AS n`,
      [accountKey],
    );
    await client.query(`ANALYZE ${SCHEMA}.research_contribution_proposals`);
    const plan = JSON.stringify((await client.query(`EXPLAIN (FORMAT JSON) ${lookupSql}`,
      [accountKey, "SOURCE_ANALYSIS", "study-audit:not-filed-yet"])).rows);
    assert(plan.includes(`"Index Name":"${index}"`), "PROPOSAL_LOOKUP_DOES_NOT_USE_INDEX");
    assert(!plan.includes('"Node Type":"Seq Scan"'), "PROPOSAL_LOOKUP_SCANS_THE_TABLE");
    const found = await client.query<{ proposal_id: string }>(lookupSql!, [accountKey, "SOURCE_ANALYSIS",
      "study-audit:synthetic-1234"]);
    assert(found.rowCount === 1, "PROPOSAL_LOOKUP_THROUGH_INDEX_MISSED_ITS_ROW");
  } finally {
    await client.query("ROLLBACK");
    client.release();
  }
  checks.push("proposal_lookup_by_idempotency_key_answered_from_the_0038_index");

  // An earlier image (bc71b90e and before) runs its own migrations, every one before 0038 (and so before 0039, Gemini's
  // sign-in, 0040, the dossiers on the public Atlas, 0041, how a finding reached the pages, and 0043, Atlas news), in one
  // transaction, and checks each one's recorded digest: the index stays, unchanged.
  const earlier = (await readdir(migrationsDirectory))
    .filter((name) => /^\d{4}_[a-z0-9_]+\.sql$/u.test(name) && !name.endsWith("_down.sql") &&
      name < "0038_")
    .sort();
  assert(earlier.at(-1) === "0037_research_dossiers.sql", "EARLIER_IMAGE_MIGRATION_LIST");
  const migrator = await admin.connect();
  try {
    await migrator.query("BEGIN");
    for (const name of earlier) {
      const sql = await readFile(resolve(migrationsDirectory, name), "utf8");
      await migrator.query(sql.replaceAll("__SCHEMA__", SCHEMA));
      const recorded = await migrator.query<{ migration_sha256: string }>(
        `SELECT migration_sha256 FROM ${SCHEMA}.schema_migrations WHERE migration_id = $1`, [name.replace(/\.sql$/u, "")]);
      assert(recorded.rows[0]?.migration_sha256 === createHash("sha256").update(sql).digest("hex"),
        `EARLIER_IMAGE_MIGRATION_DIGEST_${name}`);
    }
    await migrator.query("COMMIT");
  } catch (error) {
    await migrator.query("ROLLBACK");
    throw error;
  } finally {
    migrator.release();
  }
  assert(isDeepStrictEqual(await definition(), original), "EARLIER_IMAGE_MIGRATE_CHANGED_THE_INDEX");
  // The store, as the research-access role, files a proposal and its own lookup finds it by its key, the same code an
  // earlier image runs (research-contributor-access.ts is unchanged by 0038).
  const prepared = prepareResearchContributionProposal("SOURCE_ANALYSIS", livingEvidenceFixture("idempotency-index-store"));
  const key = prepared.payload.idempotencyKey;
  const proposalId = deterministicUuid("idempotency-index:filed-through-the-store");
  const inserted = await store.insertProposal({
    proposalId,
    accountKey,
    proposalKind: "SOURCE_ANALYSIS",
    payloadSha256: prepared.payloadSha256,
    payload: prepared.payload,
    privacyBoundary: PRIVACY_BOUNDARY,
    partial: prepared.partial,
    status: "PENDING_REVIEW",
    createdAt: NOW,
    reviewedAt: null,
    reviewReason: null,
    supersedesProposalId: null,
    consentReceiptSha256: null,
  });
  assert(inserted.status === "inserted", "STORE_INSERT_WITH_INDEX_FAILED");
  const record = await store.findOwnProposalByIdempotencyKey(accountKey, "SOURCE_ANALYSIS", key);
  assert(record?.proposalId === proposalId, "STORE_LOOKUP_MISSED_ITS_PROPOSAL");
  assert(await store.findOwnProposalByIdempotencyKey(accountKey, "SOURCE_ANALYSIS", "study-audit:never-filed") === null,
    "STORE_LOOKUP_FOUND_AN_UNFILED_KEY");
  // Gone again, so no later check counts it.
  await admin.query(`DELETE FROM ${SCHEMA}.research_contribution_proposals WHERE proposal_id = $1`, [proposalId]);
  checks.push("earlier_image_migrate_keeps_the_0038_index_and_the_store_lookup_still_finds_by_key");
}

const PROMOTION_SUBJECT = "auth0|synthetic-postgres-promotion-user";
/**
 * AskRigor#477 stage 1 (owner answer 329a, 16 Nov 2026), migration 0037: the private research dossiers. Reached only
 * through functions: the access role appends (checking the account in the same transaction), finds the newest version
 * and reads back its own; the review role erases; no role, PUBLIC or the canonical reader touches a table. A request key
 * replays its version, a deduplicated one too, equal content writes nothing unless its version was withdrawn,
 * concurrent writers queue, versions never change but by erasure, events never change, revocation withdraws pending
 * versions by trigger, also after a reactivation, and a consent change and an append wait for each other. Erasure takes
 * exactly the forgotten thread's dossiers, and ARD numbers keep every digit (Codex's review of 16 Nov 2026).
 */
async function verifyResearchDossiers(context: {
  admin: Pool;
  restricted: Pool;
  service: ResearchContributorAccessService;
  reviewUrl: string;
  readerUrl: string;
  checks: string[];
}): Promise<void> {
  const { admin, restricted, service, checks } = context;
  const applied = await admin.query(`SELECT migration_id FROM ${SCHEMA}.schema_migrations
    WHERE migration_id = '0037_research_dossiers'`);
  assert(applied.rowCount === 1, "MIGRATION_0037_NOT_APPLIED");
  const tables = ["dossier_reader_account", "dossier_reader_pair", "dossier_reader_job",
    "dossier_privacy_marks", "research_dossiers", "research_dossier_versions", "research_dossier_identifiers",
    "research_dossier_requests", "research_dossier_events"];
  const snapshot = async () => JSON.stringify({
    tables: (await admin.query(`SELECT c.relname, c.relacl::text AS acl FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = $1 AND c.relname LIKE 'research_dossier%'
      ORDER BY c.relname`, [SCHEMA])).rows,
    constraints: (await admin.query(`SELECT conrelid::regclass::text AS on_table, conname,
      pg_get_constraintdef(oid) AS definition FROM pg_constraint
      WHERE conrelid::regclass::text LIKE '${SCHEMA}.research_dossier%' ORDER BY 1, 2`)).rows,
    triggers: (await admin.query(`SELECT tgrelid::regclass::text AS on_table, tgname FROM pg_trigger
      WHERE NOT tgisinternal AND (tgrelid::regclass::text LIKE '${SCHEMA}.research_dossier%'
        OR tgname = 'research_dossiers_withdraw_on_revocation') ORDER BY 1, 2`)).rows,
    functions: (await admin.query(`SELECT p.proname, p.prosecdef, p.proacl::text AS acl FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = $1 AND p.proname LIKE '%research_dossier%'
      ORDER BY p.proname`, [SCHEMA])).rows,
  });
  const original = await snapshot();
  const migration = (await readFile(resolve("packages/evidence-repository/migrations/0037_research_dossiers.sql"), "utf8"))
    .replaceAll("__SCHEMA__", SCHEMA);
  await admin.query(migration);
  await admin.query(migration);
  assert(await snapshot() === original, "DOSSIER_MIGRATION_NOT_IDEMPOTENT");
  checks.push("dossier_migration_0037_applied_and_safe_to_run_again");

  // No table or sequence right for any role, PUBLIC or the canonical reader; each function for its one role.
  for (const role of ["public", "askrigor_research_access", "askrigor_research_review", "askrigor_reader"]) {
    for (const table of tables) {
      for (const privilege of ["SELECT", "INSERT", "UPDATE", "DELETE", "TRUNCATE", "REFERENCES", "TRIGGER"]) {
        const result = await admin.query<{ allowed: boolean }>(
          `SELECT has_table_privilege($1, $2, $3) AS allowed`, [role, `${SCHEMA}.${table}`, privilege]);
        assert(result.rows[0]?.allowed === false, `DOSSIER_TABLE_PRIVILEGE_${role}_${table}_${privilege}`);
      }
    }
    const sequence = await admin.query<{ allowed: boolean }>(
      `SELECT has_sequence_privilege($1, $2, 'USAGE') AS allowed`, [role, `${SCHEMA}.research_dossier_number_seq`]);
    assert(sequence.rows[0]?.allowed === false, `DOSSIER_SEQUENCE_PRIVILEGE_${role}`);
  }
  const functions: Record<string, string> = {
    [`${SCHEMA}.dossier_reader(text, jsonb)`]: "askrigor_research_access",
    [`${SCHEMA}.reader_holds_copy(text)`]: "askrigor_research_review",
    [`${SCHEMA}.append_research_dossier_version(text, text, text, text, text, jsonb, text, integer, jsonb, uuid, uuid, timestamptz)`]:
      "askrigor_research_access",
    [`${SCHEMA}.latest_research_dossier_version(text, text)`]: "askrigor_research_access",
    [`${SCHEMA}.dossier_privacy_history(text, text, text, jsonb)`]: "askrigor_research_access",
    [`${SCHEMA}.erase_dossier_privacy_history(text)`]: "askrigor_research_review",
    [`${SCHEMA}.read_research_dossier_version(text, uuid)`]: "askrigor_research_access",
    [`${SCHEMA}.erase_research_dossiers(text, timestamptz)`]: "askrigor_research_review",
    [`${SCHEMA}.withdraw_research_dossiers_on_revocation()`]: "none",
    [`${SCHEMA}.research_dossier_version_guard()`]: "none",
  };
  for (const [signature, owner] of Object.entries(functions)) {
    for (const role of ["public", "askrigor_research_access", "askrigor_research_review", "askrigor_reader"]) {
      const result = await admin.query<{ allowed: boolean }>(
        `SELECT has_function_privilege($1, $2, 'EXECUTE') AS allowed`, [role, signature]);
      assert(result.rows[0]?.allowed === (role === owner), `DOSSIER_FUNCTION_PRIVILEGE_${role}_${signature}`);
    }
  }
  await expectPermissionDenied(() => restricted.query(`SELECT * FROM ${SCHEMA}.research_dossier_versions`));
  await expectPermissionDenied(() => restricted.query(
    `SELECT ${SCHEMA}.erase_research_dossiers($1, now())`, ["a".repeat(64)]));
  const reader = new Pool({ connectionString: context.readerUrl, max: 1 });
  const reviewer = new Pool({ connectionString: context.reviewUrl, max: 1 });
  try {
    await expectPermissionDenied(() => reader.query(`SELECT * FROM ${SCHEMA}.research_dossiers`));
    await expectPermissionDenied(() => reviewer.query(`SELECT * FROM ${SCHEMA}.research_dossier_versions`));
    await expectPermissionDenied(() => reviewer.query(
      `SELECT * FROM ${SCHEMA}.latest_research_dossier_version($1, $2)`, ["a".repeat(64), "b".repeat(64)]));
  } finally {
    await reader.end();
    await reviewer.end();
  }
  checks.push("dossier_tables_closed_to_every_role_and_functions_granted_to_exactly_one");

  const subject = "auth0|synthetic-postgres-dossier-user";
  await service.acceptFreeContributor(subject, FREE_AGREEMENT);
  const accountKey = service.accountKeyForSubject(subject);
  const hex = (label: string) => createHash("sha256").update(`dossier-acceptance:${label}`).digest("hex");
  const digest = (value: unknown) => createHash("sha256").update(stableJson(value)).digest("hex");
  const store = new PostgresResearchDossierStore(restricted, SCHEMA);
  const at = new Date("2026-11-16T15:00:00.000Z");
  let version = 0;
  const appendInput = (label: string, dossierKey: string, threadKey: string, expected: string | null,
    cardNumber: number | null = null) => {
    const payload = { schema: "askrigor.research-dossier.v1", question: `Synthetic question ${dossierKey.slice(0, 4)}`,
      findings: [{ id: "f1", claim: `Synthetic claim ${label}` }] };
    return {
      accountKey, dossierKey, threadKey, requestKey: hex(`request:${label}`), inputSha256: hex(`input:${label}`),
      payload, payloadSha256: digest(payload), cardNumber,
      identifiers: [{ scheme: "pmid" as const, value: "11111111" }, { scheme: "doi" as const, value: "10.1000/synthetic" }],
      expectedPreviousVersionId: expected, versionId: deterministicUuid(`dossier-acceptance:version:${version++}`), at,
    };
  };
  {
    // 0078. Use a separate account so the dossier version/erasure counts below stay independent.
    const who = "auth0|synthetic-own-reader";
    await service.acceptFreeContributor(who, FREE_AGREEMENT);
    const account = service.accountKeyForSubject(who);
    const dev = [account.slice(0, 12)];
    const cmd = store.readerCommand.bind(store);
    const pair = { code: hex("short code"), proof: hex("pair proof") };
    const reader = hex("reader");
    const auth = { reader, dev };
    assert((await cmd("begin_pair", pair)).status === "pairing", "PAIR_START");
    assert((await cmd("confirm", { account, code: pair.code })).status === "confirmed", "PAIR_CONFIRM");
    assert((await cmd("confirm", { account: accountKey, code: pair.code })).status === "unavailable", "PAIR_REUSE");
    assert((await cmd("exchange", { proof: pair.proof, ...auth })).status === "paired", "PAIR_EXCHANGE");
    assert((await cmd("exchange", { proof: pair.proof, ...auth })).status !== "paired", "PAIR_EXCHANGE_REUSE");
    const make = (label: string, group = label) => {
      const row = appendInput(label, hex(group), hex("thread" + group), null);
      const candidate = { ...row, accountKey: account, runKey: hex("run:" + label),
        fields: [{ path: "question", text: row.payload.question }],
        payload: { ...row.payload, stamp: { privacy_reading: "pass", privacy_reader: "own_reader",
          written_at: at.toISOString(), finalized_at: at.toISOString() } }, correctUntil: at.toISOString() };
      return { account, candidate, digest: digest(candidate) };
    };
    // Replay an operation with one old behavior in a session-local function. The
    // transaction always rolls back, so the real operation sees the same fixture.
    const withoutFix = async (label: string, current: string, old: string, op: Parameters<typeof cmd>[0], q: Record<string, unknown>,
      check: (answer: Record<string, unknown>) => boolean,
      observe?: (connection: Pool | PoolClient) => Promise<Record<string, unknown>>) => {
      const db = await admin.connect();
      try {
        await db.query("BEGIN");
        const sql: string = (await db.query(`SELECT prosrc FROM pg_proc WHERE oid =
          '${SCHEMA}.dossier_reader(text,jsonb)'::regprocedure`)).rows[0].prosrc;
        assert(sql.includes(current), label + "_MISSING_MUTATION");
        await db.query(`CREATE FUNCTION pg_temp.prior_reader(op text, q jsonb) RETURNS jsonb
          LANGUAGE plpgsql SET search_path = ${SCHEMA}, pg_catalog, pg_temp AS $probe$
          ${sql.replace(current, old)} $probe$`);
        const prior = (await db.query("SELECT pg_temp.prior_reader($1,$2) AS answer", [op, q])).rows[0].answer;
        assert(!check(observe ? await observe(db) : prior), label + "_MISSED_BREAK");
      } finally {
        try { await db.query("ROLLBACK"); } finally { db.release(); }
      }
      const actual = await cmd(op, q);
      assert(check(observe ? await observe(admin) : actual), label);
      checks.push(label + "_failed_without_fix_and_passed_with_it");
    };
    const one = make("reader-v1");
    // A job written by the prior release still contains its old rubric in the bound object.
    Object.assign(one.candidate, { rubric: "old" });
    one.digest = digest(one.candidate);
    assert((await cmd("queue", one)).status === "waiting", "READER_QUEUE");
    assert((await cmd("queue", one)).status === "waiting", "READER_QUEUE_DUPLICATE");
    assert((await cmd("peek", { reader: hex("wrong"), dev })).status === "not_paired", "WRONG_READER");
    assert((await cmd("peek", { reader, dev: [] })).status === "unavailable", "WRONG_TRIAL");
    await withoutFix("claim_ignores_queued_rubric", "'digest',j.digest);",
      "'digest',j.digest,'rubric',j.candidate->'rubric');", "claim", { ...auth, ticket: hex("legacy") },
      answer => answer.digest === one.digest && !("rubric" in answer));
    await admin.query(`UPDATE ${SCHEMA}.dossier_reader_job SET claimed_until = now() - interval '1 minute'
      WHERE id = $1`, [one.candidate.versionId]);
    const tickets = [hex("first"), hex("other")];
    const claim = await Promise.all(tickets.map(ticket => cmd("claim", { ...auth, ticket })));
    assert(claim.filter(r => r.status === "claimed").length === 1, "DOUBLE_CLAIM");
    const oldTicket = tickets[claim.findIndex(r => r.status === "claimed")];
    const attemptTime = async () => ((await cmd("page", { account })).jobs as { triedAt: string | null }[])[0]!.triedAt;
    assert(!await attemptTime(), "CLAIM_STILL_LIVE");
    await admin.query(`UPDATE ${SCHEMA}.dossier_reader_job SET claimed_until = now() - interval '1 minute'
      WHERE account_key=$1`, [account]);
    const tried = await attemptTime();
    assert(!!tried && Number.isFinite(Date.parse(tried)), "NO_ATTEMPT_TIME");
    const later = make("reader-later");
    await cmd("queue", later);
    const laterTicket = hex("later");
    await withoutFix("fair_claim", "ORDER BY claimed_until NULLS FIRST, created_at", "ORDER BY created_at",
      "claim", { ...auth, ticket: laterTicket }, answer => answer.digest === later.digest);
    assert((await cmd("settle", { ...auth, ticket: laterTicket, digest: later.digest,
      decision: "refuse", reason: "contact_details", path: "question" })).status === "refused", "LATER_VERDICT");
    const ticket = hex("fresh");
    const fresh = await new PostgresResearchDossierStore(restricted, SCHEMA).readerCommand("claim", { ...auth, ticket });
    assert(fresh.digest === one.digest && !("candidate" in fresh), "READER_RECLAIM");
    const binding = { ...auth, digest: one.digest, ticket };
    assert((await cmd("prepare", { ...binding, ticket: oldTicket })).status === "unavailable", "DEAD_TICKET");
    assert((await cmd("prepare", { ...binding, digest: hex("changed") })).status === "unavailable", "WRONG_DIGEST");
    const pass = { decision: "pass", reason: "none", path: "" };
    const refusal = await cmd("settle", { ...binding, decision: "refuse", reason: "contact_details", path: "question" });
    assert(refusal.status === "refused" && (await cmd("settle", { ...binding, ...pass })).status === "refused",
      "REFUSAL_OVERWRITTEN");
    assert((await store.readVersion(account, one.candidate.versionId)) === null, "REFUSED_READER_STORED");
    const next = make("reader-v2");
    await cmd("queue", next);
    const second = { ...auth, ticket: hex("store"), digest: next.digest };
    await cmd("claim", second);
    const prepared = await cmd("prepare", second);
    const savedAt = String(prepared.at);
    const payload = { ...next.candidate.payload, stamp: { ...next.candidate.payload.stamp, saved_at: savedAt } };
    const write = { ...pass, ...second, savedAt, payload, payloadSha256: digest(payload) };
    assert((await cmd("settle", { ...write, payload: { ...payload, question: "Changed" } })).status === "unavailable",
      "READER_MUTATION");
    const stored = await cmd("settle", write);
    assert(stored.status === "stored" && stableJson(await cmd("peek", second)) === stableJson(stored), "LOST_REPLY");
    assert(stableJson((await store.readVersion(account,next.candidate.versionId))?.payload) === stableJson(payload),
      "READER_STORED_EXACT_OBJECT");
    const publicAttempt = await restricted.query(`SELECT outcome FROM ${SCHEMA}.publish_own_research_dossier(
      $1,$2,'{}','{}','read','{}',now(),$3)`, [account, next.candidate.versionId,write.payloadSha256]);
    assert(publicAttempt.rows[0].outcome === "account_refused", "READER_PRIVATE_ONLY");
    await cmd("queue", make("former","same"));
    await cmd("queue", make("latter","same"));
    for (let i = 0; i < 9; i++) await cmd("queue", make("slot"+i));
    assert((await cmd("queue", make("overflow"))).status === "full", "READER_LIMIT");
    await admin.query(`UPDATE ${SCHEMA}.dossier_reader_job SET expires_at=now() WHERE account_key=$1 AND
      thread_key=$2`,[account,hex("threadsame")]);
    await cmd("sweep",{ enabled:false });
    const states = (await admin.query(`SELECT result->>'status' AS state, candidate IS NULL AS cleared
      FROM ${SCHEMA}.dossier_reader_job WHERE account_key=$1`,[account])).rows;
    assert(states.every(r => r.cleared) && ["expired","switched_off","superseded","stored","refused"].every(
      state => states.some(r => r.state === state)), "READER_RETENTION");
    assert((await cmd("policy",{account})).status === "reader_enrolled", "SWITCH_OFF_PAID_FALLBACK");
    await cmd("queue", make("paused"));
    const saving = (on: boolean) => admin.query(
      `UPDATE ${SCHEMA}.research_use_accounts SET findings_save=$2, updated_at=clock_timestamp() WHERE account_key=$1`,
      [account, on]);
    await saving(false);
    await saving(true);
    // Simulate losing the exchange reply. The page must still show the pairing and let its owner revoke it.
    const another = { code: hex("other code"), proof: hex("other proof") };
    await cmd("begin_pair", another);
    assert((await cmd("page", { account })).paired === true &&
      (await cmd("confirm", { account, code: another.code })).status === "unavailable", "LOST_PAIR_SHADOWED");
    await cmd("queue", make("revoked"));
    await cmd("revoke",{account});
    await withoutFix("revoked_reader", `IF acct IS NULL THEN RETURN '{"status":"not_paired"}';`,
      "IF acct IS NULL THEN RETURN denied;", "peek", auth, reply => reply.status === "not_paired");
    assert((await cmd("policy",{account,version:next.candidate.versionId})).status === "own_reader",
      "UNPAIR_LOST_PROVENANCE");
    checks.push("own_reader_pairing_claim_expiry_single_verdict_private_save_and_erasure");
    assert((await cmd("confirm", { account, code: another.code })).status === "confirmed" &&
      (await cmd("exchange", { proof: another.proof, reader: hex("new reader"), dev })).status === "paired", "PAIR_AGAIN");
    assert((await cmd("peek", auth)).status === "not_paired", "OLD_KEY_RESTORED");
    for (const [label, status] of [["revoked", "revoked"], ["paused", "saving_off"],
      ["latter", "expired"], ["slot0", "switched_off"]] as const) {
      const again = make(label, label === "latter" ? "same" : label);
      const previous = await admin.query(`SELECT result->>'status' AS status FROM ${SCHEMA}.dossier_reader_job
        WHERE account_key=$1 AND request_key=$2`, [account, again.candidate.requestKey]);
      assert(previous.rows[0]?.status === status, "MISSING_END_" + status);
      await withoutFix("retry_" + status, "AND ended_at IS NOT NULL AND result->>'status' IN", "AND false AND result->>'status' IN",
        "queue", again, answer => answer.status === "waiting");
    }
    assert((await cmd("queue", one)).status === "refused" && (await cmd("queue", next)).status === "stored" &&
      (await cmd("queue", make("former", "same"))).status === "superseded", "FINAL_RESULTS_REOPENED");
    const trialCopy = async (connection: Pool | PoolClient) => (await connection.query(
      `SELECT candidate IS NULL AS cleared, result->>'status' AS status FROM ${SCHEMA}.dossier_reader_job
       WHERE account_key=$1 AND request_key=$2`, [account, hex("request:slot0")])).rows[0];
    await cmd("sweep", { enabled: true, dev });
    assert(!(await trialCopy(admin)).cleared, "ENROLLED_WAIT_ERASED");
    await withoutFix("left_trial", "OR NOT coalesce((q->'dev') ? left(account_key,12), false)", "",
      "sweep", { enabled: true, dev: [] }, row => row.cleared === true && row.status === "switched_off", trialCopy);
    assert((await cmd("policy", { account })).status === "reader_enrolled", "LEFT_TRIAL_PAID_FALLBACK");
  }
  const history = { accountKey, threadKey: hex("refusal"), runKey: hex("run"), at, marks: [] };
  const mark = { rule: "personal_relation", path: "studies[0].design" };
  await store.privacyHistory({ ...history, marks: [mark, mark] });
  assert(stableJson(await new PostgresResearchDossierStore(restricted, SCHEMA).privacyHistory(history)) ===
    stableJson([mark]), "DOSSIER_PRIVATE_MARK_SURVIVES_RECONNECT");
  assert(!(await store.privacyHistory({ ...history, runKey: hex("other run") })).length, "DOSSIER_MARK_ISOLATED");
  await expectCode(() => store.privacyHistory({ ...history, marks: [{ ...mark, path: "a refused sentence" }] }), "23514");
  const finalReasons = [
    { rule: "held_card_finding", path: "findings[1].card_finding" },
    { rule: "youtube_comment_material", path: "findings[0].draws_on_youtube_comments" },
    { rule: "youtube_reference", path: "open_trails[0]" },
    { rule: "youtube_reference", path: "open_trails[1]" },
  ];
  const marked = await store.privacyHistory({ ...history, runKey: hex("final reasons"), marks: [...finalReasons].reverse() });
  assert(stableJson(marked) === stableJson(finalReasons), "DOSSIER_FINAL_YOUTUBE_REASONS_MISSING");
  const forget = new PostgresResearchDossierEraser({ connectionString: context.reviewUrl, schema: SCHEMA });
  try {
    await forget.eraseThread(history);
    assert(!(await store.privacyHistory(history)).length, "DOSSIER_PRIVATE_MARK_ERASED");
  } finally { await forget.close(); }
  const dossierOne = hex("dossier:one");
  const threadOne = hex("thread:one");
  const first = await store.append(appendInput("one", dossierOne, threadOne, null, 4242));
  assert(first.outcome === "inserted" && first.versionNumber === 1 && !first.writtenAlongside &&
    /^ARD-[0-9]{4,}$/u.test(first.dossierNumber), "DOSSIER_FIRST_APPEND_WRONG");
  const replay = await store.append({ ...appendInput("one", dossierOne, threadOne, null, 4242),
    versionId: deterministicUuid("dossier-acceptance:replay") });
  assert(replay.outcome === "replayed" && replay.versionId === first.versionId, "DOSSIER_REQUEST_KEY_NOT_REPLAYED");
  const same = await store.append({ ...appendInput("one", dossierOne, threadOne, null), requestKey: hex("request:other") });
  assert(same.outcome === "same_as_latest" && same.versionId === first.versionId, "DOSSIER_SAME_CONTENT_NOT_RECOGNISED");
  const second = await store.append(appendInput("two", dossierOne, threadOne, first.outcome === "inserted" ? first.versionId : null));
  assert(second.outcome === "inserted" && second.versionNumber === 2 && !second.writtenAlongside, "DOSSIER_SECOND_APPEND_WRONG");
  const stale = await store.append(appendInput("three", dossierOne, threadOne, first.outcome === "inserted" ? first.versionId : null));
  assert(stale.outcome === "inserted" && stale.versionNumber === 3 && stale.writtenAlongside, "DOSSIER_STALE_NOT_MARKED");
  // A retry of version 1's request after version 3 still returns version 1.
  const late = await store.append(appendInput("one", dossierOne, threadOne, null, 4242));
  assert(late.outcome === "replayed" && late.versionNumber === 1, "DOSSIER_LATE_RETRY_NOT_ORIGINAL");
  // And so does a retry of the request that found version 1's content (Codex's review, finding 5).
  const sameLate = await store.append({ ...appendInput("one", dossierOne, threadOne, null), requestKey: hex("request:other") });
  assert(sameLate.outcome === "replayed" && sameLate.versionNumber === 1, "DOSSIER_DEDUPLICATED_RETRY_NOT_ORIGINAL");
  const latest = await store.latestVersion(accountKey, dossierOne);
  assert(latest?.versionNumber === 3, "DOSSIER_LATEST_WRONG");
  // Two writers of a new dossier at once: versions 1 and 2, never two first versions or a fork.
  const dossierTwo = hex("dossier:two");
  const threadTwo = hex("thread:two");
  const racing = await Promise.all([
    store.append(appendInput("race-a", dossierTwo, threadTwo, null)),
    store.append(appendInput("race-b", dossierTwo, threadTwo, null)),
  ]);
  const raced = racing.map((result) => result.outcome === "account_refused" ? 0 : result.versionNumber).sort();
  assert(raced[0] === 1 && raced[1] === 2, "DOSSIER_CONCURRENT_APPENDS_FORKED");
  const forks = await admin.query<{ count: string }>(`SELECT count(*) FROM ${SCHEMA}.research_dossier_versions
    WHERE previous_version_id IS NOT NULL GROUP BY previous_version_id HAVING count(*) > 1`);
  assert(forks.rowCount === 0, "DOSSIER_FORK_FOUND");
  // The readback is exactly the version written, and only the account's own.
  const read = await store.readVersion(accountKey, second.outcome === "inserted" ? second.versionId : "");
  assert(read !== null && read.payload !== null && digest(read.payload) === read.payloadSha256 &&
    read.versionNumber === 2, "DOSSIER_READBACK_WRONG");
  assert(await store.readVersion("b".repeat(64), first.outcome === "inserted" ? first.versionId : "") === null,
    "DOSSIER_READ_OTHER_ACCOUNT");
  checks.push("dossier_append_replays_every_request_marks_stale_writes_queues_writers_and_reads_back_its_own");

  // The account as it is now decides, in the append's own transaction.
  const refusedRows: Array<[string, string]> = [
    ["paid", `'ACTIVE', 'PAID_PRIVATE', NULL, '{}'::jsonb, true`],
    ["notice-v5", `'ACTIVE', 'FREE_CONTRIBUTOR', 'free-contributor-v5-2026-11-05', '{"synthetic": true}'::jsonb, true`],
    ["saving-off", `'ACTIVE', 'FREE_CONTRIBUTOR', '${RESEARCH_USE_NOTICE_VERSION}', '{"synthetic": true}'::jsonb, false`],
  ];
  for (const [label, values] of refusedRows) {
    const key = hex(`account:${label}`);
    await admin.query(`INSERT INTO ${SCHEMA}.research_use_accounts
      (account_key, status, mode, notice_version, agreement_json, findings_save, activated_at, created_at, updated_at)
      VALUES ($1, ${values}, $2, $2, $2)`, [key, at.toISOString()]);
    const refused = await store.append({ ...appendInput(`refused-${label}`, hex(`dossier:${label}`), hex(`thread:${label}`), null),
      accountKey: key });
    assert(refused.outcome === "account_refused", `DOSSIER_ACCOUNT_NOT_REFUSED_${label}`);
    // Includes a valid, active free account with saving on but the earlier v5 notice.
    const input = { ...history, accountKey: key, threadKey: hex(`thread:${label}`) };
    const refusedHistory = { message: "RESEARCH_DOSSIER_ACCOUNT_REFUSED" };
    await rejects(() => store.privacyHistory({ ...input, marks: [mark] }), refusedHistory);
    await rejects(() => store.privacyHistory(input), refusedHistory);
    const count = await admin.query(`SELECT 1 FROM ${SCHEMA}.dossier_privacy_marks WHERE thread_key = $1`,
      [input.threadKey]);
    assert(count.rowCount === 0, `DOSSIER_INELIGIBLE_MARK_WRITTEN_${label}`);
  }
  const unknown = await store.append({ ...appendInput("unknown", hex("dossier:unknown"), hex("thread:unknown"), null),
    accountKey: hex("account:unknown") });
  assert(unknown.outcome === "account_refused", "DOSSIER_UNKNOWN_ACCOUNT_NOT_REFUSED");
  await expectPermissionDenied(() => restricted.query(`INSERT INTO ${SCHEMA}.research_dossier_events
    (version_id, event, happened_at) VALUES ($1, 'accepted', now())`, [first.outcome === "inserted" ? first.versionId : null]));
  checks.push("dossier_append_refuses_paid_stale_notice_saving_off_and_unknown_accounts");
  checks.push("dossier_marks_and_append_apply_the_same_notice_and_account_gate");

  // Versions change only by erasure; events never change.
  await expectMessage(() => admin.query(`UPDATE ${SCHEMA}.research_dossier_versions SET card_number = 1
    WHERE version_id = $1`, [stale.outcome === "inserted" ? stale.versionId : null]), "RESEARCH_DOSSIER_VERSION_IMMUTABLE");
  await expectMessage(() => admin.query(`DELETE FROM ${SCHEMA}.research_dossier_versions WHERE version_id = $1`,
    [stale.outcome === "inserted" ? stale.versionId : null]), "RESEARCH_DOSSIER_VERSION_IMMUTABLE");
  await expectMessage(() => admin.query(`UPDATE ${SCHEMA}.research_dossier_events SET reason = 'changed'`), "APPEND_ONLY_TABLE");
  checks.push("dossier_versions_change_only_by_erasure_and_events_never");

  // Revocation withdraws every pending version by trigger; after a reactivation, a new version is pending again.
  const events = async (event: string) => Number((await admin.query<{ count: string }>(
    `SELECT count(*) FROM ${SCHEMA}.research_dossier_events e
       JOIN ${SCHEMA}.research_dossier_versions v ON v.version_id = e.version_id
       JOIN ${SCHEMA}.research_dossiers d ON d.dossier_number = v.dossier_number
      WHERE d.account_key = $1 AND e.event = $2`, [accountKey, event])).rows[0]!.count);
  assert(await events("submitted") === 5 && await events("withdrawn") === 0, "DOSSIER_EVENTS_BEFORE_REVOCATION");
  await service.revoke(subject);
  assert(await events("withdrawn") === 5, "DOSSIER_REVOCATION_DID_NOT_WITHDRAW");
  const whileRevoked = await store.append(appendInput("revoked", hex("dossier:three"), hex("thread:three"), null));
  assert(whileRevoked.outcome === "account_refused", "DOSSIER_REVOKED_ACCOUNT_NOT_REFUSED");
  await service.acceptFreeContributor(subject, FREE_AGREEMENT);
  assert(await events("withdrawn") === 5, "DOSSIER_REACTIVATION_WITHDREW");
  const afterReactivation = await store.append(appendInput("reactivated", hex("dossier:three"), hex("thread:three"), null));
  assert(afterReactivation.outcome === "inserted", "DOSSIER_REACTIVATED_ACCOUNT_REFUSED");
  // Content equal to the withdrawn version 3, sent after the reactivation, is a new submission (Codex's review, 5).
  const resubmitted = await store.append({ ...appendInput("three", dossierOne, threadOne,
    stale.outcome === "inserted" ? stale.versionId : null), requestKey: hex("request:three-after-reactivation") });
  assert(resubmitted.outcome === "inserted" && resubmitted.versionNumber === 4 && !resubmitted.writtenAlongside,
    "DOSSIER_WITHDRAWN_VERSION_RETURNED");
  await service.revoke(subject);
  assert(await events("withdrawn") === 7, "DOSSIER_SECOND_REVOCATION_WRONG");
  checks.push("dossier_revocation_withdraws_pending_versions_by_trigger_across_reactivation");

  // A consent change and an append wait for each other (Codex's review, finding 4). A revocation, a switch to paid
  // private or card saving switched off, not yet committed, holds the append until it commits, and the append refuses;
  // an append not yet committed holds a revocation until it commits, and the revocation's trigger withdraws it.
  const pending = (work: Promise<unknown>) => {
    const state = { settled: false };
    void work.then(() => { state.settled = true; }, () => { state.settled = true; });
    return state;
  };
  const pause = () => new Promise((resolveWait) => setTimeout(resolveWait, 400));
  const revocation = `status = 'REVOKED', mode = NULL, notice_version = NULL, agreement_json = '{}'::jsonb,
    activated_at = NULL, revoked_at = clock_timestamp(), notice_accepted_by = NULL, notice_accepted_at = NULL,
    updated_at = clock_timestamp()`;
  const consentChanges: Array<[string, string]> = [
    ["revoked", revocation],
    ["paid", `mode = 'PAID_PRIVATE', notice_version = NULL, agreement_json = '{}'::jsonb, activated_at = clock_timestamp(),
      notice_accepted_by = NULL, notice_accepted_at = NULL, updated_at = clock_timestamp()`],
    ["saving-off", `findings_save = false, updated_at = clock_timestamp()`],
  ];
  for (const [label, change] of consentChanges) {
    const raceSubject = `auth0|synthetic-postgres-dossier-race-${label}`;
    await service.acceptFreeContributor(raceSubject, FREE_AGREEMENT);
    const raceKey = service.accountKeyForSubject(raceSubject);
    const holder = await admin.connect();
    try {
      await holder.query("BEGIN");
      await holder.query(`UPDATE ${SCHEMA}.research_use_accounts SET ${change} WHERE account_key = $1`, [raceKey]);
      const appending = store.append({ ...appendInput(`race-${label}`, hex(`dossier:race-${label}`),
        hex(`thread:race-${label}`), null), accountKey: raceKey });
      const state = pending(appending);
      await pause();
      assert(!state.settled, `DOSSIER_APPEND_DID_NOT_WAIT_FOR_${label}`);
      await holder.query("COMMIT");
      assert((await appending).outcome === "account_refused", `DOSSIER_APPEND_AFTER_${label}_NOT_REFUSED`);
    } finally {
      holder.release();
    }
  }
  {
    const raceSubject = "auth0|synthetic-postgres-dossier-race-append-first";
    await service.acceptFreeContributor(raceSubject, FREE_AGREEMENT);
    const raceKey = service.accountKeyForSubject(raceSubject);
    const writer = await restricted.connect();
    try {
      await writer.query("BEGIN");
      const appended = await new PostgresResearchDossierStore(writer as unknown as Pool, SCHEMA).append({
        ...appendInput("race-append-first", hex("dossier:race-append-first"), hex("thread:race-append-first"), null),
        accountKey: raceKey });
      assert(appended.outcome === "inserted", "DOSSIER_RACE_APPEND_REFUSED");
      const revoking = admin.query(`UPDATE ${SCHEMA}.research_use_accounts SET ${revocation} WHERE account_key = $1`,
        [raceKey]);
      const state = pending(revoking);
      await pause();
      assert(!state.settled, "DOSSIER_REVOCATION_DID_NOT_WAIT_FOR_APPEND");
      await writer.query("COMMIT");
      await revoking;
      const withdrawn = await admin.query(`SELECT 1 FROM ${SCHEMA}.research_dossier_events
        WHERE version_id = $1 AND event = 'withdrawn' AND reason = 'contributor_access_revoked'`, [appended.versionId]);
      assert(withdrawn.rowCount === 1, "DOSSIER_RACED_VERSION_NOT_WITHDRAWN");
    } finally {
      writer.release();
    }
  }
  checks.push("dossier_append_and_revocation_paid_switch_or_saving_off_wait_for_each_other");

  // The rollback steps for a target below notice v6 (README, Codex's review, finding 7): with the trigger off, marking
  // an account REVOKED as the notice hold does withdraws nothing, and putting it back as the restore does finds its
  // versions still waiting for review; with the trigger on again, a revocation withdraws them as before.
  {
    const holdSubject = "auth0|synthetic-postgres-dossier-notice-hold";
    await service.acceptFreeContributor(holdSubject, FREE_AGREEMENT);
    const holdKey = service.accountKeyForSubject(holdSubject);
    const held = await store.append({ ...appendInput("notice-hold", hex("dossier:notice-hold"), hex("thread:notice-hold"),
      null), accountKey: holdKey });
    assert(held.outcome === "inserted", "DOSSIER_NOTICE_HOLD_SETUP_REFUSED");
    const versionEvents = async () => (await admin.query<{ event: string }>(`SELECT event FROM ${SCHEMA}.research_dossier_events
      WHERE version_id = $1 ORDER BY event_id`, [held.versionId])).rows.map(({ event }) => event).join(",");
    const prior = (await admin.query<{ mode: string; notice_version: string; agreement_json: unknown; activated_at: Date;
      updated_at: Date }>(`SELECT mode, notice_version, agreement_json, activated_at, updated_at
      FROM ${SCHEMA}.research_use_accounts WHERE account_key = $1`, [holdKey])).rows[0]!;
    await admin.query(`ALTER TABLE ${SCHEMA}.research_use_accounts DISABLE TRIGGER research_dossiers_withdraw_on_revocation`);
    try {
      await admin.query(`UPDATE ${SCHEMA}.research_use_accounts SET status = 'REVOKED', mode = NULL, notice_version = NULL,
        agreement_json = '{}'::jsonb, activated_at = NULL, revoked_at = clock_timestamp(), updated_at = clock_timestamp()
        WHERE account_key = $1`, [holdKey]);
    } finally {
      await admin.query(`ALTER TABLE ${SCHEMA}.research_use_accounts ENABLE TRIGGER research_dossiers_withdraw_on_revocation`);
    }
    assert(await versionEvents() === "submitted", "DOSSIER_NOTICE_HOLD_WITHDREW");
    await admin.query(`UPDATE ${SCHEMA}.research_use_accounts SET status = 'ACTIVE', mode = $2, notice_version = $3,
      agreement_json = $4::jsonb, activated_at = $5, revoked_at = NULL, updated_at = greatest(clock_timestamp(), $6)
      WHERE account_key = $1`, [holdKey, prior.mode, prior.notice_version, JSON.stringify(prior.agreement_json),
      prior.activated_at, prior.updated_at]);
    assert(await versionEvents() === "submitted", "DOSSIER_NOTICE_RESTORE_CHANGED_REVIEW_STATE");
    await service.revoke(holdSubject);
    assert(await versionEvents() === "submitted,withdrawn", "DOSSIER_TRIGGER_NOT_BACK_ON");
  }
  // Codex's second pass: a person who revokes while the hold has marked their account revoked (the earlier image
  // writes the revoked account again, at a new time) still withdraws their versions; a write that leaves the revocation
  // time as it is withdraws nothing.
  {
    const heldSubject = "auth0|synthetic-postgres-dossier-revoked-while-held";
    await service.acceptFreeContributor(heldSubject, FREE_AGREEMENT);
    const heldKey = service.accountKeyForSubject(heldSubject);
    const pendingVersion = await store.append({ ...appendInput("revoked-while-held", hex("dossier:revoked-while-held"),
      hex("thread:revoked-while-held"), null), accountKey: heldKey });
    assert(pendingVersion.outcome === "inserted", "DOSSIER_REVOKED_WHILE_HELD_SETUP_REFUSED");
    const heldEvents = async () => (await admin.query<{ event: string }>(`SELECT event FROM ${SCHEMA}.research_dossier_events
      WHERE version_id = $1 ORDER BY event_id`, [pendingVersion.versionId])).rows.map(({ event }) => event).join(",");
    await admin.query(`ALTER TABLE ${SCHEMA}.research_use_accounts DISABLE TRIGGER research_dossiers_withdraw_on_revocation`);
    try {
      await admin.query(`UPDATE ${SCHEMA}.research_use_accounts SET status = 'REVOKED', mode = NULL, notice_version = NULL,
        agreement_json = '{}'::jsonb, activated_at = NULL, revoked_at = clock_timestamp(), updated_at = clock_timestamp()
        WHERE account_key = $1`, [heldKey]);
    } finally {
      await admin.query(`ALTER TABLE ${SCHEMA}.research_use_accounts ENABLE TRIGGER research_dossiers_withdraw_on_revocation`);
    }
    assert(await heldEvents() === "submitted", "DOSSIER_HOLD_WITHDREW_BEFORE_REVOCATION");
    await admin.query(`UPDATE ${SCHEMA}.research_use_accounts SET status = 'REVOKED', revoked_at = revoked_at,
      updated_at = updated_at WHERE account_key = $1`, [heldKey]);
    assert(await heldEvents() === "submitted", "DOSSIER_UNCHANGED_REVOCATION_WITHDREW");
    await service.revoke(heldSubject);
    assert(await heldEvents() === "submitted,withdrawn", "DOSSIER_REVOCATION_DURING_HOLD_LOST");
  }
  checks.push("dossier_rollback_hold_with_the_trigger_off_keeps_versions_pending_and_a_revocation_during_it_withdraws");

  // forget_card's erasure, through the review role, by the forgotten research thread's key alone: another person's
  // dossier that recorded the same card number stays whole (Codex's review, finding 1).
  const otherSubject = "auth0|synthetic-postgres-dossier-other-user";
  await service.acceptFreeContributor(otherSubject, FREE_AGREEMENT);
  const otherKey = service.accountKeyForSubject(otherSubject);
  const otherThread = hex("thread:other-person");
  const others = await store.append({ ...appendInput("other-person", hex("dossier:other-person"), otherThread, null, 4242),
    accountKey: otherKey });
  assert(others.outcome === "inserted", "DOSSIER_OTHER_PERSON_NOT_SAVED");
  const threadOneVersions = [first, second, stale, resubmitted].map((result) =>
    result.outcome === "inserted" ? result.versionId : null);
  const eraser = new PostgresResearchDossierEraser({ connectionString: context.reviewUrl, schema: SCHEMA });
  const reviewRole = new Pool({ connectionString: context.reviewUrl, max: 1 });
  try {
    assert(await eraser.eraseThread({ threadKey: threadOne, at }) === 4, "DOSSIER_ERASE_BY_THREAD_WRONG");
    const erased = await admin.query<{ erased: boolean; keys: boolean }>(`SELECT v.erased_at IS NOT NULL AS erased,
        (v.payload_json IS NULL AND v.payload_sha256 IS NULL AND v.input_sha256 IS NULL AND v.card_number IS NULL
          AND d.dossier_key IS NULL AND d.account_key IS NULL AND d.thread_key IS NULL) AS keys
       FROM ${SCHEMA}.research_dossier_versions v JOIN ${SCHEMA}.research_dossiers d ON d.dossier_number = v.dossier_number
      WHERE v.version_id = ANY($1::uuid[])`, [threadOneVersions]);
    assert(erased.rowCount === 4 && erased.rows.every(({ erased: gone, keys }) => gone && keys), "DOSSIER_NOT_ERASED");
    const leftovers = await admin.query(`SELECT 1 FROM ${SCHEMA}.research_dossier_identifiers i
      JOIN ${SCHEMA}.research_dossier_versions v ON v.version_id = i.version_id WHERE v.erased_at IS NOT NULL
      UNION ALL SELECT 1 FROM ${SCHEMA}.research_dossier_requests r
      JOIN ${SCHEMA}.research_dossier_versions v ON v.version_id = r.version_id WHERE v.erased_at IS NOT NULL`);
    assert(leftovers.rowCount === 0, "DOSSIER_IDENTIFIERS_OR_REQUESTS_LEFT");
    const kept = await admin.query<{ card_number: number | null; content: boolean }>(`SELECT card_number,
        payload_json IS NOT NULL AND erased_at IS NULL AS content FROM ${SCHEMA}.research_dossier_versions
      WHERE version_id = $1`, [others.outcome === "inserted" ? others.versionId : null]);
    assert(kept.rows[0]?.card_number === 4242 && kept.rows[0].content, "DOSSIER_OTHER_PERSONS_DOSSIER_ERASED");
    assert(await eraser.eraseThread({ threadKey: threadTwo, at }) === 2, "DOSSIER_ERASE_SECOND_THREAD_WRONG");
    assert(await eraser.eraseThread({ threadKey: threadTwo, at }) === 0, "DOSSIER_ERASE_NOT_IDEMPOTENT");
    assert(await eraser.eraseThread({ threadKey: hex("thread:never-saved"), at }) === 0, "DOSSIER_ERASE_UNKNOWN_THREAD");
    await expectMessage(() => reviewRole.query(`SELECT ${SCHEMA}.erase_research_dossiers(NULL, now())`),
      "RESEARCH_DOSSIER_ERASE_INPUT_INVALID");
    await expectMessage(() => reviewRole.query(`SELECT ${SCHEMA}.erase_research_dossiers('4242', now())`),
      "RESEARCH_DOSSIER_ERASE_INPUT_INVALID");
  } finally {
    await eraser.close();
    await reviewRole.end();
  }
  checks.push("dossier_erasure_takes_only_the_forgotten_thread_through_the_review_role_and_leaves_no_content_or_link");

  // ARD numbers keep every digit past four (Codex's review, finding 8): ARD-10000 after ARD-1000, never a collision.
  await admin.query(`SELECT setval('${SCHEMA}.research_dossier_number_seq', 999)`);
  const thousandth = await store.append({ ...appendInput("number-1000", hex("dossier:number-1000"),
    hex("thread:number-1000"), null), accountKey: otherKey });
  await admin.query(`SELECT setval('${SCHEMA}.research_dossier_number_seq', 9999)`);
  const tenThousandth = await store.append({ ...appendInput("number-10000", hex("dossier:number-10000"),
    hex("thread:number-10000"), null), accountKey: otherKey });
  assert(thousandth.outcome === "inserted" && thousandth.dossierNumber === "ARD-1000" &&
    tenThousandth.outcome === "inserted" && tenThousandth.dossierNumber === "ARD-10000", "DOSSIER_NUMBERS_PAST_9999_WRONG");
  checks.push("dossier_numbers_keep_every_digit_past_9999");
}

const FREE_AGREEMENT = {
  noticeVersion: RESEARCH_USE_NOTICE_VERSION,
  eligibleDeidentifiedResearchContributionRequired: true,
  prohibitedPrivateAndRawContentExcluded: true,
  proposalReviewAndNoAuthorityAcknowledged: true,
  paidPrivateAlternativeAcknowledged: true,
} as const;

/**
 * Owner answer 138b: stored times compare as instants, a deterministic conflict ends its intent FAILED with its code
 * while the activation moves on to the next intent, and a transient error leaves the intent pending.
 */
async function verifyAtlasNews(context: {
  admin: Pool;
  accessUrl: string;
  reviewUrl: string;
  readerUrl: string;
  checks: string[];
}): Promise<void> {
  const { admin, checks } = context;
  const applied = await admin.query(`SELECT migration_id FROM ${SCHEMA}.schema_migrations
    WHERE migration_id = '0043_atlas_news_items'`);
  assert(applied.rowCount === 1, "MIGRATION_0043_NOT_APPLIED");
  const snapshot = async () => JSON.stringify({
    tables: (await admin.query(`SELECT c.relname, c.relacl::text AS acl FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = $1 AND c.relname LIKE 'atlas_news%'
      ORDER BY c.relname`, [SCHEMA])).rows,
    constraints: (await admin.query(`SELECT conrelid::regclass::text AS on_table, conname,
      pg_get_constraintdef(oid) AS definition FROM pg_constraint
      WHERE conrelid::regclass::text LIKE '${SCHEMA}.atlas_news%' ORDER BY 1, 2`)).rows,
    functions: (await admin.query(`SELECT p.proname, p.prosecdef, p.proacl::text AS acl FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = $1 AND p.proname LIKE '%atlas_news%'
      ORDER BY p.proname`, [SCHEMA])).rows,
  });
  const original = await snapshot();
  const migration = (await readFile(resolve("packages/evidence-repository/migrations/0043_atlas_news_items.sql"), "utf8"))
    .replaceAll("__SCHEMA__", SCHEMA);
  await admin.query(migration);
  await admin.query(migration);
  assert(await snapshot() === original, "NEWS_MIGRATION_NOT_IDEMPOTENT");
  checks.push("news_migration_0043_applied_and_safe_to_run_again");

  // No table or sequence right for any role, PUBLIC or the canonical reader; each function for its one role.
  for (const role of ["public", "askrigor_research_access", "askrigor_research_review", "askrigor_reader"]) {
    for (const table of ["atlas_news_items", "atlas_news_days"]) {
      for (const privilege of ["SELECT", "INSERT", "UPDATE", "DELETE", "TRUNCATE", "REFERENCES", "TRIGGER"]) {
        const result = await admin.query<{ allowed: boolean }>(
          `SELECT has_table_privilege($1, $2, $3) AS allowed`, [role, `${SCHEMA}.${table}`, privilege]);
        assert(result.rows[0]?.allowed === false, `NEWS_TABLE_PRIVILEGE_${role}_${table}_${privilege}`);
      }
    }
    const sequence = await admin.query<{ allowed: boolean }>(
      `SELECT has_sequence_privilege($1, $2, 'USAGE') AS allowed`, [role, `${SCHEMA}.atlas_news_number_seq`]);
    assert(sequence.rows[0]?.allowed === false, `NEWS_SEQUENCE_PRIVILEGE_${role}`);
  }
  const functions: Record<string, string> = {
    [`${SCHEMA}.stage_atlas_news_card(jsonb, timestamptz)`]: "askrigor_research_access",
    [`${SCHEMA}.commit_atlas_news_day(jsonb, timestamptz, timestamptz)`]: "askrigor_research_review",
    [`${SCHEMA}.withdraw_atlas_news_items(text, text, timestamptz)`]: "askrigor_research_review",
    [`${SCHEMA}.inspect_atlas_news(jsonb, timestamptz)`]: "askrigor_research_review",
  };
  for (const [signature, owner] of Object.entries(functions)) {
    for (const role of ["public", "askrigor_research_access", "askrigor_research_review", "askrigor_reader"]) {
      const result = await admin.query<{ allowed: boolean }>(
        `SELECT has_function_privilege($1, $2, 'EXECUTE') AS allowed`, [role, signature]);
      assert(result.rows[0]?.allowed === (role === owner), `NEWS_FUNCTION_PRIVILEGE_${role}_${signature}`);
    }
  }
  const reader = new Pool({ connectionString: context.readerUrl, max: 1 });
  const access = new Pool({ connectionString: context.accessUrl, max: 1 });
  try {
    await expectPermissionDenied(() => reader.query(`SELECT * FROM ${SCHEMA}.atlas_news_items`));
    await expectPermissionDenied(() => reader.query(`SELECT * FROM ${SCHEMA}.atlas_news_days`));
    await expectPermissionDenied(() => access.query(`SELECT * FROM ${SCHEMA}.atlas_news_items`));
    await expectPermissionDenied(() => access.query(
      `SELECT ${SCHEMA}.inspect_atlas_news('{"day":"2026-11-23"}'::jsonb, now())`));
  } finally {
    await reader.end();
    await access.end();
  }
  checks.push("news_tables_closed_to_every_role_and_functions_granted_to_exactly_one");

  // Through the roles' own connections, as the server makes them. The day call commits only the database's own UTC
  // date, so the flow runs on today's: yesterday's committed day is written directly, as the migrator.
  const staging = new PostgresAtlasNewsStore({ connectionString: context.accessUrl, schema: SCHEMA });
  const review = new PostgresAtlasNewsStore({ connectionString: context.reviewUrl, schema: SCHEMA });
  const hex = (label: string) => createHash("sha256").update(`news-acceptance:${label}`).digest("hex");
  const nowIso = () => new Date().toISOString();
  // The database's own UTC date, which the day call's final check reads.
  const today = (await admin.query<{ today: string }>(
    "SELECT to_char((now() AT TIME ZONE 'UTC')::date, 'YYYY-MM-DD') AS today")).rows[0]!.today;
  const yesterday = new Date(Date.parse(`${today}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  const item = (label: string) => ({
    itemId: `item-${label}`, checkId: `check-${label}`, card: { item_id: `item-${label}`, finding: `Synthetic ${label}` },
    cardSha256: hex(`card:${label}`), draft: `Synthetic draft ${label}`, draftSha256: hex(`draft:${label}`),
    receiptClaims: { news: hex(`card:${label}`), nl: ["1:f:full_text"], ns: [], nr: ["1:full_text_read:-"] },
    receiptIssuedAt: nowIso(), doi: "10.1000/synthetic.news",
  });
  const future = () => new Date(Date.now() + 60_000).toISOString();
  try {
    const carried = await staging.stage(item("carried"), `${yesterday}T06:00:00.000Z`);
    await admin.query(`UPDATE ${SCHEMA}.atlas_news_items SET state = 'shadow', item_kind = 'main', committed_day = $1::date,
      committed_version = 1 WHERE news_number = $2`, [yesterday, Number(carried.number.slice(2))]);
    await admin.query(`INSERT INTO ${SCHEMA}.atlas_news_days (news_day, day_version, payload_sha256, rerank, stored_order,
      moves, lines, kept_back, committed_at) VALUES ($1::date, 1, $2, false, $3::jsonb, '[]', '[]', '[]', now())`,
    [yesterday, hex("payload:yesterday"), JSON.stringify([carried.number])]);
    const base = { day: yesterday, version: 1 };
    const one = await staging.stage(item("one"), nowIso());
    const again = await staging.stage(item("one"), nowIso());
    assert(!one.alreadyStaged && again.alreadyStaged && again.number === one.number && /^N-[1-9][0-9]{3,}$/u.test(one.number),
      "NEWS_STAGE_NOT_IDEMPOTENT");
    const line = await staging.stage(item("line"), nowIso());
    const old = await staging.stage(item("old"), new Date(Date.now() - 25 * 3_600_000).toISOString());
    const commit = (overrides: Partial<AtlasNewsDayCommit> = {}): AtlasNewsDayCommit => ({
      day: today, payloadSha256: hex("payload:one"), base, rerank: false, order: [carried.number, one.number],
      decisions: [
        { number: one.number, kind: "main" as const, passed: true, reasons: [],
          reading: { model: "synthetic", card: hex("card:one"), draft: hex("draft:one") },
          readingModel: "synthetic", retraction: "no_retraction_record_found" as const },
        { number: line.number, kind: "line" as const, passed: true, reasons: [],
          reading: { model: "synthetic", card: hex("card:line"), draft: hex("draft:line") }, readingModel: "synthetic",
          retraction: null },
      ],
      moves: [{ number: one.number, reason: "first", kind: "place" }], lines: [{ kind: "checked", number: line.number }],
      footer: { text: "Synthetic footer." }, ...overrides,
    });
    // A call past its deadline stores nothing.
    let late = false;
    try {
      await review.commitDay(commit({ payloadSha256: hex("payload:late") }), nowIso(), new Date(Date.now() - 1_000).toISOString());
    } catch (error) {
      late = error instanceof AtlasNewsError && error.code === "LATE";
    }
    assert(late, "NEWS_LATE_COMMIT_NOT_REFUSED");
    const afterLate = await review.inspectDay(today, nowIso());
    assert(afterLate.day === null && afterLate.items.every(({ state }) => state === "staged"), "NEWS_LATE_COMMIT_STORED");
    // A day other than the call's UTC date is refused.
    let otherDay = false;
    try {
      await review.commitDay(commit({ day: yesterday, payloadSha256: hex("payload:yesterday-again"), base: null }),
        nowIso(), future());
    } catch (error) {
      otherDay = error instanceof AtlasNewsError && error.code === "OTHER_DAY";
    }
    assert(otherDay, "NEWS_OTHER_DAY_NOT_REFUSED");
    // The final check reads the database's own date: a day whose call time says yesterday, with a future deadline, is
    // still refused at its last step, and nothing of it is stored.
    let pastMidnight = false;
    try {
      await review.commitDay(commit({ day: yesterday, payloadSha256: hex("payload:yesterday-late"), base: null, order: [],
        decisions: [], lines: [], moves: [] }), `${yesterday}T12:00:00.000Z`, future());
    } catch (error) {
      pastMidnight = error instanceof AtlasNewsError && error.code === "LATE";
    }
    const yesterdayVersions = await admin.query(`SELECT day_version FROM ${SCHEMA}.atlas_news_days WHERE news_day = $1::date`,
      [yesterday]);
    assert(pastMidnight && yesterdayVersions.rowCount === 1, "NEWS_FINAL_DATE_CHECK_NOT_ENFORCED");
    // A stale base stores nothing and returns the latest record; a dropped carried item is refused.
    const stale = await review.commitDay(commit({ base: null, payloadSha256: hex("payload:stale") }), nowIso(), future());
    assert(stale.status === "stale_base" && stale.latest?.day === yesterday && stale.latest.version === 1,
      "NEWS_STALE_BASE_NOT_RETURNED");
    let orderRefused = false;
    try {
      await review.commitDay(commit({ payloadSha256: hex("payload:dropped"), order: [one.number] }), nowIso(), future());
    } catch (error) {
      orderRefused = error instanceof AtlasNewsError && error.code === "ORDER_INVALID";
    }
    assert(orderRefused, "NEWS_DROPPED_CARRIED_ITEM_NOT_REFUSED");
    const started = Date.now();
    const first = await review.commitDay(commit(), nowIso(), future());
    assert(Date.now() - started < 5_000, "NEWS_COMMIT_SLOWER_THAN_THE_STATEMENT_LIMIT");
    assert(first.status === "committed" && first.version === 1 && first.order.join() === `${carried.number},${one.number}` &&
      first.keptBack.length === 0 && first.lines[0]?.passed === true, "NEWS_FIRST_DAY_NOT_COMMITTED");
    const replay = await review.commitDay(commit(), nowIso(), future());
    assert(replay.status === "replayed" && replay.version === 1, "NEWS_REPLAY_NOT_RECOGNISED");
    const readBack = await review.inspectDay(today, nowIso(), hex("payload:one"));
    assert(readBack.day?.version === 1, "NEWS_REPLAY_READ_BACK_WRONG");
    // The owner withdraws the carried item; the news check doesn't know and carries it: a new version commits without it.
    const withdrawn = await review.withdraw(carried.number, "A synthetic withdrawal.", nowIso());
    assert(withdrawn.length === 1 && withdrawn[0]!.state === "withdrawn", "NEWS_WITHDRAWAL_WRONG");
    const [gone] = await review.inspectNumbers([carried.number], nowIso());
    assert(gone?.state === "withdrawn" && gone.withdrawnReason === "owner_unpublished", "NEWS_WITHDRAWAL_NOT_KEPT");
    const kept = await staging.stage(item("kept"), nowIso());
    const second = await review.commitDay(commit({ payloadSha256: hex("payload:second"),
      order: [carried.number, one.number, kept.number],
      moves: [{ number: one.number, reason: "first", kind: "place" }, { number: kept.number, reason: "second", kind: "place" }],
      decisions: [...commit().decisions, { number: kept.number, kind: "main" as const, passed: false, reasons: ["no_reading"],
        reading: null, readingModel: null, retraction: null }] }), nowIso(), future());
    assert(second.status === "committed" && second.version === 2 && second.order.join() === one.number &&
      second.keptBack.length === 1 && second.keptBack[0]!.number === kept.number, "NEWS_WITHDRAWN_CARRIED_ITEM_STORED");
    // A card staged over 24 hours before reads as expired.
    const [oldItem] = await review.inspectNumbers([old.number], nowIso());
    assert(oldItem?.state === "expired", "NEWS_OLD_STAGED_CARD_NOT_EXPIRED");
    // At most 20 staged cards a UTC day.
    let full = false;
    for (let index = 0; index < 21; index += 1) {
      try {
        await staging.stage(item(`full-${index}`), "2030-01-01T06:00:00.000Z");
      } catch (error) {
        full = error instanceof AtlasNewsError && error.code === "DAY_FULL" && index === 20;
      }
    }
    assert(full, "NEWS_TWENTY_FIRST_CARD_NOT_REFUSED");
    // Withdrawing every item at once takes staged, shown and kept-back rows alike.
    const everything = await review.withdraw("all", "A synthetic withdrawal of everything.", nowIso());
    const left = await admin.query(`SELECT count(*)::int AS n FROM ${SCHEMA}.atlas_news_items WHERE state <> 'withdrawn'`);
    assert(everything.length > 20 && left.rows[0]!.n === 0, "NEWS_WITHDRAW_ALL_INCOMPLETE");
    // Another draft of a staged card signed in the same second is refused, never silently dropped.
    const sameSecond = { ...item("same"), receiptIssuedAt: nowIso() };
    await staging.stage(sameSecond, nowIso());
    let conflict = false;
    try {
      await staging.stage({ ...sameSecond, draft: "Another synthetic draft", draftSha256: hex("draft:same:other") }, nowIso());
    } catch (error) {
      conflict = error instanceof AtlasNewsError && error.code === "DRAFT_CONFLICT";
    }
    assert(conflict, "NEWS_SAME_SECOND_DRAFT_NOT_REFUSED");
    // An older version of an item never displaces a newer one already on show.
    const version = (label: string, issued: string) => ({ ...item(label), itemId: "item-versioned", receiptIssuedAt: issued });
    const newer = await staging.stage(version("versioned-new", nowIso()), nowIso());
    const older = await staging.stage(version("versioned-old", new Date(Date.now() - 3_600_000).toISOString()), nowIso());
    const decided = (number: string, label: string, passed = true) => ({ number, kind: "main" as const, passed,
      reasons: [], reading: { model: "synthetic", card: hex(`card:${label}`), draft: hex(`draft:${label}`) },
      readingModel: "synthetic", retraction: "no_retraction_record_found" as const });
    const third = await review.commitDay(commit({ payloadSha256: hex("payload:third"), order: [newer.number],
      moves: [{ number: newer.number, reason: "newer", kind: "place" }], lines: [],
      decisions: [decided(newer.number, "versioned-new")] }), nowIso(), future());
    const fourth = await review.commitDay(commit({ payloadSha256: hex("payload:fourth"), order: [older.number],
      moves: [{ number: older.number, reason: "older", kind: "place" }], lines: [],
      decisions: [decided(older.number, "versioned-old")] }), nowIso(), future());
    const [stillShown] = await review.inspectNumbers([newer.number], nowIso());
    assert(third.status === "committed" && third.order.join() === newer.number && fourth.status === "committed" &&
      fourth.order.length === 0 && fourth.keptBack[0]?.reasons.join() === "superseded" && stillShown?.state === "shadow",
    "NEWS_OLDER_VERSION_DISPLACED_A_NEWER_ONE");
  } finally {
    await staging.close();
    await review.close();
  }
  checks.push("news_staged_by_access_committed_whole_by_review_late_and_stale_store_nothing");
}

async function verifyPromotionFailures(context: {
  adminUrl: string;
  admin: Pool;
  reviewRestricted: Pool;
  service: ResearchContributorAccessService;
  reviewService: ResearchContributionReviewService;
  writer: PostgresEvidenceRepository;
  checks: string[];
}): Promise<void> {
  const { adminUrl, admin, reviewRestricted, service, reviewService, writer, checks } = context;
  const migration = await admin.query(
    `SELECT migration_id FROM ${SCHEMA}.schema_migrations
     WHERE migration_id = '0012_research_contribution_merging'`,
  );
  assert(migration.rowCount === 1, "MIGRATION_0012_NOT_APPLIED");
  checks.push("migration_0012_applied");

  await service.acceptFreeContributor(PROMOTION_SUBJECT, FREE_AGREEMENT);
  const promotionClock = () => "2026-09-01T03:30:00.000Z";
  const runner = new PostgresResearchContributionPromotionRunner(
    { connectionString: adminUrl, schema: SCHEMA },
    writer,
    { now: promotionClock },
  );
  const transient = Object.assign(
    new Error("could not serialize access due to concurrent update"),
    { code: "40001" },
  );
  const flakyRunner = new PostgresResearchContributionPromotionRunner(
    { connectionString: adminUrl, schema: SCHEMA },
    {
      contribute: async () => { throw transient; },
      contributeFrontier: async () => { throw transient; },
      contributeTopicLink: async () => { throw transient; },
    },
    { now: promotionClock },
  );
  const accepted = async (
    proposalKind: "RESEARCH_FRONTIER" | "SOURCE_ANALYSIS",
    payload: unknown,
  ) => {
    const submitted = await service.submitProposal(PROMOTION_SUBJECT, {
      proposalKind,
      privacyBoundary: PRIVACY_BOUNDARY,
      payload,
    });
    assert(submitted.status === "inserted", "PROMOTION_CHECK_PROPOSAL_NOT_INSERTED");
    await reviewService.decide({
      proposalId: submitted.record.proposalId,
      expectedPayloadSha256: submitted.record.payloadSha256,
      decision: "ACCEPT",
      reason: "Synthetic exact-hash promotion check.",
    });
    return submitted.record;
  };
  try {
    // The shapes the two held filings use (no milliseconds), and the other shapes the contract accepts.
    for (const [shape, startedAt, completedAt] of [
      ["no_milliseconds", "2026-10-20T22:54:00Z", "2026-10-20T23:10:00Z"],
      ["offset", "2026-10-21T00:54:00+02:00", "2026-10-21T01:10:00+02:00"],
      ["microseconds", "2026-10-20T22:54:00.123456Z", "2026-10-20T23:10:00.654321Z"],
    ] as const) {
      const payload = researchFrontierFixture(`promotion-time-${shape}`);
      payload.run.startedAt = startedAt;
      payload.run.completedAt = completedAt;
      const proposal = await accepted("RESEARCH_FRONTIER", payload);
      const run = await runner.promoteAccepted();
      assert(
        run.failed.length === 0 && run.result.status === "promoted" &&
        run.result.receipt.proposalId === proposal.proposalId &&
        run.result.receipt.canonicalWriterReceipt.status === "inserted",
        `PROMOTION_TIME_SHAPE_NOT_PROMOTED shape=${shape}`,
      );
      const replay = await writer.contributeFrontier(payload);
      assert(replay.status === "idempotent_replay", `PROMOTION_TIME_SHAPE_REPLAY_FAILED shape=${shape}`);
    }
    const source = livingEvidenceFixture("promotion-time-source");
    source.run.startedAt = "2026-08-29T12:00:00Z";
    source.run.completedAt = "2026-08-29T14:01:00+02:00";
    source.source!.retrievedAt = "2026-08-29T11:59:00Z";
    const sourceProposal = await accepted("SOURCE_ANALYSIS", source);
    const sourceRun = await runner.promoteAccepted();
    assert(
      sourceRun.failed.length === 0 && sourceRun.result.status === "promoted" &&
      sourceRun.result.receipt.proposalId === sourceProposal.proposalId,
      "PROMOTION_SOURCE_TIME_SHAPE_NOT_PROMOTED",
    );
    assert((await writer.contribute(source)).status === "idempotent_replay", "PROMOTION_SOURCE_TIME_REPLAY_FAILED");
    checks.push("run_and_retrieval_times_in_any_valid_shape_promote_and_replay");

    // The same run with a different instant still conflicts; the next accepted intent promotes in the same run.
    const conflicting = researchFrontierFixture("promotion-conflict-run");
    conflicting.run = {
      ...researchFrontierFixture("promotion-time-no_milliseconds").run,
      startedAt: "2026-10-20T22:54:00.001Z",
      completedAt: "2026-10-20T23:10:00Z",
    };
    const conflictProposal = await accepted("RESEARCH_FRONTIER", conflicting);
    const keyed = researchFrontierFixture("promotion-conflict-topic-key");
    keyed.topic.canonicalKey = researchFrontierFixture("promotion-time-offset").topic.canonicalKey;
    const keyedProposal = await accepted("RESEARCH_FRONTIER", keyed);
    const afterConflicts = await accepted("RESEARCH_FRONTIER", researchFrontierFixture("promotion-after-conflicts"));
    const moved = await runner.promoteAccepted();
    assert(
      moved.failed.map(({ proposalId, failureCode }) => `${proposalId}:${failureCode}`).join(",") ===
        `${conflictProposal.proposalId}:RESEARCH_RUN_CONFLICT,${keyedProposal.proposalId}:TOPIC_KEY_CONFLICT`,
      "PROMOTION_CONFLICTS_NOT_FAILED_WITH_CODES",
    );
    assert(
      moved.result.status === "promoted" && moved.result.receipt.proposalId === afterConflicts.proposalId,
      "PROMOTION_QUEUE_DID_NOT_MOVE_ON",
    );
    const failedView = await reviewService.inspect(conflictProposal.proposalId);
    assert(
      failedView?.status === "ACCEPTED" && failedView.promotion?.status === "FAILED" &&
      failedView.promotion.failureCode === "RESEARCH_RUN_CONFLICT" &&
      failedView.promotion.failedAt === promotionClock() &&
      failedView.promotion.receipt === null,
      "PROMOTION_FAILURE_NOT_VISIBLE_IN_REVIEW",
    );
    const unwritten = await admin.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM ${SCHEMA}.frontier_contributions
        WHERE contribution_id = ANY($1::uuid[])`,
      [[conflicting.contributionId, keyed.contributionId]],
    );
    assert(unwritten.rows[0]?.count === 0, "FAILED_PROMOTION_WROTE_CANONICAL_ROWS");
    assert((await runner.promoteAccepted()).result.status === "no_pending_promotion", "FAILED_INTENT_STILL_PENDING");
    const reviewContext = await reviewRestricted.query<{ context: unknown }>(
      `SELECT ${SCHEMA}.inspect_research_contribution_context($1::uuid) AS context`,
      [conflictProposal.proposalId],
    );
    assert(
      JSON.stringify(reviewContext.rows[0]?.context).includes("RESEARCH_RUN_CONFLICT") &&
      !JSON.stringify(reviewContext.rows).includes(conflictProposal.accountKey),
      "REVIEW_ROLE_CONTEXT_MISSING_FAILURE_OR_LEAKED_ACCOUNT_KEY",
    );
    checks.push("deterministic_conflict_fails_with_code_and_next_intent_promotes_in_same_run");

    // A transient error leaves the intent pending, and the state stays closed to free text.
    const transientProposal = await accepted("RESEARCH_FRONTIER", researchFrontierFixture("promotion-transient"));
    await expectMessage(() => flakyRunner.promoteAccepted(), "could not serialize access");
    const pending = await reviewService.inspect(transientProposal.proposalId);
    assert(pending?.promotion?.status === "PENDING", "TRANSIENT_PROMOTION_ERROR_DID_NOT_STAY_PENDING");
    await expectPgCode(() => admin.query(
      `UPDATE ${SCHEMA}.research_contribution_promotions
          SET status = 'FAILED', failure_code = 'any free text', failed_at = $2::timestamptz
        WHERE promotion_id = $1::uuid`,
      [pending.promotion.promotionId, promotionClock()],
    ), "23514");
    await expectPgCode(() => admin.query(
      `UPDATE ${SCHEMA}.research_contribution_promotions
          SET status = 'FAILED', failure_code = 'RESEARCH_RUN_CONFLICT'
        WHERE promotion_id = $1::uuid`,
      [pending.promotion.promotionId],
    ), "23514");
    const recovered = await runner.promoteAccepted();
    assert(
      recovered.failed.length === 0 && recovered.result.status === "promoted" &&
      recovered.result.receipt.proposalId === transientProposal.proposalId,
      "TRANSIENT_PROMOTION_NOT_RECOVERED",
    );
    checks.push("transient_error_stays_pending_and_failure_state_is_closed");
  } finally {
    await Promise.allSettled([runner.close(), flakyRunner.close()]);
  }
}

/**
 * Owner answer 138b: a frontier sent with new UUIDs for a canonical topic key, question, lane key and candidate
 * identity continues those records when it is filed, through the public runtime's read-only reader role, and
 * promotes; filed as sent, the same frontier ends FAILED with TOPIC_KEY_CONFLICT.
 */
async function verifyExactContinuation(context: {
  adminUrl: string;
  readerUrl: string;
  service: ResearchContributorAccessService;
  reviewService: ResearchContributionReviewService;
  writer: PostgresEvidenceRepository;
  checks: string[];
}): Promise<void> {
  const { adminUrl, readerUrl, service, reviewService, writer, checks } = context;
  const reader = new PostgresEvidenceRepository({ connectionString: readerUrl, schema: SCHEMA });
  const runner = new PostgresResearchContributionPromotionRunner(
    { connectionString: adminUrl, schema: SCHEMA },
    writer,
    { now: () => "2026-09-01T03:40:00.000Z" },
  );
  try {
    const canonical = researchFrontierFixture("promotion-time-no_milliseconds");
    const continuation = researchFrontierFixture("continuation-of-canonical");
    continuation.topic.canonicalKey = canonical.topic.canonicalKey;
    continuation.topic.label = "A wording the canonical label replaces";
    const sentPayloadSha256 = prepareResearchContributionProposal("RESEARCH_FRONTIER", continuation).payloadSha256;
    const filed = await service.submitProposal(PROMOTION_SUBJECT, {
      proposalKind: "RESEARCH_FRONTIER",
      privacyBoundary: PRIVACY_BOUNDARY,
      payload: continuation,
    }, { canonical: reader });
    assert(filed.status === "inserted" && filed.canonicalCheck === "checked", "CONTINUATION_NOT_CHECKED");
    assert(
      filed.reconciled.map(({ path, to }) => `${path}=${to}`).join(",") === [
        `payload.topic.topicId=${canonical.topic.topicId}`,
        `payload.question.questionId=${canonical.question.questionId}`,
        `payload.frontier.frontierId=${canonical.frontier.frontierId}`,
        `payload.frontier.lanes[0].laneId=${canonical.frontier.lanes[0]!.laneId}`,
        `payload.frontier.candidateVersions[0].candidateId=${canonical.frontier.candidateVersions[0]!.candidateId}`,
        `payload.frontier.candidateVersions[0].previousVersionId=${canonical.frontier.candidateVersions[0]!.versionId}`,
      ].join(","),
      "CONTINUATION_RECONCILED_IDS_MISMATCH",
    );
    assert(filed.record.payloadSha256 !== sentPayloadSha256, "CONTINUATION_HASH_NOT_OF_STORED_RECORD");
    await reviewService.decide({
      proposalId: filed.record.proposalId,
      expectedPayloadSha256: filed.record.payloadSha256,
      decision: "ACCEPT",
      reason: "Synthetic exact continuation of a canonical frontier.",
    });
    const promoted = await runner.promoteAccepted();
    assert(
      promoted.failed.length === 0 && promoted.result.status === "promoted" &&
      promoted.result.receipt.proposalId === filed.record.proposalId,
      "CONTINUATION_NOT_PROMOTED",
    );
    const snapshot = await writer.getResearchFrontier({ frontierId: canonical.frontier.frontierId, includeHistory: true });
    const frontier = (snapshot.frontiers as Array<{
      topic: { label: string };
      contribution_receipts: unknown[];
      lanes: unknown[];
      current_candidates: Array<{ version_id: string }>;
      history: { candidate_versions: Array<{ version_id: string; previous_version_id: string | null }> };
    }>)[0]!;
    assert(
      frontier.contribution_receipts.length === 2 && frontier.lanes.length === 1 &&
      frontier.current_candidates.length === 1 &&
      frontier.current_candidates[0]!.version_id === continuation.frontier.candidateVersions[0]!.versionId &&
      frontier.history.candidate_versions.length === 2 &&
      frontier.topic.label === canonical.topic.label,
      "CONTINUATION_NOT_ONE_CANONICAL_RECORD",
    );
    checks.push("new_uuids_for_canonical_topic_question_lane_and_candidate_continue_the_record_and_promote");

    // The same frontier filed as sent meets the canonical key under a new UUID at promotion.
    const unreconciled = researchFrontierFixture("continuation-filed-as-sent");
    unreconciled.topic.canonicalKey = canonical.topic.canonicalKey;
    const asSent = await service.submitProposal(PROMOTION_SUBJECT, {
      proposalKind: "RESEARCH_FRONTIER",
      privacyBoundary: PRIVACY_BOUNDARY,
      payload: unreconciled,
    });
    assert(asSent.canonicalCheck === undefined && asSent.reconciled.length === 0, "UNRECONCILED_CONTROL_RECONCILED");
    await reviewService.decide({
      proposalId: asSent.record.proposalId,
      expectedPayloadSha256: asSent.record.payloadSha256,
      decision: "ACCEPT",
      reason: "Synthetic control filed without reconciliation.",
    });
    const control = await runner.promoteAccepted();
    assert(
      control.failed.length === 1 && control.failed[0]!.failureCode === "TOPIC_KEY_CONFLICT" &&
      control.result.status === "no_pending_promotion",
      "UNRECONCILED_CONTROL_DID_NOT_FAIL_WITH_TOPIC_KEY_CONFLICT",
    );
    checks.push("the_same_frontier_filed_as_sent_fails_with_topic_key_conflict");
  } finally {
    await Promise.allSettled([reader.close(), runner.close()]);
  }
}

/**
 * Owner answer 138b: two free accounts' audits of one DOI, both pending at once, promote as two analyses of one source
 * version; a later audit, staged with the reader, joins the canonical family; an audit the store already holds is not
 * filed again; and the same audit staged again at another time is filed once.
 */
async function verifyTwoAuditsOfOneStudy(context: {
  adminUrl: string;
  readerUrl: string;
  admin: Pool;
  service: ResearchContributorAccessService;
  reviewService: ResearchContributionReviewService;
  writer: PostgresEvidenceRepository;
  checks: string[];
}): Promise<void> {
  const { adminUrl, readerUrl, admin, service, reviewService, writer, checks } = context;
  const reader = new PostgresEvidenceRepository({ connectionString: readerUrl, schema: SCHEMA });
  const runner = new PostgresResearchContributionPromotionRunner(
    { connectionString: adminUrl, schema: SCHEMA },
    writer,
    { now: () => "2026-09-01T03:50:00.000Z" },
  );
  const { index, audit } = reusableStudyAuditFixture("two-audits-of-one-study");
  const reworded = (finding: string) => ({
    ...audit,
    domain_findings: audit.domain_findings.map((domain, position) =>
      position === 0 ? { ...domain, plain_language_finding: finding } : domain),
  });
  const audits = [audit, reworded("A second reader's bounded finding."), reworded("A third reader's bounded finding.")];
  const stage = async (submission: typeof audit, at: string, canonical?: PostgresEvidenceRepository) => {
    const staged = await buildStagedAnalysis({
      kind: "study",
      index,
      auditReceipt: validateStudyMethodAudit(index, submission),
      crossref: { mailto: "" },
      now: () => new Date(at),
      protocolManifests: async () => researchFrontierFixture("protocols").run.protocolManifests,
      checkIntegrity: async () => ({
        provider: "crossref",
        access_status: "metadata_only",
        data: { doi: index.source.doi!, status: "no_retraction_record_found", evidence: [], sources_checked: ["crossref"] },
      }) as never,
      ...(canonical === undefined ? {} : { canonical }),
    });
    if (!staged.ready) throw new Error(`STUDY_AUDIT_NOT_STAGED reason=${staged.reason}`);
    return staged;
  };
  const file = async (contribution: unknown) => service.submitProposal(PROMOTION_SUBJECT, {
    proposalKind: "SOURCE_ANALYSIS",
    privacyBoundary: PRIVACY_BOUNDARY,
    payload: contribution,
  }, { serverBuilt: true });
  const accept = async (record: { proposalId: string; payloadSha256: string }) => reviewService.decide({
    proposalId: record.proposalId,
    expectedPayloadSha256: record.payloadSha256,
    decision: "ACCEPT",
    reason: "Synthetic audit of a study another audit also covers.",
  });
  try {
    const first = await file((await stage(audits[0]!, "2026-10-21T01:00:00.000Z")).contribution);
    const second = await file((await stage(audits[1]!, "2026-10-21T02:30:00.000Z")).contribution);
    assert(first.status === "inserted" && second.status === "inserted", "TWO_AUDITS_NOT_FILED");
    await accept(first.record);
    await accept(second.record);
    const both = await runner.promoteAccepted();
    const afterFirst = await runner.promoteAccepted();
    assert(
      both.failed.length === 0 && afterFirst.failed.length === 0 &&
      both.result.status === "promoted" && afterFirst.result.status === "promoted",
      "TWO_AUDITS_OF_ONE_STUDY_COLLIDED",
    );
    const family = (first.record.payload as LivingEvidenceContribution).source!.familyId;
    const stored = await admin.query<{ analyses: number; versions: number }>(
      `SELECT (SELECT count(*)::int FROM ${SCHEMA}.analyses WHERE source_family_id = $1) AS analyses,
              (SELECT count(*)::int FROM ${SCHEMA}.source_versions WHERE family_id = $1) AS versions`,
      [family],
    );
    assert(stored.rows[0]?.analyses === 2 && stored.rows[0].versions === 1, "TWO_AUDITS_NOT_ONE_STUDY_RECORD");
    checks.push("two_pending_audits_of_one_doi_promote_as_two_analyses_of_one_source_version");

    const third = await stage(audits[2]!, "2026-10-21T04:00:00.000Z", reader);
    assert(third.contribution.source!.familyId === family && third.alreadyCanonical === undefined, "THIRD_AUDIT_NOT_RESOLVED");
    const thirdFiled = await file(third.contribution);
    await accept(thirdFiled.record);
    const thirdRun = await runner.promoteAccepted();
    assert(thirdRun.failed.length === 0 && thirdRun.result.status === "promoted", "THIRD_AUDIT_NOT_PROMOTED");
    const again = await stage(audits[0]!, "2026-10-21T05:00:00.000Z", reader);
    assert(again.alreadyCanonical === true, "CANONICAL_AUDIT_NOT_RECOGNIZED");
    const restaged = await file((await stage(audits[1]!, "2026-10-21T06:00:00.000Z")).contribution);
    assert(
      restaged.status === "idempotent_replay" && restaged.record.proposalId === second.record.proposalId,
      "RESTAGED_AUDIT_FILED_AGAIN",
    );
    checks.push("a_later_audit_joins_the_canonical_family_and_a_known_audit_is_not_filed_again");
  } finally {
    await Promise.allSettled([reader.close(), runner.close()]);
  }
}

/**
 * Owner answer 138b: a finished version names the account's own pending draft; the database refuses any other target
 * with one answer, and accepting the finished version rejects the draft, "superseded by <id>", in the same decision.
 */
async function verifySupersession(context: {
  admin: Pool;
  reviewRestricted: Pool;
  service: ResearchContributorAccessService;
  reviewService: ResearchContributionReviewService;
  checks: string[];
}): Promise<void> {
  const { admin, reviewRestricted, service, reviewService, checks } = context;
  const otherSubject = "auth0|synthetic-postgres-other-contributor";
  await service.acceptFreeContributor(otherSubject, FREE_AGREEMENT);
  const submit = (subject: string, namespace: string, supersedesProposalId?: string) => service.submitProposal(subject, {
    proposalKind: "RESEARCH_FRONTIER",
    privacyBoundary: PRIVACY_BOUNDARY,
    payload: researchFrontierFixture(namespace),
    ...(supersedesProposalId === undefined ? {} : { supersedesProposalId }),
  });
  const draft = await submit(PROMOTION_SUBJECT, "supersession-draft");
  const others = await submit(otherSubject, "supersession-other-account");
  const finished = await submit(PROMOTION_SUBJECT, "supersession-finished", draft.record.proposalId);
  assert(finished.record.supersedesProposalId === draft.record.proposalId, "SUPERSEDES_LINK_NOT_STORED");
  const refusals = [];
  for (const target of [others.record.proposalId, deterministicUuid("supersession-missing")]) {
    const error = await submit(PROMOTION_SUBJECT, `supersession-refused-${target}`, target)
      .catch((caught: unknown) => caught);
    assert(
      error instanceof ResearchContributionRejectedError && error.problems[0]?.rule === "superseded_proposal",
      "SUPERSEDES_OTHER_ACCOUNT_NOT_REFUSED",
    );
    refusals.push(JSON.stringify(error.problems));
  }
  assert(new Set(refusals).size === 1, "SUPERSEDES_REFUSAL_DIFFERS_BY_TARGET");
  const linked = await reviewRestricted.query<{ context: { supersedes_proposal_id: string; superseded_by_proposal_ids: string[] } }>(
    `SELECT ${SCHEMA}.inspect_research_contribution_context($1::uuid) AS context`,
    [draft.record.proposalId],
  );
  assert(
    linked.rows[0]?.context.superseded_by_proposal_ids.join(",") === finished.record.proposalId,
    "SUPERSEDED_BY_LINK_NOT_VISIBLE_TO_REVIEW",
  );
  await reviewService.decide({
    proposalId: finished.record.proposalId,
    expectedPayloadSha256: finished.record.payloadSha256,
    decision: "ACCEPT",
    reason: "Synthetic finished version replacing its draft.",
  });
  const states = await admin.query<{ proposal_id: string; status: string; review_reason: string | null }>(
    `SELECT proposal_id, status, review_reason FROM ${SCHEMA}.research_contribution_proposals
      WHERE proposal_id = ANY($1::uuid[])`,
    [[draft.record.proposalId, others.record.proposalId]],
  );
  const byId = new Map(states.rows.map((row) => [row.proposal_id, row]));
  assert(
    byId.get(draft.record.proposalId)?.status === "REJECTED" &&
    byId.get(draft.record.proposalId)?.review_reason === `superseded by ${finished.record.proposalId}` &&
    byId.get(others.record.proposalId)?.status === "PENDING_REVIEW",
    "DRAFT_NOT_SUPERSEDED_IN_THE_SAME_DECISION",
  );
  checks.push("finished_version_supersedes_only_the_accounts_own_pending_draft_in_the_same_decision");
}

async function verifyReviewBacklog(admin: Pool, checks: string[]): Promise<void> {
  const client = await admin.connect();
  try {
    await client.query("BEGIN");
    // Use an active free contributor already established by the acceptance setup. These rows exercise the
    // database's review context, so their payloads need just the source and topic identity structure it reads.
    await client.query(`
      INSERT INTO ${SCHEMA}.research_contribution_proposals
        (proposal_id, account_key, proposal_kind, payload_sha256, payload_json, privacy_boundary_json,
         partial, status, created_at)
      SELECT md5('synthetic-review-backlog-' || n)::uuid, account.account_key, 'RESEARCH_FRONTIER',
             encode(sha256(convert_to('synthetic-review-backlog-' || n, 'UTF8')), 'hex'),
             jsonb_build_object('topic', jsonb_build_object('canonicalKey', 'synthetic-review-backlog-' || n),
               'frontier', jsonb_build_object('candidateVersions', (
                 SELECT jsonb_agg(jsonb_build_object('identifiers', jsonb_build_array(jsonb_build_object(
                    'scheme', CASE WHEN k = 64 AND n <= 2 THEN 'url' ELSE 'doi' END,
                    'value', CASE
                      WHEN k = 64 AND n <= 2 THEN 'https://example.test/' || (
                        SELECT string_agg(chr(20480 + i), '' ORDER BY i) FROM generate_series(1, 1800) i
                      )
                      WHEN k = 1 THEN '10.0000/synthetic-review-backlog-shared'
                      ELSE '10.0000/synthetic-review-backlog-' || n || '-' || k END))))
                   FROM generate_series(1, 64) k
               ))),
             '{}'::jsonb, true, 'PENDING_REVIEW', '2026-11-06T00:00:00Z'::timestamptz
        FROM (SELECT account_key FROM ${SCHEMA}.research_use_accounts
               WHERE mode = 'FREE_CONTRIBUTOR' AND status = 'ACTIVE' LIMIT 1) account
        CROSS JOIN generate_series(1, 6000) n
    `);
    await client.query("SET LOCAL ROLE askrigor_research_review");
    await client.query("SET LOCAL statement_timeout = '5s'");
    const { rows } = await client.query<{ context: {
      related_proposal_count: number;
      related_proposals: Array<{ proposal_id: string; shared: string[] }>;
    } }>(`SELECT ${SCHEMA}.inspect_research_contribution_context(
      md5('synthetic-review-backlog-1')::uuid) AS context`);
    const context = rows[0]?.context;
    assert(context?.related_proposal_count === 5999 && context.related_proposals.length === 25 &&
      context.related_proposals.every(({ shared }) => shared.join() === "identifier"),
      "REVIEW_BACKLOG_LOST_EXACT_MATCHES_OR_MISSED_STATEMENT_BUDGET");
    checks.push("proposal_review_context_answers_under_the_review_role_timeout_with_a_large_backlog");
  } finally {
    await client.query("ROLLBACK");
    client.release();
  }
}

/**
 * Owner answer 138b: the review role sees another account's related pending proposal by proposal ID only, and the
 * promotion preflight names, for each conflicting proposal, the code its promotion then ends FAILED with.
 */
async function verifyRelatedAndPreflight(context: {
  adminUrl: string;
  readerUrl: string;
  reviewRestricted: Pool;
  service: ResearchContributorAccessService;
  reviewService: ResearchContributionReviewService;
  writer: PostgresEvidenceRepository;
  checks: string[];
}): Promise<void> {
  const { adminUrl, readerUrl, reviewRestricted, service, reviewService, writer, checks } = context;
  const reader = new PostgresEvidenceRepository({ connectionString: readerUrl, schema: SCHEMA });
  const runner = new PostgresResearchContributionPromotionRunner(
    { connectionString: adminUrl, schema: SCHEMA },
    writer,
    { now: () => "2026-09-01T03:55:00.000Z" },
  );
  try {
    // Drain what earlier checks queued, so the queue holds only the intents below.
    while ((await runner.promoteAccepted()).result.status === "promoted") { /* next */ }

    const otherSubject = "auth0|synthetic-postgres-other-contributor";
    const mine = await service.submitProposal(PROMOTION_SUBJECT, {
      proposalKind: "RESEARCH_FRONTIER", privacyBoundary: PRIVACY_BOUNDARY, payload: researchFrontierFixture("related-mine"),
    });
    const theirs = await service.submitProposal(otherSubject, {
      proposalKind: "RESEARCH_FRONTIER", privacyBoundary: PRIVACY_BOUNDARY, payload: researchFrontierFixture("related-theirs"),
    });
    const view = await reviewService.inspect(mine.record.proposalId, { canonical: reader });
    const related = view?.related.proposals.find(({ proposalId }) => proposalId === theirs.record.proposalId);
    const raw = await reviewRestricted.query<{ context: unknown }>(
      `SELECT ${SCHEMA}.inspect_research_contribution_context($1::uuid) AS context`,
      [mine.record.proposalId],
    );
    assert(
      related !== undefined && related.shared.includes("identifier") && view?.related.canonical !== null &&
      view?.preflight?.status === "clear" &&
      !JSON.stringify(raw.rows).includes(theirs.record.accountKey) && !JSON.stringify(view).includes(theirs.record.accountKey),
      "RELATED_PROPOSAL_MISSING_OR_ACCOUNT_KEY_LEAKED",
    );
    await reviewService.decide({
      proposalId: theirs.record.proposalId,
      expectedPayloadSha256: theirs.record.payloadSha256,
      decision: "REJECT",
      reason: "Synthetic related proposal, not needed.",
    });
    await reviewService.decide({
      proposalId: mine.record.proposalId,
      expectedPayloadSha256: mine.record.payloadSha256,
      decision: "REJECT",
      reason: "Synthetic related proposal, not needed.",
    });
    checks.push("related_pending_proposals_by_id_only_through_the_review_role");

    const canonicalFrontier = researchFrontierFixture("promotion-time-no_milliseconds");
    const run = researchFrontierFixture("preflight-run");
    // The canonical run was stored with the no-milliseconds times; this one differs by two milliseconds.
    run.run = { ...canonicalFrontier.run, startedAt: "2026-10-20T22:54:00.002Z", completedAt: "2026-10-20T23:10:00Z" };
    const key = researchFrontierFixture("preflight-topic-key");
    key.topic.canonicalKey = canonicalFrontier.topic.canonicalKey;
    const lane = researchFrontierFixture("preflight-lane-key");
    lane.topic = canonicalFrontier.topic;
    lane.question = canonicalFrontier.question;
    lane.frontier.frontierId = canonicalFrontier.frontier.frontierId;
    const canonicalSource = livingEvidenceFixture("promotion-time-source");
    canonicalSource.run.startedAt = "2026-08-29T12:00:00Z";
    canonicalSource.run.completedAt = "2026-08-29T14:01:00+02:00";
    canonicalSource.source!.retrievedAt = "2026-08-29T11:59:00Z";
    const version = structuredClone(canonicalSource);
    version.idempotencyKey = "acceptance:preflight-source-version";
    version.run.runId = deterministicUuid("preflight-source-version:run");
    version.analysis.analysisId = deterministicUuid("preflight-source-version:analysis");
    version.analysis.versionId = deterministicUuid("preflight-source-version:version");
    version.source!.retrievedAt = "2026-08-29T11:59:00.5Z";
    const initial = structuredClone(canonicalSource);
    initial.idempotencyKey = "acceptance:preflight-second-initial";
    initial.run.runId = deterministicUuid("preflight-second-initial:run");
    initial.analysis.versionId = deterministicUuid("preflight-second-initial:version");
    const expected: Array<[string, "RESEARCH_FRONTIER" | "SOURCE_ANALYSIS", unknown]> = [
      ["RESEARCH_RUN_CONFLICT", "RESEARCH_FRONTIER", run],
      ["TOPIC_KEY_CONFLICT", "RESEARCH_FRONTIER", key],
      ["FRONTIER_LANE_KEY_CONFLICT", "RESEARCH_FRONTIER", lane],
      ["SOURCE_VERSION_ID_CONFLICT", "SOURCE_ANALYSIS", version],
      ["ANALYSIS_ALREADY_HAS_INITIAL_VERSION", "SOURCE_ANALYSIS", initial],
    ];
    const preflighted: Array<{ proposalId: string; code: string }> = [];
    for (const [code, proposalKind, payload] of expected) {
      // Filed as sent (no canonical view), as proposals filed before this build were.
      const filed = await service.submitProposal(PROMOTION_SUBJECT, { proposalKind, privacyBoundary: PRIVACY_BOUNDARY, payload });
      const inspected = await reviewService.inspect(filed.record.proposalId, { canonical: reader });
      const first = inspected?.preflight?.status === "conflicts" ? inspected.preflight.conflicts[0]?.code : undefined;
      assert(first === code, `PREFLIGHT_CODE_MISMATCH expected=${code} actual=${String(first)}`);
      await reviewService.decide({
        proposalId: filed.record.proposalId,
        expectedPayloadSha256: filed.record.payloadSha256,
        decision: "ACCEPT",
        reason: "Synthetic conflict accepted to compare the preflight with promotion.",
      });
      preflighted.push({ proposalId: filed.record.proposalId, code });
    }
    const promoted = await runner.promoteAccepted();
    assert(
      promoted.result.status === "no_pending_promotion" &&
      promoted.failed.map(({ proposalId, failureCode }) => `${proposalId}:${failureCode}`).join(",") ===
        preflighted.map(({ proposalId, code }) => `${proposalId}:${code}`).join(","),
      "PREFLIGHT_DID_NOT_MATCH_PROMOTION",
    );
    checks.push("preflight_names_the_code_each_conflicting_promotion_ends_failed_with");
  } finally {
    await Promise.allSettled([reader.close(), runner.close()]);
  }
}

/**
 * Owner answer 138b: "merging by meaning (the AI may declare two differently worded topics the same, linked on your
 * acceptance, nothing moved or deleted)". A topic link is checked exactly against the canonical topics at intake
 * through the reader role, reviewed with a clear preflight, and promoted: "same" writes each label as the other's
 * alias, which the catalog search reads, and a hierarchy link one edge; neither topic nor its frontier moves. A link
 * the stored ones contradict is refused at intake, and one accepted before the first was promoted ends FAILED.
 */
async function verifyTopicLinks(context: {
  adminUrl: string;
  readerUrl: string;
  admin: Pool;
  service: ResearchContributorAccessService;
  reviewService: ResearchContributionReviewService;
  writer: PostgresEvidenceRepository;
  checks: string[];
}): Promise<void> {
  const { adminUrl, readerUrl, admin, service, reviewService, writer, checks } = context;
  const reader = new PostgresEvidenceRepository({ connectionString: readerUrl, schema: SCHEMA });
  const runner = new PostgresResearchContributionPromotionRunner(
    { connectionString: adminUrl, schema: SCHEMA },
    writer,
    { now: () => "2026-09-01T04:05:00.000Z" },
  );
  try {
    while ((await runner.promoteAccepted()).result.status === "promoted") { /* next */ }
    const first = researchFrontierFixture("topic-link-first-wording");
    first.topic.label = "Synthetic topic worded as lindenmayer";
    const second = researchFrontierFixture("topic-link-second-wording");
    second.topic.label = "Synthetic topic worded as quillwort";
    const broader = researchFrontierFixture("topic-link-broader");
    broader.topic.label = "Synthetic broader topic";
    for (const payload of [first, second, broader]) await writer.contributeFrontier(payload);
    const link = (name: string, relation: string, from: typeof first, to: typeof first) => ({
      schemaVersion: 1,
      idempotencyKey: `acceptance:${name}:topic-link`,
      linkId: deterministicUuid(`${name}:topic-link`),
      run: { ...first.run, runId: deterministicUuid(`${name}:topic-link:run`) },
      fromTopic: { topicId: from.topic.topicId, canonicalKey: from.topic.canonicalKey },
      relation,
      toTopic: { topicId: to.topic.topicId, canonicalKey: to.topic.canonicalKey },
      rationale: "Synthetic declaration about two differently worded canonical topics.",
    });
    const submit = (payload: unknown) => service.submitProposal(PROMOTION_SUBJECT, {
      proposalKind: "TOPIC_LINK", privacyBoundary: PRIVACY_BOUNDARY, payload,
    }, { canonical: reader });
    const accept = (record: { proposalId: string; payloadSha256: string }) => reviewService.decide({
      proposalId: record.proposalId,
      expectedPayloadSha256: record.payloadSha256,
      decision: "ACCEPT",
      reason: "Synthetic topic link accepted for promotion.",
    });
    const quillwort = async () => (await reader.searchResearchFrontiers({ query: "quillwort" })).matches as Array<{
      frontier_id: string; topic: { topic_id: string }; match_fields: string[];
    }>;
    assert((await quillwort()).map(({ frontier_id: id }) => id).join() === second.frontier.frontierId, "TOPIC_LINK_SEARCH_BASELINE");

    const samePayload = link("topic-link-same", "same", first, second);
    const same = await submit(samePayload);
    assert(same.status === "inserted" && same.canonicalCheck === "checked", "TOPIC_LINK_NOT_CHECKED_AT_INTAKE");
    const reviewed = await reviewService.inspect(same.record.proposalId, { canonical: reader });
    assert(
      reviewed?.preflight?.status === "clear" &&
      reviewed.related.canonical?.records.filter(({ record }) => record === "topic").length === 2,
      "TOPIC_LINK_REVIEW_AID_MISSING",
    );
    // Accepted while the first link still waits for promotion, so the intake could not see the contradiction; the
    // review shows the first link beside it, through the review role.
    const contradicting = await submit(link("topic-link-contradicting", "narrower", first, second));
    const beside = await reviewService.inspect(contradicting.record.proposalId, { canonical: reader });
    assert(
      beside?.related.proposals.some(({ proposalId, shared }) =>
        proposalId === same.record.proposalId && shared.join() === "topic_id,topic_key") === true,
      "TOPIC_LINK_RELATED_PROPOSAL_MISSING",
    );
    await accept(same.record);
    await accept(contradicting.record);
    const promoted = await runner.promoteAccepted();
    assert(
      promoted.failed.length === 0 && promoted.result.status === "promoted" &&
      promoted.result.receipt.proposalId === same.record.proposalId &&
      promoted.result.receipt.writerOperation === "contributeTopicLink" &&
      promoted.result.receipt.canonicalWriterReceipt.status === "inserted",
      "TOPIC_LINK_NOT_PROMOTED",
    );
    const aliases = await admin.query<{ topic_id: string; alias: string }>(
      `SELECT topic_id, alias FROM ${SCHEMA}.topic_aliases WHERE topic_id = ANY($1::uuid[]) ORDER BY alias`,
      [[first.topic.topicId, second.topic.topicId]],
    );
    assert(
      aliases.rows.map(({ topic_id: id, alias }) => `${id}=${alias}`).join() ===
        [`${second.topic.topicId}=${first.topic.label}`, `${first.topic.topicId}=${second.topic.label}`].join(),
      "TOPIC_LINK_ALIASES_NOT_WRITTEN",
    );
    const found = await quillwort();
    const byAlias = found.find(({ frontier_id: id }) => id === first.frontier.frontierId);
    assert(
      found.length === 2 && byAlias?.topic.topic_id === first.topic.topicId && byAlias.match_fields.includes("topic_alias"),
      "TOPIC_LINK_ALIAS_NOT_SEARCHED",
    );
    for (const payload of [first, second]) {
      const kept = await reader.getResearchFrontier({ frontierId: payload.frontier.frontierId, includeHistory: false });
      assert(
        (kept.frontiers as Array<{ topic: { topic_id: string } }>)[0]?.topic.topic_id === payload.topic.topicId,
        "TOPIC_LINK_MOVED_A_FRONTIER",
      );
    }
    assert((await writer.contributeTopicLink(samePayload)).status === "idempotent_replay", "TOPIC_LINK_REPLAY_FAILED");
    checks.push("topic_link_checked_at_intake_reviewed_and_promoted_as_aliases_the_search_reads_nothing_moved");

    const queued = await reviewService.inspect(contradicting.record.proposalId, { canonical: reader });
    assert(
      queued?.preflight?.status === "conflicts" && queued.preflight.conflicts[0]?.code === "TOPIC_LINK_CONFLICT",
      "TOPIC_LINK_PREFLIGHT_MISSED_THE_CONTRADICTION",
    );
    const failed = await runner.promoteAccepted();
    assert(
      failed.result.status === "no_pending_promotion" && failed.failed.length === 1 &&
      failed.failed[0]!.proposalId === contradicting.record.proposalId &&
      failed.failed[0]!.failureCode === "TOPIC_LINK_CONFLICT",
      "CONTRADICTING_TOPIC_LINK_DID_NOT_FAIL_WITH_ITS_CODE",
    );
    const refused = async (payload: unknown) => {
      const error = await submit(payload).catch((caught: unknown) => caught);
      assert(error instanceof ResearchContributionRejectedError, "TOPIC_LINK_NOT_REFUSED_AT_INTAKE");
      return error.problems.map(({ path, rule }) => `${path} ${rule}`).join();
    };
    assert(
      await refused(link("topic-link-again", "broader", first, second)) === "payload.relation canonical_conflict",
      "STORED_LINK_CONTRADICTION_NOT_REFUSED",
    );
    const missing = link("topic-link-missing", "related", first, second);
    missing.toTopic.topicId = deterministicUuid("topic-link-missing:not-canonical");
    assert(await refused(missing) === "payload.toTopic canonical_missing", "MISSING_TOPIC_NOT_REFUSED");
    checks.push("contradicting_topic_link_refused_at_intake_and_ends_failed_with_its_code_at_promotion");

    const hierarchy = await submit(link("topic-link-broader", "broader", broader, first));
    await accept(hierarchy.record);
    const edge = await runner.promoteAccepted();
    const edges = await admin.query<{ edge_id: string; relation: string }>(
      `SELECT edge_id, relation FROM ${SCHEMA}.topic_edges WHERE from_topic_id = $1 AND to_topic_id = $2`,
      [broader.topic.topicId, first.topic.topicId],
    );
    assert(
      edge.result.status === "promoted" && edges.rows.length === 1 && edges.rows[0]!.relation === "broader_than" &&
      edges.rows[0]!.edge_id === (hierarchy.record.payload as { linkId: string }).linkId,
      "TOPIC_LINK_EDGE_NOT_WRITTEN",
    );
    await expectMessage(
      () => admin.query(`UPDATE ${SCHEMA}.topic_link_contributions SET relation = 'related'`),
      "APPEND_ONLY_TABLE",
    );
    checks.push("hierarchy_topic_link_writes_one_edge_and_topic_links_are_append_only");
  } finally {
    await Promise.allSettled([reader.close(), runner.close()]);
  }
}

// Atlas phase 2, part A (docs/superpowers/plans/2026-10-22-atlas-phase-2-design.md, section 7): migration 0017, the
// review role's five functions, the append-only Atlas tables and their one redaction exception, and the runner:
// accept, lead, contested, replaces, a correction chain, withdraw, the failure codes and replay. Role boundaries are
// checked with SET LOCAL ROLE from the migrator (a superuser in this container, as the official image makes it), so
// the same checks also run where a role cannot log in separately.

const ATLAS_CANONICAL_TABLES = [
  "atlas_intent_applications", "atlas_findings", "atlas_finding_versions", "atlas_finding_links",
  "atlas_finding_link_withdrawals", "atlas_finding_changes", "atlas_source_checks", "atlas_redactions",
] as const;
const ATLAS_REVIEW_FUNCTIONS = [
  "decide_atlas_card_item_with_role", "forget_atlas_cards", "inspect_atlas_cards_with_role", "inspect_atlas_finding_intents",
  "record_atlas_finding_intent",
] as const;
// Decision 171, section 4B: migration 0021's six functions for the Atlas publications.
const ATLAS_PUBLICATION_FUNCTIONS = [
  "atlas_published_positions", "decide_atlas_publications", "edit_atlas_publications", "erase_atlas_publication_texts", "inspect_atlas_publications",
  "publish_atlas_findings", "set_atlas_publication_topic", "set_atlas_caller_reviewed_topic", "withdraw_atlas_publications",
] as const;
// Decision 171, section 4E: migration 0022's tables, and the functions each role is granted.
const ATLAS_PARTICIPATION_TABLES = [
  "atlas_participants", "atlas_votes", "atlas_comments", "atlas_comment_reports", "atlas_home_picks", "atlas_session_ends",
] as const;
const ATLAS_MODERATION_FUNCTIONS = [
  "inspect_atlas_comments", "inspect_atlas_home_picks", "moderate_atlas_comment", "set_atlas_commenter_stopped",
  "set_atlas_home_picks",
] as const;
// Owner answers 229a and 231a: migration 0024's two functions for findings kept for research.
const ATLAS_TRADITION_FUNCTIONS = ["inspect_atlas_traditions", "set_atlas_traditions"] as const;
const ATLAS_KEPT_FUNCTIONS = ["inspect_atlas_kept_publications", "keep_atlas_publications"] as const;
// Owner answer 229a: migration 0025's two placement functions, for the review role.
const ATLAS_PLACEMENT_FUNCTIONS = ["inspect_atlas_placements", "set_atlas_placements",
  "inspect_atlas_placements_with_also_in", "set_atlas_placements_with_also_in",
  "inspect_atlas_classifications", "inspect_atlas_effective_places", "save_atlas_classification", "set_atlas_placements_with_override", "correct_atlas_topic_tags", "inspect_atlas_tag_readings"] as const;
// Owner answer 229a: migration 0026's report functions, four for the access role and two for the review role.
const ATLAS_REPORT_ACCESS_FUNCTIONS = [
  "forget_atlas_reports", "set_atlas_report_answer", "submit_atlas_report", "take_down_atlas_report",
] as const;
const ATLAS_REPORT_REVIEW_FUNCTIONS = ["decide_atlas_report", "inspect_atlas_reports"] as const;
// The owner, 3 Nov: migration 0027's three functions for a problem's rows at a glance.
const ATLAS_REPORT_GLANCE_READER_FUNCTIONS = ["decide_atlas_report_with_reader_places", "propose_atlas_glance_row_with_reader_place", "inspect_atlas_glance_rows_reader_places"] as const;
const ATLAS_GLANCE_FUNCTIONS = ["inspect_atlas_glance_rows", "propose_atlas_glance_row", "set_atlas_glance_row_state"] as const;
// The owner, 6 Nov: migration 0030's two functions for findings that challenge the usual view.
const ATLAS_CHALLENGE_FUNCTIONS = ["inspect_atlas_challenges", "mark_atlas_challenges"] as const;
// Codex's third review of 17 Nov 2026, finding 2 (migration 0041): show_on_pages records how it shows a finding.
const ATLAS_SHOW_FUNCTIONS = ["show_atlas_publications"] as const;
// Atlas Release B (migration 0042): the person-claim readings, claims, disputes, decisions, notices and spend.
const ATLAS_PERSON_FUNCTIONS = ["record_atlas_claim_source", "remove_atlas_claim_source", "list_atlas_claim_sources",
  "ack_atlas_person_hint", "atlas_person_removed_texts_for", "claim_atlas_person_reading",
  "decide_atlas_person_claim", "fail_atlas_person_reading", "list_atlas_person_notices", "list_atlas_person_queue",
  "list_atlas_person_unchecked_removals",
  "purge_atlas_person_disputes", "record_atlas_person_notice", "reserve_atlas_person_spend", "save_atlas_person_reading",
  "settle_atlas_person_spend", "submit_atlas_person_dispute", "take_atlas_person_hints", "take_atlas_person_notices",
  "claim_atlas_person_reading_with_tags", "fail_atlas_person_reading_with_tags", "save_atlas_person_reading_with_tags"] as const;
const ATLAS_PARTICIPATION_FUNCTIONS = [
  "atlas_session_current", "delete_atlas_comment", "end_atlas_sessions", "forget_atlas_participant",
  "inspect_atlas_participant", "post_atlas_comment", "report_atlas_comment", "set_atlas_display_name", "set_atlas_vote",
] as const;
const CONTRIBUTION_REVIEW_FUNCTIONS = [
  "decide_research_contribution_proposal", "inspect_research_contribution_context",
  "inspect_research_contribution_proposal",
] as const;
// Migration 0019 (owner answer 173): the review role's six held YouTube findings functions, and the access role's one.
const HELD_REVIEW_FUNCTIONS = [
  "delete_all_held_youtube_findings", "delete_cardless_held_youtube_findings", "delete_held_youtube_findings",
  "hold_youtube_findings", "inspect_cardless_held_youtube_findings", "inspect_held_youtube_findings",
] as const;
const HELD_ACCESS_FUNCTIONS = ["hold_youtube_findings"] as const;
// Migration 0037 (AskRigor#477 stage 1): the access role's three dossier functions and the review role's erasure.
const DOSSIER_ACCESS_FUNCTIONS = ["dossier_reader",
  "dossier_privacy_history",
  "append_research_dossier_version", "latest_research_dossier_version", "read_research_dossier_version",
] as const;
const DOSSIER_REVIEW_FUNCTIONS = ["reader_holds_copy", "erase_research_dossiers", "erase_dossier_privacy_history"] as const;
// Migration 0043 (Atlas news, stage 1): the access role stages; the review role commits, withdraws and reads.
const ATLAS_NEWS_ACCESS_FUNCTIONS = ["stage_atlas_news_card"] as const;
const ATLAS_NEWS_REVIEW_FUNCTIONS = ["commit_atlas_news_day", "inspect_atlas_news", "withdraw_atlas_news_items"] as const;
// AskRigor#477 stage 2 (migration 0040, its own acceptance: research-dossier-publications-postgres-acceptance.mts): the
// functions its two role scripts grant (the access role's second is the conflict candidates, as its script says; the
// review role's eleven as its script lists them).
const DOSSIER_PUBLICATION_ACCESS_FUNCTIONS = [
  "inspect_own_research_dossier", "publish_own_research_dossier",
  "publish_research_dossier_version", "research_dossier_conflict_candidates",
] as const;
const DOSSIER_PUBLICATION_REVIEW_FUNCTIONS = [
  "decide_research_dossier_publication", "inspect_research_dossier_publication", "list_research_dossier_publications",
  "decide_research_dossier_living_person", "research_dossier_show_candidates", "state_research_dossier_living_person",
  "list_research_dossier_privacy_pending", "record_research_dossier_privacy_reading",
  "admit_research_dossier_after_privacy", "list_research_dossier_admission_pending", "revise_research_dossier_importance",
] as const;
const MIGRATIONS_BEFORE_ATLAS = [
  "0001_living_evidence", "0002_research_frontier", "0003_community_forum_synthetic_lab",
  "0004_community_forum_composer_frontier_queues", "0005_community_forum_hostile_lifecycle_research",
  "0006_community_forum_closed_loop_hostile", "0007_community_forum_privacy_provenance_matrix",
  "0008_public_evidence_gap_intake", "0009_research_contributor_access", "0010_research_contribution_review",
  "0011_research_use_notice_v2", "0012_research_contribution_merging", "0013_research_plain_answer_note",
  "0014_research_map_consent", "0015_research_detailed_lesson_reports", "0016_research_use_notice_v3",
] as const;
const ATLAS_ERASED = "[wording removed]";

/**
 * The migrations every migrate applies, by their files (down migrations aside), which the deployment test holds equal
 * to the migrate list: a count that stays right when a migration is added between two others.
 */
async function migrationsInForce(): Promise<string[]> {
  return (await readdir(new URL("../packages/evidence-repository/migrations/", import.meta.url)))
    .filter((name) => /^\d{4}_[a-z0-9_]+\.sql$/u.test(name) && !name.endsWith("_down.sql"))
    .map((name) => name.slice(0, -".sql".length))
    .sort();
}

const atlasHex = (text: string) => createHash("sha256").update(text).digest("hex");
const ATLAS_PROTOCOLS = [
  { name: "Universal Instructions", version: "20.5.40", sha256: atlasHex("synthetic-universal-instructions") },
  { name: "HRP", version: "20.6.30", sha256: atlasHex("synthetic-hrp") },
];
const ATLAS_MADE_WITH = {
  askrigorVersion: "0.1.0", build: "unknown", protocols: ATLAS_PROTOCOLS, depth: "standard", status: "complete",
};
const ATLAS_DECIDED_WITH = { askrigorVersion: "0.1.0", build: "unknown", protocols: ATLAS_PROTOCOLS };
// The draft's invented Velmor syndrome and zentarine, with synthetic identifiers.
const ATLAS_TOPIC = { key: "velmor-syndrome", label: "Velmor syndrome (an invented condition)" };
const ATLAS_QUESTION = "Does zentarine reduce relapse in adults with Velmor syndrome?";

const atlasCardSha256 = (card: number) => atlasHex(`synthetic-findings-card:${card}`);
const atlasWordingKey = (question: string, wording: string) => atlasHex(`synthetic-wording-key:${question}:${wording}`);

function atlasSource(doi: string, checkedAt: string) {
  return {
    kind: "study",
    identifiers: [{ scheme: "doi", value: doi }],
    check: {
      provider: "crossref",
      title: `Synthetic zentarine trial ${doi.slice(doi.lastIndexOf("-") + 1)}`,
      publishedYear: 2024,
      retractionStatus: "none_found",
      notices: [],
      ownerConfirmed: false,
      envelopeSha256: atlasHex(`synthetic-envelope:${doi}:${checkedAt}`),
      checkedAt,
    },
  };
}

function atlasContent(wording: string, verifiedBases: string[], openLead = false) {
  return {
    wording,
    appliesTo: openLead ? null : "Adults with Velmor syndrome",
    certainty: openLead ? null : "moderate",
    usualAnswer: "A quick answer says zentarine helps everyone with Velmor syndrome.",
    whyNotUsual: openLead ? null : "The quick answer misses the dose the trials used.",
    whatWouldChangeIt: openLead ? null : "A larger trial at the lower dose.",
    whoElse: "Adults weighing zentarine for Velmor syndrome.",
    whatItChanges: "Which dose to ask a doctor about.",
    tags: [],
    verifiedBases,
    numbers: [],
  };
}

function atlasAccept(options: {
  wording: string;
  bases: string[];
  sources: unknown[];
  entry?: "finding" | "unverified_finding" | "open_lead";
  numbers?: unknown[];
}) {
  const entry = options.entry ?? "finding";
  const key = atlasWordingKey(ATLAS_QUESTION, options.wording);
  return {
    schema: "askrigor.atlas-finding-intent.v1",
    kind: "accept",
    entryKind: entry === "finding" ? "finding" : "lead",
    leadOrigin: entry === "finding" ? null : entry,
    editedAtAcceptance: false,
    topic: ATLAS_TOPIC,
    question: ATLAS_QUESTION,
    content: { ...atlasContent(options.wording, options.bases, entry === "open_lead"), numbers: options.numbers ?? [] },
    sources: options.sources,
    wordingKeys: { card: key, accepted: key },
    researchCheckedOn: "2026-10-21",
    madeWith: ATLAS_MADE_WITH,
  };
}

function atlasRevise(publicNumber: string, version: number, changeKind: "corrected" | "edited", wording: string,
  note: string | null, checkedAt: string) {
  return {
    schema: "askrigor.atlas-finding-intent.v1",
    kind: "revise",
    publicNumber,
    version,
    changeKind,
    note,
    content: atlasContent(wording, ["full_text_audit"]),
    sources: [atlasSource("10.0000/synthetic-velmor-1", checkedAt)],
    acceptedWordingKey: atlasWordingKey(ATLAS_QUESTION, wording),
    researchCheckedOn: "2026-10-21",
    madeWith: ATLAS_MADE_WITH,
  };
}

async function atlasMigrationSnapshot(pool: Pool, schema: string): Promise<string> {
  const [migrations, sequence, counts, constraints, guard] = await Promise.all([
    pool.query(`SELECT migration_id, migration_sha256 FROM ${schema}.schema_migrations ORDER BY migration_id`),
    pool.query(`SELECT last_value::text, is_called FROM ${schema}.atlas_public_number_seq`),
    pool.query(`SELECT ${[...ATLAS_CANONICAL_TABLES, "atlas_card_decisions", "atlas_finding_intents", "atlas_publications",
      ...ATLAS_PARTICIPATION_TABLES]
      .map((table) => `(SELECT count(*)::int FROM ${schema}.${table}) AS ${table}`).join(", ")}`),
    pool.query(
      `SELECT constraint_row.conrelid::regclass::text AS relation, constraint_row.conname,
              pg_get_constraintdef(constraint_row.oid) AS definition
         FROM pg_constraint constraint_row
         JOIN pg_namespace namespace ON namespace.oid = constraint_row.connamespace
        WHERE namespace.nspname = $1 AND constraint_row.conrelid::regclass::text LIKE '%atlas%'
        ORDER BY 1, 2`,
      [schema],
    ),
    pool.query(`SELECT pg_get_functiondef('${schema}.reject_living_evidence_mutation()'::regprocedure) AS definition`),
  ]);
  return JSON.stringify({
    migrations: migrations.rows,
    sequence: sequence.rows,
    counts: counts.rows,
    constraints: constraints.rows,
    guard: guard.rows,
  });
}

/**
 * Migrations 0017, 0018 (Atlas phase 3), 0019 (the held YouTube findings), 0020 (notice v4), 0021 (decision 171's
 * publications), 0022 (its votes and comments) and 0023 (the findings save switch): applied, a second migrate changes
 * nothing, and a database at 0016 holding data upgrades to them and then takes an Atlas finding.
 */
export async function verifyAtlasMigrations(context: { adminUrl: string; schema: string; checks: string[] }): Promise<void> {
  const { adminUrl, schema, checks } = context;
  const admin = new Pool({ connectionString: adminUrl, max: 2 });
  try {
    const applied = await admin.query<{ migration_id: string }>(
      `SELECT migration_id FROM ${schema}.schema_migrations
        WHERE migration_id IN ('0017_atlas_findings', '0018_atlas_card_fields', '0019_held_youtube_findings',
          '0020_research_use_notice_v4', '0021_atlas_publications', '0022_atlas_votes_comments',
          '0023_research_findings_save_switch')`,
    );
    assert(applied.rowCount === 7, "MIGRATION_0017_TO_0023_NOT_APPLIED");
    const before = await atlasMigrationSnapshot(admin, schema);
    const again = new PostgresEvidenceRepository({ connectionString: adminUrl, schema });
    try {
      await again.migrate();
    } finally {
      await again.close();
    }
    assert(await atlasMigrationSnapshot(admin, schema) === before, "ATLAS_SECOND_MIGRATE_CHANGED_THE_SCHEMA_OR_ROWS");
    checks.push("migrations_0017_to_0023_applied_and_a_second_migrate_changes_nothing");

    // A database at 0016, as production holds it before this release, with canonical and account rows in it.
    const upgrade = `${schema}_atlas_upgrade`;
    const client = await admin.connect();
    try {
      await client.query("BEGIN");
      for (const migrationId of MIGRATIONS_BEFORE_ATLAS) {
        const sql = await readFile(
          new URL(`../packages/evidence-repository/migrations/${migrationId}.sql`, import.meta.url),
          "utf8",
        );
        await client.query(sql.replaceAll("__SCHEMA__", upgrade));
        await client.query(
          `INSERT INTO ${upgrade}.schema_migrations (migration_id, migration_sha256) VALUES ($1, $2)`,
          [migrationId, createHash("sha256").update(sql).digest("hex")],
        );
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
    const upgradeRepository = new PostgresEvidenceRepository({ connectionString: adminUrl, schema: upgrade });
    const upgradeReview = new PostgresAtlasReviewStore({ connectionString: adminUrl, schema: upgrade });
    const upgradeRunner = new AtlasFindingPromotionRunner(
      new PostgresAtlasPromotionStore({ connectionString: adminUrl, schema: upgrade }),
      { now: () => "2026-10-22T11:00:00.000Z" },
    );
    try {
      await upgradeRepository.contributeFrontier(researchFrontierFixture("atlas-upgrade-frontier"));
      await admin.query(
        `INSERT INTO ${upgrade}.research_use_accounts
           (account_key, status, mode, notice_version, agreement_json, activated_at, revoked_at, created_at, updated_at)
         VALUES ($1, 'ACTIVE', 'FREE_CONTRIBUTOR', 'free-contributor-v3-2026-10-22', $2::jsonb, $3, NULL, $3, $3)`,
        ["7".repeat(64), JSON.stringify({ noticeVersion: "free-contributor-v3-2026-10-22", synthetic: true }),
          "2026-10-22T09:00:00.000Z"],
      );
      const counted = async () => (await admin.query<{ frontiers: number; accounts: number; migrations: number }>(
        `SELECT (SELECT count(*)::int FROM ${upgrade}.frontier_contributions) AS frontiers,
                (SELECT count(*)::int FROM ${upgrade}.research_use_accounts) AS accounts,
                (SELECT count(*)::int FROM ${upgrade}.schema_migrations) AS migrations`,
      )).rows[0]!;
      const atZeroSixteen = await counted();
      assert(atZeroSixteen.frontiers === 1 && atZeroSixteen.accounts === 1 && atZeroSixteen.migrations === 16,
        "ATLAS_UPGRADE_BASELINE_MISMATCH");
      await upgradeRepository.migrate();
      const upgraded = await counted();
      assert(upgraded.frontiers === 1 && upgraded.accounts === 1 &&
        upgraded.migrations === (await migrationsInForce()).length,
        "ATLAS_UPGRADE_LOST_ROWS_OR_SKIPPED_A_MIGRATION");
      const prepared = prepareAtlasFindingIntent(atlasAccept({
        wording: "In an invented trial, zentarine 20 mg cut relapse in adults with Velmor syndrome.",
        bases: ["full_text_audit"],
        sources: [atlasSource("10.0000/synthetic-velmor-upgrade", "2026-10-22T10:00:00.000Z")],
      }));
      const decided = await upgradeReview.decide({
        reviewerRole: "primary",
        cardNumber: 8001, itemKind: "finding", itemNumber: 1, decision: "accepted", cardSha256: atlasCardSha256(8001),
        ownerReason: null, decidedAt: "2026-10-22T10:30:00.000Z",
        intent: { intentId: deterministicUuid(`atlas-upgrade-intent:${upgrade}`), ...prepared },
        recheckedPublicNumber: null,
      });
      assert(decided.reviewerRole === "primary" &&
        (await upgradeReview.inspectCards([8001]))[0]?.reviewerRole === "primary", "ATLAS_REVIEWER_NOT_STORED");
      const promoted = await upgradeRunner.promoteAccepted();
      assert(
        decided.publicNumber === "F-1001" && promoted.failed.length === 0 && promoted.result.status === "promoted" &&
          promoted.result.receipt.publicNumber === "F-1001",
        "ATLAS_UPGRADED_DATABASE_DID_NOT_TAKE_A_FINDING",
      );
    } finally {
      await Promise.allSettled([upgradeRepository.close(), upgradeReview.close(), upgradeRunner.close()]);
    }
    checks.push("an_0016_database_with_data_upgrades_to_every_migration_keeps_its_rows_and_takes_a_finding");
  } finally {
    await admin.end();
  }
}

/**
 * Atlas phase 3 (docs/superpowers/plans/2026-10-22-atlas-phase-3-design.md, sections 6 and 9): migration 0018. A
 * database at 0017 holding a phase 2 finding upgrades to it, and the finding reads back with none of the new fields;
 * the writer then stores an effect's and a search that found nothing's fields where the design puts them; the columns'
 * check refuses what no intent may hold, and the append-only guard refuses any change; decision 7's erasure takes the
 * subject and the searches' queries with the rest of the wording; and a second migrate on the populated database
 * changes nothing.
 */
export async function verifyAtlasCardFields(context: { adminUrl: string; schema: string; checks: string[] }): Promise<void> {
  const { adminUrl, checks } = context;
  const schema = `${context.schema}_card_fields`;
  const admin = new Pool({ connectionString: adminUrl, max: 2 });
  let instant = Date.parse("2026-11-04T09:00:00.000Z");
  const tick = () => new Date(instant += 1_000).toISOString();
  try {
    // A database at 0017, as production holds it once phases 1 and 2 are released.
    const client = await admin.connect();
    try {
      await client.query("BEGIN");
      for (const migrationId of [...MIGRATIONS_BEFORE_ATLAS, "0017_atlas_findings"]) {
        const sql = await readFile(
          new URL(`../packages/evidence-repository/migrations/${migrationId}.sql`, import.meta.url),
          "utf8",
        );
        await client.query(sql.replaceAll("__SCHEMA__", schema));
        await client.query(
          `INSERT INTO ${schema}.schema_migrations (migration_id, migration_sha256) VALUES ($1, $2)`,
          [migrationId, createHash("sha256").update(sql).digest("hex")],
        );
      }
      // A phase 2 finding, F-1001, as 0017's writer leaves it: claim_type other, direction unclear, no subject, and
      // the version row with 0017's columns only.
      const runId = deterministicUuid(`card-fields-phase-2-run:${schema}`);
      const topicId = deterministicUuid(`card-fields-phase-2-topic:${schema}`);
      const questionId = deterministicUuid(`card-fields-phase-2-question:${schema}`);
      const claimId = deterministicUuid(`card-fields-phase-2-claim:${schema}`);
      const findingId = deterministicUuid(`card-fields-phase-2-finding:${schema}`);
      const versionId = deterministicUuid(`card-fields-phase-2-version:${schema}`);
      await client.query(
        `INSERT INTO ${schema}.research_runs (run_id, run_kind, started_at, completed_at, protocol_manifest_sha256s,
           provenance_note) VALUES ($1, 'live_research', $2, $2, '[]'::jsonb, 'Synthetic phase 2 finding.')`,
        [runId, "2026-10-23T09:00:00.000Z"],
      );
      await client.query(`INSERT INTO ${schema}.topics (topic_id, canonical_key, label) VALUES ($1, $2, $3)`,
        [topicId, ATLAS_TOPIC.key, ATLAS_TOPIC.label]);
      await client.query(
        `INSERT INTO ${schema}.questions (question_id, topic_id, normalized_question, created_by_run_id)
         VALUES ($1, $2, $3, $4)`,
        [questionId, topicId, ATLAS_QUESTION, runId],
      );
      await client.query(`INSERT INTO ${schema}.claims (claim_id, question_id, claim_type) VALUES ($1, $2, 'other')`,
        [claimId, questionId]);
      // Its number comes from the sequence, as decide_atlas_card_item() takes it, so it is F-1001 and the next is F-1002.
      await client.query(
        `INSERT INTO ${schema}.atlas_findings (finding_id, public_number, claim_id, entry_kind, lead_origin,
           created_by_run_id)
         VALUES ($1, 'F-' || nextval('${schema}.atlas_public_number_seq')::text, $2, 'finding', NULL, $3)`,
        [findingId, claimId, runId],
      );
      await client.query(
        `INSERT INTO ${schema}.claim_versions (version_id, claim_id, created_by_run_id, normalized_assertion, population,
           direction, inference_type, capability_state, uncertainty_and_limitations, status)
         VALUES ($1, $2, $3, 'Zentarine cut relapse in an invented trial.', 'Adults with Velmor syndrome', 'unclear',
           'unknown', 'can_support', '[]'::jsonb, 'current')`,
        [versionId, claimId, runId],
      );
      await client.query(
        `INSERT INTO ${schema}.atlas_finding_versions (claim_version_id, finding_id, version_number, certainty,
           usual_answer, why_not_usual, what_would_change_it, who_else, what_it_changes, tags, verified_bases, numbers,
           research_checked_on, made_with, card_wording_key, accepted_wording_key, edited_at_acceptance)
         VALUES ($1, $2, 1, 'moderate', 'A gentle supplement.', 'It misses the dose.', 'A larger trial.', NULL, NULL,
           '[]'::jsonb, '["full_text_audit"]'::jsonb, '[]'::jsonb, '2026-10-22', $3::jsonb, NULL, NULL, false)`,
        [versionId, findingId, JSON.stringify(ATLAS_MADE_WITH)],
      );
      // A decision predating reviewer attribution must remain unattributed, including on replay.
      await client.query(
        `SELECT * FROM ${schema}.decide_atlas_card_item(8999, 'finding', 1, 'rejected', $1, 'Legacy decision.',
           $2::timestamptz, NULL, NULL, NULL, NULL)`, [atlasCardSha256(8999), tick()],
      );
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
    const repository = new PostgresEvidenceRepository({ connectionString: adminUrl, schema });
    try {
      await repository.migrate();
    } finally {
      await repository.close();
    }
    const migrations = (await admin.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM ${schema}.schema_migrations`)).rows[0]!.count;
    const reader = new PostgresAtlasReader({ connectionString: adminUrl, schema });
    const review = new PostgresAtlasReviewStore({ connectionString: adminUrl, schema });
    const runner = new AtlasFindingPromotionRunner(
      new PostgresAtlasPromotionStore({ connectionString: adminUrl, schema }),
      { now: () => tick() },
    );
    try {
      const contentOf = async (publicNumber: string) => {
        const state = await reader.readAtlasState({ publicNumbers: [publicNumber] });
        return state.findings.find((finding) => finding.publicNumber === publicNumber)!.versions.map(({ content }) => content);
      };
      const [legacy] = await review.inspectCards([8999]);
      const replay = await review.decide({
        reviewerRole: "primary", cardNumber: 8999, itemKind: "finding", itemNumber: 1, decision: "rejected",
        cardSha256: atlasCardSha256(8999), ownerReason: "Legacy decision.", decidedAt: tick(),
        intent: null, recheckedPublicNumber: null,
      });
      assert(legacy?.reviewerRole === null && replay.reviewerRole === null, "ATLAS_LEGACY_REVIEWER_INVENTED");
      const [phase2] = await contentOf("F-1001");
      assert(
        migrations === (await migrationsInForce()).length && phase2 !== undefined &&
          ["kind", "subject", "subjectType", "direction", "searchScope"].every((field) => !(field in phase2)),
        "ATLAS_CARD_FIELDS_UPGRADE_CHANGED_A_PHASE_2_FINDING",
      );
      checks.push("an_0017_database_with_a_phase_2_finding_upgrades_to_every_migration_and_reads_it_without_the_new_fields");

      // The writer stores an effect's fields and a search that found nothing's where the design puts them.
      const decide = async (cardNumber: number, payload: unknown) => {
        const prepared = prepareAtlasFindingIntent(payload);
        const decided = await review.decide({
          reviewerRole: "primary",
          cardNumber, itemKind: "finding", itemNumber: 1, decision: "accepted", cardSha256: atlasCardSha256(cardNumber),
          ownerReason: null, decidedAt: tick(),
          intent: { intentId: deterministicUuid(`card-fields-intent:${schema}:${cardNumber}`), ...prepared },
          recheckedPublicNumber: null,
        });
        const promoted = await runner.promoteAccepted();
        assert(promoted.failed.length === 0 && promoted.result.status === "promoted", `ATLAS_CARD_FIELDS_NOT_PROMOTED ${cardNumber}`);
        return decided.publicNumber!;
      };
      const effectFields = { kind: "effect", subject: "Zentarine", subjectType: "supplement", direction: "benefit" };
      // The first search was restricted to publication dates (review finding 8): the range is kept, and erased with
      // nothing, since it identifies no one.
      const searches = [
        { database: "pubmed", query: "zentarine children", dateRange: { start: "2015-01-01", end: "2026-10-22" } },
        { database: "ctgov", query: "zentarine" },
      ];
      const withoutQueries = searches.map((search) => ({ ...search, query: ATLAS_ERASED }));
      const nothingFields = {
        kind: "nothing_found", subject: "Zentarine", subjectType: "supplement", direction: "descriptive",
        searchScope: searches,
      };
      const effect = await decide(9001, {
        ...atlasAccept({
          wording: "In an invented trial, zentarine 20 mg halved the tremor score in more adults than placebo.",
          bases: ["full_text_audit"], sources: [atlasSource("10.0000/synthetic-card-fields-a", tick())],
        }),
        content: {
          ...atlasContent("In an invented trial, zentarine 20 mg halved the tremor score in more adults than placebo.",
            ["full_text_audit"]),
          ...effectFields,
        },
      });
      const nothing = await decide(9002, {
        ...atlasAccept({
          wording: "No trial of zentarine in people under 18 was found.", bases: ["bounded_absence"],
          sources: [atlasSource("10.0000/synthetic-card-fields-b", tick())],
        }),
        content: { ...atlasContent("No trial of zentarine in people under 18 was found.", ["bounded_absence"]), ...nothingFields },
      });
      const stored = await admin.query<{
        public_number: string; claim_type: string; direction: string; program_or_exposure: string | null;
        kind: string | null; subject_type: string | null; search_scope: unknown;
      }>(
        `SELECT finding.public_number, claim.claim_type, claimed.direction, claimed.program_or_exposure, version.kind,
                version.subject_type, version.search_scope
           FROM ${schema}.atlas_findings finding
           JOIN ${schema}.claims claim ON claim.claim_id = finding.claim_id
           JOIN ${schema}.atlas_finding_versions version ON version.finding_id = finding.finding_id
           JOIN ${schema}.claim_versions claimed ON claimed.version_id = version.claim_version_id
          ORDER BY finding.public_number`,
      );
      // jsonb keeps an object's keys in its own order, so the rows are compared as values, whatever their key order.
      assert(isDeepStrictEqual(stored.rows, [
        { public_number: "F-1001", claim_type: "other", direction: "unclear", program_or_exposure: null, kind: null,
          subject_type: null, search_scope: null },
        { public_number: effect, claim_type: "effect", direction: "benefit", program_or_exposure: "Zentarine",
          kind: "effect", subject_type: "supplement", search_scope: null },
        { public_number: nothing, claim_type: "other", direction: "descriptive", program_or_exposure: "Zentarine",
          kind: "nothing_found", subject_type: "supplement", search_scope: searches },
      ]), "ATLAS_CARD_FIELDS_STORED_ELSEWHERE");
      const [effectContent] = await contentOf(effect);
      const [nothingContent] = await contentOf(nothing);
      assert(
        effectContent !== undefined && nothingContent !== undefined &&
          isDeepStrictEqual({ kind: effectContent.kind, subject: effectContent.subject, subjectType: effectContent.subjectType,
            direction: effectContent.direction }, effectFields) && !("searchScope" in effectContent) &&
          isDeepStrictEqual(nothingContent.searchScope, searches),
        "ATLAS_CARD_FIELDS_READ_BACK_MISMATCH",
      );
      checks.push("atlas_writer_stores_kind_subject_direction_and_searches_and_the_claim_type_from_the_kind");

      // The new revision admission rule is enforced by the actual PostgreSQL promotion writer too.
      const zero = await decide(9010, {
        ...atlasAccept({ wording: "No record of the invented device was found.", bases: ["bounded_absence", "zero_record_search"], sources: [] }),
        content: { ...atlasContent("No record of the invented device was found.", ["bounded_absence", "zero_record_search"]),
          ...nothingFields, searchScope: [{ database: "pubmed", query: "invented device ordinal" }] },
      });
      for (const [index, target, fields, bases, sources] of [
        [1, zero, effectFields, ["bounded_absence", "zero_record_search"], []],
        [2, nothing, effectFields, ["bounded_absence"], [atlasSource("10.0000/synthetic-card-fields-b", tick())]],
        [3, effect, nothingFields, ["full_text_audit"], [atlasSource("10.0000/synthetic-card-fields-a", tick())]],
        [4, effect, effectFields, ["full_text_audit"], []],
      ] as const) {
        const before = await contentOf(target);
        const prepared = prepareAtlasFindingIntent({
          ...atlasRevise(target, 1, "edited", "An invented changed claim.", null, tick()),
          content: { ...atlasContent("An invented changed claim.", [...bases]), ...fields }, sources,
        });
        const intentId = deterministicUuid(`card-fields-refused-revision:${schema}:${index}`);
        await review.recordIntent({ intentId, intentKind: "revise", publicNumber: target,
          payload: prepared.payload, payloadSha256: prepared.payloadSha256, ownerReason: null, createdAt: tick(), retryOfIntentId: null });
        const result = await runner.promoteAccepted();
        assert(result.failed.some(f => f.intentId === intentId && f.failureCode === "CANONICAL_CHECK_VIOLATION") &&
          isDeepStrictEqual(await contentOf(target), before), `ATLAS_REVISION_BYPASS_${index} ${JSON.stringify(result)}`);
      }
      checks.push("atlas_postgres_writer_refuses_kind_transition_and_last_source_loss_without_writing_a_version");

      // A queued re-check cannot drop the proof of an already accepted zero-record search.
      const recheckZero = async (card: number, bases: string[]) => {
        const prepared = prepareAtlasFindingIntent({
          schema: "askrigor.atlas-finding-intent.v1", kind: "recheck", publicNumber: zero,
          cardWordingKey: atlasWordingKey(ATLAS_QUESTION, "No record of the invented device was found."),
          verifiedBases: bases, sources: [], researchCheckedOn: "2026-11-05", madeWith: ATLAS_MADE_WITH,
        });
        const intentId = deterministicUuid(`card-fields-recheck-proof:${schema}:${card}`);
        await review.decide({ reviewerRole: "primary", cardNumber: card, itemKind: "finding", itemNumber: 1,
          decision: "rechecked", cardSha256: atlasCardSha256(card), ownerReason: null, decidedAt: tick(),
          intent: { intentId, ...prepared }, recheckedPublicNumber: zero });
        return { intentId, result: await runner.promoteAccepted() };
      };
      const beforeZero = await reader.readAtlasState({ publicNumbers: [zero] });
      const missingZero = await recheckZero(9011, ["bounded_absence"]);
      assert(missingZero.result.failed.some(f => f.intentId === missingZero.intentId &&
        f.failureCode === "CANONICAL_CHECK_VIOLATION") &&
        isDeepStrictEqual(await reader.readAtlasState({ publicNumbers: [zero] }), beforeZero),
        "ATLAS_POSTGRES_RECHECK_DROPPED_ZERO_PROOF");
      const sameZero = await recheckZero(9012, ["bounded_absence", "zero_record_search"]);
      assert(sameZero.result.failed.length === 0 && sameZero.result.result.status === "promoted",
        "ATLAS_POSTGRES_RECHECK_SAME_ZERO_PROOF_REFUSED");
      checks.push("atlas_postgres_recheck_requires_existing_zero_proof_and_accepts_the_same_proof");

      // The columns' check refuses what no intent may hold, and the append-only guard refuses any change.
      const nothingVersion = (await admin.query<{ claim_version_id: string; finding_id: string }>(
        `SELECT version.claim_version_id, version.finding_id FROM ${schema}.atlas_finding_versions version
           JOIN ${schema}.atlas_findings finding ON finding.finding_id = version.finding_id
          WHERE finding.public_number = $1`,
        [nothing],
      )).rows[0]!;
      const insertedVersion = (fields: string) => async () => {
        const inner = await admin.connect();
        try {
          await inner.query("BEGIN");
          // A copy of the nothing-found version as version 2, with the fields under test.
          const version = deterministicUuid(`card-fields-refused:${schema}:${fields}`);
          await inner.query(
            `INSERT INTO ${schema}.claim_versions (version_id, claim_id, created_by_run_id, normalized_assertion,
               direction, inference_type, capability_state, uncertainty_and_limitations, status,
               supersedes_claim_version_id)
             SELECT $1, claimed.claim_id, claimed.created_by_run_id, claimed.normalized_assertion, 'descriptive',
                    'unknown', 'can_support', '[]'::jsonb, 'current', claimed.version_id
               FROM ${schema}.claim_versions claimed WHERE claimed.version_id = $2`,
            [version, nothingVersion.claim_version_id],
          );
          await inner.query(
            `INSERT INTO ${schema}.atlas_finding_versions (claim_version_id, finding_id, version_number, tags,
               verified_bases, numbers, research_checked_on, made_with, edited_at_acceptance, kind, subject_type,
               search_scope)
             SELECT $1, version.finding_id, 2, version.tags, version.verified_bases, version.numbers,
                    version.research_checked_on, version.made_with, false, ${fields}
               FROM ${schema}.atlas_finding_versions version WHERE version.claim_version_id = $2`,
            [version, nothingVersion.claim_version_id],
          );
        } finally {
          await inner.query("ROLLBACK").catch(() => undefined);
          inner.release();
        }
      };
      for (const fields of [
        "'anecdote', NULL, NULL",
        "'effect', 'person', NULL",
        `'effect', 'supplement', '${JSON.stringify(searches)}'::jsonb`,
        `NULL, 'supplement', '${JSON.stringify(searches)}'::jsonb`,
        "'nothing_found', 'supplement', '[]'::jsonb",
        "'nothing_found', 'supplement', '{\"database\":\"pubmed\"}'::jsonb",
        `'nothing_found', 'supplement', '${JSON.stringify(Array.from({ length: 11 }, () => searches[0]))}'::jsonb`,
      ]) {
        await expectMessage(insertedVersion(fields), "atlas_finding_versions_card_fields_check");
      }
      for (const sql of [
        `UPDATE ${schema}.atlas_finding_versions SET kind = 'harm' WHERE claim_version_id = $1`,
        `UPDATE ${schema}.atlas_finding_versions SET search_scope = NULL WHERE claim_version_id = $1`,
        `UPDATE ${schema}.claim_versions SET direction = 'benefit' WHERE version_id = $1`,
        `UPDATE ${schema}.claim_versions SET program_or_exposure = 'Another subject' WHERE version_id = $1`,
        `DELETE FROM ${schema}.atlas_finding_versions WHERE claim_version_id = $1`,
      ]) {
        await expectMessage(() => admin.query(sql, [nothingVersion.claim_version_id]), "APPEND_ONLY_TABLE");
      }
      checks.push("atlas_card_fields_check_refuses_what_no_intent_may_hold_and_the_guard_refuses_any_change");

      // Under a redaction row, the searches may change only by losing their queries to the marker.
      const runId = (await admin.query<{ run_id: string }>(
        `SELECT created_by_run_id AS run_id FROM ${schema}.atlas_findings WHERE finding_id = $1`,
        [nothingVersion.finding_id],
      )).rows[0]!.run_id;
      const underRedaction = async (sql: string) => {
        const inner = await admin.connect();
        try {
          await inner.query("BEGIN");
          const redaction = deterministicUuid(`card-fields-redaction-probe:${schema}`);
          await inner.query(
            `INSERT INTO ${schema}.atlas_redactions (redaction_id, finding_id, claim_version_id, reason_code, decided_at,
               run_id) VALUES ($1, $2, $3, 'could_identify_a_person', $4, $5)`,
            [redaction, nothingVersion.finding_id, nothingVersion.claim_version_id, tick(), runId],
          );
          await inner.query("SELECT set_config('askrigor.atlas_erasing_redaction', $1, true)", [redaction]);
          await inner.query(sql, [nothingVersion.claim_version_id]);
        } finally {
          await inner.query("ROLLBACK").catch(() => undefined);
          inner.release();
        }
      };
      for (const scope of [
        "'[]'::jsonb",
        `'${JSON.stringify([{ database: "europepmc", query: ATLAS_ERASED }, { database: "ctgov", query: ATLAS_ERASED }])}'::jsonb`,
        `'${JSON.stringify([{ database: "pubmed", query: "another query" }, searches[1]])}'::jsonb`,
        // The queries erased, but the range changed or dropped: only the queries may change.
        `'${JSON.stringify([{ ...withoutQueries[0], dateRange: { start: "2016-01-01", end: "2026-10-22" } },
          withoutQueries[1]])}'::jsonb`,
        `'${JSON.stringify([{ database: "pubmed", query: ATLAS_ERASED }, withoutQueries[1]])}'::jsonb`,
      ]) {
        await expectMessage(() => underRedaction(
          `UPDATE ${schema}.atlas_finding_versions SET search_scope = ${scope} WHERE claim_version_id = $1`),
        "APPEND_ONLY_TABLE");
      }
      await expectMessage(() => underRedaction(
        `UPDATE ${schema}.atlas_finding_versions SET kind = 'harm' WHERE claim_version_id = $1`), "APPEND_ONLY_TABLE");
      // The marker in place of each query, the databases kept, is what the exception permits (the probe rolls back).
      await underRedaction(`UPDATE ${schema}.atlas_finding_versions
         SET search_scope = ${schema}.atlas_search_scope_without_queries(search_scope) WHERE claim_version_id = $1`);
      // erase_atlas_wording() takes the queries of a version whose searches are the only wording it has left: a
      // version 2 with no texts and no wording keys (rolled back).
      const onlySearches = await (async () => {
        const inner = await admin.connect();
        try {
          await inner.query("BEGIN");
          const version = deterministicUuid(`card-fields-only-searches:${schema}`);
          const redaction = deterministicUuid(`card-fields-only-searches-redaction:${schema}`);
          await inner.query(
            `INSERT INTO ${schema}.claim_versions (version_id, claim_id, created_by_run_id, normalized_assertion,
               direction, inference_type, capability_state, uncertainty_and_limitations, status,
               supersedes_claim_version_id)
             SELECT $1, claimed.claim_id, claimed.created_by_run_id, $3, 'descriptive', 'unknown', 'can_support',
                    '[]'::jsonb, 'current', claimed.version_id
               FROM ${schema}.claim_versions claimed WHERE claimed.version_id = $2`,
            [version, nothingVersion.claim_version_id, ATLAS_ERASED],
          );
          await inner.query(
            `INSERT INTO ${schema}.atlas_finding_versions (claim_version_id, finding_id, version_number, tags,
               verified_bases, numbers, research_checked_on, made_with, edited_at_acceptance, kind, subject_type,
               search_scope)
             SELECT $1, version.finding_id, 2, version.tags, version.verified_bases, '[]'::jsonb,
                    version.research_checked_on, version.made_with, false, version.kind, version.subject_type,
                    version.search_scope
               FROM ${schema}.atlas_finding_versions version WHERE version.claim_version_id = $2`,
            [version, nothingVersion.claim_version_id],
          );
          await inner.query(
            `INSERT INTO ${schema}.atlas_redactions (redaction_id, finding_id, claim_version_id, reason_code, decided_at,
               run_id) VALUES ($1, $2, $3, 'could_identify_a_person', $4, $5)`,
            [redaction, nothingVersion.finding_id, version, tick(), runId],
          );
          await inner.query(`SELECT ${schema}.erase_atlas_wording($1)`, [redaction]);
          return (await inner.query<{ search_scope: unknown }>(
            `SELECT search_scope FROM ${schema}.atlas_finding_versions WHERE claim_version_id = $1`, [version],
          )).rows[0]?.search_scope;
        } finally {
          await inner.query("ROLLBACK").catch(() => undefined);
          inner.release();
        }
      })();
      assert(
        isDeepStrictEqual(onlySearches, withoutQueries),
        "ATLAS_CARD_FIELDS_ONLY_SEARCHES_NOT_ERASED",
      );

      // Decision 7 through the runner: withdraw the search that found nothing and erase every version's wording.
      const record = async (kind: "withdraw" | "erase", payload: unknown) => {
        const prepared = prepareAtlasFindingIntent(payload);
        await review.recordIntent({
          intentId: deterministicUuid(`card-fields-${kind}:${schema}`), intentKind: kind, publicNumber: nothing,
          payload: prepared.payload, payloadSha256: prepared.payloadSha256, ownerReason: null, createdAt: tick(),
          retryOfIntentId: null,
        });
        const promoted = await runner.promoteAccepted();
        assert(promoted.failed.length === 0 && promoted.result.status === "promoted", `ATLAS_CARD_FIELDS_${kind}_NOT_PROMOTED`);
      };
      await record("withdraw", {
        schema: "askrigor.atlas-finding-intent.v1", kind: "withdraw", publicNumber: nothing, version: 1,
        note: "Withdrawn: the search terms named a person.", decidedWith: ATLAS_DECIDED_WITH,
      });
      await record("erase", {
        schema: "askrigor.atlas-finding-intent.v1", kind: "erase", publicNumber: nothing, version: 2,
        scope: "all_versions", reasonCode: "could_identify_a_person", decidedWith: ATLAS_DECIDED_WITH,
      });
      const erasedRows = await admin.query<{
        version_number: number; program_or_exposure: string; direction: string; kind: string; subject_type: string;
        search_scope: Array<{ database: string; query: string }>;
      }>(
        `SELECT version.version_number, claimed.program_or_exposure, claimed.direction, version.kind,
                version.subject_type, version.search_scope
           FROM ${schema}.atlas_finding_versions version
           JOIN ${schema}.claim_versions claimed ON claimed.version_id = version.claim_version_id
          WHERE version.finding_id = $1 ORDER BY version.version_number`,
        [nothingVersion.finding_id],
      );
      assert(
        erasedRows.rows.length === 2 && erasedRows.rows.every((row) =>
          row.program_or_exposure === ATLAS_ERASED && row.direction === "descriptive" && row.kind === "nothing_found" &&
          row.subject_type === "supplement" &&
          isDeepStrictEqual(row.search_scope, withoutQueries)),
        "ATLAS_CARD_FIELDS_ERASE_MISMATCH",
      );
      const leftover = await admin.query<{ rows: string }>(
        `SELECT concat_ws(' ', (SELECT json_agg(row_to_json(version))::text FROM ${schema}.atlas_finding_versions version),
                (SELECT json_agg(intent.payload_json)::text FROM ${schema}.atlas_finding_intents intent
                  WHERE intent.public_number = $1)) AS rows`,
        [nothing],
      );
      assert(!leftover.rows[0]!.rows.includes("zentarine children"), "ATLAS_CARD_FIELDS_QUERY_LEFT_AFTER_ERASURE");
      checks.push("atlas_erasure_takes_the_subject_and_the_searches_queries_and_keeps_kind_type_direction_and_databases");

      // Owner answers 254a and 255a: a version keeps the research behind it and admits forum_read; one resting on its
      // forum signal alone has no source; and an erasure removes the research whole, from the version and its intent.
      const sourced = "10.0000/synthetic-card-fields-c";
      const research = {
        backing: [{ source: sourced, sentence: "Tremor fell in 20 of 100 people on the invented dose at 12 weeks.",
          sentence_section: "Results", text: "full_text", against: "The invented trial was small." }],
        source_reading: [{ source: sourced, read: "full_text_audited", figures: "consistent" }],
        forum_signal: { communities: ["r/inventedvelmor"], threads_read: 1, threads: ["https://www.reddit.com/comments/abc123/"],
          people: { better: 3, no_change: 1, worse: 0, mixed: 0 }, report_quality: { detailed: 2, measured: 1, bare: 1 },
          mechanism: "It may calm the invented pathway.", studies: "support_not_located" },
      };
      const researched = await decide(9003, {
        ...atlasAccept({ wording: "In an invented trial, zentarine 5 mg eased the tremor of a few adults.",
          bases: ["full_text_audit", "forum_read"], sources: [atlasSource(sourced, tick())] }),
        content: { ...atlasContent("In an invented trial, zentarine 5 mg eased the tremor of a few adults.",
          ["full_text_audit", "forum_read"]), ...effectFields, research },
      });
      const forumOnly = await decide(9004, {
        ...atlasAccept({ wording: "People on invented forums report less tremor after a warm bath.", bases: ["forum_read"],
          sources: [] }),
        content: { ...atlasContent("People on invented forums report less tremor after a warm bath.", ["forum_read"]),
          research: { forum_signal: research.forum_signal } },
      });
      const [researchedContent] = await contentOf(researched);
      const [forumContent] = await contentOf(forumOnly);
      assert(
        isDeepStrictEqual(researchedContent?.research, research) &&
          isDeepStrictEqual(researchedContent?.verifiedBases, ["full_text_audit", "forum_read"]) &&
          isDeepStrictEqual(forumContent?.research, { forum_signal: research.forum_signal }),
        `ATLAS_RESEARCH_READ_BACK_MISMATCH ${JSON.stringify({ researchedContent, forumContent })}`,
      );
      const recordFor = async (publicNumber: string, kind: "withdraw" | "erase", payload: unknown) => {
        const prepared = prepareAtlasFindingIntent(payload);
        await review.recordIntent({
          intentId: deterministicUuid(`research-behind-${kind}:${schema}:${publicNumber}`), intentKind: kind, publicNumber,
          payload: prepared.payload, payloadSha256: prepared.payloadSha256, ownerReason: null, createdAt: tick(),
          retryOfIntentId: null,
        });
        const promoted = await runner.promoteAccepted();
        assert(promoted.failed.length === 0 && promoted.result.status === "promoted",
          `ATLAS_RESEARCH_${kind}_NOT_PROMOTED ${JSON.stringify(promoted.failed)}`);
      };
      await recordFor(researched, "withdraw", {
        schema: "askrigor.atlas-finding-intent.v1", kind: "withdraw", publicNumber: researched, version: 1,
        note: "Withdrawn: its wording named a person.", decidedWith: ATLAS_DECIDED_WITH,
      });
      await recordFor(researched, "erase", {
        schema: "askrigor.atlas-finding-intent.v1", kind: "erase", publicNumber: researched, version: 2,
        scope: "all_versions", reasonCode: "could_identify_a_person", decidedWith: ATLAS_DECIDED_WITH,
      });
      const afterErasure = await admin.query<{ research: unknown; rows: string }>(
        `SELECT version.research,
                concat_ws(' ', row_to_json(version)::text, (SELECT json_agg(intent.payload_json)::text
                  FROM ${schema}.atlas_finding_intents intent WHERE intent.public_number = $1)) AS rows
           FROM ${schema}.atlas_finding_versions version
           JOIN ${schema}.atlas_findings finding ON finding.finding_id = version.finding_id
          WHERE finding.public_number = $1`,
        [researched],
      );
      assert(
        afterErasure.rows.length > 0 && afterErasure.rows.every((row) => row.research === null &&
          !row.rows.includes("Tremor fell in 20 of 100") && !row.rows.includes("calm the invented pathway")),
        `ATLAS_RESEARCH_LEFT_AFTER_ERASURE ${JSON.stringify(afterErasure.rows.map(({ research: left }) => left))}`,
      );
      checks.push("atlas_versions_keep_the_research_behind_them_and_forum_read_and_erasure_removes_the_research_whole");

      // The runbook's read-only rollback check (the review of #417, finding 2, and its recheck): what an earlier image
      // can't parse. Here the two accept intents (one with the research behind it, one resting on forum_read), then a
      // re-check intent resting on forum_read, whose bases sit at its payload's top level, and the versions on forum_read.
      // verifyAtlasPublications counts the version 3 publications.
      const rollbackCounts = async () => (await admin.query<{ intents: string; versions: string }>(
        `SELECT (SELECT count(*) FROM ${schema}.atlas_finding_intents
                  WHERE payload_json -> 'content' ? 'research'
                     OR payload_json -> 'content' -> 'verifiedBases' ? 'forum_read'
                     OR payload_json -> 'verifiedBases' ? 'forum_read') AS intents,
                (SELECT count(*) FROM ${schema}.atlas_finding_versions WHERE verified_bases ? 'forum_read') AS versions`,
      )).rows[0]!;
      const accepts = await rollbackCounts();
      const forumWording = "People on invented forums report less tremor after a warm bath.";
      const recheck = prepareAtlasFindingIntent({
        schema: "askrigor.atlas-finding-intent.v1", kind: "recheck", publicNumber: forumOnly,
        cardWordingKey: atlasWordingKey(ATLAS_QUESTION, forumWording), verifiedBases: ["forum_read"], sources: [],
        researchCheckedOn: "2026-11-05", madeWith: ATLAS_MADE_WITH,
      });
      await review.decide({
        reviewerRole: "primary",
        cardNumber: 9005, itemKind: "finding", itemNumber: 1, decision: "rechecked", cardSha256: atlasCardSha256(9005),
        ownerReason: null, decidedAt: tick(),
        intent: { intentId: deterministicUuid(`card-fields-intent:${schema}:9005`), ...recheck },
        recheckedPublicNumber: forumOnly,
      });
      const rechecked = await runner.promoteAccepted();
      assert(rechecked.failed.length === 0 && rechecked.result.status === "promoted",
        `ATLAS_FORUM_RECHECK_NOT_PROMOTED ${JSON.stringify(rechecked.failed)}`);
      const counted = await rollbackCounts();
      assert(Number(accepts.intents) >= 2 && Number(counted.intents) === Number(accepts.intents) + 1 &&
        Number(counted.versions) >= 2, `ATLAS_ROLLBACK_CHECK_MISMATCH ${JSON.stringify({ accepts, counted })}`);
      checks.push("the_runbooks_rollback_check_counts_the_accept_and_recheck_intents_and_versions_an_earlier_image_cannot_parse");

      // A found record alone is a basis in the PostgreSQL write, not only in the in-memory projection.
      const recordWording = "An invented reading room opened in the spring.";
      const citation = {
        kind: "archival_record", identifier: "Synthetic Juniper Room Register", edition_or_version: "First edition",
        locator: "Opening dates", passage: "The Juniper reading room opened on the first Monday of spring.",
        claim: recordWording, evidence: { passage: "found", edition_as_stated_on_page: true,
          locator_matches_section: false, receipt: { receipt_sha256: atlasHex("synthetic-record-receipt"),
            page_digest: atlasHex("synthetic-record-page").slice(0, 16),
            text_digest: atlasHex("synthetic-record-text").slice(0, 32) } },
      };
      const recordOnly = await decide(9006, {
        ...atlasAccept({ wording: recordWording, bases: [], sources: [] }),
        content: { ...atlasContent(recordWording, []), research: { record_citations: [citation] } },
      });
      assert(isDeepStrictEqual((await contentOf(recordOnly))[0]?.research?.record_citations, [citation]),
        "ATLAS_RECORD_CITATION_READ_BACK_MISMATCH");
      const followupCitation = { ...citation, identifier: "Synthetic Juniper Room Supplement",
        passage: "The Juniper reading room opened to visitors in the spring." };
      const recordRecheck = prepareAtlasFindingIntent({
        schema: "askrigor.atlas-finding-intent.v1", kind: "recheck", publicNumber: recordOnly,
        cardWordingKey: atlasWordingKey(ATLAS_QUESTION, recordWording), verifiedBases: [],
        sources: [], recordCitations: [followupCitation], researchCheckedOn: "2026-11-05", madeWith: ATLAS_MADE_WITH,
      });
      await review.decide({ reviewerRole: "primary", cardNumber: 9007, itemKind: "finding", itemNumber: 1,
        decision: "rechecked", cardSha256: atlasCardSha256(9007), ownerReason: null, decidedAt: tick(),
        intent: { intentId: deterministicUuid(`card-fields-intent:${schema}:9007`), ...recordRecheck },
        recheckedPublicNumber: recordOnly });
      const recordPromoted = await runner.promoteAccepted();
      assert(recordPromoted.failed.length === 0 && recordPromoted.result.status === "promoted",
        "ATLAS_RECORD_RECHECK_NOT_PROMOTED");
      const recordVersions = await contentOf(recordOnly);
      assert(recordVersions.length === 2 &&
        isDeepStrictEqual(recordVersions[1]?.research?.record_citations, [followupCitation, citation]),
        "ATLAS_RECORD_RECHECK_READ_BACK_MISMATCH");
      const recordCapabilities = await admin.query<{ capability_state: string }>(
        `SELECT claim.capability_state FROM ${schema}.claim_versions claim
           JOIN ${schema}.atlas_finding_versions version ON version.claim_version_id = claim.version_id
           JOIN ${schema}.atlas_findings finding ON finding.finding_id = version.finding_id
          WHERE finding.public_number = $1 ORDER BY version.version_number`, [recordOnly]);
      assert(recordCapabilities.rows.length === 2 &&
        recordCapabilities.rows.every(({ capability_state }) => capability_state === "can_support"),
        "ATLAS_RECORD_ONLY_CAPABILITY_NOT_CAN_SUPPORT");
      const recordIntentRows = async () => (await admin.query<{ payload_json: unknown }>(
        `SELECT payload_json FROM ${schema}.atlas_finding_intents WHERE public_number = $1`, [recordOnly])).rows;
      assert(JSON.stringify(await recordIntentRows()).includes(followupCitation.passage),
        "ATLAS_RECORD_RECHECK_INTENT_NOT_STORED");
      await recordFor(recordOnly, "withdraw", { schema: "askrigor.atlas-finding-intent.v1", kind: "withdraw",
        publicNumber: recordOnly, version: 2, note: "Synthetic erasure exercise.", decidedWith: ATLAS_DECIDED_WITH });
      await recordFor(recordOnly, "erase", { schema: "askrigor.atlas-finding-intent.v1", kind: "erase",
        publicNumber: recordOnly, version: 3, scope: "all_versions", reasonCode: "could_identify_a_person",
        decidedWith: ATLAS_DECIDED_WITH });
      const erasedRecords = await contentOf(recordOnly);
      const erasedIntents = JSON.stringify(await recordIntentRows());
      assert(erasedRecords.length >= 2 && erasedRecords.every(({ research }) => research === undefined) &&
        !erasedIntents.includes(citation.passage) && !erasedIntents.includes(followupCitation.passage) &&
        !erasedIntents.includes(citation.identifier) && !erasedIntents.includes(followupCitation.identifier),
        "ATLAS_RECORD_CITATIONS_LEFT_AFTER_ERASURE");
      checks.push("atlas_record_only_finding_can_support_read_back_and_recheck_erasure");

      // A second migrate on the populated database changes nothing.
      const before = await atlasMigrationSnapshot(admin, schema);
      const again = new PostgresEvidenceRepository({ connectionString: adminUrl, schema });
      try {
        await again.migrate();
      } finally {
        await again.close();
      }
      assert(await atlasMigrationSnapshot(admin, schema) === before, "ATLAS_CARD_FIELDS_SECOND_MIGRATE_CHANGED_SOMETHING");
      checks.push("migration_0018_on_a_populated_database_changes_nothing_when_run_again");
    } finally {
      await Promise.allSettled([reader.close(), review.close(), runner.close()]);
    }
  } finally {
    await admin.end();
  }
}

/**
 * Owner answer 173 (2026-10-25): migration 0019, the held YouTube findings, kept until deleted (the owner's rule, 25
 * Oct: "don't delete the summaries unless YT tells us to do that"). The table holds only AskRigor's texts and fixed
 * values, with no expiry, and nothing but the migrator reads or writes it directly: the research-access role executes
 * exactly hold, the review role hold, both reads, both deletions and the deletion of them all, and the reader none.
 * A finding is held with its save time, to the millisecond, and never refreshed, however old the save; every read
 * returns every row, whatever its age; no purge exists; the owner deletes a card's. A card whose findings all rest on
 * YouTube comments, not saved as a card, has its findings held with no card number, with its question and topic,
 * listed apart a page of saves at a time, and deleted by its checked card's SHA-256. Deleting them all takes every
 * row, of both. A second migrate changes neither the table, its grants nor the functions' grants.
 */
export async function verifyHeldYouTubeFindings(context: {
  adminUrl: string;
  accessUrl: string;
  reviewUrl: string;
  readerUrl: string;
  schema: string;
  checks: string[];
}): Promise<void> {
  const { adminUrl, accessUrl, reviewUrl, readerUrl, schema, checks } = context;
  const admin = new Pool({ connectionString: adminUrl, max: 2 });
  const accessPool = new Pool({ connectionString: accessUrl, max: 1 });
  const reviewPool = new Pool({ connectionString: reviewUrl, max: 1 });
  const readerPool = new Pool({ connectionString: readerUrl, max: 1 });
  const access = new PostgresHeldYouTubeFindingsStore({ connectionString: accessUrl, schema });
  const review = new PostgresHeldYouTubeFindingsStore({ connectionString: reviewUrl, schema });
  const DAY = 24 * 60 * 60 * 1_000;
  try {
    const applied = await admin.query(
      `SELECT migration_id FROM ${schema}.schema_migrations WHERE migration_id = '0019_held_youtube_findings'`,
    );
    assert(applied.rowCount === 1, "MIGRATION_0019_NOT_APPLIED");
    const columns = await admin.query<{ column_name: string }>(
      `SELECT column_name FROM information_schema.columns
        WHERE table_schema = $1 AND table_name = 'held_youtube_findings' ORDER BY ordinal_position`,
      [schema],
    );
    assert(columns.rows.map(({ column_name: name }) => name).join() === [
      "card_number", "card_sha256", "finding_number", "question", "topic_key", "topic_label", "claim", "certainty",
      "applies_to", "why_not_usual", "what_would_change_it", "kind", "subject", "direction", "tags", "verified_bases",
      "saved_at",
    ].join(), `HELD_YOUTUBE_FINDINGS_COLUMNS_MISMATCH ${columns.rows.map(({ column_name: name }) => name).join()}`);
    // No purge, and nothing else that deletes by age.
    const purges = await admin.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM pg_proc
        WHERE pronamespace = $1::regnamespace AND (proname LIKE '%purge%' OR proname LIKE '%expire%')
          AND proname LIKE '%youtube%'`,
      [schema],
    );
    assert(purges.rows[0]?.count === 0, "HELD_YOUTUBE_FINDINGS_PURGE_EXISTS");
    for (const role of ["askrigor_reader", "askrigor_research_access", "askrigor_research_review"]) {
      const open = await admin.query<{ open: boolean }>(
        `SELECT has_table_privilege($1, $2, 'SELECT') OR has_table_privilege($1, $2, 'INSERT')
             OR has_table_privilege($1, $2, 'UPDATE') OR has_table_privilege($1, $2, 'DELETE')
             OR has_table_privilege($1, $2, 'TRUNCATE') AS open`,
        [role, `${schema}.held_youtube_findings`],
      );
      assert(open.rows[0]?.open === false, `HELD_YOUTUBE_FINDINGS_TABLE_OPEN_TO ${role}`);
    }
    await expectPermissionDenied(() => readerPool.query(`SELECT count(*) FROM ${schema}.held_youtube_findings`));
    await expectPermissionDenied(() => accessPool.query(`SELECT count(*) FROM ${schema}.held_youtube_findings`));
    await expectPermissionDenied(() => reviewPool.query(`DELETE FROM ${schema}.held_youtube_findings`));
    await expectPermissionDenied(() => accessPool.query(`SELECT * FROM ${schema}.inspect_held_youtube_findings(ARRAY[1])`));
    await expectPermissionDenied(() => accessPool.query(`SELECT ${schema}.delete_held_youtube_findings(ARRAY[1])`));
    await expectPermissionDenied(() => accessPool.query(
      `SELECT * FROM ${schema}.inspect_cardless_held_youtube_findings(NULL, NULL, 1)`));
    await expectPermissionDenied(() => accessPool.query(
      `SELECT ${schema}.delete_cardless_held_youtube_findings(ARRAY['${"a".repeat(64)}'])`));
    await expectPermissionDenied(() => accessPool.query(`SELECT ${schema}.delete_all_held_youtube_findings()`));
    await expectPermissionDenied(() => readerPool.query(`SELECT ${schema}.delete_all_held_youtube_findings()`));
    const executable = async (role: string) => (await admin.query<{ proname: string }>(
      `SELECT DISTINCT proc.proname FROM pg_proc proc
         JOIN pg_namespace namespace ON namespace.oid = proc.pronamespace
        WHERE namespace.nspname = $1 AND proc.proname LIKE '%youtube%'
          AND has_function_privilege($2, proc.oid, 'EXECUTE')
        ORDER BY proc.proname`,
      [schema, role],
    )).rows.map(({ proname }) => proname).join();
    assert(await executable("askrigor_research_access") === [...HELD_ACCESS_FUNCTIONS].sort().join(),
      "HELD_YOUTUBE_FINDINGS_ACCESS_FUNCTIONS_MISMATCH");
    assert(await executable("askrigor_research_review") === [...HELD_REVIEW_FUNCTIONS].sort().join(),
      "HELD_YOUTUBE_FINDINGS_REVIEW_FUNCTIONS_MISMATCH");
    assert(await executable("askrigor_reader") === "", "HELD_YOUTUBE_FINDINGS_READER_EXECUTES_A_FUNCTION");
    checks.push("held_youtube_findings_reached_only_through_functions_each_role_executes_exactly_its_own");

    // At a save, through the research-access role: held with its save time, and never refreshed.
    const card = 9_301;
    const sha = createHash("sha256").update("synthetic-held-youtube-card").digest("hex");
    const content: HeldYouTubeFindingContent = {
      findingNumber: 1,
      claim: "Commenters reported less pain after months of home exercise.",
      certainty: "low",
      appliesTo: "Adults exercising at home",
      whyNotUsual: "Quick answers leave out what people who kept exercising report.",
      whatWouldChangeIt: "Commenters reporting no change.",
      kind: "effect",
      subject: "Home exercise",
      direction: "benefit",
      tags: ["community_checked"],
      verifiedBases: ["comment_audit"],
    };
    const savedAt = new Date(Date.now() - 60_000).toISOString();
    const first = await access.hold({ cardNumber: card, cardSha256: sha, savedAt, findings: [content] });
    assert(first.length === 1 && isDeepStrictEqual(first[0], {
      cardNumber: card, cardSha256: sha, findingNumber: 1, savedAt, heldNow: true,
    }), "HELD_YOUTUBE_FINDING_NOT_HELD");
    const again = await access.hold({ cardNumber: card, cardSha256: sha, savedAt: new Date().toISOString(), findings: [content] });
    assert(again.length === 1 && !again[0]!.heldNow && again[0]!.savedAt === savedAt, "HELD_YOUTUBE_FINDING_REFRESHED");
    // A save of any age is held, with its own time, through either role; one ahead of the database's clock counts from
    // now, kept to the millisecond.
    const oldSave = new Date(Date.now() - 400 * DAY).toISOString();
    const old = await review.hold({ cardNumber: card + 1, cardSha256: sha, savedAt: oldSave, findings: [content] });
    assert(old.length === 1 && old[0]!.heldNow && old[0]!.savedAt === oldSave, "HELD_YOUTUBE_FINDING_OF_AN_OLD_SAVE_NOT_HELD");
    const ahead = await access.hold({
      cardNumber: card + 6, cardSha256: sha, savedAt: new Date(Date.now() + DAY).toISOString(), findings: [content],
    });
    assert(ahead.length === 1 && Date.parse(ahead[0]!.savedAt) <= Date.now() + 1_000, "HELD_YOUTUBE_FINDING_SAVED_AHEAD");
    const precision = await admin.query<{ whole: boolean }>(
      `SELECT bool_and(saved_at = date_trunc('milliseconds', saved_at)) AS whole FROM ${schema}.held_youtube_findings`,
    );
    assert(precision.rows[0]?.whole === true, "HELD_YOUTUBE_FINDING_SAVE_TIME_FINER_THAN_A_MILLISECOND");
    // Nothing but AskRigor's fields: a source, or a value no column takes, is refused by the function itself.
    const direct = (finding: Record<string, unknown>) => accessPool.query(
      `SELECT * FROM ${schema}.hold_youtube_findings($1::integer, $2::text, now(), $3::jsonb, NULL, NULL, NULL)`,
      [card + 2, sha, JSON.stringify([{
        finding_number: 1, claim: "A summary.", certainty: "low", applies_to: "Adults", why_not_usual: "Missed.",
        what_would_change_it: "More reports.", tags: [], verified_bases: [], ...finding,
      }])],
    );
    await expectMessage(() => direct({ sources: ["aaaaaaaaaaa"] }), "HELD_YOUTUBE_FINDINGS_INPUT_INVALID");
    await expectMessage(() => direct({ answer_quote: "A quoted sentence." }), "HELD_YOUTUBE_FINDINGS_INPUT_INVALID");
    await expectMessage(() => direct({ certainty: "certain" }), "HELD_YOUTUBE_FINDINGS_INPUT_INVALID");
    await expectMessage(() => direct({ tags: ["a_tag_no_card_has"] }), "HELD_YOUTUBE_FINDINGS_INPUT_INVALID");
    await expectMessage(() => direct({ claim: "x".repeat(501) }), "HELD_YOUTUBE_FINDINGS_INPUT_INVALID");
    // The review role reads back AskRigor's texts and fixed values, exactly.
    const read = await review.inspect([card]);
    assert(read.length === 1 && isDeepStrictEqual(read[0], {
      ...content, cardNumber: card, cardSha256: sha, savedAt,
    }), "HELD_YOUTUBE_FINDING_READ_MISMATCH");

    // A row saved years ago (written as the migrator; no role can choose its time beyond a save's): every read returns
    // it, oldest save first, and nothing deletes it but a deletion.
    const yearsAgo = new Date(Date.now() - 3 * 365 * DAY).toISOString();
    await admin.query(
      `INSERT INTO ${schema}.held_youtube_findings
         (card_number, card_sha256, finding_number, claim, certainty, applies_to, why_not_usual, what_would_change_it,
          kind, subject, direction, tags, verified_bases, saved_at)
       VALUES ($1, $2, 1, 'An old summary.', 'low', 'Adults', 'Missed.', 'More reports.', NULL, NULL, NULL,
               '[]'::jsonb, '[]'::jsonb, $3::timestamptz)`,
      [card, "e".repeat(64), yearsAgo],
    );
    assert((await review.inspect([card])).map(({ cardSha256 }) => cardSha256).join() === ["e".repeat(64), sha].join(),
      "HELD_YOUTUBE_FINDING_OLD_ROW_NOT_RETURNED");
    // The owner deletes a card's held findings, through the review role, of every age.
    assert(await review.deleteForCards([card]) === 2, "HELD_YOUTUBE_FINDINGS_DELETE_MISMATCH");
    assert((await review.inspect([card])).length === 0, "HELD_YOUTUBE_FINDINGS_NOT_DELETED");
    assert((await review.inspect([card + 1, card + 6])).length === 2, "HELD_YOUTUBE_FINDINGS_DELETE_TOOK_ANOTHER_CARD");
    checks.push("held_youtube_findings_held_with_their_save_time_never_refreshed_kept_whatever_their_age_and_deleted");

    // A card whose findings all rest on YouTube comments, not saved as a card: held with no card number, with its
    // question and topic, through the access role; listed apart through the review role, never by a card's read, and
    // never deleted by a card's deletion; deleted by its checked card's SHA-256.
    const cardless = createHash("sha256").update("synthetic-held-youtube-cardless").digest("hex");
    const question = "Does home exercise ease hip osteoarthritis pain?";
    const topic = { key: "hip-osteoarthritis", label: "Hip osteoarthritis" };
    const heldCardless = await access.hold({
      cardSha256: cardless, savedAt: new Date(Date.now() - 60_000).toISOString(), question, topic, findings: [content],
    });
    assert(heldCardless.length === 1 && heldCardless[0]!.cardNumber === null && heldCardless[0]!.heldNow,
      "HELD_YOUTUBE_CARDLESS_FINDING_NOT_HELD");
    const againCardless = await access.hold({
      cardSha256: cardless, savedAt: new Date().toISOString(), question, topic, findings: [content],
    });
    assert(againCardless.length === 1 && !againCardless[0]!.heldNow &&
      againCardless[0]!.savedAt === heldCardless[0]!.savedAt, "HELD_YOUTUBE_CARDLESS_FINDING_REFRESHED");
    const listedCardless = await review.inspectWithoutCard({ saves: 100 });
    assert(listedCardless.length === 1 && isDeepStrictEqual(listedCardless[0], {
      ...content, cardNumber: null, cardSha256: cardless, question, topic, savedAt: heldCardless[0]!.savedAt,
    }), "HELD_YOUTUBE_CARDLESS_FINDING_READ_MISMATCH");
    const plainFinding = JSON.stringify([{
      finding_number: 1, claim: "A summary.", certainty: "low", applies_to: "Adults", why_not_usual: "Missed.",
      what_would_change_it: "More reports.", tags: [], verified_bases: [],
    }]);
    // A card-less save brings its question, and a whole topic; a saved card's carries neither.
    await expectMessage(() => accessPool.query(
      `SELECT * FROM ${schema}.hold_youtube_findings(NULL, $1::text, now(), $2::jsonb, NULL, NULL, NULL)`,
      [cardless, plainFinding]), "HELD_YOUTUBE_FINDINGS_INPUT_INVALID");
    await expectMessage(() => accessPool.query(
      `SELECT * FROM ${schema}.hold_youtube_findings(NULL, $1::text, now(), $2::jsonb, 'A question?', 'hip', NULL)`,
      [cardless, plainFinding]), "HELD_YOUTUBE_FINDINGS_INPUT_INVALID");
    await expectMessage(() => accessPool.query(
      `SELECT * FROM ${schema}.hold_youtube_findings($1::integer, $2::text, now(), $3::jsonb, 'A question?', NULL, NULL)`,
      [card + 4, sha, plainFinding]), "HELD_YOUTUBE_FINDINGS_INPUT_INVALID");
    await expectMessage(() => accessPool.query(
      `SELECT * FROM ${schema}.hold_youtube_findings(NULL, $1::text, now(), $2::jsonb, $3::text, NULL, NULL)`,
      [cardless, plainFinding, "x".repeat(301)]), "HELD_YOUTUBE_FINDINGS_INPUT_INVALID");
    await expectPgCode(() => admin.query(
      `UPDATE ${schema}.held_youtube_findings SET question = NULL WHERE card_number IS NULL`), "23514");
    // The same checked card saved as a card is another row; a card's read and deletion never touch the card-less.
    await access.hold({ cardNumber: card + 5, cardSha256: cardless, savedAt: new Date().toISOString(), findings: [content] });
    assert((await review.inspect([card + 5])).every(({ cardNumber, question: asked }) =>
      cardNumber === card + 5 && asked === undefined), "HELD_YOUTUBE_CARD_READ_RETURNED_A_CARDLESS_ROW");
    assert(await review.deleteForCards([card + 5]) === 1, "HELD_YOUTUBE_CARD_DELETE_MISMATCH");
    assert((await review.inspectWithoutCard({ saves: 100 })).length === 1, "HELD_YOUTUBE_CARD_DELETE_TOOK_A_CARDLESS_ROW");
    assert(await review.deleteWithoutCard([cardless]) === 1, "HELD_YOUTUBE_CARDLESS_DELETE_MISMATCH");
    assert((await review.inspectWithoutCard({ saves: 100 })).length === 0, "HELD_YOUTUBE_CARDLESS_NOT_DELETED");

    // The owner's list pages through the saves with no card, newest first (by save time, then the checked card's
    // SHA-256), never splitting a save, so paging on returns every one. Two saves share a millisecond; one is years old.
    const pageSaves = [
      ["1", new Date(Date.now() - 2 * 365 * DAY).toISOString(), 1],
      ["2", new Date(Date.now() - 5 * DAY).toISOString(), 3],
      ["3", new Date(Date.now() - 4 * DAY).toISOString(), 1],
      ["4", new Date(Date.now() - 3 * DAY).toISOString(), 2],
      ["5", new Date(Date.now() - 3 * DAY).toISOString(), 1],
    ] as const;
    const shared = pageSaves[3][1];
    for (const [digit, at, count] of pageSaves) {
      await access.hold({
        cardSha256: digit.repeat(64), savedAt: digit === "5" ? shared : at, question: `Question ${digit}?`,
        findings: Array.from({ length: count }, (_, index) => ({ ...content, findingNumber: index + 1 })),
      });
    }
    const pages: string[][] = [];
    let after: { savedAt: string; cardSha256: string } | undefined;
    for (let guard = 0; guard < 10; guard += 1) {
      const page = await review.inspectWithoutCard({ ...(after === undefined ? {} : { after }), saves: 2 });
      if (page.length === 0) break;
      pages.push(page.map(({ cardSha256, findingNumber }) => `${cardSha256.charAt(0)}${findingNumber}`));
      after = { savedAt: page.at(-1)!.savedAt, cardSha256: page.at(-1)!.cardSha256 };
    }
    assert(JSON.stringify(pages) === JSON.stringify([["41", "42", "51"], ["31", "21", "22", "23"], ["11"]]),
      `HELD_YOUTUBE_CARDLESS_PAGES_MISMATCH ${JSON.stringify(pages)}`);
    for (const [afterTime, afterDigest, limit] of [["NULL", "NULL", "0"], ["NULL", "NULL", "101"], ["NULL", "NULL", "NULL"],
      ["now()", "NULL", "1"], ["NULL", `'${"a".repeat(64)}'`, "1"], ["now()", "'not a digest'", "1"]]) {
      await expectMessage(() => reviewPool.query(
        `SELECT * FROM ${schema}.inspect_cardless_held_youtube_findings(${afterTime}, ${afterDigest}, ${limit})`),
      "HELD_YOUTUBE_FINDINGS_INPUT_INVALID");
    }
    checks.push("held_youtube_findings_of_a_card_not_saved_held_with_its_question_listed_apart_a_page_at_a_time_and_deleted");

    // Every held finding at once, of every card and every save with no card, only through the review role.
    const everyRow = async () => (await admin.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM ${schema}.held_youtube_findings`)).rows[0]!.count;
    const heldNow = await everyRow();
    assert(heldNow === 10, `HELD_YOUTUBE_FINDINGS_COUNT_BEFORE_DELETING_ALL ${heldNow}`);
    assert(await review.deleteAll() === heldNow, "HELD_YOUTUBE_FINDINGS_DELETE_ALL_MISMATCH");
    assert(await everyRow() === 0, "HELD_YOUTUBE_FINDINGS_DELETE_ALL_LEFT_ROWS");
    assert(await review.deleteAll() === 0, "HELD_YOUTUBE_FINDINGS_SECOND_DELETE_ALL_DELETED_SOMETHING");
    checks.push("held_youtube_findings_all_deleted_at_once_only_through_the_review_role");

    // Every migrate runs 0019 again: the table, its grants and the functions' grants stay as they are.
    await access.hold({ cardNumber: card + 3, cardSha256: sha, savedAt: new Date().toISOString(), findings: [content] });
    const snapshot = async () => JSON.stringify((await admin.query(
      `SELECT (SELECT coalesce(relacl::text, '') FROM pg_class WHERE oid = '${schema}.held_youtube_findings'::regclass) AS acl,
              (SELECT array_agg(pg_get_constraintdef(oid) ORDER BY conname) FROM pg_constraint
                WHERE conrelid = '${schema}.held_youtube_findings'::regclass) AS constraints,
              (SELECT array_agg(indexrelid::regclass::text ORDER BY indexrelid::regclass::text) FROM pg_index
                WHERE indrelid = '${schema}.held_youtube_findings'::regclass) AS indexes,
              (SELECT array_agg(proname || ':' || coalesce(proacl::text, '') ORDER BY proname) FROM pg_proc
                WHERE pronamespace = '${schema}'::regnamespace AND proname LIKE '%youtube%') AS functions,
              (SELECT count(*)::int FROM ${schema}.held_youtube_findings) AS held`,
    )).rows);
    const before = await snapshot();
    const repository = new PostgresEvidenceRepository({ connectionString: adminUrl, schema });
    try {
      await repository.migrate();
    } finally {
      await repository.close();
    }
    assert(await snapshot() === before, "HELD_YOUTUBE_FINDINGS_SECOND_MIGRATE_CHANGED_SOMETHING");
    assert((await executable("askrigor_research_access")) === [...HELD_ACCESS_FUNCTIONS].sort().join(),
      "HELD_YOUTUBE_FINDINGS_GRANTS_LOST_ON_MIGRATE");
    checks.push("migration_0019_run_again_changes_nothing_and_keeps_every_grant");
  } finally {
    await Promise.allSettled([access.close(), review.close(), accessPool.end(), reviewPool.end(), readerPool.end(),
      admin.end()]);
  }
}

/**
 * Decision 171, section 4B: migration 0021's publications, through the review role's six functions as the public
 * runtime calls them (the save path and the owner's actions): publishing is idempotent by card digest and finding,
 * decisions move a publication's state, set-aside, replacement and the owner's unpublishing withdraw it, the owner's
 * choice publishes a withdrawn one again, forgetting a card withdraws and erases what is not accepted and clears every
 * row's digest, and erasing an F number's wording erases its publications' fields. The table's checks refuse every
 * state no publication may hold; the review role reads and writes the table only through its functions, and the
 * reader reads it and calls none of them.
 */
export async function verifyAtlasPublications(context: {
  adminUrl: string;
  reviewUrl: string;
  readerUrl: string;
  schema: string;
  checks: string[];
}): Promise<void> {
  const { adminUrl, reviewUrl, readerUrl, schema, checks } = context;
  const admin = new Pool({ connectionString: adminUrl, max: 2 });
  const store = new PostgresAtlasPublicationStore({ connectionString: reviewUrl, schema });
  let instant = Date.parse("2026-11-04T09:00:00.000Z");
  const tick = () => new Date(instant += 1_000).toISOString();
  const asRole = async <T>(role: string, work: (client: import("pg").PoolClient) => Promise<T>): Promise<T> => {
    const client = await admin.connect();
    try {
      await client.query("BEGIN");
      await client.query(`SET LOCAL ROLE ${role}`);
      await client.query(`SET LOCAL search_path TO ${schema}, public`);
      return await work(client);
    } finally {
      await client.query("ROLLBACK").catch(() => undefined);
      client.release();
    }
  };
  const published = (claim: string): AtlasPublishedFinding => ({
    schema: ATLAS_PUBLICATION_SCHEMA,
    topic: { key: ATLAS_TOPIC.key, label: ATLAS_TOPIC.label },
    claim,
    certainty: "moderate",
    applies_to: "Adults with Velmor syndrome",
    kind: "effect",
    subject: "zentarine",
    subject_type: "supplement",
    direction: "benefit",
    numbers: [{
      outcome: "relapse", better: "fewer", option: "zentarine 20 mg", option_events: 18, option_total: 120,
      comparator: "placebo", comparator_events: 30, comparator_total: 120, follow_up: "52 weeks",
    }],
    searches: null,
    sources: ["10.0000/synthetic-velmor-publication"],
    why_not_usual: "Quick answers miss the dose the trials used.",
    what_would_change_it: "A larger trial at the lower dose.",
    verified_bases: ["full_text_audit"],
    saved_on: "2026-11-04",
    askrigor_version: "0.1.0",
  });
  const draft = (findingNumber: number, overrides: Partial<AtlasPublicationDraft> = {}): AtlasPublicationDraft => ({
    findingNumber,
    state: "unreviewed",
    atlasNumber: null,
    heldBecause: null,
    published: published(`Finding ${findingNumber}: zentarine 20 mg cut relapse in an invented trial.`),
    ...overrides,
  });
  const digestA = atlasHex("synthetic-publication-card-a");
  const digestB = atlasHex("synthetic-publication-card-b");
  try {
    const first = await store.publish({ cardNumber: 7001, cardSha256: digestA, findings: [draft(1), draft(2,
      { state: "held", heldBecause: ["phone_number"] }), draft(3)], publishedAt: tick(), revive: false });
    const replay = await store.publish({ cardNumber: 7001, cardSha256: digestA, findings: [draft(1), draft(2,
      { state: "held", heldBecause: ["phone_number"] }), draft(3)], publishedAt: tick(), revive: false });
    const numbers = first.map(({ publicationNumber }) => publicationNumber);
    assert(
      first.every(({ outcome }) => outcome === "published") && first[1]!.state === "held" &&
        numbers.every((number) => /^P-[1-9][0-9]{3,}$/u.test(number)) && new Set(numbers).size === 3 &&
        replay.every(({ outcome }, index) => outcome === "existing" && replay[index]!.publicationNumber === numbers[index]) &&
        isDeepStrictEqual(replay[0]!.published, draft(1).published),
      "ATLAS_PUBLICATIONS_NOT_IDEMPOTENT_BY_DIGEST_AND_FINDING",
    );
    checks.push("atlas_publications_are_numbered_from_their_own_sequence_and_idempotent_by_card_digest_and_finding");

    // Owner answer 252a: version 3, the research behind a finding and what people report, round trips as it was
    // published; one resting on its forum signal alone has no source. Withdrawn at once, so no later list counts them.
    const question = { question: "Does an invented option help?", usual_answer: "A quick answer says it helps." };
    const researched: AtlasPublishedFinding = {
      ...published("Version 3: zentarine 20 mg cut relapse in an invented trial."), ...question,
      schema: ATLAS_PUBLICATION_SCHEMA_V3,
      numbers: [{ ...published("x").numbers![0]!, source: "10.0000/synthetic-velmor-publication" }],
      source_details: [{ source: "10.0000/synthetic-velmor-publication", title: "An invented trial", year: 2024,
        retraction: "none_found" }],
      backing: [{ source: "10.0000/synthetic-velmor-publication",
        sentence: "Relapse fell from 30 of 120 to 18 of 120 with zentarine 20 mg over 52 weeks.", sentence_section: "Results",
        text: "full_text", against: "The invented trial was the only one at this dose." }],
      source_reading: [{ source: "10.0000/synthetic-velmor-publication", read: "full_text_audited", figures: "consistent" }],
    };
    const forumOnly: AtlasPublishedFinding = {
      ...published("Version 3: people on invented forums report fewer relapses."), ...question,
      schema: ATLAS_PUBLICATION_SCHEMA_V3, sources: [], numbers: [], verified_bases: [],
      forum_signal: { communities: ["r/inventedvelmor"], threads_read: 2, threads: [],
        people: { better: 5, no_change: 1, worse: 0, mixed: 1 }, report_quality: { detailed: 3, measured: 1, bare: 2 },
        mechanism: "It may calm the invented pathway.", studies: "support_not_located" },
    };
    // The runbook's read-only rollback check (the recheck of #417) counts the version 3 rows, withdrawn or not.
    const versionThree = async () => Number((await admin.query<{ count: string }>(
      `SELECT count(*) FROM ${schema}.atlas_publications WHERE published_json ->> 'schema' = 'askrigor.atlas-publication.v3'`,
    )).rows[0]!.count);
    const versionThreeBefore = await versionThree();
    const third = await store.publish({ cardNumber: 7006, cardSha256: atlasHex("synthetic-publication-card-v3"),
      findings: [draft(1, { published: researched }), draft(2, { published: forumOnly })], publishedAt: tick(),
      revive: false });
    const readBack = await store.inspect({ cardNumbers: [7006] });
    const thirdWithdrawn = await store.withdraw({ reason: "card_set_aside", cardNumbers: [7006], withdrawnAt: tick() });
    assert(
      third.every(({ outcome, state }) => outcome === "published" && state === "unreviewed") &&
        isDeepStrictEqual(readBack.map(({ published: row }) => row).sort((left, right) =>
          (left?.claim ?? "").localeCompare(right?.claim ?? "")), [forumOnly, researched]) &&
        thirdWithdrawn.length === 2,
      `ATLAS_PUBLICATION_VERSION_3_MISMATCH ${JSON.stringify(readBack.map(({ published: row }) => row))}`,
    );
    checks.push("atlas_publications_of_version_3_round_trip_with_the_research_behind_them_and_what_people_report");
    // Both version 3 rows count, withdrawn as they now are, since a withdrawn row keeps its published fields.
    const versionThreeAfter = await versionThree();
    assert(versionThreeAfter === versionThreeBefore + 2,
      `ATLAS_ROLLBACK_PUBLICATION_COUNT ${JSON.stringify({ versionThreeBefore, versionThreeAfter })}`);
    checks.push("the_runbooks_rollback_check_counts_the_version_3_publications_withdrawn_or_not");

    const [accepted] = await store.decide({ cardNumber: 7001, findingNumber: 1, state: "accepted", atlasNumber: "F-1001",
      decidedAt: tick() });
    const [edited] = await store.decide({ cardNumber: 7001, findingNumber: 2, state: "edited", atlasNumber: "F-1002",
      decidedAt: tick() });
    const [rejected] = await store.decide({ cardNumber: 7001, findingNumber: 3, state: "rejected", atlasNumber: null,
      decidedAt: tick() });
    const again = await store.decide({ cardNumber: 7001, findingNumber: 1, state: "accepted", atlasNumber: "F-1001",
      decidedAt: tick() });
    assert(accepted?.state === "accepted" && accepted.atlasNumber === "F-1001" && edited?.state === "edited" &&
      edited.heldBecause?.[0] === "phone_number" && rejected?.state === "rejected" && again.length === 0,
      "ATLAS_PUBLICATION_DECISIONS_DID_NOT_MOVE_THE_STATES");
    checks.push("atlas_publication_decisions_move_accepted_edited_and_rejected_and_change_nothing_twice");

    await store.publish({ cardNumber: 7002, cardSha256: digestB, findings: [draft(1), draft(2)], publishedAt: tick(),
      revive: false });
    const replaced = await store.withdraw({ reason: "card_replaced", cardNumbers: [7002], withdrawnAt: tick() });
    const revived = await store.publish({ cardNumber: 7002, cardSha256: digestB, findings: [draft(1), draft(2)],
      publishedAt: tick(), revive: true });
    const [unpublished] = await store.withdraw({ reason: "owner_unpublished",
      publicationNumbers: [revived[0]!.publicationNumber], ownerReason: "It overstates the trial.", withdrawnAt: tick() });
    const setAside = await store.withdraw({ reason: "card_set_aside", cardNumbers: [7001, 7002], withdrawnAt: tick() });
    assert(
      replaced.length === 2 && replaced.every(({ withdrawnBecause }) => withdrawnBecause === "card_replaced") &&
        revived.every(({ outcome, state, withdrawnBecause }) => outcome === "revived" && state === "unreviewed" &&
          withdrawnBecause === null) &&
        unpublished?.ownerReason === "It overstates the trial." && unpublished.withdrawnBecause === "owner_unpublished" &&
        // Set aside takes what shows or is held: the accepted, the edited and the other card's unreviewed one.
        setAside.map(({ publicationNumber }) => publicationNumber).join() ===
          [numbers[0], numbers[1], revived[1]!.publicationNumber].join(),
      "ATLAS_PUBLICATION_WITHDRAWALS_MISMATCH",
    );
    checks.push("atlas_publications_are_withdrawn_by_replacement_unpublishing_and_set_aside_and_revived_on_the_owners_choice");

    // Owner answers 229a and 231a (migration 0024): the unpublished card comes back kept for research only. The pages'
    // lists leave it out; its own read and the lookup's keep it. A set-aside one can't be kept, and showing it again
    // lists it.
    const pages = new PostgresAtlasPageSource({ connectionString: readerUrl, schema });
    try {
      const keptNumber = unpublished!.publicationNumber;
      const [kept] = await store.keep({ publicationNumbers: [keptNumber], atlasNumbers: [], keep: true,
        reason: "owner answer 229a", at: tick() });
      const listed = async (includeKept: boolean) => (await pages.read((reads) => reads.listPublications({ limit: 50,
        includeKept }))).map(({ publicationNumber, kept: isKept }) => `${publicationNumber}:${isKept}`);
      const [reasons, without, withKept] = [await store.inspectKept(), await listed(false), await listed(true)];
      let refused = false;
      try {
        await store.keep({ publicationNumbers: [setAside[0]!.publicationNumber], atlasNumbers: [], keep: true, reason: "x",
          at: tick() });
      } catch (error) {
        refused = error instanceof AtlasPublicationError && error.code === "NOT_KEEPABLE";
      }
      const [shownAgain] = await store.keep({ publicationNumbers: [keptNumber], atlasNumbers: [], keep: false, reason: null,
        at: tick() });
      assert(kept?.state === "unreviewed" && kept.kept && reasons.map(({ publicationNumber, reason }) =>
        `${publicationNumber}:${reason}`).join() === `${keptNumber}:owner answer 229a` &&
        !without.some((entry) => entry.startsWith(`${keptNumber}:`)) && withKept.includes(`${keptNumber}:true`) &&
        refused && shownAgain?.kept === false && (await listed(false)).includes(`${keptNumber}:false`),
      `ATLAS_KEPT_FOR_RESEARCH_MISMATCH ${JSON.stringify({ kept, without, withKept, refused })}`);

      // Reject the keep after the insert succeeds, using a constraint in this disposable acceptance database.
      const mixed = { cardNumber: 7007, cardSha256: atlasHex("synthetic-mixed-card-wait"),
        findings: [draft(1, { shownBy: "automatic_showing" }), draft(2)], publishedAt: tick(), revive: false,
        keepNewUnshownFor: "waiting for the quick-answer test (owner answer 240a)" };
      const before = await listed(false);
      const queueBefore = await store.inspectKept();
      await admin.query(`ALTER TABLE ${schema}.atlas_publications ADD CONSTRAINT reject_fixture_keep
        CHECK (card_number <> 7007 OR kept_for_research_at IS NULL)`);
      try {
        await expectCode(() => store.publish(mixed), "23514");
        assert(isDeepStrictEqual(await listed(false), before) && isDeepStrictEqual(await store.inspectKept(), queueBefore) &&
          (await store.inspect({ cardNumbers: [mixed.cardNumber] })).length === 0, "ATLAS_PARTIAL_PUBLICATION_AFTER_FAILURE");
      } finally {
        await admin.query(`ALTER TABLE ${schema}.atlas_publications DROP CONSTRAINT reject_fixture_keep`);
      }
      const [automatic, waiting] = await store.publish(mixed);
      const visible = await listed(false);
      assert(visible.includes(`${automatic!.publicationNumber}:false`) && !visible.includes(`${waiting!.publicationNumber}:false`) &&
        (await store.inspectKept()).some((entry) => entry.publicationNumber === waiting!.publicationNumber &&
          entry.reason === mixed.keepNewUnshownFor), "ATLAS_RETRY_LOST_INITIAL_WAIT");
      await store.keep({ publicationNumbers: [waiting!.publicationNumber], atlasNumbers: [], keep: false, reason: null,
        at: tick(), route: { by: "owner_action" } });
      await store.publish(mixed);
      assert((await listed(false)).includes(`${waiting!.publicationNumber}:false`), "ATLAS_RETRY_REVERSED_SHOWING");
      await store.withdraw({ reason: "card_set_aside", cardNumbers: [mixed.cardNumber], withdrawnAt: tick() });
      checks.push("atlas_mixed_card_publication_and_initial_keep_roll_back_and_retry_together");
    } finally {
      await pages.close();
    }
    checks.push("atlas_publications_kept_for_research_stay_off_the_lists_and_in_the_lookup");

    // The owner, 6 Nov 2026 (migration 0030): a challenge mark on a shown publication, read by the pages with its usual
    // view, source and verdict but never who marked it; one that isn't shown can't be marked; a fail's mark stays while
    // it shows, and a pass's is cleared whole; the table's check and the function refuse a mark that isn't one, written
    // past the store's checks.
    // The unpublished card's finding, kept and then shown again above, is the one shown publication here.
    const challengePages = new PostgresAtlasPageSource({ connectionString: readerUrl, schema });
    try {
      const target = unpublished!.publicationNumber;
      const mark = { usualView: "Most invented guidelines advise zentarine at 40 mg a day for everyone.",
        sourceUrl: "https://guidelines.example.org/velmor-syndrome/2025", sourceLabel: "Invented Velmor guideline (2025)",
        verdict: "fail" as const };
      const marker = `reviewer:${atlasHex("synthetic-reviewer").slice(0, 16)}`;
      const [view] = await store.markChallenges({ publicationNumbers: [target], mark, markedBy: marker, at: tick() });
      const listedMarks = await store.inspectChallenges();
      const read = await challengePages.read((reads) => reads.listPublications({ limit: 50, challengedOnly: true }));
      let notMarkable = false;
      try {
        await store.markChallenges({ publicationNumbers: [setAside[0]!.publicationNumber], mark, markedBy: marker,
          at: tick() });
      } catch (error) {
        notMarkable = error instanceof AtlasPublicationError && error.code === "NOT_MARKABLE";
      }
      const refusedBy = async (statement: () => Promise<unknown>, message: string) => {
        try {
          await statement();
          return false;
        } catch (error) {
          return error instanceof Error && error.message.includes(message);
        }
      };
      // Past the store's own checks, the table's check refuses a link that isn't https and a text-direction control or a
      // zero-width character (the review of #422), and the review role's function refuses the same.
      const update = (usualView: string, url: string, label: string) => () => admin.query(
        `UPDATE ${schema}.atlas_publications SET challenge_usual_view = $3, challenge_source_url = $4, ` +
        "challenge_source_label = $5, challenge_verdict = 'fail', challenge_marked_by = $1, challenge_marked_at = now() " +
        "WHERE publication_number = $2", [marker, target, usualView, url, label]);
      const constrained = await refusedBy(update("x", "http://example.org", "x"), "atlas_publications_v1_challenge_check") &&
        await refusedBy(update("Guidelines \u202Egro.elpmaxe@namrevo\u202C", mark.sourceUrl, "x"),
          "atlas_publications_v1_challenge_check") &&
        await refusedBy(update("x", mark.sourceUrl, "Invented\u200Bguideline"), "atlas_publications_v1_challenge_check");
      const functionRefuses = await asRole("askrigor_research_review", async (client) => refusedBy(() => client.query(
        "SELECT * FROM mark_atlas_challenges(ARRAY[$1], $2, $3, $4, 'fail', $5, now())",
        [target, "Guidelines \u2066moc.ebutuoy\u2069 advise it.", mark.sourceUrl, mark.sourceLabel, marker]),
      "ATLAS_PUBLICATION_INPUT_INVALID"));
      // The zero-width non-joiner and joiner that Persian, the Indian scripts and emoji sequences need are taken in the
      // usual view and its label, by the store, the table's check and the function, and read back as written; a link
      // still holds neither (the review of #422, third round).
      const joined = { ...mark, usualView: "بیشتر راهنماها می\u200Cگویند زنتارین ۴۰ میلی\u200Cگرم در روز.",
        sourceLabel: "भारतीय दिशानिर्देश क्\u200Dष (2025) \u{1F469}\u200D\u2695\uFE0F" };
      const [joinedView] = await store.markChallenges({ publicationNumbers: [target], mark: joined, markedBy: marker,
        at: tick() });
      const joinedRead = await challengePages.read((reads) => reads.listPublications({ limit: 50, challengedOnly: true }));
      const joinedByFunction = await asRole("askrigor_research_review", async (client) => (await client.query(
        "SELECT * FROM mark_atlas_challenges(ARRAY[$1], $2, $3, $4, 'fail', $5, now())",
        [target, joined.usualView, mark.sourceUrl, joined.sourceLabel, marker])).rows.length === 1);
      const joinersTaken = joinedView?.mark?.usualView === joined.usualView &&
        joinedView.mark.sourceLabel === joined.sourceLabel && isDeepStrictEqual(joinedRead[0]?.challenge, joined) &&
        joinedByFunction &&
        await refusedBy(update("x", "https://guidelines.example.org/a\u200Db", "x"), "atlas_publications_v1_challenge_check");
      // Shown only for its challenge (a fail), its mark stays while it shows; a pass's clears.
      let notClearable = false;
      try {
        await store.markChallenges({ publicationNumbers: [target], mark: null, markedBy: null, at: tick() });
      } catch (error) {
        notClearable = error instanceof AtlasPublicationError && error.code === "NOT_CLEARABLE";
      }
      await store.markChallenges({ publicationNumbers: [target], mark: { ...mark, verdict: "pass" }, markedBy: marker,
        at: tick() });
      const [cleared] = await store.markChallenges({ publicationNumbers: [target], mark: null, markedBy: null, at: tick() });
      const afterClear = await challengePages.read((reads) => reads.listPublications({ limit: 50, challengedOnly: true }));
      assert(view?.mark?.verdict === "fail" && view.mark.markedBy === marker &&
        listedMarks.map(({ publicationNumber }) => publicationNumber).join() === target &&
        read.length === 1 && read[0]!.publicationNumber === target && isDeepStrictEqual(read[0]!.challenge, mark) &&
        !JSON.stringify(read).includes(marker) && notMarkable && constrained && functionRefuses && joinersTaken &&
        notClearable &&
        cleared?.mark === null && afterClear.length === 0 && (await store.inspectChallenges()).length === 0,
      `ATLAS_CHALLENGE_MARK_MISMATCH ${JSON.stringify({ view, read, notMarkable, constrained, functionRefuses,
        joinersTaken, notClearable, cleared })}`);
    } finally {
      await challengePages.close();
    }
    checks.push("atlas_challenge_marks_are_kept_read_by_the_pages_without_who_marked_them_and_cleared_whole");
    checks.push("atlas_challenge_marks_take_the_joiners_scripts_need_and_refuse_other_format_characters");

    // Seed a copy from before zero-record receipts. Today's admission check would refuse a new copy like it.
    const earlier: AtlasPublishedFinding = { ...published("No matching trial was found."), kind: "nothing_found",
      direction: "descriptive", numbers: [], searches: [{ database: "pubmed", query: "synthetic model" }],
      sources: [], verified_bases: ["bounded_absence"] };
    await admin.query(`SELECT publication_number FROM ${schema}.publish_atlas_findings(7003, $1, $2::jsonb, $3, false)`,
      [atlasHex("synthetic-publication-card-c"), JSON.stringify([draft(1, { published: earlier }), draft(2)]), tick()]);
    await store.decide({ cardNumber: 7003, findingNumber: 1, state: "accepted", atlasNumber: "F-1003", decidedAt: tick() });
    const copies = await store.inspect({ cardNumbers: [7003], limit: 5 });
    assert(copies.length === 2 && copies.some(row => row.state === "accepted" &&
      isDeepStrictEqual(row.published, earlier)), "ATLAS_EARLIER_SEARCH_RECORD_CHANGED");
    const forgotten = await store.withdraw({ reason: "card_forgotten", cardNumbers: [7003], withdrawnAt: tick() });
    const forgottenAgain = await store.withdraw({ reason: "card_forgotten", cardNumbers: [7003], withdrawnAt: tick() });
    const rows = await admin.query<{ state: string; card_sha256: string | null; published_json: unknown;
      card_forgotten_at: Date | null }>(
      `SELECT state, card_sha256, published_json, card_forgotten_at FROM ${schema}.atlas_publications
        WHERE card_number = 7003 ORDER BY finding_number`,
    );
    assert(
      forgotten.length === 2 && forgottenAgain.length === 0 && rows.rows.length === 2 &&
        rows.rows[0]!.state === "accepted" && isDeepStrictEqual(rows.rows[0]!.published_json, earlier) &&
        rows.rows[1]!.state === "withdrawn" && rows.rows[1]!.published_json === null &&
        rows.rows.every((row) => row.card_sha256 === null && row.card_forgotten_at !== null),
      "ATLAS_PUBLICATION_FORGET_MISMATCH",
    );
    const erased = await store.eraseTexts("F-1003", tick());
    const editedAfterForget = await store.markEdited("F-1003", tick());
    assert(erased.length === 1 && erased[0]!.published === null && editedAfterForget.length === 1 &&
      editedAfterForget[0]!.state === "withdrawn" && editedAfterForget[0]!.withdrawnBecause === "card_forgotten",
      "ATLAS_PUBLICATION_ERASE_OR_EDIT_AFTER_FORGET_MISMATCH");
    checks.push("atlas_publications_of_a_forgotten_card_lose_their_digest_and_all_but_the_accepted_are_withdrawn_and_erased");

    // Owner answer 191b: the existing withdrawal/revival path replaces the projection without renumbering it.
    const topicless = [1, 2].map((number) => draft(number, { published: { ...published(`Older finding ${number}.`), topic: null } }));
    const fileInput = { cardNumber: 7005, cardSha256: atlasHex("synthetic-topicless-card"), findings: topicless };
    const beforeFiling = await store.publish({ ...fileInput, publishedAt: tick(), revive: false });
    const topic = { key: "medicinal-plants.overlooked-clinical-leads",
      label: "Overlooked medicinal plants with human clinical evidence" };
    const filedDrafts = topicless.map((entry) => ({ ...entry, published: { ...entry.published, topic } }));
    const stillLive = await store.publish({ ...fileInput, findings: filedDrafts, publishedAt: tick(), revive: true });
    assert(stillLive.every(({ outcome, published }) => outcome === "existing" && published?.topic === null),
      "ATLAS_LIVE_PUBLICATION_UNEXPECTEDLY_REPLACED");
    const withdrawnForFiling = await store.withdraw({ reason: "owner_unpublished",
      publicationNumbers: beforeFiling.map(({ publicationNumber }) => publicationNumber),
      ownerReason: `filed under ${topic.key} (owner answer 191b)`, withdrawnAt: tick() });
    const filed = await store.publish({ ...fileInput, findings: filedDrafts, publishedAt: tick(), revive: true });
    assert(withdrawnForFiling.length === 2 && filed.every((row, index) => row.outcome === "revived" &&
      row.publicationNumber === beforeFiling[index]!.publicationNumber &&
      row.publishedAt === beforeFiling[index]!.publishedAt && isDeepStrictEqual(row.published?.topic, topic)),
      "ATLAS_TOPIC_FILING_CHANGED_NUMBERS_OR_LOST_TOPIC");
    checks.push("atlas_topicless_publications_are_filed_by_withdrawing_then_reviving_with_the_same_numbers");

    // The table's checks refuse what no publication may hold, whoever writes.
    const insert = (columns: Record<string, unknown>) => {
      const row = {
        publication_number: "P-9999", card_number: 7999, card_sha256: atlasHex("synthetic-publication-card-z"),
        finding_number: 1, published_json: JSON.stringify(draft(1).published), state: "unreviewed", atlas_number: null,
        held_because: null, withdrawn_because: null, owner_reason: null, published_at: "2026-11-04T09:00:00.000Z",
        state_changed_at: "2026-11-04T09:00:00.000Z", card_forgotten_at: null, texts_erased_at: null, ...columns,
      };
      const names = Object.keys(row);
      return admin.query(
        `INSERT INTO ${schema}.atlas_publications (${names.join(", ")}) VALUES (${names.map((_, index) => `$${index + 1}`).join(", ")})`,
        Object.values(row),
      );
    };
    for (const columns of [
      { state: "accepted" },
      { atlas_number: "F-1001" },
      { state: "held" },
      { state: "held", held_because: JSON.stringify(["street_address"]) },
      { state: "withdrawn" },
      { withdrawn_because: "card_set_aside" },
      { state: "withdrawn", withdrawn_because: "card_set_aside", owner_reason: "A reason." },
      { state: "withdrawn", withdrawn_because: "owner_unpublished" },
      { state: "withdrawn", withdrawn_because: "lost" },
      { published_json: null },
      { texts_erased_at: "2026-11-04T09:00:00.000Z" },
      { card_sha256: null },
      { card_sha256: null, card_forgotten_at: "2026-11-04T09:00:00.000Z" },
      { state_changed_at: "2026-11-03T09:00:00.000Z" },
      { publication_number: "ARF-0042" },
      { finding_number: 6 },
    ]) {
      await expectCode(() => insert(columns), "23514");
    }
    await insert({ publication_number: "P-9998", card_sha256: digestA, finding_number: 4 });
    await expectCode(() => insert({ publication_number: "P-9997", card_sha256: digestA, finding_number: 4 }), "23505");
    await admin.query(`DELETE FROM ${schema}.atlas_publications WHERE publication_number = 'P-9998'`);
    checks.push("atlas_publications_table_checks_refuse_every_state_no_publication_may_hold");

    // Keep the publication identity on erasure (unlike forgetting a card). A later save of the same card
    // must not recreate its erased declaration.
    const eraseDigest = atlasHex("synthetic-erased-declaration");
    const declarations = new PostgresAtlasClassificationStore({ connectionString: reviewUrl, schema });
    const erasedWrite = { cardNumber: 7999, cardSha256: eraseDigest, findingNumber: 1,
      places: { problem: { type: "place", key: "gut-health", reason: "Synthetic outcome" },
        kind: { type: "does_not_apply" } }, placeKeys: ["gut-health"], problems: [], declaredAt: tick() };
    const sidecarExists = async () => (await admin.query(
      `SELECT 1 FROM ${schema}.atlas_classifications WHERE card_sha256=$1 AND finding_number=1`, [eraseDigest])).rowCount === 1;
    try {
      await insert({ publication_number: "P-9996", card_sha256: eraseDigest, state: "accepted", atlas_number: "F-9998" });
      await declarations.save(erasedWrite);
      assert(await sidecarExists(), "ATLAS_DECLARATION_ERASURE_FIXTURE_MISSING");
      assert(await declarations.correctTags("F-9998",[{name:"Synthetic erase tag",other_names:[]}],tick()),
        "ATLAS_TAG_ERASURE_FIXTURE_MISSING");
      const laterDigest=atlasHex("synthetic-later-publication-same-reviewed-finding");
      await insert({publication_number:"P-9995",card_sha256:laterDigest,state:"accepted",atlas_number:"F-9998"});
      assert((await admin.query(`SELECT topic_tags FROM ${schema}.atlas_topic_tags_visible WHERE item_number='P-9995'`))
        .rows[0]?.topic_tags?.[0]?.name==="Synthetic erase tag","ATLAS_TAG_F_CHOICE_NOT_INHERITED_BY_LATER_P");
      await admin.query(`DELETE FROM ${schema}.atlas_publications WHERE publication_number='P-9995'`);
      const erased = await store.eraseTexts("F-9998", tick());
      assert(erased.length === 1 && erased[0]!.cardSha256 === eraseDigest && erased[0]!.textsErasedAt !== null &&
        !(await sidecarExists()), "ATLAS_DECLARATION_ERASURE_TRIGGER_MISMATCH");
      assert((await admin.query(`SELECT 1 FROM ${schema}.atlas_topic_tag_overrides WHERE item_number IN ('P-9996','F-9998')`)).rowCount===0,
        "ATLAS_TAG_OVERRIDE_SURVIVED_ERASURE");
      await declarations.save({ ...erasedWrite, declaredAt: tick() });
      assert(!(await sidecarExists()), "ATLAS_DECLARATION_RESURRECTED_AFTER_ERASURE");
      checks.push("atlas_declaration_cannot_be_saved_again_after_publication_text_erasure");
    } finally {
      await declarations.close();
      await admin.query(`DELETE FROM ${schema}.atlas_publications WHERE publication_number IN ('P-9995','P-9996')`);
      await admin.query(`DELETE FROM ${schema}.atlas_classifications WHERE card_sha256=$1`, [eraseDigest]);
    }

    // The functions refuse what the store refuses; the store maps it to its error.
    await expectMessage(() => admin.query(
      `SELECT * FROM ${schema}.publish_atlas_findings(7004, $1, '[{"findingNumber": 1, "state": "accepted"}]'::jsonb,
         $2::timestamptz, false)`,
      [digestA, tick()],
    ), "ATLAS_PUBLICATION_INPUT_INVALID");
    await expectMessage(() => admin.query(
      `SELECT * FROM ${schema}.withdraw_atlas_publications(ARRAY[7001], NULL, 'owner_unpublished', 'Wrong.',
         $1::timestamptz)`,
      [tick()],
    ), "ATLAS_PUBLICATION_INPUT_INVALID");
    await expectMessage(() => admin.query(
      `SELECT * FROM ${schema}.inspect_atlas_publications(NULL, NULL, NULL, NULL, NULL, 0)`,
    ), "ATLAS_PUBLICATION_INPUT_INVALID");
    try {
      await store.publish({ cardNumber: 7004, cardSha256: digestA, findings: [draft(1, { state: "accepted" })],
        publishedAt: tick(), revive: false });
      throw new Error("ATLAS_PUBLICATION_STORE_CHECK_MISSING");
    } catch (error) {
      assert(error instanceof AtlasPublicationError, "ATLAS_PUBLICATION_STORE_CHECK_MISSING");
    }
    checks.push("atlas_publication_functions_refuse_invalid_input_with_their_code");

    // The review role reaches the table only through its functions; the reader reads it and calls none of them.
    await asRole("askrigor_research_review", async (client) => {
      await client.query("SELECT * FROM inspect_atlas_publications(NULL, ARRAY[7001], NULL, NULL, NULL, 10)");
    });
    for (const statement of [
      "SELECT count(*) FROM atlas_publications",
      "SELECT nextval('atlas_publication_number_seq')",
      "UPDATE atlas_publications SET state = 'unreviewed'",
      "DELETE FROM atlas_publications",
    ]) {
      await expectPermissionDenied(() => asRole("askrigor_research_review", (client) => client.query(statement)));
    }
    const readable = await asRole("askrigor_reader", async (client) =>
      (await client.query<{ count: number }>("SELECT count(*)::int AS count FROM atlas_publications")).rows[0]!.count);
    assert(readable >= 7, "ATLAS_PUBLICATIONS_NOT_READABLE_BY_THE_READER");
    await expectPermissionDenied(() => asRole("askrigor_reader", (client) => client.query(
      "SELECT * FROM inspect_atlas_publications(NULL, NULL, NULL, NULL, NULL, 10)",
    )));
    await expectPermissionDenied(() => asRole("askrigor_reader", (client) => client.query(
      "UPDATE atlas_publications SET state = 'unreviewed'",
    )));
    checks.push("atlas_publications_reach_the_review_role_only_through_its_functions_and_the_reader_reads_them");

    const legacy = (await admin.query<{ public_number: string }>(
      `SELECT public_number FROM ${schema}.atlas_card_decisions
       WHERE card_number = 9006 AND item_kind = 'finding' AND item_number = 1
         AND decision = 'accepted' AND publication_sha256 IS NULL`,
    )).rows[0];
    assert(legacy !== undefined, "ATLAS_LEGACY_DECISION_MISSING");
    const legacyDigest = atlasHex("synthetic-publication-content:9006");
    const [prior] = await store.publish({ cardNumber: 79506, cardSha256: legacyDigest,
      findings: [draft(1)], publishedAt: tick(), revive: false });
    const legacyInput = { cardNumber: 9006, cardSha256: legacyDigest, revive: false, publishedAt: tick(),
      findings: [draft(1, { state: "accepted", atlasNumber: legacy.public_number,
        shownBy: "owner_action", reviewedDuplicate: true })] };
    const [stale] = await store.publish({ ...legacyInput, inspectedCardSha256: atlasHex("wrong inspection") });
    assert(stale?.outcome === "existing" && stale.state === "unreviewed", "ATLAS_LEGACY_STALE_ADOPTION");
    const [matched] = await store.publish({ ...legacyInput, inspectedCardSha256: atlasCardSha256(9006) });
    assert(matched?.outcome === "reviewed_duplicate" && matched.publicationNumber === prior?.publicationNumber &&
      matched.cardNumber === 9006, "ATLAS_LEGACY_ADOPTION_FAILED");

    // W121: an actual canonical publication, not a fabricated F-number.
    const traditionIdentity = (await admin.query<{ item: string; atlasNumber: string; version: number; changed: Date }>(
      'SELECT p.publication_number AS item,p.atlas_number AS "atlasNumber",f.latest_version_number AS version,' +
      'p.state_changed_at AS changed FROM ' + schema + '.atlas_publications p JOIN ' + schema +
      '.atlas_finding_current f ON f.public_number=p.atlas_number WHERE p.publication_number=$1',
      [matched!.publicationNumber])).rows[0];
    assert(traditionIdentity !== undefined, "ATLAS_TRADITION_FIXTURE_MISSING");
    const traditionChange = {item:traditionIdentity.item,atlasNumber:traditionIdentity.atlasNumber,
      version:traditionIdentity.version,publicationChangedAt:traditionIdentity.changed.toISOString(),
      binding:atlasHex("invented-tradition-binding"),
      labels:[{section:"tcm",tradition:"Invented paste for an invented use; a powder was tested.",group:"useful"}]};
    await asRole("askrigor_research_review", async client => {
      const read = await client.query<{ state: { revision: number } }>("SELECT inspect_atlas_traditions() AS state");
      const revision = read.rows[0]!.state.revision;
      const changed = await client.query<{ changed: boolean }>(
        "SELECT set_atlas_traditions($1,$2::jsonb,NULL) AS changed", [revision,JSON.stringify(traditionChange)]);
      assert(changed.rows[0]?.changed === true,"ATLAS_TRADITION_NOT_SET");
      const stale = await client.query<{ changed: boolean }>(
        "SELECT set_atlas_traditions($1,$2::jsonb,NULL) AS changed", [revision,JSON.stringify(traditionChange)]);
      assert(stale.rows[0]?.changed === false,"ATLAS_TRADITION_STALE_REVISION");
      await client.query("SET LOCAL ROLE askrigor_reader");
      const visible = await client.query<{label_set:unknown}>("SELECT label_set FROM atlas_tradition_sets WHERE atlas_number=$1",
        [traditionChange.atlasNumber]);
      assert(isDeepStrictEqual(visible.rows[0]?.label_set,traditionChange),"ATLAS_TRADITION_READER_ROW");
    });
    for (const change of [{...traditionChange,version:traditionChange.version+1},
      {...traditionChange,labels:[...traditionChange.labels,...traditionChange.labels]}]) {
      await expectMessage(() => asRole("askrigor_research_review", client=>client.query(
        "SELECT set_atlas_traditions((inspect_atlas_traditions()->>'revision')::int,$1::jsonb,NULL)",
        [JSON.stringify(change)])),"ATLAS_TRADITION_INPUT_INVALID");
    }
    await expectPermissionDenied(() => asRole("askrigor_reader", client=>client.query(
      "SELECT set_atlas_traditions(0,NULL,'[]'::jsonb)")));
    await expectPermissionDenied(() => asRole("askrigor_research_review", client=>client.query("SELECT * FROM atlas_tradition_sets")));
    checks.push("atlas_traditions_review_revision_publication_binding_and_reader_role");
    await admin.query(`DELETE FROM ${schema}.atlas_publications WHERE card_sha256 = $1`, [legacyDigest]);
    checks.push("atlas_legacy_decision_requires_matching_inspection_without_a_publication_digest");

    // Keep the ordinary insert invisible until the review connection waits on its unique key.
    const winner = await admin.connect();
    let committed = false;
    try {
      await winner.query("BEGIN");
      const inserted = await winner.query<{ publication_number: string }>(
        `SELECT publication_number FROM ${schema}.publish_atlas_findings(79506, $1, $2::jsonb, $3, false)`,
        [legacyDigest, JSON.stringify([draft(1)]), tick()]);
      const pending = store.publish({ ...legacyInput, inspectedCardSha256: atlasCardSha256(9006), publishedAt: tick() });
      // Attach the rejection handler before polling, including if the second connection fails early.
      const result = Promise.allSettled([pending]);
      let blocked = false;
      for (let attempt = 0; attempt < 200; attempt++) {
        const waiting = await winner.query(
          "SELECT 1 FROM pg_locks WHERE NOT granted AND pg_backend_pid() = ANY(pg_blocking_pids(pid))");
        if (waiting.rowCount) { blocked = true; break; }
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      await winner.query("COMMIT");
      committed = true;
      const [settled] = await result;
      if (settled.status === "rejected") throw settled.reason;
      const [raced] = settled.value;
      assert(blocked && raced?.outcome === "reviewed_duplicate" && raced.cardNumber === 9006 &&
        raced.publicationNumber === inserted.rows[0]?.publication_number, "ATLAS_CONCURRENT_ADOPTION_FAILED");
      checks.push("atlas_concurrent_insert_preserves_the_winning_number_and_applies_review");
    } finally {
      if (!committed) await winner.query("ROLLBACK").catch(() => undefined);
      winner.release();
    }
    await admin.query(`DELETE FROM ${schema}.atlas_publications WHERE card_sha256 = $1`, [legacyDigest]);

    // Use an actual accepted synthetic decision from verifyAtlasStorage, not a fabricated checked label.
    const reviewed = (await admin.query<{ card_number: number; item_number: number; public_number: string }>(
      `SELECT decision.card_number, decision.item_number, decision.public_number
       FROM ${schema}.atlas_card_decisions decision
       WHERE decision.item_kind = 'finding' AND decision.decision = 'accepted'
         AND decision.public_number IS NOT NULL AND decision.publication_sha256 IS NOT NULL
         AND NOT EXISTS (SELECT 1 FROM ${schema}.atlas_publications publication
           WHERE publication.card_number = decision.card_number AND publication.finding_number = decision.item_number)
       ORDER BY decision.card_number, decision.item_number LIMIT 1`,
    )).rows[0];
    assert(reviewed !== undefined, "ATLAS_DEVELOPER_REVIEW_FIXTURE_MISSING");
    const ordinaryCard = 79501;
    const duplicateDigest = atlasHex(`synthetic-publication-content:${reviewed.card_number}`);
    const position = reviewed.item_number;
    const [ordinary] = await store.publish({ cardNumber: ordinaryCard, cardSha256: duplicateDigest,
      findings: [draft(position, { shownBy: "automatic_showing" })], publishedAt: tick(), revive: false });
    const reviewedInput = {
      cardNumber: reviewed.card_number, cardSha256: duplicateDigest, revive: false,
      inspectedCardSha256: atlasCardSha256(reviewed.card_number),
      findings: [draft(position, { state: "accepted", atlasNumber: reviewed.public_number,
        shownBy: "owner_action", reviewedDuplicate: true })], publishedAt: tick(),
    };
    await expectMessage(() => asRole("askrigor_research_review", (client) => client.query(
      "SELECT * FROM publish_atlas_findings($1, $2, $3::jsonb, $4, true)",
      [reviewed.card_number, duplicateDigest, JSON.stringify(reviewedInput.findings), tick()],
    )), "ATLAS_PUBLICATION_INPUT_INVALID");
    await expectMessage(() => asRole("askrigor_research_review", (client) => client.query(
      "SELECT * FROM atlas_published_positions(array_fill($1::text, ARRAY[101]))", [duplicateDigest],
    )), "ATLAS_PUBLICATION_INPUT_INVALID");
    assert((await store.publishedPositions(Array(100).fill(duplicateDigest))).length === 1,
      "ATLAS_PUBLICATION_POSITIONS_LIMIT_REJECTED");
    checks.push("atlas_rejects_review_with_revival_and_more_than_100_digests");
    const [unrecorded] = await store.publish({ ...reviewedInput, cardNumber: 79502 });
    assert(unrecorded?.outcome === "existing" && unrecorded.state === "unreviewed" &&
      unrecorded.cardNumber === ordinaryCard, "ATLAS_UNRECORDED_REVIEW_CHANGED_DUPLICATE");
    const unrelatedDigest = atlasHex("content from another card");
    await store.publish({ cardNumber: 79503, cardSha256: unrelatedDigest, findings: [draft(position)],
      publishedAt: tick(), revive: false });
    const [otherContent] = await store.publish({ ...reviewedInput, cardSha256: unrelatedDigest });
    assert(otherContent?.outcome === "existing" && otherContent.cardNumber === 79503 &&
      otherContent.state === "unreviewed", "ATLAS_MISMATCHED_CONTENT_ADOPTED_DUPLICATE");
    checks.push("atlas_a_valid_inspection_cannot_adopt_different_content");
    const [adopted] = await store.publish({ ...reviewedInput, inspectedCardSha256: atlasHex("later occurrence") });
    checks.push("atlas_signed_digest_survives_a_changed_inspection");
    assert(adopted?.outcome === "reviewed_duplicate" && adopted.state === "accepted" &&
      adopted.publicationNumber === ordinary?.publicationNumber && adopted.cardNumber === reviewed.card_number &&
      adopted.atlasNumber === reviewed.public_number && adopted.publishedAt === ordinary.publishedAt,
    "ATLAS_REVIEWED_DUPLICATE_DID_NOT_PRESERVE_PUBLICATION");
    const positions = await store.publishedPositions([duplicateDigest, atlasHex("unpublished-duplicate")]);
    assert(positions.length === 1 && positions[0]?.cardSha256 === duplicateDigest &&
      positions[0].findingNumber === position, "ATLAS_ADOPTED_POSITION_MISSING");
    const [adoptedReplay] = await store.publish(reviewedInput);
    assert(adoptedReplay?.outcome === "existing" && adoptedReplay.cardNumber === reviewed.card_number,
      "ATLAS_REVIEWED_DUPLICATE_NOT_IDEMPOTENT");
    assert((await store.decide({ cardNumber: ordinaryCard, findingNumber: position, state: "rejected",
      atlasNumber: null, decidedAt: tick() })).length === 0, "ATLAS_ORDINARY_CARD_CHANGED_REVIEWED_DUPLICATE");
    // Remove only this isolated acceptance fixture before the existing page/participation checks.
    await admin.query(`DELETE FROM ${schema}.atlas_publications WHERE card_sha256 IN ($1, $2)`,
      [duplicateDigest, unrelatedDigest]);
    checks.push("atlas_identical_publication_is_adopted_only_by_a_recorded_supervisor_decision");
  } finally {
    await Promise.allSettled([store.close(), admin.end()]);
  }
}

/**
 * Decision 171, section 4C: the public pages read the publications and the accepted findings through the reader role,
 * in one read-only snapshot. A held or rejected publication is never read; an accepted one shows its F number's latest
 * version, not the card's wording; one whose F number was withdrawn shows nowhere; and a read selects no column that
 * names a card or holds the owner's reasons. The pages render from PostgreSQL as they do from memory.
 */
/**
 * The design of 19 Nov 2026, 3.1: the migrate of the image before this release, which is this one's without 0041
 * (and without 0040, the other migration this release adds), every earlier migration byte for byte as released. It runs each in order in one transaction, as migrate does, and
 * fails as that image's would if a recorded digest differed (MIGRATION_SHA256_MISMATCH).
 */
async function migrateAsTheImageBefore0041(adminUrl: string, schema: string): Promise<void> {
  const repository = await readFile(new URL("../packages/evidence-repository/src/postgres.ts", import.meta.url), "utf8");
  const listed = repository.slice(repository.indexOf("async migrate()"), repository.indexOf("].map(async (migrationId)"));
  const order = [...listed.matchAll(/"(\d{4}_[a-z0-9_]+)"/gu)].map(([, id]) => id!)
    // That image ends at Atlas news (0043) and predates the parallel 0040–0042 release migrations.
    .filter((id) => id < "0044_" && id !== "0040_research_dossier_publications" &&
      id !== "0041_atlas_show_saved_findings" && id !== "0042_atlas_person_readings");
  assert(order.length > 30 && order.at(-1) === "0043_atlas_news_items", "EARLIER_IMAGE_MIGRATION_LIST");
  const pool = new Pool({ connectionString: adminUrl, max: 1 });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (const id of order) {
      const sql = await readFile(new URL(`../packages/evidence-repository/migrations/${id}.sql`, import.meta.url), "utf8");
      await client.query(sql.replaceAll("__SCHEMA__", schema));
      const prior = await client.query<{ migration_sha256: string }>(
        "SELECT migration_sha256 FROM schema_migrations WHERE migration_id = $1", [id]);
      assert(prior.rows[0]?.migration_sha256 === createHash("sha256").update(sql).digest("hex"),
        `MIGRATION_SHA256_MISMATCH migration=${id}`);
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

export async function verifyAtlasPlacementOverrideOrder(context: {
  adminUrl: string; reviewUrl: string; readerUrl: string; schema: string; checks: string[];
}): Promise<void> {
  const { adminUrl, reviewUrl, readerUrl, schema, checks } = context;
  const publications = new PostgresAtlasPublicationStore({ connectionString: reviewUrl, schema });
  const placements = new PostgresAtlasPlacementStore({ connectionString: reviewUrl, schema });
  const classifications = new PostgresAtlasClassificationStore({ connectionString: reviewUrl, schema });
  const source = new PostgresAtlasPageSource({ connectionString: readerUrl, schema });
  const review = new PostgresAtlasReviewStore({ connectionString: reviewUrl, schema });
  const runner = new AtlasFindingPromotionRunner(new PostgresAtlasPromotionStore({ connectionString: adminUrl, schema }));
  let instant = Date.parse("2026-12-25T01:00:00Z");
  const tick = () => new Date(instant += 1_000).toISOString();
  const card = 7887, digest = atlasCardSha256(card);
  const placementReview = new AtlasPlacementReview({ placements, publications, classifications,
    readerPages: true, now: () => new Date(tick()) });
  try {
    const wording = "An invented placement-order finding about zentarine.";
    const [published] = await publications.publish({ cardNumber: card, cardSha256: digest,
      findings: [{ findingNumber: 1, state: "unreviewed", atlasNumber: null, heldBecause: null, published: {
        schema: ATLAS_PUBLICATION_SCHEMA, topic: ATLAS_TOPIC, claim: wording, certainty: "moderate",
        applies_to: "Adults with an invented condition", kind: null, subject: null, subject_type: null,
        direction: null, numbers: null, searches: null, sources: ["10.0000/synthetic-placement-order"],
        why_not_usual: "An invented result.", what_would_change_it: "An invented trial.",
        verified_bases: [], saved_on: "2026-12-25", askrigor_version: "0.1.0",
      } }], publishedAt: tick(), revive: false });
    assert(published !== undefined, "ATLAS_OVERRIDE_PUBLICATION_FIXTURE");
    const p = published.publicationNumber;
    await classifications.save({ cardNumber: card, cardSha256: digest, findingNumber: 1,
      places: { problem: { type: "place", key: "gut-health", reason: "Invented outcome" },
        kind: { type: "does_not_apply" } }, placeKeys: ["gut-health"], problems: [], declaredAt: tick() });
    const clearP = () => placements.setPlacements([{ itemNumber: p, categoryKey: null, subcategoryKey: null }], tick());
    await clearP();
    const prepared = prepareAtlasFindingIntent(atlasAccept({ wording, bases: ["full_text_audit"],
      sources: [atlasSource("10.0000/synthetic-placement-order", tick())] }));
    const accepted = await review.decide({ reviewerRole: "primary", cardNumber: card, itemKind: "finding",
      itemNumber: 1, decision: "accepted", cardSha256: digest,
      publicationSha256: atlasHex("synthetic-placement-order-publication"),
      ownerReason: null, decidedAt: tick(), intent: { intentId: deterministicUuid("synthetic-placement-order-intent"), ...prepared },
      recheckedPublicNumber: null });
    const f = accepted.publicNumber;
    assert(f !== null && f !== undefined, "ATLAS_OVERRIDE_ACCEPTED_NUMBER_MISSING");
    const promoted = await runner.promoteAccepted();
    assert(promoted.failed.length === 0 && promoted.result.status === "promoted", "ATLAS_OVERRIDE_PROMOTION_FAILED");
    await publications.decide({ cardNumber: card, findingNumber: 1, state: "accepted", atlasNumber: f, decidedAt: tick() });
    const home = "sleep";
    await placements.setPlacements([{ itemNumber: f, categoryKey: "health", subcategoryKey: home }], tick());
    const page = () => loadAtlasFinding(source, p, { includePlacement: true });
    const unplaced = async () => {
      let cursor: string | undefined;
      do {
        const result = await placementReview.run({ action: "list_unplaced", cursor });
        assert(result.ok && result.placements !== undefined, "ATLAS_OVERRIDE_UNPLACED_READ_FAILED");
        if (result.placements.unplaced.some(row => row.publication === p)) return true;
        cursor = result.placements.nextCursor ?? undefined;
      } while (cursor !== undefined);
      return false;
    };
    assert((await page())?.placement?.home.key === home && !(await unplaced()),
      "ATLAS_OVERRIDE_F_HOME_MUST_SUPERSEDE_EARLIER_P_CLEAR");
    await clearP();
    const cleared = await page();
    assert(cleared !== undefined && cleared.placement === undefined && await unplaced(),
      "ATLAS_OVERRIDE_LATER_P_CLEAR_MUST_SUPERSEDE_F_HOME");
    checks.push("atlas_placement_clear_then_accept_and_place_f_then_clear_p");
  } finally {
    await Promise.allSettled([publications.close(), placements.close(), classifications.close(), source.close(),
      review.close(), runner.close()]);
  }
}

export async function verifyAtlasForgottenUnpublishedClassification(context: {
  adminUrl: string; reviewUrl: string; schema: string; checks: string[];
}): Promise<void> {
  const { adminUrl, reviewUrl, schema, checks } = context;
  const admin = new Pool({ connectionString: adminUrl, max: 1 });
  const declarations = new PostgresAtlasClassificationStore({ connectionString: reviewUrl, schema });
  const review = new PostgresAtlasReviewStore({ connectionString: reviewUrl, schema });
  const card = 7888, digest = atlasCardSha256(card);
  const at = "2026-12-25T01:05:00Z";
  const sidecarExists = async () => (await admin.query(
    `SELECT 1 FROM ${schema}.atlas_classifications WHERE card_number=$1 AND card_sha256=$2`, [card, digest])).rowCount === 1;
  try {
    await declarations.save({ cardNumber: card, cardSha256: digest, findingNumber: 1,
      places: { problem: { type: "place", key: "gut-health", reason: "Invented outcome" },
        kind: { type: "does_not_apply" } }, placeKeys: ["gut-health"], problems: [], declaredAt: at });
    assert(await sidecarExists() && (await admin.query(
      `SELECT 1 FROM ${schema}.atlas_publications WHERE card_sha256=$1`, [digest])).rowCount === 0,
      "ATLAS_FORGET_UNPUBLISHED_DECLARATION_FIXTURE");
    await review.forgetCards([card], "2026-12-25T01:06:00Z");
    assert(!(await sidecarExists()), "ATLAS_FORGET_UNPUBLISHED_DECLARATION_REMAINS");
    checks.push("atlas_forget_card_without_publication_erases_classification");
  } finally {
    await Promise.allSettled([admin.end(), declarations.close(), review.close()]);
  }
}

/** A direct pending-page check must work with the already provisioned reader, and stop on a failed exact accept. */
export async function verifyAtlasPendingPage(context: {
  adminUrl: string; reviewUrl: string; readerUrl: string; schema: string; checks: string[];
}): Promise<void> {
  const { adminUrl, reviewUrl, readerUrl, schema, checks } = context;
  const admin = new Pool({ connectionString: adminUrl, max: 1 });
  const review = new PostgresAtlasReviewStore({ connectionString: reviewUrl, schema });
  const store = new PostgresAtlasPublicationStore({ connectionString: reviewUrl, schema });
  const source = new PostgresAtlasPageSource({ connectionString: readerUrl, schema });
  const cardNumber = 7299;
  const cardSha256 = atlasHex("synthetic-pending-page");
  const at = "2026-11-06T16:00:00.000Z";
  try {
    const [row] = await store.publish({ cardNumber, cardSha256, revive: false, publishedAt: at, findings: [{
      findingNumber: 1, state: "unreviewed", atlasNumber: null, heldBecause: null,
      published: {
        schema: ATLAS_PUBLICATION_SCHEMA, topic: { key: "pages-topic", label: "Invented topic" },
        claim: "Invented pending claim.", certainty: "low", applies_to: "Adults", kind: null, subject: null,
        subject_type: null, direction: null, numbers: null, searches: null,
        sources: ["10.0000/pending-page"], why_not_usual: "Unclear.", what_would_change_it: "A trial.",
        verified_bases: [], saved_on: "2026-11-06", askrigor_version: "0.1.0",
      },
    }] });
    const prepared = prepareAtlasFindingIntent(atlasAccept({
      wording: "Invented pending claim.", bases: ["full_text_audit"],
      sources: [atlasSource("10.0000/pending-page", at)],
    }));
    const decision = await review.decide({
      reviewerRole: "primary", cardNumber, itemKind: "finding", itemNumber: 1, decision: "accepted",
      cardSha256, ownerReason: null, decidedAt: at, recheckedPublicNumber: null,
      intent: { intentId: deterministicUuid("synthetic-pending-page"), ...prepared },
    });
    await store.decide({ cardNumber, findingNumber: 1, state: "accepted", atlasNumber: decision.publicNumber!,
      decidedAt: at });
    const waiting = () => source.read(async (reads) => await reads.awaitingFirstAcceptance?.(row!.publicationNumber));
    assert(await waiting() === true, "ATLAS_PENDING_PAGE_READER_DID_NOT_RECOGNIZE_LIVE_ACCEPT");
    await admin.query(
      `UPDATE ${schema}.atlas_finding_intents SET status = 'FAILED', failed_at = $2::timestamptz,
         failure_code = 'SOURCE_IDENTIFIER_CONFLICT' WHERE intent_id = $1::uuid`, [decision.intentId, at],
    );
    assert(await waiting() === false, "ATLAS_PENDING_PAGE_READER_EXPOSED_FAILED_ACCEPT");
    await store.withdraw({ reason: "owner_unpublished", publicationNumbers: [row!.publicationNumber],
      ownerReason: "Synthetic fixture cleanup.", withdrawnAt: at });
    assert(await waiting() === false, "ATLAS_PENDING_PAGE_READER_EXPOSED_UNPUBLISHED");
    checks.push("atlas_direct_pending_check_reads_only_boolean_with_existing_reader_and_excludes_failed_or_unpublished");
  } finally {
    await Promise.all([source.close(), store.close(), review.close(), admin.end()]);
  }
}

export async function verifyAtlasPages(context: {
  adminUrl: string;
  reviewUrl: string;
  readerUrl: string;
  schema: string;
  checks: string[];
}): Promise<void> {
  const { adminUrl, reviewUrl, readerUrl, schema, checks } = context;
  const admin = new Pool({ connectionString: adminUrl, max: 1 });
  const store = new PostgresAtlasPublicationStore({ connectionString: reviewUrl, schema });
  const source = new PostgresAtlasPageSource({ connectionString: readerUrl, schema });
  let instant = Date.parse("2026-11-06T09:00:00.000Z");
  const tick = () => new Date(instant += 1_000).toISOString();
  try {
    const current = (await admin.query<{ public_number: string; label: string; entry_kind: string; topic_key: string }>(
      `SELECT public_number, label, entry_kind, topic_key FROM ${schema}.atlas_finding_current ORDER BY public_number`,
    )).rows;
    const checked = current.find(({ label, entry_kind: kind }) => label === "checked" && kind === "finding");
    const withdrawn = current.find(({ label }) => label === "withdrawn");
    assert(checked !== undefined && withdrawn !== undefined, "ATLAS_PAGES_FIXTURE_MISSING");
    const published = (claim: string): AtlasPublishedFinding => ({
      schema: ATLAS_PUBLICATION_SCHEMA,
      topic: { key: "pages-topic", label: "A topic only the pages check uses" },
      claim,
      certainty: "low",
      applies_to: "Adults with an invented condition",
      kind: null,
      subject: null,
      subject_type: null,
      direction: null,
      numbers: null,
      searches: null,
      sources: ["10.0000/synthetic-pages"],
      why_not_usual: "Quick answers miss it.",
      what_would_change_it: "A trial.",
      verified_bases: [],
      saved_on: "2026-11-06",
      askrigor_version: "0.1.0",
    });
    const unreviewedDraft = (findingNumber: number, claim: string): AtlasPublicationDraft =>
      ({ findingNumber, state: "unreviewed", atlasNumber: null, heldBecause: null, published: published(claim) });
    const card = 7201;
    const digest = atlasHex("synthetic-pages-card");
    // The first with its card's context (version 2): the question, the usual answer and a source's title and year.
    const withContext: AtlasPublicationDraft = { ...unreviewedDraft(1, "PAGES-UNREVIEWED claim."), published: {
      ...published("PAGES-UNREVIEWED claim."), schema: ATLAS_PUBLICATION_SCHEMA_V2,
      question: "PAGES-QUESTION Does an invented option help?", usual_answer: "PAGES-USUAL A quick answer says it helps.",
      source_details: [{ source: "10.0000/synthetic-pages", title: "PAGES-TITLE A synthetic paper", year: 2023 }],
    } };
    let rows: Awaited<ReturnType<PostgresAtlasPublicationStore["publish"]>>;
    const declarationStore = new PostgresAtlasClassificationStore({connectionString:reviewUrl,schema});
    const manual = new PostgresAtlasPlacementStore({connectionString:reviewUrl,schema});
    try {
      const keys = ["gut-health","supplements"];
      const declared = {problem:{type:"place",key:"gut-health",reason:"x".repeat(150)},
        kind:{type:"place",key:"supplements",reason:"Synthetic kind"}};
      const write = {cardNumber:card,cardSha256:digest,findingNumber:1,places:declared,placeKeys:keys,
        topicTags:[{name:"Synthetic tag",other_names:[]}],problems:["places.problem.reason: cut to 150 characters"],declaredAt:tick()};
      await declarationStore.save(write);
      // The confirmed sidecar predates publication, regardless of the reader switch.
      rows = await store.publish({
      cardNumber: card,
      cardSha256: digest,
      findings: [
        withContext,
        unreviewedDraft(2, "PAGES-CARD-WORDING claim."),
        { findingNumber: 3, state: "held", atlasNumber: null, heldBecause: ["email_address"],
          published: published("PAGES-HELD claim.") },
        unreviewedDraft(4, "PAGES-REJECTED claim."),
        unreviewedDraft(5, "PAGES-WITHDRAWN claim."),
      ],
      publishedAt: tick(),
      revive: false,
    });

      // No switch is needed on the save. The legacy read uses the same strict stored projection and placement
      // query as the prior image; the reader-on read uses the sidecar without altering the publication.
      const p = rows[0]!.publicationNumber;
      const old = await source.read(async reads=>({publications:await reads.listPublications({publicationNumbers:[p],limit:10}),
        placements:await reads.listPlacements({items:[p]})}));
      // Literal old-main reader query, from atlas-pages.ts at 23795dae0, against the upgraded DB.
      const legacyPool = new Pool({ connectionString: readerUrl, max: 1 });
      try {
        const client = await legacyPool.connect();
        try {
          await client.query(`SET search_path TO ${schema}, public`);
          const legacy = (await client.query<{ item_number: string; category_key: string; subcategory_key: string }>(
            "SELECT item_number, category_key, subcategory_key FROM atlas_placements ORDER BY item_number")).rows
            .map((row) => ({ itemNumber: row.item_number, categoryKey: row.category_key, subcategoryKey: row.subcategory_key }));
          assert(!legacy.some(row => row.itemNumber === p), "ATLAS_DECLARATION_OLD_MAIN_READ");
        } finally { client.release(); }
      } finally { await legacyPool.end(); }
      const newer = await source.read(reads=>reads.listPlacements({alsoIn:true,items:[p]}));
      assert(old.placements.length===0 && old.publications.length===1 &&
        !JSON.stringify(old.publications).includes("Synthetic tag") &&
        newer.length===1 && newer[0]!.subcategoryKey==="gut-health" &&
        newer[0]!.alsoIn?.[0]?.subcategoryKey==="supplements","ATLAS_DECLARATION_OFF_ON");
      const before = await store.inspect({publicationNumbers:[p]});
      await declarationStore.save({cardNumber:card,cardSha256:digest,findingNumber:1,problems:["places.kind.key: wrong group"],declaredAt:tick()});
      const recent = await declarationStore.inspect("2026-11-06T00:00:00Z");
      assert(recent.some(r=>r.publication===p && isDeepStrictEqual(r.places,declared) &&
        r.problems[0]==="places.kind.key: wrong group" &&
        r.problems.includes("places.problem.reason: cut to 150 characters")),"ATLAS_DECLARATION_VALID_PRIOR_AND_CUT_PRESERVED");
      await manual.setPlacements([{itemNumber:p,categoryKey:null,subcategoryKey:null}],tick());
      await declarationStore.save({...write,declaredAt:tick()});
      assert((await source.read(reads=>reads.listPlacements({alsoIn:true,items:[p]})))[0]?.cleared===true,
        "ATLAS_DECLARATION_OVERRIDE_CLEAR_WINS");
      assert(isDeepStrictEqual(before,await store.inspect({publicationNumbers:[p]})),"ATLAS_DECLARATION_OLD_PUBLICATION_CHANGED");
      const effectiveTags = async (item:string) => (await admin.query(
        `SELECT topic_tags FROM ${schema}.atlas_topic_tags_visible WHERE item_number=$1`,[item])).rows[0]?.topic_tags;
      assert(isDeepStrictEqual(await effectiveTags(p),write.topicTags),"ATLAS_TAG_DECLARATION_MISSING");
      // A raw recorded person mark must remove even a tag-only reader projection immediately.
      await admin.query(`INSERT INTO ${schema}.atlas_person_readings(subject_kind,subject_id,sentences,updated_at)
        VALUES('publication',$1,$2::jsonb,$3)`,[p,JSON.stringify([{label:"person"}]),tick()]);
      assert(await effectiveTags(p)===undefined,"ATLAS_TAG_PERSON_MARK_VISIBLE");
      await admin.query(`DELETE FROM ${schema}.atlas_person_readings WHERE subject_kind='publication' AND subject_id=$1`,[p]);
      assert(isDeepStrictEqual(await effectiveTags(p),write.topicTags),"ATLAS_TAG_MARK_REMOVAL_NOT_FRESH");
      assert(await effectiveTags(rows[2]!.publicationNumber) === undefined,"ATLAS_TAG_HELD_VISIBLE");
      const corrected = [{name:"Reviewer name",other_names:["Reviewer alias"]}];
      assert(await declarationStore.correctTags(p,corrected,tick()),"ATLAS_TAG_CORRECTION_FAILED");
      await declarationStore.save({...write,declaredAt:tick()});
      assert(isDeepStrictEqual(await effectiveTags(p),corrected),"ATLAS_TAG_REVIEWER_LOST");
      assert(await declarationStore.correctTags(p,[],tick()),"ATLAS_TAG_CLEAR_FAILED");
      await declarationStore.save({...write,declaredAt:tick()});
      assert(isDeepStrictEqual(await effectiveTags(p),[]),"ATLAS_TAG_CLEAR_LOST");
      assert((await source.read(reads=>reads.listPlacements({alsoIn:true,items:[p]})))[0]?.cleared===true,
        "ATLAS_TAG_CORRECTION_MOVED_PLACE");
      const tagRights = await admin.query(`SELECT has_table_privilege('askrigor_reader',$1,'SELECT') AS raw,
        has_table_privilege('askrigor_reader',$2,'SELECT') AS projection`,
        [schema+".atlas_topic_tag_overrides",schema+".atlas_topic_tags_visible"]);
      assert(!tagRights.rows[0]?.raw && tagRights.rows[0]?.projection,"ATLAS_TAG_GRANTS");
      checks.push("atlas_tags_reviewer_wins_and_clear_is_independent_of_places");
      const rights = await admin.query(`SELECT has_table_privilege('askrigor_reader',$1,'SELECT') AS raw,
         has_table_privilege('askrigor_reader',$2,'SELECT') AS projection`,
        [schema+".atlas_classifications",schema+".atlas_declared_places_visible"]);
      assert(rights.rows[0]?.raw===false && rights.rows[0]?.projection===true,"ATLAS_DECLARATION_RAW_READER_ACCESS");
      checks.push("atlas_declaration_off_save_reader_on_legacy_projection_prior_valid_and_explicit_clear");
    } finally { await Promise.all([manual.close(),declarationStore.close()]); }
    const [unreviewed, accepted, held, rejected, withdrawnAfter] = rows.map(({ publicationNumber }) => publicationNumber);
    assert(rows.length === 5 && rows[2]!.state === "held", "ATLAS_PAGES_PUBLISH_MISMATCH");
    await store.decide({ cardNumber: card, findingNumber: 2, state: "accepted", atlasNumber: checked.public_number,
      decidedAt: tick() });
    const tagReview = new PostgresAtlasClassificationStore({connectionString:reviewUrl,schema});
    try {
      const tags = [{name:"Synthetic corrected F",other_names:[]}];
      assert(await tagReview.correctTags(checked.public_number,tags,tick()),"ATLAS_TAG_F_CORRECTION_FAILED");
      const projected = await source.read(reads=>reads.listTopicTags!());
      assert(projected.some(r=>r.itemNumber===accepted && isDeepStrictEqual(r.topicTags,tags)),"ATLAS_TAG_F_CORRECTION_NOT_VISIBLE");
      assert(await tagReview.correctTags(accepted!,[],tick()),"ATLAS_TAG_P_CLEAR_AFTER_F_FAILED");
      assert((await source.read(reads=>reads.listTopicTags!())).some(r=>r.itemNumber===accepted && isDeepStrictEqual(r.topicTags,[])),
        "ATLAS_TAG_P_CLEAR_AFTER_F_NOT_VISIBLE");
    } finally { await tagReview.close(); }
    await store.decide({ cardNumber: card, findingNumber: 4, state: "rejected", atlasNumber: null, decidedAt: tick() });
    await store.decide({ cardNumber: card, findingNumber: 5, state: "accepted", atlasNumber: withdrawn.public_number,
      decidedAt: tick() });

    const editable = [unreviewed!, accepted!];
    const beforeTopicMove = await store.inspect({ publicationNumbers: editable });
    const displayTopic = { key: "synthetic-display-topic", label: "Synthetic display topic — reviewed" };
    const validReceipt = atlasTopicReviewSha256(unreviewed!, displayTopic);
    let staleReceiptRefused = false;
    try {
      await store.setCallerReviewedTopic(unreviewed!, { ...displayTopic, label: "Different topic", sha256: validReceipt });
    } catch (error) {
      staleReceiptRefused = (error as { code?: string }).code === "23514";
    }
    assert(staleReceiptRefused, "ATLAS_TOPIC_STALE_PRIVACY_RECEIPT_ACCEPTED");
    for (const number of editable) {
      assert(await store.setCallerReviewedTopic(number, { ...displayTopic, sha256: atlasTopicReviewSha256(number, displayTopic) }),
        "ATLAS_DISPLAY_TOPIC_WRITE_FAILED");
    }
    for (const number of [held!, rejected!]) {
      assert(!await store.setDisplayTopic(number, displayTopic), "ATLAS_UNAVAILABLE_PUBLICATION_MOVED");
    }
    await source.read(async (reads) => {
      const moved = await reads.listPublications({ topicKey: displayTopic.key, limit: 10 });
      const oldTopic = await reads.listPublications({ topicKey: "pages-topic", limit: 10 });
      const canonicalTopic = await reads.listPublications({ topicKey: checked.topic_key, limit: 500 });
      assert(
        moved.map(({ publicationNumber, state }) => [publicationNumber, state]).sort().toString() ===
          [[unreviewed, "unreviewed"], [accepted, "accepted"]].sort().toString() &&
          moved.every((publication) => isDeepStrictEqual(publication.callerReviewedTopic, displayTopic)) &&
          !oldTopic.some(({ publicationNumber }) => publicationNumber === unreviewed) &&
          !canonicalTopic.some(({ publicationNumber }) => publicationNumber === accepted),
        "ATLAS_DISPLAY_TOPIC_READER_DID_NOT_MOVE_BOTH_STATES",
      );
    });
    const rollbackView = await admin.query<{ legacy_empty: boolean }>(
      `SELECT display_topic_key IS NULL AND display_topic_label IS NULL AS legacy_empty
       FROM ${schema}.atlas_publications WHERE publication_number = ANY($1::text[])`, [editable]);
    assert(rollbackView.rows.length === 2 && rollbackView.rows.every(({ legacy_empty }) => legacy_empty),
      "ATLAS_CALLER_TOPIC_WOULD_REACH_THE_LEGACY_READER");
    const privileges = await admin.query<{ allowed: boolean }>(
      `SELECT has_function_privilege('askrigor_research_review', $1, 'EXECUTE')
         AND NOT has_function_privilege('askrigor_research_access', $1, 'EXECUTE')
         AND NOT has_function_privilege('askrigor_reader', $1, 'EXECUTE') AS allowed`,
      [`${schema}.set_atlas_caller_reviewed_topic(text, text, text, text)`]);
    assert(privileges.rows[0]?.allowed === true, "ATLAS_CALLER_TOPIC_REVIEW_ROLE_GRANT_WRONG");
    assert(isDeepStrictEqual(await store.inspect({ publicationNumbers: editable }), beforeTopicMove),
      "ATLAS_DISPLAY_TOPIC_CHANGED_PUBLICATION_CONTENT_OR_REVIEW_STATE");
    for (const number of editable) {
      assert(await store.setCallerReviewedTopic(number, null), "ATLAS_DISPLAY_TOPIC_RESET_FAILED");
    }
    checks.push("atlas_display_topic_moves_existing_publications_without_changing_review_or_content");

    const columns = (row: object) => Object.keys(row).sort().join();
    const read = await source.read(async (reads) => ({
      listed: await reads.listPublications({ publicationNumbers: rows.map(({ publicationNumber }) => publicationNumber),
        limit: 10 }),
      onTopic: await reads.listPublications({ topicKey: "pages-topic", limit: 10 }),
      canonicalTopic: await reads.listPublications({ topicKey: checked.topic_key, states: ["accepted", "edited"],
        order: "changed", limit: 500 }),
      findings: await reads.readFindings([checked.public_number, withdrawn.public_number]),
      contradictions: await reads.listContradictions(50),
      changes: await reads.listChanges(50),
      siblings: await reads.listCardSiblings([unreviewed!]),
    }));
    // The card's other publications in a state the pages show, by number only; never the held or rejected one.
    assert(
      read.siblings.map(({ publicationNumber, siblingNumber }) => `${publicationNumber}:${siblingNumber}`).join() ===
        [accepted, withdrawnAfter].map((number) => `${unreviewed}:${number}`).join() &&
        read.siblings.every((row) => columns(row) === "publicationNumber,siblingNumber"),
      `ATLAS_PAGES_SIBLINGS_MISMATCH ${JSON.stringify(read.siblings)}`,
    );
    assert(
      read.listed.map(({ publicationNumber }) => publicationNumber).sort().join() ===
        [unreviewed, accepted, withdrawnAfter].sort().join() &&
        // kept (owner answers 229a and 231a) is whether a publication is kept for research; never the owner's reason.
        // challenge (the owner, 6 Nov 2026) is its challenge mark's usual view, source and verdict; never who marked it.
        // shownBy (migration 0041) is how it reached the pages, with the quick-answer test's verdict when its own
        // showing showed it; these drafts gave none, so none is recorded.
        read.listed.every((row) => columns(row) ===
          "atlasNumber,challenge,kept,publicationNumber,published,publishedAt,shownBy,shownTestVerdict,state,stateChangedAt") &&
        read.listed.every((row) => row.challenge === null && row.shownBy === null && row.shownTestVerdict === null),
      `ATLAS_PAGES_READ_WHAT_THEY_NEVER_SHOW ${JSON.stringify(read.listed.map(({ publicationNumber, state }) =>
        ({ publicationNumber, state })))}`,
    );
    assert(
      read.onTopic.map(({ publicationNumber }) => publicationNumber).join() === unreviewed &&
        read.canonicalTopic.some(({ publicationNumber }) => publicationNumber === accepted),
      "ATLAS_PAGES_TOPIC_MISMATCH",
    );
    const findingOf = (number: string) => read.findings.find(({ atlasNumber }) => atlasNumber === number);
    const checkedFinding = findingOf(checked.public_number);
    assert(
      checkedFinding?.label === "checked" && findingOf(withdrawn.public_number)?.label === "withdrawn" &&
        checkedFinding.acceptedOn !== null && /^\d{4}-\d{2}-\d{2}$/u.test(checkedFinding.researchCheckedOn) &&
        checkedFinding.sources.length > 0 && !checkedFinding.erased &&
        // Each source with its newest public-record check's title and year.
        checkedFinding.sources.every(({ title, year }) => title?.startsWith("Synthetic zentarine trial") === true && year === 2024),
      "ATLAS_PAGES_FINDINGS_MISMATCH",
    );
    assert(
      read.changes.length > 0 && read.changes.every(({ atlasNumber }) => /^F-[1-9][0-9]{3,}$/u.test(atlasNumber)) &&
        read.contradictions.every(({ fromNumber, toNumber }) => /^F-[1-9][0-9]{3,}$/u.test(fromNumber) &&
          /^F-[1-9][0-9]{3,}$/u.test(toNumber)),
      "ATLAS_PAGES_CHANGES_MISMATCH",
    );

    // The pages themselves, rendered from PostgreSQL.
    const acceptedModel = await loadAtlasFinding(source, accepted!);
    const unreviewedModel = await loadAtlasFinding(source, unreviewed!);
    const acceptedHtml = acceptedModel === undefined ? "" : renderAtlasFinding(acceptedModel);
    const unreviewedHtml = unreviewedModel === undefined ? "" : renderAtlasFinding(unreviewedModel);
    const home = renderAtlasHome(await loadAtlasHome(source));
    assert(
      acceptedHtml.includes(escapeHtml(checkedFinding.content.wording)) && !acceptedHtml.includes("PAGES-CARD-WORDING") &&
        // Its own label is not the unreviewed one; its card's unreviewed sibling, listed on it, keeps its own.
        acceptedHtml.includes(`Atlas number ${checked.public_number}`) &&
        !acceptedHtml.includes(`<p class="status-label">${NOT_CHECKED_LABEL}</p>`) &&
        acceptedHtml.includes(`<p class="badge badge-unreviewed">${NOT_CHECKED_LABEL}</p>`) &&
        unreviewedHtml.includes(NOT_CHECKED_LABEL) && unreviewedHtml.includes("PAGES-UNREVIEWED claim.") &&
        home.includes("PAGES-UNREVIEWED claim.") &&
        (await loadAtlasFinding(source, held!)) === undefined &&
        (await loadAtlasFinding(source, rejected!)) === undefined &&
        (await loadAtlasFinding(source, withdrawnAfter!)) === undefined,
      "ATLAS_PAGES_RENDERED_MISMATCH",
    );
    // Its card's context, and its card's shown sibling by its accepted wording (plan 2026-11-02-atlas-finding-pages-in-context.md).
    const context = {
      question: unreviewedHtml.includes("PAGES-QUESTION Does an invented option help?"),
      usual: unreviewedHtml.includes("What a quick, ordinary answer would say: PAGES-USUAL A quick answer says it helps."),
      title: unreviewedHtml.includes("<cite>PAGES-TITLE A synthetic paper</cite> (2023)."),
      research: unreviewedHtml.includes("What this research found"),
      sibling: unreviewedHtml.includes(`href="/atlas/findings/${accepted}">${escapeHtml(checkedFinding.content.wording)}</a>`),
      canonicalTitle: acceptedHtml.includes("<cite>Synthetic zentarine trial"),
    };
    assert(Object.values(context).every(Boolean), `ATLAS_PAGES_CONTEXT_MISMATCH ${JSON.stringify(context)}`);
    for (const page of [acceptedHtml, unreviewedHtml, home]) {
      assert(
        atlasPageProblems(page).length === 0 && !page.includes("ARF-") && !page.includes(digest) &&
          !/PAGES-(?:HELD|REJECTED|WITHDRAWN)/u.test(page),
        "ATLAS_PAGES_SHOW_WHAT_THEY_NEVER_SHOW",
      );
    }
    checks.push("atlas_pages_read_shown_publications_and_accepted_findings_through_the_reader_in_one_read_only_snapshot");

    // Codex's re-review of 17 Nov 2026, finding 4, and its later reviews: migration 0041's routes, through the review
    // role's functions and the reader, as the pages read them. Nothing holds a finding for naming a living person (the
    // owner, 19 Nov 2026, 352b).
    const routeCard = 7202;
    const routeDigest = atlasHex("synthetic-pages-route-card");
    const TEST_PASSED = "owner answer 240a: quick-answer test, passed, waiting for the whole picture";
    const routed = await store.publish({
      cardNumber: routeCard,
      cardSha256: routeDigest,
      findings: [
        { ...unreviewedDraft(1, "ROUTE-OWNER claim."), shownBy: "owner_action" },
        { ...unreviewedDraft(2, "ROUTE-AUTOMATIC claim."), shownBy: "automatic_showing" },
        { ...unreviewedDraft(3, "ROUTE-TESTED claim."), shownBy: "automatic_showing" },
        { findingNumber: 4, state: "held", atlasNumber: null, heldBecause: ["email_address"],
          published: published("ROUTE-HELD claim.") },
        unreviewedDraft(5, "ROUTE-OLDER claim."),
      ],
      publishedAt: tick(),
      revive: false,
    });
    const [owner, automatic, tested, heldRoute, older] = routed.map(({ publicationNumber }) => publicationNumber);
    // Kept with the test's pass reason, then shown by the quick-answer test's own showing, which says so with its
    // verdict (Codex's third review of 17 Nov 2026, finding 2).
    await store.keep({ publicationNumbers: [tested!], atlasNumbers: [], keep: true, reason: TEST_PASSED, at: tick() });
    await store.keep({ publicationNumbers: [tested!], atlasNumbers: [], keep: false, reason: null, at: tick(),
      route: { by: "quick_answer_test", verdict: "pass" } });
    // The owner's publishing again of one withdrawn is the owner's action.
    await store.withdraw({ reason: "owner_unpublished", publicationNumbers: [automatic!], ownerReason: "Synthetic.",
      withdrawnAt: tick() });
    await store.publish({ cardNumber: routeCard, cardSha256: routeDigest, publishedAt: tick(), revive: true,
      findings: [{ ...unreviewedDraft(2, "ROUTE-AUTOMATIC claim."), shownBy: "owner_action" }] });
    const routes = Object.fromEntries((await source.read((reads) => reads.listPublications({
      publicationNumbers: routed.map(({ publicationNumber }) => publicationNumber), limit: 10 })))
      .map(({ publicationNumber, shownBy }) => [publicationNumber, shownBy]));
    assert(isDeepStrictEqual(routes, { [owner!]: "owner_action", [automatic!]: "owner_action",
      [tested!]: "quick_answer_test", [older!]: null }), `ATLAS_ROUTES_MISMATCH ${JSON.stringify(routes)}`);
    // Nothing is read from a kept reason's text: kept with the test's own pass reason and shown again by 0024's
    // function, as an earlier image shows it, it is not recorded; shown by the owner's action, saying so, it is his.
    const reasonCard = 7204;
    const reasonDigest = atlasHex("synthetic-pages-route-reason-card");
    const [unsaid, ownerSaid, headline] = (await store.publish({ cardNumber: reasonCard, cardSha256: reasonDigest,
      publishedAt: tick(), revive: false, findings: [
        unreviewedDraft(1, "ROUTE-UNSAID claim."),
        unreviewedDraft(2, "ROUTE-OWNERSAID claim."),
        unreviewedDraft(3, "ROUTE-HEADLINE claim."),
      ] })).map(({ publicationNumber }) => publicationNumber);
    await store.keep({ publicationNumbers: [unsaid!, ownerSaid!, headline!], atlasNumbers: [], keep: true,
      reason: TEST_PASSED, at: tick() });
    await store.keep({ publicationNumbers: [unsaid!], atlasNumbers: [], keep: false, reason: null, at: tick() });
    await store.keep({ publicationNumbers: [ownerSaid!], atlasNumbers: [], keep: false, reason: null, at: tick(),
      route: { by: "owner_action" } });
    await store.keep({ publicationNumbers: [headline!], atlasNumbers: [], keep: false, reason: null, at: tick(),
      route: { by: "quick_answer_test", verdict: "headline" } });
    const said = (await source.read((reads) => reads.listPublications({ publicationNumbers: [unsaid!, ownerSaid!,
      headline!, tested!], limit: 10 }))).map(({ publicationNumber, shownBy, shownTestVerdict }) =>
      [publicationNumber, shownBy, shownTestVerdict]).sort();
    assert(isDeepStrictEqual(said, [[unsaid!, null, null], [ownerSaid!, "owner_action", null],
      [headline!, "quick_answer_test", "headline"], [tested!, "quick_answer_test", "pass"]].sort()),
    `ATLAS_RECORDED_ROUTES_MISMATCH ${JSON.stringify(said)}`);
    const pageOf = async (number: string) => {
      const model = await loadAtlasFinding(source, number);
      return model === undefined ? "" : renderAtlasFinding(model);
    };
    const testWords = "A separate AI found that a quick AI answer misses it.";
    const routePages = { owner: await pageOf(owner!), tested: await pageOf(tested!), older: await pageOf(older!),
      unsaid: await pageOf(unsaid!), headline: await pageOf(headline!) };
    assert(routePages.tested.includes(testWords) && !routePages.owner.includes(testWords) &&
      !routePages.older.includes(testWords) && !routePages.unsaid.includes(testWords) &&
      !routePages.headline.includes(testWords) && routePages.headline.includes("ROUTE-HEADLINE claim.") &&
      routePages.owner.includes("ROUTE-OWNER claim.") &&
      (await loadAtlasFinding(source, heldRoute!)) === undefined,
    "ATLAS_ROUTE_PAGES_MISMATCH");
    const routeHome = renderAtlasHome(await loadAtlasHome(source));
    assert(routeHome.includes("Findings reach these pages in three ways: AskRigor’s owner publishes or shows them, a " +
      "separate AI’s quick-answer test shows them, or they show automatically once they have passed AskRigor’s " +
      "checks. Not every finding records which of these it was, older ones in particular, and a finding’s page says " +
      "what that test found only when the test is recorded for it."), "ATLAS_HOME_ROUTES_SENTENCE");
    // The functions and the table refuse a route no draft may give, and one migration 0041 doesn't know.
    const reviewPool = new Pool({ connectionString: reviewUrl, max: 1 });
    try {
      const refusedRoute = await reviewPool.query(
        `SELECT * FROM ${schema}.publish_atlas_findings($1::integer, $2::text, $3::jsonb, $4::timestamptz, false)`,
        [routeCard, routeDigest, JSON.stringify([{ ...unreviewedDraft(1, "x"), findingNumber: 1,
          shownBy: "quick_answer_test" }]), tick()]).then(() => "", (error: Error) => error.message);
      assert(refusedRoute.includes("ATLAS_PUBLICATION_INPUT_INVALID"), "ATLAS_DRAFT_TOOK_THE_TEST_ROUTE");
    } finally {
      await reviewPool.end();
    }
    const unknownRoute = await admin.query(`UPDATE ${schema}.atlas_publications SET shown_by = 'a_later_route'
      WHERE publication_number = $1`, [older]).then(() => "", (error: Error) => error.message);
    assert(unknownRoute.includes("atlas_publications_v1_shown_by_check"), "ATLAS_UNKNOWN_ROUTE_STORED");
    // A verdict only with the test's route, and the test's route only with one.
    for (const [route, verdict] of [["owner_action", "pass"], ["quick_answer_test", null], [null, "pass"],
      ["quick_answer_test", "maybe"]] as const) {
      const stored = await admin.query(`UPDATE ${schema}.atlas_publications SET shown_by = $2, shown_test_verdict = $3
        WHERE publication_number = $1`, [older, route, verdict]).then(() => "", (error: Error) => error.message);
      assert(stored.includes("atlas_publications_v1_shown_test_verdict_check"), `ATLAS_TEST_VERDICT_STORED ${route} ${verdict}`);
    }
    const reviewShow = new Pool({ connectionString: reviewUrl, max: 1 });
    try {
      for (const [route, verdict] of [["owner_action", "pass"], ["quick_answer_test", null], ["automatic_showing", null]]) {
        const refusedShow = await reviewShow.query(`SELECT * FROM ${schema}.show_atlas_publications($1::text[],
          '{}'::text[], $2::text, $3::text, $4::timestamptz)`, [[older], route, verdict, tick()])
          .then(() => "", (error: Error) => error.message);
        assert(refusedShow.includes("ATLAS_PUBLICATION_INPUT_INVALID"), `ATLAS_SHOW_TOOK ${route} ${verdict}`);
      }
    } finally {
      await reviewShow.end();
    }
    checks.push("atlas_routes_stored_apart_by_the_review_functions_and_a_page_says_the_test_happened_only_from_the_record");

    // The owner's decision, stored apart from the route (Codex's fourth review of 17 Nov 2026), through the review role:
    // no showing of the test's and no keeping changes it, not even keeping again a finding he unpublished (Codex's red
    // team of 19 Nov 2026), and a finding published again held keeps no route, as it has no page.
    {
      const decisionCard = 7212;
      const decisionDigest = atlasHex("synthetic-pages-owner-decision-card");
      const publishedAt = tick();
      const [ownerPublished, ownerShown, revivedHeld] = (await store.publish({ cardNumber: decisionCard,
        cardSha256: decisionDigest, publishedAt, revive: false, findings: [
          { ...unreviewedDraft(1, "DECISION-PUBLISHED claim."), shownBy: "owner_action" },
          unreviewedDraft(2, "DECISION-SHOWN claim."),
          { ...unreviewedDraft(3, "DECISION-HELD claim."), shownBy: "automatic_showing" },
        ] })).map(({ publicationNumber }) => publicationNumber);
      const TEST_HEADLINE = "owner answer 240a: quick-answer test, headline";
      const keepOne = (number: string) => store.keep({ publicationNumbers: [number], atlasNumbers: [], keep: true,
        reason: TEST_HEADLINE, at: tick() });
      await keepOne(ownerShown!);
      const shownAt = tick();
      await store.keep({ publicationNumbers: [ownerShown!], atlasNumbers: [], keep: false, reason: null, at: shownAt,
        route: { by: "owner_action" } });
      await keepOne(ownerShown!);
      await store.keep({ publicationNumbers: [ownerShown!], atlasNumbers: [], keep: false, reason: null, at: tick(),
        route: { by: "quick_answer_test", verdict: "headline" } });
      // He unpublishes the one he published, and it is kept again: back unreviewed and kept, with his decision.
      await store.withdraw({ reason: "owner_unpublished", publicationNumbers: [ownerPublished!], ownerReason: "Synthetic.",
        withdrawnAt: tick() });
      await keepOne(ownerPublished!);
      // One unpublished and published again held, as publish_cards does for a text the pages never show.
      await store.withdraw({ reason: "owner_unpublished", publicationNumbers: [revivedHeld!], ownerReason: "Synthetic.",
        withdrawnAt: tick() });
      await store.publish({ cardNumber: decisionCard, cardSha256: decisionDigest, publishedAt: tick(), revive: true,
        findings: [{ findingNumber: 3, state: "held", atlasNumber: null, heldBecause: ["email_address"],
          published: published("DECISION-HELD claim.") }] });
      const decisions = (await admin.query<{ publication_number: string; state: string; shown_by: string | null;
        shown_test_verdict: string | null; owner_decision: string | null; owner_decided_at: Date | null; kept: boolean }>(
        `SELECT publication_number, state, shown_by, shown_test_verdict, owner_decision, owner_decided_at,
                kept_for_research_at IS NOT NULL AS kept
           FROM ${schema}.atlas_publications WHERE publication_number = ANY($1::text[]) ORDER BY publication_number`,
        [[ownerPublished, ownerShown, revivedHeld]])).rows.map((row) => [row.publication_number, row.state, row.shown_by,
        row.shown_test_verdict, row.owner_decision, row.owner_decided_at?.toISOString() ?? null, row.kept]);
      assert(isDeepStrictEqual(decisions, [
        [ownerPublished, "unreviewed", "owner_action", null, "published", publishedAt, true],
        [ownerShown, "unreviewed", "quick_answer_test", "headline", "shown", shownAt, false],
        [revivedHeld, "held", null, null, null, null, false],
      ]), `ATLAS_OWNER_DECISION_MISMATCH ${JSON.stringify(decisions)}`);
      // The decision is held to its values, and to its time.
      for (const [decision, at] of [["kept", shownAt], ["shown", null], [null, shownAt]] as const) {
        const refused = await admin.query(`UPDATE ${schema}.atlas_publications SET owner_decision = $2,
          owner_decided_at = $3::timestamptz WHERE publication_number = $1`, [revivedHeld, decision, at])
          .then(() => "", (error: Error) => error.message);
        assert(refused.includes("atlas_publications_v1_owner_decision_check"), `ATLAS_OWNER_DECISION_STORED ${decision} ${at}`);
      }
    }
    checks.push("atlas_owner_decision_stands_through_the_tests_showing_and_keeping_and_a_revived_held_finding_keeps_no_route");

    // The image before this release's migration SQL (the design of 19 Nov 2026, 3.1): every migration file before 0041,
    // byte for byte as released, passes this database and puts back 0021's publish_atlas_findings and 0024's
    // keep_atlas_publications, which write no route; what is published and shown through them is not recorded, and
    // this release's reader still reads it; this release's migrate then replaces both again. This runs this release's
    // code against those functions; the earlier image's own code is run against a migrated database at release.
    const functionText = async (name: string) => (await admin.query<{ source: string }>(
      `SELECT procedure.prosrc AS source FROM pg_catalog.pg_proc procedure
         JOIN pg_catalog.pg_namespace space ON space.oid = procedure.pronamespace
        WHERE space.nspname = $1 AND procedure.proname = $2`, [schema, name])).rows.map(({ source }) => source).join();
    await migrateAsTheImageBefore0041(adminUrl, schema);
    assert(!(await functionText("publish_atlas_findings")).includes("shown_by") &&
      !(await functionText("keep_atlas_publications")).includes("shown_by"), "EARLIER_IMAGE_FUNCTIONS_NOT_PUT_BACK");
    const [earlier] = await store.publish({ cardNumber: 7213, cardSha256: atlasHex("synthetic-pages-earlier-image-card"),
      publishedAt: tick(), revive: false, findings: [unreviewedDraft(1, "EARLIER-IMAGE claim.")] });
    await store.keep({ publicationNumbers: [earlier!.publicationNumber], atlasNumbers: [], keep: true, reason: TEST_PASSED,
      at: tick() });
    await store.keep({ publicationNumbers: [earlier!.publicationNumber, tested!], atlasNumbers: [], keep: false,
      reason: null, at: tick() });
    const afterEarlier = (await source.read((reads) => reads.listPublications({
      publicationNumbers: [earlier!.publicationNumber, tested!], limit: 10 }))).map(({ publicationNumber, shownBy,
      shownTestVerdict, kept }) => [publicationNumber, shownBy, shownTestVerdict, kept]).sort();
    assert(isDeepStrictEqual(afterEarlier, [[earlier!.publicationNumber, null, null, false],
      [tested!, "quick_answer_test", "pass", false]].sort()), `EARLIER_IMAGE_ROUTES ${JSON.stringify(afterEarlier)}`);
    assert((await pageOf(earlier!.publicationNumber)).includes("EARLIER-IMAGE claim.") &&
      !(await pageOf(earlier!.publicationNumber)).includes(testWords) && (await pageOf(tested!)).includes(testWords),
    "EARLIER_IMAGE_PAGES_MISMATCH");
    const forward = new PostgresEvidenceRepository({ connectionString: adminUrl, schema });
    try {
      await forward.migrate();
    } finally {
      await forward.close();
    }
    const [later] = await store.publish({ cardNumber: 7214, cardSha256: atlasHex("synthetic-pages-later-image-card"),
      publishedAt: tick(), revive: false, findings: [{ ...unreviewedDraft(1, "LATER-IMAGE claim."), shownBy: "owner_action" }] });
    const [laterRow] = await source.read((reads) => reads.listPublications({ publicationNumbers: [later!.publicationNumber],
      limit: 1 }));
    assert((await functionText("publish_atlas_findings")).includes("shown_by") && laterRow?.shownBy === "owner_action",
      "THIS_RELEASES_MIGRATE_DID_NOT_REPLACE_THE_FUNCTIONS_AGAIN");
    checks.push("the_migrations_before_0041_pass_this_database_and_put_back_functions_that_record_no_route_until_this_release_migrates_again");
  } finally {
    await Promise.allSettled([store.close(), source.close(), admin.end()]);
  }
}

/**
 * Decision 171, section 4E: migration 0022's votes, comments, reports and home-page picks. A participant is a key
 * derived from the account key the connector derives; the public runtime's access role writes only through its seven
 * participation functions, the review role moderates only through its five, and the reader reads the tables for the
 * pages and calls none of them. Votes show as totals and a comment under the name it was posted with; a refused first
 * comment leaves nothing; a report counts once per reporter, is cleared when the owner shows the comment and goes with
 * it; deleting everything leaves only an owner's stop; picks name only publications that show; the tables' checks
 * refuse what no row may hold; and a second migrate keeps every row.
 */
export async function verifyAtlasParticipation(context: {
  adminUrl: string;
  accessUrl: string;
  reviewUrl: string;
  readerUrl: string;
  schema: string;
  checks: string[];
}): Promise<void> {
  const { adminUrl, accessUrl, reviewUrl, readerUrl, schema, checks } = context;
  const admin = new Pool({ connectionString: adminUrl, max: 2 });
  const publications = new PostgresAtlasPublicationStore({ connectionString: reviewUrl, schema });
  const participation = new PostgresAtlasParticipationStore({ connectionString: accessUrl, schema });
  const moderation = new PostgresAtlasModerationStore({ connectionString: reviewUrl, schema });
  const source = new PostgresAtlasPageSource({ connectionString: readerUrl, schema });
  let instant = Date.parse("2026-11-07T09:00:00.000Z");
  const tick = () => new Date(instant += 1_000).toISOString();
  const asRole = async <T>(role: string, work: (client: import("pg").PoolClient) => Promise<T>): Promise<T> => {
    const client = await admin.connect();
    try {
      await client.query("BEGIN");
      await client.query(`SET LOCAL ROLE ${role}`);
      await client.query(`SET LOCAL search_path TO ${schema}, public`);
      return await work(client);
    } finally {
      await client.query("ROLLBACK").catch(() => undefined);
      client.release();
    }
  };
  const expectParticipation = async (action: () => Promise<unknown>, code: string) => {
    try {
      await action();
    } catch (error) {
      if (error instanceof AtlasParticipationError && error.code === code) return;
      throw error;
    }
    throw new Error(`EXPECTED_ATLAS_PARTICIPATION_CODE_MISSING code=${code}`);
  };
  const settings = {
    publicOrigin: "https://askrigor.com",
    sessionKey: new Uint8Array(32).fill(1),
    participantSecret: new Uint8Array(32).fill(2),
    identitySecret: IDENTITY_SECRET,
  };
  const jane = participantKeyFor(settings, FREE_SUBJECT);
  const ann = participantKeyFor(settings, PAID_SUBJECT);
  const sam = participantKeyFor(settings, REVIEW_SUBJECT);
  const reportsOn = async (publicId: string) => (await admin.query<{ count: number }>(
    `SELECT count(*)::int AS count FROM ${schema}.atlas_comment_reports WHERE comment_number = $1`,
    [Number(publicId.slice(2))],
  )).rows[0]!.count;
  const published = (claim: string): AtlasPublishedFinding => ({
    schema: ATLAS_PUBLICATION_SCHEMA,
    topic: { key: "participation-topic", label: "A topic only the votes and comments check uses" },
    claim,
    certainty: "low",
    applies_to: "Adults with an invented condition",
    kind: null,
    subject: null,
    subject_type: null,
    direction: null,
    numbers: null,
    searches: null,
    sources: ["10.0000/synthetic-participation"],
    why_not_usual: "Quick answers miss it.",
    what_would_change_it: "A trial.",
    verified_bases: [],
    saved_on: "2026-11-07",
    askrigor_version: "0.1.0",
  });
  try {
    const applied = await admin.query(
      `SELECT 1 FROM ${schema}.schema_migrations WHERE migration_id = '0022_atlas_votes_comments'`,
    );
    assert(applied.rowCount === 1, "MIGRATION_0022_NOT_APPLIED");
    // The participant key follows the account key the connector derives, under a separate secret.
    const accountKey = new ResearchContributorAccessService({
      store: {} as never, identitySecret: IDENTITY_SECRET,
    }).accountKeyForSubject(FREE_SUBJECT);
    assert(
      /^[a-f0-9]{64}$/u.test(jane) && jane !== accountKey && new Set([jane, ann, sam]).size === 3 &&
        participantKeyFor({ ...settings, sessionKey: new Uint8Array(32).fill(9) }, FREE_SUBJECT) === jane &&
        participantKeyFor({ ...settings, participantSecret: new Uint8Array(32).fill(3) }, FREE_SUBJECT) !== jane,
      "ATLAS_PARTICIPANT_KEY_MISMATCH",
    );

    const rows = await publications.publish({
      cardNumber: 7301,
      cardSha256: atlasHex("synthetic-participation-card"),
      findings: [
        { findingNumber: 1, state: "unreviewed", atlasNumber: null, heldBecause: null,
          published: published("PARTICIPATION-ONE claim.") },
        { findingNumber: 2, state: "unreviewed", atlasNumber: null, heldBecause: null,
          published: published("PARTICIPATION-TWO claim.") },
        { findingNumber: 3, state: "held", atlasNumber: null, heldBecause: ["email_address"],
          published: published("PARTICIPATION-HELD claim.") },
      ],
      publishedAt: tick(),
      revive: false,
    });
    const [shown, other, held] = rows.map(({ publicationNumber }) => publicationNumber) as [string, string, string];

    // Votes: one per participant and publication, changeable, shown as totals.
    assert(
      isDeepStrictEqual(await participation.setVote(jane, shown, "agree", tick()), { agree: 1, disagree: 0 }) &&
        isDeepStrictEqual(await participation.setVote(ann, shown, "disagree", tick()), { agree: 1, disagree: 1 }) &&
        isDeepStrictEqual(await participation.setVote(jane, shown, "disagree", tick()), { agree: 0, disagree: 2 }) &&
        isDeepStrictEqual(await participation.setVote(sam, shown, "agree", tick()), { agree: 1, disagree: 2 }) &&
        isDeepStrictEqual(await participation.setVote(sam, shown, null, tick()), { agree: 0, disagree: 2 }),
      "ATLAS_VOTES_MISMATCH",
    );
    assert(await participation.inspectParticipant(sam) === null, "ATLAS_IDLE_PARTICIPANT_KEPT");
    await expectParticipation(() => participation.setVote(jane, held, "agree", tick()), "NOT_SHOWN");
    checks.push("atlas_votes_are_one_changeable_vote_per_participant_shown_as_totals_and_an_idle_participant_is_forgotten");

    // Comments: the display name comes with the first; a refused first comment leaves nothing.
    await expectParticipation(() => participation.postComment(jane, shown, "No name yet.", tick()), "DISPLAY_NAME_REQUIRED");
    await expectParticipation(() => participation.setDisplayName(sam, "Sam", tick()), "DISPLAY_NAME_REQUIRED");
    await expectParticipation(() => participation.postComment(sam, held, "On a held one.", tick(), "Sam"), "NOT_SHOWN");
    assert(await participation.inspectParticipant(sam) === null, "ATLAS_REFUSED_FIRST_COMMENT_LEFT_A_ROW");
    const first = await participation.postComment(jane, shown, "It helped me after two weeks.", tick(), "Jane");
    await participation.setDisplayName(jane, "Jane D", tick());
    const second = await participation.postComment(jane, shown, "Still fine at twelve weeks.", tick(), "Ignored");
    const annComment = await participation.postComment(ann, shown, "Not for me.", tick(), "Ann");
    assert(await participation.deleteComment(ann, first) === false, "ATLAS_COMMENT_DELETED_BY_ANOTHER");
    const read = await source.read((reads) => reads.readParticipation(shown, jane));
    const salts = new Map((await admin.query<{ participant_key: string; mark_salt: string }>(
      `SELECT participant_key, mark_salt FROM ${schema}.atlas_participants WHERE participant_key = ANY($1::text[])`,
      [[jane, ann]],
    )).rows.map((row) => [row.participant_key, row.mark_salt]));
    assert(
      read.agree === 0 && read.disagree === 2 &&
        // Newest first.
        isDeepStrictEqual(read.comments.map(({ publicId, displayName }) => [publicId, displayName]),
          [[annComment, "Ann"], [second, "Jane D"], [first, "Jane"]]) && read.more === false &&
        read.viewer?.displayName === "Jane D" && read.viewer.vote === "disagree" && !read.viewer.stopped &&
        isDeepStrictEqual(read.viewer.ownComments, [first, second]) &&
        // Each mark follows the author's key, their row's salt and the name the comment was posted under: Jane's two
        // comments, under two names, have two marks.
        isDeepStrictEqual(read.comments.map(({ marker }) => marker), [
          atlasCommenterMarker(ann, salts.get(ann)!, "Ann"),
          atlasCommenterMarker(jane, salts.get(jane)!, "Jane D"),
          atlasCommenterMarker(jane, salts.get(jane)!, "Jane"),
        ]) && read.comments[1]!.marker !== read.comments[2]!.marker,
      `ATLAS_PARTICIPATION_READ_MISMATCH ${JSON.stringify(read)}`,
    );
    const older = await source.read((reads) => reads.readParticipation(shown, null, Number(second.slice(2))));
    const own = await source.read((reads) => reads.listOwnComments(jane, undefined, 10));
    const ownVotes = await source.read((reads) => reads.listOwnVotes(jane, undefined, 10));
    assert(isDeepStrictEqual(ownVotes.map(({ publicationNumber, vote, publicationListed }) =>
      [publicationNumber, vote, publicationListed]), [[shown, "disagree", true]]), "ATLAS_OWN_VOTES_MISMATCH");
    assert(
      isDeepStrictEqual(older.comments.map(({ publicId }) => publicId), [first]) &&
        isDeepStrictEqual(own.map(({ publicId, state, publicationListed }) => [publicId, state, publicationListed]),
          [[second, "shown", true], [first, "shown", true]]),
      "ATLAS_PAGED_OR_OWN_COMMENTS_MISMATCH",
    );
    const model = await loadAtlasFinding(source, shown, { participation: { participantKey: null } });
    assert(model?.participation?.viewer === null && model.participation.comments.length === 3,
      "ATLAS_FINDING_MODEL_PARTICIPATION_MISMATCH");
    checks.push("atlas_comments_show_at_once_under_the_name_they_were_posted_with_and_a_refused_first_comment_leaves_nothing");

    // Reports: once per reporter; the owner's list names the commenter by tag, never by key.
    const anonymous = `a:${atlasHex("synthetic-address-hash-1")}`;
    assert(
      await participation.reportComment(anonymous, annComment, tick()) === "reported" &&
        await participation.reportComment(anonymous, annComment, tick()) === "already_reported" &&
        await participation.reportComment(`p:${jane}`, annComment, tick()) === "reported" &&
        await participation.reportComment(anonymous, "C-9999", tick()) === "not_found",
      "ATLAS_REPORTS_MISMATCH",
    );
    const reported = await moderation.inspectComments({ reportedOnly: true, limit: 10 });
    assert(
      reported.length === 1 && reported[0]!.publicId === annComment && reported[0]!.reportCount === 2 &&
        reported[0]!.commenterTag === atlasCommenterTag(ann) && !JSON.stringify(reported).includes(ann),
      "ATLAS_REPORTED_LIST_MISMATCH",
    );
    const hidden = await moderation.moderateComment(annComment, "hide", tick());
    const afterHide = await source.read((reads) => reads.readParticipation(shown, null));
    assert(
      hidden?.state === "hidden" && hidden.reportCount === 2 && afterHide.viewer === null &&
        !afterHide.comments.some(({ publicId }) => publicId === annComment) &&
        await participation.reportComment(`a:${atlasHex("synthetic-address-hash-2")}`, annComment, tick()) === "not_found",
      "ATLAS_HIDE_MISMATCH",
    );
    const reshown = await moderation.moderateComment(annComment, "show", tick());
    assert(
      reshown?.state === "shown" && reshown.reportCount === 0 && await reportsOn(annComment) === 0 &&
        (await moderation.inspectComments({ reportedOnly: true, limit: 10 })).length === 0,
      "ATLAS_SHOW_DID_NOT_CLEAR_THE_REPORTS",
    );
    await participation.reportComment(anonymous, annComment, tick());
    const removed = await moderation.moderateComment(annComment, "remove", tick());
    assert(
      removed?.state === "removed" && removed.reportCount === 1 && await reportsOn(annComment) === 0 &&
        await moderation.moderateComment(annComment, "hide", tick()) === null,
      "ATLAS_REMOVE_MISMATCH",
    );
    checks.push("atlas_reports_count_once_per_reporter_are_cleared_when_the_owner_shows_a_comment_and_go_with_a_removed_one");

    // Stopping a commenter by tag; deleting everything a participant holds leaves only a stop.
    const janeTag = atlasCommenterTag(jane);
    const stopped = await moderation.setCommenterStopped(janeTag, true, tick());
    assert(stopped?.stopped === true && stopped.comments === 2, "ATLAS_STOP_MISMATCH");
    await expectParticipation(() => participation.postComment(jane, shown, "Again.", tick()), "STOPPED");
    const annSecond = await participation.postComment(ann, other, "Second thought.", tick());
    await participation.reportComment(`p:${jane}`, annSecond, tick());
    await participation.setVote(jane, other, "agree", tick());
    const forgotten = await participation.forgetParticipant(jane, tick());
    assert(isDeepStrictEqual(forgotten, { votes: 2, comments: 2, reports: 1 }),
      `ATLAS_FORGET_MISMATCH ${JSON.stringify(forgotten)}`);
    const left = (await admin.query<{ participant: number; name: number; votes: number; comments: number; reports: number }>(
      `SELECT (SELECT count(*)::int FROM ${schema}.atlas_participants WHERE participant_key = $1 AND stopped_at IS NOT NULL)
                AS participant,
              (SELECT count(*)::int FROM ${schema}.atlas_participants WHERE participant_key = $1 AND display_name IS NOT NULL)
                AS name,
              (SELECT count(*)::int FROM ${schema}.atlas_votes WHERE participant_key = $1) AS votes,
              (SELECT count(*)::int FROM ${schema}.atlas_comments WHERE participant_key = $1) AS comments,
              (SELECT count(*)::int FROM ${schema}.atlas_comment_reports WHERE reporter_key = 'p:' || $1) AS reports`,
      [jane],
    )).rows[0]!;
    const annSecondNow = (await moderation.inspectComments({ reportedOnly: false, limit: 50 }))
      .find(({ publicId }) => publicId === annSecond);
    assert(
      isDeepStrictEqual(left, { participant: 1, name: 0, votes: 0, comments: 0, reports: 0 }) &&
        annSecondNow?.reportCount === 0 && await reportsOn(annSecond) === 0,
      `ATLAS_FORGET_LEFT_ROWS ${JSON.stringify(left)}`,
    );
    await expectParticipation(() => participation.postComment(jane, shown, "Back.", tick(), "Jane"), "STOPPED");
    const restored = await moderation.setCommenterStopped(janeTag, false, tick());
    assert(
      restored?.stopped === false && restored.comments === 0 && await participation.inspectParticipant(jane) === null &&
        await moderation.setCommenterStopped("U-000000000000", true, tick()) === null,
      "ATLAS_RESTORE_MISMATCH",
    );
    checks.push("atlas_commenters_are_stopped_and_restored_by_tag_and_deleting_everything_leaves_only_a_stop");

    // Ending sessions (review 171, issue 5): signing out everywhere and deleting everything end every session signed in
    // before them; the end is kept by a hash of the key for 30 days, then deleted at the next check.
    const sessionEnds = async () => (await admin.query<{ session_key_hash: string }>(
      `SELECT session_key_hash FROM ${schema}.atlas_session_ends ORDER BY session_key_hash`,
    )).rows.map(({ session_key_hash: hash }) => hash);
    // The functions take the time from the database's clock (review follow-up, item 4), so these sign-in times are real.
    const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
    const signedIn = minutesAgo(5);
    assert(await participation.sessionCurrent(ann, signedIn, tick()), "ATLAS_FRESH_SESSION_NOT_CURRENT");
    await participation.endSessions(ann, tick());
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert(
      !(await participation.sessionCurrent(ann, signedIn, tick())) &&
        await participation.sessionCurrent(ann, new Date().toISOString(), tick()) &&
        // Deleting everything ended Jane's sessions signed in before it.
        !(await participation.sessionCurrent(jane, minutesAgo(60), tick())) &&
        (await sessionEnds()).includes(atlasSessionKeyHash(ann)) && !(await sessionEnds()).includes(ann),
      "ATLAS_SESSION_END_MISMATCH",
    );
    // No caller chooses the time: the functions take none, and a check with a session signed in far ahead neither ends
    // nor purges a record that has not lapsed.
    const signatures = (await admin.query<{ end_sessions: string | null; session_current: string | null; old: string | null }>(
      `SELECT to_regprocedure('${schema}.end_atlas_sessions(text)')::text AS end_sessions,
              to_regprocedure('${schema}.atlas_session_current(text, timestamptz)')::text AS session_current,
              to_regprocedure('${schema}.atlas_session_current(text, timestamptz, timestamptz)')::text AS old`,
    )).rows[0]!;
    assert(signatures.end_sessions !== null && signatures.session_current !== null && signatures.old === null,
      "ATLAS_SESSION_FUNCTIONS_TAKE_A_TIME");
    await participation.sessionCurrent(ann, "2099-01-01T00:00:00.000Z", "2099-01-01T00:00:00.000Z");
    assert((await sessionEnds()).includes(atlasSessionKeyHash(ann)), "ATLAS_SESSION_END_PURGED_BY_A_CALLER");
    // A lapsed record (30 days over by the database's clock) is deleted at the next check.
    await admin.query(
      `UPDATE ${schema}.atlas_session_ends SET ended_at = now() - interval '40 days', keep_until = now() - interval '10 days'
        WHERE session_key_hash = $1`,
      [atlasSessionKeyHash(ann)],
    );
    assert(await participation.sessionCurrent(ann, signedIn, tick()) && !(await sessionEnds()).includes(atlasSessionKeyHash(ann)),
      "ATLAS_LAPSED_SESSION_END_KEPT");
    checks.push("atlas_sessions_end_everywhere_by_a_hash_of_the_key_and_the_end_is_deleted_after_30_days");

    // Picks: only publications that show, in order, each with its public reason, on the home page.
    await expectParticipation(() => moderation.setHomePicks([{ publicationNumber: held, reason: "Held." }], tick()),
      "PICK_NOT_PUBLISHED");
    const picks = await moderation.setHomePicks([
      { publicationNumber: other, reason: "The second finding matters most." },
      { publicationNumber: shown, reason: "Harms included." },
    ], tick());
    const home = renderAtlasHome(await loadAtlasHome(source));
    const lane = home.slice(home.indexOf('id="most-important"'), home.indexOf('id="recently-published"'));
    assert(
      picks.map(({ slot, publicationNumber }) => `${slot}:${publicationNumber}`).join() === `1:${other},2:${shown}` &&
        isDeepStrictEqual(await moderation.inspectHomePicks(), picks) &&
        lane.includes("Why it is here: The second finding matters most.") &&
        lane.indexOf(`/atlas/findings/${other}`) > -1 &&
        lane.indexOf(`/atlas/findings/${other}`) < lane.indexOf(`/atlas/findings/${shown}`) &&
        atlasPageProblems(home).length === 0,
      "ATLAS_PICKS_MISMATCH",
    );
    checks.push("atlas_home_picks_name_only_publications_that_show_and_the_home_page_shows_them_with_their_reasons");

    // A vote or a comment goes only where the pages show (review 171, hardening): an accepted publication shows once
    // its F number is written, and not when that finding was withdrawn.
    const canonical = (await admin.query<{ public_number: string; label: string }>(
      `SELECT public_number, label FROM ${schema}.atlas_finding_current WHERE entry_kind = 'finding' ORDER BY public_number`,
    )).rows;
    const writtenChecked = canonical.find(({ label }) => label === "checked")?.public_number;
    const writtenWithdrawn = canonical.find(({ label }) => label === "withdrawn")?.public_number;
    assert(writtenChecked !== undefined && writtenWithdrawn !== undefined, "ATLAS_OPEN_FIXTURE_MISSING");
    const decidedRows = await publications.publish({
      cardNumber: 7302,
      cardSha256: atlasHex("synthetic-participation-decided-card"),
      findings: [1, 2, 3].map((findingNumber) => ({ findingNumber, state: "unreviewed" as const, atlasNumber: null,
        heldBecause: null, published: published(`PARTICIPATION-DECIDED ${findingNumber}.`) })),
      publishedAt: tick(),
      revive: false,
    });
    const decidedNumbers = decidedRows.map(({ publicationNumber }) => publicationNumber) as [string, string, string];
    for (const [findingNumber, atlasNumber] of [[1, writtenChecked], [2, writtenWithdrawn], [3, "F-9999"]] as const) {
      await publications.decide({ cardNumber: 7302, findingNumber, state: "accepted", atlasNumber, decidedAt: tick() });
    }
    assert(isDeepStrictEqual(await participation.setVote(sam, decidedNumbers[0], "agree", tick()), { agree: 1, disagree: 0 }),
      "ATLAS_VOTE_ON_A_SHOWN_ACCEPTED_FINDING_REFUSED");
    await expectParticipation(() => participation.setVote(sam, decidedNumbers[1], "agree", tick()), "NOT_SHOWN");
    await expectParticipation(() => participation.setVote(sam, decidedNumbers[2], "agree", tick()), "NOT_SHOWN");
    await expectParticipation(() => participation.postComment(sam, decidedNumbers[2], "Not yet shown.", tick(), "Sam"),
      "NOT_SHOWN");
    await participation.setVote(sam, decidedNumbers[0], null, tick());
    checks.push("atlas_votes_and_comments_go_only_where_the_pages_show_an_accepted_finding");

    // The tables' checks refuse what no row may hold, whoever writes.
    const valid = "c".repeat(64);
    await admin.query(
      `INSERT INTO ${schema}.atlas_participants (participant_key, commenter_tag, display_name, created_at, updated_at)
       VALUES ($1, 'U-cccccccccccc', 'Check', $2, $2)`,
      [valid, tick()],
    );
    for (const [statement, values] of [
      [`INSERT INTO ${schema}.atlas_participants (participant_key, commenter_tag, created_at, updated_at)
        VALUES ($1, 'U-dddddddddddd', now(), now())`, ["D".repeat(64)]],
      [`INSERT INTO ${schema}.atlas_participants (participant_key, commenter_tag, display_name, created_at, updated_at)
        VALUES ($1, 'U-eeeeeeeeeeee', ' Padded', now(), now())`, ["e".repeat(64)]],
      [`INSERT INTO ${schema}.atlas_votes (publication_number, participant_key, vote, voted_at) VALUES ($1, $2, 'maybe', now())`,
        [shown, valid]],
      [`INSERT INTO ${schema}.atlas_comments (comment_number, publication_number, participant_key, display_name, body, state,
          posted_at, state_changed_at) VALUES (99001, $1, $2, 'Check', $3, 'shown', now(), now())`,
        [shown, valid, "x".repeat(2_001)]],
      [`INSERT INTO ${schema}.atlas_comments (comment_number, publication_number, participant_key, display_name, body, state,
          posted_at, state_changed_at) VALUES (99002, $1, $2, 'Check', 'Fine.', 'removed', now(), now())`, [shown, valid]],
      [`INSERT INTO ${schema}.atlas_comment_reports (comment_number, reporter_key, reported_at)
        VALUES ($1, 'a:203.0.113.7', now())`, [Number(annSecond.slice(2))]],
      [`INSERT INTO ${schema}.atlas_home_picks (slot, publication_number, reason, set_at) VALUES (6, $1, 'Six.', now())`, [held]],
    ] as const) {
      await expectCode(() => admin.query(statement, [...values]), "23514");
    }
    await admin.query(`DELETE FROM ${schema}.atlas_participants WHERE participant_key = $1`, [valid]);
    checks.push("atlas_votes_and_comments_tables_refuse_every_row_no_participant_comment_report_or_pick_may_hold");

    // The access role writes only through its functions; the review role moderates only through its own; the reader
    // reads the tables and calls none of them.
    const executableBy = async (role: string) => (await admin.query<{ proname: string }>(
      `SELECT DISTINCT proc.proname FROM pg_proc proc
         JOIN pg_namespace namespace ON namespace.oid = proc.pronamespace
        WHERE namespace.nspname = $1 AND has_function_privilege($2, proc.oid, 'EXECUTE')
        ORDER BY proc.proname`,
      [schema, role],
    )).rows.map(({ proname }) => proname);
    const accessFunctions = await executableBy("askrigor_research_access");
    // With the pending-withdrawal function and migration 0019's hold (owner answer 173).
    assert(
      accessFunctions.join() === [...ATLAS_PARTICIPATION_FUNCTIONS, ...HELD_ACCESS_FUNCTIONS,
        ...ATLAS_REPORT_ACCESS_FUNCTIONS, "withdraw_pending_research_contribution_proposals",
        "research_contribution_identity_keys", "append_research_full_call_log",
        "expire_research_full_call_log", "valid_research_sign_in_facts",
        "append_research_record", "set_research_record_preference", "note_research_record_failure", "list_research_record",
        "read_research_record_steps", "delete_research_record", "research_withdrawal_counts",
        ...DOSSIER_ACCESS_FUNCTIONS, ...ATLAS_NEWS_ACCESS_FUNCTIONS, ...DOSSIER_PUBLICATION_ACCESS_FUNCTIONS,
        "read_atlas_research_requests", "write_atlas_research_request"].sort().join(),
      `ATLAS_ACCESS_ROLE_FUNCTIONS_MISMATCH ${accessFunctions.join()}`,
    );
    const migration0022Functions: readonly string[] = [...ATLAS_PARTICIPATION_FUNCTIONS, ...ATLAS_MODERATION_FUNCTIONS,
      "atlas_forget_idle_participant", "atlas_publication_open", "atlas_session_key_hash", "atlas_end_sessions"];
    const readerFunctions = (await executableBy("askrigor_reader")).filter((name) => migration0022Functions.includes(name));
    assert(readerFunctions.length === 0, `ATLAS_READER_EXECUTES_FUNCTIONS ${readerFunctions.join()}`);
    await asRole("askrigor_research_access", (client) => client.query("SELECT * FROM inspect_atlas_participant($1)", [ann]));
    await asRole("askrigor_research_review", (client) => client.query("SELECT * FROM inspect_atlas_comments(false, NULL, 10)"));
    const readable = await asRole("askrigor_reader", async (client) => (await client.query<{ count: number }>(
      "SELECT (SELECT count(*) FROM atlas_votes) + (SELECT count(*) FROM atlas_comments) AS count")).rows[0]!.count);
    assert(Number(readable) > 0, "ATLAS_VOTES_AND_COMMENTS_NOT_READABLE_BY_THE_READER");
    const tableStatements = [
      ...ATLAS_PARTICIPATION_TABLES.map((table) => `SELECT count(*) FROM ${table}`),
      "UPDATE atlas_comments SET state = 'shown'",
      "DELETE FROM atlas_votes",
      "SELECT nextval('atlas_comment_number_seq')",
    ];
    const participationCalls = [
      `SELECT * FROM set_atlas_vote('${ann}', '${shown}', 'agree', now())`,
      `SELECT * FROM post_atlas_comment('${ann}', '${shown}', 'Hi.', NULL, now())`,
      `SELECT * FROM forget_atlas_participant('${ann}', now())`,
    ];
    const moderationCalls = [
      "SELECT * FROM inspect_atlas_comments(false, NULL, 10)",
      `SELECT * FROM moderate_atlas_comment('${annSecond}', 'hide', now())`,
      "SELECT * FROM set_atlas_home_picks('[]'::jsonb, now())",
    ];
    const helperCalls = [`SELECT atlas_forget_idle_participant('${ann}')`, `SELECT atlas_publication_open('${shown}')`,
      `SELECT atlas_end_sessions('${ann}')`];
    for (const statement of [...tableStatements, ...moderationCalls, ...helperCalls]) {
      await expectPermissionDenied(() => asRole("askrigor_research_access", (client) => client.query(statement)));
    }
    for (const statement of [...tableStatements, ...participationCalls, ...helperCalls]) {
      await expectPermissionDenied(() => asRole("askrigor_research_review", (client) => client.query(statement)));
    }
    for (const statement of [...participationCalls, ...moderationCalls, ...helperCalls,
      "UPDATE atlas_comments SET state = 'shown'", "DELETE FROM atlas_votes",
      `INSERT INTO atlas_home_picks (slot, publication_number, reason, set_at) VALUES (5, '${shown}', 'No.', now())`]) {
      await expectPermissionDenied(() => asRole("askrigor_reader", (client) => client.query(statement)));
    }
    checks.push("atlas_votes_and_comments_reach_each_role_only_through_its_functions_and_the_reader_reads_them");

    // A second migrate keeps every row.
    const counted = async () => (await admin.query(`SELECT ${ATLAS_PARTICIPATION_TABLES
      .map((table) => `(SELECT count(*)::int FROM ${schema}.${table}) AS ${table}`).join(", ")}`)).rows[0];
    const before = await counted();
    const again = new PostgresEvidenceRepository({ connectionString: adminUrl, schema });
    try {
      await again.migrate();
    } finally {
      await again.close();
    }
    assert(isDeepStrictEqual(await counted(), before), "ATLAS_SECOND_MIGRATE_CHANGED_VOTES_OR_COMMENTS");
    checks.push("a_second_migrate_keeps_every_vote_comment_report_and_pick");
  } finally {
    await Promise.allSettled([publications.close(), participation.close(), moderation.close(), source.close(), admin.end()]);
  }
}

/**
 * Atlas phase 2, parts C and D (design section 7): the hermetic end-to-end scenario of
 * tests/atlas-acceptance-end-to-end.test.ts against PostgreSQL, forget_card included. The owner's tool, the real
 * findings library save and signed receipts, an in-memory GitHub and the providers' recorded fixtures, with the review
 * store, the canonical reader and the runner in PostgreSQL, in a schema of their own so the scenario's numbers start
 * at F-1001. The role boundaries are verifyAtlasStorage's.
 */
export async function verifyAtlasScenario(context: { adminUrl: string; schema: string; checks: string[] }): Promise<void> {
  const scenarioSchema = `${context.schema}_atlas_scenario`;
  // The package the owner's tool imports (built), so the stores' errors are the classes the tool recognizes.
  const atlas = await import("@askrigor/evidence-repository");
  const { runAtlasScenario } = await import("../tests/helpers/atlas-scenario.ts");
  const repository = new atlas.PostgresEvidenceRepository({ connectionString: context.adminUrl, schema: scenarioSchema });
  try {
    await repository.migrate();
  } finally {
    await repository.close();
  }
  const options = { connectionString: context.adminUrl, schema: scenarioSchema };
  const review = new atlas.PostgresAtlasReviewStore(options);
  const reader = new atlas.PostgresAtlasReader(options);
  const promotions = new atlas.PostgresAtlasPromotionStore(options);
  const admin = new Pool({ connectionString: context.adminUrl, max: 1 });
  try {
    const report = await runAtlasScenario((clock) => {
      const runner = new atlas.AtlasFindingPromotionRunner(promotions, { now: () => clock().toISOString() });
      return {
        review,
        reader,
        promote: () => runner.promoteAccepted(),
        rows: async () => {
          const tables = [
            ...ATLAS_CANONICAL_TABLES, "atlas_finding_intents", "research_runs", "topics", "questions", "claims",
            "claim_versions", "claim_edges", "source_families", "source_identifiers", "source_versions",
            "evidence_bindings", "repository_events",
          ];
          const dumped = await Promise.all(tables.map(async (table) => (await admin.query<{ rows: string }>(
            `SELECT coalesce(json_agg(row_to_json(stored)), '[]'::json)::text AS rows FROM ${scenarioSchema}.${table} stored`,
          )).rows[0]!.rows));
          return dumped.join("\n");
        },
      };
    });
    assert(report.steps.length === 7, "ATLAS_SCENARIO_INCOMPLETE");
    context.checks.push("atlas_scenario_save_list_inspect_accept_lead_link_correct_forget_and_scan_against_postgresql");
  } finally {
    await Promise.allSettled([review.close(), reader.close(), promotions.close(), admin.end()]);
  }
}

/** Isolated queue regressions; the numbered cases can also be run individually against local PostgreSQL. */
export async function verifyAtlasQueueFailures(context: { adminUrl: string; schema: string; checks: string[] },
  only?: string): Promise<void> {
  const schema = `${context.schema}_atlas_queue`;
  const options = { connectionString: context.adminUrl, schema };
  const repository = new PostgresEvidenceRepository(options);
  try { await repository.migrate(); } finally { await repository.close(); }
  const admin = new Pool({ connectionString: context.adminUrl, max: 2 });
  const review = new PostgresAtlasReviewStore(options);
  const promotions = new PostgresAtlasPromotionStore(options);
  const reader = new PostgresAtlasReader(options);
  let instant = Date.parse("2026-10-22T12:00:00.000Z");
  const tick = () => new Date(instant += 1000).toISOString();
  const runner = new AtlasFindingPromotionRunner(promotions, { now: tick });
  let sequence = 0;
  const id = () => deterministicUuid(`atlas-queue-failure:${schema}:${++sequence}`);
  const accept = async (question = ATLAS_QUESTION) => {
    const intentId = id();
    const card = 20_000 + sequence;
    const wording = `Invented zentarine trial ${card} found a change in relapse.`;
    const key = atlasWordingKey(question, wording);
    const prepared = prepareAtlasFindingIntent({
      ...atlasAccept({ wording, bases: ["full_text_audit"], sources: [atlasSource(`10.0000/synthetic-queue-${card}`, tick())] }),
      question, wordingKeys: { card: key, accepted: key },
    });
    const decision = await review.decide({
      reviewerRole: "primary", cardNumber: card, itemKind: "finding", itemNumber: 1, decision: "accepted",
      cardSha256: atlasCardSha256(card), ownerReason: null, decidedAt: tick(),
      intent: { intentId, ...prepared }, recheckedPublicNumber: null,
    });
    return { intentId, publicNumber: decision.publicNumber! };
  };
  const record = (payload: unknown, retryOfIntentId: string | null = null) => {
    const prepared = prepareAtlasFindingIntent(payload);
    const intent = prepared.payload;
    if (intent.kind === "accept" || intent.kind === "recheck") throw new Error("ATLAS_QUEUE_TEST_RECORD_KIND");
    return review.recordIntent({
      intentId: id(), intentKind: intent.kind, publicNumber: intent.publicNumber, ...prepared,
      ownerReason: null, createdAt: tick(), retryOfIntentId,
    });
  };
  const stateOf = async (intentId: string) => (await admin.query<{ status: string; failure_code: string | null }>(
    `SELECT status, failure_code FROM ${schema}.atlas_finding_intents WHERE intent_id = $1`, [intentId],
  )).rows[0]!;
  const canonical = async (intentId: string) => (await admin.query(
    `SELECT intent_id FROM ${schema}.atlas_intent_applications WHERE intent_id = $1`, [intentId],
  )).rowCount === 1;
  const checkPermanent = async (name: string, broken: { intentId: string }, good: { intentId: string }) => {
    const reported: unknown[] = [];
    const run = await runner.promoteAccepted({ onFailed: (failure) => reported.push(failure) });
    assert(run.failed.length === 1 && run.failed[0]!.intentId === broken.intentId &&
      run.failed[0]!.failureCode === "CANONICAL_VALUE_INVALID" &&
      isDeepStrictEqual(reported, run.failed) && !JSON.stringify(reported).includes("synthetic-private-test-text") &&
      run.result.status === "promoted" && run.result.receipt.intentId === good.intentId &&
      isDeepStrictEqual(await stateOf(broken.intentId), { status: "FAILED", failure_code: "CANONICAL_VALUE_INVALID" }) &&
      (await stateOf(good.intentId)).status === "COMPLETED" &&
      !(await canonical(broken.intentId)) && await canonical(good.intentId), `ATLAS_QUEUE_PERMANENT_${name}`);
    context.checks.push(`atlas_queue_permanent_${name}_does_not_hold_unrelated_work`);
  };
  const makeFinding = async () => {
    const finding = await accept();
    const pass = await runner.promoteNext();
    assert(pass.status === "promoted" && pass.receipt.intentId === finding.intentId, "ATLAS_QUEUE_FINDING_SETUP");
    return finding.publicNumber;
  };
  const revise = (number: string, version: number, wording: string, retryOf: string | null = null) =>
    record(atlasRevise(number, version, "edited", wording, null, tick()), retryOf);
  const link = (from: string, to: string, rationale = "Both are invented trials.") => record({
    schema: "askrigor.atlas-finding-intent.v1", kind: "link", publicNumber: from, toPublicNumber: to,
    relation: "same_as", disagreement: null, rationale, decidedWith: ATLAS_DECIDED_WITH,
  });
  const withdraw = (number: string, version: number) => record({
    schema: "askrigor.atlas-finding-intent.v1", kind: "withdraw", publicNumber: number, version,
    note: "Synthetic withdrawal.", decidedWith: ATLAS_DECIDED_WITH,
  });
  const erase = (number: string, version: number, scope: "earlier_versions" | "all_versions") => record({
    schema: "askrigor.atlas-finding-intent.v1", kind: "erase", publicNumber: number, version,
    scope, reasonCode: "could_identify_a_person", decidedWith: ATLAS_DECIDED_WITH,
  });
  const assertFailed = async (intentId: string, code: string) => {
    const pass = await runner.promoteNext();
    assert(pass.status === "failed" && pass.intentId === intentId && pass.failureCode === code &&
      isDeepStrictEqual(await stateOf(intentId), { status: "FAILED", failure_code: code }) &&
      !(await canonical(intentId)), `ATLAS_QUEUE_EXPECTED_FAILED_${code} ${JSON.stringify(pass)}`);
  };
  const assertPromoted = async (intentId: string) => {
    const pass = await runner.promoteNext();
    assert(pass.status === "promoted" && pass.receipt.intentId === intentId &&
      (await stateOf(intentId)).status === "COMPLETED" && await canonical(intentId),
      `ATLAS_QUEUE_EXPECTED_PROMOTED ${JSON.stringify(pass)}`);
  };
  const ownerReview = async () => {
    const { AtlasReview } = await import("../apps/research-mcp/src/findings/atlas-review.js");
    const { GitHubFindingsReview } = await import("../apps/research-mcp/src/findings/github-findings-review.js");
    const { DEFAULT_FINDINGS_REPOSITORY } = await import("../apps/research-mcp/src/findings/runtime.js");
    const { FakeGitHub } = await import("../tests/helpers/fake-github-findings.js");
    const github = new FakeGitHub();
    const atlasReview = new AtlasReview({
      store: review, reader, version: "0.1.0", build: "0123abc", protocols: async () => ATLAS_PROTOCOLS,
      inbox: new GitHubFindingsReview({ tokenProvider: { getToken: async () => "synthetic-findings-token" },
        fetch: github.fetch, repository: DEFAULT_FINDINGS_REPOSITORY }),
    });
    const providers = { crossref: { mailto: "example@example.test" }, pubmed: {
      tool: "askrigor-tests", email: "example@example.test",
    } };
    return { atlasReview, providers };
  };
  const questionOf = async (number: string) => (await admin.query<{
    question_id: string; topic_id: string; normalized_question: string; finding_id: string; claim_id: string;
  }>(`SELECT question.question_id, question.topic_id, question.normalized_question, finding.finding_id, claim.claim_id
        FROM ${schema}.atlas_findings finding JOIN ${schema}.claims claim ON claim.claim_id = finding.claim_id
        JOIN ${schema}.questions question ON question.question_id = claim.question_id
        WHERE finding.public_number = $1`, [number])).rows[0]!;
  const questionRows = async (question: string) => (await admin.query<{ question_id: string }>(
    `SELECT question_id FROM ${schema}.questions WHERE normalized_question = $1 ORDER BY question_id`, [question],
  )).rows.map(({ question_id }) => question_id);
  const cases: Record<string, () => Promise<void>> = {
    shape: async () => {
      const broken = await accept(), good = await accept();
      await admin.query(`UPDATE ${schema}.atlas_finding_intents SET payload_json =
        jsonb_set(payload_json - 'sources', '{content,wording}', '"synthetic-private-test-text"')
        WHERE intent_id = $1`, [broken.intentId]);
      await checkPermanent("shape", broken, good);
    },
    future_field: async () => {
      const waiting = await accept(), good = await accept();
      const [row] = (await admin.query<{ payload_json: Record<string, unknown> }>(
        `SELECT payload_json FROM ${schema}.atlas_finding_intents WHERE intent_id = $1`, [waiting.intentId])).rows;
      const future = { ...row!.payload_json, futureOptionalField: "invented future field" };
      const digest = createHash("sha256").update(stableJson(future)).digest("hex");
      await admin.query(`UPDATE ${schema}.atlas_finding_intents SET payload_json = $2, payload_sha256 = $3
        WHERE intent_id = $1`, [waiting.intentId, JSON.stringify(future), digest]);
      const pass = await runner.promoteAccepted();
      assert(pass.result.status === "intent_payload_not_applied" && pass.result.intentId === waiting.intentId &&
        pass.failed.length === 0 && (await stateOf(waiting.intentId)).status === "PENDING" &&
        (await stateOf(good.intentId)).status === "PENDING" && !(await canonical(waiting.intentId)),
        "ATLAS_QUEUE_FUTURE_PAYLOAD_NOT_LEFT_PENDING");
      // Emulate the succeeding image: it knows and validates this one new optional field,
      // then writes the original hash-bound payload with the real canonical writer.
      const unit = await promotions.begin();
      assert(unit !== "none" && unit !== "busy" && unit.intent.intentId === waiting.intentId, "ATLAS_QUEUE_FUTURE_HEAD");
      try {
        const { futureOptionalField, ...oldShape } = unit.intent.payload as typeof future;
        assert(futureOptionalField === "invented future field" &&
          createHash("sha256").update(stableJson(unit.intent.payload)).digest("hex") === unit.intent.payloadSha256,
          "ATLAS_QUEUE_FUTURE_READER_BINDING");
        const known = prepareAtlasFindingIntent(oldShape);
        const writerReceipt = await unit.apply({ ...unit.intent, payload: { ...known.payload, futureOptionalField } as AtlasFindingIntent }, tick());
        const receipt = { receiptSchema: "askrigor.atlas-finding-promotion.v1" as const, intentId: unit.intent.intentId,
          intentKind: unit.intent.intentKind, publicNumber: unit.intent.publicNumber, payloadSha256: unit.intent.payloadSha256,
          writerReceipt, promotedAt: tick() };
        await unit.complete(receipt, createHash("sha256").update(stableJson(receipt)).digest("hex"), receipt.promotedAt);
      } finally { await unit.abandon(); }
      assert((await stateOf(waiting.intentId)).status === "COMPLETED" && await canonical(waiting.intentId),
        "ATLAS_QUEUE_FUTURE_READER_DID_NOT_APPLY");
      await assertPromoted(good.intentId);
      context.checks.push("atlas_queue_intact_future_payload_waits_and_applies_with_compatible_reader");
    },
    hash: async () => {
      const broken = await accept(), good = await accept();
      await admin.query(`UPDATE ${schema}.atlas_finding_intents SET payload_sha256 = $2 WHERE intent_id = $1`,
        [broken.intentId, "0".repeat(64)]);
      await checkPermanent("hash", broken, good);
    },
    number: async () => {
      const existing = await accept();
      assert((await runner.promoteNext()).status === "promoted", "ATLAS_QUEUE_NUMBER_SETUP");
      const broken = await record(atlasRevise(existing.publicNumber, 1, "edited",
        "Invented wording changed to a more general statement.", null, tick()));
      const good = await accept();
      await admin.query(`UPDATE ${schema}.atlas_finding_intents SET payload_json =
        jsonb_set(payload_json, '{publicNumber}', to_jsonb($2::text)) WHERE intent_id = $1`,
        [broken.intentId, good.publicNumber]);
      await checkPermanent("number", broken, good);
    },
    recheck_integrity: async () => {
      const a = await makeFinding();
      const state = await reader.readAtlasState({ publicNumbers: [a] });
      const previous = state.findings[0]!.versions[0]!;
      const revision = await revise(a, 1, "Invented newer wording about the trial.");
      await assertPromoted(revision.intentId);
      const { integrityAssessment } = await import("../tests/helpers/publication-integrity.js");
      const source = atlasSource("10.0000/synthetic-retracted", tick());
      source.check.retractionStatus = "retracted";
      source.check.ownerConfirmed = true;
      const prepared = prepareAtlasFindingIntent({
        schema: "askrigor.atlas-finding-intent.v1", kind: "recheck", publicNumber: a,
        cardWordingKey: previous.cardWordingKey, verifiedBases: ["full_text_audit"],
        sources: [{ ...source, integrityAssessment: integrityAssessment({ assessed_claim: previous.content.wording }) }],
        researchCheckedOn: "2026-10-21", madeWith: ATLAS_MADE_WITH,
      });
      const intentId = id(), card = 20_000 + sequence;
      await review.decide({ reviewerRole: "primary", cardNumber: card, itemKind: "finding", itemNumber: 1,
        decision: "rechecked", cardSha256: atlasCardSha256(card), ownerReason: null, decidedAt: tick(),
        intent: { intentId, ...prepared }, recheckedPublicNumber: a });
      const good = await accept();
      await assertFailed(intentId, "CANONICAL_CHECK_VIOLATION");
      await assertPromoted(good.intentId);
      context.checks.push("atlas_queue_recheck_assessment_for_old_wording_fails_with_fixed_conflict");
    },
    dependent: async () => {
      const a = await makeFinding(), b = await makeFinding(), c = await makeFinding();
      const broken = await revise(a, 99, "Invented stale change.");
      const same = await revise(a, 1, "Invented dependent change.");
      const otherEnd = await link(b, a);
      const unrelated = await revise(c, 1, "Invented unrelated change.");
      await assertFailed(broken.intentId, "ATLAS_VERSION_STALE");
      // The mark survives the next activation and an idempotent migration replay with failures already stored.
      const again = new PostgresEvidenceRepository(options);
      try { await again.migrate(); } finally { await again.close(); }
      // A new owner decision may be recorded after the refusal even while old dependents drain.
      const retry = await revise(a, 1, "Invented fresh retry.", broken.intentId);
      const fresh = await link(b, a, "Both are invented trials, checked again.");
      await assertFailed(same.intentId, "ATLAS_VERSION_STALE");
      await assertFailed(otherEnd.intentId, "ATLAS_VERSION_STALE");
      await assertPromoted(unrelated.intentId);
      await assertPromoted(retry.intentId);
      await assertPromoted(fresh.intentId);
      context.checks.push("atlas_queue_marks_only_already_queued_dependents_including_link_target_and_allows_fresh_retry");
    },
    recheck_dependent: async () => {
      const a = await makeFinding();
      const state = await reader.readAtlasState({ publicNumbers: [a] });
      const previous = state.findings[0]!.versions[0]!;
      const broken = await revise(a, 99, "Invented edit that cannot apply.");
      const prepared = prepareAtlasFindingIntent({
        schema: "askrigor.atlas-finding-intent.v1", kind: "recheck", publicNumber: a,
        cardWordingKey: previous.cardWordingKey, verifiedBases: ["full_text_audit"],
        sources: [atlasSource("10.0000/synthetic-dependent-recheck", tick())],
        researchCheckedOn: "2026-10-21", madeWith: ATLAS_MADE_WITH,
      });
      const intentId = id(), card = 20_000 + sequence;
      await review.decide({ reviewerRole: "primary", cardNumber: card, itemKind: "finding", itemNumber: 1,
        decision: "rechecked", cardSha256: atlasCardSha256(card), ownerReason: null, decidedAt: tick(),
        intent: { intentId, ...prepared }, recheckedPublicNumber: a });
      const good = await accept();
      await assertFailed(broken.intentId, "ATLAS_VERSION_STALE");
      await assertFailed(intentId, "ATLAS_VERSION_STALE");
      await assertPromoted(good.intentId);
      context.checks.push("atlas_queue_recheck_behind_failed_edit_is_refused");
    },
    withdrawal_paired: async () => {
      const a = await makeFinding();
      // The finding is already at a withdrawn v2. The pair's withdrawal would fail, but its erasure
      // would otherwise be valid on v2; the writer must not erase on behalf of that failed pair.
      const initial = await withdraw(a, 1);
      await assertPromoted(initial.intentId);
      const createdAt = tick();
      const input = (payload: unknown) => {
        const prepared = prepareAtlasFindingIntent(payload);
        const intent = prepared.payload;
        if (intent.kind !== "withdraw" && intent.kind !== "erase") throw new Error("ATLAS_QUEUE_PAIR_KIND");
        return { intentId: id(), intentKind: intent.kind, publicNumber: a, ...prepared,
          ownerReason: null, createdAt, retryOfIntentId: null };
      };
      const [broken, paired] = await review.recordIntents([
        input({ schema: "askrigor.atlas-finding-intent.v1", kind: "withdraw", publicNumber: a, version: 1,
          note: "Synthetic paired withdrawal.", decidedWith: ATLAS_DECIDED_WITH }),
        input({ schema: "askrigor.atlas-finding-intent.v1", kind: "erase", publicNumber: a, version: 2,
          scope: "all_versions", reasonCode: "could_identify_a_person", decidedWith: ATLAS_DECIDED_WITH }),
      ]);
      await assertFailed(broken!.intentId, "ATLAS_FINDING_WITHDRAWN");
      await assertFailed(paired!.intentId, "ATLAS_VERSION_STALE");
      const before = await reader.readAtlasState({ publicNumbers: [a] });
      assert(before.findings[0]!.versions.every(({ erased }) => !erased), "ATLAS_QUEUE_FAILED_WITHDRAWAL_ERASED_WORDING");
      const independent = await erase(a, 2, "all_versions");
      await assertPromoted(independent.intentId);
      const after = await reader.readAtlasState({ publicNumbers: [a] });
      assert(after.findings[0]!.versions.every(({ erased }) => erased), "ATLAS_QUEUE_INDEPENDENT_ERASURE_NOT_APPLIED");
      context.checks.push("atlas_queue_failed_withdrawal_blocks_its_valid_version_erasure_not_independent_retry");
    },
    concurrent: async () => {
      const a = await makeFinding();
      const broken = await revise(a, 99, "Invented stale edit.");
      const dependent = await revise(a, 1, "Invented dependent edit.");
      const good = await accept();
      const second = new AtlasFindingPromotionRunner(new PostgresAtlasPromotionStore(options), { now: tick });
      const first = await promotions.begin();
      assert(first !== "none" && first !== "busy" && first.intent.intentId === broken.intentId,
        "ATLAS_QUEUE_CONCURRENT_WRONG_HEAD");
      const next = second.promoteNext();
      let ended = false;
      void next.then(() => { ended = true; }, () => { ended = true; });
      try {
        // Synchronize on the database lock, not on the speed of either writer.
        // The generous upper bound only prevents a broken lock setup hanging the test indefinitely.
        let waiting = false;
        for (let attempt = 0; attempt < 1_200 && !ended; attempt++) {
          const lock = await admin.query("SELECT 1 FROM pg_locks WHERE locktype = 'advisory' AND NOT granted");
          if (lock.rowCount) { waiting = true; break; }
          await new Promise((resolve) => setTimeout(resolve, 25));
        }
        assert(waiting, "ATLAS_QUEUE_SECOND_WRITER_DID_NOT_WAIT");
        await first.fail("ATLAS_VERSION_STALE", tick());
        const result = await next;
        assert(result.status === "failed" && result.intentId === dependent.intentId &&
          result.failureCode === "ATLAS_VERSION_STALE" && !(await canonical(dependent.intentId)),
          "ATLAS_QUEUE_SECOND_WRITER_SKIPPED_DEPENDENCY");
        await assertPromoted(good.intentId);
      } finally {
        await first.abandon();
        await next.catch(() => undefined);
        await second.close();
      }
      context.checks.push("atlas_queue_two_writers_serialize_failure_and_dependency");
    },
    mark_crash: async () => {
      const a = await makeFinding();
      const broken = await revise(a, 99, "Invented stale edit.");
      const dependent = await revise(a, 1, "Invented dependent edit.");
      const good = await accept();
      const marked = async () => (await admin.query<{ dependency_failed: boolean }>(
        `SELECT dependency_failed FROM ${schema}.atlas_finding_intents WHERE intent_id = $1`, [dependent.intentId],
      )).rows[0]!.dependency_failed;
      // Inject a transaction-aborting fault between writing FAILED and the dependency marks.
      await admin.query(`CREATE FUNCTION ${schema}.w56_mark_crash() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN IF NEW.dependency_failed THEN
          RAISE EXCEPTION USING ERRCODE = '40001', MESSAGE = 'synthetic mark crash'; END IF; RETURN NEW; END; $$;
        CREATE TRIGGER w56_mark_crash BEFORE UPDATE OF dependency_failed ON ${schema}.atlas_finding_intents
          FOR EACH ROW EXECUTE FUNCTION ${schema}.w56_mark_crash()`);
      try {
        await expectPgCode(() => runner.promoteNext(), "40001");
        assert((await stateOf(broken.intentId)).status === "PENDING" &&
          (await stateOf(dependent.intentId)).status === "PENDING" && !(await marked()) &&
          !(await canonical(broken.intentId)) && !(await canonical(dependent.intentId)),
          "ATLAS_QUEUE_FAILED_WITHOUT_ATOMIC_MARKS");
      } finally {
        await admin.query(`DROP TRIGGER w56_mark_crash ON ${schema}.atlas_finding_intents;
          DROP FUNCTION ${schema}.w56_mark_crash()`);
      }
      await assertFailed(broken.intentId, "ATLAS_VERSION_STALE");
      assert(await marked(), "ATLAS_QUEUE_MARK_NOT_PERSISTED_ON_RETRY");
      await assertFailed(dependent.intentId, "ATLAS_VERSION_STALE");
      await assertPromoted(good.intentId);
      context.checks.push("atlas_queue_failure_and_marks_rollback_together_then_retry");
    },
    accept_dependent: async () => {
      const a = await makeFinding(), broken = await accept();
      const same = await revise(broken.publicNumber, 1, "Invented change to a not yet stored finding.");
      const otherEnd = await link(a, broken.publicNumber);
      const unrelated = await accept();
      await admin.query(`UPDATE ${schema}.atlas_finding_intents SET payload_sha256 = $2 WHERE intent_id = $1`,
        [broken.intentId, "0".repeat(64)]);
      await assertFailed(broken.intentId, "CANONICAL_VALUE_INVALID");
      await assertFailed(same.intentId, "ATLAS_VERSION_STALE");
      await assertFailed(otherEnd.intentId, "ATLAS_VERSION_STALE");
      await assertPromoted(unrelated.intentId);
      context.checks.push("atlas_queue_failed_accept_holds_only_queued_dependents");
    },
    withdraw_dependent: async () => {
      const a = await makeFinding(), b = await makeFinding();
      const broken = await withdraw(a, 99);
      const ordinary = await link(b, a);
      const validWithdrawal = await withdraw(a, 1);
      const validErasure = await erase(a, 2, "all_versions");
      await assertFailed(broken.intentId, "ATLAS_VERSION_STALE");
      await assertFailed(ordinary.intentId, "ATLAS_VERSION_STALE");
      await assertPromoted(validWithdrawal.intentId);
      await assertPromoted(validErasure.intentId);
      const state = await reader.readAtlasState({ publicNumbers: [a] });
      const finding = state.findings.find(({ publicNumber }) => publicNumber === a)!;
      assert(finding.versions.at(-1)!.status === "invalidated" && finding.versions.every(({ erased }) => erased),
        "ATLAS_QUEUE_VALID_WITHDRAWAL_ERASURE_NOT_EFFECTIVE");
      context.checks.push("atlas_queue_failed_withdrawal_holds_ordinary_work_but_valid_withdrawal_and_erasure_get_through");
    },
    paired: async () => {
      const a = await makeFinding();
      // An independent revision already moved the finding to v2; an earlier v1 edit now fails, but its paired erase
      // also names v2. A numeric version match must not let this erase the version before the intended replacement.
      const advance = await revise(a, 1, "Invented existing second version.");
      await assertPromoted(advance.intentId);
      const createdAt = tick();
      const input = (payload: unknown) => {
        const prepared = prepareAtlasFindingIntent(payload);
        const intent = prepared.payload;
        if (intent.kind === "accept" || intent.kind === "recheck") throw new Error("ATLAS_QUEUE_PAIR_KIND");
        return { intentId: id(), intentKind: intent.kind, publicNumber: intent.publicNumber, ...prepared,
          ownerReason: null, createdAt, retryOfIntentId: null };
      };
      const [broken, paired] = await review.recordIntents([
        input(atlasRevise(a, 1, "edited", "Invented intended replacement that will fail.", null, tick())),
        input({ schema: "askrigor.atlas-finding-intent.v1", kind: "erase", publicNumber: a, version: 2,
          scope: "earlier_versions", reasonCode: "could_identify_a_person", decidedWith: ATLAS_DECIDED_WITH }),
      ]);
      await assertFailed(broken!.intentId, "ATLAS_VERSION_STALE");
      await assertFailed(paired!.intentId, "ATLAS_VERSION_STALE");
      const state = await reader.readAtlasState({ publicNumbers: [a] });
      assert(state.findings[0]!.versions.every(({ erased }) => !erased), "ATLAS_QUEUE_WRONG_WORDING_ERASED");
      context.checks.push("atlas_queue_paired_erasure_does_not_apply_after_failed_edit_even_if_version_matches");
    },
    paired_chain: async () => {
      const a = await makeFinding();
      // An independent revision already moved the finding to v2; an earlier v1 edit now fails, but its paired erase
      // also names v2. A numeric version match must not let this erase the version before the intended replacement.
      const advance = await revise(a, 1, "Invented existing second version.");
      await assertPromoted(advance.intentId);
      const blocker = await revise(a, 99, "Invented earlier failed edit.");
      const createdAt = tick();
      const input = (payload: unknown) => {
        const prepared = prepareAtlasFindingIntent(payload);
        const intent = prepared.payload;
        if (intent.kind === "accept" || intent.kind === "recheck") throw new Error("ATLAS_QUEUE_PAIR_KIND");
        return { intentId: id(), intentKind: intent.kind, publicNumber: intent.publicNumber, ...prepared,
          ownerReason: null, createdAt, retryOfIntentId: null };
      };
      const [broken, paired] = await review.recordIntents([
        input(atlasRevise(a, 1, "edited", "Invented intended replacement that will fail.", null, tick())),
        input({ schema: "askrigor.atlas-finding-intent.v1", kind: "erase", publicNumber: a, version: 2,
          scope: "earlier_versions", reasonCode: "could_identify_a_person", decidedWith: ATLAS_DECIDED_WITH }),
      ]);
      await assertFailed(blocker.intentId, "ATLAS_VERSION_STALE");
      await assertFailed(broken!.intentId, "ATLAS_VERSION_STALE");
      await assertFailed(paired!.intentId, "ATLAS_VERSION_STALE");
      const state = await reader.readAtlasState({ publicNumbers: [a] });
      assert(state.findings[0]!.versions.every(({ erased }) => !erased), "ATLAS_QUEUE_WRONG_WORDING_ERASED");
      context.checks.push("atlas_queue_paired_erasure_does_not_apply_after_dependency_failed_edit");
    },
    erase_invalid_finished: async () => {
      const a = await makeFinding();
      const broken = await revise(a, 1, "synthetic-private-test-text");
      await admin.query(`UPDATE ${schema}.atlas_finding_intents SET payload_json = payload_json - 'sources'
        WHERE intent_id = $1`, [broken.intentId]);
      await assertFailed(broken.intentId, "CANONICAL_VALUE_INVALID");
      const before = (await admin.query(`SELECT intent_id, intent_kind, public_number, payload_sha256, status,
        failure_code, created_at, failed_at FROM ${schema}.atlas_finding_intents WHERE intent_id = $1`, [broken.intentId])).rows[0];
      // These are new, valid and correctly versioned decisions made after seeing the edit's failure.
      const freshEdit = await revise(a, 1, "Invented fresh general wording.");
      const earlier = await erase(a, 2, "earlier_versions");
      await assertPromoted(freshEdit.intentId);
      await assertPromoted(earlier.intentId);
      const down = await withdraw(a, 2);
      const forgotten = await erase(a, 3, "all_versions");
      const unrelated = await accept("Does zentarine affect an unrelated invented relapse measure?");
      await assertPromoted(down.intentId);
      await assertPromoted(forgotten.intentId);
      await assertPromoted(unrelated.intentId);
      const after = (await admin.query(`SELECT intent_id, intent_kind, public_number, payload_sha256, status,
        failure_code, created_at, failed_at FROM ${schema}.atlas_finding_intents WHERE intent_id = $1`, [broken.intentId])).rows[0];
      const redacted = (await admin.query<{ payload_json: Record<string, unknown>; texts_erased_at: Date | null }>(
        `SELECT payload_json, texts_erased_at FROM ${schema}.atlas_finding_intents WHERE intent_id = $1`, [broken.intentId])).rows[0]!;
      const state = await reader.readAtlasState({ publicNumbers: [a] });
      const refused = (await review.inspectIntents([a])).find((intent) => intent.intentId === broken.intentId);
      assert(refused?.status === "FAILED" && refused.failureCode === "CANONICAL_VALUE_INVALID" && refused.payload === null &&
        isDeepStrictEqual(before, after) && redacted.texts_erased_at !== null &&
        isDeepStrictEqual(redacted.payload_json, { schema: "askrigor.atlas-erased-unreadable-intent.v1",
          wording: "[wording removed]" }) &&
        state.findings[0]!.versions.every(({ erased }) => erased),
        "ATLAS_QUEUE_VALID_ERASURE_OF_UNREADABLE_FAILED_INTENT_NOT_COMPLETED");
      context.checks.push("atlas_queue_valid_later_erasure_redacts_an_unreadable_failed_item_without_holding_queue");
    },
    privacy_visibility: async () => {
      const { atlasReview, providers } = await ownerReview();
      const a = await makeFinding();
      const brokenWithdrawal = await withdraw(a, 1);
      const brokenErasure = await erase(a, 1, "all_versions");
      await admin.query(`UPDATE ${schema}.atlas_finding_intents SET payload_json = payload_json - 'note'
        WHERE intent_id = $1`, [brokenWithdrawal.intentId]);
      await admin.query(`UPDATE ${schema}.atlas_finding_intents SET payload_sha256 = $2 WHERE intent_id = $1`,
        [brokenErasure.intentId, "0".repeat(64)]);
      await assertFailed(brokenWithdrawal.intentId, "CANONICAL_VALUE_INVALID");
      await assertFailed(brokenErasure.intentId, "CANONICAL_VALUE_INVALID");
      const inspected = await atlasReview.run({ action: "inspect_finding", atlasNumber: a }, providers);
      const listed = await atlasReview.run({ action: "list_findings" }, providers);
      assert(inspected.ok && inspected.atlas?.intents.some((intent) => intent.intentId === brokenWithdrawal.intentId &&
        intent.status === "FAILED" && intent.failureCode === "CANONICAL_VALUE_INVALID") &&
        inspected.atlas.intents.some((intent) => intent.intentId === brokenErasure.intentId &&
          intent.status === "FAILED" && intent.failureCode === "CANONICAL_VALUE_INVALID") &&
        inspected.text.includes("withdraw (CANONICAL_VALUE_INVALID:") && inspected.text.includes("erase (CANONICAL_VALUE_INVALID:") &&
        listed.ok && listed.text.includes(`${a}'s withdraw with CANONICAL_VALUE_INVALID`) &&
        listed.text.includes(`${a}'s erase with CANONICAL_VALUE_INVALID`) &&
        [inspected.text, listed.text].every((text) => text.includes("this withdrawal did not take the finding down; ask for the withdrawal again") &&
          text.includes("this erasure did not remove the wording; ask for the erasure again")), "ATLAS_QUEUE_PRIVACY_FAILURES_HIDDEN");
      const stale = await revise(a, 99, "Invented stale edit.");
      await assertFailed(stale.intentId, "ATLAS_VERSION_STALE");
      const staleView = await atlasReview.run({ action: "inspect_finding", atlasNumber: a }, providers);
      assert(staleView.text.includes("send the edit again with the latest version"), "ATLAS_QUEUE_STALE_EDIT_NOT_EXPLAINED");
      const retry = await revise(a, 1, "Invented valid edit.");
      await assertPromoted(retry.intentId);
      const retryWithdrawal = await withdraw(a, 2);
      await assertPromoted(retryWithdrawal.intentId);
      const retryErasure = await erase(a, 3, "all_versions");
      await assertPromoted(retryErasure.intentId);
      const finished = await atlasReview.run({ action: "inspect_finding", atlasNumber: a }, providers);
      const finishedList = await atlasReview.run({ action: "list_findings" }, providers);
      assert(finished.ok && !finished.atlas?.intents.some((intent) => intent.status === "FAILED") &&
        finishedList.ok && !finishedList.findings?.refused.some((intent) => intent.atlasNumber === a),
        "ATLAS_QUEUE_MADE_GOOD_REFUSALS_STILL_VISIBLE");
      context.checks.push("atlas_queue_failed_withdrawal_and_erasure_visible_in_real_owner_inspection_and_refused_list");
    },
    privacy_unwritten: async () => {
      const { atlasReview, providers } = await ownerReview();
      // If the first accept itself is unreadable, there is no canonical finding to inspect; still identify a failed
      // withdrawal, rather than make the entire owner's refused list unreadable.
      const missing = await accept();
      const missingWithdrawal = await withdraw(missing.publicNumber, 1);
      await admin.query(`UPDATE ${schema}.atlas_finding_intents SET payload_json = payload_json - 'content'
        WHERE intent_id = $1`, [missing.intentId]);
      await assertFailed(missing.intentId, "CANONICAL_VALUE_INVALID");
      await assertFailed(missingWithdrawal.intentId, "ATLAS_FINDING_MISSING");
      const missingView = await atlasReview.run({ action: "inspect_finding", atlasNumber: missing.publicNumber }, providers);
      const missingList = await atlasReview.run({ action: "list_findings" }, providers);
      assert(missingView.text.includes("CANONICAL_VALUE_INVALID") && missingView.text.includes("ATLAS_FINDING_MISSING") &&
        missingList.ok && missingList.text.includes(`${missing.publicNumber}'s withdraw with ATLAS_FINDING_MISSING`),
        "ATLAS_QUEUE_FAILED_UNWRITTEN_FINDING_PRIVACY_FAILURE_HIDDEN");
      context.checks.push("atlas_queue_failed_unwritten_finding_withdrawal_visible_to_owner");
    },
    transient_receipt: async () => {
      // Unlike runner.promoteAccepted, the actual admin loop drains multiple successes and records receipts even
      // when a later transient error stops the activation.
      const { promoteAtlasFindings } = await import("../apps/research-mcp/src/living-evidence-admin.js");
      const broken = await accept(), transient = await accept(), good = await accept();
      await admin.query(`UPDATE ${schema}.atlas_finding_intents SET payload_sha256 = $2 WHERE intent_id = $1`,
        [broken.intentId, "0".repeat(64)]);
      await admin.query(`CREATE FUNCTION ${schema}.w56_transient() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN IF NEW.public_number = '${transient.publicNumber}' THEN
          RAISE EXCEPTION USING ERRCODE = '40001', MESSAGE = 'synthetic transient error'; END IF; RETURN NEW; END; $$;
        CREATE TRIGGER w56_transient BEFORE INSERT ON ${schema}.atlas_findings
          FOR EACH ROW EXECUTE FUNCTION ${schema}.w56_transient()`);
      const receipts: Array<Record<string, unknown>> = [];
      const config = { ...options, ssl: false as const, connectionTimeoutMillis: 5000,
        queryTimeoutMillis: 30_000, statementTimeoutMillis: 30_000 };
      const activate = () => promoteAtlasFindings(config, {
        queue: { runner: { promoteNext: () => runner.promoteNext(), close: async () => undefined },
          countPending: () => promotions.countPending() },
        receipt: (receipt) => { receipts.push(receipt); },
      });
      try {
        await expectPgCode(activate, "40001");
        assert((await stateOf(broken.intentId)).status === "FAILED" &&
          (await stateOf(transient.intentId)).status === "PENDING" &&
          (await stateOf(good.intentId)).status === "PENDING" &&
          receipts.some((r) => r.status === "intent_failed" && r.intent_id === broken.intentId &&
            r.failure_code === "CANONICAL_VALUE_INVALID") &&
          receipts.at(-1)?.status === "failed" && receipts.at(-1)?.failed === 1 && receipts.at(-1)?.pending === 2 &&
          !JSON.stringify(receipts).includes("synthetic transient error"), "ATLAS_QUEUE_TRANSIENT_SKIPPED_OR_RECEIPT_MISSING");
        // An unclassified database error is not evidence that the item can never succeed either.
        await admin.query(`CREATE OR REPLACE FUNCTION ${schema}.w56_transient() RETURNS trigger LANGUAGE plpgsql AS $$
          BEGIN IF NEW.public_number = '${transient.publicNumber}' THEN
            RAISE EXCEPTION 'synthetic unexpected error'; END IF; RETURN NEW; END; $$`);
        receipts.length = 0;
        await expectPgCode(activate, "P0001");
        assert((await stateOf(transient.intentId)).status === "PENDING" && (await stateOf(good.intentId)).status === "PENDING" &&
          receipts.at(-1)?.status === "failed" && receipts.at(-1)?.failed === 0 &&
          !JSON.stringify(receipts).includes("synthetic unexpected error"), "ATLAS_QUEUE_UNKNOWN_ERROR_MISCLASSIFIED");
      } finally {
        await admin.query(`DROP TRIGGER w56_transient ON ${schema}.atlas_findings; DROP FUNCTION ${schema}.w56_transient()`);
      }
      // A real oldest-row lock is also a stop, not permission to skip ahead.
      const lock = await admin.connect();
      try {
        await lock.query("BEGIN");
        await lock.query(`SELECT intent_id FROM ${schema}.atlas_finding_intents WHERE intent_id = $1 FOR UPDATE`,
          [transient.intentId]);
        const busy = await runner.promoteNext();
        assert(busy.status === "atlas_queue_busy" && (await stateOf(good.intentId)).status === "PENDING",
          "ATLAS_QUEUE_LOCK_SKIPPED_HEAD");
      } finally { await lock.query("ROLLBACK"); lock.release(); }
      receipts.length = 0;
      await activate();
      assert((await stateOf(transient.intentId)).status === "COMPLETED" && (await stateOf(good.intentId)).status === "COMPLETED" &&
        isDeepStrictEqual(receipts.filter((r) => r.status === "intent_promoted").map((r) =>
          (r.result as { receipt: { intentId: string } }).receipt.intentId), [transient.intentId, good.intentId]) &&
        receipts.at(-1)?.status === "complete" && receipts.at(-1)?.pending === 0, "ATLAS_QUEUE_TRANSIENT_NOT_RETRIED");
      context.checks.push("atlas_queue_admin_failure_receipt_survives_transient_stop_then_retries_exact_head");
    },
    question_refiled: async () => {
      const question = "Does zentarine change the invented early sleep measure?";
      const first = await accept(question);
      await assertPromoted(first.intentId);
      const before = await questionOf(first.publicNumber);
      const down = await withdraw(first.publicNumber, 1);
      const erased = await erase(first.publicNumber, 2, "all_versions");
      await assertPromoted(down.intentId);
      await assertPromoted(erased.intentId);
      const marker = await questionOf(first.publicNumber);
      assert(marker.question_id === before.question_id && marker.normalized_question === ATLAS_ERASED &&
        (await questionRows(question)).length === 0, "ATLAS_QUESTION_NOT_ERASED");
      const second = await accept(question);
      // Old writer fails here with CANONICAL_UNIQUE_CONFLICT on the still-present erased question UUID.
      await assertPromoted(second.intentId);
      const fresh = await questionOf(second.publicNumber);
      const stillErased = await questionOf(first.publicNumber);
      assert(fresh.question_id !== before.question_id && fresh.topic_id === before.topic_id &&
        fresh.normalized_question === question && isDeepStrictEqual(stillErased, marker) &&
        isDeepStrictEqual(await questionRows(question), [fresh.question_id]),
        "ATLAS_REFILED_QUESTION_NOT_SEPARATE");
      const links = await admin.query(`SELECT 1 FROM ${schema}.atlas_finding_links
        WHERE from_finding_id = ANY($1::uuid[]) AND to_finding_id = ANY($1::uuid[])`,
        [[before.finding_id, fresh.finding_id]]);
      const edges = await admin.query(`SELECT 1 FROM ${schema}.claim_edges edge
        JOIN ${schema}.claim_versions origin ON origin.version_id = edge.from_claim_version_id
        JOIN ${schema}.claim_versions target ON target.version_id = edge.to_claim_version_id
        WHERE origin.claim_id = ANY($1::uuid[]) AND target.claim_id = ANY($1::uuid[])`,
        [[before.claim_id, fresh.claim_id]]);
      assert(links.rowCount === 0 && edges.rowCount === 0, "ATLAS_REFILED_QUESTION_LINKED_TO_ERASURE");
      assert(before.question_id === deterministicUuid(`askrigor:atlas-question:${first.publicNumber}`) &&
        fresh.question_id === deterministicUuid(`askrigor:atlas-question:${second.publicNumber}`) &&
        fresh.question_id !== deterministicUuid(`askrigor:atlas-question:${fresh.topic_id}:${question}`),
        "ATLAS_QUESTION_ID_STILL_FINGERPRINTS_TEXT");
      context.checks.push("atlas_after_all_versions_erased_same_question_is_stored_separately_without_text_derived_id");
    },
    question_shared: async () => {
      const question = "Does zentarine change the invented shared balance measure?";
      const a = await accept(question), b = await accept(question);
      assert((await stateOf(a.intentId)).status === "PENDING" && (await stateOf(b.intentId)).status === "PENDING" &&
        (await questionRows(question)).length === 0, "ATLAS_QUESTION_SHARED_NOT_BOTH_PENDING");
      // Both wait in a single real admin activation, which drains the queue.
      const { promoteAtlasFindings } = await import("../apps/research-mcp/src/living-evidence-admin.js");
      const config = { ...options, ssl: false as const, connectionTimeoutMillis: 5000,
        queryTimeoutMillis: 30_000, statementTimeoutMillis: 30_000 };
      await promoteAtlasFindings(config, {
        queue: { runner: { promoteNext: () => runner.promoteNext(), close: async () => undefined },
          countPending: () => promotions.countPending() },
        receipt: () => undefined,
      });
      const aRow = await questionOf(a.publicNumber), bRow = await questionOf(b.publicNumber);
      assert((await stateOf(a.intentId)).status === "COMPLETED" && (await stateOf(b.intentId)).status === "COMPLETED" &&
        aRow.question_id === bRow.question_id && isDeepStrictEqual(await questionRows(question), [aRow.question_id]),
        "ATLAS_QUESTION_NOT_SHARED_IN_ONE_RUN");
      const c = await accept(question);
      await assertPromoted(c.intentId);
      assert((await questionOf(c.publicNumber)).question_id === aRow.question_id &&
        isDeepStrictEqual(await questionRows(question), [aRow.question_id]), "ATLAS_QUESTION_NOT_SHARED_LATER");
      const down = await withdraw(a.publicNumber, 1);
      const erased = await erase(a.publicNumber, 2, "all_versions");
      await assertPromoted(down.intentId);
      await assertPromoted(erased.intentId);
      assert(isDeepStrictEqual(await questionOf(a.publicNumber), aRow) &&
        isDeepStrictEqual(await questionOf(b.publicNumber), bRow) &&
        (await questionOf(c.publicNumber)).question_id === aRow.question_id &&
        isDeepStrictEqual(await questionRows(question), [aRow.question_id]),
        "ATLAS_SHARED_QUESTION_ERASED");
      const state = await reader.readAtlasState({ publicNumbers: [a.publicNumber] });
      assert(state.findings.find(({ publicNumber }) => publicNumber === a.publicNumber)!.versions.every(({ erased }) => erased),
        "ATLAS_SHARED_FINDING_NOT_ERASED");
      context.checks.push("atlas_same_question_shared_in_one_run_and_later_and_kept_when_one_finding_erased");
    },
    question_retry: async () => {
      const question = "Does zentarine change the invented retry measure?";
      const next = await accept(question);
      // The question and claim are inserted before this finding insert. Record the actual proposed question UUID in
      // a synthetic SQLSTATE detail, then abort the transaction and confirm the same UUID after retry.
      await admin.query(`CREATE FUNCTION ${schema}.w61_question_retry() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN IF NEW.public_number = '${next.publicNumber}' THEN
          RAISE EXCEPTION USING ERRCODE = '40001', MESSAGE = 'synthetic retry',
            DETAIL = (SELECT question_id::text FROM ${schema}.claims WHERE claim_id = NEW.claim_id);
          END IF; RETURN NEW; END; $$;
        CREATE TRIGGER w61_question_retry BEFORE INSERT ON ${schema}.atlas_findings
          FOR EACH ROW EXECUTE FUNCTION ${schema}.w61_question_retry()`);
      let attempted: string | undefined;
      try {
        try { await runner.promoteNext(); }
        catch (error) {
          if (!isPgCode(error, "40001") || typeof error !== "object" || error === null ||
              !("detail" in error) || typeof error.detail !== "string") throw error;
          attempted = error.detail;
        }
        assert(attempted !== undefined && (await stateOf(next.intentId)).status === "PENDING" &&
          !(await canonical(next.intentId)) && (await questionRows(question)).length === 0 &&
          (await admin.query(`SELECT 1 FROM ${schema}.claims WHERE claim_id = $1`,
            [deterministicUuid(`askrigor:atlas-claim:${next.publicNumber}`)])).rowCount === 0,
          "ATLAS_QUESTION_RETRY_NOT_ROLLED_BACK");
      } finally {
        await admin.query(`DROP TRIGGER w61_question_retry ON ${schema}.atlas_findings;
          DROP FUNCTION ${schema}.w61_question_retry()`);
      }
      await assertPromoted(next.intentId);
      const actual = await questionOf(next.publicNumber);
      assert(actual.question_id === attempted && isDeepStrictEqual(await questionRows(question), [attempted]),
        "ATLAS_QUESTION_RETRY_CHANGED_ID");
      context.checks.push("atlas_question_id_survives_retry_of_a_partially_written_transaction");
    },
    not_null: async () => {
      const broken = await accept(), good = await accept();
      // A real not-null constraint rejection during the canonical write, after earlier canonical inserts.
      await admin.query(`CREATE FUNCTION ${schema}.w56_bad_value() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN IF NEW.public_number = '${broken.publicNumber}' THEN NEW.public_number := NULL; END IF;
        RETURN NEW; END; $$;
        CREATE TRIGGER w56_bad_value BEFORE INSERT ON ${schema}.atlas_findings
          FOR EACH ROW EXECUTE FUNCTION ${schema}.w56_bad_value()`);
      try {
        await expectPgCode(() => runner.promoteNext(), "23502");
        assert((await stateOf(broken.intentId)).status === "PENDING" &&
          (await stateOf(good.intentId)).status === "PENDING" && !(await canonical(broken.intentId)),
          "ATLAS_QUEUE_NOT_NULL_MUST_WAIT");
      } finally { await admin.query(`DROP TRIGGER w56_bad_value ON ${schema}.atlas_findings;
        DROP FUNCTION ${schema}.w56_bad_value()`); }
      await assertPromoted(broken.intentId);
      await assertPromoted(good.intentId);
      context.checks.push("atlas_queue_not_null_writer_fault_stays_pending_and_retries");
    },
  };
  try {
    if (only !== undefined) {
      if (cases[only] === undefined) throw new Error("UNKNOWN_ATLAS_QUEUE_TEST");
      await cases[only]();
    } else for (const test of Object.values(cases)) await test();
  } finally {
    await Promise.allSettled([review.close(), runner.close(), reader.close()]);
    await admin.query(`DROP SCHEMA ${schema} CASCADE`);
    await admin.end();
  }
}

/** The owner's Atlas decisions through the review role, and the runner's canonical writes. */
async function verifyAtlasPlacementAdapters(context: {
  reviewUrl: string;
  readerUrl: string;
  schema: string;
  checks: string[];
  at: string;
}): Promise<void> {
  const { reviewUrl, readerUrl, schema, checks, at } = context;
  const placements = new PostgresAtlasPlacementStore({ connectionString: reviewUrl, schema });
  const pages = new PostgresAtlasPageSource({ connectionString: readerUrl, schema });
  const home = { itemNumber: "P-9201", categoryKey: "health", subcategoryKey: "vaccines" };
  const other = { itemNumber: "R-9202", categoryKey: "health", subcategoryKey: "sleep" };
  const alsoIn = [{ categoryKey: "health", subcategoryKey: "cancer" },
    { categoryKey: "society-and-history", subcategoryKey: "society-and-history" }];
  const items = [home.itemNumber, other.itemNumber];
  try {
    assert(await placements.setPlacements([{ ...home, alsoIn }, other], at) === 2, "ATLAS_PLACEMENT_ADAPTER_WRITE");
    const written = (await placements.listPlacements()).filter(({ itemNumber }) => items.includes(itemNumber));
    assert(isDeepStrictEqual(written, [{ ...home, placedAt: at, alsoIn }, { ...other, placedAt: at }]),
      "ATLAS_PLACEMENT_ADAPTER_LIST");
    await pages.read(async (reads) => {
      assert(isDeepStrictEqual(await reads.listPlacements({ alsoIn: true, items: [home.itemNumber] }), [{ ...home, alsoIn }]),
        "ATLAS_PLACEMENT_PAGE_ADAPTER_FILTERED_SECONDARIES");
      assert(isDeepStrictEqual(await reads.listPlacements({ alsoIn: false, items }), [home, other]),
        "ATLAS_PLACEMENT_PAGE_ADAPTER_FILTERED_HOMES");
      assert(isDeepStrictEqual(await reads.listPlacements({ alsoIn: true, items: [] }), []),
        "ATLAS_PLACEMENT_PAGE_ADAPTER_EMPTY_FILTER");
    });
    await placements.setPlacements([home], at);
    assert(isDeepStrictEqual((await placements.listPlacements()).find(({ itemNumber }) => itemNumber === home.itemNumber),
      { ...home, placedAt: at, alsoIn }), "ATLAS_PLACEMENT_ADAPTER_OMISSION_PRESERVES_SECONDARIES");
    await placements.setPlacements([{ ...home, alsoIn: [] }], at);
    assert(isDeepStrictEqual(await pages.read((reads) => reads.listPlacements({ alsoIn: true, items: [home.itemNumber] })),
      [{ ...home, alsoIn: [] }]), "ATLAS_PLACEMENT_ADAPTER_EXPLICIT_CLEAR");
    assert(await placements.setPlacements(items.map((itemNumber) =>
      ({ itemNumber, categoryKey: null, subcategoryKey: null })), at) === 2, "ATLAS_PLACEMENT_ADAPTER_REMOVE");
    assert(!(await placements.listPlacements()).some(({ itemNumber }) => items.includes(itemNumber)),
      "ATLAS_PLACEMENT_ADAPTER_REMOVED_ITEMS");
    checks.push("atlas_placement_typescript_adapters_round_trip_through_review_and_reader_roles");
  } finally {
    await Promise.all([placements.close(), pages.close()]);
  }
}

export async function verifyAtlasStorage(context: {
  adminUrl: string;
  reviewUrl: string;
  readerUrl: string;
  schema: string;
  checks: string[];
}): Promise<void> {
  const { adminUrl, reviewUrl, readerUrl, schema, checks } = context;
  const admin = new Pool({ connectionString: adminUrl, max: 2 });
  const reviewPool = new Pool({ connectionString: reviewUrl, max: 1 });
  const review = new PostgresAtlasReviewStore({ connectionString: reviewUrl, schema });
  const reader = new PostgresAtlasReader({ connectionString: readerUrl, schema });
  let instant = Date.parse("2026-10-22T12:00:00.000Z");
  const tick = () => new Date(instant += 1_000).toISOString();
  const runner = new AtlasFindingPromotionRunner(
    new PostgresAtlasPromotionStore({ connectionString: adminUrl, schema }),
    { now: tick },
  );
  const writer = new PostgresAtlasWriter({ connectionString: adminUrl, schema }, { now: tick });
  let intentSequence = 0;
  const nextIntentId = () => deterministicUuid(`atlas-acceptance-intent:${schema}:${intentSequence++}`);
  const decide = (
    card: number,
    itemKind: AtlasCardItemKind,
    itemNumber: number,
    decision: AtlasCardDecision,
    payload: unknown,
    options: { reason?: string; rechecked?: string } = {},
  ) => {
    const prepared = payload === null ? null : prepareAtlasFindingIntent(payload);
    return review.decide({
      reviewerRole: "primary",
      cardNumber: card,
      itemKind,
      itemNumber,
      decision,
      cardSha256: atlasCardSha256(card),
      // Card 9006 models a decision stored before 0060 added the nullable digest.
      ...(decision === "accepted" && card !== 9006 ? { publicationSha256: atlasHex(`synthetic-publication-content:${card}`) } : {}),
      ownerReason: options.reason ?? null,
      decidedAt: tick(),
      intent: prepared === null ? null : { intentId: nextIntentId(), ...prepared },
      recheckedPublicNumber: options.rechecked ?? null,
    });
  };
  const record = (payload: unknown, retryOf: string | null = null) => {
    const prepared = prepareAtlasFindingIntent(payload);
    const intent = prepared.payload;
    if (intent.kind === "accept" || intent.kind === "recheck") throw new Error("ATLAS_ACCEPTANCE_RECORD_KIND");
    return review.recordIntent({
      intentId: nextIntentId(),
      intentKind: intent.kind,
      publicNumber: intent.publicNumber,
      payload: intent,
      payloadSha256: prepared.payloadSha256,
      ownerReason: null,
      createdAt: tick(),
      retryOfIntentId: retryOf,
    });
  };
  const promote = async (code: string) => {
    const run: AtlasFindingPromotionRun = await runner.promoteAccepted();
    if (run.failed.length !== 0 || run.result.status !== "promoted") throw new Error(`${code} ${JSON.stringify(run)}`);
    return run.result;
  };
  const label = async (publicNumber: string) => (await admin.query<{ label: string }>(
    `SELECT label FROM ${schema}.atlas_finding_current WHERE public_number = $1`,
    [publicNumber],
  )).rows[0]?.label;
  const versionsOf = async (publicNumber: string) => (await admin.query<{
    version_number: number;
    claim_version_id: string;
    status: string;
    supersedes_claim_version_id: string | null;
  }>(
    `SELECT version.version_number, version.claim_version_id, claimed.status, claimed.supersedes_claim_version_id
       FROM ${schema}.atlas_finding_versions version
       JOIN ${schema}.atlas_findings finding ON finding.finding_id = version.finding_id
       JOIN ${schema}.claim_versions claimed ON claimed.version_id = version.claim_version_id
      WHERE finding.public_number = $1
      ORDER BY version.version_number`,
    [publicNumber],
  )).rows;
  const changesOf = async (publicNumber: string) => (await admin.query<{
    change_kind: string;
    label_before: string | null;
    label_after: string;
    public_note: string | null;
    research_checked_on: string | null;
    claim_version_id: string | null;
  }>(
    `SELECT change.change_kind, change.label_before, change.label_after, change.public_note,
            to_char(change.research_checked_on, 'YYYY-MM-DD') AS research_checked_on, change.claim_version_id
       FROM ${schema}.atlas_finding_changes change
       JOIN ${schema}.atlas_findings finding ON finding.finding_id = change.finding_id
      WHERE finding.public_number = $1
      ORDER BY change.inserted_at, change.change_id`,
    [publicNumber],
  )).rows;
  const asRole = async <T>(role: string, work: (client: import("pg").PoolClient) => Promise<T>): Promise<T> => {
    const client = await admin.connect();
    try {
      await client.query("BEGIN");
      await client.query(`SET LOCAL ROLE ${role}`);
      await client.query(`SET LOCAL search_path TO ${schema}, public`);
      return await work(client);
    } finally {
      await client.query("ROLLBACK").catch(() => undefined);
      client.release();
    }
  };
  try {
    // An accepted finding with a verified basis is stored as checked, bound to its study by DOI.
    const numbersA = [{
      outcome: "relapse by 12 weeks", better: "fewer", option: "zentarine 20 mg", option_events: 18,
      option_total: 120, comparator: "placebo", comparator_events: 30, comparator_total: 120, follow_up: "12 weeks",
      nnt: 10, harms_none_found: true,
    }];
    const acceptA = atlasAccept({
      wording: "In two invented trials, zentarine 20 mg cut 12-week relapse from 30 of 120 to 18 of 120 adults.",
      bases: ["full_text_audit"],
      sources: [atlasSource("10.0000/synthetic-velmor-1", tick())],
      numbers: numbersA,
    });
    const decisionA = await decide(9001, "finding", 1, "accepted", acceptA);
    const findingA = decisionA.publicNumber!;
    assert(/^F-[1-9][0-9]{3,}$/u.test(findingA) && decisionA.intent?.status === "PENDING", "ATLAS_ACCEPT_NOT_QUEUED");
    const promotedA = await promote("ATLAS_ACCEPT_NOT_PROMOTED");
    assert(
      promotedA.receipt.writerReceipt.status === "inserted" && promotedA.receipt.publicNumber === findingA &&
        await label(findingA) === "checked",
      "ATLAS_ACCEPTED_FINDING_NOT_CHECKED",
    );
    const boundA = await admin.query<{ polarity: string; extraction_type: string; access_status: string }>(
      `SELECT binding.polarity, binding.extraction_type, source.access_status
         FROM ${schema}.evidence_bindings binding
         JOIN ${schema}.source_versions source ON source.version_id = binding.source_version_id
         JOIN ${schema}.atlas_finding_versions version ON version.claim_version_id = binding.claim_version_id
         JOIN ${schema}.atlas_findings finding ON finding.finding_id = version.finding_id
        WHERE finding.public_number = $1`,
      [findingA],
    );
    assert(
      boundA.rows.length === 1 && boundA.rows[0]!.polarity === "supports" &&
        boundA.rows[0]!.extraction_type === "authored_synthesis" && boundA.rows[0]!.access_status === "metadata_only",
      "ATLAS_ACCEPTED_SOURCE_NOT_BOUND",
    );
    const replayedDecision = await decide(9001, "finding", 1, "accepted", acceptA);
    assert(
      replayedDecision.publicNumber === findingA && replayedDecision.intentId === decisionA.intentId,
      "ATLAS_DECISION_REPLAY_CHANGED",
    );
    checks.push("atlas_accept_queues_a_hash_bound_intent_and_the_runner_writes_a_checked_finding_bound_to_its_study");

    // A finding without a verified basis, and a card's open lead, are stored as leads (3b).
    const acceptB = atlasAccept({
      wording: "An invented case series reported fewer relapses on zentarine.",
      bases: [],
      sources: [atlasSource("10.0000/synthetic-velmor-2", tick())],
      entry: "unverified_finding",
    });
    const findingB = (await decide(9001, "finding", 2, "accepted_as_lead", acceptB)).publicNumber!;
    await promote("ATLAS_LEAD_NOT_PROMOTED");
    const acceptC = atlasAccept({
      wording: "Whether zentarine helps children with Velmor syndrome is untested.",
      bases: [],
      sources: [],
      entry: "open_lead",
    });
    const findingC = (await decide(9001, "open_lead", 1, "accepted_as_lead", acceptC)).publicNumber!;
    await promote("ATLAS_OPEN_LEAD_NOT_PROMOTED");
    assert(await label(findingB) === "lead" && await label(findingC) === "lead", "ATLAS_LEADS_NOT_LABELED_LEAD");
    checks.push("atlas_leads_from_an_unverified_finding_and_an_open_lead_are_stored_as_leads");

    // A second card contradicts the first finding at a lower dose; the owner links them and both turn contested.
    const acceptD = atlasAccept({
      wording: "At 5 mg, zentarine did not reduce 12-week relapse in an invented trial of adults.",
      bases: ["full_text_audit"],
      sources: [atlasSource("10.0000/synthetic-velmor-3", tick())],
    });
    const findingD = (await decide(9002, "finding", 1, "accepted", acceptD)).publicNumber!;
    await promote("ATLAS_SECOND_FINDING_NOT_PROMOTED");
    await record({
      schema: "askrigor.atlas-finding-intent.v1", kind: "link", publicNumber: findingD, relation: "contradicts",
      toPublicNumber: findingA, disagreement: "dose", rationale: "The two invented trials disagree at different doses.",
      decidedWith: ATLAS_DECIDED_WITH,
    });
    await promote("ATLAS_CONTRADICTS_LINK_NOT_PROMOTED");
    assert(await label(findingA) === "contested" && await label(findingD) === "contested", "ATLAS_NOT_CONTESTED");
    checks.push("atlas_contradicts_link_makes_both_findings_contested");

    // A correction with a dated note, then a wording fix: versions 2 and 3 in one line, the label kept.
    await record(atlasRevise(findingA, 1, "corrected",
      "In two invented trials, zentarine 20 mg cut 12-week relapse from 30 of 120 to 19 of 120 adults.",
      "The second trial's relapse count was 19, not 18.", tick()));
    await promote("ATLAS_CORRECTION_NOT_PROMOTED");
    await record(atlasRevise(findingA, 2, "edited",
      "In two invented trials, zentarine 20 mg cut relapse by week 12 from 30 of 120 to 19 of 120 adults.", null, tick()));
    await promote("ATLAS_WORDING_FIX_NOT_PROMOTED");
    const chainA = await versionsOf(findingA);
    const changesA = await changesOf(findingA);
    assert(
      chainA.length === 3 && chainA[0]!.supersedes_claim_version_id === null &&
        chainA[1]!.supersedes_claim_version_id === chainA[0]!.claim_version_id &&
        chainA[2]!.supersedes_claim_version_id === chainA[1]!.claim_version_id &&
        changesA.map(({ change_kind: kind }) => kind).join() === "accepted,relabeled,corrected,edited" &&
        changesA[2]!.public_note === "The second trial's relapse count was 19, not 18." &&
        await label(findingA) === "contested",
      "ATLAS_CORRECTION_CHAIN_MISMATCH",
    );
    checks.push("atlas_correction_chain_writes_versions_two_and_three_with_a_dated_note_and_keeps_the_label");

    // A checked finding replaces the earlier lead, which turns superseded with a status-only version.
    const acceptF = atlasAccept({
      wording: "In a larger invented trial, zentarine 20 mg cut relapse in adults over 24 weeks.",
      bases: ["full_text_audit"],
      sources: [atlasSource("10.0000/synthetic-velmor-5", tick())],
    });
    const findingF = (await decide(9003, "finding", 1, "accepted", acceptF)).publicNumber!;
    await promote("ATLAS_REPLACING_FINDING_NOT_PROMOTED");
    await record({
      schema: "askrigor.atlas-finding-intent.v1", kind: "link", publicNumber: findingF, relation: "replaces",
      toPublicNumber: findingB, disagreement: null, rationale: "The larger trial replaces the earlier case series.",
      decidedWith: ATLAS_DECIDED_WITH,
    });
    await promote("ATLAS_REPLACES_LINK_NOT_PROMOTED");
    const chainB = await versionsOf(findingB);
    assert(
      await label(findingB) === "superseded" && chainB.length === 2 && chainB[1]!.status === "superseded" &&
        await label(findingF) === "checked",
      "ATLAS_LEAD_NOT_SUPERSEDED",
    );
    checks.push("atlas_replaces_link_supersedes_the_older_lead_with_a_status_only_version");

    // Withdrawing one side of the contradiction returns the other to checked.
    await record({
      schema: "askrigor.atlas-finding-intent.v1", kind: "withdraw", publicNumber: findingD, version: 1,
      note: "The invented 5 mg trial was a duplicate report.", decidedWith: ATLAS_DECIDED_WITH,
    });
    await promote("ATLAS_WITHDRAWAL_NOT_PROMOTED");
    const chainD = await versionsOf(findingD);
    const relabeledA = (await changesOf(findingA)).at(-1)!;
    assert(
      await label(findingD) === "withdrawn" && chainD.at(-1)!.status === "invalidated" &&
        await label(findingA) === "checked" && relabeledA.change_kind === "relabeled" &&
        relabeledA.label_before === "contested" && relabeledA.label_after === "checked",
      "ATLAS_WITHDRAWAL_DID_NOT_RELABEL",
    );
    checks.push("atlas_withdrawal_invalidates_the_finding_and_returns_its_contradiction_partner_to_checked");

    // An exact re-check that brings a verified basis relabels the open lead to checked.
    await decide(9004, "finding", 1, "rechecked", {
      schema: "askrigor.atlas-finding-intent.v1", kind: "recheck", publicNumber: findingC,
      cardWordingKey: acceptC.wordingKeys.card, verifiedBases: ["full_text_audit"],
      sources: [atlasSource("10.0000/synthetic-velmor-6", tick())], researchCheckedOn: "2026-10-22",
      madeWith: ATLAS_MADE_WITH,
    }, { rechecked: findingC });
    await promote("ATLAS_RECHECK_NOT_PROMOTED");
    const recheckC = (await changesOf(findingC)).at(-1)!;
    assert(
      await label(findingC) === "checked" && recheckC.change_kind === "rechecked" &&
        recheckC.research_checked_on === "2026-10-22" && recheckC.claim_version_id !== null &&
        recheckC.label_before === "lead",
      "ATLAS_RECHECK_DID_NOT_RELABEL_THE_LEAD",
    );
    checks.push("atlas_exact_recheck_with_a_verified_basis_relabels_a_lead_to_checked");

    // A stale version, an identifier conflict and the missing finding it leaves each end FAILED with its code, and the
    // next intent promotes in the same activation.
    const familyOne = deterministicUuid(`atlas-acceptance-conflict-one:${schema}`);
    const familyTwo = deterministicUuid(`atlas-acceptance-conflict-two:${schema}`);
    await admin.query(
      `INSERT INTO ${schema}.source_families (family_id, source_kind, identity_hash, display_title)
       VALUES ($1, 'study', $2, 'Synthetic conflict one'), ($3, 'study', $4, 'Synthetic conflict two')`,
      [familyOne, atlasHex(`conflict-one:${schema}`), familyTwo, atlasHex(`conflict-two:${schema}`)],
    );
    await admin.query(
      `INSERT INTO ${schema}.source_identifiers (family_id, scheme, canonical_value)
       VALUES ($1, 'doi', '10.0000/synthetic-conflict-one'), ($2, 'pmid', '990001')`,
      [familyOne, familyTwo],
    );
    const stale = await record(atlasRevise(findingA, 1, "edited", "A stale edit of the first version.", null, tick()));
    const conflictWording = "In an invented crossover trial, zentarine 20 mg cut relapse in adults.";
    const conflicting = await decide(9005, "finding", 1, "accepted", atlasAccept({
      wording: conflictWording,
      bases: ["full_text_audit"],
      sources: [{
        ...atlasSource("10.0000/synthetic-conflict-one", tick()),
        identifiers: [{ scheme: "doi", value: "10.0000/synthetic-conflict-one" }, { scheme: "pmid", value: "990001" }],
      }],
    }));
    const missing = await record({
      schema: "askrigor.atlas-finding-intent.v1", kind: "withdraw", publicNumber: conflicting.publicNumber!, version: 1,
      note: "Withdrawn before it was written.", decidedWith: ATLAS_DECIDED_WITH,
    });
    const sameAs = await record({
      schema: "askrigor.atlas-finding-intent.v1", kind: "link", publicNumber: findingF, relation: "same_as",
      toPublicNumber: findingA, disagreement: null, rationale: "Both report the 20 mg effect on relapse.",
      decidedWith: ATLAS_DECIDED_WITH,
    });
    const moved = await runner.promoteAccepted();
    assert(
      moved.failed.map(({ intentId, failureCode }) => `${intentId}:${failureCode}`).join() === [
        `${stale.intentId}:ATLAS_VERSION_STALE`,
        `${conflicting.intentId}:SOURCE_IDENTIFIER_CONFLICT`,
        `${missing.intentId}:ATLAS_FINDING_MISSING`,
        `${sameAs.intentId}:ATLAS_VERSION_STALE`,
      ].join() && moved.result.status === "no_pending_promotion",
      `ATLAS_FAILURE_CODES_MISMATCH ${JSON.stringify(moved)}`,
    );
    const unwritten = await admin.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM ${schema}.atlas_intent_applications WHERE intent_id = ANY($1::uuid[])`,
      [[stale.intentId, conflicting.intentId!, missing.intentId, sameAs.intentId]],
    );
    const shown = await review.inspectIntents(null);
    assert(
      unwritten.rows[0]?.count === 0 &&
        shown.some(({ intentId, failureCode }) => intentId === missing.intentId && failureCode === "ATLAS_FINDING_MISSING"),
      "ATLAS_FAILED_INTENT_WROTE_ROWS_OR_IS_HIDDEN",
    );
    // The link on the stale edit's finding is refused as dependent, but a new decision after the failure goes ahead.
    const retriedLink = await record(sameAs.payload, sameAs.intentId);
    assert((await promote("ATLAS_REVIEWED_LINK_AFTER_FAILURE")).receipt.intentId === retriedLink.intentId,
      "ATLAS_REVIEWED_LINK_AFTER_FAILURE_WRONG_INTENT");
    checks.push("atlas_stale_version_missing_finding_identifier_conflict_and_dependency_fail_and_fresh_link_promotes");

    // The failed accept is retried under its number, with a source that does not conflict.
    const retried = await decide(9005, "finding", 1, "accepted", atlasAccept({
      wording: conflictWording,
      bases: ["full_text_audit"],
      sources: [atlasSource("10.0000/synthetic-velmor-7", tick())],
    }));
    assert(
      retried.publicNumber === conflicting.publicNumber && retried.intentId !== conflicting.intentId &&
        retried.intent?.retryOfIntentId === conflicting.intentId,
      "ATLAS_RETRY_NOT_UNDER_ITS_NUMBER",
    );
    await promote("ATLAS_RETRY_NOT_PROMOTED");
    assert(await label(retried.publicNumber!) === "checked", "ATLAS_RETRIED_FINDING_NOT_CHECKED");
    checks.push("atlas_a_failed_accept_is_retried_under_its_number");

    // The writer commits but the receipt does not (a crash between them): the next run completes it by replay.
    const decisionJ = await decide(9006, "finding", 1, "accepted", atlasAccept({
      wording: "An invented registry search found no relapse data for zentarine beyond 24 weeks.",
      bases: ["bounded_absence"],
      sources: [atlasSource("10.0000/synthetic-velmor-8", tick())],
    }));
    const [storedJ] = await review.inspectIntents([decisionJ.publicNumber!]) as AtlasIntentView[];
    const intentJ = {
      intentId: storedJ!.intentId,
      intentKind: storedJ!.intentKind,
      publicNumber: storedJ!.publicNumber,
      payload: storedJ!.payload,
      payloadSha256: storedJ!.payloadSha256,
      createdAt: storedJ!.createdAt,
    };
    const direct = await writer.contributeAtlasFinding(intentJ);
    const pendingJ = (await review.inspectIntents([decisionJ.publicNumber!]))[0];
    const replayed = await promote("ATLAS_REPLAY_NOT_PROMOTED");
    assert(
      direct.status === "inserted" && pendingJ?.status === "PENDING" &&
        replayed.receipt.writerReceipt.status === "idempotent_replay" &&
        JSON.stringify({ ...direct, status: null }) === JSON.stringify({ ...replayed.receipt.writerReceipt, status: null }) &&
        (await writer.contributeAtlasFinding(intentJ)).status === "idempotent_replay",
      "ATLAS_REPLAY_DID_NOT_COMPLETE_THE_INTENT",
    );
    checks.push("atlas_writer_commit_before_the_receipt_is_completed_by_idempotent_replay");

    // An accept under a number already written is refused with its code, from the writer's own read, writing nothing.
    const rewrite = prepareAtlasFindingIntent(atlasAccept({
      wording: "A second accept under a number already written.",
      bases: ["full_text_audit"],
      sources: [atlasSource("10.0000/synthetic-velmor-9", tick())],
    }));
    const rewriteIntentId = deterministicUuid(`atlas-acceptance-rewrite:${schema}`);
    const refusal = await writer.contributeAtlasFinding({
      intentId: rewriteIntentId, intentKind: "accept", publicNumber: findingA, payload: rewrite.payload,
      payloadSha256: rewrite.payloadSha256, createdAt: tick(),
    }).then(() => "written", (error: unknown) => error instanceof AtlasWriteConflict ? error.code : String(error));
    const rewritten = await admin.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM ${schema}.atlas_intent_applications WHERE intent_id = $1`,
      [rewriteIntentId],
    );
    assert(
      refusal === "ATLAS_FINDING_ALREADY_WRITTEN" && rewritten.rows[0]?.count === 0,
      `ATLAS_WRITTEN_NUMBER_NOT_REFUSED ${refusal}`,
    );
    checks.push("atlas_an_accept_under_a_written_number_is_refused_with_its_code");

    // The contribution runner never selects an Atlas intent; the Atlas runner then withdraws the link.
    const unlink = await record({
      schema: "askrigor.atlas-finding-intent.v1", kind: "unlink", publicNumber: findingF, relation: "same_as",
      toPublicNumber: findingA, note: "They report different follow-up periods.", decidedWith: ATLAS_DECIDED_WITH,
    });
    const contributionWriter = new PostgresEvidenceRepository({ connectionString: adminUrl, schema });
    const contributionRunner = new PostgresResearchContributionPromotionRunner(
      { connectionString: adminUrl, schema },
      contributionWriter,
      { now: tick },
    );
    try {
      while ((await contributionRunner.promoteAccepted()).result.status === "promoted") { /* drain */ }
      assert(
        (await contributionRunner.promoteAccepted()).result.status === "no_pending_promotion",
        "CONTRIBUTION_RUNNER_FOUND_WORK",
      );
    } finally {
      await Promise.allSettled([contributionRunner.close(), contributionWriter.close()]);
    }
    const untouched = (await review.inspectIntents([findingF])).find(({ intentId }) => intentId === unlink.intentId);
    assert(untouched?.status === "PENDING", "ATLAS_INTENT_TOUCHED_BY_THE_CONTRIBUTION_RUNNER");
    await promote("ATLAS_UNLINK_NOT_PROMOTED");
    const withdrawnLinks = await admin.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM ${schema}.atlas_finding_link_withdrawals`,
    );
    assert(withdrawnLinks.rows[0]?.count === 1, "ATLAS_LINK_NOT_WITHDRAWN");
    checks.push("the_contribution_runner_never_selects_an_atlas_intent_and_the_atlas_runner_withdraws_the_link");

    // Conflicting decisions are refused; a card is forgotten, its decisions with it, and the findings stay.
    await expectAtlasReviewCode(
      () => decide(9001, "finding", 1, "rejected", null, { reason: "A different decision." }),
      "DECISION_CONFLICT",
    );
    const rejected = await decide(9002, "finding", 2, "rejected", null, { reason: "Not general enough." });
    assert(rejected.publicNumber === null && rejected.intent === null, "ATLAS_REJECTION_QUEUED_AN_INTENT");
    await expectAtlasReviewCode(() => decide(9007, "finding", 1, "rechecked", {
      schema: "askrigor.atlas-finding-intent.v1", kind: "recheck", publicNumber: "F-9999",
      cardWordingKey: atlasHex("nothing"), verifiedBases: [], sources: [], researchCheckedOn: "2026-10-22",
      madeWith: ATLAS_MADE_WITH,
    }, { rechecked: "F-9999" }), "FINDING_NOT_FOUND");
    // Every row the Atlas and the canonical store hold, by table: forgetting a card deletes its decision rows only.
    const everyCount = async () => (await admin.query<Record<string, number>>(
      `SELECT ${[
        ...ATLAS_CANONICAL_TABLES, "atlas_finding_intents", "atlas_card_decisions", "research_runs", "topics",
        "questions", "claims", "claim_versions", "claim_edges", "evidence_bindings", "repository_events",
      ].map((table) => `(SELECT count(*)::int FROM ${schema}.${table}) AS ${table}`).join(", ")}`,
    )).rows[0]!;
    const withoutDecisions = (counts: Record<string, number>) => JSON.stringify({ ...counts, atlas_card_decisions: null });
    const countsBefore = await everyCount();
    const intentsBefore = (await admin.query<{ rows: string }>(
      `SELECT coalesce(json_agg(row_to_json(stored) ORDER BY stored.queue_position), '[]'::json)::text AS rows
         FROM ${schema}.atlas_finding_intents stored`,
    )).rows[0]!.rows;
    const forgotten = await reviewPool.query<{
      item_kind: string;
      item_number: number;
      public_number: string | null;
      public_number_named_elsewhere: boolean;
    }>(`SELECT * FROM ${schema}.forget_atlas_cards(ARRAY[9001], $1::timestamptz)`, [tick()]);
    const named = new Map(forgotten.rows.map((row) => [row.public_number, row.public_number_named_elsewhere]));
    const countsAfter = await everyCount();
    const intentsAfter = (await admin.query<{ rows: string }>(
      `SELECT coalesce(json_agg(row_to_json(stored) ORDER BY stored.queue_position), '[]'::json)::text AS rows
         FROM ${schema}.atlas_finding_intents stored`,
    )).rows[0]!.rows;
    assert(
      forgotten.rows.length === 3 && named.get(findingA) === false && named.get(findingB) === false &&
        named.get(findingC) === true && (await review.inspectCards([9001])).length === 0 &&
        countsAfter.atlas_card_decisions === countsBefore.atlas_card_decisions! - 3 &&
        withoutDecisions(countsAfter) === withoutDecisions(countsBefore) && intentsAfter === intentsBefore,
      "ATLAS_FORGET_MISMATCH",
    );
    // Through the review store, as forget_card calls it (decision 7): the rejected item's row and its private reason go
    // too; an empty list or a card number below 1 is refused.
    const viaStore = await review.forgetCards([9002], tick());
    assert(
      viaStore.map(({ itemNumber, decision, publicNumber, publicNumberNamedElsewhere }) =>
        `${itemNumber}:${decision}:${publicNumber}:${publicNumberNamedElsewhere}`).join() ===
        `1:accepted:${findingD}:false,2:rejected:null:false` &&
        (await review.inspectCards([9002])).length === 0,
      "ATLAS_FORGET_THROUGH_THE_STORE_MISMATCH",
    );
    await expectAtlasReviewCode(() => review.forgetCards([], tick()), "INPUT_INVALID");
    await expectAtlasReviewCode(() => review.forgetCards([0], tick()), "INPUT_INVALID");
    checks.push("atlas_conflicting_decisions_are_refused_and_forgetting_a_card_deletes_its_decision_rows_and_nothing_else");

    // Wording changes only through erase_atlas_wording, for the version a redaction row names, and only to the marker.
    const chain = await versionsOf(findingA);
    const versionOne = chain[0]!.claim_version_id;
    const versionTwo = chain[1]!.claim_version_id;
    const findingIdA = (await admin.query<{ finding_id: string; created_by_run_id: string }>(
      `SELECT finding_id, created_by_run_id FROM ${schema}.atlas_findings WHERE public_number = $1`,
      [findingA],
    )).rows[0]!;
    await expectMessage(() => admin.query(
      `UPDATE ${schema}.claim_versions SET normalized_assertion = '${ATLAS_ERASED}' WHERE version_id = $1`,
      [versionTwo],
    ), "APPEND_ONLY_TABLE");
    const redactionId = deterministicUuid(`atlas-acceptance-redaction:${schema}`);
    await admin.query(
      `INSERT INTO ${schema}.atlas_redactions (redaction_id, finding_id, claim_version_id, reason_code, decided_at, run_id)
       VALUES ($1, $2, $3, 'could_identify_a_person', $4, $5)`,
      [redactionId, findingIdA.finding_id, versionTwo, tick(), findingIdA.created_by_run_id],
    );
    const underRedaction = async (sql: string, values: unknown[]) => {
      const client = await admin.connect();
      try {
        await client.query("BEGIN");
        await client.query("SELECT set_config('askrigor.atlas_erasing_redaction', $1, true)", [redactionId]);
        await client.query(sql, values);
      } finally {
        await client.query("ROLLBACK").catch(() => undefined);
        client.release();
      }
    };
    // A link that does not touch findingA (findingF replaces findingB), and findingA's question, which other findings
    // answer: neither may change under findingA's redaction.
    const foreignLink = (await admin.query<{ link_id: string }>(
      `SELECT link.link_id FROM ${schema}.atlas_finding_links link
         JOIN ${schema}.atlas_findings source ON source.finding_id = link.from_finding_id
        WHERE source.public_number = $1 AND link.relation = 'replaces'`,
      [findingF],
    )).rows[0]!.link_id;
    const linkOfA = (await admin.query<{ link_id: string }>(
      `SELECT link.link_id FROM ${schema}.atlas_finding_links link
        WHERE link.to_finding_id = $1 AND link.relation = 'contradicts'`,
      [findingIdA.finding_id],
    )).rows[0]!.link_id;
    const questionOfA = (await admin.query<{ question_id: string }>(
      `SELECT claim.question_id FROM ${schema}.atlas_findings finding
         JOIN ${schema}.claims claim ON claim.claim_id = finding.claim_id
        WHERE finding.finding_id = $1`,
      [findingIdA.finding_id],
    )).rows[0]!.question_id;
    // Without a redaction row in force, no wording changes at all, not even to the marker.
    for (const [sql, values] of [
      [`UPDATE ${schema}.atlas_finding_links SET rationale = '${ATLAS_ERASED}' WHERE link_id = $1`, [linkOfA]],
      [`UPDATE ${schema}.questions SET normalized_question = '${ATLAS_ERASED}' WHERE question_id = $1`, [questionOfA]],
      [`UPDATE ${schema}.atlas_finding_versions SET numbers = '[]'::jsonb WHERE claim_version_id = $1`, [versionTwo]],
    ] as const) {
      await expectMessage(() => admin.query(sql, [...values]), "APPEND_ONLY_TABLE");
    }
    for (const [sql, values] of [
      [`UPDATE ${schema}.claim_versions SET normalized_assertion = 'Another wording' WHERE version_id = $1`, [versionTwo]],
      [`UPDATE ${schema}.claim_versions SET status = 'invalidated' WHERE version_id = $1`, [versionTwo]],
      [`UPDATE ${schema}.claim_versions SET normalized_assertion = '${ATLAS_ERASED}' WHERE version_id = $1`, [versionOne]],
      [`UPDATE ${schema}.atlas_finding_versions SET certainty = 'low' WHERE claim_version_id = $1`, [versionTwo]],
      [`UPDATE ${schema}.atlas_finding_versions SET numbers = '[{"outcome":"${ATLAS_ERASED}"}]'::jsonb
         WHERE claim_version_id = $1`, [versionTwo]],
      [`UPDATE ${schema}.atlas_findings SET entry_kind = 'lead' WHERE finding_id = $1`, [findingIdA.finding_id]],
      [`UPDATE ${schema}.atlas_finding_links SET rationale = 'Another rationale' WHERE link_id = $1`, [linkOfA]],
      [`UPDATE ${schema}.atlas_finding_links SET disagreement = 'population' WHERE link_id = $1`, [linkOfA]],
      [`UPDATE ${schema}.atlas_finding_links SET rationale = '${ATLAS_ERASED}' WHERE link_id = $1`, [foreignLink]],
      [`UPDATE ${schema}.atlas_finding_link_withdrawals SET decided_at = decided_at + interval '1 second'
         WHERE link_id IN (SELECT link_id FROM ${schema}.atlas_finding_links WHERE to_finding_id = $1)`,
        [findingIdA.finding_id]],
      [`UPDATE ${schema}.questions SET normalized_question = '${ATLAS_ERASED}' WHERE question_id = $1`, [questionOfA]],
      [`UPDATE ${schema}.topics SET label = '${ATLAS_ERASED}'`, []],
      [`DELETE FROM ${schema}.claim_versions WHERE version_id = $1`, [versionTwo]],
    ] as const) {
      await expectMessage(() => underRedaction(sql, [...values]), "APPEND_ONLY_TABLE");
    }
    const wordingOf = async (versionId: string) => (await admin.query<{ claimed: Record<string, unknown>; atlas: Record<string, unknown>; notes: Array<string | null> }>(
      `SELECT row_to_json(claimed.*)::jsonb AS claimed, row_to_json(version.*)::jsonb AS atlas,
              (SELECT coalesce(jsonb_agg(change.public_note ORDER BY change.change_id), '[]'::jsonb)
                 FROM ${schema}.atlas_finding_changes change WHERE change.claim_version_id = $1) AS notes
         FROM ${schema}.claim_versions claimed
         JOIN ${schema}.atlas_finding_versions version ON version.claim_version_id = claimed.version_id
        WHERE claimed.version_id = $1`,
      [versionId],
    )).rows[0]!;
    const twoBefore = await wordingOf(versionTwo);
    const oneBefore = await wordingOf(versionOne);
    const linksOfA = async () => (await admin.query<{ relation: string; rationale: string; note: string | null }>(
      `SELECT link.relation, link.rationale, withdrawal.public_note AS note
         FROM ${schema}.atlas_finding_links link
         LEFT JOIN ${schema}.atlas_finding_link_withdrawals withdrawal ON withdrawal.link_id = link.link_id
        WHERE link.from_finding_id = $1 OR link.to_finding_id = $1
        ORDER BY link.relation`,
      [findingIdA.finding_id],
    )).rows;
    const questionText = async () => (await admin.query<{ text: string }>(
      `SELECT normalized_question AS text FROM ${schema}.questions WHERE question_id = $1`,
      [questionOfA],
    )).rows[0]!.text;
    const linksBefore = await linksOfA();
    const foreignBefore = (await admin.query<{ rationale: string }>(
      `SELECT rationale FROM ${schema}.atlas_finding_links WHERE link_id = $1`, [foreignLink])).rows[0]!.rationale;
    const erased = await admin.query<{ changed: number }>(
      `SELECT ${schema}.erase_atlas_wording($1) AS changed`,
      [redactionId],
    );
    const twoAfter = await wordingOf(versionTwo);
    const textColumns = ["normalized_assertion", "population"];
    const atlasTextColumns = ["usual_answer", "why_not_usual", "what_would_change_it", "who_else", "what_it_changes"];
    const without = (row: Record<string, unknown>, keys: string[]) =>
      JSON.stringify(Object.fromEntries(Object.entries(row).filter(([key]) => !keys.includes(key)).sort()));
    // Six rows: the version's claim and Atlas rows, the note of its correction, the rationale of findingA's two links
    // and the note of the one withdrawn. Its question stays: other findings answer it.
    assert(
      erased.rows[0]?.changed === 6 &&
        textColumns.every((column) => twoAfter.claimed[column] === ATLAS_ERASED) &&
        atlasTextColumns.every((column) => twoAfter.atlas[column] === ATLAS_ERASED) &&
        twoAfter.atlas.accepted_wording_key === "0".repeat(64) && twoAfter.atlas.card_wording_key === null &&
        twoAfter.notes.join() === ATLAS_ERASED &&
        without(twoAfter.claimed, textColumns) === without(twoBefore.claimed, textColumns) &&
        without(twoAfter.atlas, [...atlasTextColumns, "accepted_wording_key"]) ===
          without(twoBefore.atlas, [...atlasTextColumns, "accepted_wording_key"]) &&
        JSON.stringify(await wordingOf(versionOne)) === JSON.stringify(oneBefore) &&
        linksBefore.length === 2 && linksBefore.every(({ rationale }) => rationale !== ATLAS_ERASED) &&
        JSON.stringify(await linksOfA()) === JSON.stringify(linksBefore.map((link) => ({
          ...link, rationale: ATLAS_ERASED, note: link.note === null ? null : ATLAS_ERASED,
        }))) &&
        (await admin.query<{ rationale: string }>(`SELECT rationale FROM ${schema}.atlas_finding_links WHERE link_id = $1`,
          [foreignLink])).rows[0]!.rationale === foreignBefore &&
        await questionText() === ATLAS_QUESTION &&
        (await admin.query<{ changed: number }>(`SELECT ${schema}.erase_atlas_wording($1) AS changed`, [redactionId]))
          .rows[0]?.changed === 0,
      "ATLAS_ERASE_MISMATCH",
    );
    const guard = await admin.query<{ definition: string }>(
      `SELECT pg_get_functiondef('${schema}.reject_living_evidence_mutation()'::regprocedure) AS definition`,
    );
    assert(
      guard.rows[0]!.definition.includes("atlas_redaction_permits(TG_TABLE_NAME, to_jsonb(OLD), to_jsonb(NEW))"),
      "ATLAS_GUARD_BODY_LOST_ITS_REDACTION_BRANCH",
    );
    checks.push("atlas_wording_changes_only_through_erase_atlas_wording_for_what_a_redaction_row_covers");

    // Every canonical Atlas table refuses UPDATE and DELETE.
    for (const table of ATLAS_CANONICAL_TABLES) {
      const row = await admin.query<{ ctid: string }>(`SELECT ctid::text FROM ${schema}.${table} LIMIT 1`);
      assert(row.rows.length === 1, `ATLAS_TABLE_EMPTY ${table}`);
      await expectMessage(() => admin.query(
        `UPDATE ${schema}.${table} SET inserted_at = inserted_at WHERE ctid = $1::tid`,
        [row.rows[0]!.ctid],
      ), "APPEND_ONLY_TABLE");
      await expectMessage(() => admin.query(
        `DELETE FROM ${schema}.${table} WHERE ctid = $1::tid`,
        [row.rows[0]!.ctid],
      ), "APPEND_ONLY_TABLE");
    }
    checks.push("every_canonical_atlas_table_refuses_update_and_delete");

    // The review role executes the five Atlas functions, the six publication ones and the five moderation ones
    // (decision 171), the six held YouTube findings ones (owner answer 173) and the three contribution ones, and nothing
    // else; it reads and writes no table. The reader reads the Atlas and writes nothing.
    const executable = await admin.query<{ proname: string }>(
      `SELECT DISTINCT proc.proname FROM pg_proc proc
         JOIN pg_namespace namespace ON namespace.oid = proc.pronamespace
        WHERE namespace.nspname = $1 AND has_function_privilege('askrigor_research_review', proc.oid, 'EXECUTE')
        ORDER BY proc.proname`,
      [schema],
    );
    assert(
      executable.rows.map(({ proname }) => proname).join() ===
        [...ATLAS_REVIEW_FUNCTIONS, ...ATLAS_PUBLICATION_FUNCTIONS, ...ATLAS_MODERATION_FUNCTIONS,
          ...ATLAS_KEPT_FUNCTIONS, ...ATLAS_PLACEMENT_FUNCTIONS, ...ATLAS_TRADITION_FUNCTIONS, ...ATLAS_REPORT_REVIEW_FUNCTIONS, ...ATLAS_GLANCE_FUNCTIONS, ...ATLAS_REPORT_GLANCE_READER_FUNCTIONS,
          ...ATLAS_CHALLENGE_FUNCTIONS, ...ATLAS_SHOW_FUNCTIONS, ...ATLAS_PERSON_FUNCTIONS,
          ...CONTRIBUTION_REVIEW_FUNCTIONS, ...HELD_REVIEW_FUNCTIONS, ...DOSSIER_REVIEW_FUNCTIONS,
          ...ATLAS_NEWS_REVIEW_FUNCTIONS, ...DOSSIER_PUBLICATION_REVIEW_FUNCTIONS,
          "moderate_atlas_research_request", "moderate_atlas_research_request_progress",
          "pending_atlas_research_requests", "approve_atlas_research_request"].sort().join(),
      `ATLAS_REVIEW_ROLE_FUNCTIONS_MISMATCH ${executable.rows.map(({ proname }) => proname).join()}`,
    );
    const now = tick();
    await asRole("askrigor_research_review", async (client) => {
      await client.query("SELECT * FROM inspect_atlas_cards_with_role(ARRAY[9002])");
      await client.query("SELECT * FROM inspect_atlas_finding_intents(NULL)");
      await client.query(
        `SELECT * FROM decide_atlas_card_item_with_role(9010, 'finding', 1, 'rejected', $1, 'A role check.', $2::timestamptz,
           NULL, NULL, NULL, NULL, 'findings_only', NULL)`,
        [atlasCardSha256(9010), now],
      );
      const replay = await client.query(
        `SELECT reviewer_role FROM decide_atlas_card_item_with_role(9010, 'finding', 1, 'rejected', $1,
           'A role check.', $2::timestamptz, NULL, NULL, NULL, NULL, 'primary', NULL)`, [atlasCardSha256(9010), now],
      );
      assert(replay.rows[0]?.reviewer_role === "findings_only", "ATLAS_REPLAY_CHANGED_REVIEWER");
      await client.query("SELECT * FROM forget_atlas_cards(ARRAY[9010], $1::timestamptz)", [now]);
    });
    // Owner answer 229a (migration 0025): the review role sets, moves and removes placements and lists them; a
    // malformed entry changes nothing; the reader reads the table for the pages.
    await asRole("askrigor_research_review", async (client) => {
      const set = await client.query<{ changed: number }>(
        `SELECT set_atlas_placements('[{"item":"P-9001","category":"health","subcategory":"sleep"},` +
        `{"item":"F-9002","category":"health","subcategory":"eyes"}]'::jsonb, $1::timestamptz) AS changed`, [now]);
      assert(set.rows[0]?.changed === 2, "ATLAS_PLACEMENTS_NOT_SET");
      await client.query(`SELECT set_atlas_placements('[{"item":"F-9002","category":null,"subcategory":null}]'::jsonb,
        $1::timestamptz)`, [now]);
      const listed = await client.query<{ placement_item: string }>("SELECT * FROM inspect_atlas_placements()");
      assert(listed.rows.map(({ placement_item }) => placement_item).join() === "P-9001", "ATLAS_PLACEMENTS_NOT_LISTED");
      // In the same transaction (asRole rolls back), the reader sees the row the pages read.
      await client.query("SET LOCAL ROLE askrigor_reader");
      const read = await client.query<{ item_number: string }>("SELECT item_number FROM atlas_placements");
      assert(read.rows.map(({ item_number }) => item_number).join() === "P-9001", "ATLAS_PLACEMENTS_NOT_READABLE");
    });
    await expectMessage(() => asRole("askrigor_research_review", (client) => client.query(
      `SELECT set_atlas_placements('[{"item":"P-9001","category":"Health","subcategory":"sleep"}]'::jsonb, now())`,
    )), "ATLAS_PLACEMENT_INPUT_INVALID");
    checks.push("atlas_placements_set_by_the_review_role_and_read_by_the_reader");

    // Owner answer 453. Exercise both interfaces through their actual roles on the upgraded database.
    const home = { item: "P-9001", category: "health", subcategory: "vaccines" };
    const extra = [{ category: "health", subcategory: "cancer" },
      { category: "society-and-history", subcategory: "society-and-history" }];
    const writeAlsoIn = (client: import("pg").PoolClient, changes: object[]) =>
      client.query<{ changed: number }>(
        "SELECT set_atlas_placements_with_also_in($1::jsonb, now()) AS changed", [JSON.stringify(changes)]);
    const readAlsoIn = (client: import("pg").PoolClient) => client.query<{ item_number: string; subcategory_key: string;
      also_in: Array<{ categoryKey: string; subcategoryKey: string }> }>(
      "SELECT item_number, subcategory_key, also_in FROM atlas_placements_with_also_in WHERE item_number = 'P-9001'");
    await asRole("askrigor_reader", async (client) => {
      await expectMessage(() => writeAlsoIn(client, [home]), "permission denied");
    });
    await asRole("askrigor_research_access", async (client) => {
      await expectMessage(() => client.query("SELECT * FROM inspect_atlas_placements_with_also_in()"), "permission denied");
    });
    await asRole("askrigor_research_review", async (client) => {
      await expectMessage(() => client.query("SELECT * FROM atlas_also_in"), "permission denied");
    });
    await asRole("askrigor_research_review", (client) =>
      expectMessage(() => writeAlsoIn(client, Array.from({ length: 201 }, () => home)), "ATLAS_PLACEMENT_INPUT_INVALID"));
    await asRole("askrigor_research_review", (client) =>
      expectMessage(() => client.query("SELECT set_atlas_placements_with_also_in($1::jsonb, NULL)",
        [JSON.stringify([home])]), "ATLAS_PLACEMENT_INPUT_INVALID"));
    await asRole("askrigor_research_review", async (client) => {
      const inspect = () => client.query<{ placement_item: string; placement_also_in: unknown[] }>(
        "SELECT placement_item, placement_also_in FROM inspect_atlas_placements_with_also_in()");
      const result = await writeAlsoIn(client, [{ ...home, also_in: extra }]);
      assert(result.rows[0]?.changed === 1, "ATLAS_ALSO_IN_CHANGED_COUNT");
      assert((await inspect()).rows[0]?.placement_also_in.length === 2, "ATLAS_ALSO_IN_REVIEW_READ");

      // The role helper rolls back. Read the same fixture through both roles in this one transaction.
      await client.query("SET LOCAL ROLE askrigor_reader");
      const { rows } = await readAlsoIn(client);
      assert(rows.length === 1 && rows[0]!.subcategory_key === home.subcategory &&
        rows[0]!.also_in.map((place) => place.subcategoryKey).join() === "cancer,society-and-history",
        "ATLAS_ALSO_IN_READER_READ");
      const legacy = await client.query<{ subcategory_key: string }>(
        "SELECT subcategory_key FROM atlas_placements WHERE item_number = 'P-9001'");
      assert(legacy.rows.length === 1 && legacy.rows[0]!.subcategory_key === home.subcategory, "ATLAS_ALSO_IN_LEGACY_READ");

      await client.query("SET LOCAL ROLE askrigor_research_review");
      for (const also_in of [[...extra, { category: "health", subcategory: "eyes" }], [extra[0], extra[0]],
        [{ category: home.category, subcategory: home.subcategory }], [{ category: "Health", subcategory: "eyes" }]]) {
        await client.query("SAVEPOINT invalid_atlas_places");
        await expectMessage(() => writeAlsoIn(client, [
          { ...home, item: "P-9002" }, { ...home, also_in },
        ]), "ATLAS_PLACEMENT_INPUT_INVALID");
        await client.query("ROLLBACK TO SAVEPOINT invalid_atlas_places");
        await client.query("RELEASE SAVEPOINT invalid_atlas_places");
      }
      // Re-sending a home alone keeps both extras. A legacy writer moving home to an extra removes that duplicate.
      await writeAlsoIn(client, [home]);
      const prior = await inspect();
      assert(prior.rows.length === 1 && prior.rows[0]?.placement_also_in.length === 2, "ATLAS_ALSO_IN_UNEXPECTED_CHANGE");
      await client.query("SELECT set_atlas_placements($1::jsonb, now())",
        [JSON.stringify([{ ...home, subcategory: "cancer" }])]);
      await client.query("SET LOCAL ROLE askrigor_reader");
      const moved = (await readAlsoIn(client)).rows[0];
      assert(moved?.subcategory_key === "cancer" && moved.also_in.map((place) => place.subcategoryKey).join() ===
        "society-and-history", "ATLAS_ALSO_IN_LEGACY_MOVE");

      await client.query("SET LOCAL ROLE askrigor_research_review");
      await writeAlsoIn(client, [{ ...home, also_in: [] }]);
      assert((await inspect()).rows[0]?.placement_also_in.length === 0, "ATLAS_ALSO_IN_WAS_NOT_CLEARED");
      await writeAlsoIn(client, [{ ...home, also_in: extra }]);
      await client.query("SELECT set_atlas_placements($1::jsonb, now())",
        [JSON.stringify([{ ...home, category: null, subcategory: null }])]);
      await client.query("SET LOCAL ROLE askrigor_reader");
      assert((await client.query("SELECT 1 FROM atlas_also_in WHERE item_number = 'P-9001'")).rows.length === 0,
        "ATLAS_ALSO_IN_HOME_DELETE_DID_NOT_CASCADE");
    });
    checks.push("atlas_also_in_bounds_roles_and_legacy_home_reads_writes_and_deletes");
    await verifyAtlasPlacementAdapters({ reviewUrl, readerUrl, schema, checks, at: tick() });

    // Owner answer 229a (migration 0026): a report through the access role, the check's verdict through the review
    // role, an answer from someone else and never from its author, its take-down; a refused report keeps no text.
    await asRole("askrigor_research_access", async (client) => {
      const author = "a".repeat(64);
      const other = "b".repeat(64);
      const report = JSON.stringify({ problem: "Synthetic itch", tried: "A synthetic cream", whatHappened: "It eased." });
      const [submitted] = (await client.query<{ report_public_id: string }>(
        "SELECT report_public_id FROM submit_atlas_report($1, 'form', $2::jsonb, $3::timestamptz)",
        [author, report, now])).rows;
      const spam = (await client.query<{ report_public_id: string }>(
        "SELECT report_public_id FROM submit_atlas_report($1, 'ai_app', $2::jsonb, $3::timestamptz)",
        [author, report, now])).rows[0]!.report_public_id;
      await client.query("SET LOCAL ROLE askrigor_research_review");
      const queued = await client.query<{ report_number: string }>("SELECT * FROM inspect_atlas_reports('received', NULL, 20)");
      assert(queued.rows.length === 2, "ATLAS_REPORTS_NOT_QUEUED");
      const decided = await client.query<{ report_state: string }>(
        `SELECT report_state FROM decide_atlas_report($1, 'publish_with_warning', 'Synthetic caution.', NULL, NULL,
           'health', 'skin-hair-and-nails', $2::timestamptz)`, [submitted!.report_public_id, now]);
      assert(decided.rows[0]?.report_state === "published", "ATLAS_REPORT_NOT_PUBLISHED");
      await client.query(`SELECT * FROM decide_atlas_report($1, 'refuse', NULL, 'spam', NULL, NULL, NULL, $2::timestamptz)`,
        [spam, now]);
      await client.query("SET LOCAL ROLE askrigor_research_access");
      const totals = await client.query<{ worked: string }>(
        "SELECT * FROM set_atlas_report_answer($1, $2, 'worked', $3::timestamptz)", [other, submitted!.report_public_id, now]);
      assert(Number(totals.rows[0]?.worked) === 1, "ATLAS_REPORT_ANSWER_NOT_COUNTED");
      await client.query("SAVEPOINT own_answer");
      await expectMessage(() => client.query("SELECT * FROM set_atlas_report_answer($1, $2, 'worked', $3::timestamptz)",
        [author, submitted!.report_public_id, now]), "ATLAS_REPORT_OWN");
      await client.query("ROLLBACK TO SAVEPOINT own_answer");
      await client.query("SET LOCAL ROLE askrigor_reader");
      const read = await client.query<{ state: string; problem: string | null; placed: number }>(
        `SELECT stored.state, stored.problem,
                (SELECT count(*)::int FROM atlas_placements place WHERE place.item_number = 'R-' || stored.report_number) AS placed
           FROM atlas_reports stored ORDER BY stored.report_number`);
      assert(read.rows.map(({ state, problem, placed }) => `${state}:${problem ?? "-"}:${placed}`).join() ===
        "published:Synthetic itch:1,refused:-:0", `ATLAS_REPORTS_NOT_AS_DECIDED ${JSON.stringify(read.rows)}`);
      await client.query("SET LOCAL ROLE askrigor_research_access");
      const down = await client.query<{ removed: boolean }>("SELECT take_down_atlas_report($1, $2) AS removed",
        [author, submitted!.report_public_id]);
      assert(down.rows[0]?.removed === true, "ATLAS_REPORT_NOT_TAKEN_DOWN");
      const forgot = await client.query<{ reports_deleted: string }>("SELECT * FROM forget_atlas_reports($1)", [author]);
      assert(Number(forgot.rows[0]?.reports_deleted) === 1, "ATLAS_REPORTS_NOT_FORGOTTEN");
    });
    checks.push("atlas_reports_submitted_checked_answered_and_taken_down_through_their_roles");

    // The owner, 3 Nov (migration 0027): a row at a glance is proposed privately, shown on the owner's yes, read by
    // the reader only once shown, and withdrawn for good.
    await asRole("askrigor_research_review", async (client) => {
      const row = JSON.stringify({ category: "health", subcategory: "gut-health", rowClass: "lead",
        what: "An invented historical lead", result: "9 of 10 reported better", comparison: null, followUp: "1 year",
        limits: "Selected cases; no comparison.", sources: ["PMID: 12345678"], namesAPerson: false });
      const [proposed] = (await client.query<{ row_public_id: string }>(
        "SELECT row_public_id FROM propose_atlas_glance_row($1::jsonb, $2::timestamptz)", [row, now])).rows;
      await client.query("SET LOCAL ROLE askrigor_reader");
      const hidden = await client.query("SELECT 1 FROM atlas_glance_rows WHERE state = 'shown'");
      await client.query("SET LOCAL ROLE askrigor_research_review");
      const shown = await client.query<{ row_state: string }>(
        "SELECT row_state FROM set_atlas_glance_row_state($1, 'shown', $2::timestamptz)", [proposed!.row_public_id, now]);
      await client.query("SET LOCAL ROLE askrigor_reader");
      const visible = await client.query("SELECT 1 FROM atlas_glance_rows WHERE state = 'shown'");
      await client.query("SET LOCAL ROLE askrigor_research_review");
      await client.query("SELECT * FROM set_atlas_glance_row_state($1, 'withdrawn', $2::timestamptz)", [proposed!.row_public_id, now]);
      await client.query("SAVEPOINT withdrawn_row");
      await expectMessage(() => client.query("SELECT * FROM set_atlas_glance_row_state($1, 'shown', $2::timestamptz)",
        [proposed!.row_public_id, now]), "ATLAS_GLANCE_WITHDRAWN");
      await client.query("ROLLBACK TO SAVEPOINT withdrawn_row");
      assert(hidden.rows.length === 0 && shown.rows[0]?.row_state === "shown" && visible.rows.length === 1,
        "ATLAS_GLANCE_ROWS_MISMATCH");
    });
    checks.push("atlas_glance_rows_proposed_shown_on_the_owners_yes_and_withdrawn");
    // These fixtures normally live in rollback-only role checks. Commit at the page-read checkpoints so
    // the real reader connection sees them, then continue through the roles and remove the fixtures below.
    const readCommittedPages = async <T>(
      client: import("pg").PoolClient, work: (reads: AtlasPageReads) => Promise<T>,
    ): Promise<T> => {
      await client.query("COMMIT");
      const pages = new PostgresAtlasPageSource({ connectionString: readerUrl, schema });
      try {
        return await pages.read(work);
      } finally {
        await pages.close();
        await client.query("BEGIN");
        await client.query("SET LOCAL ROLE askrigor_reader");
        await client.query(`SET LOCAL search_path TO ${schema}, public`);
      }
    };
    // Migration 0081: keep the review's new keys separate from the legacy reader's data.
    // The SELECTs marked old reader below are from main b3b91cade39b014fc84df1253ffa35458f2a1aba.
    // The report text and glance row parsers are unchanged from that commit.
    const migration0081 = "0081_atlas_report_glance_reader_places";
    const readerPlacesSql = await readFile(new URL(`../packages/evidence-repository/migrations/${migration0081}.sql`,
      import.meta.url), "utf8");
    const ledger = await admin.query<{ migration_sha256: string }>(
      `SELECT migration_sha256 FROM ${schema}.schema_migrations WHERE migration_id=$1`, [migration0081]);
    assert(ledger.rows[0]?.migration_sha256 === createHash("sha256").update(readerPlacesSql).digest("hex"),
      "ATLAS_REPORT_GLANCE_READER_MIGRATION_LEDGER");
    for (const role of ["askrigor_reader", "askrigor_research_access", "askrigor_research_review"]) {
      for (const table of ["atlas_report_reader_places", "atlas_glance_reader_places"]) {
        await expectPermissionDenied(() => asRole(role, (client) => client.query(`SELECT * FROM ${table}`)));
      }
      if (role !== "askrigor_reader") {
        for (const view of ["atlas_report_reader_places_visible", "atlas_glance_reader_places_visible"]) {
          await expectPermissionDenied(() => asRole(role, (client) => client.query(`SELECT * FROM ${view}`)));
        }
      }
      if (role !== "askrigor_research_review") {
        for (const call of [
          "SELECT * FROM decide_atlas_report_with_reader_places(NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL)",
          "SELECT * FROM propose_atlas_glance_row_with_reader_place(NULL,NULL,NULL)",
          "SELECT * FROM inspect_atlas_glance_rows_reader_places(NULL,NULL,20)",
        ]) await expectPermissionDenied(() => asRole(role, (client) => client.query(call)));
      }
    }

    await asRole("askrigor_research_access", async (client) => {
      const author = "c".repeat(64);
      const other = "d".repeat(64);
      const report = JSON.stringify({ problem: "Synthetic symptom", tried: "An invented remedy", whatHappened: "It eased." });
      const submit = async (key: string) => (await client.query<{ report_public_id: string }>(
        "SELECT report_public_id FROM submit_atlas_report($1, 'form', $2::jsonb, $3::timestamptz)",
        [key, report, now])).rows[0]!.report_public_id;
      const both = await submit(author);
      const kindOnly = await submit(other);
      const move = await submit(other);
      const clear = await submit(other);
      await client.query("SET LOCAL ROLE askrigor_research_review");
      const decide = (id: string, problem: string | null, kind: string | null) => client.query<{ report_state: string }>(
        `SELECT report_state FROM decide_atlas_report_with_reader_places($1, 'publish_with_warning',
          'Synthetic warning.', NULL, NULL, 'health', 'gut-health', $2::timestamptz, $3, $4)`,
        [id, now, problem, kind]);
      // A malformed key must roll back even the legacy verdict and placement.
      await client.query("SAVEPOINT invalid_report_place");
      await expectMessage(() => decide(both, "medicines", null), "ATLAS_REPORT_INPUT_INVALID");
      await client.query("ROLLBACK TO SAVEPOINT invalid_report_place");
      await client.query("RELEASE SAVEPOINT invalid_report_place");
      const waiting = await client.query<{ report_number: string }>("SELECT * FROM inspect_atlas_reports('received', NULL, 20)");
      assert(waiting.rows.some(({ report_number }) => `R-${report_number}` === both),
        "ATLAS_REPORT_BAD_READER_PLACE_DECIDED_LEGACY");
      for (const [id, problem, kind] of [[both, "cancer", "medicines"], [kindOnly, null, "vaccines"],
        [move, "lungs-breathing-and-allergies", null], [clear, "cancer", null]] as const) {
        assert((await decide(id, problem, kind)).rows[0]?.report_state === "published", "ATLAS_REPORT_READER_NOT_PUBLISHED");
      }
      await client.query("SET LOCAL ROLE askrigor_reader");
      const projected = async () => (await client.query<{ item_number: string; place_keys: string[] }>(
        "SELECT item_number, place_keys FROM atlas_report_reader_places_visible ORDER BY item_number")).rows;
      const readerPlaces = new Map((await projected()).map(({ item_number, place_keys }) => [item_number, place_keys.join()]));
      assert(readerPlaces.get(both) === "cancer,medicines" && readerPlaces.get(kindOnly) === "vaccines" &&
        readerPlaces.get(move) === "lungs-breathing-and-allergies" && readerPlaces.get(clear) === "cancer",
        "ATLAS_REPORT_READER_PLACES_MISMATCH");
      // Old reader: the actual original query and text parser on these same newly written reports.
      const oldPlacement = async () => (await client.query<{ item_number: string; category_key: string; subcategory_key: string }>(
        "SELECT item_number, category_key, subcategory_key FROM atlas_placements ORDER BY item_number")).rows;
      const oldPlaces = (await oldPlacement()).filter(({ item_number }) => [both, kindOnly, move, clear].includes(item_number));
      assert(oldPlaces.length === 4 &&
        oldPlaces.every(({ category_key, subcategory_key }) => category_key === "health" && subcategory_key === "gut-health"),
        "ATLAS_REPORT_LEGACY_PLACE_CHANGED");
      const oldReport = (await client.query(`SELECT stored.report_number, stored.display_name, stored.problem, stored.tried, stored.dose,
       stored.how_used, stored.how_long, stored.what_happened, stored.how_long_lasted, stored.side_effects,
       stored.other_changes, stored.research, stored.ai_warning, stored.checked_at,
       (SELECT count(*) FROM atlas_report_answers answer
         WHERE answer.report_number = stored.report_number AND answer.answer = 'worked') AS worked,
       (SELECT count(*) FROM atlas_report_answers answer
         WHERE answer.report_number = stored.report_number AND answer.answer = 'did_not') AS did_not,
       stored.participant_key = $1::text AS own,
       (SELECT answer.answer FROM atlas_report_answers answer
         WHERE answer.report_number = stored.report_number AND answer.participant_key = $1::text) AS viewer_answer
  FROM atlas_reports stored
 WHERE stored.state = 'published' ORDER BY stored.report_number DESC`, [null])).rows
        .find((row) => `R-${row.report_number}` === both);
      assert(oldReport && atlasReportTextOf(oldReport).whatHappened === "It eased." &&
        oldReport.ai_warning === "Synthetic warning." && Number(oldReport.worked) === 0 &&
        Number(oldReport.did_not) === 0, "ATLAS_REPORT_LEGACY_READER_CONTENT");
      // Replay the exact migration SQL over populated sidecars, not just an empty schema.
      const beforeReplay = await projected();
      await client.query("RESET ROLE");
      await client.query(readerPlacesSql.replaceAll("__SCHEMA__", schema));
      await client.query("SET LOCAL ROLE askrigor_reader");
      assert(isDeepStrictEqual(await projected(), beforeReplay), "ATLAS_REPORT_READER_REPLAY_CHANGED_ROWS");
      const reportItems = [both, kindOnly, move, clear];
      const readPlacements = () => readCommittedPages(client, async (reads) =>
        (await reads.listPlacements({ alsoIn: true })).filter(({ itemNumber }) => reportItems.includes(itemNumber)));
      const newPlace = (itemNumber: string, subcategoryKey: string, alsoIn: { categoryKey: string; subcategoryKey: string }[] = []) =>
        ({ itemNumber, categoryKey: "health", subcategoryKey, alsoIn, automatic: true });
      assert(isDeepStrictEqual(await readPlacements(), [
        newPlace(both, "cancer", [{ categoryKey: "health", subcategoryKey: "medicines" }]),
        newPlace(kindOnly, "vaccines"),
        newPlace(move, "lungs-breathing-and-allergies"),
        newPlace(clear, "cancer"),
      ]), "ATLAS_REPORT_PAGE_READER_PLACES_MISMATCH");
      await client.query("SET LOCAL ROLE askrigor_research_review");
      await client.query("SELECT set_atlas_placements($1::jsonb, now())",
        [JSON.stringify([{ item: move, category: "health", subcategory: "sleep" }])]);
      await client.query("SELECT set_atlas_placements_with_also_in($1::jsonb, now())",
        [JSON.stringify([{ item: clear, category: null, subcategory: null }])]);
      await client.query("SET LOCAL ROLE askrigor_reader");
      assert(!(await projected()).some(({ item_number }) => item_number === move || item_number === clear),
        "ATLAS_REPORT_READER_PLACE_OVERRULED_MANUAL");
      const moved = await oldPlacement();
      assert(moved.find(({ item_number }) => item_number === move)?.subcategory_key === "sleep" &&
        !moved.some(({ item_number }) => item_number === clear), "ATLAS_REPORT_MANUAL_MOVE_OR_CLEAR_MISSING");
      assert(isDeepStrictEqual(await readPlacements(), [
        newPlace(both, "cancer", [{ categoryKey: "health", subcategoryKey: "medicines" }]),
        newPlace(kindOnly, "vaccines"),
        { itemNumber: move, categoryKey: "health", subcategoryKey: "sleep", alsoIn: [] },
      ]), "ATLAS_REPORT_PAGE_READER_MANUAL_MOVE_OR_CLEAR_MISMATCH");
      await client.query("SET LOCAL ROLE askrigor_research_access");
      assert((await client.query<{ removed: boolean }>("SELECT take_down_atlas_report($1, $2) AS removed",
        [author, both])).rows[0]?.removed === true, "ATLAS_REPORT_READER_TAKEDOWN_FAILED");
      assert(Number((await client.query<{ reports_deleted: string }>("SELECT * FROM forget_atlas_reports($1)",
        [other])).rows[0]?.reports_deleted) === 3, "ATLAS_REPORT_READER_FORGET_FAILED");
      await client.query("RESET ROLE");
      assert((await client.query("SELECT 1 FROM atlas_report_reader_places")).rows.length === 0,
        "ATLAS_REPORT_READER_PLACES_NOT_ERASED");
      await client.query("COMMIT");
    });
    checks.push("atlas_report_reader_places_atomic_groups_legacy_reads_roles_and_manual_removal_or_forget");
    checks.push("atlas_report_page_reader_uses_each_new_home_once_and_honours_manual_move_or_clear");

    await asRole("askrigor_research_review", async (client) => {
      const row = JSON.stringify({ category: "health", subcategory: "gut-health", rowClass: "lead",
        what: "An invented historical lead", result: "9 of 10 reported better", comparison: null, followUp: "1 year",
        limits: "Selected cases; no comparison.", sources: ["PMID: 12345678"], namesAPerson: false });
      const propose = (problem: string) => client.query<{ row_public_id: string }>(
        "SELECT row_public_id FROM propose_atlas_glance_row_with_reader_place($1::jsonb,$2::timestamptz,$3)",
        [row, now, problem]);
      await client.query("SAVEPOINT invalid_glance_place");
      await expectMessage(() => propose("medicines"), "ATLAS_GLANCE_INPUT_INVALID");
      await client.query("ROLLBACK TO SAVEPOINT invalid_glance_place");
      await client.query("RELEASE SAVEPOINT invalid_glance_place");
      const id = (await propose("cancer")).rows[0]!.row_public_id;
      const number = Number(id.slice(2));
      const oldInspect = await client.query<{ subcategory_key: string }>(
        "SELECT * FROM inspect_atlas_glance_rows('proposed',NULL,20)");
      const newInspect = await client.query<{ subcategory_key: string }>(
        "SELECT * FROM inspect_atlas_glance_rows_reader_places('proposed',NULL,20)");
      assert(oldInspect.rows.length === 1 && oldInspect.rows[0]?.subcategory_key === "gut-health" &&
        newInspect.rows.length === 1 && newInspect.rows[0]?.subcategory_key === "cancer",
        "ATLAS_GLANCE_READER_REVIEW_OR_ROLLBACK");
      await client.query("SET LOCAL ROLE askrigor_reader");
      const visible = () => client.query<{ problem_key: string }>(
        "SELECT problem_key FROM atlas_glance_reader_places_visible WHERE row_number=$1", [number]);
      assert((await visible()).rows.length === 0, "ATLAS_GLANCE_READER_PROPOSED_EXPOSED");
      await client.query("SET LOCAL ROLE askrigor_research_review");
      await client.query("SELECT * FROM set_atlas_glance_row_state($1,'shown',$2::timestamptz)", [id, now]);
      await client.query("SET LOCAL ROLE askrigor_reader");
      assert((await visible()).rows[0]?.problem_key === "cancer", "ATLAS_GLANCE_READER_SHOWN_MISSING");
      // Old reader: unchanged original query and parser from main, not the new projection.
      const old = (await client.query<AtlasGlanceRowRecord>(ATLAS_GLANCE_PAGE_SQL)).rows.map(atlasGlanceRowOf)
        .find(({ publicId }) => publicId === id);
      assert(old?.subcategoryKey === "gut-health" && old.result === "9 of 10 reported better",
        "ATLAS_GLANCE_LEGACY_READER_CONTENT");
      await client.query("RESET ROLE");
      await client.query(readerPlacesSql.replaceAll("__SCHEMA__", schema));
      await client.query("SET LOCAL ROLE askrigor_reader");
      assert((await visible()).rows[0]?.problem_key === "cancer", "ATLAS_GLANCE_READER_REPLAY_CHANGED_ROW");
      await client.query("SET LOCAL ROLE askrigor_research_review");
      // A legacy proposal without a new key must keep its old place in both reader layouts.
      const legacyId = (await client.query<{ row_public_id: string }>(
        "SELECT row_public_id FROM propose_atlas_glance_row($1::jsonb,$2::timestamptz)", [row, now])).rows[0]!.row_public_id;
      await client.query("SELECT * FROM set_atlas_glance_row_state($1,'shown',$2::timestamptz)", [legacyId, now]);
      const glancePlaces = await readCommittedPages(client, async (reads) => {
        const placesOf = (rows: Awaited<ReturnType<AtlasPageReads["listGlanceRows"]>>) => rows
          .filter(({ publicId }) => publicId === id || publicId === legacyId)
          .map(({ publicId, subcategoryKey }) => ({ publicId, subcategoryKey }));
        return { reader: placesOf(await reads.listGlanceRows(true)), legacy: placesOf(await reads.listGlanceRows()) };
      });
      assert(isDeepStrictEqual(glancePlaces, {
        reader: [{ publicId: id, subcategoryKey: "cancer" }, { publicId: legacyId, subcategoryKey: "gut-health" }],
        legacy: [{ publicId: id, subcategoryKey: "gut-health" }, { publicId: legacyId, subcategoryKey: "gut-health" }],
      }), "ATLAS_GLANCE_PAGE_READER_PLACES_MISMATCH");
      await client.query("SET LOCAL ROLE askrigor_research_review");
      await client.query("SELECT * FROM set_atlas_glance_row_state($1,'withdrawn',$2::timestamptz)", [id, now]);
      await client.query("SET LOCAL ROLE askrigor_reader");
      assert((await visible()).rows.length === 0, "ATLAS_GLANCE_READER_WITHDRAWN_VISIBLE");
      await client.query("RESET ROLE");
      assert((await client.query("SELECT 1 FROM atlas_glance_reader_places WHERE row_number=$1", [number])).rows.length === 0,
        "ATLAS_GLANCE_READER_WITHDRAWN_PLACE_NOT_ERASED");
      // Restore the isolation of the original rollback-only acceptance fixtures.
      await client.query("DELETE FROM atlas_glance_rows WHERE row_number=ANY($1::bigint[])",
        [[number, Number(legacyId.slice(2))]]);
      await client.query("COMMIT");
    });
    checks.push("atlas_glance_reader_place_atomic_groups_owner_visibility_legacy_reads_and_withdrawal");
    checks.push("atlas_glance_page_reader_uses_new_place_and_legacy_fallback");
    await expectMessage(() => asRole("askrigor_research_review", (client) => client.query(
      `SELECT * FROM record_atlas_finding_intent($1::uuid, 'withdraw', 'F-1001', '{}'::jsonb, $2, NULL,
         $3::timestamptz, NULL)`,
      [deterministicUuid("atlas-role-check"), "0".repeat(64), now],
    )), "ATLAS_REVIEW_INPUT_INVALID");
    for (const statement of [
      "SELECT count(*) FROM atlas_card_decisions",
      "SELECT count(*) FROM atlas_finding_intents",
      "SELECT count(*) FROM atlas_findings",
      "SELECT count(*) FROM claim_versions",
      "SELECT nextval('atlas_public_number_seq')",
      `SELECT erase_atlas_wording('${redactionId}'::uuid)`,
      "SELECT atlas_redaction_permits('claim_versions', '{}'::jsonb, '{}'::jsonb)",
      `UPDATE atlas_card_decisions SET owner_reason = 'changed' WHERE card_number = 9002`,
    ]) {
      await expectPermissionDenied(() => asRole("askrigor_research_review", (client) => client.query(statement)));
    }
    const readable = await asRole("askrigor_reader", async (client) => {
      for (const table of [...ATLAS_CANONICAL_TABLES, "atlas_finding_current"]) {
        await client.query(`SELECT count(*) FROM ${table}`);
      }
      return readAtlasStateWith(client, { publicNumbers: [findingA] });
    });
    const viaReader = await reader.readAtlasState({ publicNumbers: [findingA] });
    const idA = readable.findings.find(({ publicNumber }) => publicNumber === findingA)!.findingId;
    assert(
      atlasCurrentLabels(readable, [idA]).get(idA) === "checked" &&
        atlasCurrentLabels(viaReader, [idA]).get(idA) === "checked",
      "ATLAS_READER_STATE_MISMATCH",
    );
    await expectPermissionDenied(() => asRole("askrigor_reader", (client) => client.query(
      `SELECT * FROM decide_atlas_card_item_with_role(9011, 'finding', 1, 'rejected', $1, 'A role check.', $2::timestamptz,
         NULL, NULL, NULL, NULL, 'primary', NULL)`,
      [atlasCardSha256(9011), now],
    )));
    await expectPermissionDenied(() => asRole("askrigor_reader", (client) => client.query(
      "UPDATE atlas_finding_intents SET owner_reason = 'changed'",
    )));
    checks.push("atlas_review_role_executes_only_its_functions_and_the_reader_reads_without_writing");

    // The runner applies erasures (decision 7, part D). A revision and the erasure of every version before it, recorded
    // in one transaction as edit_finding records them: version 1's wording becomes the marker, version 2 stays, its
    // links' rationale goes, its shared question stays, and the accept's texts leave its intent.
    const erasing = (publicNumber: string, version: number, scope: "earlier_versions" | "all_versions") => ({
      schema: "askrigor.atlas-finding-intent.v1", kind: "erase", publicNumber, version, scope,
      reasonCode: "could_identify_a_person", decidedWith: ATLAS_DECIDED_WITH,
    });
    const asInput = (payload: unknown) => {
      const prepared = prepareAtlasFindingIntent(payload);
      const intent = prepared.payload;
      if (intent.kind === "accept" || intent.kind === "recheck") throw new Error("ATLAS_ACCEPTANCE_RECORD_KIND");
      return {
        intentId: nextIntentId(), intentKind: intent.kind, publicNumber: intent.publicNumber, payload: intent,
        payloadSha256: prepared.payloadSha256, ownerReason: null, createdAt: tick(), retryOfIntentId: null,
      };
    };
    const latestF = (await versionsOf(findingF)).at(-1)!.version_number;
    const generalF = "In a larger invented trial, zentarine 20 mg reduced relapse in adults over 24 weeks.";
    const pairF = await review.recordIntents([
      asInput(atlasRevise(findingF, latestF, "corrected", generalF, "Rewritten in general terms.", tick())),
      asInput(erasing(findingF, latestF + 1, "earlier_versions")),
    ]);
    assert(pairF.map(({ intentKind, status }) => `${intentKind}:${status}`).join() === "revise:PENDING,erase:PENDING",
      "ATLAS_ERASURE_PAIR_NOT_RECORDED");
    await promote("ATLAS_REVISION_BEFORE_ERASURE_NOT_PROMOTED");
    const erasedF = await promote("ATLAS_ERASURE_NOT_PROMOTED");
    const chainF = await versionsOf(findingF);
    const textOf = async (versionId: string) => (await admin.query<{ text: string }>(
      `SELECT normalized_assertion AS text FROM ${schema}.claim_versions WHERE version_id = $1`, [versionId])).rows[0]!.text;
    const intentsOf = async (publicNumber: string) => (await admin.query<{
      intent_kind: string;
      status: string;
      payload_json: Record<string, unknown>;
      texts_erased_at: Date | null;
    }>(
      `SELECT intent_kind, status, payload_json, texts_erased_at FROM ${schema}.atlas_finding_intents
        WHERE public_number = $1 ORDER BY queue_position`,
      [publicNumber],
    )).rows;
    const linksOfF = await admin.query<{ rationale: string }>(
      `SELECT link.rationale FROM ${schema}.atlas_finding_links link
         JOIN ${schema}.atlas_findings finding ON finding.finding_id IN (link.from_finding_id, link.to_finding_id)
        WHERE finding.public_number = $1`,
      [findingF],
    );
    const acceptOfF = (await intentsOf(findingF)).find(({ intent_kind: kind }) => kind === "accept")!;
    const reviseOfF = (await intentsOf(findingF)).filter(({ intent_kind: kind }) => kind === "revise")
      .find(({ status }) => status === "COMPLETED")!;
    const removedF = (await changesOf(findingF)).at(-1)!;
    assert(
      chainF.length === 2 && await textOf(chainF[0]!.claim_version_id) === ATLAS_ERASED &&
        await textOf(chainF[1]!.claim_version_id) === generalF &&
        erasedF.receipt.writerReceipt.claimVersionIds.join() === chainF[0]!.claim_version_id &&
        removedF.change_kind === "wording_removed" && removedF.label_before === removedF.label_after &&
        removedF.public_note === null && linksOfF.rows.length === 2 &&
        linksOfF.rows.every(({ rationale }) => rationale === ATLAS_ERASED) &&
        await questionText() === ATLAS_QUESTION &&
        acceptOfF.texts_erased_at !== null &&
        (acceptOfF.payload_json.content as { wording: string }).wording === ATLAS_ERASED &&
        acceptOfF.payload_json.question === ATLAS_QUESTION &&
        reviseOfF.texts_erased_at === null &&
        (reviseOfF.payload_json.content as { wording: string }).wording === generalF,
      `ATLAS_EARLIER_VERSIONS_ERASURE_MISMATCH ${JSON.stringify(await changesOf(findingF))}`,
    );
    checks.push("atlas_runner_erases_the_versions_before_a_new_general_version_and_their_texts_in_earlier_intents");

    // A withdrawal with the erasure of every version, for a finding whose question nothing else asks: every version,
    // the withdrawal's note and the question read as the marker, and so do the intents' texts.
    const questionK = "Does zentarine change sleep in adults with Velmor syndrome?";
    const wordingK = "In an invented trial, zentarine 20 mg did not change sleep in adults with Velmor syndrome.";
    const keyK = atlasWordingKey(questionK, wordingK);
    const findingK = (await decide(9008, "finding", 1, "accepted", {
      ...atlasAccept({ wording: wordingK, bases: ["full_text_audit"],
        sources: [atlasSource("10.0000/synthetic-velmor-10", tick())] }),
      question: questionK,
      wordingKeys: { card: keyK, accepted: keyK },
    })).publicNumber!;
    await promote("ATLAS_FINDING_FOR_ERASURE_NOT_PROMOTED");
    await review.recordIntents([
      asInput({ schema: "askrigor.atlas-finding-intent.v1", kind: "withdraw", publicNumber: findingK, version: 1,
        note: "Its wording could identify a person.", decidedWith: ATLAS_DECIDED_WITH }),
      asInput(erasing(findingK, 2, "all_versions")),
    ]);
    await promote("ATLAS_WITHDRAWAL_BEFORE_ERASURE_NOT_PROMOTED");
    await promote("ATLAS_ERASURE_OF_EVERY_VERSION_NOT_PROMOTED");
    const chainK = await versionsOf(findingK);
    const changesK = await changesOf(findingK);
    const intentsK = await intentsOf(findingK);
    const currentK = (await admin.query<{ label: string; question: string }>(
      `SELECT label, question FROM ${schema}.atlas_finding_current WHERE public_number = $1`, [findingK])).rows[0]!;
    assert(
      chainK.length === 2 && (await Promise.all(chainK.map(({ claim_version_id: id }) => textOf(id))))
        .every((text) => text === ATLAS_ERASED) &&
        changesK.map(({ change_kind: kind, public_note: note }) => `${kind}:${note}`).join() ===
          `accepted:null,withdrawn:${ATLAS_ERASED},wording_removed:null` &&
        currentK.label === "withdrawn" && currentK.question === ATLAS_ERASED &&
        intentsK.filter(({ intent_kind: kind }) => kind !== "erase").every(({ texts_erased_at: at }) => at !== null) &&
        intentsK.find(({ intent_kind: kind }) => kind === "accept")!.payload_json.question === ATLAS_ERASED &&
        intentsK.find(({ intent_kind: kind }) => kind === "withdraw")!.payload_json.note === ATLAS_ERASED,
      `ATLAS_EVERY_VERSION_ERASURE_MISMATCH ${JSON.stringify({ changesK, currentK })}`,
    );
    checks.push("atlas_runner_erases_every_version_of_a_withdrawn_finding_its_note_and_its_unshared_question");

    // A stale erasure and an erasure of every version of a finding not withdrawn end FAILED with their codes, writing
    // nothing, and the next intent promotes in the same activation: an erasure no longer holds the queue.
    const redactionsBefore = (await admin.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM ${schema}.atlas_redactions`)).rows[0]!.count;
    const staleErasure = await record(erasing(findingF, 1, "earlier_versions"));
    const notWithdrawn = await record(erasing(findingF, 2, "all_versions"));
    const afterErasures = await record({
      schema: "askrigor.atlas-finding-intent.v1", kind: "link", publicNumber: findingF, relation: "same_as",
      toPublicNumber: retried.publicNumber!, disagreement: null, rationale: "Both report the 20 mg effect on relapse.",
      decidedWith: ATLAS_DECIDED_WITH,
    });
    const goesOn = await runner.promoteAccepted();
    assert(
      goesOn.failed.map(({ intentId, failureCode }) => `${intentId}:${failureCode}`).join() ===
        `${staleErasure.intentId}:ATLAS_VERSION_STALE,${notWithdrawn.intentId}:ATLAS_ERASE_NOT_WITHDRAWN` &&
        goesOn.result.status === "promoted" && goesOn.result.receipt.intentId === afterErasures.intentId &&
        (await admin.query<{ count: number }>(`SELECT count(*)::int AS count FROM ${schema}.atlas_redactions`))
          .rows[0]!.count === redactionsBefore,
      `ATLAS_ERASURE_FAILURES_MISMATCH ${JSON.stringify(goesOn)}`,
    );
    checks.push("atlas_erasure_failures_end_failed_with_their_codes_and_the_queue_goes_on");

    // An erasure the writer applied directly (a crash before the receipt) is completed by idempotent replay; a pending
    // intent's texts are never erased.
    await record(atlasRevise(findingF, 2, "edited", `${generalF.slice(0, -1)}, as a trial report says.`, null, tick()));
    await promote("ATLAS_SECOND_REVISION_NOT_PROMOTED");
    const directErasure = await record(erasing(findingF, 3, "earlier_versions"));
    const appliedDirectly = await writer.contributeAtlasFinding({
      intentId: directErasure.intentId, intentKind: "erase", publicNumber: findingF, payload: directErasure.payload,
      payloadSha256: directErasure.payloadSha256, createdAt: directErasure.createdAt,
    });
    const replayedErasure = await promote("ATLAS_ERASURE_REPLAY_NOT_PROMOTED");
    assert(
      appliedDirectly.status === "inserted" && replayedErasure.receipt.writerReceipt.status === "idempotent_replay" &&
        JSON.stringify({ ...appliedDirectly, status: null }) ===
          JSON.stringify({ ...replayedErasure.receipt.writerReceipt, status: null }) &&
        appliedDirectly.claimVersionIds.join() === (await versionsOf(findingF))[1]!.claim_version_id &&
        await textOf((await versionsOf(findingF))[1]!.claim_version_id) === ATLAS_ERASED,
      `ATLAS_ERASURE_REPLAY_MISMATCH ${JSON.stringify({ appliedDirectly, replayedErasure })}`,
    );
    const pendingLink = await record({
      schema: "askrigor.atlas-finding-intent.v1", kind: "unlink", publicNumber: findingF, relation: "same_as",
      toPublicNumber: retried.publicNumber!, note: "They report different follow-up periods.",
      decidedWith: ATLAS_DECIDED_WITH,
    });
    await expectPgCode(() => admin.query(
      `UPDATE ${schema}.atlas_finding_intents SET texts_erased_at = $2::timestamptz WHERE intent_id = $1::uuid`,
      [pendingLink.intentId, tick()],
    ), "23514");
    await promote("ATLAS_UNLINK_AFTER_ERASURES_NOT_PROMOTED");
    checks.push("atlas_an_erasure_the_writer_applied_is_completed_by_replay_and_a_pending_intent_keeps_its_texts");

    // No canonical or intent row holds a card reference, card hash, answer quote or community data.
    const stored = await admin.query<{ body: string }>(
      `SELECT jsonb_agg(row_to_json(rows.*))::text AS body FROM (
         ${ATLAS_CANONICAL_TABLES.map((table) => `SELECT '${table}' AS source, row_to_json(${table}.*)::text AS row
           FROM ${schema}.${table}`).join(" UNION ALL ")}
         UNION ALL SELECT 'intent', payload_json::text || coalesce(receipt_json::text, '')
           FROM ${schema}.atlas_finding_intents
         UNION ALL SELECT 'run', row_to_json(run.*)::text FROM ${schema}.research_runs run
           WHERE run.run_id IN (SELECT run_id FROM ${schema}.atlas_intent_applications)
         UNION ALL SELECT 'event', row_to_json(event.*)::text FROM ${schema}.repository_events event
           WHERE event.event_kind LIKE 'atlas_finding_%'
       ) rows`,
    );
    const body = stored.rows[0]!.body;
    for (const forbidden of [
      "ARF-", "answer_quote", "youtube", "comment_audit", "community_checked",
      ...[8001, 9001, 9002, 9003, 9004, 9005, 9006, 9007, 9008, 9010].map(atlasCardSha256),
    ]) {
      assert(!body.toLowerCase().includes(forbidden.toLowerCase()), `ATLAS_STORED_FORBIDDEN_CONTENT ${forbidden}`);
    }
    checks.push("atlas_canonical_and_intent_rows_hold_no_card_reference_answer_quote_or_community_data");

    const current = await admin.query<{ public_number: string; label: string; latest_version_number: number }>(
      `SELECT public_number, label, latest_version_number FROM ${schema}.atlas_finding_current ORDER BY public_number`,
    );
    const expected = new Map([
      [findingA, "checked"], [findingB, "superseded"], [findingC, "checked"], [findingD, "withdrawn"],
      [findingF, "checked"], [retried.publicNumber!, "checked"], [decisionJ.publicNumber!, "checked"],
      [findingK, "withdrawn"],
    ]);
    assert(
      current.rows.length === expected.size &&
        current.rows.every(({ public_number: number, label: shown }) => expected.get(number) === shown),
      `ATLAS_CURRENT_VIEW_MISMATCH ${JSON.stringify(current.rows)}`,
    );
    checks.push("atlas_finding_current_shows_each_findings_label");

  } finally {
    await Promise.allSettled([
      runner.close(), writer.close(), reader.close(), review.close(), reviewPool.end(), admin.end(),
    ]);
  }
}

async function expectAtlasReviewCode(action: () => Promise<unknown>, code: string): Promise<void> {
  try {
    await action();
  } catch (error) {
    if (error instanceof AtlasReviewError && error.code === code) return;
    throw error;
  }
  throw new Error(`EXPECTED_ATLAS_REVIEW_CODE_MISSING code=${code}`);
}

async function expectPgCode(action: () => Promise<unknown>, code: string): Promise<void> {
  try {
    await action();
  } catch (error) {
    if (isPgCode(error, code)) return;
    throw error;
  }
  throw new Error(`EXPECTED_POSTGRES_ERROR_CODE_MISSING code=${code}`);
}

async function canonicalCounts(pool: Pool): Promise<Record<string, number>> {
  const result = await pool.query<{ analyses: number; frontiers: number }>(
    `SELECT
       (SELECT count(*)::int FROM ${SCHEMA}.analysis_versions) AS analyses,
       (SELECT count(*)::int FROM ${SCHEMA}.frontier_contributions) AS frontiers`,
  );
  return result.rows[0]!;
}

function assertEqualCounts(
  actual: Record<string, number>,
  expected: Record<string, number>,
  code: string,
): void {
  assert(JSON.stringify(actual) === JSON.stringify(expected), code);
}

async function expectPermissionDenied(action: () => Promise<unknown>): Promise<void> {
  try {
    await action();
  } catch (error) {
    if (isPgCode(error, "42501")) return;
    throw error;
  }
  throw new Error("EXPECTED_POSTGRES_PERMISSION_DENIED");
}

async function expectCode(action: () => Promise<unknown>, code: string): Promise<void> {
  try {
    await action();
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === code) return;
    throw error;
  }
  throw new Error(`EXPECTED_ERROR_CODE_MISSING code=${code}`);
}

async function expectPgErrorMessage(
  action: () => Promise<unknown>,
  expected: string,
): Promise<void> {
  try {
    await action();
  } catch (error) {
    if (
      typeof error === "object" && error !== null && "message" in error &&
      String(error.message).includes(expected)
    ) return;
    throw error;
  }
  throw new Error(`EXPECTED_POSTGRES_ERROR_MISSING expected=${expected}`);
}

async function expectMessage(
  action: () => Promise<unknown>,
  expected: string,
): Promise<void> {
  try {
    await action();
  } catch (error) {
    if (
      typeof error === "object" && error !== null && "message" in error &&
      String(error.message).includes(expected)
    ) return;
    throw error;
  }
  throw new Error(`EXPECTED_ERROR_MISSING expected=${expected}`);
}

function isPgCode(error: unknown, code: string): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === code;
}

function assert(condition: unknown, code: string): asserts condition {
  if (!condition) throw new Error(code);
}

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (value === undefined || value.length === 0) throw new Error(`${name}_REQUIRED`);
  return value;
}

// Run when invoked; another script may import the Atlas checks above.
const invokedPath = process.argv[1] === undefined ? undefined : pathToFileURL(resolve(process.argv[1])).href;
if (invokedPath === import.meta.url) {
  main().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : "unknown PostgreSQL acceptance failure";
    process.stderr.write(`Research contributor PostgreSQL acceptance failed: ${message}\n`);
    process.exitCode = 1;
  });
}
