// app.js — FLAME Library Analytics API (Express)
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const express = require('express');
const cors = require('cors');
const cron = require('node-cron');
const https = require('https');
const http = require('http');
const fs = require('fs');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const compression = require('compression');

const isProduction = process.env.NODE_ENV === 'production';
if (isProduction && String(process.env.AUTH_DEV_LOG_CODES).toLowerCase() === 'true') {
  // Dev codes would let anyone with log access sign in as anyone
  throw new Error('AUTH_DEV_LOG_CODES must not be enabled when NODE_ENV=production');
}

const sequelize = require('./config/database');
const authRoutes = require('./routes/authRoutes');
const libraryRoutes = require('./routes/libraryRoutes');
const reportRoutes = require('./routes/reportRoutes');
const kohaRoutes = require('./routes/kohaRoutes');
const peopleRoutes = require('./routes/peopleRoutes');
const assistantRoutes = require('./routes/assistantRoutes');
const forecastRoutes = require('./routes/forecastRoutes');
const { startKohaScheduler } = require('./services/koha/sync');

const app = express();
app.use(helmet());
app.use(compression());
app.use(cookieParser());

// ---------------------------------------------------------------- CORS
// Allowed: FRONTEND_URL + CORS_ORIGINS (comma-separated); in development also any
// http://localhost:<port> / http://127.0.0.1:<port>. Everything else gets a 403.
const allowedOrigins = new Set(
  [process.env.FRONTEND_URL, ...(process.env.CORS_ORIGINS || '').split(',')]
    .map((o) => (o || '').trim().replace(/\/$/, ''))
    .filter(Boolean),
);
const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true); // curl, server-to-server, same-origin GETs
      if (allowedOrigins.has(origin) || (!isProduction && LOCAL_ORIGIN.test(origin))) {
        return callback(null, true);
      }
      const err = new Error('Not allowed by CORS');
      err.status = 403;
      err.code = 'FORBIDDEN';
      return callback(err);
    },
    credentials: true,
  }),
);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ---------------------------------------------------------------- routes
app.use('/api/auth', authRoutes);
app.use('/api/library', libraryRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api', kohaRoutes); // /api/circulation, /api/collection, /api/catalogue
app.use('/api/people', peopleRoutes); // admins only
app.use('/api/assistant', assistantRoutes);
app.use('/api/forecast', forecastRoutes);

// Health check: lets the login page tell "server down" apart from "wrong password"
app.get('/api/health', async (req, res) => {
  let db = 'ok';
  try {
    await Promise.race([
      sequelize.authenticate(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 3000)),
    ]);
  } catch (e) {
    db = 'down';
  }
  res.status(db === 'ok' ? 200 : 503).json({ api: 'ok', db, time: new Date().toISOString() });
});

// Unknown /api routes always answer in JSON, never an HTML page
app.use('/api', (req, res) => {
  res.status(404).json({ code: 'NOT_FOUND', message: `No API route for ${req.method} ${req.originalUrl}` });
});

// Serve the built frontend from the same process (set FRONTEND_DIST to the frontend/dist folder).
// Hashed assets are cached for a year; index.html is never cached so a new build shows up at once.
const frontendDist = process.env.FRONTEND_DIST ? path.resolve(process.env.FRONTEND_DIST) : null;
if (frontendDist && fs.existsSync(path.join(frontendDist, 'index.html'))) {
  app.use(
    express.static(frontendDist, {
      index: false,
      setHeaders(res, filePath) {
        if (filePath.includes(`${path.sep}assets${path.sep}`)) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
      },
    }),
  );
  // A missing hashed asset must be a 404, not the HTML page (a stale tab would otherwise parse HTML as JS)
  app.get('/assets/*', (req, res) => res.status(404).type('text/plain').send('Not found'));
  app.get('*', (req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
}

// Errors are always JSON and never include internal details
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err.code === 'FORBIDDEN') {
    return res.status(403).json({ code: 'FORBIDDEN', message: 'This origin is not allowed to call the API.' });
  }
  const badJson = err.type === 'entity.parse.failed';
  const status = badJson ? 400 : err.status || err.statusCode || 500;
  if (status >= 500) console.error(err.stack || err);
  return res.status(status).json({
    code: badJson || status === 400 ? 'BAD_REQUEST' : 'SERVER_ERROR',
    message: badJson ? 'The request body was not valid JSON.' : 'Something went wrong on the server. Please try again.',
  });
});

// Keep the API alive if a promise rejects without a catch
process.on('unhandledRejection', (reason) => {
  console.error('Unhandled promise rejection:', reason);
});

// ---------------------------------------------------------------- housekeeping
if (process.env.NODE_ENV !== 'test') {
  const PDF_DIR = path.join(__dirname, 'generated_pdfs');
  // Remove generated PDFs older than today, every midnight
  cron.schedule('0 0 * * *', async () => {
    try {
      if (!fs.existsSync(PDF_DIR)) return;
      const cutoff = new Date().setHours(0, 0, 0, 0);
      for (const file of await fs.promises.readdir(PDF_DIR)) {
        const filePath = path.join(PDF_DIR, file);
        // eslint-disable-next-line no-await-in-loop
        const stats = await fs.promises.stat(filePath);
        // eslint-disable-next-line no-await-in-loop
        if (stats.mtime.getTime() < cutoff) await fs.promises.unlink(filePath);
      }
    } catch (error) {
      console.error('Error cleaning up PDFs:', error);
    }
  });
}

// ---------------------------------------------------------------- server
function createServer() {
  // Same certificate locations as before; without them the API serves plain HTTP
  const certPath = process.env.SSL_CERT_PATH || '/opt/View/sslcertificates/studenttracking.crt';
  const keyPath = process.env.SSL_KEY_PATH || '/opt/View/sslcertificates/studenttracking.key';
  const caPath = process.env.SSL_CA_PATH || '/opt/View/sslcertificates/ca_bundle.crt';
  // FORCE_HTTP=true: plain HTTP behind the Cloudflare tunnel even if old certificate files exist
  if (process.env.FORCE_HTTP !== 'true' && fs.existsSync(certPath) && fs.existsSync(keyPath)) {
    const options = { cert: fs.readFileSync(certPath), key: fs.readFileSync(keyPath) };
    if (fs.existsSync(caPath)) options.ca = fs.readFileSync(caPath);
    console.log('SSL certificates loaded, serving HTTPS');
    return https.createServer(options, app);
  }
  return http.createServer(app);
}

const startServer = async () => {
  const PORT = Number(process.env.PORT) || 3001;
  const server = createServer();
  return server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on port ${PORT}`);
    // Koha circulation and collection figures (does nothing until Koha is configured)
    startKohaScheduler({ sequelize });
  });
};

if (process.env.NODE_ENV !== 'test') {
  startServer().catch((err) => console.error('Server start error:', err));
}

module.exports = { app, startServer };
