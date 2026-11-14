@echo off
:: Shim for GitHub Copilot CLI
if exist "%APPDATA%\Code\User\globalStorage\github.copilot-chat\copilotCli\copilot.ps1" (
  powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%APPDATA%\Code\User\globalStorage\github.copilot-chat\copilotCli\copilot.ps1" %*
) else if exist "%APPDATA%\npm\github-copilot-cli.cmd" (
  "%APPDATA%\npm\github-copilot-cli.cmd" %*
) else (
  echo [Copilot] GitHub Copilot CLI not found in AppData or npm.
  echo To install or update: npm install -g @githubnext/github-copilot-cli
)
