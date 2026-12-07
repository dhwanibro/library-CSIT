// services/koha/config.js — Koha settings from backend/.env, read at call time.
// See KOHA_SETUP.md for what each setting is and how the library creates the reports.

const trimUrl = (v) => (v || '').trim().replace(/\/+$/, '');
const posInt = (v, fallback) => (/^\d+$/.test(String(v || '').trim()) && Number(v) > 0 ? Number(v) : fallback);
const reportId = (v) => (/^\d+$/.test(String(v || '').trim()) ? String(Number(v)) : null);

function kohaConfig(env = process.env) {
  const staffUrl = trimUrl(env.KOHA_STAFF_URL);
  const opacUrl = trimUrl(env.KOHA_OPAC_URL);
  const user = (env.KOHA_USER || '').trim();
  const password = env.KOHA_PASSWORD || '';
  const clientId = (env.KOHA_CLIENT_ID || '').trim();
  const clientSecret = env.KOHA_CLIENT_SECRET || '';

  // Saved SQL reports: run through the staff interface when a staff login is given,
  // otherwise through the OPAC (the reports must then be marked "public" in Koha).
  let reportAccess = null;
  if (staffUrl && user && password) reportAccess = 'staff';
  else if (opacUrl) reportAccess = 'public';

  const circulationReportId = reportId(env.KOHA_REPORT_CIRCULATION_ID);
  const collectionReportId = reportId(env.KOHA_REPORT_COLLECTION_ID);

  // REST API (catalogue search): OAuth2 client credentials, or HTTP Basic with the staff login.
  let apiAuth = null;
  if (staffUrl && clientId && clientSecret) apiAuth = 'oauth';
  else if (staffUrl && user && password) apiAuth = 'basic';

  return {
    staffUrl,
    opacUrl,
    user,
    password,
    clientId,
    clientSecret,
    reportAccess,
    apiAuth,
    circulationReportId,
    collectionReportId,
    circulationConfigured: Boolean(reportAccess && circulationReportId),
    collectionConfigured: Boolean(reportAccess && collectionReportId),
    searchConfigured: Boolean(apiAuth),
    syncMinutes: posInt(env.KOHA_SYNC_MINUTES, 5),
    timeoutMs: posInt(env.KOHA_TIMEOUT_MS, 8000),
  };
}

module.exports = { kohaConfig };
