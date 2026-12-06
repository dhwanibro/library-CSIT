const { get, post } = require('../helpers/api');
const { truncateLibraryData, insertPerson, insertEntry, insertExit, istDaysAgo, call } = require('../helpers/db');

const day = (n) => istDaysAgo(n, 0, 0).slice(0, 10);
const range = `startDate=${day(3)}&endDate=${day(1)}`;

beforeAll(async () => {
  await truncateLibraryData();
  await insertPerson({ code: 'A1', name: 'Anu', batch: 'UGLE2024', gender: 'Female' });
  await insertPerson({ code: 'A2', name: 'Bala', batch: 'UGLE2024', gender: 'Male' });
  await insertPerson({ code: 'F1', name: 'Dr Rao', batch: 'Faculty', gender: 'Male' });
  await insertEntry('A1', istDaysAgo(3, 9, 0)); await insertExit('A1', istDaysAgo(3, 11, 0));
  await insertEntry('A2', istDaysAgo(3, 10, 0)); await insertExit('A2', istDaysAgo(3, 11, 0));
  await insertEntry('F1', istDaysAgo(2, 15, 0)); await insertExit('F1', istDaysAgo(2, 15, 40));
  await insertEntry('A1', istDaysAgo(1, 14, 0)); await insertExit('A1', istDaysAgo(1, 18, 0));
  await call('compute_library_sessions');
});

describe('database access', () => {
  test('POST twice upserts; GET by date and month', async () => {
    await post('/api/library/database-access', { date: '2026-11-01', access_count: 5 }).expect(200);
    await post('/api/library/database-access', { date: '2026-11-01', access_count: 7 }).expect(200);
    expect((await get('/api/library/database-access?date=2026-11-01').expect(200)).body).toEqual({ date: '2026-11-01', access_count: 7 });
    const m = await get('/api/library/database-access?month=11&year=2026').expect(200);
    expect(m.body).toEqual({ data: [{ access_date: '2026-11-01', access_count: 7 }], total: 7 });
  });

  test('rejects bad input', async () => {
    await post('/api/library/database-access', { date: '2026-11-01', access_count: -1 }).expect(400);
    await post('/api/library/database-access', { date: 'nope', access_count: 1 }).expect(400);
    await get('/api/library/database-access').expect(400);
  });
});

describe('report preview', () => {
  test('every section present and computed from data', async () => {
    const res = await get(`/api/library/report-preview?${range}`).expect(200);
    const b = res.body;
    ['summary', 'batches', 'gender', 'duration', 'weekdays', 'hourly', 'top_users', 'daily', 'sample_sessions', 'as_of']
      .forEach((k) => expect(b).toHaveProperty(k));
    expect(b.summary).toMatchObject({ total_sessions: 4, unique_visitors: 3, total_hours: 8, peak_occupancy: 2 });
    expect(b.summary.peak_utilization_percent).toBeCloseTo(200 / 430, 2);
    expect(b.summary.peak_utilization_percent).not.toBe(75);
    expect(b.summary.avg_utilization_percent).not.toBe(50);
    expect(b.gender).toEqual({ male: 2, female: 1 });
    expect(b.top_users[0]).toMatchObject({ rank: 1, name: 'Anu', visits: 2, total_minutes: 360 });
    expect(b.daily.map((d) => d.date)).toEqual([day(3), day(2), day(1)]);
    expect(b.sample_sessions.length).toBeLessThanOrEqual(20);
    expect(b.sample_sessions[0]).toMatchObject({ name: 'Anu', date: day(1), entry_time: '02:00 PM', duration_minutes: 240 });
    expect(b.batches.reduce((a, x) => a + x.percentage, 0)).toBeCloseTo(100, 0);
  });

  test('empty range → zeros and empty lists', async () => {
    const res = await get('/api/library/report-preview?startDate=2001-01-01&endDate=2001-01-02').expect(200);
    expect(res.body.summary).toMatchObject({ total_sessions: 0, unique_visitors: 0, peak_occupancy: 0, peak_hour_label: 'N/A', peak_day: 'N/A' });
    expect(res.body.top_users).toEqual([]);
  });
});

describe('file generators', () => {
  jest.setTimeout(120000);
  const binary = (r) => r.buffer(true).parse((res, cb) => {
    const chunks = [];
    res.on('data', (c) => chunks.push(c));
    res.on('end', () => cb(null, Buffer.concat(chunks)));
  });

  test('Excel summary', async () => {
    const res = await binary(get(`/api/library/generate-excel-summary?${range}`)).expect(200);
    expect(res.headers['content-type']).toMatch(/spreadsheetml/);
    expect(res.body.slice(0, 2).toString()).toBe('PK');
  });

  test('Excel full data', async () => {
    const res = await binary(get(`/api/library/generate-excel-full?${range}&filterType=custom`)).expect(200);
    expect(res.headers['content-type']).toMatch(/spreadsheetml/);
  });

  test('visual PDF', async () => {
    const res = await binary(get(`/api/library/generate-pdf-visual?${range}`)).expect(200);
    expect(res.headers['content-type']).toMatch(/pdf/);
    expect(res.body.slice(0, 4).toString()).toBe('%PDF');
  });
});
