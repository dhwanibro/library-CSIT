// services/assistantService.js — the optional Gemini fallback (POST /api/assistant/ask).
// The API holds the key; the browser never sees it.
import axios from 'axios'
import { API_BASE_URL, getAuthHeaders } from '../config/api'

class AssistantService {
  /** → { ai: boolean, model } */
  async status() {
    const resp = await axios.get(`${API_BASE_URL}/assistant/status`, { headers: getAuthHeaders() })
    return resp.data
  }

  /**
   * @param {string} question
   * @param {{faq?: {question:string, answer:string}[], contact?: string}} context
   * @returns {Promise<{answer:string, model:string}>} throws an Error with .code (AI_NOT_CONFIGURED, AI_BUSY, …)
   */
  async ask(question, { faq = [], contact = '' } = {}) {
    try {
      const resp = await axios.post(`${API_BASE_URL}/assistant/ask`, { question, faq, contact }, { headers: getAuthHeaders() })
      return resp.data
    } catch (err) {
      const e = new Error(err.response?.data?.message || err.message || 'The AI assistant is not answering')
      e.code = err.response?.data?.code || 'AI_UNAVAILABLE'
      throw e
    }
  }
}

export const assistantService = new AssistantService()
export default assistantService
