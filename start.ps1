Write-Host "" -ForegroundColor Cyan
Write-Host "╔══════════════════════════════════════════════════════════════╗" -ForegroundColor Cyan
Write-Host "║   TAT BREACH PREVENTION & ANALYTICS ENGINE  v2.0           ║" -ForegroundColor Cyan
Write-Host "╚══════════════════════════════════════════════════════════════╝" -ForegroundColor Cyan
Write-Host ""

# Backend
Write-Host "▶ Preparing Go backend..." -ForegroundColor Yellow
Set-Location "$PSScriptRoot\backend"
go mod download
Write-Host "✓ Backend ready" -ForegroundColor Green

Write-Host "▶ Starting Go Server on http://localhost:8000 ..." -ForegroundColor Yellow
$BackendJob = Start-Job -ScriptBlock { 
    Set-Location $using:PSScriptRoot\backend
    go run cmd/server/main.go 
}

Start-Sleep -Seconds 3

# Frontend
Write-Host "▶ Starting React on http://localhost:5173 ..." -ForegroundColor Yellow
Set-Location "$PSScriptRoot\frontend"
npm install --silent
$FrontendJob = Start-Job -ScriptBlock { 
    Set-Location $using:PSScriptRoot\frontend
    npm run dev 
}

Write-Host ""
Write-Host "══════════════════════════════════════════════════════════════" -ForegroundColor Cyan
Write-Host ""
Write-Host "  ✅  Frontend   → http://localhost:5173" -ForegroundColor Green
Write-Host "  ✅  Backend    → http://localhost:8000" -ForegroundColor Green
Write-Host ""
Write-Host "  Pages:" -ForegroundColor White
Write-Host "    /              → Command Center (KPIs + Risk Orders)"
Write-Host "    /warehouse     → Warehouse Performance"
Write-Host "    /distribution  → SLA Histogram + Delay + Aging"
Write-Host "    /trends        → Time-series Cohort Charts"
Write-Host "    /root-cause    → Segment Root Cause Explorer"
Write-Host "    /optimization  → Load Imbalance + Actions"
Write-Host "    /upload        → Data Ingestion"
Write-Host ""
Write-Host "  Sample data: sample_orders.xlsx / sample_orders.csv"
Write-Host ""
Write-Host "  Use Stop-Job or close terminal to stop." -ForegroundColor Gray
Write-Host "══════════════════════════════════════════════════════════════" -ForegroundColor Cyan

# Keep script running to show logs if needed
while($true) {
    Receive-Job -Job $BackendJob
    Receive-Job -Job $FrontendJob
    Start-Sleep -Seconds 1
}
