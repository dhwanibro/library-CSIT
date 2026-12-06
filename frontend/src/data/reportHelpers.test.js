import { test, expect } from 'vitest'
import { lastIndex, seriesOf, pctChange, monthLabel, fmt } from './reportHelpers'

const r = {
  months: ['2026-01', '2026-02'],
  usage: [{ key: 'users_per_day', label: 'Users per day', values: [10, null] }],
  collection: [],
  subjects: [],
}

test('seriesOf / lastIndex are pure', () => {
  expect(lastIndex(r)).toBe(1)
  expect(lastIndex(null)).toBe(-1)
  expect(seriesOf(r, 'usage', 'users_per_day')).toEqual([10, null])
  expect(seriesOf(r, 'usage', 'missing')).toEqual([])
  expect(seriesOf(null, 'usage', 'users_per_day')).toEqual([])
})

test('pctChange guards', () => {
  expect(pctChange(15, 10)).toBe(50)
  expect(pctChange(1, 0)).toBeNull()
  expect(pctChange(null, 3)).toBeNull()
})

test('monthLabel and fmt', () => {
  expect(monthLabel('2026-02')).toMatch(/Feb/)
  expect(fmt(null)).toBe('—')
  expect(fmt(1234.567, 1)).toBe('1,234.6')
})
