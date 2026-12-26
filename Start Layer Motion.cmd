@echo off
setlocal
cd /d "%~dp0"
set PYTHONUTF8=1
where python >nul 2>nul
if errorlevel 1 (
    py -3 lab\easy\studio.py %*
) else (
    python lab\easy\studio.py %*
)
if errorlevel 1 pause
endlocal
