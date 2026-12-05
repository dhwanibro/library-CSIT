// tests/setup.js - Global test setup
require('dotenv').config({ path: '.env.test' });

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-key-for-testing';
process.env.ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || 'test-encryption-key-32-characters';
// Same default the test helpers use when encrypting tokens; the auth code requires it to be set
process.env.TOKEN_ENCRYPTION_KEY = process.env.TOKEN_ENCRYPTION_KEY || 'your_token_encryption_key_change_this_in_production';

// Increase timeout for database operations
jest.setTimeout(30000);

// Mock cron to prevent scheduled tasks
jest.mock('node-cron', () => ({
  schedule: jest.fn(() => ({ stop: jest.fn() }))
}));

// Mock console methods to reduce noise during tests
global.console = {
  ...console,
  log: jest.fn(),
  debug: jest.fn(),
  info: jest.fn(),
  warn: jest.fn(),
  // Keep error for debugging
  error: console.error,
};

// Track intervals and timeouts for cleanup
const intervals = [];
const timeouts = [];
const originalSetInterval = global.setInterval;
const originalSetTimeout = global.setTimeout;

global.setInterval = (...args) => {
  const id = originalSetInterval(...args);
  intervals.push(id);
  return id;
};

global.setTimeout = (...args) => {
  const id = originalSetTimeout(...args);
  timeouts.push(id);
  return id;
};

beforeAll(async () => {
  // Any global setup if needed
});

afterAll(async () => {
  // Clear all intervals and timeouts
  intervals.forEach(clearInterval);
  timeouts.forEach(clearTimeout);
  
  // Close server if running
  if (global.server) {
    await new Promise((resolve) => {
      global.server.close(resolve);
    });
  }
  
  // Close database connections
  try {
    const sequelize = require('../config/database');
    if (sequelize && sequelize.close) {
      await sequelize.close();
    }
  } catch (error) {
    // Ignore errors during test cleanup
  }
  
  try {
    const librarySequelize = require('../config/library_database');
    if (librarySequelize && librarySequelize.close) {
      await librarySequelize.close();
    }
  } catch (error) {
    // Ignore errors during test cleanup
  }
  
  // Give time for cleanup
  await new Promise(resolve => setTimeout(resolve, 500));
}); 