// services/peopleService.js — admin-only person lookup (GET /api/people/…)
import axios from 'axios'
import { API_BASE_URL, getAuthHeaders } from '../config/api'

function toError(err, fallback) {
  const e = new Error(err.response?.data?.message || err.message || fallback)
  e.status = err.response?.status
  return e
}

class PeopleService {
  /** → { query, total, results:[{ employee_code, name, student_no, batch, type, gender, status, last_visit, visits_30d, inside_now }] } */
  async search({ q, type, batch, limit } = {}) {
    const params = new URLSearchParams(Object.entries({ q, type: type === 'all' ? undefined : type, batch, limit }).filter(([, v]) => v))
    try {
      const resp = await axios.get(`${API_BASE_URL}/people/search?${params}`, { headers: getAuthHeaders() })
      return resp.data
    } catch (err) {
      throw toError(err, 'Search failed')
    }
  }

  /** → { person, summary, monthly:[{month, visits, hours}], recent:[{entry_time, exit_time, duration_minutes, status}] } */
  async getPerson(code) {
    try {
      const resp = await axios.get(`${API_BASE_URL}/people/${encodeURIComponent(code)}`, { headers: getAuthHeaders() })
      return resp.data
    } catch (err) {
      throw toError(err, 'Could not load this person')
    }
  }
}

export const peopleService = new PeopleService()
export default peopleService
