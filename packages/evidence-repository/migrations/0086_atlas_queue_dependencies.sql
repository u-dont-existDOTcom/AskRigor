SET search_path TO __SCHEMA__, public;

-- A writer failure invalidates decisions already waiting on its finding, not future decisions.
-- Mark those pending rows in the same serializable transaction as the failure; the next writer
-- pass records each failure/receipt in FIFO order. No decision time or machine clock comparison.
ALTER TABLE atlas_finding_intents ADD COLUMN IF NOT EXISTS dependency_failed boolean NOT NULL DEFAULT false;
