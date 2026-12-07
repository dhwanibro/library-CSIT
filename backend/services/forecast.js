// services/forecast.js — footfall forecasts from the library's own history. Pure functions, no SQL.
//
// Method (deliberately simple and explainable):
//   A day is forecast from the same weekday in recent weeks: the last 8 same-weekday days before
//   today, more recent weeks weighted more (×0.8 per week back). Closed days (0 visitors) are left
//   out when the library was open on most of those days. The likely range is the 20th–80th
//   percentile of those days. With fewer than 3 such days there is no forecast.
//   The same idea gives an hour-by-hour forecast (people inside and arrivals).
//   Accuracy is measured by forecasting each of the last 14 days as if it were tomorrow
//   ("backtest") and comparing with what really happened.

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MIN_SAMPLES = 3;
const WEEKS_BACK = 8;
const DECAY = 0.8;

const DAY_MS = 86400000;
const toUtc = (ymd) => Date.UTC(Number(ymd.slice(0, 4)), Number(ymd.slice(5, 7)) - 1, Number(ymd.slice(8, 10)));
const addDays = (ymd, n) => new Date(toUtc(ymd) + n * DAY_MS).toISOString().slice(0, 10);
const weekdayOf = (ymd) => new Date(toUtc(ymd)).getUTCDay();
const daysBetween = (a, b) => Math.round((toUtc(b) - toUtc(a)) / DAY_MS);

function quantile(sorted, q) {
  if (!sorted.length) return null;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

/**
 * Same-weekday history for `weekday`: the most recent `WEEKS_BACK` dates before `asOf` (exclusive)
 * and on or after `firstDay`, newest first.
 */
function sameWeekdayDates(weekday, asOf, firstDay, weeks = WEEKS_BACK) {
  const out = [];
  if (!firstDay) return out;
  let d = addDays(asOf, -1);
  while (weekdayOf(d) !== weekday) d = addDays(d, -1);
  while (out.length < weeks && d >= firstDay) {
    out.push(d);
    d = addDays(d, -7);
  }
  return out;
}

/**
 * Forecast one number from same-weekday samples (newest first).
 * → { expected, low, high, based_on, closed } or null when there are too few samples.
 */
function forecastFromSamples(samples) {
  if (samples.length < MIN_SAMPLES) return null;
  const open = samples.map((v, i) => ({ v, w: DECAY ** i })).filter((s) => s.v > 0);
  if (open.length * 2 < samples.length) {
    return { expected: 0, low: 0, high: 0, based_on: samples.length, closed: true };
  }
  const use = open.length >= MIN_SAMPLES ? open : samples.map((v, i) => ({ v, w: DECAY ** i }));
  const wsum = use.reduce((a, s) => a + s.w, 0);
  const mean = use.reduce((a, s) => a + s.v * s.w, 0) / wsum;
  const sorted = use.map((s) => s.v).sort((a, b) => a - b);
  const expected = Math.round(mean);
  return {
    expected,
    low: Math.min(expected, Math.round(quantile(sorted, 0.2))),
    high: Math.max(expected, Math.round(quantile(sorted, 0.8))),
    based_on: use.length,
    closed: false,
  };
}

/**
 * Daily forecast.
 * @param {Map<string,{visitors:number, entries:number}>} series  past days (missing day = closed, 0)
 * @param {{ today: string, firstDay: string|null, days?: number }} opts
 */
function dailyForecast(series, { today, firstDay, days = 14 }) {
  const value = (d, k) => (series.get(d)?.[k] ?? 0);
  const out = [];
  for (let i = 0; i < days; i += 1) {
    const date = addDays(today, i);
    const wd = weekdayOf(date);
    const hist = sameWeekdayDates(wd, today, firstDay);
    const v = forecastFromSamples(hist.map((d) => value(d, 'visitors')));
    const e = forecastFromSamples(hist.map((d) => value(d, 'entries')));
    out.push({
      date,
      weekday: WEEKDAYS[wd],
      expected_visitors: v ? v.expected : null,
      low: v ? v.low : null,
      high: v ? v.high : null,
      expected_entries: e ? e.expected : null,
      likely_closed: v ? v.closed : null,
      based_on: v ? v.based_on : hist.length,
    });
  }
  return out;
}

/**
 * Backtest: forecast each of the last `days` days using only the history before it, and compare.
 * → { days_tested, typical_error_percent, within_range_percent } (nulls when nothing could be tested)
 */
function backtest(series, { today, firstDay, days = 14 }) {
  const errors = [];
  let inRange = 0;
  for (let i = 1; i <= days; i += 1) {
    const date = addDays(today, -i);
    if (!firstDay || date < firstDay) break;
    const actual = series.get(date)?.visitors ?? 0;
    const hist = sameWeekdayDates(weekdayOf(date), date, firstDay);
    const f = forecastFromSamples(hist.map((d) => series.get(d)?.visitors ?? 0));
    if (!f || actual === 0 || f.closed) continue; // closed days and too-short history aren't scored
    errors.push(Math.abs(f.expected - actual) / actual);
    if (actual >= f.low && actual <= f.high) inRange += 1;
  }
  if (!errors.length) return { days_tested: 0, typical_error_percent: null, within_range_percent: null };
  const sorted = [...errors].sort((a, b) => a - b);
  return {
    days_tested: errors.length,
    typical_error_percent: Math.round(quantile(sorted, 0.5) * 100),
    within_range_percent: Math.round((inRange / errors.length) * 100),
  };
}

/**
 * Hourly forecast from per-(date, hour) history.
 * @param {Array<{day:string, hour:number, entries:number, inside:number}>} rows  for the history dates
 * @param {string[]} dates  history dates, newest first
 */
function hourlyForecast(rows, dates, capacity) {
  if (dates.length < MIN_SAMPLES) return null;
  const by = new Map(rows.map((r) => [`${r.day}|${r.hour}`, r]));
  // Library day order: from 5 AM through 4 AM the next morning
  const hours = [...Array(24).keys()].map((h) => (h + 5) % 24);
  const result = [];
  hours.forEach((hour) => {
    const inside = forecastFromSamples(dates.map((d) => Number(by.get(`${d}|${hour}`)?.inside || 0)));
    const entries = forecastFromSamples(dates.map((d) => Number(by.get(`${d}|${hour}`)?.entries || 0)));
    if (!inside || (inside.high === 0 && entries.high === 0)) return; // hours the library is never in use
    result.push({
      hour,
      hour_label: hour === 0 ? '12 AM' : hour === 12 ? '12 PM' : hour < 12 ? `${hour} AM` : `${hour - 12} PM`,
      expected_inside: inside.expected,
      low: inside.low,
      high: inside.high,
      expected_entries: entries.expected,
      percent_of_capacity: Math.round((inside.expected / capacity) * 100),
    });
  });
  return result;
}

/** Peak hour and the quietest daytime hours (9 AM–10 PM) worth recommending. */
function summarizeHours(hours) {
  if (!hours || !hours.length) return { peak: null, quietest: [] };
  const peak = hours.reduce((a, h) => (h.expected_inside > a.expected_inside ? h : a));
  const daytime = hours.filter((h) => h.hour >= 9 && h.hour <= 22);
  const quietest = [...daytime].sort((a, b) => a.expected_inside - b.expected_inside || a.hour - b.hour).slice(0, 3)
    .sort((a, b) => a.hour - b.hour);
  return {
    peak: { hour: peak.hour, hour_label: peak.hour_label, expected_inside: peak.expected_inside, percent_of_capacity: peak.percent_of_capacity },
    quietest: quietest.map((h) => ({ hour: h.hour, hour_label: h.hour_label, expected_inside: h.expected_inside })),
  };
}

module.exports = {
  WEEKDAYS,
  MIN_SAMPLES,
  addDays,
  weekdayOf,
  daysBetween,
  sameWeekdayDates,
  forecastFromSamples,
  dailyForecast,
  backtest,
  hourlyForecast,
  summarizeHours,
};
