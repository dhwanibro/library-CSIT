// services/ai/gemini.js — one call to the Gemini API (generateContent). Server-side only, so the
// API key never reaches the browser.
//
// Free-tier note: Google may use free-tier prompts and answers to improve its products, and people
// may review them. Callers must not send names, IDs or other personal data (see assistantController).

class AiError extends Error {
  constructor(code, message, status) {
    super(message);
    this.name = 'AiError';
    this.code = code; // NOT_CONFIGURED | RATE_LIMITED | AUTH_FAILED | BLOCKED | UNAVAILABLE
    this.status = status;
  }
}

const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const MODEL_RE = /^[\w.-]{3,80}$/;

function geminiConfig(env = process.env) {
  const apiKey = (env.GEMINI_API_KEY || '').trim();
  const model = MODEL_RE.test((env.GEMINI_MODEL || '').trim()) ? env.GEMINI_MODEL.trim() : DEFAULT_MODEL;
  const base = (env.GEMINI_API_BASE || 'https://generativelanguage.googleapis.com').replace(/\/+$/, '');
  const timeoutMs = /^\d+$/.test(String(env.GEMINI_TIMEOUT_MS || '')) ? Number(env.GEMINI_TIMEOUT_MS) : 15000;
  return { configured: Boolean(apiKey), apiKey, model, base, timeoutMs };
}

/**
 * @param {{ system: string, prompt: string, maxOutputTokens?: number }} input
 * @returns {Promise<{ text: string, model: string }>}
 */
async function generate({ system, prompt, maxOutputTokens = 700 }, cfg = geminiConfig(), fetchImpl = globalThis.fetch) {
  if (!cfg.configured) throw new AiError('NOT_CONFIGURED', 'GEMINI_API_KEY is not set');
  let res;
  try {
    res = await fetchImpl(`${cfg.base}/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cfg.apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        // No temperature/top_p: newer Gemini models reject the old sampling parameters
        generationConfig: { maxOutputTokens },
      }),
      signal: AbortSignal.timeout(cfg.timeoutMs),
    });
  } catch (e) {
    throw new AiError('UNAVAILABLE', e.name === 'TimeoutError' ? 'Gemini took too long to answer' : 'Gemini could not be reached');
  }

  let data = {};
  try {
    data = await res.json();
  } catch {
    data = {};
  }
  const apiMessage = String(data?.error?.message || '').slice(0, 200);
  if (res.status === 429) throw new AiError('RATE_LIMITED', 'The Gemini free-tier limit has been reached for now', 429);
  if (res.status === 401 || res.status === 403 || (res.status === 400 && /api key/i.test(apiMessage))) {
    throw new AiError('AUTH_FAILED', 'Gemini rejected the API key (check GEMINI_API_KEY)', res.status);
  }
  if (res.status === 404) throw new AiError('UNAVAILABLE', `Gemini model "${cfg.model}" was not found (check GEMINI_MODEL)`, 404);
  if (!res.ok) throw new AiError('UNAVAILABLE', `Gemini answered HTTP ${res.status}${apiMessage ? `: ${apiMessage}` : ''}`, res.status);

  if (data?.promptFeedback?.blockReason) throw new AiError('BLOCKED', 'Gemini declined to answer this question');
  const candidate = data?.candidates?.[0];
  const text = (candidate?.content?.parts || []).map((p) => p.text || '').join('').trim();
  if (!text) {
    throw new AiError(candidate?.finishReason === 'SAFETY' ? 'BLOCKED' : 'UNAVAILABLE', 'Gemini returned an empty answer');
  }
  return { text, model: cfg.model };
}

module.exports = { generate, geminiConfig, AiError, DEFAULT_MODEL };
