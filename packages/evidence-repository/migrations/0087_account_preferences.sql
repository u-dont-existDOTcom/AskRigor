SET search_path TO __SCHEMA__, public;

-- Preferences may be set before enrollment; no FK to research_use_accounts.
-- Stable subject/term IDs only. No free text, profile description, question, or answer.
CREATE TABLE IF NOT EXISTS account_preferences (
  account_key text PRIMARY KEY CHECK(account_key ~ '^[a-f0-9]{64}$'),
  revision uuid NOT NULL,
  choices jsonb NOT NULL CHECK (
    jsonb_typeof(choices)='object' AND choices ?& ARRAY['terms','length','layout','subjects']
    AND choices - ARRAY['terms','length','layout','subjects'] = '{}'::jsonb
    AND jsonb_typeof(choices->'terms')='string' AND jsonb_typeof(choices->'length')='string' AND jsonb_typeof(choices->'layout')='string'
    AND choices->>'terms' IN ('plain','more')
    AND choices->>'length' IN ('concise','standard','detailed')
    AND choices->>'layout' IN ('automatic','paragraphs','bullets')
    AND jsonb_typeof(choices->'subjects')='object'
    AND (NOT (choices->'subjects' ? 'health') OR jsonb_typeof(choices->'subjects'->'health')='array')
    AND (NOT (choices->'subjects' ? 'statistics') OR jsonb_typeof(choices->'subjects'->'statistics')='array')
    AND (NOT (choices->'subjects' ? 'methods') OR jsonb_typeof(choices->'subjects'->'methods')='array')
    AND (NOT (choices->'subjects' ? 'computing') OR jsonb_typeof(choices->'subjects'->'computing')='array')
    AND (NOT (choices->'subjects' ? 'economics') OR jsonb_typeof(choices->'subjects'->'economics')='array')
    AND (NOT (choices->'subjects' ? 'law') OR jsonb_typeof(choices->'subjects'->'law')='array')
    AND (NOT (choices->'subjects' ? 'engineering') OR jsonb_typeof(choices->'subjects'->'engineering')='array')
    AND (NOT (choices->'subjects' ? 'society') OR jsonb_typeof(choices->'subjects'->'society')='array')
    AND choices->'subjects' <@ '{
      "health":["placebo","contraindication","half-life","bioavailability","therapeutic-index"],
      "statistics":["median","confidence-interval","odds-ratio","hazard-ratio","i-squared"],
      "methods":["control-group","randomized-trial","blinding","confounding","allocation-concealment"],
      "computing":["encryption","api","latency","dependency-injection","race-condition"],
      "economics":["inflation","real-interest-rate","price-elasticity","discounted-cash-flow","marginal-propensity"],
      "law":["jurisdiction","precedent","burden-of-proof","statutory-interpretation","proportionality-review"],
      "engineering":["force","efficiency","thermal-conductivity","fatigue-limit","fourier-transform"],
      "society":["survey","sampling-bias","socioeconomic-status","construct-validity","measurement-invariance"]
    }'::jsonb AND octet_length(choices::text)<=4096
  )
);
REVOKE ALL ON TABLE account_preferences FROM PUBLIC;
DO $$
BEGIN
  -- The migrator's default privileges grant the canonical reader new tables.
  IF EXISTS(SELECT FROM pg_roles WHERE rolname='askrigor_reader') THEN
    REVOKE ALL ON TABLE account_preferences FROM askrigor_reader;
  END IF;
  IF EXISTS(SELECT FROM pg_roles WHERE rolname='askrigor_research_review') THEN
    REVOKE ALL ON TABLE account_preferences FROM askrigor_research_review;
  END IF;
  IF EXISTS(SELECT FROM pg_roles WHERE rolname='askrigor_research_access') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE account_preferences TO askrigor_research_access;
  END IF;
END $$;
