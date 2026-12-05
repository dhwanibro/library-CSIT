// demo/mockApi.js — answers every /api route the dashboard uses, from the simulator.
import * as XLSX from 'xlsx'
import { sessionsFor, datesBetween, todayISO, parseISO, minuteToDate, CAPACITY, BATCHES, DEMO_DATA_NOTE } from './simulator'

const round2 = (n) => Math.round(n * 100) / 100
const avg = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0)
const hourLabel = (h, withMinutes = false) => {
  const suffix = h >= 12 && h < 24 ? 'PM' : 'AM'
  const hh = h % 12 === 0 ? 12 : h % 12
  return withMinutes ? `${hh}:00 ${suffix}` : `${hh} ${suffix}`
}
const fmtTime = (d) => d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

const DURATION_BUCKETS = [
  ['< 1 hour', 0, 60],
  ['1-2 hours', 60, 120],
  ['2-3 hours', 120, 180],
  ['3-4 hours', 180, 240],
  ['4-5 hours', 240, 300],
  ['5-6 hours', 300, 360],
  ['> 6 hours', 360, Infinity],
]

// ---------------------------------------------------------------- range helpers
function rangeFrom(q) {
  const today = todayISO()
  if (q.date) return [q.date, q.date]
  const start = q.startDate || today
  const end = q.endDate || q.startDate || today
  return [start, end]
}

function collect(q) {
  const [s, e] = rangeFrom(q)
  return datesBetween(s, e).map((iso) => ({ iso, rows: sessionsFor(iso, q) }))
}

function summarise(rows) {
  const unique = new Set(rows.map((r) => r.p.code))
  const durations = rows.map((r) => r.minutes)
  const male = new Set(rows.filter((r) => r.p.gender === 'Male').map((r) => r.p.code)).size
  const female = new Set(rows.filter((r) => r.p.gender === 'Female').map((r) => r.p.code)).size
  return {
    unique_visitors: unique.size,
    total_sessions: rows.length,
    avg_duration_minutes: round2(avg(durations)),
    total_hours_minutes: durations.reduce((a, b) => a + b, 0),
    max_duration_minutes: durations.length ? Math.max(...durations) : 0,
    male_count: male,
    female_count: female,
  }
}

// ---------------------------------------------------------------- today / live
function today() {
  const iso = todayISO()
  const rows = sessionsFor(iso)
  const active = rows.filter((r) => r.active)
  return { iso, rows, active }
}

function liveOccupancy() {
  const { iso, rows, active } = today()
  const s = summarise(rows)
  return {
    currently_active: active.length,
    total_sessions: s.total_sessions,
    unique_visitors: s.unique_visitors,
    avg_duration_minutes: s.avg_duration_minutes.toFixed(2),
    max_duration_minutes: s.max_duration_minutes,
    visit_date: iso,
    last_updated: new Date().toISOString(),
    demo: true,
  }
}

function hourlyEntriesToday() {
  const { iso, rows } = today()
  const map = new Map()
  rows.forEach((r) => {
    const h = Math.floor(r.start / 60) % 24
    map.set(h, (map.get(h) || 0) + 1)
  })
  return [...map.entries()].sort((a, b) => ((a[0] + 15) % 24) - ((b[0] + 15) % 24)).map(([hour, entry_count]) => ({ hour, entry_count, date: iso, hour_label: hourLabel(hour) }))
}

function peakHourToday() {
  const rows = hourlyEntriesToday()
  if (!rows.length) return { peak_hour: 0, peak_count: 0, peak_time: 'N/A', message: 'No data available yet' }
  const best = rows.reduce((a, b) => (b.entry_count > a.entry_count ? b : a))
  return { peak_hour: best.hour, peak_count: best.entry_count, peak_time: hourLabel(best.hour, true) }
}

function activeSessions() {
  const { iso, active } = today()
  return active
    .sort((a, b) => b.start - a.start)
    .map((r, i) => {
      const t = minuteToDate(iso, r.start)
      return {
        id: i + 1,
        employee_code: r.p.code,
        person_name: r.p.name,
        department_name: r.p.dept,
        entry_time: t.toISOString(),
        entry_time_formatted: fmtTime(t),
        entry_device_name: r.p.code.charCodeAt(4) % 2 ? 'Library IN-1' : 'Library IN-2',
        minutes_in_library: r.minutes,
        batch: r.p.batch,
        gender: r.p.gender,
      }
    })
}

function batchLiveCount() {
  const { active } = today()
  const map = new Map()
  active.forEach((r) => {
    const m = map.get(r.p.batch) || { batch: r.p.batch, total_count: 0, male_count: 0, female_count: 0 }
    m.total_count += 1
    if (r.p.gender === 'Male') m.male_count += 1
    else m.female_count += 1
    map.set(r.p.batch, m)
  })
  return [...map.values()].sort((a, b) => b.total_count - a.total_count).map((m) => ({ ...m, percentage: round2((m.total_count * 100) / Math.max(1, active.length)) }))
}

function durationDistribution(list) {
  const total = list.length || 1
  return DURATION_BUCKETS.map(([label, lo, hi], i) => {
    const count = list.filter((r) => r.minutes >= lo && r.minutes < hi).length
    return { duration_bucket: label, student_count: count, count, percentage: round2((count * 100) / total), bucket_order: i + 1, total_minutes: list.filter((r) => r.minutes >= lo && r.minutes < hi).reduce((a, r) => a + r.minutes, 0) }
  })
}

function genderDistribution() {
  const { active } = today()
  const total = active.length || 1
  return ['Male', 'Female'].map((g) => {
    const count = active.filter((r) => r.p.gender === g).length
    return { gender: g, count, percentage: round2((count * 100) / total) }
  })
}

function currentHour() {
  const { rows } = today()
  const h = new Date().getHours()
  return { current_hour_count: rows.filter((r) => Math.floor(r.start / 60) === h).length, current_hour: h, hour_label: hourLabel(h, true) }
}

function durationStatistics() {
  const { active } = today()
  if (!active.length) return { avg_duration_formatted: '0.0', most_common_duration: 'N/A', max_duration_formatted: '0.0', total_tracked: 0 }
  const mins = active.map((r) => r.minutes)
  const a = avg(mins)
  const mx = Math.max(...mins)
  const f = (m) => `${Math.floor(m / 60)}.${String(Math.round(((m % 60) * 100) / 60)).padStart(2, '0')}`
  const dist = durationDistribution(active).sort((x, y) => y.student_count - x.student_count)
  return { avg_duration_formatted: f(a), avg_duration_minutes: round2(a), most_common_duration: dist[0].duration_bucket, max_duration_minutes: mx, max_duration_formatted: f(mx), total_tracked: active.length }
}

function dashboardSummary() {
  const o = liveOccupancy()
  const p = peakHourToday()
  const g = genderDistribution()
  return {
    live_count: o.currently_active,
    unique_visitors: o.unique_visitors,
    total_sessions: o.total_sessions,
    avg_duration_minutes: o.avg_duration_minutes,
    current_hour_count: currentHour().current_hour_count,
    peak_count: p.peak_count,
    peak_time: p.peak_time,
    male_count: g[0].count,
    female_count: g[1].count,
    last_updated: new Date().toISOString(),
  }
}

// ---------------------------------------------------------------- historical
function footfallFiltered(q) {
  return collect(q).map(({ iso, rows }) => ({ date: iso, ...summarise(rows) }))
}

function footfallSummary(q) {
  return summarise(collect(q).flatMap((d) => d.rows))
}

function hourlyPattern(q) {
  const iso = q.date || todayISO()
  const rows = sessionsFor(iso, q)
  const out = []
  for (const h of [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0]) {
    const entries = rows.filter((r) => Math.floor(r.start / 60) % 24 === h).length
    const exits = rows.filter((r) => !r.active && Math.floor(r.end / 60) % 24 === h).length
    out.push({ hour: h, hour_label: hourLabel(h), entries, exits, entry_count: entries, exit_count: exits })
  }
  return out
}

function topUsers(q) {
  const map = new Map()
  collect(q).forEach(({ rows }) =>
    rows.forEach((r) => {
      const m = map.get(r.p.code) || { employee_code: r.p.code, name: r.p.name, roll_no: r.p.code, batch: r.p.batch, gender: r.p.gender, total_visits: 0, total_duration_minutes: 0 }
      m.total_visits += 1
      m.total_duration_minutes += r.minutes
      map.set(r.p.code, m)
    }),
  )
  return [...map.values()]
    .sort((a, b) => b.total_duration_minutes - a.total_duration_minutes)
    .slice(0, Number(q.limit) || 10)
    .map((m) => ({ ...m, duration: `${Math.floor(m.total_duration_minutes / 60)}h ${m.total_duration_minutes % 60}m`, avg_duration_per_visit: round2(m.total_duration_minutes / m.total_visits) }))
}

function byBatch(rows) {
  const map = new Map()
  rows.forEach((r) => {
    const m = map.get(r.p.batch) || { batch: r.p.batch, rows: [] }
    m.rows.push(r)
    map.set(r.p.batch, m)
  })
  return map
}

function batchDistribution(q) {
  const rows = collect(q).flatMap((d) => d.rows)
  const total = rows.length || 1
  return [...byBatch(rows).values()]
    .map(({ batch, rows: rs }) => ({
      batch,
      session_count: rs.length,
      unique_students: new Set(rs.map((r) => r.p.code)).size,
      percentage: round2((rs.length * 100) / total),
      avg_duration_minutes: round2(avg(rs.map((r) => r.minutes))),
      male_count: rs.filter((r) => r.p.gender === 'Male').length,
      female_count: rs.filter((r) => r.p.gender === 'Female').length,
    }))
    .sort((a, b) => b.session_count - a.session_count)
}

function batchComparison(q) {
  const cur = byBatch(collect({ startDate: q.startDate, endDate: q.endDate }).flatMap((d) => d.rows))
  const prev = byBatch(collect({ startDate: q.compareStartDate, endDate: q.compareEndDate }).flatMap((d) => d.rows))
  return BATCHES.map(({ batch }) => {
    const c = cur.get(batch)?.rows || []
    const p = prev.get(batch)?.rows || []
    return {
      batch,
      current_count: c.length,
      previous_count: p.length,
      current_unique: new Set(c.map((r) => r.p.code)).size,
      previous_unique: new Set(p.map((r) => r.p.code)).size,
      current_avg_duration: round2(avg(c.map((r) => r.minutes))),
      previous_avg_duration: round2(avg(p.map((r) => r.minutes))),
    }
  }).sort((a, b) => b.current_count - a.current_count)
}

function weeklyPattern(q) {
  const days = collect(q)
  const out = []
  for (let dn = 0; dn < 7; dn += 1) {
    const rows = days.filter((d) => parseISO(d.iso).getDay() === dn).flatMap((d) => d.rows)
    if (!rows.length) continue
    out.push({ day_name: DAY_NAMES[dn], day_num: dn + 1, unique_visitors: new Set(rows.map((r) => r.p.code)).size, total_sessions: rows.length, avg_duration_minutes: round2(avg(rows.map((r) => r.minutes))) })
  }
  return out
}

function monthlyTrend(q) {
  let start
  let end
  if (q.startDate && q.endDate) {
    start = q.startDate
    end = q.endDate
  } else {
    const y = Number(q.year) || new Date().getFullYear()
    start = `${y}-01-01`
    end = `${y}-12-31`
  }
  const byMonth = new Map()
  datesBetween(start, end).forEach((iso) => {
    const key = iso.slice(0, 7)
    const rows = sessionsFor(iso, q)
    const m = byMonth.get(key) || { codes: new Set(), sessions: 0, minutes: 0 }
    rows.forEach((r) => {
      m.codes.add(r.p.code)
      m.minutes += r.minutes
    })
    m.sessions += rows.length
    byMonth.set(key, m)
  })
  return [...byMonth.entries()].map(([key, m]) => {
    const [y, mo] = key.split('-').map(Number)
    return { year: y, month: mo, month_name: MONTH_NAMES[mo - 1], unique_visitors: m.codes.size, total_sessions: m.sessions, avg_duration_minutes: round2(m.sessions ? m.minutes / m.sessions : 0), total_hours_minutes: m.minutes }
  })
}

function occupancyRate(q) {
  const rows = collect(q).flatMap((d) => d.rows)
  const out = []
  for (const h of [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0]) {
    const users = new Set(rows.filter((r) => Math.floor(r.start / 60) % 24 === h).map((r) => r.p.code)).size
    if (users) out.push({ hour: h, unique_users: users, occupancy_rate: round2((users * 100) / CAPACITY) })
  }
  return out
}

function peakDay(q) {
  const days = collect(q)
  if (!days.length) return { day_name: 'N/A', total_sessions: 0, unique_visitors: 0, message: 'No data available' }
  const best = days.reduce((a, b) => (b.rows.length > a.rows.length ? b : a))
  return { date: best.iso, day_name: DAY_NAMES[parseISO(best.iso).getDay()], total_sessions: best.rows.length, unique_visitors: new Set(best.rows.map((r) => r.p.code)).size }
}

function capacityUtilization(q) {
  const days = collect(q)
  const occ = []
  days.forEach(({ rows }) => {
    for (let m = 9 * 60; m < 25 * 60; m += 30) {
      const n = rows.filter((r) => r.start <= m && r.end > m).length
      if (n) occ.push(n)
    }
  })
  if (!occ.length) return { peak_occupancy: 0, avg_occupancy: 0, peak_utilization_percent: 0, avg_utilization_percent: 0, total_capacity: CAPACITY, message: 'No data available' }
  const peak = Math.max(...occ)
  const a = avg(occ)
  return { peak_occupancy: peak, avg_occupancy: round2(a), peak_utilization_percent: round2((peak * 100) / CAPACITY), avg_utilization_percent: round2((a * 100) / CAPACITY), total_capacity: CAPACITY }
}

// database access counts: seeded sample values, edits kept in memory for the session
const dbAccessEdits = new Map()
function dbAccessFor(iso) {
  if (dbAccessEdits.has(iso)) return dbAccessEdits.get(iso)
  if (iso > todayISO()) return 0
  const d = parseISO(iso)
  const seed = [...iso].reduce((a, c) => a + c.charCodeAt(0), 0)
  return d.getDay() === 0 ? 40 + (seed % 30) : 120 + ((seed * 37) % 90)
}
function databaseAccess(q) {
  if (q.date) return { date: q.date, access_count: dbAccessFor(q.date) }
  let start = q.startDate
  let end = q.endDate
  if (q.month && q.year) {
    const m = String(q.month).padStart(2, '0')
    start = `${q.year}-${m}-01`
    end = `${q.year}-${m}-${new Date(Number(q.year), Number(q.month), 0).getDate()}`
  }
  if (!start || !end) return { status: 400, body: { message: 'Please provide date, startDate/endDate, or month/year parameters' } }
  const data = datesBetween(start, end).map((iso) => ({ access_date: iso, access_count: dbAccessFor(iso) }))
  return { data, total: data.reduce((a, r) => a + r.access_count, 0) }
}

// ---------------------------------------------------------------- reports (downloads)
function excelReport(q, summaryOnly) {
  const wb = XLSX.utils.book_new()
  const daily = footfallFiltered(q)
  const info = [[DEMO_DATA_NOTE], [`Period: ${rangeFrom(q).join(' to ')}`], []]
  const s = XLSX.utils.aoa_to_sheet([...info, ['Date', 'Unique visitors', 'Sessions', 'Avg duration (min)', 'Male', 'Female'], ...daily.map((d) => [d.date, d.unique_visitors, d.total_sessions, d.avg_duration_minutes, d.male_count, d.female_count])])
  XLSX.utils.book_append_sheet(wb, s, 'Daily footfall')
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(batchDistribution(q)), 'By batch')
  if (!summaryOnly) XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(topUsers({ ...q, limit: 50 })), 'Top users')
  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' })
  return new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
}

function simplePdf(lines) {
  // minimal one-page PDF, enough for a demo download
  const esc = (t) => t.replace(/[()\\]/g, (c) => `\\${c}`)
  const text = lines.map((l, i) => `BT /F1 ${i === 0 ? 16 : 11} Tf 50 ${780 - i * 22} Td (${esc(l)}) Tj ET`).join('\n')
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${text.length} >>\nstream\n${text}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]
  let pdf = '%PDF-1.4\n'
  const offsets = []
  objs.forEach((o, i) => {
    offsets.push(pdf.length)
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`
  })
  const xref = pdf.length
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`
  return new Blob([pdf], { type: 'application/pdf' })
}

function pdfReport(q) {
  const s = footfallSummary(q)
  const [a, b] = rangeFrom(q)
  return simplePdf([
    'FLAME Library Analytics - Footfall report (demo)',
    DEMO_DATA_NOTE,
    `Period: ${a} to ${b}`,
    `Unique visitors: ${s.unique_visitors}`,
    `Total sessions: ${s.total_sessions}`,
    `Average stay: ${s.avg_duration_minutes} min`,
    ...batchDistribution(q).map((r) => `${r.batch}: ${r.session_count} sessions, ${r.unique_students} people`),
  ])
}

// ---------------------------------------------------------------- auth
const DEMO_HOURS = 8
function demoSession(email) {
  const clean = String(email || 'demo@flame.edu.in').trim().toLowerCase()
  const name = clean.split('@')[0].replace(/[._]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
  return {
    message: 'success',
    token: 'demo-token',
    expiresAt: Math.floor(Date.now() / 1000) + DEMO_HOURS * 3600,
    user: { id: 1, username: name || 'Demo User', email: clean, role: 'admin' },
  }
}

function auth(path, body) {
  switch (path) {
    case 'login':
      if (!body?.password) return { status: 400, body: { message: 'Enter your password.' } }
      return { body: demoSession(body.email) }
    case 'refresh':
      return { body: demoSession(JSON.parse(localStorage.getItem('user') || '{}').email) }
    case 'logout':
      return { body: { message: 'Logged out' } }
    case 'google': {
      const s = demoSession('demo@flame.edu.in')
      return { body: { url: `#/login?token=${s.token}&expiresAt=${s.expiresAt}&user=${encodeURIComponent(JSON.stringify(s.user))}` } }
    }
    case 'forgot-password':
      return { body: { message: 'Demo: use code DEMO12', userId: 1 } }
    case 'verify-reset-code':
      return { body: { message: 'proceed_to_reset', resetToken: 'demo' } }
    case 'reset-password':
      return { body: { message: 'Password updated' } }
    case 'create-account':
      return { status: 201, body: { message: 'Account created (demo — nothing was saved)' } }
    case 'profile':
      return { body: { user: JSON.parse(localStorage.getItem('user') || '{}') } }
    default:
      return { body: { message: 'ok' } }
  }
}

// ---------------------------------------------------------------- router
const LIBRARY = {
  'occupancy/live': liveOccupancy,
  'batch-wise-count': batchLiveCount,
  'hourly-entries': hourlyEntriesToday,
  'duration-distribution': () => durationDistribution(today().active),
  'latest-entries': activeSessions,
  'active-sessions': activeSessions,
  'peak-hour': peakHourToday,
  'gender-distribution': genderDistribution,
  'current-hour': currentHour,
  'duration-statistics': durationStatistics,
  'dashboard-summary': dashboardSummary,
  'footfall-data': dashboardSummary,
  'footfall-filtered': footfallFiltered,
  'footfall-summary': footfallSummary,
  'hourly-pattern': hourlyPattern,
  'top-users': topUsers,
  'batch-comparison': batchComparison,
  'weekly-pattern': weeklyPattern,
  'monthly-trend': monthlyTrend,
  'duration-breakdown': (q) => durationDistribution(collect(q).flatMap((d) => d.rows)),
  'batch-distribution': batchDistribution,
  'occupancy-rate': occupancyRate,
  'peak-day': peakDay,
  'capacity-utilization': capacityUtilization,
  'generate-excel-full': (q) => ({ blob: excelReport(q, false) }),
  'generate-excel-summary': (q) => ({ blob: excelReport(q, true) }),
  'generate-pdf-visual': (q) => ({ blob: pdfReport(q) }),
  'generate-dashboard-pdf': (q) => ({ blob: pdfReport(q) }),
}

/**
 * Handles one API call. Returns { status, body } where body is JSON-able or a Blob.
 */
export function handle(method, url, body) {
  const u = new URL(url, window.location.origin)
  const path = u.pathname.replace(/^.*\/api\//, '')
  const q = Object.fromEntries(u.searchParams.entries())
  if (method === 'POST' && body && typeof body === 'object') Object.assign(q, body)

  if (path === 'health') return { status: 200, body: { api: 'ok', db: 'ok', demo: true, time: new Date().toISOString() } }
  if (path.startsWith('auth/')) {
    const r = auth(path.slice(5), body)
    return { status: r.status || 200, body: r.body }
  }
  if (path.startsWith('library/')) {
    const key = path.slice(8)
    if (key === 'database-access' && method === 'POST') {
      dbAccessEdits.set(body.date, Number(body.access_count) || 0)
      return { status: 200, body: { message: 'Database access count saved successfully', date: body.date, access_count: Number(body.access_count) || 0 } }
    }
    if (key === 'database-access') {
      const r = databaseAccess(q)
      return r.status ? r : { status: 200, body: r }
    }
    const fn = LIBRARY[key]
    if (fn) {
      const res = fn(q)
      return { status: 200, body: res && res.blob ? res.blob : res }
    }
  }
  return { status: 404, body: { code: 'NOT_FOUND', message: `No API route for ${method} /api/${path}` } }
}
