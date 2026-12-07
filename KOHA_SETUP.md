# Connecting Koha to FLAME Library Analytics

The dashboard reads three things from Koha, the library's catalogue and circulation system:

| What | Where it shows | How it gets it |
|---|---|---|
| Books **issued, returned and renewed today** | Overview → "Circulation today"; the assistant ("how many books were issued today?") | A saved SQL report, synced every 5 minutes |
| **Collection size**: titles, items, items on loan now | Overview → "On loan now"; the assistant ("how many books does the library have?") | A saved SQL report, synced every 5 minutes |
| **Book search with availability** | The assistant ("do you have Principles of Corporate Finance?") | Koha's REST API, asked live |

**Only counts are copied. No patron names, card numbers or borrowing histories leave Koha.** The book search reads titles, authors and whether copies are on the shelf.

Until Koha is connected, the Circulation section is hidden and the assistant says the catalogue isn't connected yet. Nothing is made up.

> This has been tested against a local copy of Koha's interfaces, **not yet against FLAME's Koha**. Run `npm run koha:check` first; it says exactly what works.

---

## Part A · In Koha (librarian, or whoever administers Koha)

### A1. Create the circulation report

Go to **Reports → Create from SQL**.

- **Name:** `Dashboard: circulation for a day`
- **SQL:**

```sql
SELECT type, COUNT(*) AS n
FROM statistics
WHERE DATE(datetime) = <<Day (YYYY-MM-DD)>>
  AND type IN ('issue', 'return', 'renew')
GROUP BY type
```

Save it, then run it once with today's date to check it works. **Note the report number**; it's in the address bar as `id=…`.

### A2. Create the collection report

- **Name:** `Dashboard: collection size`
- **SQL:**

```sql
SELECT (SELECT COUNT(*) FROM biblio) AS titles,
       (SELECT COUNT(*) FROM items)  AS items,
       (SELECT COUNT(*) FROM issues) AS on_loan
```

Note this report number too.

### A3. Create a login for the dashboard

Use **one** of these options.

**Option 1 (recommended): a staff account.** Create a patron, for example `dashboard`, in a staff category.

- Under **More → Set permissions**, give it **only** `catalogue` ("Required for staff login"). That is all the reports and the API need.
- Give it a long, random password.

**Option 2: public reports.** Tick **Public** on both reports. Then no login is needed for the counts, but **anyone** can read them at the OPAC address. Book search still needs the account from option 1.

### A4. Turn on the API (for book search)

1. **Administration → System preferences:**
   - Search for `RESTOAuth2ClientCredentials` and set it to **Enable**.
   - Check that `RESTBasicAuth` is **Don't enable**, unless you prefer it.
2. Open the `dashboard` patron, then **More → Manage API keys → Generate a new client id/secret pair**.
3. Copy the **client id** and the **secret**. The secret is shown once.

Book search uses `/api/v1/biblios`, which needs **Koha 22.11 or later**. On older versions, leave the API settings empty. The assistant will keep pointing people to the OPAC.

### A5. Send these to whoever runs the dashboard server

Send them privately, never by email in plain text if you can avoid it:

- the staff interface address (the address staff log in at)
- the OPAC address (for example `https://flamelibrary.ourlib.in`)
- the two report numbers
- the `dashboard` username and password
- the API client id and secret

---

## Part B · On the dashboard server (FLAME IT)

1. **Network.** The library server must be able to reach the Koha staff address over HTTPS. If Koha is on the campus network only, the dashboard must run on campus too.
2. **Settings.** Fill these in `backend/.env`; each one is explained in `.env.example`:

   ```env
   KOHA_STAFF_URL=https://koha-staff.example
   KOHA_OPAC_URL=https://opac.example
   KOHA_USER=dashboard
   KOHA_PASSWORD=…
   KOHA_CLIENT_ID=…
   KOHA_CLIENT_SECRET=…
   KOHA_REPORT_CIRCULATION_ID=…
   KOHA_REPORT_COLLECTION_ID=…
   # optional
   KOHA_SYNC_MINUTES=5
   KOHA_TIMEOUT_MS=8000
   ```

   With option 2 (public reports), leave `KOHA_USER` and `KOHA_PASSWORD` empty. The reports are then read through `KOHA_OPAC_URL`.
3. **Database.** In `backend/`, run `npm run db:migrate`. This adds the `koha_*` tables.
4. **Check.** Run `npm run koha:check`. It tests each part and writes nothing:

   ```
   ✅ circulation report: today 42 issued, 37 returned, 5 renewed
   ✅ collection report: 41250 titles, 58310 items, 912 on loan
   ✅ catalogue search: found e.g. "…"
   ```

5. **Start.** Run `pm2 restart library-backend`. The API syncs Koha every `KOHA_SYNC_MINUTES`. The log shows `[koha] syncing … every 5 min`, and one line when a sync fails or recovers.
6. **Past days (optional).** `npm run koha:backfill -- --days 90` fills the daily circulation table for the last 90 days.

Run the API as a **single** PM2 instance (the default in `ecosystem.config.js`). Several instances would each run the sync.

---

## Troubleshooting

| `koha:check` says | Fix |
|---|---|
| `Koha could not be reached (…)` | Wrong URL, or the server can't reach Koha (firewall, campus-only network). Try `curl -I <KOHA_STAFF_URL>` from the server |
| `Koha redirected to …` | Use exactly the address it redirected to (usually `https://`, or a different host name) |
| `Koha rejected the staff login` | Wrong `KOHA_USER` or `KOHA_PASSWORD`, or the patron has no `catalogue` permission |
| `Koha refused report N` | With public reports: the report isn't ticked **Public**. With a staff login: missing `catalogue` permission |
| `Koha report N did not return JSON` | Wrong report number, or the report was deleted |
| `Koha report N failed: …` | The SQL has an error. Run the report in Koha to see it |
| `non-numeric … count` | The report's columns are different from the SQL above. Copy the SQL exactly |
| `Koha rejected the API client` | Wrong client id or secret, or `RESTOAuth2ClientCredentials` is off |
| `Koha /biblios answered HTTP 404` | Koha is older than 22.11. Leave the API settings empty |
| catalogue search works but says "copy availability not readable" | The API user can't list items. Search still works without availability |

On the dashboard, the "From Koha" badge turns orange and says "last updated …" when the latest figures are more than 15 minutes old.

## For developers

| Part | Location |
|---|---|
| Settings | `backend/services/koha/config.js` |
| Koha client (reports and REST API) | `backend/services/koha/client.js` |
| Sync | `backend/services/koha/sync.js` |
| Tables | `backend/db/migrations/007_koha.sql` |
| Routes | `backend/routes/kohaRoutes.js` |
| Tests, using a fake Koha | `backend/tests/koha/koha.test.js`, `backend/tests/helpers/fakeKoha.js` |

To run the whole thing locally without a real Koha:

```bash
node backend/tests/helpers/fakeKoha.js 4900
KOHA_STAFF_URL=http://127.0.0.1:4900 KOHA_OPAC_URL=http://127.0.0.1:4900/opac \
  KOHA_USER=dashboard KOHA_PASSWORD=pw-123 KOHA_CLIENT_ID=client-1 KOHA_CLIENT_SECRET=secret-1 \
  KOHA_REPORT_CIRCULATION_ID=41 KOHA_REPORT_COLLECTION_ID=42 npm run dev   # in backend/
```

### API

| Route | Returns |
|---|---|
| `GET /api/circulation/summary?date=YYYY-MM-DD` | `{ date, issued, returned, renewals, as_of, status }` |
| `GET /api/collection/summary` | `{ titles, items, on_loan, as_of, status }` |
| `GET /api/catalogue/search?q=` (2–100 characters) | `{ query, results:[{ biblio_id, title, author, year, isbn, items_total, items_available, opac_url }], status }`; 502 if Koha is down |

`status` is one of:

| Value | Meaning |
|---|---|
| `ok` | Real figures |
| `stale` | Today's figures are older than 3 sync intervals |
| `no_data` | Connected, but nothing has synced for that day yet |
| `not_configured` | The Koha settings are missing |

All figures are `null` unless real data exists.
