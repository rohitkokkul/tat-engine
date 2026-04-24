# TAT Breach Prevention & Analytics Engine v2.0

> Operational SLA decision system — detects breaches before they happen, identifies root causes, and optimizes warehouse throughput.

## Tech Stack
- **Backend**: Go 1.21+ (Gin-Gonic, GORM, SQLite)
- **Frontend**: React 18+ (TypeScript, Vite, Recharts, Lucide-React)

## Key Features
- **Real-time Metrics**: Efficiency scores, System Stress, and Risk Zone tracking.
- **Root Cause Explorer**: Dimensional analysis of SLA breaches.
- **Predictive Optimization**: Automated load imbalance detection and action recommendations.
- **High Performance**: Native Go ingestion and analytical engine.

## Getting Started

### Prerequisites
- Go 1.21 or higher
- Node.js 18 or higher

### Running the System
**Windows (PowerShell):**
```powershell
.\start.ps1
```

**macOS/Linux:**
```bash
./start.sh
```

### Manual Start
**Backend:**
```bash
cd backend
go run cmd/server/main.go
```

**Frontend:**
```bash
cd frontend
npm run dev
```

## Configuration
- Database: `backend/tat_engine.db` (SQLite)
- Port: Backend: 8000, Frontend: 5173
