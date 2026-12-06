-- 006: most dashboard queries filter on CAST(<timestamp> AS date) (= today, BETWEEN a range).
-- That expression cannot use the plain timestamp indexes, so every request scanned the whole
-- table (about 2 s for dashboard-summary on 480k rows). Indexing the expression makes them
-- index lookups with no change to any query.
CREATE INDEX IF NOT EXISTS idx_sessions_entry_date ON library_sessions ((CAST(entry_time AS date)));
CREATE INDEX IF NOT EXISTS idx_entry_logs_date ON library_entry_logs ((CAST(log_date AS date)));
CREATE INDEX IF NOT EXISTS idx_exit_logs_date ON library_exit_logs ((CAST(log_date AS date)));
