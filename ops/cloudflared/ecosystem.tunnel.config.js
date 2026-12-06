// PM2 definition for the library tunnel:  pm2 start ops/cloudflared/ecosystem.tunnel.config.js
const path = require('path');
module.exports = {
  apps: [
    {
      name: 'library-tunnel',
      script: '/usr/local/bin/cloudflared',
      args: ['tunnel', '--config', path.join(__dirname, 'library-csit.yml'), '--no-autoupdate', 'run'],
      interpreter: 'none',
      autorestart: true,
      restart_delay: 5000,
      exp_backoff_restart_delay: 200,
      merge_logs: true,
      time: true,
    },
  ],
};
