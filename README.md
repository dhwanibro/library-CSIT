# Library Management System - Student Tracking

A comprehensive web-based library management system designed for educational institutions to track student library usage, analyze patterns, and provide real-time analytics.

## Overview

This system provides:
- **Real-time Library Occupancy Tracking** - Monitor current library capacity and active sessions
- **Student Library Analytics** - Comprehensive analytics including footfall data, duration statistics, and usage patterns
- **User Authentication & Authorization** - Secure role-based access control with JWT authentication
- **Multi-device Support** - Device fingerprinting and session management
- **Data Synchronization** - Automated sync with institutional database systems
- **Interactive Dashboard** - Visual analytics for library administrators
- **AI-Powered Chatbot** - Natural language queries for library data

## System Architecture

### Technology Stack

**Backend:**
- Node.js with Express.js
- MySQL (library_db database)
- Redis for session management
- JWT for authentication
- Sequelize ORM

**Frontend:**
- React with Vite
- TailwindCSS for styling
- Chart.js for data visualization

**Python Services:**
- Data synchronization scripts
- Library data transfer utilities
- Chatbot service (FastMCP)

**Testing:**
- Jest for unit testing
- Supertest for API testing
- 150 comprehensive tests (100% critical coverage)

## Prerequisites

Before installation, ensure you have the following installed:

- **Node.js** (v16 or higher) - [Download](https://nodejs.org/)
- **MySQL** (v8.0 or higher) - [Download](https://dev.mysql.com/downloads/)
- **Python** (v3.8 or higher) - [Download](https://www.python.org/)
- **npm** (comes with Node.js)
- **PM2** (for process management) - Will be installed during setup
- **uv** (Python package manager) - [Install from Astral](https://github.com/astral-sh/uv)

## Installation & Setup

### 1. Install MySQL

#### Ubuntu/Debian:
```bash
sudo apt update
sudo apt install mysql-server
sudo systemctl start mysql
sudo systemctl enable mysql
sudo mysql_secure_installation
```

#### macOS:
```bash
brew install mysql
brew services start mysql
mysql_secure_installation
```

#### Windows:
Download and install from [MySQL Downloads](https://dev.mysql.com/downloads/mysql/)

### 2. Create Database

```bash
# Login to MySQL
mysql -u root -p

# Create database
CREATE DATABASE library_db;
EXIT;
```

### 3. Initialize Database Schemas

Run all schema files in the `server/schema_initialization/` folder:

```bash
cd server/schema_initialization

# Initialize authentication schema (Users, Roles, Settings)
mysql -u root -p library_db < auth_schema.sql

# Initialize library schema (library_sessions, library_master, etc.)
mysql -u root -p library_db < library_schema.sql

# Initialize database access tracking
mysql -u root -p library_db < database_access_schema.sql

# Create optimized views for analytics
mysql -u root -p library_db < library_views_enhanced.sql
```

### 4. Configure Environment Variables

#### Server Configuration

Create `.env` file in `server/` directory:

```bash
cd server
cp .env.example .env  # If example exists, otherwise create new
```

Edit `server/.env` with your configuration:

```env
# Database Configuration
DB_NAME=library_db
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_HOST=localhost
DB_PORT=3306

# Library Database (same as above for single-db architecture)
LIBRARY_DB_NAME=library_db
LIBRARY_DB_USER=root
LIBRARY_DB_PASSWORD=your_mysql_password
LIBRARY_DB_HOST=localhost
LIBRARY_DB_PORT=3306

# JWT Configuration
JWT_SECRET=your-super-secret-jwt-key-change-this-in-production
TOKEN_ENCRYPTION_KEY=your-token-encryption-key-change-this

# Default Admin Account (used by init-admin.js script)
ADMIN_USERNAME=admin
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=admin@123

# Token Expiration Settings (in minutes for access token, days for refresh token)
ACCESS_TOKEN_EXPIRY=45
REFRESH_TOKEN_EXPIRY=7

# Server Configuration
PORT=3001
NODE_ENV=development



# Email Configuration (for verification emails)
EMAIL_USER=your-email@gmail.com
EMAIL_PASS=your-app-specific-password

# Google OAuth (optional)
GOOGLE_CLIENT_ID=your-google-client-id
GOOGLE_CLIENT_SECRET=your-google-client-secret
GOOGLE_REDIRECT_URI=http://localhost:3001/api/auth/google/callback

# Frontend URL
FRONTEND_URL=http://localhost:5173

# ESSL API Configuration (institutional database sync)
ESSL_API_URL=your-institutional-api-url
ESSL_API_KEY=your-api-key
```

#### Frontend Configuration

Create `.env` file in `Updated frontend code/` directory:

```bash
cd "../Updated frontend code"
cp .env.example .env  # If example exists
```

Edit `Updated frontend code/.env`:

```env
# Must match PORT in server/.env. The frontend reads VITE_API_BASE_URL (not VITE_API_URL);
# if it is missing it falls back to http://localhost:3000/api and login fails with
# "Network error, please check your connection".
VITE_API_BASE_URL=http://localhost:3001/api
VITE_SERVER_URL=http://localhost:3001
VITE_WS_BASE_URL=http://localhost:3001
```

Restart `npm run dev` after changing `.env` (Vite only reads it at startup).

### 5. Install Node.js Dependencies

#### Install Backend Dependencies:
```bash
cd server
npm install
```

#### Install Frontend Dependencies:
```bash
cd "../Updated frontend code"
npm install
```

### 6. Initialize Admin Account

Create the default admin user and roles:

```bash
cd server
node scripts/init-admin.js
```

**Default Admin Credentials:**
The admin credentials are configured in your `.env` file:
- Username: Value of `ADMIN_USERNAME` (default: admin)
- Email: Value of `ADMIN_EMAIL` (default: admin@example.com)
- Password: Value of `ADMIN_PASSWORD` (default: admin@123)


### 7. Install Python Dependencies

#### Install uv (Python Package Manager):

```bash
# macOS/Linux
curl -LsSf https://astral.sh/uv/install.sh | sh

# Windows (PowerShell)
powershell -c "irm https://astral.sh/uv/install.ps1 | iex"
```

#### Setup Python Virtual Environment:

```bash
cd server

# Initialize virtual environment using uv
uv venv

# Activate virtual environment
# Linux/macOS:
source .venv/bin/activate

# Windows:
.venv\Scripts\activate

# Install Python dependencies
uv pip install -r requirements.txt
```

**Or using traditional pip:**

```bash
cd server
python -m venv venv

# Activate virtual environment
# Linux/macOS:
source venv/bin/activate

# Windows:
venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt
```

#### Python Dependencies (requirements.txt):
```
mysql-connector-python>=8.0.0
pandas>=1.5.0
sqlalchemy>=2.0.0
python-dotenv>=1.0.0
requests>=2.28.0
```

### 8. Sync Library Data

Before starting the application, sync library data from your institutional database:

#### Option 1: Last 24 Hours Sync (Quick Start)

```bash
cd server
python library_sync.py
```

This will sync library entry/exit data from the last 24 hours.

#### Option 2: Historical Data Sync (Custom Date Range)

```bash
cd server
python library_transfer_historical.py
```

Follow the prompts to enter:
- Start date (YYYY-MM-DD)
- End date (YYYY-MM-DD)

**Note:** Historical sync may take time depending on the date range.

### 9. Install PM2 (Process Manager)

```bash
npm install -g pm2
```

PM2 will manage your Node.js processes and ensure they stay running.

## Running the Application

### Start Backend Services

From the root directory:

```bash
# Make the script executable (first time only)
chmod +x start-services.sh

# Start both backend and chatbot services
./start-services.sh
```

This will start:
- **Library Backend API** (Port 3001)
- **Library Chatbot Service** (Port 4001)

### Start Frontend Development Server

```bash
cd "Updated frontend code"
npm run dev
```

The frontend will be available at: `http://localhost:5173`

### Verify Services

Check if all services are running:

```bash
pm2 status
```

You should see:
- `library-backend` - online
- `library-chatbot` - online

### View Logs

```bash
# View all logs
pm2 logs

# View backend logs only
pm2 logs library-backend

# View chatbot logs only
pm2 logs library-chatbot

# View last 100 lines
pm2 logs --lines 100
```

## PM2 Commands

```bash
# Restart all services
pm2 restart all

# Stop all services
pm2 stop all

# Delete all processes
pm2 delete all

# Monitor services in real-time
pm2 monit

# Save process list (for auto-restart)
pm2 save

# Setup auto-start on system boot
pm2 startup
```

## Application Access

### Frontend Application
```
http://localhost:5173
```

### Backend API Endpoints
```
Base URL: http://localhost:3001

Authentication:
- POST /api/auth/register
- POST /api/auth/login
- GET  /api/auth/profile

Library Analytics:
- GET /api/library/occupancy/live
- GET /api/library/footfall-filtered
- GET /api/library/batch-wise-count
- GET /api/library/hourly-entries
- GET /api/library/dashboard-summary
... (43 total endpoints)
```

### Chatbot API
```
http://localhost:4001/api/chat
```

## Testing

The application includes comprehensive test coverage (150 tests):

```bash
cd server

# Run all tests
npm test

# Run specific test suite
npm test -- auth.test.js
npm test -- library.test.js
npm test -- integration.test.js

# Run with coverage report
npm test -- --coverage

# Watch mode (for development)
npm test -- --watch
```

**Test Coverage:**
- Unit Tests: 126 tests
- Integration Tests: 24 tests
- Coverage: 100% of critical endpoints

## Scheduled Data Sync

The system includes automated CRON jobs for data synchronization:

**Library Data Sync:** Every 2 hours (syncs last 24 hours of data)

To manually trigger sync:
```bash
cd server
python library_sync.py
```

## Troubleshooting

### Database Connection Issues

```bash
# Verify MySQL is running
sudo systemctl status mysql  # Linux
brew services list | grep mysql  # macOS

# Test database connection
mysql -u root -p library_db -e "SHOW TABLES;"
```

### Port Already in Use

```bash
# Find process using port 3001
lsof -ti:3001 | xargs kill -9  # macOS/Linux
netstat -ano | findstr :3001   # Windows

# Or change PORT in server/.env
```

### PM2 Process Issues

```bash
# Clear all PM2 processes and restart
pm2 delete all
pm2 flush  # Clear logs
./start-services.sh
```

### Python Dependencies Issues

```bash
# Recreate virtual environment
rm -rf venv .venv
uv venv
source .venv/bin/activate  # or venv/bin/activate
uv pip install -r requirements.txt
```

### Node Modules Issues

```bash
# Clear and reinstall
cd server
rm -rf node_modules package-lock.json
npm install

cd "../Updated frontend code"
rm -rf node_modules package-lock.json
npm install
```

## Project Structure

```
StudentTrackingSystem-main/
├── server/
│   ├── schema_initialization/     # Database schema files
│   ├── config/                    # Database & service configs
│   ├── controllers/               # API controllers
│   ├── models/                    # Sequelize models
│   ├── routes/                    # API routes
│   ├── middleware/                # Auth & validation middleware
│   ├── tests/                     # Test suites (150 tests)
│   ├── scripts/                   # Utility scripts
│   ├── chat_bot/                  # Chatbot service
│   ├── library_sync.py            # 24hr data sync script
│   ├── library_transfer_historical.py  # Historical sync
│   ├── .env                       # Environment variables
│   └── package.json               # Node dependencies
│
├── Updated frontend code/
│   ├── src/                       # React components
│   ├── public/                    # Static assets
│   ├── .env                       # Frontend config
│   └── package.json               # Frontend dependencies
│
├── start-services.sh              # Service startup script
├── ecosystem.config.js            # PM2 configuration
└── README.md                      # This file
```

## Security Considerations

1. **Change Default Credentials** - Immediately after setup, login and change the admin password
2. **Environment Variables** - Never commit `.env` files to version control
3. **JWT Secret** - Use a strong, random JWT_SECRET in production
4. **Database Passwords** - Use strong passwords for MySQL
5. **HTTPS** - Enable SSL/TLS in production (certificates in `server/ssl/`)
6. **Rate Limiting** - Enabled by default for API endpoints

## Production Deployment

For production deployment:

1. Set `NODE_ENV=production` in `.env`
2. Configure SSL certificates in `server/ssl/`
3. Use strong JWT_SECRET
4. Configure Redis for session management
5. Enable PM2 auto-restart: `pm2 startup`
6. Save PM2 process list: `pm2 save`
7. Setup reverse proxy (Nginx/Apache)
8. Configure firewall rules
9. Setup automated backups for MySQL database

## Support & Documentation

- **API Documentation**: See `server/test-coverage-analysis.md` for endpoint details
- **Testing Documentation**: See `TESTING_REPORT.md` for testing methodology
- **Database Schema**: Check `server/schema_initialization/` for schema files




