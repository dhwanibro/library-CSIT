const path = require('path');
const { get, anon } = require('../helpers/api');
const sequelize = require('../../config/database');
const { importMonthlyReport } = require('../../scripts/import-monthly-report');

const seed = require(path.join(__dirname, '../../db/seed/monthlyReport.json'));

beforeAll(async () => {
  await sequelize.query('TRUNCATE monthly_report_values, monthly_report_series, monthly_report_meta');
  await importMonthlyReport(seed, sequelize);
});

test('round-trips the seed JSON exactly', async () => {
  const res = await get('/api/reports/monthly').expect(200);
  const { as_of: asOf, ...body } = res.body;
  expect(typeof asOf).toBe('string');
  expect(body).toEqual({
    source: seed.source, months: seed.months, collection: seed.collection, subjects: seed.subjects, usage: seed.usage,
  });
});

test('from/to narrows months and aligns every values array', async () => {
  const res = await get('/api/reports/monthly?from=2026-01&to=2026-03').expect(200);
  expect(res.body.months).toEqual(['2026-01', '2026-02', '2026-03']);
  ['collection', 'subjects', 'usage'].forEach((g) => res.body[g].forEach((s) => expect(s.values).toHaveLength(3)));
  const titles = res.body.collection.find((s) => s.key === 'titles');
  const i = seed.months.indexOf('2026-02');
  expect(titles.values[1]).toBe(seed.collection.find((s) => s.key === 'titles').values[i]);
});

test('bad parameters and missing token', async () => {
  await get('/api/reports/monthly?from=2026-13').expect(400);
  await get('/api/reports/monthly?from=2026-05&to=2026-01').expect(400);
  await anon().get('/api/reports/monthly').expect(401);
});

test('importing twice leaves the counts unchanged', async () => {
  const count = async () => (await sequelize.query(
    'SELECT (SELECT COUNT(*) FROM monthly_report_series) AS s, (SELECT COUNT(*) FROM monthly_report_values) AS v',
    { type: 'SELECT' },
  ))[0];
  const before = await count();
  const result = await importMonthlyReport(seed, sequelize);
  expect(result.series).toBe(36);
  expect(await count()).toEqual(before);
});
