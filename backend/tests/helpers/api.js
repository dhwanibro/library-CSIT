// tests/helpers/api.js — authenticated supertest requests against the Express app
const request = require('supertest');
const { generateTestToken } = require('./testHelpers');

const { app } = require('../../app');

const authHeaders = (payload) => ({
  Authorization: `Bearer ${generateTestToken(payload)}`,
  'x-device-id': 'test-device',
  'user-agent': 'test-agent',
});

const get = (url, payload) => request(app).get(url).set(authHeaders(payload));
const post = (url, body, payload) => request(app).post(url).set(authHeaders(payload)).send(body);
const anon = () => request(app);

module.exports = { app, get, post, anon, authHeaders };
