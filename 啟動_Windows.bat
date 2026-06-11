@echo off
title Pixel Mind - AI Mood Diary Launcher

echo ===========================================
echo     Pixel Mind - AI Mood Diary (Windows)
echo ===========================================
echo.

:: Path Detection
cd /d "%~dp0"
if exist "package.json" goto root_found
if exist "..\package.json" goto parent_found
goto path_error

:root_found
echo [1/4] Project root detected.
goto check_node

:parent_found
cd ..
echo [1/4] Auto-navigated to project root.
goto check_node

:path_error
echo [ERROR] Cannot find package.json!
echo Please make sure this script is inside the project folder.
echo Current path: %%cd%%
pause
exit /b 1

:check_node
:: Check Node.js installation
where node >nul 2>nul
if %errorlevel% neq 0 goto node_error
echo [2/4] Node.js environment verified.
goto start_install

:node_error
echo [ERROR] Node.js is NOT installed!
echo Please install Node.js (LTS version) first.
echo Read the manual text file in this folder for help.
pause
exit /b 1

:start_install
echo [3/4] Checking and installing dependencies (Please wait)...
call npm install

echo.
echo [4/4] Starting servers...
start /b cmd /c "npm run dev"

:: Wait 3 seconds for servers to start
timeout /t 3 /nobreak >nul

echo.
echo Success! Opening browser...
start http://localhost:5173

:: Keep window open
echo Press any key to stop servers and close this window...
pause >nul
