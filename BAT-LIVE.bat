@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist "node_modules\.bin\tsx.cmd" (
  echo Lan dau chay: dang cai thu vien, vui long cho trong giay lat...
  call npm install
  if errorlevel 1 (
    echo Cai thu vien that bai. Kiem tra ket noi mang roi thu lai.
    pause
    exit /b 1
  )
)
echo Dang bat Phien Toa Hon Loan - Xu An Livestream...
set LIVE_MODE=1
set OPEN_BROWSER=1
npm run dev
pause
