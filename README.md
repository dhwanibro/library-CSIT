# FLAME Library Analytics

Live and historical footfall analytics for the FLAME University library, built from the eSSL gate punches.

- **Live dashboard**: who is inside now, entries per hour, batch and gender split, latest entries.
- **Historical analytics**: footfall summaries, hourly and weekly patterns, monthly trend, top users, capacity utilisation.
- **Monthly report**: the librarian's monthly figures, stored in the database and served at `/api/reports/monthly`.
- **Reports**: Excel (full and summary) and a visual PDF, with an on-screen preview first.
- **Circulation and catalogue (Koha)**: books issued, returned and renewed today, collection size, and book search with copies on the shelf. Shown once Koha is connected; see [KOHA_SETUP.md](KOHA_SETUP.md).
- **Forecast**: expected visitors for the next two weeks (with a likely range and measured accuracy) and hour by hour for any of those days, learned from the gate history. Needs at least 21 days of history; until then it says so.
- **People lookup (admins only)**: find a student, faculty or staff member by name, ID or email and see their visits: inside now, totals, the last 12 months and recent visits. Every search and view is recorded.
- **Library assistant**: runs in the browser and answers from the FAQ, the monthly report, the live API and the catalogue. With an optional free Gemini API key, questions the FAQ can't answer go to Gemini (server-side, never with names or IDs).

Every number on screen comes from the API. There is no demo mode, and no mock or random data.

## Architecture

```
eSSL gate server (SQL Server)
   │  backend/sync/library_sync.py  (every 10 s; pyodbc → psycopg)
   ▼
PostgreSQL  library_db  ── tables, v_* views, session functions (backend/db/migrations)
   ▲
   │  Sequelize (pg)
backend/  Express API on :3001  ── /api/auth, /api/library, /api/reports, /api/health,
   │                                /api/circulation, /api/collection, /api/catalogue
   │  every 5 min: saved SQL reports (counts)   ·   live: REST API (book search)
   ▼
Koha (library catalogue and circulation)
   ▲
   ▲
   │  axios (VITE_API_BASE_URL)
frontend/  React 18 + Vite + Chakra UI
```

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite 5, Chakra UI, React Router 6, recharts, chart.js, Vitest |
| Backend | Node 22, Express 4, Sequelize 6 with `pg`, JWT and 2FA auth, helmet, Jest with Supertest |
| Database | PostgreSQL 16 or later (the server runs 17). All times are IST (`Asia/Kolkata`) |
| Data jobs | Python 3.11 with `uv`: SQLAlchemy, psycopg 3, pyodbc; openpyxl and matplotlib for reports |
| Process manager | PM2 (`ecosystem.config.js`) |

### Sessions

A visit is a row in `library_sessions`, built in SQL by `compute_library_sessions()` (migration 004):

1. A re-entry closes the person's previous open session.
2. Each new entry punch opens a session.
3. An exit punch that arrives later is attached to the open session.

The library day closes at 02:00. `auto_close_library_sessions()` marks sessions still open after closing time as `anomaly`. The sync job runs both functions after every cycle.

## Prerequisites

- Node.js 22 and npm
- PostgreSQL 16 or later
- Python 3.11 and [uv](https://docs.astral.sh/uv/)
- Microsoft ODBC Driver 18 for SQL Server (only for the sync job)
- PM2 for production (`npm install -g pm2`)

## Setup

### 1. Environment

```bash
cp backend/.env.example backend/.env      # then fill it in; never commit it
cp frontend/.env.example frontend/.env
```

`backend/.env` holds the database login, `JWT_SECRET`, `TOKEN_ENCRYPTION_KEY`, the admin account, email settings, `FRONTEND_URL`, `CORS_ORIGINS` and the eSSL connection. Each key is explained in `.env.example`.

`frontend/.env` sets `VITE_API_BASE_URL` (for example `http://localhost:3001/api`). It must match `PORT` in `backend/.env`.

### 2. Database

Create the login role and database (needs sudo, because it connects as the `postgres` superuser; safe to re-run):

```bash
bash backend/scripts/setup_postgres.sh
```

It reads `DB_NAME`, `DB_USER` and `DB_PASSWORD` from `backend/.env` and sets the database time zone to `Asia/Kolkata`.

Then, from `backend/`:

```bash
npm ci
npm run db:migrate              # applies backend/db/migrations/*.sql once each (tracked in schema_migrations)
npm run import:monthly-report   # loads the librarian's monthly report into monthly_report_*
npm run init-admin              # creates the admin from ADMIN_USERNAME / ADMIN_EMAIL / ADMIN_PASSWORD
```

**Development only:** `npm run seed:dev` fills the library tables with 60 days of generated gate punches (600 people, fixed seed), so the dashboards have something to show before the eSSL sync is connected. It refuses to run when `NODE_ENV=production`.

### 3. Python

```bash
uv sync                          # from the repository root; uses pyproject.toml and uv.lock
```

### 4. Frontend

```bash
cd frontend && npm ci
```

## Running

### Development

```bash
cd backend  && npm run dev       # API on http://localhost:3001
cd frontend && npm run dev       # UI  on http://localhost:5174 (see frontend/.env)
```

Set `AUTH_DEV_LOG_CODES=true` in `backend/.env` to have login codes printed to the API log (`[dev] verification code for <email>: <code>`) instead of emailed. The API refuses to start with this on in production.

### Production

```bash
cd frontend && npm ci && npm run build      # copy dist/ to the web server's document root
./start-services.sh                         # starts library-backend with PM2
```

Gemini (AI fallback for the assistant) is optional: get a free key at https://aistudio.google.com/apikey, set `GEMINI_API_KEY` in `backend/.env`, run `npm run ai:check` in `backend/`, then restart the API. On the free tier Google may use what is sent to improve its products, so the API only sends the question (emails and long numbers removed), FAQ entries and today's overall counts.

Koha (circulation, collection, book search) is optional: fill the `KOHA_*` values, run `npm run koha:check` in `backend/`, then restart the API. Full steps in [KOHA_SETUP.md](KOHA_SETUP.md).

Start the sync job only after the `ESSL_*` values are in `backend/.env`:

```bash
pm2 start ecosystem.config.js --only library-sync
```

## Data jobs (`backend/sync/`)

Run from the repository root:

| Command | What it does |
|---|---|
| `uv run python backend/sync/library_sync.py` | Copies new punches and the person master from eSSL every 10 s and rebuilds sessions. `--once` runs one cycle and exits. Exits with code 2 and a clear message when `ESSL_*` is missing |
| `uv run python backend/sync/historical_backfill.py --from 2026-08-01 --to 2026-08-31` | Copies a past date range, then rebuilds sessions |
| `uv run python backend/sync/maintenance.py stats` | Row counts and date ranges |
| `uv run python backend/sync/maintenance.py delete-range --from … --to …` | Deletes a date range (asks first unless `--yes`) |
| `uv run python backend/sync/maintenance.py keep-last-days 365` | Deletes older data |
| `uv run python backend/sync/maintenance.py vacuum` | `VACUUM ANALYZE` on the library tables |

## API

All `/api/library/*` and `/api/reports/*` routes need a valid access token. Query parameters are validated: a bad date, range, limit, year, month, gender, batch or filter type returns `400 BAD_REQUEST`. Errors are always JSON and never include SQL.

| Area | Routes |
|---|---|
| Health | `GET /api/health` (503 when the database is down) |
| Auth | `/api/auth/*`: login, 2FA code, Google sign-in, refresh, logout |
| Live | `occupancy/live`, `batch-wise-count`, `hourly-entries`, `duration-distribution`, `latest-entries`, `peak-hour`, `gender-distribution`, `current-hour`, `duration-statistics`, `dashboard-summary`, `active-sessions` |
| Historical | `footfall-data`, `footfall-filtered`, `footfall-summary`, `hourly-pattern`, `top-users`, `batch-comparison`, `weekly-pattern`, `monthly-trend`, `duration-breakdown`, `batch-distribution`, `occupancy-rate`, `peak-day`, `capacity-utilization` |
| Reports | `GET /api/library/report-preview`, `generate-excel-full`, `generate-excel-summary`, `generate-pdf-visual`, `POST generate-dashboard-pdf`, `GET /api/reports/monthly?from=YYYY-MM&to=YYYY-MM` |
| Access log | `GET` and `POST /api/library/database-access` |
| Forecast | `GET /api/forecast/daily?days=` (1–28), `GET /api/forecast/hourly?date=` (today to 4 weeks ahead); `status: insufficient_history` until there are 3 of each weekday |
| People (admins) | `GET /api/people/search?q=&type=&batch=&limit=`, `GET /api/people/:code` |
| Assistant | `GET /api/assistant/status`, `POST /api/assistant/ask` (Gemini; 503 `AI_NOT_CONFIGURED` without a key) |
| Koha | `GET /api/circulation/summary?date=`, `GET /api/collection/summary`, `GET /api/catalogue/search?q=` (each answers `status: not_configured` until Koha is set up) |

CORS allows `FRONTEND_URL`, the origins in `CORS_ORIGINS` and, outside production, localhost. Any other origin gets a 403.

## Testing

```bash
cd backend  && npm test                  # Jest; runs in the library_test schema, rebuilt from the migrations
cd frontend && npm test && npm run build # Vitest, then a production build
uv run pytest backend/sync -q            # Python sync helpers
```

The backend tests need the PostgreSQL database from step 2. They never touch the `public` schema.

## Project structure

```
backend/
  app.js                 Express app: CORS, helmet, routes, JSON errors, /api/health
  config/database.js     The single Sequelize (PostgreSQL) connection and type parsers
  controllers/library/   live.js, historical.js, reports.js, databaseAccess.js
  controllers/reportController.js   /api/reports/monthly
  db/migrations/         001–008 SQL migrations; db/migrate.js applies them
  controllers/peopleController.js, assistantController.js; services/ai/gemini.js
  services/koha/         Koha client, settings and the 5-minute sync
  controllers/kohaController.js, routes/kohaRoutes.js   /api/circulation, /api/collection, /api/catalogue
  middleware/            auth, validateQuery
  scripts/               setup_postgres.sh, init-admin, create-user, import-monthly-report, seed-dev-data, koha
  sync/                  eSSL → PostgreSQL jobs (Python)
  tests/                 Jest suites
frontend/
  src/pages/             Overview, MonthlyReport, Assistant, Resources, People, library/ (live and footfall dashboards)
  src/services/          API clients and the library assistant
  src/hooks/             useMonthlyReport, useReportPreview
ecosystem.config.js      PM2 apps: library-backend, library-sync
```

## Security

- Never commit `backend/.env`. Generate `JWT_SECRET` and `TOKEN_ENCRYPTION_KEY` with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
- Keep `AUTH_DEV_LOG_CODES=false` outside development.
- People lookup is admin-only and audited in `people_lookup_audit`. Review it now and then (`SELECT * FROM people_lookup_audit ORDER BY at DESC LIMIT 50;`).
- The Gemini key stays in `backend/.env`; the browser never sees it.
- Production uses HTTPS (helmet is on) and a database role that owns only `library_db`.
- Back up `library_db` regularly (`pg_dump -Fc library_db > library_db.dump`).

## Troubleshooting

| Symptom | Check |
|---|---|
| `/api/health` returns 503 | PostgreSQL is running (`pg_isready`) and the `DB_*` values in `backend/.env` are right |
| Login says "Network error" | `VITE_API_BASE_URL` in `frontend/.env` points at the API, and the UI's origin is in `FRONTEND_URL` or `CORS_ORIGINS` |
| Dashboards are empty | The sync job is running (`pm2 logs library-sync`), or run `npm run seed:dev` in development |
| Times are 5 h 30 min off | The database time zone is `Asia/Kolkata` (re-run `setup_postgres.sh`) |
| Excel or PDF download fails | `uv` is on the PATH, or set `UV_BINARY` |
| No "Circulation today" on Overview | Koha isn't configured, or check `npm run koha:check` (see [KOHA_SETUP.md](KOHA_SETUP.md)) |
