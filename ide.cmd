@echo off
title Aether Studio IDE - Next-Gen Embedded Development Environment
cd /d "%~dp0ide"
if "%1"=="--live" goto launch_live
if "%1"=="-l" goto launch_live
if "%1"=="--electron" goto launch_electron
if "%1"=="-e" goto launch_electron
if "%1"=="--browser" goto launch_browser
if "%1"=="-b" goto launch_browser
if "%1"=="--build" goto build_ide

echo =========================================================
echo              AETHER STUDIO EMBEDDED IDE
echo       AetherFlow Reactive Engine ^& AetherForge Multi-Core
echo =========================================================
echo [1] Launch Real-Time Live Desktop (Vite HMR + Electron)
echo [2] Launch Native Desktop App (Standalone Electron)
echo [3] Launch Web Workbench (Browser Dev Server)
echo [4] Build Production IDE Bundle
echo =========================================================
set /p choice="Select option (Default: 1): "

if "%choice%"=="2" goto launch_electron
if "%choice%"=="3" goto launch_browser
if "%choice%"=="4" goto build_ide

:launch_live
echo Starting Aether Studio Real-Time Live Workbench (Hot Module Reloading)...
start cmd /c "npm run dev"
timeout /t 2 /nobreak >nul
set NODE_ENV=development
start npm run electron
goto :eof

:launch_electron
echo Checking frontend build...
if not exist "dist\index.html" call npm run build
echo Launching Aether Studio desktop window...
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
