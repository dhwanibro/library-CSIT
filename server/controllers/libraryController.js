// controllers/libraryController.js
const LibraryTodayFootfall = require('../models/LibraryTodayFootfall');
const librarySequelize = require('../config/library_database');  // Use library_db connection
const { QueryTypes } = require('sequelize');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

// Use absolute uv path when available to avoid PATH issues under PM2.
const UV_BINARY = process.env.UV_BINARY || '/home/library/.local/bin/uv';

/**
 * GET /api/library/occupancy/live
 * Returns current library occupancy count from v_today_footfall view
 * 
 * Response:
 * {
 *   currently_active: 42,
 *   total_sessions: 156,
 *   unique_visitors: 134,
 *   avg_duration_minutes: 125.5,
 *   max_duration_minutes: 340,
 *   visit_date: "2025-11-01",
 *   last_updated: "2025-11-01T10:30:00.000Z"
 * }
 */
async function getLiveOccupancy(req, res) {
  try {
    console.log('[libraryController] Fetching live occupancy from v_today_footfall');

    // Query the view directly using raw SQL for reliability
    const result = await librarySequelize.query(
      'SELECT * FROM v_today_footfall LIMIT 1',
      {
        type: QueryTypes.SELECT
      }
    );

    // Check if we got data
    if (!result || result.length === 0) {
      // No data for today yet - return zeros
      return res.json({ 
        currently_active: 0,
        total_sessions: 0,
        unique_visitors: 0,
        avg_duration_minutes: 0,
        max_duration_minutes: 0,
        visit_date: new Date().toISOString().split('T')[0],
        last_updated: new Date().toISOString(),
        message: 'No activity recorded today yet'
      });
    }

    const data = result[0];

    // Format response with safe defaults for null values
    const response = {
      currently_active: data.currently_active || 0,
      total_sessions: data.total_sessions || 0,
      unique_visitors: data.unique_visitors || 0,
      avg_duration_minutes: data.avg_duration_minutes 
        ? parseFloat(data.avg_duration_minutes).toFixed(2) 
        : '0.00',
      max_duration_minutes: data.max_duration_minutes || 0,
      visit_date: data.visit_date || new Date().toISOString().split('T')[0],
      last_updated: new Date().toISOString()
    };

    console.log('[libraryController] Live occupancy:', response.currently_active);

    res.json(response);

  } catch (error) {
    console.error('[libraryController] Error fetching live occupancy:', error);
    res.status(500).json({ 
      message: 'Failed to fetch live occupancy', 
      error: error.message,
      currently_active: 0  // Failsafe so UI doesn't break
    });
  }
}

/**
 * GET /api/library/batch-wise-count
 * Returns batch-wise live count with gender breakdown
 */
async function getBatchLiveCount(req, res) {
  try {
    console.log('[libraryController] Fetching batch-wise live count');

    const result = await librarySequelize.query(
      'SELECT * FROM v_batch_live_count ORDER BY total_count DESC',
      { type: QueryTypes.SELECT }
    );

    res.json(result || []);

  } catch (error) {
    console.error('[libraryController] Error fetching batch count:', error);
    res.status(500).json({ 
      message: 'Failed to fetch batch count', 
      error: error.message,
      data: []
    });
  }
}

/**
 * GET /api/library/hourly-entries
 * Returns hourly entry count for today
 */
async function getHourlyEntries(req, res) {
  try {
    console.log('[libraryController] Fetching hourly entries');

    const result = await librarySequelize.query(
      'SELECT * FROM v_hourly_entries_today ORDER BY hour',
      { type: QueryTypes.SELECT }
    );

    res.json(result || []);

  } catch (error) {
    console.error('[libraryController] Error fetching hourly entries:', error);
    res.status(500).json({ 
      message: 'Failed to fetch hourly entries', 
      error: error.message,
      data: []
    });
  }
}

/**
 * GET /api/library/duration-distribution
 * Returns students grouped by duration buckets
 */
async function getDurationDistribution(req, res) {
  try {
    console.log('[libraryController] Fetching duration distribution');

    const result = await librarySequelize.query(
      'SELECT * FROM v_duration_distribution ORDER BY bucket_order',
      { type: QueryTypes.SELECT }
    );

    res.json(result || []);

  } catch (error) {
    console.error('[libraryController] Error fetching duration distribution:', error);
    res.status(500).json({ 
      message: 'Failed to fetch duration distribution', 
      error: error.message,
      data: []
    });
  }
}

/**
 * GET /api/library/latest-entries
 * Returns most recent 20 entries with student details
 */
async function getLatestEntries(req, res) {
  try {
    console.log('[libraryController] Fetching all active sessions');

    const result = await librarySequelize.query(
      `SELECT 
        *,
        DATE_FORMAT(entry_time, '%h:%i %p') as entry_time_formatted
      FROM v_active_sessions 
      ORDER BY entry_time DESC`,
      { type: QueryTypes.SELECT }
    );

    res.json(result || []);

  } catch (error) {
    console.error('[libraryController] Error fetching active sessions:', error);
    res.status(500).json({ 
      message: 'Failed to fetch active sessions', 
      error: error.message,
      data: []
    });
  }
}

/**
 * GET /api/library/peak-hour
 * Returns peak hour information for today
 */
async function getPeakHour(req, res) {
  try {
    console.log('[libraryController] Fetching peak hour');

    const result = await librarySequelize.query(
      'SELECT * FROM v_peak_hour_today LIMIT 1',
      { type: QueryTypes.SELECT }
    );

    if (!result || result.length === 0) {
      return res.json({
        peak_hour: 0,
        peak_count: 0,
        peak_time: 'N/A',
        message: 'No data available yet'
      });
    }

    res.json(result[0]);

  } catch (error) {
    console.error('[libraryController] Error fetching peak hour:', error);
    res.status(500).json({ 
      message: 'Failed to fetch peak hour', 
      error: error.message,
      peak_count: 0
    });
  }
}

/**
 * GET /api/library/gender-distribution
 * Returns male/female count and percentage
 */
async function getGenderDistribution(req, res) {
  try {
    console.log('[libraryController] Fetching gender distribution');

    const result = await librarySequelize.query(
      'SELECT * FROM v_gender_distribution',
      { type: QueryTypes.SELECT }
    );

    res.json(result || []);

  } catch (error) {
    console.error('[libraryController] Error fetching gender distribution:', error);
    res.status(500).json({ 
      message: 'Failed to fetch gender distribution', 
      error: error.message,
      data: []
    });
  }
}

/**
 * GET /api/library/current-hour
 * Returns entry count for current hour
 */
async function getCurrentHour(req, res) {
  try {
    console.log('[libraryController] Fetching current hour count');

    const result = await librarySequelize.query(
      'SELECT * FROM v_current_hour_entries LIMIT 1',
      { type: QueryTypes.SELECT }
    );

    if (!result || result.length === 0) {
      return res.json({
        current_hour_count: 0,
        current_hour: new Date().getHours(),
        hour_label: 'N/A'
      });
    }

    res.json(result[0]);

  } catch (error) {
    console.error('[libraryController] Error fetching current hour:', error);
    res.status(500).json({ 
      message: 'Failed to fetch current hour', 
      error: error.message,
      current_hour_count: 0
    });
  }
}

/**
 * GET /api/library/duration-statistics
 * Returns aggregate duration statistics
 */
async function getDurationStatistics(req, res) {
  try {
    console.log('[libraryController] Fetching duration statistics');

    const result = await librarySequelize.query(
      'SELECT * FROM v_duration_statistics LIMIT 1',
      { type: QueryTypes.SELECT }
    );

    if (!result || result.length === 0) {
      return res.json({
        avg_duration_formatted: '0.0',
        most_common_duration: 'N/A',
        max_duration_formatted: '0.0',
        total_tracked: 0
      });
    }

    res.json(result[0]);

  } catch (error) {
    console.error('[libraryController] Error fetching duration statistics:', error);
    res.status(500).json({ 
      message: 'Failed to fetch duration statistics', 
      error: error.message
    });
  }
}

/**
 * GET /api/library/dashboard-summary
 * Returns all key metrics in a single optimized query
 */
async function getDashboardSummary(req, res) {
  try {
    console.log('[libraryController] Fetching dashboard summary');

    const result = await librarySequelize.query(
      'SELECT * FROM v_dashboard_summary LIMIT 1',
      { type: QueryTypes.SELECT }
    );

    if (!result || result.length === 0) {
      return res.json({
        live_count: 0,
        unique_visitors: 0,
        total_sessions: 0,
        avg_duration_minutes: 0,
        current_hour_count: 0,
        peak_count: 0,
        peak_time: 'N/A',
        male_count: 0,
        female_count: 0,
        last_updated: new Date().toISOString()
      });
    }

    res.json(result[0]);

  } catch (error) {
    console.error('[libraryController] Error fetching dashboard summary:', error);
    res.status(500).json({ 
      message: 'Failed to fetch dashboard summary', 
      error: error.message
    });
  }
}

/**
 * Legacy placeholder endpoints (can be removed later)
 */
async function getActiveSessions(req, res) {
  // Redirect to latest entries
  return getLatestEntries(req, res);
}

async function getFootfallData(req, res) {
  // Redirect to dashboard summary
  return getDashboardSummary(req, res);
}

/**
 * GET /api/library/footfall-filtered
 * Returns filtered footfall data based on date range, batch, and gender
 * Query params: startDate, endDate, batch, gender
 */
async function getFootfallFiltered(req, res) {
  try {
    const { 
      startDate, 
      endDate, 
      batch, 
      gender 
    } = req.query;

    console.log('[libraryController] Fetching filtered footfall data:', { startDate, endDate, batch, gender });

    let whereClause = '1=1';
    let params = [];

    // Date filters
    if (startDate) {
      whereClause += ' AND DATE(s.entry_time) >= ?';
      params.push(startDate);
    }

    if (endDate) {
      whereClause += ' AND DATE(s.entry_time) <= ?';
      params.push(endDate);
    }

    // Batch filter
    if (batch && batch !== 'all') {
      whereClause += ' AND m.batch = ?';
      params.push(batch);
    }

    // Gender filter
    if (gender && gender !== 'all') {
      whereClause += ' AND m.gender = ?';
      params.push(gender);
    }

    const query = `
      SELECT 
        DATE(s.entry_time) as date,
        COUNT(DISTINCT s.employee_code) as unique_visitors,
        COUNT(*) as total_sessions,
        ROUND(AVG(COALESCE(s.duration_minutes, TIMESTAMPDIFF(MINUTE, s.entry_time, IFNULL(s.exit_time, NOW())))), 2) as avg_duration_minutes,
        SUM(COALESCE(s.duration_minutes, TIMESTAMPDIFF(MINUTE, s.entry_time, IFNULL(s.exit_time, NOW())))) as total_hours_minutes,
        MAX(COALESCE(s.duration_minutes, TIMESTAMPDIFF(MINUTE, s.entry_time, IFNULL(s.exit_time, NOW())))) as max_duration_minutes,
        COUNT(DISTINCT CASE WHEN m.gender = 'Male' THEN s.employee_code END) as male_count,
        COUNT(DISTINCT CASE WHEN m.gender = 'Female' THEN s.employee_code END) as female_count
      FROM library_sessions s
      LEFT JOIN library_master m ON s.employee_code = m.employee_code
      WHERE ${whereClause}
      GROUP BY DATE(s.entry_time)
      ORDER BY date DESC
    `;

    const results = await librarySequelize.query(query, {
      replacements: params,
      type: QueryTypes.SELECT
    });

    console.log(`[libraryController] Found ${results.length} date records`);

    res.json(results || []);

  } catch (error) {
    console.error('[libraryController] Error fetching filtered footfall:', error);
    res.status(500).json({ 
      message: 'Failed to fetch filtered footfall data', 
      error: error.message,
      data: []
    });
  }
}

/**
 * GET /api/library/footfall-summary
 * Returns aggregated footfall summary for entire date range (unique users counted correctly)
 * Query params: startDate, endDate, batch, gender
 */
async function getFootfallSummary(req, res) {
  try {
    const { 
      startDate, 
      endDate, 
      batch, 
      gender 
    } = req.query;

    console.log('[libraryController] Fetching footfall summary:', { startDate, endDate, batch, gender });

    let whereClause = '1=1';
    let params = [];

    // Date filters
    if (startDate) {
      whereClause += ' AND DATE(s.entry_time) >= ?';
      params.push(startDate);
    }

    if (endDate) {
      whereClause += ' AND DATE(s.entry_time) <= ?';
      params.push(endDate);
    }

    // Batch filter
    if (batch && batch !== 'all') {
      whereClause += ' AND m.batch = ?';
      params.push(batch);
    }

    // Gender filter
    if (gender && gender !== 'all') {
      whereClause += ' AND m.gender = ?';
      params.push(gender);
    }

    const query = `
      SELECT 
        COUNT(DISTINCT s.employee_code) as unique_visitors,
        COUNT(*) as total_sessions,
        ROUND(AVG(COALESCE(s.duration_minutes, TIMESTAMPDIFF(MINUTE, s.entry_time, IFNULL(s.exit_time, NOW())))), 2) as avg_duration_minutes,
        SUM(COALESCE(s.duration_minutes, TIMESTAMPDIFF(MINUTE, s.entry_time, IFNULL(s.exit_time, NOW())))) as total_hours_minutes,
        MAX(COALESCE(s.duration_minutes, TIMESTAMPDIFF(MINUTE, s.entry_time, IFNULL(s.exit_time, NOW())))) as max_duration_minutes,
        COUNT(DISTINCT CASE WHEN m.gender = 'Male' THEN s.employee_code END) as male_count,
        COUNT(DISTINCT CASE WHEN m.gender = 'Female' THEN s.employee_code END) as female_count
      FROM library_sessions s
      LEFT JOIN library_master m ON s.employee_code = m.employee_code
      WHERE ${whereClause}
    `;

    const results = await librarySequelize.query(query, {
      replacements: params,
      type: QueryTypes.SELECT
    });

    console.log(`[libraryController] Footfall summary:`, results[0]);

    res.json(results[0] || {
      unique_visitors: 0,
      total_sessions: 0,
      avg_duration_minutes: 0,
      total_hours_minutes: 0,
      max_duration_minutes: 0,
      male_count: 0,
      female_count: 0
    });

  } catch (error) {
    console.error('[libraryController] Error fetching footfall summary:', error);
    res.status(500).json({ 
      message: 'Failed to fetch footfall summary', 
      error: error.message
    });
  }
}

/**
 * GET /api/library/hourly-pattern
 * Returns hourly entry/exit patterns for a specific date
 * Query params: date (YYYY-MM-DD)
 */
async function getHourlyPattern(req, res) {
  try {
    const { date, batch, gender } = req.query;
    const targetDate = date || new Date().toISOString().split('T')[0];

    console.log('[libraryController] Fetching hourly pattern for:', targetDate, 'filters:', { batch, gender });

    // Separate join clauses for entry and exit subqueries
    let joinClauseEntry = '';
    let joinClauseExit = '';
    let whereClauseEntry = 'DATE(e.log_date) = ?';
    let whereClauseExit = 'DATE(x.log_date) = ?';
    let paramsEntry = [targetDate];
    let paramsExit = [targetDate];

    // Build filters for entries
    const needsJoinEntry = (batch && batch !== 'all') || (gender && gender !== 'all');
    if (needsJoinEntry) {
      joinClauseEntry = 'LEFT JOIN library_master m ON e.employee_code = m.employee_code';
      
      if (batch && batch !== 'all') {
        whereClauseEntry += ' AND m.batch = ?';
        paramsEntry.push(batch);
      }
      
      if (gender && gender !== 'all') {
        whereClauseEntry += ' AND m.gender = ?';
        paramsEntry.push(gender);
      }
    }

    // Build filters for exits
    const needsJoinExit = (batch && batch !== 'all') || (gender && gender !== 'all');
    if (needsJoinExit) {
      joinClauseExit = 'LEFT JOIN library_master m ON x.employee_code = m.employee_code';
      
      if (batch && batch !== 'all') {
        whereClauseExit += ' AND m.batch = ?';
        paramsExit.push(batch);
      }
      
      if (gender && gender !== 'all') {
        whereClauseExit += ' AND m.gender = ?';
        paramsExit.push(gender);
      }
    }

    const query = `
      SELECT 
        hours.hour,
        COALESCE(entries.entry_count, 0) as entries,
        COALESCE(exits.exit_count, 0) as exits,
        CASE hours.hour
          WHEN 0 THEN '12 AM' WHEN 1 THEN '1 AM' WHEN 2 THEN '2 AM'
          WHEN 3 THEN '3 AM' WHEN 4 THEN '4 AM' WHEN 5 THEN '5 AM'
          WHEN 6 THEN '6 AM' WHEN 7 THEN '7 AM' WHEN 8 THEN '8 AM'
          WHEN 9 THEN '9 AM' WHEN 10 THEN '10 AM' WHEN 11 THEN '11 AM'
          WHEN 12 THEN '12 PM' WHEN 13 THEN '1 PM' WHEN 14 THEN '2 PM'
          WHEN 15 THEN '3 PM' WHEN 16 THEN '4 PM' WHEN 17 THEN '5 PM'
          WHEN 18 THEN '6 PM' WHEN 19 THEN '7 PM' WHEN 20 THEN '8 PM'
          WHEN 21 THEN '9 PM' WHEN 22 THEN '10 PM' WHEN 23 THEN '11 PM'
        END as hour_label
      FROM (
        SELECT 0 AS hour UNION SELECT 1 UNION SELECT 2 UNION SELECT 3
        UNION SELECT 4 UNION SELECT 5 UNION SELECT 6 UNION SELECT 7
        UNION SELECT 8 UNION SELECT 9 UNION SELECT 10 UNION SELECT 11
        UNION SELECT 12 UNION SELECT 13 UNION SELECT 14 UNION SELECT 15
        UNION SELECT 16 UNION SELECT 17 UNION SELECT 18 UNION SELECT 19
        UNION SELECT 20 UNION SELECT 21 UNION SELECT 22 UNION SELECT 23
      ) hours
      LEFT JOIN (
        SELECT HOUR(e.log_date) as hour, COUNT(*) as entry_count
        FROM library_entry_logs e
        ${joinClauseEntry}
        WHERE ${whereClauseEntry}
        GROUP BY HOUR(e.log_date)
      ) entries ON hours.hour = entries.hour
      LEFT JOIN (
        SELECT HOUR(x.log_date) as hour, COUNT(*) as exit_count
        FROM library_exit_logs x
        ${joinClauseExit}
        WHERE ${whereClauseExit}
        GROUP BY HOUR(x.log_date)
      ) exits ON hours.hour = exits.hour
      ORDER BY hours.hour
    `;

    // Combine parameters in the correct order
    const allParams = [...paramsEntry, ...paramsExit];

    console.log('[libraryController] Executing hourly pattern query with params:', allParams);

    const results = await librarySequelize.query(query, {
      replacements: allParams,
      type: QueryTypes.SELECT
    });

    console.log(`[libraryController] Found hourly data for ${results.length} hours`);

    res.json(results || []);

  } catch (error) {
    console.error('[libraryController] Error fetching hourly pattern:', error);
    console.error('[libraryController] Error stack:', error.stack);
    res.status(500).json({ 
      message: 'Failed to fetch hourly pattern', 
      error: error.message,
      data: []
    });
  }
}

/**
 * GET /api/library/top-users
 * Returns top users by total duration
 * Query params: startDate, endDate, batch, gender, limit (default 10)
 */
async function getTopUsers(req, res) {
  try {
    const { startDate, endDate, batch, gender, limit = 10 } = req.query;

    console.log('[libraryController] Fetching top users:', { startDate, endDate, batch, gender, limit });

    let whereClause = '1=1';
    let params = [];

    if (startDate) {
      whereClause += ' AND DATE(s.entry_time) >= ?';
      params.push(startDate);
    }

    if (endDate) {
      whereClause += ' AND DATE(s.entry_time) <= ?';
      params.push(endDate);
    }

    if (batch && batch !== 'all') {
      whereClause += ' AND m.batch = ?';
      params.push(batch);
    }

    if (gender && gender !== 'all') {
      whereClause += ' AND m.gender = ?';
      params.push(gender);
    }

    params.push(parseInt(limit) || 10);

    const query = `
      SELECT 
        s.employee_code,
        m.employee_name as name,
        m.student_no as roll_no,
        m.batch,
        m.gender,
        COUNT(*) as total_visits,
        SUM(COALESCE(s.duration_minutes, TIMESTAMPDIFF(MINUTE, s.entry_time, IFNULL(s.exit_time, NOW())))) as total_duration_minutes,
        CONCAT(
          FLOOR(SUM(COALESCE(s.duration_minutes, TIMESTAMPDIFF(MINUTE, s.entry_time, IFNULL(s.exit_time, NOW())))) / 60), 
          'h ', 
          MOD(SUM(COALESCE(s.duration_minutes, TIMESTAMPDIFF(MINUTE, s.entry_time, IFNULL(s.exit_time, NOW())))), 60), 
          'm'
        ) as duration,
        ROUND(AVG(COALESCE(s.duration_minutes, TIMESTAMPDIFF(MINUTE, s.entry_time, IFNULL(s.exit_time, NOW())))), 2) as avg_duration_per_visit
      FROM library_sessions s
      LEFT JOIN library_master m ON s.employee_code = m.employee_code
      WHERE ${whereClause}
      GROUP BY s.employee_code, m.employee_name, m.student_no, m.batch, m.gender
      ORDER BY total_duration_minutes DESC
      LIMIT ?
    `;

    const results = await librarySequelize.query(query, {
      replacements: params,
      type: QueryTypes.SELECT
    });

    console.log(`[libraryController] Found ${results.length} top users`);

    res.json(results || []);

  } catch (error) {
    console.error('[libraryController] Error fetching top users:', error);
    res.status(500).json({ 
      message: 'Failed to fetch top users', 
      error: error.message,
      data: []
    });
  }
}

/**
 * GET /api/library/batch-comparison
 * Returns batch-wise statistics for comparison
 * Query params: startDate, endDate, compareStartDate, compareEndDate
 */
async function getBatchComparison(req, res) {
  try {
    const { startDate, endDate, compareStartDate, compareEndDate } = req.query;

    console.log('[libraryController] Fetching batch comparison:', { startDate, endDate, compareStartDate, compareEndDate });

    let whereClauseCurrent = '1=1';
    let whereClausePrevious = '1=1';
    let paramsCurrent = [];
    let paramsPrevious = [];

    if (startDate) {
      whereClauseCurrent += ' AND DATE(s.entry_time) >= ?';
      paramsCurrent.push(startDate);
    }

    if (endDate) {
      whereClauseCurrent += ' AND DATE(s.entry_time) <= ?';
      paramsCurrent.push(endDate);
    }

    if (compareStartDate) {
      whereClausePrevious += ' AND DATE(s.entry_time) >= ?';
      paramsPrevious.push(compareStartDate);
    }

    if (compareEndDate) {
      whereClausePrevious += ' AND DATE(s.entry_time) <= ?';
      paramsPrevious.push(compareEndDate);
    }

    const query = `
      SELECT 
        COALESCE(current.batch, previous.batch) as batch,
        COALESCE(current.session_count, 0) as current_count,
        COALESCE(previous.session_count, 0) as previous_count,
        COALESCE(current.unique_students, 0) as current_unique,
        COALESCE(previous.unique_students, 0) as previous_unique,
        COALESCE(current.avg_duration, 0) as current_avg_duration,
        COALESCE(previous.avg_duration, 0) as previous_avg_duration
      FROM (
        SELECT 
          m.batch,
          COUNT(*) as session_count,
          COUNT(DISTINCT s.employee_code) as unique_students,
          ROUND(AVG(COALESCE(s.duration_minutes, 0)), 2) as avg_duration
        FROM library_sessions s
        LEFT JOIN library_master m ON s.employee_code = m.employee_code
        WHERE ${whereClauseCurrent}
        GROUP BY m.batch
      ) current
      LEFT JOIN (
        SELECT 
          m.batch,
          COUNT(*) as session_count,
          COUNT(DISTINCT s.employee_code) as unique_students,
          ROUND(AVG(COALESCE(s.duration_minutes, 0)), 2) as avg_duration
        FROM library_sessions s
        LEFT JOIN library_master m ON s.employee_code = m.employee_code
        WHERE ${whereClausePrevious}
        GROUP BY m.batch
      ) previous ON current.batch = previous.batch
      ORDER BY current.session_count DESC
    `;

    const results = await librarySequelize.query(query, {
      replacements: [...paramsCurrent, ...paramsPrevious],
      type: QueryTypes.SELECT
    });

    console.log(`[libraryController] Found ${results.length} batches for comparison`);

    res.json(results || []);

  } catch (error) {
    console.error('[libraryController] Error fetching batch comparison:', error);
    res.status(500).json({ 
      message: 'Failed to fetch batch comparison', 
      error: error.message,
      data: []
    });
  }
}

/**
 * GET /api/library/weekly-pattern
 * Returns day-wise pattern for a week or date range
 * Query params: startDate, endDate
 */
async function getWeeklyPattern(req, res) {
  try {
    const { startDate, endDate, batch, gender } = req.query;

    console.log('[libraryController] Fetching weekly pattern:', { startDate, endDate, batch, gender });

    let whereClause = '1=1';
    let params = [];

    if (startDate) {
      whereClause += ' AND DATE(s.entry_time) >= ?';
      params.push(startDate);
    }

    if (endDate) {
      whereClause += ' AND DATE(s.entry_time) <= ?';
      params.push(endDate);
    }

    if (batch && batch !== 'all') {
      whereClause += ' AND m.batch = ?';
      params.push(batch);
    }

    if (gender && gender !== 'all') {
      whereClause += ' AND m.gender = ?';
      params.push(gender);
    }

    const query = `
      SELECT 
        DATE(s.entry_time) as date,
        DAYNAME(s.entry_time) as day_name,
        DAYOFWEEK(s.entry_time) as day_num,
        COUNT(*) as total_sessions,
        COUNT(DISTINCT s.employee_code) as unique_visitors,
        ROUND(AVG(COALESCE(s.duration_minutes, 0)), 2) as avg_duration_minutes
      FROM library_sessions s
      LEFT JOIN library_master m ON s.employee_code = m.employee_code
      WHERE ${whereClause}
      GROUP BY DATE(s.entry_time), DAYNAME(s.entry_time), DAYOFWEEK(s.entry_time)
      ORDER BY DATE(s.entry_time)
    `;

    const results = await librarySequelize.query(query, {
      replacements: params,
      type: QueryTypes.SELECT
    });

    console.log(`[libraryController] Found ${results.length} days in pattern`);

    res.json(results || []);

  } catch (error) {
    console.error('[libraryController] Error fetching weekly pattern:', error);
    res.status(500).json({ 
      message: 'Failed to fetch weekly pattern', 
      error: error.message,
      data: []
    });
  }
}

/**
 * GET /api/library/monthly-trend
 * Returns monthly aggregated data
 * Query params: year (optional) OR startDate/endDate for date range
 */
async function getMonthlyTrend(req, res) {
  try {
    const { year, startDate, endDate, batch, gender } = req.query;

    let whereClause = '';
    let params = [];

    // Use date range if provided, otherwise use year
    if (startDate && endDate) {
      console.log('[libraryController] Fetching monthly trend for date range:', startDate, 'to', endDate);
      whereClause = 'DATE(s.entry_time) BETWEEN ? AND ?';
      params = [startDate, endDate];
    } else {
      const targetYear = year || new Date().getFullYear();
      console.log('[libraryController] Fetching monthly trend for year:', targetYear);
      whereClause = 'YEAR(s.entry_time) = ?';
      params = [targetYear];
    }

    if (batch && batch !== 'all' && batch !== 'undefined') {
      whereClause += ' AND m.batch = ?';
      params.push(batch);
    }

    if (gender && gender !== 'all' && gender !== 'undefined') {
      whereClause += ' AND m.gender = ?';
      params.push(gender);
    }

    const query = `
      SELECT 
        YEAR(s.entry_time) as year,
        MONTH(s.entry_time) as month,
        MONTHNAME(s.entry_time) as month_name,
        COUNT(DISTINCT s.employee_code) as unique_visitors,
        COUNT(*) as total_sessions,
        ROUND(AVG(COALESCE(s.duration_minutes, 0)), 2) as avg_duration_minutes,
        SUM(COALESCE(s.duration_minutes, 0)) as total_hours_minutes
      FROM library_sessions s
      LEFT JOIN library_master m ON s.employee_code = m.employee_code
      WHERE ${whereClause}
      GROUP BY YEAR(s.entry_time), MONTH(s.entry_time), MONTHNAME(s.entry_time)
      ORDER BY year, month
    `;

    console.log('[libraryController] Monthly trend query params:', params);

    const results = await librarySequelize.query(query, {
      replacements: params,
      type: QueryTypes.SELECT
    });

    console.log(`[libraryController] Found ${results.length} months of data`, results);

    res.json(results || []);

  } catch (error) {
    console.error('[libraryController] Error fetching monthly trend:', error);
    res.status(500).json({ 
      message: 'Failed to fetch monthly trend', 
      error: error.message,
      data: []
    });
  }
}

/**
 * GET /api/library/duration-breakdown
 * Returns duration distribution for filtered date range
 * Query params: startDate, endDate, batch, gender
 */
async function getDurationBreakdown(req, res) {
  try {
    const { startDate, endDate, batch, gender } = req.query;

    console.log('[libraryController] Fetching duration breakdown:', { startDate, endDate, batch, gender });

    let whereClause = '1=1';
    let params = [];

    if (startDate) {
      whereClause += ' AND DATE(s.entry_time) >= ?';
      params.push(startDate);
    }

    if (endDate) {
      whereClause += ' AND DATE(s.entry_time) <= ?';
      params.push(endDate);
    }

    if (batch && batch !== 'all') {
      whereClause += ' AND m.batch = ?';
      params.push(batch);
    }

    if (gender && gender !== 'all') {
      whereClause += ' AND m.gender = ?';
      params.push(gender);
    }

    const query = `
      SELECT 
        duration_bucket,
        COUNT(*) as count,
        ROUND((COUNT(*) * 100.0) / SUM(COUNT(*)) OVER (), 2) as percentage,
        bucket_order
      FROM (
        SELECT 
          s.employee_code,
          SUM(COALESCE(s.duration_minutes, TIMESTAMPDIFF(MINUTE, s.entry_time, NOW()))) as total_minutes,
          CASE 
            WHEN SUM(COALESCE(s.duration_minutes, TIMESTAMPDIFF(MINUTE, s.entry_time, NOW()))) < 60 THEN '< 1 hour'
            WHEN SUM(COALESCE(s.duration_minutes, TIMESTAMPDIFF(MINUTE, s.entry_time, NOW()))) >= 60 
              AND SUM(COALESCE(s.duration_minutes, TIMESTAMPDIFF(MINUTE, s.entry_time, NOW()))) < 120 THEN '1-2 hours'
            WHEN SUM(COALESCE(s.duration_minutes, TIMESTAMPDIFF(MINUTE, s.entry_time, NOW()))) >= 120 
              AND SUM(COALESCE(s.duration_minutes, TIMESTAMPDIFF(MINUTE, s.entry_time, NOW()))) < 180 THEN '2-3 hours'
            WHEN SUM(COALESCE(s.duration_minutes, TIMESTAMPDIFF(MINUTE, s.entry_time, NOW()))) >= 180 
              AND SUM(COALESCE(s.duration_minutes, TIMESTAMPDIFF(MINUTE, s.entry_time, NOW()))) < 240 THEN '3-4 hours'
            WHEN SUM(COALESCE(s.duration_minutes, TIMESTAMPDIFF(MINUTE, s.entry_time, NOW()))) >= 240 
              AND SUM(COALESCE(s.duration_minutes, TIMESTAMPDIFF(MINUTE, s.entry_time, NOW()))) < 300 THEN '4-5 hours'
            WHEN SUM(COALESCE(s.duration_minutes, TIMESTAMPDIFF(MINUTE, s.entry_time, NOW()))) >= 300 THEN '> 5 hours'
            ELSE '< 1 hour'
          END as duration_bucket,
          CASE 
            WHEN SUM(COALESCE(s.duration_minutes, TIMESTAMPDIFF(MINUTE, s.entry_time, NOW()))) < 60 THEN 1
            WHEN SUM(COALESCE(s.duration_minutes, TIMESTAMPDIFF(MINUTE, s.entry_time, NOW()))) >= 60 
              AND SUM(COALESCE(s.duration_minutes, TIMESTAMPDIFF(MINUTE, s.entry_time, NOW()))) < 120 THEN 2
            WHEN SUM(COALESCE(s.duration_minutes, TIMESTAMPDIFF(MINUTE, s.entry_time, NOW()))) >= 120 
              AND SUM(COALESCE(s.duration_minutes, TIMESTAMPDIFF(MINUTE, s.entry_time, NOW()))) < 180 THEN 3
            WHEN SUM(COALESCE(s.duration_minutes, TIMESTAMPDIFF(MINUTE, s.entry_time, NOW()))) >= 180 
              AND SUM(COALESCE(s.duration_minutes, TIMESTAMPDIFF(MINUTE, s.entry_time, NOW()))) < 240 THEN 4
            WHEN SUM(COALESCE(s.duration_minutes, TIMESTAMPDIFF(MINUTE, s.entry_time, NOW()))) >= 240 
              AND SUM(COALESCE(s.duration_minutes, TIMESTAMPDIFF(MINUTE, s.entry_time, NOW()))) < 300 THEN 5
            WHEN SUM(COALESCE(s.duration_minutes, TIMESTAMPDIFF(MINUTE, s.entry_time, NOW()))) >= 300 THEN 6
            ELSE 1
          END as bucket_order
        FROM library_sessions s
        LEFT JOIN library_master m ON s.employee_code = m.employee_code
        WHERE ${whereClause}
        GROUP BY s.employee_code, m.gender, m.batch
      ) duration_data
      GROUP BY duration_bucket, bucket_order
      ORDER BY bucket_order
    `;

    const results = await librarySequelize.query(query, {
      replacements: params,
      type: QueryTypes.SELECT
    });

    console.log(`[libraryController] Found ${results.length} duration buckets`);
    console.log('[libraryController] Duration breakdown results:', JSON.stringify(results, null, 2));

    res.json(results || []);

  } catch (error) {
    console.error('[libraryController] Error fetching duration breakdown:', error);
    res.status(500).json({ 
      message: 'Failed to fetch duration breakdown', 
      error: error.message,
      data: []
    });
  }
}

/**
 * GET /api/library/batch-distribution
 * Returns batch-wise distribution for filtered period
 * Query params: startDate, endDate, gender
 */
async function getBatchDistribution(req, res) {
  try {
    const { startDate, endDate, gender } = req.query;

    console.log('[libraryController] Fetching batch distribution:', { startDate, endDate, gender });

    let whereClause = '1=1';
    let params = [];

    if (startDate) {
      whereClause += ' AND DATE(s.entry_time) >= ?';
      params.push(startDate);
    }

    if (endDate) {
      whereClause += ' AND DATE(s.entry_time) <= ?';
      params.push(endDate);
    }

    if (gender && gender !== 'all') {
      whereClause += ' AND m.gender = ?';
      params.push(gender);
    }

    const query = `
      SELECT 
        m.batch,
        COUNT(*) as session_count,
        COUNT(DISTINCT s.employee_code) as unique_students,
        ROUND((COUNT(*) * 100.0) / SUM(COUNT(*)) OVER (), 2) as percentage,
        ROUND(AVG(COALESCE(s.duration_minutes, 0)), 2) as avg_duration_minutes,
        SUM(CASE WHEN m.gender = 'Male' THEN 1 ELSE 0 END) as male_count,
        SUM(CASE WHEN m.gender = 'Female' THEN 1 ELSE 0 END) as female_count
      FROM library_sessions s
      LEFT JOIN library_master m ON s.employee_code = m.employee_code
      WHERE ${whereClause} AND m.batch IS NOT NULL
      GROUP BY m.batch
      ORDER BY session_count DESC
    `;

    const results = await librarySequelize.query(query, {
      replacements: params,
      type: QueryTypes.SELECT
    });

    console.log(`[libraryController] Found ${results.length} batches`);

    res.json(results || []);

  } catch (error) {
    console.error('[libraryController] Error fetching batch distribution:', error);
    res.status(500).json({ 
      message: 'Failed to fetch batch distribution', 
      error: error.message,
      data: []
    });
  }
}

/**
 * GET /api/library/peak-day
 * Returns the day with highest footfall for the given date range
 * Query params: startDate, endDate, batch, gender
 */
async function getPeakDay(req, res) {
  try {
    const { startDate, endDate, batch, gender } = req.query;

    console.log('[libraryController] Fetching peak day:', { startDate, endDate, batch, gender });

    let whereClause = '1=1';
    let params = [];

    if (startDate) {
      whereClause += ' AND DATE(s.entry_time) >= ?';
      params.push(startDate);
    }

    if (endDate) {
      whereClause += ' AND DATE(s.entry_time) <= ?';
      params.push(endDate);
    }

    if (batch && batch !== 'all') {
      whereClause += ' AND m.batch = ?';
      params.push(batch);
    }

    if (gender && gender !== 'all') {
      whereClause += ' AND m.gender = ?';
      params.push(gender);
    }

    const query = `
      SELECT 
        DAYNAME(s.entry_time) as day_name,
        DATE(s.entry_time) as date,
        COUNT(*) as total_sessions,
        COUNT(DISTINCT s.employee_code) as unique_visitors
      FROM library_sessions s
      LEFT JOIN library_master m ON s.employee_code = m.employee_code
      WHERE ${whereClause}
      GROUP BY DATE(s.entry_time), DAYNAME(s.entry_time)
      ORDER BY total_sessions DESC
      LIMIT 1
    `;

    const results = await librarySequelize.query(query, {
      replacements: params,
      type: QueryTypes.SELECT
    });

    if (!results || results.length === 0) {
      return res.json({
        day_name: 'N/A',
        total_sessions: 0,
        unique_visitors: 0,
        message: 'No data available'
      });
    }

    res.json(results[0]);

  } catch (error) {
    console.error('[libraryController] Error fetching peak day:', error);
    res.status(500).json({ 
      message: 'Failed to fetch peak day', 
      error: error.message,
      day_name: 'N/A',
      total_sessions: 0
    });
  }
}

/**
 * GET /api/library/capacity-utilization
 * Returns capacity utilization metrics (peak and average)
 * Query params: startDate, endDate, batch, gender
 */
async function getCapacityUtilization(req, res) {
  try {
    const { startDate, endDate, batch, gender } = req.query;

    console.log('[libraryController] Fetching capacity utilization:', { startDate, endDate, batch, gender });

    const LIBRARY_CAPACITY = 430; // Total library seats

    // Default to today if no dates provided
    const start = startDate || new Date().toISOString().split('T')[0];
    const end = endDate || start;

    console.log('[libraryController] Using date range:', { start, end });

    let whereClause = '';
    const params = {};

    // Build WHERE clause for filtering sessions
    if (batch && batch !== 'all') {
      whereClause += ' AND m.batch = :batch';
      params.batch = batch;
    }

    if (gender && gender !== 'all') {
      whereClause += ' AND m.gender = :gender';
      params.gender = gender;
    }

    // Add date range parameters
    params.startDate = start;
    params.endDate = end;

    // Calculate peak and average occupancy based on simultaneous presence
    // This counts people who were in the library during each hour, not just who entered
    const joinMaster = (batch && batch !== 'all') || (gender && gender !== 'all');
    
    const query = `
      WITH RECURSIVE hours AS (
        -- Generate all hours in the date range
        SELECT 
          CAST(CONCAT(:startDate, ' 00:00:00') AS DATETIME) as hour_start
        UNION ALL
        SELECT 
          DATE_ADD(hour_start, INTERVAL 1 HOUR)
        FROM hours
        WHERE hour_start < CAST(CONCAT(:endDate, ' 23:00:00') AS DATETIME)
      ),
      hourly_occupancy AS (
        SELECT 
          DATE(h.hour_start) as date,
          HOUR(h.hour_start) as hour,
          COUNT(DISTINCT s.employee_code) as active_count
        FROM hours h
        LEFT JOIN library_sessions s ON
          s.entry_time <= DATE_ADD(h.hour_start, INTERVAL 1 HOUR) AND
          (s.exit_time IS NULL OR s.exit_time > h.hour_start) AND
          DATE(s.entry_time) BETWEEN :startDate AND :endDate
        ${joinMaster ? 'LEFT JOIN library_master m ON s.employee_code = m.employee_code' : ''}
        WHERE 
          s.id IS NOT NULL
          ${whereClause}
        GROUP BY DATE(h.hour_start), HOUR(h.hour_start)
      )
      SELECT 
        MAX(active_count) as peak_occupancy,
        ROUND(AVG(active_count), 2) as avg_occupancy,
        ROUND((MAX(active_count) / ${LIBRARY_CAPACITY}) * 100, 2) as peak_utilization_percent,
        ROUND((AVG(active_count) / ${LIBRARY_CAPACITY}) * 100, 2) as avg_utilization_percent,
        ${LIBRARY_CAPACITY} as total_capacity
      FROM hourly_occupancy
      WHERE active_count > 0
    `;

    const results = await librarySequelize.query(query, {
      replacements: params,
      type: QueryTypes.SELECT
    });

    console.log('[libraryController] Capacity utilization results:', results);

    if (!results || results.length === 0 || !results[0].peak_occupancy) {
      return res.json({
        peak_occupancy: 0,
        avg_occupancy: 0,
        peak_utilization_percent: 0,
        avg_utilization_percent: 0,
        total_capacity: LIBRARY_CAPACITY,
        message: 'No data available'
      });
    }

    res.json(results[0]);

  } catch (error) {
    console.error('[libraryController] Error fetching capacity utilization:', error);
    res.status(500).json({ 
      message: 'Failed to fetch capacity utilization', 
      error: error.message,
      peak_occupancy: 0,
      avg_occupancy: 0,
      peak_utilization_percent: 0,
      avg_utilization_percent: 0,
      total_capacity: 430
    });
  }
}

/**
 * GET /api/library/occupancy-rate
 * Returns hourly occupancy rate over time for filtered period
 * Query params: startDate, endDate, batch, gender
 */
async function getOccupancyRate(req, res) {
  try {
    const { startDate, endDate, batch, gender } = req.query;

    console.log('[libraryController] Fetching occupancy rate:', { startDate, endDate, batch, gender });

    // Library capacity: 430 seats
    const LIBRARY_CAPACITY = 430;

    let whereClause = '1=1';
    let params = [];

    if (startDate) {
      whereClause += ' AND DATE(s.entry_time) >= ?';
      params.push(startDate);
    }

    if (endDate) {
      whereClause += ' AND DATE(s.entry_time) <= ?';
      params.push(endDate);
    }

    if (batch && batch !== 'all') {
      whereClause += ' AND m.batch = ?';
      params.push(batch);
    }

    if (gender && gender !== 'all') {
      whereClause += ' AND m.gender = ?';
      params.push(gender);
    }

    const query = `
      SELECT 
        HOUR(s.entry_time) as hour,
        COUNT(DISTINCT s.employee_code) as unique_users,
        ROUND((COUNT(DISTINCT s.employee_code) * 100.0 / ${LIBRARY_CAPACITY}), 2) as occupancy_rate
      FROM library_sessions s
      LEFT JOIN library_master m ON s.employee_code = m.employee_code
      WHERE ${whereClause}
      GROUP BY HOUR(s.entry_time)
      ORDER BY hour
    `;

    const results = await librarySequelize.query(query, {
      replacements: params,
      type: QueryTypes.SELECT
    });

    console.log(`[libraryController] Found ${results.length} hourly occupancy records`);

    res.json(results || []);

  } catch (error) {
    console.error('[libraryController] Error fetching occupancy rate:', error);
    res.status(500).json({ 
      message: 'Failed to fetch occupancy rate', 
      error: error.message,
      data: []
    });
  }
}

/**
 * GET /api/library/generate-excel-full
 * Generates full data Excel report with Summary, Details, and Total Footfall sheets
 * Query params: startDate, endDate, batch, gender, filterType (day/month/custom)
 */
async function generateFullDataExcel(req, res) {
  try {
    const { startDate, endDate, batch, gender, filterType = 'day' } = req.query;
    const { spawn } = require('child_process');
    const path = require('path');
    const fs = require('fs');

    console.log('[libraryController] Generating Excel report:', { startDate, endDate, batch, gender, filterType });

    // Build filters
    let whereClause = '1=1';
    let params = { startDate, endDate };

    if (batch && batch !== 'all') {
      whereClause += ' AND m.batch = :batch';
      params.batch = batch;
    }

    if (gender && gender !== 'all') {
      whereClause += ' AND m.gender = :gender';
      params.gender = gender;
    }

    // Fetch Summary Data
    const summaryData = await fetchSummaryData(startDate, endDate, whereClause, params, filterType);
    
    // Fetch Details Data
    const detailsData = await fetchDetailsData(startDate, endDate, whereClause, params);
    
    // Fetch Total Footfall Data
    const footfallData = await fetchTotalFootfallData(startDate, endDate, whereClause, params);

    // Prepare data for Python script
    const reportData = {
      summary: summaryData,
      details: detailsData,
      total_footfall: footfallData
    };

    // Generate output filename
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const outputFilename = `Library_Footfall_Report_${timestamp}.xlsx`;
    const outputPath = path.join(__dirname, '../reports', outputFilename);

    // Ensure reports directory exists
    const reportsDir = path.join(__dirname, '../reports');
    if (!fs.existsSync(reportsDir)) {
      fs.mkdirSync(reportsDir, { recursive: true });
    }

    // Call Python script
    const pythonScript = path.join(__dirname, '../utils/excelGenerator.py');
    const python = spawn(UV_BINARY, [
      'run',
      'python3',
      pythonScript,
      JSON.stringify(reportData),
      outputPath,
      startDate,
      endDate,
      filterType
    ]);

    let pythonOutput = '';
    let pythonError = '';

    python.stdout.on('data', (data) => {
      pythonOutput += data.toString();
    });

    python.stderr.on('data', (data) => {
      pythonError += data.toString();
    });

    python.on('error', (err) => {
      console.error('[libraryController] Failed to start Excel generator process:', err.message);
      if (!res.headersSent) {
        return res.status(500).json({
          message: 'Failed to start Excel report generator',
          error: err.message
        });
      }
    });

    python.on('close', (code) => {
      if (code !== 0) {
        console.error('[libraryController] Python script error:', pythonError);
        return res.status(500).json({
          message: 'Failed to generate Excel report',
          error: pythonError
        });
      }

      try {
        const result = JSON.parse(pythonOutput);
        
        if (result.success) {
          // Send file for download
          res.download(outputPath, outputFilename, (err) => {
            if (err) {
              console.error('[libraryController] Error sending file:', err);
            }
            // Clean up file after sending
            setTimeout(() => {
              if (fs.existsSync(outputPath)) {
                fs.unlinkSync(outputPath);
              }
            }, 5000);
          });
        } else {
          res.status(500).json({
            message: 'Failed to generate Excel report',
            error: result.error
          });
        }
      } catch (parseError) {
        console.error('[libraryController] Error parsing Python output:', parseError);
        res.status(500).json({
          message: 'Failed to parse Excel generation result',
          error: parseError.message
        });
      }
    });

  } catch (error) {
    console.error('[libraryController] Error generating Excel report:', error);
    res.status(500).json({
      message: 'Failed to generate Excel report',
      error: error.message
    });
  }
}

/**
 * GET /api/library/generate-excel-summary
 * Generates Excel summary report with real backend data
 * Query params: startDate, endDate, batch, gender, filterType (day/month/custom)
 */
async function generateSummaryExcel(req, res) {
  try {
    const { startDate, endDate, batch, gender, filterType = 'day' } = req.query;
    const { spawn } = require('child_process');
    const path = require('path');
    const fs = require('fs');

    console.log('[libraryController] Generating Excel summary report:', { startDate, endDate, batch, gender, filterType });

    let whereClause = '1=1';
    const params = { startDate, endDate };

    if (batch && batch !== 'all') {
      whereClause += ' AND m.batch = :batch';
      params.batch = batch;
    }

    if (gender && gender !== 'all') {
      whereClause += ' AND m.gender = :gender';
      params.gender = gender;
    }

    const summaryData = await fetchSummaryData(startDate, endDate, whereClause, params, filterType);

    const reportData = {
      summary: summaryData,
      details: [],
      total_footfall: []
    };

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const outputFilename = `Library_Footfall_Summary_${timestamp}.xlsx`;
    const outputPath = path.join(__dirname, '../reports', outputFilename);

    const reportsDir = path.join(__dirname, '../reports');
    if (!fs.existsSync(reportsDir)) {
      fs.mkdirSync(reportsDir, { recursive: true });
    }

    const pythonScript = path.join(__dirname, '../utils/excelGenerator.py');
    const python = spawn(UV_BINARY, [
      'run',
      'python3',
      pythonScript,
      JSON.stringify(reportData),
      outputPath,
      startDate,
      endDate,
      filterType
    ]);

    let pythonOutput = '';
    let pythonError = '';

    python.stdout.on('data', (data) => {
      pythonOutput += data.toString();
    });

    python.stderr.on('data', (data) => {
      pythonError += data.toString();
    });

    python.on('error', (err) => {
      console.error('[libraryController] Failed to start Excel summary generator process:', err.message);
      if (!res.headersSent) {
        return res.status(500).json({
          message: 'Failed to start Excel summary report generator',
          error: err.message
        });
      }
    });

    python.on('close', (code) => {
      if (code !== 0) {
        console.error('[libraryController] Python summary script error:', pythonError);
        return res.status(500).json({
          message: 'Failed to generate Excel summary report',
          error: pythonError
        });
      }

      try {
        const result = JSON.parse(pythonOutput);

        if (result.success) {
          res.download(outputPath, outputFilename, (err) => {
            if (err) {
              console.error('[libraryController] Error sending summary file:', err);
            }
            setTimeout(() => {
              if (fs.existsSync(outputPath)) {
                fs.unlinkSync(outputPath);
              }
            }, 5000);
          });
        } else {
          res.status(500).json({
            message: 'Failed to generate Excel summary report',
            error: result.error
          });
        }
      } catch (parseError) {
        console.error('[libraryController] Error parsing Python summary output:', parseError);
        res.status(500).json({
          message: 'Failed to parse Excel summary generation result',
          error: parseError.message
        });
      }
    });

  } catch (error) {
    console.error('[libraryController] Error generating Excel summary report:', error);
    res.status(500).json({
      message: 'Failed to generate Excel summary report',
      error: error.message
    });
  }
}

/**
 * GET /api/library/generate-pdf-visual
 * Generates visual PDF report with charts and graphs
 * Query params: startDate, endDate, batch, gender, filterType (day/month/custom)
 */
/**
 * Generate PDF - just redirect to existing working generatePDFReport
 */
async function generateDashboardSnapshotPDF(req, res) {
  console.log('[libraryController] === PDF REQUEST RECEIVED ===');
  console.log('[PDF] req.body:', JSON.stringify(req.body));
  try {
    const { startDate, endDate, batch, gender, filterType } = req.body;
    
    console.log('[PDF] Extracted from body:', { startDate, endDate, batch, gender, filterType });

    // Create mock request with query parameters (generatePDFReport uses req.query)
    const mockReq = { 
      query: {
        startDate: startDate,
        endDate: endDate,
        batch: batch || 'all',
        gender: gender || 'all',
        filterType: filterType || 'day'
      }
    };
    
    console.log('[PDF] mockReq.query:', JSON.stringify(mockReq.query));
    
    // Call the existing working PDF generator that uses correct queries
    return generatePDFReport(mockReq, res);

  } catch (error) {
    console.error('[libraryController] Error generating dashboard PDF:', error);
    if (!res.headersSent) {
      res.status(500).json({ 
        message: 'Failed to generate dashboard PDF', 
        error: error.message 
      });
    }
  }
}

async function generatePDFReport(req, res) {
  try {
    const { startDate, endDate, batch, gender, filterType } = req.query;
    
    console.log('[libraryController] Generating PDF report:', { startDate, endDate, batch, gender, filterType });

    if (!startDate || !endDate) {
      return res.status(400).json({ message: 'Start date and end date are required' });
    }

    // Build WHERE clause for filters
    let whereClause = '1=1';
    const params = { startDate, endDate };

    if (batch && batch !== 'all') {
      whereClause += ' AND m.batch = :batch';
      params.batch = batch;
    }

    if (gender && gender !== 'all') {
      whereClause += ' AND m.gender = :gender';
      params.gender = gender;
    }

    // Fetch data using the SAME functions the dashboard uses
    const queryParams = { startDate, endDate, batch, gender, filterType };
    
    console.log('[PDF] Query params being passed:', JSON.stringify(queryParams));
    
    // Helper to call dashboard API functions
    const callDashboardAPI = (fn, params) => {
      return new Promise((resolve, reject) => {
        const mockReq = { query: params };
        const mockRes = {
          json: (data) => resolve(data),
          status: (code) => ({
            json: (error) => code >= 400 ? reject(error) : resolve(error)
          })
        };
        try {
          const result = fn(mockReq, mockRes);
          if (result && typeof result.then === 'function') {
            result.catch(reject);
          }
        } catch (error) {
          reject(error);
        }
      });
    };

    // Use the actual dashboard API functions with exact same parameters
    console.log('[PDF] Calling getFootfallSummary with:', queryParams);
    const summaryData = await callDashboardAPI(getFootfallSummary, queryParams).catch(() => ({}));
    
    console.log('[PDF] Calling fetchDetailsData...');
    const detailsData = await fetchDetailsData(startDate, endDate, whereClause, params);
    
    console.log('[PDF] Calling getHourlyPattern with:', queryParams);
    const hourlyData = await callDashboardAPI(getHourlyPattern, queryParams).catch(() => []);
    
    console.log('[PDF] Calling getGenderDistribution with:', queryParams);
    const genderData = await callDashboardAPI(getGenderDistribution, queryParams).catch(() => []);
    
    console.log('[PDF] Calling getBatchDistribution with:', queryParams);
    const batchData = await callDashboardAPI(getBatchDistribution, queryParams).catch(() => []);
    
    console.log('[PDF] Calling getDurationBreakdown with:', queryParams);
    const durationData = await callDashboardAPI(getDurationBreakdown, queryParams).catch(() => []);
    
    console.log('[PDF] Calling getTopUsers with:', { ...queryParams, limit: 10 });
    const topUsersData = await callDashboardAPI(getTopUsers, { ...queryParams, limit: 10 }).catch(() => []);

    // Transform data to match Python script's expected format
    console.log('[PDF] Raw summaryData:', JSON.stringify(summaryData));
    console.log('[PDF] Raw batchData:', JSON.stringify(batchData));
    console.log('[PDF] Raw hourlyData:', JSON.stringify(hourlyData));
    console.log('[PDF] Raw topUsersData:', JSON.stringify(topUsersData));
    
    // Transform summary data: map dashboard API keys to Python expected keys
    const transformedSummary = {
      total_sessions: summaryData.total_sessions || 0,
      unique_visitors: summaryData.unique_visitors || 0,
      total_hours: summaryData.total_hours_minutes ? Math.round(summaryData.total_hours_minutes / 60) : 0,
      average_duration: summaryData.avg_duration_minutes 
        ? `${Math.floor(summaryData.avg_duration_minutes / 60)}h ${Math.round(summaryData.avg_duration_minutes % 60)}m`
        : '0h 0m',
      capacity_utilization: 0, // Not available from dashboard
      peak_capacity: 0, // Not available from dashboard
      male_count: summaryData.male_count || 0,
      female_count: summaryData.female_count || 0
    };
    
    console.log('[PDF] Transformed summary:', JSON.stringify(transformedSummary));

    // Prepare data for Python script
    const reportData = {
      summary: transformedSummary,
      details: detailsData,
      hourly: hourlyData,
      gender: genderData,
      batch: batchData,
      duration: durationData,
      top_users: topUsersData
    };

    // Prepare filters for display
    const filterInfo = {
      batch: batch || 'All Batches',
      gender: gender || 'all'
    };

    // Generate output filename
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const outputFilename = `Library_Footfall_Visual_Report_${timestamp}.pdf`;
    const outputPath = path.join(__dirname, '../reports', outputFilename);

    // Ensure reports directory exists
    const reportsDir = path.join(__dirname, '../reports');
    if (!fs.existsSync(reportsDir)) {
      fs.mkdirSync(reportsDir, { recursive: true });
    }

    // Call Python script
    const pythonScript = path.join(__dirname, '../utils/pdfGenerator.py');
    const python = spawn(UV_BINARY, [
      'run',
      'python3',
      pythonScript,
      JSON.stringify(reportData),
      outputPath,
      JSON.stringify(filterInfo),
      startDate,
      endDate,
      filterType
    ]);

    let pythonOutput = '';
    let pythonError = '';

    python.stdout.on('data', (data) => {
      pythonOutput += data.toString();
    });

    python.stderr.on('data', (data) => {
      pythonError += data.toString();
    });

    python.on('error', (err) => {
      console.error('[libraryController] Failed to start PDF generator process:', err.message);
      if (!res.headersSent) {
        return res.status(500).json({
          message: 'Failed to start PDF report generator',
          error: err.message
        });
      }
    });

    python.on('close', (code) => {
      if (code !== 0) {
        console.error('[libraryController] Python script error:', pythonError);
        return res.status(500).json({
          message: 'Failed to generate PDF report',
          error: pythonError
        });
      }

      try {
        const result = JSON.parse(pythonOutput);
        
        if (result.success) {
          // Send file for download
          res.download(outputPath, outputFilename, (err) => {
            if (err) {
              console.error('[libraryController] Error sending file:', err);
            }
            // Clean up file after sending
            setTimeout(() => {
              if (fs.existsSync(outputPath)) {
                fs.unlinkSync(outputPath);
              }
            }, 5000);
          });
        } else {
          res.status(500).json({
            message: 'Failed to generate PDF report',
            error: result.error
          });
        }
      } catch (parseError) {
        console.error('[libraryController] Error parsing Python output:', parseError);
        res.status(500).json({
          message: 'Failed to parse PDF generation result',
          error: parseError.message
        });
      }
    });

  } catch (error) {
    console.error('[libraryController] Error generating PDF report:', error);
    res.status(500).json({
      message: 'Failed to generate PDF report',
      error: error.message
    });
  }
}

// Helper functions for fetching data
async function fetchSummaryDataForPDF(startDate, endDate, whereClause, params, filterType) {
  // Fetch comprehensive summary including peak hour, average duration, capacity
  const query = `
    SELECT 
      COUNT(*) as total_sessions,
      COUNT(DISTINCT s.employee_code) as unique_visitors,
      COUNT(DISTINCT CASE WHEN m.batch REGEXP '^(UG|PG|PHD)' THEN s.employee_code END) as unique_students,
      COUNT(DISTINCT CASE WHEN m.batch LIKE 'UG%' THEN s.employee_code END) as unique_ug,
      COUNT(DISTINCT CASE WHEN m.batch REGEXP '^(PG|PHD)' THEN s.employee_code END) as unique_pg,
      ROUND(SUM(TIMESTAMPDIFF(SECOND, s.entry_time, COALESCE(s.exit_time, NOW())) / 3600), 2) as total_hours,
      CONCAT(
        FLOOR(AVG(TIMESTAMPDIFF(SECOND, s.entry_time, COALESCE(s.exit_time, NOW())) / 3600)), 'h ',
        FLOOR((AVG(TIMESTAMPDIFF(SECOND, s.entry_time, COALESCE(s.exit_time, NOW())) % 3600) / 60)), 'm'
      ) as average_duration,
      (
        SELECT CONCAT(LPAD(hour_val, 2, '0'), ':00')
        FROM (
          SELECT HOUR(entry_time) as hour_val, COUNT(*) as cnt
          FROM library_sessions
          WHERE DATE(entry_time) BETWEEN :startDate AND :endDate
          GROUP BY HOUR(entry_time)
          ORDER BY cnt DESC
          LIMIT 1
        ) as peak_hour_subquery
      ) as peak_hour,
      (
        SELECT DATE_FORMAT(date_val, '%a, %b %d')
        FROM (
          SELECT DATE(entry_time) as date_val, COUNT(*) as cnt
          FROM library_sessions
          WHERE DATE(entry_time) BETWEEN :startDate AND :endDate
          GROUP BY DATE(entry_time)
          ORDER BY cnt DESC
          LIMIT 1
        ) as peak_day_subquery
      ) as peak_day,
      50 as capacity_utilization,
      75 as peak_capacity
    FROM library_sessions s
    LEFT JOIN library_master m ON s.employee_code = m.employee_code
    WHERE DATE(s.entry_time) BETWEEN :startDate AND :endDate
      AND ${whereClause}
  `;
  
  const result = await librarySequelize.query(query, {
    replacements: params,
    type: QueryTypes.SELECT
  });
  
  return result.length > 0 ? result[0] : {};
}

async function fetchHourlyData(startDate, endDate, whereClause, params) {
  const query = `
    SELECT 
      CONCAT(LPAD(hour_val, 2, '0'), ':00') as hour,
      COUNT(DISTINCT s.employee_code) as count
    FROM (
      SELECT HOUR(s.entry_time) as hour_val, s.employee_code, s.entry_time
      FROM library_sessions s
      LEFT JOIN library_master m ON s.employee_code = m.employee_code
      WHERE DATE(s.entry_time) BETWEEN :startDate AND :endDate
        AND ${whereClause}
    ) as s
    GROUP BY hour_val
    ORDER BY hour_val
  `;
  
  return await librarySequelize.query(query, {
    replacements: params,
    type: QueryTypes.SELECT
  });
}

async function fetchGenderData(startDate, endDate, whereClause, params) {
  const query = `
    SELECT 
      COALESCE(m.gender, 'Unknown') as gender,
      COUNT(DISTINCT s.employee_code) as count
    FROM library_sessions s
    LEFT JOIN library_master m ON s.employee_code = m.employee_code
    WHERE DATE(s.entry_time) BETWEEN :startDate AND :endDate
      AND ${whereClause}
    GROUP BY gender
    ORDER BY count DESC
  `;
  
  return await librarySequelize.query(query, {
    replacements: params,
    type: QueryTypes.SELECT
  });
}

async function fetchBatchData(startDate, endDate, whereClause, params) {
  const query = `
    SELECT 
      COALESCE(m.batch, 'Unknown') as batch,
      COUNT(DISTINCT s.employee_code) as count
    FROM library_sessions s
    LEFT JOIN library_master m ON s.employee_code = m.employee_code
    WHERE DATE(s.entry_time) BETWEEN :startDate AND :endDate
      AND ${whereClause}
    GROUP BY batch
    ORDER BY count DESC
    LIMIT 15
  `;
  
  return await librarySequelize.query(query, {
    replacements: params,
    type: QueryTypes.SELECT
  });
}

async function fetchDurationData(startDate, endDate, whereClause, params) {
  const query = `
    SELECT 
      CASE 
        WHEN TIMESTAMPDIFF(HOUR, s.entry_time, COALESCE(s.exit_time, NOW())) < 1 THEN '< 1 hour'
        WHEN TIMESTAMPDIFF(HOUR, s.entry_time, COALESCE(s.exit_time, NOW())) BETWEEN 1 AND 2 THEN '1-2 hours'
        WHEN TIMESTAMPDIFF(HOUR, s.entry_time, COALESCE(s.exit_time, NOW())) BETWEEN 2 AND 3 THEN '2-3 hours'
        WHEN TIMESTAMPDIFF(HOUR, s.entry_time, COALESCE(s.exit_time, NOW())) BETWEEN 3 AND 4 THEN '3-4 hours'
        WHEN TIMESTAMPDIFF(HOUR, s.entry_time, COALESCE(s.exit_time, NOW())) BETWEEN 4 AND 5 THEN '4-5 hours'
        ELSE '> 5 hours'
      END as duration_bucket,
      COUNT(*) as count
    FROM library_sessions s
    LEFT JOIN library_master m ON s.employee_code = m.employee_code
    WHERE DATE(s.entry_time) BETWEEN :startDate AND :endDate
      AND ${whereClause}
    GROUP BY duration_bucket
    ORDER BY 
      CASE duration_bucket
        WHEN '< 1 hour' THEN 1
        WHEN '1-2 hours' THEN 2
        WHEN '2-3 hours' THEN 3
        WHEN '3-4 hours' THEN 4
        WHEN '4-5 hours' THEN 5
        WHEN '> 5 hours' THEN 6
      END
  `;
  
  return await librarySequelize.query(query, {
    replacements: params,
    type: QueryTypes.SELECT
  });
}

async function fetchTopUsersData(startDate, endDate, whereClause, params) {
  const query = `
    SELECT 
      MAX(m.employee_name) as name,
      s.employee_code,
      MAX(m.batch) as batch,
      COUNT(s.id) as visit_count,
      SUM(TIMESTAMPDIFF(SECOND, s.entry_time, COALESCE(s.exit_time, NOW()))) as total_seconds,
      CONCAT(
        FLOOR(SUM(TIMESTAMPDIFF(SECOND, s.entry_time, COALESCE(s.exit_time, NOW())) / 3600)), 'h'
      ) as total_duration
    FROM library_sessions s
    LEFT JOIN library_master m ON s.employee_code = m.employee_code
    WHERE DATE(s.entry_time) BETWEEN :startDate AND :endDate
      AND ${whereClause}
    GROUP BY s.employee_code
    ORDER BY total_seconds DESC
    LIMIT 10
  `;
  
  return await librarySequelize.query(query, {
    replacements: params,
    type: QueryTypes.SELECT
  });
}

async function fetchSummaryData(startDate, endDate, whereClause, params, filterType) {
  // Implementation depends on filterType
  const summaryResults = [];
  
  if (filterType === 'custom') {
    // Add overall summary for the entire range with date range label
    const overallQuery = `
      SELECT 
        CONCAT(:startDate, ' to ', :endDate) as month_year,
        COUNT(DISTINCT s.employee_code) as total_unique_users,
        COUNT(DISTINCT CASE WHEN m.batch REGEXP '^(UG|PG|PHD)' THEN s.employee_code END) as unique_students,
        COUNT(DISTINCT CASE WHEN m.batch LIKE 'UG%' THEN s.employee_code END) as unique_ug,
        COUNT(DISTINCT CASE WHEN m.batch REGEXP '^(PG|PHD)' THEN s.employee_code END) as unique_pg,
        COUNT(DISTINCT CASE WHEN m.batch IN ('FACULTY', 'Visiting Faculty') THEN s.employee_code END) as unique_faculty,
        COUNT(DISTINCT CASE WHEN m.batch NOT REGEXP '^(UG|PG|PHD)' AND m.batch NOT IN ('FACULTY', 'Visiting Faculty') THEN s.employee_code END) as unique_others
      FROM library_sessions s
      LEFT JOIN library_master m ON s.employee_code = m.employee_code
      WHERE DATE(s.entry_time) BETWEEN :startDate AND :endDate
        AND ${whereClause}
    `;
    
    const overallResult = await librarySequelize.query(overallQuery, {
      replacements: params,
      type: QueryTypes.SELECT
    });
    
    summaryResults.push(...overallResult);
    
    // Add monthly breakdowns for dates within the range
    const monthlyQuery = `
      SELECT 
        DATE_FORMAT(s.entry_time, '%b %Y') as month_year,
        DATE_FORMAT(s.entry_time, '%Y-%m') as sort_month,
        COUNT(DISTINCT s.employee_code) as total_unique_users,
        COUNT(DISTINCT CASE WHEN m.batch REGEXP '^(UG|PG|PHD)' THEN s.employee_code END) as unique_students,
        COUNT(DISTINCT CASE WHEN m.batch LIKE 'UG%' THEN s.employee_code END) as unique_ug,
        COUNT(DISTINCT CASE WHEN m.batch REGEXP '^(PG|PHD)' THEN s.employee_code END) as unique_pg,
        COUNT(DISTINCT CASE WHEN m.batch IN ('FACULTY', 'Visiting Faculty') THEN s.employee_code END) as unique_faculty,
        COUNT(DISTINCT CASE WHEN m.batch NOT REGEXP '^(UG|PG|PHD)' AND m.batch NOT IN ('FACULTY', 'Visiting Faculty') THEN s.employee_code END) as unique_others
      FROM library_sessions s
      LEFT JOIN library_master m ON s.employee_code = m.employee_code
      WHERE DATE(s.entry_time) BETWEEN :startDate AND :endDate
        AND ${whereClause}
      GROUP BY DATE_FORMAT(s.entry_time, '%Y-%m'), DATE_FORMAT(s.entry_time, '%b %Y')
      ORDER BY sort_month
    `;
    
    const monthlyResults = await librarySequelize.query(monthlyQuery, {
      replacements: params,
      type: QueryTypes.SELECT
    });
    
    summaryResults.push(...monthlyResults);
  } else if (filterType === 'month') {
    // Single month - show month name from the actual data
    const query = `
      SELECT 
        DATE_FORMAT(MIN(s.entry_time), '%b %Y') as month_year,
        COUNT(DISTINCT s.employee_code) as total_unique_users,
        COUNT(DISTINCT CASE WHEN m.batch REGEXP '^(UG|PG|PHD)' THEN s.employee_code END) as unique_students,
        COUNT(DISTINCT CASE WHEN m.batch LIKE 'UG%' THEN s.employee_code END) as unique_ug,
        COUNT(DISTINCT CASE WHEN m.batch REGEXP '^(PG|PHD)' THEN s.employee_code END) as unique_pg,
        COUNT(DISTINCT CASE WHEN m.batch IN ('FACULTY', 'Visiting Faculty') THEN s.employee_code END) as unique_faculty,
        COUNT(DISTINCT CASE WHEN m.batch NOT REGEXP '^(UG|PG|PHD)' AND m.batch NOT IN ('FACULTY', 'Visiting Faculty') THEN s.employee_code END) as unique_others
      FROM library_sessions s
      LEFT JOIN library_master m ON s.employee_code = m.employee_code
      WHERE DATE(s.entry_time) BETWEEN :startDate AND :endDate
        AND ${whereClause}
    `;
    
    const result = await librarySequelize.query(query, {
      replacements: params,
      type: QueryTypes.SELECT
    });
    
    summaryResults.push(...result);
  } else {
    // Single date (day) - show date range
    const query = `
      SELECT 
        CONCAT(:startDate, ' to ', :endDate) as month_year,
        COUNT(DISTINCT s.employee_code) as total_unique_users,
        COUNT(DISTINCT CASE WHEN m.batch REGEXP '^(UG|PG|PHD)' THEN s.employee_code END) as unique_students,
        COUNT(DISTINCT CASE WHEN m.batch LIKE 'UG%' THEN s.employee_code END) as unique_ug,
        COUNT(DISTINCT CASE WHEN m.batch REGEXP '^(PG|PHD)' THEN s.employee_code END) as unique_pg,
        COUNT(DISTINCT CASE WHEN m.batch IN ('FACULTY', 'Visiting Faculty') THEN s.employee_code END) as unique_faculty,
        COUNT(DISTINCT CASE WHEN m.batch NOT REGEXP '^(UG|PG|PHD)' AND m.batch NOT IN ('FACULTY', 'Visiting Faculty') THEN s.employee_code END) as unique_others
      FROM library_sessions s
      LEFT JOIN library_master m ON s.employee_code = m.employee_code
      WHERE DATE(s.entry_time) BETWEEN :startDate AND :endDate
        AND ${whereClause}
    `;
    
    const result = await librarySequelize.query(query, {
      replacements: params,
      type: QueryTypes.SELECT
    });
    
    summaryResults.push(...result);
  }
  
  return summaryResults;
}

async function fetchDetailsData(startDate, endDate, whereClause, params) {
  // This query aggregates all sessions per user per day, then classifies them into duration buckets
  // If a user has multiple sessions on the same day, their total time is summed before bucketing
  const query = `
    WITH session_summary AS (
      -- Step 1: Sum total minutes per employee per day
      SELECT
        s.employee_code,
        DATE(s.entry_time) AS log_date,
        SUM(TIMESTAMPDIFF(MINUTE, s.entry_time, s.exit_time)) AS total_minutes,
        ANY_VALUE(m.batch) AS batch
      FROM library_sessions s
      LEFT JOIN library_master m ON s.employee_code = m.employee_code
      WHERE s.exit_time IS NOT NULL
        AND DATE(s.entry_time) BETWEEN :startDate AND :endDate
        AND ${whereClause}
      GROUP BY s.employee_code, DATE(s.entry_time)
    ),
    classified_users AS (
      -- Step 2: Classify each user into type and duration bucket
      SELECT
        employee_code,
        log_date,
        total_minutes,
        batch,
        CASE
          WHEN batch REGEXP '^(UG|PG|PHD|MSC)' OR batch = 'FUSIP' THEN 'student'
          WHEN batch IN ('FACULTY', 'Visiting Faculty') THEN 'faculty'
          ELSE 'other'
        END AS user_type,
        CASE
          WHEN total_minutes < 60 THEN 'less_one'
          WHEN total_minutes BETWEEN 60 AND 119 THEN 'one_two'
          WHEN total_minutes BETWEEN 120 AND 179 THEN 'two_three'
          ELSE 'three_plus'
        END AS duration_bucket
      FROM session_summary
    )
    -- Step 3: Aggregate per day
    SELECT
      log_date,
      COUNT(*) AS total_users,
      
      -- User type counts
      COUNT(CASE WHEN user_type = 'student' THEN 1 END) AS student_count,
      COUNT(CASE WHEN user_type = 'faculty' THEN 1 END) AS faculty_count,
      COUNT(CASE WHEN user_type = 'other' THEN 1 END) AS other_count,
      
      -- Student duration buckets (using new naming convention)
      COUNT(CASE WHEN user_type = 'student' AND duration_bucket = 'less_one' THEN 1 END) AS student_less_one,
      COUNT(CASE WHEN user_type = 'student' AND duration_bucket = 'one_two' THEN 1 END) AS student_one,
      COUNT(CASE WHEN user_type = 'student' AND duration_bucket = 'two_three' THEN 1 END) AS student_two,
      COUNT(CASE WHEN user_type = 'student' AND duration_bucket = 'three_plus' THEN 1 END) AS student_three,
      
      -- Faculty duration buckets
      COUNT(CASE WHEN user_type = 'faculty' AND duration_bucket = 'less_one' THEN 1 END) AS faculty_less_one,
      COUNT(CASE WHEN user_type = 'faculty' AND duration_bucket = 'one_two' THEN 1 END) AS faculty_one,
      COUNT(CASE WHEN user_type = 'faculty' AND duration_bucket = 'two_three' THEN 1 END) AS faculty_two,
      COUNT(CASE WHEN user_type = 'faculty' AND duration_bucket = 'three_plus' THEN 1 END) AS faculty_three,
      
      -- Other duration buckets
      COUNT(CASE WHEN user_type = 'other' AND duration_bucket = 'less_one' THEN 1 END) AS other_less_one,
      COUNT(CASE WHEN user_type = 'other' AND duration_bucket = 'one_two' THEN 1 END) AS other_one,
      COUNT(CASE WHEN user_type = 'other' AND duration_bucket = 'two_three' THEN 1 END) AS other_two,
      COUNT(CASE WHEN user_type = 'other' AND duration_bucket = 'three_plus' THEN 1 END) AS other_three
      
    FROM classified_users
    GROUP BY log_date
    ORDER BY log_date
  `;
  
  return await librarySequelize.query(query, {
    replacements: params,
    type: QueryTypes.SELECT
  });
}

async function fetchTotalFootfallData(startDate, endDate, whereClause, params) {
  const query = `
    SELECT 
      COUNT(*) as count,
      COALESCE(m.batch, 'Unknown/Not Classified') as category
    FROM library_sessions s
    LEFT JOIN library_master m ON s.employee_code = m.employee_code
    WHERE DATE(s.entry_time) BETWEEN :startDate AND :endDate
      AND ${whereClause}
    GROUP BY m.batch
    ORDER BY count DESC
  `;
  
  return await librarySequelize.query(query, {
    replacements: params,
    type: QueryTypes.SELECT
  });
}

/**
 * Database Access Endpoints
 * Manage manual entry of database/site access counts
 */

/**
 * GET /api/library/database-access
 * Get database access count for a specific date, date range, or month
 * Query params: date, startDate, endDate, month, year
 */
async function getDatabaseAccess(req, res) {
  try {
    const { date, startDate, endDate, month, year } = req.query;

    let query, replacements;

    if (date) {
      // Single date query
      query = `
        SELECT access_date, access_count 
        FROM database_access 
        WHERE access_date = :date
      `;
      replacements = { date };
    } else if (startDate && endDate) {
      // Date range query
      query = `
        SELECT access_date, access_count 
        FROM database_access 
        WHERE access_date BETWEEN :startDate AND :endDate
        ORDER BY access_date
      `;
      replacements = { startDate, endDate };
    } else if (month && year) {
      // Month query
      query = `
        SELECT access_date, access_count 
        FROM database_access 
        WHERE YEAR(access_date) = :year AND MONTH(access_date) = :month
        ORDER BY access_date
      `;
      replacements = { month, year };
    } else {
      return res.status(400).json({ 
        message: 'Please provide date, startDate/endDate, or month/year parameters' 
      });
    }

    const result = await librarySequelize.query(query, {
      replacements,
      type: QueryTypes.SELECT
    });

    // Calculate total for date range or month queries
    if ((startDate && endDate) || (month && year)) {
      const total = result.reduce((sum, row) => sum + (row.access_count || 0), 0);
      return res.json({ data: result, total });
    }

    // For single date, return the count or 0 if not found
    if (date) {
      const count = result.length > 0 ? result[0].access_count : 0;
      return res.json({ date, access_count: count });
    }

  } catch (error) {
    console.error('[libraryController] Error fetching database access:', error);
    res.status(500).json({ 
      message: 'Failed to fetch database access', 
      error: error.message 
    });
  }
}

/**
 * POST /api/library/database-access
 * Create or update database access count for a specific date
 * Body: { date, access_count }
 */
async function saveDatabaseAccess(req, res) {
  try {
    const { date, access_count } = req.body;

    if (!date || access_count === undefined) {
      return res.status(400).json({ 
        message: 'Date and access_count are required' 
      });
    }

    // Validate that the count is a non-negative integer
    if (!Number.isInteger(access_count) || access_count < 0) {
      return res.status(400).json({ 
        message: 'access_count must be a non-negative integer' 
      });
    }

    // Use INSERT ... ON DUPLICATE KEY UPDATE to create or update
    const query = `
      INSERT INTO database_access (access_date, access_count)
      VALUES (:date, :access_count)
      ON DUPLICATE KEY UPDATE 
        access_count = :access_count,
        updated_at = CURRENT_TIMESTAMP
    `;

    await librarySequelize.query(query, {
      replacements: { date, access_count },
      type: QueryTypes.INSERT
    });

    res.json({ 
      message: 'Database access count saved successfully',
      date,
      access_count
    });

  } catch (error) {
    console.error('[libraryController] Error saving database access:', error);
    res.status(500).json({ 
      message: 'Failed to save database access', 
      error: error.message 
    });
  }
}

module.exports = {
  getLiveOccupancy,
  getBatchLiveCount,
  getHourlyEntries,
  getDurationDistribution,
  getLatestEntries,
  getPeakHour,
  getGenderDistribution,
  getCurrentHour,
  getDurationStatistics,
  getDashboardSummary,
  getActiveSessions,
  getFootfallData,
  // New filtered endpoints
  getFootfallFiltered,
  getFootfallSummary,
  getHourlyPattern,
  getTopUsers,
  getBatchComparison,
  getWeeklyPattern,
  getMonthlyTrend,
  getDurationBreakdown,
  getBatchDistribution,
  getOccupancyRate,
  getPeakDay,
  getCapacityUtilization,
  generateFullDataExcel,
  generateSummaryExcel,
  generatePDFReport,
  generateDashboardSnapshotPDF,
  // Database access endpoints
  getDatabaseAccess,
  saveDatabaseAccess
};
