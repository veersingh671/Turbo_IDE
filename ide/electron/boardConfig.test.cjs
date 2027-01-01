const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const BoardConfig = require('./boardConfig.cjs');

const createTempDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'turbo-board-config-test-'));

test('NodeMCU-32S defaults match the PlatformIO board definition', () => {
  const defaults = BoardConfig.getBoardToolDefaults('nodemcu-32s');
  assert.equal(defaults.cpuFreq, '240MHz (WiFi/BT)');
  assert.equal(defaults.flashFreq, '40MHz');
  assert.equal(defaults.flashMode, 'DIO');
  assert.equal(defaults.flashSize, '4MB (32Mb)');
  assert.equal(defaults.partitionScheme, 'Default 4MB with spiffs (1.2MB APP/1.5MB SPIFFS)');
  assert.equal(defaults.uploadSpeed, 460800);
  assert.equal(defaults.uploadProtocol, 'esptool');
  assert.equal(defaults.psram, 'Disabled');
  assert.deepEqual(BoardConfig.getBoardToolDefaults('nodemcu32s'), defaults);
});

test('parseProjectBoardConfig uses NodeMCU-32S board defaults when ini omits overrides', (t) => {
  const projectDir = createTempDir();
  t.after(() => fs.rmSync(projectDir, { recursive: true, force: true }));
  fs.writeFileSync(
    path.join(projectDir, 'platformio.ini'),
    [
      '[platformio]',
      'default_envs = nodemcu-32s',
      '',
      '[env:nodemcu-32s]',
      'platform = espressif32',
      'board = nodemcu-32s',
      'framework = arduino',
      '',
    ].join('\n'),
    'utf8'
  );

  const parsed = BoardConfig.parseProjectBoardConfig(projectDir);
  assert.equal(parsed.success, true);
  assert.equal(parsed.environment, 'nodemcu-32s');
  assert.equal(parsed.boardId, 'nodemcu-32s');
  assert.equal(parsed.cpuFreq, '240MHz (WiFi/BT)');
  assert.equal(parsed.flashFreq, '40MHz');
  assert.equal(parsed.flashMode, 'DIO');
  assert.equal(parsed.flashSize, '4MB (32Mb)');
  assert.equal(parsed.partitionScheme, 'Default 4MB with spiffs (1.2MB APP/1.5MB SPIFFS)');
  assert.equal(parsed.uploadSpeed, 460800);
  assert.equal(parsed.psram, 'Disabled');
});

test('parseProjectBoardConfig reflects explicit platformio.ini overrides', (t) => {
  const projectDir = createTempDir();
  t.after(() => fs.rmSync(projectDir, { recursive: true, force: true }));
  fs.writeFileSync(
    path.join(projectDir, 'platformio.ini'),
    [
      '[platformio]',
      'default_envs = nodemcu-32s',
      '',
      '[env:nodemcu-32s]',
      'platform = espressif32',
      'board = nodemcu-32s',
      'framework = arduino',
      'upload_speed = 921600',
      'upload_protocol = esptool',
      'board_build.f_cpu = 160000000L',
      'board_build.f_flash = 80000000L',
      'board_build.flash_mode = qio',
      'board_upload.flash_size = 8MB',
      'board_build.partitions = huge_app.csv',
      'build_flags =',
      '    -DCORE_DEBUG_LEVEL=3',
      '    -DARDUINO_RUNNING_CORE=0',
      '    -DARDUINO_EVENT_RUNNING_CORE=0',
      '    -DBOARD_HAS_PSRAM',
      '    -DZIGBEE_MODE_ED',
      '',
    ].join('\n'),
    'utf8'
  );

  const parsed = BoardConfig.parseProjectBoardConfig(projectDir, 'nodemcu32s');
  assert.equal(parsed.success, true);
  assert.equal(parsed.uploadSpeed, 921600);
  assert.equal(parsed.cpuFreq, '160MHz (WiFi/BT)');
  assert.equal(parsed.flashFreq, '80MHz');
  assert.equal(parsed.flashMode, 'QIO');
  assert.equal(parsed.flashSize, '8MB (64Mb)');
  assert.equal(parsed.partitionScheme, 'Huge APP (3MB No OTA/1MB SPIFFS)');
  assert.equal(parsed.coreDebugLevel, 'Info');
  assert.equal(parsed.arduinoRunsOn, 'Core 0');
  assert.equal(parsed.eventsRunOn, 'Core 0');
  assert.equal(parsed.psram, 'Enabled');
  assert.equal(parsed.zigbeeMode, 'Zigbee ED (End Device)');
});

test('Waveshare ESP32-P4 defaults and pioarduino platformio.ini parse accurately', (t) => {
  const defaults = BoardConfig.getBoardToolDefaults('waveshare-esp32-p4');
  assert.equal(defaults.cpuFreq, '360MHz (ESP32-P4)');
  assert.equal(defaults.flashFreq, '80MHz');
  assert.equal(defaults.flashMode, 'QIO');
  assert.equal(defaults.flashSize, '16MB (128Mb)');
  assert.equal(defaults.partitionScheme, '16MB Flash (3MB APP/9.9MB FATFS)');
  assert.equal(defaults.psram, 'OPI PSRAM');
  assert.equal(defaults.jtagAdapter, 'Built-in USB JTAG');
  assert.deepEqual(BoardConfig.getBoardToolDefaults('waveshare_p4_poe_eth'), defaults);

  const projectDir = createTempDir();
  t.after(() => fs.rmSync(projectDir, { recursive: true, force: true }));
  fs.writeFileSync(
    path.join(projectDir, 'platformio.ini'),
    [
      '[platformio]',
      'default_envs = waveshare-esp32-p4',
      'boards_dir = boards',
      '',
      '[env:waveshare-esp32-p4]',
      'platform = https://github.com/pioarduino/platform-espressif32/releases/download/stable/platform-espressif32.zip',
      'board = waveshare-esp32-p4',
      'framework = arduino',
      'board_build.f_cpu = 400000000L',
      'board_upload.flash_size = 32MB',
      'board_build.partitions = default_32MB.csv',
      'board_build.arduino.memory_type = qio_opi',
      'build_flags =',
      '    -DBOARD_HAS_PSRAM',
      '',
    ].join('\n'),
    'utf8'
  );

  const parsed = BoardConfig.parseProjectBoardConfig(projectDir);
  assert.equal(parsed.success, true);
  assert.equal(parsed.environment, 'waveshare-esp32-p4');
  assert.equal(parsed.cpuFreq, '400MHz (ESP32-P4)');
  assert.equal(parsed.flashSize, '32MB (256Mb)');
  assert.equal(parsed.partitionScheme, '32MB Flash (default_32MB.csv)');
  assert.equal(parsed.psram, 'OPI PSRAM');

  fs.writeFileSync(
    path.join(projectDir, 'platformio.ini'),
    [
      '[platformio]',
      'default_envs = waveshare-esp32-p4',
      'boards_dir = boards',
      '',
      '[env:waveshare-esp32-p4]',
      'platform = https://github.com/pioarduino/platform-espressif32/releases/download/stable/platform-espressif32.zip',
      'board = waveshare-esp32-p4',
      'framework = arduino',
      'build_unflags = -DBOARD_HAS_PSRAM',
      '',
    ].join('\n'),
    'utf8'
  );
  const parsedNoPsram = BoardConfig.parseProjectBoardConfig(projectDir);
  assert.equal(parsedNoPsram.psram, 'Disabled');
});

