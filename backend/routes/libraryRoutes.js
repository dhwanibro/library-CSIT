// routes/libraryRoutes.js
const express = require('express');
const router = express.Router();
const libraryController = require('../controllers/library');
const { validateToken } = require('../middleware/auth');
const { validateLibraryQuery } = require('../middleware/validateQuery');

/**
 * IMPLEMENTED: Live occupancy count
 * GET /api/library/occupancy/live
 * Returns current number of people in library from v_today_footfall view
 * 
 * AUTHENTICATION: Required (or internal service)
 */
router.get('/occupancy/live', validateToken, validateLibraryQuery, libraryController.getLiveOccupancy);

/**
 * NEW ENDPOINTS: All dashboard features
 * AUTHENTICATION: Required (or internal service for chatbot)
 */
router.get('/batch-wise-count', validateToken, validateLibraryQuery, libraryController.getBatchLiveCount);
router.get('/hourly-entries', validateToken, validateLibraryQuery, libraryController.getHourlyEntries);
router.get('/duration-distribution', validateToken, validateLibraryQuery, libraryController.getDurationDistribution);
router.get('/latest-entries', validateToken, validateLibraryQuery, libraryController.getLatestEntries);
router.get('/peak-hour', validateToken, validateLibraryQuery, libraryController.getPeakHour);
router.get('/gender-distribution', validateToken, validateLibraryQuery, libraryController.getGenderDistribution);
router.get('/current-hour', validateToken, validateLibraryQuery, libraryController.getCurrentHour);
router.get('/duration-statistics', validateToken, validateLibraryQuery, libraryController.getDurationStatistics);
router.get('/dashboard-summary', validateToken, validateLibraryQuery, libraryController.getDashboardSummary);

/**
 * Legacy endpoints (for backward compatibility)
 * AUTHENTICATION: Required (or internal service)
 */
router.get('/active-sessions', validateToken, validateLibraryQuery, libraryController.getActiveSessions);
router.get('/footfall-data', validateToken, validateLibraryQuery, libraryController.getFootfallData);

/**
 * NEW: Filtered/Historical Footfall Data Endpoints
 * For the Footfall Data page with date range, batch, and gender filters
 * AUTHENTICATION: Required (or internal service for chatbot)
 */

// Main filtered footfall data (daily aggregations)
router.get('/footfall-filtered', validateToken, validateLibraryQuery, libraryController.getFootfallFiltered);

// Aggregated footfall summary (unique users counted correctly across entire period)
router.get('/footfall-summary', validateToken, validateLibraryQuery, libraryController.getFootfallSummary);

// Hourly entry/exit patterns for specific date
router.get('/hourly-pattern', validateToken, validateLibraryQuery, libraryController.getHourlyPattern);

// Top users by duration
router.get('/top-users', validateToken, validateLibraryQuery, libraryController.getTopUsers);

// Batch-wise comparison between two periods
router.get('/batch-comparison', validateToken, validateLibraryQuery, libraryController.getBatchComparison);

// Weekly day-wise pattern
router.get('/weekly-pattern', validateToken, validateLibraryQuery, libraryController.getWeeklyPattern);

// Monthly trend (yearly overview)
router.get('/monthly-trend', validateToken, validateLibraryQuery, libraryController.getMonthlyTrend);

// Duration breakdown into buckets
router.get('/duration-breakdown', validateToken, validateLibraryQuery, libraryController.getDurationBreakdown);

// Batch distribution with percentages
router.get('/batch-distribution', validateToken, validateLibraryQuery, libraryController.getBatchDistribution);

// Hourly occupancy rate over time
router.get('/occupancy-rate', validateToken, validateLibraryQuery, libraryController.getOccupancyRate);

// Peak day for date range
router.get('/peak-day', validateToken, validateLibraryQuery, libraryController.getPeakDay);

// Capacity utilization (peak and average)
router.get('/capacity-utilization', validateToken, validateLibraryQuery, libraryController.getCapacityUtilization);

// Excel report generation (admin only, no internal bypass)
router.get('/generate-excel-full', validateToken, validateLibraryQuery, libraryController.generateFullDataExcel);

// Excel summary report generation (admin only, no internal bypass)
router.get('/generate-excel-summary', validateToken, validateLibraryQuery, libraryController.generateSummaryExcel);

// PDF visual report generation (admin only, no internal bypass)
router.get('/generate-pdf-visual', validateToken, validateLibraryQuery, libraryController.generatePDFReport);

// Report preview: every section of the report modal, computed from real data
router.get('/report-preview', validateToken, validateLibraryQuery, libraryController.getReportPreview);

// Dashboard snapshot PDF (same generator as the visual PDF, filters in the body)
router.post('/generate-dashboard-pdf', validateToken, libraryController.generateDashboardSnapshotPDF);

/**
 * Database Access Endpoints
 * Manage manual entry of database/site access counts
 * AUTHENTICATION: Required
 */
router.get('/database-access', validateToken, validateLibraryQuery, libraryController.getDatabaseAccess);
router.post('/database-access', validateToken, libraryController.saveDatabaseAccess);

module.exports = router;
