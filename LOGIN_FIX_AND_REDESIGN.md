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
cd server && npm install         # only if node_modules is missing
cd .. && ./start-services.sh     # or: pm2 restart library-backend
pm2 save                         # so it comes back after a reboot
curl -s http://localhost:3001/api/health    # expect {"api":"ok","db":"ok",...}
```

Then confirm Apache proxies `/api` to the same port as `PORT` in `server/.env`, e.g.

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
- `server/app.js`: `GET /api/health`; unknown `/api` routes return JSON 404; the error handler always returns
  JSON; `unhandledRejection` is logged instead of crashing the process; missing `require('path')` added.

**Redeploy the frontend** — the live bundle (`index-Ch0ozxl0.js`) is older than this code:

```bash
cd "Updated frontend code"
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
   `src/data/monthlyReport.json` (extracted from the library's monthly report, Aug 2014 – Sep 2026).
3. Everything else → keyword ranking (BM25) over the library's FAQ in `src/data/libraryFaq.js`.
4. If nothing matches, it says it doesn't know and gives the library's contact details (no guessing).

To change an answer, edit `src/data/libraryFaq.js`. To add a month to the report, add it to `monthlyReport.json`.
The Python chatbot (`server/chat_bot`) and the `/api/chat` proxy are untouched; the new UI no longer calls them.

## Backup

Original files are in `_backup_before_redesign/`.

## 4. Demo mode (to show the library before the real systems are connected)

Demo mode answers every `/api` call inside the browser (`src/demo/`), so the whole dashboard works with
no server, database or internet. Live and footfall numbers are **generated sample data** (fictional people;
daily volumes follow the library's real monthly report, with weekday and hour-of-day patterns, and "today"
moves with the clock). The Monthly report page and the assistant's FAQ answers use the library's real documents.
A purple "Demo · sample data" badge is shown on every page, and the login page says it's a demo.
Any email + any password signs in; nothing is sent anywhere.

| How | Command |
|---|---|
| Double-click (Mac) | `Updated frontend code/Start demo.command` → opens http://localhost:4321 |
| Dev server | `npm run demo` |
| Static build | `npm run build:demo` → `dist-demo/` (relative paths + `#/` URLs, so it works on any static host) |
| Shareable link | `cd dist-demo && npx vercel --prod` (or drag `dist-demo` onto Netlify Drop) |

The normal build (`npm run build`) is unchanged and uses the real API. To switch to the real library
systems later, nothing in the pages changes: the same endpoints are answered by the server instead of `src/demo/mockApi.js`.
