param(
    [Parameter(ValueFromRemainingArguments = $true)]
    [string[]]$AllArgs
)

$agyPath = Join-Path $env:LOCALAPPDATA "agy\bin\agy.exe"
if (Test-Path $agyPath) {
    & $agyPath @AllArgs
} elseif (Get-Command agy.exe -ErrorAction SilentlyContinue) {
    & agy.exe @AllArgs
} else {
    Write-Error "Antigravity CLI (agy) not found."
}
