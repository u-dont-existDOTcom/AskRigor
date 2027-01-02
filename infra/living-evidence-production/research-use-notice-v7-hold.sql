-- Image rollback from notice v7 to an image that reads through v6.
-- Stop the app before running as the migrator. Do not run on live traffic.
-- This is a reversible hold, not a person's revocation. Preserve the exact
-- acceptance and settings; suppress just the destructive account triggers,
-- inside the transaction. Acceptance validation and privacy revision stay on.
-- The older image cannot serve free research for held rows until reaccepted.
-- See README for the order; never restore while the old image serves.
\set ON_ERROR_STOP on
SET search_path TO :"schema", public;

BEGIN;

-- A hold is not a revoke. With the app stopped, lock this table for the whole
-- transaction, and refuse to proceed if any expected trigger is not enabled.
LOCK TABLE research_use_accounts IN ACCESS EXCLUSIVE MODE;
DO $$
DECLARE
  trigger_name text;
BEGIN
  FOREACH trigger_name IN ARRAY ARRAY['research_dossiers_withdraw_on_revocation', 'research_dossier_public_on_revocation', 'research_full_call_log_preference_changed', 'research_record_changed', 'clear_conversation_learning', 'stop_dossier_reader'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'research_use_accounts'::regclass
                   AND tgname = trigger_name AND tgenabled = 'O') THEN
      RAISE EXCEPTION 'Unexpected trigger state: %', trigger_name;
    END IF;
  END LOOP;
END
$$;
ALTER TABLE research_use_accounts DISABLE TRIGGER research_dossiers_withdraw_on_revocation;
ALTER TABLE research_use_accounts DISABLE TRIGGER research_dossier_public_on_revocation;
ALTER TABLE research_use_accounts DISABLE TRIGGER research_full_call_log_preference_changed;
ALTER TABLE research_use_accounts DISABLE TRIGGER research_record_changed;
ALTER TABLE research_use_accounts DISABLE TRIGGER clear_conversation_learning;
ALTER TABLE research_use_accounts DISABLE TRIGGER stop_dossier_reader;


CREATE TABLE IF NOT EXISTS research_use_notice_v7_hold (
  account_key char(64) PRIMARY KEY
    REFERENCES research_use_accounts(account_key),
  status text NOT NULL,
  mode text,
  notice_version text NOT NULL,
  agreement_json jsonb NOT NULL,
  activated_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  notice_accepted_by text,
  notice_accepted_at timestamptz,
  held_at timestamptz NOT NULL
);

COMMENT ON TABLE research_use_notice_v7_hold IS
  'Free contributor notice v7 rows held during an image rollback to an image that reads only v1 to v6; restored by research-use-notice-v7-restore.sql.';

REVOKE ALL ON TABLE research_use_notice_v7_hold FROM PUBLIC;

-- Default privileges can grant other roles access to every table the migrator
-- creates (the read-only reader role gets SELECT that way). Remove every grant
-- on the hold table except the owner's own.
DO $$
DECLARE
  grantee_role text;
BEGIN
  FOR grantee_role IN
    SELECT DISTINCT acl.grantee::regrole::text
    FROM pg_class AS class, aclexplode(class.relacl) AS acl
    WHERE class.oid = 'research_use_notice_v7_hold'::regclass
      AND acl.grantee <> 0
      AND acl.grantee <> class.relowner
  LOOP
    EXECUTE format('REVOKE ALL ON TABLE research_use_notice_v7_hold FROM %s', grantee_role);
  END LOOP;
END
$$;

-- held_at is the marker the restore matches: the account's revoked_at and
-- updated_at both equal it until the person changes the account.
INSERT INTO research_use_notice_v7_hold (
  account_key, status, mode, notice_version, agreement_json,
  activated_at, revoked_at, created_at, updated_at, notice_accepted_by, notice_accepted_at, held_at
)
SELECT
  account_key, status, mode, notice_version, agreement_json,
  activated_at, revoked_at, created_at, updated_at, notice_accepted_by, notice_accepted_at,
  GREATEST(now(), created_at, updated_at)
FROM research_use_accounts
WHERE notice_version = 'free-contributor-v7-2026-12-27'
ON CONFLICT (account_key) DO NOTHING;

UPDATE research_use_accounts AS account
SET status = 'REVOKED',
    mode = NULL,
    notice_version = NULL,
    agreement_json = '{}'::jsonb,
    activated_at = NULL,
    revoked_at = hold.held_at,
    updated_at = hold.held_at
FROM research_use_notice_v7_hold AS hold
WHERE account.account_key = hold.account_key
  AND account.notice_version = 'free-contributor-v7-2026-12-27';

ALTER TABLE research_use_accounts ENABLE TRIGGER research_dossiers_withdraw_on_revocation;
ALTER TABLE research_use_accounts ENABLE TRIGGER research_dossier_public_on_revocation;
ALTER TABLE research_use_accounts ENABLE TRIGGER research_full_call_log_preference_changed;
ALTER TABLE research_use_accounts ENABLE TRIGGER research_record_changed;
ALTER TABLE research_use_accounts ENABLE TRIGGER clear_conversation_learning;
ALTER TABLE research_use_accounts ENABLE TRIGGER stop_dossier_reader;

COMMIT;

SELECT count(*) AS held_accounts FROM research_use_notice_v7_hold;
