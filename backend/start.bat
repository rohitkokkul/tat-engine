@echo off
echo Starting TAT Engine...
start "Backend" cmd /k "cd backend && go run cmd/server/main.go"
start "Frontend" cmd /k "cd frontend && npm run dev"
echo Backend :8000 ^| Frontend :5173
pause
