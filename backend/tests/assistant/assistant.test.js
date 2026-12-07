// Gemini fallback for the assistant: /api/assistant/status and /api/assistant/ask, against a fake Gemini.
const http = require('http');
const { get, post, anon } = require('../helpers/api');
const { redact, resetLimits } = require('../../controllers/assistantController');
const { truncateLibraryData, insertPerson, insertEntry, istToday, call } = require('../helpers/db');

let server;
let base;
const seen = []; // requests the fake received
let reply = () => ({ status: 200, body: { candidates: [{ content: { parts: [{ text: 'The library is open **9 AM to 2 AM**.' }] }, finishReason: 'STOP' }] } });

beforeAll(async () => {
  server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      seen.push({ url: req.url, key: req.headers['x-goog-api-key'], body: JSON.parse(raw || '{}') });
      const r = reply();
      res.writeHead(r.status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(r.body));
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
  await truncateLibraryData();
  await insertPerson({ code: 'FU1', name: 'Kavya Secretname', batch: 'UGLE2024', gender: 'Female' });
  await insertEntry('FU1', istToday(0, 10));
  await call('compute_library_sessions');
});
afterAll(async () => {
  ['GEMINI_API_KEY', 'GEMINI_API_BASE', 'GEMINI_MODEL'].forEach((k) => delete process.env[k]);
  await new Promise((resolve) => server.close(resolve));
});
beforeEach(() => {
  process.env.GEMINI_API_KEY = 'test-key-123';
  process.env.GEMINI_API_BASE = base;
  delete process.env.GEMINI_MODEL;
  seen.length = 0;
  resetLimits();
  reply = () => ({ status: 200, body: { candidates: [{ content: { parts: [{ text: 'The library is open **9 AM to 2 AM**.' }] }, finishReason: 'STOP' }] } });
});

const ask = (body, payload) => post('/api/assistant/ask', body, payload);
const FAQ = [{ question: 'What are the library timings?', answer: 'The library is open from 9 AM to 2 AM on all days.' }];

test('needs a login', async () => {
  await anon().post('/api/assistant/ask').send({ question: 'timings?' }).expect(401);
  await anon().get('/api/assistant/status').expect(401);
});

test('status says whether Gemini is on, and never shows the key', async () => {
  const on = await get('/api/assistant/status').expect(200);
  expect(on.body).toEqual({ ai: true, model: 'gemini-3.5-flash-lite' });
  delete process.env.GEMINI_API_KEY;
  expect((await get('/api/assistant/status').expect(200)).body).toEqual({ ai: false, model: null });
});

test('not configured → 503 AI_NOT_CONFIGURED', async () => {
  delete process.env.GEMINI_API_KEY;
  const res = await ask({ question: 'Can I eat in the library?' }).expect(503);
  expect(res.body.code).toBe('AI_NOT_CONFIGURED');
  expect(seen).toHaveLength(0);
});

test('answers with the FAQ and overall counts as context, key in a header', async () => {
  process.env.GEMINI_MODEL = 'gemini-3.6-flash';
  const res = await ask({ question: 'When does the library close at night?', faq: FAQ, contact: 'library@flame.edu.in · 020 1234 5678' }).expect(200);
  expect(res.body).toEqual({ answer: 'The library is open **9 AM to 2 AM**.', model: 'gemini-3.6-flash', source: 'gemini' });
  expect(seen).toHaveLength(1);
  const [call1] = seen;
  expect(call1.url).toBe('/v1beta/models/gemini-3.6-flash:generateContent');
  expect(call1.key).toBe('test-key-123');
  expect(call1.url).not.toMatch(/test-key/);
  const prompt = call1.body.contents[0].parts[0].text;
  expect(prompt).toMatch(/Q: What are the library timings\?/);
  expect(prompt).toMatch(/People in the library right now: 1/);
  expect(prompt).toMatch(/When does the library close at night\?/);
  expect(call1.body.systemInstruction.parts[0].text).toMatch(/ONLY the library information/);
  expect(call1.body.generationConfig).toEqual({ maxOutputTokens: 700 });
});

test('never sends names from the database', async () => {
  await ask({ question: 'Who is in the library?', faq: FAQ }).expect(200);
  expect(JSON.stringify(seen[0].body)).not.toMatch(/Secretname|FU1/);
});

test('emails and long numbers typed in the question are removed', async () => {
  await ask({ question: 'my friend a.b@flame.edu.in 9876543210 lost a card' }).expect(200);
  const prompt = seen[0].body.contents[0].parts[0].text;
  expect(prompt).not.toMatch(/a\.b@flame|9876543210/);
  expect(prompt).toMatch(/\[email removed\] \[number removed\]/);
  expect(redact('room 204, 3 books')).toBe('room 204, 3 books');
});

test('bad input is a 400', async () => {
  await ask({ question: 'x' }).expect(400);
  await ask({ question: 'y'.repeat(501) }).expect(400);
  await ask({ question: 'fine question', faq: 'nope' }).expect(400);
  expect(seen).toHaveLength(0);
});

test('Gemini errors become plain JSON errors', async () => {
  reply = () => ({ status: 429, body: { error: { message: 'Resource exhausted' } } });
  expect((await ask({ question: 'timings?' }).expect(429)).body.code).toBe('AI_BUSY');
  reply = () => ({ status: 400, body: { error: { message: 'API key not valid. Please pass a valid API key.' } } });
  expect((await ask({ question: 'timings?' }).expect(502)).body).toEqual({ code: 'AI_UNAVAILABLE', message: 'The AI assistant is not answering right now.' });
  reply = () => ({ status: 200, body: { promptFeedback: { blockReason: 'SAFETY' } } });
  expect((await ask({ question: 'timings?' }).expect(422)).body.code).toBe('AI_BLOCKED');
  reply = () => ({ status: 200, body: { candidates: [{ content: { parts: [] }, finishReason: 'MAX_TOKENS' }] } });
  await ask({ question: 'timings?' }).expect(502);
});

test('per-user limit protects the free quota', async () => {
  for (let i = 0; i < 6; i += 1) await ask({ question: `question ${i}` }).expect(200); // eslint-disable-line no-await-in-loop
  expect((await ask({ question: 'one too many' }).expect(429)).body.code).toBe('AI_BUSY');
  await ask({ question: 'another user' }, { userId: 9, email: 'x@flame.edu.in', role: 'user' }).expect(200);
});
