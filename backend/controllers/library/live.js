// controllers/library/live.js — "right now" endpoints, read from the v_* views
const { select, fail, num } = require('./common');
const { istDateString } = require('../../utils/istDate');

// GET /api/library/occupancy/live
async function getLiveOccupancy(req, res) {
  try {
    const [row] = await select('SELECT * FROM v_today_footfall LIMIT 1');
    if (!row) {
      return res.json({
        currently_active: 0,
        total_sessions: 0,
        unique_visitors: 0,
        avg_duration_minutes: '0.00',
        max_duration_minutes: 0,
        visit_date: istDateString(),
        last_updated: new Date().toISOString(),
        message: 'No activity recorded today yet',
      });
    }
    return res.json({
      currently_active: num(row.currently_active),
      total_sessions: num(row.total_sessions),
      unique_visitors: num(row.unique_visitors),
      // kept as a 2-decimal string, as the existing pages expect
      avg_duration_minutes: num(row.avg_duration_minutes).toFixed(2),
      max_duration_minutes: num(row.max_duration_minutes),
      visit_date: row.visit_date || istDateString(),
      last_updated: new Date().toISOString(),
    });
  } catch (error) {
    return fail(res, 'Failed to fetch live occupancy', error, { currently_active: 0 });
  }
}

// GET /api/library/batch-wise-count
async function getBatchLiveCount(req, res) {
  try {
    res.json(await select('SELECT * FROM v_batch_live_count ORDER BY total_count DESC'));
  } catch (error) {
    fail(res, 'Failed to fetch batch count', error, { data: [] });
  }
}

// GET /api/library/hourly-entries
async function getHourlyEntries(req, res) {
  try {
    res.json(await select('SELECT * FROM v_hourly_entries_today ORDER BY hour'));
  } catch (error) {
    fail(res, 'Failed to fetch hourly entries', error, { data: [] });
  }
}

// GET /api/library/duration-distribution
async function getDurationDistribution(req, res) {
  try {
    res.json(await select('SELECT * FROM v_duration_distribution ORDER BY bucket_order'));
  } catch (error) {
    fail(res, 'Failed to fetch duration distribution', error, { data: [] });
  }
}

// GET /api/library/latest-entries — everyone currently inside, newest first
async function getLatestEntries(req, res) {
  try {
    res.json(
      await select(
        `SELECT *, to_char(entry_time, 'HH12:MI AM') AS entry_time_formatted
           FROM v_active_sessions
          ORDER BY entry_time DESC`,
      ),
    );
  } catch (error) {
    fail(res, 'Failed to fetch active sessions', error, { data: [] });
  }
}

// GET /api/library/peak-hour
async function getPeakHour(req, res) {
  try {
    const [row] = await select('SELECT * FROM v_peak_hour_today LIMIT 1');
    if (!row) return res.json({ peak_hour: 0, peak_count: 0, peak_time: 'N/A', message: 'No data available yet' });
    return res.json(row);
  } catch (error) {
    return fail(res, 'Failed to fetch peak hour', error, { peak_count: 0 });
  }
}

// GET /api/library/gender-distribution
async function getGenderDistribution(req, res) {
  try {
    res.json(await select('SELECT * FROM v_gender_distribution'));
  } catch (error) {
    fail(res, 'Failed to fetch gender distribution', error, { data: [] });
  }
}

// GET /api/library/current-hour
async function getCurrentHour(req, res) {
  try {
    const [row] = await select('SELECT * FROM v_current_hour_entries LIMIT 1');
    res.json(row || { current_hour_count: 0, current_hour: new Date().getHours(), hour_label: 'N/A' });
  } catch (error) {
    fail(res, 'Failed to fetch current hour', error, { current_hour_count: 0 });
  }
}

// GET /api/library/duration-statistics
async function getDurationStatistics(req, res) {
  try {
    const [row] = await select('SELECT * FROM v_duration_statistics LIMIT 1');
    if (!row || !row.total_tracked) {
      return res.json({
        avg_duration_formatted: '0.0',
        avg_duration_minutes: 0,
        most_common_duration: 'N/A',
        max_duration_minutes: 0,
        max_duration_formatted: '0.0',
        total_tracked: 0,
      });
    }
    return res.json(row);
  } catch (error) {
    return fail(res, 'Failed to fetch duration statistics', error);
  }
}

// GET /api/library/dashboard-summary
async function getDashboardSummary(req, res) {
  try {
    const [row] = await select('SELECT * FROM v_dashboard_summary LIMIT 1');
    res.json({
      live_count: num(row?.live_count),
      unique_visitors: num(row?.unique_visitors),
      total_sessions: num(row?.total_sessions),
      avg_duration_minutes: num(row?.avg_duration_minutes),
      current_hour_count: num(row?.current_hour_count),
      peak_count: num(row?.peak_count),
      peak_time: row?.peak_time || 'N/A',
      male_count: num(row?.male_count),
      female_count: num(row?.female_count),
      last_updated: (row?.last_updated || new Date()).toISOString(),
    });
  } catch (error) {
    fail(res, 'Failed to fetch dashboard summary', error);
  }
}

// Legacy aliases
const getActiveSessions = (req, res) => getLatestEntries(req, res);
const getFootfallData = (req, res) => getDashboardSummary(req, res);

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
};
