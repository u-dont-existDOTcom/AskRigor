-- Restore the exact v7 yes after an image that reads v7 is ready, before it
-- serves. Stop the app; run as the migrator. Accounts changed meanwhile keep
-- the newer choice. Repeat safely. The hold table is private and emptied.
-- Like hold, this is not a real revocation or preference change.
\set ON_ERROR_STOP on
SET search_path TO :"schema", public;

SELECT to_regclass('research_use_notice_v7_hold') IS NOT NULL AS hold_exists \gset
\if :hold_exists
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


UPDATE research_use_accounts AS account
SET status = hold.status,
    mode = hold.mode,
    notice_version = hold.notice_version,
    agreement_json = hold.agreement_json,
    activated_at = hold.activated_at,
    revoked_at = hold.revoked_at,
    updated_at = hold.updated_at,
    notice_accepted_by = hold.notice_accepted_by,
    notice_accepted_at = hold.notice_accepted_at
FROM research_use_notice_v7_hold AS hold
WHERE account.account_key = hold.account_key
  AND account.status = 'REVOKED'
  AND account.mode IS NULL
  AND account.notice_version IS NULL
  AND account.revoked_at = hold.held_at
  AND account.updated_at = hold.held_at;

DELETE FROM research_use_notice_v7_hold;

ALTER TABLE research_use_accounts ENABLE TRIGGER research_dossiers_withdraw_on_revocation;
ALTER TABLE research_use_accounts ENABLE TRIGGER research_dossier_public_on_revocation;
ALTER TABLE research_use_accounts ENABLE TRIGGER research_full_call_log_preference_changed;
ALTER TABLE research_use_accounts ENABLE TRIGGER research_record_changed;
ALTER TABLE research_use_accounts ENABLE TRIGGER clear_conversation_learning;
ALTER TABLE research_use_accounts ENABLE TRIGGER stop_dossier_reader;

COMMIT;

SELECT count(*) AS still_held FROM research_use_notice_v7_hold;
\else
\echo 'No research_use_notice_v7_hold table: nothing to restore.'
\endif
