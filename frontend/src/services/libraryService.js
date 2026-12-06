// services/libraryService.js
import axios from 'axios';
import { API_BASE_URL, getAuthHeaders } from '../config/api';

class LibraryService {
  /**
   * Get authentication headers from localStorage
   */
  getAuthHeaders() {
    return getAuthHeaders();
  }

  /**
   * Get live occupancy count from v_today_footfall view
   * GET /api/library/occupancy/live
   * 
   * Returns:
   * {
   *   currently_active: 42,
   *   total_sessions: 156,
   *   unique_visitors: 134,
   *   avg_duration_minutes: "125.50",
   *   max_duration_minutes: 340,
   *   visit_date: "2025-11-01",
   *   last_updated: "2025-11-01T10:30:00.000Z"
   * }
   */
  async getLiveOccupancy() {
    try {
      const resp = await axios.get(`${API_BASE_URL}/library/occupancy/live`, {
        headers: this.getAuthHeaders()
      });
      return resp.data;
    } catch (err) {
      console.error('getLiveOccupancy error', err);
      throw new Error(err.response?.data?.message || err.message || 'Failed to fetch live occupancy');
    }
  }

  /**
   * Get batch-wise live count with gender breakdown
   * GET /api/library/batch-wise-count
   */
  async getBatchLiveCount() {
    try {
      const resp = await axios.get(`${API_BASE_URL}/library/batch-wise-count`, {
        headers: this.getAuthHeaders()
      });
      return resp.data;
    } catch (err) {
      console.error('getBatchLiveCount error', err);
      throw new Error(err.response?.data?.message || err.message || 'Failed to fetch batch count');
    }
  }

  /**
   * Get hourly entry count for today
   * GET /api/library/hourly-entries
   */
  async getHourlyEntries() {
    try {
      const resp = await axios.get(`${API_BASE_URL}/library/hourly-entries`, {
        headers: this.getAuthHeaders()
      });
      return resp.data;
    } catch (err) {
      console.error('getHourlyEntries error', err);
      throw new Error(err.response?.data?.message || err.message || 'Failed to fetch hourly entries');
    }
  }

  /**
   * Get duration distribution (students by time spent)
   * GET /api/library/duration-distribution
   */
  async getDurationDistribution() {
    try {
      const resp = await axios.get(`${API_BASE_URL}/library/duration-distribution`, {
        headers: this.getAuthHeaders()
      });
      return resp.data;
    } catch (err) {
      console.error('getDurationDistribution error', err);
      throw new Error(err.response?.data?.message || err.message || 'Failed to fetch duration distribution');
    }
  }

  /**
   * Get latest 20 entries with student details
   * GET /api/library/latest-entries
   */
  async getLatestEntries() {
    try {
      const resp = await axios.get(`${API_BASE_URL}/library/latest-entries`, {
        headers: this.getAuthHeaders()
      });
      return resp.data;
    } catch (err) {
      console.error('getLatestEntries error', err);
      throw new Error(err.response?.data?.message || err.message || 'Failed to fetch latest entries');
    }
  }

  /**
   * Get peak hour information for today
   * GET /api/library/peak-hour
   */
  async getPeakHour() {
    try {
      const resp = await axios.get(`${API_BASE_URL}/library/peak-hour`, {
        headers: this.getAuthHeaders()
      });
      return resp.data;
    } catch (err) {
      console.error('getPeakHour error', err);
      throw new Error(err.response?.data?.message || err.message || 'Failed to fetch peak hour');
    }
  }

  /**
   * Get gender distribution (male/female count)
   * GET /api/library/gender-distribution
   */
  async getGenderDistribution() {
    try {
      const resp = await axios.get(`${API_BASE_URL}/library/gender-distribution`, {
        headers: this.getAuthHeaders()
      });
      return resp.data;
    } catch (err) {
      console.error('getGenderDistribution error', err);
      throw new Error(err.response?.data?.message || err.message || 'Failed to fetch gender distribution');
    }
  }

  /**
   * Get current hour entry count
   * GET /api/library/current-hour
   */
  async getCurrentHour() {
    try {
      const resp = await axios.get(`${API_BASE_URL}/library/current-hour`, {
        headers: this.getAuthHeaders()
      });
      return resp.data;
    } catch (err) {
      console.error('getCurrentHour error', err);
      throw new Error(err.response?.data?.message || err.message || 'Failed to fetch current hour');
    }
  }

  /**
   * Get duration statistics (avg, max, most common)
   * GET /api/library/duration-statistics
   */
  async getDurationStatistics() {
    try {
      const resp = await axios.get(`${API_BASE_URL}/library/duration-statistics`, {
        headers: this.getAuthHeaders()
      });
      return resp.data;
    } catch (err) {
      console.error('getDurationStatistics error', err);
      throw new Error(err.response?.data?.message || err.message || 'Failed to fetch duration statistics');
    }
  }

  /**
   * Get all dashboard metrics in one optimized call
   * GET /api/library/dashboard-summary
   */
  async getDashboardSummary() {
    try {
      const resp = await axios.get(`${API_BASE_URL}/library/dashboard-summary`, {
        headers: this.getAuthHeaders()
      });
      return resp.data;
    } catch (err) {
      console.error('getDashboardSummary error', err);
      throw new Error(err.response?.data?.message || err.message || 'Failed to fetch dashboard summary');
    }
  }

  /**
   * ========== FOOTFALL DATA ENDPOINTS (New - Filtered & Historical) ==========
   */

  /**
   * Get filtered daily footfall data with date range and filters
   * GET /api/library/footfall-filtered
   * 
   * @param {Object} filters - Filter parameters
   * @param {string} filters.startDate - Start date (YYYY-MM-DD)
   * @param {string} filters.endDate - End date (YYYY-MM-DD)
   * @param {string} [filters.batch] - Batch filter (e.g., 'UGLE2023')
   * @param {string} [filters.gender] - Gender filter ('Male' or 'Female')
   * 
   * Returns: Array of daily aggregated data
   */
  async getFootfallFiltered(filters) {
    try {
      const params = new URLSearchParams(
        Object.entries(filters).filter(([_, v]) => v)
      );
      const resp = await axios.get(`${API_BASE_URL}/library/footfall-filtered?${params}`, {
        headers: this.getAuthHeaders()
      });
      return resp.data;
    } catch (err) {
      console.error('getFootfallFiltered error', err);
      throw new Error(err.response?.data?.message || err.message || 'Failed to fetch filtered footfall data');
    }
  }

  /**
   * Get aggregated footfall summary for entire date range
   * GET /api/library/footfall-summary
   * 
   * @param {Object} filters - Date range and filter criteria
   * @param {string} [filters.startDate] - Start date (YYYY-MM-DD)
   * @param {string} [filters.endDate] - End date (YYYY-MM-DD)
   * @param {string} [filters.batch] - Batch filter (e.g., 'UGLE2023')
   * @param {string} [filters.gender] - Gender filter ('Male' or 'Female')
   * 
   * Returns: Single aggregated summary object with unique users counted correctly
   */
  async getFootfallSummary(filters) {
    try {
      const params = new URLSearchParams(
        Object.entries(filters).filter(([_, v]) => v)
      );
      const resp = await axios.get(`${API_BASE_URL}/library/footfall-summary?${params}`, {
        headers: this.getAuthHeaders()
      });
      return resp.data;
    } catch (err) {
      console.error('getFootfallSummary error', err);
      throw new Error(err.response?.data?.message || err.message || 'Failed to fetch footfall summary');
    }
  }

  /**
   * Get hourly entry/exit pattern for a specific date
   * GET /api/library/hourly-pattern
   * 
   * @param {string} date - Date to query (YYYY-MM-DD)
   * @param {Object} [filters] - Additional filters
   * 
   * Returns: Array of hourly data with entries/exits
   */
  async getHourlyPattern(date, filters = {}) {
    try {
      // Remove undefined values from filters
      const cleanFilters = Object.fromEntries(
        Object.entries(filters).filter(([_, v]) => v !== undefined && v !== null && v !== '')
      );
      const params = new URLSearchParams({ date, ...cleanFilters });
      const url = `${API_BASE_URL}/library/hourly-pattern?${params}`;
      console.log('🔍 getHourlyPattern calling:', url, 'with date:', date, 'filters:', cleanFilters);
      const resp = await axios.get(url, {
        headers: this.getAuthHeaders()
      });
      console.log('✅ getHourlyPattern success:', resp.data?.length, 'hours');
      return resp.data;
    } catch (err) {
      console.error('❌ getHourlyPattern error', err);
      console.error('❌ Error response:', err.response?.data);
      console.error('❌ Error status:', err.response?.status);
      throw new Error(err.response?.data?.message || err.message || 'Failed to fetch hourly pattern');
    }
  }

  /**
   * Get top users by total study duration
   * GET /api/library/top-users
   * 
   * @param {Object} filters - Filter parameters
   * @param {string} filters.startDate - Start date (YYYY-MM-DD)
   * @param {string} filters.endDate - End date (YYYY-MM-DD)
   * @param {number} [filters.limit=10] - Number of users to return
   * @param {string} [filters.batch] - Batch filter
   * @param {string} [filters.gender] - Gender filter
   * 
   * Returns: Array of top users with total duration
   */
  async getTopUsers(filters) {
    try {
      const params = new URLSearchParams(
        Object.entries(filters).filter(([_, v]) => v)
      );
      const url = `${API_BASE_URL}/library/top-users?${params}`;
      console.log('🌐 getTopUsers API call:', url);
      console.log('📦 getTopUsers filters:', filters);
      
      const resp = await axios.get(url, {
        headers: this.getAuthHeaders()
      });
      
      console.log('✅ getTopUsers response:', resp.data?.length, 'users');
      return resp.data;
    } catch (err) {
      console.error('❌ getTopUsers error', err);
      throw new Error(err.response?.data?.message || err.message || 'Failed to fetch top users');
    }
  }

  /**
   * Compare two time periods
   * GET /api/library/batch-comparison
   * 
   * @param {Object} filters - Comparison parameters
   * @param {string} filters.startDate - Period 1 start date
   * @param {string} filters.endDate - Period 1 end date
   * @param {string} filters.compareStartDate - Period 2 start date
   * @param {string} filters.compareEndDate - Period 2 end date
   * 
   * Returns: Comparison data for both periods
   */
  async getBatchComparison(filters) {
    try {
      const params = new URLSearchParams(
        Object.entries(filters).filter(([_, v]) => v)
      );
      const resp = await axios.get(`${API_BASE_URL}/library/batch-comparison?${params}`, {
        headers: this.getAuthHeaders()
      });
      return resp.data;
    } catch (err) {
      console.error('getBatchComparison error', err);
      throw new Error(err.response?.data?.message || err.message || 'Failed to fetch batch comparison');
    }
  }

  /**
   * Get weekly pattern (day-wise breakdown)
   * GET /api/library/weekly-pattern
   * 
   * @param {Object} filters - Filter parameters
   * @param {string} filters.startDate - Start date (YYYY-MM-DD)
   * @param {string} filters.endDate - End date (YYYY-MM-DD)
   * 
   * Returns: Array of day-wise aggregated data
   */
  async getWeeklyPattern(filters) {
    try {
      const params = new URLSearchParams(
        Object.entries(filters).filter(([_, v]) => v)
      );
      const resp = await axios.get(`${API_BASE_URL}/library/weekly-pattern?${params}`, {
        headers: this.getAuthHeaders()
      });
      return resp.data;
    } catch (err) {
      console.error('getWeeklyPattern error', err);
      throw new Error(err.response?.data?.message || err.message || 'Failed to fetch weekly pattern');
    }
  }

  /**
   * Get monthly trend for a year or date range
   * GET /api/library/monthly-trend
   * 
   * @param {number|Object} yearOrFilters - Year (e.g., 2025) OR filters object with startDate/endDate
   * @param {Object} [additionalFilters] - Additional filters (if year is provided separately)
   * 
   * Returns: Array of monthly aggregated data
   */
  async getMonthlyTrend(yearOrFilters, additionalFilters = {}) {
    try {
      let params;
      
      // If first parameter is an object with startDate/endDate, use date range
      if (typeof yearOrFilters === 'object' && (yearOrFilters.startDate || yearOrFilters.endDate)) {
        params = new URLSearchParams(yearOrFilters);
      } else {
        // Otherwise, use year-based query
        params = new URLSearchParams(
          Object.entries({ year: yearOrFilters, ...additionalFilters }).filter(([, v]) => v !== undefined && v !== null && v !== '')
        );
      }
      
      const resp = await axios.get(`${API_BASE_URL}/library/monthly-trend?${params}`, {
        headers: this.getAuthHeaders()
      });
      return resp.data;
    } catch (err) {
      console.error('getMonthlyTrend error', err);
      throw new Error(err.response?.data?.message || err.message || 'Failed to fetch monthly trend');
    }
  }

  /**
   * Get duration breakdown (sessions grouped by time spent)
   * GET /api/library/duration-breakdown
   * 
   * @param {Object} filters - Filter parameters
   * @param {string} filters.startDate - Start date (YYYY-MM-DD)
   * @param {string} filters.endDate - End date (YYYY-MM-DD)
   * 
   * Returns: Array of duration ranges with session counts
   */
  async getDurationBreakdown(filters) {
    try {
      const params = new URLSearchParams(
        Object.entries(filters).filter(([_, v]) => v)
      );
      const resp = await axios.get(`${API_BASE_URL}/library/duration-breakdown?${params}`, {
        headers: this.getAuthHeaders()
      });
      return resp.data;
    } catch (err) {
      console.error('getDurationBreakdown error', err);
      throw new Error(err.response?.data?.message || err.message || 'Failed to fetch duration breakdown');
    }
  }

  /**
   * Get batch distribution with percentages
   * GET /api/library/batch-distribution
   * 
   * @param {Object} filters - Filter parameters
   * @param {string} filters.startDate - Start date (YYYY-MM-DD)
   * @param {string} filters.endDate - End date (YYYY-MM-DD)
   * 
   * Returns: Array of batch data with percentages and gender split
   */
  async getBatchDistribution(filters) {
    try {
      const params = new URLSearchParams(
        Object.entries(filters).filter(([_, v]) => v)
      );
      const resp = await axios.get(`${API_BASE_URL}/library/batch-distribution?${params}`, {
        headers: this.getAuthHeaders()
      });
      return resp.data;
    } catch (err) {
      console.error('getBatchDistribution error', err);
      throw new Error(err.response?.data?.message || err.message || 'Failed to fetch batch distribution');
    }
  }

  async getOccupancyRate(filters) {
    try {
      const params = new URLSearchParams(
        Object.entries(filters).filter(([_, v]) => v)
      );
      const resp = await axios.get(`${API_BASE_URL}/library/occupancy-rate?${params}`, {
        headers: this.getAuthHeaders()
      });
      console.log('[libraryService] Occupancy rate data received:', resp.data.length);
      return resp.data;
    } catch (err) {
      console.error('getOccupancyRate error', err);
      throw new Error(err.response?.data?.message || err.message || 'Failed to fetch occupancy rate');
    }
  }

  /**
   * Get peak day for date range
   * GET /api/library/peak-day
   */
  async getPeakDay(filters) {
    try {
      const params = new URLSearchParams(
        Object.entries(filters).filter(([_, v]) => v)
      );
      const resp = await axios.get(`${API_BASE_URL}/library/peak-day?${params}`, {
        headers: this.getAuthHeaders()
      });
      return resp.data;
    } catch (err) {
      console.error('getPeakDay error', err);
      throw new Error(err.response?.data?.message || err.message || 'Failed to fetch peak day');
    }
  }

  /**
   * Get capacity utilization (peak and average)
   * GET /api/library/capacity-utilization
   */
  async getCapacityUtilization(filters) {
    try {
      const params = new URLSearchParams(
        Object.entries(filters).filter(([_, v]) => v)
      );
      const resp = await axios.get(`${API_BASE_URL}/library/capacity-utilization?${params}`, {
        headers: this.getAuthHeaders()
      });
      return resp.data;
    } catch (err) {
      console.error('getCapacityUtilization error', err);
      throw new Error(err.response?.data?.message || err.message || 'Failed to fetch capacity utilization');
    }
  }

  /**
   * ========== LEGACY METHODS (For backward compatibility) ==========
   */
  
  async getActiveSessions() {
    return this.getLatestEntries();
  }

  async getFootfallData(filters) {
    return this.getFootfallFiltered(filters);
  }

  /**
   * ========== REPORT GENERATION ==========
   */
  
  async generateExcelFullData(filters = {}) {
    try {
      const params = new URLSearchParams();
      
      if (filters.startDate) params.append('startDate', filters.startDate);
      if (filters.endDate) params.append('endDate', filters.endDate);
      if (filters.batch) params.append('batch', filters.batch);
      if (filters.gender) params.append('gender', filters.gender);
      if (filters.filterType) params.append('filterType', filters.filterType);

      const response = await axios.get(`${API_BASE_URL}/library/generate-excel-full?${params.toString()}`, {
        headers: this.getAuthHeaders(),
        responseType: 'blob'
      });

      // Create download link
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      
      const timestamp = new Date().toISOString().split('T')[0];
      link.setAttribute('download', `Library_Footfall_Report_${timestamp}.xlsx`);
      
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      return { success: true };
    } catch (error) {
      console.error('Error generating Excel report:', error);
      throw error;
    }
  }

  async generateExcelSummary(filters = {}) {
    try {
      const params = new URLSearchParams();

      if (filters.startDate) params.append('startDate', filters.startDate);
      if (filters.endDate) params.append('endDate', filters.endDate);
      if (filters.batch) params.append('batch', filters.batch);
      if (filters.gender) params.append('gender', filters.gender);
      if (filters.filterType) params.append('filterType', filters.filterType);

      const response = await axios.get(`${API_BASE_URL}/library/generate-excel-summary?${params.toString()}`, {
        headers: this.getAuthHeaders(),
        responseType: 'blob'
      });

      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;

      const timestamp = new Date().toISOString().split('T')[0];
      link.setAttribute('download', `Library_Footfall_Summary_${timestamp}.xlsx`);

      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      return { success: true };
    } catch (error) {
      console.error('Error generating Excel summary report:', error);
      throw error;
    }
  }

  async generatePDFVisualReport(filters = {}) {
    try {
      const params = new URLSearchParams();
      
      if (filters.startDate) params.append('startDate', filters.startDate);
      if (filters.endDate) params.append('endDate', filters.endDate);
      if (filters.batch) params.append('batch', filters.batch);
      if (filters.gender) params.append('gender', filters.gender);
      if (filters.filterType) params.append('filterType', filters.filterType);

      const response = await axios.get(`${API_BASE_URL}/library/generate-pdf-visual?${params.toString()}`, {
        headers: this.getAuthHeaders(),
        responseType: 'blob'
      });

      // Create download link
      const url = window.URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      
      const timestamp = new Date().toISOString().split('T')[0];
      link.setAttribute('download', `Library_Footfall_Visual_Report_${timestamp}.pdf`);
      
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      return { success: true };
    } catch (error) {
      console.error('Error generating PDF report:', error);
      throw error;
    }
  }

  /**
   * Generate dashboard PDF snapshot using Puppeteer
   * @param {Object} filters - Filter parameters
   * @returns {Promise<Object>} Success status
   */
  async generateDashboardSnapshotPDF(filters = {}) {
    try {
      console.log('[libraryService] Calling PDF endpoint with filters:', filters);
      console.log('[libraryService] API URL:', `${API_BASE_URL}/library/generate-dashboard-pdf`);
      console.log('[libraryService] Auth headers:', this.getAuthHeaders());
      
      const response = await axios.post(`${API_BASE_URL}/library/generate-dashboard-pdf`, filters, {
        headers: this.getAuthHeaders(),
        responseType: 'blob',
        timeout: 60000 // 60 second timeout
      });

      // Create download link
      const url = window.URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      
      const timestamp = new Date().toISOString().split('T')[0];
      link.setAttribute('download', `Library_Dashboard_Snapshot_${timestamp}.pdf`);
      
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      return { success: true };
    } catch (error) {
      console.error('Error generating dashboard snapshot PDF:', error);
      throw error;
    }
  }

  /**
   * ========== DATABASE ACCESS ENDPOINTS ==========
   */

  /**
   * Get database access count for a date, date range, or month
   * GET /api/library/database-access
   * 
   * @param {Object} params - Query parameters
   * @param {string} [params.date] - Single date (YYYY-MM-DD)
   * @param {string} [params.startDate] - Start date for range (YYYY-MM-DD)
   * @param {string} [params.endDate] - End date for range (YYYY-MM-DD)
   * @param {number} [params.month] - Month (1-12)
   * @param {number} [params.year] - Year (e.g., 2025)
   * 
   * Returns: Database access count(s)
   */
  /**
   * Every section of the report preview, computed by the API from real data
   * GET /api/library/report-preview?startDate&endDate&batch&gender
   */
  async getReportPreview(filters = {}) {
    try {
      const params = new URLSearchParams(
        Object.entries(filters).filter(([k, v]) => v && k !== 'filterType' && v !== 'all')
      );
      const resp = await axios.get(`${API_BASE_URL}/library/report-preview?${params}`, {
        headers: this.getAuthHeaders()
      });
      return resp.data;
    } catch (err) {
      throw new Error(err.response?.data?.message || err.message || 'Failed to load the report preview');
    }
  }

  async getDatabaseAccess(params) {
    try {
      const queryParams = new URLSearchParams(
        Object.entries(params).filter(([_, v]) => v !== undefined && v !== null && v !== '')
      );
      const resp = await axios.get(`${API_BASE_URL}/library/database-access?${queryParams}`, {
        headers: this.getAuthHeaders()
      });
      return resp.data;
    } catch (err) {
      console.error('getDatabaseAccess error', err);
      throw new Error(err.response?.data?.message || err.message || 'Failed to fetch database access');
    }
  }

  /**
   * Save or update database access count for a specific date
   * POST /api/library/database-access
   * 
   * @param {string} date - Date (YYYY-MM-DD)
   * @param {number} access_count - Access count (non-negative integer)
   * 
   * Returns: Success message with saved data
   */
  async saveDatabaseAccess(date, access_count) {
    try {
      const resp = await axios.post(`${API_BASE_URL}/library/database-access`, 
        { date, access_count },
        { headers: this.getAuthHeaders() }
      );
      return resp.data;
    } catch (err) {
      console.error('saveDatabaseAccess error', err);
      throw new Error(err.response?.data?.message || err.message || 'Failed to save database access');
    }
  }
}

export const libraryService = new LibraryService();
export default libraryService;
