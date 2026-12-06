// services/reportService.js — the library's monthly report, served by the API from PostgreSQL
import axios from 'axios'
import { API_BASE_URL, getAuthHeaders } from '../config/api'

class ReportService {
  /** GET /api/reports/monthly?from=YYYY-MM&to=YYYY-MM → { source, months, collection, subjects, usage, as_of } */
  async getMonthlyReport({ from, to } = {}) {
    try {
      const params = new URLSearchParams(Object.entries({ from, to }).filter(([, v]) => v))
      const qs = params.toString()
      const resp = await axios.get(`${API_BASE_URL}/reports/monthly${qs ? `?${qs}` : ''}`, { headers: getAuthHeaders() })
      return resp.data
    } catch (err) {
      console.error('getMonthlyReport error', err)
      throw new Error(err.response?.data?.message || err.message || 'Failed to load the monthly report')
    }
  }
}

export const reportService = new ReportService()
export default reportService
