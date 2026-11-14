param(
    [Parameter(ValueFromRemainingArguments = $true)]
    [string[]]$AllArgs
)

$cmd = Get-Command claude.exe -ErrorAction SilentlyContinue
if ($cmd) {
    & $cmd.Source @AllArgs
    return
}

$extDirs = Get-ChildItem -Path "$env:USERPROFILE\.vscode\extensions" -Filter "anthropic.claude-code-*" -Directory -ErrorAction SilentlyContinue
foreach ($dir in $extDirs) {
    $nativeBinary = Join-Path $dir.FullName "resources\native-binary\claude.exe"
    if (Test-Path $nativeBinary) {
        & $nativeBinary @AllArgs
        return
    }
}

$npmClaude = Join-Path $env:APPDATA "npm\claude.cmd"
if (Test-Path $npmClaude) {
    & $npmClaude @AllArgs
    return
}

Write-Error "Claude Code CLI binary not found. Install with: npm install -g @anthropic-ai/claude-code"
