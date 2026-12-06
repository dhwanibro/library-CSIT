// scripts/import-monthly-report.js — loads the monthly report JSON into PostgreSQL (upsert).
//   npm run import:monthly-report            (uses db/seed/monthlyReport.json)
//   node scripts/import-monthly-report.js <file.json>
const fs = require('fs');
const path = require('path');

const GROUPS = ['collection', 'subjects', 'usage'];

async function importMonthlyReport(json, sequelize) {
  const { months } = json;
  if (!Array.isArray(months)) throw new Error('report JSON has no months array');
  let series = 0;
  let values = 0;
  await sequelize.transaction(async (transaction) => {
    await sequelize.query(
      `INSERT INTO monthly_report_meta (id, source) VALUES (1, :source)
       ON CONFLICT (id) DO UPDATE SET source = EXCLUDED.source`,
      { replacements: { source: json.source || null }, transaction },
    );
    for (const group of GROUPS) {
      const list = json[group] || [];
      for (let i = 0; i < list.length; i += 1) {
        const s = list[i];
        const key = group === 'subjects' ? s.classNo : s.key;
        // eslint-disable-next-line no-await-in-loop
        await sequelize.query(
          `INSERT INTO monthly_report_series (group_name, series_key, label, class_no, sort_order)
           VALUES (:group, :key, :label, :classNo, :order)
           ON CONFLICT (group_name, series_key) DO UPDATE
             SET label = EXCLUDED.label, class_no = EXCLUDED.class_no, sort_order = EXCLUDED.sort_order`,
          { replacements: { group, key, label: s.label, classNo: s.classNo || null, order: i }, transaction },
        );
        series += 1;
        const rows = months.map((month, j) => ({ month, value: s.values[j] ?? null }));
        // eslint-disable-next-line no-await-in-loop
        await sequelize.query(
          `INSERT INTO monthly_report_values (group_name, series_key, month, value)
           SELECT :group, :key, r.month, r.value
             FROM jsonb_to_recordset(CAST(:rows AS jsonb)) AS r(month text, value numeric)
           ON CONFLICT (group_name, series_key, month) DO UPDATE SET value = EXCLUDED.value`,
          { replacements: { group, key, rows: JSON.stringify(rows) }, transaction },
        );
        values += rows.length;
      }
    }
  });
  return { series, values };
}

module.exports = { importMonthlyReport };

if (require.main === module) {
  require('dotenv').config({ path: path.join(__dirname, '../.env') });
  const file = process.argv[2] || path.join(__dirname, '../db/seed/monthlyReport.json');
  const sequelize = require('../config/database');
  importMonthlyReport(JSON.parse(fs.readFileSync(file, 'utf8')), sequelize)
    .then(({ series, values }) => {
      console.log(`series: ${series}`);
      console.log(`values: ${values}`);
      return sequelize.close();
    })
    .catch((err) => {
      console.error('Import failed:', err.message);
      process.exit(1);
    });
}
