SET search_path TO __SCHEMA__, public;

-- The receipt now distinguishes the declared searches returning zero records from a bounded
-- claim of absence. Older rows retain exactly their original evidence.
-- Every start replays every migration. Keep both constraint OIDs on subsequent starts.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'atlas_finding_versions'::regclass
       AND conname = 'atlas_finding_versions_verified_bases_check'
       AND position('zero_record_search' in pg_get_constraintdef(oid)) = 0
  ) THEN
    ALTER TABLE atlas_finding_versions DROP CONSTRAINT atlas_finding_versions_verified_bases_check;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'atlas_finding_versions'::regclass
       AND conname = 'atlas_finding_versions_verified_bases_check'
  ) THEN
    ALTER TABLE atlas_finding_versions ADD CONSTRAINT atlas_finding_versions_verified_bases_check CHECK (
      jsonb_typeof(verified_bases) = 'array'
      AND verified_bases <@ '["full_text_audit", "bounded_absence", "research_correction", "forum_read", "zero_record_search"]'::jsonb
    );
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'held_youtube_findings'::regclass
       AND conname = 'held_youtube_findings_verified_bases_check'
       AND position('zero_record_search' in pg_get_constraintdef(oid)) = 0
  ) THEN
    ALTER TABLE held_youtube_findings DROP CONSTRAINT held_youtube_findings_verified_bases_check;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'held_youtube_findings'::regclass
       AND conname = 'held_youtube_findings_verified_bases_check'
  ) THEN
    ALTER TABLE held_youtube_findings ADD CONSTRAINT held_youtube_findings_verified_bases_check CHECK (
      jsonb_typeof(verified_bases) = 'array'
      AND verified_bases <@ '["full_text_audit", "comment_audit", "bounded_absence", "research_correction", "forum_read", "zero_record_search"]'::jsonb
    );
  END IF;
END
$$;
