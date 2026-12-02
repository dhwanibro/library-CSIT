#!/bin/bash
# stop-services.sh - Stop all services

echo "Stopping Library Management System Services..."

pm2 stop all
pm2 delete all

echo "All services stopped and removed"
