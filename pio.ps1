$pioHome = Join-Path $env:LOCALAPPDATA 'Turbo IDE\toolchain'
if ($env:TURBO_IDE_DATA_DIR) { $pioHome = Join-Path $env:TURBO_IDE_DATA_DIR 'toolchain' }
if ($env:PLATFORMIO_CORE_DIR) { $pioHome = $env:PLATFORMIO_CORE_DIR }
& (Join-Path $pioHome 'penv\Scripts\pio.exe') @args
