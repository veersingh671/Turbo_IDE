@echo off
set "PIO_PY=%USERPROFILE%\.platformio\penv\Scripts\python.exe"
if exist "%PIO_PY%" (
    "%PIO_PY%" "%~dp0tools\notch_qt.py" %*
    goto :eof
)
python "%~dp0tools\notch_qt.py" %*
