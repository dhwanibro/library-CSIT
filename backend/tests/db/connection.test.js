const sequelize = require('../../config/database');
const { QueryTypes } = require('sequelize');

test('connects with IST timezone and the test schema', async () => {
  const [row] = await sequelize.query(
    "SELECT current_setting('TimeZone') AS tz, current_schema() AS schema",
    { type: QueryTypes.SELECT },
  );
  expect(row).toEqual({ tz: 'Asia/Kolkata', schema: 'library_test' });
});

test('db type parsers return numbers and plain dates', async () => {
  const [row] = await sequelize.query(
    "SELECT COUNT(*) AS c, 12.50::numeric AS n, DATE '2026-12-05' AS d, TIMESTAMP '2026-12-05 10:00:00' AS ts",
    { type: QueryTypes.SELECT },
  );
  expect(row.c).toBe(1);
  expect(row.n).toBe(12.5);
  expect(row.d).toBe('2026-12-05');
  expect(row.ts.toISOString()).toBe('2026-12-05T04:30:00.000Z');
});

test('library_database is the same connection', () => {
  expect(require('../../config/library_database')).toBe(sequelize);
});
