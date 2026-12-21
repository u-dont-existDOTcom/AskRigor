SET search_path TO __SCHEMA__, public;

-- The account keeps only the choice. Reapplying this migration must leave an opt-out in place.
ALTER TABLE research_use_accounts
  ADD COLUMN IF NOT EXISTS research_privacy text NOT NULL DEFAULT 'balanced'
    CONSTRAINT research_use_accounts_privacy_check CHECK (research_privacy IN ('minimal', 'balanced', 'personalized'));

DO $grants$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'askrigor_research_access') THEN
    GRANT SELECT (research_privacy), UPDATE (research_privacy)
      ON research_use_accounts TO askrigor_research_access;
  END IF;
END
$grants$;
