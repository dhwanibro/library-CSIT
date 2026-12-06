// PM2 front-end for the library containers. PM2 owns the lifecycle; podman owns isolation.
//   pm2 startOrReload ops/containers/ecosystem.containers.config.js --only library-backend
const path = require('path');
const uid = process.getuid ? process.getuid() : 1000;

module.exports = {
  apps: [
    {
      name: 'library-backend',
      script: path.join(__dirname, 'run.sh'),
      args: 'library-backend',
      interpreter: 'bash',
      cwd: path.resolve(__dirname, '..', '..'),
      // Rootless podman started by PM2 at boot has no login session: point it at the lingering user runtime.
      env: { XDG_RUNTIME_DIR: `/run/user/${uid}`, DBUS_SESSION_BUS_ADDRESS: `unix:path=/run/user/${uid}/bus` },
      autorestart: true,
      restart_delay: 5000,
      exp_backoff_restart_delay: 200,
      kill_timeout: 15000, // SIGINT is forwarded by podman, so shutdown stays graceful
      merge_logs: true,
      time: true,
    },
  ],
};
