SET search_path TO __SCHEMA__, public;

-- Calls share timestamps. Existing rows acquire a stable tie-break here; for future rows the database
-- assigns it during insertion. It stays internal to the store and is never returned in list_calls.
ALTER TABLE research_call_record
  ADD COLUMN IF NOT EXISTS insertion_id bigint GENERATED ALWAYS AS IDENTITY;
