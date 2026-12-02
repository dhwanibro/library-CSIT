-- ============================================================================
-- Library Views Test Script
-- ============================================================================
-- This script tests all library views to ensure they work correctly
-- Run after creating/updating views with library_views_enhanced.sql
-- ============================================================================

USE library_db;

-- ============================================================================
-- Test 1: List all views in the database
-- ============================================================================
SELECT '=== TEST 1: List All Views ===' AS test_name;
SELECT TABLE_NAME, TABLE_TYPE
FROM information_schema.TABLES 
WHERE TABLE_SCHEMA = 'library_db' 
  AND TABLE_TYPE = 'VIEW'
ORDER BY TABLE_NAME;

-- ============================================================================
-- Test 2: Existing Views (Should already work)
-- ============================================================================
SELECT '=== TEST 2: v_active_sessions ===' AS test_name;
SELECT COUNT(*) as total_active_sessions FROM v_active_sessions;
SELECT * FROM v_active_sessions LIMIT 5;

SELECT '=== TEST 3: v_today_footfall ===' AS test_name;
SELECT * FROM v_today_footfall;

SELECT '=== TEST 4: v_department_footfall ===' AS test_name;
SELECT * FROM v_department_footfall LIMIT 5;

-- ============================================================================
-- Test 5-13: New Enhanced Views
-- ============================================================================
SELECT '=== TEST 5: v_batch_live_count ===' AS test_name;
SELECT * FROM v_batch_live_count;

SELECT '=== TEST 6: v_hourly_entries_today ===' AS test_name;
SELECT * FROM v_hourly_entries_today;

SELECT '=== TEST 7: v_duration_distribution ===' AS test_name;
SELECT * FROM v_duration_distribution;

SELECT '=== TEST 8: v_latest_entries ===' AS test_name;
SELECT * FROM v_latest_entries LIMIT 10;

SELECT '=== TEST 9: v_peak_hour_today ===' AS test_name;
SELECT * FROM v_peak_hour_today;

SELECT '=== TEST 10: v_gender_distribution ===' AS test_name;
SELECT * FROM v_gender_distribution;

SELECT '=== TEST 11: v_current_hour_entries ===' AS test_name;
SELECT * FROM v_current_hour_entries;

SELECT '=== TEST 12: v_duration_statistics ===' AS test_name;
SELECT * FROM v_duration_statistics;

SELECT '=== TEST 13: v_dashboard_summary ===' AS test_name;
SELECT * FROM v_dashboard_summary;

-- ============================================================================
-- Test 14: Check for data availability
-- ============================================================================
SELECT '=== TEST 14: Data Availability Check ===' AS test_name;

SELECT 
  'library_master' as table_name,
  COUNT(*) as record_count,
  MIN(created_at) as earliest_record,
  MAX(updated_at) as latest_update
FROM library_master

UNION ALL

SELECT 
  'library_entry_logs' as table_name,
  COUNT(*) as record_count,
  MIN(log_date) as earliest_record,
  MAX(log_date) as latest_update
FROM library_entry_logs

UNION ALL

SELECT 
  'library_exit_logs' as table_name,
  COUNT(*) as record_count,
  MIN(log_date) as earliest_record,
  MAX(log_date) as latest_update
FROM library_exit_logs

UNION ALL

SELECT 
  'library_sessions' as table_name,
  COUNT(*) as record_count,
  MIN(entry_time) as earliest_record,
  MAX(updated_at) as latest_update
FROM library_sessions;

-- ============================================================================
-- Test 15: Active sessions breakdown
-- ============================================================================
SELECT '=== TEST 15: Active Sessions Breakdown ===' AS test_name;

SELECT 
  DATE(entry_time) as date,
  session_status,
  COUNT(*) as count
FROM library_sessions
WHERE DATE(entry_time) >= DATE_SUB(CURDATE(), INTERVAL 7 DAY)
GROUP BY DATE(entry_time), session_status
ORDER BY date DESC, session_status;

-- ============================================================================
-- Test 16: Today's entries by hour
-- ============================================================================
SELECT '=== TEST 16: Today\'s Entries by Hour (Raw Data) ===' AS test_name;

SELECT 
  HOUR(log_date) as hour,
  COUNT(*) as entries
FROM library_entry_logs
WHERE DATE(log_date) = CURDATE()
GROUP BY HOUR(log_date)
ORDER BY hour;

-- ============================================================================
-- Test Summary
-- ============================================================================
SELECT '=== TEST COMPLETE ===' AS test_name;
SELECT 
  'All views tested successfully!' as status,
  NOW() as test_time;

-- ============================================================================
-- Expected Results Guide
-- ============================================================================
-- If you see data in the views:
--   ✅ Views are working correctly
--   ✅ Data is being synced from MSSQL
--   ✅ library_sync.py is running properly
--
-- If views return empty results (0 rows):
--   ⚠️  Normal if no students currently in library
--   ⚠️  Normal if library is closed (1 AM - 6 AM)
--   ⚠️  Check if library_sync.py is running
--   ⚠️  Check if there's data in base tables (Test 14)
--
-- If you get SQL errors:
--   ❌ View has syntax issues
--   ❌ Re-run library_views_enhanced.sql
--   ❌ Check MySQL sql_mode settings
-- ============================================================================
