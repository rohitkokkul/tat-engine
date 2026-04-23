#!/bin/bash
set -e

echo ""
echo "╔══════════════════════════════════════════════════════════════╗"
echo "║   TAT BREACH PREVENTION & ANALYTICS ENGINE  v2.0           ║"
echo "╚══════════════════════════════════════════════════════════════╝"
echo ""

# Backend
echo "▶ Installing backend dependencies..."
cd "$(dirname "$0")/backend"
pip install -r requirements.txt -q
echo "✓ Backend dependencies ready"

echo "▶ Starting FastAPI on http://localhost:8000 ..."
python3 -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload &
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
echo "  📖  API Docs   → http://localhost:8000/docs"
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
