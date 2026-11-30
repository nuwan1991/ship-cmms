@echo off
rem Double-click to throw away the test data and create fresh demo data (does not rebuild, does not touch "data").
cd /d "%~dp0"
echo This deletes the TEST data in data-test and loads fresh demo data.
choice /m "Continue"
if errorlevel 2 exit /b 0
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\install-test.ps1" -Reset -SkipBuild %*
pause
