@echo off
cd /d "%~dp0"
if not exist "dist\index.html" (
  echo Building frontend...
  call bun run build
)
start "" cmd /c "timeout /t 2 /nobreak >nul && start http://localhost:3001"
echo Liframe is running at http://localhost:3001
echo Close this window to stop the server.
bun run start
