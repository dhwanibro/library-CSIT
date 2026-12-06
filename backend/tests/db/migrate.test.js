const { resetTestSchema } = require('../helpers/db');
const { migrate } = require('../../db/migrate');
const sequelize = require('../../config/database');

test('migrations create every table and are idempotent', async () => {
  await resetTestSchema();
  expect(await migrate({ schema: 'library_test', sequelize })).toEqual([]);
  const rows = await sequelize.query(
    // (aliased: Sequelize rewrites results of the exact text "SELECT table_name FROM information_schema.tables")
    "SELECT t.table_name FROM information_schema.tables t WHERE t.table_schema='library_test' ORDER BY 1",
    { type: 'SELECT' },
  );
  expect(rows.map((r) => r.table_name)).toEqual(
    expect.arrayContaining([
      'ActivityTrackers', 'RoleSettings', 'Roles', 'Users', 'database_access', 'library_entry_logs',
      'library_exit_logs', 'library_master', 'library_sessions', 'schema_migrations', 'sync_metadata',
    ]),
  );
});

test('helper functions', async () => {
  const [r] = await sequelize.query(
    "SELECT hour_label(0) a, hour_label(13) b, hour_label_long(12) c, minutes_between(TIMESTAMP '2026-01-01 10:00', TIMESTAMP '2026-01-01 11:59:59') d",
    { type: 'SELECT' },
  );
  expect(r).toEqual({ a: '12 AM', b: '1 PM', c: '12:00 PM', d: 119 });
});

test('seed roles exist with 2FA disabled', async () => {
  const rows = await sequelize.query(
    `SELECT r.name, s.setting_value FROM "Roles" r JOIN "RoleSettings" s ON s.role_id = r.id WHERE s.setting_key = '2fa_enabled' ORDER BY 1`,
    { type: 'SELECT' },
  );
  expect(rows).toEqual([{ name: 'admin', setting_value: 'false' }, { name: 'user', setting_value: 'false' }]);
});
