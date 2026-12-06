// routes/reportRoutes.js
const express = require('express');
const { validateToken } = require('../middleware/auth');
const reportController = require('../controllers/reportController');

const router = express.Router();

// GET /api/reports/monthly?from=YYYY-MM&to=YYYY-MM
router.get('/monthly', validateToken, reportController.getMonthlyReport);

module.exports = router;
