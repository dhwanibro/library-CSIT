// controllers/reportController.js — GET /api/reports/monthly
const { QueryTypes } = require('sequelize');
const sequelize = require('../config/database');

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

/**
 * Returns exactly the shape of the old bundled monthlyReport.json:
 * { source, months, collection:[{key,label,values}], subjects:[{classNo,label,values}],
 *   usage:[{key,label,values}], as_of }
 */
async function getMonthlyReport(req, res) {
  const { from, to } = req.query;
  if ((from !== undefined && !MONTH_RE.test(from)) || (to !== undefined && !MONTH_RE.test(to))) {
    return res.status(400).json({ code: 'BAD_REQUEST', message: 'from and to must be YYYY-MM' });
  }
  if (from && to && from > to) {
    return res.status(400).json({ code: 'BAD_REQUEST', message: 'from must be on or before to' });
  }
  try {
    const where = [];
    const replacements = {};
    if (from) {
      where.push('month >= :from');
      replacements.from = from;
    }
    if (to) {
      where.push('month <= :to');
      replacements.to = to;
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const select = (sql) => sequelize.query(sql, { type: QueryTypes.SELECT, replacements });

    const [meta] = await select('SELECT source FROM monthly_report_meta WHERE id = 1');
    const monthsWhere = ['value IS NOT NULL', ...where].join(' AND ');
    const months = (await select(`SELECT DISTINCT month FROM monthly_report_values WHERE ${monthsWhere} ORDER BY month`))
      .map((r) => r.month);
    const series = await select('SELECT group_name, series_key, label, class_no FROM monthly_report_series ORDER BY group_name, sort_order');
    const values = await select(`SELECT group_name, series_key, month, value FROM monthly_report_values ${whereSql}`);

    const index = new Map(months.map((m, i) => [m, i]));
    const byKey = new Map();
    values.forEach((v) => {
      const i = index.get(v.month);
      if (i === undefined) return;
      const k = `${v.group_name}|${v.series_key}`;
      if (!byKey.has(k)) byKey.set(k, new Array(months.length).fill(null));
      byKey.get(k)[i] = v.value;
    });

    const out = { source: meta ? meta.source : null, months, collection: [], subjects: [], usage: [] };
    series.forEach((s) => {
      const vals = byKey.get(`${s.group_name}|${s.series_key}`) || new Array(months.length).fill(null);
      if (s.group_name === 'subjects') out.subjects.push({ classNo: s.class_no, label: s.label, values: vals });
      else out[s.group_name].push({ key: s.series_key, label: s.label, values: vals });
    });
    out.as_of = new Date().toISOString();
    return res.json(out);
  } catch (error) {
    console.error('[reports] monthly report failed:', error);
    return res.status(500).json({ code: 'SERVER_ERROR', message: 'Failed to load the monthly report' });
  }
}

module.exports = { getMonthlyReport };
