// services/kohaService.js — circulation, collection and catalogue search from Koha (via our API).
// Every response has a `status`: ok | stale | no_data | not_configured. Figures are null unless real.
import axios from 'axios'
import { API_BASE_URL, getAuthHeaders } from '../config/api'

const message = (err, fallback) => err.response?.data?.message || err.message || fallback

class KohaService {
  /** GET /api/circulation/summary?date= → { date, issued, returned, renewals, as_of, status } */
  async getCirculationSummary(date) {
    try {
      const resp = await axios.get(`${API_BASE_URL}/circulation/summary${date ? `?date=${encodeURIComponent(date)}` : ''}`, {
        headers: getAuthHeaders(),
      })
      return resp.data
    } catch (err) {
      throw new Error(message(err, 'Failed to load circulation'))
    }
  }

  /** GET /api/collection/summary → { titles, items, on_loan, as_of, status } */
  async getCollectionSummary() {
    try {
      const resp = await axios.get(`${API_BASE_URL}/collection/summary`, { headers: getAuthHeaders() })
      return resp.data
    } catch (err) {
      throw new Error(message(err, 'Failed to load the collection size'))
    }
  }

  /**
   * GET /api/catalogue/search?q= → { query, results:[{ biblio_id, title, author, year, isbn,
   * items_total, items_available, opac_url }], status }. Not connected → { status: 'not_configured', results: [] }.
   * Throws if Koha is down (502).
   */
  async searchCatalogue(q) {
    try {
      const resp = await axios.get(`${API_BASE_URL}/catalogue/search?q=${encodeURIComponent(q)}`, { headers: getAuthHeaders() })
      return resp.data
    } catch (err) {
      throw new Error(message(err, 'The library catalogue is not answering right now'))
    }
  }
}

export const kohaService = new KohaService()
export default kohaService
