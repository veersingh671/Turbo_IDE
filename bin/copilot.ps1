param(
    [Parameter(ValueFromRemainingArguments = $true)]
    [string[]]$AllArgs
)

$msCopilot = Join-Path $env:APPDATA "Code\User\globalStorage\github.copilot-chat\copilotCli\copilot.ps1"
if (Test-Path $msCopilot) {
    & $msCopilot @AllArgs
    return
}

$npmCopilot = Join-Path $env:APPDATA "npm\github-copilot-cli.cmd"
if (Test-Path $npmCopilot) {
    & $npmCopilot @AllArgs
    return
}

Write-Error "GitHub Copilot CLI not found. Install with: npm install -g @githubnext/github-copilot-cli"
