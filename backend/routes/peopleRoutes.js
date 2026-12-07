// routes/peopleRoutes.js — mounted at /api/people. Admins only.
const express = require('express');
const { validateToken, requireAdmin } = require('../middleware/auth');
const { validateLibraryQuery } = require('../middleware/validateQuery');
const people = require('../controllers/peopleController');

const router = express.Router();

router.get('/search', validateToken, requireAdmin, validateLibraryQuery, people.searchPeople);
router.get('/:code', validateToken, requireAdmin, validateLibraryQuery, people.getPerson);

module.exports = router;
