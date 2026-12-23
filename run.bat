@echo off
setlocal
cd /d "%~dp0"

where node >nul 2>&1
if errorlevel 1 (
  echo Node.js 18 or newer is required. Install Node.js, then run this file again.
  pause
  exit /b 1
)

node -e "if (Number(process.versions.node.split('.')[0]) < 18) process.exit(1)"
if errorlevel 1 (
  echo Node.js 18 or newer is required. Update Node.js, then run this file again.
  pause
  exit /b 1
)

node -e "fetch('http://127.0.0.1:3000/').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
if not errorlevel 1 goto open_browser

start "Qwen Local Workbench" /D "%~dp0" cmd /k "node server.mjs"
set /a attempts=0

:wait_for_server
timeout /t 1 /nobreak >nul
node -e "fetch('http://127.0.0.1:3000/').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
if not errorlevel 1 goto open_browser
set /a attempts+=1
if %attempts% geq 15 goto server_error
goto wait_for_server

:server_error
echo The workbench did not start. Check the Qwen Local Workbench window for errors.
pause
exit /b 1

:open_browser
start "" "http://127.0.0.1:3000"
exit /b 0
