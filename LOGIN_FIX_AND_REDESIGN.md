# Login fix, UI redesign and free assistant — November 2026

## 1. Why login showed `Unexpected token '<', "<!DOCTYPE "... is not valid JSON`

Checked on the live site (24 Nov 2026): every `/api/*` request to flamelibraryanalytics.in returns
**HTTP 503 "Service Unavailable" from Apache** (an HTML page). The Node API behind Apache is not running
(or Apache's proxy points at the wrong port). The login page called `response.json()` on that HTML page,
which produced the raw error the librarian saw.

So there are two fixes — one on the server, one in the code.

### On the server (FLAME IT — this is what actually makes login work again)

```bash
cd /path/to/library_codebase
pm2 status                       # is library-backend "online"? probably "errored" or "stopped"
pm2 logs library-backend --lines 100   # read WHY it stopped (DB password, missing .env, port in use…)
cd backend && npm install         # only if node_modules is missing
cd .. && ./start-services.sh     # or: pm2 restart library-backend
pm2 save                         # so it comes back after a reboot
curl -s http://localhost:3001/api/health    # expect {"api":"ok","db":"ok",...}
```

Then confirm Apache proxies `/api` to the same port as `PORT` in `backend/.env`, e.g.

```apache
ProxyPass        /api http://127.0.0.1:3001/api
ProxyPassReverse /api http://127.0.0.1:3001/api
```

### In the code (so this can never show a raw error again)

- `src/config/http.js` (new): every auth request reads the body safely. HTML or empty replies become a
  plain message: "The library analytics server is not responding right now…", with **Try again** and who to contact.
- `src/config/api.js`: axios rejects HTML replies to `/api` calls with the same friendly message.
- `src/services/authService.js`: all auth calls (login, codes, 2FA, forgot/reset password, refresh, Google) go
  through the safe helper; emails are trimmed and lower-cased; new `checkServer()`.
- `backend/app.js`: `GET /api/health`; unknown `/api` routes return JSON 404; the error handler always returns
  JSON; `unhandledRejection` is logged instead of crashing the process; missing `require('path')` added.

**Redeploy the frontend** — the live bundle (`index-Ch0ozxl0.js`) is older than this code:

```bash
cd frontend
echo "VITE_API_BASE_URL=https://flamelibraryanalytics.in/api" > .env.production
npm ci && npm run build      # upload dist/ to the web root
```

## 2. UI redesign

New shell (sidebar + top bar), new login (W1), and new pages:

| Route | Page | From |
|---|---|---|
| `/` | Overview — live occupancy, entries, hourly chart, batches inside, monthly KPIs, quick links | A2 W2, NFR-07 |
| `/live` | Live now (existing page, new shell) | US-03 |
| `/footfall` | Footfall analytics (existing page, new shell) | LS-5 |
| `/reports` | Monthly report — collection, subjects (DDC), usage trends, CSV export | Library monthly report sheet, LS-3/LS-5, W4/W6 |
| `/assistant` | Library assistant (full page) | LS-6, US-12, W9 |
| `/resources` | OPAC, live circulation, website, borrowing rules, contacts | Librarian's email |

`/library-management` redirects to `/live` so old bookmarks still work.
Theme lives in `src/theme.js` (one ChakraProvider instead of two).

## 3. Library assistant — free, no API key

`src/services/assistant/engine.js` replaces the Gemini chatbot in the UI. It costs nothing to run:

1. Live questions ("how many people are inside?", "peak hour today", "which batches are in?") → existing
   read-only `/api/library/*` endpoints with the user's own token.
2. Collection / monthly questions ("how many books?", "footfall last month", "books on social sciences") →
   `GET /api/reports/monthly` (the library's monthly report, Aug 2014 – Sep 2026, stored in PostgreSQL).
3. Everything else → keyword ranking (BM25) over the library's FAQ in `src/data/libraryFaq.js`.
4. If nothing matches, it says it doesn't know and gives the library's contact details (no guessing).

To change an answer, edit `src/data/libraryFaq.js`. To add a month to the report, add it to
`backend/db/seed/monthlyReport.json` and run `npm run import:monthly-report` in `backend/`.
The old Python chatbot and the `/api/chat` proxy have been removed.

## Backup

Original files are in `_backup_before_redesign/`.

## 4. Demo mode (removed)

The temporary in-browser demo mode has been removed. Every page now reads real data from the API,
backed by PostgreSQL (see README.md). For a local dashboard with data before the eSSL sync is connected,
run `npm run seed:dev` in `backend/` (development only).
