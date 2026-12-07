// routes/forecastRoutes.js — mounted at /api/forecast
const express = require('express');
const { validateToken } = require('../middleware/auth');
const { validateLibraryQuery } = require('../middleware/validateQuery');
const forecast = require('../controllers/forecastController');

const router = express.Router();

router.get('/daily', validateToken, validateLibraryQuery, forecast.getDailyForecast);
router.get('/hourly', validateToken, validateLibraryQuery, forecast.getHourlyForecast);

module.exports = router;
