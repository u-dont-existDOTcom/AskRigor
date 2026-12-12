SET search_path TO __SCHEMA__, public;

CREATE OR REPLACE FUNCTION valid_research_sign_in_facts(facts jsonb) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path TO pg_catalog AS $body$
  SELECT coalesce(jsonb_typeof(facts) = 'object' AND
    facts - ARRAY['reason','challenge','verified'] = '{}'::jsonb AND
    (NOT facts ? 'reason' OR facts->>'reason' IN ('absent','expired','wrong_audience','wrong_issuer',
      'not_a_signed_token','bad_signature','client_not_allowed','subject_not_allowed','invalid_claims','unverifiable','scope_missing')) AND
    (NOT facts ? 'challenge' OR facts->>'challenge' IN ('invalid_token','insufficient_scope')) AND
    (NOT facts ? 'verified' OR (jsonb_typeof(facts->'verified') = 'object' AND
      (facts->'verified') - ARRAY['expired','expiredMinutes','researchUse','offlineAccess'] = '{}'::jsonb AND
      jsonb_typeof(facts #> '{verified,researchUse}') = 'boolean' AND
      jsonb_typeof(facts #> '{verified,offlineAccess}') = 'boolean' AND
      (NOT (facts->'verified') ? 'expired' OR jsonb_typeof(facts #> '{verified,expired}') = 'boolean') AND
      (NOT (facts->'verified') ? 'expiredMinutes' OR (facts #>> '{verified,expired}' = 'true' AND
        jsonb_typeof(facts #> '{verified,expiredMinutes}') = 'number' AND
        facts #>> '{verified,expiredMinutes}' ~ '^[0-9]{1,16}$')))), false);
$body$;

ALTER TABLE research_error_log
  ADD COLUMN IF NOT EXISTS route text CHECK (route IN ('/mcp', '/mcp/claude', '/mcp/gemini')),
  ADD COLUMN IF NOT EXISTS sign_in jsonb CHECK (sign_in IS NULL OR __SCHEMA__.valid_research_sign_in_facts(sign_in));

REVOKE ALL ON FUNCTION valid_research_sign_in_facts(jsonb) FROM PUBLIC;
DO $grants$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'askrigor_research_access') THEN
    GRANT EXECUTE ON FUNCTION valid_research_sign_in_facts(jsonb) TO askrigor_research_access;
  END IF;
END
$grants$;
