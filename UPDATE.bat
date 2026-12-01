@echo off
rem Double-click to update the CMMS to the newest version. The data is backed up first and kept.
rem Close the CMMS window first, or run: UPDATE.bat -StopRunning
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\update.ps1" %*
pause
