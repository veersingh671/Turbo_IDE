@echo off
title CircuitForge Prototype
cd /d "%~dp0ide"
if "%1"=="--build" goto build_ide
if "%1"=="--browser" goto launch_browser
if "%1"=="--electron" goto launch_electron

echo Starting CircuitForge prototype...
npm run prototype
goto :eof

:launch_electron
if not exist "dist\index.html" call npm run build
npm run electron
goto :eof

:launch_browser
npm run dev -- --open
goto :eof

:build_ide
npm run build
goto :eof
