// demo/simulator.js
// Generates realistic, repeatable sample footfall for demos when the real gate data isn't connected.
// Daily volumes follow the library's own monthly report (users per day for that month), with
// weekday and hour-of-day patterns. Everything is deterministic per date, so a page refresh shows
// the same history while "today" keeps moving with the clock. All people are fictional.

import report from '../data/monthlyReport.json'

export const CAPACITY = 430
export const DEMO_DATA_NOTE = 'Sample data for demonstration — not real library records'

// ---------------------------------------------------------------- seeded random
function mulberry32(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const hash = (s) => [...String(s)].reduce((h, c) => (Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0), 2166136261)

// ---------------------------------------------------------------- fictional population
const FIRST_F = ['Aanya', 'Diya', 'Ishita', 'Kavya', 'Meera', 'Nandini', 'Riya', 'Saanvi', 'Tara', 'Zoya', 'Ananya', 'Aditi', 'Pooja', 'Sneha', 'Mira', 'Radhika', 'Shreya', 'Tanvi', 'Isha', 'Gauri']
const FIRST_M = ['Aarav', 'Arjun', 'Dev', 'Ishaan', 'Kabir', 'Rohan', 'Vihaan', 'Aditya', 'Kunal', 'Nikhil', 'Pranav', 'Rahul', 'Siddharth', 'Varun', 'Yash', 'Aryan', 'Krish', 'Neel', 'Omkar', 'Tejas']
const LAST = ['Sharma', 'Mehta', 'Iyer', 'Nair', 'Kulkarni', 'Desai', 'Joshi', 'Patil', 'Reddy', 'Kapoor', 'Malhotra', 'Bose', 'Ghosh', 'Shah', 'Rao', 'Menon', 'Chatterjee', 'Gupta', 'Verma', 'Agarwal', 'Pillai', 'Bhatt', 'Sinha', 'Khanna']

export const BATCHES = [
  { batch: 'UGLE2023', dept: 'Undergraduate Programme 2023', share: 0.2, prefix: 'U23' },
  { batch: 'UGLE2024', dept: 'Undergraduate Programme 2024', share: 0.23, prefix: 'U24' },
  { batch: 'UGLE2025', dept: 'Undergraduate Programme 2025', share: 0.22, prefix: 'U25' },
  { batch: 'UGLE2026', dept: 'Undergraduate Programme 2026', share: 0.16, prefix: 'U26' },
  { batch: 'PGB2025', dept: 'MBA 2025', share: 0.07, prefix: 'P25' },
  { batch: 'PGB2026', dept: 'MBA 2026', share: 0.07, prefix: 'P26' },
  { batch: 'Faculty', dept: 'Faculty', share: 0.03, prefix: 'FAC' },
  { batch: 'Staff', dept: 'Staff', share: 0.02, prefix: 'STF' },
]

const POPULATION = (() => {
  const rnd = mulberry32(20261124)
  const N = 2600
  const people = []
  let idx = 0
  BATCHES.forEach((b) => {
    const n = Math.round(N * b.share)
    for (let i = 0; i < n; i += 1) {
      const female = rnd() < 0.52
      const first = (female ? FIRST_F : FIRST_M)[Math.floor(rnd() * 20)]
      const last = LAST[Math.floor(rnd() * LAST.length)]
      idx += 1
      people.push({
        code: `${b.prefix}${String(1000 + i).slice(1)}${String(idx % 10)}`,
        name: `${first} ${last}`,
        batch: b.batch,
        dept: b.dept,
        gender: female ? 'Female' : 'Male',
        // a few heavy users, many occasional ones
        weight: Math.pow(rnd(), 2.2) + 0.05,
      })
    }
  })
  // cumulative weights for sampling
  let acc = 0
  const cum = people.map((p) => (acc += p.weight))
  return { people, cum, total: acc }
})()

function pickPerson(r) {
  const target = r * POPULATION.total
  let lo = 0
  let hi = POPULATION.cum.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (POPULATION.cum[mid] < target) lo = mid + 1
    else hi = mid
  }
  return lo
}

// ---------------------------------------------------------------- daily volume
const toISO = (d) => {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}
export const todayISO = () => toISO(new Date())
export const parseISO = (s) => {
  const [y, m, d] = String(s).slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d)
}

const usersPerDay = report.usage.find((u) => u.key === 'users_per_day').values
function monthlyUsersPerDay(y, m) {
  // use that month in the report, otherwise the same month in the latest year that has it
  for (let yy = y; yy >= y - 4; yy -= 1) {
    const i = report.months.indexOf(`${yy}-${String(m).padStart(2, '0')}`)
    if (i >= 0 && usersPerDay[i] != null) return usersPerDay[i]
  }
  return 600
}

const DOW_FACTOR = [0.72, 1.07, 1.1, 1.06, 1.02, 0.93, 0.78] // Sun..Sat
// arrivals per opening hour (9 AM → 12 AM); index = hour
const HOUR_WEIGHT = { 9: 4, 10: 8, 11: 10, 12: 7, 13: 6, 14: 8, 15: 9, 16: 8, 17: 7, 18: 5, 19: 6, 20: 7, 21: 6, 22: 4, 23: 2, 0: 0.4 }
const HOURS = Object.keys(HOUR_WEIGHT).map(Number)
const HOUR_CUM = (() => {
  let a = 0
  return HOURS.map((h) => (a += HOUR_WEIGHT[h]))
})()
const CLOSE_MIN = 25 * 60 // 1:00 AM next day, in minutes from the day's midnight

// ---------------------------------------------------------------- day generation (cached)
const dayCache = new Map()

function generateDay(iso) {
  if (dayCache.has(iso)) return dayCache.get(iso)
  const d = parseISO(iso)
  const rnd = mulberry32(hash(iso))
  const base = monthlyUsersPerDay(d.getFullYear(), d.getMonth() + 1)
  const n = Math.max(0, Math.round(base * DOW_FACTOR[d.getDay()] * (0.9 + rnd() * 0.2) * 1.12))
  const person = new Uint16Array(n)
  const entry = new Uint16Array(n) // minutes after midnight
  const dur = new Uint16Array(n)
  for (let i = 0; i < n; i += 1) {
    person[i] = pickPerson(rnd())
    const r = rnd() * HOUR_CUM[HOUR_CUM.length - 1]
    const hi = HOUR_CUM.findIndex((c) => c >= r)
    const hour = HOURS[hi]
    const start = (hour === 0 ? 24 : hour) * 60 + Math.floor(rnd() * 60)
    const u = rnd()
    let len
    if (u < 0.33) len = 20 + rnd() * 40
    else if (u < 0.68) len = 60 + rnd() * 60
    else if (u < 0.87) len = 120 + rnd() * 60
    else if (u < 0.95) len = 180 + rnd() * 60
    else len = 240 + rnd() * 180
    entry[i] = start
    dur[i] = Math.max(5, Math.min(Math.round(len), CLOSE_MIN - start))
  }
  const day = { iso, n, person, entry, dur }
  dayCache.set(iso, day)
  return day
}

/**
 * Sessions for one date, as plain objects. For today, only sessions that have started,
 * with live durations for people still inside.
 */
export function sessionsFor(iso, { batch, gender } = {}) {
  const today = todayISO()
  if (iso > today) return []
  const day = generateDay(iso)
  const now = new Date()
  const nowMin = iso === today ? now.getHours() * 60 + now.getMinutes() : Infinity
  const out = []
  for (let i = 0; i < day.n; i += 1) {
    const p = POPULATION.people[day.person[i]]
    if (batch && batch !== 'all' && p.batch !== batch) continue
    if (gender && gender !== 'all' && p.gender !== gender) continue
    const start = day.entry[i]
    if (start > nowMin) continue
    const end = start + day.dur[i]
    const active = end > nowMin
    const minutes = active ? nowMin - start : day.dur[i]
    out.push({ p, start, end, active, minutes })
  }
  return out
}

export function datesBetween(startISO, endISO) {
  const out = []
  const end = parseISO(endISO)
  const today = parseISO(todayISO())
  const last = end > today ? today : end
  for (let d = parseISO(startISO); d <= last; d.setDate(d.getDate() + 1)) out.push(toISO(d))
  return out
}

export const minuteToDate = (iso, min) => {
  const d = parseISO(iso)
  d.setMinutes(min)
  return d
}

export const people = POPULATION.people
