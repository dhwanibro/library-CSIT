-- ============================================================================
-- Enhanced Library Views for Complete Dashboard Implementation
-- ============================================================================
-- These views provide aggregated data for all dashboard features
-- Run this file after library_schema.sql is set up
-- All views are read-only and auto-update as underlying data changes
-- ============================================================================

USE library_db;

-- ============================================================================
-- View 1: Batch-wise Live Count with Gender Breakdown
-- ============================================================================
-- Purpose: Real-time count per batch (UG1, UG2, PG1, etc.) with gender split
-- Used by: "Batch-wise Live Count" widget
-- Updates: Automatically as students enter/exit
-- ============================================================================
CREATE OR REPLACE VIEW v_batch_live_count AS
SELECT 
  m.batch,
  COUNT(*) as total_count,
  SUM(CASE WHEN m.gender = 'Male' THEN 1 ELSE 0 END) as male_count,
  SUM(CASE WHEN m.gender = 'Female' THEN 1 ELSE 0 END) as female_count,
  ROUND(
    (COUNT(*) * 100.0) / NULLIF((SELECT COUNT(*) FROM v_active_sessions), 0),
    2
  ) as percentage
FROM v_active_sessions s
LEFT JOIN library_master m ON s.employee_code = m.employee_code
WHERE m.batch IS NOT NULL
GROUP BY m.batch
ORDER BY total_count DESC;

-- ============================================================================
-- View 2: Hourly Entry Count (Today Only)
-- ============================================================================
-- Purpose: Number of entries per hour for the current day
-- Used by: "Hourly Entry Count" horizontal scroll widget
-- Updates: Automatically as new entries are logged
-- Note: Returns one row per hour that has entries
-- ============================================================================
CREATE OR REPLACE VIEW v_hourly_entries_today AS
SELECT 
  hour,
  entry_count,
  date,
  CASE hour
    WHEN 0 THEN '12 AM'
    WHEN 1 THEN '1 AM'
    WHEN 2 THEN '2 AM'
    WHEN 3 THEN '3 AM'
    WHEN 4 THEN '4 AM'
    WHEN 5 THEN '5 AM'
    WHEN 6 THEN '6 AM'
    WHEN 7 THEN '7 AM'
    WHEN 8 THEN '8 AM'
    WHEN 9 THEN '9 AM'
    WHEN 10 THEN '10 AM'
    WHEN 11 THEN '11 AM'
    WHEN 12 THEN '12 PM'
    WHEN 13 THEN '1 PM'
    WHEN 14 THEN '2 PM'
    WHEN 15 THEN '3 PM'
    WHEN 16 THEN '4 PM'
    WHEN 17 THEN '5 PM'
    WHEN 18 THEN '6 PM'
    WHEN 19 THEN '7 PM'
    WHEN 20 THEN '8 PM'
    WHEN 21 THEN '9 PM'
    WHEN 22 THEN '10 PM'
    WHEN 23 THEN '11 PM'
  END as hour_label
FROM (
  SELECT 
    HOUR(log_date) as hour,
    COUNT(*) as entry_count,
    DATE(log_date) as date
  FROM library_entry_logs
  WHERE DATE(log_date) = CURDATE()
  GROUP BY HOUR(log_date), DATE(log_date)
) AS hourly_data
ORDER BY hour;

-- ============================================================================
-- View 3: Duration Distribution (Active Students by Time Spent)
-- ============================================================================
-- Purpose: Group currently active students into duration buckets
-- Used by: "Students by Duration in Library" grid cards
-- Updates: Real-time as duration increases for active sessions
-- Buckets: <1hr, 1-2hrs, 2-3hrs, 3-4hrs, 4-5hrs, 5-6hrs, >6hrs
-- ============================================================================
CREATE OR REPLACE VIEW v_duration_distribution AS
SELECT 
  CASE 
    WHEN minutes_in_library < 60 THEN '< 1 hour'
    WHEN minutes_in_library >= 60 AND minutes_in_library < 120 THEN '1-2 hours'
    WHEN minutes_in_library >= 120 AND minutes_in_library < 180 THEN '2-3 hours'
    WHEN minutes_in_library >= 180 AND minutes_in_library < 240 THEN '3-4 hours'
    WHEN minutes_in_library >= 240 AND minutes_in_library < 300 THEN '4-5 hours'
    WHEN minutes_in_library >= 300 AND minutes_in_library < 360 THEN '5-6 hours'
    ELSE '> 6 hours'
  END as duration_bucket,
  COUNT(*) as student_count,
  ROUND(
    (COUNT(*) * 100.0) / NULLIF((SELECT COUNT(*) FROM v_active_sessions), 0),
    2
  ) as percentage,
  -- Add bucket order for sorting
  CASE 
    WHEN minutes_in_library < 60 THEN 1
    WHEN minutes_in_library >= 60 AND minutes_in_library < 120 THEN 2
    WHEN minutes_in_library >= 120 AND minutes_in_library < 180 THEN 3
    WHEN minutes_in_library >= 180 AND minutes_in_library < 240 THEN 4
    WHEN minutes_in_library >= 240 AND minutes_in_library < 300 THEN 5
    WHEN minutes_in_library >= 300 AND minutes_in_library < 360 THEN 6
    ELSE 7
  END as bucket_order
FROM v_active_sessions
GROUP BY duration_bucket, bucket_order
ORDER BY bucket_order;

-- ============================================================================
-- View 4: Latest Entries with Full Details
-- ============================================================================
-- Purpose: Most recent 20 library entries with complete student information
-- Used by: "Latest Entries" live feed widget
-- Updates: Real-time as students enter
-- Includes: Name, roll number, batch, gender, department, entry time
-- ============================================================================
CREATE OR REPLACE VIEW v_latest_entries AS
SELECT 
  s.id,
  s.employee_code,
  s.person_name,
  s.entry_time,
  s.minutes_in_library,
  CASE 
    WHEN HOUR(s.entry_time) = 0 THEN CONCAT('12:', LPAD(MINUTE(s.entry_time), 2, '0'), ' AM')
    WHEN HOUR(s.entry_time) < 12 THEN CONCAT(HOUR(s.entry_time), ':', LPAD(MINUTE(s.entry_time), 2, '0'), ' AM')
    WHEN HOUR(s.entry_time) = 12 THEN CONCAT('12:', LPAD(MINUTE(s.entry_time), 2, '0'), ' PM')
    ELSE CONCAT(HOUR(s.entry_time) - 12, ':', LPAD(MINUTE(s.entry_time), 2, '0'), ' PM')
  END as entry_time_formatted,
  m.student_no,
  m.batch,
  m.gender,
  COALESCE(m.designation, s.department_name) as department,
  m.email
FROM v_active_sessions s
LEFT JOIN library_master m ON s.employee_code = m.employee_code
ORDER BY s.entry_time DESC
LIMIT 20;

-- ============================================================================
-- View 5: Peak Hour Today (Highest Entry Count)
-- ============================================================================
-- Purpose: Find the hour with the most entries today
-- Used by: "Peak Today" stat card
-- Updates: As hourly counts change throughout the day
-- Returns: Single row with peak hour and count
-- ============================================================================
CREATE OR REPLACE VIEW v_peak_hour_today AS
SELECT 
  peak_hour,
  peak_count,
  CASE peak_hour
    WHEN 0 THEN '12:00 AM'
    WHEN 1 THEN '1:00 AM'
    WHEN 2 THEN '2:00 AM'
    WHEN 3 THEN '3:00 AM'
    WHEN 4 THEN '4:00 AM'
    WHEN 5 THEN '5:00 AM'
    WHEN 6 THEN '6:00 AM'
    WHEN 7 THEN '7:00 AM'
    WHEN 8 THEN '8:00 AM'
    WHEN 9 THEN '9:00 AM'
    WHEN 10 THEN '10:00 AM'
    WHEN 11 THEN '11:00 AM'
    WHEN 12 THEN '12:00 PM'
    WHEN 13 THEN '1:00 PM'
    WHEN 14 THEN '2:00 PM'
    WHEN 15 THEN '3:00 PM'
    WHEN 16 THEN '4:00 PM'
    WHEN 17 THEN '5:00 PM'
    WHEN 18 THEN '6:00 PM'
    WHEN 19 THEN '7:00 PM'
    WHEN 20 THEN '8:00 PM'
    WHEN 21 THEN '9:00 PM'
    WHEN 22 THEN '10:00 PM'
    WHEN 23 THEN '11:00 PM'
  END as peak_time,
  date
FROM (
  SELECT 
    HOUR(log_date) as peak_hour,
    COUNT(*) as peak_count,
    DATE(log_date) as date
  FROM library_entry_logs
  WHERE DATE(log_date) = CURDATE()
  GROUP BY HOUR(log_date), DATE(log_date)
  ORDER BY peak_count DESC, peak_hour DESC
  LIMIT 1
) AS peak_data;

-- ============================================================================
-- View 6: Gender Distribution (Active Students)
-- ============================================================================
-- Purpose: Count and percentage of male/female students currently in library
-- Used by: "Male Students" and "Female Students" stat cards
-- Updates: Real-time as students enter/exit
-- ============================================================================
CREATE OR REPLACE VIEW v_gender_distribution AS
SELECT 
  m.gender,
  COUNT(*) as count,
  ROUND(
    (COUNT(*) * 100.0) / NULLIF((SELECT COUNT(*) FROM v_active_sessions), 0),
    2
  ) as percentage
FROM v_active_sessions s
LEFT JOIN library_master m ON s.employee_code = m.employee_code
WHERE m.gender IS NOT NULL AND m.gender != ''
GROUP BY m.gender;

-- ============================================================================
-- View 7: Current Hour Entry Count
-- ============================================================================
-- Purpose: Number of entries in the current hour (e.g., if it's 2:30 PM, count from 2:00-2:59 PM)
-- Used by: "Current Hour" stat card
-- Updates: Real-time throughout the current hour
-- ============================================================================
CREATE OR REPLACE VIEW v_current_hour_entries AS
SELECT 
  COUNT(*) as current_hour_count,
  HOUR(NOW()) as current_hour,
  CASE HOUR(NOW())
    WHEN 0 THEN '12:00 AM'
    WHEN 1 THEN '1:00 AM'
    WHEN 2 THEN '2:00 AM'
    WHEN 3 THEN '3:00 AM'
    WHEN 4 THEN '4:00 AM'
    WHEN 5 THEN '5:00 AM'
    WHEN 6 THEN '6:00 AM'
    WHEN 7 THEN '7:00 AM'
    WHEN 8 THEN '8:00 AM'
    WHEN 9 THEN '9:00 AM'
    WHEN 10 THEN '10:00 AM'
    WHEN 11 THEN '11:00 AM'
    WHEN 12 THEN '12:00 PM'
    WHEN 13 THEN '1:00 PM'
    WHEN 14 THEN '2:00 PM'
    WHEN 15 THEN '3:00 PM'
    WHEN 16 THEN '4:00 PM'
    WHEN 17 THEN '5:00 PM'
    WHEN 18 THEN '6:00 PM'
    WHEN 19 THEN '7:00 PM'
    WHEN 20 THEN '8:00 PM'
    WHEN 21 THEN '9:00 PM'
    WHEN 22 THEN '10:00 PM'
    WHEN 23 THEN '11:00 PM'
  END as hour_label
FROM library_entry_logs
WHERE DATE(log_date) = CURDATE()
  AND HOUR(log_date) = HOUR(NOW());

-- ============================================================================
-- View 8: Duration Statistics Summary
-- ============================================================================
-- Purpose: Aggregate statistics for duration widget summary section
-- Used by: "Avg Duration", "Most Common", "Longest Stay" metrics at bottom of duration cards
-- Updates: Real-time
-- ============================================================================
CREATE OR REPLACE VIEW v_duration_statistics AS
SELECT 
  -- Average duration in hours (formatted)
  CONCAT(
    FLOOR(AVG(minutes_in_library) / 60), 
    '.', 
    LPAD(ROUND((AVG(minutes_in_library) % 60) * 100 / 60), 2, '0')
  ) as avg_duration_formatted,
  AVG(minutes_in_library) as avg_duration_minutes,
  
  -- Most common duration bucket
  (
    SELECT duration_bucket 
    FROM v_duration_distribution 
    ORDER BY student_count DESC 
    LIMIT 1
  ) as most_common_duration,
  
  -- Longest current stay
  MAX(minutes_in_library) as max_duration_minutes,
  CONCAT(
    FLOOR(MAX(minutes_in_library) / 60), 
    '.', 
    LPAD(ROUND((MAX(minutes_in_library) % 60) * 100 / 60), 2, '0')
  ) as max_duration_formatted,
  
  -- Total tracked today
  (SELECT COUNT(*) FROM v_active_sessions) as total_tracked
FROM v_active_sessions;

-- ============================================================================
-- View 9: Complete Dashboard Summary (All Key Metrics in One Query)
-- ============================================================================
-- Purpose: Single query for dashboard top-level metrics
-- Used by: Initial dashboard load to populate all stat cards efficiently
-- Updates: Real-time
-- Returns: Single row with all key metrics
-- ============================================================================
CREATE OR REPLACE VIEW v_dashboard_summary AS
SELECT 
  -- Live count from active sessions
  (
    SELECT COUNT(*) 
    FROM library_sessions 
    WHERE session_status = 'active' 
    AND DATE(entry_time) = CURDATE()
  ) as live_count,
  
  -- Unique visitors today
  (
    SELECT COUNT(DISTINCT employee_code)
    FROM library_sessions
    WHERE DATE(entry_time) = CURDATE()
  ) as unique_visitors,
  
  -- Total sessions today
  (
    SELECT COUNT(*)
    FROM library_sessions
    WHERE DATE(entry_time) = CURDATE()
  ) as total_sessions,
  
  -- Average duration (minutes)
  (
    SELECT ROUND(AVG(
      CASE 
        WHEN session_status = 'active' 
        THEN TIMESTAMPDIFF(MINUTE, entry_time, NOW())
        ELSE duration_minutes
      END
    ), 2)
    FROM library_sessions
    WHERE DATE(entry_time) = CURDATE()
  ) as avg_duration_minutes,
  
  -- Current hour entries
  (
    SELECT COUNT(*)
    FROM library_entry_logs
    WHERE DATE(log_date) = CURDATE() 
    AND HOUR(log_date) = HOUR(NOW())
  ) as current_hour_count,
  
  -- Peak hour count (max entries in any hour today)
  (
    SELECT MAX(hourly_count)
    FROM (
      SELECT COUNT(*) as hourly_count
      FROM library_entry_logs 
      WHERE DATE(log_date) = CURDATE() 
      GROUP BY HOUR(log_date)
    ) AS hourly_counts
  ) as peak_count,
  
  -- Peak hour time
  (
    SELECT CASE peak_hour
      WHEN 0 THEN '12:00 AM'
      WHEN 1 THEN '1:00 AM'
      WHEN 2 THEN '2:00 AM'
      WHEN 3 THEN '3:00 AM'
      WHEN 4 THEN '4:00 AM'
      WHEN 5 THEN '5:00 AM'
      WHEN 6 THEN '6:00 AM'
      WHEN 7 THEN '7:00 AM'
      WHEN 8 THEN '8:00 AM'
      WHEN 9 THEN '9:00 AM'
      WHEN 10 THEN '10:00 AM'
      WHEN 11 THEN '11:00 AM'
      WHEN 12 THEN '12:00 PM'
      WHEN 13 THEN '1:00 PM'
      WHEN 14 THEN '2:00 PM'
      WHEN 15 THEN '3:00 PM'
      WHEN 16 THEN '4:00 PM'
      WHEN 17 THEN '5:00 PM'
      WHEN 18 THEN '6:00 PM'
      WHEN 19 THEN '7:00 PM'
      WHEN 20 THEN '8:00 PM'
      WHEN 21 THEN '9:00 PM'
      WHEN 22 THEN '10:00 PM'
      WHEN 23 THEN '11:00 PM'
    END
    FROM (
      SELECT HOUR(log_date) as peak_hour, COUNT(*) as hourly_count
      FROM library_entry_logs 
      WHERE DATE(log_date) = CURDATE() 
      GROUP BY HOUR(log_date)
      ORDER BY hourly_count DESC
      LIMIT 1
    ) AS peak_hour_data
  ) as peak_time,
  
  -- Male count
  (
    SELECT COUNT(*)
    FROM library_sessions s
    LEFT JOIN library_master m ON s.employee_code = m.employee_code
    WHERE s.session_status = 'active' 
    AND DATE(s.entry_time) = CURDATE() 
    AND m.gender = 'Male'
  ) as male_count,
  
  -- Female count
  (
    SELECT COUNT(*)
    FROM library_sessions s
    LEFT JOIN library_master m ON s.employee_code = m.employee_code
    WHERE s.session_status = 'active' 
    AND DATE(s.entry_time) = CURDATE() 
    AND m.gender = 'Female'
  ) as female_count,
  
  -- Timestamp
  NOW() as last_updated;

-- ============================================================================
-- Verification Queries (for testing after creation)
-- ============================================================================

-- Check all views exist
-- SELECT TABLE_NAME FROM information_schema.VIEWS WHERE TABLE_SCHEMA = 'library_db' ORDER BY TABLE_NAME;

-- Test each view
-- SELECT * FROM v_batch_live_count;
-- SELECT * FROM v_hourly_entries_today;
-- SELECT * FROM v_duration_distribution;
-- SELECT * FROM v_latest_entries;
-- SELECT * FROM v_peak_hour_today;
-- SELECT * FROM v_gender_distribution;
-- SELECT * FROM v_current_hour_entries;
-- SELECT * FROM v_duration_statistics;
-- SELECT * FROM v_dashboard_summary;

-- ============================================================================
-- Performance Notes
-- ============================================================================
-- All views are dependent on:
--   - v_active_sessions (which filters library_sessions for active + today's entries)
--   - library_master (student details)
--   - library_entry_logs (raw entry data)
--
-- Ensure these indexes exist for optimal performance:
--   - library_sessions: (session_status, entry_time)
--   - library_entry_logs: (log_date)
--   - library_master: (employee_code)
--
-- Views automatically update - no manual refresh needed
-- Query cost is low as they aggregate pre-filtered active session data
-- ============================================================================
