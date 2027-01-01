const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { execFileSync } = require('node:child_process');

const LibraryService = require('./libraryService.cjs');
const serialService = require('./serialService.cjs');
const TurboEngine = require('./turboEngine.cjs');
const GithubCliService = require('./githubCliService.cjs');
const ToolchainService = require('./toolchainService.cjs');
const UsbDriverService = require('./usbDriverService.cjs');
const GitRemoteService = require('./gitRemoteService.cjs');

const createTempDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'turbo-beta-test-'));

test('LibraryService.install does not clobber unrelated lib_deps when libId is omitted', (t) => {
  const projectDir = createTempDir();
  t.after(() => fs.rmSync(projectDir, { recursive: true, force: true }));

  const iniPath = path.join(projectDir, 'platformio.ini');
  fs.writeFileSync(
    iniPath,
    [
      '[env:esp32dev]',
      'platform = espressif32',
      'board = esp32dev',
      'lib_deps =',
      '    builtin/wifi @ ^2.0.0',
      '',
    ].join('\n'),
    'utf8'
  );

  const res = LibraryService.install({
    projectDir,
    packageSpec: 'tzapu/WiFiManager',
    version: '2.0.17',
  });

  assert.equal(res.success, true);
  const updated = fs.readFileSync(iniPath, 'utf8');
  assert.match(updated, /builtin\/wifi @ \^2\.0\.0/);
  assert.match(updated, /tzapu\/WiFiManager @ \^2\.0\.17/);
});

test('LibraryService.install updates existing dependency version in-place without duplicating', (t) => {
  const projectDir = createTempDir();
  t.after(() => fs.rmSync(projectDir, { recursive: true, force: true }));

  const iniPath = path.join(projectDir, 'platformio.ini');
  fs.writeFileSync(
    iniPath,
    [
      '[env:esp32dev]',
      'platform = espressif32',
      'board = esp32dev',
      'lib_deps =',
      '    bblanchon/ArduinoJson @ ^6.20.1',
      '',
    ].join('\n'),
    'utf8'
  );

  LibraryService.install({
    projectDir,
    libId: 'arduinojson',
    packageSpec: 'bblanchon/ArduinoJson',
    version: '6.21.4',
  });

  const updated = fs.readFileSync(iniPath, 'utf8');
  assert.match(updated, /bblanchon\/ArduinoJson @ \^6\.21\.4/);
  assert.equal((updated.match(/ArduinoJson/g) || []).length, 1);
});

test('SerialService resolves an existing serialWorker.py script path', () => {
  assert.equal(fs.existsSync(serialService.workerScript), true);
  assert.equal(path.basename(serialService.workerScript), 'serialWorker.py');
});

test('SerialService.listPorts runs asynchronously and deduplicates concurrent scans', async () => {
  const p1 = serialService.listPorts();
  const p2 = serialService.listPorts();
  assert.equal(p1, p2);
  const ports = await p1;
  assert.equal(Array.isArray(ports), true);
});

test('TurboEngine initializes and cleans build cache cleanly', async (t) => {
  const projectDir = createTempDir();
  t.after(() => fs.rmSync(projectDir, { recursive: true, force: true }));

  const engine = new TurboEngine(projectDir);
  const objDir = path.join(projectDir, '.pio', 'turbo', 'obj');
  fs.mkdirSync(objDir, { recursive: true });
  fs.writeFileSync(path.join(objDir, 'dummy.o'), 'OBJ');
  fs.writeFileSync(path.join(projectDir, '.pio', 'turbo', 'build.ninja'), 'rule cc\n');

  const cleanRes = await engine.clean();
  assert.equal(cleanRes.success, true);
  assert.equal(fs.existsSync(objDir), false);
  assert.equal(fs.existsSync(path.join(projectDir, '.pio', 'turbo', 'build.ninja')), false);
});

test('TurboEngine isolates cache by framework version, resolves v3 toolchain, and keeps package includes', (t) => {
  const projectDir = createTempDir();
  const fakeTcDir = createTempDir();
  t.after(() => {
    fs.rmSync(projectDir, { recursive: true, force: true });
    fs.rmSync(fakeTcDir, { recursive: true, force: true });
  });

  const ext = process.platform === 'win32' ? '.exe' : '';
  const cxxPath = path.join(fakeTcDir, `xtensa-esp32-elf-g++${ext}`);
  const ccPath = path.join(fakeTcDir, `xtensa-esp32-elf-gcc${ext}`);
  const sizePath = path.join(fakeTcDir, `xtensa-esp32-elf-size${ext}`);
  fs.writeFileSync(cxxPath, '');
  fs.writeFileSync(ccPath, '');
  fs.writeFileSync(sizePath, '');

  const engine = new TurboEngine(projectDir, 'esp32dev');
  assert.match(path.basename(engine.globalCacheDir), /^esp32dev__/);

  const resolvedTc = engine._resolveToolchain({ cxx_path: cxxPath, cc_path: ccPath });
  assert.equal(resolvedTc.cxxExe, cxxPath);
  assert.equal(resolvedTc.ccExe, ccPath);
  assert.equal(resolvedTc.sizeExe, sizePath);

  fs.mkdirSync(path.join(projectDir, 'src'), { recursive: true });
  fs.mkdirSync(path.join(projectDir, 'include'), { recursive: true });
  const sdkInc = path.join(engine.pioHome, 'packages', 'framework-arduinoespressif32-libs', 'esp32', 'dio_qspi', 'include');
  const foreignSrc = path.join('D:', 'other_project', 'src');
  const normalized = engine._normalizeMetadataForProject({
    defines: ['ESP32=ESP32'],
    cxx_flags: ['-Os'],
    includes: {
      build: [sdkInc, foreignSrc],
      compatlib: [],
    },
  });

  assert.equal(normalized.includes.build.includes(sdkInc), true);
  assert.equal(normalized.includes.build.includes(foreignSrc), false);
  assert.equal(normalized.includes.build.includes(path.join(projectDir, 'src')), true);
});

test('SerialService detects Bluetooth ports, sorts USB ports first, and disconnects cleanly', async () => {
  assert.equal(
    serialService.isBluetoothPort({ description: 'Standard Serial over Bluetooth link (COM6)', manufacturer: 'Microsoft' }),
    true
  );
  assert.equal(
    serialService.isBluetoothPort({ description: 'USB-SERIAL CH340 (COM3)', manufacturer: 'wch.cn' }),
    false
  );

  const sorted = serialService._sortPortsPreferUsb([
    { port: 'COM6', description: 'Standard Serial over Bluetooth link (COM6)', manufacturer: 'Microsoft' },
    { port: 'COM3', description: 'USB-SERIAL CH340 (COM3)', manufacturer: 'wch.cn' },
  ]);
  assert.equal(sorted[0].port, 'COM3');

  const res = await serialService.disconnectAsync();
  assert.equal(res.disconnected, true);
});

test('TurboEngine.isSupported requires an existing platformio.ini file', (t) => {
  const emptyDir = createTempDir();
  t.after(() => fs.rmSync(emptyDir, { recursive: true, force: true }));
  assert.equal(TurboEngine.isSupported(emptyDir, 'esp32dev'), false);
});

test('TurboEngine._emitFlashProgress maps esptool upload milestones smoothly', (t) => {
  const projectDir = createTempDir();
  t.after(() => fs.rmSync(projectDir, { recursive: true, force: true }));
  const engine = new TurboEngine(projectDir, 'esp32dev');
  const state = { writingMainFirmware: false, pct: 8 };
  const events = [];
  const onProgress = (pct, stage) => events.push({ pct, stage });

  engine._emitFlashProgress('Connecting...', state, onProgress);
  engine._emitFlashProgress('Stub flasher running.', state, onProgress);
  engine._emitFlashProgress("Writing 'C:\\build\\bootloader.bin' at 0x00001000...", state, onProgress);
  engine._emitFlashProgress("Writing 'C:\\turbo\\firmware.bin' at 0x00010000...", state, onProgress);
  engine._emitFlashProgress('Writing at 0x00085eb3 [██████] 50.0% 300kB/600kB [4s]', state, onProgress);
  engine._emitFlashProgress('Hash of data verified.', state, onProgress);

  assert.deepEqual(
    events.map((e) => e.pct),
    [10, 20, 22, 30, 63, 98]
  );
});

test('TurboEngine._hasStandardEsp32Ini treats board_build overrides and build_type as custom', (t) => {
  const projectDir = createTempDir();
  t.after(() => fs.rmSync(projectDir, { recursive: true, force: true }));
  const iniPath = path.join(projectDir, 'platformio.ini');

  fs.writeFileSync(
    iniPath,
    ['[env:esp32dev]', 'platform = espressif32', 'board = esp32dev', 'framework = arduino'].join('\n'),
    'utf8'
  );
  const engine = new TurboEngine(projectDir, 'esp32dev');
  assert.equal(engine._hasStandardEsp32Ini(), true);

  fs.writeFileSync(
    iniPath,
    [
      '[env:esp32dev]',
      'platform = espressif32',
      'board = esp32dev',
      'board_build.f_cpu = 160000000L',
    ].join('\n'),
    'utf8'
  );
  assert.equal(engine._hasStandardEsp32Ini(), false);

  fs.writeFileSync(
    iniPath,
    ['[env:esp32dev]', 'platform = espressif32', 'board = esp32dev', 'build_type = debug'].join('\n'),
    'utf8'
  );
  assert.equal(engine._hasStandardEsp32Ini(), false);
});

test('GithubCliService detects missing vs installed gh CLI and selects release assets', () => {
  const missing = GithubCliService.findGhExecutable({
    platform: 'win32',
    env: { PATH: 'C:\\Windows\\System32', LOCALAPPDATA: 'C:\\Users\\demo\\AppData\\Local' },
    existsSync: () => false,
  });
  assert.equal(missing, null);

  const localBinGh = path.join('C:\\Users\\demo\\AppData\\Local', 'GitHubCLI', 'bin', 'gh.exe');
  const fromLocalAppData = GithubCliService.findGhExecutable({
    platform: 'win32',
    env: { PATH: 'C:\\Windows\\System32', LOCALAPPDATA: 'C:\\Users\\demo\\AppData\\Local' },
    existsSync: (candidate) => candidate === localBinGh,
  });
  assert.equal(fromLocalAppData, localBinGh);

  const pathGh = path.join('D:\\CustomTools\\bin', 'gh.exe');
  const fromPath = GithubCliService.findGhExecutable({
    platform: 'win32',
    env: { PATH: `C:\\Windows\\System32${path.delimiter}D:\\CustomTools\\bin` },
    existsSync: (candidate) => candidate === pathGh,
  });
  assert.equal(fromPath, pathGh);

  const asset = GithubCliService.selectGhReleaseAsset(
    {
      assets: [
        { name: 'gh_2.65.0_linux_amd64.tar.gz', browser_download_url: 'https://example.com/linux.tar.gz' },
        { name: 'gh_2.65.0_windows_amd64.zip', browser_download_url: 'https://example.com/win64.zip' },
        { name: 'gh_2.65.0_windows_arm64.zip', browser_download_url: 'https://example.com/arm64.zip' },
      ],
    },
    'x64'
  );
  assert.equal(asset?.name, 'gh_2.65.0_windows_amd64.zip');
});

test('ToolchainService reports missing vs ready PlatformIO, pyserial, and compiler binaries', (t) => {
  const fakeHome = createTempDir();
  t.after(() => fs.rmSync(fakeHome, { recursive: true, force: true }));

  const emptyEnv = {
    USERPROFILE: fakeHome,
    HOME: fakeHome,
    PATH: '',
  };
  const missingStatus = ToolchainService.getToolchainStatus({
    platform: 'win32',
    environment: 'esp32dev',
    env: emptyEnv,
  });
  assert.equal(missingStatus.ready, false);
  assert.equal(missingStatus.pioInstalled, false);
  assert.equal(missingStatus.compilerInstalled, false);
  assert.equal(missingStatus.targetPlatform, 'espressif32');

  const pioHome = path.join(fakeHome, 'AppData', 'Local', 'Turbo IDE', 'toolchain');
  const pioExe = path.join(pioHome, 'penv', 'Scripts', 'pio.exe');
  const pyExe = path.join(pioHome, 'penv', 'Scripts', 'python.exe');
  const pyserialInit = path.join(pioHome, 'penv', 'Lib', 'site-packages', 'serial', '__init__.py');
  const espPlatDir = path.join(pioHome, 'platforms', 'espressif32');
  const gxxExe = path.join(pioHome, 'packages', 'toolchain-xtensa-esp-elf', 'bin', 'xtensa-esp32-elf-g++.exe');

  for (const file of [pioExe, pyExe, pyserialInit, gxxExe]) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, '');
  }
  fs.mkdirSync(espPlatDir, { recursive: true });

  const readyStatus = ToolchainService.getToolchainStatus({
    platform: 'win32',
    environment: 'esp32dev',
    env: emptyEnv,
  });
  assert.equal(readyStatus.ready, true);
  assert.equal(readyStatus.pioInstalled, true);
  assert.equal(readyStatus.pythonInstalled, true);
  assert.equal(readyStatus.pyserialInstalled, true);
  assert.equal(readyStatus.platformInstalled, true);
  assert.equal(readyStatus.compilerInstalled, true);
  assert.equal(readyStatus.compilerPath, gxxExe);
});

test('UsbDriverService identifies healthy USB serial devices and detects missing ESP32 drivers', () => {
  const summary = UsbDriverService.summarizeUsbHardware([
    {
      Name: 'Silicon Labs CP210x USB to UART Bridge (COM5)',
      DeviceID: 'USB\\VID_10C4&PID_EA60\\0001',
      Status: 'OK',
      ConfigManagerErrorCode: 0,
      HardwareID: ['USB\\VID_10C4&PID_EA60'],
    },
    {
      Name: 'USB2.0-Serial',
      DeviceID: 'USB\\VID_1A86&PID_7523\\6&1234',
      Status: 'Error',
      ConfigManagerErrorCode: 28,
      HardwareID: ['USB\\VID_1A86&PID_7523'],
    },
    {
      Name: 'USB Root Hub',
      DeviceID: 'USB\\ROOT_HUB30\\4&123',
      Status: 'OK',
      ConfigManagerErrorCode: 0,
      HardwareID: ['USB\\ROOT_HUB30'],
    },
  ]);

  assert.equal(summary.devices.length, 2);
  assert.equal(summary.devices[0].comPort, 'COM5');
  assert.equal(summary.devices[0].needsDriver, false);
  assert.equal(summary.missingDrivers.length, 1);
  assert.equal(summary.missingDrivers[0].driverId, 'wch-ch34x');
  assert.equal(summary.missingDrivers[0].errorCode, 28);
});

test('LibraryService normalizes Arduino & PlatformIO online registry feeds and library.json manifests', (t) => {
  const arduinoGrouped = LibraryService.groupArduinoIndexEntries([
    {
      name: 'AsyncMqttClient',
      version: '0.8.2',
      author: 'Marvin Roger <dev@example.com>',
      sentence: 'Legacy release',
      url: 'https://downloads.arduino.cc/libraries/AsyncMqttClient-0.8.2.zip',
      category: 'Communication',
    },
    {
      name: 'AsyncMqttClient',
      version: '0.9.0',
      author: 'Marvin Roger',
      sentence: 'Async MQTT client for ESP32',
      website: 'https://github.com/marvinroger/async-mqtt-client',
      url: 'https://downloads.arduino.cc/libraries/AsyncMqttClient-0.9.0.zip',
      category: 'Communication',
    },
  ]);

  assert.equal(arduinoGrouped.length, 1);
  assert.equal(arduinoGrouped[0].version, '0.9.0');
  assert.deepEqual(arduinoGrouped[0].versions, ['0.9.0', '0.8.2']);
  assert.equal(
    arduinoGrouped[0].versionUrls['0.8.2'],
    'https://downloads.arduino.cc/libraries/AsyncMqttClient-0.8.2.zip'
  );
  assert.equal(arduinoGrouped[0].registrySource, 'arduino_registry');

  const pioParsed = LibraryService.parsePlatformIOSearchResponse({
    items: [
      {
        name: 'mqtt-sn',
        owner: { username: 'ajlennon' },
        description: 'MQTT-SN client',
        stars_count: 10,
        headers: ['mqtt-sn.h'],
        version: {
          name: '0.11.7',
          files: [{ download_url: 'https://dl.registry.platformio.org/download/ajlennon/library/mqtt-sn/0.11.7/mqtt-sn-0.11.7.tar.gz' }],
        },
      },
    ],
  });
  assert.equal(pioParsed.length, 1);
  assert.equal(pioParsed[0].packageSpec, 'ajlennon/mqtt-sn');
  assert.equal(pioParsed[0].registrySource, 'platformio_registry');
  assert.match(pioParsed[0].downloadUrl, /mqtt-sn-0\.11\.7\.tar\.gz$/);

  const projectDir = createTempDir();
  t.after(() => fs.rmSync(projectDir, { recursive: true, force: true }));
  const libDir = path.join(projectDir, 'lib', 'CustomSensor');
  fs.mkdirSync(libDir, { recursive: true });
  fs.writeFileSync(
    path.join(libDir, 'library.json'),
    JSON.stringify({
      name: 'CustomSensor',
      version: '2.3.1',
      description: 'Reads I2C sensor frames',
      authors: [{ name: 'Embedded Team' }],
    }),
    'utf8'
  );
  const libs = LibraryService.getLibraries(projectDir);
  const localItem = libs.find((l) => l.name === 'CustomSensor');
  assert.ok(localItem);
  assert.equal(localItem.version, '2.3.1');
  assert.equal(localItem.author, 'Embedded Team');
});

test('LibraryService.searchArduinoRegistry matches multi-word and compressed queries', async () => {
  LibraryService._arduinoOnlineCache = {
    timestamp: Date.now(),
    libraries: LibraryService.groupArduinoIndexEntries([
      {
        name: 'Adafruit BME280 Library',
        version: '2.2.4',
        author: 'Adafruit',
        sentence: 'Arduino library for BME280 humidity, temperature and pressure sensor',
        url: 'https://downloads.arduino.cc/libraries/Adafruit_BME280_Library-2.2.4.zip',
        category: 'Sensors',
      },
      {
        name: 'WiFiManager',
        version: '2.0.17',
        author: 'tzapu',
        sentence: 'ESP8266/ESP32 WiFi Connection manager with fallback web config portal',
        url: 'https://downloads.arduino.cc/libraries/WiFiManager-2.0.17.zip',
        category: 'Communication',
      },
    ]),
  };

  try {
    const multiWord = await LibraryService.searchArduinoRegistry({ query: 'bme 280' });
    assert.equal(multiWord[0]?.name, 'Adafruit BME280 Library');

    const spaced = await LibraryService.searchArduinoRegistry({ query: 'wifi manager' });
    assert.equal(spaced[0]?.name, 'WiFiManager');
  } finally {
    LibraryService._arduinoOnlineCache = null;
  }
});

test('LibraryService.uninstall cleans single-line and multi-line lib_deps, lib/, and .pio/libdeps/', (t) => {
  const projectDir = createTempDir();
  t.after(() => fs.rmSync(projectDir, { recursive: true, force: true }));

  const iniPath = path.join(projectDir, 'platformio.ini');
  fs.writeFileSync(
    iniPath,
    [
      '[env:esp32dev]',
      'platform = espressif32',
      'board = esp32dev',
      'lib_deps = Adafruit NeoPixel @ ^1.12.0, bblanchon/ArduinoJson @ ^6.21.4',
      '',
    ].join('\n'),
    'utf8'
  );

  const localLib = path.join(projectDir, 'lib', 'Adafruit_NeoPixel');
  const pioDep = path.join(projectDir, '.pio', 'libdeps', 'esp32dev', 'Adafruit NeoPixel');
  fs.mkdirSync(localLib, { recursive: true });
  fs.mkdirSync(pioDep, { recursive: true });
  fs.writeFileSync(path.join(localLib, 'library.properties'), 'name=Adafruit NeoPixel\nversion=1.12.0\n', 'utf8');

  const res = LibraryService.uninstall({
    projectDir,
    libId: 'local_adafruit_neopixel',
    packageSpec: 'Adafruit_NeoPixel',
    name: 'Adafruit NeoPixel',
    installedPath: localLib,
  });

  assert.equal(res.success, true);
  assert.equal(fs.existsSync(localLib), false);
  assert.equal(fs.existsSync(pioDep), false);
  const updatedIni = fs.readFileSync(iniPath, 'utf8');
  assert.doesNotMatch(updatedIni, /Adafruit NeoPixel/);
  assert.match(updatedIni, /bblanchon\/ArduinoJson @ \^6\.21\.4/);

  // Removing the last remaining dependency cleans the empty lib_deps header too
  const res2 = LibraryService.uninstall({
    projectDir,
    libId: 'arduinojson',
    packageSpec: 'bblanchon/ArduinoJson',
    name: 'ArduinoJson',
  });
  assert.equal(res2.success, true);
  assert.doesNotMatch(fs.readFileSync(iniPath, 'utf8'), /lib_deps/);
});

test('LibraryService.getLibraries preserves previous versions for locally installed libraries', (t) => {
  const projectDir = createTempDir();
  t.after(() => {
    LibraryService._arduinoOnlineCache = null;
    fs.rmSync(projectDir, { recursive: true, force: true });
  });

  LibraryService._arduinoOnlineCache = {
    timestamp: Date.now(),
    libraries: LibraryService.groupArduinoIndexEntries([
      {
        name: 'WiFiManager',
        version: '2.0.17',
        author: 'tzapu',
        sentence: 'ESP32 WiFi config portal',
        url: 'https://downloads.arduino.cc/libraries/WiFiManager-2.0.17.zip',
      },
      {
        name: 'WiFiManager',
        version: '2.0.16-rc.2',
        author: 'tzapu',
        sentence: 'ESP32 WiFi config portal',
        url: 'https://downloads.arduino.cc/libraries/WiFiManager-2.0.16-rc.2.zip',
      },
    ]),
  };

  const libDir = path.join(projectDir, 'lib', 'WiFiManager');
  fs.mkdirSync(libDir, { recursive: true });
  fs.writeFileSync(path.join(libDir, 'library.properties'), 'name=WiFiManager\nversion=2.0.17\n', 'utf8');

  const libs = LibraryService.getLibraries(projectDir);
  const wifiMgr = libs.find((l) => l.name === 'WiFiManager');
  assert.ok(wifiMgr);
  assert.equal(wifiMgr.isInstalled, true);
  assert.equal(wifiMgr.installedPath, libDir);
  assert.ok(wifiMgr.versions.includes('2.0.17'));
  assert.ok(wifiMgr.versions.includes('2.0.16-rc.2'));
  assert.equal(
    wifiMgr.versionUrls['2.0.16-rc.2'],
    'https://downloads.arduino.cc/libraries/WiFiManager-2.0.16-rc.2.zip'
  );
});

test('LibraryService.resolveManagedLibDir uses only the dedicated Turbo IDE data root', (t) => {
  const fakeExeDir = createTempDir();
  const fakeDataRoot = createTempDir();
  const fakeWorkspaceRoot = createTempDir();
  t.after(() => {
    fs.rmSync(fakeExeDir, { recursive: true, force: true });
    fs.rmSync(fakeDataRoot, { recursive: true, force: true });
    fs.rmSync(fakeWorkspaceRoot, { recursive: true, force: true });
  });

  const packagedDir = LibraryService.resolveManagedLibDir({
    exePath: path.join(fakeExeDir, 'Turbo IDE.exe'),
    isPackaged: true,
    dataRoot: fakeDataRoot,
    workspaceRoot: fakeWorkspaceRoot,
  });
  assert.equal(packagedDir, path.join(fakeDataRoot, 'libraries'));
  assert.equal(fs.existsSync(packagedDir), true);
  assert.equal(fs.existsSync(path.join(fakeExeDir, 'libraries')), false);

  const fallbackDir = LibraryService.resolveManagedLibDir({
    isPackaged: false,
    workspaceRoot: fakeWorkspaceRoot,
  });
  assert.equal(fallbackDir, path.join(fakeWorkspaceRoot, 'libraries'));
  assert.equal(fs.existsSync(fallbackDir), true);
});

test('LibraryService manages shared libraries (scan + uninstall) without an active projectDir', (t) => {
  const managedLibDir = createTempDir();
  t.after(() => fs.rmSync(managedLibDir, { recursive: true, force: true }));

  const sharedLib = path.join(managedLibDir, 'FastLED');
  fs.mkdirSync(path.join(sharedLib, 'src'), { recursive: true });
  fs.writeFileSync(
    path.join(sharedLib, 'library.properties'),
    'name=FastLED\nversion=3.7.0\nauthor=Daniel Garcia\nsentence=Multi-platform LED control\n',
    'utf8'
  );

  const libs = LibraryService.getLibraries('', { managedLibDir });
  const fastLed = libs.find((l) => l.name === 'FastLED');
  assert.ok(fastLed);
  assert.equal(fastLed.isInstalled, true);
  assert.equal(fastLed.installSource, 'turbo_lib');
  assert.equal(fastLed.installedPath, sharedLib);

  const res = LibraryService.uninstall({
    projectDir: '',
    managedLibDir,
    libId: fastLed.id,
    packageSpec: fastLed.packageSpec,
    name: fastLed.name,
    installedPath: fastLed.installedPath,
  });
  assert.equal(res.success, true);
  assert.equal(fs.existsSync(sharedLib), false);
});

test('LibraryService.uninstall never deletes external Arduino library folders', (t) => {
  const fakeHome = createTempDir();
  const prevHome = process.env.USERPROFILE;
  process.env.USERPROFILE = fakeHome;
  t.after(() => {
    if (prevHome === undefined) delete process.env.USERPROFILE;
    else process.env.USERPROFILE = prevHome;
    fs.rmSync(fakeHome, { recursive: true, force: true });
  });

  const externalLib = path.join(fakeHome, 'Documents', 'Arduino', 'libraries', 'OldSensorLib');
  fs.mkdirSync(externalLib, { recursive: true });
  fs.writeFileSync(path.join(externalLib, 'library.properties'), 'name=OldSensorLib\nversion=1.0.2\n', 'utf8');

  const res = LibraryService.uninstall({
    projectDir: '',
    libId: 'arduino_OldSensorLib',
    packageSpec: 'OldSensorLib',
    name: 'OldSensorLib',
    installedPath: externalLib,
  });
  assert.equal(res.success, true);
  assert.equal(res.removedFolders, 0);
  assert.equal(fs.existsSync(externalLib), true);
});

test('LibraryService ignores libraries installed in Arduino IDE folders', (t) => {
  const fakeHome = createTempDir();
  const fakeManaged = createTempDir();
  const prevEnv = {
    USERPROFILE: process.env.USERPROFILE,
    HOME: process.env.HOME,
    TURBO_IDE_DATA_DIR: process.env.TURBO_IDE_DATA_DIR,
  };
  process.env.USERPROFILE = fakeHome;
  process.env.HOME = fakeHome;
  process.env.TURBO_IDE_DATA_DIR = path.join(fakeHome, 'TurboData');
  t.after(() => {
    for (const key of Object.keys(prevEnv)) {
      if (prevEnv[key] === undefined) delete process.env[key];
      else process.env[key] = prevEnv[key];
    }
    fs.rmSync(fakeHome, { recursive: true, force: true });
    fs.rmSync(fakeManaged, { recursive: true, force: true });
  });

  const arduinoLib = path.join(fakeHome, 'Documents', 'Arduino', 'libraries', 'OldSensorLib');
  fs.mkdirSync(path.join(arduinoLib, 'src'), { recursive: true });
  fs.writeFileSync(path.join(arduinoLib, 'library.properties'), 'name=OldSensorLib\nversion=1.0.2\n', 'utf8');
  fs.writeFileSync(path.join(arduinoLib, 'src', 'OldSensorLib.h'), '#pragma once\n', 'utf8');

  const managedLib = path.join(fakeManaged, 'TurboOnlyLib');
  fs.mkdirSync(path.join(managedLib, 'src'), { recursive: true });
  fs.writeFileSync(path.join(managedLib, 'library.properties'), 'name=TurboOnlyLib\nversion=2.0.0\n', 'utf8');
  fs.writeFileSync(path.join(managedLib, 'src', 'TurboOnlyLib.h'), '#pragma once\n', 'utf8');

  const libs = LibraryService.getLibraries('', { managedLibDir: fakeManaged });
  assert.equal(libs.some((lib) => lib.name === 'OldSensorLib'), false);
  assert.equal(libs.some((lib) => lib.name === 'TurboOnlyLib'), true);

  const examples = LibraryService.getExamples('', {
    libId: 'old_sensor_lib',
    name: 'OldSensorLib',
    managedLibDir: fakeManaged,
  });
  assert.deepEqual(examples, []);
});

test('GitRemoteService connects and disconnects real git remotes cleanly', async (t) => {
  const repoDir = createTempDir();
  t.after(() => fs.rmSync(repoDir, { recursive: true, force: true }));

  const sampleFile = path.join(repoDir, 'main.cpp');
  fs.writeFileSync(sampleFile, 'void setup() {}\nvoid loop() {}\n', 'utf8');

  const runGit = async (args) => {
    try {
      const stdout = execFileSync('git', args, { cwd: repoDir, encoding: 'utf8', windowsHide: true });
      return { success: true, stdout: stdout.trim(), stderr: '' };
    } catch (err) {
      return {
        success: false,
        error: err.message,
        stdout: err.stdout ? String(err.stdout).trim() : '',
        stderr: err.stderr ? String(err.stderr).trim() : '',
      };
    }
  };

  const connectRes = await GitRemoteService.connectRemote(runGit, 'https://github.com/example/esp32-demo.git');
  assert.equal(connectRes.success, true);
  assert.equal(connectRes.remoteUrl, 'https://github.com/example/esp32-demo.git');

  // Add a secondary remote too so we verify disconnect cleans all remotes
  await runGit(['remote', 'add', 'upstream', 'https://github.com/upstream/esp32-demo.git']);

  const before = await GitRemoteService.getPrimaryRemote(runGit);
  assert.equal(before.remoteName, 'origin');
  assert.equal(before.remoteUrl, 'https://github.com/example/esp32-demo.git');

  const discRes = await GitRemoteService.disconnectRemote(runGit);
  assert.equal(discRes.success, true);
  assert.equal(discRes.disconnected, true);
  assert.ok(discRes.removedRemotes.includes('origin'));
  assert.ok(discRes.removedRemotes.includes('upstream'));

  const after = await GitRemoteService.getPrimaryRemote(runGit);
  assert.equal(after.remoteName, null);
  assert.equal(after.remoteUrl, null);
  assert.equal(fs.existsSync(sampleFile), true);
});

test('ToolchainService resolves bundled portable Python and skips WindowsApps stubs on fresh systems', (t) => {
  const fakeResources = createTempDir();
  const fakeWinApps = createTempDir();
  const fakeHome = createTempDir();
  t.after(() => {
    fs.rmSync(fakeResources, { recursive: true, force: true });
    fs.rmSync(fakeWinApps, { recursive: true, force: true });
    fs.rmSync(fakeHome, { recursive: true, force: true });
  });

  const bundledPy = path.join(fakeResources, 'runtime', 'python', 'python.exe');
  fs.mkdirSync(path.dirname(bundledPy), { recursive: true });
  fs.writeFileSync(bundledPy, '');

  const storeStubDir = path.join(fakeWinApps, 'Microsoft', 'WindowsApps');
  fs.mkdirSync(storeStubDir, { recursive: true });
  fs.writeFileSync(path.join(storeStubDir, 'python.exe'), '');

  const envWithoutSysPython = {
    USERPROFILE: fakeHome,
    HOME: fakeHome,
    LOCALAPPDATA: fakeHome,
    PATH: storeStubDir,
  };

  assert.equal(
    ToolchainService.resolveBundledPythonExecutable({ platform: 'win32', resourcesPath: fakeResources }),
    bundledPy
  );
  const resolved = ToolchainService.resolvePythonExecutable({
    platform: 'win32',
    env: envWithoutSysPython,
    resourcesPath: fakeResources,
  });
  assert.equal(resolved, bundledPy);
});

test('ToolchainService.getToolchainStatus tracks frameworkInstalled and global turboCacheWarmed accurately', (t) => {
  const fakeHome = createTempDir();
  const fakeResources = createTempDir();
  t.after(() => {
    fs.rmSync(fakeHome, { recursive: true, force: true });
    fs.rmSync(fakeResources, { recursive: true, force: true });
  });

  const pioHome = path.join(fakeHome, 'AppData', 'Local', 'Turbo IDE', 'toolchain');
  const pioExe = path.join(pioHome, 'penv', 'Scripts', 'pio.exe');
  const pyExe = path.join(pioHome, 'penv', 'Scripts', 'python.exe');
  const gxxExe = path.join(pioHome, 'packages', 'toolchain-xtensa-esp-elf', 'bin', 'xtensa-esp32-elf-g++.exe');
  const espPlatDir = path.join(pioHome, 'platforms', 'espressif32');
  for (const file of [pioExe, pyExe, gxxExe]) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, '');
  }
  fs.mkdirSync(espPlatDir, { recursive: true });

  const env = { USERPROFILE: fakeHome, HOME: fakeHome, PATH: '' };
  const partialStatus = ToolchainService.getToolchainStatus({
    platform: 'win32',
    environment: 'esp32dev',
    env,
    resourcesPath: fakeResources,
  });
  assert.equal(partialStatus.ready, true);
  assert.equal(partialStatus.frameworkInstalled, false);
  assert.equal(partialStatus.turboCacheWarmed, false);

  fs.mkdirSync(path.join(pioHome, 'packages', 'framework-arduinoespressif32'), { recursive: true });
  const warmedDir = path.join(pioHome, 'turbo_cache', 'esp32dev__v3');
  fs.mkdirSync(warmedDir, { recursive: true });
  fs.writeFileSync(path.join(warmedDir, 'base_metadata.json'), '{}', 'utf8');
  fs.writeFileSync(path.join(warmedDir, 'libFrameworkArduino.a'), '', 'utf8');

  const fullStatus = ToolchainService.getToolchainStatus({
    platform: 'win32',
    environment: 'esp32dev',
    env,
    resourcesPath: fakeResources,
  });
  assert.equal(fullStatus.frameworkInstalled, true);
  assert.equal(fullStatus.turboCacheWarmed, true);
});

test('ToolchainService.resolvePioExecutable ignores Windows .cmd shims that cannot be spawned directly', () => {
  const fakeHome = createTempDir();
  try {
    const pioHome = path.join(fakeHome, 'AppData', 'Local', 'Turbo IDE', 'toolchain');
    const shimDir = path.join(fakeHome, 'shim-bin');
    const exeDir = path.join(fakeHome, 'pio-bin');
    const shim = path.join(shimDir, 'pio.cmd');
    const realExe = path.join(exeDir, 'pio.exe');
    const fakeFiles = new Set([shim, realExe]);
    const env = {
      USERPROFILE: fakeHome,
      HOME: fakeHome,
      LOCALAPPDATA: path.join(fakeHome, 'AppData', 'Local'),
      PATH: `${shimDir}${path.delimiter}${exeDir}${path.delimiter}${path.join(fakeHome, 'empty')}`,
      PLATFORMIO_CORE_DIR: pioHome,
    };
    const existsSync = (file) => fakeFiles.has(path.resolve(String(file)));

    assert.equal(
      ToolchainService.resolvePioExecutable({ platform: 'win32', env, existsSync }),
      realExe
    );

    fakeFiles.delete(realExe);
    assert.equal(
      ToolchainService.resolvePioExecutable({ platform: 'win32', env, existsSync }),
      null
    );
  } finally {
    fs.rmSync(fakeHome, { recursive: true, force: true });
  }
});

test('ToolchainService.getToolchainStatus detects pyserial from the resolved Python runtime', (t) => {
  const fakeHome = createTempDir();
  t.after(() => fs.rmSync(fakeHome, { recursive: true, force: true }));

  const localAppData = path.join(fakeHome, 'AppData', 'Local');
  const pythonExe = path.join(localAppData, 'Programs', 'Python', 'Python311', 'python.exe');
  fs.mkdirSync(path.dirname(pythonExe), { recursive: true });
  fs.writeFileSync(pythonExe, '');

  const env = {
    USERPROFILE: fakeHome,
    HOME: fakeHome,
    LOCALAPPDATA: localAppData,
    PATH: '',
  };
  const probed = [];
  const status = ToolchainService.getToolchainStatus({
    platform: 'win32',
    environment: 'esp32dev',
    env,
    pyserialProbe: (candidate) => {
      probed.push(candidate);
      return candidate === pythonExe;
    },
  });

  assert.equal(status.pythonPath, pythonExe);
  assert.equal(status.pyserialInstalled, true);
  assert.deepEqual(probed, [pythonExe]);

  const withoutSerial = ToolchainService.getToolchainStatus({
    platform: 'win32',
    environment: 'esp32dev',
    env,
    pyserialProbe: () => false,
  });
  assert.equal(withoutSerial.pyserialInstalled, false);
});

test('ToolchainService resolves canonical ESP32 board environment names', () => {
  assert.equal(ToolchainService.resolveTargetPlatform({ environment: 'nodemcu-32s' }), 'espressif32');
  assert.equal(ToolchainService.resolveTargetPlatform({ environment: 'esp32-c3-devkitm-1' }), 'espressif32');
  assert.equal(ToolchainService.resolveTargetPlatform({ environment: 'waveshare-esp32-p4' }), 'espressif32');

  const projectDir = createTempDir();
  try {
    fs.writeFileSync(
      path.join(projectDir, 'platformio.ini'),
      '[env:waveshare-esp32-p4]\nplatform = https://github.com/pioarduino/platform-espressif32/releases/download/stable/platform-espressif32.zip\nboard = waveshare-esp32-p4\n',
      'utf8'
    );
    assert.equal(
      ToolchainService.resolveTargetPlatform({ projectDir, environment: 'waveshare-esp32-p4' }),
      'espressif32'
    );

    const bootstrapDir = createTempDir();
    try {
      ToolchainService.prepareBootstrapProject({
        bootstrapDir,
        targetPlatform: 'espressif32',
        useEnv: 'waveshare-esp32-p4',
      });
      assert.equal(fs.existsSync(path.join(bootstrapDir, 'boards', 'waveshare-esp32-p4.json')), true);
      const bootIni = fs.readFileSync(path.join(bootstrapDir, 'platformio.ini'), 'utf8');
      assert.match(bootIni, /boards_dir = boards/);
      assert.match(bootIni, /pioarduino\/platform-espressif32/);
    } finally {
      fs.rmSync(bootstrapDir, { recursive: true, force: true });
    }
  } finally {
    fs.rmSync(projectDir, { recursive: true, force: true });
  }
});

test('TurboEngine.isSupported respects PLATFORMIO_CORE_DIR', (t) => {
  const projectDir = createTempDir();
  const customPioHome = createTempDir();
  const prevPioCoreDir = process.env.PLATFORMIO_CORE_DIR;
  process.env.PLATFORMIO_CORE_DIR = customPioHome;
  t.after(() => {
    if (prevPioCoreDir === undefined) delete process.env.PLATFORMIO_CORE_DIR;
    else process.env.PLATFORMIO_CORE_DIR = prevPioCoreDir;
    fs.rmSync(projectDir, { recursive: true, force: true });
    fs.rmSync(customPioHome, { recursive: true, force: true });
  });

  fs.writeFileSync(path.join(projectDir, 'platformio.ini'), '[env:esp32dev]\nplatform = espressif32\nboard = esp32dev\n', 'utf8');
  const ext = process.platform === 'win32' ? '.exe' : '';
  const pkgDir = path.join(customPioHome, 'packages');
  const requiredFiles = [
    path.join(pkgDir, 'tool-ninja', `ninja${ext}`),
    path.join(pkgDir, 'toolchain-xtensa-esp32', 'bin', `xtensa-esp32-elf-g++${ext}`),
    path.join(pkgDir, 'toolchain-xtensa-esp32', 'bin', `xtensa-esp32-elf-gcc${ext}`),
    path.join(pkgDir, 'toolchain-xtensa-esp32', 'bin', `xtensa-esp32-elf-size${ext}`),
    path.join(customPioHome, 'penv', 'Scripts', `esptool${ext}`),
  ];
  for (const file of requiredFiles) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, '');
  }

  assert.equal(TurboEngine.isSupported(projectDir, 'esp32dev'), true);
});
