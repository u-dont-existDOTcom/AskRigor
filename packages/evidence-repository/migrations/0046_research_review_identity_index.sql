SET search_path TO __SCHEMA__, public;

-- Review previously extracted keys from every pending payload twice. Index those same identities so a review
-- can first select matching proposals, and compute the preview and total from the same set of matches.
CREATE OR REPLACE FUNCTION research_contribution_identity_keys(payload jsonb)
RETURNS jsonb
LANGUAGE sql
IMMUTABLE
SECURITY DEFINER
SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
  WITH identities AS (
    SELECT DISTINCT key_kind || ':' || key_value AS identity
      FROM research_contribution_proposal_keys(payload)
  )
  SELECT jsonb_build_object(
    'keys', COALESCE(jsonb_agg(identity ORDER BY identity), '[]'::jsonb),
    'hashes', COALESCE(jsonb_agg(encode(sha256(convert_to(identity, 'UTF8')), 'hex') ORDER BY identity), '[]'::jsonb)
  )
    FROM identities
$function$;

REVOKE ALL ON FUNCTION research_contribution_identity_keys(jsonb) FROM PUBLIC;
-- The access role invokes the pure key projection when PostgreSQL generates the value on insert.
DO $grant$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'askrigor_research_access') THEN
    GRANT EXECUTE ON FUNCTION research_contribution_identity_keys(jsonb) TO askrigor_research_access;
  END IF;
END;
$grant$;

ALTER TABLE research_contribution_proposals
  ADD COLUMN IF NOT EXISTS review_identity_keys jsonb
    GENERATED ALWAYS AS (research_contribution_identity_keys(payload_json)) STORED;

CREATE INDEX IF NOT EXISTS research_contribution_proposals_review_identity_idx
  -- A valid identifier can exceed a GIN entry in bytes. Index only bounded digests, then recheck the raw keys.
  ON research_contribution_proposals USING gin ((review_identity_keys -> 'hashes'))
  WHERE status IN ('PENDING_REVIEW', 'ACCEPTED');

CREATE OR REPLACE FUNCTION inspect_research_contribution_context(target_proposal_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
  WITH own AS MATERIALIZED (
    SELECT proposal.proposal_id, proposal.supersedes_proposal_id,
           ARRAY(SELECT jsonb_array_elements_text(proposal.review_identity_keys -> 'keys')) AS keys,
           ARRAY(SELECT jsonb_array_elements_text(proposal.review_identity_keys -> 'hashes')) AS hashes
      FROM research_contribution_proposals proposal
     WHERE proposal.proposal_id = target_proposal_id
  ), matches AS MATERIALIZED (
    SELECT other.proposal_id, other.proposal_kind, other.status, other.created_at,
           promotion.status AS promotion_status
      FROM research_contribution_proposals other
      LEFT JOIN research_contribution_promotions promotion ON promotion.proposal_id = other.proposal_id
     WHERE other.status IN ('PENDING_REVIEW', 'ACCEPTED')
       AND (other.status = 'PENDING_REVIEW' OR promotion.status = 'PENDING')
       AND other.proposal_id <> target_proposal_id
       AND (other.review_identity_keys -> 'hashes') ?| (SELECT hashes FROM own)
       AND (other.review_identity_keys -> 'keys') ?| (SELECT keys FROM own)
  )
  SELECT jsonb_build_object(
    'promotion_failure', (
      SELECT jsonb_build_object(
        'failure_code', promotion.failure_code,
        'failed_at', to_char(promotion.failed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
      )
        FROM research_contribution_promotions promotion
       WHERE promotion.proposal_id = proposal.proposal_id
         AND promotion.status = 'FAILED'
    ),
    'supersedes_proposal_id', proposal.supersedes_proposal_id,
    'superseded_by_proposal_ids', COALESCE((
      SELECT jsonb_agg(replacement.proposal_id ORDER BY replacement.created_at, replacement.proposal_id)
        FROM research_contribution_proposals replacement
       WHERE replacement.supersedes_proposal_id = proposal.proposal_id
         AND replacement.status IN ('PENDING_REVIEW', 'ACCEPTED')
    ), '[]'::jsonb),
    'related_proposals', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
               'proposal_id', preview.proposal_id,
               'proposal_kind', preview.proposal_kind,
               'status', preview.status,
               'promotion_status', preview.promotion_status,
               'shared', ARRAY(
                 SELECT DISTINCT split_part(own_key, ':', 1)
                   FROM unnest(proposal.keys) AS own_key
                   JOIN jsonb_array_elements_text(other.review_identity_keys -> 'keys') AS other_key ON other_key = own_key
                  ORDER BY 1
               )
             ) ORDER BY preview.created_at, preview.proposal_id)
        FROM (SELECT * FROM matches ORDER BY created_at, proposal_id LIMIT 25) preview
        JOIN research_contribution_proposals other ON other.proposal_id = preview.proposal_id
    ), '[]'::jsonb),
    'related_proposal_count', (SELECT count(*) FROM matches)
  )
    FROM own proposal
$function$;
