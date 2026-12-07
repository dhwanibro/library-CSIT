// services/koha/sync.js — copies circulation counts and collection size from Koha into PostgreSQL.
// Runs inside the API every KOHA_SYNC_MINUTES (startKohaScheduler), or by hand with scripts/koha.js.
const { QueryTypes } = require('sequelize');
const { kohaConfig } = require('./config');
const { KohaClient, parseCirculation, parseCollection } = require('./client');
const { istDateString } = require('../../utils/istDate');

let cached = null; // keep one client per configuration so the session / token is reused
function getKohaClient(cfg = kohaConfig()) {
  const key = JSON.stringify(cfg);
  if (!cached || cached.key !== key) cached = { key, client: new KohaClient(cfg) };
  return cached.client;
}

/** IST date `n` days before `from` (YYYY-MM-DD). */
function istDaysBefore(n, from = istDateString()) {
  const [y, m, d] = from.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d - n)).toISOString().slice(0, 10);
}

async function saveCirculationDay(sequelize, day, c) {
  await sequelize.query(
    `INSERT INTO koha_circulation_daily (day, issued, returned, renewed, synced_at)
     VALUES (CAST(:day AS date), :issued, :returned, :renewed, LOCALTIMESTAMP)
     ON CONFLICT (day) DO UPDATE SET issued = EXCLUDED.issued, returned = EXCLUDED.returned,
       renewed = EXCLUDED.renewed, synced_at = EXCLUDED.synced_at`,
    { replacements: { day, ...c } },
  );
}

async function saveCollection(sequelize, s) {
  await sequelize.query(
    `INSERT INTO koha_collection_snapshots (snapshot_date, titles, items, on_loan, synced_at)
     VALUES (CURRENT_DATE, :titles, :items, :on_loan, LOCALTIMESTAMP)
     ON CONFLICT (snapshot_date) DO UPDATE SET titles = EXCLUDED.titles, items = EXCLUDED.items,
       on_loan = EXCLUDED.on_loan, synced_at = EXCLUDED.synced_at`,
    { replacements: s },
  );
}

async function recordStatus(sequelize, error) {
  if (error) {
    await sequelize.query(
      'UPDATE koha_sync_status SET last_error_at = LOCALTIMESTAMP, last_error = :msg WHERE id = 1',
      { replacements: { msg: String(error.message || error).slice(0, 500) } },
    );
  } else {
    await sequelize.query('UPDATE koha_sync_status SET last_success_at = LOCALTIMESTAMP WHERE id = 1');
  }
}

/**
 * One sync: circulation for each day in `days` (default today and yesterday, so late returns
 * logged after midnight are picked up) and today's collection snapshot.
 * Never throws: returns { ok, days, collection, error }.
 */
async function syncKoha({ sequelize, cfg = kohaConfig(), client = getKohaClient(cfg), days } = {}) {
  const result = { ok: true, days: [], collection: null, error: null };
  if (!cfg.circulationConfigured && !cfg.collectionConfigured) {
    return { ...result, ok: false, error: 'Koha is not configured' };
  }
  try {
    if (cfg.circulationConfigured) {
      for (const day of days || [istDateString(), istDaysBefore(1)]) {
        // eslint-disable-next-line no-await-in-loop
        const counts = parseCirculation(await client.runReport(cfg.circulationReportId, [day]));
        // eslint-disable-next-line no-await-in-loop
        await saveCirculationDay(sequelize, day, counts);
        result.days.push({ day, ...counts });
      }
    }
    if (cfg.collectionConfigured) {
      result.collection = parseCollection(await client.runReport(cfg.collectionReportId));
      await saveCollection(sequelize, result.collection);
    }
    await recordStatus(sequelize, null);
  } catch (e) {
    result.ok = false;
    result.error = e.message;
    await recordStatus(sequelize, e).catch(() => {});
  }
  return result;
}

/** Starts the periodic sync inside the API process. Returns a stop() function. */
function startKohaScheduler({ sequelize, log = console }) {
  const cfg = kohaConfig();
  if (!cfg.circulationConfigured && !cfg.collectionConfigured) {
    log.log('[koha] not configured; circulation and collection sync is off (see KOHA_SETUP.md)');
    return () => {};
  }
  let running = false;
  let lastError = null;
  const tick = async () => {
    if (running) return;
    running = true;
    const r = await syncKoha({ sequelize, cfg });
    running = false;
    // Log a failure once, and when it recovers, instead of every few minutes
    if (!r.ok && r.error !== lastError) log.error(`[koha] sync failed: ${r.error}`);
    if (r.ok && lastError) log.log('[koha] sync working again');
    lastError = r.ok ? null : r.error;
  };
  tick();
  const timer = setInterval(tick, cfg.syncMinutes * 60 * 1000);
  timer.unref();
  log.log(`[koha] syncing circulation and collection every ${cfg.syncMinutes} min`);
  return () => clearInterval(timer);
}

const selectRows = (sequelize, sql, replacements) => sequelize.query(sql, { type: QueryTypes.SELECT, replacements });

module.exports = { syncKoha, startKohaScheduler, getKohaClient, istDaysBefore, selectRows };
