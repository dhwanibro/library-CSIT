# FLAME Library Analytics: what's done and what's next

**Status as of:** 7 December 2026
**Live site:** https://flamelibraryanalytics.in (the PostgreSQL version is live since 6 Dec 2026; how it runs is in **CONTEXT.md**)
**Code:** `main` is what's deployed. Branch `feat/people-search-gemini` adds Koha, people lookup and Gemini on top of it (not merged or deployed yet)

---

## In short

The rebuilt dashboard is **live**. It runs on PostgreSQL with real gate data from eSSL, behind a Cloudflare tunnel, and shows **only real data**. **CONTEXT.md** explains the server.

Ready on a branch, but not yet deployed:

- **Koha connection:** books issued and returned today, and book search. It needs two Koha reports and a login from the library.
- **People lookup for admins:** find a student, faculty or staff member and see their visits.
- **Gemini AI in the assistant:** optional, and needs a free API key.

---

## 1. What has been done

### Login error fixed
- **Cause:** the librarian's login failed because the API server behind the site was down, and the old login page showed a raw technical error when that happened.
- **Fix:** the login page now explains every failure in plain English ("server unavailable, try again", who to contact). It also has a Caps Lock warning, show/hide password, and protection against double submits.

### New design
- The old single page with tabs is replaced by six pages in a sidebar layout: **Overview, Live now, Footfall analytics, Monthly report, Assistant, Resources**.
- **Overview** shows:
  - how many people are inside right now and how many entered today
  - unique visitors and average stay
  - today's entries by hour, compared with the same weekday over the last 4 weeks
  - which batches are inside
  - monthly figures with year-on-year change
- A tile whose data fails to load says **"Unavailable · Retry"** instead of showing a misleading 0.

### Library assistant (free, no API key)
- It replaces the old paid Gemini chatbot.
- It answers questions from the librarian's FAQ (29 questions), the monthly report, and live data ("how many people are inside?", "peak hour today").
- When it doesn't know, it says so and gives the library's contact details instead of guessing.

### Librarian's material integrated
- **Monthly report spreadsheet:** now an interactive web page covering 146 months (Aug 2014 – Sep 2026): collection, subjects, daily users, circulation and time spent.
- **FAQ:** powers the assistant.
- **OPAC, live circulation and library website links:** on the Resources page and as Overview quick links.

### Temporary demo (now retired)
- A demo version that ran on sample data was published on Vercel so the library could see the design before the real systems were connected.
- It has now been **removed from the code**. The live link should be taken down (see step 8).

### Backend moved to PostgreSQL, real data only
- **Database:** MySQL is replaced with PostgreSQL. The database is created by one script and versioned migrations, so it can be rebuilt the same way every time.
- **Visit logic:** visits are now built inside the database:
  - a re-entry closes the previous visit
  - late exit punches are matched to the visit they belong to
  - visits still open after the 02:00 closing time are flagged
- **No made-up numbers:** every mock, random or hard-coded fallback is removed, so every number on screen comes from the database.
- **Monthly report:** now stored in the database and served by the API.
- **Reports:** Excel and PDF reports are previewed on screen before downloading. Two PDF bugs are fixed: wrong hourly data, and gender figures that only covered live data.
- **Data sync jobs** (eSSL → database, past-data backfill, maintenance) are rewritten for PostgreSQL.

### Koha connection (circulation and book search)
- **Built and tested, waiting for Koha access.** Once connected:
  - Overview shows books **issued, returned and renewed today**, and how many are **on loan now**
  - the assistant answers "how many books were issued today?" and "do you have *Principles of Corporate Finance*?", saying how many copies are on the shelf and linking to the catalogue
- **Only counts are copied** from Koha, never patron data. Until it's connected, the section stays hidden and the assistant says the catalogue isn't connected yet.
- Setup for the library and IT is in **KOHA_SETUP.md**, including a `koha:check` command that tests each setting.

### Forecast
- A **Forecast** page shows:
  - expected visitors for the next 14 days, with a likely range
  - the hour-by-hour crowd for any of those days: the busiest hour and the quietest daytime hours
  - a badge with how accurate recent forecasts were, checked against what really happened
- The assistant answers "how busy will it be tomorrow?" and "best time to visit on Friday?".
- **It needs at least 21 days of gate history**, three of each weekday. Until then it shows how much history there is instead of guessing. Importing past data (step 5) makes it work right away.
- It doesn't know about holidays, exams or term breaks, so it says so on the page.

### People lookup (admins only)
- Search students, faculty and staff by name, ID or email. Open a person to see:
  - whether they're in the library now
  - total visits and hours
  - their last 12 months
  - recent visits
- **Privacy:**
  - only admin accounts can use it
  - **every search and view is recorded** (who looked up whom, and when)
  - home, family, phone and date-of-birth details are never shown

### Gemini AI for the assistant (optional, free)
- The assistant still answers live numbers, catalogue and FAQ questions itself. With a free Gemini API key, the questions it can't answer go to Gemini, marked "can make mistakes".
- **What Gemini receives:** only the question, the closest FAQ entries and today's overall counts, never names or IDs. On the free tier Google may use what it receives to improve its products.
- Without a key, nothing changes.

### Security hardening
- **CORS:** only the library's own site can call the API (before, any website could).
- **Removed** the old chatbot proxy and a login bypass it relied on.
- **Errors** never reveal database details.
- **Bad requests are rejected:** invalid dates, months, batches and other filters get a clear "bad request" reply.
- **Source maps** are no longer shipped to browsers.

### Testing
- **138 automated tests pass:** 121 backend (including Koha, people lookup and Gemini, against stand-ins), 13 frontend and 4 sync tests.
- **A full local run confirmed:**
  - every API endpoint works with a real login
  - no page shows errors
  - the dashboard's counts match the database exactly
  - Excel and PDF downloads work

---

## 2. Where things stand

| Part | Status |
|---|---|
| New design, assistant, monthly report page | ✅ Done |
| PostgreSQL backend and real-data frontend | ✅ Done and tested locally |
| Security fixes | ✅ Done |
| Documentation (setup, API, integration guide) | ✅ Done |
| Installed on the library server | ✅ Live since 6 Dec 2026 (Podman + PM2 + Cloudflare tunnel; see CONTEXT.md) |
| eSSL gate data connection | ✅ Syncing every 10 s |
| Past footfall data in the new database | ⏳ Not started (`historical_backfill.py` not run yet) |
| Deploy Koha, people lookup and Gemini (branch `feat/people-search-gemini`) | ⏳ Merge, then follow the deploy recipe in CONTEXT.md section 7 |
| Koha connection (circulation, book search) | ✅ Built · ⏳ waiting for two Koha reports and a login from the library |
| People lookup (admins) | ✅ Done |
| Gemini fallback for the assistant | ✅ Built · ⏳ add a free key (step 4c) |
| Live on flamelibraryanalytics.in | ✅ Live |
| Old Vercel demo link | ⚠️ Still online; take it down |

---

## 3. Next steps, in order

### Step 1 · Review and merge the code
**Who:** project team
- Review the branches `feat/postgres-real-data`, `feat/koha` and `feat/people-search-gemini` (each builds on the one before), merge the last one into `main` and push to GitHub.
- **Done when:** `main` on GitHub has the PostgreSQL version.

### Step 2 · Prepare the library server
**Who:** FLAME IT
- Install:
  - PostgreSQL 17
  - Node.js 22
  - `uv` (Python 3.11)
  - Microsoft ODBC Driver 18 for SQL Server
  - PM2
- **Done when:** `psql --version`, `node --version`, `uv --version` and `pm2 --version` all work on the server.

### Step 3 · Create the database and configuration
**Who:** FLAME IT, with the project team
1. Copy `backend/.env.example` to `backend/.env` and fill it in.
   - Generate new random values for `JWT_SECRET` and `TOKEN_ENCRYPTION_KEY`.
   - Set `AUTH_DEV_LOG_CODES=false`.
   - Set `FRONTEND_URL=https://flamelibraryanalytics.in`.
2. Fill in the email settings (`EMAIL_USER`, `EMAIL_PASS`). Login codes are sent by email, so **login won't work without them**.
3. Run `bash backend/scripts/setup_postgres.sh` (needs sudo).
4. In `backend/`, run `npm ci`, then `npm run db:migrate`, then `npm run import:monthly-report`, then `npm run init-admin`.
5. **Do not** run `npm run seed:dev` on the server. It generates sample data for development only.

**Done when:** `curl http://localhost:3001/api/health` returns `{"api":"ok","db":"ok"}`.

### Step 4 · Connect to the eSSL gate system
**Who:** FLAME IT / eSSL vendor, then the project team
1. Get a **read-only** login to the eSSL SQL Server. It needs:
   - host
   - port (usually 1433)
   - database name
   - user and password
2. Make sure the library server can reach the eSSL server on that port.
3. Put the details in the `ESSL_*` lines of `backend/.env`.
4. Test one cycle: `uv run python backend/sync/library_sync.py --once`.
5. If it works, start it permanently: `pm2 start ecosystem.config.js --only library-sync`.

**Done when:** someone walks through the gate and appears on the Live page within a minute.

> This step has **not been tested against the real eSSL system yet**, because the credentials don't exist. Expect a small amount of fixing here.

### Step 4b · Connect Koha (optional; any time after step 3)
**Who:** librarian (Koha side), then FLAME IT
1. In Koha, create two saved SQL reports and a `dashboard` login with only the `catalogue` permission. Turn on the API client for book search. Exact steps and SQL: **KOHA_SETUP.md, Part A**.
   - The OPAC is at `flamelibrary.ourlib.in`, so Koha is probably **hosted by a vendor**. The vendor may need to do or allow these steps.
2. Put the details in the `KOHA_*` lines of `backend/.env`, then run `npm run koha:check` in `backend/` and restart the API.

**Done when:** `koha:check` shows three ✅, and "Circulation today" appears on Overview.

### Step 4c · Switch on Gemini (optional)
**Who:** project team
1. Get a free key at https://aistudio.google.com/apikey. Use a Google account the project controls, not a personal one.
2. Put it in `backend/.env` as `GEMINI_API_KEY`, run `npm run ai:check` in `backend/`, then restart the API.
3. **Decide with the library** whether the free tier's data terms are acceptable. A paid key removes them.

**Done when:** the Assistant page shows "Gemini AI · free tier".

### Step 5 · Bring in past footfall data (needed for Footfall analytics before Dec 2026, and for forecasts)
**Who:** project team, on the server
- **Option A (preferred, if eSSL keeps history):** import **one month at a time**, newest first. Each run loads the whole range into memory. Re-running is safe, because rows already copied are skipped:
  ```bash
  cd ~/library-CSIT/backend
  uv run python sync/historical_backfill.py --from 2026-11-01 --to 2026-12-05 --yes
  uv run python sync/historical_backfill.py --from 2026-10-01 --to 2026-10-31 --yes
  # …and so on, as far back as wanted
  ```
  Watch the server while it runs (`uptime`, `pm2 logs library-sync`).
- **Option B:** copy the old MySQL tables across. The steps are in PROJECT_CHANGES_AND_INTEGRATION.md, section 7.1, step 7.

**Done when:** the Footfall analytics page shows past months.

### Step 6 · Go live
**Who:** FLAME IT
1. Build the site: in `frontend/`, set `VITE_API_BASE_URL=https://flamelibraryanalytics.in/api` in `.env.production`, then run `npm ci && npm run build`.
2. Copy `dist/` to Apache's document root.
3. Apache settings:
   - proxy `/api` to `http://127.0.0.1:3001/api`
   - send every other path to `index.html` (the exact config is in PROJECT_CHANGES_AND_INTEGRATION.md, section 7.2)
4. Run `./start-services.sh`, then `pm2 save` and `pm2 startup`, so it restarts after a reboot.

**Done when:** the librarian can log in at flamelibraryanalytics.in and every page shows data.

### Step 7 · Check the numbers with the library
**Who:** library staff, with the project team
1. Pick one day and compare the dashboard's entries and unique visitors with the eSSL system's own report.
2. Check one month on the Monthly report page against the original spreadsheet.
3. Confirm what "students spending more than 3 hours" means. In the source spreadsheet it is sometimes higher than "more than 2 hours", which shouldn't be possible.

**Done when:** the library agrees the figures are right.

### Step 8 · Clean up
**Who:** project team
- Take down the Vercel demo (`dist-demo-bice-seven.vercel.app`). It accepts any password.
- Delete the leftover files in the Mac repo's `.git/` folder whose names start with `stale-`, plus `.git/postgres-real-data.bundle`. They're harmless.
- Set up a nightly database backup, for example `pg_dump -Fc library_db > backup.dump` in a cron job.

---

## 4. What we need, and from whom

| Need | From | Blocks |
|---|---|---|
| Server access and someone to install the software | FLAME IT | Steps 2, 3, 6 |
| Read-only eSSL database login and network access to it | FLAME IT / eSSL vendor | Step 4 (live data) |
| Email account (app password) for sending login codes | FLAME IT | Login on the live site |
| Whether eSSL keeps past punches, and from what date | eSSL vendor | Step 5 |
| A day of eSSL figures to compare against | Library | Step 7 |
| Meaning of the "more than 3 hours" figure | Library | Step 7 |
| OK to use Gemini's free tier (its data terms), or a paid key | Library / university | Step 4c |
| Two saved Koha reports, a `dashboard` Koha login, an API client; Koha's version and staff address | Library / Koha vendor | Step 4b |

---

## 5. Later: features that need new work

These come from the A3 design. None of them blocks going live.

| Feature | What it needs |
|---|---|
| Monthly report updated automatically | A nightly job that builds new months from the gate data |
| Gate device status and alerts | A device list and a monitoring job |
| Footfall forecast | A nightly forecasting job |
| User and role management | New admin pages and API |
| Code tidy-up | About 160 existing lint warnings in older pages (they don't affect the site) |

---

## 6. Where to find the details

| Document | For |
|---|---|
| `README.md` | Setup, commands, API list, troubleshooting |
| `PROJECT_CHANGES_AND_INTEGRATION.md` | Every change from the original code, tech stack, server and Apache setup, endpoint contract |
| `LOGIN_FIX_AND_REDESIGN.md` | The login fix and the redesign |
| `KOHA_SETUP.md` | Connecting Koha: steps for the library and IT, troubleshooting |
| `backend/.env.example` | Every setting, explained |
