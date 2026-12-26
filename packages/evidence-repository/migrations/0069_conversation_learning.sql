SET search_path TO __SCHEMA__, public;

-- Existing accounts have no choice recorded. Neither NULL nor false permits automatic learning.
ALTER TABLE research_use_accounts ADD COLUMN IF NOT EXISTS conversation_learning boolean;
COMMENT ON COLUMN research_use_accounts.conversation_learning IS
  'Optional choice from the sign-in form or Atlas account page. Only true permits learning for active free accounts.';

-- A new notice, revoke or switch to private use must not leave an old yes waiting for a later reactivation.
-- Do this on the row, including for writes from an earlier image. No elevated privileges needed.
CREATE OR REPLACE FUNCTION clear_conversation_learning() RETURNS trigger
LANGUAGE plpgsql SET search_path TO pg_catalog, pg_temp AS $body$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF OLD.notice_version IS DISTINCT FROM NEW.notice_version AND OLD.conversation_learning IS NOT NULL THEN
      NEW.conversation_learning := false;
    END IF;
  END IF;
  IF NEW.conversation_learning IS TRUE AND
    (NEW.status IS DISTINCT FROM 'ACTIVE' OR NEW.mode IS DISTINCT FROM 'FREE_CONTRIBUTOR') THEN
    NEW.conversation_learning := false;
  END IF;
  RETURN NEW;
END
$body$;
REVOKE ALL ON FUNCTION clear_conversation_learning() FROM PUBLIC;
DROP TRIGGER IF EXISTS clear_conversation_learning ON research_use_accounts;
CREATE TRIGGER clear_conversation_learning
BEFORE INSERT OR UPDATE OF status, mode, notice_version, conversation_learning ON research_use_accounts
FOR EACH ROW EXECUTE FUNCTION clear_conversation_learning();

-- A form can outlive a round trip through the same choice. The revision is advanced even
-- by an older image changing the account's eligibility, so an old form can never undo a later choice.
ALTER TABLE research_use_accounts ADD COLUMN IF NOT EXISTS privacy_choice_revision bigint NOT NULL DEFAULT 0;
CREATE OR REPLACE FUNCTION advance_privacy_choice_revision() RETURNS trigger
LANGUAGE plpgsql SET search_path TO pg_catalog, pg_temp AS $body$
BEGIN
  IF ROW(OLD.research_privacy, OLD.conversation_learning, OLD.status, OLD.mode, OLD.notice_version)
    IS DISTINCT FROM ROW(NEW.research_privacy, NEW.conversation_learning, NEW.status, NEW.mode, NEW.notice_version) THEN
    NEW.privacy_choice_revision := OLD.privacy_choice_revision + 1;
  END IF;
  RETURN NEW;
END
$body$;
REVOKE ALL ON FUNCTION advance_privacy_choice_revision() FROM PUBLIC;
DROP TRIGGER IF EXISTS privacy_choice_revision ON research_use_accounts;
-- Runs after clear_conversation_learning (alphabetical trigger order).
CREATE TRIGGER privacy_choice_revision BEFORE UPDATE ON research_use_accounts
FOR EACH ROW EXECUTE FUNCTION advance_privacy_choice_revision();

-- At most 60 counters. There is no free text, timestamp, account key or link to a conversation.
CREATE TABLE IF NOT EXISTS follow_up_signals (
  gap smallint NOT NULL CHECK (gap BETWEEN 1 AND 12),
  effect smallint NOT NULL CHECK (effect BETWEEN 1 AND 5),
  observations bigint NOT NULL DEFAULT 1 CHECK (observations > 0),
  PRIMARY KEY (gap, effect)
);
REVOKE ALL ON TABLE follow_up_signals FROM PUBLIC;

-- Names come only from the current canonical protocol menu, checked in the writer.
-- The reason is a closed code; no lesson text, example, skip case, identity or time.
CREATE TABLE IF NOT EXISTS follow_up_rule_details (
  gap smallint NOT NULL CHECK (gap BETWEEN 1 AND 12),
  effect smallint NOT NULL CHECK (effect BETWEEN 1 AND 5),
  rule_name text NOT NULL,
  reason smallint NOT NULL CHECK (reason BETWEEN 1 AND 5),
  CHECK ((rule_name = 'no_rule' AND reason IN (1,5)) OR (rule_name <> 'no_rule' AND reason <> 1)),
  observations bigint NOT NULL DEFAULT 1 CHECK (observations > 0),
  PRIMARY KEY (gap, effect, rule_name, reason)
);
REVOKE ALL ON TABLE follow_up_rule_details FROM PUBLIC;

DO $grants$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'askrigor_research_access') THEN
    GRANT UPDATE (conversation_learning) ON TABLE research_use_accounts TO askrigor_research_access;
    GRANT SELECT, INSERT, UPDATE (observations) ON TABLE follow_up_signals TO askrigor_research_access;
    GRANT SELECT, INSERT, UPDATE (observations) ON TABLE follow_up_rule_details TO askrigor_research_access;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'askrigor_reader') THEN
    REVOKE ALL ON TABLE follow_up_signals FROM askrigor_reader;
    REVOKE ALL ON TABLE follow_up_rule_details FROM askrigor_reader;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'askrigor_error_log_reader') THEN
    GRANT USAGE ON SCHEMA __SCHEMA__ TO askrigor_error_log_reader;
    GRANT SELECT ON TABLE follow_up_signals TO askrigor_error_log_reader;
    GRANT SELECT ON TABLE follow_up_rule_details TO askrigor_error_log_reader;
  END IF;
END
$grants$;
