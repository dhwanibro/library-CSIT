// ecosystem.config.js - PM2 configuration
//   pm2 start ecosystem.config.js --only library-backend
// The sync job (library-sync) needs the eSSL credentials in backend/.env before it is started.

module.exports = {
  apps: [
    {
      name: 'library-backend',
      script: './app.js',
      cwd: './backend',
      instances: 1,
      exec_mode: 'cluster',
      env: {
        NODE_ENV: 'production',
        TZ: 'Asia/Kolkata',
        UV_BINARY: '/home/library/.local/bin/uv',
      },
      watch: false,
      max_memory_restart: '500M',
      error_file: '../logs/backend-error.log',
      out_file: '../logs/backend-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      merge_logs: true,
      autorestart: true,
      max_restarts: 10,
      min_uptime: '10s',
    },
    {
      // eSSL → PostgreSQL sync. Start only after ESSL_* is filled in backend/.env.
      name: 'library-sync',
      script: '/home/library/.local/bin/uv',
      args: 'run python backend/sync/library_sync.py',
      cwd: '.',
      exec_mode: 'fork',
      interpreter: 'none',
      env: { PYTHONUNBUFFERED: '1', TZ: 'Asia/Kolkata' },
      autorestart: true,
      max_restarts: 10,
      min_uptime: '10s',
      error_file: './logs/sync-error.log',
      out_file: './logs/sync-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      merge_logs: true,
    },
  ],
};
