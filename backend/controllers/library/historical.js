// controllers/library/historical.js — filtered / date-range footfall endpoints
const { select, fail, num, LIBRARY_CAPACITY } = require('./common');
const { istDateString } = require('../../utils/istDate');

// Minutes of a visit: stored duration, or (for people still inside) time so far
const DUR = 'COALESCE(s.duration_minutes, minutes_between(s.entry_time, COALESCE(s.exit_time, LOCALTIMESTAMP)))';

/**
 * WHERE clause + named replacements for the common filters.
 * Values are always bound as replacements, never concatenated.
 */
function buildFilters(query, { batch = true, gender = true, alias = 's' } = {}) {
  const parts = ['1=1'];
  const params = {};
  if (query.startDate) {
    parts.push(`CAST(${alias}.entry_time AS date) >= CAST(:startDate AS date)`);
    params.startDate = query.startDate;
  }
  if (query.endDate) {
    parts.push(`CAST(${alias}.entry_time AS date) <= CAST(:endDate AS date)`);
    params.endDate = query.endDate;
  }
  if (batch && query.batch && query.batch !== 'all') {
    parts.push('m.batch = :batch');
    params.batch = query.batch;
  }
  if (gender && query.gender && query.gender !== 'all') {
    parts.push('m.gender = :gender');
    params.gender = query.gender;
  }
  return { where: parts.join(' AND '), params };
}

const FROM = 'FROM library_sessions s LEFT JOIN library_master m ON s.employee_code = m.employee_code';

// GET /api/library/footfall-filtered — one row per day, newest first
async function getFootfallFiltered(req, res) {
  try {
    const { where, params } = buildFilters(req.query);
    const rows = await select(
      `SELECT CAST(s.entry_time AS date) AS date,
              COUNT(DISTINCT s.employee_code) AS unique_visitors,
              COUNT(*) AS total_sessions,
              ROUND(AVG(${DUR}), 2) AS avg_duration_minutes,
              SUM(${DUR}) AS total_hours_minutes,
              MAX(${DUR}) AS max_duration_minutes,
              COUNT(DISTINCT CASE WHEN m.gender = 'Male' THEN s.employee_code END) AS male_count,
              COUNT(DISTINCT CASE WHEN m.gender = 'Female' THEN s.employee_code END) AS female_count
         ${FROM}
        WHERE ${where}
        GROUP BY 1
        ORDER BY date DESC`,
      params,
    );
    res.json(rows);
  } catch (error) {
    fail(res, 'Failed to fetch filtered footfall data', error, { data: [] });
  }
}

async function querySummary(query) {
  const { where, params } = buildFilters(query);
  const [row] = await select(
    `SELECT COUNT(DISTINCT s.employee_code) AS unique_visitors,
            COUNT(*) AS total_sessions,
            ROUND(AVG(${DUR}), 2) AS avg_duration_minutes,
            SUM(${DUR}) AS total_hours_minutes,
            MAX(${DUR}) AS max_duration_minutes,
            COUNT(DISTINCT CASE WHEN m.gender = 'Male' THEN s.employee_code END) AS male_count,
            COUNT(DISTINCT CASE WHEN m.gender = 'Female' THEN s.employee_code END) AS female_count
       ${FROM}
      WHERE ${where}`,
    params,
  );
  return {
    unique_visitors: num(row?.unique_visitors),
    total_sessions: num(row?.total_sessions),
    avg_duration_minutes: num(row?.avg_duration_minutes),
    total_hours_minutes: num(row?.total_hours_minutes),
    max_duration_minutes: num(row?.max_duration_minutes),
    male_count: num(row?.male_count),
    female_count: num(row?.female_count),
  };
}

// GET /api/library/footfall-summary — whole range; a person is counted once
async function getFootfallSummary(req, res) {
  try {
    res.json(await querySummary(req.query));
  } catch (error) {
    fail(res, 'Failed to fetch footfall summary', error);
  }
}

// GET /api/library/hourly-pattern?date= — 24 rows, entries and exits per hour
async function getHourlyPattern(req, res) {
  try {
    const params = { date: req.query.date || istDateString() };
    const extra = [];
    if (req.query.batch && req.query.batch !== 'all') {
      extra.push('m.batch = :batch');
      params.batch = req.query.batch;
    }
    if (req.query.gender && req.query.gender !== 'all') {
      extra.push('m.gender = :gender');
      params.gender = req.query.gender;
    }
    const filter = extra.length ? ` AND ${extra.join(' AND ')}` : '';
    const rows = await select(
      `SELECT h.hour,
              COALESCE(en.entry_count, 0) AS entries,
              COALESCE(ex.exit_count, 0) AS exits,
              hour_label(h.hour) AS hour_label
         FROM generate_series(0, 23) AS h(hour)
         LEFT JOIN (
           SELECT extract(hour FROM e.log_date)::int AS hour, COUNT(*) AS entry_count
             FROM library_entry_logs e
             LEFT JOIN library_master m ON e.employee_code = m.employee_code
            WHERE CAST(e.log_date AS date) = CAST(:date AS date)${filter}
            GROUP BY 1) en ON en.hour = h.hour
         LEFT JOIN (
           SELECT extract(hour FROM x.log_date)::int AS hour, COUNT(*) AS exit_count
             FROM library_exit_logs x
             LEFT JOIN library_master m ON x.employee_code = m.employee_code
            WHERE CAST(x.log_date AS date) = CAST(:date AS date)${filter}
            GROUP BY 1) ex ON ex.hour = h.hour
        ORDER BY h.hour`,
      params,
    );
    res.json(rows);
  } catch (error) {
    fail(res, 'Failed to fetch hourly pattern', error, { data: [] });
  }
}

const clampLimit = (v, def = 10) => Math.min(Math.max(parseInt(v, 10) || def, 1), 100);

async function queryTopUsers(query, limit) {
  const { where, params } = buildFilters(query);
  return select(
    `SELECT s.employee_code,
            m.employee_name AS name,
            m.student_no AS roll_no,
            m.batch,
            m.gender,
            COUNT(*) AS total_visits,
            SUM(${DUR}) AS total_duration_minutes,
            floor(SUM(${DUR}) / 60)::int || 'h ' || mod(SUM(${DUR}), 60)::int || 'm' AS duration,
            ROUND(AVG(${DUR}), 2) AS avg_duration_per_visit
       ${FROM}
      WHERE ${where}
      GROUP BY s.employee_code, m.employee_name, m.student_no, m.batch, m.gender
      ORDER BY total_duration_minutes DESC, s.employee_code
      LIMIT :limit`,
    { ...params, limit },
  );
}

// GET /api/library/top-users
async function getTopUsers(req, res) {
  try {
    res.json(await queryTopUsers(req.query, clampLimit(req.query.limit)));
  } catch (error) {
    fail(res, 'Failed to fetch top users', error, { data: [] });
  }
}

// GET /api/library/batch-comparison?startDate&endDate&compareStartDate&compareEndDate
async function getBatchComparison(req, res) {
  try {
    const cur = buildFilters({ startDate: req.query.startDate, endDate: req.query.endDate }, { batch: false, gender: false });
    const prevQuery = { startDate: req.query.compareStartDate, endDate: req.query.compareEndDate };
    const prev = buildFilters(prevQuery, { batch: false, gender: false });
    // rename the previous period's placeholders so both sets can be bound together
    const prevWhere = prev.where.replace(':startDate', ':prevStart').replace(':endDate', ':prevEnd');
    const rows = await select(
      `WITH cur AS (
         SELECT m.batch, COUNT(*) AS session_count, COUNT(DISTINCT s.employee_code) AS unique_students,
                ROUND(AVG(COALESCE(s.duration_minutes, 0)), 2) AS avg_duration
           ${FROM} WHERE ${cur.where} GROUP BY m.batch),
       prev AS (
         SELECT m.batch, COUNT(*) AS session_count, COUNT(DISTINCT s.employee_code) AS unique_students,
                ROUND(AVG(COALESCE(s.duration_minutes, 0)), 2) AS avg_duration
           ${FROM} WHERE ${prevWhere} GROUP BY m.batch)
       SELECT COALESCE(cur.batch, prev.batch) AS batch,
              COALESCE(cur.session_count, 0) AS current_count,
              COALESCE(prev.session_count, 0) AS previous_count,
              COALESCE(cur.unique_students, 0) AS current_unique,
              COALESCE(prev.unique_students, 0) AS previous_unique,
              COALESCE(cur.avg_duration, 0) AS current_avg_duration,
              COALESCE(prev.avg_duration, 0) AS previous_avg_duration
         FROM cur LEFT JOIN prev ON cur.batch IS NOT DISTINCT FROM prev.batch
        ORDER BY current_count DESC`,
      {
        ...cur.params,
        ...(prevQuery.startDate ? { prevStart: prevQuery.startDate } : {}),
        ...(prevQuery.endDate ? { prevEnd: prevQuery.endDate } : {}),
      },
    );
    res.json(rows);
  } catch (error) {
    fail(res, 'Failed to fetch batch comparison', error, { data: [] });
  }
}

// GET /api/library/weekly-pattern — one row per date, with its weekday
async function getWeeklyPattern(req, res) {
  try {
    const { where, params } = buildFilters(req.query);
    const rows = await select(
      `SELECT CAST(s.entry_time AS date) AS date,
              to_char(CAST(s.entry_time AS date), 'FMDay') AS day_name,
              extract(dow FROM CAST(s.entry_time AS date))::int + 1 AS day_num,
              COUNT(*) AS total_sessions,
              COUNT(DISTINCT s.employee_code) AS unique_visitors,
              ROUND(AVG(COALESCE(s.duration_minutes, 0)), 2) AS avg_duration_minutes
         ${FROM}
        WHERE ${where}
        GROUP BY 1
        ORDER BY 1`,
      params,
    );
    res.json(rows);
  } catch (error) {
    fail(res, 'Failed to fetch weekly pattern', error, { data: [] });
  }
}

// GET /api/library/monthly-trend?year= | ?startDate&endDate
async function getMonthlyTrend(req, res) {
  try {
    const q = req.query;
    let where;
    const params = {};
    if (q.startDate && q.endDate) {
      where = 'CAST(s.entry_time AS date) BETWEEN CAST(:startDate AS date) AND CAST(:endDate AS date)';
      params.startDate = q.startDate;
      params.endDate = q.endDate;
    } else {
      where = 'extract(year FROM s.entry_time) = :year';
      params.year = parseInt(q.year, 10) || Number(istDateString().slice(0, 4));
    }
    if (q.batch && q.batch !== 'all' && q.batch !== 'undefined') {
      where += ' AND m.batch = :batch';
      params.batch = q.batch;
    }
    if (q.gender && q.gender !== 'all' && q.gender !== 'undefined') {
      where += ' AND m.gender = :gender';
      params.gender = q.gender;
    }
    const rows = await select(
      `SELECT extract(year FROM s.entry_time)::int AS year,
              extract(month FROM s.entry_time)::int AS month,
              to_char(date_trunc('month', s.entry_time), 'FMMonth') AS month_name,
              COUNT(DISTINCT s.employee_code) AS unique_visitors,
              COUNT(*) AS total_sessions,
              ROUND(AVG(COALESCE(s.duration_minutes, 0)), 2) AS avg_duration_minutes,
              SUM(COALESCE(s.duration_minutes, 0)) AS total_hours_minutes
         ${FROM}
        WHERE ${where}
        GROUP BY 1, 2, 3
        ORDER BY year, month`,
      params,
    );
    res.json(rows);
  } catch (error) {
    fail(res, 'Failed to fetch monthly trend', error, { data: [] });
  }
}

// GET /api/library/duration-breakdown — people bucketed by their total time in the range
async function getDurationBreakdown(req, res) {
  try {
    const { where, params } = buildFilters(req.query);
    const rows = await select(
      `WITH per_person AS (
         SELECT s.employee_code, SUM(${DUR}) AS total_minutes
           ${FROM}
          WHERE ${where}
          GROUP BY s.employee_code),
       bucketed AS (
         SELECT total_minutes,
                CASE WHEN total_minutes < 60 THEN 1 WHEN total_minutes < 120 THEN 2
                     WHEN total_minutes < 180 THEN 3 WHEN total_minutes < 240 THEN 4
                     WHEN total_minutes < 300 THEN 5 ELSE 6 END AS bucket_order
           FROM per_person)
       SELECT (ARRAY['< 1 hour','1-2 hours','2-3 hours','3-4 hours','4-5 hours','> 5 hours'])[bucket_order] AS duration_bucket,
              COUNT(*) AS count,
              ROUND(COUNT(*) * 100.0 / SUM(COUNT(*)) OVER (), 2) AS percentage,
              bucket_order,
              SUM(total_minutes) AS total_minutes
         FROM bucketed
        GROUP BY bucket_order
        ORDER BY bucket_order`,
      params,
    );
    res.json(rows);
  } catch (error) {
    fail(res, 'Failed to fetch duration breakdown', error, { data: [] });
  }
}

async function queryBatchDistribution(query) {
  const { where, params } = buildFilters(query, { batch: false });
  return select(
    `SELECT m.batch,
            COUNT(*) AS session_count,
            COUNT(DISTINCT s.employee_code) AS unique_students,
            ROUND(COUNT(*) * 100.0 / SUM(COUNT(*)) OVER (), 2) AS percentage,
            ROUND(AVG(COALESCE(s.duration_minutes, 0)), 2) AS avg_duration_minutes,
            SUM(CASE WHEN m.gender = 'Male' THEN 1 ELSE 0 END) AS male_count,
            SUM(CASE WHEN m.gender = 'Female' THEN 1 ELSE 0 END) AS female_count
       ${FROM}
      WHERE ${where} AND m.batch IS NOT NULL
      GROUP BY m.batch
      ORDER BY session_count DESC`,
    params,
  );
}

// GET /api/library/batch-distribution
async function getBatchDistribution(req, res) {
  try {
    res.json(await queryBatchDistribution(req.query));
  } catch (error) {
    fail(res, 'Failed to fetch batch distribution', error, { data: [] });
  }
}

async function queryPeakDay(query) {
  const { where, params } = buildFilters(query);
  const [row] = await select(
    `SELECT to_char(CAST(s.entry_time AS date), 'FMDay') AS day_name,
            CAST(s.entry_time AS date) AS date,
            COUNT(*) AS total_sessions,
            COUNT(DISTINCT s.employee_code) AS unique_visitors
       ${FROM}
      WHERE ${where}
      GROUP BY CAST(s.entry_time AS date)
      ORDER BY total_sessions DESC, date DESC
      LIMIT 1`,
    params,
  );
  return row || null;
}

// GET /api/library/peak-day
async function getPeakDay(req, res) {
  try {
    const row = await queryPeakDay(req.query);
    res.json(row || { day_name: 'N/A', total_sessions: 0, unique_visitors: 0, message: 'No data available' });
  } catch (error) {
    fail(res, 'Failed to fetch peak day', error, { day_name: 'N/A', total_sessions: 0 });
  }
}

/**
 * Peak and average number of people inside at the same time, per hour of the range
 * (an hour counts if anyone was inside during it).
 */
async function queryCapacity(start, end, filters = {}) {
  const params = { startDate: start, endDate: end || start };
  let extra = '';
  if (filters.batch && filters.batch !== 'all') {
    extra += ' AND m.batch = :batch';
    params.batch = filters.batch;
  }
  if (filters.gender && filters.gender !== 'all') {
    extra += ' AND m.gender = :gender';
    params.gender = filters.gender;
  }
  const [row] = await select(
    // Each session is expanded to the hours it overlaps (a visit is a few hours at most), then
    // people are counted per hour. An unclosed visit counts until the library's closing time.
    // (Joining every hour of the range to every session was quadratic: minutes for a year.)
    `WITH span AS (
       SELECT s.employee_code,
              GREATEST(CAST(:startDate AS timestamp),
                       date_trunc('hour', s.entry_time)
                         - CASE WHEN s.entry_time = date_trunc('hour', s.entry_time)
                                THEN interval '1 hour' ELSE interval '0' END) AS h0,
              LEAST(CAST(:endDate AS timestamp) + interval '23 hours',
                    date_trunc('hour', COALESCE(s.exit_time, library_closing_time(s.entry_time))
                                       - interval '1 microsecond')) AS h1
         FROM library_sessions s
         LEFT JOIN library_master m ON s.employee_code = m.employee_code
        WHERE s.entry_time >= CAST(:startDate AS date)
          AND s.entry_time < CAST(:endDate AS date) + 1${extra}),
     hourly AS (
       SELECT g.hour_start, COUNT(DISTINCT sp.employee_code) AS active_count
         FROM span sp
        CROSS JOIN LATERAL generate_series(sp.h0, sp.h1, interval '1 hour') AS g(hour_start)
        GROUP BY g.hour_start)
     SELECT MAX(active_count) AS peak_occupancy,
            ROUND(AVG(active_count), 2) AS avg_occupancy,
            ROUND(MAX(active_count)::numeric * 100 / ${LIBRARY_CAPACITY}, 2) AS peak_utilization_percent,
            ROUND(AVG(active_count) * 100 / ${LIBRARY_CAPACITY}, 2) AS avg_utilization_percent
       FROM hourly
      WHERE active_count > 0`,
    params,
  );
  return {
    peak_occupancy: num(row?.peak_occupancy),
    avg_occupancy: num(row?.avg_occupancy),
    peak_utilization_percent: num(row?.peak_utilization_percent),
    avg_utilization_percent: num(row?.avg_utilization_percent),
    total_capacity: LIBRARY_CAPACITY,
  };
}

// GET /api/library/capacity-utilization
async function getCapacityUtilization(req, res) {
  try {
    const start = req.query.startDate || istDateString();
    const end = req.query.endDate || start;
    const result = await queryCapacity(start, end, req.query);
    if (!result.peak_occupancy) result.message = 'No data available';
    res.json(result);
  } catch (error) {
    fail(res, 'Failed to fetch capacity utilization', error, {
      peak_occupancy: 0, avg_occupancy: 0, peak_utilization_percent: 0, avg_utilization_percent: 0,
      total_capacity: LIBRARY_CAPACITY,
    });
  }
}

// GET /api/library/occupancy-rate — distinct people per entry hour, as % of seats
async function getOccupancyRate(req, res) {
  try {
    const { where, params } = buildFilters(req.query);
    const rows = await select(
      `SELECT extract(hour FROM s.entry_time)::int AS hour,
              COUNT(DISTINCT s.employee_code) AS unique_users,
              ROUND(COUNT(DISTINCT s.employee_code) * 100.0 / ${LIBRARY_CAPACITY}, 2) AS occupancy_rate
         ${FROM}
        WHERE ${where}
        GROUP BY 1
        ORDER BY hour`,
      params,
    );
    res.json(rows);
  } catch (error) {
    fail(res, 'Failed to fetch occupancy rate', error, { data: [] });
  }
}

module.exports = {
  getFootfallFiltered,
  getFootfallSummary,
  getHourlyPattern,
  getTopUsers,
  getBatchComparison,
  getWeeklyPattern,
  getMonthlyTrend,
  getDurationBreakdown,
  getBatchDistribution,
  getPeakDay,
  getCapacityUtilization,
  getOccupancyRate,
  // shared with reports.js
  buildFilters,
  querySummary,
  queryTopUsers,
  queryBatchDistribution,
  queryPeakDay,
  queryCapacity,
  DUR,
  FROM,
};
