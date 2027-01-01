const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const TurboEngine = require('./turboEngine.cjs');
const ToolchainService = require('./toolchainService.cjs');

const createTempDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'turbo-engine-test-'));

test('scanLibrarySources skips examples, tests, hidden folders, and nested PlatformIO projects', (t) => {
  const root = createTempDir();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const engine = new TurboEngine(root, 'esp32dev', { managedLibDir: path.join(root, 'managed') });
  const libraryDir = path.join(root, 'lib', 'SampleLib');
  const write = (rel, content = '') => {
    const file = path.join(libraryDir, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content, 'utf8');
  };

  write('SampleLib.h', '#pragma once\n');
  write('src/SampleLib.cpp', '#include "SampleLib.h"\n');
  write('examples/Basic/Basic.cpp', 'void setup() {}\n');
  write('examples/Basic/test1_project/src/main.cpp', 'void setup() {}\nvoid loop() {}\n');
  write('examples/Basic/test1_project/platformio.ini', '[env:esp32dev]\n');
  write('test/Test.cpp', 'void setup() {}\n');
  write('.hidden/Hidden.cpp', 'void setup() {}\n');
  write('node_modules/pkg/pkg.cpp', 'void setup() {}\n');
  write('tools/Generated/platformio.ini', '[env:esp32dev]\n');
  write('tools/Generated/src/main.cpp', 'void setup() {}\nvoid loop() {}\n');
  write('src/NestedGenerated/platformio.ini', '[env:esp32dev]\n');
  write('src/NestedGenerated/src/main.cpp', 'void setup() {}\nvoid loop() {}\n');
  write('extras/conf_test/x64.cpp', 'static_assert(false, "never compile extras");\n');
  write('extras/fuzzing/reproducer.cpp', 'int fuzz() { return 0; }\n');
  write('root_unused.cpp', 'void shouldNotCompileWhenSrcExists() {}\n');

  const files = engine.scanLibrarySources(libraryDir, ['.cpp', '.c']);
  const relatives = files.map((f) => path.relative(libraryDir, f).replace(/\\/g, '/'));

  assert.deepEqual(relatives.sort(), ['src/SampleLib.cpp']);
});

test('scanProjectLibrarySources scans direct library files but skips nested projects', (t) => {
  const root = createTempDir();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const engine = new TurboEngine(root, 'esp32dev', { managedLibDir: path.join(root, 'managed') });
  const projectLib = path.join(root, 'project', 'lib');
  const write = (rel, content = '') => {
    const file = path.join(projectLib, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content, 'utf8');
  };

  write('RootedLib/RootedLib.cpp', '#include "RootedLib.h"\n');
  write('RootedLib/library.properties', 'name=RootedLib\nversion=1.0.0\n');
  write('RootedLib/platformio.ini', '[env:esp32dev]\n'); // library's own CI config is still a library
  write('RootedLib/examples/Demo/Demo.cpp', 'void setup() {}\n');
  write('RootedLib/examples/Demo/Demo_project/src/main.cpp', 'void setup() {}\nvoid loop() {}\n');
  write('RootedLib/examples/Demo/Demo_project/platformio.ini', '[env:esp32dev]\n');
  write('RootedLib/ci/Nested/platformio.ini', '[env:esp32dev]\n');
  write('RootedLib/ci/Nested/src/main.cpp', 'void setup() {}\nvoid loop() {}\n');
  write('Direct.cpp', 'void setup() {}\n');

  const files = engine.scanProjectLibrarySources(projectLib, ['.cpp', '.c']);
  const relatives = files.map((f) => path.relative(projectLib, f).replace(/\\/g, '/'));

  assert.deepEqual(relatives.sort(), ['Direct.cpp', 'RootedLib/RootedLib.cpp']);
});

test('generateNinja ignores example and nested generated project sources in project lib', (t) => {
  const projectDir = createTempDir();
  t.after(() => fs.rmSync(projectDir, { recursive: true, force: true }));

  const engine = new TurboEngine(projectDir, 'esp32dev', { managedLibDir: path.join(projectDir, 'managed') });
  engine.pioPackages = path.join(projectDir, '.fake-pio-packages');
  engine.buildDir = path.join(projectDir, '.pio', 'build', 'esp32dev');
  fs.mkdirSync(path.join(projectDir, 'src'), { recursive: true });
  fs.writeFileSync(path.join(projectDir, 'src', 'main.cpp'), '#include "SampleLib.h"\nvoid setup() {}\nvoid loop() {}\n');
  fs.writeFileSync(path.join(projectDir, 'platformio.ini'), '[env:esp32dev]\nplatform = espressif32\nboard = esp32dev\nframework = arduino\n');

  const libraryDir = path.join(projectDir, 'lib', 'SampleLib');
  const writeLib = (rel, content = '') => {
    const file = path.join(libraryDir, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content, 'utf8');
  };
  writeLib('SampleLib.h', '#pragma once\n');
  writeLib('src/SampleLib.cpp', '#include "SampleLib.h"\nvoid sample() {}\n');
  writeLib('examples/Basic/Basic.cpp', 'void setup() {}\nvoid loop() {}\n');
  writeLib('examples/Basic/test1_project/platformio.ini', '[env:esp32dev]\n');
  writeLib('examples/Basic/test1_project/src/main.cpp', 'void setup() {}\nvoid loop() {}\n');

  fs.mkdirSync(engine.buildDir, { recursive: true });
  fs.writeFileSync(path.join(engine.buildDir, 'bootloader.bin'), '');
  fs.writeFileSync(path.join(engine.buildDir, 'partitions.bin'), '');
  engine.ensureArduinoArchive = () => {
    const archive = path.join(engine.buildDir, 'libFrameworkArduino.a');
    fs.writeFileSync(archive, '');
    return archive;
  };

  const result = engine.generateNinja({
    defines: [],
    cxx_flags: [],
    cc_flags: [],
    includes: { build: [], compatlib: [] },
  });
  const ninja = fs.readFileSync(result.ninjaFilePath, 'utf8').replace(/\\/g, '/');

  assert.match(ninja, /lib\/SampleLib\/src\/SampleLib\.cpp/);
  assert.doesNotMatch(ninja, /examples\//i);
  assert.doesNotMatch(ninja, /test1_project/i);
});

test('TurboEngine supports pioarduino flat v3 libs and native tool-esptool without tool-ninja', (t) => {
  const projectDir = createTempDir();
  const pioHome = createTempDir();
  const prevPioCoreDir = process.env.PLATFORMIO_CORE_DIR;
  process.env.PLATFORMIO_CORE_DIR = pioHome;
  t.after(() => {
    if (prevPioCoreDir === undefined) delete process.env.PLATFORMIO_CORE_DIR;
    else process.env.PLATFORMIO_CORE_DIR = prevPioCoreDir;
    fs.rmSync(projectDir, { recursive: true, force: true });
    fs.rmSync(pioHome, { recursive: true, force: true });
  });

  fs.writeFileSync(
    path.join(projectDir, 'platformio.ini'),
    '[env:esp32dev]\nplatform = espressif32\nboard = esp32dev\nframework = arduino\n',
    'utf8'
  );
  fs.mkdirSync(path.join(projectDir, 'src'), { recursive: true });
  fs.writeFileSync(path.join(projectDir, 'src', 'main.cpp'), 'void setup() {}\nvoid loop() {}\n');

  const ext = process.platform === 'win32' ? '.exe' : '';
  const pkgDir = path.join(pioHome, 'packages');
  const v3Libs = path.join(pkgDir, 'framework-arduinoespressif32-esp32-libs');
  fs.mkdirSync(path.join(v3Libs, 'flags'), { recursive: true });
  fs.writeFileSync(path.join(v3Libs, 'flags', 'ld_flags'), '-Wl,--gc-sections\n');
  fs.writeFileSync(path.join(v3Libs, 'flags', 'ld_scripts'), '-T memory.ld\n');
  fs.writeFileSync(path.join(v3Libs, 'flags', 'ld_libs'), '-lc -lm\n');

  const tcBin = path.join(pkgDir, 'toolchain-xtensa-esp-elf', 'bin');
  fs.mkdirSync(tcBin, { recursive: true });
  for (const bin of [`xtensa-esp32-elf-g++${ext}`, `xtensa-esp32-elf-gcc${ext}`, `xtensa-esp32-elf-size${ext}`]) {
    fs.writeFileSync(path.join(tcBin, bin), '');
  }
  const esptoolDir = path.join(pkgDir, 'tool-esptool');
  fs.mkdirSync(esptoolDir, { recursive: true });
  fs.writeFileSync(path.join(esptoolDir, `esptool${ext}`), '');
  fs.writeFileSync(path.join(esptoolDir, 'package.json'), JSON.stringify({ version: '5.1.0' }));

  assert.equal(TurboEngine.isSupported(projectDir, 'esp32dev'), true);

  const engine = new TurboEngine(projectDir, 'esp32dev', { managedLibDir: path.join(projectDir, 'managed') });
  fs.mkdirSync(engine.buildDir, { recursive: true });
  fs.writeFileSync(path.join(engine.buildDir, 'bootloader.bin'), '');
  fs.writeFileSync(path.join(engine.buildDir, 'partitions.bin'), '');
  fs.writeFileSync(path.join(engine.buildDir, 'libFrameworkArduino.a'), '');

  const plan = engine.generateNinja({
    defines: ['ESP32=ESP32'],
    cxx_flags: ['-Os'],
    cc_flags: ['-Os'],
    includes: {
      build: [path.join(v3Libs, 'include')],
      compatlib: [],
    },
  });
  const preLink = fs.readFileSync(path.join(engine.turboDir, 'pre_link.rsp'), 'utf8');
  const postLink = fs.readFileSync(path.join(engine.turboDir, 'post_link.rsp'), 'utf8');
  assert.match(preLink, /-Wl,--gc-sections/);
  assert.match(postLink, /framework-arduinoespressif32-esp32-libs/);
  assert.equal(plan.compileTasks.length, 1);

  const flashCmd = engine._resolveWriteFlashCommand({ chip: 'esp32', port: 'COM3', baud: 921600, segments: [] });
  assert.equal(flashCmd?.cmd, path.join(esptoolDir, `esptool${ext}`));
  assert.ok(flashCmd?.args.includes('write-flash'));
});

test('TurboEngine._computeIniSignature ignores upload/monitor speed edits and tracks compiler flags', (t) => {
  const projectDir = createTempDir();
  t.after(() => fs.rmSync(projectDir, { recursive: true, force: true }));

  const managedDir = path.join(projectDir, 'managed');
  fs.mkdirSync(path.join(managedDir, 'FastLED', 'src'), { recursive: true });
  const iniPath = path.join(projectDir, 'platformio.ini');
  fs.writeFileSync(
    iniPath,
    ['[env:esp32dev]', 'platform = espressif32', 'board = esp32dev', 'upload_speed = 921600', 'monitor_speed = 115200'].join('\n'),
    'utf8'
  );

  const engine = new TurboEngine(projectDir, 'esp32dev', { managedLibDir: managedDir });
  const sig1 = engine._computeIniSignature();

  fs.writeFileSync(
    iniPath,
    [
      '[env:esp32dev]',
      'platform = espressif32',
      'board = esp32dev',
      'upload_speed = 460800',
      'monitor_speed = 9600',
      'lib_deps =',
      '    FastLED',
    ].join('\n'),
    'utf8'
  );
  const sig2 = engine._computeIniSignature();
  assert.equal(sig1, sig2);

  fs.writeFileSync(
    iniPath,
    ['[env:esp32dev]', 'platform = espressif32', 'board = esp32dev', 'build_flags = -DMY_FLAG=1'].join('\n'),
    'utf8'
  );
  const sig3 = engine._computeIniSignature();
  assert.notEqual(sig1, sig3);
});

test('TurboEngine trims unused managed/compatlib include paths and adds -pipe', (t) => {
  const projectDir = createTempDir();
  const managedDir = createTempDir();
  t.after(() => {
    fs.rmSync(projectDir, { recursive: true, force: true });
    fs.rmSync(managedDir, { recursive: true, force: true });
  });

  fs.mkdirSync(path.join(projectDir, 'src'), { recursive: true });
  fs.writeFileSync(path.join(projectDir, 'src', 'main.cpp'), '#include <UsedLib.h>\nvoid setup() {}\nvoid loop() {}\n');

  fs.mkdirSync(path.join(managedDir, 'UsedLib', 'src'), { recursive: true });
  fs.writeFileSync(path.join(managedDir, 'UsedLib', 'src', 'UsedLib.h'), '#pragma once\n');
  fs.writeFileSync(path.join(managedDir, 'UsedLib', 'src', 'UsedLib.cpp'), '#include "UsedLib.h"\n');

  fs.mkdirSync(path.join(managedDir, 'UnusedHeavyLib', 'src'), { recursive: true });
  fs.writeFileSync(path.join(managedDir, 'UnusedHeavyLib', 'src', 'UnusedHeavyLib.h'), '#pragma once\n');
  fs.writeFileSync(path.join(managedDir, 'UnusedHeavyLib', 'src', 'UnusedHeavyLib.cpp'), '#include "UnusedHeavyLib.h"\n');

  const engine = new TurboEngine(projectDir, 'esp32dev', { managedLibDir: managedDir });
  engine.pioPackages = path.join(projectDir, '.fake-pio-packages');
  engine.buildDir = path.join(projectDir, '.pio', 'build', 'esp32dev');
  fs.mkdirSync(engine.buildDir, { recursive: true });
  fs.writeFileSync(path.join(engine.buildDir, 'bootloader.bin'), '');
  fs.writeFileSync(path.join(engine.buildDir, 'partitions.bin'), '');
  engine.ensureArduinoArchive = () => {
    const archive = path.join(engine.buildDir, 'libFrameworkArduino.a');
    fs.writeFileSync(archive, '');
    return archive;
  };

  engine.generateNinja({
    defines: ['ESP32=ESP32'],
    cxx_flags: ['-Os'],
    cc_flags: ['-Os'],
    includes: { build: [], compatlib: [] },
  });

  const cxxRsp = fs.readFileSync(path.join(engine.turboDir, 'cxx_flags.rsp'), 'utf8');
  assert.match(cxxRsp, /-pipe/);
  assert.match(cxxRsp, /UsedLib/);
  assert.doesNotMatch(cxxRsp, /UnusedHeavyLib/);
});

test('TurboEngine _parseDepfile and global lib_obj_cache reuse cached library objects safely', (t) => {
  const projectDir = createTempDir();
  const cacheDir = createTempDir();
  t.after(() => {
    fs.rmSync(projectDir, { recursive: true, force: true });
    fs.rmSync(cacheDir, { recursive: true, force: true });
  });

  const engine = new TurboEngine(projectDir, 'esp32dev', { managedLibDir: path.join(projectDir, 'managed') });
  engine.globalCacheDir = cacheDir;
  engine.libObjCacheDir = path.join(cacheDir, 'lib_obj_cache');

  const libSrc = path.join(projectDir, 'managed', 'CachedLib', 'CachedLib.cpp');
  const libHdr = path.join(projectDir, 'managed', 'CachedLib', 'CachedLib.h');
  const objOut = path.join(engine.turboDir, 'obj', 'CachedLib.cpp.o');
  fs.mkdirSync(path.dirname(libSrc), { recursive: true });
  fs.mkdirSync(path.dirname(objOut), { recursive: true });
  fs.writeFileSync(libHdr, '#define LIB_VER 1\n', 'utf8');
  fs.writeFileSync(libSrc, '#include "CachedLib.h"\nint fn() { return LIB_VER; }\n', 'utf8');
  fs.writeFileSync(objOut, 'FAKE_ELF_OBJ', 'utf8');
  fs.writeFileSync(
    `${objOut}.d`,
    `${objOut.replace(/\\/g, '/')}: ${libSrc.replace(/\\/g, '/')} \\\n  ${libHdr.replace(/\\/g, '/')}\n`,
    'utf8'
  );

  const parsedDeps = engine._parseDepfile(`${objOut}.d`);
  assert.equal(parsedDeps?.length, 2);

  engine._saveTasksToGlobalObjCache([
    { src: libSrc, obj: objOut, flagsHash: 'abc123', cacheable: true },
  ]);

  const hit = engine._lookupGlobalObjCache(libSrc, 'abc123');
  assert.ok(hit);
  assert.equal(fs.readFileSync(hit.objFile, 'utf8'), 'FAKE_ELF_OBJ');

  // Modifying a tracked header invalidates the global cache entry automatically
  fs.writeFileSync(libHdr, '#define LIB_VER 2 // updated\n', 'utf8');
  const missAfterHeaderEdit = engine._lookupGlobalObjCache(libSrc, 'abc123');
  assert.equal(missAfterHeaderEdit, null);
});

test('TurboEngine supports AVR boards and links core/variant archives into firmware.hex', (t) => {
  const projectDir = createTempDir();
  const pioHome = createTempDir();
  const prevPioCoreDir = process.env.PLATFORMIO_CORE_DIR;
  process.env.PLATFORMIO_CORE_DIR = pioHome;
  t.after(() => {
    if (prevPioCoreDir === undefined) delete process.env.PLATFORMIO_CORE_DIR;
    else process.env.PLATFORMIO_CORE_DIR = prevPioCoreDir;
    fs.rmSync(projectDir, { recursive: true, force: true });
    fs.rmSync(pioHome, { recursive: true, force: true });
  });

  fs.writeFileSync(
    path.join(projectDir, 'platformio.ini'),
    '[env:uno]\nplatform = atmelavr\nboard = uno\nframework = arduino\n',
    'utf8'
  );
  fs.mkdirSync(path.join(projectDir, 'src'), { recursive: true });
  fs.writeFileSync(path.join(projectDir, 'src', 'main.cpp'), '#include <Arduino.h>\nvoid setup() {}\nvoid loop() {}\n');

  const ext = process.platform === 'win32' ? '.exe' : '';
  const pkgDir = path.join(pioHome, 'packages');
  const tcBin = path.join(pkgDir, 'toolchain-atmelavr', 'bin');
  fs.mkdirSync(tcBin, { recursive: true });
  for (const bin of [`avr-g++${ext}`, `avr-gcc${ext}`, `avr-size${ext}`, `avr-objcopy${ext}`]) {
    fs.writeFileSync(path.join(tcBin, bin), '');
  }
  const frameworkDir = path.join(pkgDir, 'framework-arduino-avr');
  const coreDir = path.join(frameworkDir, 'cores', 'arduino');
  const variantDir = path.join(frameworkDir, 'variants', 'standard');
  fs.mkdirSync(coreDir, { recursive: true });
  fs.mkdirSync(variantDir, { recursive: true });
  const boardDir = path.join(pioHome, 'platforms', 'atmelavr', 'boards');
  fs.mkdirSync(boardDir, { recursive: true });
  fs.writeFileSync(
    path.join(boardDir, 'uno.json'),
    JSON.stringify({ upload: { maximum_ram_size: 2048, maximum_size: 32256 } }),
    'utf8'
  );

  assert.equal(TurboEngine.isSupported(projectDir, 'uno'), true);
  assert.equal(TurboEngine.isSupported(projectDir, 'pico'), false);

  const engine = new TurboEngine(projectDir, 'uno', { managedLibDir: path.join(projectDir, 'managed') });
  assert.equal(engine.family, 'avr');
  assert.equal(engine.getFirmwareFileName(), 'firmware.hex');
  fs.mkdirSync(engine.buildDir, { recursive: true });
  fs.writeFileSync(path.join(engine.buildDir, 'libFrameworkArduinoVariant.a'), '');
  engine.ensureArduinoArchive = () => {
    const archive = path.join(engine.buildDir, 'libFrameworkArduino.a');
    fs.writeFileSync(archive, '');
    return archive;
  };

  const plan = engine.generateNinja({
    defines: ['ARDUINO_AVR_UNO', 'F_CPU=16000000L'],
    cxx_flags: ['-fno-exceptions', '-mmcu=atmega328p', '-Os', '-ffunction-sections', '-fdata-sections', '-flto'],
    cc_flags: ['-mmcu=atmega328p', '-Os', '-flto'],
    includes: { build: [coreDir, variantDir], compatlib: [] },
  });
  const ninja = fs.readFileSync(plan.ninjaFilePath, 'utf8');
  const preLink = fs.readFileSync(path.join(engine.turboDir, 'pre_link.rsp'), 'utf8');
  const postLink = fs.readFileSync(path.join(engine.turboDir, 'post_link.rsp'), 'utf8');
  const flagsRsp = fs.readFileSync(path.join(engine.turboDir, 'cxx_flags.rsp'), 'utf8');
  assert.match(flagsRsp, /-mmcu=atmega328p/);
  assert.doesNotMatch(flagsRsp, / -pipe/);
  assert.match(preLink, /-mmcu=atmega328p/);
  assert.match(preLink, /-flto/);
  assert.match(postLink, /libFrameworkArduinoVariant\.a/);
  assert.match(postLink, /libFrameworkArduino\.a/);
  assert.match(postLink, /-Wl,--start-group/);
  assert.match(ninja, /firmware\.elf/);
  assert.equal(plan.compileTasks.length, 1);
  assert.deepEqual(engine._resolveBoardMemoryLimits(), { ramMaxBytes: 2048, flashMaxBytes: 32256 });
});

test('ToolchainService.getToolchainStatus recognizes AVR toolchain and turbo cache', (t) => {
  const fakeHome = createTempDir();
  t.after(() => fs.rmSync(fakeHome, { recursive: true, force: true }));

  const ext = process.platform === 'win32' ? '.exe' : '';
  const pioHome = path.join(fakeHome, 'AppData', 'Local', 'Turbo IDE', 'toolchain');
  const pioExe = path.join(pioHome, 'penv', 'Scripts', 'pio.exe');
  const avrGxx = path.join(pioHome, 'packages', 'toolchain-atmelavr', 'bin', `avr-g++${ext}`);
  fs.mkdirSync(path.dirname(pioExe), { recursive: true });
  fs.mkdirSync(path.dirname(avrGxx), { recursive: true });
  fs.mkdirSync(path.join(pioHome, 'platforms', 'atmelavr'), { recursive: true });
  fs.mkdirSync(path.join(pioHome, 'packages', 'framework-arduino-avr'), { recursive: true });
  const cacheDir = path.join(pioHome, 'turbo_cache', 'uno__fw-5.4.0');
  fs.mkdirSync(cacheDir, { recursive: true });
  fs.writeFileSync(pioExe, '');
  fs.writeFileSync(avrGxx, '');
  fs.writeFileSync(path.join(cacheDir, 'base_metadata.json'), '{}', 'utf8');
  fs.writeFileSync(path.join(cacheDir, 'libFrameworkArduino.a'), '', 'utf8');
  fs.writeFileSync(path.join(cacheDir, 'libFrameworkArduinoVariant.a'), '', 'utf8');

  const status = ToolchainService.getToolchainStatus({
    environment: 'uno',
    env: { USERPROFILE: fakeHome, HOME: fakeHome, PATH: '' },
    checkPyserial: false,
  });
  assert.equal(status.targetPlatform, 'atmelavr');
  assert.equal(status.platformInstalled, true);
  assert.equal(status.compilerInstalled, true);
  assert.equal(status.frameworkInstalled, true);
  assert.equal(status.turboCacheWarmed, true);
  assert.equal(status.ready, true);
});

test('ToolchainService.getToolchainStatus skips pyserial subprocess probe when checkPyserial is false', (t) => {
  const fakeHome = createTempDir();
  t.after(() => fs.rmSync(fakeHome, { recursive: true, force: true }));

  const pythonExe = path.join(fakeHome, 'python.exe');
  fs.writeFileSync(pythonExe, '');
  let probeCalls = 0;

  const status = ToolchainService.getToolchainStatus({
    platform: 'win32',
    environment: 'esp32dev',
    checkPyserial: false,
    env: { USERPROFILE: fakeHome, HOME: fakeHome, PATH: fakeHome },
    pyserialProbe: () => {
      probeCalls += 1;
      return true;
    },
  });

  assert.equal(probeCalls, 0);
  assert.equal(status.pyserialInstalled, false);
});

test('TurboEngine._isLibDepSatisfiedLocally handles .pio/libdeps and manifest names and deduplicates managed vs project libs', (t) => {
  const root = createTempDir();
  const prevPioDir = process.env.PLATFORMIO_CORE_DIR;
  t.after(() => {
    if (prevPioDir === undefined) delete process.env.PLATFORMIO_CORE_DIR;
    else process.env.PLATFORMIO_CORE_DIR = prevPioDir;
    fs.rmSync(root, { recursive: true, force: true });
  });

  const pioHome = path.join(root, 'pio_home');
  process.env.PLATFORMIO_CORE_DIR = pioHome;
  const projectDir = path.join(root, 'proj');
  const managedDir = path.join(root, 'managed');
  fs.mkdirSync(path.join(projectDir, 'src'), { recursive: true });
  fs.mkdirSync(path.join(projectDir, '.pio', 'libdeps', 'esp32dev'), { recursive: true });

  // Project lib uses underscores; managed lib uses spaces + manifest name
  const projLib = path.join(projectDir, 'lib', 'Adafruit_NeoPixel');
  fs.mkdirSync(path.join(projLib, 'src'), { recursive: true });
  fs.writeFileSync(path.join(projLib, 'library.properties'), 'name=Adafruit NeoPixel\nversion=1.12.0\n', 'utf8');
  fs.writeFileSync(path.join(projLib, 'src', 'Adafruit_NeoPixel.h'), '#pragma once\n', 'utf8');
  fs.writeFileSync(path.join(projLib, 'src', 'Adafruit_NeoPixel.cpp'), '#include "Adafruit_NeoPixel.h"\n', 'utf8');

  const managedNeo = path.join(managedDir, 'Adafruit NeoPixel');
  fs.mkdirSync(path.join(managedNeo, 'src'), { recursive: true });
  fs.writeFileSync(path.join(managedNeo, 'library.properties'), 'name=Adafruit NeoPixel\nversion=1.12.0\n', 'utf8');
  fs.writeFileSync(path.join(managedNeo, 'src', 'Adafruit_NeoPixel.h'), '#pragma once\n', 'utf8');
  fs.writeFileSync(path.join(managedNeo, 'src', 'Adafruit_NeoPixel.cpp'), '#include "Adafruit_NeoPixel.h"\n', 'utf8');

  fs.writeFileSync(
    path.join(projectDir, 'platformio.ini'),
    '[env:esp32dev]\nplatform = espressif32\nboard = esp32dev\nframework = arduino\nlib_deps = adafruit/Adafruit NeoPixel @ ^1.12.0\n',
    'utf8'
  );
  fs.writeFileSync(path.join(projectDir, 'src', 'main.cpp'), '#include <Adafruit_NeoPixel.h>\nvoid setup(){}\nvoid loop(){}\n', 'utf8');

  const engine = new TurboEngine(projectDir, 'esp32dev', { managedLibDir: managedDir });
  fs.mkdirSync(engine.buildDir, { recursive: true });
  fs.writeFileSync(path.join(engine.buildDir, 'bootloader.bin'), '', 'utf8');
  fs.writeFileSync(path.join(engine.buildDir, 'partitions.bin'), '', 'utf8');
  fs.writeFileSync(path.join(engine.buildDir, 'libFrameworkArduino.a'), '', 'utf8');
  assert.equal(engine._isLibDepSatisfiedLocally('adafruit/Adafruit NeoPixel @ ^1.12.0'), true);
  assert.equal(engine._hasStandardIni({ allowLocalLibDeps: true }), true);

  const meta = {
    defines: ['ARDUINO=10812'],
    includes: { build: [path.join(projectDir, 'src')], compatlib: [] },
    cxx_flags: ['-std=gnu++17'],
    cc_flags: ['-std=gnu11'],
    cxx_path: 'g++',
    cc_path: 'gcc',
    env_name: 'esp32dev',
  };
  const plan = engine.generateNinja(meta);
  const neoTasks = plan.compileTasks.filter((task) => /Adafruit_NeoPixel\.cpp$/i.test(task.src));
  assert.equal(neoTasks.length, 1);
  assert.ok(neoTasks[0].src.startsWith(projLib));
});

test('TurboEngine.clean clears all project build/metadata caches while preserving installed libraries', async (t) => {
  const root = createTempDir();
  const prevPioDir = process.env.PLATFORMIO_CORE_DIR;
  t.after(() => {
    if (prevPioDir === undefined) delete process.env.PLATFORMIO_CORE_DIR;
    else process.env.PLATFORMIO_CORE_DIR = prevPioDir;
    fs.rmSync(root, { recursive: true, force: true });
  });

  process.env.PLATFORMIO_CORE_DIR = path.join(root, 'pio_home');
  const projectDir = path.join(root, 'proj');
  fs.mkdirSync(path.join(projectDir, '.pio', 'turbo', 'obj'), { recursive: true });
  fs.mkdirSync(path.join(projectDir, '.pio', 'build', 'esp32dev'), { recursive: true });
  fs.mkdirSync(path.join(projectDir, '.pio', '.cache'), { recursive: true });
  fs.mkdirSync(path.join(projectDir, '.pio', 'libdeps', 'esp32dev', 'DepLib'), { recursive: true });
  fs.mkdirSync(path.join(projectDir, '.turbo-build'), { recursive: true });
  fs.mkdirSync(path.join(projectDir, 'lib', 'MyLib'), { recursive: true });

  fs.writeFileSync(path.join(projectDir, '.pio', 'turbo', 'obj', 'main.cpp.o'), 'object-bytes', 'utf8');
  fs.writeFileSync(path.join(projectDir, '.pio', 'turbo', 'cxx_flags.rsp'), '-Os', 'utf8');
  fs.writeFileSync(path.join(projectDir, '.pio', 'turbo', '.ninja_deps'), 'deps', 'utf8');
  fs.writeFileSync(path.join(projectDir, '.pio', 'turbo', 'firmware.bin'), 'bin', 'utf8');
  fs.writeFileSync(path.join(projectDir, '.pio', 'build', 'esp32dev', 'libFrameworkArduino.a'), 'archive', 'utf8');
  fs.writeFileSync(path.join(projectDir, '.pio', '.cache', 'resolver.json'), '{}', 'utf8');
  fs.writeFileSync(path.join(projectDir, '.pio', 'turbo_metadata.json'), '{}', 'utf8');
  fs.writeFileSync(path.join(projectDir, '.turbo-build', 'stale.bin'), 'stale', 'utf8');
  fs.writeFileSync(path.join(projectDir, '.pio', 'libdeps', 'esp32dev', 'DepLib', 'DepLib.h'), '#pragma once\n', 'utf8');
  fs.writeFileSync(path.join(projectDir, 'lib', 'MyLib', 'MyLib.h'), '#pragma once\n', 'utf8');

  const engine = new TurboEngine(projectDir, 'esp32dev');
  const res = await engine.clean();
  assert.equal(res.success, true);
  assert.ok(res.freedBytes > 0);
  assert.equal(fs.readdirSync(engine.turboDir).length, 0);
  assert.equal(fs.existsSync(path.join(projectDir, '.pio', 'build')), false);
  assert.equal(fs.existsSync(path.join(projectDir, '.pio', '.cache')), false);
  assert.equal(fs.existsSync(path.join(projectDir, '.pio', 'turbo_metadata.json')), false);
  assert.equal(fs.existsSync(path.join(projectDir, '.turbo-build')), false);
  // Installed libraries must remain intact
  assert.equal(fs.existsSync(path.join(projectDir, 'lib', 'MyLib', 'MyLib.h')), true);
  assert.equal(fs.existsSync(path.join(projectDir, '.pio', 'libdeps', 'esp32dev', 'DepLib', 'DepLib.h')), true);
});

test('TurboEngine skips unreferenced project/lib subfolders and prunes SDK -I paths per file', (t) => {
  const root = createTempDir();
  const pioHome = path.join(root, 'pio_home');
  const prevPioDir = process.env.PLATFORMIO_CORE_DIR;
  process.env.PLATFORMIO_CORE_DIR = pioHome;
  t.after(() => {
    if (prevPioDir === undefined) delete process.env.PLATFORMIO_CORE_DIR;
    else process.env.PLATFORMIO_CORE_DIR = prevPioDir;
    fs.rmSync(root, { recursive: true, force: true });
  });

  const projectDir = path.join(root, 'proj');
  fs.mkdirSync(path.join(projectDir, 'src'), { recursive: true });
  fs.mkdirSync(path.join(projectDir, 'lib', 'UsedLocal'), { recursive: true });
  fs.mkdirSync(path.join(projectDir, 'lib', 'UnusedHeavy'), { recursive: true });
  fs.writeFileSync(path.join(projectDir, 'platformio.ini'), '[env:esp32dev]\nplatform = espressif32\nboard = esp32dev\nframework = arduino\n');
  fs.writeFileSync(path.join(projectDir, 'lib', 'UsedLocal', 'UsedLocal.h'), '#pragma once\n');
  fs.writeFileSync(path.join(projectDir, 'lib', 'UsedLocal', 'UsedLocal.cpp'), '#include "UsedLocal.h"\n');
  fs.writeFileSync(path.join(projectDir, 'lib', 'UnusedHeavy', 'UnusedHeavy.h'), '#pragma once\n');
  fs.writeFileSync(path.join(projectDir, 'lib', 'UnusedHeavy', 'UnusedHeavy.cpp'), '#include "UnusedHeavy.h"\n');
  fs.writeFileSync(path.join(projectDir, 'lib', 'DirectHelper.cpp'), 'int directHelper() { return 1; }\n');
  const mainCpp = path.join(projectDir, 'src', 'main.cpp');
  fs.writeFileSync(mainCpp, '#include <Arduino.h>\n#include "UsedLocal.h"\nvoid setup() {}\nvoid loop() {}\n');

  const pkgDir = path.join(pioHome, 'packages');
  const sdkDirs = [];
  for (let i = 0; i < 35; i += 1) {
    const incDir = path.join(pkgDir, `comp_${i}`, 'include');
    fs.mkdirSync(incDir, { recursive: true });
    sdkDirs.push(incDir);
  }
  const usedHeader = path.join(sdkDirs[0], 'Arduino.h');
  fs.writeFileSync(usedHeader, '#pragma once\n');

  const engine = new TurboEngine(projectDir, 'esp32dev', { managedLibDir: path.join(root, 'managed') });
  fs.mkdirSync(engine.buildDir, { recursive: true });
  fs.writeFileSync(path.join(engine.buildDir, 'bootloader.bin'), '');
  fs.writeFileSync(path.join(engine.buildDir, 'partitions.bin'), '');
  fs.writeFileSync(path.join(engine.buildDir, 'libFrameworkArduino.a'), '');

  const meta = {
    defines: ['ESP32=ESP32'],
    cxx_flags: ['-Os'],
    cc_flags: ['-Os'],
    includes: { build: sdkDirs, compatlib: [] },
  };

  // Initial plan uses full cxx_flags.rsp and skips UnusedHeavy
  const plan1 = engine.generateNinja(meta);
  const ninja1 = fs.readFileSync(plan1.ninjaFilePath, 'utf8').replace(/\\/g, '/');
  assert.match(ninja1, /lib\/UsedLocal\/UsedLocal\.cpp/);
  assert.match(ninja1, /lib\/DirectHelper\.cpp/);
  assert.doesNotMatch(ninja1, /UnusedHeavy/);
  const fullRsp = fs.readFileSync(path.join(engine.turboDir, 'cxx_flags.rsp'), 'utf8');
  assert.doesNotMatch(fullRsp, /UnusedHeavy/);

  const mainTask1 = plan1.compileTasks.find((task) => task.src === mainCpp);
  assert.ok(mainTask1?.pendingIncSig);

  // Simulate completed compile producing .o.d + .inc_sig (pin 2 -> pin 22 edit preserves #includes)
  fs.writeFileSync(`${mainTask1.obj}.d`, `${mainTask1.obj.replace(/\\/g, '/')}: ${usedHeader.replace(/\\/g, '/')}\n`, 'utf8');
  fs.writeFileSync(mainTask1.pendingIncSig.path, mainTask1.pendingIncSig.sig, 'utf8');
  fs.writeFileSync(mainCpp, '#include <Arduino.h>\n#include "UsedLocal.h"\nconst int PIN = 22;\nvoid setup() {}\nvoid loop() {}\n');

  const plan2 = engine.generateNinja(meta);
  const mainTask2 = plan2.compileTasks.find((task) => task.src === mainCpp);
  assert.notEqual(mainTask2.rspPath, path.join(engine.turboDir, 'cxx_flags.rsp'));
  const prunedRsp = fs.readFileSync(mainTask2.rspPath, 'utf8');
  assert.match(prunedRsp, /comp_0/);
  assert.doesNotMatch(prunedRsp, /comp_34/);

  // Adding a new #include invalidates pruned rsp back to full cxx_flags.rsp
  fs.writeFileSync(mainCpp, '#include <Arduino.h>\n#include "UsedLocal.h"\n#include <SPI.h>\nvoid setup() {}\nvoid loop() {}\n');
  const plan3 = engine.generateNinja(meta);
  const mainTask3 = plan3.compileTasks.find((task) => task.src === mainCpp);
  assert.equal(mainTask3.rspPath, path.join(engine.turboDir, 'cxx_flags.rsp'));
});

test('TurboEngine supports Waveshare ESP32-P4, ESP32-S3, and ESP32-C3 with chip-specific toolchains and release stripping', (t) => {
  const projectDir = createTempDir();
  const pioHome = createTempDir();
  const prevPioDir = process.env.PLATFORMIO_CORE_DIR;
  process.env.PLATFORMIO_CORE_DIR = pioHome;
  t.after(() => {
    if (prevPioDir === undefined) delete process.env.PLATFORMIO_CORE_DIR;
    else process.env.PLATFORMIO_CORE_DIR = prevPioDir;
    fs.rmSync(projectDir, { recursive: true, force: true });
    fs.rmSync(pioHome, { recursive: true, force: true });
  });

  const ext = process.platform === 'win32' ? '.exe' : '';
  const pkgDir = path.join(pioHome, 'packages');

  // Seed mock RISC-V & Xtensa S3 toolchains + esptool
  const riscvBin = path.join(pkgDir, 'toolchain-riscv32-esp', 'bin');
  fs.mkdirSync(riscvBin, { recursive: true });
  for (const bin of [`riscv32-esp-elf-g++${ext}`, `riscv32-esp-elf-gcc${ext}`, `riscv32-esp-elf-size${ext}`]) {
    fs.writeFileSync(path.join(riscvBin, bin), '');
  }
  const xtensaBin = path.join(pkgDir, 'toolchain-xtensa-esp-elf', 'bin');
  fs.mkdirSync(xtensaBin, { recursive: true });
  for (const bin of [`xtensa-esp32s3-elf-g++${ext}`, `xtensa-esp32s3-elf-gcc${ext}`, `xtensa-esp32s3-elf-size${ext}`]) {
    fs.writeFileSync(path.join(xtensaBin, bin), '');
  }
  const p4Libs = path.join(pkgDir, 'framework-arduinoespressif32-esp32p4-libs');
  fs.mkdirSync(path.join(p4Libs, 'flags'), { recursive: true });
  fs.writeFileSync(path.join(p4Libs, 'flags', 'ld_flags'), '-Wl,--cref -Wl,--gc-sections\n');
  fs.writeFileSync(path.join(p4Libs, 'flags', 'ld_scripts'), '-T memory.ld\n');
  fs.writeFileSync(path.join(p4Libs, 'flags', 'ld_libs'), '-lc -lm\n');
  const esptoolDir = path.join(pkgDir, 'tool-esptool');
  fs.mkdirSync(esptoolDir, { recursive: true });
  fs.writeFileSync(path.join(esptoolDir, `esptool${ext}`), '');
  fs.writeFileSync(path.join(esptoolDir, 'package.json'), JSON.stringify({ version: '5.1.0' }));

  fs.mkdirSync(path.join(projectDir, 'src'), { recursive: true });
  fs.writeFileSync(path.join(projectDir, 'src', 'main.cpp'), 'void setup() {}\nvoid loop() {}\n');
  fs.writeFileSync(
    path.join(projectDir, 'platformio.ini'),
    '[env:waveshare-esp32-p4]\nplatform = espressif32\nboard = waveshare-esp32-p4\nframework = arduino\n'
  );

  assert.equal(TurboEngine.isSupported(projectDir, 'waveshare-esp32-p4'), true);
  assert.equal(TurboEngine.isSupported(projectDir, 'esp32-c3-devkitm-1'), true);
  assert.equal(TurboEngine.isSupported(projectDir, 'esp32-s3-devkitc-1'), true);

  const p4Engine = new TurboEngine(projectDir, 'waveshare-esp32-p4');
  assert.equal(p4Engine.chip, 'esp32p4');
  assert.equal(p4Engine._resolveBootloaderOffset(), '0x2000');
  assert.equal(new TurboEngine(projectDir, 'esp32-s3-devkitc-1')._resolveBootloaderOffset(), '0x0');
  assert.equal(new TurboEngine(projectDir, 'esp32-c3-devkitm-1')._resolveBootloaderOffset(), '0x0');

  fs.mkdirSync(p4Engine.buildDir, { recursive: true });
  fs.writeFileSync(path.join(p4Engine.buildDir, 'bootloader.bin'), '');
  fs.writeFileSync(path.join(p4Engine.buildDir, 'partitions.bin'), '');
  fs.writeFileSync(path.join(p4Engine.buildDir, 'libFrameworkArduino.a'), '');

  p4Engine.generateNinja({
    defines: ['CONFIG_IDF_TARGET_ESP32P4=1'],
    cxx_flags: ['-Os'],
    cc_flags: ['-Os'],
    includes: { build: [path.join(p4Libs, 'include')], compatlib: [] },
  });
  const preLink = fs.readFileSync(path.join(p4Engine.turboDir, 'pre_link.rsp'), 'utf8');
  const postLink = fs.readFileSync(path.join(p4Engine.turboDir, 'post_link.rsp'), 'utf8');
  assert.match(preLink, /-Wl,-S/);
  assert.doesNotMatch(preLink, /--cref/);
  assert.doesNotMatch(postLink, /--start-group/);

  // Custom environment names (e.g. esp32wrover_da) using espressif32 + arduino must also be TurboEngine-supported
  fs.mkdirSync(path.join(pioHome, 'platforms', 'espressif32', 'boards'), { recursive: true });
  fs.writeFileSync(
    path.join(pioHome, 'platforms', 'espressif32', 'boards', 'esp32-wrover-da.json'),
    JSON.stringify({
      build: { mcu: 'esp32', f_flash: '80000000L', flash_mode: 'qio' },
      upload: { flash_size: '16MB', maximum_size: 6553600, maximum_ram_size: 327680 },
    }),
    'utf8'
  );
  const wroverBin = path.join(xtensaBin);
  for (const bin of [`xtensa-esp32-elf-g++${ext}`, `xtensa-esp32-elf-gcc${ext}`, `xtensa-esp32-elf-size${ext}`]) {
    fs.writeFileSync(path.join(wroverBin, bin), '');
  }
  fs.writeFileSync(
    path.join(projectDir, 'platformio.ini'),
    '[env:esp32wrover_da]\nplatform = espressif32\nboard = esp32-wrover-da\nframework = arduino\n'
  );
  assert.equal(TurboEngine.isSupported(projectDir, 'esp32wrover_da'), true);
  const wroverEngine = new TurboEngine(projectDir, 'esp32wrover_da');
  assert.equal(wroverEngine.family, 'esp32');
  assert.equal(wroverEngine.chip, 'esp32');
  assert.equal(wroverEngine._resolveFlashImageOptions().flashSize, '16MB');
  assert.equal(wroverEngine._resolveBoardMemoryLimits().flashMaxBytes, 6553600);
});
