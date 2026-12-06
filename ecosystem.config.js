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
  ],
};
