@echo off
setlocal enabledelayedexpansion

:: 1. Check if claude exists in PATH
where claude.exe >nul 2>&1
if %ERRORLEVEL% EQU 0 (
  claude.exe %*
  exit /b !ERRORLEVEL!
)

:: 2. Check VS Code extension native binary
for /d %%D in ("%USERPROFILE%\.vscode\extensions\anthropic.claude-code-*") do (
  if exist "%%D\resources\native-binary\claude.exe" (
    "%%D\resources\native-binary\claude.exe" %*
    exit /b !ERRORLEVEL!
  )
)

:: 3. Check AppData npm
if exist "%APPDATA%\npm\claude.cmd" (
  "%APPDATA%\npm\claude.cmd" %*
  exit /b !ERRORLEVEL!
)

echo [Claude] Claude Code CLI executable not found.
echo Run: npm install -g @anthropic-ai/claude-code
exit /b 1
