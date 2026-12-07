// Admin-only person lookup: /api/people/search and /api/people/:code
const { get, anon } = require('../helpers/api');
const sequelize = require('../../config/database');
const { truncateLibraryData, insertPerson, insertEntry, insertExit, istDaysAgo, call } = require('../helpers/db');

const USER = { userId: 2, email: 'staff@flame.edu.in', role: 'user' };
const ADMIN = { userId: 1, email: 'admin@flame.edu.in', role: 'admin' };
// IST "YYYY-MM-DD HH:MM" `minutesAgo` minutes ago
const istMinutesAgo = (minutesAgo) => new Date(Date.now() + (330 - minutesAgo) * 60000).toISOString().slice(0, 16).replace('T', ' ');
const audit = () => sequelize.query('SELECT user_id, user_email, action, target FROM people_lookup_audit ORDER BY id', { type: 'SELECT' });

beforeAll(async () => {
  await truncateLibraryData();
  await sequelize.query('TRUNCATE people_lookup_audit');
  await insertPerson({ code: 'FU2024001', name: 'Aanya Sharma', batch: 'UGLE2024', gender: 'Female', email: 'aanya.sharma@flame.edu.in' });
  await insertPerson({ code: 'FU2024002', name: 'Arjun Mehta', batch: 'UGLE2024', gender: 'Male' });
  await insertPerson({ code: 'FAC0007', name: 'Meera Iyer', batch: 'Faculty', gender: 'Female' });
  await insertPerson({ code: 'STF0003', name: 'Rohan Sharma', batch: 'Staff', gender: 'Male' });
  await insertPerson({ code: 'FU2025100', name: 'Diya 100%_Rao', batch: 'PGB2025', gender: 'Female' });
  // Aanya: two completed visits (2 h and 1 h) on earlier days, and inside now
  await insertEntry('FU2024001', istDaysAgo(3, 10, 0));
  await insertExit('FU2024001', istDaysAgo(3, 12, 0));
  await insertEntry('FU2024001', istDaysAgo(1, 14, 0));
  await insertExit('FU2024001', istDaysAgo(1, 15, 0));
  await insertEntry('FU2024001', istMinutesAgo(1));
  // Rohan: an open visit from 3 days ago with no exit punch (not inside now)
  await insertEntry('STF0003', istDaysAgo(3, 15, 0));
  // Meera: one visit 40 days ago
  await insertEntry('FAC0007', istDaysAgo(40, 11, 0));
  await insertExit('FAC0007', istDaysAgo(40, 11, 30));
  await call('compute_library_sessions');
  await sequelize.query('TRUNCATE people_lookup_audit');
});

describe('access', () => {
  test('needs a login', async () => {
    await anon().get('/api/people/search?q=aanya').expect(401);
    await anon().get('/api/people/FU2024001').expect(401);
  });
  test('non-admins are refused and nothing is audited', async () => {
    await get('/api/people/search?q=aanya', USER).expect(403);
    await get('/api/people/FU2024001', USER).expect(403);
    expect(await audit()).toEqual([]);
  });
});

describe('search', () => {
  test('by name: every word must match, the most recent visitor first', async () => {
    const res = await get('/api/people/search?q=sharma', ADMIN).expect(200);
    expect(res.body.total).toBe(2);
    expect(res.body.results.map((r) => r.employee_code)).toEqual(['FU2024001', 'STF0003']);
    const [aanya, rohan] = res.body.results;
    expect(aanya).toEqual({
      employee_code: 'FU2024001', name: 'Aanya Sharma', student_no: 'FU2024001', batch: 'UGLE2024', gender: 'Female',
      status: 'Active', type: 'student', last_visit: expect.any(String), visits_30d: 3, inside_now: true,
    });
    expect(rohan).toMatchObject({ type: 'staff', last_visit: expect.any(String), visits_30d: 1, inside_now: false });
    const both = await get('/api/people/search?q=rohan%20sharma', ADMIN).expect(200);
    expect(both.body.results.map((r) => r.employee_code)).toEqual(['STF0003']);
  });

  test('by ID, student number or email', async () => {
    expect((await get('/api/people/search?q=fac0007', ADMIN)).body.results[0]).toMatchObject({ name: 'Meera Iyer', type: 'faculty' });
    expect((await get('/api/people/search?q=aanya.sharma@', ADMIN)).body.results).toHaveLength(1);
  });

  test('type and batch filters; batch alone works', async () => {
    expect((await get('/api/people/search?q=sharma&type=staff', ADMIN)).body.results.map((r) => r.employee_code)).toEqual(['STF0003']);
    const batch = await get('/api/people/search?batch=UGLE2024', ADMIN).expect(200);
    expect(batch.body.results.map((r) => r.employee_code).sort()).toEqual(['FU2024001', 'FU2024002']);
    expect((await get('/api/people/search?batch=UGLE2024&limit=1', ADMIN)).body).toMatchObject({ total: 2, results: [{}] });
  });

  test('% and _ are matched literally', async () => {
    expect((await get('/api/people/search?q=100%25_', ADMIN)).body.results.map((r) => r.employee_code)).toEqual(['FU2025100']);
    expect((await get('/api/people/search?q=%25%25', ADMIN)).body.results).toEqual([]);
  });

  test('bad input is a 400', async () => {
    await get('/api/people/search', ADMIN).expect(400);
    await get('/api/people/search?q=a', ADMIN).expect(400);
    await get('/api/people/search?q=sharma&type=alumni', ADMIN).expect(400);
    await get('/api/people/search?q=sharma&limit=500', ADMIN).expect(400);
    await get('/api/people/search?batch=%3Bdrop', ADMIN).expect(400);
  });

  test('never returns home, family, phone or photo fields', async () => {
    const res = await get('/api/people/search?q=aanya', ADMIN).expect(200);
    const keys = Object.keys(res.body.results[0]);
    ['dob', 'employee_photo', 'father_name', 'mother_mobile', 'home_town', 'housing_block', 'blood_group'].forEach((k) => expect(keys).not.toContain(k));
  });
});

describe('profile', () => {
  test('summary, 12 months and recent visits', async () => {
    const res = await get('/api/people/FU2024001', ADMIN).expect(200);
    expect(res.body.person).toEqual({
      employee_code: 'FU2024001', name: 'Aanya Sharma', student_no: 'FU2024001', batch: 'UGLE2024', type: 'student',
      gender: 'Female', designation: null, status: 'Active', email: 'aanya.sharma@flame.edu.in',
    });
    expect(res.body.summary).toMatchObject({
      total_visits: 3, total_hours: 3, avg_stay_minutes: 90, visits_30d: 3, hours_30d: 3, inside_now: true,
    });
    expect(res.body.summary.current_entry_time).toEqual(expect.any(String));
    expect(res.body.monthly).toHaveLength(12);
    expect(res.body.monthly.reduce((a, m) => a + m.visits, 0)).toBe(3);
    expect(res.body.recent).toHaveLength(3);
    expect(res.body.recent[0]).toMatchObject({ status: 'active', exit_time: null });
    expect(res.body.recent[1]).toMatchObject({ status: 'completed', duration_minutes: 60 });
    expect(Object.keys(res.body.person)).not.toContain('father_mobile');
  });

  test('someone with no visits', async () => {
    const res = await get('/api/people/FU2024002', ADMIN).expect(200);
    expect(res.body.summary).toMatchObject({ total_visits: 0, total_hours: 0, avg_stay_minutes: null, last_visit: null, inside_now: false });
    expect(res.body.recent).toEqual([]);
  });

  test('older visits count in totals but not in the last 30 days', async () => {
    const res = await get('/api/people/FAC0007', ADMIN).expect(200);
    expect(res.body.summary).toMatchObject({ total_visits: 1, total_hours: 0.5, visits_30d: 0, hours_30d: 0 });
  });

  test('an open visit from an earlier day is shown as a missing exit, not as inside', async () => {
    const res = await get('/api/people/STF0003', ADMIN).expect(200);
    expect(res.body.summary).toMatchObject({ inside_now: false, current_entry_time: null });
    expect(res.body.recent[0]).toMatchObject({ status: 'anomaly', duration_minutes: null });
  });

  test('unknown or malformed IDs', async () => {
    await get('/api/people/NOPE123', ADMIN).expect(404);
    await get('/api/people/bad%20id%3B', ADMIN).expect(400);
  });
});

test('every search and view is audited with who did it', async () => {
  await sequelize.query('TRUNCATE people_lookup_audit');
  await get('/api/people/search?q=meera', ADMIN).expect(200);
  await get('/api/people/FAC0007', ADMIN).expect(200);
  await get('/api/people/search?batch=Faculty', ADMIN).expect(200);
  expect(await audit()).toEqual([
    { user_id: 1, user_email: 'admin@flame.edu.in', action: 'search', target: 'meera' },
    { user_id: 1, user_email: 'admin@flame.edu.in', action: 'view', target: 'FAC0007' },
    { user_id: 1, user_email: 'admin@flame.edu.in', action: 'search', target: 'batch:Faculty' },
  ]);
});
