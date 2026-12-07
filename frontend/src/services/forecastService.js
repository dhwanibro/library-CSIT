// services/forecastService.js — footfall forecasts (GET /api/forecast/…)
import axios from 'axios'
import { API_BASE_URL, getAuthHeaders } from '../config/api'

const message = (err, fallback) => err.response?.data?.message || err.message || fallback

class ForecastService {
  /** → { status, today, history_days, history_from, message, method, accuracy, days:[{date, weekday, expected_visitors, low, high, expected_entries, likely_closed, based_on}] } */
  async getDaily(days = 14) {
    try {
      const resp = await axios.get(`${API_BASE_URL}/forecast/daily?days=${days}`, { headers: getAuthHeaders() })
      return resp.data
    } catch (err) {
      throw new Error(message(err, 'Failed to load the forecast'))
    }
  }

  /** → { status, date, weekday, based_on_dates, capacity, message, hours:[{hour, hour_label, expected_inside, low, high, expected_entries, percent_of_capacity}], peak, quietest } */
  async getHourly(date) {
    try {
      const resp = await axios.get(`${API_BASE_URL}/forecast/hourly${date ? `?date=${encodeURIComponent(date)}` : ''}`, { headers: getAuthHeaders() })
      return resp.data
    } catch (err) {
      throw new Error(message(err, 'Failed to load the hourly forecast'))
    }
  }
}

export const forecastService = new ForecastService()
export default forecastService
