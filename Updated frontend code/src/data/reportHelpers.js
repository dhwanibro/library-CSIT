import report from './monthlyReport.json'

export { report }

export const LAST = report.months.length - 1

export const monthLabel = (ym, opts = { month: 'short', year: 'numeric' }) => {
  const [y, m] = ym.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('en-IN', opts)
}

export const series = (group, key) => report[group].find((s) => s.key === key)?.values || []

export const fmt = (n, digits = 0) =>
  n == null || Number.isNaN(Number(n)) ? '—' : Number(n).toLocaleString('en-IN', { maximumFractionDigits: digits })

export const pctChange = (a, b) => (a == null || b == null || b === 0 ? null : ((a - b) / b) * 100)
