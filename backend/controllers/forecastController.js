// controllers/forecastController.js — footfall forecasts (see services/forecast.js for the method).
//
//   GET /api/forecast/daily?days=14        → { status, today, history_days, accuracy, days:[…] }
//   GET /api/forecast/hourly?date=YYYY-MM-DD → { status, date, weekday, based_on_dates, hours:[…], peak, quietest }
//
// status: ok | insufficient_history. With too little history every figure is null, never a guess.
const { QueryTypes } = require('sequelize');
const sequelize = require('../config/database');
const { istDateString } = require('../utils/istDate');
const { LIBRARY_CAPACITY } = require('./library/common');
const F = require('../services/forecast');

const select = (sql, replacements = {}) => sequelize.query(sql, { type: QueryTypes.SELECT, replacements });
const NEEDED_DAYS = 21; // three of each weekday

function fail(res, label, error) {
  console.error(`[forecast] ${label}:`, error);
  return res.status(500).json({ code: 'SERVER_ERROR', message: label });
}

/**
 * First complete day of gate data. If the very first punch came after 09:30 the sync started
 * part-way through that day, so its counts are too low to learn from: start the next day.
 */
async function firstCompleteDay() {
  const [row] = await select(
    `SELECT CAST(MIN(entry_time) AS date) AS day,
            CAST(MIN(entry_time) AS time) > TIME '09:30' AS partial
       FROM library_sessions`,
  );
  if (!row || !row.day) return null;
  return row.partial ? F.addDays(row.day, 1) : row.day;
}

const historyNote = (historyDays) =>
  `Forecasts need at least ${NEEDED_DAYS} days of gate history (three of each weekday); there ${historyDays === 1 ? 'is' : 'are'} ${historyDays}. Import past data with backend/sync/historical_backfill.py.`;

async function getDailyForecast(req, res) {
  const days = req.query.days ? Number(req.query.days) : 14;
  if (!Number.isInteger(days) || days < 1 || days > 28) {
    return res.status(400).json({ code: 'BAD_REQUEST', message: 'days must be a whole number from 1 to 28' });
  }
  try {
    const today = istDateString();
    const firstDay = await firstCompleteDay();
    const historyDays = firstDay ? Math.max(0, F.daysBetween(firstDay, today)) : 0;
    const rows = await select(
      `SELECT to_char(CAST(entry_time AS date), 'YYYY-MM-DD') AS day,
              COUNT(DISTINCT employee_code) AS visitors, COUNT(*) AS entries
         FROM library_sessions
        WHERE entry_time >= CAST(:from AS date) AND entry_time < CAST(:today AS date)
        GROUP BY CAST(entry_time AS date)`,
      { from: F.addDays(today, -120), today },
    );
    const series = new Map(rows.map((r) => [r.day, { visitors: Number(r.visitors), entries: Number(r.entries) }]));
    const forecast = F.dailyForecast(series, { today, firstDay, days });
    const ok = forecast.some((d) => d.expected_visitors !== null);
    return res.json({
      status: ok ? 'ok' : 'insufficient_history',
      today,
      history_days: historyDays,
      history_from: firstDay,
      message: ok ? null : historyNote(historyDays),
      method: 'Same weekday over the last 8 weeks, recent weeks weighted more; range = 20th–80th percentile',
      accuracy: F.backtest(series, { today, firstDay }),
      days: forecast,
    });
  } catch (e) {
    return fail(res, 'Failed to build the forecast', e);
  }
}

async function getHourlyForecast(req, res) {
  const today = istDateString();
  const date = req.query.date || today;
  const ahead = F.daysBetween(today, date);
  if (ahead < 0 || ahead > 27) return res.status(400).json({ code: 'BAD_REQUEST', message: 'date must be today or within the next 4 weeks' });
  try {
    const firstDay = await firstCompleteDay();
    const historyDays = firstDay ? Math.max(0, F.daysBetween(firstDay, today)) : 0;
    const dates = F.sameWeekdayDates(F.weekdayOf(date), today, firstDay, 6);
    const base = { date, weekday: F.WEEKDAYS[F.weekdayOf(date)], based_on_dates: dates, capacity: LIBRARY_CAPACITY };
    if (dates.length < F.MIN_SAMPLES) {
      return res.json({ ...base, status: 'insufficient_history', message: historyNote(historyDays), hours: [], peak: null, quietest: [] });
    }
    // Per history date and hour: arrivals in that hour, and people inside at half past.
    // Hours before 5 AM belong to the previous library day (the library closes at 2 AM).
    // A visit with no exit counts until the earlier of closing time or 3 hours after entry.
    const rows = await select(
      `WITH d AS (SELECT CAST(x AS date) AS day FROM unnest(ARRAY[:dates]) AS x),
            slots AS (
              SELECT d.day, h.hour,
                     d.day + make_interval(days => CASE WHEN h.hour < 5 THEN 1 ELSE 0 END, hours => h.hour) AS t0
                FROM d CROSS JOIN generate_series(0, 23) AS h(hour))
       SELECT to_char(s.day, 'YYYY-MM-DD') AS day, s.hour,
              (SELECT COUNT(*) FROM library_sessions ls
                WHERE ls.entry_time >= s.t0 AND ls.entry_time < s.t0 + interval '1 hour') AS entries,
              (SELECT COUNT(*) FROM library_sessions ls
                WHERE ls.entry_time < s.t0 + interval '30 minutes'
                  AND ls.entry_time >= s.t0 - interval '20 hours'
                  AND COALESCE(ls.exit_time, LEAST(library_closing_time(ls.entry_time), ls.entry_time + interval '3 hours'))
                      > s.t0 + interval '30 minutes') AS inside
         FROM slots s`,
      { dates },
    );
    const hours = F.hourlyForecast(rows.map((r) => ({ ...r, hour: Number(r.hour) })), dates, LIBRARY_CAPACITY);
    return res.json({ ...base, status: 'ok', message: null, hours, ...F.summarizeHours(hours) });
  } catch (e) {
    return fail(res, 'Failed to build the hourly forecast', e);
  }
}

module.exports = { getDailyForecast, getHourlyForecast };
