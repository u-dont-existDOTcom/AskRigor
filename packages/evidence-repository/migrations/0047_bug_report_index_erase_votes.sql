SET search_path TO __SCHEMA__, pg_catalog;

CREATE INDEX IF NOT EXISTS bug_index_voter_idx ON bug_index_votes (voter_key);

CREATE OR REPLACE FUNCTION forget_atlas_participant_with_bug_votes(
  target_participant_key text, forget_time timestamptz, target_voter_key text
)
RETURNS TABLE (votes_deleted bigint, comments_deleted bigint, reports_deleted bigint)
LANGUAGE plpgsql
SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
DECLARE
  bug_votes bigint;
BEGIN
  IF target_voter_key IS NULL OR target_voter_key !~ '^[a-f0-9]{64}$' THEN
    RAISE EXCEPTION 'ATLAS_PARTICIPATION_INPUT_INVALID';
  END IF;
  -- Use the same lock as vote writes so the erase ends the session before an in-flight vote can be saved.
  PERFORM 1 FROM bug_index_snapshot WHERE singleton FOR UPDATE;
  DELETE FROM bug_index_votes WHERE voter_key = target_voter_key;
  GET DIAGNOSTICS bug_votes = ROW_COUNT;
  RETURN QUERY SELECT original.votes_deleted + bug_votes, original.comments_deleted, original.reports_deleted
    FROM forget_atlas_participant(target_participant_key, forget_time) AS original;
END
$function$;

REVOKE ALL ON FUNCTION forget_atlas_participant_with_bug_votes(text, timestamptz, text) FROM PUBLIC;
DO $grants$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'askrigor_research_access') THEN
    GRANT EXECUTE ON FUNCTION forget_atlas_participant_with_bug_votes(text, timestamptz, text) TO askrigor_research_access;
  END IF;
END
$grants$;
