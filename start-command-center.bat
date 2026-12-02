@echo off
title Banka District Command Center
echo =====================================================================
echo    District Administration, Banka - Field Duty Monitoring System
echo =====================================================================
cd /d "%~dp0"

echo Starting Phase 1 Backend API Server on port 4000...
start "Banka API Server" cmd /k "cd /d %~dp0server && npm run dev"

echo Starting Frontend Command Dashboard on port 5173...
timeout /t 2 /nobreak >nul
start http://localhost:5173/
npm run dev -- --host --port 5173
pause
