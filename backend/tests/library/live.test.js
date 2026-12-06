const { get, anon } = require('../helpers/api');
const { truncateLibraryData, insertPerson, insertEntry, insertExit, istToday, call } = require('../helpers/db');

const LIVE_ROUTES = [
  '/api/library/occupancy/live', '/api/library/hourly-entries', '/api/library/peak-hour',
  '/api/library/batch-wise-count', '/api/library/gender-distribution', '/api/library/duration-distribution',
  '/api/library/current-hour', '/api/library/duration-statistics', '/api/library/dashboard-summary',
  '/api/library/latest-entries',
];

async function seedToday() {
  await insertPerson({ code: 'S1', name: 'Asha', batch: 'UGLE2024', gender: 'Male' });
  await insertPerson({ code: 'S2', name: 'Bina', batch: 'UGLE2024', gender: 'Female' });
  await insertPerson({ code: 'S3', name: 'Chitra', batch: 'PGB2025', gender: 'Female' });
  await insertEntry('S1', istToday(9, 10));
  await insertEntry('S2', istToday(9, 40));
  await insertExit('S2', istToday(10, 40));
  await insertEntry('S3', istToday(10, 5));
  await call('compute_library_sessions');
}

describe('live endpoints with visitors today', () => {
  beforeAll(async () => {
    await truncateLibraryData();
    await seedToday();
  });

  test('occupancy/live', async () => {
    const res = await get('/api/library/occupancy/live').expect(200);
    expect(res.body).toMatchObject({ currently_active: 2, total_sessions: 3, unique_visitors: 3 });
    ['currently_active', 'total_sessions', 'unique_visitors', 'max_duration_minutes'].forEach((k) =>
      expect(typeof res.body[k]).toBe('number'));
  });

  test('hourly-entries', async () => {
    const res = await get('/api/library/hourly-entries').expect(200);
    expect(res.body).toHaveLength(2);
    expect(res.body[0]).toMatchObject({ hour: 9, entry_count: 2, hour_label: '9 AM' });
    expect(res.body[1]).toMatchObject({ hour: 10, entry_count: 1, hour_label: '10 AM' });
  });

  test('peak-hour', async () => {
    const res = await get('/api/library/peak-hour').expect(200);
    expect(res.body).toMatchObject({ peak_hour: 9, peak_count: 2, peak_time: '9:00 AM' });
  });

  test('batch-wise-count', async () => {
    const res = await get('/api/library/batch-wise-count').expect(200);
    expect(res.body).toHaveLength(2);
    res.body.forEach((r) => ['total_count', 'male_count', 'female_count', 'percentage'].forEach((k) =>
      expect(typeof r[k]).toBe('number')));
    expect(res.body.reduce((a, r) => a + r.percentage, 0)).toBeCloseTo(100, 1);
  });

  test('gender-distribution, duration-distribution, current-hour, duration-statistics, dashboard-summary', async () => {
    const g = await get('/api/library/gender-distribution').expect(200);
    expect(g.body).toEqual(expect.arrayContaining([expect.objectContaining({ gender: 'Male', count: 1 })]));
    const d = await get('/api/library/duration-distribution').expect(200);
    d.body.forEach((r) => expect(r).toEqual(expect.objectContaining({
      duration_bucket: expect.any(String), student_count: expect.any(Number), percentage: expect.any(Number),
    })));
    const c = await get('/api/library/current-hour').expect(200);
    expect(c.body).toEqual(expect.objectContaining({ current_hour_count: expect.any(Number), hour_label: expect.any(String) }));
    const s = await get('/api/library/duration-statistics').expect(200);
    expect(s.body).toEqual(expect.objectContaining({ total_tracked: 2, most_common_duration: expect.any(String) }));
    const ds = await get('/api/library/dashboard-summary').expect(200);
    expect(ds.body).toMatchObject({ live_count: 2, unique_visitors: 3, total_sessions: 3, male_count: 1, female_count: 1 });
  });

  test('latest-entries', async () => {
    const res = await get('/api/library/latest-entries').expect(200);
    expect(res.body).toHaveLength(2);
    expect(res.body.map((r) => r.employee_code)).toEqual(['S3', 'S1']);
    expect(res.body[1]).toMatchObject({ person_name: 'Asha', batch: 'UGLE2024', gender: 'Male', entry_time_formatted: '09:10 AM' });
    expect(typeof res.body[0].minutes_in_library).toBe('number');
  });
});

describe('empty day', () => {
  beforeAll(truncateLibraryData);

  test('every live route answers 200 with zeros or []', async () => {
    const occ = await get('/api/library/occupancy/live').expect(200);
    expect(occ.body.currently_active).toBe(0);
    expect((await get('/api/library/hourly-entries').expect(200)).body).toEqual([]);
    const ds = await get('/api/library/dashboard-summary').expect(200);
    expect(ds.body).toMatchObject({ live_count: 0, total_sessions: 0, peak_time: 'N/A' });
    const st = await get('/api/library/duration-statistics').expect(200);
    expect(st.body).toMatchObject({ total_tracked: 0, avg_duration_minutes: 0 });
    for (const url of LIVE_ROUTES) await get(url).expect(200);
  });
});

test.each(LIVE_ROUTES)('%s without a token → 401', async (url) => {
  await anon().get(url).expect(401);
});
