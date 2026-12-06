const sequelize = require('../../config/database');
const { seedDevData } = require('../../scripts/seed-dev-data');
const { istDateString } = require('../../utils/istDate');

// 15:00 IST today
const now = new Date(`${istDateString()}T15:00:00+05:30`);
const q = (sql) => sequelize.query(sql, { type: 'SELECT' });

test('deterministic seed with live, completed, re-entry and anomaly visits', async () => {
  const first = await seedDevData({ sequelize, days: 3, people: 40, seed: 42, now });
  expect(first.sessions).toBeGreaterThan(0);
  expect(first.people).toBe(40);

  const [today] = await q(`SELECT COUNT(*) AS n FROM library_sessions
                            WHERE session_status = 'active' AND CAST(entry_time AS date) = CURRENT_DATE
                              AND entry_time <= LOCALTIMESTAMP`);
  // if the test runs before 15:00 IST the "still inside" visits are in the future; only assert after
  if (new Date() >= now) expect(today.n).toBeGreaterThan(0);

  const [odd] = await q(`SELECT COUNT(*) FILTER (WHERE session_status = 'anomaly') AS anomaly,
                                COUNT(*) FILTER (WHERE session_status = 'completed' AND exit_log_id IS NULL) AS reentry
                           FROM library_sessions`);
  expect(odd.anomaly + odd.reentry).toBeGreaterThan(0);

  const second = await seedDevData({ sequelize, days: 3, people: 40, seed: 42, now });
  expect(second).toEqual(first);
});

test('refuses to run in production', async () => {
  const old = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  await expect(seedDevData({ sequelize })).rejects.toThrow(/production/);
  process.env.NODE_ENV = old;
});
