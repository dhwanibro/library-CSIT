// server.js (Express backend)
const express = require('express');
const cors = require('cors');
const bodyParser = require("body-parser");
const cron = require("node-cron");
require('dotenv').config();
const https = require('https');
const http = require('http'); // Add this for HTTP fallback
const fs = require('fs');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');

// Import database connection
const sequelize = require("./config/database.js");

// REMOVED: Cron jobs and services not related to library
// Only keeping essential auth and library routes

// Socket support is optional for library system
// Library analytics doesn't require real-time WebSocket features
let setupSocket = (server) => {
  return {
    on: () => {},
    emit: () => {},
    sockets: { emit: () => {} }
  };
};

const authRoutes = require('./routes/authRoutes');
const libraryRoutes = require('./routes/libraryRoutes');
const { createProxyMiddleware } = require('http-proxy-middleware');

const app = express();

app.use(helmet());
app.use(cookieParser());

// SSL certificate paths - use environment variables or fallback to hardcoded paths
const sslCertPath = process.env.SSL_CERT_PATH || '/opt/View/sslcertificates/studenttracking.crt';
const sslKeyPath = process.env.SSL_KEY_PATH || '/opt/View/sslcertificates/studenttracking.key';
const sslCaPath = process.env.SSL_CA_PATH || '/opt/View/sslcertificates/ca_bundle.crt';

let httpsOptions;
let server;
try {
  httpsOptions = {
    cert: fs.readFileSync(sslCertPath),
    key: fs.readFileSync(sslKeyPath),
    ca: fs.readFileSync(sslCaPath)
  };
  console.log('SSL certificates loaded successfully');
  // Create HTTPS server
  server = https.createServer(httpsOptions, app);
} catch (error) {
  console.log('SSL certificates not found, running in HTTP mode:', error.message);
  // Create HTTP server as fallback
  server = http.createServer(app);
}

// Bind Socket.IO
const io = setupSocket(server);

// REMOVED: Queue dashboard controller IO setup
// const queueDashboardController = require('./controllers/queueDashboardController');
// queueDashboardController.setIo(io);

// Middleware
// Allow both production and development origins
const allowedOrigins = [
  process.env.FRONTEND_URL || 'http://localhost:5173',  // Configurable frontend URL
  'http://localhost:3000',                               // Backend (for testing)
  'http://localhost:5174',                               // Alternative dev port
  'https://localhost:5173',                              // HTTPS local
  'https://localhost:5174',                              // HTTPS alternative
  'http://172.16.141.97:5173',                          // Network IP frontend
  'http://172.16.141.97:5174',
   'http://192.168.8.10:3001',
'https://flamelibraryanalytics.in',
'https://www.flamelibraryanalytics.in',
'http://flamelibraryanalytics.in'
                           // Network IP alternative
];

// Dev tunnel pattern matching
const isDevTunnel = (origin) => {
  return origin && (
    origin.includes('devtunnels.ms') ||    // VS Code dev tunnels
    origin.includes('ngrok.io') ||         // ngrok tunnels
    origin.includes('loca.lt') ||          // localtunnel
    origin.includes('localhost') ||        // localhost variants
    origin.includes('127.0.0.1')           // IP localhost
  );
};

app.use(cors({
  origin: function(origin, callback) {
    // Allow requests with no origin (like mobile apps, Postman, or curl)
    if (!origin) return callback(null, true);
    
    // Check if origin is in allowed list or is a dev tunnel
    if (allowedOrigins.indexOf(origin) !== -1 || isDevTunnel(origin)) {
      callback(null, true);
    } else {
      console.warn(`⚠️  CORS blocked origin: ${origin}`);
      // In development, still allow but log warning
      // In production, uncomment below to actually block:
      // callback(new Error('Not allowed by CORS'));
      callback(null, true);
    }
  },
  credentials: true // Allow credentials (cookies) if needed
}));

// Chatbot proxy MUST come BEFORE bodyParser to avoid consuming request body
// This allows frontend to use a single endpoint while keeping chatbot separate
const { validateTokenForChatbot } = require('./middleware/auth');

const chatbotProxy = createProxyMiddleware({
  target: 'http://127.0.0.1:4001',
  changeOrigin: true,
  pathRewrite: {
    '^/api/chat': '/api/chat', // Keep the same path
  },
  onError: (err, req, res) => {
    console.error('❌ Chatbot proxy error:', err.message);
    res.status(503).json({ 
      error: 'Chatbot service unavailable. Please ensure the Python chatbot server is running.',
      details: err.message 
    });
  },
  onProxyReq: (proxyReq, req, res) => {
    console.log(`🤖 Proxying to chatbot: ${req.method} ${req.path}`);
    // Add internal service header so chatbot can call library APIs
    proxyReq.setHeader('X-Internal-Service', 'chatbot');
  },
  logLevel: 'debug' // Changed to debug for more verbose logging
});

// Apply lightweight authentication middleware to chatbot proxy (no device fingerprint check)
app.use('/api/chat', validateTokenForChatbot, chatbotProxy);

app.use(express.json());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// Routes - SIMPLIFIED: Only Auth and Library
app.use('/api/auth', authRoutes);
app.use('/api/library', libraryRoutes);

// REMOVED: All other routes (students, departments, queues, etc.)
// Keep only what's needed for library management and authentication

// Serve generated PDFs statically (if library needs it)
// app.use('/generated_pdfs', express.static('/opt/View/StudentTrackingSystem/server/generated_pdfs'));

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ message: 'Something went wrong!' });
});

// Default route
app.get("/", (req, res) => {
  res.send("Hello World");
});

// ============================================================
// DISABLED: Non-library CRON jobs (enable when full database is available)
// ============================================================
// Start unified cron job for cacheInOutData and cacheGenderBatchData
// console.log('Starting unified cron job: Caching IN-OUT and gender/batch data every 10 seconds.');
// cron.schedule('*/10 * * * * *', async () => {
//   cacheInOutData();
//   const updatedData = await cacheGenderBatchData();
//   if (updatedData) {
//     io.emit("updateData", updatedData);
//   }
// });
// cacheInOutData(); // Run immediately on start
// cacheGenderBatchData().then((updatedData) => {
//   if (updatedData) {
//     io.emit("updateData", updatedData);
//   }
// });

// Start other cron jobs
// startCityRCCron(io);
// startStudentDetailsCron(io);
// start with default schedule (every 30s)
// startNightoutCron();
// startNightoutBackupCron();
// startNightoutReportCleanup();
// startFlagCron(); 
console.log('⚠️  Non-library CRON jobs disabled (library-only mode)');

// Cleanup old PDFs at midnight every day (skip in test environment)
if (process.env.NODE_ENV !== 'test') {
  const PDF_DIR = '/opt/View/StudentTrackingSystem/server/generated_pdfs';
  cron.schedule('0 0 * * *', async () => {
    try {
      const files = await fs.promises.readdir(PDF_DIR);
      const now = new Date();
      const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const cutoffTime = todayMidnight.getTime();
      for (const file of files) {
        const filePath = path.join(PDF_DIR, file);

        const stats = await fs.promises.stat(filePath);
        if (stats.mtime.getTime() < cutoffTime) {
          await fs.promises.unlink(filePath);
          console.log(`Deleted old PDF: ${file}`);
        }
      }
    } catch (error) {
      console.error('Error cleaning up PDFs:', error);
    }
  });
}

let _server; // will hold our running server

// Function to start server
const startServer = async () => {
  // DISABLED: Database sync (library-only mode - tables not needed)
  // await sequelize.sync();
  console.log('⚠️  Database sync disabled (library-only mode)');
  
  const PORT = process.env.PORT || 3000;
  _server = server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on port ${PORT}`);
    console.log(`🎉 Library API ready at http://localhost:${PORT}/api/library/occupancy/live`);
    // Start syncAttendance with Socket.IO
   // syncAttendance.setIo(io);
   // syncAttendance.startSyncAttendance();
  });
  return _server;
};

// Start server if not in test environment
if (process.env.NODE_ENV !== 'test') {
  startServer().catch(err => console.error('Server start error:', err));
}

// Export for testing
module.exports = { app, startServer };
