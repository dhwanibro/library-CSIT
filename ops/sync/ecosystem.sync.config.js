// eSSL -> PostgreSQL sync job. Runs on the host (needs the MS ODBC Driver 18 + uv), supervised by PM2.
//   pm2 start ops/sync/ecosystem.sync.config.js
const path = require('path');
module.exports = {
  apps: [{
    name: 'library-sync',
    script: '/home/library/.local/bin/uv',
    args: 'run python sync/library_sync.py',
    cwd: path.resolve(__dirname, '..', '..', 'backend'),
    interpreter: 'none',
    autorestart: true,
    restart_delay: 10000,
    exp_backoff_restart_delay: 500,
    merge_logs: true,
    time: true,
  }],
};
