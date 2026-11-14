@echo off
:: Shim for AGY / Antigravity CLI
if exist "%LOCALAPPDATA%\agy\bin\agy.exe" (
  "%LOCALAPPDATA%\agy\bin\agy.exe" %*
) else (
  where agy.exe >nul 2>&1 && agy.exe %* || echo [AGY] agy binary not found
)
