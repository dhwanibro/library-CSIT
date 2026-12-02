// config/http.js
// Safe response handling shared by every fetch() call.
//
// Why this exists: when the API server is down, Apache (or Vercel / Vite) answers /api/* with an
// HTML page (503 "Service Unavailable", or the SPA's index.html). Calling response.json() on that
// throws "Unexpected token '<', "<!DOCTYPE "... is not valid JSON", which is what users saw on the
// login page. These helpers turn any non-JSON reply into a plain-English error instead.

export class ApiError extends Error {
  constructor(message, { status = 0, code = 'UNKNOWN', data = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

export const CONTACT_LINE = 'If this keeps happening, contact the library at library@flame.edu.in or FLAME IT.';

export function friendlyStatusMessage(status) {
  if (status === 0) return 'We could not reach the server. Check your internet connection and try again.';
  if (status === 404) return 'The server could not find this service. The dashboard may need to be updated.';
  if (status === 429) return 'Too many attempts. Please wait a minute and try again.';
  if (status === 502 || status === 503 || status === 504) {
    return 'The library analytics server is not responding right now. Please try again in a few minutes.';
  }
  if (status >= 500) return 'Something went wrong on the server. Please try again in a few minutes.';
  return 'Something went wrong. Please try again.';
}

/**
 * Reads a fetch() Response as JSON without ever throwing a JSON syntax error.
 * Returns { ok, status, data }. If the body is not JSON (HTML error page, empty body),
 * data is null and `htmlError` is true.
 */
export async function readJsonSafely(response) {
  const contentType = response.headers.get('content-type') || '';
  let text = '';
  try {
    text = await response.text();
  } catch {
    text = '';
  }
  if (!text) return { ok: response.ok, status: response.status, data: null, htmlError: !response.ok };

  const looksLikeJson = contentType.includes('application/json') || /^[\s]*[{[]/.test(text);
  if (looksLikeJson) {
    try {
      return { ok: response.ok, status: response.status, data: JSON.parse(text), htmlError: false };
    } catch {
      /* fall through */
    }
  }
  return { ok: response.ok, status: response.status, data: null, htmlError: true };
}

/**
 * fetch() wrapper: returns parsed JSON for 2xx, throws ApiError with a human message otherwise.
 * Network failures (server unreachable, CORS) become status 0.
 */
export async function fetchJson(url, options = {}) {
  let response;
  try {
    response = await fetch(url, options);
  } catch {
    throw new ApiError(friendlyStatusMessage(0), { status: 0, code: 'NETWORK' });
  }
  const { ok, status, data, htmlError } = await readJsonSafely(response);
  if (ok && !htmlError) return data ?? {};
  if (htmlError || !data) {
    // A 200 with HTML means /api is being served by the website instead of the API server
    const effectiveStatus = ok ? 503 : status;
    throw new ApiError(friendlyStatusMessage(effectiveStatus), { status: effectiveStatus, code: 'NOT_JSON' });
  }
  throw new ApiError(data.message || data.error || friendlyStatusMessage(status), {
    status,
    code: data.code || 'HTTP_ERROR',
    data,
  });
}
