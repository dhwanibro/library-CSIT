// Footfall forecasts: the pure method (services/forecast.js) and /api/forecast/*.
const { get, anon } = require('../helpers/api');
const sequelize = require('../../config/database');
const { truncateLibraryData } = require('../helpers/db');
const { istDateString } = require('../../utils/istDate');
const F = require('../../services/forecast');

describe('method', () => {
  test('fewer than 3 samples → no forecast', () => {
    expect(F.forecastFromSamples([10, 12])).toBeNull();
  });

  test('recent weeks count more; range is the 20th–80th percentile', () => {
    const f = F.forecastFromSamples([100, 80, 80, 80]); // newest first
    expect(f.expected).toBe(Math.round((100 + 80 * 0.8 + 80 * 0.64 + 80 * 0.512) / (1 + 0.8 + 0.64 + 0.512)));
    expect(f.expected).toBeGreaterThan(80);
    expect(f).toMatchObject({ low: 80, based_on: 4, closed: false });
    expect(f.high).toBeGreaterThanOrEqual(f.expected);
  });

  test('a one-off closed day (holiday) is ignored; mostly closed → likely closed', () => {
    expect(F.forecastFromSamples([50, 0, 50, 50])).toMatchObject({ expected: 50, based_on: 3, closed: false });
    expect(F.forecastFromSamples([0, 0, 0, 40])).toMatchObject({ expected: 0, closed: true });
  });

  test('same-weekday dates: newest first, never today or before the first day', () => {
    // 2026-12-07 is a Monday
    expect(F.sameWeekdayDates(1, '2026-12-07', '2026-11-01')).toEqual(['2026-11-30', '2026-11-23', '2026-11-16', '2026-11-09', '2026-11-02']);
    expect(F.sameWeekdayDates(2, '2026-12-07', '2026-11-20')).toEqual(['2026-12-01', '2026-11-24']);
    expect(F.sameWeekdayDates(1, '2026-12-07', null)).toEqual([]);
  });

  test('backtest of a perfectly regular library: 0% error, always in range', () => {
    const series = new Map();
    for (let i = 1; i <= 40; i += 1) series.set(F.addDays('2026-12-07', -i), { visitors: 30, entries: 35 });
    expect(F.backtest(series, { today: '2026-12-07', firstDay: F.addDays('2026-12-07', -40) }))
      .toEqual({ days_tested: 14, typical_error_percent: 0, within_range_percent: 100 });
    expect(F.backtest(new Map(), { today: '2026-12-07', firstDay: null })).toEqual({ days_tested: 0, typical_error_percent: null, within_range_percent: null });
  });

  test('busiest hour and quietest daytime hours', () => {
    const hours = [
      { hour: 9, hour_label: '9 AM', expected_inside: 5 }, { hour: 14, hour_label: '2 PM', expected_inside: 90 },
      { hour: 18, hour_label: '6 PM', expected_inside: 40 }, { hour: 22, hour_label: '10 PM', expected_inside: 8 },
      { hour: 23, hour_label: '11 PM', expected_inside: 1 },
    ];
    const s = F.summarizeHours(hours);
    expect(s.peak).toMatchObject({ hour: 14 });
    expect(s.quietest.map((h) => h.hour)).toEqual([9, 18, 22]); // 11 PM isn't recommended
  });
});

describe('API', () => {
  const today = istDateString();
  const day = (n) => F.addDays(today, -n);

  // `people` visits on day -n: `morning` people 09:00–11:00, `afternoon` people 15:00–16:00
  async function seedDay(n, morning, afternoon) {
    await sequelize.query(
      `INSERT INTO library_sessions (employee_code, person_name, department_name, entry_time, entry_device_id, entry_device_name,
                                     exit_time, exit_device_id, exit_device_name, duration_minutes, session_status)
       SELECT 'P' || g, 'Person ' || g, 'UGLE2024',
              CAST(:d AS date) + CASE WHEN g <= :m THEN time '09:00' ELSE time '15:00' END, 1, 'IN',
              CAST(:d AS date) + CASE WHEN g <= :m THEN time '11:00' ELSE time '16:00' END, 3, 'OUT',
              CASE WHEN g <= :m THEN 120 ELSE 60 END, 'completed'
         FROM generate_series(1, :total) g`,
      { replacements: { d: day(n), m: morning, total: morning + afternoon } },
    );
  }

  beforeEach(() => truncateLibraryData());

  test('needs a login; bad parameters are 400', async () => {
    await anon().get('/api/forecast/daily').expect(401);
    await get('/api/forecast/daily?days=0').expect(400);
    await get('/api/forecast/daily?days=29').expect(400);
    await get(`/api/forecast/hourly?date=${day(1)}`).expect(400);
    await get(`/api/forecast/hourly?date=${F.addDays(today, 28)}`).expect(400);
    await get('/api/forecast/hourly?date=2026-02-30').expect(400);
  });

  test('no history: says so, every figure null', async () => {
    const d = await get('/api/forecast/daily?days=7').expect(200);
    expect(d.body).toMatchObject({ status: 'insufficient_history', history_days: 0, history_from: null });
    expect(d.body.message).toMatch(/at least 21 days/);
    expect(d.body.days).toHaveLength(7);
    d.body.days.forEach((x) => expect(x.expected_visitors).toBeNull());
    const h = await get('/api/forecast/hourly').expect(200);
    expect(h.body).toMatchObject({ status: 'insufficient_history', hours: [], peak: null });
  });

  test('two weeks of history: still not enough, and the message says how much there is', async () => {
    for (let n = 1; n <= 14; n += 1) await seedDay(n, 10, 3); // eslint-disable-line no-await-in-loop
    const d = await get('/api/forecast/daily').expect(200);
    expect(d.body.status).toBe('insufficient_history');
    expect(d.body.history_days).toBe(14);
    expect(d.body.message).toMatch(/there are 14/);
  });

  test('four regular weeks: forecasts, accuracy and the hour-by-hour shape', async () => {
    for (let n = 1; n <= 28; n += 1) await seedDay(n, 10, 3); // eslint-disable-line no-await-in-loop
    // Today's partial data must not be learned from
    await sequelize.query(
      `INSERT INTO library_sessions (employee_code, person_name, department_name, entry_time, entry_device_id, entry_device_name, session_status)
       VALUES ('X1', 'X', 'UGLE2024', CAST(:d AS date) + time '09:05', 1, 'IN', 'active')`,
      { replacements: { d: today } },
    );

    const d = await get('/api/forecast/daily?days=14').expect(200);
    expect(d.body).toMatchObject({ status: 'ok', today, history_days: 28, history_from: day(28), message: null });
    expect(d.body.days).toHaveLength(14);
    expect(d.body.days[0]).toMatchObject({ date: today, expected_visitors: 13, low: 13, high: 13, expected_entries: 13, likely_closed: false, based_on: 4 });
    expect(d.body.days[13].weekday).toBe(F.WEEKDAYS[F.weekdayOf(F.addDays(today, 13))]);
    expect(d.body.accuracy).toEqual({ days_tested: 7, typical_error_percent: 0, within_range_percent: 100 });

    const h = await get(`/api/forecast/hourly?date=${F.addDays(today, 1)}`).expect(200);
    expect(h.body).toMatchObject({ status: 'ok', capacity: 430 });
    expect(h.body.based_on_dates).toHaveLength(4);
    expect(h.body.hours.map((x) => [x.hour, x.expected_inside, x.expected_entries])).toEqual([[9, 10, 10], [10, 10, 0], [15, 3, 3]]);
    expect(h.body.peak).toMatchObject({ hour: 9, expected_inside: 10, percent_of_capacity: 2 });
    expect(h.body.quietest.map((x) => x.hour)).toEqual([9, 10, 15]);
  });

  test('the first day is skipped when the sync started part-way through it', async () => {
    for (let n = 1; n <= 21; n += 1) await seedDay(n, 0, 5); // eslint-disable-line no-await-in-loop
    const d = await get('/api/forecast/daily').expect(200);
    expect(d.body.history_from).toBe(day(20)); // first punch was at 15:00 on day(21)
    expect(d.body.history_days).toBe(20);
  });
});
