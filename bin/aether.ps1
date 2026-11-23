param(
    [Parameter(ValueFromRemainingArguments = $true)]
    [string[]]$AllArgs
)

& node (Join-Path $PSScriptRoot "aether.cjs") @AllArgs
