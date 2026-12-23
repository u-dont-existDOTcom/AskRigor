SET search_path TO __SCHEMA__, public;

-- The receipt now distinguishes the declared searches returning zero records from a bounded
-- claim of absence. Older rows retain exactly their original evidence.
ALTER TABLE atlas_finding_versions
  DROP CONSTRAINT atlas_finding_versions_verified_bases_check,
  ADD CONSTRAINT atlas_finding_versions_verified_bases_check CHECK (
    jsonb_typeof(verified_bases) = 'array'
    AND verified_bases <@ '["full_text_audit", "bounded_absence", "research_correction", "forum_read", "zero_record_search"]'::jsonb
  );
ALTER TABLE held_youtube_findings
  DROP CONSTRAINT held_youtube_findings_verified_bases_check,
  ADD CONSTRAINT held_youtube_findings_verified_bases_check CHECK (
    jsonb_typeof(verified_bases) = 'array'
    AND verified_bases <@ '["full_text_audit", "comment_audit", "bounded_absence", "research_correction", "forum_read", "zero_record_search"]'::jsonb
  );
