// services/assistant/engine.js
// Free, offline library assistant. No LLM, no API key, no per-message cost.
//
//  1. Live-data intents ("how many people are inside?") are answered from the existing
//     /api/library endpoints with the signed-in user's token (read-only).
//  2. Collection / monthly-usage questions are answered from the library's monthly report
//     (GET /api/reports/monthly, fetched once per session).
//  3. Everything else is matched against the library FAQ with BM25 keyword ranking.
//  4. If nothing matches confidently, it says so and offers related questions + who to contact
//     (A1 US-12: "says when it cannot answer rather than guessing").

import libraryService from '../libraryService'
import { getReport } from '../../hooks/useMonthlyReport'
import { FAQ, LIBRARY_LINKS } from '../../data/libraryFaq'

const LIVE_SOURCE = 'Live gate data'

// ---------------------------------------------------------------- text helpers
const STOP = new Set(
  'a an the is are was were be been am i me my we our you your can could do does did how what where when which who whom why to of in on at for from with by and or if it its this that there here please tell know about any some get got have has had will would should may might just us let'.split(' '),
)

const SYNONYMS = {
  timing: 'timings', time: 'timings', hours: 'timings', hour: 'timings', open: 'timings', opening: 'timings', close: 'timings', closing: 'timings', closes: 'timings', opens: 'timings',
  catalog: 'catalogue', opac: 'catalogue', webopac: 'catalogue',
  xerox: 'photocopy', print: 'photocopy', printing: 'photocopy', scan: 'photocopy',
  wifi: 'wifi', internet: 'wifi', wireless: 'wifi',
  pc: 'computer', pcs: 'computer', desktop: 'computer', computers: 'computer',
  borrow: 'borrow', borrowing: 'borrow', issue: 'borrow', lend: 'borrow', loan: 'borrow', checkout: 'borrow',
  ebook: 'eresources', ebooks: 'eresources', database: 'eresources', databases: 'eresources', jstor: 'eresources', ebsco: 'eresources', proquest: 'eresources', scopus: 'eresources',
  mail: 'email', 'e-mail': 'email',
  call: 'phone', telephone: 'phone', mobile: 'phone',
  dvd: 'dvd', dvds: 'dvd', cd: 'dvd', cds: 'dvd',
  rule: 'rules', etiquette: 'rules', allowed: 'rules',
}

function stem(w) {
  if (w.length > 5 && w.endsWith('ing')) return w.slice(0, -3)
  if (w.length > 4 && w.endsWith('ies')) return w.slice(0, -3) + 'y'
  if (w.length > 4 && w.endsWith('es') && !w.endsWith('ses')) return w.slice(0, -2)
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1)
  return w
}

export function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/[\s-]+/)
    .filter((w) => w && !STOP.has(w))
    .map((w) => SYNONYMS[w] || w)
    .map(stem)
}

// ---------------------------------------------------------------- BM25 over the FAQ
const docs = FAQ.map((f) => {
  // question counted twice so it outweighs loose keywords
  const tokens = [...tokenize(f.question), ...tokenize(f.question), ...tokenize(f.keywords)]
  const tf = new Map()
  tokens.forEach((t) => tf.set(t, (tf.get(t) || 0) + 1))
  return { faq: f, tf, len: tokens.length }
})
const avgLen = docs.reduce((s, d) => s + d.len, 0) / docs.length
const df = new Map()
docs.forEach((d) => d.tf.forEach((_, t) => df.set(t, (df.get(t) || 0) + 1)))
const idf = (t) => Math.log(1 + (docs.length - (df.get(t) || 0) + 0.5) / ((df.get(t) || 0) + 0.5))

export function searchFaq(query, limit = 3) {
  const q = [...new Set(tokenize(query))]
  if (!q.length) return []
  const k1 = 1.4
  const b = 0.7
  return docs
    .map((d) => {
      let score = 0
      let hits = 0
      q.forEach((t) => {
        const f = d.tf.get(t)
        if (!f) return
        hits += 1
        score += idf(t) * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * d.len) / avgLen)))
      })
      return { faq: d.faq, score, coverage: hits / q.length }
    })
    .filter((r) => r.score > 0)
    .sort((a, b2) => b2.score - a.score)
    .slice(0, limit)
}

// ---------------------------------------------------------------- report helpers
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
const monthLabel = (ym) => {
  const [y, m] = ym.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
}
const fmt = (n, d = 0) => (n == null || Number.isNaN(n) ? '—' : Number(n).toLocaleString('en-IN', { maximumFractionDigits: d, minimumFractionDigits: 0 }))
const lastOf = (report) => report.months.length - 1
const seriesByKey = (report, group, key) => report[group].find((s) => s.key === key)?.values || []

function pickMonthIndex(report, text) {
  const t = text.toLowerCase()
  const lastIndex = lastOf(report)
  if (/last month|previous month/.test(t)) return lastIndex
  const m = MONTHS.findIndex((name) => t.includes(name) || new RegExp(`\\b${name.slice(0, 3)}\\b`).test(t))
  if (m === -1) return lastIndex
  const yearMatch = t.match(/\b(20\d{2})\b/)
  for (let i = lastIndex; i >= 0; i -= 1) {
    const [y, mm] = report.months[i].split('-').map(Number)
    if (mm - 1 === m && (!yearMatch || y === Number(yearMatch[1]))) return i
  }
  return lastIndex
}

// ---------------------------------------------------------------- intents
const reply = (text, extra = {}) => ({ text, source: extra.source, suggestions: extra.suggestions, kind: extra.kind || 'answer' })

const isLiveCount = (t) =>
  /(how many|number of|count|how busy|how crowded|crowd|occupancy|occupied|inside|right now|currently|at the moment)/.test(t) &&
  /(people|students|person|users|inside|in the library|library now|right now|currently|occupancy|crowd|busy|seats?)/.test(t) &&
  !/(book|books|volume|title|collection|month|last month|per day)/.test(t)

const INTENTS = [
  {
    id: 'greeting',
    test: (t) => /^(hi|hello|hey|hii+|good (morning|afternoon|evening)|namaste)\b/.test(t) && t.split(' ').length <= 4,
    run: () =>
      reply('Hello! I can answer questions about library **rules, timings, borrowing and e-resources**, and show **live footfall** and **monthly usage** numbers. What would you like to know?', {
        kind: 'greeting',
      }),
  },
  {
    id: 'thanks',
    test: (t) => /^(thanks|thank you|thx|ty|great|cool|ok|okay)\b/.test(t) && t.split(' ').length <= 4,
    run: () => reply('You’re welcome! Anything else?', { kind: 'smalltalk' }),
  },
  {
    id: 'help',
    test: (t) => /^(help|what can you do|what do you know|options|menu)\b/.test(t),
    run: () =>
      reply(
        'Here’s what I can help with:\n- **Live numbers** — people inside now, today’s entries, peak hour, batches inside\n- **Monthly report** — users per day, unique visitors, items issued, collection size, books by subject\n- **Library FAQs** — timings, borrowing limits, registration, e-resources, facilities and rules',
        { kind: 'help' },
      ),
  },
  {
    id: 'live-peak',
    test: (t) => /(peak|busiest|rush)/.test(t) && /(hour|time|today|now)/.test(t) && !/month|day of the week|weekday/.test(t),
    run: async () => {
      const p = await libraryService.getPeakHour()
      if (!p || !p.peak_count) return reply('There isn’t enough data yet today to name a peak hour.', { source: LIVE_SOURCE })
      return reply(`Today’s busiest hour so far is **${p.peak_time || `${p.peak_hour}:00`}**, with **${fmt(p.peak_count)} entries**.`, {
        source: LIVE_SOURCE,
      })
    },
  },
  {
    id: 'live-batches',
    test: (t) => /(batch|programme|program|cohort|course)/.test(t) && /(inside|now|currently|right now|live|present)/.test(t),
    run: async () => {
      const rows = await libraryService.getBatchLiveCount()
      if (!Array.isArray(rows) || !rows.length) return reply('No one is checked in right now, so there’s no batch breakdown.', { source: LIVE_SOURCE })
      const top = rows.slice(0, 6).map((r) => `- **${r.batch || r.batch_name || r.department || 'Other'}** — ${fmt(r.total_count ?? r.count)}`)
      return reply(`Batches in the library right now:\n${top.join('\n')}`, { source: LIVE_SOURCE })
    },
  },
  {
    id: 'live-count',
    test: (t) => isLiveCount(t) || /(today'?s? (footfall|entries|visitors)|footfall today|entries today|visitors today|how many (came|visited|entered) today)/.test(t),
    run: async () => {
      const d = await libraryService.getLiveOccupancy()
      const at = d.last_updated ? new Date(d.last_updated).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : null
      return reply(
        `**${fmt(d.currently_active)}** people are in the library right now.\n- Entries today: **${fmt(d.total_sessions)}** (${fmt(d.unique_visitors)} unique visitors)\n- Average stay today: **${fmt(Number(d.avg_duration_minutes))} min**`,
        { source: `${LIVE_SOURCE}${at ? ` · updated ${at}` : ''}` },
      )
    },
  },
  {
    id: 'collection-subject',
    needsReport: true,
    test: (t, report) =>
      /(book|books|titles?|volumes?|collection)/.test(t) && !!report && report.subjects.some((s) => t.includes(s.label.toLowerCase().split(/[ ,&]/)[0])),
    run: (t, report) => {
      const lastIndex = lastOf(report)
      const s = report.subjects.find((x) => t.includes(x.label.toLowerCase().split(/[ ,&]/)[0]))
      return reply(`The library has **${fmt(s.values[lastIndex])}** books in **${s.classNo} · ${s.label}** (Dewey class), as of ${monthLabel(report.months[lastIndex])}.`, {
        source: 'Monthly library report',
      })
    },
  },
  {
    id: 'collection',
    test: (t) =>
      !/(borrow|can (i|a|we|students?|faculty|staff)|loan|issue|lend|take home|reserve)/.test(t) &&
      (/(how many|total|number of|size of|count).*(books|volumes|titles|collection|journals|magazines|newspapers|dvds?|project reports)/.test(t) || /(collection size|total books)/.test(t)),
    needsReport: true,
    run: (t, report) => {
      const lastIndex = lastOf(report)
      const v = (k) => fmt(seriesByKey(report, 'collection', k)[lastIndex])
      return reply(
        `As of **${monthLabel(report.months[lastIndex])}** the collection has:\n- **${v('titles')} titles** (${v('volumes')} volumes / copies)\n- ${v('journals')} journals, ${v('magazines')} magazines, ${v('newspapers')} newspapers\n- ${v('cd_dvdrom_s')} CD/DVD-ROMs and ${v('project_reports')} project reports`,
        { source: 'Monthly library report' },
      )
    },
  },
  {
    id: 'monthly-usage',
    test: (t) =>
      /(footfall|users|visitors|usage|issued|returned|unique|per day|daily average|faculty|students?)/.test(t) &&
      (/(month|last month|monthly|per day|average)/.test(t) || MONTHS.some((m) => t.includes(m))),
    needsReport: true,
    run: (t, report) => {
      const i = pickMonthIndex(report, t)
      const u = (k, d = 0) => fmt(seriesByKey(report, 'usage', k)[i], d)
      return reply(
        `**${monthLabel(report.months[i])}** at a glance:\n- Users per day: **${u('users_per_day')}** (students ${u('students_per_day')}, faculty ${u('faculty_per_day', 1)}, staff ${u('staff_per_day', 1)})\n- Unique users in the month: **${u('unique_users_during_the_month')}** (${u('unique_students_during_the_month')} students, ${u('unique_faculty_during_the_month')} faculty)\n- Items issued per day: **${u('library_items_issued_per_day', 1)}**, returned per day: ${u('library_items_returned_per_day', 1)}\n- Students staying 3+ hours a day: ${u('students_spending_more_than_3_hour_per_day')}`,
        { source: 'Monthly library report' },
      )
    },
  },
  {
    id: 'book-search',
    test: (t) =>
      !/how (do|can|to)|where/.test(t) &&
      !/\b(computers?|wifi|wi-fi|internet|dvds?|newspapers?|magazines?|databases?|e-?resources?|journals?|visitors?|parents?|bags?|printers?|photocopy|xerox|lab|rooms?|seats?)\b/.test(t) &&
      (/(do you have|does the library have|is there a copy|search for|looking for|find (the )?book|availability of)/.test(t) || /^(is|are) .+ (available|in stock|issued|on the shelf)$/.test(t)),
    run: () =>
      reply(
        `I can’t look up individual titles yet (catalogue access is still being set up). Search the library catalogue at ${LIBRARY_LINKS.opac} — it shows whether copies are on the shelf or issued.`,
        { source: 'Library catalogue (Koha OPAC)' },
      ),
  },
]

// ---------------------------------------------------------------- main entry
export async function answer(question) {
  const raw = String(question || '').trim()
  if (!raw) return reply('Type a question and I’ll do my best to help.')
  const t = raw.toLowerCase().replace(/[?!.]+$/g, '')

  // The monthly report is loaded once per session (shared cache); questions still work without it
  const report = await getReport().catch(() => null)
  const intent = INTENTS.find((i) => i.test(t, report))
  if (intent) {
    if (intent.needsReport && !report) {
      return reply('I couldn’t load the monthly report just now. Please try again in a minute, or open **Monthly report** in the sidebar.', { kind: 'error' })
    }
    try {
      return await intent.run(t, report)
    } catch (err) {
      return reply(
        `I couldn’t fetch the live numbers just now (${err.message || 'server not responding'}). Please try again in a minute — or open **Live now** in the sidebar.`,
        { kind: 'error' },
      )
    }
  }

  const results = searchFaq(raw, 4)
  const best = results[0]
  const confident = best && (best.score >= 2.2 || (best.score >= 1.2 && best.coverage >= 0.5))
  if (confident) {
    const related = results
      .slice(1)
      .filter((r) => r.score >= best.score * 0.45)
      .map((r) => r.faq.question)
    return { text: best.faq.answer, source: `Library FAQ · ${best.faq.category}`, suggestions: related, kind: 'answer', matched: best.faq.question }
  }

  return {
    kind: 'fallback',
    text: `I’m not sure about that one, and I’d rather not guess. You can ask the library team at ${LIBRARY_LINKS.email} or call ${LIBRARY_LINKS.phone}.`,
    suggestions: results.length ? results.slice(0, 3).map((r) => r.faq.question) : ['What are the library timings?', 'How many books can a student borrow?', 'How many people are in the library right now?'],
  }
}
