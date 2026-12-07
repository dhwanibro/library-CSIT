import { test, expect, vi, beforeEach } from 'vitest'

vi.mock('../libraryService', () => ({
  default: {
    getLiveOccupancy: vi.fn(async () => ({ currently_active: 42, total_sessions: 120, unique_visitors: 100, avg_duration_minutes: '75.00' })),
    getPeakHour: vi.fn(async () => ({ peak_hour: 14, peak_count: 30, peak_time: '2:00 PM' })),
    getBatchLiveCount: vi.fn(async () => [{ batch: 'UGLE2024', total_count: 12 }]),
  },
}))

const report = {
  source: 'test',
  months: ['2026-08', '2026-09'],
  collection: [
    { key: 'titles', label: 'Titles', values: [39987, 40038] },
    { key: 'volumes', label: 'Volumes', values: [55501, 55560] },
  ],
  subjects: [{ classNo: '300', label: 'Social Sciences', values: [16660, 16700] }],
  usage: [{ key: 'users_per_day', label: 'Users per day', values: [456.43, 765.7] }],
}
// Koha answers, switchable per test (default: not connected)
const NOT_CONFIGURED = { status: 'not_configured' }
let koha = {}
vi.mock('../kohaService', () => ({
  default: {
    getCirculationSummary: async () => koha.circulation ?? { ...NOT_CONFIGURED, issued: null },
    getCollectionSummary: async () => koha.collection ?? { ...NOT_CONFIGURED, titles: null },
    searchCatalogue: async (q) => {
      if (koha.searchError) throw new Error('down')
      koha.lastQuery = q
      return koha.search ?? { query: q, results: [], status: 'not_configured' }
    },
  },
}))

// Gemini via our API, switchable per test (default: not configured)
let ai = {}
vi.mock('../assistantService', () => ({
  default: {
    ask: async (question, context) => {
      ai.calls = (ai.calls || 0) + 1
      ai.last = { question, context }
      if (ai.answer) return { answer: ai.answer, model: 'gemini-test' }
      const e = new Error('off')
      e.code = ai.code || 'AI_NOT_CONFIGURED'
      throw e
    },
  },
}))

// Forecasts, switchable per test
let fc = {}
vi.mock('../forecastService', () => ({
  default: {
    getDaily: async () => fc.daily ?? { status: 'insufficient_history', message: 'Forecasts need at least 21 days of gate history; there are 1.', days: [] },
    getHourly: async (date) => {
      fc.hourlyDate = date
      return fc.hourly ?? { status: 'insufficient_history', message: 'Forecasts need at least 21 days of gate history; there are 1.', hours: [] }
    },
  },
}))

// plain function (not vi.fn) so a deliberately rejected promise isn't reported by the mock tracker
let reportImpl = async () => report
vi.mock('../../hooks/useMonthlyReport', () => ({ getReport: () => reportImpl() }))

const { answer, extractBookQuery, resetAiAvailability, forecastDate } = await import('./engine')

beforeEach(() => {
  reportImpl = async () => report
  koha = {}
  ai = {}
  fc = {}
  resetAiAvailability()
})

test('live occupancy comes from the API', async () => {
  const r = await answer('How many people are in the library right now?')
  expect(r.text).toMatch(/\*\*42\*\* people/)
  expect(r.source).toMatch(/Live gate data/)
})

test('collection and subjects come from the monthly report', async () => {
  expect((await answer('How many books does the library have?')).text).toMatch(/40,038 titles/)
  expect((await answer('books on social sciences')).text).toMatch(/16,700/)
  expect((await answer('users per day in august 2026')).text).toMatch(/August 2026/)
})

test('FAQ answers still work when the report cannot be loaded', async () => {
  reportImpl = async () => {
    throw new Error('down')
  }
  const faq = await answer('what are the library timings?')
  const books = await answer('How many books does the library have?')
  expect(faq.matched).toMatch(/timings/)
  expect(books.kind).toBe('error')
})

test('unknown questions fall back without guessing', async () => {
  expect((await answer('who won the cricket match')).kind).toBe('fallback')
})

test('circulation today: says when Koha is not connected, real figures when it is', async () => {
  expect((await answer('how many books were issued today?')).text).toMatch(/isn’t connected yet/)
  koha.circulation = { date: '2026-12-07', issued: 42, returned: 37, renewals: 5, as_of: '2026-12-07T06:30:00.000Z', status: 'ok' }
  const r = await answer('How many books were issued today?')
  expect(r.text).toMatch(/Issued: \*\*42\*\*/)
  expect(r.text).toMatch(/Renewed: \*\*5\*\*/)
  expect(r.source).toMatch(/Koha library system · updated/)
  koha.circulation = { ...koha.circulation, status: 'stale' }
  expect((await answer('returns today so far')).source).toMatch(/may be out of date/)
  // borrowing-limit questions are FAQ, not circulation
  expect((await answer('how many books can a student borrow today?')).source || '').not.toMatch(/Koha/)
})

test('collection size prefers live Koha figures when available', async () => {
  koha.collection = { titles: 41250, items: 58310, on_loan: 912, as_of: '2026-12-07T06:30:00.000Z', status: 'ok' }
  const r = await answer('How many books does the library have?')
  expect(r.text).toMatch(/41,250 titles/)
  expect(r.text).toMatch(/912/)
})

test('extracts the title or author from book questions', () => {
  expect(extractBookQuery('do you have principles of corporate finance?')).toBe('principles of corporate finance')
  expect(extractBookQuery('is the alchemist available')).toBe('the alchemist')
  expect(extractBookQuery('looking for books by damodaran')).toBe('damodaran')
  expect(extractBookQuery('do you have')).toBe('')
})

test('book search: live availability, not connected, nothing found, catalogue down', async () => {
  expect((await answer('do you have principles of corporate finance?')).text).toMatch(/can’t look up individual titles yet/)

  koha.search = {
    status: 'ok',
    results: [
      { biblio_id: 101, title: 'Principles of corporate finance', author: 'Brealey, Richard A.', year: 2020, items_total: 2, items_available: 1, opac_url: 'https://opac.example/101' },
      { biblio_id: 102, title: 'Corporate finance', author: null, year: null, items_total: 1, items_available: 0, opac_url: null },
    ],
  }
  const r = await answer('do you have principles of corporate finance?')
  expect(koha.lastQuery).toBe('principles of corporate finance')
  expect(r.text).toMatch(/\*\*Principles of corporate finance\*\* — Brealey, Richard A\. \(2020\): 1 of 2 copies on the shelf · \[open in catalogue\]\(https:\/\/opac\.example\/101\)/)
  expect(r.text).toMatch(/the only copy is issued or unavailable/)

  koha.search = { status: 'ok', results: [] }
  expect((await answer('do you have zzz qqq?')).text).toMatch(/couldn’t find \*\*zzz qqq\*\*/)

  koha.searchError = true
  expect((await answer('do you have principles of corporate finance?')).text).toMatch(/isn’t answering right now/)
})

test('Gemini answers only what the FAQ and intents cannot, with the closest FAQ entries', async () => {
  ai.answer = 'Yes, quiet group discussion is allowed in the **discussion rooms**.'
  const r = await answer('is there a quiet zone for zoom calls near the archives?')
  expect(r.kind).toBe('ai')
  expect(r.text).toBe(ai.answer)
  expect(r.source).toMatch(/Gemini AI/)
  expect(Array.isArray(ai.last.context.faq)).toBe(true)
  expect(ai.last.question).toBe('is there a quiet zone for zoom calls near the archives?')
  expect(ai.last.context.contact).toMatch(/@/)
  // FAQ and live questions never reach Gemini
  ai.calls = 0
  await answer('what are the library timings?')
  await answer('How many people are in the library right now?')
  expect(ai.calls).toBe(0)
})

test('Gemini off or failing → the usual "not sure" answer; off is remembered', async () => {
  const first = await answer('who won the cricket match')
  expect(first.kind).toBe('fallback')
  expect(ai.calls).toBe(1)
  await answer('who won the football match')
  expect(ai.calls).toBe(1) // not asked again once the API said it isn't configured
  resetAiAvailability()
  ai.code = 'AI_BUSY'
  expect((await answer('who won the hockey match')).kind).toBe('fallback')
  expect((await answer('who won the chess match')).kind).toBe('fallback')
  expect(ai.calls).toBe(3) // busy is temporary, so it keeps trying
})

test('forecastDate: today, tomorrow, the next named weekday', () => {
  // 2026-12-07 is a Monday
  expect(forecastDate('how busy later today', '2026-12-07')).toBe('2026-12-07')
  expect(forecastDate('busy tomorrow?', '2026-12-07')).toBe('2026-12-08')
  expect(forecastDate('how crowded on friday', '2026-12-07')).toBe('2026-12-11')
  expect(forecastDate('busy on monday', '2026-12-07')).toBe('2026-12-14')
  expect(forecastDate('next week', '2026-12-07')).toBeNull()
})

test('forecast questions: honest when there is no history, real figures when there is', async () => {
  const none = await answer('How busy will the library be tomorrow?')
  expect(none.text).toMatch(/can’t forecast .* yet\. Forecasts need at least 21 days/)

  fc.hourly = {
    status: 'ok', weekday: 'Tuesday', based_on_dates: ['a', 'b', 'c', 'd'], hours: [{ hour: 14 }],
    peak: { hour_label: '2 PM', expected_inside: 120, percent_of_capacity: 28 }, quietest: [{ hour_label: '9 AM' }, { hour_label: '9 PM' }],
  }
  const h = await answer('what is the best time to visit tomorrow?')
  expect(h.text).toMatch(/Busiest around \*\*2 PM\*\*: about \*\*120\*\* people inside \(28% of seats\)/)
  expect(h.text).toMatch(/Quietest daytime hours: \*\*9 AM, 9 PM\*\*/)

  fc.daily = {
    status: 'ok', accuracy: { typical_error_percent: 12 },
    days: [
      { date: '2026-12-07', expected_visitors: 400, low: 350, high: 450, likely_closed: false },
      { date: '2026-12-08', expected_visitors: null, likely_closed: null },
      { date: '2026-12-13', expected_visitors: 0, likely_closed: true },
    ],
  }
  const d = await answer('forecast for next week')
  expect(d.text).toMatch(/about \*\*400\*\* visitors \(350–450\)/)
  expect(d.text).toMatch(/not enough history/)
  expect(d.text).toMatch(/likely closed/)
  expect(d.text).toMatch(/within ±12%/)
  // past questions are not forecasts
  expect((await answer('how busy was it yesterday')).source || '').not.toMatch(/Forecast/)
})
