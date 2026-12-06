#!/bin/bash
# start-services.sh - Start the library API with PM2.
# The eSSL sync job (library-sync) is started separately once ESSL_* is set in backend/.env:
#   pm2 start ecosystem.config.js --only library-sync

echo "Starting FLAME Library Analytics API..."
echo "======================================="

if ! command -v pm2 &> /dev/null; then
    echo "PM2 not found. Installing PM2..."
    npm install -g pm2
fi

mkdir -p logs

echo "Stopping existing instance..."
pm2 delete library-backend 2>/dev/null || true

echo "Starting library-backend..."
pm2 start ecosystem.config.js --only library-backend

echo ""
pm2 status
echo ""
echo "Backend API: http://localhost:3001  (health: /api/health)"
echo ""
echo "View logs:"
echo "  Backend:  pm2 logs library-backend"
echo "  Sync:     pm2 logs library-sync"
echo ""
echo "Useful commands:"
echo "  pm2 restart library-backend"
echo "  pm2 monit"
echo "  pm2 save"
