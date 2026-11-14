# Aether Studio Embedded Systems IDE Launcher
param(
    [switch]$Live,
    [switch]$Electron,
    [switch]$Browser,
    [switch]$Build,
    [switch]$Git
)

if ($Git) {
    Set-Location "$PSScriptRoot"
    & "$PSScriptRoot\git-automation.ps1"
    exit
}

Set-Location "$PSScriptRoot\ide"

if ($Live) {
    Write-Host "Launching Aether Studio with Real-Time Live Reload (Vite HMR + Electron)..." -ForegroundColor Cyan
    Start-Process powershell -ArgumentList "-NoExit", "-Command", "npm run dev"
    Start-Sleep -Seconds 2
    $env:NODE_ENV = "development"
    npm run electron
    exit
}

if ($Build) {
    Write-Host "Building Aether Studio Frontend..." -ForegroundColor Cyan
    npm run build
    exit
}

if ($Browser) {
    Write-Host "Launching Aether Studio in default browser..." -ForegroundColor Green
    Start-Process "http://localhost:5173"
    npm run dev
    exit
}

if ($Electron) {
    if (-not (Test-Path "dist\index.html")) {
        Write-Host "Building frontend assets..." -ForegroundColor Cyan
        npm run build
    }
    Write-Host "Launching Aether Studio desktop application..." -ForegroundColor Green
    npm run electron
    exit
}

Write-Host "=========================================================" -ForegroundColor Cyan
Write-Host "              AETHER STUDIO EMBEDDED IDE" -ForegroundColor Cyan
Write-Host "       AetherFlow Reactive Engine & AetherForge Multi-Core" -ForegroundColor DarkCyan
Write-Host "=========================================================" -ForegroundColor Cyan
Write-Host "[1] Launch Real-Time Live Desktop (Vite HMR + Electron)" -ForegroundColor Yellow
Write-Host "[2] Launch Standalone Native Desktop App (Electron)" -ForegroundColor Yellow
Write-Host "[3] Launch Web Workbench (Browser Dev Server)" -ForegroundColor Yellow
Write-Host "[4] Launch GitHub Automation Control Center" -ForegroundColor Yellow
Write-Host "=========================================================" -ForegroundColor Cyan

$choice = Read-Host "Select option (Default: 1)"
if ($choice -eq "2") {
    if (-not (Test-Path "dist\index.html")) {
        Write-Host "Building frontend assets..." -ForegroundColor Cyan
        npm run build
    }
    Write-Host "Launching Aether Studio..." -ForegroundColor Green
    npm run electron
} elseif ($choice -eq "3") {
    Write-Host "Launching in default browser..." -ForegroundColor Green
    Start-Process "http://localhost:5173"
    npm run dev
} elseif ($choice -eq "4") {
    Set-Location "$PSScriptRoot"
    & "$PSScriptRoot\git-automation.ps1"
} else {
    Write-Host "Starting Aether Studio with Real-Time Live Reload..." -ForegroundColor Cyan
    Start-Process powershell -ArgumentList "-NoExit", "-Command", "npm run dev"
    Start-Sleep -Seconds 2
    $env:NODE_ENV = "development"
    npm run electron
}
