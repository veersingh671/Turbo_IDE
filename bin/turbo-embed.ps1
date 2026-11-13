param([Parameter(ValueFromRemainingArguments = $true)]$RemainingArgs)
& node "$PSScriptRoot\turbo-embed.cjs" @RemainingArgs
