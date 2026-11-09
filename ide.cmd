@echo off
title Custom Embedded Systems IDE
cd /d "%~dp0ide"
if "%1"=="--electron" goto launch_electron
if "%1"=="-e" goto launch_electron
if "%1"=="--browser" goto launch_browser
if "%1"=="-b" goto launch_browser
if "%1"=="--build" goto build_ide

echo =========================================================
echo             CUSTOM EMBEDDED SYSTEMS IDE
echo =========================================================
echo [1] Launch Web Workbench (Vite Dev Server)
echo [2] Launch Native Desktop App (Electron)
echo =========================================================
set /p choice="Select option (Default: 2): "

if "%choice%"=="1" goto launch_browser

:launch_electron
echo Checking frontend build...
if not exist "dist\index.html" call npm run build
echo Launching Electron desktop window...
npm run electron
goto :eof

:launch_browser
echo Starting Web Workbench...
start http://localhost:5173
npm run dev
goto :eof

:build_ide
npm run build
goto :eof
