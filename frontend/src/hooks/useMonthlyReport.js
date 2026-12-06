// hooks/useMonthlyReport.js — the monthly report, fetched once per session and shared by
// Overview, the Monthly report page and the assistant.
import { useCallback, useEffect, useState } from 'react'
import reportService from '../services/reportService'

let cache = null // the report once loaded
let inflight = null // the pending request, shared by every caller
const listeners = new Set()

/** Fetches the report (or returns the cached one). Pass { force: true } to reload. */
export function getReport({ force = false } = {}) {
  if (cache && !force) return Promise.resolve(cache)
  if (!inflight || force) {
    inflight = reportService
      .getMonthlyReport()
      .then((r) => {
        cache = r
        listeners.forEach((fn) => fn())
        return r
      })
      .finally(() => {
        inflight = null
      })
  }
  return inflight
}

export function useMonthlyReport() {
  const [state, setState] = useState({ report: cache, loading: !cache, error: null })

  const load = useCallback((force = false) => {
    setState((s) => ({ ...s, loading: true, error: null }))
    getReport({ force })
      .then((report) => setState({ report, loading: false, error: null }))
      .catch((error) => setState((s) => ({ ...s, loading: false, error })))
  }, [])

  useEffect(() => {
    const onChange = () => setState({ report: cache, loading: false, error: null })
    listeners.add(onChange)
    if (!cache) load()
    return () => listeners.delete(onChange)
  }, [load])

  const reload = useCallback(() => load(true), [load])
  return { ...state, reload }
}
