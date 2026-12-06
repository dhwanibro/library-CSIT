// middleware/validateQuery.js — rejects malformed query parameters on library GET routes with
// 400 {code:'BAD_REQUEST'} instead of letting them reach SQL and fail as a 500.
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const BATCH_RE = /^[\w\s\-./()]+$/;

function isRealDate(value) {
  if (!DATE_RE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

const isIntIn = (value, min, max) => /^\d+$/.test(String(value)) && Number(value) >= min && Number(value) <= max;

function problem(q) {
  for (const key of ['date', 'startDate', 'endDate', 'compareStartDate', 'compareEndDate']) {
    if (q[key] !== undefined && (typeof q[key] !== 'string' || !isRealDate(q[key]))) {
      return `${key} must be a real date in YYYY-MM-DD format`;
    }
  }
  if (q.startDate && q.endDate && q.startDate > q.endDate) return 'startDate must be on or before endDate';
  if (q.limit !== undefined && !isIntIn(q.limit, 1, 100)) return 'limit must be a whole number from 1 to 100';
  if (q.year !== undefined && !isIntIn(q.year, 2000, 2100)) return 'year must be between 2000 and 2100';
  if (q.month !== undefined && !isIntIn(q.month, 1, 12)) return 'month must be between 1 and 12';
  if (q.gender !== undefined && !['all', 'Male', 'Female'].includes(q.gender)) return 'gender must be all, Male or Female';
  if (q.batch !== undefined && (typeof q.batch !== 'string' || q.batch.length > 50 || !BATCH_RE.test(q.batch))) {
    return 'batch is not valid';
  }
  if (q.filterType !== undefined && !['day', 'week', 'month', 'year', 'custom'].includes(q.filterType)) {
    return 'filterType is not valid';
  }
  return null;
}

function validateLibraryQuery(req, res, next) {
  // Older pages send empty or "undefined" for unused filters; treat them as absent.
  Object.keys(req.query || {}).forEach((k) => {
    if (['', 'undefined', 'null'].includes(req.query[k])) delete req.query[k];
  });
  const message = problem(req.query || {});
  if (message) return res.status(400).json({ code: 'BAD_REQUEST', message });
  return next();
}

module.exports = { validateLibraryQuery, isRealDate };
