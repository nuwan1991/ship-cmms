@echo off
rem Double-click to build the CMMS on this computer and create a test installation with demo data.
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\install-test.ps1" %*
pause
