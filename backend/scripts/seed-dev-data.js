// scripts/seed-dev-data.js — deterministic sample gate data for LOCAL DEVELOPMENT ONLY.
//   npm run seed:dev                 (60 days, 600 people, seed 42)
// Replaces everything in the library tables (not users/roles). Refuses to run in production.
// Sessions are built by the same SQL functions the real sync job uses.
const path = require('path');

const BATCHES = [
  ['UGLE2023', 0.2], ['UGLE2024', 0.22], ['UGLE2025', 0.22], ['UGLE2026', 0.16],
  ['PGB2025', 0.07], ['PGB2026', 0.07], ['Faculty', 0.04], ['Staff', 0.02],
];
const FIRST = ['Aanya', 'Arjun', 'Diya', 'Kabir', 'Ishita', 'Rohan', 'Meera', 'Vihaan', 'Saanvi', 'Aditya',
  'Tara', 'Nikhil', 'Riya', 'Pranav', 'Kavya', 'Yash', 'Zoya', 'Dev', 'Ananya', 'Krish'];
const LAST = ['Sharma', 'Mehta', 'Iyer', 'Nair', 'Kulkarni', 'Desai', 'Joshi', 'Patil', 'Reddy', 'Kapoor',
  'Bose', 'Shah', 'Rao', 'Menon', 'Gupta', 'Verma'];
// arrivals by hour (peaks mid-afternoon)
const HOUR_WEIGHTS = { 9: 4, 10: 7, 11: 9, 12: 9, 13: 10, 14: 12, 15: 11, 16: 10, 17: 8, 18: 7, 19: 6, 20: 6, 21: 5, 22: 3, 23: 2 };

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pad = (n) => String(n).padStart(2, '0');
// IST wall-clock parts of a Date
function istParts(date) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(date).map((x) => [x.type, x.value]),
  );
  return { y: +p.year, m: +p.month, d: +p.day, hh: +p.hour, mm: +p.minute };
}
// 'YYYY-MM-DD HH:MM:00' for (IST day `base` + dayOffset) at `minutes` after midnight
function stamp(base, dayOffset, minutes) {
  const dt = new Date(Date.UTC(base.y, base.m - 1, base.d + dayOffset, 0, minutes));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())} ${pad(dt.getUTCHours())}:${pad(dt.getUTCMinutes())}:00`;
}

function pick(rnd, weighted) {
  const total = weighted.reduce((a, [, w]) => a + w, 0);
  let r = rnd() * total;
  for (const [v, w] of weighted) {
    r -= w;
    if (r <= 0) return v;
  }
  return weighted[weighted.length - 1][0];
}

async function bulkInsert(sequelize, table, rows) {
  for (let i = 0; i < rows.length; i += 2000) {
    // eslint-disable-next-line no-await-in-loop
    await sequelize.query(
      `INSERT INTO ${table} (department_name, employee_code, person_name, device_id, device_name, log_date)
       SELECT r.dept, r.code, r.name, r.dev_id, r.dev_name, r.log_date
         FROM jsonb_to_recordset(CAST(:rows AS jsonb))
              AS r(dept text, code text, name text, dev_id int, dev_name text, log_date timestamp)
       ON CONFLICT (employee_code, log_date) DO NOTHING`,
      { replacements: { rows: JSON.stringify(rows.slice(i, i + 2000)) } },
    );
  }
}

async function seedDevData({ sequelize, days = 60, people = 600, seed = 42, now = new Date() } = {}) {
  if (process.env.NODE_ENV === 'production') throw new Error('seed-dev-data refuses to run with NODE_ENV=production');
  const rnd = mulberry32(seed);
  const today = istParts(now);
  const nowStamp = stamp(today, 0, today.hh * 60 + today.mm);

  await sequelize.query('TRUNCATE library_sessions, library_entry_logs, library_exit_logs, library_master RESTART IDENTITY CASCADE');

  // people
  const persons = [];
  for (let i = 0; i < people; i += 1) {
    const batch = pick(rnd, BATCHES);
    const female = rnd() < 0.52;
    const name = `${FIRST[Math.floor(rnd() * FIRST.length)]} ${LAST[Math.floor(rnd() * LAST.length)]}`;
    persons.push({
      employee_id: 100000 + i,
      code: `DEV${String(i + 1).padStart(4, '0')}`,
      name,
      batch,
      gender: female ? 'Female' : 'Male',
      weight: rnd() ** 2 + 0.05, // a few regulars, many occasional visitors
    });
  }
  await sequelize.query(
    `INSERT INTO library_master (employee_id, student_no, employee_name, employee_code, batch, gender, status, company_name)
     SELECT r.employee_id, r.code, r.name, r.code, r.batch, r.gender, 'Active', 'FLAME University'
       FROM jsonb_to_recordset(CAST(:rows AS jsonb))
            AS r(employee_id int, code text, name text, batch text, gender text)`,
    { replacements: { rows: JSON.stringify(persons) } },
  );
  const weighted = persons.map((p) => [p, p.weight]);
  const hours = Object.entries(HOUR_WEIGHTS).map(([h, w]) => [Number(h), w]);

  const entries = [];
  const exits = [];
  const log = (p, at, device) => ({ dept: p.batch, code: p.code, name: p.name, dev_id: device[0], dev_name: device[1], log_date: at });
  for (let offset = -(days - 1); offset <= 0; offset += 1) {
    const dow = new Date(Date.UTC(today.y, today.m - 1, today.d + offset)).getUTCDay();
    const visits = Math.round(people * 0.55 * (dow === 0 ? 0.45 : dow === 6 ? 0.75 : 1) * (0.85 + rnd() * 0.3));
    for (let v = 0; v < visits; v += 1) {
      const p = pick(rnd, weighted);
      const start = pick(rnd, hours) * 60 + Math.floor(rnd() * 60);
      const stay = 20 + Math.floor(rnd() ** 1.6 * 340); // 20–360 minutes, mostly short
      const inAt = stamp(today, offset, start);
      if (inAt > nowStamp) continue; // not happened yet
      const device = rnd() < 0.5 ? [1, 'Library IN-1'] : [2, 'Library IN-2'];
      entries.push(log(p, inAt, device));
      const outAt = stamp(today, offset, start + stay);
      const r = rnd();
      if (outAt > nowStamp) continue; // still inside
      if (r < 0.05) {
        // came back without tapping out: re-entry later the same day closes the first visit
        const back = start + stay + 15;
        const backAt = stamp(today, offset, back);
        if (backAt <= nowStamp && back < 24 * 60) entries.push(log(p, backAt, [1, 'Library IN-1']));
        continue;
      }
      if (r < 0.08) continue; // forgot to tap out → auto-closed as anomaly at 02:00
      exits.push(log(p, outAt, [3, 'Library OUT']));
    }
  }
  await bulkInsert(sequelize, 'library_entry_logs', entries);
  await bulkInsert(sequelize, 'library_exit_logs', exits);
  await sequelize.query('SELECT * FROM compute_library_sessions()');
  await sequelize.query('SELECT auto_close_library_sessions()');
  const [counts] = await sequelize.query(
    `SELECT (SELECT COUNT(*) FROM library_master) AS people,
            (SELECT COUNT(*) FROM library_entry_logs) AS entries,
            (SELECT COUNT(*) FROM library_exit_logs) AS exits,
            (SELECT COUNT(*) FROM library_sessions) AS sessions`,
    { type: 'SELECT' },
  );
  return counts;
}

module.exports = { seedDevData };

if (require.main === module) {
  require('dotenv').config({ path: path.join(__dirname, '../.env') });
  const sequelize = require('../config/database');
  seedDevData({ sequelize })
    .then((c) => {
      console.log(`people: ${c.people}, entries: ${c.entries}, exits: ${c.exits}, sessions: ${c.sessions}`);
      return sequelize.close();
    })
    .catch((err) => {
      console.error('Seeding failed:', err.message);
      process.exit(1);
    });
}
