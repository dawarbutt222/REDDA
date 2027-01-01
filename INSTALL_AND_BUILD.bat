@echo off
title REDDA - Install and Build
cd /d "%~dp0"
echo.
echo  REDDA - Your little task buddy
echo  =============================
echo.
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found.
  echo Install the current Node.js LTS version from https://nodejs.org/
  echo Then run this file again.
  pause
  exit /b 1
)
echo Installing application dependencies...
call npm install
if errorlevel 1 (
  echo.
  echo Dependency installation failed. Check your internet connection and Node.js installation.
  pause
  exit /b 1
)
echo.
echo Building the Windows installer...
call npm run dist
if errorlevel 1 (
  echo.
  echo Build failed. Please review the error above.
  pause
  exit /b 1
)
echo.
echo SUCCESS! Your REDDA installer is inside the release folder.
echo Look for REDDA-Setup-2.0.0.exe
pause
