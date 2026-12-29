CREATE TABLE IF NOT EXISTS __SCHEMA__.offsite_recovery_marker (
  singleton boolean PRIMARY KEY CHECK (singleton),
  copy_date text NOT NULL,
  reset_done boolean NOT NULL
);
REVOKE ALL ON __SCHEMA__.offsite_recovery_marker FROM PUBLIC;
