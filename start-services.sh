#!/bin/bash
# start-services.sh - Start both backend and chatbot services

echo "Starting Library Management System Services..."
echo "================================================"

# Check if PM2 is installed
if ! command -v pm2 &> /dev/null; then
    echo " PM2 not found. Installing PM2..."
    npm install -g pm2
fi

# Create logs directory if it doesn't exist
mkdir -p logs

# Stop any existing instances
echo "Stopping existing services..."
pm2 delete library-backend library-chatbot 2>/dev/null || true

# Start services using PM2
echo "Starting services..."
pm2 start ecosystem.config.js

# Show status
echo ""
echo "Services started!"
echo ""
pm2 status

echo ""
echo "View logs:"
echo "  Backend:  pm2 logs library-backend"
echo "  Chatbot:  pm2 logs library-chatbot"
echo "  All:      pm2 logs"
echo ""
echo "Useful commands:"
echo "  pm2 restart all      - Restart all services"
echo "  pm2 stop all         - Stop all services"
echo "  pm2 monit            - Monitor services"
echo "  pm2 save             - Save current process list"
echo "  pm2 startup          - Enable auto-start on boot"
echo ""
