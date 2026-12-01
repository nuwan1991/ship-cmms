-- local: counters for readable numbers (DECISIONS D78). Numbers carry the installation code, so each
-- installation counts on its own and never needs a hub range. Keyed by installation so a database that holds
-- several installations' identities (tests, a re-provisioned machine) can never share a counter between them.
CREATE TABLE sys_number_counter (
  installation_id TEXT NOT NULL,
  sequence_code TEXT NOT NULL,
  next_value INTEGER NOT NULL CHECK (next_value >= 1),
  PRIMARY KEY (installation_id, sequence_code)
);
