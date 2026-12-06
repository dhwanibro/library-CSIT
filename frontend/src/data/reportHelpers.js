// Pure helpers for the monthly report. The report itself comes from GET /api/reports/monthly
// (see hooks/useMonthlyReport.js); it has the shape
// { source, months: ['YYYY-MM', …], collection|usage: [{key,label,values}], subjects: [{classNo,label,values}] }.

/** Index of the latest month, or -1 when there is no report. */
export const lastIndex = (report) => (report && Array.isArray(report.months) ? report.months.length - 1 : -1)

/** Values of one series (aligned with report.months), or [] when missing. */
export const seriesOf = (report, group, key) => {
  if (!report || !Array.isArray(report[group])) return []
  const s = report[group].find((x) => x.key === key || x.classNo === key)
  return s ? s.values : []
}

/** Index of the same month one year earlier, or -1. */
export const sameMonthLastYear = (report, i) => {
  const m = report?.months?.[i]
  if (!m) return -1
  return report.months.indexOf(`${Number(m.slice(0, 4)) - 1}${m.slice(4)}`)
}

export const monthLabel = (ym, opts = { month: 'short', year: 'numeric' }) => {
  if (!ym) return ''
  const [y, m] = ym.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('en-IN', opts)
}

export const fmt = (n, digits = 0) =>
  n == null || Number.isNaN(Number(n)) ? '—' : Number(n).toLocaleString('en-IN', { maximumFractionDigits: digits })

export const pctChange = (a, b) => (a == null || b == null || b === 0 ? null : ((a - b) / b) * 100)
