const { get, anon } = require('../helpers/api');
const sequelize = require('../../config/database');

describe('query validation', () => {
  test.each([
    '/api/library/footfall-summary?startDate=abc',
    '/api/library/footfall-summary?startDate=2026-02-30',
    '/api/library/top-users?limit=1;drop',
    '/api/library/top-users?limit=-5',
    '/api/library/footfall-summary?gender=%3Cscript%3E',
    '/api/library/footfall-summary?startDate=2026-12-05&endDate=2026-12-01',
    '/api/library/monthly-trend?year=1999',
    '/api/library/database-access?month=13&year=2026',
    "/api/library/footfall-summary?batch=x'%3Bdrop%20table",
  ])('%s → 400', async (url) => {
    const res = await get(url).expect(400);
    expect(res.body).toEqual({ code: 'BAD_REQUEST', message: expect.any(String) });
  });

  test('valid filters still pass, and "undefined" filters are ignored', async () => {
    await get('/api/library/footfall-summary?startDate=2026-12-01&endDate=2026-12-05&gender=Female&batch=UGLE2024').expect(200);
    await get('/api/library/monthly-trend?year=2026&batch=undefined&gender=undefined').expect(200);
  });
});

describe('CORS', () => {
  test('unknown origin → 403 JSON', async () => {
    const res = await anon().get('/api/health').set('Origin', 'https://evil.example').expect(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });

  test('local dev origin is allowed', async () => {
    const res = await anon().get('/api/health').set('Origin', 'http://localhost:5174').expect(200);
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5174');
  });
});

describe('health', () => {
  test('database up → 200', async () => {
    const res = await anon().get('/api/health').expect(200);
    expect(res.body).toMatchObject({ api: 'ok', db: 'ok' });
  });

  test('database down → 503', async () => {
    jest.spyOn(sequelize, 'authenticate').mockRejectedValue(new Error('down'));
    const res = await anon().get('/api/health').expect(503);
    expect(res.body).toMatchObject({ api: 'ok', db: 'down' });
  });
});

describe('removed surfaces', () => {
  test('/api/chat is gone (JSON 404)', async () => {
    const res = await get('/api/chat').expect(404);
    expect(res.body.code).toBe('NOT_FOUND');
  });

  test('the internal-service header no longer bypasses auth', async () => {
    await anon().get('/api/library/occupancy/live').set('X-Internal-Service', 'chatbot').expect(401);
  });

  test('errors do not leak SQL details', async () => {
    jest.spyOn(sequelize, 'query').mockRejectedValue(new Error('relation "secret_table" does not exist'));
    const res = await get('/api/library/footfall-summary').expect(500);
    expect(JSON.stringify(res.body)).not.toMatch(/secret_table/);
  });
});
