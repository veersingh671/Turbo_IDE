$pioPy = "$env:USERPROFILE\.platformio\penv\Scripts\python.exe"
if (Test-Path $pioPy) {
    & $pioPy "$PSScriptRoot\tools\notch_qt.py" @args
} else {
    & python "$PSScriptRoot\tools\notch_qt.py" @args
}
