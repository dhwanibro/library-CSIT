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
// plain function (not vi.fn) so a deliberately rejected promise isn't reported by the mock tracker
let reportImpl = async () => report
vi.mock('../../hooks/useMonthlyReport', () => ({ getReport: () => reportImpl() }))

const { answer } = await import('./engine')

beforeEach(() => {
  reportImpl = async () => report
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
