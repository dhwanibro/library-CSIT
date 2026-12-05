# PostgreSQL Backend + Real-Data Frontend Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move the FLAME Library Analytics backend from MySQL to PostgreSQL, harden it, and make every frontend page read real data from the API: no demo mode, no hardcoded or random numbers.

**Architecture:** One PostgreSQL database (`library_db`) holds auth tables, gate-log tables, analytics views and SQL functions, created by numbered SQL migrations run by a small Node runner. Session building (entry + exit → visit) moves out of the Python sync job into PL/pgSQL functions, so the sync job, the dev seeder and the tests all share one implementation. The React frontend keeps its pages and talks only to `/api/*`. The librarian's monthly report moves from a bundled JSON file into the database and is served by `/api/reports/monthly`.

**Tech Stack:** Node 22, Express 4, Sequelize 6 + `pg`, PostgreSQL 17, Jest + Supertest, Python 3.11 via `uv` (SQLAlchemy + `psycopg` 3, `pyodbc` for the eSSL source), React 18 + Vite 5 + Chakra UI, Vitest (added for frontend helpers).

**Spec:** There is no separate spec document. The requirements are the requester's instructions (copied in "Requirements" below) plus the endpoint contract in `PROJECT_CHANGES_AND_INTEGRATION.md` §7.3. Read both before starting.

## Requirements (from the requester, verbatim intent)

1. Backend uses **PostgreSQL, not MySQL**. A role, database and password already exist (see Global Constraints). The backend must connect to them.
2. **Enhance the backend** (correctness, security, cleanup).
3. The new frontend **stops using mock data** and has **proper API connectors**.
4. Everything must be shown working from a code perspective (tests + a local end-to-end run). **Deployment is out of scope** for this plan.

## Global Constraints

- Repository: `/home/library/library-CSIT`. Folders are `backend/` (Express API + Python jobs) and `frontend/` (React). They were just renamed from `server/` and `Updated frontend code/`. Never reintroduce the old names.
- Work on branch `feat/postgres-real-data`. One commit per task. **Do not push.**
- Database credentials live only in `backend/.env`, which already exists and is git-ignored. Never print, commit or copy `DB_PASSWORD`, `JWT_SECRET`, `TOKEN_ENCRYPTION_KEY` or `ADMIN_PASSWORD`. Read them with dotenv.
- PostgreSQL: host `localhost`, port `5432`, database `library_db`, role `library_app` (it owns the database). The database default timezone is already `Asia/Kolkata`. `library_app` cannot create databases, so **tests use a separate schema `library_test` inside `library_db`**, not a separate database.
- Re-creating the role or database: `bash backend/scripts/setup_postgres.sh` (needs sudo; a human runs it). Do not run it yourself.
- Ports on this machine: backend `3001`. **5173 and 4001 are taken by another user's processes**, so the frontend dev server runs on **5174**.
- Gate times from eSSL are **IST wall-clock values**. Store them as `timestamp` (without time zone). In SQL use `LOCALTIMESTAMP` and `CURRENT_DATE`, never `NOW()`. In JS, "today" is `istDateString()` (Task 1), never `new Date().toISOString().split('T')[0]`.
- **API response field names and shapes must not change.** `PROJECT_CHANGES_AND_INTEGRATION.md` §7.3 is the contract the pages depend on. Only additions are allowed.
- Library capacity is **430 seats** (`LIBRARY_CAPACITY` in the existing controller).
- Library "day" closes at **02:00**: an entry from 02:00–23:59 on day D closes at D+1 02:00; an entry from 00:00–01:59 on day D closes at D 02:00.
- Python: run everything through `uv` from the repo root (`uv run python …`). `pyproject.toml` at the repo root is the single dependency list.
- Library-level SQL with Sequelize: keep using `replacements` (`?` or `:name`), never string-concatenate user input. In queries that use named replacements, write casts as `CAST(x AS date)`, not `x::date`.
- No new frontend UI libraries. Use the existing Chakra components, `StatTile` and `Panel` (`frontend/src/components/common/StatTile.jsx`), and pass `error` so failures show "Unavailable · Retry".

## Review Focus

1. **pg returns `COUNT()`/`SUM()` as strings (bigint) and `NUMERIC` as strings.** The pages then show `"12" + "3" = "123"` or `NaN`. Expect numbers in JSON. Pinned by Task 1 (`db type parsers`) and asserted in Task 4/5 response tests (`typeof … === 'number'`).
2. **Day boundaries in IST.** Between 00:00 and 05:30 IST the UTC date is yesterday, so "today" endpoints would show yesterday's data. Expect IST. Pinned by Task 1 (`istDateString`) and Task 3 (02:00 closing-time cases).
3. **Empty database or no visits today.** Expect `200` with zeros or `[]`, never `500` and never `null` where the contract has a number. Pinned in Task 4 (`empty day` tests) and Task 5.
4. **Malformed query parameters** (`startDate=abc`, `limit=-5`, `limit=1;drop`, `gender=<script>`). Expect `400 {code:'BAD_REQUEST', message}`, not a `500` that leaks SQL. Pinned by Task 7 (`validateLibraryQuery`).
5. **Database down while the UI is open.** Expect `/api/health` → `503 {api:'ok', db:'down'}`, and page tiles show "Unavailable · Retry" instead of 0 or fake numbers. Pinned by Task 7 (health test) and Task 12 (no fallback data in the footfall page).

---

## File Structure

**Backend: created**
- `backend/db/migrate.js`: migration runner (`migrate({ schema })`). Also the CLI behind `npm run db:migrate`.
- `backend/db/migrations/001_helpers_and_auth.sql`: helper SQL functions plus the `Roles`, `Users`, `RoleSettings` and `ActivityTrackers` tables.
- `backend/db/migrations/002_library_tables.sql`: `library_master`, the entry/exit logs, `library_sessions`, `sync_metadata`, `database_access`.
- `backend/db/migrations/003_library_views.sql`: every `v_*` view, ported.
- `backend/db/migrations/004_session_functions.sql`: `library_closing_time()`, `compute_library_sessions()`, `auto_close_library_sessions()`.
- `backend/db/migrations/005_monthly_report.sql`: the monthly report series and values tables.
- `backend/db/seed/monthlyReport.json`: moved from `frontend/src/data/monthlyReport.json` with `git mv`.
- `backend/utils/istDate.js`: `istDateString()`.
- `backend/middleware/validateQuery.js`: `validateLibraryQuery`.
- `backend/controllers/library/live.js`, `historical.js`, `reports.js`, `databaseAccess.js`, `index.js`: `libraryController.js` split by area.
- `backend/controllers/reportController.js` + `backend/routes/reportRoutes.js`: `/api/reports/monthly`.
- `backend/scripts/import-monthly-report.js`, `backend/scripts/seed-dev-data.js`.
- `backend/sync/library_sync.py`, `backend/sync/historical_backfill.py`, `backend/sync/maintenance.py`: the ported Python jobs.
- `backend/tests/helpers/db.js` plus `backend/tests/**/*.test.js` (listed in each task).

**Backend: deleted** (git history keeps them): `backend/schema_initialization/`, `backend/controllers/libraryController.js` (after the split), `backend/authController.js` (stale duplicate of `controllers/authController.js`), `backend/config/essl.js`, `backend/config/infirmary.js`, `backend/chat_bot/`, `backend/library_sync.py`, `backend/library_sync2.py`, `backend/library_transfer_historical.py`, `backend/library_cleanup.py`, `backend/library_delete_data.py`, `backend/requirements.txt`, `backend/utils/dashboardPDF.js`, and the unused models (Task 7 lists them).

**Frontend: created**
- `frontend/src/services/reportService.js`, `frontend/src/hooks/useMonthlyReport.js`, `frontend/src/data/reportHelpers.test.js`, `frontend/src/hooks/useReportPreview.js`.

**Frontend: deleted:** `frontend/src/demo/`, `frontend/dist-demo/`, `frontend/Start demo.command`, `frontend/stats.html`, `frontend/src/data/monthlyReport.json` (moved), `frontend/src/pages/LibraryManagement.jsx`, `frontend/src/services/chatbotService.js`, `frontend/src/pages/library/*UNUSED*.jsx`, `frontend/src/pages/library/FootfallData.jsx` (not routed), `frontend/src/components/layout/Sidebar090720250615pm.jsx`.

---

### Task 0: Working branch and local setup

The folder renames, updated path references, `backend/scripts/setup_postgres.sh` and this plan are already committed on `main`.

- [ ] **Step 1:** `git pull` on `main`, then `git checkout -b feat/postgres-real-data`
- [ ] **Step 2:** If `backend/.env` is missing (a fresh clone), create it with `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `JWT_SECRET`, `TOKEN_ENCRYPTION_KEY`, `ADMIN_USERNAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `PORT=3001`, `FRONTEND_URL=http://localhost:5174` and `AUTH_DEV_LOG_CODES=true` (generate the secrets randomly), then have a human run `bash backend/scripts/setup_postgres.sh`.
- [ ] **Step 3:** In `.gitignore`, delete the lines `test.*`, `*.test.js` and `*.spec.js` under "# Testing files" so tests can be committed.
- [ ] **Step 4:** `git add .gitignore && git commit -m "chore: allow test files to be committed"`

---

### Task 1: PostgreSQL connection layer

**Files:**
- Modify: `backend/config/database.js` (rewrite), `backend/config/library_database.js` (re-export), `backend/package.json`
- Create: `backend/utils/istDate.js`
- Modify: `backend/tests/setup.js`
- Test: `backend/tests/db/connection.test.js`, `backend/tests/utils/istDate.test.js`

**Interfaces:**
- Produces: `require('../config/database')` → a Sequelize instance (dialect `postgres`). `require('../config/library_database')` → **the same instance** (one database now). `istDateString(date?: Date): string` gives `'YYYY-MM-DD'` in Asia/Kolkata. Env `DB_SCHEMA` (default `public`) sets `search_path`.

- [ ] **Step 1: Write failing tests**

```js
// tests/utils/istDate.test.js
const { istDateString } = require('../../utils/istDate');
test('istDateString uses IST, not UTC', () => {
  expect(istDateString(new Date('2026-12-04T20:00:00Z'))).toBe('2026-12-05'); // 01:30 IST
  expect(istDateString(new Date('2026-12-05T18:29:00Z'))).toBe('2026-12-05'); // 23:59 IST
});

// tests/db/connection.test.js
const sequelize = require('../../config/database');
const { QueryTypes } = require('sequelize');
test('connects with IST timezone and the test schema', async () => {
  const [row] = await sequelize.query(
    "SELECT current_setting('TimeZone') AS tz, current_schema() AS schema", { type: QueryTypes.SELECT });
  expect(row).toEqual({ tz: 'Asia/Kolkata', schema: 'library_test' });
});
test('db type parsers return numbers and plain dates', async () => {
  const [row] = await sequelize.query(
    "SELECT COUNT(*) AS c, 12.50::numeric AS n, DATE '2026-12-05' AS d, TIMESTAMP '2026-12-05 10:00:00' AS ts",
    { type: QueryTypes.SELECT });
  expect(row.c).toBe(1);
  expect(row.n).toBe(12.5);
  expect(row.d).toBe('2026-12-05');
  expect(row.ts.toISOString()).toBe('2026-12-05T04:30:00.000Z');
});
test('library_database is the same connection', () => {
  expect(require('../../config/library_database')).toBe(sequelize);
});
```

- [ ] **Step 2:** Update `tests/setup.js`: load `../.env` first (`require('dotenv').config({ path: path.join(__dirname, '../.env') })`), then force `process.env.DB_SCHEMA = 'library_test'` and `NODE_ENV = 'test'`, and keep the existing token defaults. Remove the `.env.test` load and the second `librarySequelize.close()` (it is the same instance now; closing it twice throws). In the `beforeAll` of a new global setup, `CREATE SCHEMA IF NOT EXISTS library_test` (Task 2 replaces this with migrations).
- [ ] **Step 3:** Run `cd backend && npx jest tests/db tests/utils`. Expected: FAIL (mysql dialect / module not found).
- [ ] **Step 4: Implement.**
  - `npm uninstall mysql2 && npm install pg pg-hstore`.
  - `config/database.js`: `dialect: 'postgres'`, credentials from `DB_*`, `timezone: '+05:30'`, `logging: false`, the same pool settings as today, `dialectOptions: { options: \`-c search_path=${schema} -c TimeZone=Asia/Kolkata\` }`. Validate `schema` against `/^[a-z_][a-z0-9_]*$/` and throw at startup otherwise. Before creating the instance, register these pg type parsers (`require('pg').types.setTypeParser`): `20` → `parseInt(v, 10)`, `1700` → `parseFloat`, `1082` → identity (keep the `'YYYY-MM-DD'` string), `1114` → `new Date(v.replace(' ', 'T') + '+05:30')`. Keep the "connected / continuing without DB" logging, but say PostgreSQL.
  - `config/library_database.js`: `module.exports = require('./database');`
  - `utils/istDate.js`: `istDateString` using `Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year:'numeric', month:'2-digit', day:'2-digit' })`.
- [ ] **Step 5:** Run `npx jest tests/db tests/utils`. Expected: PASS (4 tests).
- [ ] **Step 6:** Commit: `git add backend && git commit -m "feat(backend): connect to PostgreSQL with IST-safe type parsing"`

---

### Task 2: Migrations: helpers, auth and library tables

**Files:**
- Create: `backend/db/migrate.js`, `backend/db/migrations/001_helpers_and_auth.sql`, `backend/db/migrations/002_library_tables.sql`, `backend/tests/helpers/db.js`, `backend/tests/globalSetup.js`
- Modify: `backend/package.json` (scripts `db:migrate`, `test`), `backend/jest.config.js` (`globalSetup`)
- Delete: `backend/schema_initialization/` (all four `.sql` files plus `test_library_views.sql`)
- Test: `backend/tests/db/migrate.test.js`

**Interfaces:**
- Consumes: `config/database` (Task 1).
- Produces:
  - `migrate({ schema = process.env.DB_SCHEMA || 'public', sequelize }) → Promise<string[]>` (filenames newly applied). It creates the schema if missing, creates `schema_migrations(filename text primary key, applied_at timestamptz default now())`, and applies each `db/migrations/*.sql` not yet recorded, in filename order, each in its own transaction.
  - CLI: `npm run db:migrate` (runs `node db/migrate.js`).
  - `tests/helpers/db.js`: `resetTestSchema()` (drop `library_test` cascade, then `migrate`), `truncateLibraryData()`, `insertPerson({ code, name, batch, gender })`, `insertEntry(code, 'YYYY-MM-DD HH:MM')`, `insertExit(code, 'YYYY-MM-DD HH:MM')`, `istToday(hh, mm) → 'YYYY-MM-DD HH:MM'`, `istDaysAgo(n, hh, mm)`.
  - SQL helper functions (in 001): `minutes_between(a timestamp, b timestamp) returns int` (floor of the difference in minutes), `hour_label(h int) returns text` (`'12 AM'`, `'1 AM'` … `'11 PM'`), `hour_label_long(h int) returns text` (`'12:00 AM'` … `'11:00 PM'`), and a trigger function `set_updated_at()`.

- [ ] **Step 1: Write the failing test**

```js
// tests/db/migrate.test.js
const { resetTestSchema } = require('../helpers/db');
const { migrate } = require('../../db/migrate');
const sequelize = require('../../config/database');
test('migrations create every table and are idempotent', async () => {
  await resetTestSchema();
  expect(await migrate({ schema: 'library_test', sequelize })).toEqual([]);
  const rows = await sequelize.query(
    "SELECT table_name FROM information_schema.tables WHERE table_schema='library_test' ORDER BY 1",
    { type: 'SELECT' });
  expect(rows.map(r => r.table_name)).toEqual(expect.arrayContaining([
    'ActivityTrackers','RoleSettings','Roles','Users','database_access','library_entry_logs',
    'library_exit_logs','library_master','library_sessions','schema_migrations','sync_metadata']));
});
test('helper functions', async () => {
  const [r] = await sequelize.query(
    "SELECT hour_label(0) a, hour_label(13) b, hour_label_long(12) c, minutes_between(TIMESTAMP '2026-01-01 10:00', TIMESTAMP '2026-01-01 11:59:59') d",
    { type: 'SELECT' });
  expect(r).toEqual({ a: '12 AM', b: '1 PM', c: '12:00 PM', d: 119 });
});
test('seed roles exist with 2FA disabled', async () => {
  const rows = await sequelize.query(
    `SELECT r.name, s.setting_value FROM "Roles" r JOIN "RoleSettings" s ON s.role_id = r.id WHERE s.setting_key = '2fa_enabled' ORDER BY 1`,
    { type: 'SELECT' });
  expect(rows).toEqual([{ name: 'admin', setting_value: 'false' }, { name: 'user', setting_value: 'false' }]);
});
```

- [ ] **Step 2:** Run it. Expected: FAIL (`Cannot find module '../../db/migrate'`).
- [ ] **Step 3: Write `001_helpers_and_auth.sql`.** Port `auth_schema.sql`, plus an `ActivityTrackers` table that matches `models/ActivityTracker.js` (`id`, `performedBy int REFERENCES "Users"(id) ON DELETE SET NULL`, `activityType varchar(255) NOT NULL`, `details jsonb`, `"createdAt" timestamptz NOT NULL DEFAULT now()`). Quote every mixed-case identifier, because Sequelize quotes them. Conversions: `AUTO_INCREMENT` → `integer GENERATED BY DEFAULT AS IDENTITY`; `JSON` → `jsonb`; `TINYINT(1)` → `boolean`; `DATETIME` → `timestamptz` (auth tables only); `ON UPDATE CURRENT_TIMESTAMP` → a `BEFORE UPDATE` trigger using `set_updated_at()` that sets `NEW."updatedAt"` (write a second trigger function `set_updated_at_camel()` for the camelCase tables). Seed roles with `INSERT … ON CONFLICT (name) DO NOTHING`, and RoleSettings `2fa_enabled='false'` with `ON CONFLICT (role_id, setting_key) DO UPDATE SET setting_value = EXCLUDED.setting_value`. No `USE`, no `ENGINE`, no schema-qualified names (the runner sets `search_path`).
- [ ] **Step 4: Write `002_library_tables.sql`.** Port the five tables from `library_schema.sql`, plus `database_access`. Gate times (`log_date`, `entry_time`, `exit_time`, `dob`) → `timestamp`; `created_at`/`updated_at`/`synced_at` → `timestamptz DEFAULT now()` with `set_updated_at()` triggers; `LONGBLOB` → `bytea`; `ENUM` → `text NOT NULL DEFAULT 'active' CHECK (session_status IN ('active','completed','anomaly'))`; `entry_last_id BIGINT` stays `bigint`. Keep every UNIQUE constraint (they become the `ON CONFLICT` targets): `library_master(employee_id)`, logs `(employee_code, log_date)`, `library_sessions(entry_log_id)`, `database_access(access_date)`. Keep the indexes, and add `library_sessions(session_status, entry_time)`. Seed `sync_metadata` id 1 with `ON CONFLICT DO NOTHING`.
- [ ] **Step 5: Write `db/migrate.js`** with the signature above. The CLI path (`require.main === module`) loads `backend/.env`, runs migrate, prints the applied filenames, and exits non-zero on error. **Run each file's SQL as one multi-statement `sequelize.query(sql, { raw: true, transaction })`, because the files contain `$$` function bodies.** Do not split on `;`.
- [ ] **Step 6:** Add `tests/globalSetup.js`. It loads `.env`, sets `DB_SCHEMA=library_test`, and calls `resetTestSchema()` once before all tests. Wire it in `jest.config.js` as `globalSetup`. Remove the temporary `CREATE SCHEMA` from Task 1.
- [ ] **Step 7:** Run `npx jest tests/db`. Expected: PASS. Then run `npm run db:migrate` against the real `public` schema. Expected: it prints `001_helpers_and_auth.sql`, `002_library_tables.sql`. A second run prints nothing.
- [ ] **Step 8:** `git rm -r backend/schema_initialization` and commit: `"feat(db): PostgreSQL migrations for auth and library tables"`

---

### Task 3: Session building as SQL functions

The rules are today in `backend/library_sync2.py`, `compute_sessions()` and `auto_close_sessions()` (lines 127–630). Port them exactly.

**Files:**
- Create: `backend/db/migrations/004_session_functions.sql` (the number leaves room for Task 4's `003`; the runner orders by filename, so creating 004 first is fine)
- Test: `backend/tests/db/sessions.test.js`

**Interfaces:**
- Produces (SQL, in the migration schema):
  - `library_closing_time(t timestamp) returns timestamp`: `date(t) + interval '2 hours'` if `extract(hour from t) < 2`, else `date(t) + interval '26 hours'`.
  - `compute_library_sessions() returns table(new_sessions int, updated_sessions int, reentry_closed int)`: runs, in order, Phase 1 (close active sessions at the earliest re-entry when there is no exit in between), Phase 2 (insert a session for every entry log that has none: `exit = first exit after entry and before min(next entry, closing)`; else the next entry; else NULL; status `completed` if either exists, otherwise `active`; `exit_log_id`/`exit_device_*` only from a real exit; `ON CONFLICT (entry_log_id) DO NOTHING`), and Phase 3 (fill active sessions whose matching exit has now arrived).
  - `auto_close_library_sessions() returns int`: active sessions with no exit log where `LOCALTIMESTAMP >= library_closing_time(entry_time)` get `exit_time = library_closing_time(entry_time)`, `status = 'anomaly'` and the duration filled in.
  - Durations always use `minutes_between(entry_time, exit_time)`.

- [ ] **Step 1: Write failing tests** (use `tests/helpers/db.js`; `beforeEach(truncateLibraryData)`):

```js
test('entry then exit → completed with duration', async () => {
  await insertEntry('S1', istDaysAgo(1, 10, 0)); await insertExit('S1', istDaysAgo(1, 12, 30));
  await call('compute_library_sessions');
  expect(await sessions()).toEqual([expect.objectContaining({ employee_code: 'S1', session_status: 'completed', duration_minutes: 150 })]);
});
test('re-entry without exit closes first session at re-entry; exit_log_id stays null', async () => {
  await insertEntry('S2', istToday(9, 0)); await insertEntry('S2', istToday(11, 0));
  await call('compute_library_sessions');
  const [first, second] = await sessions('S2');
  expect(first).toMatchObject({ session_status: 'completed', duration_minutes: 120, exit_log_id: null });
  expect(second).toMatchObject({ session_status: 'active', exit_time: null });
});
test('exit arriving on a later sync completes an active session (phase 3)', async () => {
  await insertEntry('S3', istToday(0, 5)); await call('compute_library_sessions');
  await insertExit('S3', istToday(0, 50)); await call('compute_library_sessions');
  expect((await sessions('S3'))[0]).toMatchObject({ session_status: 'completed', duration_minutes: 45 });
});
test('exit after closing time is not matched; auto-close marks anomaly at 02:00', async () => {
  await insertEntry('S4', istDaysAgo(2, 22, 0)); await insertExit('S4', istDaysAgo(1, 3, 0));
  await call('compute_library_sessions'); await call('auto_close_library_sessions');
  expect((await sessions('S4'))[0]).toMatchObject({ session_status: 'anomaly', duration_minutes: 240 });
});
test('library_closing_time boundaries', async () => {
  expect(await scalar("SELECT library_closing_time(TIMESTAMP '2026-12-05 01:59')")).toEqual(new Date('2026-12-05T02:00:00+05:30'));
  expect(await scalar("SELECT library_closing_time(TIMESTAMP '2026-12-05 02:00')")).toEqual(new Date('2026-12-06T02:00:00+05:30'));
});
test('compute is idempotent', async () => {
  await insertEntry('S5', istToday(8, 0)); await call('compute_library_sessions');
  expect((await call('compute_library_sessions'))[0]).toEqual({ new_sessions: 0, updated_sessions: 0, reentry_closed: 0 });
});
```
(Add small local helpers `call(fn)`, `sessions(code?)` ordered by `entry_time`, and `scalar(sql)` to `tests/helpers/db.js`.) Note the S3 case: entries made at 00:05 IST "today" stay open until 02:00, so it is deterministic whenever the test runs.

- [ ] **Step 2:** Run `npx jest tests/db/sessions.test.js`. Expected: FAIL (function does not exist).
- [ ] **Step 3:** Write the three functions in `plpgsql`. Use `UPDATE … SET … FROM (subquery) m WHERE s.id = m.session_id` in place of MySQL's `UPDATE … JOIN`. Use `GET DIAGNOSTICS n = ROW_COUNT` for the counts.
- [ ] **Step 4:** Run the tests. Expected: PASS (6).
- [ ] **Step 5:** Commit: `"feat(db): compute and auto-close library sessions in SQL"`

---

### Task 4: Views and live endpoints

**Files:**
- Create: `backend/db/migrations/003_library_views.sql`, `backend/controllers/library/live.js`, `backend/controllers/library/index.js`
- Modify: `backend/routes/libraryRoutes.js` (require `../controllers/library`)
- Delete: `backend/models/LibraryTodayFootfall.js` (it is replaced by the raw query that already exists)
- Test: `backend/tests/library/live.test.js`

**Interfaces:**
- Produces: `controllers/library/index.js` re-exports **every** function that `libraryController.js` exports, with the same names. Until Tasks 5–6 move them, `index.js` takes the not-yet-ported functions from the old `libraryController.js`. Later tasks move functions into `historical.js`, `reports.js` and `databaseAccess.js`, and Task 6 deletes `libraryController.js`.
- Views keep their names and column names: `v_active_sessions`, `v_today_footfall`, `v_department_footfall`, `v_batch_live_count`, `v_hourly_entries_today`, `v_duration_distribution`, `v_latest_entries`, `v_peak_hour_today`, `v_gender_distribution`, `v_current_hour_entries`, `v_duration_statistics`, `v_dashboard_summary`.

**MySQL → PostgreSQL translation (use it in Tasks 4–6):**

| MySQL | PostgreSQL |
|---|---|
| `NOW()` / `CURDATE()` | `LOCALTIMESTAMP` / `CURRENT_DATE` |
| `TIMESTAMPDIFF(MINUTE,a,b)` | `minutes_between(a,b)` |
| `TIMESTAMPDIFF(SECOND,a,b)` | `extract(epoch from (b - a))` |
| `HOUR(x)`, `YEAR(x)`, `MONTH(x)` | `extract(hour from x)::int` (likewise for year and month) |
| `DAYNAME(x)` / `DAYOFWEEK(x)` (1 = Sunday) / `MONTHNAME(x)` | `trim(to_char(x,'Day'))` / `extract(dow from x)::int + 1` / `trim(to_char(x,'Month'))` |
| `DATE_FORMAT(x,'%h:%i %p')`, `'%b %Y'`, `'%Y-%m'`, `'%a, %b %d'` | `to_char(x,'HH12:MI AM')`, `'Mon YYYY'`, `'YYYY-MM'`, `'Dy, Mon DD'` |
| `DATE_ADD(x, INTERVAL 1 HOUR)` | `x + interval '1 hour'` |
| `IFNULL` | `COALESCE` |
| `REGEXP '^(UG|PG)'` | `~ '^(UG|PG)'` |
| hour-label `CASE` blocks | `hour_label(h)` / `hour_label_long(h)` |
| `ROUND(expr, 2)` on float/epoch | `ROUND((expr)::numeric, 2)` |
| `a / b` with two integers | `a::numeric / b`, because PostgreSQL integer division truncates (for example `MAX(active_count) / 430`) |
| `LPAD(int, …)` | `lpad(x::text, …)` |
| `WITH RECURSIVE hours …` | `generate_series(start, end, interval '1 hour')` |
| `INSERT IGNORE` / `ON DUPLICATE KEY UPDATE` | `ON CONFLICT … DO NOTHING` / `ON CONFLICT (key) DO UPDATE SET c = EXCLUDED.c` |

PostgreSQL also requires every non-aggregated `SELECT` column to appear in `GROUP BY`, and `ORDER BY` in an aggregate query to name an output alias or a grouped expression. Fix each query that MySQL accepted loosely.

- [ ] **Step 1: Write failing tests.** Use supertest on `require('../../app').app`, the auth header from `tests/helpers/testHelpers.js` (`generateTestToken` plus `x-device-id: test-device`, `user-agent: test-agent`), and `beforeEach(truncateLibraryData)`. Seed: 3 people (`S1` UG/Male, `S2` UG/Female, `S3` PG/Female). Today: `S1` in 09:10 still inside; `S2` in 09:40, out 10:40; `S3` in 10:05 still inside. Then call `compute_library_sessions`. Assert:
  - `GET /api/library/occupancy/live` → `currently_active: 2, total_sessions: 3, unique_visitors: 3`, all numbers.
  - `GET /hourly-entries` → `[{hour:9, entry_count:2, hour_label:'9 AM'}, {hour:10, entry_count:1, hour_label:'10 AM'}]` (match with `toMatchObject` on each item).
  - `GET /peak-hour` → `{peak_hour:9, peak_count:2, peak_time:'9:00 AM'}`.
  - `GET /batch-wise-count` → 2 rows, each with numeric `total_count`, `male_count`, `female_count`, `percentage`, and the percentages sum to 100.
  - `GET /gender-distribution`, `/duration-distribution`, `/current-hour`, `/duration-statistics`, `/dashboard-summary`, `/latest-entries` → 200, with the fields named in the views (`latest-entries` has `entry_time_formatted` like `'09:10 AM'`).
  - **Empty day:** after truncating, `/occupancy/live` → `currently_active: 0`, `/hourly-entries` → `[]`, `/dashboard-summary` → 200, `/duration-statistics` → 200.
  - Each route without a token → 401.
- [ ] **Step 2:** Run them. Expected: FAIL (views missing).
- [ ] **Step 3:** Write `003_library_views.sql`, porting `library_schema.sql`'s three views and all of `library_views_enhanced.sql` with the table above (`CREATE OR REPLACE VIEW`; order the file so each view follows the views it depends on).
- [ ] **Step 4:** Move the live handlers (`getLiveOccupancy` through `getDashboardSummary`, plus `getActiveSessions`, `getFootfallData`) into `controllers/library/live.js`. Rewrite only their SQL (for example `getLatestEntries` uses `to_char(entry_time,'HH12:MI AM')`). Replace the `new Date().toISOString().split('T')[0]` fallback with `istDateString()`.
- [ ] **Step 5:** Run `npx jest tests/library/live.test.js`. Expected: PASS.
- [ ] **Step 6:** Commit: `"feat(api): live library endpoints on PostgreSQL views"`

---

### Task 5: Historical / filtered endpoints

**Files:**
- Create: `backend/controllers/library/historical.js`
- Modify: `backend/controllers/library/index.js`
- Test: `backend/tests/library/historical.test.js`

**Interfaces:**
- Produces: the same names and response shapes for `getFootfallFiltered`, `getFootfallSummary`, `getHourlyPattern`, `getTopUsers`, `getBatchComparison`, `getWeeklyPattern`, `getMonthlyTrend`, `getDurationBreakdown`, `getBatchDistribution`, `getPeakDay`, `getCapacityUtilization`, `getOccupancyRate`.

- [ ] **Step 1: Write failing tests.** Seed 4 people across 2 batches and 2 genders, and visits on 3 past days (use `istDaysAgo`) with known durations. Assert, for `startDate`/`endDate` covering them:
  - `/footfall-filtered` → one row per day, newest first, `unique_visitors`/`total_sessions` numeric, `date` as `'YYYY-MM-DD'`.
  - `/footfall-summary` counts a person who came on two days **once** in `unique_visitors`.
  - `/footfall-summary?gender=Female` and `?batch=<batch>` filter correctly.
  - `/hourly-pattern?date=…` → exactly 24 rows, `hour` 0–23, `entries`/`exits` numeric.
  - `/top-users?limit=2` → 2 rows ordered by `total_duration_minutes` desc.
  - `/weekly-pattern` → `day_name` like `'Monday'` (no trailing spaces), `day_num` 1–7 with Sunday = 1.
  - `/monthly-trend?year=<yyyy>` → `month_name` without padding.
  - `/capacity-utilization` → `peak_utilization_percent` > 0 with 3 people present (the integer-division regression), `total_capacity: 430`.
  - `/peak-day`, `/occupancy-rate`, `/duration-breakdown`, `/batch-distribution`, `/batch-comparison` → 200 with the field names used today.
  - A range with no data → 200 with zeros or `[]` on every one of these routes.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Move these handlers into `historical.js` and port their SQL with the Task 4 table. `getCapacityUtilization`/`getOccupancyRate` use `generate_series(CAST(:startDate AS timestamp), CAST(:endDate AS timestamp) + interval '23 hours', interval '1 hour')`. `getTopUsers` passes `limit` as a validated integer (Task 7 adds the validator; here, `Math.min(Math.max(parseInt(limit,10) || 10, 1), 100)`).
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit: `"feat(api): historical footfall endpoints on PostgreSQL"`

---

### Task 6: Reports, report preview, database access

**Files:**
- Create: `backend/controllers/library/reports.js`, `backend/controllers/library/databaseAccess.js`
- Modify: `backend/controllers/library/index.js`, `backend/routes/libraryRoutes.js` (add `GET /report-preview`), `backend/app.js` (PDF cleanup path)
- Delete: `backend/controllers/libraryController.js`
- Test: `backend/tests/library/reports.test.js`

**Interfaces:**
- Produces:
  - Existing: `generateFullDataExcel`, `generateSummaryExcel`, `generatePDFReport`, `generateDashboardSnapshotPDF`, `getDatabaseAccess`, `saveDatabaseAccess` (same responses).
  - New `getReportPreview` at `GET /api/library/report-preview?startDate&endDate&batch&gender` (auth: `validateToken`) → `{ summary: { total_sessions, unique_visitors, total_hours, avg_duration_minutes, peak_hour_label, peak_day, peak_occupancy, peak_utilization_percent, avg_utilization_percent }, batches: [{ batch, count, percentage }], gender: { male, female }, duration: [{ bucket, count, percentage }], weekdays: [{ day_name, visits, avg_duration_minutes }], hourly: [{ hour, hour_label, count }], top_users: [{ rank, name, student_no, batch, visits, total_minutes }], daily: [{ date, visits, unique_visitors, avg_duration_minutes }], sample_sessions: [{ name, student_no, batch, gender, date, entry_time, exit_time, duration_minutes }] (max 20, newest first), as_of: ISO string }`. Build it from the existing `fetch*` helpers (ported) plus the capacity query from Task 5 (extract it as `queryCapacity(start, end, filters)` in `historical.js` and export it).

- [ ] **Step 1: Write failing tests.**
  - `POST /api/library/database-access {date:'2026-11-01', access_count:5}`, then the same with `7` → `GET ?date=2026-11-01` returns `{date:'2026-11-01', access_count:7}` (upsert).
  - `GET /database-access?month=11&year=2026` → `{data:[…], total:7}`.
  - `GET /report-preview` over the seeded range → every key above is present; `summary.peak_utilization_percent` is a number computed from data, not `50`/`75`; `sample_sessions.length <= 20`.
  - `GET /generate-excel-summary` and `/generate-pdf-visual` over the seeded range → 200 with content types `spreadsheetml` / `pdf`. Mark these two `test.skip` with a comment if `uv run python -c "import openpyxl, matplotlib"` fails here, and say so in the task report.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Port the remaining handlers and the `fetch*` helpers. In `fetchSummaryDataForPDF`, replace the hardcoded `50 as capacity_utilization, 75 as peak_capacity` with values from `queryCapacity`. `saveDatabaseAccess` uses `ON CONFLICT (access_date) DO UPDATE SET access_count = EXCLUDED.access_count`. In `app.js`, set `PDF_DIR = path.join(__dirname, 'generated_pdfs')`. Delete `libraryController.js`, and point `index.js` only at the four new modules.
- [ ] **Step 4:** Run `npx jest`. Expected: every suite so far passes.
- [ ] **Step 5:** Commit: `"feat(api): report endpoints on PostgreSQL, real report-preview data"`

---

### Task 7: Backend hardening and cleanup

**Files:**
- Create: `backend/middleware/validateQuery.js`
- Modify: `backend/app.js`, `backend/middleware/auth.js`, `backend/routes/libraryRoutes.js`, `backend/controllers/authController.js`, `backend/package.json`, `ecosystem.config.js`, `backend/.env.example`
- Delete: `backend/chat_bot/`, `backend/authController.js`, `backend/config/essl.js`, `backend/config/infirmary.js`, `backend/utils/dashboardPDF.js`, and the models nothing requires: `EmployeeStudentMaster`, `FlaggedStudent`, `NightoutLog`, `NightoutLogBackup`, `NightoutReport`, `PunchLog`, `StudentData`, `StudentCertficates`, `StudentCertificates`, `WellbeingDeclaration`, `EmailLog`, `LegalDocument`, `footer`, `RoomKey`. **Before deleting each file, confirm with `grep -rn "<name>" backend --include=*.js | grep -v node_modules` that nothing requires it.**
- Test: `backend/tests/app/hardening.test.js`, `backend/tests/auth/login.test.js`

**Interfaces:**
- Produces:
  - `validateLibraryQuery` (Express middleware). It rejects with `400 {code:'BAD_REQUEST', message}` when `date`/`startDate`/`endDate` is present and not a real `YYYY-MM-DD` date, when `startDate > endDate`, when `limit` is not an integer 1–100, when `year` is not 2000–2100, when `month` is not 1–12, or when `gender` is not one of `all|Male|Female`. `batch` is accepted as any string of at most 50 characters, matching `/^[\w\s\-./()]+$/` or `all`. Apply it to every `GET` in `libraryRoutes.js`.
  - Env `AUTH_DEV_LOG_CODES=true` (only when `NODE_ENV !== 'production'`): `sendVerificationEmail` logs `[dev] verification code for <email>: <code>` with `console.log` and returns `true` without sending. If `AUTH_DEV_LOG_CODES=true` and `NODE_ENV=production`, `app.js` throws at startup.
  - Env `CORS_ORIGINS` (comma-separated). The allowed origins are `FRONTEND_URL` + `CORS_ORIGINS`, and in non-production also `http://localhost:*` and `http://127.0.0.1:*`. Unknown origins get `callback(new Error('Not allowed by CORS'))`, which the JSON error handler turns into a `403 {code:'FORBIDDEN'}`. Remove the dev-tunnel substring matching and the hardcoded IP list.

- [ ] **Step 1: Write failing tests.**
  - `GET /api/library/footfall-summary?startDate=abc` → 400 `BAD_REQUEST`. `?startDate=2026-02-30` → 400. `?limit=1;drop` on `/top-users` → 400. `?gender=<script>` → 400. `?startDate=2026-12-05&endDate=2026-12-01` → 400.
  - A request with `Origin: https://evil.example` → 403 JSON. With `Origin: http://localhost:5174` → the response has `access-control-allow-origin: http://localhost:5174`.
  - `GET /api/health` → 200 `{api:'ok', db:'ok'}`. With `jest.spyOn(sequelize,'authenticate').mockRejectedValue(new Error('down'))` → 503 `{db:'down'}`.
  - `GET /api/chat` → 404 JSON (the proxy is gone).
  - A request carrying header `X-Internal-Service: chatbot` and no token to `/api/library/occupancy/live` → 401 (the bypass is gone).
  - `tests/auth/login.test.js`: create an admin with `User.create` (role `admin`), `POST /api/auth/login` → `{message:'verify', userId}`; read the code from `console.log.mock.calls` (it matches `/verification code for .*: (\d+)/`); `POST /api/auth/verify-code` with headers `x-device-id: test-device` → `{message:'success', token, expiresAt, user:{role:'admin'}}`; then `GET /api/auth/profile` with that token → 200.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Remove the chatbot proxy, `validateTokenForChatbot` and `validateTokenOrInternal` (routes use `validateToken`), and the `http-proxy-middleware` require.
  - Remove `console.log('Decoded token:', decoded)` from `middleware/auth.js`.
  - Add the dev-code switch, the CORS rules and the validator.
  - `npm uninstall tedious paypal-rest-sdk socket.io canvas sharp chart.js multer qrcode moment dayjs axios pdf-lib @pdf-lib/fontkit fontkit pdfkit sequelize-cli http-proxy-middleware crypto`. Before uninstalling each package, confirm with `grep -rn "require('<pkg>" backend --include=*.js | grep -v node_modules` that nothing outside deleted files uses it, and keep any that are still used.
  - In `ecosystem.config.js`, delete the `library-chatbot` app, set `env: { NODE_ENV: 'production', TZ: 'Asia/Kolkata' }` on `library-backend`, and make its `script` `./app.js` with `cwd: './backend'` (already done).
  - Rewrite `backend/.env.example` to match the keys in the real `backend/.env` (PostgreSQL block, `AUTH_DEV_LOG_CODES`, `CORS_ORIGINS`), with placeholder values only.
  - In `package.json`, set `"start": "node app.js"` and `"dev": "nodemon app.js"`, and rename the package to `"flame-library-backend"`.
- [ ] **Step 4:** Run `npx jest`. Expected: PASS. Also run `node -e "require('./app')"` with `NODE_ENV=production AUTH_DEV_LOG_CODES=true`. Expected: it throws the startup error.
- [ ] **Step 5:** Commit: `"feat(api): validate queries, strict CORS, dev login codes, remove chatbot and dead code"`

---

### Task 8: Monthly report API

**Files:**
- Create: `backend/db/migrations/005_monthly_report.sql`, `backend/scripts/import-monthly-report.js`, `backend/controllers/reportController.js`, `backend/routes/reportRoutes.js`
- Move: `git mv frontend/src/data/monthlyReport.json backend/db/seed/monthlyReport.json`
- Modify: `backend/app.js` (mount `/api/reports`), `backend/package.json` (script `"import:monthly-report": "node scripts/import-monthly-report.js db/seed/monthlyReport.json"`)
- Test: `backend/tests/reports/monthly.test.js`

**Interfaces:**
- Tables: `monthly_report_series(group_name text CHECK (group_name IN ('collection','subjects','usage')), series_key text, label text NOT NULL, class_no text, sort_order int NOT NULL, PRIMARY KEY (group_name, series_key))` and `monthly_report_values(group_name text, series_key text, month char(7) CHECK (month ~ '^\d{4}-\d{2}$'), value numeric, PRIMARY KEY (group_name, series_key, month), FOREIGN KEY (group_name, series_key) REFERENCES monthly_report_series ON DELETE CASCADE)`, plus `monthly_report_meta(id int PRIMARY KEY CHECK (id = 1), source text)`. For subjects, `series_key = classNo`.
- `importMonthlyReport(json, sequelize) → { series: number, values: number }`. It upserts everything (`ON CONFLICT DO UPDATE`), and `null` values are stored as `NULL`.
- `GET /api/reports/monthly?from=YYYY-MM&to=YYYY-MM` (auth `validateToken`; both params optional, `400` if malformed or `from > to`) → **exactly the shape of `monthlyReport.json`**: `{ source, months: string[], collection: [{key,label,values}], subjects: [{classNo,label,values}], usage: [{key,label,values}], as_of }`. `months` is sorted and contains every month that has any value in range; each `values` array is aligned to `months`, with `null` where there is no value. Series are ordered by `sort_order` (their order in the JSON).

- [ ] **Step 1: Write failing tests.**
  - Import the real seed file into the test schema. Then `GET /api/reports/monthly` deep-equals the seed JSON on `source`, `months`, `collection`, `subjects` and `usage` (this is the round-trip guarantee the frontend relies on).
  - `?from=2026-01&to=2026-03` → `months` equals `['2026-01','2026-02','2026-03']` and every `values` array has length 3.
  - `?from=2026-13` → 400. No token → 401.
  - Importing twice leaves the counts unchanged.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement the migration, the importer (CLI: `node scripts/import-monthly-report.js <file>`; it loads `.env` and prints the counts), the controller and the route.
- [ ] **Step 4:** Run the tests (PASS). Then `npm run db:migrate && npm run import:monthly-report` against `public`. Expected: it prints `series: 36` and a values count of more than 0.
- [ ] **Step 5:** Commit: `"feat(api): monthly report served from PostgreSQL"`

---

### Task 9: Python sync jobs on PostgreSQL

**Files:**
- Create: `backend/sync/library_sync.py` (port of `library_sync2.py`), `backend/sync/historical_backfill.py` (port of `library_transfer_historical.py`), `backend/sync/maintenance.py` (merge of `library_cleanup.py` + `library_delete_data.py`), `backend/sync/db.py`
- Delete: `backend/library_sync.py`, `backend/library_sync2.py`, `backend/library_transfer_historical.py`, `backend/library_cleanup.py`, `backend/library_delete_data.py`, `backend/requirements.txt`
- Modify: `pyproject.toml`, `ecosystem.config.js`
- Test: `backend/sync/test_sync_db.py`

**Interfaces:**
- `backend/sync/db.py`: `pg_engine(schema: str | None = None) -> sqlalchemy.Engine` builds `postgresql+psycopg://` from `backend/.env` (`DB_*`, URL-quoted password) with `connect_args={'options': '-c search_path=<schema> -c TimeZone=Asia/Kolkata'}`. `mssql_engine() -> sqlalchemy.Engine` is unchanged from today (env `ESSL_*`), and **raises a clear `RuntimeError` naming the missing `ESSL_*` keys** instead of crashing on `int(None)`.
- `library_sync.py`: the same CLI and loop as `library_sync2.py` (`--once` flag added: run one cycle and exit). Log inserts use `ON CONFLICT (employee_code, log_date) DO NOTHING`. The master upsert uses `ON CONFLICT (employee_id) DO UPDATE SET col = EXCLUDED.col, …`. Sessions: `SELECT * FROM compute_library_sessions()` then `SELECT auto_close_library_sessions()`. Delete the Python SQL builders (`_closing_time_expr` etc.).
- `maintenance.py` subcommands: `stats`, `delete-range --from YYYY-MM-DD --to YYYY-MM-DD [--yes]`, `keep-last-days N [--yes]`, `vacuum` (`VACUUM ANALYZE` on the four library tables, run with autocommit). Without `--yes` it prints the counts and asks for confirmation.

- [ ] **Step 1: Write the failing test** (`pytest`, against schema `library_test`; skip if that schema has no `compute_library_sessions` function):

```python
def test_sessions_and_upserts_via_python(engine):
    insert_logs(engine, [('P1','2026-12-01 10:00')], [('P1','2026-12-01 11:00')])
    insert_logs(engine, [('P1','2026-12-01 10:00')], [])          # duplicate: ignored
    run_session_cycle(engine)                                       # from library_sync.py
    assert session_rows(engine) == [('P1', 'completed', 60)]
```
- [ ] **Step 2:** `pyproject.toml`: remove `mysql-connector-python`, `pymysql`, `google-genai`, `flask`, `flask-cors`, `mcp[cli]`, `pandas`, `schedule`, `dotenv` (keep `python-dotenv`). Add `psycopg[binary]>=3.2` and dev dependency `pytest`. Run `uv sync`, then `uv run pytest backend/sync -q`. Expected: FAIL (module not found).
- [ ] **Step 3:** Implement the four files. Keep `excelGenerator.py` and `pdfGenerator.py` as they are (they do not touch the database).
- [ ] **Step 4:** Run `uv run pytest backend/sync -q` (PASS). Also run `uv run python backend/sync/library_sync.py --once`. With empty `ESSL_*` it must print the clear missing-config error and exit with code 2, not a traceback.
- [ ] **Step 5:** In `ecosystem.config.js`, add an app `library-sync` (`script: '/home/library/.local/bin/uv'`, `args: 'run python backend/sync/library_sync.py'`, `cwd: '.'`, `autorestart: true`). Do **not** start it (eSSL credentials are not available here).
- [ ] **Step 6:** Commit: `"feat(sync): eSSL sync and maintenance jobs on PostgreSQL"`

---

### Task 10: Development seed data

**Files:**
- Create: `backend/scripts/seed-dev-data.js`
- Modify: `backend/package.json` (script `"seed:dev": "node scripts/seed-dev-data.js"`)
- Test: `backend/tests/scripts/seed.test.js`

**Interfaces:**
- `seedDevData({ sequelize, days = 60, people = 600, seed = 42, now = new Date() }) → { people, entries, exits, sessions }`. It refuses (throws) when `NODE_ENV === 'production'`. It truncates the library tables (not the auth tables), inserts deterministic people (a mulberry32 PRNG from `seed`), with batches `UGLE2023`, `UGLE2024`, `UGLE2025`, `UGLE2026`, `PGB2025`, `PGB2026`, `Faculty`, `Staff` and genders `Male`/`Female`. It inserts entry/exit logs for the last `days` days up to `now` (in IST). Arrivals follow an hour-of-day curve that peaks around 14:00, with stays of 20–360 minutes, fewer visits on Sundays, about 5% re-entries without an exit, and some visitors still inside at `now`. Then it calls `compute_library_sessions()` and `auto_close_library_sessions()`.

- [ ] **Step 1: Write the failing test:** run with `days: 3, people: 40` in the test schema. Assert `sessions > 0`, at least one session is `active` today when `now` is 15:00 IST today, at least one is `anomaly` or completed via re-entry, and a second run with the same seed returns identical counts.
- [ ] **Step 2:** Run it. Expected: FAIL. **Step 3:** Implement it (CLI prints the counts). **Step 4:** Run it (PASS), then `npm run seed:dev` against `public`.
- [ ] **Step 5:** Commit: `"feat(dev): deterministic seed data for local runs"`

---

### Task 11: Frontend: remove demo mode and dead code, fix tooling

**Files:**
- Delete: listed under "Frontend: deleted" in File Structure.
- Modify: `frontend/src/main.jsx`, `frontend/src/App.jsx`, `frontend/src/pages/Login.jsx`, `frontend/src/components/layout/Layout.jsx`, `frontend/src/services/assistant/engine.js`, `frontend/vite.config.js`, `frontend/package.json`, `frontend/eslint.config.js`, `frontend/.env.example`, `frontend/src/config/api.js`
- Create: `frontend/.env` (git-ignored) with `VITE_PORT=5174`, `VITE_API_BASE_URL=http://localhost:3001/api`, `VITE_SERVER_URL=http://localhost:3001`, `VITE_WS_BASE_URL=http://localhost:3001`

**Interfaces:** after this task `IS_DEMO` and `installDemoMode` no longer exist anywhere.

- [ ] **Step 1:** Delete the files, and remove every `IS_DEMO`/`installDemoMode` use: `main.jsx` renders directly; `App.jsx` always uses `BrowserRouter`; Login drops the demo notice and the `demo@flame.edu.in` default; Layout drops the badge; `engine.js` uses `'Live gate data'`. In `vite.config.js`, drop the demo branch and set `sourcemap: false`. In `package.json`, drop the `demo*` scripts and `rollup-plugin-visualizer`, and rename the package to `"flame-library-frontend"`. In `config/api.js`, change the fallback URLs from port `3000` to `3001`. Update `.env.example` with the values above (no secrets in it).
- [ ] **Step 2:** Fix `eslint.config.js` (the trailing-whitespace globals key from `PROJECT_CHANGES_AND_INTEGRATION.md` §8).
- [ ] **Step 3: Verify.**
  - `cd frontend && npm ci && npm run build`. Expected: build succeeds with no `dist-demo`.
  - `grep -rnE "IS_DEMO|installDemoMode|mockApi|simulator" src` → no output.
  - `npx eslint src/main.jsx src/App.jsx src/pages/Login.jsx src/components/layout/Layout.jsx src/services/assistant/engine.js` → exit 0.
- [ ] **Step 4:** Commit: `"refactor(frontend): remove demo mode and dead files"`

---

### Task 12: Frontend: real data everywhere

**Files:**
- Create: `frontend/src/services/reportService.js`, `frontend/src/hooks/useMonthlyReport.js`, `frontend/src/hooks/useReportPreview.js`, `frontend/src/data/reportHelpers.test.js`
- Modify: `frontend/src/data/reportHelpers.js`, `frontend/src/pages/Overview.jsx`, `frontend/src/pages/MonthlyReport.jsx`, `frontend/src/services/assistant/engine.js`, `frontend/src/services/libraryService.js`, `frontend/src/pages/library/FootfallDashboard.jsx`, `frontend/src/components/library/FootfallCharts.jsx`, `frontend/src/components/library/FootfallAnalytics.jsx`, `frontend/src/components/reports/ReportPreviewModal.jsx`, `frontend/package.json` (add `vitest`, script `"test": "vitest run"`)

**Interfaces:**
- Consumes: `GET /api/reports/monthly` (Task 8) and `GET /api/library/report-preview` (Task 6).
- Produces:
  - `reportService.getMonthlyReport({ from?, to? }) → Promise<Report>` (axios + `getAuthHeaders()`, the same error handling as `libraryService`).
  - `useMonthlyReport() → { report: Report | null, loading: boolean, error: Error | null, reload: () => void }` with a module-level cache, so Overview, MonthlyReport and the assistant fetch once per session.
  - `reportHelpers.js` keeps `monthLabel`, `fmt`, `pctChange`. It replaces `report`/`LAST`/`series` with **pure** `lastIndex(report) → number` and `seriesOf(report, group, key) → (number|null)[]`. It no longer imports JSON.
  - `libraryService.getReportPreview(filters) → Promise<ReportPreview>` (the shape is in Task 6).
  - `useReportPreview(filters, enabled) → { data, loading, error, reload }`.

- [ ] **Step 1: Write the failing vitest tests** (`reportHelpers.test.js`):

```js
import { lastIndex, seriesOf, pctChange, monthLabel } from './reportHelpers'
const r = { months: ['2026-01','2026-02'], usage: [{ key: 'users_per_day', label: 'Users per day', values: [10, null] }], collection: [], subjects: [] }
test('seriesOf / lastIndex are pure', () => {
  expect(lastIndex(r)).toBe(1)
  expect(seriesOf(r, 'usage', 'users_per_day')).toEqual([10, null])
  expect(seriesOf(r, 'usage', 'missing')).toEqual([])
  expect(seriesOf(null, 'usage', 'users_per_day')).toEqual([])
})
test('pctChange guards', () => { expect(pctChange(15, 10)).toBe(50); expect(pctChange(1, 0)).toBeNull() })
test('monthLabel', () => { expect(monthLabel('2026-02')).toMatch(/Feb/) })
```
- [ ] **Step 2:** `npm i -D vitest && npm test`. Expected: FAIL (`lastIndex` is not exported).
- [ ] **Step 3: Monthly report from the API.** Implement the service, the hook and the helpers. Overview's monthly KPI tiles, MonthlyReport and `engine.js` read from `useMonthlyReport()` (the engine gets a `getReport()` that wraps the same cache). While loading, show `StatTile` loading states. On error, `StatTile`/`Panel` get `error` + retry (`reload`). MonthlyReport shows a single "Couldn't load the monthly report · Retry" panel. Change the MonthlyReport footer to "Source: {report.source}".
- [ ] **Step 4: Footfall page without invented numbers.**
  - Delete `generateFallbackHourlyData` in `FootfallDashboard.jsx`. When `getHourlyPattern` fails or is empty, pass `[]` and the error to the charts.
  - In `FootfallCharts.jsx`, replace the hardcoded occupancy dataset with an empty state ("No occupancy data for this period"). Do the same for any other chart whose data is empty.
  - `FootfallAnalytics.jsx`: delete the hardcoded `{ month: 'October', year: '2025' }`. Accept a `reportFilters` prop (`{ startDate, endDate, batch, gender }`) that `FootfallDashboard` builds from the filter state it already sends to `getFootfallSummary`, and pass it to the modal.
  - `ReportPreviewModal.jsx`: change its props to `{ isOpen, onClose, reportType, filters }`. Delete `fullData`, `numericalSummary`, `chartData` and all `Math.random`. Render from `useReportPreview(filters, isOpen)`, mapping each section to the fields in Task 6, with a spinner while loading and an error state with retry. The title shows the date range (`startDate – endDate`). The download buttons call `libraryService.generateExcelFullData(filters)`, `generateExcelSummary(filters)` and `generatePDFVisualReport(filters)` (the backend generators). Remove the client-side CSV builders and the `html2pdf` path.
- [ ] **Step 5: Verify.**
  - `npm test` → PASS.
  - `npm run build` → success.
  - `grep -rnE "Math\.random|monthlyReport\.json|October'|dummy|Mock data" src` → no output.
- [ ] **Step 6:** Commit: `"feat(frontend): all pages read live API data; remove mock and fallback data"`

---

### Task 13: End-to-end local run and docs

**Files:**
- Modify: `README.md`, `PROJECT_CHANGES_AND_INTEGRATION.md` (sections 2, 5, 6, 7.1, 7.3 additions, 7.5, 8), `LOGIN_FIX_AND_REDESIGN.md` (demo references), `start-services.sh`

- [ ] **Step 1: Start the stack.**
  - Backend: `cd backend && npm run db:migrate && npm run import:monthly-report && npm run seed:dev && npm run init-admin && npm run dev` (in a terminal tab). Expected: "Server running on port 3001".
  - `curl -s localhost:3001/api/health` → `{"api":"ok","db":"ok",…}`.
  - Frontend: `cd frontend && npm run dev`. Expected: it serves on `http://localhost:5174`.
- [ ] **Step 2: Smoke-test every endpoint with a real token.** Log in through `/api/auth/login`, take the code from the backend log (`[dev] verification code …`), call `/api/auth/verify-code` with `x-device-id: smoke`, then call every `GET` route in `libraryRoutes.js` and `reportRoutes.js` with that token and header. Expected: every one returns 200 JSON (or a file for the generators). Paste the status list into the task report.
- [ ] **Step 3: Check the browser.** Open `http://localhost:5174` and sign in as the admin (`ADMIN_EMAIL` / `ADMIN_PASSWORD` from `backend/.env`; the code is in the backend log). Visit Overview, Live now, Footfall analytics (change the filters and open each report preview), Monthly report, Assistant (ask "how many people are inside now?" and "monthly usage for Sep 2026") and Resources. Expected: no tile shows "Unavailable", no console errors, the numbers match the seeded data (spot-check `currently_active` against `SELECT count(*) FROM v_active_sessions`). If browser automation isn't available, say so in the report and list what you checked with curl instead.
- [ ] **Step 4: Docs.** Replace every MySQL instruction with PostgreSQL (`setup_postgres.sh`, `npm run db:migrate`, `import:monthly-report`, `seed:dev` for development only). Remove the chatbot service, demo mode and the `/api/chat` proxy. Add `/api/reports/monthly` and `/api/library/report-preview` to §7.3. Mark the §7.5 security items as fixed. Update `start-services.sh` to start `library-backend` only (sync is started by hand once the eSSL credentials are in place).
- [ ] **Step 5: Run everything.** `cd backend && npx jest` and `cd ../frontend && npm test && npm run build` and `cd .. && uv run pytest backend/sync -q`. Expected: all pass.
- [ ] **Step 6:** Commit: `"docs: PostgreSQL setup and real-data architecture"`. Stop both dev servers.

---

## Out of scope (next plan)

Deployment: Apache vhost for the built `frontend/dist`, the `/api` proxy to 3001 behind the existing Cloudflare tunnel (`flamelibraryanalytics.in` → `localhost:80`), PM2 `library-backend` + `library-sync` with real eSSL credentials, production `.env` (`NODE_ENV=production`, `AUTH_DEV_LOG_CODES` unset, real `EMAIL_*`), and migrating historical MySQL data if the old production database is still reachable.
