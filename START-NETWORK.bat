@echo off
rem Double-click to start the CMMS so that OTHER computers on the network can use it.
rem Uses the real installation (folder "data") if there is one, otherwise the test installation ("data-test").
cd /d "%~dp0"
if "%CMMS_PORT%"=="" set CMMS_PORT=8080
set CMMS_HOST=0.0.0.0

if exist "%~dp0data\cmms.sqlite" (
  set CMMS_DATA_DIR=%~dp0data
  set WHICH=REAL installation ^(folder data^)
) else if exist "%~dp0data-test\cmms.sqlite" (
  set CMMS_DATA_DIR=%~dp0data-test
  set WHICH=TEST installation with demo data ^(folder data-test^)
) else (
  echo No installation found. For a test installation double-click INSTALL-TEST.bat first.
  pause
  exit /b 1
)

rem Firewall: offer to open the port once (needs administrator approval).
netsh advfirewall firewall show rule name=CMMS-%CMMS_PORT% >nul 2>&1
if errorlevel 1 (
  echo Other computers can only connect if the Windows firewall allows port %CMMS_PORT%.
  choice /m "Open port %CMMS_PORT% in the firewall now (Windows will ask for administrator approval)"
  if not errorlevel 2 powershell -NoProfile -Command "Start-Process netsh -Verb RunAs -Wait -ArgumentList 'advfirewall firewall add rule name=CMMS-%CMMS_PORT% dir=in action=allow protocol=TCP localport=%CMMS_PORT% profile=private,domain'"
)

echo.
echo ============================================================
echo  CMMS on the network: %WHICH%
echo.
echo  On OTHER computers open Chrome or Edge and type
echo      http://THIS-COMPUTER-ADDRESS:%CMMS_PORT%
echo  where THIS-COMPUTER-ADDRESS is one of these:
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /c:"IPv4"') do call :address %%a
echo.
echo  On this computer: http://localhost:%CMMS_PORT%
echo  Keep this window open. Closing it stops the CMMS for everyone.
echo  Network type must be Private or Domain (not Public).
echo ============================================================
echo.
node dist\main.js
pause
exit /b

:address
echo      http://%1:%CMMS_PORT%
exit /b
