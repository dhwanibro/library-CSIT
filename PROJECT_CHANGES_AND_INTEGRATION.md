# FLAME Library Analytics: changes, tech stack and backend integration guide

**Last updated:** 2 December 2026
**Codebase:** `library_codebase/` (frontend in `Updated frontend code/`, API in `server/`)
**Original files:** kept in `_backup_before_redesign/` for comparison and rollback

---

## 1. Summary

| Area | Before | Now |
|---|---|---|
| Login | Showed `Unexpected token '<', "<!DOCTYPE "... is not valid JSON` | Clear messages for every failure, with "Try again" and who to contact. Real cause traced to the API being down (section 3) |
| UI | One page (`/library-management`) with two tabs and a draggable chatbot | Sidebar layout with 6 pages: Overview, Live now, Footfall analytics, Monthly report, Assistant, Resources |
| Chatbot | Python + Google Gemini (paid API key) through `/api/chat` | Free assistant that runs in the browser, built from the library's FAQ, the monthly report and live API data. No API key |
| Librarian's material | Not used | FAQ → assistant answers. Monthly report spreadsheet → Monthly report page. OPAC and live-circulation links → Resources page and Overview quick links |
| Demo | Not possible without the server | `npm run demo` / `dist-demo/` run the whole dashboard on generated sample data, so there's no server or database to set up |
| Backend | No JSON 404s, HTML error pages, could crash on unhandled promises | `/api/health`, JSON-only errors, crash guard, missing import fixed |

---

## 2. Tech stack

### Frontend (`Updated frontend code/`)

| Layer | Technology | Version | Notes |
|---|---|---|---|
| Framework | React | 18.2 | unchanged |
| Build tool | Vite | 5.4 | new `demo` mode (section 6) |
| UI kit | Chakra UI | 2.10 | one theme in `src/theme.js` (there used to be two nested themes) |
| Routing | React Router | 6.20 | `BrowserRouter` normally, `HashRouter` in the demo build |
| Charts | Recharts 2.13 (new pages), Chart.js 4.5 (existing footfall pages) | | |
| HTTP | `fetch` for auth, `axios` 1.11 for data | | both go through safe-JSON handling now |
| Icons | Heroicons | 2.2 | |
| Device ID | FingerprintJS | 4.6 | unchanged, used by the token device check |
| Excel / PDF | `xlsx` 0.18, `html2pdf.js` | | `xlsx` is also used by the demo's report downloads |
| Styling | Chakra + Tailwind 3 (only legacy utility classes) | | Space Grotesk font, now bundled locally |

### Backend (`server/`)

| Layer | Technology | Notes |
|---|---|---|
| API | Node.js + Express 4.18 | routes `/api/auth/*` and `/api/library/*` |
| ORM / DB | Sequelize 6 + `mysql2` → MySQL `library_db` | analytics read from SQL views (`library_views_enhanced.sql`) |
| Auth | JWT (`jsonwebtoken`) encrypted with `crypto-js` AES, `bcrypt`, email codes (`nodemailer`), TOTP 2FA (`speakeasy`), Google OAuth (`googleapis`) | token is tied to a device fingerprint |
| Session store | In-memory (`utils/memoryStore.js`); Redis is optional | |
| Reports | `xlsx`, `pdfkit`, Puppeteer (dashboard PDF) | |
| Process manager | PM2 (`ecosystem.config.js`) | runs `library-backend` and `library-chatbot` |
| Web server | Apache 2.4 (Ubuntu) behind Cloudflare, reverse-proxying `/api` to Node | from response headers on the live site |

### Data jobs (Python 3.11, managed with `uv`)

| Job | What it does |
|---|---|
| `server/library_sync.py` | Every 10 s, copies punches and the person master from the eSSL attendance server (SQL Server via `pyodbc`) into MySQL |
| `library_transfer_historical.py`, `library_cleanup.py`, `library_delete_data.py` | Backfill and maintenance |
| `server/chat_bot/gemma_code.py` | Old Flask + Gemini chatbot on port 4001. **The new UI no longer calls it** (section 4.4) |

---

## 3. Root cause of the login error

On 24 Nov 2026, every request to `https://flamelibraryanalytics.in/api/*` returned **HTTP 503 Service Unavailable**. That was an HTML page from Apache, meaning the Node API behind it was not running or Apache was proxying to the wrong port. The old login code called `response.json()` on that HTML, which threw the parse error shown to the librarian. The deployed JavaScript bundle (`index-Ch0ozxl0.js`) was also older than the code in the repository.

**Fix on the server (FLAME IT):**

```bash
pm2 status
pm2 logs library-backend --lines 100      # find out why it stopped
cd server && npm install                    # if node_modules is missing
cd .. && ./start-services.sh && pm2 save
curl -s http://localhost:3001/api/health    # expect {"api":"ok","db":"ok"}
```

Apache must proxy to the same port as `PORT` in `server/.env`:

```apache
ProxyPass        /api http://127.0.0.1:3001/api
ProxyPassReverse /api http://127.0.0.1:3001/api
```

**Fix in the code:** section 4.1. Even when the server is down, users now see a plain message, never raw JSON errors.

---

## 4. Changes from the original code

Legend: 🆕 new file · ✏️ changed · ↺ unchanged but now shown inside the new layout

### 4.1 Error handling and auth

| File | | Change |
|---|---|---|
| `src/config/http.js` | 🆕 | `readJsonSafely()` and `fetchJson()` never throw a JSON syntax error. HTML or empty replies become plain-English errors (`ApiError` with `status` and `code`) |
| `src/config/api.js` | ✏️ | New axios interceptor: an HTML reply to an `/api` call becomes a friendly error. Network errors get a readable message. The existing 401 refresh logic is unchanged |
| `src/services/authService.js` | ✏️ | Every auth step (login, email code, 2FA, resend, forgot/verify/reset password, refresh, Google) goes through `postAuth()` → `fetchJson()`. Emails are trimmed and lower-cased. New `checkServer()` (calls `/api/health`) and `normaliseEmail()`. Token storage, auto-refresh and logout behave as before |
| `src/pages/Login.jsx` | ✏️ rewritten | Two-panel design. States from wireframe W1: Caps Lock warning, Show/Hide password, "Signing in…" lock against double submit, the same message for a wrong password or an unknown user, server-down notice with Try again, PIN-style code inputs, password strength meter, contact line. Same flows as before (email code, 2FA setup with QR code, forgot password, Google callback via query string). It also fixes React hooks that used to be called after an early return |

### 4.2 Layout, theme and new pages

| File | | Change |
|---|---|---|
| `src/theme.js` | ✏️ | Brand palette (`brand` teal, `gold` accent from the FLAME logo, `ink` greys). `vrv` is kept as an alias so the legacy `colorScheme="vrv"` still works. Defaults for cards, buttons and inputs |
| `src/main.jsx` | ✏️ | One `ChakraProvider` (there used to be two). Installs demo mode before first render when it's on |
| `src/App.jsx` | ✏️ | New routes (table below). Lazy-loaded pages. `/library-management` redirects to `/live` so old bookmarks still work |
| `src/index.css` | ✏️ | Space Grotesk bundled from `src/assets/fonts/`, so the font works offline |
| `src/components/layout/Layout.jsx` | ✏️ rewritten | Fixed sidebar (a drawer on mobile), solid top bar with page title, date and time, the demo badge, and the floating assistant |
| `src/components/layout/Sidebar.jsx` | ✏️ rewritten | Grouped navigation (Library / Help / Admin), filtered by role, with user card and Sign out. Old version saved in the backup folder |
| `src/components/layout/navigation.js` | 🆕 | One list of pages, used by both the sidebar and the top bar |
| `src/components/common/StatTile.jsx` | 🆕 | KPI tile, plus `Panel` / `PanelHeader`. Shows **"Unavailable · Retry" instead of a misleading 0** when data fails to load (W2 state A) |
| `src/pages/Overview.jsx` | 🆕 | Home page (W2, NFR-07): people inside now, entries today, unique visitors, average stay; **entries by hour, today vs the average of the same weekday over the last 4 weeks (US-04)**; batches inside; monthly KPIs with year-on-year change; quick links. Refreshes every 30 s, keeps the last good value if a refresh fails, and shows a "Live / Data delayed" pill |
| `src/pages/MonthlyReport.jsx` | 🆕 | The library's monthly report sheet as an interactive page: month picker, 4 KPIs, daily users trend (12 months / 24 months / 5 years), circulation per day, time spent, unique users by UG/PG/faculty, collection by Dewey class, collection table, "books ever borrowed", CSV export |
| `src/pages/Resources.jsx` | 🆕 | OPAC, live circulation and library website cards; borrowing rules; contacts; subscribed e-resources |
| `src/pages/Assistant.jsx` | 🆕 | Full-page assistant, with what it can answer and the FAQ topics |
| `src/pages/library/LiveData.jsx`, `FootfallDashboard.jsx`, `CreateAccount.jsx` | ↺ | Not edited. Now at `/live`, `/footfall` and `/create-account` inside the new layout |
| `src/data/monthlyReport.json` | 🆕 | Taken from `Library_Monthly_Report_Dashboard.xlsx`: 146 months (Aug 2014 – Sep 2026), covering 7 collection rows, 10 Dewey classes and 19 usage rows |
| `src/data/reportHelpers.js` | 🆕 | Month labels, number formatting, % change |

**Routes**

| Path | Page | Data source today |
|---|---|---|
| `/login` | Login | `/api/auth/*` |
| `/` | Overview | `/api/library/occupancy/live`, `hourly-entries`, `peak-hour`, `batch-wise-count`, `hourly-pattern` (×4 for the baseline) + `monthlyReport.json` |
| `/live` | Live now (legacy page) | live `/api/library/*` endpoints |
| `/footfall` | Footfall analytics (legacy page) | historical `/api/library/*` endpoints |
| `/reports` | Monthly report | `monthlyReport.json` (static for now, see 7.4) |
| `/assistant` | Assistant | FAQ + report JSON + live endpoints |
| `/resources` | Resources & links | static |
| `/create-account` | Create account (admin) | `/api/auth/create-account` |

### 4.3 Library assistant (replaces the Gemini chatbot in the UI)

| File | | Change |
|---|---|---|
| `src/services/assistant/engine.js` | 🆕 | Answers in this order: (1) **intents** for live data (people inside, entries today, peak hour, batches inside), collection size, books by subject, and monthly usage for a named month; (2) **BM25 keyword ranking** over the FAQ, with synonyms and simple stemming; (3) when nothing matches confidently it **says it doesn't know** and gives the library's contact details plus related questions (US-12: "says when it cannot answer rather than guessing"). Each answer names its source |
| `src/data/libraryFaq.js` | 🆕 | The librarian's 29 FAQs plus extra search keywords, and the library links (OPAC, live circulation, website, email, phone) |
| `src/components/assistant/ChatPanel.jsx`, `ChatWidget.jsx`, `RichText.jsx` | 🆕 | Chat UI (floating bubble and full page share one conversation), suggestion chips, and a small safe markdown renderer for lists, tables, bold and links (no `innerHTML`) |

It costs nothing to run, needs no API key, and reads data only through the same authenticated, read-only endpoints as the pages (ADR-0008). To change an answer, edit `libraryFaq.js`.

### 4.4 Backend

| File | | Change |
|---|---|---|
| `server/app.js` | ✏️ | `GET /api/health` → `{api, db, time}` (503 if the database is unreachable); a **JSON 404 for unknown `/api` routes** (ADR-0006); an error handler that always returns JSON (400 for a malformed body); `process.on('unhandledRejection')` so one failed promise doesn't take the API down; `require('path')` added (the PDF clean-up job used `path` without importing it) |

**Not changed:** controllers, routes, SQL views, the Python sync jobs, `server/chat_bot/` and the `/api/chat` proxy. The proxy is still mounted, but the new UI doesn't call it.
**No longer used by the UI:** `src/services/chatbotService.js` and `src/pages/LibraryManagement.jsx`. They're kept for reference and are safe to delete later.

### 4.5 Demo mode

| File | | Change |
|---|---|---|
| `src/demo/index.js` | 🆕 | `IS_DEMO` flag. `installDemoMode()` replaces `window.fetch` (for `/api/` URLs only) and the axios adapter, so every API call is answered in the browser |
| `src/demo/simulator.js` | 🆕 | Fictional population of 2,600 across `UGLE2023–26`, `PGB2025–26`, Faculty and Staff. Daily volume = that month's users-per-day from the library's report × a weekday factor; arrivals follow an hour-of-day curve; realistic stay lengths. Repeatable per date, and "today" moves with the clock |
| `src/demo/mockApi.js` | 🆕 | Implements every endpoint the UI calls (auth, all 28 `/api/library/*` routes, database-access GET/POST, Excel and PDF downloads) with the **same response shapes as the real controllers** |
| `vite.config.js` | ✏️ | `--mode demo` → `base: './'` and output to `dist-demo/` |
| `package.json` | ✏️ | Scripts `demo`, `build:demo`, `preview:demo` |
| `Start demo.command` | 🆕 | Double-click on a Mac to serve `dist-demo/` at `http://localhost:4321` |
| Login, Layout, engine | ✏️ | "Demo version" notice on login, purple **Demo · sample data** badge on every page, assistant labels live answers "(demo sample)" |

---

## 5. How the pieces fit

```mermaid
flowchart LR
  subgraph Browser
    UI[React pages] --> LS[libraryService axios]
    UI --> AS[authService fetch]
    UI --> AE[Assistant engine]
    AE --> LS
    AE --> FAQ[(libraryFaq.js)]
    AE --> MR[(monthlyReport.json)]
    LS -. demo mode .-> MOCK[demo/mockApi.js]
    AS -. demo mode .-> MOCK
  end
  LS -- /api/library/* --> AP[Apache + Cloudflare]
  AS -- /api/auth/* --> AP
  AP --> API[Express API :3001]
  API --> DB[(MySQL library_db + views)]
  SYNC[library_sync.py every 10 s] --> DB
  ESSL[(eSSL SQL Server gate punches)] --> SYNC
```

In demo mode the dotted arrows are used and nothing leaves the browser. In a normal build, requests go to the real API. **None of the pages know which one they're talking to.**

---

## 6. Running and building

From `Updated frontend code/`:

| Command | What it does |
|---|---|
| `npm ci` | install dependencies |
| `npm run dev` | dev server against the real API (`VITE_API_BASE_URL`) |
| `npm run build` | production build → `dist/` (real API) |
| `npm run demo` | dev server in demo mode |
| `npm run build:demo` | static demo build → `dist-demo/` (relative paths, `#/` URLs, so it works on any static host) |
| `cd dist-demo && npx vercel --prod` | publish the demo |

Environment for the real build: create `Updated frontend code/.env.production`:

```env
VITE_API_BASE_URL=https://flamelibraryanalytics.in/api
VITE_WS_BASE_URL=https://flamelibraryanalytics.in
VITE_SERVER_URL=https://flamelibraryanalytics.in
```

> ⚠️ Never deploy a `build:demo` output to `flamelibraryanalytics.in`. Demo mode accepts any password. A normal `npm run build` never turns demo mode on.

---

## 7. Integrating the real backend

### 7.1 Bring the existing API up (needed for everything else)

1. On the library server, `server/.env` needs `DB_*` and `LIBRARY_DB_NAME`, `JWT_SECRET`, `TOKEN_ENCRYPTION_KEY`, `EMAIL_*`, `GOOGLE_*` (with `GOOGLE_REDIRECT_URI=https://flamelibraryanalytics.in/api/auth/google/callback`), `PORT=3001` and `FRONTEND_URL=https://flamelibraryanalytics.in` (see `server/.env.example`).
2. Database: run `schema_initialization/auth_schema.sql`, `library_schema.sql`, `database_access_schema.sql` and `library_views_enhanced.sql` (already done on the live server if it worked before).
3. Start it with `./start-services.sh` → `pm2 save` → `pm2 startup`.
4. Check: `curl http://localhost:3001/api/health` returns `{"api":"ok","db":"ok"}`.
5. Apache proxies `/api` to port 3001 (section 3).
6. The sync job `library_sync.py` must be running, or the live numbers will be stale.

### 7.2 Switch the frontend from demo to real

```bash
cd "Updated frontend code"
echo "VITE_API_BASE_URL=https://flamelibraryanalytics.in/api" > .env.production
npm ci && npm run build          # NOT build:demo
# copy dist/ to Apache's document root for flamelibraryanalytics.in
```

Apache needs an SPA fallback so `/reports` etc. load `index.html`, while `/api` still goes to Node:

```apache
<Directory /var/www/flamelibraryanalytics>
  RewriteEngine On
  RewriteCond %{REQUEST_URI} !^/api
  RewriteCond %{REQUEST_FILENAME} !-f
  RewriteRule ^ /index.html [L]
</Directory>
```

### 7.3 Endpoint contract

The demo (`src/demo/mockApi.js`) returns exactly these fields, and the real controllers already do. If a backend change renames a field, update both places. **Pages only depend on the fields listed here.**

| Endpoint | Used by | Fields the UI reads |
|---|---|---|
| `GET /api/health` | Login | any JSON 200 = up |
| `POST /api/auth/login` | Login | `message` (`success`/`verify`/`redirect`), `token`, `expiresAt` (unix s), `user{id,username,email,role}`, `userId`, `url` |
| `POST /api/auth/verify-code`, `verify-2fa`, `refresh` | Login, auto-refresh | same as login, plus `secret` for 2FA setup |
| `GET /api/library/occupancy/live` | Overview, Live, Assistant | `currently_active`, `total_sessions`, `unique_visitors`, `avg_duration_minutes`, `max_duration_minutes`, `last_updated` |
| `GET /api/library/hourly-entries` | Overview, Live | `[{hour, entry_count, hour_label}]` |
| `GET /api/library/hourly-pattern?date=` | Overview baseline, Footfall | `[{hour, hour_label, entries, exits}]` |
| `GET /api/library/peak-hour` | Overview, Live, Assistant | `peak_hour`, `peak_count`, `peak_time` |
| `GET /api/library/batch-wise-count` | Overview, Live, Assistant | `[{batch, total_count, male_count, female_count, percentage}]` |
| `GET /api/library/latest-entries` | Live | `person_name, employee_code, batch, gender, minutes_in_library, entry_time_formatted, department_name` |
| `GET /api/library/duration-distribution`, `gender-distribution`, `current-hour`, `duration-statistics` | Live | see the views in `library_views_enhanced.sql` |
| `GET /api/library/footfall-summary`, `footfall-filtered`, `top-users`, `weekly-pattern`, `monthly-trend`, `duration-breakdown`, `batch-distribution`, `occupancy-rate`, `peak-day`, `capacity-utilization`, `batch-comparison` | Footfall | the column names in `libraryController.js` (implemented the same way in `mockApi.js`) |
| `GET/POST /api/library/database-access` | Live, Footfall | `{date, access_count}` or `{data:[{access_date, access_count}], total}` |
| `GET /api/library/generate-excel-*`, `generate-pdf-visual`, `POST generate-dashboard-pdf` | Footfall report modal | binary file (blob) |

**Testing tip:** run `npm run dev` with `VITE_API_BASE_URL` pointing at the real server, then open each page. Every failed request now shows "Unavailable · Retry" on that tile instead of breaking the page, so you can see exactly which endpoint isn't working.

### 7.4 Features that need new backend work (from A3)

These are designed in A3 but have no data source yet. Each one can be added without changing the existing pages.

| Feature | UI today | What to build (A3 ref) | Where it plugs in |
|---|---|---|---|
| **Monthly report from live data** | Static `monthlyReport.json` | Nightly aggregation job (C17) writing monthly roll-ups, plus `GET /api/reports/monthly?from=&to=` returning `{months:[], collection:[], subjects:[], usage:[]}` in the **same shape as `monthlyReport.json`** | Replace the JSON import in `src/data/reportHelpers.js` with a fetch. `MonthlyReport.jsx`, the Overview tiles and the assistant then work unchanged |
| **Circulation (issued / returned today)** (LS-2) | Monthly averages only | Koha sync (C15) via the Koha REST API `/checkouts` (OAuth2 client credentials) or saved SQL reports, plus `GET /api/circulation/summary?date=` → `{issued, returned, renewals, as_of, status}` (E18) | Add a StatTile row on Overview and an intent in `engine.js` |
| **Collection size** (LS-3) | From the monthly report | Koha `/items` and `/biblios` snapshot, plus `GET /api/collection/summary` (E20) | Same JSON shape idea |
| **Live circulation system** (`http://192.168.1.79:81/`) | Link only (campus network) | Get read access (an API, or read-only DB credentials) from the library or vendor. It's on the LAN, so the sync job must run on a campus server. Credentials are still pending (the email left them blank) | Feeds the circulation endpoints above |
| **Book availability in the assistant** | Points users to the OPAC | Koha `/biblios?q=` search through a new `GET /api/catalogue/search?q=` | Replace the `book-search` intent in `engine.js` |
| **Device status and alerts** (LS-8, US-05/06/07) | Not shown | Device registry table, device monitor job every 30 s (C14), `GET /api/devices`, `/api/alerts` (E33–E39) | New Devices page, plus a strip on Overview |
| **Footfall accuracy** (US-01/02) | Not shown | Count by the device's configured direction (ADR-0004), plus `GET /api/footfall/reconciliation?date=` (E15) | New "Footfall check" page |
| **Forecast** (US-11) | Not shown | Nightly forecast job (C18), plus `GET /api/footfall/forecast?days=7` (E14) | Add a forecast line to the Overview chart |
| **User and role management** (LS-7, US-08/09) | Only Create account | E40–E47 with server-side role checks | New Users & security page |

**Adding a new endpoint end to end:**
1. Backend: add the route in `server/routes/…` and the controller. Protect it with `validateToken` (not `validateTokenOrInternal` for anything new). Return JSON with an `as_of` time.
2. Frontend: add a method to `libraryService.js` (or a new service file).
3. Demo: add the same path to the `LIBRARY` map in `src/demo/mockApi.js` so the demo keeps working.
4. UI: use `StatTile` / `Panel`. Pass `error` so failures show "Unavailable".
5. Assistant (optional): add an intent object to `INTENTS` in `engine.js` with `test(t)` and `run()`.

### 7.5 Security items to fix before going live

| Issue | Where | Fix |
|---|---|---|
| CORS allows every origin (the "block" branch still calls `callback(null, true)`) | `server/app.js` | Return an error for origins not on the list |
| The chatbot's internal auth bypass trusts an `X-Internal-Service` header from localhost | `middleware/auth.js` | Remove it if the Python bot is retired; otherwise use a shared secret (NFR-03) |
| Sourcemaps are shipped in production | `vite.config.js` (`sourcemap: true`) | Set to `false` or `'hidden'` for production builds |
| Demo build accepts any password | `dist-demo/` | Only ever host it separately (e.g. Vercel), never on the production domain |

---

## 8. Known gaps and tech debt

- `npm run lint` fails because of an existing problem in `eslint.config.js` (a globals key with trailing whitespace). It needs a dependency/config update.
- The legacy pages (`LiveData.jsx`, `FootfallDashboard.jsx`) still have their old internal styling (emoji headings). They work inside the new layout but haven't been redesigned.
- Unused files that can be deleted later: `src/pages/LibraryManagement.jsx`, `src/services/chatbotService.js`, `src/pages/library/*UNUSED*.jsx`, `src/components/layout/Sidebar090720250615pm.jsx`, `stats.html`.
- `dist-demo/` may contain old hashed asset files from earlier builds. They're harmless; delete the folder and rebuild for a clean copy.
- The Monthly report's "Students spending more than 3 hours" is sometimes higher than "more than 2 hours". That comes from the source spreadsheet, so check the definition with the library.

---

## 9. Rollback

Original versions of every changed file are in `_backup_before_redesign/` (`frontend_src/`, `server/app.js`, `index.html`, `package.json`, `vite.config.js`). Copy them back to restore the previous behaviour.
