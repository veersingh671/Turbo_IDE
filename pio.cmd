@echo off
setlocal
set "PIO_HOME=%LOCALAPPDATA%\Turbo IDE\toolchain"
if defined TURBO_IDE_DATA_DIR set "PIO_HOME=%TURBO_IDE_DATA_DIR%\toolchain"
if defined PLATFORMIO_CORE_DIR set "PIO_HOME=%PLATFORMIO_CORE_DIR%"
"%PIO_HOME%\penv\Scripts\pio.exe" %*
