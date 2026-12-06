const { get } = require('../helpers/api');
const { truncateLibraryData, insertPerson, insertEntry, insertExit, istDaysAgo, call } = require('../helpers/db');

const day = (n) => istDaysAgo(n, 0, 0).slice(0, 10);
const range = `startDate=${day(3)}&endDate=${day(1)}`;

beforeAll(async () => {
  await truncateLibraryData();
  await insertPerson({ code: 'A1', name: 'Anu', batch: 'UGLE2024', gender: 'Female' });
  await insertPerson({ code: 'A2', name: 'Bala', batch: 'UGLE2024', gender: 'Male' });
  await insertPerson({ code: 'B1', name: 'Charu', batch: 'PGB2025', gender: 'Female' });
  await insertPerson({ code: 'B2', name: 'Dev', batch: 'PGB2025', gender: 'Male' });
  // 3 days ago: A1 120 min, A2 60 min, B1 30 min (all overlapping 10:00–10:30)
  await insertEntry('A1', istDaysAgo(3, 9, 0)); await insertExit('A1', istDaysAgo(3, 11, 0));
  await insertEntry('A2', istDaysAgo(3, 10, 0)); await insertExit('A2', istDaysAgo(3, 11, 0));
  await insertEntry('B1', istDaysAgo(3, 10, 0)); await insertExit('B1', istDaysAgo(3, 10, 30));
  // 2 days ago: A1 again 90 min, B2 45 min
  await insertEntry('A1', istDaysAgo(2, 14, 0)); await insertExit('A1', istDaysAgo(2, 15, 30));
  await insertEntry('B2', istDaysAgo(2, 16, 0)); await insertExit('B2', istDaysAgo(2, 16, 45));
  // 1 day ago: B1 200 min
  await insertEntry('B1', istDaysAgo(1, 9, 30)); await insertExit('B1', istDaysAgo(1, 12, 50));
  await call('compute_library_sessions');
});

test('footfall-filtered: one row per day, newest first, numbers', async () => {
  const res = await get(`/api/library/footfall-filtered?${range}`).expect(200);
  expect(res.body.map((r) => r.date)).toEqual([day(1), day(2), day(3)]);
  expect(res.body[2]).toMatchObject({ unique_visitors: 3, total_sessions: 3, total_hours_minutes: 210, male_count: 1, female_count: 2 });
  expect(typeof res.body[0].avg_duration_minutes).toBe('number');
});

test('footfall-summary counts a repeat visitor once', async () => {
  const res = await get(`/api/library/footfall-summary?${range}`).expect(200);
  expect(res.body).toMatchObject({ unique_visitors: 4, total_sessions: 6, total_hours_minutes: 545, max_duration_minutes: 200 });
});

test('footfall-summary filters by gender and batch', async () => {
  const f = await get(`/api/library/footfall-summary?${range}&gender=Female`).expect(200);
  expect(f.body).toMatchObject({ unique_visitors: 2, total_sessions: 4 });
  const b = await get(`/api/library/footfall-summary?${range}&batch=PGB2025`).expect(200);
  expect(b.body).toMatchObject({ unique_visitors: 2, total_sessions: 3 });
});

test('hourly-pattern: 24 numeric rows', async () => {
  const res = await get(`/api/library/hourly-pattern?date=${day(3)}`).expect(200);
  expect(res.body).toHaveLength(24);
  expect(res.body.map((r) => r.hour)).toEqual([...Array(24).keys()]);
  expect(res.body[10]).toMatchObject({ entries: 2, exits: 1, hour_label: '10 AM' });
  expect(res.body[11]).toMatchObject({ entries: 0, exits: 2 });
});

test('top-users respects limit and order', async () => {
  const res = await get(`/api/library/top-users?${range}&limit=2`).expect(200);
  expect(res.body.map((r) => r.employee_code)).toEqual(['B1', 'A1']);
  expect(res.body[0]).toMatchObject({ total_visits: 2, total_duration_minutes: 230, duration: '3h 50m', name: 'Charu' });
});

test('weekly-pattern: clean day names, Sunday = 1', async () => {
  const res = await get(`/api/library/weekly-pattern?${range}`).expect(200);
  expect(res.body).toHaveLength(3);
  res.body.forEach((r) => {
    expect(r.day_name).toMatch(/^(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday)$/);
    expect(r.day_num).toBe(new Date(`${r.date}T12:00:00Z`).getUTCDay() + 1);
  });
});

test('monthly-trend: unpadded month names', async () => {
  const res = await get(`/api/library/monthly-trend?year=${day(3).slice(0, 4)}`).expect(200);
  expect(res.body.length).toBeGreaterThan(0);
  res.body.forEach((r) => expect(r.month_name).toMatch(/^[A-Z][a-z]+$/));
});

test('capacity-utilization: peak > 0 (no integer division), capacity 430', async () => {
  const res = await get(`/api/library/capacity-utilization?startDate=${day(3)}&endDate=${day(3)}`).expect(200);
  expect(res.body.total_capacity).toBe(430);
  expect(res.body.peak_occupancy).toBe(3);
  expect(res.body.peak_utilization_percent).toBeCloseTo((3 * 100) / 430, 2);
});

test('other historical routes keep their field names', async () => {
  const pd = await get(`/api/library/peak-day?${range}`).expect(200);
  expect(pd.body).toMatchObject({ date: day(3), total_sessions: 3, unique_visitors: 3 });
  const or = await get(`/api/library/occupancy-rate?${range}`).expect(200);
  expect(or.body[0]).toEqual(expect.objectContaining({ hour: expect.any(Number), unique_users: expect.any(Number), occupancy_rate: expect.any(Number) }));
  const db = await get(`/api/library/duration-breakdown?${range}`).expect(200);
  expect(db.body.reduce((a, r) => a + r.count, 0)).toBe(4);
  expect(db.body[0]).toEqual(expect.objectContaining({ duration_bucket: expect.any(String), bucket_order: expect.any(Number), percentage: expect.any(Number) }));
  const bd = await get(`/api/library/batch-distribution?${range}`).expect(200);
  expect(bd.body.map((r) => r.batch).sort()).toEqual(['PGB2025', 'UGLE2024']);
  const bc = await get(`/api/library/batch-comparison?startDate=${day(1)}&endDate=${day(1)}&compareStartDate=${day(3)}&compareEndDate=${day(2)}`).expect(200);
  expect(bc.body[0]).toMatchObject({ batch: 'PGB2025', current_count: 1, previous_count: 2, current_unique: 1, previous_unique: 2 });
});

test('a range with no data answers 200 with zeros or []', async () => {
  const empty = 'startDate=2001-01-01&endDate=2001-01-31';
  expect((await get(`/api/library/footfall-filtered?${empty}`).expect(200)).body).toEqual([]);
  expect((await get(`/api/library/footfall-summary?${empty}`).expect(200)).body).toMatchObject({ unique_visitors: 0, total_sessions: 0, avg_duration_minutes: 0 });
  expect((await get('/api/library/hourly-pattern?date=2001-01-01').expect(200)).body).toHaveLength(24);
  for (const r of ['top-users', 'weekly-pattern', 'duration-breakdown', 'batch-distribution', 'occupancy-rate', 'batch-comparison']) {
    expect((await get(`/api/library/${r}?${empty}`).expect(200)).body).toEqual([]);
  }
  expect((await get('/api/library/monthly-trend?year=2001').expect(200)).body).toEqual([]);
  expect((await get(`/api/library/peak-day?${empty}`).expect(200)).body).toMatchObject({ day_name: 'N/A', total_sessions: 0 });
  expect((await get(`/api/library/capacity-utilization?${empty}`).expect(200)).body).toMatchObject({ peak_occupancy: 0, peak_utilization_percent: 0, total_capacity: 430 });
});
