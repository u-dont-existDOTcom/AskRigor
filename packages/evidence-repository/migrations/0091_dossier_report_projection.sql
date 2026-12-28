-- Project the new typed report fields from the private dossier without changing
-- the public copy of an older dossier. Scalars and string arrays are projected
-- by both field name and JSON type; nested objects/arrays have their own
-- allowlist. No raw source object is copied as a public report.

CREATE OR REPLACE FUNCTION research_dossier_report_scalars(source jsonb, wanted text[], scalar_type text)
RETURNS jsonb
LANGUAGE sql
IMMUTABLE
SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
  SELECT coalesce(jsonb_object_agg(field.key, field.value), '{}'::jsonb)
    FROM jsonb_each(CASE WHEN jsonb_typeof(source) = 'object' THEN source ELSE '{}'::jsonb END) AS field
   WHERE field.key = ANY(wanted) AND scalar_type IN ('string', 'number')
     AND jsonb_typeof(field.value) = scalar_type;
$function$;
REVOKE ALL ON FUNCTION research_dossier_report_scalars(jsonb,text[],text) FROM PUBLIC;

CREATE OR REPLACE FUNCTION research_dossier_report_strings(source jsonb, wanted text[])
RETURNS jsonb
LANGUAGE sql
IMMUTABLE
SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
  SELECT coalesce(jsonb_object_agg(field.key,
      (SELECT coalesce(jsonb_agg(item.value ORDER BY item.place), '[]'::jsonb)
         FROM jsonb_array_elements(CASE WHEN jsonb_typeof(field.value) = 'array'
           THEN field.value ELSE '[]'::jsonb END) WITH ORDINALITY AS item(value, place)
        WHERE jsonb_typeof(item.value) = 'string')), '{}'::jsonb)
    FROM jsonb_each(CASE WHEN jsonb_typeof(source) = 'object' THEN source ELSE '{}'::jsonb END) AS field
   WHERE field.key = ANY(wanted) AND jsonb_typeof(field.value) = 'array';
$function$;
REVOKE ALL ON FUNCTION research_dossier_report_strings(jsonb,text[]) FROM PUBLIC;

CREATE OR REPLACE FUNCTION research_dossier_research_report_projection(report jsonb)
RETURNS jsonb
LANGUAGE sql
IMMUTABLE
SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
  SELECT research_dossier_report_scalars(report, ARRAY['executive_summary', 'interpretation'], 'string')
    || research_dossier_report_strings(report, ARRAY['methods', 'checks', 'limitations', 'next_steps'])
    || CASE WHEN jsonb_typeof(report -> 'source_refs') = 'array' THEN jsonb_build_object('source_refs',
      (SELECT coalesce(jsonb_agg(research_dossier_report_scalars(item.value,
          ARRAY['kind', 'value', 'label', 'locator'], 'string') ORDER BY item.place), '[]'::jsonb)
         FROM jsonb_array_elements(CASE WHEN jsonb_typeof(report -> 'source_refs') = 'array'
           THEN report -> 'source_refs' ELSE '[]'::jsonb END) WITH ORDINALITY AS item(value, place)))
      ELSE '{}'::jsonb END;
$function$;
REVOKE ALL ON FUNCTION research_dossier_research_report_projection(jsonb) FROM PUBLIC;

CREATE OR REPLACE FUNCTION research_dossier_dataset_evidence_projection(evidence jsonb)
RETURNS jsonb
LANGUAGE sql
IMMUTABLE
SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
  SELECT research_dossier_report_scalars(evidence,
      ARRAY['family', 'revision_date', 'archive_sha256', 'analysis_script_sha256', 'analysis'], 'string')
    || research_dossier_report_scalars(evidence, ARRAY['year'], 'number')
    || CASE WHEN jsonb_typeof(evidence -> 'metrics') = 'array' THEN jsonb_build_object('metrics',
      (SELECT coalesce(jsonb_agg(
          research_dossier_report_scalars(metric.value, ARRAY['residency'], 'string')
          || research_dossier_report_scalars(metric.value, ARRAY['records_in_scope', 'matching_records'], 'number')
          || CASE WHEN metric.value -> 'age_years' = 'null'::jsonb
             THEN '{"age_years":null}'::jsonb
             WHEN jsonb_typeof(metric.value -> 'age_years') = 'object' THEN jsonb_build_object('age_years',
               research_dossier_report_scalars(metric.value -> 'age_years', ARRAY['minimum', 'maximum'], 'number'))
             ELSE '{}'::jsonb END
          || CASE WHEN jsonb_typeof(metric.value -> 'all_of') = 'array' THEN jsonb_build_object('all_of',
            (SELECT coalesce(jsonb_agg(
                research_dossier_report_scalars(criterion.value, ARRAY['cause_field'], 'string')
                || CASE WHEN jsonb_typeof(criterion.value -> 'any_of') = 'array' THEN jsonb_build_object('any_of',
                  (SELECT coalesce(jsonb_agg(research_dossier_report_scalars(matcher.value,
                      ARRAY['mode', 'code'], 'string') ORDER BY matcher.place), '[]'::jsonb)
                     FROM jsonb_array_elements(CASE WHEN jsonb_typeof(criterion.value -> 'any_of') = 'array'
                       THEN criterion.value -> 'any_of' ELSE '[]'::jsonb END) WITH ORDINALITY AS matcher(value, place)))
                  ELSE '{}'::jsonb END
                ORDER BY criterion.place), '[]'::jsonb)
               FROM jsonb_array_elements(CASE WHEN jsonb_typeof(metric.value -> 'all_of') = 'array'
                 THEN metric.value -> 'all_of' ELSE '[]'::jsonb END) WITH ORDINALITY AS criterion(value, place)))
            ELSE '{}'::jsonb END
          ORDER BY metric.place), '[]'::jsonb)
         FROM jsonb_array_elements(CASE WHEN jsonb_typeof(evidence -> 'metrics') = 'array'
           THEN evidence -> 'metrics' ELSE '[]'::jsonb END) WITH ORDINALITY AS metric(value, place)))
      ELSE '{}'::jsonb END;
$function$;
REVOKE ALL ON FUNCTION research_dossier_dataset_evidence_projection(jsonb) FROM PUBLIC;

CREATE OR REPLACE FUNCTION research_dossier_dataset_report_projection(report jsonb)
RETURNS jsonb
LANGUAGE sql
IMMUTABLE
SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
  SELECT research_dossier_report_scalars(report, ARRAY['id'], 'string')
    || research_dossier_report_strings(report, ARRAY['reproduction_steps'])
    || CASE WHEN jsonb_typeof(report -> 'evidence') = 'object' THEN jsonb_build_object('evidence',
      research_dossier_dataset_evidence_projection(report -> 'evidence')) ELSE '{}'::jsonb END
    || CASE WHEN jsonb_typeof(report -> 'original_script') = 'object' THEN jsonb_build_object('original_script',
      research_dossier_report_scalars(report -> 'original_script', ARRAY['language', 'filename', 'source'], 'string'))
      ELSE '{}'::jsonb END;
$function$;
REVOKE ALL ON FUNCTION research_dossier_dataset_report_projection(jsonb) FROM PUBLIC;

-- Keep the 0078 projection (including own-reader attribution) and extend it
-- only when the corresponding report field is present in the stored version.
CREATE OR REPLACE FUNCTION research_dossier_public_projection(stored jsonb)
RETURNS jsonb
LANGUAGE sql
IMMUTABLE
SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
  WITH parts AS (
    SELECT stored -> 'topic' ->> 'key' AS topic_key,
           coalesce(stored -> 'stamp', '{}'::jsonb) AS stamp,
           CASE WHEN jsonb_typeof(stored -> 'value' -> 'adds') = 'array' THEN stored -> 'value' -> 'adds'
             ELSE '[]'::jsonb END AS adds
  )
  SELECT jsonb_build_object(
    'schema', 'askrigor.public-dossier.v1',
    'question', stored -> 'question',
    'topic', jsonb_build_object(
      'key', stored -> 'topic' -> 'key',
      'name', stored -> 'topic' -> 'name',
      'other_names', coalesce(stored -> 'topic' -> 'other_names', '[]'::jsonb),
      'related', (SELECT coalesce(jsonb_agg(to_jsonb(related.key) ORDER BY related.first), '[]'::jsonb)
        FROM (SELECT element.key, min(element.place) AS first
                FROM jsonb_array_elements_text(coalesce(stored -> 'topic' -> 'related', '[]'::jsonb))
                     WITH ORDINALITY AS element(key, place)
               WHERE element.key IS DISTINCT FROM parts.topic_key AND element.key ~ '^[a-z0-9][a-z0-9._-]{0,199}$'
               GROUP BY element.key
               ORDER BY min(element.place)
               LIMIT 10) AS related)),
    'forms', coalesce(stored -> 'forms', '[]'::jsonb),
    'searches', (SELECT coalesce(jsonb_agg(research_dossier_pick(item.value, ARRAY['id', 'database', 'query',
        'date_range', 'records_found']) ORDER BY item.place), '[]'::jsonb)
      FROM jsonb_array_elements(coalesce(stored -> 'searches', '[]'::jsonb)) WITH ORDINALITY AS item(value, place)),
    'studies', (SELECT coalesce(jsonb_agg(research_dossier_pick(item.value, ARRAY['id', 'identifiers', 'kind', 'form',
        'dose', 'route', 'population', 'comparator', 'design', 'participants', 'read', 'decision', 'decision_reason'])
        ORDER BY item.place), '[]'::jsonb)
      FROM jsonb_array_elements(coalesce(stored -> 'studies', '[]'::jsonb)) WITH ORDINALITY AS item(value, place)),
    'results', (SELECT coalesce(jsonb_agg(research_dossier_pick(item.value, ARRAY['id', 'study', 'outcome', 'comparator',
        'follow_up', 'direction', 'certainty', 'figure', 'provenance', 'calculation', 'group_sizes'])
        ORDER BY item.place), '[]'::jsonb)
      FROM jsonb_array_elements(coalesce(stored -> 'results', '[]'::jsonb)) WITH ORDINALITY AS item(value, place)),
    'findings', (SELECT coalesce(jsonb_agg(research_dossier_pick(item.value, ARRAY['id', 'claim', 'certainty', 'kind',
        'applies_to', 'form', 'population_key', 'rests_on', 'what_would_change_it', 'importance'])
        || jsonb_build_object('hard_to_find', coalesce(parts.adds ? (item.value ->> 'id'), false))
        ORDER BY item.place), '[]'::jsonb)
      FROM jsonb_array_elements(coalesce(stored -> 'findings', '[]'::jsonb)) WITH ORDINALITY AS item(value, place)),
    'coverage', (SELECT coalesce(jsonb_object_agg(area.key, research_dossier_pick(area.value,
        ARRAY['status', 'search', 'reason'])), '{}'::jsonb)
      FROM jsonb_each(coalesce(stored -> 'coverage', '{}'::jsonb)) AS area),
    'open_trails', coalesce(stored -> 'open_trails', '[]'::jsonb),
    'value', research_dossier_pick(stored -> 'value', ARRAY['quick_answer', 'reason', 'confidence'])
      || '{"judged_by": "researching_ai"}'::jsonb,
    'checked', jsonb_build_object(
      'on', left(coalesce(parts.stamp ->> 'saved_at', ''), 10),
      'askrigor_version', coalesce(parts.stamp ->> 'askrigor_version', ''),
      'receipts_checked', coalesce((parts.stamp ->> 'receipts_checked')::numeric, 0),
      'checks', coalesce(parts.stamp -> 'checks', '[]'::jsonb),
      'not_checked', coalesce(parts.stamp -> 'not_checked', '[]'::jsonb),
      'privacy_reading', coalesce(parts.stamp ->> 'privacy_reading' = 'pass', false))
      || CASE WHEN parts.stamp ->> 'privacy_reading' = 'pass' AND parts.stamp ->> 'privacy_reader' = 'own_reader'
           THEN '{"privacy_reader":"own_reader"}'::jsonb ELSE '{}'::jsonb END
      || CASE WHEN jsonb_typeof(parts.stamp -> 'hrp') = 'string' THEN jsonb_build_object('hrp', parts.stamp -> 'hrp')
           ELSE '{}'::jsonb END
  ) || CASE WHEN stored ? 'community' THEN jsonb_build_object('community', research_dossier_pick(stored -> 'community',
         ARRAY['communities', 'threads_read', 'people', 'report_quality'])) ELSE '{}'::jsonb END
  || CASE WHEN jsonb_typeof(stored -> 'research_report') = 'object' THEN jsonb_build_object('research_report',
      research_dossier_research_report_projection(stored -> 'research_report')) ELSE '{}'::jsonb END
  || CASE WHEN jsonb_typeof(stored -> 'dataset_reports') = 'array' THEN jsonb_build_object('dataset_reports',
      (SELECT coalesce(jsonb_agg(research_dossier_dataset_report_projection(item.value)
          ORDER BY item.place), '[]'::jsonb)
         FROM jsonb_array_elements(CASE WHEN jsonb_typeof(stored -> 'dataset_reports') = 'array'
           THEN stored -> 'dataset_reports' ELSE '[]'::jsonb END) WITH ORDINALITY AS item(value, place)))
      ELSE '{}'::jsonb END
    FROM parts;
$function$;
REVOKE ALL ON FUNCTION research_dossier_public_projection(jsonb) FROM PUBLIC;
