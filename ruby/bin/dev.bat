@echo off
SET PORT=3000

REM Check if foreman is installed
where foreman >nul 2>nul
if %ERRORLEVEL% neq 0 (
    echo Installing foreman...
    call gem install foreman
)

echo Starting Blackwall Development Server...
call foreman start -f Procfile.windows
