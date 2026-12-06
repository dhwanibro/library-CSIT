// controllers/library/index.js — the library API, split by area
const live = require('./live');
const historical = require('./historical');
const reports = require('./reports');
const databaseAccess = require('./databaseAccess');

const pick = (mod, names) => Object.fromEntries(names.map((n) => [n, mod[n]]));

module.exports = {
  ...live,
  ...pick(historical, [
    'getFootfallFiltered', 'getFootfallSummary', 'getHourlyPattern', 'getTopUsers', 'getBatchComparison',
    'getWeeklyPattern', 'getMonthlyTrend', 'getDurationBreakdown', 'getBatchDistribution', 'getPeakDay',
    'getCapacityUtilization', 'getOccupancyRate',
  ]),
  ...reports,
  ...databaseAccess,
};
