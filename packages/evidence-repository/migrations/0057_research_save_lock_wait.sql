SET search_path TO __SCHEMA__, public;

-- A save waiting behind one account's erasure must release its writer for other accounts.
-- Function settings apply inside the call (including nested calls) and restore the caller's
-- setting on return. The older diagnostic writer delegates to the UUID-taking function below.
ALTER FUNCTION append_research_record(text,boolean,text,timestamptz,text,text,text,text,text,text,jsonb,boolean)
  SET lock_timeout TO '200ms';
ALTER FUNCTION append_research_full_call_log(text,boolean,timestamptz,integer,text,text,text,text,text,jsonb,text,integer,uuid)
  SET lock_timeout TO '200ms';
ALTER FUNCTION note_research_record_failure(text,boolean,timestamptz,text,boolean,boolean)
  SET lock_timeout TO '200ms';
