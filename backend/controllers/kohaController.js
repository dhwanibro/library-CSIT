// controllers/kohaController.js — circulation, collection and catalogue search from Koha.
//
//   GET /api/circulation/summary?date=YYYY-MM-DD → { date, issued, returned, renewals, as_of, status }
//   GET /api/collection/summary                  → { titles, items, on_loan, as_of, status }
//   GET /api/catalogue/search?q=…                → { query, results:[…], status }  (502 if Koha is down)
//
// status: ok | stale (Koha hasn't answered recently) | no_data (connected, nothing synced for that
// day yet) | not_configured (Koha settings missing). Numbers are null unless there is real data.
const sequelize = require('../config/database');
const { kohaConfig } = require('../services/koha/config');
const { getKohaClient, selectRows } = require('../services/koha/sync');
const { istDateString } = require('../utils/istDate');

const iso = (d) => (d ? new Date(d).toISOString() : null);
const minutesSince = (d) => (Date.now() - new Date(d).getTime()) / 60000;

function fail(res, label, error) {
  console.error(`[koha] ${label}:`, error);
  return res.status(500).json({ code: 'SERVER_ERROR', message: label });
}

async function getCirculationSummary(req, res) {
  const cfg = kohaConfig();
  const date = req.query.date || istDateString();
  const empty = { date, issued: null, returned: null, renewals: null, as_of: null };
  if (!cfg.circulationConfigured) return res.json({ ...empty, status: 'not_configured' });
  try {
    const [row] = await selectRows(
      sequelize,
      'SELECT issued, returned, renewed, synced_at FROM koha_circulation_daily WHERE day = CAST(:date AS date)',
      { date },
    );
    if (!row) return res.json({ ...empty, status: 'no_data' });
    // Today's figures are live: call them stale when the last sync is older than three sync intervals.
    const staleAfter = Math.max(cfg.syncMinutes * 3, 15);
    const stale = date === istDateString() && minutesSince(row.synced_at) > staleAfter;
    return res.json({
      date,
      issued: row.issued,
      returned: row.returned,
      renewals: row.renewed,
      as_of: iso(row.synced_at),
      status: stale ? 'stale' : 'ok',
    });
  } catch (e) {
    return fail(res, 'Failed to load circulation', e);
  }
}

async function getCollectionSummary(req, res) {
  const cfg = kohaConfig();
  const empty = { titles: null, items: null, on_loan: null, as_of: null };
  if (!cfg.collectionConfigured) return res.json({ ...empty, status: 'not_configured' });
  try {
    const [row] = await selectRows(
      sequelize,
      'SELECT titles, items, on_loan, synced_at FROM koha_collection_snapshots ORDER BY snapshot_date DESC LIMIT 1',
    );
    if (!row) return res.json({ ...empty, status: 'no_data' });
    return res.json({
      titles: row.titles,
      items: row.items,
      on_loan: row.on_loan,
      as_of: iso(row.synced_at),
      status: minutesSince(row.synced_at) > 24 * 60 ? 'stale' : 'ok',
    });
  } catch (e) {
    return fail(res, 'Failed to load the collection size', e);
  }
}

async function searchCatalogue(req, res) {
  const raw = typeof req.query.q === 'string' ? req.query.q : '';
  const term = raw.replace(/\s+/g, ' ').trim();
  if (term.length < 2 || term.length > 100) {
    return res.status(400).json({ code: 'BAD_REQUEST', message: 'q must be 2 to 100 characters' });
  }
  const cfg = kohaConfig();
  if (!cfg.searchConfigured) {
    // Same pattern as the other Koha routes: a normal answer that says it isn't connected
    return res.json({ query: term, results: [], status: 'not_configured' });
  }
  try {
    const results = await getKohaClient(cfg).searchCatalogue(term);
    return res.json({ query: term, results, status: 'ok' });
  } catch (e) {
    console.error('[koha] catalogue search failed:', e.message);
    return res.status(502).json({ code: 'KOHA_UNAVAILABLE', message: 'The library catalogue is not answering right now.' });
  }
}

module.exports = { getCirculationSummary, getCollectionSummary, searchCatalogue };
