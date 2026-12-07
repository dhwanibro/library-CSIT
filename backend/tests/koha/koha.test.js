// Koha integration: client, sync and the /api/circulation, /api/collection, /api/catalogue routes,
// all against a local fake Koha (tests/helpers/fakeKoha.js).
const { get, anon } = require('../helpers/api');
const sequelize = require('../../config/database');
const { startFakeKoha, CIRC_ID, COLL_ID } = require('../helpers/fakeKoha');
const { kohaConfig } = require('../../services/koha/config');
const { KohaClient, parseCirculation, parseCollection } = require('../../services/koha/client');
const { syncKoha, istDaysBefore } = require('../../services/koha/sync');
const { istDateString } = require('../../utils/istDate');

let koha;
const ENV_KEYS = ['KOHA_STAFF_URL', 'KOHA_OPAC_URL', 'KOHA_USER', 'KOHA_PASSWORD', 'KOHA_CLIENT_ID', 'KOHA_CLIENT_SECRET',
  'KOHA_REPORT_CIRCULATION_ID', 'KOHA_REPORT_COLLECTION_ID', 'KOHA_SYNC_MINUTES', 'KOHA_TIMEOUT_MS'];

function setEnv(values) {
  ENV_KEYS.forEach((k) => delete process.env[k]);
  Object.entries(values).forEach(([k, v]) => { process.env[k] = String(v); });
}
const staffEnv = () => ({
  KOHA_STAFF_URL: koha.url,
  KOHA_OPAC_URL: koha.opacUrl,
  KOHA_USER: koha.state.user,
  KOHA_PASSWORD: koha.state.password,
  KOHA_REPORT_CIRCULATION_ID: CIRC_ID,
  KOHA_REPORT_COLLECTION_ID: COLL_ID,
  KOHA_TIMEOUT_MS: 2000,
});
const publicEnv = () => ({ KOHA_OPAC_URL: koha.opacUrl, KOHA_REPORT_CIRCULATION_ID: CIRC_ID, KOHA_REPORT_COLLECTION_ID: COLL_ID, KOHA_TIMEOUT_MS: 2000 });
const oauthEnv = () => ({ KOHA_STAFF_URL: koha.url, KOHA_OPAC_URL: koha.opacUrl, KOHA_CLIENT_ID: koha.state.clientId, KOHA_CLIENT_SECRET: koha.state.clientSecret, KOHA_TIMEOUT_MS: 2000 });

beforeAll(async () => {
  koha = await startFakeKoha();
});
afterAll(async () => {
  setEnv({});
  await koha.close();
});
beforeEach(async () => {
  koha.reset();
  setEnv({});
  await sequelize.query('TRUNCATE koha_circulation_daily, koha_collection_snapshots');
  await sequelize.query('UPDATE koha_sync_status SET last_success_at = NULL, last_error_at = NULL, last_error = NULL');
});

describe('config', () => {
  test('nothing set → everything off', () => {
    const cfg = kohaConfig({});
    expect([cfg.circulationConfigured, cfg.collectionConfigured, cfg.searchConfigured]).toEqual([false, false, false]);
  });
  test('staff login wins over public reports; OAuth wins over Basic', () => {
    const cfg = kohaConfig({ ...staffEnv(), KOHA_CLIENT_ID: 'a', KOHA_CLIENT_SECRET: 'b', KOHA_STAFF_URL: `${koha.url}///` });
    expect(cfg.reportAccess).toBe('staff');
    expect(cfg.apiAuth).toBe('oauth');
    expect(cfg.staffUrl).toBe(koha.url);
  });
  test('report ids must be numbers', () => {
    expect(kohaConfig({ ...publicEnv(), KOHA_REPORT_CIRCULATION_ID: '12; drop' }).circulationConfigured).toBe(false);
  });
});

describe('parsing', () => {
  test('circulation: annotated, plain and unknown types', () => {
    expect(parseCirculation([{ TYPE: 'issue', N: '4' }, { type: 'return', count: 2 }, { type: 'localuse', n: 9 }]))
      .toEqual({ issued: 4, returned: 2, renewed: 0 });
    expect(parseCirculation([['renew', 3], ['issue', 1]])).toEqual({ issued: 1, returned: 0, renewed: 3 });
  });
  test('rejects non-numeric counts and empty collection reports', () => {
    expect(() => parseCirculation([{ type: 'issue', n: 'lots' }])).toThrow(/non-numeric/);
    expect(() => parseCollection([])).toThrow(/no rows/);
    expect(parseCollection([[10, 20]])).toEqual({ titles: 10, items: 20, on_loan: 0 });
  });
});

describe('client', () => {
  test('staff reports log in once and reuse the session', async () => {
    const client = new KohaClient(kohaConfig(staffEnv()));
    await client.runReport(CIRC_ID, ['2026-12-01']);
    await client.runReport(COLL_ID);
    expect(koha.state.logins).toBe(1);
  });

  test('an expired staff session logs in again once', async () => {
    const client = new KohaClient(kohaConfig(staffEnv()));
    await client.runReport(COLL_ID);
    koha.state.sessions.clear();
    await expect(client.runReport(COLL_ID)).resolves.toEqual([{ titles: 41250, items: 58310, on_loan: 912 }]);
    expect(koha.state.logins).toBe(2);
  });

  test('wrong staff password is AUTH_FAILED and does not echo the password', async () => {
    const client = new KohaClient(kohaConfig({ ...staffEnv(), KOHA_PASSWORD: 'nope-secret' }));
    const err = await client.runReport(COLL_ID).catch((e) => e);
    expect(err.code).toBe('AUTH_FAILED');
    expect(err.message).not.toMatch(/nope-secret/);
  });

  test('public reports go through the OPAC; non-public ones are refused', async () => {
    const client = new KohaClient(kohaConfig(publicEnv()));
    await expect(client.runReport(COLL_ID)).resolves.toHaveLength(1);
    koha.state.reports[COLL_ID].public = false;
    await expect(client.runReport(COLL_ID)).rejects.toMatchObject({ code: 'BAD_RESPONSE' });
    expect(koha.state.logins).toBe(0);
  });

  test('SQL errors from Koha become REPORT_ERROR', async () => {
    koha.state.reports[CIRC_ID].error = "Unknown column 'x'";
    const client = new KohaClient(kohaConfig(publicEnv()));
    await expect(client.runReport(CIRC_ID, ['2026-12-01'])).rejects.toMatchObject({ code: 'REPORT_ERROR' });
  });

  test('an unreachable Koha is UNREACHABLE', async () => {
    const client = new KohaClient(kohaConfig({ ...publicEnv(), KOHA_OPAC_URL: 'http://127.0.0.1:1' }));
    await expect(client.runReport(COLL_ID)).rejects.toMatchObject({ code: 'UNREACHABLE' });
  });

  test('catalogue search with OAuth: one token, titles cleaned, copies counted', async () => {
    const client = new KohaClient(kohaConfig(oauthEnv()));
    const results = await client.searchCatalogue('corporate finance');
    expect(results).toEqual([
      {
        biblio_id: 101, title: 'Principles of corporate finance', author: 'Brealey, Richard A.', year: 2020, isbn: '9781260565553',
        items_total: 2, items_available: 1, opac_url: `${koha.opacUrl}/cgi-bin/koha/opac-detail.pl?biblionumber=101`,
      },
      {
        biblio_id: 102, title: 'Corporate finance: theory and practice', author: 'Damodaran, Aswath', year: 2014, isbn: null,
        items_total: 1, items_available: 0, opac_url: `${koha.opacUrl}/cgi-bin/koha/opac-detail.pl?biblionumber=102`,
      },
    ]);
    await client.searchCatalogue('damodaran');
    expect(koha.state.tokenRequests).toBe(1);
  });

  test('catalogue search with Basic auth; unreadable copies leave availability null', async () => {
    koha.state.itemsForbidden = true;
    const client = new KohaClient(kohaConfig({ KOHA_STAFF_URL: koha.url, KOHA_USER: koha.state.user, KOHA_PASSWORD: koha.state.password }));
    const [first] = await client.searchCatalogue('Brealey');
    expect(first).toMatchObject({ biblio_id: 101, items_total: null, items_available: null, opac_url: null });
  });

  test('% and _ in the search term are matched literally', async () => {
    const client = new KohaClient(kohaConfig(oauthEnv()));
    await expect(client.searchCatalogue('100%')).resolves.toEqual([]);
  });
});

describe('sync', () => {
  test('stores circulation for each day and the collection, and records success', async () => {
    setEnv(staffEnv());
    const today = istDateString();
    const r = await syncKoha({ sequelize, days: ['2026-12-01', today] });
    expect(r).toMatchObject({ ok: true, error: null, collection: { titles: 41250, items: 58310, on_loan: 912 } });
    const rows = await sequelize.query('SELECT day, issued, returned, renewed FROM koha_circulation_daily ORDER BY day', { type: 'SELECT' });
    expect(rows).toEqual([
      { day: '2026-12-01', issued: 42, returned: 37, renewed: 5 },
      ...(today === '2026-12-01' ? [] : [{ day: today, issued: 3, returned: 1, renewed: 0 }]),
    ]);
    const [status] = await sequelize.query('SELECT last_success_at, last_error FROM koha_sync_status', { type: 'SELECT' });
    expect(status.last_success_at).not.toBeNull();
    expect(status.last_error).toBeNull();
  });

  test('default days are today and yesterday; re-running updates in place', async () => {
    setEnv(publicEnv());
    await syncKoha({ sequelize });
    await syncKoha({ sequelize });
    const rows = await sequelize.query('SELECT day FROM koha_circulation_daily ORDER BY day', { type: 'SELECT' });
    expect(rows.map((r) => r.day)).toEqual([istDaysBefore(1), istDateString()]);
  });

  test('a failure is recorded and keeps the earlier figures', async () => {
    setEnv(publicEnv());
    await syncKoha({ sequelize, days: ['2026-12-01'] });
    koha.state.down = true;
    const r = await syncKoha({ sequelize, days: ['2026-12-01'] });
    expect(r.ok).toBe(false);
    const [row] = await sequelize.query("SELECT issued FROM koha_circulation_daily WHERE day = '2026-12-01'", { type: 'SELECT' });
    expect(row.issued).toBe(42);
    const [status] = await sequelize.query('SELECT last_error FROM koha_sync_status', { type: 'SELECT' });
    expect(status.last_error).toMatch(/HTTP 500/);
  });

  test('not configured → does nothing', async () => {
    await expect(syncKoha({ sequelize })).resolves.toMatchObject({ ok: false, error: 'Koha is not configured' });
  });
});

describe('API', () => {
  test('all three routes need a login', async () => {
    await anon().get('/api/circulation/summary').expect(401);
    await anon().get('/api/collection/summary').expect(401);
    await anon().get('/api/catalogue/search?q=finance').expect(401);
  });

  test('not configured: null figures, never zeros', async () => {
    const c = await get('/api/circulation/summary').expect(200);
    expect(c.body).toEqual({ date: istDateString(), issued: null, returned: null, renewals: null, as_of: null, status: 'not_configured' });
    const s = await get('/api/collection/summary').expect(200);
    expect(s.body).toMatchObject({ titles: null, items: null, status: 'not_configured' });
    const q = await get('/api/catalogue/search?q=finance').expect(200);
    expect(q.body).toEqual({ query: 'finance', results: [], status: 'not_configured' });
  });

  test('configured, synced: real figures', async () => {
    setEnv(staffEnv());
    await syncKoha({ sequelize, days: ['2026-12-01'] });
    const c = await get('/api/circulation/summary?date=2026-12-01').expect(200);
    expect(c.body).toMatchObject({ date: '2026-12-01', issued: 42, returned: 37, renewals: 5, status: 'ok' });
    expect(Number.isNaN(Date.parse(c.body.as_of))).toBe(false);
    const s = await get('/api/collection/summary').expect(200);
    expect(s.body).toMatchObject({ titles: 41250, items: 58310, on_loan: 912, status: 'ok' });
  });

  test('configured, nothing synced for that day: no_data', async () => {
    setEnv(publicEnv());
    const c = await get('/api/circulation/summary?date=2026-11-02').expect(200);
    expect(c.body).toMatchObject({ issued: null, status: 'no_data' });
  });

  test("today's figures turn stale when the sync stops", async () => {
    setEnv({ ...publicEnv(), KOHA_SYNC_MINUTES: 5 });
    await sequelize.query(
      "INSERT INTO koha_circulation_daily (day, issued, returned, renewed, synced_at) VALUES (CURRENT_DATE, 1, 1, 0, LOCALTIMESTAMP - interval '1 hour')",
    );
    const c = await get('/api/circulation/summary').expect(200);
    expect(c.body).toMatchObject({ issued: 1, status: 'stale' });
  });

  test('bad dates are rejected', async () => {
    setEnv(publicEnv());
    await get('/api/circulation/summary?date=2026-02-30').expect(400);
  });

  test('catalogue search: results, short queries rejected, Koha down → 502', async () => {
    setEnv(oauthEnv());
    const ok = await get('/api/catalogue/search?q=%20Damodaran%20').expect(200);
    expect(ok.body).toMatchObject({ query: 'Damodaran', status: 'ok', results: [{ biblio_id: 102 }] });
    await get('/api/catalogue/search?q=a').expect(400);
    await get(`/api/catalogue/search?q=${'x'.repeat(101)}`).expect(400);
    koha.state.down = true;
    const down = await get('/api/catalogue/search?q=finance').expect(502);
    expect(down.body).toEqual({ code: 'KOHA_UNAVAILABLE', message: 'The library catalogue is not answering right now.' });
  });
});
