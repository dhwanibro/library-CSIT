// routes/kohaRoutes.js — mounted at /api
const express = require('express');
const { validateToken } = require('../middleware/auth');
const { validateLibraryQuery } = require('../middleware/validateQuery');
const koha = require('../controllers/kohaController');

const router = express.Router();

router.get('/circulation/summary', validateToken, validateLibraryQuery, koha.getCirculationSummary);
router.get('/collection/summary', validateToken, koha.getCollectionSummary);
router.get('/catalogue/search', validateToken, koha.searchCatalogue);

module.exports = router;
