# Custom Embedded Systems IDE Launcher
param(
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

if ($Build) {
    Write-Host "Building IDE Frontend..." -ForegroundColor Cyan
    npm run build
    exit
}

if ($Browser) {
    Write-Host "Launching in default browser..." -ForegroundColor Green
    Start-Process "http://localhost:5173"
    npm run dev
    exit
}

if ($Electron) {
    if (-not (Test-Path "dist\index.html")) {
        Write-Host "Building frontend assets..." -ForegroundColor Cyan
        npm run build
    }
    Write-Host "Launching Electron desktop application..." -ForegroundColor Green
    npm run electron
    exit
}

Write-Host "=========================================================" -ForegroundColor Cyan
Write-Host "            CUSTOM EMBEDDED SYSTEMS IDE" -ForegroundColor Cyan
Write-Host "=========================================================" -ForegroundColor Cyan
Write-Host "[1] Launch Web Workbench (Vite Dev Server)" -ForegroundColor Yellow
Write-Host "[2] Launch Native Desktop App (Electron)" -ForegroundColor Yellow
Write-Host "[3] Launch GitHub Automation Control Center" -ForegroundColor Yellow
Write-Host "=========================================================" -ForegroundColor Cyan

$choice = Read-Host "Select option (Default: 2)"
if ($choice -eq "1") {
    Write-Host "Launching in default browser..." -ForegroundColor Green
    Start-Process "http://localhost:5173"
    npm run dev
} elseif ($choice -eq "3") {
    Set-Location "$PSScriptRoot"
    & "$PSScriptRoot\git-automation.ps1"
} else {
    if (-not (Test-Path "dist\index.html")) {
        Write-Host "Building frontend assets..." -ForegroundColor Cyan
        npm run build
    }
    Write-Host "Launching Electron desktop application..." -ForegroundColor Green
    npm run electron
}
