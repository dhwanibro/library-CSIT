-- 004: building visits (sessions) from gate punches. Ported from library_sync2.py
-- (compute_sessions / auto_close_sessions) so the sync job, the dev seeder and the tests
-- share one implementation.
--
-- The library "day" closes at 02:00:
--   entry 02:00–23:59 on day D  → closes D+1 02:00
--   entry 00:00–01:59 on day D  → closes D   02:00

CREATE OR REPLACE FUNCTION library_closing_time(t timestamp)
RETURNS timestamp LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN extract(hour FROM t) < 2 THEN date_trunc('day', t) + interval '2 hours'
    ELSE date_trunc('day', t) + interval '26 hours'
  END
$$;

CREATE OR REPLACE FUNCTION compute_library_sessions()
RETURNS TABLE (new_sessions int, updated_sessions int, reentry_closed int)
LANGUAGE plpgsql AS $$
DECLARE
  v_reentry int := 0;
  v_new int := 0;
  v_updated int := 0;
BEGIN
  -- Phase 1: an active session is closed at the person's earliest re-entry, when there is
  -- no exit between the session start and that re-entry.
  UPDATE library_sessions s
     SET exit_time = r.earliest_reentry,
         duration_minutes = minutes_between(s.entry_time, r.earliest_reentry),
         session_status = 'completed'
    FROM (
      SELECT si.id AS session_id, MIN(e2.log_date) AS earliest_reentry
        FROM library_sessions si
        JOIN library_entry_logs e2
          ON e2.employee_code = si.employee_code
         AND e2.log_date > si.entry_time
         AND e2.log_date <= library_closing_time(si.entry_time)
         AND e2.id IS DISTINCT FROM si.entry_log_id
       WHERE si.session_status = 'active'
         AND si.exit_log_id IS NULL
         AND NOT EXISTS (
               SELECT 1 FROM library_exit_logs x
                WHERE x.employee_code = si.employee_code
                  AND x.log_date > si.entry_time
                  AND x.log_date < e2.log_date)
       GROUP BY si.id
    ) r
   WHERE s.id = r.session_id;
  GET DIAGNOSTICS v_reentry = ROW_COUNT;

  -- Phase 2: one session per entry log that has none yet.
  --   exit = first exit after the entry and before min(next entry, closing time)
  --          else the next entry (closed by re-entry) else NULL (still inside)
  INSERT INTO library_sessions (
    employee_code, person_name, department_name,
    entry_log_id, entry_time, entry_device_id, entry_device_name,
    exit_log_id, exit_time, exit_device_id, exit_device_name,
    duration_minutes, session_status)
  SELECT e.employee_code, e.person_name, e.department_name,
         e.id, e.log_date, e.device_id, e.device_name,
         x.id, COALESCE(x.log_date, ne.next_entry), x.device_id, x.device_name,
         minutes_between(e.log_date, COALESCE(x.log_date, ne.next_entry)),
         CASE WHEN x.id IS NOT NULL OR ne.next_entry IS NOT NULL THEN 'completed' ELSE 'active' END
    FROM library_entry_logs e
   CROSS JOIN LATERAL (
         SELECT MIN(e2.log_date) AS next_entry
           FROM library_entry_logs e2
          WHERE e2.employee_code = e.employee_code
            AND e2.log_date > e.log_date
            AND e2.log_date <= library_closing_time(e.log_date)) ne
    LEFT JOIN LATERAL (
         SELECT xl.id, xl.log_date, xl.device_id, xl.device_name
           FROM library_exit_logs xl
          WHERE xl.employee_code = e.employee_code
            AND xl.log_date > e.log_date
            AND xl.log_date <= COALESCE(ne.next_entry, library_closing_time(e.log_date))
          ORDER BY xl.log_date
          LIMIT 1) x ON true
   WHERE NOT EXISTS (SELECT 1 FROM library_sessions s WHERE s.entry_log_id = e.id)
  ON CONFLICT (entry_log_id) DO NOTHING;
  GET DIAGNOSTICS v_new = ROW_COUNT;

  -- Phase 3: active sessions whose matching exit has arrived since the last run.
  UPDATE library_sessions s
     SET exit_log_id = m.exit_id,
         exit_time = m.exit_date,
         exit_device_id = m.exit_dev_id,
         exit_device_name = m.exit_dev_name,
         duration_minutes = minutes_between(s.entry_time, m.exit_date),
         session_status = 'completed'
    FROM (
      SELECT si.id AS session_id, x.id AS exit_id, x.log_date AS exit_date,
             x.device_id AS exit_dev_id, x.device_name AS exit_dev_name
        FROM library_sessions si
       CROSS JOIN LATERAL (
             SELECT MIN(e2.log_date) AS next_entry
               FROM library_entry_logs e2
              WHERE e2.employee_code = si.employee_code
                AND e2.log_date > si.entry_time
                AND e2.log_date <= library_closing_time(si.entry_time)
                AND e2.id IS DISTINCT FROM si.entry_log_id) ne
        JOIN LATERAL (
             SELECT xl.id, xl.log_date, xl.device_id, xl.device_name
               FROM library_exit_logs xl
              WHERE xl.employee_code = si.employee_code
                AND xl.log_date > si.entry_time
                AND xl.log_date <= COALESCE(ne.next_entry, library_closing_time(si.entry_time))
              ORDER BY xl.log_date
              LIMIT 1) x ON true
       WHERE si.session_status = 'active'
         AND si.exit_log_id IS NULL
    ) m
   WHERE s.id = m.session_id;
  GET DIAGNOSTICS v_updated = ROW_COUNT;

  RETURN QUERY SELECT v_new, v_updated, v_reentry;
END
$$;

-- Sessions still active after closing time with no exit: the person didn't tap out.
-- Close them at closing time and mark them 'anomaly'.
CREATE OR REPLACE FUNCTION auto_close_library_sessions()
RETURNS int LANGUAGE plpgsql AS $$
DECLARE
  v_closed int := 0;
BEGIN
  UPDATE library_sessions
     SET exit_time = library_closing_time(entry_time),
         duration_minutes = minutes_between(entry_time, library_closing_time(entry_time)),
         session_status = 'anomaly'
   WHERE session_status = 'active'
     AND exit_log_id IS NULL
     AND LOCALTIMESTAMP >= library_closing_time(entry_time);
  GET DIAGNOSTICS v_closed = ROW_COUNT;
  RETURN v_closed;
END
$$;
