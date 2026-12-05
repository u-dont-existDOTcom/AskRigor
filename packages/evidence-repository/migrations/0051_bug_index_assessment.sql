SET search_path TO __SCHEMA__, pg_catalog;

-- A single approved explanation for the comparison of reviewed public reports.
ALTER TABLE bug_index_source
  ADD COLUMN IF NOT EXISTS assessment_comparison text CHECK (assessment_comparison ~ '^[a-f0-9]{64}$'),
  ADD COLUMN IF NOT EXISTS assessment_wording text CHECK (length(assessment_wording) BETWEEN 1 AND 2000);
