// controllers/assistantController.js — Gemini fallback for the library assistant.
//
//   GET  /api/assistant/status → { ai: boolean, model }
//   POST /api/assistant/ask    { question, faq:[{question, answer}], contact } → { answer, model, source }
//
// The browser assistant still answers live numbers and FAQs itself; it only calls this for questions
// it can't answer confidently. What is sent to Gemini: the question (emails and long numbers removed),
// up to 6 FAQ entries, the library's contact line, and today's overall counts. Never names, IDs or
// anything from library_master, because Google may use free-tier prompts to improve its products.
const { QueryTypes } = require('sequelize');
const sequelize = require('../config/database');
const { generate, geminiConfig, AiError } = require('../services/ai/gemini');

const PER_USER_PER_MINUTE = 6;
const PER_USER_PER_DAY = 150;
const ALL_USERS_PER_MINUTE = 12; // stays under typical free-tier per-minute limits

const SYSTEM = `You are the assistant for FLAME University's library dashboard (Vivekananda Library, Pune).
Answer using ONLY the library information provided in the prompt. Rules:
- If the information doesn't answer the question, say you don't know and suggest contacting the library team using the contact line provided. Never guess facts, timings, rules or numbers.
- Only help with library topics. Politely decline anything else in one sentence.
- Never ask for or repeat personal details (names, IDs, phone numbers, emails of individuals).
- Be brief: at most 5 short sentences or a short list. Plain language.
- Formatting: you may use **bold** and "- " bullet lists only. No headings, tables or code.`;

// ---------------------------------------------------------------- limits (in memory, per API process)
const hits = new Map(); // key → timestamps (ms)
function allow(key, max, windowMs, now) {
  const list = (hits.get(key) || []).filter((t) => now - t < windowMs);
  if (list.length >= max) {
    hits.set(key, list);
    return false;
  }
  list.push(now);
  hits.set(key, list);
  return true;
}
function resetLimits() {
  hits.clear();
}

// ---------------------------------------------------------------- input
function redact(text) {
  return text
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[email removed]')
    .replace(/\+?\d[\d\s-]{5,}\d/g, '[number removed]');
}

const clip = (v, max) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, max);

function readBody(body) {
  const question = typeof body?.question === 'string' ? body.question.replace(/\s+/g, ' ').trim() : '';
  if (question.length < 2 || question.length > 500) return { error: 'question must be 2 to 500 characters' };
  if (body.faq !== undefined && !Array.isArray(body.faq)) return { error: 'faq must be a list' };
  const faq = (body.faq || [])
    .slice(0, 6)
    .filter((f) => f && typeof f.question === 'string' && typeof f.answer === 'string')
    .map((f) => ({ question: clip(f.question, 300), answer: clip(f.answer, 2000) }));
  return { question: redact(question), faq, contact: clip(body.contact, 300) };
}

async function todaysCounts() {
  try {
    const [live] = await sequelize.query(
      `SELECT COUNT(*) FILTER (WHERE session_status = 'active') AS inside,
              COUNT(*) AS entries, COUNT(DISTINCT employee_code) AS visitors
         FROM library_sessions WHERE entry_time >= CURRENT_DATE`,
      { type: QueryTypes.SELECT },
    );
    const [circ] = await sequelize.query(
      'SELECT issued, returned FROM koha_circulation_daily WHERE day = CURRENT_DATE',
      { type: QueryTypes.SELECT },
    );
    const lines = [`People in the library right now: ${live.inside}. Entries today: ${live.entries} (${live.visitors} different people).`];
    if (circ) lines.push(`Books issued today: ${circ.issued}. Returned today: ${circ.returned}.`);
    return lines.join('\n');
  } catch {
    return '';
  }
}

function buildPrompt({ question, faq, contact }, counts) {
  const parts = [];
  if (faq.length) parts.push(`Library FAQ entries that may be relevant:\n${faq.map((f, i) => `${i + 1}. Q: ${f.question}\n   A: ${f.answer}`).join('\n')}`);
  if (counts) parts.push(`Today's overall figures (no personal data):\n${counts}`);
  if (contact) parts.push(`Library contact line: ${contact}`);
  parts.push(`Question from a library staff member:\n${question}`);
  return parts.join('\n\n');
}

// ---------------------------------------------------------------- handlers
function getStatus(req, res) {
  const cfg = geminiConfig();
  res.json({ ai: cfg.configured, model: cfg.configured ? cfg.model : null });
}

async function ask(req, res) {
  const cfg = geminiConfig();
  if (!cfg.configured) {
    return res.status(503).json({ code: 'AI_NOT_CONFIGURED', message: 'The AI assistant is not switched on.' });
  }
  const input = readBody(req.body);
  if (input.error) return res.status(400).json({ code: 'BAD_REQUEST', message: input.error });

  const now = Date.now();
  const user = String(req.user?.userId ?? 'anon');
  if (!allow(`u:${user}:min`, PER_USER_PER_MINUTE, 60_000, now)
    || !allow(`u:${user}:day`, PER_USER_PER_DAY, 86_400_000, now)
    || !allow('all:min', ALL_USERS_PER_MINUTE, 60_000, now)) {
    return res.status(429).json({ code: 'AI_BUSY', message: 'Too many AI questions just now. Please wait a minute.' });
  }

  try {
    const { text, model } = await generate({ system: SYSTEM, prompt: buildPrompt(input, await todaysCounts()) }, cfg);
    return res.json({ answer: text, model, source: 'gemini' });
  } catch (e) {
    const code = e instanceof AiError ? e.code : 'UNAVAILABLE';
    console.error(`[assistant] Gemini ${code}: ${e.message}`);
    if (code === 'RATE_LIMITED') return res.status(429).json({ code: 'AI_BUSY', message: 'The free AI limit has been reached for now.' });
    if (code === 'BLOCKED') return res.status(422).json({ code: 'AI_BLOCKED', message: 'The AI declined to answer that question.' });
    return res.status(502).json({ code: 'AI_UNAVAILABLE', message: 'The AI assistant is not answering right now.' });
  }
}

module.exports = { getStatus, ask, redact, buildPrompt, resetLimits, SYSTEM };
