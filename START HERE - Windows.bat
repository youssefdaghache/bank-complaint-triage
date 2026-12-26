@echo off
cd /d "%~dp0"
where python >nul 2>nul || (echo Python is needed. Get it free from python.org & pause & exit /b)
echo Complaint Triage is running. Keep this window open. Close it to stop.
start "" http://localhost:8766
python -m http.server 8766 --bind 127.0.0.1 --directory web
