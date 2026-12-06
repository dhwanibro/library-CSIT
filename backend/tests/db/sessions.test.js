const {
  truncateLibraryData, insertEntry, insertExit, istToday, istDaysAgo, call, sessions, scalar,
} = require('../helpers/db');

beforeEach(truncateLibraryData);

test('entry then exit → completed with duration', async () => {
  await insertEntry('S1', istDaysAgo(1, 10, 0));
  await insertExit('S1', istDaysAgo(1, 12, 30));
  await call('compute_library_sessions');
  expect(await sessions()).toEqual([
    expect.objectContaining({ employee_code: 'S1', session_status: 'completed', duration_minutes: 150 }),
  ]);
});

test('re-entry without exit closes first session at re-entry; exit_log_id stays null', async () => {
  await insertEntry('S2', istToday(9, 0));
  await insertEntry('S2', istToday(11, 0));
  await call('compute_library_sessions');
  const [first, second] = await sessions('S2');
  expect(first).toMatchObject({ session_status: 'completed', duration_minutes: 120, exit_log_id: null });
  expect(second).toMatchObject({ session_status: 'active', exit_time: null });
});

test('re-entry closes an already-active session on a later run (phase 1)', async () => {
  await insertEntry('S6', istToday(9, 0));
  await call('compute_library_sessions');
  await insertEntry('S6', istToday(10, 15));
  const [r] = await call('compute_library_sessions');
  expect(r).toEqual({ new_sessions: 1, updated_sessions: 0, reentry_closed: 1 });
  const [first, second] = await sessions('S6');
  expect(first).toMatchObject({ session_status: 'completed', duration_minutes: 75, exit_log_id: null });
  expect(second).toMatchObject({ session_status: 'active' });
});

test('exit arriving on a later sync completes an active session (phase 3)', async () => {
  await insertEntry('S3', istToday(0, 5));
  await call('compute_library_sessions');
  await insertExit('S3', istToday(0, 50));
  await call('compute_library_sessions');
  expect((await sessions('S3'))[0]).toMatchObject({ session_status: 'completed', duration_minutes: 45 });
});

test('exit after closing time is not matched; auto-close marks anomaly at 02:00', async () => {
  await insertEntry('S4', istDaysAgo(2, 22, 0));
  await insertExit('S4', istDaysAgo(1, 3, 0));
  await call('compute_library_sessions');
  await call('auto_close_library_sessions');
  expect((await sessions('S4'))[0]).toMatchObject({ session_status: 'anomaly', duration_minutes: 240 });
});

test('library_closing_time boundaries', async () => {
  expect(await scalar("SELECT library_closing_time(TIMESTAMP '2026-12-05 01:59')")).toEqual(new Date('2026-12-05T02:00:00+05:30'));
  expect(await scalar("SELECT library_closing_time(TIMESTAMP '2026-12-05 02:00')")).toEqual(new Date('2026-12-06T02:00:00+05:30'));
});

test('compute is idempotent', async () => {
  await insertEntry('S5', istToday(8, 0));
  await call('compute_library_sessions');
  expect((await call('compute_library_sessions'))[0]).toEqual({ new_sessions: 0, updated_sessions: 0, reentry_closed: 0 });
});
