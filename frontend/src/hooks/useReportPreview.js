// hooks/useReportPreview.js — loads the report preview while the modal is open
import { useCallback, useEffect, useState } from 'react'
import libraryService from '../services/libraryService'

export function useReportPreview(filters, enabled) {
  const [state, setState] = useState({ data: null, loading: false, error: null })
  const key = JSON.stringify(filters || {})

  const load = useCallback(() => {
    setState((s) => ({ ...s, loading: true, error: null }))
    libraryService
      .getReportPreview(JSON.parse(key))
      .then((data) => setState({ data, loading: false, error: null }))
      .catch((error) => setState({ data: null, loading: false, error }))
  }, [key])

  useEffect(() => {
    if (enabled) load()
  }, [enabled, load])

  return { ...state, reload: load }
}
