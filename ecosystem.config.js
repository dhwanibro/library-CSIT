// ecosystem.config.js - PM2 Configuration
// Run both Node.js backend and Python chatbot together

module.exports = {
  apps: [
    {
      name: 'library-backend',
      script: './app.js',
      cwd: './backend',
      instances: 1,
      exec_mode: 'cluster',
      env: {
        UV_BINARY: '/home/library/.local/bin/uv',
      },
      env_file: './backend/.env',  // Load environment variables from .env file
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
      name: 'library-chatbot',
      script: '/home/library/.local/bin/uv',
      args: 'run python gemma_code.py',
      cwd: './backend/chat_bot',
      instances: 1,
      exec_mode: 'fork',
      env: {
        PYTHONUNBUFFERED: '1',
      },
      env_file: '.env',
      watch: false,
      max_memory_restart: '1G',
      error_file: '../../logs/chatbot-error.log',
      out_file: '../../logs/chatbot-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      merge_logs: true,
      autorestart: true,
      max_restarts: 10,
      min_uptime: '10s',
    }
  ]
};
