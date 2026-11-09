$pioPy = "$env:USERPROFILE\.platformio\penv\Scripts\python.exe"
if (Test-Path $pioPy) {
    & $pioPy "$PSScriptRoot\tools\micro_ide.py" @args
} else {
    & python "$PSScriptRoot\tools\micro_ide.py" @args
}
