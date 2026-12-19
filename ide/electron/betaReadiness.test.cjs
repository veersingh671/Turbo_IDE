const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const LibraryService = require('./libraryService.cjs');
const serialService = require('./serialService.cjs');
const TurboEngine = require('./turboEngine.cjs');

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
  const sdkInc = path.join(engine.userProfile, '.platformio', 'packages', 'framework-arduinoespressif32-libs', 'esp32', 'dio_qspi', 'include');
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
