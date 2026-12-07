-- 006_koha.sql — figures copied from the Koha library system (circulation and collection size).
-- Filled by services/koha/sync.js; read by /api/circulation and /api/collection.
-- Counts only: no patron or loan-level data is stored.

-- Issues, returns and renewals per day (from Koha's statistics table, via a saved SQL report)
CREATE TABLE IF NOT EXISTS koha_circulation_daily (
  day date PRIMARY KEY,
  issued integer NOT NULL DEFAULT 0 CHECK (issued >= 0),
  returned integer NOT NULL DEFAULT 0 CHECK (returned >= 0),
  renewed integer NOT NULL DEFAULT 0 CHECK (renewed >= 0),
  synced_at timestamp NOT NULL DEFAULT LOCALTIMESTAMP
);

-- Collection size, one snapshot per day (the latest sync of the day wins)
CREATE TABLE IF NOT EXISTS koha_collection_snapshots (
  snapshot_date date PRIMARY KEY,
  titles integer NOT NULL CHECK (titles >= 0),
  items integer NOT NULL CHECK (items >= 0),
  on_loan integer NOT NULL DEFAULT 0 CHECK (on_loan >= 0),
  synced_at timestamp NOT NULL DEFAULT LOCALTIMESTAMP
);

-- Health of the Koha sync, so the dashboard can say "data delayed" instead of showing stale numbers
CREATE TABLE IF NOT EXISTS koha_sync_status (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  last_success_at timestamp,
  last_error_at timestamp,
  last_error text
);
INSERT INTO koha_sync_status (id) VALUES (1) ON CONFLICT DO NOTHING;
