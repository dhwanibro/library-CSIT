// controllers/peopleController.js — admin-only person lookup (students, faculty, staff).
//
//   GET /api/people/search?q=&type=&batch=&limit=  → { query, results:[…], total }
//   GET /api/people/:code?limit=                   → { person, summary, monthly, recent }
//
// Only what the library needs is returned: name, IDs, batch, gender, status and visits. Home,
// family, phone, date of birth and photo stay in the database. Every search and view is audited.
const { QueryTypes } = require('sequelize');
const sequelize = require('../config/database');

const select = (sql, replacements = {}) => sequelize.query(sql, { type: QueryTypes.SELECT, replacements });

// Same grouping the reports use
const TYPE_SQL = `CASE WHEN m.batch ~* '^(UG|PG|PHD|MSC)' OR m.batch = 'FUSIP' THEN 'student'
                       WHEN m.batch IN ('FACULTY', 'Visiting Faculty', 'Faculty') THEN 'faculty'
                       ELSE 'staff' END`;
const TYPES = ['student', 'faculty', 'staff'];
// Inside now = an open visit whose library day hasn't closed yet (02:00). An open visit from an
// earlier day is a missing exit punch, even if the auto-close job hasn't marked it yet.
const isOpen = (alias) => `(${alias}session_status = 'active' AND library_closing_time(${alias}entry_time) > LOCALTIMESTAMP)`;
const shownStatus = `CASE WHEN session_status = 'active' AND NOT ${isOpen('')} THEN 'anomaly' ELSE session_status END`;
const CODE_RE = /^[\w\-./]{1,100}$/;
const BATCH_RE = /^[\w\s\-./()]{1,50}$/;
const likeEscape = (s) => s.replace(/[\\%_]/g, (c) => `\\${c}`);
const iso = (d) => (d ? new Date(d).toISOString() : null);
const num = (v, digits = 0) => (v === null || v === undefined ? 0 : Number(Number(v).toFixed(digits)));

function fail(res, label, error) {
  console.error(`[people] ${label}:`, error);
  return res.status(500).json({ code: 'SERVER_ERROR', message: label });
}

async function audit(req, action, target) {
  try {
    await sequelize.query(
      'INSERT INTO people_lookup_audit (user_id, user_email, action, target) VALUES (:userId, :email, :action, :target)',
      {
        replacements: {
          userId: Number.isInteger(Number(req.user?.userId)) ? Number(req.user.userId) : null,
          email: req.user?.email || null,
          action,
          target: String(target).slice(0, 200),
        },
      },
    );
  } catch (e) {
    console.error('[people] audit write failed:', e.message); // never block the lookup on the audit
  }
}

async function searchPeople(req, res) {
  const q = typeof req.query.q === 'string' ? req.query.q.replace(/\s+/g, ' ').trim() : '';
  const { type, batch } = req.query;
  const limit = req.query.limit ? Number(req.query.limit) : 25;

  if (q && (q.length < 2 || q.length > 100)) return res.status(400).json({ code: 'BAD_REQUEST', message: 'q must be 2 to 100 characters' });
  if (!q && !batch) return res.status(400).json({ code: 'BAD_REQUEST', message: 'Enter a name or ID (q), or choose a batch' });
  if (type !== undefined && type !== 'all' && !TYPES.includes(type)) {
    return res.status(400).json({ code: 'BAD_REQUEST', message: 'type must be all, student, faculty or staff' });
  }
  if (batch !== undefined && (typeof batch !== 'string' || !BATCH_RE.test(batch))) {
    return res.status(400).json({ code: 'BAD_REQUEST', message: 'batch is not valid' });
  }

  const where = [];
  const replacements = { limit };
  if (q) {
    // Every word must match the name, or the whole text must match an ID or email
    const words = q.split(' ').slice(0, 5);
    const nameConds = words.map((w, i) => {
      replacements[`w${i}`] = `%${likeEscape(w)}%`;
      return `m.employee_name ILIKE :w${i}`;
    });
    replacements.like = `%${likeEscape(q)}%`;
    replacements.prefix = `${likeEscape(q)}%`;
    where.push(`((${nameConds.join(' AND ')}) OR m.employee_code ILIKE :like OR m.student_no ILIKE :like OR m.email ILIKE :like)`);
  }
  if (batch) {
    where.push('m.batch = :batch');
    replacements.batch = batch;
  }
  if (type && type !== 'all') {
    where.push(`${TYPE_SQL} = :type`);
    replacements.type = type;
  }

  try {
    const rows = await select(
      `SELECT m.employee_code, m.employee_name AS name, m.student_no, m.batch, m.gender, m.status,
              ${TYPE_SQL} AS type,
              s.last_visit, COALESCE(s.visits_30d, 0) AS visits_30d, COALESCE(s.inside, false) AS inside_now,
              COUNT(*) OVER () AS total
         FROM library_master m
         LEFT JOIN LATERAL (
           SELECT MAX(ls.entry_time) AS last_visit,
                  COUNT(*) FILTER (WHERE ls.entry_time >= LOCALTIMESTAMP - interval '30 days') AS visits_30d,
                  bool_or(${isOpen('ls.')}) AS inside
             FROM library_sessions ls
            WHERE ls.employee_code = m.employee_code) s ON true
        WHERE ${where.join(' AND ')}
        ORDER BY ${q ? '(m.employee_name ILIKE :prefix OR m.employee_code ILIKE :prefix) DESC,' : ''}
                 s.last_visit DESC NULLS LAST, m.employee_name
        LIMIT :limit`,
      replacements,
    );
    await audit(req, 'search', q || `batch:${batch}`);
    return res.json({
      query: q,
      total: rows.length ? Number(rows[0].total) : 0,
      results: rows.map(({ total, last_visit: lastVisit, visits_30d: v30, ...r }) => ({
        ...r,
        last_visit: iso(lastVisit),
        visits_30d: Number(v30),
      })),
    });
  } catch (e) {
    return fail(res, 'Failed to search people', e);
  }
}

async function getPerson(req, res) {
  const { code } = req.params;
  if (!CODE_RE.test(code)) return res.status(400).json({ code: 'BAD_REQUEST', message: 'Not a valid ID' });
  const limit = req.query.limit ? Number(req.query.limit) : 30;
  try {
    const [person] = await select(
      `SELECT m.employee_code, m.employee_name AS name, m.student_no, m.batch, ${TYPE_SQL} AS type,
              m.gender, m.designation, m.status, m.email
         FROM library_master m WHERE m.employee_code = :code ORDER BY m.updated_at DESC NULLS LAST LIMIT 1`,
      { code },
    );
    if (!person) return res.status(404).json({ code: 'NOT_FOUND', message: 'No one with that ID is in the library records' });

    const [summary] = await select(
      `SELECT COUNT(*) AS total_visits,
              COALESCE(SUM(duration_minutes) FILTER (WHERE session_status = 'completed'), 0) AS total_minutes,
              AVG(duration_minutes) FILTER (WHERE session_status = 'completed') AS avg_stay_minutes,
              MIN(entry_time) AS first_visit,
              MAX(entry_time) AS last_visit,
              COUNT(*) FILTER (WHERE entry_time >= LOCALTIMESTAMP - interval '30 days') AS visits_30d,
              COALESCE(SUM(duration_minutes) FILTER (WHERE session_status = 'completed'
                       AND entry_time >= LOCALTIMESTAMP - interval '30 days'), 0) AS minutes_30d,
              MAX(entry_time) FILTER (WHERE ${isOpen('')}) AS current_entry
         FROM library_sessions WHERE employee_code = :code`,
      { code },
    );

    const monthly = await select(
      `WITH months AS (
         SELECT CAST(generate_series(date_trunc('month', CURRENT_DATE) - interval '11 months',
                                     date_trunc('month', CURRENT_DATE), interval '1 month') AS date) AS m)
       SELECT to_char(months.m, 'YYYY-MM') AS month,
              COUNT(s.id) AS visits,
              COALESCE(SUM(s.duration_minutes) FILTER (WHERE s.session_status = 'completed'), 0) AS minutes
         FROM months
         LEFT JOIN library_sessions s
           ON s.employee_code = :code
          AND s.entry_time >= months.m AND s.entry_time < months.m + interval '1 month'
        GROUP BY months.m ORDER BY months.m`,
      { code },
    );

    const recent = await select(
      `SELECT entry_time, exit_time, ${shownStatus} AS status,
              CASE WHEN ${isOpen('')} THEN minutes_between(entry_time, LOCALTIMESTAMP)
                   WHEN session_status = 'active' THEN NULL
                   ELSE duration_minutes END AS duration_minutes
         FROM library_sessions WHERE employee_code = :code
        ORDER BY entry_time DESC LIMIT :limit`,
      { code, limit },
    );

    await audit(req, 'view', code);
    return res.json({
      person,
      summary: {
        total_visits: Number(summary.total_visits),
        total_hours: num(summary.total_minutes / 60, 1),
        avg_stay_minutes: summary.avg_stay_minutes === null ? null : Math.round(Number(summary.avg_stay_minutes)),
        first_visit: iso(summary.first_visit),
        last_visit: iso(summary.last_visit),
        visits_30d: Number(summary.visits_30d),
        hours_30d: num(summary.minutes_30d / 60, 1),
        inside_now: Boolean(summary.current_entry),
        current_entry_time: iso(summary.current_entry),
      },
      monthly: monthly.map((r) => ({ month: r.month, visits: Number(r.visits), hours: num(r.minutes / 60, 1) })),
      recent: recent.map((r) => ({
        entry_time: iso(r.entry_time),
        exit_time: iso(r.exit_time),
        duration_minutes: r.duration_minutes === null ? null : Number(r.duration_minutes),
        status: r.status,
      })),
    });
  } catch (e) {
    return fail(res, 'Failed to load this person', e);
  }
}

module.exports = { searchPeople, getPerson };
