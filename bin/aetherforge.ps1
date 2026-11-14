param(
    [Parameter(ValueFromRemainingArguments = $true)]
    [string[]]$AllArgs
)

$scriptPath = Join-Path $PSScriptRoot "turbo-embed.cjs"
& node $scriptPath @AllArgs
