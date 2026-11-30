@echo off
rem Double-click to start the CMMS test installation (demo data in data-test) and open it in the browser.
cd /d "%~dp0"
set CMMS_DATA_DIR=%~dp0data-test
if "%CMMS_PORT%"=="" set CMMS_PORT=8080
if not exist "%CMMS_DATA_DIR%\cmms.sqlite" (
  echo No test installation yet. Double-click INSTALL-TEST.bat first.
  pause
  exit /b 1
)
echo Starting CMMS TEST on http://localhost:%CMMS_PORT%  (user admin). Close this window to stop it.
start "" cmd /c "timeout /t 4 >nul & start http://localhost:%CMMS_PORT%"
node dist\main.js
pause
