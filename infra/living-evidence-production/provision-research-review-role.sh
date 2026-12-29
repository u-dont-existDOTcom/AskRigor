#!/bin/sh
set -eu

review_password_file="${ASKRIGOR_RESEARCH_REVIEW_PASSWORD_FILE:?research review password file is required}"
migrator_password_file="${POSTGRES_PASSWORD_FILE:?migrator password file is required}"
review_password="$(tr -d '\r\n' < "$review_password_file")"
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

validate_hex_password "research review" "$review_password"
validate_hex_password "living-evidence migrator" "$migrator_password"

PGPASSWORD="$migrator_password" psql \
  --host 127.0.0.1 \
  --set ON_ERROR_STOP=1 \
  --username "$POSTGRES_USER" \
  --dbname "$POSTGRES_DB" <<SQL
DO \$role\$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'askrigor_research_review') THEN
    EXECUTE 'ALTER ROLE askrigor_research_review LOGIN PASSWORD ''${review_password}'''
      || ' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS';
  ELSE
    EXECUTE 'CREATE ROLE askrigor_research_review LOGIN PASSWORD ''${review_password}'''
      || ' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS';
  END IF;
END
\$role\$;

REVOKE ALL ON DATABASE askrigor_living_evidence FROM askrigor_research_review;
GRANT CONNECT ON DATABASE askrigor_living_evidence TO askrigor_research_review;
REVOKE TEMPORARY ON DATABASE askrigor_living_evidence FROM PUBLIC;
REVOKE ALL ON SCHEMA public FROM askrigor_research_review;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE ALL ON SCHEMA living_evidence FROM askrigor_research_review;
GRANT USAGE ON SCHEMA living_evidence TO askrigor_research_review;
REVOKE ALL ON ALL TABLES IN SCHEMA living_evidence FROM askrigor_research_review;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA living_evidence FROM askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.inspect_research_contribution_proposal(uuid)
  TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.decide_research_contribution_proposal(
  uuid, text, text, text, timestamptz, uuid
) TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.inspect_research_contribution_context(uuid)
  TO askrigor_research_review;
REVOKE EXECUTE ON FUNCTION living_evidence.inspect_atlas_cards(integer[]) FROM askrigor_research_review;
REVOKE EXECUTE ON FUNCTION living_evidence.decide_atlas_card_item(
  integer, text, integer, text, text, text, timestamptz, uuid, jsonb, text, text
) FROM askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.inspect_atlas_cards_with_role(integer[])
  TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.decide_atlas_card_item_with_role(
  integer, text, integer, text, text, text, timestamptz, uuid, jsonb, text, text, text, text
) TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.record_atlas_finding_intent(
  uuid, text, text, jsonb, text, text, timestamptz, uuid
) TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.inspect_atlas_finding_intents(text[])
  TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.forget_atlas_cards(integer[], timestamptz)
  TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.hold_youtube_findings(
  integer, text, timestamptz, jsonb, text, text, text
) TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.inspect_held_youtube_findings(integer[])
  TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.inspect_cardless_held_youtube_findings(timestamptz, text, integer)
  TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.delete_held_youtube_findings(integer[])
  TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.delete_cardless_held_youtube_findings(text[])
  TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.delete_all_held_youtube_findings()
  TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.inspect_atlas_publications(
  text[], integer[], text[], text[], bigint, integer
) TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.publish_atlas_findings(integer, text, jsonb, timestamptz, boolean)
  TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.decide_atlas_publications(integer, integer, text, text, timestamptz)
  TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.edit_atlas_publications(text, timestamptz)
  TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.withdraw_atlas_publications(integer[], text[], text, text, timestamptz)
  TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.erase_atlas_publication_texts(text, timestamptz)
  TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.set_atlas_publication_topic(text, text, text)
  TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.set_atlas_caller_reviewed_topic(text, text, text, text)
  TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.atlas_published_positions(text[])
  TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.inspect_atlas_comments(boolean, bigint, integer)
  TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.moderate_atlas_comment(text, text, timestamptz)
  TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.set_atlas_commenter_stopped(text, boolean, timestamptz)
  TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.set_atlas_home_picks(jsonb, timestamptz)
  TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.inspect_atlas_home_picks()
  TO askrigor_research_review;
-- Owner answers 229a and 231a (migration 0024): findings kept for AskRigor's research only.
GRANT EXECUTE ON FUNCTION living_evidence.keep_atlas_publications(text[], text[], boolean, text, timestamptz)
  TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.inspect_atlas_kept_publications()
  TO askrigor_research_review;
-- W121: reviewer-only tradition metadata; not a publication action.
GRANT EXECUTE ON FUNCTION living_evidence.inspect_atlas_traditions() TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.set_atlas_traditions(integer,jsonb,jsonb) TO askrigor_research_review;
-- Owner answer 229a (migration 0025): where items sit under Health.
GRANT EXECUTE ON FUNCTION living_evidence.set_atlas_placements(jsonb, timestamptz)
  TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.inspect_atlas_placements()
  TO askrigor_research_review;
-- Migration 0052 adds the secondary places. Keep the two 0025 functions for the previous image.
GRANT EXECUTE ON FUNCTION living_evidence.set_atlas_placements_with_also_in(jsonb, timestamptz)
  TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.inspect_atlas_placements_with_also_in()
  TO askrigor_research_review;
-- Migration 0079: saving AI declarations and explicit reviewer overrides.
GRANT EXECUTE ON FUNCTION living_evidence.save_atlas_classification(integer,text,smallint,jsonb,text[],jsonb,jsonb,timestamptz)
  TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.inspect_atlas_classifications(timestamptz,timestamptz,text,smallint,integer)
  TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.inspect_atlas_effective_places() TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.set_atlas_placements_with_override(jsonb,timestamptz)
  TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.correct_atlas_topic_tags(text,jsonb,timestamptz) TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.inspect_atlas_tag_readings(integer,text,integer,text) TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.save_atlas_person_reading_with_tags(text,text,text,jsonb,text,timestamptz,jsonb) TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.claim_atlas_person_reading_with_tags(text,text,text,boolean,timestamptz,integer,integer,boolean) TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.fail_atlas_person_reading_with_tags(text,text,text,text,timestamptz,integer) TO askrigor_research_review;
-- Owner answer 229a (migration 0026): the check's queue and its verdicts on people's reports.
GRANT EXECUTE ON FUNCTION living_evidence.inspect_atlas_reports(text, bigint, integer)
  TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.decide_atlas_report(text, text, text, text, jsonb, text, text, timestamptz)
  TO askrigor_research_review;
-- The owner, 3 Nov (migration 0027): a problem's rows at a glance, each shown on the owner's yes.
GRANT EXECUTE ON FUNCTION living_evidence.propose_atlas_glance_row(jsonb, timestamptz)
  TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.set_atlas_glance_row_state(text, text, timestamptz)
  TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.inspect_atlas_glance_rows(text, bigint, integer)
  TO askrigor_research_review;
-- Reader places for reports and glance rows; never grant the underlying sidecars.
GRANT EXECUTE ON FUNCTION living_evidence.decide_atlas_report_with_reader_places(text,text,text,text,jsonb,text,text,timestamptz,text,text)
  TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.propose_atlas_glance_row_with_reader_place(jsonb,timestamptz,text)
  TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.inspect_atlas_glance_rows_reader_places(text,bigint,integer)
  TO askrigor_research_review;
-- The owner, 6 Nov (migration 0030): findings that challenge the usual view, marked and cleared by P number.
GRANT EXECUTE ON FUNCTION living_evidence.mark_atlas_challenges(text[], text, text, text, text, text, timestamptz)
  TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.inspect_atlas_challenges()
  TO askrigor_research_review;
-- Codex's third review of 17 Nov 2026, finding 2 (migration 0041): show_on_pages records how it showed a finding.
GRANT EXECUTE ON FUNCTION living_evidence.show_atlas_publications(text[], text[], text, text, timestamptz)
  TO askrigor_research_review;
-- AskRigor#477 stage 1 (migration 0037): forget_card erases the dossiers of the research thread it forgets, by its
-- thread key alone (never by a card number, which several people's saves share).
GRANT EXECUTE ON FUNCTION living_evidence.reader_holds_copy(text) TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.erase_dossier_privacy_history(text)
  TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.erase_research_dossiers(text, timestamptz)
  TO askrigor_research_review;
-- Atlas news, stage 1 (migration 0043): the owner's day call, withdrawals and reads; no table right.
GRANT EXECUTE ON FUNCTION living_evidence.commit_atlas_news_day(jsonb, timestamptz, timestamptz)
  TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.withdraw_atlas_news_items(text, text, timestamptz)
  TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.inspect_atlas_news(jsonb, timestamptz)
  TO askrigor_research_review;
-- AskRigor#477 stage 2 (migration 0040): the dossiers' public copies, listed, inspected and decided (show, hold, take
-- down, accept) through these functions; no table right.
GRANT EXECUTE ON FUNCTION living_evidence.list_research_dossier_publications(text, integer)
  TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.inspect_research_dossier_publication(text)
  TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.decide_research_dossier_publication(
  text, integer, text, text, text[], text, text[], text, text[], timestamptz
) TO askrigor_research_review;
-- The owner's own decision to show a copy whose claim names a living person, with his typed reason (Codex's review of
-- stage 2, finding 2).
GRANT EXECUTE ON FUNCTION living_evidence.decide_research_dossier_living_person(
  text, integer, text, text, text[], text, text[], text, text[], timestamptz
) TO askrigor_research_review;
-- The shown dossiers a copy is compared with before the review shows it (Codex's third review, P1).
GRANT EXECUTE ON FUNCTION living_evidence.research_dossier_show_candidates(text, integer, text, integer, integer)
  TO askrigor_research_review;
-- The owner's own statement, for a copy whose AI did not say, of whether a claim names a living person ("didn't say"
-- is not "no"; Codex's re-review of stage 2).
GRANT EXECUTE ON FUNCTION living_evidence.state_research_dossier_living_person(text, integer, text, text, timestamptz)
  TO askrigor_research_review;
-- A privacy reading made later of a copy held waiting for it, bound to the digest of the content read, and the copies
-- waiting for one (Codex's re-review of stage 2).
GRANT EXECUTE ON FUNCTION living_evidence.list_research_dossier_privacy_pending(integer)
  TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.record_research_dossier_privacy_reading(
  text, integer, text, text, text, text, timestamptz
) TO askrigor_research_review;
-- A copy held only for the privacy reading shows by itself once a later reading passes it, if it otherwise qualifies,
-- after fresh conflict and eligibility checks; and the copies waiting for that (Codex's third review).
GRANT EXECUTE ON FUNCTION living_evidence.admit_research_dossier_after_privacy(
  text, integer, text[], text, text[], timestamptz
) TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.list_research_dossier_admission_pending(integer)
  TO askrigor_research_review;
-- A reviewed revision of an importance mark: a new version with the reviewer and reason, never an edit in place (Codex's
-- review of stage 2, finding 7).
GRANT EXECUTE ON FUNCTION living_evidence.revise_research_dossier_importance(
  text, integer, text, text, text, text, text[], text, text[], text, text[], timestamptz
) TO askrigor_research_review;
-- Atlas Release B (migration 0042): the person-claim readings, disputes, decisions and spend, through their functions.
GRANT EXECUTE ON FUNCTION living_evidence.save_atlas_person_reading(text, text, text, jsonb, text, timestamptz)
  TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.fail_atlas_person_reading(text, text, text, text, timestamptz, integer)
  TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.reserve_atlas_person_spend(date, numeric, numeric, boolean, integer)
  TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.settle_atlas_person_spend(date, numeric, numeric)
  TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.claim_atlas_person_reading(text, text, text, boolean, timestamptz, integer,
  integer) TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.submit_atlas_person_dispute(text, text, text, text, text, text, boolean, text,
  text[], text[], text, text, text, text, timestamptz, integer, integer, integer, integer, text, text)
  TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.decide_atlas_person_claim(text, text, text, text, text, text[], text[], bigint,
  text, timestamptz) TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.list_atlas_person_queue(integer) TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.take_atlas_person_hints(text, integer, timestamptz) TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.ack_atlas_person_hint(bigint, timestamptz) TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.atlas_person_removed_texts_for(bigint[]) TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.take_atlas_person_notices(integer, timestamptz) TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.record_atlas_person_notice(bigint, text, text, timestamptz)
  TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.list_atlas_person_notices(integer) TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.list_atlas_person_unchecked_removals(integer) TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.purge_atlas_person_disputes(timestamptz) TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.record_atlas_claim_source(text,text,text,text,text,text[],text,jsonb,jsonb,timestamptz) TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.remove_atlas_claim_source(text,text,timestamptz) TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.list_atlas_claim_sources() TO askrigor_research_review;
-- W114: research request functions, never direct table access.
GRANT EXECUTE ON FUNCTION living_evidence.moderate_atlas_research_request(text,text) TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.moderate_atlas_research_request_progress(text,text) TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.pending_atlas_research_requests(text,integer) TO askrigor_research_review;
GRANT EXECUTE ON FUNCTION living_evidence.approve_atlas_research_request(text,text,text) TO askrigor_research_review;
ALTER ROLE askrigor_research_review SET statement_timeout = '5s';
ALTER ROLE askrigor_research_review SET idle_in_transaction_session_timeout = '5s';
ALTER ROLE askrigor_research_review SET search_path = living_evidence, pg_catalog;
SQL

unset review_password migrator_password
