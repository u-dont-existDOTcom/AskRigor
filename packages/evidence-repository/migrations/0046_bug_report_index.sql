SET search_path TO __SCHEMA__, public;

CREATE TABLE IF NOT EXISTS bug_index_snapshot (
  singleton boolean PRIMARY KEY CHECK (singleton),
  checked_at timestamptz
);
INSERT INTO bug_index_snapshot (singleton) VALUES (true) ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS bug_index_issues (
  issue_number integer PRIMARY KEY CHECK (issue_number > 0),
  title_digest text NOT NULL CHECK (title_digest ~ '^[a-f0-9]{64}$'),
  declared_bug boolean NOT NULL,
  confirmed_bug boolean NOT NULL DEFAULT false,
  checked_title text CHECK (char_length(checked_title) BETWEEN 1 AND 256),
  priority integer CHECK (priority BETWEEN 1 AND 9999),
  fix_for integer REFERENCES bug_index_issues(issue_number) ON DELETE CASCADE,
  CHECK (fix_for IS NULL OR (fix_for <> issue_number AND priority IS NULL AND NOT confirmed_bug))
);
CREATE INDEX IF NOT EXISTS bug_index_fixes_by_report ON bug_index_issues (fix_for) WHERE fix_for IS NOT NULL;

CREATE TABLE IF NOT EXISTS bug_index_votes (
  issue_number integer REFERENCES bug_index_issues(issue_number) ON DELETE CASCADE,
  voter_key text CHECK (voter_key ~ '^[a-f0-9]{64}$'),
  PRIMARY KEY (issue_number, voter_key)
);

CREATE TABLE IF NOT EXISTS bug_index_withdrawals (
  issue_number integer PRIMARY KEY CHECK (issue_number > 0)
);

REVOKE ALL ON bug_index_snapshot, bug_index_issues, bug_index_votes, bug_index_withdrawals FROM PUBLIC;
DO $grants$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'askrigor_reader') THEN
    REVOKE ALL ON bug_index_snapshot, bug_index_issues, bug_index_votes, bug_index_withdrawals FROM askrigor_reader;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'askrigor_research_access') THEN
    GRANT SELECT, UPDATE ON bug_index_snapshot TO askrigor_research_access;
    GRANT SELECT, INSERT, UPDATE, DELETE ON bug_index_issues, bug_index_votes TO askrigor_research_access;
    GRANT SELECT, INSERT ON bug_index_withdrawals TO askrigor_research_access;
  END IF;
END
$grants$;
