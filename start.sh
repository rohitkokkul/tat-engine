#!/bin/bash
set -e

echo ""
echo "╔══════════════════════════════════════════════════════════════╗"
echo "║   TAT BREACH PREVENTION & ANALYTICS ENGINE  v2.0           ║"
echo "╚══════════════════════════════════════════════════════════════╝"
echo ""

# Backend
echo "▶ Preparing Go backend..."
cd "$(dirname "$0")/backend"
go mod download
echo "✓ Backend ready"

echo "▶ Starting Go Server on http://localhost:8000 ..."
go run cmd/server/main.go &
BACKEND_PID=$!

sleep 2

# Frontend
echo "▶ Starting React on http://localhost:5173 ..."
cd ../frontend
npm install --silent
npm run dev &
FRONTEND_PID=$!

echo ""
echo "══════════════════════════════════════════════════════════════"
echo ""
echo "  ✅  Frontend   → http://localhost:5173"
echo "  ✅  Backend    → http://localhost:8000"
echo ""
echo ""
echo "  Pages:"
echo "    /              → Command Center (KPIs + Risk Orders)"
echo "    /warehouse     → Warehouse Performance"
echo "    /distribution  → SLA Histogram + Delay + Aging"
echo "    /trends        → Time-series Cohort Charts"
echo "    /root-cause    → Segment Root Cause Explorer"
echo "    /optimization  → Load Imbalance + Actions"
echo "    /upload        → Data Ingestion"
echo ""
echo "  Sample data: sample_orders.xlsx / sample_orders.csv"
echo ""
echo "  Press Ctrl+C to stop."
echo "══════════════════════════════════════════════════════════════"

trap "echo ''; echo 'Stopping...'; kill $BACKEND_PID $FRONTEND_PID 2>/dev/null; exit 0" SIGINT SIGTERM
wait
