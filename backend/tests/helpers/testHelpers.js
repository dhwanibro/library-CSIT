// tests/helpers/testHelpers.js - Utility functions for tests
const jwt = require('jsonwebtoken');
const CryptoJS = require('crypto-js');
const crypto = require('crypto');

/**
 * Generate device fingerprint hash (matching auth.js logic)
 */
function getFingerprintHash(deviceId, userAgent, userId) {
  const raw = `${deviceId}|${userAgent}|${userId}`;
  return crypto.createHash('sha256').update(raw).digest('hex');
}

/**
 * Generate a test JWT token with proper encryption and fingerprint
 */
function generateTestToken(payload = {}, options = {}) {
  const defaultPayload = {
    userId: 1,
    email: 'test@example.com',
    role: 'admin',
    ...payload
  };
  
  // Generate fingerprint (same as in auth.js)
  const deviceId = 'test-device';
  const userAgent = 'test-agent';
  const fpHash = getFingerprintHash(deviceId, userAgent, defaultPayload.userId.toString());
  
  // Add fingerprint to payload
  defaultPayload.fpHash = fpHash;
  
  // Create JWT
  const token = jwt.sign(
    defaultPayload,
    process.env.JWT_SECRET || 'test-secret-key-for-testing',
    { expiresIn: '1h', ...options }
  );
  
  // Encrypt token (same as frontend does)
  const encryptedToken = CryptoJS.AES.encrypt(
    token,
    process.env.TOKEN_ENCRYPTION_KEY || 'your_token_encryption_key_change_this_in_production'
  ).toString();
  
  return encryptedToken;
}

/**
 * Generate a test user object
 */
function generateTestUser(overrides = {}) {
  return {
    id: 1,
    email: 'test@example.com',
    username: 'testuser',
    role: 'admin',
    isVerified: true,
    twoFactorEnabled: false,
    ...overrides
  };
}

/**
 * Mock database query results
 */
function mockSequelizeQuery(sequelize, queryResult) {
  return jest.spyOn(sequelize, 'query').mockResolvedValue(queryResult);
}

/**
 * Create mock request object
 */
function mockRequest(options = {}) {
  return {
    body: {},
    params: {},
    query: {},
    headers: {},
    user: null,
    ip: '127.0.0.1',
    connection: {
      remoteAddress: '127.0.0.1'
    },
    ...options
  };
}

/**
 * Create mock response object
 */
function mockResponse() {
  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
    send: jest.fn().mockReturnThis(),
    cookie: jest.fn().mockReturnThis(),
    clearCookie: jest.fn().mockReturnThis(),
  };
  return res;
}

/**
 * Create mock next function
 */
function mockNext() {
  return jest.fn();
}

/**
 * Wait for async operations
 */
function wait(ms = 100) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

module.exports = {
  generateTestToken,
  generateTestUser,
  mockSequelizeQuery,
  mockRequest,
  mockResponse,
  mockNext,
  wait
};
