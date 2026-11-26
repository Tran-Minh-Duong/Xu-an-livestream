@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Can Node.js de mo ban demo. Cai Node.js roi mo lai tep nay.
  pause
  exit /b 1
)
if not exist "dist\index.html" (
  echo Chua co ban build dist, dang build lan dau...
  call npm run build
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
node tools\demo-server.cjs --open
if errorlevel 1 pause
