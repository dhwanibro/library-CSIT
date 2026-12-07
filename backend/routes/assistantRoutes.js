// routes/assistantRoutes.js — mounted at /api/assistant
const express = require('express');
const { validateToken } = require('../middleware/auth');
const assistant = require('../controllers/assistantController');

const router = express.Router();

router.get('/status', validateToken, assistant.getStatus);
router.post('/ask', validateToken, assistant.ask);

module.exports = router;
