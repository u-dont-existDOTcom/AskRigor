#!/bin/sh
set +x
set -eu

migrator_password_file="${POSTGRES_PASSWORD_FILE:?migrator password file is required}"
migrator_password="$(tr -d '\r\n' < "$migrator_password_file")"

validate_hex_password() {
  label="$1"
  value="$2"
  case "$value" in
    *[!A-Fa-f0-9]*|'')
      echo "$label password must be nonempty hexadecimal" >&2
      exit 1
      ;;
  esac
  if [ "${#value}" -ne 64 ]; then
    echo "$label password must contain exactly 64 hexadecimal characters" >&2
    exit 1
  fi
}

validate_hex_password "living-evidence migrator" "$migrator_password"

psql_as_migrator() {
  PGPASSWORD="$migrator_password" psql --no-psqlrc --no-password \
    --host 127.0.0.1 --set ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" "$@"
}

if [ "$#" -ne 0 ]; then
  if [ "$#" -ne 1 ] || [ "$1" != --error-log-maintainer ] || [ "$POSTGRES_DB" != askrigor_living_evidence ]; then
    echo 'Usage: provision-research-access-role [--error-log-maintainer < host-password-file] (AskRigor database)' >&2
    exit 1
  fi
  maintainer_password="$(tr -d '\r\n')"
  validate_hex_password "error log maintainer" "$maintainer_password"

  # Under docker compose exec -T, psql reads both password prompts on stdin and SQL on fd 3.
  # \password sends a SCRAM verifier, so the plaintext never enters SQL or the command line.
  printf '%s\n%s\n' "$maintainer_password" "$maintainer_password" |
    psql_as_migrator --quiet --file /dev/fd/3 3<<'SQL'
BEGIN;
SET LOCAL password_encryption = 'scram-sha-256';
SELECT pg_advisory_xact_lock(hashtextextended('askrigor_error_log_maintainer', 0)) \g /dev/null

DO $error_log_roles$
DECLARE
  reader_oid oid;
  maintainer_oid oid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'askrigor_error_log_reader') THEN
    CREATE ROLE askrigor_error_log_reader NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'askrigor_error_log_maintainer') THEN
    CREATE ROLE askrigor_error_log_maintainer NOLOGIN;
  END IF;
  SELECT oid INTO STRICT reader_oid FROM pg_roles WHERE rolname = 'askrigor_error_log_reader';
  SELECT oid INTO STRICT maintainer_oid FROM pg_roles WHERE rolname = 'askrigor_error_log_maintainer';
  IF EXISTS (
    SELECT 1 FROM pg_auth_members
    WHERE (roleid IN (reader_oid, maintainer_oid) OR member IN (reader_oid, maintainer_oid))
      AND (roleid, member) <> (reader_oid, maintainer_oid)
  ) THEN
    RAISE EXCEPTION 'Unexpected research error log role membership';
  END IF;
END
$error_log_roles$;

ALTER ROLE askrigor_error_log_reader NOLOGIN PASSWORD NULL
  NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
ALTER ROLE askrigor_error_log_maintainer LOGIN INHERIT
  NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
GRANT askrigor_error_log_reader TO askrigor_error_log_maintainer WITH INHERIT TRUE;
GRANT askrigor_error_log_reader TO askrigor_error_log_maintainer WITH SET FALSE;
GRANT askrigor_error_log_reader TO askrigor_error_log_maintainer WITH ADMIN FALSE;

-- This dedicated cluster's maintenance databases otherwise admit every login via PUBLIC.
REVOKE CONNECT ON DATABASE postgres, template1 FROM PUBLIC, askrigor_error_log_reader, askrigor_error_log_maintainer;
REVOKE TEMPORARY ON DATABASE askrigor_living_evidence FROM PUBLIC;
REVOKE ALL ON DATABASE askrigor_living_evidence FROM askrigor_error_log_reader, askrigor_error_log_maintainer;
GRANT CONNECT ON DATABASE askrigor_living_evidence TO askrigor_error_log_maintainer;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE ALL ON SCHEMA public, living_evidence FROM askrigor_error_log_reader, askrigor_error_log_maintainer;
REVOKE ALL ON ALL TABLES IN SCHEMA living_evidence FROM askrigor_error_log_reader, askrigor_error_log_maintainer;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA living_evidence FROM askrigor_error_log_reader, askrigor_error_log_maintainer;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA living_evidence FROM askrigor_error_log_reader, askrigor_error_log_maintainer;
-- Large-object creation also writes persistent data, independently of schema privileges.
REVOKE EXECUTE ON FUNCTION pg_catalog.lo_creat(integer), pg_catalog.lo_create(oid),
  pg_catalog.lo_from_bytea(oid, bytea) FROM PUBLIC, askrigor_error_log_reader, askrigor_error_log_maintainer;
-- Logical decoding messages also write to WAL without a table grant.
REVOKE EXECUTE ON FUNCTION pg_catalog.pg_logical_emit_message(boolean, text, text, boolean),
  pg_catalog.pg_logical_emit_message(boolean, text, bytea, boolean) FROM PUBLIC, askrigor_error_log_reader, askrigor_error_log_maintainer;
GRANT USAGE ON SCHEMA living_evidence TO askrigor_error_log_reader;
GRANT SELECT ON TABLE living_evidence.research_error_log TO askrigor_error_log_reader;
-- Reconcile every migrated grant for the shared reader, not just the original error log.
-- Older schemas need not yet have the full-call table or the four record readers.
DO $reader_grants$
BEGIN
  IF to_regclass('living_evidence.follow_up_signals') IS NOT NULL THEN
    GRANT SELECT ON TABLE living_evidence.follow_up_signals TO askrigor_error_log_reader;
  END IF;
  IF to_regclass('living_evidence.follow_up_rule_details') IS NOT NULL THEN
    GRANT SELECT ON TABLE living_evidence.follow_up_rule_details TO askrigor_error_log_reader;
  END IF;
  IF to_regclass('living_evidence.research_full_call_log') IS NOT NULL THEN
    GRANT SELECT ON TABLE living_evidence.research_full_call_log TO askrigor_error_log_reader;
  END IF;
  IF to_regprocedure('living_evidence.resolve_research_record_account(text)') IS NOT NULL THEN
    GRANT EXECUTE ON FUNCTION living_evidence.resolve_research_record_account(text) TO askrigor_error_log_reader;
  END IF;
  IF to_regprocedure('living_evidence.list_research_record(text)') IS NOT NULL THEN
    GRANT EXECUTE ON FUNCTION living_evidence.list_research_record(text) TO askrigor_error_log_reader;
  END IF;
  IF to_regprocedure('living_evidence.research_record_hint_counts(text,timestamptz,timestamptz)') IS NOT NULL THEN
    GRANT EXECUTE ON FUNCTION living_evidence.research_record_hint_counts(text,timestamptz,timestamptz) TO askrigor_error_log_reader;
  END IF;
  IF to_regprocedure('living_evidence.read_research_record_steps(text,text,timestamptz,timestamptz,timestamptz,bigint,integer,integer,bigint[],boolean)') IS NOT NULL THEN
    GRANT EXECUTE ON FUNCTION living_evidence.read_research_record_steps(text,text,timestamptz,timestamptz,timestamptz,bigint,integer,integer,bigint[],boolean) TO askrigor_error_log_reader;
  END IF;
END
$reader_grants$;
ALTER ROLE askrigor_error_log_maintainer SET default_transaction_read_only = on;
ALTER ROLE askrigor_error_log_maintainer SET search_path = pg_catalog;
\password askrigor_error_log_maintainer
COMMIT;
SQL
  exit 0
fi

access_password_file="${ASKRIGOR_RESEARCH_ACCESS_PASSWORD_FILE:?research access password file is required}"
access_password="$(tr -d '\r\n' < "$access_password_file")"
validate_hex_password "research access" "$access_password"

psql_as_migrator <<SQL
DO \$role\$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'askrigor_research_access') THEN
    EXECUTE 'ALTER ROLE askrigor_research_access LOGIN PASSWORD ''${access_password}'''
      || ' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS';
  ELSE
    EXECUTE 'CREATE ROLE askrigor_research_access LOGIN PASSWORD ''${access_password}'''
      || ' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS';
  END IF;
END
\$role\$;

REVOKE ALL ON DATABASE askrigor_living_evidence FROM askrigor_research_access;
GRANT CONNECT ON DATABASE askrigor_living_evidence TO askrigor_research_access;
REVOKE TEMPORARY ON DATABASE askrigor_living_evidence FROM PUBLIC;
REVOKE ALL ON SCHEMA public FROM askrigor_research_access;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE ALL ON SCHEMA living_evidence FROM askrigor_research_access;
GRANT USAGE ON SCHEMA living_evidence TO askrigor_research_access;
REVOKE ALL ON ALL TABLES IN SCHEMA living_evidence FROM askrigor_research_access;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA living_evidence FROM askrigor_research_access;
GRANT SELECT, INSERT ON TABLE living_evidence.research_use_accounts
  TO askrigor_research_access;
-- Account writes and settings only; no UPDATE right on the account key or creation time. Migration 0031 adds how a
-- free account's notice was accepted (the owner, 6 November 2026); migration 0035 learn mode (owner answer 303a).
GRANT UPDATE (status, mode, notice_version, agreement_json, activated_at, revoked_at, updated_at,
  plain_answer_note, detailed_lesson_reports, findings_save, notice_accepted_by, notice_accepted_at,
  research_style, check_back_minutes, adjustment_detail, learn_menu_choices)
  ON TABLE living_evidence.research_use_accounts
  TO askrigor_research_access;
-- Also works if the role is provisioned before migration 0063, which grants this on existing roles.
DO \$research_privacy_grants\$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'living_evidence'
    AND table_name = 'research_use_accounts' AND column_name = 'research_privacy') THEN
    GRANT UPDATE (research_privacy) ON TABLE living_evidence.research_use_accounts TO askrigor_research_access;
  END IF;
END
\$research_privacy_grants\$;
GRANT SELECT ON TABLE living_evidence.research_private_entitlements
  TO askrigor_research_access;
GRANT SELECT, INSERT ON TABLE living_evidence.research_contribution_proposals
  TO askrigor_research_access;
GRANT EXECUTE ON FUNCTION living_evidence.research_contribution_identity_keys(jsonb)
  TO askrigor_research_access;
GRANT INSERT, SELECT, DELETE ON TABLE living_evidence.research_call_record
  TO askrigor_research_access;
-- Owner answers 432 and 433a. The runtime has no select privilege on search words.
DO \$error_log_grants\$
BEGIN
  IF to_regclass('living_evidence.research_error_log') IS NOT NULL THEN
    GRANT INSERT, DELETE ON TABLE living_evidence.research_error_log TO askrigor_research_access;
    GRANT SELECT (received_at) ON TABLE living_evidence.research_error_log TO askrigor_research_access;
    GRANT UPDATE (keep_failed_searches) ON TABLE living_evidence.research_use_accounts TO askrigor_research_access;
  END IF;
END
\$error_log_grants\$;
DO \$conversation_learning_grants\$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'living_evidence'
    AND table_name = 'research_use_accounts' AND column_name = 'conversation_learning') THEN
    GRANT SELECT (research_privacy), UPDATE (research_privacy) ON TABLE living_evidence.research_use_accounts TO askrigor_research_access;
    GRANT UPDATE (conversation_learning) ON TABLE living_evidence.research_use_accounts TO askrigor_research_access;
  END IF;
  IF to_regclass('living_evidence.follow_up_signals') IS NOT NULL THEN
    GRANT SELECT, INSERT, UPDATE (observations) ON TABLE living_evidence.follow_up_signals TO askrigor_research_access;
  END IF;
  IF to_regclass('living_evidence.follow_up_rule_details') IS NOT NULL THEN
    GRANT SELECT, INSERT, UPDATE (observations) ON TABLE living_evidence.follow_up_rule_details TO askrigor_research_access;
  END IF;
END
\$conversation_learning_grants\$;
DO \$full_call_log_grants\$
BEGIN
  IF to_regprocedure('living_evidence.valid_research_sign_in_facts(jsonb)') IS NOT NULL THEN
    GRANT EXECUTE ON FUNCTION living_evidence.valid_research_sign_in_facts(jsonb) TO askrigor_research_access;
  END IF;
  IF to_regclass('living_evidence.research_full_call_log') IS NOT NULL THEN
    REVOKE ALL ON TABLE living_evidence.research_full_call_log FROM askrigor_research_access;
    GRANT SELECT (keep_full_call_log), UPDATE (keep_full_call_log) ON TABLE living_evidence.research_use_accounts TO askrigor_research_access;
    GRANT EXECUTE ON FUNCTION living_evidence.append_research_full_call_log(
      text, boolean, timestamptz, integer, text, text, text, text, text, jsonb, text, integer
    ) TO askrigor_research_access;
    GRANT EXECUTE ON FUNCTION living_evidence.expire_research_full_call_log() TO askrigor_research_access;
  END IF;
END
\$full_call_log_grants\$;
DO \$research_record_grants\$
BEGIN
  IF to_regclass('living_evidence.research_record_steps') IS NOT NULL THEN
    GRANT EXECUTE ON FUNCTION living_evidence.append_research_full_call_log(text,boolean,timestamptz,integer,text,text,text,text,text,jsonb,text,integer,uuid) TO askrigor_research_access;
    GRANT SELECT (keep_research_record) ON living_evidence.research_use_accounts TO askrigor_research_access;
    GRANT EXECUTE ON FUNCTION living_evidence.append_research_record(text,boolean,text,timestamptz,text,text,text,text,text,text,jsonb,boolean) TO askrigor_research_access;
    GRANT EXECUTE ON FUNCTION living_evidence.set_research_record_preference(text,boolean,boolean) TO askrigor_research_access;
    GRANT EXECUTE ON FUNCTION living_evidence.note_research_record_failure(text,boolean,timestamptz,text,boolean,boolean) TO askrigor_research_access;
    GRANT EXECUTE ON FUNCTION living_evidence.list_research_record(text) TO askrigor_research_access;
    GRANT EXECUTE ON FUNCTION living_evidence.read_research_record_steps(text,text,timestamptz,timestamptz,timestamptz,bigint,integer,integer,bigint[],boolean) TO askrigor_research_access;
    GRANT EXECUTE ON FUNCTION living_evidence.delete_research_record(text,text,jsonb) TO askrigor_research_access;
  END IF;
END
\$research_record_grants\$;
-- W169: count-only withdrawal receipt (not permission to read any private content).
DO \$withdrawal_receipt_grants\$
BEGIN
  IF to_regprocedure('living_evidence.research_withdrawal_counts(text)') IS NOT NULL THEN
    GRANT EXECUTE ON FUNCTION living_evidence.research_withdrawal_counts(text) TO askrigor_research_access;
  END IF;
END
\$withdrawal_receipt_grants\$;
-- Owner answer 474 (migration 0087): private presentation preferences, no enrollment side effect.
DO \$preferences_grants\$
BEGIN
  IF to_regclass('living_evidence.account_preferences') IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'askrigor_reader') THEN
      REVOKE ALL ON TABLE living_evidence.account_preferences FROM askrigor_reader;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'askrigor_research_review') THEN
      REVOKE ALL ON TABLE living_evidence.account_preferences FROM askrigor_research_review;
    END IF;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE living_evidence.account_preferences TO askrigor_research_access;
  END IF;
END
\$preferences_grants\$;
-- Owner answer 303a (migration 0035): a dev account's own menu choices, while its learn mode is on.
GRANT INSERT, SELECT, DELETE ON TABLE living_evidence.research_menu_choices
  TO askrigor_research_access;
-- Owner answer 386b (migration 0039): Gemini's sign-in, sealed rows of AskRigor's own authorization server.
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE living_evidence.gemini_oauth_store
  TO askrigor_research_access;
-- Owner answer 419a (migration 0044): the terms page's answers, by token SHA-256, so each sign-in token answers once.
GRANT SELECT, INSERT, DELETE ON TABLE living_evidence.research_terms_page_answers
  TO askrigor_research_access;
GRANT EXECUTE ON FUNCTION living_evidence.withdraw_pending_research_contribution_proposals(
  text, timestamptz
) TO askrigor_research_access;
-- AskRigor#477 stage 1 (migration 0037): a free contributor's research dossier, appended and read back only through
-- these functions, which check the account themselves; no table right on the dossiers.
GRANT EXECUTE ON FUNCTION living_evidence.append_research_dossier_version(
  text, text, text, text, text, jsonb, text, integer, jsonb, uuid, uuid, timestamptz
) TO askrigor_research_access;
GRANT EXECUTE ON FUNCTION living_evidence.dossier_reader(text, jsonb) TO askrigor_research_access;
GRANT EXECUTE ON FUNCTION living_evidence.dossier_privacy_history(text, text, text, jsonb)
  TO askrigor_research_access;
GRANT EXECUTE ON FUNCTION living_evidence.latest_research_dossier_version(text, text)
  TO askrigor_research_access;
GRANT EXECUTE ON FUNCTION living_evidence.read_research_dossier_version(text, uuid)
  TO askrigor_research_access;
-- AskRigor#477 stage 2 (migration 0040): a saved dossier's public copy, published only through this function, which
-- checks the account and its notice itself, derives the copy and why it is held from the private record and admits it
-- one topic at a time, and the shown copies that are its conflict check's candidates, a page at a time.
GRANT EXECUTE ON FUNCTION living_evidence.publish_research_dossier_version(
  text, uuid, jsonb, text[], text, text[], timestamptz
) TO askrigor_research_access;
-- Operator-designated owner accounts only. No table access or right to designate an account.
GRANT EXECUTE ON FUNCTION living_evidence.inspect_own_research_dossier(text, text, integer)
  TO askrigor_research_access;
GRANT EXECUTE ON FUNCTION living_evidence.publish_own_research_dossier(
  text, uuid, jsonb, text[], text, text[], timestamptz, text
) TO askrigor_research_access;
GRANT EXECUTE ON FUNCTION living_evidence.research_dossier_conflict_candidates(text, uuid, text, integer, integer)
  TO askrigor_research_access;
GRANT EXECUTE ON FUNCTION living_evidence.hold_youtube_findings(
  integer, text, timestamptz, jsonb, text, text, text
) TO askrigor_research_access;
GRANT EXECUTE ON FUNCTION living_evidence.inspect_atlas_participant(text)
  TO askrigor_research_access;
GRANT EXECUTE ON FUNCTION living_evidence.set_atlas_display_name(text, text, timestamptz)
  TO askrigor_research_access;
GRANT EXECUTE ON FUNCTION living_evidence.set_atlas_vote(text, text, text, timestamptz)
  TO askrigor_research_access;
GRANT EXECUTE ON FUNCTION living_evidence.post_atlas_comment(text, text, text, text, timestamptz)
  TO askrigor_research_access;
GRANT EXECUTE ON FUNCTION living_evidence.delete_atlas_comment(text, text)
  TO askrigor_research_access;
GRANT EXECUTE ON FUNCTION living_evidence.report_atlas_comment(text, text, timestamptz)
  TO askrigor_research_access;
GRANT EXECUTE ON FUNCTION living_evidence.end_atlas_sessions(text)
  TO askrigor_research_access;
GRANT EXECUTE ON FUNCTION living_evidence.atlas_session_current(text, timestamptz)
  TO askrigor_research_access;
GRANT EXECUTE ON FUNCTION living_evidence.forget_atlas_participant(text, timestamptz)
  TO askrigor_research_access;
-- Owner answer 229a (migration 0026): people's reports and the answers on them.
GRANT EXECUTE ON FUNCTION living_evidence.submit_atlas_report(text, text, jsonb, timestamptz)
  TO askrigor_research_access;
GRANT EXECUTE ON FUNCTION living_evidence.take_down_atlas_report(text, text)
  TO askrigor_research_access;
GRANT EXECUTE ON FUNCTION living_evidence.set_atlas_report_answer(text, text, text, timestamptz)
  TO askrigor_research_access;
GRANT EXECUTE ON FUNCTION living_evidence.forget_atlas_reports(text)
  TO askrigor_research_access;
-- Atlas news, stage 1 (migration 0043): a passing news check stages its own card, inside finalize_research.
GRANT EXECUTE ON FUNCTION living_evidence.stage_atlas_news_card(jsonb, timestamptz)
  TO askrigor_research_access;
-- W114: research request functions, never direct table access.
GRANT EXECUTE ON FUNCTION living_evidence.read_atlas_research_requests(text,text,text,boolean,integer) TO askrigor_research_access;
GRANT EXECUTE ON FUNCTION living_evidence.write_atlas_research_request(text,text,text,jsonb) TO askrigor_research_access;
ALTER ROLE askrigor_research_access SET statement_timeout = '5s';
ALTER ROLE askrigor_research_access SET idle_in_transaction_session_timeout = '5s';
ALTER ROLE askrigor_research_access SET search_path = living_evidence, pg_catalog;
SQL

unset access_password migrator_password
