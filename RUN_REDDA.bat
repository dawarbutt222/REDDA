@echo off
title REDDA
cd /d "%~dp0"
if not exist node_modules (
  echo First run INSTALL_AND_BUILD.bat to install dependencies.
  pause
  exit /b 1
)
call npm start
