// controllers/library/databaseAccess.js — daily database/site access counts typed in by staff
const { select, sequelize, fail } = require('./common');

// GET /api/library/database-access?date= | ?startDate&endDate | ?month&year
async function getDatabaseAccess(req, res) {
  try {
    const { date, startDate, endDate, month, year } = req.query;
    if (date) {
      const [row] = await select(
        'SELECT access_count FROM database_access WHERE access_date = CAST(:date AS date)',
        { date },
      );
      return res.json({ date, access_count: row ? row.access_count : 0 });
    }
    let rows;
    if (startDate && endDate) {
      rows = await select(
        `SELECT access_date, access_count FROM database_access
          WHERE access_date BETWEEN CAST(:startDate AS date) AND CAST(:endDate AS date)
          ORDER BY access_date`,
        { startDate, endDate },
      );
    } else if (month && year) {
      rows = await select(
        `SELECT access_date, access_count FROM database_access
          WHERE extract(year FROM access_date) = :year AND extract(month FROM access_date) = :month
          ORDER BY access_date`,
        { year: Number(year), month: Number(month) },
      );
    } else {
      return res.status(400).json({
        code: 'BAD_REQUEST',
        message: 'Please provide date, startDate/endDate, or month/year parameters',
      });
    }
    return res.json({ data: rows, total: rows.reduce((sum, r) => sum + (r.access_count || 0), 0) });
  } catch (error) {
    return fail(res, 'Failed to fetch database access', error);
  }
}

// POST /api/library/database-access { date, access_count } — create or replace
async function saveDatabaseAccess(req, res) {
  try {
    const { date, access_count: count } = req.body || {};
    if (!date || count === undefined) {
      return res.status(400).json({ code: 'BAD_REQUEST', message: 'Date and access_count are required' });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) {
      return res.status(400).json({ code: 'BAD_REQUEST', message: 'date must be YYYY-MM-DD' });
    }
    if (!Number.isInteger(count) || count < 0) {
      return res.status(400).json({ code: 'BAD_REQUEST', message: 'access_count must be a non-negative integer' });
    }
    await sequelize.query(
      `INSERT INTO database_access (access_date, access_count)
       VALUES (CAST(:date AS date), :count)
       ON CONFLICT (access_date) DO UPDATE SET access_count = EXCLUDED.access_count`,
      { replacements: { date, count } },
    );
    return res.json({ message: 'Database access count saved successfully', date, access_count: count });
  } catch (error) {
    return fail(res, 'Failed to save database access', error);
  }
}

module.exports = { getDatabaseAccess, saveDatabaseAccess };
