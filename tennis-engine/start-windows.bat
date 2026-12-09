@echo off
REM BREAKPOINT — double-click to launch the local app (Windows).
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is required. Install the LTS from https://nodejs.org then double-click this again.
  pause & exit /b 1
)
echo Starting BREAKPOINT... your browser will open at http://localhost:4173
node server.mjs
pause
