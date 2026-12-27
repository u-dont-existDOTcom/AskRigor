SET search_path TO __SCHEMA__, public;

ALTER TABLE research_error_log DROP CONSTRAINT research_error_log_source_check;
ALTER TABLE research_error_log ADD CONSTRAINT research_error_log_source_check
  CHECK (source IN ('pubmed', 'europe_pmc', 'ncbi_pmc', 'openalex', 'clinicaltrials_gov',
    'crossref', 'retraction_watch', 'unpaywall', 'infoaccess', 'publisher', 'youtube', 'gemini', 'reddit', 'atlas', 'server'));
