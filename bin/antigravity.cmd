
@echo off
:: Shim for Antigravity AI CLI
if exist "%LOCALAPPDATA%\agy\bin\agy.exe" (
  "%LOCALAPPDATA%\agy\bin\agy.exe" %*
) else (
  agy %*
)
