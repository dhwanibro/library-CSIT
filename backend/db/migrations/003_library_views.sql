-- 003: analytics views (ported from MySQL library_schema.sql + library_views_enhanced.sql).
-- "Today" is CURRENT_DATE and "now" is LOCALTIMESTAMP: the database timezone is Asia/Kolkata
-- and gate times are IST wall-clock values.

-- People in the library right now (today's active sessions)
CREATE OR REPLACE VIEW v_active_sessions AS
SELECT s.id,
       s.employee_code,
       s.person_name,
       s.department_name,
       s.entry_time,
       s.entry_device_name,
       minutes_between(s.entry_time, LOCALTIMESTAMP) AS minutes_in_library,
       m.email,
       m.batch,
       m.gender
  FROM library_sessions s
  LEFT JOIN library_master m ON s.employee_code = m.employee_code
 WHERE s.session_status = 'active'
   AND CAST(s.entry_time AS date) = CURRENT_DATE
 ORDER BY s.entry_time DESC;

-- Today's footfall in one row (no row when nobody has come in yet)
CREATE OR REPLACE VIEW v_today_footfall AS
SELECT CAST(entry_time AS date) AS visit_date,
       COUNT(DISTINCT employee_code) AS unique_visitors,
       COUNT(*) AS total_sessions,
       AVG(CASE WHEN session_status = 'active' THEN minutes_between(entry_time, LOCALTIMESTAMP)
                ELSE duration_minutes END) AS avg_duration_minutes,
       MAX(CASE WHEN session_status = 'active' THEN minutes_between(entry_time, LOCALTIMESTAMP)
                ELSE duration_minutes END) AS max_duration_minutes,
       SUM(CASE WHEN session_status = 'active' THEN 1 ELSE 0 END) AS currently_active
  FROM library_sessions
 WHERE CAST(entry_time AS date) = CURRENT_DATE
 GROUP BY CAST(entry_time AS date);

CREATE OR REPLACE VIEW v_department_footfall AS
SELECT department_name,
       COUNT(DISTINCT employee_code) AS unique_visitors,
       COUNT(*) AS total_visits,
       AVG(CASE WHEN session_status = 'active' THEN minutes_between(entry_time, LOCALTIMESTAMP)
                ELSE duration_minutes END) AS avg_duration_minutes
  FROM library_sessions
 WHERE CAST(entry_time AS date) = CURRENT_DATE
 GROUP BY department_name
 ORDER BY total_visits DESC;

CREATE OR REPLACE VIEW v_batch_live_count AS
SELECT m.batch,
       COUNT(*) AS total_count,
       SUM(CASE WHEN m.gender = 'Male' THEN 1 ELSE 0 END) AS male_count,
       SUM(CASE WHEN m.gender = 'Female' THEN 1 ELSE 0 END) AS female_count,
       ROUND(COUNT(*) * 100.0 / NULLIF((SELECT COUNT(*) FROM v_active_sessions), 0), 2) AS percentage
  FROM v_active_sessions s
  LEFT JOIN library_master m ON s.employee_code = m.employee_code
 WHERE m.batch IS NOT NULL
 GROUP BY m.batch
 ORDER BY total_count DESC;

CREATE OR REPLACE VIEW v_hourly_entries_today AS
SELECT hour,
       entry_count,
       date,
       hour_label(hour) AS hour_label
  FROM (SELECT extract(hour FROM log_date)::int AS hour,
               COUNT(*) AS entry_count,
               CAST(log_date AS date) AS date
          FROM library_entry_logs
         WHERE CAST(log_date AS date) = CURRENT_DATE
         GROUP BY 1, 3) hourly_data
 ORDER BY hour;

CREATE OR REPLACE VIEW v_duration_distribution AS
SELECT CASE
         WHEN minutes_in_library < 60 THEN '< 1 hour'
         WHEN minutes_in_library < 120 THEN '1-2 hours'
         WHEN minutes_in_library < 180 THEN '2-3 hours'
         WHEN minutes_in_library < 240 THEN '3-4 hours'
         WHEN minutes_in_library < 300 THEN '4-5 hours'
         WHEN minutes_in_library < 360 THEN '5-6 hours'
         ELSE '> 6 hours'
       END AS duration_bucket,
       COUNT(*) AS student_count,
       ROUND(COUNT(*) * 100.0 / NULLIF((SELECT COUNT(*) FROM v_active_sessions), 0), 2) AS percentage,
       CASE
         WHEN minutes_in_library < 60 THEN 1
         WHEN minutes_in_library < 120 THEN 2
         WHEN minutes_in_library < 180 THEN 3
         WHEN minutes_in_library < 240 THEN 4
         WHEN minutes_in_library < 300 THEN 5
         WHEN minutes_in_library < 360 THEN 6
         ELSE 7
       END AS bucket_order
  FROM v_active_sessions
 GROUP BY 1, 4
 ORDER BY bucket_order;

CREATE OR REPLACE VIEW v_latest_entries AS
SELECT s.id,
       s.employee_code,
       s.person_name,
       s.entry_time,
       s.minutes_in_library,
       to_char(s.entry_time, 'FMHH12:MI AM') AS entry_time_formatted,
       m.student_no,
       m.batch,
       m.gender,
       COALESCE(m.designation, s.department_name) AS department,
       m.email
  FROM v_active_sessions s
  LEFT JOIN library_master m ON s.employee_code = m.employee_code
 ORDER BY s.entry_time DESC
 LIMIT 20;

CREATE OR REPLACE VIEW v_peak_hour_today AS
SELECT peak_hour,
       peak_count,
       hour_label_long(peak_hour) AS peak_time,
       date
  FROM (SELECT extract(hour FROM log_date)::int AS peak_hour,
               COUNT(*) AS peak_count,
               CAST(log_date AS date) AS date
          FROM library_entry_logs
         WHERE CAST(log_date AS date) = CURRENT_DATE
         GROUP BY 1, 3
         ORDER BY peak_count DESC, peak_hour DESC
         LIMIT 1) peak_data;

CREATE OR REPLACE VIEW v_gender_distribution AS
SELECT m.gender,
       COUNT(*) AS count,
       ROUND(COUNT(*) * 100.0 / NULLIF((SELECT COUNT(*) FROM v_active_sessions), 0), 2) AS percentage
  FROM v_active_sessions s
  LEFT JOIN library_master m ON s.employee_code = m.employee_code
 WHERE m.gender IS NOT NULL AND m.gender <> ''
 GROUP BY m.gender;

CREATE OR REPLACE VIEW v_current_hour_entries AS
SELECT COUNT(*) AS current_hour_count,
       extract(hour FROM LOCALTIMESTAMP)::int AS current_hour,
       hour_label_long(extract(hour FROM LOCALTIMESTAMP)::int) AS hour_label
  FROM library_entry_logs
 WHERE CAST(log_date AS date) = CURRENT_DATE
   AND extract(hour FROM log_date) = extract(hour FROM LOCALTIMESTAMP);

-- "h.mm" strings are hours plus hundredths of an hour, as before (e.g. 1h 30m → '1.50')
CREATE OR REPLACE VIEW v_duration_statistics AS
SELECT floor(AVG(minutes_in_library) / 60)::int || '.' ||
         lpad(round(mod(AVG(minutes_in_library), 60) * 100 / 60)::int::text, 2, '0') AS avg_duration_formatted,
       ROUND(AVG(minutes_in_library), 2) AS avg_duration_minutes,
       (SELECT duration_bucket FROM v_duration_distribution ORDER BY student_count DESC LIMIT 1) AS most_common_duration,
       MAX(minutes_in_library) AS max_duration_minutes,
       floor(MAX(minutes_in_library) / 60.0)::int || '.' ||
         lpad(round(mod(MAX(minutes_in_library), 60) * 100 / 60.0)::int::text, 2, '0') AS max_duration_formatted,
       (SELECT COUNT(*) FROM v_active_sessions) AS total_tracked
  FROM v_active_sessions;

CREATE OR REPLACE VIEW v_dashboard_summary AS
SELECT (SELECT COUNT(*) FROM library_sessions
         WHERE session_status = 'active' AND CAST(entry_time AS date) = CURRENT_DATE) AS live_count,
       (SELECT COUNT(DISTINCT employee_code) FROM library_sessions
         WHERE CAST(entry_time AS date) = CURRENT_DATE) AS unique_visitors,
       (SELECT COUNT(*) FROM library_sessions
         WHERE CAST(entry_time AS date) = CURRENT_DATE) AS total_sessions,
       (SELECT ROUND(AVG(CASE WHEN session_status = 'active' THEN minutes_between(entry_time, LOCALTIMESTAMP)
                              ELSE duration_minutes END), 2)
          FROM library_sessions WHERE CAST(entry_time AS date) = CURRENT_DATE) AS avg_duration_minutes,
       (SELECT COUNT(*) FROM library_entry_logs
         WHERE CAST(log_date AS date) = CURRENT_DATE
           AND extract(hour FROM log_date) = extract(hour FROM LOCALTIMESTAMP)) AS current_hour_count,
       (SELECT MAX(hourly_count) FROM (
          SELECT COUNT(*) AS hourly_count FROM library_entry_logs
           WHERE CAST(log_date AS date) = CURRENT_DATE
           GROUP BY extract(hour FROM log_date)) hourly_counts) AS peak_count,
       (SELECT hour_label_long(peak_hour) FROM (
          SELECT extract(hour FROM log_date)::int AS peak_hour, COUNT(*) AS hourly_count
            FROM library_entry_logs
           WHERE CAST(log_date AS date) = CURRENT_DATE
           GROUP BY 1
           ORDER BY hourly_count DESC
           LIMIT 1) peak_hour_data) AS peak_time,
       (SELECT COUNT(*) FROM library_sessions s
          LEFT JOIN library_master m ON s.employee_code = m.employee_code
         WHERE s.session_status = 'active' AND CAST(s.entry_time AS date) = CURRENT_DATE
           AND m.gender = 'Male') AS male_count,
       (SELECT COUNT(*) FROM library_sessions s
          LEFT JOIN library_master m ON s.employee_code = m.employee_code
         WHERE s.session_status = 'active' AND CAST(s.entry_time AS date) = CURRENT_DATE
           AND m.gender = 'Female') AS female_count,
       LOCALTIMESTAMP AS last_updated;
