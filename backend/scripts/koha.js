#!/usr/bin/env node
// scripts/koha.js — check and run the Koha connection by hand.
//
//   npm run koha:check                 test every Koha setting and say what works (writes nothing)
//   npm run koha:sync                  one sync now: today, yesterday and the collection size
//   npm run koha:backfill -- --days 30 circulation for the last 30 days (max 400)
//
// Reads backend/.env. Never prints passwords, secrets or session ids.
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const { kohaConfig } = require('../services/koha/config');
const { KohaClient, parseCirculation, parseCollection } = require('../services/koha/client');
const { syncKoha, istDaysBefore } = require('../services/koha/sync');
const { istDateString } = require('../utils/istDate');

const ok = (m) => console.log(`  ✅ ${m}`);
const bad = (m) => console.log(`  ❌ ${m}`);
const skip = (m) => console.log(`  ⏭️  ${m}`);

async function check(cfg) {
  console.log('Koha settings');
  console.log(`  staff URL: ${cfg.staffUrl || '(not set)'}`);
  console.log(`  OPAC URL:  ${cfg.opacUrl || '(not set)'}`);
  console.log(`  reports:   ${cfg.reportAccess ? `${cfg.reportAccess === 'staff' ? 'staff login' : 'public OPAC reports'}` : '(not configured)'}`);
  console.log(`  REST API:  ${cfg.apiAuth ? (cfg.apiAuth === 'oauth' ? 'OAuth2 client' : 'Basic auth with the staff login') : '(not configured)'}`);
  console.log('\nChecks');
  const client = new KohaClient(cfg);
  let failures = 0;
  const run = async (label, enabled, fn) => {
    if (!enabled) return skip(`${label}: not configured`);
    try {
      ok(`${label}: ${await fn()}`);
    } catch (e) {
      failures += 1;
      bad(`${label}: ${e.message}`);
    }
  };
  await run('circulation report', cfg.circulationConfigured, async () => {
    const c = parseCirculation(await client.runReport(cfg.circulationReportId, [istDateString()]));
    return `today ${c.issued} issued, ${c.returned} returned, ${c.renewed} renewed`;
  });
  await run('collection report', cfg.collectionConfigured, async () => {
    const c = parseCollection(await client.runReport(cfg.collectionReportId));
    return `${c.titles} titles, ${c.items} items, ${c.on_loan} on loan`;
  });
  await run('catalogue search', cfg.searchConfigured, async () => {
    const r = await client.searchCatalogue('the', 3);
    return r.length ? `found e.g. "${r[0].title}"${r[0].items_total === null ? ' (copy availability not readable)' : ''}` : 'works, but "the" matched nothing';
  });
  return failures;
}

async function main() {
  const [cmd = 'check', ...rest] = process.argv.slice(2);
  const cfg = kohaConfig();

  if (cmd === 'check') {
    const failures = await check(cfg);
    process.exitCode = failures ? 1 : 0;
    return;
  }

  const sequelize = require('../config/database');
  try {
    let days;
    if (cmd === 'backfill') {
      const i = rest.indexOf('--days');
      const n = Number(i >= 0 ? rest[i + 1] : NaN);
      if (!Number.isInteger(n) || n < 1 || n > 400) throw new Error('use: npm run koha:backfill -- --days <1-400>');
      days = Array.from({ length: n }, (_, k) => istDaysBefore(k));
    } else if (cmd !== 'sync') {
      throw new Error(`unknown command "${cmd}" (use check, sync or backfill)`);
    }
    const r = await syncKoha({ sequelize, cfg, client: new KohaClient(cfg), days });
    r.days.forEach((d) => console.log(`  ${d.day}: ${d.issued} issued, ${d.returned} returned, ${d.renewed} renewed`));
    if (r.collection) console.log(`  collection: ${r.collection.titles} titles, ${r.collection.items} items, ${r.collection.on_loan} on loan`);
    if (r.ok) console.log('✅ Koha sync done');
    else {
      console.error(`❌ ${r.error}`);
      process.exitCode = 1;
    }
  } catch (e) {
    console.error(`❌ ${e.message}`);
    process.exitCode = 1;
  } finally {
    await sequelize.close();
  }
}

main();
