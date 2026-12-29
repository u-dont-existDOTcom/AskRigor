-- Run only in the isolated restored database, with psql ON_ERROR_STOP=1.
BEGIN;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM living_evidence.offsite_recovery_marker WHERE singleton AND NOT reset_done FOR UPDATE) THEN
    RAISE EXCEPTION 'No pending verified restore; stop';
  END IF;
END $$;
UPDATE living_evidence.research_use_accounts SET
  keep_research_record=false, keep_full_call_log=false, keep_failed_searches=false,
  learn_menu_choices=false, conversation_learning=false, research_privacy='minimal',
  findings_save=false, detailed_lesson_reports=false, plain_answer_note=true,
  research_style='balanced', check_back_minutes=10, adjustment_detail='flagged';
DELETE FROM living_evidence.research_menu_choices;
DELETE FROM living_evidence.account_preferences;
DELETE FROM living_evidence.research_terms_page_answers;
UPDATE living_evidence.offsite_recovery_marker SET reset_done=true WHERE singleton;
COMMIT;
