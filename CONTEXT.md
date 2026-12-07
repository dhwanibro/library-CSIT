# CONTEXT.md — FLAME Library Analytics: how this system is built and deployed

Written for people (and LLMs) who have just been given SSH access to the server and need to
understand what runs where, how to look at it, and how to change it safely.
**No secret values are in this file.** Secrets live only in `backend/.env` on the server.

Live site: https://flamelibraryanalytics.in (and https://www.flamelibraryanalytics.in)

---------------------------------------------------------------------------------------------

## 1. What the system is

A library footfall dashboard. Gate punches from the eSSL biometric system (MS SQL Server) are
copied into PostgreSQL, turned into visits ("sessions"), and shown in a React dashboard.

```
eSSL MS SQL ──(Python sync, every 10 s)──> PostgreSQL ──> Express API ──> React dashboard
 (gate punches)   backend/sync/library_sync.py   library_db   backend/app.js    frontend/dist
                                                                 │
                                   Cloudflare Tunnel (cloudflared) ──> https://flamelibraryanalytics.in
```

| Part | Tech | Where in the repo |
|---|---|---|
| API + serves the built site | Node 22, Express 4, Sequelize 6 (pg) | `backend/` |
| Dashboard | React 18, Vite, Chakra UI | `frontend/` (built into `frontend/dist`) |
| Database | PostgreSQL 17, db `library_db`, role `library_app`, timezone Asia/Kolkata | `backend/db/migrations/*.sql` |
| Gate sync | Python (uv), SQLAlchemy + pyodbc (ODBC Driver 18) | `backend/sync/` |
| Excel / PDF reports | Python generators started by the API | `backend/utils/*.py` |
| Container + PM2 + tunnel config | bash / JS / YAML | `ops/` |

One process serves everything: the backend (port **3001**) serves `/api/*` **and** the built
frontend (`FRONTEND_DIST=frontend/dist`, SPA fallback to `index.html`). The frontend calls the
API with the relative path `/api`, so there is no CORS between them.

---------------------------------------------------------------------------------------------

## 2. Server navigation (copy-paste)

Everything runs as the Linux user **`library`** (home `/home/library`). Log in as that user.

```bash
cd /home/library/library-CSIT              # repo root (git: github.com/dhwanibro/library-CSIT, branch main)
cd /home/library/library-CSIT/backend      # API, .env, migrations, sync job
cd /home/library/library-CSIT/frontend     # React source; build output in frontend/dist
cd /home/library/library-CSIT/ops/containers   # Podman image + run wrapper + PM2 config for the backend
cd /home/library/library-CSIT/ops/cloudflared  # tunnel config (library-csit.yml) + PM2 config
cd /home/library/library-CSIT/ops/sync         # PM2 config for the eSSL sync job
cd /home/library/.cloudflared                  # tunnel credentials + config files (secrets: do not share/commit)
cd /home/library/.pm2/logs                     # raw PM2 log files
```

Other apps share this machine (`/opt/View/...`, the old StudentTrackingSystem, MySQL, other
users' PM2 daemons). **Do not touch them**, and never run `pm2 update`/`pm2 kill`.

### The three PM2 apps for this project

| PM2 name | What it is | Started with |
|---|---|---|
| `library-backend` | API + website, **inside a rootless Podman container** | `pm2 startOrReload ops/containers/ecosystem.containers.config.js --only library-backend` |
| `library-tunnel` | `cloudflared` tunnel to Cloudflare | `pm2 start ops/cloudflared/ecosystem.tunnel.config.js` |
| `library-sync` | eSSL → PostgreSQL sync loop (runs on the host, not in a container: needs the MS ODBC driver) | `pm2 start ops/sync/ecosystem.sync.config.js` |

(`flameanalytics` in `pm2 ls` is the OLD site's tunnel. It is not part of this project; leave it.)

```bash
pm2 ls                                   # status of everything
pm2 logs library-backend --lines 100     # API log (follow: omit --nostream)
pm2 logs library-sync --lines 100        # sync log
pm2 logs library-tunnel --lines 50       # tunnel log
pm2 restart library-backend              # restart the API container (picks up .env / code changes)
pm2 save                                 # persist the process list (do after any add/remove)
```

### Podman (the backend runs here)

`ops/containers/run.sh library-backend` is what PM2 executes. It `exec`s `podman run` in the
foreground so PM2 supervises the real process:
image `localhost/library-node:1`, `--network host`, `--userns keep-id`, read-only root fs,
`--cap-drop all`, memory 768 MB, the repo bind-mounted at the same path, `TZ=Asia/Kolkata`,
`FORCE_HTTP=true` (TLS is done by Cloudflare), `FRONTEND_DIST=<repo>/frontend/dist`.

```bash
podman ps                                # the container is named library-backend
podman logs library-backend --tail 100
podman images | grep library-node
bash ops/containers/build-images.sh      # rebuild the image (only needed when Containerfile.node changes)
```

Code changes in `backend/` or `frontend/dist` do **not** need an image rebuild — the repo is
bind-mounted. Backend code change → `pm2 restart library-backend`. Frontend change →
`cd frontend && npm run build` (nothing to restart; `index.html` is served `no-cache`).

### Cloudflare Tunnel

- Tunnel name `library-csit`, id `5d6f785a-6895-4380-8a8f-f0a1aa522aa0`.
- Config in git: `ops/cloudflared/library-csit.yml` (copy at `~/.cloudflared/library-csit.yml`).
  Ingress: `flamelibraryanalytics.in` and `www.` → `http://localhost:3001`, anything else 404.
- Credentials JSON: `~/.cloudflared/5d6f785a-….json` (secret). Account login cert: `~/.cloudflared/cert.pem`.
- DNS: both hostnames are **CNAMEs to the tunnel** (`<tunnel-id>.cfargotunnel.com`, proxied), created with
  `cloudflared tunnel route dns library-csit <hostname>`. (Originally the zone had A/AAAA records pointing at
  Cloudflare's own IPs, which gives "Error 1000: DNS points to prohibited IP" — they were deleted.)
- Validate the config: `cloudflared tunnel --config ops/cloudflared/library-csit.yml ingress validate`.

---------------------------------------------------------------------------------------------

## 3. Secrets and configuration

`backend/.env` (mode 600, owner `library`, git-ignored). Read it with `cat`, edit with `nano`, then
`pm2 restart library-backend` (and `pm2 restart library-sync` for eSSL changes). Key groups:

- `DB_*` — PostgreSQL connection (`library_db`, role `library_app`, host localhost).
- `JWT_SECRET`, `TOKEN_ENCRYPTION_KEY` — token signing/encryption. Changing them logs everyone out.
- `ADMIN_USERNAME / ADMIN_EMAIL / ADMIN_PASSWORD` — the default admin. **The verification code is emailed to
  `ADMIN_EMAIL`.** These are only applied to the database by `node scripts/init-admin.js` (first run) — if you change
  them later you must also update the `"Users"` row (email + bcrypt password) or login returns "Invalid credentials".
- `EMAIL_USER`, `EMAIL_PASS` — Gmail SMTP (`smtp.gmail.com:587`) with an **app password**; used for login codes.
- `AUTH_DEV_LOG_CODES`, `NODE_ENV` — see section 4.
- `ESSL_*` — MS SQL Server of the gate system (used only by the sync job).
- `FRONTEND_URL`, `CORS_ORIGINS`, `GOOGLE_*` — allowed origins / Google sign-in redirect.
- Optional: `DB_STATEMENT_TIMEOUT_MS` (default 120000), `DB_SCHEMA` (default `public`; used for throwaway test schemas).
- Optional `KOHA_*`: the Koha connection (circulation today, collection size, book search). Empty = off. Steps in
  `KOHA_SETUP.md`; check with `cd backend && npm run koha:check`. The sync runs inside the API every `KOHA_SYNC_MINUTES`.
- Optional `GEMINI_API_KEY` (+ `GEMINI_MODEL`): AI fallback for the assistant. Empty = off. Check with `npm run ai:check`.
  Free tier: Google may use what is sent; the API sends only the question, FAQ entries and today's overall counts.

Quirk: `.env` cannot be `source`d by bash (an unquoted value contains spaces). Read it with
`node -e "require('dotenv').config({path:'.env'}); ..."` or `python-dotenv`, never `. .env`.

---------------------------------------------------------------------------------------------

## 4. Login and "where do I see the verification code?"

Login is two-step: email + password → a 6-character code → token.
Tokens are bound to the `x-device-id` header, the User-Agent and the user.

- **Production (current): `NODE_ENV=production`, `AUTH_DEV_LOG_CODES=false`.** The code is **emailed** to the
  user's address (admin → `ADMIN_EMAIL`) through Gmail SMTP. Codes are never written to logs.
  If email fails the log shows `❌ Email sending error` (`pm2 logs library-backend --err`).
- **Emergency / debugging without email:** in `backend/.env` set `NODE_ENV=development` and
  `AUTH_DEV_LOG_CODES=true`, `pm2 restart library-backend`; the code is then printed as
  `[dev] verification code for <email>: <CODE>` in `pm2 logs library-backend`. `app.js` refuses to start if
  `AUTH_DEV_LOG_CODES=true` while `NODE_ENV=production`. **Put both back afterwards.**
- Test SMTP without sending mail:
  `cd backend && node -e "require('dotenv').config({path:'.env'});require('nodemailer').createTransport({host:'smtp.gmail.com',port:587,secure:false,auth:{user:process.env.EMAIL_USER,pass:process.env.EMAIL_PASS}}).verify().then(()=>console.log('OK')).catch(e=>console.log(e.message))"`

---------------------------------------------------------------------------------------------

## 5. Database

```bash
cd backend
export PGPASSWORD=$(node -e "require('dotenv').config({path:'.env'});process.stdout.write(process.env.DB_PASSWORD)")
psql -h localhost -U library_app -d library_db
```

- Tables: `library_master` (people), `library_entry_logs`, `library_exit_logs` (raw punches, IST wall-clock
  `timestamp` without tz), `library_sessions` (one row per visit), monthly report tables, `"Users"`, roles, `schema_migrations`.
- Views `v_*` feed the dashboard. Functions: `compute_library_sessions()` (builds sessions from punches),
  `auto_close_library_sessions()` (forgotten check-outs → `anomaly` at 02:00 closing time), `library_closing_time()`.
- Library "day" closes at 02:00: an entry from 02:00–23:59 on day D closes D+1 02:00.
- **Migrations**: `backend/db/migrations/NNN_*.sql`, applied once each, in order, by
  `cd backend && node -e "require('./db/migrate').migrate().then(console.log)"` (also `npm run db:migrate`).
  Never edit an applied migration — add a new one.
  - `005_session_function_order.sql` — session computation order fix (backfill of 483k punches: >18 min → 75 s).
  - `006_date_expression_indexes.sql` — indexes on `CAST(ts AS date)` (dashboard-summary 2 s → 0.02 s).
  - `007_koha.sql` — Koha counts (`koha_circulation_daily`, `koha_collection_snapshots`, `koha_sync_status`).
  - `008_people_lookup.sql` — `people_lookup_audit` (admin people lookups) + index on sessions by person.
- People lookup audit: `select at, user_email, action, target from people_lookup_audit order by at desc limit 50;`
- Backups: nothing automated yet (see TODO).

---------------------------------------------------------------------------------------------

## 6. The eSSL sync job (`library-sync`)

`backend/sync/library_sync.py` loops forever:
master data every 5 min, last-24 h entry/exit logs every 10 s, `compute_library_sessions()` every 10 s,
`auto_close_library_sessions()` at closing time. One cycle by hand:
`cd backend && uv run python sync/library_sync.py --once`.
Older history: `backend/sync/historical_backfill.py` (**not yet run** — the database currently only holds
data from the first sync onward). Run it deliberately and watch the DB: a large backfill is heavy.
It only reads from the eSSL server.

---------------------------------------------------------------------------------------------

## 7. Deploy / change recipes

```bash
cd /home/library/library-CSIT && git pull                      # get new code
cd backend && npm ci --omit=dev                                  # only if package.json changed
node -e "require('./db/migrate').migrate().then(console.log)"    # apply new migrations
cd ../frontend && npm ci && npm run build                        # only if frontend changed
cd .. && pm2 restart library-backend && pm2 save
curl -s localhost:3001/api/health                                # {"api":"ok","db":"ok",...}
curl -s https://flamelibraryanalytics.in/api/health              # through the tunnel
```

Smoke-test script used during deployment: log in with the code from section 4, then hit
`/api/library/*` endpoints with `Authorization: Bearer <token>`, `x-device-id: <any>` and the same User-Agent.

---------------------------------------------------------------------------------------------

## 8. Performance work already done (do not undo)

Measured on a throwaway schema with 483k punches (since dropped):

1. `compute_library_sessions()` re-scanned the sessions it had just inserted (planner thought the table was empty) →
   phases reordered (migration 005).
2. `CAST(entry_time AS date) = CURRENT_DATE` filters could not use indexes → expression indexes (migration 006).
3. `queryCapacity` (`backend/controllers/library/historical.js`) joined every hour of the range to every session
   (quadratic; >120 s for a year) → each session is expanded to the hours it covers (year range ≈ 6 s).
   Unclosed sessions count until the library closing time instead of "forever".
4. `backend/config/database.js` sets `jit=off` (JIT compile cost more than it saved) and `statement_timeout`
   (120 s) per connection so abandoned requests don't run for minutes.
5. `compression` (gzip) middleware; hashed assets cached for a year; `index.html` never cached.

Reference numbers: everyday endpoints 6–20 ms; `dashboard-summary` ~200 req/s; full-year analytics 0.5–7 s;
full-year Excel summary ~11 s. Gotcha: a client that times out does not cancel the DB query by itself (the timeout above does).

Security audit was intentionally **not** done in this round (limited time/tokens). Treat it as TODO.

---------------------------------------------------------------------------------------------

## 9. Known gaps / TODO

- Security review (auth, input validation, CORS, rate limiting, dependency audit) — not done.
- Boot persistence: as root run `loginctl enable-linger library` and `pm2 startup`-style unit so PM2 + rootless Podman
  come back after a reboot; then `pm2 save`. (Verify with a reboot window.)
- `library-sync` runs on the host, not in a container (needs ODBC Driver 18). Containerising it is optional.
- Run `historical_backfill.py` for past data once approved.
- Nightly `pg_dump` backup + restore test; takedown of the old Vercel demo; remove the temporary GitHub deploy key.
- Old repo leftovers: `server/`, `_backup_before_redesign/`, `Claude outputs/`, `start-services.sh` — not used by this deployment.
- `docs/superpowers/plans/2026-12-05-postgres-real-data.md` and `NEXT_STEPS.md` hold the original migration plan/status.

---------------------------------------------------------------------------------------------

## 10. Troubleshooting quick table

| Symptom | Check |
|---|---|
| Site shows Cloudflare Error 1000/1033/502 | `pm2 ls` (tunnel + backend online?), `curl localhost:3001/api/health`, DNS still CNAME to the tunnel |
| `Invalid credentials` | admin email/password in `.env` vs `"Users"` row (see section 3) |
| No login email arrives | `pm2 logs library-backend --err`; SMTP `verify()` command in section 4; Gmail app password valid? |
| Dashboard empty / stale | `pm2 logs library-sync` (eSSL reachable? VPN/firewall), `psql -c "select max(log_date) from library_entry_logs"` |
| Backend won't start after reboot | `podman ps -a`, `pm2 logs library-backend`; rootless Podman needs `XDG_RUNTIME_DIR=/run/user/$(id -u)` (set in the PM2 config) and user lingering |
| Everything slow | `psql -c "select pid, now()-query_start, left(query,80) from pg_stat_activity where state='active'"`; other apps share this box (`uptime`) |
