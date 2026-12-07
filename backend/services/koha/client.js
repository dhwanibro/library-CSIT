// services/koha/client.js — talks to Koha. Read-only.
//
//   runReport(id, params)   saved SQL report as JSON, via <staff|opac>/cgi-bin/koha/svc/report
//   searchCatalogue(term)   titles and copy availability, via the REST API (/api/v1/biblios, /api/v1/items)
//
// Errors are thrown as KohaError with a code the API can turn into a plain message. Messages never
// include credentials.

class KohaError extends Error {
  constructor(code, message, status) {
    super(message);
    this.name = 'KohaError';
    this.code = code; // NOT_CONFIGURED | UNREACHABLE | AUTH_FAILED | REPORT_ERROR | BAD_RESPONSE
    this.status = status;
  }
}

const SESSION_COOKIE = 'CGISESSID';

class KohaClient {
  constructor(cfg, { fetchImpl = globalThis.fetch } = {}) {
    this.cfg = cfg;
    this.fetch = fetchImpl;
    this.sessionId = null;
    this.token = null; // { value, expiresAt }
  }

  async request(url, options = {}) {
    let res;
    try {
      res = await this.fetch(url, { ...options, redirect: 'manual', signal: AbortSignal.timeout(this.cfg.timeoutMs) });
    } catch (e) {
      const what = e.name === 'TimeoutError' ? `timed out after ${this.cfg.timeoutMs} ms` : e.cause?.code || e.message;
      throw new KohaError('UNREACHABLE', `Koha could not be reached (${what})`);
    }
    if (res.status >= 300 && res.status < 400) {
      const to = res.headers.get('location') || 'another address';
      throw new KohaError('BAD_RESPONSE', `Koha redirected to ${to}; set the Koha URL in backend/.env to that address`, res.status);
    }
    const body = await res.text();
    return { res, body };
  }

  // ------------------------------------------------------------ saved SQL reports

  async login() {
    const { staffUrl, user, password } = this.cfg;
    const { res, body } = await this.request(`${staffUrl}/cgi-bin/koha/svc/authentication`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ userid: user, password }).toString(),
    });
    const cookies = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [res.headers.get('set-cookie') || ''];
    const match = cookies.join(';').match(new RegExp(`${SESSION_COOKIE}=([^;,\\s]+)`));
    if (!res.ok || !/<status>\s*ok\s*<\/status>/i.test(body) || !match) {
      throw new KohaError('AUTH_FAILED', 'Koha rejected the staff login (check KOHA_USER / KOHA_PASSWORD and its permissions)', res.status);
    }
    this.sessionId = match[1];
  }

  async runReport(id, params = [], { retried = false } = {}) {
    const { reportAccess, staffUrl, opacUrl } = this.cfg;
    if (!reportAccess) throw new KohaError('NOT_CONFIGURED', 'Koha reports are not configured');
    const staff = reportAccess === 'staff';
    if (staff && !this.sessionId) await this.login();

    const qs = new URLSearchParams({ id: String(id), annotated: '1' });
    params.forEach((p) => qs.append('sql_params', String(p)));
    const base = staff ? staffUrl : opacUrl;
    const { res, body } = await this.request(`${base}/cgi-bin/koha/svc/report?${qs}`, {
      headers: { Accept: 'application/json', ...(staff ? { Cookie: `${SESSION_COOKIE}=${this.sessionId}` } : {}) },
    });

    let data;
    try {
      data = JSON.parse(body);
    } catch {
      data = undefined;
    }
    // An expired session comes back as 401/403 or an XML/HTML page instead of JSON: log in again once.
    if (staff && !retried && (res.status === 401 || res.status === 403 || data === undefined)) {
      this.sessionId = null;
      return this.runReport(id, params, { retried: true });
    }
    if (res.status === 401 || res.status === 403) {
      throw new KohaError('AUTH_FAILED', `Koha refused report ${id} (is it marked public, or does the staff login have "catalogue" permission?)`, res.status);
    }
    if (!res.ok || data === undefined) {
      throw new KohaError('BAD_RESPONSE', `Koha report ${id} did not return JSON (HTTP ${res.status})`, res.status);
    }
    if (!Array.isArray(data)) throw new KohaError('BAD_RESPONSE', `Koha report ${id} returned an unexpected format`);
    // Koha returns SQL errors as [{queryerr: …}] / [{sqlerr: …}] instead of rows
    const err = data.find((r) => r && !Array.isArray(r) && typeof r === 'object' && (r.queryerr || r.sqlerr));
    if (err) throw new KohaError('REPORT_ERROR', `Koha report ${id} failed: ${String(err.queryerr || err.sqlerr).slice(0, 200)}`);
    return data;
  }

  // ------------------------------------------------------------ REST API

  async authHeader() {
    const { apiAuth, staffUrl, clientId, clientSecret, user, password } = this.cfg;
    if (apiAuth === 'basic') return `Basic ${Buffer.from(`${user}:${password}`).toString('base64')}`;
    if (apiAuth !== 'oauth') throw new KohaError('NOT_CONFIGURED', 'The Koha REST API is not configured');
    if (this.token && this.token.expiresAt > Date.now()) return `Bearer ${this.token.value}`;
    const { res, body } = await this.request(`${staffUrl}/api/v1/oauth/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: new URLSearchParams({ grant_type: 'client_credentials', client_id: clientId, client_secret: clientSecret }).toString(),
    });
    let data;
    try {
      data = JSON.parse(body);
    } catch {
      data = {};
    }
    if (!res.ok || !data.access_token) {
      throw new KohaError('AUTH_FAILED', 'Koha rejected the API client (check KOHA_CLIENT_ID / KOHA_CLIENT_SECRET and RESTOAuth2ClientCredentials)', res.status);
    }
    const ttl = Number(data.expires_in) > 0 ? Number(data.expires_in) : 3600;
    this.token = { value: data.access_token, expiresAt: Date.now() + Math.max(ttl - 60, 30) * 1000 };
    return `Bearer ${this.token.value}`;
  }

  async apiGet(path, query = {}, { retried = false } = {}) {
    const qs = new URLSearchParams(query).toString();
    const { res, body } = await this.request(`${this.cfg.staffUrl}/api/v1${path}${qs ? `?${qs}` : ''}`, {
      headers: { Accept: 'application/json', Authorization: await this.authHeader() },
    });
    if (res.status === 401 && this.cfg.apiAuth === 'oauth' && !retried) {
      this.token = null;
      return this.apiGet(path, query, { retried: true });
    }
    if (res.status === 401 || res.status === 403) {
      throw new KohaError('AUTH_FAILED', `Koha refused ${path} (the API user needs "catalogue" permission)`, res.status);
    }
    if (!res.ok) throw new KohaError('BAD_RESPONSE', `Koha ${path} answered HTTP ${res.status}`, res.status);
    try {
      return JSON.parse(body);
    } catch {
      throw new KohaError('BAD_RESPONSE', `Koha ${path} did not return JSON`);
    }
  }

  /**
   * Search titles and authors. Returns up to `limit` records with copy counts:
   * [{ biblio_id, title, author, year, isbn, items_total, items_available, opac_url }]
   * items_* are null if Koha wouldn't list the copies (the titles are still returned).
   */
  async searchCatalogue(term, limit = 8) {
    const like = `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    const q = { '-or': [{ title: { '-like': like } }, { author: { '-like': like } }] };
    const biblios = await this.apiGet('/biblios', { q: JSON.stringify(q), _per_page: String(limit), _page: '1' });
    if (!Array.isArray(biblios)) throw new KohaError('BAD_RESPONSE', 'Koha /biblios returned an unexpected format');

    const ids = biblios.map((b) => b.biblio_id).filter((id) => id !== undefined && id !== null);
    let copies = null;
    if (ids.length) {
      try {
        const items = await this.apiGet('/items', { q: JSON.stringify({ biblio_id: { '-in': ids } }), _per_page: '1000' });
        if (Array.isArray(items)) {
          copies = new Map(ids.map((id) => [id, { total: 0, available: 0 }]));
          items.forEach((it) => {
            const c = copies.get(it.biblio_id);
            if (!c) return;
            c.total += 1;
            const out = it.checked_out_date || it.lost_status || it.withdrawn || it.not_for_loan_status;
            if (!out) c.available += 1;
          });
        }
      } catch (e) {
        if (e.code === 'UNREACHABLE') throw e;
        copies = null; // titles without availability are still useful
      }
    }

    const { opacUrl } = this.cfg;
    return biblios.map((b) => {
      const c = copies?.get(b.biblio_id);
      const year = b.copyright_date || b.publication_year || null;
      return {
        biblio_id: b.biblio_id,
        title: [b.title, b.subtitle].map(stripIsbd).filter(Boolean).join(': ') || 'Untitled',
        author: b.author ? String(b.author).replace(/[,.]\s*$/, '') : null,
        year: year ? Number(String(year).match(/\d{4}/)?.[0]) || null : null,
        isbn: b.isbn ? String(b.isbn).split(/[\s|]/)[0] : null,
        items_total: c ? c.total : null,
        items_available: c ? c.available : null,
        opac_url: opacUrl ? `${opacUrl}/cgi-bin/koha/opac-detail.pl?biblionumber=${encodeURIComponent(b.biblio_id)}` : null,
      };
    });
  }
}

// MARC titles end in cataloguing punctuation ("Corporate finance :", "Principles /")
function stripIsbd(v) {
  return v ? String(v).replace(/[\s/:;,.=]+$/, '').trim() : '';
}

// ------------------------------------------------------------ report parsing

const count = (v, what) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0) throw new KohaError('BAD_RESPONSE', `Koha returned a non-numeric ${what}: ${JSON.stringify(v)}`);
  return n;
};
const lowerKeys = (row) => Object.fromEntries(Object.entries(row).map(([k, v]) => [k.toLowerCase(), v]));

/** Rows of (type, count) for one day → { issued, returned, renewed }. Accepts annotated or plain rows. */
function parseCirculation(rows) {
  const out = { issued: 0, returned: 0, renewed: 0 };
  const field = { issue: 'issued', return: 'returned', renew: 'renewed' };
  rows.forEach((row) => {
    let type;
    let n;
    if (Array.isArray(row)) [type, n] = row;
    else {
      const r = lowerKeys(row);
      type = r.type;
      n = r.n ?? r.count ?? r['count(*)'] ?? r.total;
    }
    const key = field[String(type || '').trim().toLowerCase()];
    if (key) out[key] += count(n, `${type} count`);
  });
  return out;
}

/** One row (titles, items, on_loan) → { titles, items, on_loan }. */
function parseCollection(rows) {
  if (!rows.length) throw new KohaError('BAD_RESPONSE', 'The Koha collection report returned no rows');
  const row = rows[0];
  if (Array.isArray(row)) {
    const [titles, items, onLoan = 0] = row;
    return { titles: count(titles, 'titles'), items: count(items, 'items'), on_loan: count(onLoan, 'on_loan') };
  }
  const r = lowerKeys(row);
  return { titles: count(r.titles, 'titles'), items: count(r.items, 'items'), on_loan: count(r.on_loan ?? 0, 'on_loan') };
}

module.exports = { KohaClient, KohaError, parseCirculation, parseCollection };
