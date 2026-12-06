// controllers/library/reports.js — report preview (JSON) and Excel/PDF downloads
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const { select, fail, num } = require('./common');
const {
  buildFilters, querySummary, queryTopUsers, queryPeakDay, queryCapacity, DUR, FROM,
} = require('./historical');
const { istDateString } = require('../../utils/istDate');

// Under PM2 PATH can be minimal, so ecosystem.config.js sets UV_BINARY to an absolute path
const UV_BINARY = process.env.UV_BINARY || 'uv';
const REPORTS_DIR = path.join(__dirname, '../../reports');

const STUDENT = "m.batch ~ '^(UG|PG|PHD)'";
const FACULTY = "m.batch IN ('FACULTY', 'Visiting Faculty', 'Faculty')";

function rangeOf(query) {
  const startDate = query.startDate || istDateString();
  const endDate = query.endDate || startDate;
  return { ...query, startDate, endDate };
}

// ---------------------------------------------------------------- data helpers

const uniqueBreakdown = (label) => `
  ${label} AS month_year,
  COUNT(DISTINCT s.employee_code) AS total_unique_users,
  COUNT(DISTINCT CASE WHEN ${STUDENT} THEN s.employee_code END) AS unique_students,
  COUNT(DISTINCT CASE WHEN m.batch LIKE 'UG%' THEN s.employee_code END) AS unique_ug,
  COUNT(DISTINCT CASE WHEN m.batch ~ '^(PG|PHD)' THEN s.employee_code END) AS unique_pg,
  COUNT(DISTINCT CASE WHEN ${FACULTY} THEN s.employee_code END) AS unique_faculty,
  COUNT(DISTINCT CASE WHEN NOT (${STUDENT}) AND NOT (${FACULTY}) THEN s.employee_code END) AS unique_others`;

/** Rows for the Excel "Summary" sheet: one overall row, plus one per month for custom ranges. */
async function fetchSummaryData(query, filterType) {
  const { where, params } = buildFilters(query);
  if (filterType === 'month') {
    return select(
      `SELECT ${uniqueBreakdown("to_char(MIN(s.entry_time), 'Mon YYYY')")} ${FROM} WHERE ${where}`,
      params,
    );
  }
  const overall = await select(
    `SELECT ${uniqueBreakdown("CAST(:startDate AS text) || ' to ' || CAST(:endDate AS text)")} ${FROM} WHERE ${where}`,
    params,
  );
  if (filterType !== 'custom') return overall;
  const monthly = await select(
    `SELECT ${uniqueBreakdown("to_char(date_trunc('month', s.entry_time), 'Mon YYYY')")},
            to_char(date_trunc('month', s.entry_time), 'YYYY-MM') AS sort_month
       ${FROM} WHERE ${where}
      GROUP BY date_trunc('month', s.entry_time)
      ORDER BY sort_month`,
    params,
  );
  return [...overall, ...monthly];
}

/** Per day: people by type and by total time that day (several visits are summed first). */
async function fetchDetailsData(query) {
  const { where, params } = buildFilters(query);
  return select(
    `WITH per_day AS (
       SELECT s.employee_code, CAST(s.entry_time AS date) AS log_date,
              SUM(minutes_between(s.entry_time, s.exit_time)) AS total_minutes,
              MAX(m.batch) AS batch
         ${FROM}
        WHERE s.exit_time IS NOT NULL AND ${where}
        GROUP BY s.employee_code, CAST(s.entry_time AS date)),
     classified AS (
       SELECT log_date,
              CASE WHEN batch ~ '^(UG|PG|PHD|MSC)' OR batch = 'FUSIP' THEN 'student'
                   WHEN batch IN ('FACULTY', 'Visiting Faculty', 'Faculty') THEN 'faculty'
                   ELSE 'other' END AS user_type,
              CASE WHEN total_minutes < 60 THEN 'less_one'
                   WHEN total_minutes < 120 THEN 'one_two'
                   WHEN total_minutes < 180 THEN 'two_three'
                   ELSE 'three_plus' END AS bucket
         FROM per_day)
     SELECT log_date,
            COUNT(*) AS total_users,
            COUNT(*) FILTER (WHERE user_type = 'student') AS student_count,
            COUNT(*) FILTER (WHERE user_type = 'faculty') AS faculty_count,
            COUNT(*) FILTER (WHERE user_type = 'other') AS other_count,
            COUNT(*) FILTER (WHERE user_type = 'student' AND bucket = 'less_one') AS student_less_one,
            COUNT(*) FILTER (WHERE user_type = 'student' AND bucket = 'one_two') AS student_one,
            COUNT(*) FILTER (WHERE user_type = 'student' AND bucket = 'two_three') AS student_two,
            COUNT(*) FILTER (WHERE user_type = 'student' AND bucket = 'three_plus') AS student_three,
            COUNT(*) FILTER (WHERE user_type = 'faculty' AND bucket = 'less_one') AS faculty_less_one,
            COUNT(*) FILTER (WHERE user_type = 'faculty' AND bucket = 'one_two') AS faculty_one,
            COUNT(*) FILTER (WHERE user_type = 'faculty' AND bucket = 'two_three') AS faculty_two,
            COUNT(*) FILTER (WHERE user_type = 'faculty' AND bucket = 'three_plus') AS faculty_three,
            COUNT(*) FILTER (WHERE user_type = 'other' AND bucket = 'less_one') AS other_less_one,
            COUNT(*) FILTER (WHERE user_type = 'other' AND bucket = 'one_two') AS other_one,
            COUNT(*) FILTER (WHERE user_type = 'other' AND bucket = 'two_three') AS other_two,
            COUNT(*) FILTER (WHERE user_type = 'other' AND bucket = 'three_plus') AS other_three
       FROM classified
      GROUP BY log_date
      ORDER BY log_date`,
    params,
  );
}

async function fetchTotalFootfallData(query) {
  const { where, params } = buildFilters(query);
  return select(
    `SELECT COUNT(*) AS count, COALESCE(m.batch, 'Unknown/Not Classified') AS category
       ${FROM} WHERE ${where}
      GROUP BY m.batch
      ORDER BY count DESC`,
    params,
  );
}

async function fetchHourlyData(query) {
  const { where, params } = buildFilters(query);
  return select(
    `SELECT extract(hour FROM s.entry_time)::int AS hour,
            hour_label(extract(hour FROM s.entry_time)::int) AS hour_label,
            COUNT(DISTINCT s.employee_code) AS count
       ${FROM} WHERE ${where}
      GROUP BY 1
      ORDER BY 1`,
    params,
  );
}

async function fetchGenderData(query) {
  const { where, params } = buildFilters(query);
  return select(
    `SELECT COALESCE(m.gender, 'Unknown') AS gender, COUNT(DISTINCT s.employee_code) AS count
       ${FROM} WHERE ${where}
      GROUP BY 1
      ORDER BY count DESC`,
    params,
  );
}

async function fetchBatchData(query) {
  const { where, params } = buildFilters(query);
  return select(
    `SELECT COALESCE(m.batch, 'Unknown') AS batch,
            COUNT(DISTINCT s.employee_code) AS count,
            ROUND(COUNT(DISTINCT s.employee_code) * 100.0 /
                  NULLIF(SUM(COUNT(DISTINCT s.employee_code)) OVER (), 0), 2) AS percentage
       ${FROM} WHERE ${where}
      GROUP BY 1
      ORDER BY count DESC
      LIMIT 15`,
    params,
  );
}

async function fetchDurationData(query) {
  const { where, params } = buildFilters(query);
  return select(
    `WITH b AS (
       SELECT CASE WHEN ${DUR} < 60 THEN 1 WHEN ${DUR} < 120 THEN 2 WHEN ${DUR} < 180 THEN 3
                   WHEN ${DUR} < 240 THEN 4 WHEN ${DUR} < 300 THEN 5 ELSE 6 END AS bucket_order
         ${FROM} WHERE ${where})
     SELECT (ARRAY['< 1 hour','1-2 hours','2-3 hours','3-4 hours','4-5 hours','> 5 hours'])[bucket_order] AS duration_bucket,
            COUNT(*) AS count,
            ROUND(COUNT(*) * 100.0 / SUM(COUNT(*)) OVER (), 2) AS percentage
       FROM b
      GROUP BY bucket_order
      ORDER BY bucket_order`,
    params,
  );
}

async function fetchWeekdayData(query) {
  const { where, params } = buildFilters(query);
  return select(
    `SELECT to_char(s.entry_time, 'FMDay') AS day_name,
            extract(isodow FROM s.entry_time)::int AS iso_day,
            COUNT(*) AS visits,
            ROUND(AVG(${DUR}), 2) AS avg_duration_minutes
       ${FROM} WHERE ${where}
      GROUP BY 1, 2
      ORDER BY 2`,
    params,
  );
}

async function fetchDailyData(query) {
  const { where, params } = buildFilters(query);
  return select(
    `SELECT CAST(s.entry_time AS date) AS date,
            COUNT(*) AS visits,
            COUNT(DISTINCT s.employee_code) AS unique_visitors,
            ROUND(AVG(${DUR}), 2) AS avg_duration_minutes
       ${FROM} WHERE ${where}
      GROUP BY 1
      ORDER BY 1`,
    params,
  );
}

async function fetchSampleSessions(query, limit = 20) {
  const { where, params } = buildFilters(query);
  return select(
    `SELECT COALESCE(m.employee_name, s.person_name) AS name,
            COALESCE(m.student_no, s.employee_code) AS student_no,
            m.batch, m.gender,
            CAST(s.entry_time AS date) AS date,
            to_char(s.entry_time, 'HH12:MI AM') AS entry_time,
            to_char(s.exit_time, 'HH12:MI AM') AS exit_time,
            ${DUR} AS duration_minutes
       ${FROM} WHERE ${where}
      ORDER BY s.entry_time DESC
      LIMIT :limit`,
    { ...params, limit },
  );
}

/** Headline numbers for the PDF and the preview: capacity comes from real occupancy. */
async function fetchSummaryDataForPDF(query) {
  const [summary, peakDay, hourly, capacity] = await Promise.all([
    querySummary(query),
    queryPeakDay(query),
    fetchHourlyData(query),
    queryCapacity(query.startDate, query.endDate, query),
  ]);
  const peakHour = hourly.reduce((best, h) => (!best || h.count > best.count ? h : best), null);
  const avg = summary.avg_duration_minutes;
  return {
    total_sessions: summary.total_sessions,
    unique_visitors: summary.unique_visitors,
    total_hours: Math.round(summary.total_hours_minutes / 60),
    avg_duration_minutes: avg,
    average_duration: `${Math.floor(avg / 60)}h ${Math.round(avg % 60)}m`,
    peak_hour_label: peakHour ? peakHour.hour_label : 'N/A',
    peak_day: peakDay ? `${peakDay.day_name}, ${peakDay.date}` : 'N/A',
    peak_occupancy: capacity.peak_occupancy,
    peak_utilization_percent: capacity.peak_utilization_percent,
    avg_utilization_percent: capacity.avg_utilization_percent,
    // keys the PDF generator reads
    capacity_utilization: capacity.avg_utilization_percent,
    peak_capacity: capacity.peak_utilization_percent,
    male_count: summary.male_count,
    female_count: summary.female_count,
  };
}

// ---------------------------------------------------------------- GET /report-preview

async function getReportPreview(req, res) {
  try {
    const query = rangeOf(req.query);
    const [summary, batches, gender, duration, weekdays, hourly, topUsers, daily, sample] = await Promise.all([
      fetchSummaryDataForPDF(query),
      fetchBatchData(query),
      fetchGenderData(query),
      fetchDurationData(query),
      fetchWeekdayData(query),
      fetchHourlyData(query),
      queryTopUsers(query, 10),
      fetchDailyData(query),
      fetchSampleSessions(query, 20),
    ]);
    const g = (name) => num(gender.find((r) => r.gender === name)?.count);
    res.json({
      summary: {
        total_sessions: summary.total_sessions,
        unique_visitors: summary.unique_visitors,
        total_hours: summary.total_hours,
        avg_duration_minutes: summary.avg_duration_minutes,
        peak_hour_label: summary.peak_hour_label,
        peak_day: summary.peak_day,
        peak_occupancy: summary.peak_occupancy,
        peak_utilization_percent: summary.peak_utilization_percent,
        avg_utilization_percent: summary.avg_utilization_percent,
      },
      batches: batches.map((b) => ({ batch: b.batch, count: b.count, percentage: num(b.percentage) })),
      gender: { male: g('Male'), female: g('Female') },
      duration: duration.map((d) => ({ bucket: d.duration_bucket, count: d.count, percentage: num(d.percentage) })),
      weekdays: weekdays.map((w) => ({ day_name: w.day_name, visits: w.visits, avg_duration_minutes: num(w.avg_duration_minutes) })),
      hourly,
      top_users: topUsers.map((u, i) => ({
        rank: i + 1,
        name: u.name,
        student_no: u.roll_no,
        batch: u.batch,
        visits: u.total_visits,
        total_minutes: u.total_duration_minutes,
      })),
      daily,
      sample_sessions: sample,
      as_of: new Date().toISOString(),
    });
  } catch (error) {
    fail(res, 'Failed to build report preview', error);
  }
}

// ---------------------------------------------------------------- downloads (Python generators)

function runGenerator(res, script, args, outputPath, downloadName, label) {
  if (!fs.existsSync(REPORTS_DIR)) fs.mkdirSync(REPORTS_DIR, { recursive: true });
  const python = spawn(UV_BINARY, ['run', 'python3', path.join(__dirname, '../../utils', script), ...args]);
  let out = '';
  let err = '';
  python.stdout.on('data', (d) => { out += d.toString(); });
  python.stderr.on('data', (d) => { err += d.toString(); });
  python.on('error', (e) => {
    console.error(`[library] could not start ${script}:`, e.message);
    if (!res.headersSent) res.status(500).json({ code: 'SERVER_ERROR', message: `Failed to start ${label} generator` });
  });
  python.on('close', (code) => {
    if (res.headersSent) return;
    let result = null;
    try {
      result = JSON.parse(out.trim().split('\n').pop());
    } catch {
      result = null;
    }
    if (code !== 0 || !result?.success) {
      console.error(`[library] ${script} failed (${code}):`, err || out);
      res.status(500).json({ code: 'SERVER_ERROR', message: `Failed to generate ${label}` });
      return;
    }
    res.download(outputPath, downloadName, () => {
      setTimeout(() => fs.existsSync(outputPath) && fs.unlinkSync(outputPath), 5000);
    });
  });
}

const stamp = () => new Date().toISOString().replace(/[:.]/g, '-');

async function generateExcel(req, res, full) {
  try {
    const query = rangeOf(req.query);
    const filterType = req.query.filterType || 'day';
    const reportData = {
      summary: await fetchSummaryData(query, filterType),
      details: full ? await fetchDetailsData(query) : [],
      total_footfall: full ? await fetchTotalFootfallData(query) : [],
    };
    const name = `Library_Footfall_${full ? 'Report' : 'Summary'}_${stamp()}.xlsx`;
    const outputPath = path.join(REPORTS_DIR, name);
    runGenerator(res, 'excelGenerator.py',
      [JSON.stringify(reportData), outputPath, query.startDate, query.endDate, filterType],
      outputPath, name, full ? 'Excel report' : 'Excel summary report');
  } catch (error) {
    fail(res, 'Failed to generate Excel report', error);
  }
}

const generateFullDataExcel = (req, res) => generateExcel(req, res, true);
const generateSummaryExcel = (req, res) => generateExcel(req, res, false);

async function generatePDFReport(req, res) {
  try {
    if (!req.query.startDate || !req.query.endDate) {
      return res.status(400).json({ code: 'BAD_REQUEST', message: 'Start date and end date are required' });
    }
    const query = rangeOf(req.query);
    const [summary, duration, topUsers] = await Promise.all([
      fetchSummaryDataForPDF(query),
      fetchDurationData(query),
      queryTopUsers(query, 10),
    ]);
    const reportData = { summary, duration, top_users: topUsers };
    const filterInfo = { batch: query.batch || 'All Batches', gender: query.gender || 'all' };
    const name = `Library_Footfall_Visual_Report_${stamp()}.pdf`;
    const outputPath = path.join(REPORTS_DIR, name);
    return runGenerator(res, 'pdfGenerator.py',
      [JSON.stringify(reportData), outputPath, JSON.stringify(filterInfo), query.startDate, query.endDate, query.filterType || 'day'],
      outputPath, name, 'PDF report');
  } catch (error) {
    return fail(res, 'Failed to generate PDF report', error);
  }
}

// POST /generate-dashboard-pdf — same report, filters in the body
function generateDashboardSnapshotPDF(req, res) {
  const { startDate, endDate, batch, gender, filterType } = req.body || {};
  return generatePDFReport(
    { query: { startDate, endDate, batch: batch || 'all', gender: gender || 'all', filterType: filterType || 'day' } },
    res,
  );
}

module.exports = {
  getReportPreview,
  generateFullDataExcel,
  generateSummaryExcel,
  generatePDFReport,
  generateDashboardSnapshotPDF,
};
