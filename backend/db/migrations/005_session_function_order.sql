-- 005: compute_library_sessions() runs the 'active session' phases BEFORE creating new sessions.
-- Previously the freshly inserted sessions were re-scanned by the exit-matching phase with a stale
-- planner estimate (library_sessions looked empty), which made a large backfill (hundreds of
-- thousands of punches) run for tens of minutes. New sessions already have their exit computed,
-- so skipping them is equivalent. Results are unchanged; a 480k-punch backfill now takes ~1 minute.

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

  RETURN QUERY SELECT v_new, v_updated, v_reentry;
END
$$;
