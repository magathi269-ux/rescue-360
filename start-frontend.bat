@echo off
cd /d "%~dp0frontend"
where npm >nul 2>nul
if errorlevel 1 (
  echo Node.js and npm are required. Install Node.js 22 or newer.
  pause
  exit /b 1
)
if not exist "node_modules\vite" (
  call npm ci
  if errorlevel 1 exit /b 1
)
echo Road user: http://127.0.0.1:5173/
echo Responder: http://127.0.0.1:5173/#responder
call npm run dev
pause
