// Runs once before all test files: rebuilds the library_test schema from the migrations.
const path = require('path');

module.exports = async () => {
  require('dotenv').config({ path: path.join(__dirname, '../.env') });
  process.env.DB_SCHEMA = 'library_test';
  process.env.NODE_ENV = 'test';
  const { resetTestSchema } = require('./helpers/db');
  await resetTestSchema();
  await require('../config/database').close();
};
