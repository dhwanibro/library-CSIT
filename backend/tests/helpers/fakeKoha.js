// tests/helpers/fakeKoha.js — a tiny stand-in for Koha's svc/report, svc/authentication and REST API,
// shaped like the real responses. Staff interface at `${url}`, OPAC at `${url}/opac`.
const http = require('http');

const CIRC_ID = 41;
const COLL_ID = 42;

function defaultState() {
  return {
    user: 'dashboard',
    password: 'pw-123',
    clientId: 'client-1',
    clientSecret: 'secret-1',
    sessions: new Set(),
    tokens: new Set(),
    logins: 0,
    tokenRequests: 0,
    down: false,
    reports: {
      [CIRC_ID]: {
        public: true,
        rows: ([day]) => (day === '2026-12-01'
          ? [{ type: 'issue', n: 42 }, { type: 'return', n: 37 }, { type: 'renew', n: 5 }]
          : [{ type: 'issue', n: 3 }, { type: 'return', n: 1 }]),
      },
      [COLL_ID]: { public: true, rows: () => [{ titles: 41250, items: 58310, on_loan: 912 }] },
    },
    biblios: [
      { biblio_id: 101, title: 'Principles of corporate finance /', subtitle: null, author: 'Brealey, Richard A.,', copyright_date: 2020, isbn: '9781260565553 (pbk.)' },
      { biblio_id: 102, title: 'Corporate finance :', subtitle: 'theory and practice', author: 'Damodaran, Aswath.', publication_year: '2014', isbn: null },
    ],
    items: [
      { item_id: 1, biblio_id: 101, checked_out_date: null, lost_status: 0, withdrawn: 0, not_for_loan_status: 0 },
      { item_id: 2, biblio_id: 101, checked_out_date: '2026-11-30', lost_status: 0, withdrawn: 0, not_for_loan_status: 0 },
      { item_id: 3, biblio_id: 102, checked_out_date: null, lost_status: 1, withdrawn: 0, not_for_loan_status: 0 },
    ],
  };
}

const readBody = (req) => new Promise((resolve) => {
  let data = '';
  req.on('data', (c) => { data += c; });
  req.on('end', () => resolve(data));
});

function send(res, status, body, headers = {}) {
  const json = typeof body !== 'string';
  res.writeHead(status, { 'Content-Type': json ? 'application/json' : 'text/xml', ...headers });
  res.end(json ? JSON.stringify(body) : body);
}

function cookieSession(req) {
  const m = (req.headers.cookie || '').match(/CGISESSID=([^;]+)/);
  return m ? m[1] : null;
}

function bearerOrBasic(req, state) {
  const h = req.headers.authorization || '';
  if (h.startsWith('Bearer ')) return state.tokens.has(h.slice(7));
  if (h.startsWith('Basic ')) return Buffer.from(h.slice(6), 'base64').toString() === `${state.user}:${state.password}`;
  return false;
}

/** Minimal DBIx-style matcher for the queries the client sends. */
function matchBiblio(b, q) {
  const likes = (q['-or'] || []).map((cond) => {
    const [field, op] = Object.entries(cond)[0];
    const pattern = String(op['-like']).replace(/\\([%_\\])/g, '$1').replace(/^%|%$/g, '').toLowerCase();
    return String(b[field] || '').toLowerCase().includes(pattern);
  });
  return likes.some(Boolean);
}

async function handle(req, res, state) {
  if (state.down) return send(res, 500, { errors: [{ message: 'Internal Server Error.' }] });
  const url = new URL(req.url, 'http://x');
  const opac = url.pathname.startsWith('/opac/');
  const p = opac ? url.pathname.slice(5) : url.pathname;

  if (p === '/cgi-bin/koha/svc/authentication' && req.method === 'POST') {
    const body = new URLSearchParams(await readBody(req));
    if (body.get('userid') === state.user && body.get('password') === state.password) {
      state.logins += 1;
      const sid = `sess-${state.logins}`;
      state.sessions.add(sid);
      return send(res, 200, '<?xml version="1.0"?><response><status>ok</status></response>', { 'Set-Cookie': `CGISESSID=${sid}; path=/; HttpOnly` });
    }
    return send(res, 200, '<?xml version="1.0"?><response><status>failed</status></response>');
  }

  if (p === '/cgi-bin/koha/svc/report') {
    const report = state.reports[url.searchParams.get('id')];
    if (!opac && !state.sessions.has(cookieSession(req))) {
      return send(res, 403, '<?xml version="1.0"?><response><status>failed</status></response>');
    }
    if (!report) return send(res, 500, 'There is no such report.');
    if (opac && !report.public) return send(res, 500, 'Sorry this report is not public');
    if (report.error) return send(res, 200, [{ queryerr: report.error }]);
    const rows = report.rows(url.searchParams.getAll('sql_params'));
    const annotated = url.searchParams.get('annotated') === '1';
    return send(res, 200, annotated ? rows : rows.map((r) => Object.values(r)));
  }

  if (p === '/api/v1/oauth/token' && req.method === 'POST') {
    const body = new URLSearchParams(await readBody(req));
    if (body.get('client_id') !== state.clientId || body.get('client_secret') !== state.clientSecret) {
      return send(res, 400, { error: 'unauthorized_client' });
    }
    state.tokenRequests += 1;
    const token = `tok-${state.tokenRequests}`;
    state.tokens.add(token);
    return send(res, 200, { access_token: token, token_type: 'Bearer', expires_in: 3600 });
  }

  if (p.startsWith('/api/v1/')) {
    if (!bearerOrBasic(req, state)) return send(res, 401, { error: 'Authentication failure.' });
    const q = JSON.parse(url.searchParams.get('q') || '{}');
    if (p === '/api/v1/biblios') {
      const per = Number(url.searchParams.get('_per_page') || 20);
      return send(res, 200, state.biblios.filter((b) => matchBiblio(b, q)).slice(0, per));
    }
    if (p === '/api/v1/items') {
      if (state.itemsForbidden) return send(res, 403, { error: 'Forbidden' });
      const ids = q.biblio_id?.['-in'] || [];
      return send(res, 200, state.items.filter((i) => ids.includes(i.biblio_id)));
    }
  }
  return send(res, 404, { error: 'not found' });
}

async function startFakeKoha(port = 0) {
  const state = defaultState();
  const server = http.createServer((req, res) => {
    handle(req, res, state).catch((e) => send(res, 500, { error: e.message }));
  });
  await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  return {
    url,
    opacUrl: `${url}/opac`,
    state,
    reset: () => Object.assign(state, defaultState()),
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

module.exports = { startFakeKoha, CIRC_ID, COLL_ID };

// `node tests/helpers/fakeKoha.js 4900` runs it for a local end-to-end check
if (require.main === module) {
  startFakeKoha(Number(process.argv[2]) || 4900).then((k) => console.log(`fake Koha on ${k.url} (OPAC ${k.opacUrl})`));
}
