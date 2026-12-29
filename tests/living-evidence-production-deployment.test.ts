import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";

import { describe, expect, it } from "vitest";

const root = new URL("../", import.meta.url);
const ATLAS_CANONICAL_TABLES = [
  "atlas_intent_applications", "atlas_findings", "atlas_finding_versions", "atlas_finding_links",
  "atlas_finding_link_withdrawals", "atlas_finding_changes", "atlas_source_checks", "atlas_redactions",
];
const ATLAS_REVIEW_FUNCTIONS = [
  "inspect_atlas_cards", "decide_atlas_card_item", "record_atlas_finding_intent", "inspect_atlas_finding_intents",
  "forget_atlas_cards",
];
// Decision 171, section 4B: migration 0021's six functions for the Atlas publications, in the grant script's order.
const ATLAS_PUBLICATION_FUNCTIONS = [
  "inspect_atlas_publications", "publish_atlas_findings", "decide_atlas_publications", "edit_atlas_publications",
  "withdraw_atlas_publications", "erase_atlas_publication_texts",
];
// Decision 171, section 4E: migration 0022's five moderation functions for the review role and seven participation
// functions for the access role, in the grant scripts' order.
const ATLAS_MODERATION_FUNCTIONS = [
  "inspect_atlas_comments", "moderate_atlas_comment", "set_atlas_commenter_stopped", "set_atlas_home_picks",
  "inspect_atlas_home_picks",
];
// Owner answers 229a and 231a: migration 0024's two functions for findings kept for research, for the review role.
const ATLAS_KEPT_FUNCTIONS = ["keep_atlas_publications", "inspect_atlas_kept_publications"];
// Owner answer 229a: migration 0025's two placement functions, for the review role.
const ATLAS_PLACEMENT_FUNCTIONS = ["set_atlas_placements", "inspect_atlas_placements"];
const ATLAS_ALSO_IN_FUNCTIONS = ["set_atlas_placements_with_also_in", "inspect_atlas_placements_with_also_in"];
const ATLAS_CLASSIFICATION_FUNCTIONS = ["save_atlas_classification", "inspect_atlas_classifications",
  "inspect_atlas_effective_places", "set_atlas_placements_with_override"];
// Owner answer 229a: migration 0026's report functions, four for the access role and two for the review role.
const ATLAS_REPORT_ACCESS_FUNCTIONS = ["submit_atlas_report", "take_down_atlas_report", "set_atlas_report_answer",
  "forget_atlas_reports"];
const ATLAS_REPORT_REVIEW_FUNCTIONS = ["inspect_atlas_reports", "decide_atlas_report"];
// The owner, 3 Nov: migration 0027's three functions for a problem's rows at a glance, for the review role.
const ATLAS_REPORT_GLANCE_READER_FUNCTIONS = ["decide_atlas_report_with_reader_places", "propose_atlas_glance_row_with_reader_place", "inspect_atlas_glance_rows_reader_places"];
const ATLAS_GLANCE_FUNCTIONS = ["propose_atlas_glance_row", "set_atlas_glance_row_state", "inspect_atlas_glance_rows"];
// The owner, 6 Nov: migration 0030's two functions for findings that challenge the usual view, for the review role.
const ATLAS_CHALLENGE_FUNCTIONS = ["mark_atlas_challenges", "inspect_atlas_challenges"];
// Atlas news, stage 1 (migration 0043): the review role's three news functions.
const ATLAS_NEWS_REVIEW_FUNCTIONS = ["commit_atlas_news_day", "withdraw_atlas_news_items", "inspect_atlas_news"];
// Codex's third review of 17 Nov 2026, finding 2: migration 0041's showing that records how, for the review role.
const ATLAS_SHOW_FUNCTIONS = ["show_atlas_publications"];
// Atlas Release B (migration 0042): the person-claim readings, disputes, decisions, spend and the 90-day purge of
// dispute texts that the privacy notice promises.
const ATLAS_PERSON_FUNCTIONS = ["save_atlas_person_reading", "fail_atlas_person_reading", "reserve_atlas_person_spend",
  "settle_atlas_person_spend", "claim_atlas_person_reading", "submit_atlas_person_dispute", "decide_atlas_person_claim",
  "list_atlas_person_queue", "take_atlas_person_hints", "ack_atlas_person_hint", "atlas_person_removed_texts_for",
  "take_atlas_person_notices", "record_atlas_person_notice", "list_atlas_person_notices",
  "list_atlas_person_unchecked_removals", "purge_atlas_person_disputes",
  "record_atlas_claim_source", "remove_atlas_claim_source", "list_atlas_claim_sources"];
const ATLAS_PARTICIPATION_FUNCTIONS = [
  "inspect_atlas_participant", "set_atlas_display_name", "set_atlas_vote", "post_atlas_comment", "delete_atlas_comment",
  "report_atlas_comment", "end_atlas_sessions", "atlas_session_current", "forget_atlas_participant",
];

describe("production living-evidence deployment", () => {
  it("ships migration 0024, the findings kept for research, granted to the review role alone (owner answers 229a and 231a)", async () => {
    const migration = await read("packages/evidence-repository/migrations/0024_atlas_kept_for_research.sql");
    const access = await read("infra/living-evidence-production/provision-research-access-role.sh");
    const review = await read("infra/living-evidence-production/provision-research-review-role.sh");
    const signature = (text: string, prefix: string) => {
      const start = text.indexOf(prefix) + prefix.length;
      return text.slice(start, text.indexOf(")", start)).replace(/\s+/gu, " ").trim();
    };
    // Two columns on the publications and two new functions; no existing function changes its shape.
    expect(migration).toContain("ADD COLUMN IF NOT EXISTS kept_for_research_at timestamptz");
    expect(migration).not.toMatch(/DROP FUNCTION|inspect_atlas_publications\(/u);
    const functions = migration.split("CREATE OR REPLACE FUNCTION ").slice(1).map((chunk) => ({
      name: chunk.slice(0, chunk.indexOf("(")), header: chunk.slice(0, chunk.indexOf("AS $")) }));
    expect(functions.map(({ name }) => name)).toEqual(ATLAS_KEPT_FUNCTIONS);
    for (const { name, header } of functions) {
      expect(header).toContain("SECURITY DEFINER");
      expect(header).toContain("SET search_path = __SCHEMA__, pg_catalog, pg_temp");
      expect(migration).toMatch(new RegExp(`REVOKE ALL ON FUNCTION ${name}\\([^;]*\\) FROM PUBLIC;`, "u"));
      expect(signature(review, `GRANT EXECUTE ON FUNCTION living_evidence.${name}(`), name)
        .toBe(signature(migration, `REVOKE ALL ON FUNCTION ${name}(`));
      expect(access).not.toContain(`living_evidence.${name}(`);
    }
  });

  it("ships migration 0030, the findings that challenge the usual view, granted to the review role alone (the owner, 6 Nov 2026)", async () => {
    const migration = await read("packages/evidence-repository/migrations/0030_atlas_challenges.sql");
    const access = await read("infra/living-evidence-production/provision-research-access-role.sh");
    const review = await read("infra/living-evidence-production/provision-research-review-role.sh");
    const signature = (text: string, prefix: string) => {
      const start = text.indexOf(prefix) + prefix.length;
      return text.slice(start, text.indexOf(")", start)).replace(/\s+/gu, " ").trim();
    };
    // Six nullable columns on the publications, held together by one check, and two new functions; no existing
    // function changes its shape, and no table is created.
    for (const column of ["challenge_usual_view text", "challenge_source_url text", "challenge_source_label text",
      "challenge_verdict text", "challenge_marked_by text", "challenge_marked_at timestamptz"]) {
      expect(migration).toContain(`ADD COLUMN IF NOT EXISTS ${column};`);
    }
    expect(migration).toContain("ADD CONSTRAINT atlas_publications_v1_challenge_check CHECK (");
    expect(migration).toContain("challenge_verdict IN ('pass', 'headline', 'fail')");
    expect(migration).toContain("challenge_marked_by ~ '^reviewer:[0-9a-f]{16}$'");
    expect(migration).not.toMatch(/DROP FUNCTION|CREATE TABLE|inspect_atlas_publications\(|keep_atlas_publications\(/u);
    const functions = migration.split("CREATE OR REPLACE FUNCTION ").slice(1).map((chunk) => ({
      name: chunk.slice(0, chunk.indexOf("(")), header: chunk.slice(0, chunk.indexOf("AS $")) }));
    expect(functions.map(({ name }) => name)).toEqual(ATLAS_CHALLENGE_FUNCTIONS);
    for (const { name, header } of functions) {
      expect(header).toContain("SECURITY DEFINER");
      expect(header).toContain("SET search_path = __SCHEMA__, pg_catalog, pg_temp");
      expect(migration).toMatch(new RegExp(`REVOKE ALL ON FUNCTION ${name}\\([^;]*\\) FROM PUBLIC;`, "u"));
      expect(signature(review, `GRANT EXECUTE ON FUNCTION living_evidence.${name}(`), name)
        .toBe(signature(migration, `REVOKE ALL ON FUNCTION ${name}(`));
      expect(access).not.toContain(`living_evidence.${name}(`);
    }
    // The pages read the mark's usual view, source and verdict, never who marked it.
    const pages = await read("packages/evidence-repository/src/atlas-pages.ts");
    const columns = pages.slice(pages.indexOf("const PAGE_PUBLICATION_COLUMNS"), pages.indexOf("function publicationsSql"));
    expect(columns).toContain("listed.challenge_usual_view");
    expect(columns).not.toContain("challenge_marked_by");
  });

  it("ships migrations 0025, 0026 and 0027, the placements, people's reports and the rows at a glance, granted function by function (owner answer 229a)", async () => {
    const access = await read("infra/living-evidence-production/provision-research-access-role.sh");
    const review = await read("infra/living-evidence-production/provision-research-review-role.sh");
    const signature = (text: string, prefix: string) => {
      const start = text.indexOf(prefix) + prefix.length;
      return text.slice(start, text.indexOf(")", start)).replace(/\s+/gu, " ").trim();
    };
    for (const [file, roles] of [
      ["0025_atlas_placements", [[ATLAS_PLACEMENT_FUNCTIONS, review, access]]],
      ["0026_atlas_reports", [[ATLAS_REPORT_ACCESS_FUNCTIONS, access, review], [ATLAS_REPORT_REVIEW_FUNCTIONS, review, access]]],
      ["0027_atlas_glance_rows", [[ATLAS_GLANCE_FUNCTIONS, review, access]]],
    ] as const) {
      const migration = await read(`packages/evidence-repository/migrations/${file}.sql`);
      // Nothing about a person but the derived participant key: no address, subject or account key.
      const tables = migration.slice(migration.indexOf("CREATE TABLE"), migration.indexOf("COMMENT ON TABLE"));
      expect(tables).not.toMatch(/email|subject|account_key|oauth|ip_address|address text/iu);
      const functions = migration.split("CREATE OR REPLACE FUNCTION ").slice(1).map((chunk) => ({
        name: chunk.slice(0, chunk.indexOf("(")),
        header: chunk.slice(0, chunk.indexOf("AS $")),
      }));
      expect(functions.map(({ name }) => name).sort()).toEqual(roles.flatMap(([names]) => [...names]).sort());
      for (const { name, header } of functions) {
        expect(header).toContain("SECURITY DEFINER");
        expect(header).toContain("SET search_path = __SCHEMA__, pg_catalog, pg_temp");
        expect(migration).toMatch(new RegExp(`REVOKE ALL ON FUNCTION ${name}\\([^;]*\\) FROM PUBLIC;`, "u"));
      }
      for (const [names, script, other] of roles) {
        for (const name of names) {
          expect(signature(script, `GRANT EXECUTE ON FUNCTION living_evidence.${name}(`), name)
            .toBe(signature(migration, `REVOKE ALL ON FUNCTION ${name}(`));
          expect(other).not.toContain(`living_evidence.${name}(`);
        }
      }
    }
  });
  it("keeps the old placement functions and grants the two also-in functions only to review", async () => {
    const migration = await read("packages/evidence-repository/migrations/0052_atlas_also_in.sql");
    const review = await read("infra/living-evidence-production/provision-research-review-role.sh");
    const access = await read("infra/living-evidence-production/provision-research-access-role.sh");
    expect(migration).toContain("REFERENCES atlas_placements(item_number) ON DELETE CASCADE");
    expect(migration).toContain("CHECK (slot BETWEEN 1 AND 2)");
    expect(migration).toContain("REVOKE ALL ON FUNCTION atlas_home_claims_its_place() FROM PUBLIC;");
    expect(review).not.toContain("atlas_home_claims_its_place");
    for (const name of ATLAS_ALSO_IN_FUNCTIONS) {
      expect(migration).toContain(`REVOKE ALL ON FUNCTION ${name}(`);
      expect(review).toContain(`GRANT EXECUTE ON FUNCTION living_evidence.${name}(`);
      expect(access).not.toContain(name);
    }
    for (const name of ATLAS_PLACEMENT_FUNCTIONS) {
      expect(review).toContain(`GRANT EXECUTE ON FUNCTION living_evidence.${name}(`);
      expect(migration).not.toContain(`FUNCTION ${name}(`);
    }
  });

  it("keeps PostgreSQL private, non-root, bounded, and on a separate internal network", async () => {
    const compose = await read("infra/living-evidence-production/compose.yaml");

    expect(compose).toContain("postgres:17.6-alpine@sha256:");
    expect(compose).toContain('user: "70:70"');
    expect(compose).toContain("ports: []");
    expect(compose).toContain("read_only: true");
    expect(compose).toContain("cap_drop: [ALL]");
    expect(compose).toContain("security_opt: [no-new-privileges:true]");
    expect(compose).toContain("cpus: 0.50");
    expect(compose).toContain("mem_limit: 512m");
    expect(compose).toContain(
      "POSTGRES_INITDB_ARGS: --auth-host=scram-sha-256 --auth-local=scram-sha-256",
    );
    expect(compose).not.toContain("--auth-local=peer");
    expect(compose).toContain("PGPASSWORD=\"$$(tr -d");
    expect(compose).toContain("psql -h 127.0.0.1 -U askrigor_migrator");
    expect(compose).toContain("-Atqc 'SELECT 1'");
    expect(compose).not.toContain("test: [CMD-SHELL, pg_isready");
    expect(compose).toMatch(/living_evidence_private:\n\s+internal: true/u);
    expect(compose).not.toContain("annas-postgres");
  });

  it("gives research-mcp the owner's maps folder read-only from the overlay, which every release installs (#418)", async () => {
    const compose = await read("infra/living-evidence-production/compose.yaml");
    const runbook = await read("infra/living-evidence-production/README.md");
    // research-mcp's own volumes: from its volumes key to the next key at the same depth.
    const service = compose.slice(compose.indexOf("  research-mcp:\n"), compose.indexOf("\n  living-evidence-postgres:\n"));
    const volumes = service.slice(service.indexOf("    volumes:\n") + "    volumes:\n".length);
    const mounts = [...volumes.slice(0, volumes.search(/^ {4}\S/mu)).matchAll(/^ {6}- (\S+)$/gmu)].map(([, mount]) => mount);
    expect(mounts).toEqual([
      "/opt/askrigor/state/reddit-reader:/run/askrigor-reddit-reader:ro",
      "/opt/askrigor/state/private-comment-maps:/var/lib/askrigor-private-comment-maps:ro",
      // Owner answers 221 and 298b: the Claude API key file of AskRigor's own planning call, read-only.
      "/opt/askrigor/state/claude-api:/run/askrigor-claude-api:ro",
      // The planning call's count of the day's spend and of each account's plans, kept across a restart: the one
      // folder of these the service writes, so it is not read-only.
      "/opt/askrigor/state/research-planner:/run/askrigor-research-planner",
      "/opt/annas/credit-monitor:/run/infoaccess-credits:ro",
    ]);
    expect(runbook).toContain(`\`${mounts[2]}\``);
    expect(runbook).toContain("`ASKRIGOR_RESEARCH_PLANNER_KEY_FILE=/run/askrigor-claude-api/key`");
    expect(runbook).toContain(`\`${mounts[3]}\``);
    expect(runbook).toContain("`ASKRIGOR_RESEARCH_PLANNER_STATE_FILE=/run/askrigor-research-planner/state.json`");
    expect(runbook).toContain(mounts[4]!);
    expect(service).toContain("ASKRIGOR_OPENALEX_CREDIT_SNAPSHOT_PATH: /run/infoaccess-credits/openalex.json");
    // The runbook quotes that mount, adds none by hand, and its setting names a file inside it.
    expect(runbook).toContain(`\`${mounts[1]}\``);
    expect(runbook).toContain("Add no mount by hand");
    expect(runbook).not.toContain("Add to the `research-mcp` service a read-only bind mount");
    expect(runbook).toContain(
      "`ASKRIGOR_PRIVATE_COMMENT_MAPS_FILE=/var/lib/askrigor-private-comment-maps/comment-maps.json`");
  });

  it("creates a dedicated default-read-only role with no mutation grant", async () => {
    const init = await read("infra/living-evidence-production/init-reader.sh");

    expect(init).toContain("CREATE ROLE askrigor_reader LOGIN PASSWORD");
    expect(init).toContain("default_transaction_read_only = on");
    expect(init).toContain("GRANT USAGE ON SCHEMA living_evidence TO askrigor_reader");
    expect(init).toContain("GRANT SELECT ON TABLES TO askrigor_reader");
    expect(init).not.toMatch(/GRANT\s+(?:INSERT|UPDATE|DELETE|TRUNCATE|CREATE)\b/iu);
    expect(init).not.toContain("set -x");
  });

  it("provisions a table-scoped evidence-gap intake role without create or delete access", async () => {
    const compose = await read("infra/living-evidence-production/compose.yaml");
    const provision = await read(
      "infra/living-evidence-production/provision-evidence-gap-role.sh",
    );

    expect(compose).toMatch(
      /secrets:\n\s+- living_evidence_migrator_password\n\s+- living_evidence_reader_password\n\s+- evidence_gap_intake_password\n\s+- research_access_password\n\s+- research_review_password/u,
    );
    expect(compose).toContain(
      "ASKRIGOR_EVIDENCE_GAP_INTAKE_PASSWORD_FILE: /run/secrets/evidence_gap_intake_password",
    );
    expect(compose).toContain(
      "/opt/askrigor/living-evidence/provision-evidence-gap-role.sh:/usr/local/bin/provision-evidence-gap-role:ro",
    );
    expect(provision).toContain(
      "CREATE ROLE askrigor_evidence_gap_intake LOGIN PASSWORD",
    );
    expect(provision).toContain(
      "REVOKE ALL ON ALL TABLES IN SCHEMA living_evidence FROM askrigor_evidence_gap_intake",
    );
    expect(provision).toContain(
      "GRANT SELECT, INSERT, UPDATE ON TABLE living_evidence.evidence_gap_submissions",
    );
    expect(provision).toContain(
      "REVOKE TEMPORARY ON DATABASE askrigor_living_evidence FROM PUBLIC",
    );
    expect(provision).toContain("REVOKE CREATE ON SCHEMA public FROM PUBLIC");
    expect(provision).not.toMatch(/GRANT\s+(?:DELETE|TRUNCATE|CREATE)\b/iu);
    expect(provision).not.toContain("GRANT SELECT ON ALL TABLES");
    expect(provision).not.toContain("set -x");
  });

  it("provisions a function-only owner review role without table or writer grants", async () => {
    const compose = await read("infra/living-evidence-production/compose.yaml");
    const provision = await read(
      "infra/living-evidence-production/provision-research-review-role.sh",
    );
    const migration = await read(
      "packages/evidence-repository/migrations/0010_research_contribution_review.sql",
    );

    expect(compose).toContain(
      "ASKRIGOR_RESEARCH_REVIEW_PASSWORD_FILE: /run/secrets/research_review_password",
    );
    expect(compose).toContain(
      "/opt/askrigor/living-evidence/provision-research-review-role.sh:/usr/local/bin/provision-research-review-role:ro",
    );
    expect(provision).toContain(
      "CREATE ROLE askrigor_research_review LOGIN PASSWORD",
    );
    expect(provision).toContain(
      "REVOKE ALL ON ALL TABLES IN SCHEMA living_evidence FROM askrigor_research_review",
    );
    expect(provision).toContain(
      "GRANT EXECUTE ON FUNCTION living_evidence.inspect_research_contribution_proposal",
    );
    expect(provision).toContain(
      "GRANT EXECUTE ON FUNCTION living_evidence.decide_research_contribution_proposal",
    );
    expect(provision).not.toMatch(/GRANT\s+(?:SELECT|INSERT|UPDATE|DELETE|TRUNCATE|CREATE)\s+ON\s+TABLE/iu);
    expect(provision).not.toContain("GRANT SELECT ON ALL TABLES");
    expect(provision).not.toContain("set -x");
    expect(migration).toContain("CREATE TABLE IF NOT EXISTS research_contribution_promotions");
    expect(migration).toContain("SECURITY DEFINER");
    expect(migration).toContain("RESEARCH_CONTRIBUTION_REVIEW_PAYLOAD_MISMATCH");
    expect(migration).toContain("RESEARCH_CONTRIBUTION_REVIEW_CONFLICT");
  });

  it("adds the FAILED promotion state and one review context function, still function-only (owner answer 138b)", async () => {
    const provision = await read(
      "infra/living-evidence-production/provision-research-review-role.sh",
    );
    const migration = await read(
      "packages/evidence-repository/migrations/0012_research_contribution_merging.sql",
    );

    expect(await read("packages/evidence-repository/src/postgres.ts")).toContain('"0012_research_contribution_merging"');
    expect(provision).toContain(
      "GRANT EXECUTE ON FUNCTION living_evidence.inspect_research_contribution_context(uuid)\n  TO askrigor_research_review;",
    );
    // The three contribution functions, then migration 0017's five Atlas functions (Atlas phase 2), migration 0019's
    // six held YouTube findings functions (owner answer 173), migration 0021's six publication functions and migration
    // 0022's five moderation functions (decision 171), and since then 0024's, 0025's, 0026's, 0027's and 0030's,
    // 0037's dossier erasure (AskRigor#477 stage 1), 0040's eleven dossier publication functions (stage 2), 0041's
    // showing that records how, 0042's sixteen person-claim functions (Atlas Release B) and 0043's three news functions
    // (Atlas news, stage 1), plus 0060’s lookup by digest and position and 0079’s four declaration/override functions, plus the reader-holds-copy, 0080 tag-correction and 0081 report/row grants, and 0083’s three claim-source functions, plus four research-request functions, and two tradition functions.
    expect(provision.match(/GRANT EXECUTE ON FUNCTION/gu)).toHaveLength(96);
    expect(migration).toContain("ADD COLUMN IF NOT EXISTS failure_code text");
    expect(migration).toContain("ADD COLUMN IF NOT EXISTS failed_at timestamptz");
    expect(migration).toContain("(status = 'FAILED' AND completed_at IS NULL");
    expect(migration).toContain("SECURITY DEFINER");
    expect(migration).toContain("REVOKE ALL ON FUNCTION inspect_research_contribution_context(uuid) FROM PUBLIC;");
  });

  it("ships review identity indexing and the separate owner-only publication topic update", async () => {
    const repository = await read("packages/evidence-repository/src/postgres.ts");
    const review = await read("infra/living-evidence-production/provision-research-review-role.sh");
    const access = await read("infra/living-evidence-production/provision-research-access-role.sh");
    const index = await read("packages/evidence-repository/migrations/0046_research_review_identity_index.sql");
    const topics = await read("packages/evidence-repository/migrations/0047_atlas_publication_topics.sql");
    expect(repository).toContain('"0045_research_error_log",\n      "0046_research_review_identity_index",\n' +
      '      "0047_atlas_publication_topics",');
    expect(index).toContain("USING gin ((review_identity_keys -> 'hashes'))");
    expect(index).toContain("(other.review_identity_keys -> 'keys') ?| (SELECT keys FROM own)");
    expect(index).toContain("REVOKE ALL ON FUNCTION research_contribution_identity_keys(jsonb) FROM PUBLIC;");
    expect(access).toContain("GRANT EXECUTE ON FUNCTION living_evidence.research_contribution_identity_keys(jsonb)");
    expect(review).not.toContain("research_contribution_identity_keys");
    expect(review).toContain("GRANT EXECUTE ON FUNCTION living_evidence.set_atlas_publication_topic(text, text, text)");
    expect(access).not.toContain("set_atlas_publication_topic");
    expect(topics).toContain("REVOKE ALL ON FUNCTION set_atlas_publication_topic(text, text, text) FROM PUBLIC;");
    expect(topics).not.toMatch(/SET (?:state|atlas_number|published_json|kept_for_research_at)\b/u);
  });

  it("provisions a proposal-only reciprocal research role without canonical writer authority", async () => {
    const compose = await read("infra/living-evidence-production/compose.yaml");
    const provision = await read(
      "infra/living-evidence-production/provision-research-access-role.sh",
    );

    expect(compose).toContain(
      "ASKRIGOR_RESEARCH_ACCESS_PASSWORD_FILE: /run/secrets/research_access_password",
    );
    expect(compose).toContain(
      "/opt/askrigor/living-evidence/provision-research-access-role.sh:/usr/local/bin/provision-research-access-role:ro",
    );
    expect(provision).toContain(
      "CREATE ROLE askrigor_research_access LOGIN PASSWORD",
    );
    expect(provision).toContain(
      "GRANT SELECT, INSERT ON TABLE living_evidence.research_use_accounts",
    );
    expect(provision).toContain(
      "GRANT UPDATE (status, mode, notice_version, agreement_json, activated_at, revoked_at, updated_at,\n" +
      "  plain_answer_note, detailed_lesson_reports, findings_save, notice_accepted_by, notice_accepted_at,\n" +
      "  research_style, check_back_minutes, adjustment_detail, learn_menu_choices)\n" +
      "  ON TABLE living_evidence.research_use_accounts",
    );
    expect(provision).not.toContain("GRANT SELECT, INSERT, UPDATE ON TABLE living_evidence.research_use_accounts");
    expect(provision).toContain(
      "GRANT SELECT ON TABLE living_evidence.research_private_entitlements",
    );
    expect(provision).toContain(
      "GRANT SELECT, INSERT ON TABLE living_evidence.research_contribution_proposals",
    );
    expect(provision).toContain(
      "GRANT EXECUTE ON FUNCTION living_evidence.withdraw_pending_research_contribution_proposals",
    );
    const migration = await read(
      "packages/evidence-repository/migrations/0009_research_contributor_access.sql",
    );
    expect(migration).toContain("research_contribution_proposal_account_guard");
    expect(migration).toContain("RESEARCH_PROPOSAL_ACCOUNT_NOT_FREE_ACTIVE");
    expect(migration).toContain(
      "REVOKE ALL ON FUNCTION enforce_research_contribution_proposal_account()",
    );
    // Owner decision Q11 (2026-09-30): the second free contributor notice, next to the first.
    const notice = await read("packages/evidence-repository/migrations/0011_research_use_notice_v2.sql");
    expect(notice).toContain(
      "notice_version IN ('free-contributor-v1-2026-09-01', 'free-contributor-v2-2026-09-30')",
    );
    expect(notice).toContain("IF NOT EXISTS");
    expect(await read("packages/evidence-repository/src/postgres.ts")).toContain('"0011_research_use_notice_v2"');
    // Owner answer 140b (2026-10-20): the plain-answer note is a choice on the account row, on by default, which the
    // role's table grant already covers; the plain answer itself is never stored.
    const noteSetting = await read("packages/evidence-repository/migrations/0013_research_plain_answer_note.sql");
    expect(noteSetting).toContain("ADD COLUMN IF NOT EXISTS plain_answer_note boolean NOT NULL DEFAULT true");
    expect(noteSetting).not.toMatch(/CREATE TABLE|GRANT/iu);
    expect(await read("packages/evidence-repository/src/postgres.ts")).toContain('"0013_research_plain_answer_note"');
    // Owner answer 143a (2026-10-21): a paid private account's research map is filed only with the user's yes, whose
    // finalization receipt's digest it carries; one yes files one map, and the receipt itself is never stored.
    const mapConsent = await read("packages/evidence-repository/migrations/0014_research_map_consent.sql");
    expect(mapConsent).toContain("ADD COLUMN IF NOT EXISTS consent_receipt_sha256 char(64)");
    expect(mapConsent).toContain("consent_receipt_sha256 IS NULL\n        OR (consent_receipt_sha256 ~ '^[a-f0-9]{64}$' AND proposal_kind = 'RESEARCH_FRONTIER')");
    expect(mapConsent).toContain("CREATE UNIQUE INDEX IF NOT EXISTS research_contribution_proposals_consent_idx");
    expect(mapConsent).toContain("NEW.proposal_kind <> 'RESEARCH_FRONTIER' OR NEW.consent_receipt_sha256 IS NULL");
    expect(mapConsent).not.toMatch(/CREATE TABLE|GRANT/iu);
    expect(await read("packages/evidence-repository/src/postgres.ts")).toContain('"0014_research_map_consent"');
    // Owner question 154 (2026-10-21): detailed lesson reports are a choice on the account row, off by default, which
    // the role's settings grant covers; a report itself is stored only in the private lessons repository.
    const lessonReports = await read("packages/evidence-repository/migrations/0015_research_detailed_lesson_reports.sql");
    expect(lessonReports).toContain("ADD COLUMN IF NOT EXISTS detailed_lesson_reports boolean NOT NULL DEFAULT false");
    expect(lessonReports).not.toMatch(/CREATE TABLE|GRANT|DROP|DELETE|UPDATE/iu);
    const findingsSave = await read("packages/evidence-repository/migrations/0023_research_findings_save_switch.sql");
    expect(findingsSave).toContain("ADD COLUMN IF NOT EXISTS findings_save boolean NOT NULL DEFAULT true");
    expect(findingsSave).toContain("A setting only; no findings card is stored here.");
    expect(findingsSave).not.toMatch(/CREATE TABLE|GRANT|DROP|DELETE|UPDATE/iu);
    expect(await read("packages/evidence-repository/src/postgres.ts"))
      .toContain('"0022_atlas_votes_comments",\n      "0023_research_findings_save_switch",');
    // Owner answers 159 (1b and 7) and 160b (2026-10-22): the third free contributor notice, next to the first two.
    // It replaces 0011's constraint under 0011's name, so 0011 run again neither drops nor re-adds it, and only while
    // the constraint lacks the third version.
    const noticeV3 = await read("packages/evidence-repository/migrations/0016_research_use_notice_v3.sql");
    expect(noticeV3).toContain(
      "notice_version IN ('free-contributor-v1-2026-09-01', 'free-contributor-v2-2026-09-30', 'free-contributor-v3-2026-10-22')",
    );
    expect(noticeV3).toContain("pg_get_constraintdef(oid) NOT LIKE '%free-contributor-v3-2026-10-22%'");
    expect(noticeV3.match(/research_use_accounts_free_notice_check/gu)).toHaveLength(4);
    expect(noticeV3).toContain("IF NOT EXISTS");
    expect(noticeV3).not.toMatch(/CREATE TABLE|GRANT|DELETE|UPDATE/iu);
    // Owner answer 171: the same constraint now admits exactly v1 to v4, under the same idempotence guard.
    const noticeV4 = await read("packages/evidence-repository/migrations/0020_research_use_notice_v4.sql");
    expect(noticeV4).toContain(
      "notice_version IN ('free-contributor-v1-2026-09-01', 'free-contributor-v2-2026-09-30', 'free-contributor-v3-2026-10-22', 'free-contributor-v4-2026-10-25')",
    );
    expect(noticeV4).toContain("pg_get_constraintdef(oid) NOT LIKE '%free-contributor-v4-2026-10-25%'");
    expect(noticeV4.match(/research_use_accounts_free_notice_check/gu)).toHaveLength(4);
    expect(noticeV4).toContain("IF NOT EXISTS");
    expect(noticeV4).not.toMatch(/CREATE TABLE|GRANT|DELETE|UPDATE/iu);
    // Owner answer 253a: and now v1 to v5, under the same idempotence guard.
    const noticeV5 = await read("packages/evidence-repository/migrations/0028_research_use_notice_v5.sql");
    expect(noticeV5).toContain(
      "notice_version IN ('free-contributor-v1-2026-09-01', 'free-contributor-v2-2026-09-30', 'free-contributor-v3-2026-10-22', 'free-contributor-v4-2026-10-25', 'free-contributor-v5-2026-11-05')",
    );
    expect(noticeV5).toContain("pg_get_constraintdef(oid) NOT LIKE '%free-contributor-v5-2026-11-05%'");
    expect(noticeV5.match(/research_use_accounts_free_notice_check/gu)).toHaveLength(4);
    expect(noticeV5).toContain("IF NOT EXISTS");
    expect(noticeV5).not.toMatch(/CREATE TABLE|GRANT|DELETE|UPDATE/iu);
    // Owner answer 307b (a card may link a YouTube video that a person named): and now v1 to v6, under the same
    // idempotence guard, with 0028 among the migrations every migrate applies again first.
    const noticeV6 = await read("packages/evidence-repository/migrations/0036_research_use_notice_v6.sql");
    expect(noticeV6).toContain(
      "notice_version IN ('free-contributor-v1-2026-09-01', 'free-contributor-v2-2026-09-30', 'free-contributor-v3-2026-10-22', 'free-contributor-v4-2026-10-25', 'free-contributor-v5-2026-11-05', 'free-contributor-v6-2026-11-15')",
    );
    expect(noticeV6).toContain("pg_get_constraintdef(oid) NOT LIKE '%free-contributor-v6-2026-11-15%'");
    expect(noticeV6.match(/research_use_accounts_free_notice_check/gu)).toHaveLength(4);
    expect(noticeV6).toContain("IF NOT EXISTS");
    expect(noticeV6).not.toMatch(/CREATE TABLE|GRANT|DELETE|UPDATE/iu);
    expect(noticeV6).toContain("Every migrate applies 0011, 0016, 0020 and 0028 again first");
    expect(noticeV6).toContain("Owner answer 307b (15 November 2026)");
    expect(await read("packages/evidence-repository/src/postgres.ts"))
      .toContain('"0015_research_detailed_lesson_reports",\n      "0016_research_use_notice_v3",\n      "0017_atlas_findings",\n');
    expect(provision).not.toMatch(
      /GRANT\s+(?:DELETE|TRUNCATE|CREATE)\b/iu,
    );
    expect(provision).not.toContain("GRANT INSERT ON TABLE living_evidence.research_private_entitlements");
    expect(provision).not.toContain("GRANT SELECT ON ALL TABLES");
    expect(provision).not.toContain("analysis_versions");
    expect(provision).not.toContain("frontier_contributions");
    expect(provision).not.toContain("set -x");
  });

  // Owner answer 307b (15 November 2026): notice version 6, for a rollback to an image that reads only v1 to v5.
  it("ships the v6 hold/restore pair and its disposable PostgreSQL acceptance (owner answer 307b)", async () => {
    const hold = await read("infra/living-evidence-production/research-use-notice-v6-hold.sql");
    const restore = await read("infra/living-evidence-production/research-use-notice-v6-restore.sql");
    expect(hold).toContain("CREATE TABLE IF NOT EXISTS research_use_notice_v6_hold");
    expect(hold).toContain("REVOKE ALL ON TABLE research_use_notice_v6_hold FROM PUBLIC");
    expect(hold).toContain("acl.grantee <> class.relowner");
    expect(hold).toContain("ON CONFLICT (account_key) DO NOTHING");
    expect(hold).toContain("WHERE notice_version = 'free-contributor-v6-2026-11-15'");
    expect(hold).toContain("AND account.notice_version = 'free-contributor-v6-2026-11-15'");
    expect(hold).toContain("GREATEST(now(), created_at, updated_at)");
    expect(hold).toContain("SET status = 'REVOKED'");
    expect(hold).not.toMatch(/DELETE FROM|UPDATE research_contribution_proposals|UPDATE atlas_/u);
    for (const guard of [
      "account.status = 'REVOKED'", "account.mode IS NULL", "account.notice_version IS NULL",
      "account.revoked_at = hold.held_at", "account.updated_at = hold.held_at",
    ]) expect(restore).toContain(guard);
    expect(restore).toContain("DELETE FROM research_use_notice_v6_hold");
    expect(restore).toContain("\\if :hold_exists");
    // The statements are the v5 pair's with only the version changed, so what the v5 pair's Docker acceptance showed
    // of them holds here too.
    const statements = (sql: string) => sql.split("\n").filter((line) => !line.startsWith("--")).join("\n");
    const asV6 = (sql: string) => statements(sql)
      .replaceAll("free-contributor-v5-2026-11-05", "free-contributor-v6-2026-11-15")
      .replaceAll("v5", "v6").replaceAll("v1 to v4", "v1 to v5");
    const v5Hold = await read("infra/living-evidence-production/research-use-notice-v5-hold.sql");
    const v5Restore = await read("infra/living-evidence-production/research-use-notice-v5-restore.sql");
    expect(statements(hold)).toBe(asV6(v5Hold));
    expect(statements(restore)).toBe(asV6(v5Restore));
    // How the notice was accepted (migration 0031) is left to the account table's trigger: no statement of either
    // script names the pair, the hold says so, and the acceptance checks that the hold clears it and the restore leaves
    // it not recorded, for a person's yes and for the owner's standing instruction alike.
    for (const script of [hold, restore]) expect(statements(script)).not.toMatch(/notice_accepted_(?:by|at)/u);
    expect(hold).toContain("How the notice was accepted (notice_accepted_by and notice_accepted_at,");
    expect(restore).toContain("a restored\n-- account's way of acceptance reads as not recorded.");
    const runner = await read("scripts/run-research-use-notice-v6-rollback-acceptance.sh");
    expect(runner).toContain("phase seed\nrun_sql \"$hold\"\nrun_sql \"$hold\"\nphase after-hold\nphase reenroll-v5\nrun_sql \"$restore\"\nrun_sql \"$restore\"\nphase after-restore");
    const acceptance = await read("scripts/research-use-notice-v6-rollback-acceptance.mts");
    expect(acceptance).toContain("[V1, V2, V3, V4, V5]");
    expect(acceptance).toContain('const V6 = "free-contributor-v6-2026-11-15"');
    expect(acceptance).toContain('const STANDING = "OWNER_STANDING_INSTRUCTION_2026_11_06"');
    for (const check of ["NEWER_ROW_OVERWRITTEN", "NOT_RESTORED_EXACTLY", "HOLD_NOT_EMPTIED", "SETTINGS_CHANGED",
      "HOLD_READABLE_BY_RUNTIME_ROLE", "HOLD_READABLE_BY_READER", "OTHER_TABLE_CHANGED_", "ACCEPTANCE_NOT_CLEARED",
      "ACCEPTANCE_NOT_LEFT_UNRECORDED"]) {
      expect(acceptance).toContain(check);
    }
    expect(await read("package.json")).toContain('"contributor-access:notice-v6-rollback-acceptance": "bash scripts/run-research-use-notice-v6-rollback-acceptance.sh"');
    expect(await read("infra/living-evidence-production/README.md")).toContain("Undo no migration: 0036 stays");
  });

  it("ships the v5 hold/restore pair and its disposable PostgreSQL acceptance (owner answer 253a)", async () => {
    const hold = await read("infra/living-evidence-production/research-use-notice-v5-hold.sql");
    const restore = await read("infra/living-evidence-production/research-use-notice-v5-restore.sql");
    expect(hold).toContain("CREATE TABLE IF NOT EXISTS research_use_notice_v5_hold");
    expect(hold).toContain("REVOKE ALL ON TABLE research_use_notice_v5_hold FROM PUBLIC");
    expect(hold).toContain("acl.grantee <> class.relowner");
    expect(hold).toContain("ON CONFLICT (account_key) DO NOTHING");
    expect(hold).toContain("WHERE notice_version = 'free-contributor-v5-2026-11-05'");
    expect(hold).toContain("AND account.notice_version = 'free-contributor-v5-2026-11-05'");
    expect(hold).toContain("GREATEST(now(), created_at, updated_at)");
    expect(hold).not.toMatch(/DELETE FROM|UPDATE research_contribution_proposals|UPDATE atlas_/u);
    for (const guard of [
      "account.status = 'REVOKED'", "account.mode IS NULL", "account.notice_version IS NULL",
      "account.revoked_at = hold.held_at", "account.updated_at = hold.held_at",
    ]) expect(restore).toContain(guard);
    expect(restore).toContain("DELETE FROM research_use_notice_v5_hold");
    const runner = await read("scripts/run-research-use-notice-v5-rollback-acceptance.sh");
    expect(runner).toContain("phase seed\nrun_sql \"$hold\"\nrun_sql \"$hold\"\nphase after-hold\nphase reenroll-v4\nrun_sql \"$restore\"\nrun_sql \"$restore\"\nphase after-restore");
    const acceptance = await read("scripts/research-use-notice-v5-rollback-acceptance.mts");
    expect(acceptance).toContain("[V1, V2, V3, V4]");
    expect(acceptance).toContain('const V5 = "free-contributor-v5-2026-11-05"');
    expect(await read("package.json")).toContain('"contributor-access:notice-v5-rollback-acceptance": "bash scripts/run-research-use-notice-v5-rollback-acceptance.sh"');
  });

  it("locks and checks the same account for a private dossier and its refusal marks", async () => {
    const sql = await read("packages/evidence-repository/migrations/0071_dossier_privacy_marks.sql");
    expect(sql).toContain("REVOKE ALL ON FUNCTION dossier_save_allowed(text) FROM PUBLIC;");
    expect(sql).toContain("IF NOT __SCHEMA__.dossier_save_allowed(target_account_key) THEN");
    expect(sql).toContain("IF NOT __SCHEMA__.dossier_save_allowed(p_account) THEN");
    expect(sql.match(/free-contributor-v6-2026-11-15/gu)).toHaveLength(1);
    expect(sql).toContain("FOR NO KEY UPDATE");
    expect(sql).toContain("RAISE EXCEPTION 'RESEARCH_DOSSIER_ACCOUNT_REFUSED'");
  });

  it("updates each earlier verified-bases constraint only while it lacks zero_record_search", async () => {
    const migration = await read("packages/evidence-repository/migrations/0072_zero_record_search.sql");
    for (const table of ["atlas_finding_versions", "held_youtube_findings"]) {
      const name = table + "_verified_bases_check";
      const block = migration.split("IF EXISTS (").find(part => part.includes("DROP CONSTRAINT " + name));
      expect(block).toContain(`conrelid = '${table}'::regclass`);
      expect(block).toContain(`conname = '${name}'`);
      expect(block).toContain("position('zero_record_search' in pg_get_constraintdef(oid)) = 0");
      expect(block).toContain("IF NOT EXISTS (");
      expect(block).toContain("ADD CONSTRAINT " + name);
    }
  });

  // Owner answers 254a and 255a: forum reading is a verified basis, and an Atlas version keeps the research behind it,
  // which an erasure removes whole.
  it("ships migration 0029, the research behind each finding, with its erasure", async () => {
    const migration = await read("packages/evidence-repository/migrations/0029_atlas_research_behind.sql");
    expect(migration).toContain("ADD COLUMN IF NOT EXISTS research jsonb");
    expect(migration).toContain('verified_bases <@ \'["full_text_audit", "bounded_absence", "research_correction", "forum_read"]\'::jsonb');
    expect(migration).toContain('"research_correction", "forum_read"]\'::jsonb');
    expect(migration).toContain("research = NULL");
    expect(migration).toContain("OR erased.research IS NOT NULL");
    expect(migration).toContain("research_columns := ARRAY['research']");
    expect(migration).not.toMatch(/CREATE TABLE|GRANT|DELETE FROM|SECURITY DEFINER/u);
    expect(migration).toContain("Renumber this migration when the Atlas stack next takes");
  });

  it("ships the v4 hold/restore pair and its disposable PostgreSQL acceptance", async () => {
    const hold = await read("infra/living-evidence-production/research-use-notice-v4-hold.sql");
    const restore = await read("infra/living-evidence-production/research-use-notice-v4-restore.sql");
    expect(hold).toContain("CREATE TABLE IF NOT EXISTS research_use_notice_v4_hold");
    expect(hold).toContain("REVOKE ALL ON TABLE research_use_notice_v4_hold FROM PUBLIC");
    expect(hold).toContain("acl.grantee <> class.relowner");
    expect(hold).toContain("ON CONFLICT (account_key) DO NOTHING");
    expect(hold).toContain("WHERE notice_version = 'free-contributor-v4-2026-10-25'");
    expect(hold).toContain("AND account.notice_version = 'free-contributor-v4-2026-10-25'");
    expect(hold).toContain("GREATEST(now(), created_at, updated_at)");
    expect(hold).toContain("SET status = 'REVOKED'");
    expect(hold).not.toMatch(/DELETE FROM|UPDATE research_contribution_proposals|UPDATE atlas_/u);
    for (const guard of [
      "account.status = 'REVOKED'", "account.mode IS NULL", "account.notice_version IS NULL",
      "account.revoked_at = hold.held_at", "account.updated_at = hold.held_at",
    ]) expect(restore).toContain(guard);
    expect(restore).toContain("DELETE FROM research_use_notice_v4_hold");
    expect(restore).toContain("\\if :hold_exists");
    const runner = await read("scripts/run-research-use-notice-v4-rollback-acceptance.sh");
    expect(runner).toContain("phase seed\nrun_sql \"$hold\"\nrun_sql \"$hold\"\nphase after-hold\nphase reenroll-v3\nrun_sql \"$restore\"\nrun_sql \"$restore\"\nphase after-restore");
    const acceptance = await read("scripts/research-use-notice-v4-rollback-acceptance.mts");
    expect(acceptance).toContain("[V1, V2, V3]");
    expect(acceptance).toContain('const V4 = "free-contributor-v4-2026-10-25"');
    for (const check of ["NEWER_ROW_OVERWRITTEN", "NOT_RESTORED_EXACTLY", "HOLD_NOT_EMPTIED", "SETTINGS_CHANGED",
      "HOLD_READABLE_BY_RUNTIME_ROLE", "HOLD_READABLE_BY_READER", "OTHER_TABLE_CHANGED_"]) {
      expect(acceptance).toContain(check);
    }
    expect(await read("package.json")).toContain('"contributor-access:notice-v4-rollback-acceptance": "bash scripts/run-research-use-notice-v4-rollback-acceptance.sh"');
    expect(await read("infra/living-evidence-production/README.md")).toContain("Undo no migration: 0020 stays");
  });

  it("separates the public reader from the one-shot writer and declares rollback", async () => {
    const compose = await read("infra/living-evidence-production/compose.yaml");
    const config = await read("apps/research-mcp/src/config.ts");
    const registration = await read("apps/research-mcp/src/register-tools.ts");
    const runbook = await read("infra/living-evidence-production/README.md");

    expect(compose).toContain("living-evidence-admin:");
    expect(compose).toContain("profiles: [living-evidence-admin]");
    expect(compose).toContain("/opt/askrigor/living-evidence-writer.env");
    expect(config).toContain("ASKRIGOR_LIVING_EVIDENCE_READER_DATABASE_URL");
    expect(registration).not.toContain("ASKRIGOR_LIVING_EVIDENCE_WRITER_DATABASE_URL");
    expect(runbook).toContain("Automatic public-run canonical write-through is not part of this");
    expect(runbook).toContain("Repository rows are retained.");
    expect(runbook).toContain("The unrelated annas-postgres-1 service is never used.");
    expect(runbook).toContain("root-owned, group 70, mode 0440");
  });

  it("ships migration 0017's append-only Atlas tables after 0016, with private review state (Atlas phase 2)", async () => {
    const migration = await read("packages/evidence-repository/migrations/0017_atlas_findings.sql");
    const repository = await read("packages/evidence-repository/src/postgres.ts");

    // Atlas migrations follow 0016; 0019 holds the findings drawn from YouTube comments (owner answer 173), 0020
    // widens the notice constraint for v4, 0021 adds the publications, 0022 the votes and comments, 0023 the
    // findings save switch (decision 171), 0024 the findings kept for research (owner answers 229a and 231a), 0025 the
    // placements under Health, 0026 people's reports (owner answer 229a), 0027 a problem's rows at a glance, 0028
    // notice version 5 (owner answer 253a), 0029 the research behind each finding (owner answers 254a and 255a) and
    // 0030 the findings that challenge the usual view (the owner, 6 November 2026). After the account migrations 0031
    // to 0035 comes 0036, notice version 6 (owner answer 307b); last, 0044, a yes given on the terms page at sign-in
    // (owner answer 419a).
    expect(repository).toContain(
      '"0016_research_use_notice_v3",\n      "0017_atlas_findings",\n      "0018_atlas_card_fields",\n      ' +
      '"0019_held_youtube_findings",\n      "0020_research_use_notice_v4",\n      "0021_atlas_publications",\n      ' +
      '"0022_atlas_votes_comments",\n      "0023_research_findings_save_switch",\n      "0024_atlas_kept_for_research",\n      ' +
      '"0025_atlas_placements",\n      "0026_atlas_reports",\n      "0027_atlas_glance_rows",\n      ' +
      '"0028_research_use_notice_v5",\n      "0029_atlas_research_behind",\n      "0030_atlas_challenges",\n      ' +
      '"0031_research_notice_acceptance",\n      "0032_research_call_record",\n      "0033_research_steering",\n      ' +
      '"0034_research_call_record_plan_next",\n      "0035_research_menu_learning",\n      ' +
      '"0036_research_use_notice_v6",\n      "0037_research_dossiers",\n      ' +
      '"0038_research_proposal_idempotency_index",\n      "0039_gemini_oauth_store",\n      "0040_research_dossier_publications",\n      ' +
      '"0041_atlas_show_saved_findings",\n      "0042_atlas_person_readings",\n      "0043_atlas_news_items",\n      ' +
      '"0044_research_notice_sign_in_page",\n      "0045_research_error_log",');
    // append_only_guard on exactly the eight canonical tables; the two private review tables are not among them.
    const guarded = migration.slice(migration.indexOf("FOREACH table_name IN ARRAY ARRAY["));
    expect([...guarded.slice(0, guarded.indexOf("] LOOP")).matchAll(/'([a-z_]+)'/gu)].map(([, table]) => table))
      .toEqual(ATLAS_CANONICAL_TABLES);
    expect(migration).toContain(
      "'CREATE TRIGGER append_only_guard BEFORE UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION reject_living_evidence_mutation()'",
    );
    for (const table of [...ATLAS_CANONICAL_TABLES, "atlas_card_decisions", "atlas_finding_intents"]) {
      expect(migration).toContain(`CREATE TABLE IF NOT EXISTS ${table} (`);
    }
    // Canonical rows never hold a card reference, a thread key, a receipt, an account, an answer quote, or YouTube
    // or community data.
    for (const table of ATLAS_CANONICAL_TABLES) {
      const start = migration.indexOf(`CREATE TABLE IF NOT EXISTS ${table} (`);
      const block = migration.slice(start, migration.indexOf("\n);", start));
      expect(block).not.toMatch(/card_number|card_sha256|thread|account|receipt|answer_quote|youtube|comment/iu);
    }
    expect(migration).toContain("CREATE SEQUENCE IF NOT EXISTS atlas_public_number_seq AS bigint START WITH 1001");
    expect(migration).toContain("CREATE OR REPLACE VIEW atlas_finding_current AS");
    expect(migration).toContain("CONSTRAINT atlas_finding_intents_v1_state_check CHECK (");
  });

  it("keeps the living-evidence acceptance's pinned migration chain equal to the migrate list and the migration files", async () => {
    // CI's database step compares the migrations a fresh database records with the chain pinned in the acceptance
    // script. Twice (0017, 0018) a new migration was missing from that pin and only CI found it; this check runs in
    // verify. The pin stays an exact list: the pin, migrate's list and the migration files must name the same
    // migrations; the explicitly pinned application order is separate from filename sort order (down migrations aside).
    const repository = await read("packages/evidence-repository/src/postgres.ts");
    const acceptance = await read("scripts/living-evidence-task-acceptance.mts");
    const migrate = repository.slice(repository.indexOf("async migrate(): Promise<void>"));
    const migrateList = [...migrate.slice(0, migrate.indexOf("].map(")).matchAll(/"(\d{4}_[a-z0-9_]+)"/gu)]
      .map(([, id]) => id);
    const pinned = acceptance.match(/"(0001_living_evidence(?:,\d{4}_[a-z0-9_]+)*)"/u)?.[1]?.split(",");
    const files = (await readdir(new URL("packages/evidence-repository/migrations/", root)))
      .filter((name) => /^\d{4}_[a-z0-9_]+\.sql$/u.test(name) && !name.endsWith("_down.sql"))
      .map((name) => name.slice(0, -".sql".length))
      .sort();
    expect(migrateList.length).toBeGreaterThanOrEqual(19);
    expect(pinned).toEqual(migrateList);
    expect(files).toEqual([...migrateList].sort());
    expect(migrateList.slice(-10)).toEqual(["0088_atlas_research_requests","0063_research_privacy","0069_conversation_learning",
      "0052_atlas_also_in","0079_atlas_classification","0080_atlas_topic_tags","0081_atlas_report_glance_reader_places","0089_atlas_traditions","0091_ncbi_pmc_error_source","0092_research_use_notice_v7"]);
  });

  it("grants only the current five Atlas review functions, revoked from PUBLIC", async () => {
    const migration = await read("packages/evidence-repository/migrations/0017_atlas_findings.sql");
    const provision = await read("infra/living-evidence-production/provision-research-review-role.sh");

    const functions = migration.split("CREATE OR REPLACE FUNCTION ").slice(1).map((chunk) => ({
      name: chunk.slice(0, chunk.indexOf("(")),
      header: chunk.slice(0, chunk.indexOf("AS $")),
    }));
    expect(functions.filter(({ header }) => header.includes("SECURITY DEFINER")).map(({ name }) => name).sort())
      .toEqual([...ATLAS_REVIEW_FUNCTIONS].sort());
    for (const { name } of functions) {
      // 0001's trigger function keeps the ACL 0001 gives it.
      if (name === "reject_living_evidence_mutation") continue;
      expect(migration).toMatch(new RegExp(`REVOKE ALL ON FUNCTION ${name}\\([^;]*\\) FROM PUBLIC;`, "u"));
    }
    const roles = await read("packages/evidence-repository/migrations/0060_atlas_reviewed_duplicate_hash.sql");
    for (const name of ["inspect_atlas_cards_with_role", "decide_atlas_card_item_with_role", "atlas_published_positions"]) {
      const definition = roles.split(`CREATE OR REPLACE FUNCTION ${name}(`)[1]?.split("AS $function$")[0];
      expect(definition).toContain("SECURITY DEFINER\nSET search_path = __SCHEMA__, pg_catalog, pg_temp");
    }
    const current = ATLAS_REVIEW_FUNCTIONS.map((name) =>
      name === "inspect_atlas_cards" || name === "decide_atlas_card_item" ? name + "_with_role" : name);
    const granted = [...provision.matchAll(/GRANT EXECUTE ON FUNCTION living_evidence\.([a-z_]+)\(/gu)].map(([, name]) => name);
    expect(granted.filter((name) => name!.includes("atlas")))
      .toEqual([...current, ...ATLAS_PUBLICATION_FUNCTIONS, "set_atlas_publication_topic", "set_atlas_caller_reviewed_topic",
        "atlas_published_positions", ...ATLAS_MODERATION_FUNCTIONS,
        ...ATLAS_KEPT_FUNCTIONS, "inspect_atlas_traditions", "set_atlas_traditions", ...ATLAS_PLACEMENT_FUNCTIONS, ...ATLAS_ALSO_IN_FUNCTIONS, ...ATLAS_CLASSIFICATION_FUNCTIONS, "correct_atlas_topic_tags", "inspect_atlas_tag_readings", "save_atlas_person_reading_with_tags",
        "claim_atlas_person_reading_with_tags", "fail_atlas_person_reading_with_tags", ...ATLAS_REPORT_REVIEW_FUNCTIONS, ...ATLAS_GLANCE_FUNCTIONS, ...ATLAS_REPORT_GLANCE_READER_FUNCTIONS,
        ...ATLAS_CHALLENGE_FUNCTIONS, ...ATLAS_SHOW_FUNCTIONS, ...ATLAS_NEWS_REVIEW_FUNCTIONS, ...ATLAS_PERSON_FUNCTIONS, "moderate_atlas_research_request", "moderate_atlas_research_request_progress",
        "pending_atlas_research_requests", "approve_atlas_research_request"]);
    // With the three contribution functions, migration 0019's six (owner answer 173), 0037's dossier erasure, 0040's
    // eleven dossier publication functions (AskRigor#477 stage 2), 0041's showing, 0042's sixteen person-claim
    // functions (Atlas Release B), 0043's three news functions and 0079's four declaration/override functions, plus the reader-holds-copy, 0080 tag-correction and 0081 report/row grants, and 0083’s three claim-source functions, plus four research-request functions, and two tradition functions.
    expect(granted).toHaveLength(96);
    // Each grant names the function's exact signature, as the migration's REVOKE does.
    const signature = (text: string, prefix: string) => {
      const start = text.indexOf(prefix) + prefix.length;
      return text.slice(start, text.indexOf(")", start)).replace(/\s+/gu, " ").trim();
    };
    expect(roles).toContain("REVOKE ALL ON FUNCTION atlas_published_positions(text[]) FROM PUBLIC;");
    expect(provision).toContain("GRANT EXECUTE ON FUNCTION living_evidence.atlas_published_positions(text[])");
    for (const name of current) {
      if (name.endsWith("_with_role")) {
        expect(roles).toContain(`REVOKE ALL ON FUNCTION ${name}(`);
        expect(provision).toContain(`REVOKE EXECUTE ON FUNCTION living_evidence.${name.slice(0, -10)}(`);
      }
      expect(signature(provision, `GRANT EXECUTE ON FUNCTION living_evidence.${name}(`))
        .toBe(signature(name.endsWith("_with_role") ? roles : migration, `REVOKE ALL ON FUNCTION ${name}(`));
    }
    // Migration 0079 grants exact signatures to review only: never raw sidecar tables or trigger functions.
    const declarations = await read("packages/evidence-repository/migrations/0079_atlas_classification.sql");
    const access = await read("infra/living-evidence-production/provision-research-access-role.sh");
    for (const name of ATLAS_CLASSIFICATION_FUNCTIONS) {
      expect(declarations).toContain(`REVOKE ALL ON FUNCTION ${name}(`);
      expect(signature(provision, `GRANT EXECUTE ON FUNCTION living_evidence.${name}(`))
        .toBe(signature(declarations, `REVOKE ALL ON FUNCTION ${name}(`));
      expect(access).not.toContain(name);
    }
    expect(declarations).toContain("REVOKE ALL ON TABLE atlas_classifications,atlas_placement_overrides FROM askrigor_reader;");
    expect(declarations).toContain("GRANT SELECT ON atlas_declared_places_visible,atlas_cleared_placements TO askrigor_reader;");
    expect(provision).not.toContain("erase_atlas_classification_for_publication");
    const tags = await read("packages/evidence-repository/migrations/0080_atlas_topic_tags.sql");
    expect(tags).toContain("REVOKE ALL ON FUNCTION correct_atlas_topic_tags(text,jsonb,timestamptz) FROM PUBLIC;");
    expect(signature(provision,"GRANT EXECUTE ON FUNCTION living_evidence.correct_atlas_topic_tags("))
      .toBe(signature(tags,"REVOKE ALL ON FUNCTION correct_atlas_topic_tags("));
    for (const name of ["inspect_atlas_tag_readings","save_atlas_person_reading_with_tags",
      "claim_atlas_person_reading_with_tags","fail_atlas_person_reading_with_tags"]) {
      expect(tags).toContain(`REVOKE ALL ON FUNCTION ${name}(`);
      expect(signature(provision,`GRANT EXECUTE ON FUNCTION living_evidence.${name}(`))
        .toBe(signature(tags,`REVOKE ALL ON FUNCTION ${name}(`));
      expect(access).not.toContain(name);
    }
    expect(tags).toContain("GRANT SELECT ON atlas_topic_tags_for_reading TO askrigor_reader;");
    expect(access).not.toContain("correct_atlas_topic_tags");
    expect(tags).toContain("REVOKE ALL ON TABLE atlas_topic_tag_overrides FROM askrigor_reader;");
    expect(tags).toContain("GRANT SELECT ON atlas_topic_tags_visible TO askrigor_reader;");
    expect(provision).not.toContain("erase_atlas_tag_override");
    const traditions = await read("packages/evidence-repository/migrations/0089_atlas_traditions.sql");
    for (const name of ["inspect_atlas_traditions", "set_atlas_traditions"]) {
      expect(traditions).toContain("REVOKE ALL ON FUNCTION " + name + "(");
      expect(signature(provision,"GRANT EXECUTE ON FUNCTION living_evidence." + name + "("))
        .toBe(signature(traditions,"REVOKE ALL ON FUNCTION " + name + "("));
      expect(access).not.toContain(name);
    }
    const readerPlaces = await read("packages/evidence-repository/migrations/0081_atlas_report_glance_reader_places.sql");
    for (const name of ATLAS_REPORT_GLANCE_READER_FUNCTIONS) {
      expect(readerPlaces).toContain(`REVOKE ALL ON FUNCTION ${name}(`);
      expect(signature(provision,`GRANT EXECUTE ON FUNCTION living_evidence.${name}(`))
        .toBe(signature(readerPlaces,`REVOKE ALL ON FUNCTION ${name}(`));
      expect(access).not.toContain(name);
    }
    expect(readerPlaces).toContain("REVOKE ALL ON TABLE atlas_report_reader_places, atlas_glance_reader_places FROM askrigor_reader;");
    expect(readerPlaces).toContain("GRANT SELECT ON atlas_report_reader_places_visible, atlas_glance_reader_places_visible TO askrigor_reader;");
    expect(provision).not.toContain("clear_atlas_report_reader_places_on_move");
    expect(provision).not.toContain("clear_atlas_glance_reader_place_on_withdrawal");
    for (const writerOnly of ["erase_atlas_wording", "atlas_redaction_permits", "atlas_question_erasable",
      "atlas_numbers_without_labels", "validate_atlas_finding_version", "atlas_public_number_seq"]) {
      expect(provision).not.toContain(writerOnly);
    }
    expect(provision).not.toMatch(/GRANT\s+(?:SELECT|INSERT|UPDATE|DELETE|TRUNCATE|USAGE|ALL)\s+ON\s+(?:TABLE|SEQUENCE|ALL)/iu);
  });

  it("keeps the redaction branch in the guard body in force, for exactly erase_atlas_wording's text columns (decision 7)", async () => {
    const migration = await read("packages/evidence-repository/migrations/0017_atlas_findings.sql");
    const repository = await read("packages/evidence-repository/src/postgres.ts");

    // Every migrate runs 0001 first, which restores the plain guard; the last migration that redefines the guard
    // decides the body in force, and it must keep the branch.
    const migrate = repository.slice(repository.indexOf("async migrate()"), repository.indexOf("].map(async (migrationId)"));
    const order = [...migrate.matchAll(/"(\d{4}_[a-z0-9_]+)"/gu)].map(([, id]) => id!);
    const redefining: string[] = [];
    // Atlas phase 3: the migrations that define the redaction exception's two functions, in migrate order; the last
    // one's bodies are those in force.
    const defining = new Map<string, string[]>([["atlas_redaction_permits", []], ["erase_atlas_wording", []]]);
    const sources = new Map<string, string>();
    for (const id of order) {
      const sql = await read(`packages/evidence-repository/migrations/${id}.sql`);
      sources.set(id, sql);
      if (sql.includes("CREATE OR REPLACE FUNCTION reject_living_evidence_mutation()")) redefining.push(id);
      for (const [name, ids] of defining) if (sql.includes(`CREATE OR REPLACE FUNCTION ${name}(`)) ids.push(id);
    }
    expect(redefining).toEqual(["0001_living_evidence", "0017_atlas_findings"]);
    // Owner answer 255a: 0029 redefines both last, so its bodies are in force.
    expect(defining.get("atlas_redaction_permits")).toEqual(["0017_atlas_findings", "0018_atlas_card_fields",
      "0029_atlas_research_behind"]);
    expect(defining.get("erase_atlas_wording")).toEqual(["0017_atlas_findings", "0018_atlas_card_fields",
      "0029_atlas_research_behind"]);
    const cardFields = sources.get("0018_atlas_card_fields")!;
    const inForce = sources.get("0029_atlas_research_behind")!;
    const guard = migration.slice(migration.indexOf("CREATE OR REPLACE FUNCTION reject_living_evidence_mutation()"));
    const body = guard.slice(0, guard.indexOf("$$;"));
    // The tables erase_atlas_wording changes (Atlas phase 2 part D, decision 7): the version's own rows, the finding's
    // links and their withdrawals, and the question.
    const tables = [
      "claim_versions", "atlas_finding_versions", "atlas_finding_changes", "atlas_finding_links",
      "atlas_finding_link_withdrawals", "questions",
    ];
    expect(body).toContain("IF TG_OP = 'UPDATE'");
    expect(body).toContain("AND TG_TABLE_SCHEMA = '__SCHEMA__'");
    const guarded = body.slice(body.indexOf("AND TG_TABLE_NAME IN ("), body.indexOf(")", body.indexOf("AND TG_TABLE_NAME IN (")));
    expect([...guarded.matchAll(/'([a-z_]+)'/gu)].map(([, table]) => table)).toEqual(tables);
    expect(body).toContain("AND __SCHEMA__.atlas_redaction_permits(TG_TABLE_NAME, to_jsonb(OLD), to_jsonb(NEW)) THEN");
    expect(body).toContain("RAISE EXCEPTION 'APPEND_ONLY_TABLE mutation rejected for %', TG_TABLE_NAME");
    expect(body).not.toContain("DELETE");

    // The exception permits a change to exactly the columns erase_atlas_wording replaces, table by table, and only
    // while erase_atlas_wording names the redaction row it applies: in 0017's pair, which an earlier image's migrate
    // puts back, and in 0018's, which this image's migrate leaves in force (Atlas phase 3: the searches' queries too).
    const pairOf = (sql: string) => ({
      permits: sql.slice(
        sql.indexOf("CREATE OR REPLACE FUNCTION atlas_redaction_permits"),
        sql.indexOf("REVOKE ALL ON FUNCTION atlas_redaction_permits"),
      ),
      erase: sql.slice(
        sql.indexOf("CREATE OR REPLACE FUNCTION erase_atlas_wording"),
        sql.indexOf("REVOKE ALL ON FUNCTION erase_atlas_wording"),
      ),
    });
    const versionColumns = [
      "accepted_wording_key", "card_wording_key", "numbers", "usual_answer", "what_it_changes", "what_would_change_it",
      "who_else", "why_not_usual",
    ];
    for (const [sql, versionErased, scope, research] of [
      [migration, versionColumns, false, false],
      [cardFields, [...versionColumns, "search_scope"].sort(), true, false],
      // Owner answer 255a: the research behind a finding is removed whole with the wording.
      [inForce, [...versionColumns, "search_scope", "research"].sort(), true, true],
    ] as const) {
      const { permits, erase } = pairOf(sql);
      const permitted = (table: string) => {
        const start = permits.indexOf(`target_table = '${table}' THEN`);
        const branch = permits.slice(start, permits.indexOf("ELS", start + 1));
        return [...branch.matchAll(/ARRAY\[([^\]]*)\]/gu)]
          .flatMap(([, list]) => [...list!.matchAll(/'([a-z_]+)'/gu)].map(([, column]) => column!)).sort();
      };
      const erased = (table: string) => {
        const start = erase.indexOf(`UPDATE ${table} erased`);
        const clause = erase.slice(erase.indexOf("SET", start), erase.indexOf("WHERE", start));
        return [...clause.matchAll(/(?:SET|,)\s+([a-z_]+) =/gu)].map(([, column]) => column!).sort();
      };
      const branches = [...permits.matchAll(/target_table = '([a-z_]+)' THEN/gu)].map(([, table]) => table);
      const updates = [...erase.matchAll(/UPDATE ([a-z_]+) erased/gu)].map(([, table]) => table);
      expect(branches).toEqual(tables);
      expect(updates).toEqual(tables);
      for (const table of tables) {
        expect(erased(table).length).toBeGreaterThan(0);
        expect(erased(table)).toEqual(permitted(table));
      }
      expect(erased("atlas_finding_versions")).toEqual(versionErased);
      expect(erased("claim_versions")).toContain("program_or_exposure");
      expect(erased("atlas_finding_links")).toEqual(["rationale"]);
      expect(erased("atlas_finding_link_withdrawals")).toEqual(["public_note"]);
      expect(erased("questions")).toEqual(["normalized_question"]);
      // A question is erased only while no other finding or research uses it, the guard checking the same rule.
      expect(erase).toContain("IF atlas_question_erasable(redaction.finding_id) THEN");
      expect(permits).toContain("OR NOT atlas_question_erasable(redaction.finding_id) THEN");
      expect(erase).toContain("PERFORM set_config('askrigor.atlas_erasing_redaction', target_redaction_id::text, true);");
      expect(erase).toContain("PERFORM set_config('askrigor.atlas_erasing_redaction', '', true);");
      expect(permits).toContain("current_setting('askrigor.atlas_erasing_redaction', true)");
      expect(permits).toContain("SELECT * INTO redaction FROM atlas_redactions WHERE redaction_id = erasing::uuid;");
      expect(permits).toContain(research
        ? "IF (old_row - text_columns - key_columns - label_columns - scope_columns - research_columns) IS DISTINCT FROM\n" +
          "     (new_row - text_columns - key_columns - label_columns - scope_columns - research_columns) THEN"
        : scope
        ? "IF (old_row - text_columns - key_columns - label_columns - scope_columns) IS DISTINCT FROM\n" +
          "     (new_row - text_columns - key_columns - label_columns - scope_columns) THEN"
        : "IF (old_row - text_columns - key_columns - label_columns) IS DISTINCT FROM\n" +
          "     (new_row - text_columns - key_columns - label_columns) THEN");
      if (research) {
        expect(permits).toContain("AND new_row -> column_name IS DISTINCT FROM 'null'::jsonb THEN");
        expect(erase).toContain("research = NULL");
      }
      expect(permits).toContain("OR new_row -> column_name IS DISTINCT FROM to_jsonb('[wording removed]'::text)) THEN");
      expect(permits).toContain(
        "AND new_row -> column_name IS DISTINCT FROM atlas_numbers_without_labels(old_row -> column_name) THEN",
      );
      if (scope) {
        expect(permits).toContain(
          "AND new_row -> column_name IS DISTINCT FROM atlas_search_scope_without_queries(old_row -> column_name) THEN",
        );
        expect(erase).toContain("search_scope = atlas_search_scope_without_queries(erased.search_scope)");
      }
    }
  });

  it("ships migration 0018's card fields as nullable Atlas version columns, erased with the wording (Atlas phase 3)", async () => {
    const migration = await read("packages/evidence-repository/migrations/0018_atlas_card_fields.sql");
    const provision = await read("infra/living-evidence-production/provision-research-review-role.sh");

    // Three nullable columns on a table 0017's append_only_guard already covers, added only when missing.
    for (const column of ["kind text", "subject_type text", "search_scope jsonb"]) {
      expect(migration).toContain(`ALTER TABLE atlas_finding_versions ADD COLUMN IF NOT EXISTS ${column};`);
    }
    // Their values, replaced on every run; a NULL kind admits no searches, which only nothing_found holds.
    expect(migration).toContain("DROP CONSTRAINT IF EXISTS atlas_finding_versions_card_fields_check;");
    expect(migration).toContain(
      "kind IN ('effect', 'harm', 'overlooked_option', 'correction', 'nothing_found', 'tested_vs_sold')");
    expect(migration).toContain(
      "'condition', 'symptom', 'test', 'treatment', 'supplement', 'product', 'food', 'practice'");
    expect(migration).toContain("kind IS NOT NULL AND kind = 'nothing_found'");
    expect(migration).toContain(
      "CASE WHEN jsonb_typeof(search_scope) = 'array' THEN jsonb_array_length(search_scope) BETWEEN 1 AND 10");
    // No table, role, grant or sequence, nothing for the review role, and no row written outside the erase function.
    expect(migration).not.toMatch(/CREATE TABLE|CREATE ROLE|CREATE SEQUENCE|GRANT |SECURITY DEFINER|DROP TABLE|DROP COLUMN/u);
    const outsideFunctions = migration.replace(/AS \$function\$[\s\S]*?\$function\$;/gu, "");
    expect(outsideFunctions).not.toMatch(/\b(?:INSERT INTO|UPDATE \w+ SET|DELETE FROM|TRUNCATE)\b/u);
    const functions = [...migration.matchAll(/CREATE OR REPLACE FUNCTION ([a-z_]+)\(/gu)].map(([, name]) => name!);
    expect(functions).toEqual(["atlas_search_scope_without_queries", "atlas_redaction_permits", "erase_atlas_wording"]);
    for (const name of functions) {
      expect(migration).toMatch(new RegExp(`REVOKE ALL ON FUNCTION ${name}\\([^;]*\\) FROM PUBLIC;`, "u"));
      expect(provision).not.toContain(name);
    }
    // The guard itself is not redefined here: 0017's body, with its redaction branch, stays in force.
    expect(migration).not.toContain("reject_living_evidence_mutation");
  });

  // Owner answer 173 (25 Oct): the findings drawn from YouTube comments that a saved card leaves out are held for the
  // owner's review and kept until deleted (the owner's rule, 25 Oct: "don't delete the summaries unless YT tells us to
  // do that"): no expiry and no purge. Insert at a save (the research-access role); read, delete a card's or a save's,
  // and delete every one at once for the owner's review (the review role); no table grant to anyone. A card whose
  // findings all rest on YouTube comments is not saved as a card, and its findings are held with no card number, with
  // the card's question and topic.
  it("ships migration 0019's held YouTube findings, reached only through six functions the two roles get exactly", async () => {
    const migration = await read("packages/evidence-repository/migrations/0019_held_youtube_findings.sql");
    const access = await read("infra/living-evidence-production/provision-research-access-role.sh");
    const review = await read("infra/living-evidence-production/provision-research-review-role.sh");
    const repository = await read("packages/evidence-repository/src/postgres.ts");
    const runbook = (await read("infra/living-evidence-production/README.md")).replace(/\s+/gu, " ");

    // 0019 runs right after 0018; the build's 0020 to 0023 follow it.
    expect(repository).toContain('"0018_atlas_card_fields",\n      "0019_held_youtube_findings",\n      ' +
      '"0020_research_use_notice_v4",\n');
    // Safe to run again, as every migration runs on each start.
    expect(migration).toContain("CREATE TABLE IF NOT EXISTS held_youtube_findings (");
    expect(migration).toContain("CREATE INDEX IF NOT EXISTS held_youtube_findings_without_card_idx\n" +
      "  ON held_youtube_findings (saved_at DESC, card_sha256) WHERE card_number IS NULL;");
    expect(migration).not.toMatch(/DROP TABLE|DROP COLUMN|CREATE ROLE|CREATE SEQUENCE|GRANT /u);
    // No expiry, no purge, and nothing that deletes by age or by the clock.
    expect(migration).not.toMatch(/expir|purge|interval|720/iu);
    // Only AskRigor's texts and fixed values: no column for a source, a link, the answer quote, a thread or account,
    // or any comment, name, channel or video.
    const start = migration.indexOf("CREATE TABLE IF NOT EXISTS held_youtube_findings (");
    const table = migration.slice(start, migration.indexOf("\n);", start));
    const columns = [...table.matchAll(/^ {2}([a-z][a-z0-9_]*) /gmu)].map(([, column]) => column);
    expect(columns).toEqual([
      "card_number", "card_sha256", "finding_number", "question", "topic_key", "topic_label", "claim", "certainty",
      "applies_to", "why_not_usual", "what_would_change_it", "kind", "subject", "direction", "tags", "verified_bases",
      "saved_at",
    ]);
    expect(table).not.toMatch(/source|link|url|quote|thread|account|contributor|comment_text|author|channel|video_id/iu);
    // A saved card names its findings; a card not saved as a card brings its question, and its whole topic or none.
    expect(table).toContain("card_number integer CHECK (card_number IS NULL OR card_number > 0),");
    expect(table).toContain("(card_number IS NOT NULL AND question IS NULL AND topic_key IS NULL AND topic_label IS NULL)\n" +
      "    OR (card_number IS NULL AND question IS NOT NULL AND (topic_key IS NULL) = (topic_label IS NULL))");
    // One row per finding of one save, with or without a card (no card has number 0).
    expect(migration).toContain("CREATE UNIQUE INDEX IF NOT EXISTS held_youtube_findings_key\n" +
      "  ON held_youtube_findings ((coalesce(card_number, 0)), card_sha256, finding_number);");
    // Nothing else reads it: every grant but its owner's goes, the reader's default-privilege SELECT included.
    expect(migration).toContain("REVOKE ALL ON TABLE held_youtube_findings FROM PUBLIC;");
    expect(migration).toContain("EXECUTE format('REVOKE ALL ON TABLE held_youtube_findings FROM %s', grantee_role);");
    expect(migration).toContain("AND acl.grantee <> class.relowner");

    const functions = migration.split("CREATE OR REPLACE FUNCTION ").slice(1).map((chunk) => ({
      name: chunk.slice(0, chunk.indexOf("(")),
      header: chunk.slice(0, chunk.indexOf("AS $")),
      body: chunk.slice(chunk.indexOf("AS $function$"), chunk.indexOf("$function$;")),
    }));
    expect(functions.map(({ name }) => name)).toEqual([
      "hold_youtube_findings", "inspect_held_youtube_findings", "inspect_cardless_held_youtube_findings",
      "delete_held_youtube_findings", "delete_cardless_held_youtube_findings", "delete_all_held_youtube_findings",
    ]);
    for (const { name, header } of functions) {
      expect(header).toContain("SECURITY DEFINER");
      expect(header).toContain("SET search_path = __SCHEMA__, pg_catalog");
      expect(migration).toMatch(new RegExp(`REVOKE ALL ON FUNCTION ${name}\\([^;]*\\) FROM PUBLIC;`, "u"));
    }
    const body = (name: string) => functions.find((candidate) => candidate.name === name)!.body;
    // Every read returns every held row: a card's whole, and the saves with no card a page at a time, by save.
    expect(body("inspect_held_youtube_findings")).toContain("WHERE held.card_number = ANY(target_card_numbers)\n" +
      "   ORDER BY held.card_number, held.saved_at, held.card_sha256, held.finding_number;");
    expect(migration).toContain("CREATE OR REPLACE FUNCTION inspect_cardless_held_youtube_findings(\n" +
      "  after_saved_at timestamptz,\n  after_card_sha256 text,\n  save_limit integer\n)");
    expect(body("inspect_cardless_held_youtube_findings")).toContain("IF save_limit IS NULL OR save_limit NOT BETWEEN 1 AND 100");
    expect(body("inspect_cardless_held_youtube_findings")).toContain(
      "OR (held.saved_at = after_saved_at AND held.card_sha256::text > after_card_sha256))\n" +
      "     ORDER BY saved DESC, digest\n     LIMIT save_limit");
    // A card-less save's deletion never deletes a saved card's findings, nor a card's a card-less one's; deleting them
    // all takes every row, of both.
    expect(body("delete_cardless_held_youtube_findings")).toContain("WHERE held.card_number IS NULL");
    expect(body("delete_held_youtube_findings")).toContain("WHERE held.card_number = ANY(target_card_numbers)");
    expect(migration).toContain("CREATE OR REPLACE FUNCTION delete_all_held_youtube_findings()\nRETURNS integer");
    expect(body("delete_all_held_youtube_findings")).toContain("DELETE FROM held_youtube_findings held WHERE true;");
    // A hold refuses any other key, keeps the save time to the millisecond, and never refreshes one held before.
    expect(body("hold_youtube_findings")).toContain("WHERE supplied_key.name NOT IN ('finding_number', 'claim'");
    expect(body("hold_youtube_findings")).toContain(
      "stored_saved_at := date_trunc('milliseconds', LEAST(saved_time, now()));");
    expect(body("hold_youtube_findings")).toContain("ON CONFLICT DO NOTHING");
    expect(body("hold_youtube_findings")).not.toContain("DELETE");
    expect(body("hold_youtube_findings")).toContain("OR (target_card_number IS NULL AND card_question IS NULL)");

    // The grants: the research-access role only holds at a save; the review role holds moved findings, reads, deletes
    // a card's or a save's, and deletes them all. Neither gets the table, and each grant names the function's exact
    // signature.
    const granted = (script: string) =>
      [...script.matchAll(/GRANT EXECUTE ON FUNCTION living_evidence\.([a-z_]+)\([^;]*?\)\s+TO askrigor_research_(?:access|review);/gu)].map(([, name]) => name!);
    expect(granted(access).filter((name) => name.includes("youtube"))).toEqual(["hold_youtube_findings"]);
    expect(granted(review).filter((name) => name.includes("youtube"))).toEqual([
      "hold_youtube_findings", "inspect_held_youtube_findings", "inspect_cardless_held_youtube_findings",
      "delete_held_youtube_findings", "delete_cardless_held_youtube_findings", "delete_all_held_youtube_findings",
    ]);
    const signature = (text: string, prefix: string) => {
      const from = text.indexOf(prefix) + prefix.length;
      return text.slice(from, text.indexOf(")", from)).replace(/\s+/gu, " ").trim();
    };
    for (const [script, names] of [
      [access, ["hold_youtube_findings"]],
      [review, functions.map(({ name }) => name)],
    ] as const) {
      for (const name of names) {
        expect(signature(script, `GRANT EXECUTE ON FUNCTION living_evidence.${name}(`))
          .toBe(signature(migration, `REVOKE ALL ON FUNCTION ${name}(`));
      }
      expect(script).not.toContain("held_youtube_findings TO");
      expect(script).not.toMatch(/GRANT\s+(?:SELECT|INSERT|UPDATE|DELETE|TRUNCATE|ALL)\s+ON\s+(?:TABLE\s+)?living_evidence\.held/iu);
    }
    // With the pending-withdrawal function, migration 0022's nine participation functions (decision 171, 4E),
    // migration 0037's three dossier functions (AskRigor#477 stage 1), 0040's two (stage 2) and migration 0043's news
    // staging, plus the four diagnostic log grants and six private research record functions (0053–0055).
    expect(granted(access).filter((name) => name.includes("research_record"))).toEqual([
      "append_research_record", "set_research_record_preference", "note_research_record_failure",
      "list_research_record", "read_research_record_steps", "delete_research_record",
    ]);
    expect(access).toContain("GRANT EXECUTE ON FUNCTION living_evidence.append_research_full_call_log(text,boolean,timestamptz,integer,text,text,text,text,text,jsonb,text,integer,uuid)");
    expect(granted(access)).toHaveLength(38);
    expect(access).not.toContain("purge");
    // Owner answer 173: nothing purges the held YouTube findings. The one purge the review role holds is Release B's
    // deletion of dispute texts after 90 days, which the privacy notice promises (migration 0042); it touches no held row.
    expect(review.replaceAll("purge_atlas_person_disputes", "")).not.toContain("purge");
    expect(await read("packages/evidence-repository/migrations/0042_atlas_person_readings.sql")).not.toMatch(/held/iu);
    const reader = await read("packages/evidence-repository/migrations/0078_dossier_reader.sql");
    for (const [script, other, signature] of [
      [access, review, "dossier_reader(text, jsonb)"],
      [review, access, "reader_holds_copy(text)"],
    ] as const) {
      expect(script).toContain(`GRANT EXECUTE ON FUNCTION living_evidence.${signature}`);
      expect(other).not.toContain(`living_evidence.${signature}`);
      expect(reader).toContain(`REVOKE ALL ON FUNCTION ${signature.replace(", ", ",")} FROM PUBLIC;`);
    }
    // Migration 0071 grants one function per role and no table access.
    const marks = await read("packages/evidence-repository/migrations/0071_dossier_privacy_marks.sql");
    for (const [script, other, signature] of [
      [access, review, "dossier_privacy_history(text, text, text, jsonb)"],
      [review, access, "erase_dossier_privacy_history(text)"],
    ] as const) {
      expect(script).toContain(`GRANT EXECUTE ON FUNCTION living_evidence.${signature}`);
      expect(other).not.toContain(`living_evidence.${signature}`);
      expect(marks).toContain(`REVOKE ALL ON FUNCTION ${signature} FROM PUBLIC;`);
      expect(script).not.toContain("TABLE living_evidence.dossier_privacy_marks");
    }
    // The release: migrate first, then both provisioning scripts, before the image serves.
    expect(runbook).toContain("Migration `0019_held_youtube_findings` adds");
    expect(runbook).toContain("re-run `/usr/local/bin/provision-research-access-role` and " +
      "`/usr/local/bin/provision-research-review-role`");
  });

  it("ships migration 0021's publications with exactly the six review-role functions it grants (decision 171)", async () => {
    const migration = await read("packages/evidence-repository/migrations/0021_atlas_publications.sql");
    const repository = await read("packages/evidence-repository/src/postgres.ts");
    const provision = await read("infra/living-evidence-production/provision-research-review-role.sh");

    // 0021 runs after 0018 on every migrate (0019, the held YouTube findings, and 0020, notice version 4, go between
    // them).
    const migrate = repository.slice(repository.indexOf("async migrate()"), repository.indexOf("].map(async (migrationId)"));
    const order = [...migrate.matchAll(/"(\d{4}_[a-z0-9_]+)"/gu)].map(([, id]) => id!);
    expect(order.indexOf("0021_atlas_publications")).toBeGreaterThan(order.indexOf("0018_atlas_card_fields"));
    // Decision 171: 0022, the votes and comments, comes right after it, then 0023, the findings save switch, then
    // 0024, the findings kept for research (owner answers 229a and 231a), then 0025, the placements under Health, 0026,
    // people's reports (owner answer 229a), 0027, a problem's rows at a glance, 0028, notice version 5 (owner answer
    // 253a), 0029, the research behind each finding (owner answers 254a and 255a), and 0030, the findings that challenge
    // the usual view (the owner, 6 November 2026). After the account migrations 0031 to 0035 comes 0036, notice
    // version 6 (owner answer 307b), then 0037, the private research dossiers (AskRigor#477 stage 1), 0038, the index
    // for the proposal lookup by idempotency key, 0039, Gemini's sign-in (owner answer 386b), 0040, the dossiers on the
    // public Atlas (stage 2), 0041, how a publication reached the pages (Codex's review of 17 Nov 2026, finding 4), 0042,
    // the person-claim readings (Atlas Release B), 0043, Atlas news in shadow (owner answer 397a), and last 0044, a yes
    // given on the terms page at sign-in (owner answer 419a).
    expect(order.slice(order.indexOf("0021_atlas_publications"), order.indexOf("0045_research_error_log") + 1))
      .toEqual(["0021_atlas_publications", "0022_atlas_votes_comments",
      "0023_research_findings_save_switch", "0024_atlas_kept_for_research", "0025_atlas_placements", "0026_atlas_reports",
      "0027_atlas_glance_rows", "0028_research_use_notice_v5", "0029_atlas_research_behind", "0030_atlas_challenges",
      "0031_research_notice_acceptance", "0032_research_call_record",
      "0033_research_steering", "0034_research_call_record_plan_next", "0035_research_menu_learning",
      "0036_research_use_notice_v6", "0037_research_dossiers", "0038_research_proposal_idempotency_index",
      "0039_gemini_oauth_store", "0040_research_dossier_publications", "0041_atlas_show_saved_findings",
      "0042_atlas_person_readings", "0043_atlas_news_items", "0044_research_notice_sign_in_page", "0045_research_error_log"]);
    // One table and its sequence, safe to run again; the reason lists replaced on every run.
    expect(migration).toContain("CREATE SEQUENCE IF NOT EXISTS atlas_publication_number_seq AS bigint START WITH 1001");
    expect(migration).toContain("CREATE TABLE IF NOT EXISTS atlas_publications (");
    expect(migration.match(/CREATE TABLE/gu)).toHaveLength(1);
    expect(migration).toContain("publication_number text PRIMARY KEY CHECK (publication_number ~ '^P-[1-9][0-9]{3,}$')");
    expect(migration).toContain("ALTER TABLE atlas_publications DROP CONSTRAINT IF EXISTS atlas_publications_v1_held_check;");
    expect(migration).toContain(
      "ALTER TABLE atlas_publications DROP CONSTRAINT IF EXISTS atlas_publications_v1_withdrawn_reason_check;");
    expect(migration).toContain("ON atlas_publications (card_sha256, finding_number)\n  WHERE card_sha256 IS NOT NULL;");
    // The row never holds an account, a thread key, a receipt, an answer quote or a contributor: only the card's number
    // and digest, for moderation and idempotency.
    const table = migration.slice(migration.indexOf("CREATE TABLE IF NOT EXISTS atlas_publications ("),
      migration.indexOf("\n);", migration.indexOf("CREATE TABLE IF NOT EXISTS atlas_publications (")));
    expect(table).not.toMatch(/account|thread|receipt|answer_quote|contributor|surface|model|youtube/iu);
    // The six SECURITY DEFINER functions, each revoked from PUBLIC and granted to the review role with its signature.
    const functions = migration.split("CREATE OR REPLACE FUNCTION ").slice(1).map((chunk) => ({
      name: chunk.slice(0, chunk.indexOf("(")),
      header: chunk.slice(0, chunk.indexOf("AS $")),
    }));
    expect(functions.map(({ name }) => name)).toEqual(ATLAS_PUBLICATION_FUNCTIONS);
    for (const { name, header } of functions) {
      expect(header).toContain("SECURITY DEFINER");
      expect(header).toContain("SET search_path = __SCHEMA__, pg_catalog, pg_temp");
      expect(migration).toMatch(new RegExp(`REVOKE ALL ON FUNCTION ${name}\\([^;]*\\) FROM PUBLIC;`, "u"));
    }
    const signature = (text: string, prefix: string) => {
      const start = text.indexOf(prefix) + prefix.length;
      return text.slice(start, text.indexOf(")", start)).replace(/\s+/gu, " ").trim();
    };
    for (const name of ATLAS_PUBLICATION_FUNCTIONS) {
      expect(signature(provision, `GRANT EXECUTE ON FUNCTION living_evidence.${name}(`))
        .toBe(signature(migration, `REVOKE ALL ON FUNCTION ${name}(`));
    }
    expect(migration).toContain("REVOKE ALL ON SEQUENCE atlas_publication_number_seq FROM PUBLIC;");
    expect(provision).not.toContain("atlas_publication_number_seq");
    // Writes happen only inside the six functions; the canonical guard and the canonical tables are not touched.
    const outsideFunctions = migration.replace(/AS \$function\$[\s\S]*?\$function\$;/gu, "");
    expect(outsideFunctions).not.toMatch(/\b(?:INSERT INTO|UPDATE \w+ SET|DELETE FROM|TRUNCATE|GRANT )\b/u);
    expect(migration).not.toMatch(/reject_living_evidence_mutation|claim_versions|atlas_finding_versions|CREATE ROLE/u);
  });

  it("ships migration 0022's votes and comments with exactly the functions each role is granted (decision 171, 4E)", async () => {
    const migration = await read("packages/evidence-repository/migrations/0022_atlas_votes_comments.sql");
    const review = await read("infra/living-evidence-production/provision-research-review-role.sh");
    const access = await read("infra/living-evidence-production/provision-research-access-role.sh");

    // Six tables and one sequence, safe to run again.
    expect(migration.match(/CREATE TABLE IF NOT EXISTS (\w+)/gu)).toEqual([
      "CREATE TABLE IF NOT EXISTS atlas_participants", "CREATE TABLE IF NOT EXISTS atlas_votes",
      "CREATE TABLE IF NOT EXISTS atlas_comments", "CREATE TABLE IF NOT EXISTS atlas_comment_reports",
      "CREATE TABLE IF NOT EXISTS atlas_home_picks", "CREATE TABLE IF NOT EXISTS atlas_session_ends",
    ]);
    expect(migration).toContain("CREATE SEQUENCE IF NOT EXISTS atlas_comment_number_seq AS bigint START WITH 1001");
    // A participant is a derived key, never an email address, a subject or an account; a report never holds an address.
    const tables = migration.slice(migration.indexOf("CREATE TABLE"), migration.indexOf("COMMENT ON TABLE"));
    expect(tables).not.toMatch(/email|subject|account_key|oauth|ip_address|address text/iu);
    expect(migration).toContain("reporter_key text NOT NULL CHECK (reporter_key ~ '^[pa]:[a-f0-9]{64}$')");
    expect(migration).toContain("participant_key text PRIMARY KEY CHECK (participant_key ~ '^[a-f0-9]{64}$')");
    // The SECURITY DEFINER functions are the participation and moderation ones, each revoked from PUBLIC and granted
    // with its signature to its role only; the two helpers are granted to no one.
    const functions = migration.split("CREATE OR REPLACE FUNCTION ").slice(1).map((chunk) => ({
      name: chunk.slice(0, chunk.indexOf("(")),
      header: chunk.slice(0, chunk.indexOf("AS $")),
    }));
    expect(functions.filter(({ header }) => header.includes("SECURITY DEFINER")).map(({ name }) => name))
      .toEqual([...ATLAS_PARTICIPATION_FUNCTIONS, ...ATLAS_MODERATION_FUNCTIONS]);
    for (const { name, header } of functions) {
      expect(header).toContain("SET search_path = __SCHEMA__, pg_catalog, pg_temp");
      expect(migration).toMatch(new RegExp(`REVOKE ALL ON FUNCTION ${name}\\([^;]*\\) FROM PUBLIC;`, "u"));
    }
    const signature = (text: string, prefix: string) => {
      const start = text.indexOf(prefix) + prefix.length;
      return text.slice(start, text.indexOf(")", start)).replace(/\s+/gu, " ").trim();
    };
    for (const [names, script, other] of [[ATLAS_PARTICIPATION_FUNCTIONS, access, review],
      [ATLAS_MODERATION_FUNCTIONS, review, access]] as const) {
      for (const name of names) {
        expect(signature(script, `GRANT EXECUTE ON FUNCTION living_evidence.${name}(`), name)
          .toBe(signature(migration, `REVOKE ALL ON FUNCTION ${name}(`));
        expect(other).not.toContain(`living_evidence.${name}(`);
      }
    }
    for (const helper of ["atlas_publication_open", "atlas_forget_idle_participant", "atlas_comment_number_seq",
      "atlas_session_key_hash", "atlas_end_sessions("]) {
      expect(review).not.toContain(helper);
      expect(access).not.toContain(helper);
    }
    // With the pending-withdrawal function, migration 0019's hold of YouTube findings (owner answer 173), migration
    // 0037's three dossier functions (AskRigor#477 stage 1), 0040's two (stage 2) and migration 0043's news staging
    // (Atlas news, stage 1), plus the four diagnostic log grants and six private research record functions (0053–0055).
    expect(access.match(/GRANT EXECUTE ON FUNCTION/gu)).toHaveLength(42);
    expect(access.match(/GRANT EXECUTE ON FUNCTION[^;]+TO askrigor_research_access;/gu)).toHaveLength(38);
    expect(access.match(/GRANT EXECUTE ON FUNCTION[^;]+TO askrigor_error_log_reader;/gu)).toHaveLength(4);
    expect(access).not.toMatch(/GRANT[^;]*atlas_(?:participants|votes|comments|comment_reports|home_picks|session_ends)/u);
    // Writes happen only inside the functions; nothing outside them touches a table or grants a role.
    const outsideFunctions = migration.replace(/AS \$function\$[\s\S]*?\$function\$;/gu, "");
    expect(outsideFunctions).not.toMatch(/\b(?:INSERT INTO|UPDATE \w+ SET|DELETE FROM|TRUNCATE|GRANT )\b/u);
    expect(migration).not.toMatch(/reject_living_evidence_mutation|claim_versions|atlas_finding_versions|CREATE ROLE/u);
  });

  it("runs the Atlas runner after the contribution runner in promote-accepted, with the units unchanged", async () => {
    const admin = await read("apps/research-mcp/src/living-evidence-admin.ts");
    const runbook = (await read("infra/living-evidence-production/README.md")).replace(/\s+/gu, " ");
    const scheduler = (await read("docs/research-contribution-promotion-scheduler.md")).replace(/\s+/gu, " ");

    expect(admin).toContain("new PostgresAtlasPromotionStore(config)");
    expect(admin).toContain("new AtlasFindingPromotionRunner(store)");
    expect(admin).toContain("await promoteAtlasFindings(config);\n      if (contributionError !== undefined) throw contributionError;");
    expect(admin.indexOf("new PostgresResearchContributionPromotionRunner("))
      .toBeLessThan(admin.indexOf("await promoteAtlasFindings(config);"));
    expect(admin).toContain('queue: "atlas_findings"');
    expect(runbook).toContain("Migration `0017_atlas_findings` adds:");
    expect(runbook).toContain("expect `no_pending_promotion` for both queues");
    expect(runbook).toContain("an earlier image never selects an Atlas intent");
    expect(runbook).toContain("Re-run `/usr/local/bin/provision-research-review-role`");
    expect(runbook).toContain("To roll back to a build before migration 0060, run the previous build's " +
      "`provision-research-review-role.sh` to restore EXECUTE for `askrigor_research_review` on " +
      "`inspect_atlas_cards(integer[])` and the 11-argument `decide_atlas_card_item` before starting the old service.");
    // Atlas phase 3: 0018's release and a rollback that drains the Atlas queue and keeps the owner's actions closed.
    expect(runbook).toContain("Migration `0018_atlas_card_fields` adds three nullable columns");
    expect(runbook).toContain("expect `no_pending_promotion` for the Atlas queue");
    expect(runbook).toContain("Keep the owner's Atlas actions closed while the earlier image serves");
    expect(runbook).toContain("Undo no migration: 0018 stays");
    // Review finding 5: the restored runtime.env opens the actions again unless its line goes, and an app whose tool
    // list was refreshed for phase 3 sends card fields the earlier image refuses.
    expect(runbook).toContain("remove its `ASKRIGOR_ATLAS_REVIEW=enabled` line before recreating `research-mcp`");
    expect(runbook).toContain("answers `input_invalid` until the model leaves them out");
    expect(runbook).toContain("each user refreshes the app's tool list again");
    expect(scheduler).toContain("## Atlas findings queue");
    expect(scheduler).toContain("Strictly first in, first out");
    expect(scheduler).toContain("`FOR UPDATE NOWAIT`");
    expect(scheduler).toContain("The Atlas queue drains in one activation, one transaction per intent");
    expect(scheduler).toContain("The systemd units are unchanged.");
  });

  it("ships the append-only formal frontier migration, writer-only import, and dedicated read-only public query", async () => {
    const migration = await read("packages/evidence-repository/migrations/0002_research_frontier.sql");
    const repository = await read("packages/evidence-repository/src/postgres.ts");
    const admin = await read("apps/research-mcp/src/living-evidence-admin.ts");
    const registry = await read("apps/research-mcp/src/register-tools.ts");
    const runbook = await read("infra/living-evidence-production/README.md");

    for (const table of [
      "research_frontiers",
      "frontier_lanes",
      "frontier_contributions",
      "discovery_passes",
      "frontier_candidates",
      "frontier_candidate_versions",
      "frontier_trails",
      "frontier_trail_versions",
    ]) {
      expect(migration).toContain(`CREATE TABLE IF NOT EXISTS ${table}`);
      expect(migration).toContain(`'${table}'`);
    }
    expect(migration).toContain("FRONTIER_GAP_TRAIL_REQUIRED");
    expect(migration).toContain("FRONTIER_LANE_COVERAGE_BASIS_MISMATCH");
    expect(migration).toContain("FRONTIER_CANDIDATE_SCOPE_MISMATCH");
    expect(migration).toContain("FRONTIER_CANDIDATE_SOURCE_IDENTITY_MISMATCH");
    expect(migration).toContain("FRONTIER_TRAIL_SCOPE_MISMATCH");
    expect(migration).toContain("CREATE CONSTRAINT TRIGGER frontier_contribution_integrity_guard");
    expect(repository).toContain('"0002_research_frontier"');
    expect(repository).toContain('askrigor.living-evidence.repository-export.v2');
    expect(repository).toContain("community_data_included: false");
    expect(admin).toContain('command === "import-frontier"');
    expect(admin).toContain("prepareResearchFrontierImport");
    expect(runbook).toContain("Requested and confirmed");
    expect(registry).toContain("Expected 35 research operations");
    expect(registry).toContain('registerTool(\n    "get_research_frontier"');
  });

  // Owner answer 303a (14 Nov 2026): learn mode, a dev account's own menu choices; and the plan's lane in the call record.
  it("ships migration 0035's learn mode and plan lane, safe to run again, kept from every role but the access role", async () => {
    const migration = await read("packages/evidence-repository/migrations/0035_research_menu_learning.sql");
    const repository = await read("packages/evidence-repository/src/postgres.ts");
    const access = await read("infra/living-evidence-production/provision-research-access-role.sh");
    const review = await read("infra/living-evidence-production/provision-research-review-role.sh");
    const gaps = await read("infra/living-evidence-production/provision-evidence-gap-role.sh");
    const reader = await read("infra/living-evidence-production/init-reader.sh");
    // Right after 0034 in the migrate list; only 0036 (notice version 6, owner answer 307b), 0037, 0038, 0039, 0040, 0041,
    // 0042, 0043 and 0044 follow it.
    const migrate = repository.slice(repository.indexOf("async migrate()"), repository.indexOf("].map(async (migrationId)"));
    const order = [...migrate.matchAll(/"(\d{4}_[a-z0-9_]+)"/gu)].map(([, id]) => id!);
    expect(order.slice(order.indexOf("0034_research_call_record_plan_next"), order.indexOf("0045_research_error_log") + 1))
      .toEqual(["0034_research_call_record_plan_next", "0035_research_menu_learning",
      "0036_research_use_notice_v6", "0037_research_dossiers", "0038_research_proposal_idempotency_index",
      "0039_gemini_oauth_store", "0040_research_dossier_publications", "0041_atlas_show_saved_findings",
      "0042_atlas_person_readings", "0043_atlas_news_items", "0044_research_notice_sign_in_page", "0045_research_error_log"]);
    // Safe to run again: the columns, the table and the index come once, and every check is added by its name only
    // when it is missing.
    expect(migration).toContain("ADD COLUMN IF NOT EXISTS learn_menu_choices boolean NOT NULL DEFAULT false");
    expect(migration).toContain("CREATE TABLE IF NOT EXISTS research_menu_choices (");
    expect(migration).toContain("CREATE INDEX IF NOT EXISTS research_menu_choices_account_chosen_at\n" +
      "  ON research_menu_choices (account_key, chosen_at DESC);");
    expect(migration).toContain("ADD COLUMN IF NOT EXISTS plan_lane text");
    const checks = [...migration.matchAll(/ADD CONSTRAINT (\w+) CHECK/gu)].map(([, name]) => name!);
    expect(checks).toEqual(["research_menu_choices_lane_check", "research_menu_choices_tasks_check",
      "research_menu_choices_reason_check", "research_call_record_plan_lane_check"]);
    for (const name of checks) expect(migration).toContain(`WHERE conname = '${name}'`);
    expect(migration).not.toMatch(/DROP |CREATE TABLE research|ADD COLUMN (?!IF NOT EXISTS)/u);
    expect(migration).toContain("CHECK (lane IS NULL OR lane IN ('research', 'light'))");
    expect(migration).toContain("CHECK (jsonb_typeof(tasks) = 'array')");
    expect(migration).toContain("CHECK (reason IS NULL OR char_length(reason) <= 300)");
    expect(migration).toContain("plan_lane IN ('research', 'light', 'aside')");
    expect(migration).toContain("AND action = 'register_plain_answer'");
    // The table holds no research target, task wording or answer, and refers to nothing that holds a question.
    const start = migration.indexOf("CREATE TABLE IF NOT EXISTS research_menu_choices (");
    const table = migration.slice(start, migration.indexOf("\n);", start));
    expect([...table.matchAll(/^ {2}(\w+) /gmu)].map(([, column]) => column)).toEqual(
      ["account_key", "chosen_at", "lane", "you_decide", "tasks", "reason"]);
    expect(migration).not.toMatch(/REFERENCES|FOREIGN KEY|research_target|question_text|answer_text/iu);
    // A comment on every new column.
    for (const column of ["research_use_accounts.learn_menu_choices", "research_menu_choices.account_key",
      "research_menu_choices.chosen_at", "research_menu_choices.lane", "research_menu_choices.you_decide",
      "research_menu_choices.tasks", "research_menu_choices.reason", "research_call_record.plan_lane"]) {
      expect(migration).toContain(`COMMENT ON COLUMN ${column} IS`);
    }
    // Kept from PUBLIC and the canonical reader, whose default grants would otherwise read it, as the call record is.
    expect(reader).toContain("GRANT SELECT ON TABLES TO askrigor_reader");
    expect(migration).toContain("REVOKE ALL ON TABLE research_menu_choices FROM PUBLIC;");
    expect(migration).toContain("REVOKE ALL ON TABLE research_menu_choices FROM askrigor_reader;");
    expect(migration).toContain("REVOKE ALL ON TABLE research_call_record FROM askrigor_reader;");
    // The access role inserts, reads and deletes the rows, as it does the call record's, and sets the switch; the
    // review and evidence-gap roles revoke every table and are granted nothing on it.
    expect(access).toContain("GRANT INSERT, SELECT, DELETE ON TABLE living_evidence.research_menu_choices\n" +
      "  TO askrigor_research_access;");
    expect(access).toContain("adjustment_detail, learn_menu_choices)\n  ON TABLE living_evidence.research_use_accounts");
    expect(access.match(/research_menu_choices/gu)).toHaveLength(1);
    for (const script of [review, gaps]) {
      expect(script).toContain("REVOKE ALL ON ALL TABLES IN SCHEMA living_evidence FROM");
      expect(script).not.toMatch(/research_menu_choices|learn_menu_choices|research_call_record/u);
    }
  });

  // AskRigor#477 stage 1 (owner answer 329a, 16 Nov 2026): the private research dossiers.
  it("ships migration 0037's private research dossiers, additive, safe to run again, reached only through role functions", async () => {
    const migration = await read("packages/evidence-repository/migrations/0037_research_dossiers.sql");
    const repository = await read("packages/evidence-repository/src/postgres.ts");
    const access = await read("infra/living-evidence-production/provision-research-access-role.sh");
    const review = await read("infra/living-evidence-production/provision-research-review-role.sh");
    const gaps = await read("infra/living-evidence-production/provision-evidence-gap-role.sh");
    const runbook = await read("infra/living-evidence-production/README.md");
    const migrate = repository.slice(repository.indexOf("async migrate()"), repository.indexOf("].map(async (migrationId)"));
    const order = [...migrate.matchAll(/"(\d{4}_[a-z0-9_]+)"/gu)].map(([, id]) => id!);
    expect(order.slice(order.indexOf("0037_research_dossiers"), order.indexOf("0045_research_error_log") + 1))
      .toEqual(["0037_research_dossiers", "0038_research_proposal_idempotency_index",
      "0039_gemini_oauth_store", "0040_research_dossier_publications", "0041_atlas_show_saved_findings",
      "0042_atlas_person_readings", "0043_atlas_news_items", "0044_research_notice_sign_in_page", "0045_research_error_log"]);
    // Additive: new objects only, each made once; nothing existing is dropped or altered but one trigger it owns.
    expect(migration).not.toMatch(/DROP (?!TRIGGER IF EXISTS)|ALTER TABLE|CREATE TABLE (?!IF NOT EXISTS)/u);
    expect([...migration.matchAll(/CREATE TABLE IF NOT EXISTS (\w+)/gu)].map(([, name]) => name)).toEqual([
      "research_dossiers", "research_dossier_versions", "research_dossier_identifiers", "research_dossier_requests",
      "research_dossier_events"]);
    expect(migration).toContain("CREATE SEQUENCE IF NOT EXISTS research_dossier_number_seq");
    expect(migration).toContain("CREATE UNIQUE INDEX IF NOT EXISTS research_dossier_one_first_version");
    // Every request and the version it got, the deduplicated ones too, so a retry finds its own (Codex's review, 5).
    expect(migration).toContain("request_key char(64) PRIMARY KEY");
    expect(migration.match(/INSERT INTO research_dossier_requests/gu)).toHaveLength(2);
    // ARD numbers keep every digit past four (Codex's review, 8): lpad would cut ARD-10000 to ARD-1000.
    expect(migration).toContain("lpad(next_dossier::text, greatest(4, length(next_dossier::text)), '0')");
    expect(migration).not.toMatch(/lpad\(nextval/u);
    expect(migration).toContain("previous_version_id uuid UNIQUE REFERENCES research_dossier_versions(version_id)");
    // What a stored dossier never holds: no column for an answer, a question's text, a person or a YouTube id.
    expect(migration).not.toMatch(/answer_text|asked|research_target text|subject|email|youtube|video_id/iu);
    // Every function that touches the tables is SECURITY DEFINER and revoked from PUBLIC; the guard keeps rows fixed.
    const functions = migration.split("CREATE OR REPLACE FUNCTION ").slice(1).map((chunk) => ({
      name: chunk.slice(0, chunk.indexOf("(")),
      header: chunk.slice(0, chunk.indexOf("AS $")),
    }));
    expect(functions.map(({ name }) => name)).toEqual(["research_dossier_version_guard",
      "append_research_dossier_version", "latest_research_dossier_version", "read_research_dossier_version",
      "erase_research_dossiers", "withdraw_research_dossiers_on_revocation"]);
    for (const { name, header } of functions) {
      expect(migration).toMatch(new RegExp(`REVOKE ALL ON FUNCTION ${name}\\([^;]*\\) FROM PUBLIC;`, "u"));
      if (name !== "research_dossier_version_guard") expect(header).toContain("SECURITY DEFINER");
    }
    // Revocation withdraws pending versions in the database itself, so an earlier image's revocation does too.
    // And a person's own revocation of an account a notice rollback hold already marked revoked: a new revoked_at
    // (Codex's second pass), so the hold's trigger-off steps never lose it.
    expect(migration).toContain("CREATE TRIGGER research_dossiers_withdraw_on_revocation\n" +
      "  AFTER UPDATE OF status, revoked_at ON research_use_accounts\n" +
      "  FOR EACH ROW WHEN (NEW.status = 'REVOKED'\n" +
      "    AND (OLD.status IS DISTINCT FROM 'REVOKED' OR OLD.revoked_at IS DISTINCT FROM NEW.revoked_at))");
    // The account is read in the append's own transaction, under a lock a revocation, a mode change or the saving
    // switch waits for (Codex's review, 4): active, free, notice v6, card saving on.
    expect(migration).toContain("WHERE account.account_key = target_account_key\n   FOR NO KEY UPDATE;");
    expect(migration).not.toContain("FOR KEY SHARE");
    expect(migration).toContain("account_row.notice_version IS DISTINCT FROM 'free-contributor-v6-2026-11-15'");
    expect(migration).toContain("account_row.findings_save IS NOT TRUE");
    // Nothing for PUBLIC or the canonical reader, whose default table grants would otherwise read the tables.
    for (const table of ["research_dossiers", "research_dossier_versions", "research_dossier_identifiers",
      "research_dossier_requests", "research_dossier_events"]) {
      expect(migration).toContain(`REVOKE ALL ON TABLE ${table} FROM PUBLIC;`);
      expect(migration).toContain(`REVOKE ALL ON TABLE ${table} FROM askrigor_reader;`);
    }
    expect(migration).toContain("REVOKE ALL ON SEQUENCE research_dossier_number_seq FROM PUBLIC;");
    // The access role appends, finds the newest version and reads back; the review role erases; no table right.
    const signatures = (script: string) => [...script.matchAll(/GRANT EXECUTE ON FUNCTION living_evidence\.(\w+)\(([^)]*)\)/gu)]
      // 0040's publication functions (AskRigor#477 stage 2) have their own test.
      .filter(([, name]) => name!.includes("research_dossier") &&
        !/publish|publication|living_person|conflict|importance|privacy|show|admi/u.test(name!))
      .map(([, name, args]) => `${name}(${args!.replace(/\s+/gu, " ").trim()})`);
    expect(signatures(access)).toEqual([
      "append_research_dossier_version(text, text, text, text, text, jsonb, text, integer, jsonb, uuid, uuid, timestamptz)",
      "latest_research_dossier_version(text, text)",
      "read_research_dossier_version(text, uuid)",
      "inspect_own_research_dossier(text, text, integer)",
    ]);
    // Erasure by the forgotten research thread's key alone, never by a card number (Codex's review, 1).
    expect(signatures(review)).toEqual(["erase_research_dossiers(text, timestamptz)"]);
    expect(migration).toContain("CREATE OR REPLACE FUNCTION erase_research_dossiers(target_thread_key text, change_time timestamptz)");
    expect(migration).not.toMatch(/card_number = ANY|target_card_numbers/u);
    for (const script of [access, review, gaps]) {
      expect(script).not.toMatch(/(?:SELECT|INSERT|UPDATE|DELETE|USAGE)[^;]*ON (?:TABLE |SEQUENCE )?living_evidence\.research_dossier/iu);
    }
    expect(gaps).not.toContain("research_dossier");
    // The runbook names the release order, what an earlier image cannot read, and read-only counts.
    expect(runbook).toContain("0037_research_dossiers");
    // And the two rollback hazards (Codex's review, finding 7): the v6 hold's revocations would withdraw pending
    // versions for good, so the trigger is off around it with research-mcp stopped, or the rollback stops at ce1d677a;
    // an earlier image's forget_card strips the thread key, so it is recovered from the card's marker and its
    // dossiers erased by it first. No card number erases a dossier.
    const hazards = runbook.slice(runbook.indexOf("Image rollback hazards (Codex's review of 16 November 2026, finding 7)"));
    expect(hazards).toContain("Roll back no lower than `ce1d677a` when you can");
    expect(hazards).toContain("ALTER TABLE living_evidence.research_use_accounts DISABLE TRIGGER " +
      "research_dossiers_withdraw_on_revocation;\n   -- here, research-use-notice-v6-hold.sql, as above\n" +
      "   ALTER TABLE living_evidence.research_use_accounts ENABLE TRIGGER research_dossiers_withdraw_on_revocation;");
    expect(hazards).toContain("stop `research-mcp` before\n   each run of the hold");
    expect(hazards).toContain("<!-- askrigor-findings-card:<data> -->");
    expect(hazards).toContain("SELECT living_evidence.erase_research_dossiers('<thread key>', now());");
    expect(hazards).toContain("SELECT count(*) FROM living_evidence.research_dossiers WHERE thread_key = '<thread key>';");
    expect(runbook).not.toMatch(/erase_research_dossiers\([^)]*integer\[\]/u);
    const v6Hold = await read("infra/living-evidence-production/research-use-notice-v6-hold.sql");
    expect(v6Hold).toContain("marking an account REVOKED here fires research_dossiers_withdraw_on_revocation,");
    const acceptance = await read("scripts/research-contributor-access-postgres-acceptance.mts");
    expect(acceptance).toContain("DISABLE TRIGGER research_dossiers_withdraw_on_revocation");
    expect(acceptance).toContain("DOSSIER_NOTICE_HOLD_WITHDREW");
    expect(acceptance).toContain("DOSSIER_REVOCATION_DURING_HOLD_LOST");
    expect(hazards).toContain("the\n   trigger also fires when a revoked account is revoked again at a new time");
    expect(runbook).toContain("SELECT count(*) FROM living_evidence.research_dossier_versions");
    expect(runbook).toContain("ASKRIGOR_RESEARCH_DOSSIERS=enabled");
  });

  // 16 Nov 2026: nine server-built analyses' lookups by idempotency key, each reading every proposal's payload, all hit
  // the research-access role's five-second statement timeout. The index answers that lookup.
  it("ships migration 0038's index for the proposal lookup by idempotency key, an index only, matching the lookup", async () => {
    const migration = await read("packages/evidence-repository/migrations/0038_research_proposal_idempotency_index.sql");
    const repository = await read("packages/evidence-repository/src/postgres.ts");
    const store = await read("packages/evidence-repository/src/research-contributor-access.ts");
    const contracts = await read("packages/evidence-repository/src/contracts.ts");
    const runbook = await read("infra/living-evidence-production/README.md");
    const migrate = repository.slice(repository.indexOf("async migrate()"), repository.indexOf("].map(async (migrationId)"));
    const order = [...migrate.matchAll(/"(\d{4}_[a-z0-9_]+)"/gu)].map(([, id]) => id!);
    expect(order.slice(order.indexOf("0038_research_proposal_idempotency_index"), order.indexOf("0045_research_error_log") + 1))
      .toEqual(["0038_research_proposal_idempotency_index", "0039_gemini_oauth_store",
      "0040_research_dossier_publications", "0041_atlas_show_saved_findings", "0042_atlas_person_readings",
      "0043_atlas_news_items", "0044_research_notice_sign_in_page", "0045_research_error_log"]);
    // One index, made once; no table, row, constraint, trigger, function or grant, and not CONCURRENTLY, which migrate()'s
    // single transaction cannot run.
    const statements = migration.replace(/--[^\n]*\n/gu, "").split(";").map((part) => part.trim()).filter(Boolean);
    expect(statements).toEqual(["SET search_path TO __SCHEMA__, public",
      "CREATE INDEX IF NOT EXISTS research_contribution_proposals_idempotency_idx\n" +
      "  ON research_contribution_proposals (account_key, proposal_kind, (payload_json ->> 'idempotencyKey'))\n" +
      "  WHERE status IN ('PENDING_REVIEW', 'ACCEPTED', 'REJECTED')"]);
    // The index's columns, expression and predicate are the lookup's own, so the planner can answer it from the index.
    const lookup = store.slice(store.lastIndexOf("async findOwnProposalByIdempotencyKey("));
    expect(lookup.slice(0, lookup.indexOf("return result"))).toContain(
      "WHERE account_key = $1 AND proposal_kind = $2\n" +
      "          AND payload_json ->> 'idempotencyKey' = $3\n" +
      "          AND status IN ('PENDING_REVIEW', 'ACCEPTED', 'REJECTED')");
    // Every proposal kind's key is at most 200 characters, far within a B-tree entry, so no insert can fail on it.
    expect(contracts.match(/idempotencyKey: z\.string\(\)\.regex\(\/\^\[a-zA-Z0-9\]\[a-zA-Z0-9\._:-\]\{0,199\}\$\/u\)/gu))
      .toHaveLength(3);
    // The runbook gives the lock, what an earlier image does with the index, the rollback and read-only checks.
    const section = runbook.slice(runbook.indexOf("Migration `0038_research_proposal_idempotency_index`"));
    expect(section).toContain("SHARE lock");
    expect(section).toContain("Leave the index in place on a rollback");
    expect(section).toContain("SELECT count(*), pg_size_pretty(pg_total_relation_size('living_evidence.research_contribution_proposals'))");
    expect(section).toContain("research_contribution_proposals_idempotency_idx");
  });

  // Owner answer 386b (20 Nov 2026): Gemini's sign-in keeps its authorization server's state in one sealed table.
  it("ships migration 0039's Gemini sign-in table, additive, safe to run again, kept from every role but the access role", async () => {
    const migration = await read("packages/evidence-repository/migrations/0039_gemini_oauth_store.sql");
    const repository = await read("packages/evidence-repository/src/postgres.ts");
    const provision = await read("infra/living-evidence-production/provision-research-access-role.sh");
    const runbook = await read("infra/living-evidence-production/README.md");
    const migrate = repository.slice(repository.indexOf("async migrate()"), repository.indexOf("].map(async (migrationId)"));
    const order = [...migrate.matchAll(/"(\d{4}_[a-z0-9_]+)"/gu)].map(([, id]) => id!);
    // Right after 0038; 0043 (Atlas news, owner answer 397a) was released with it and comes after the next release's
    // 0040 to 0042, which are numbered before it; only 0044 (owner answer 419a) follows.
    expect(order.slice(order.indexOf("0038_research_proposal_idempotency_index"), order.indexOf("0045_research_error_log") + 1))
      .toEqual(["0038_research_proposal_idempotency_index", "0039_gemini_oauth_store",
      "0040_research_dossier_publications", "0041_atlas_show_saved_findings", "0042_atlas_person_readings",
      "0043_atlas_news_items", "0044_research_notice_sign_in_page", "0045_research_error_log"]);
    // One new table and its indexes, each made once; nothing existing is dropped or altered.
    expect([...migration.matchAll(/CREATE TABLE IF NOT EXISTS (\w+)/gu)].map(([, name]) => name)).toEqual(["gemini_oauth_store"]);
    expect([...migration.matchAll(/CREATE INDEX IF NOT EXISTS (\w+)/gu)]).toHaveLength(4);
    expect(migration).not.toMatch(/\b(DROP|ALTER TABLE|TRUNCATE|DELETE|UPDATE|INSERT)\b/u);
    // Keys and indexes are 32-byte HMACs; payloads sealed and bounded; no text column could hold a token or subject.
    expect(migration).toContain("key bytea NOT NULL CHECK (octet_length(key) = 32)");
    expect(migration).toContain("payload bytea NOT NULL CHECK (octet_length(payload) BETWEEN 29 AND 65536)");
    expect(migration).not.toMatch(/\b(subject|token|account_id|client_id)\s+text\b/u);
    // Kept from PUBLIC and the canonical reader; only the research-access role gets it, and only these four rights.
    expect(migration).toContain("REVOKE ALL ON TABLE gemini_oauth_store FROM PUBLIC;");
    expect(migration).toContain("REVOKE ALL ON TABLE gemini_oauth_store FROM askrigor_reader;");
    expect(migration).not.toMatch(/\bGRANT\b/u);
    expect(provision).toContain("GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE living_evidence.gemini_oauth_store\n  TO askrigor_research_access;");
    // The runbook gives the order (migrate, then the role script), what an earlier image does, and the rollback.
    const section = runbook.slice(runbook.indexOf("Migration `0039_gemini_oauth_store`"));
    expect(section).toContain("provision-research-access-role.sh");
    expect(section).toContain("An earlier image never reads the table");
    expect(section).toContain("DELETE FROM living_evidence.gemini_oauth_store");
  });

  // Owner answer 419a (26 Nov 2026): a yes given on AskRigor's terms page at sign-in is recorded as PERSON_SIGN_IN_PAGE,
  // and each of the Action's tokens answers once (the security review of 26 Nov 2026).
  it("ships migration 0044: 0031's check widened under its own name, and the terms page's answers kept by token hash only", async () => {
    const migration = await read("packages/evidence-repository/migrations/0044_research_notice_sign_in_page.sql");
    const acceptance = await read("packages/evidence-repository/migrations/0031_research_notice_acceptance.sql");
    const repository = await read("packages/evidence-repository/src/postgres.ts");
    const runbook = await read("infra/living-evidence-production/README.md");
    const provision = await read("infra/living-evidence-production/provision-research-access-role.sh");
    const migrate = repository.slice(repository.indexOf("async migrate()"), repository.indexOf("].map(async (migrationId)"));
    const order = [...migrate.matchAll(/"(\d{4}_[a-z0-9_]+)"/gu)].map(([, id]) => id!);
    expect(order[order.indexOf("0045_research_error_log") - 1]).toBe("0044_research_notice_sign_in_page");
    expect(order.indexOf("0044_research_notice_sign_in_page")).toBeGreaterThan(order.indexOf("0031_research_notice_acceptance"));
    // 0031 is released: byte for byte as main has it, so an earlier image's migrate still passes this database, and its
    // check is added only when missing, so it never undoes this one.
    expect(createHash("sha256").update(acceptance).digest("hex"))
      .toBe("552e41faab87abc715bcd4a3cba61957bf4c67ad9f4cb26751d9ebf95699e967");
    expect(acceptance).toContain("AND conname = 'research_use_accounts_notice_acceptance_check'\n  ) THEN");
    // Replaced only while it lacks the value, and added only while missing: safe to run again, one name throughout.
    expect(migration).toContain("AND pg_get_constraintdef(oid) NOT LIKE '%PERSON_SIGN_IN_PAGE%'");
    expect([...migration.matchAll(/CONSTRAINT (\w+)/gu)].map(([, name]) => name))
      .toEqual(["research_use_accounts_notice_acceptance_check", "research_use_accounts_notice_acceptance_check"]);
    expect(migration).toContain(
      "AND notice_accepted_by IN ('PERSON', 'PERSON_SIGN_IN_PAGE', 'OWNER_STANDING_INSTRUCTION_2026_11_06')");
    // The rest of 0031's check is kept word for word.
    for (const kept of ["(notice_accepted_by IS NULL AND notice_accepted_at IS NULL)", "mode = 'FREE_CONTRIBUTOR'",
      "AND notice_accepted_at IS NOT NULL", "AND notice_accepted_at = activated_at"]) {
      expect(acceptance).toContain(kept);
      expect(migration).toContain(kept);
    }
    // The answers: one new table and its index, each made once, holding a token's SHA-256, the first decision and when
    // the row may go; no column could hold a subject, a token or an address.
    const statements = migration.replace(/--[^\n]*\n/gu, "");
    expect([...statements.matchAll(/CREATE TABLE IF NOT EXISTS (\w+)/gu)].map(([, name]) => name))
      .toEqual(["research_terms_page_answers"]);
    expect([...statements.matchAll(/CREATE INDEX IF NOT EXISTS (\w+)/gu)].map(([, name]) => name))
      .toEqual(["research_terms_page_answers_usable_until"]);
    expect(statements).toContain("token_sha256 text PRIMARY KEY CHECK (token_sha256 ~ '^[0-9a-f]{64}$')");
    expect(statements).toContain("decision text NOT NULL CHECK (decision IN ('accept', 'decline'))");
    expect(statements).toContain("usable_until timestamptz NOT NULL");
    const table = statements.slice(statements.indexOf("CREATE TABLE"), statements.indexOf(");", statements.indexOf("CREATE TABLE")));
    expect([...table.matchAll(/^\s+(\w+) /gmu)].map(([, column]) => column)).toEqual(["token_sha256", "decision", "usable_until"]);
    // Nothing else: no row, trigger, function or grant, and nothing existing is dropped but the check it replaces.
    expect(statements).not.toMatch(/\b(GRANT|INSERT|UPDATE|DELETE|TRUNCATE|TRIGGER|FUNCTION)\b/u);
    expect(statements).not.toMatch(/\bADD COLUMN\b|\bDROP (TABLE|COLUMN|INDEX)\b/u);
    // Kept from PUBLIC and the canonical reader; only the research-access role gets it, and only these three rights.
    expect(statements).toContain("REVOKE ALL ON TABLE research_terms_page_answers FROM PUBLIC;");
    expect(statements).toContain("REVOKE ALL ON TABLE research_terms_page_answers FROM askrigor_reader;");
    expect(provision).toContain("GRANT SELECT, INSERT, DELETE ON TABLE living_evidence.research_terms_page_answers\n" +
      "  TO askrigor_research_access;");
    // The runbook gives the order (migrate, then the role script), what an earlier image does, and the rollback: the
    // Action detached first, then the rows an earlier image cannot read mapped to the person's own yes.
    const section = runbook.slice(runbook.indexOf("Migration `0044_research_notice_sign_in_page`"));
    expect(section).toContain("terms-at-first-sign-in.md");
    expect(section).toContain("provision-research-access-role");
    expect(section).toContain("An earlier image never reads `research_terms_page_answers`");
    expect(section).toContain("DELETE FROM living_evidence.research_terms_page_answers");
    expect(section).toContain("UPDATE living_evidence.research_use_accounts SET notice_accepted_by = 'PERSON'\n" +
      " WHERE notice_accepted_by = 'PERSON_SIGN_IN_PAGE';");
  });
});

// Codex's review of 17 Nov 2026, finding 4, and its later reviews: how a publication reached the pages and the owner's
// decision, stored with it. The owner, 19 Nov 2026 (352b): findings that name a living person are shown like any other,
// so nothing of #488's hold is here: no table, trigger or lock, and no edit of a released migration.
describe("migration 0041", () => {
  it("adds only nullable columns with their checks and three functions in their own shapes, granted as they need", async () => {
    const migration = await read("packages/evidence-repository/migrations/0041_atlas_show_saved_findings.sql");
    const original = await read("packages/evidence-repository/migrations/0021_atlas_publications.sql");
    const kept = await read("packages/evidence-repository/migrations/0024_atlas_kept_for_research.sql");
    const repository = await read("packages/evidence-repository/src/postgres.ts");
    const review = await read("infra/living-evidence-production/provision-research-review-role.sh");
    const migrate = repository.slice(repository.indexOf("async migrate()"), repository.indexOf("].map(async (migrationId)"));
    const order = [...migrate.matchAll(/"(\d{4}_[a-z0-9_]+)"/gu)].map(([, id]) => id!);
    // After every released migration; only 0042, Atlas Release B, 0043, Atlas news, and 0044, a yes given on the terms
    // page at sign-in (neither of which reads an Atlas publication), follow it.
    expect(order.slice(order.indexOf("0041_atlas_show_saved_findings"), order.indexOf("0045_research_error_log") + 1))
      .toEqual(["0041_atlas_show_saved_findings", "0042_atlas_person_readings",
      "0043_atlas_news_items", "0044_research_notice_sign_in_page", "0045_research_error_log"]);
    // 0021 is released: byte for byte as main has it, so an earlier image's migrate still passes this database.
    expect(createHash("sha256").update(original).digest("hex"))
      .toBe("f52a42ebd1a31f2adcef2ee267ab1a611e24d26afe44a3d9b04e2e7198d08443");
    // Four nullable columns, each held by a check added by name.
    for (const column of ["shown_by text", "shown_test_verdict text", "owner_decision text", "owner_decided_at timestamptz"]) {
      expect(migration).toContain(`ALTER TABLE atlas_publications ADD COLUMN IF NOT EXISTS ${column};`);
    }
    // Each ends at its type, so none is NOT NULL or has a default, and there is no other.
    expect(migration.match(/ADD COLUMN/gu)).toHaveLength(4);
    expect(migration).toContain("ADD CONSTRAINT atlas_publications_v1_shown_by_check CHECK (\n" +
      "  shown_by IS NULL OR shown_by IN ('owner_action', 'quick_answer_test', 'automatic_showing')\n);");
    expect(migration).toContain("ADD CONSTRAINT atlas_publications_v1_shown_test_verdict_check CHECK (\n" +
      "  (shown_by IS NOT DISTINCT FROM 'quick_answer_test') = (shown_test_verdict IS NOT NULL)\n" +
      "  AND (shown_test_verdict IS NULL OR shown_test_verdict IN ('pass', 'headline', 'fail'))\n);");
    expect(migration).toContain("ADD CONSTRAINT atlas_publications_v1_owner_decision_check CHECK (\n" +
      "  (owner_decision IS NULL) = (owner_decided_at IS NULL)\n" +
      "  AND (owner_decision IS NULL OR owner_decision IN ('published', 'shown'))\n);");
    expect(migration.match(/ADD CONSTRAINT/gu)).toHaveLength(3);
    // No table, trigger, lock, sequence or index, nothing dropped but the checks it adds again, and no other reason held.
    expect(migration).not.toMatch(/CREATE (TABLE|TRIGGER|CONSTRAINT TRIGGER|INDEX|SEQUENCE)|advisory|DROP (FUNCTION|COLUMN|TABLE|TRIGGER)/iu);
    // #488's hold words, joined here so that a search of the code for them finds none (the design of 19 Nov 2026).
    const holdWords = new RegExp(["liv" + "ing", "claim" + "_key", "held_check", "kept" + "Reason", "advisory"].join("|"), "iu");
    expect(migration).not.toMatch(holdWords);
    // Three functions: 0021's and 0024's in their own shapes, so their grants stand, and one new one, granted.
    const functions = migration.split("CREATE OR REPLACE FUNCTION ").slice(1);
    expect(functions.map((chunk) => chunk.slice(0, chunk.indexOf("("))))
      .toEqual(["publish_atlas_findings", "keep_atlas_publications", "show_atlas_publications"]);
    const header = (text: string, name: string) => {
      const start = text.indexOf(`CREATE OR REPLACE FUNCTION ${name}(`);
      return text.slice(start, text.indexOf("LANGUAGE plpgsql", start));
    };
    expect(header(migration, "publish_atlas_findings")).toBe(header(original, "publish_atlas_findings"));
    expect(header(migration, "keep_atlas_publications")).toBe(header(kept, "keep_atlas_publications"));
    expect(migration.match(/SECURITY DEFINER\nSET search_path = __SCHEMA__, pg_catalog, pg_temp/gu)).toHaveLength(3);
    for (const signature of ["publish_atlas_findings(integer, text, jsonb, timestamptz, boolean)",
      "keep_atlas_publications(text[], text[], boolean, text, timestamptz)",
      "show_atlas_publications(text[], text[], text, text, timestamptz)"]) {
      expect(migration).toContain(`REVOKE ALL ON FUNCTION ${signature} FROM PUBLIC;`);
      expect(review).toContain(`GRANT EXECUTE ON FUNCTION living_evidence.${signature}\n  TO askrigor_research_review;`);
    }
    // A draft's route: the save's automatic_showing only unreviewed, the owner's on a draft that shows; a revived one
    // takes the draft's, none when it comes back held, and the owner's decision is stored only with his route.
    expect(migration).toContain("(draft_shown_by = '\"automatic_showing\"'::jsonb AND draft_state = 'unreviewed')\n" +
      "             OR (draft_shown_by = '\"owner_action\"'::jsonb AND draft_state IN ('unreviewed', 'accepted', 'edited'))");
    expect(migration).toContain("shown_by = CASE WHEN draft_state = 'held' THEN NULL ELSE coalesce(draft_shown_by #>> '{}', stored.shown_by) END,");
    expect(migration).toContain("owner_decision = CASE WHEN draft_shown_by = '\"owner_action\"'::jsonb THEN 'published'\n" +
      "                                   ELSE stored.owner_decision END,");
    // 0024's keep: showing again through it records no route; keeping never clears the owner's decision, not even when
    // it brings back a finding he unpublished (Codex's red team of 19 Nov 2026).
    const keep = migration.slice(migration.indexOf("CREATE OR REPLACE FUNCTION keep_atlas_publications("),
      migration.indexOf("REVOKE ALL ON FUNCTION keep_atlas_publications"));
    expect(keep).toContain("SET kept_for_research_at = NULL, kept_reason = NULL, shown_by = NULL, shown_test_verdict = NULL");
    expect(keep).not.toContain("owner_decision");
    // The showing that says how: the owner's or the test's with its verdict, only for a kept one, and the owner's
    // decision only with his route.
    const show = migration.slice(migration.indexOf("CREATE OR REPLACE FUNCTION show_atlas_publications("),
      migration.indexOf("REVOKE ALL ON FUNCTION show_atlas_publications"));
    expect(show).toContain("OR shown_route IS NULL OR shown_route NOT IN ('owner_action', 'quick_answer_test')");
    expect(show).toContain("IF target.kept_for_research_at IS NOT NULL THEN");
    expect(show).toContain("owner_decision = CASE WHEN shown_route = 'owner_action' THEN 'shown' ELSE stored.owner_decision END,");
    // The pages read the route and the test's verdict, never the owner's decision.
    const pages = await read("packages/evidence-repository/src/atlas-pages.ts");
    const columns = pages.slice(pages.indexOf("const PAGE_PUBLICATION_COLUMNS"), pages.indexOf("function publicationsSql"));
    expect(columns).toContain("listed.shown_by, listed.shown_test_verdict");
    expect(columns).not.toContain("owner_decision");
  });

  it("says when the setting went on, who must say who acts at release, and how a rollback stays safe", async () => {
    const readme = await read("infra/living-evidence-production/README.md");
    // Owner answer 525.1a (15 Dec 2026) switched it on, after the release that marks an unconfirmed claim had shipped.
    expect(readme).toContain("It was to go on only once the later release that marks an unconfirmed claim\n" +
      "about a named person \"Unverifiable\"");
    expect(readme).toContain("the setting went on in production on 15 Dec 2026 (owner answer 525.1a");
    expect(readme).not.toContain("The recommended value is `enabled`");
    expect(readme).toContain("whatever calls `show_on_pages` or `publish_cards` says who acts in\n`later_inputs.shown_by`");
    expect(readme).toContain("To roll back to the image before this release, leave the setting off.");
    // Nothing of #488's hold. The write-ups' own two functions (AskRigor#487, migration 0040) carry the words in their
    // names and are not the hold.
    const withoutDossierFunctions = readme.replace(/\b(?:decide|state)_research_dossier_living_person\b/gu, "");
    expect(withoutDossierFunctions).not.toMatch(new RegExp(["living" + "_person", "LIVING" + "_PERSON", "atlas-hold-" + "living"].join("|"), "u"));
  });
});

async function read(relativePath: string): Promise<string> {
  return readFile(new URL(relativePath, root), "utf8");
}

it("grants exact request access and review functions, separately", async () => {
  const migration = await read("packages/evidence-repository/migrations/0088_atlas_research_requests.sql");
  const access = await read("infra/living-evidence-production/provision-research-access-role.sh");
  const review = await read("infra/living-evidence-production/provision-research-review-role.sh");
  for (const [name, signature, script, other, role] of [
    ["read_atlas_research_requests", "text,text,text,boolean,integer", access, review, "askrigor_research_access"],
    ["write_atlas_research_request", "text,text,text,jsonb", access, review, "askrigor_research_access"],
    ["moderate_atlas_research_request", "text,text", review, access, "askrigor_research_review"],
    ["moderate_atlas_research_request_progress", "text,text", review, access, "askrigor_research_review"],
    ["pending_atlas_research_requests", "text,integer", review, access, "askrigor_research_review"],
    ["approve_atlas_research_request", "text,text,text", review, access, "askrigor_research_review"],
  ]) {
    expect(migration).toContain("REVOKE ALL ON FUNCTION " + name + "(" + signature + ") FROM PUBLIC;");
    expect(script).toContain("GRANT EXECUTE ON FUNCTION living_evidence." + name + "(" + signature + ") TO " + role + ";");
    expect(other).not.toContain("living_evidence." + name + "(");
  }
});
