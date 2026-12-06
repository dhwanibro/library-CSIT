// controllers/library/index.js — the library API, split by area.
// Handlers not yet ported to PostgreSQL still come from the old controller.
const legacy = require('../libraryController');
const live = require('./live');
const historical = require('./historical');

module.exports = { ...legacy, ...live, ...historical };
