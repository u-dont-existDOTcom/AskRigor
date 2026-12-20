SET search_path TO __SCHEMA__, pg_catalog;

CREATE TABLE IF NOT EXISTS bug_index_source (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  checked_at timestamptz,
  attempted_at timestamptz,
  refresh_lease uuid
);
INSERT INTO bug_index_source (singleton) VALUES (true) ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS bug_index_issues (
  number integer PRIMARY KEY CHECK (number > 0),
  declared_bug boolean NOT NULL,
  title_digest text CHECK (title_digest ~ '^[a-f0-9]{64}$'),
  fix_digests text[] NOT NULL CHECK (cardinality(fix_digests) <= 20),
  disposition text CHECK (disposition IN ('bug', 'exclude')),
  title text CHECK (length(title) BETWEEN 1 AND 240),
  owner_position integer UNIQUE CHECK (owner_position BETWEEN 1 AND 2000)
);

CREATE TABLE IF NOT EXISTS bug_index_fixes (
  issue_number integer NOT NULL REFERENCES bug_index_issues(number) ON DELETE CASCADE,
  digest text NOT NULL CHECK (digest ~ '^[a-f0-9]{64}$'),
  label text NOT NULL CHECK (length(label) BETWEEN 1 AND 240),
  PRIMARY KEY (issue_number, digest)
);

-- A withdrawal survives a missing issue or a change in its labels. This table holds no issue wording.
CREATE TABLE IF NOT EXISTS bug_index_withdrawals (
  number integer PRIMARY KEY CHECK (number > 0)
);

CREATE TABLE IF NOT EXISTS bug_index_votes (
  issue_number integer NOT NULL REFERENCES bug_index_issues(number) ON DELETE CASCADE,
  choice text NOT NULL CHECK (choice = 'report' OR choice ~ '^[a-f0-9]{64}$'),
  voter_key text NOT NULL CHECK (voter_key ~ '^[a-f0-9]{64}$'),
  PRIMARY KEY (issue_number, choice, voter_key)
);
CREATE INDEX IF NOT EXISTS bug_index_voter_idx ON bug_index_votes (voter_key);

REVOKE ALL ON bug_index_source, bug_index_issues, bug_index_fixes,
  bug_index_withdrawals, bug_index_votes FROM PUBLIC;
DO $grants$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'askrigor_reader') THEN
    REVOKE ALL ON bug_index_source, bug_index_issues, bug_index_fixes,
      bug_index_withdrawals, bug_index_votes FROM askrigor_reader;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'askrigor_research_access') THEN
    GRANT SELECT, UPDATE ON bug_index_source TO askrigor_research_access;
    GRANT SELECT, INSERT, UPDATE, DELETE ON bug_index_issues, bug_index_fixes, bug_index_votes
      TO askrigor_research_access;
    GRANT SELECT, INSERT ON bug_index_withdrawals TO askrigor_research_access;
  END IF;
END
$grants$;
