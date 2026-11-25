# CircuitForge prototype launcher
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

if ($Build) {
    Write-Host "Building CircuitForge..." -ForegroundColor Cyan
    npm run build
    exit
}

if ($Browser) {
    Write-Host "Launching CircuitForge in the browser..." -ForegroundColor Green
    npm run dev -- --open
    exit
}

if ($Electron -or $Live) {
    if (-not (Test-Path "dist\index.html")) {
        Write-Host "Building frontend assets..." -ForegroundColor Cyan
        npm run build
    }
    Write-Host "Launching the CircuitForge desktop build..." -ForegroundColor Green
    npm run electron
    exit
}

Write-Host "Starting CircuitForge prototype..." -ForegroundColor Cyan
npm run prototype
