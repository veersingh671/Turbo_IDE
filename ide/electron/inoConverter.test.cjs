const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const InoConverter = require('./inoConverter.cjs');

const createTempDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ino-converter-test-'));

test('merges missing dependencies into the active environment without losing settings', (t) => {
  const projectDir = createTempDir();
  t.after(() => fs.rmSync(projectDir, { recursive: true, force: true }));
  const iniPath = path.join(projectDir, 'platformio.ini');
  const existingIni = [
    '[platformio]',
    'default_envs = esp32dev',
    '',
    '[env:esp32dev]',
    'platform = espressif32',
    'board = esp32dev',
    'build_flags = -DKEEP_ME',
    'lib_deps =',
    '    owner/existing @ ^1.0',
    '',
  ].join('\n');
  fs.writeFileSync(iniPath, existingIni);

  const result = InoConverter.updatePlatformioIniWithDependencies(
    iniPath,
    ['owner/existing @ ^1.0', 'owner/new-library @ ^2.0'],
    InoConverter.BOARD_PROFILES.esp32dev
  );
  const updatedIni = fs.readFileSync(iniPath, 'utf8');

  assert.deepEqual(result.added, ['owner/new-library @ ^2.0']);
  assert.match(updatedIni, /build_flags = -DKEEP_ME/);
  assert.match(updatedIni, /owner\/existing @ \^1\.0/);
  assert.match(updatedIni, /owner\/new-library @ \^2\.0/);
  assert.equal((updatedIni.match(/owner\/existing @ \^1\.0/g) || []).length, 1);
});

test('copies a selected Arduino library into the active project', (t) => {
  const root = createTempDir();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const sketchDir = path.join(root, 'Sketch');
  const projectDir = path.join(root, 'Project');
  const libraryDir = path.join(root, 'ArduinoLibraries', 'LocalSensor');
  fs.mkdirSync(sketchDir, { recursive: true });
  fs.mkdirSync(projectDir, { recursive: true });
  fs.mkdirSync(path.join(libraryDir, 'src'), { recursive: true });
  fs.writeFileSync(path.join(sketchDir, 'Sketch.ino'), 'void setup() {}\nvoid loop() {}\n');
  fs.writeFileSync(path.join(libraryDir, 'src', 'LocalSensor.h'), '#pragma once\n');
  fs.mkdirSync(path.join(libraryDir, 'examples', 'Demo'), { recursive: true });
  fs.writeFileSync(path.join(libraryDir, 'examples', 'Demo', 'Demo.ino'), 'void setup() {}\n');

  const result = InoConverter.convert({
    inoPath: path.join(sketchDir, 'Sketch.ino'),
    projectDir,
    asNewProject: false,
    targetEnv: 'esp32dev',
    selectedLibraries: [{ libName: 'LocalSensor', localPath: libraryDir }],
    isolateSketch: false,
  });

  assert.deepEqual(result.librariesCopiedToLib, ['LocalSensor']);
  assert.equal(
    fs.existsSync(path.join(projectDir, 'lib', 'LocalSensor', 'src', 'LocalSensor.h')),
    true
  );
  assert.equal(fs.existsSync(path.join(projectDir, 'lib', 'LocalSensor', 'examples')), false);
});

test('creates a buildable PlatformIO configuration for sketches without dependencies', (t) => {
  const projectDir = createTempDir();
  t.after(() => fs.rmSync(projectDir, { recursive: true, force: true }));
  const iniPath = path.join(projectDir, 'platformio.ini');

  const result = InoConverter.updatePlatformioIniWithDependencies(
    iniPath,
    [],
    InoConverter.BOARD_PROFILES.esp32dev
  );

  assert.equal(result.updated, true);
  assert.equal(result.added.length, 0);
  assert.match(fs.readFileSync(iniPath, 'utf8'), /\[env:esp32dev\]/);
});

test('prefers a specific board match over a generic ESP32 match', () => {
  assert.equal(InoConverter.detectBoardFromCode('// ESP32-S3 DevKitC-1 with USB-C'), 'esp32-s3-devkitc-1');
});

test('adds the selected environment when the existing project has another board', (t) => {
  const projectDir = createTempDir();
  t.after(() => fs.rmSync(projectDir, { recursive: true, force: true }));
  const iniPath = path.join(projectDir, 'platformio.ini');
  fs.writeFileSync(iniPath, '[env:esp32dev]\nplatform = espressif32\nboard = esp32dev\n');

  InoConverter.updatePlatformioIniWithDependencies(iniPath, [], InoConverter.BOARD_PROFILES.uno);
  const updatedIni = fs.readFileSync(iniPath, 'utf8');
  assert.match(updatedIni, /\[env:uno\]/);
  assert.match(updatedIni, /board = uno/);
});

test('preserves conditional #ifdef #include directives and skips class methods in prototypes', (t) => {
  const root = createTempDir();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const sketchDir = path.join(root, 'CondSketch');
  fs.mkdirSync(sketchDir, { recursive: true });

  const sketchCode = [
    '#include <Arduino.h>',
    '#ifdef ESP32',
    '  #include <WiFi.h>',
    '#else',
    '  #include <ESP8266WiFi.h>',
    '#endif',
    '',
    'struct Packet {',
    '  int id;',
    '};',
    '',
    'class Helper {',
    'public:',
    '  void begin() {',
    '  }',
    '};',
    '',
    'void topHelper(int x) {',
    '}',
    '',
    'void setup() {',
    '  struct Packet p;',
    '  topHelper(1);',
    '}',
    'void loop() {}',
  ].join('\n');

  fs.writeFileSync(path.join(sketchDir, 'CondSketch.ino'), sketchCode, 'utf8');

  const res = InoConverter.convert({
    inoPath: path.join(sketchDir, 'CondSketch.ino'),
    asNewProject: true,
    targetEnv: 'esp32dev',
  });

  const mainCpp = fs.readFileSync(res.createdMainCpp, 'utf8');
  assert.match(mainCpp, /#ifdef ESP32\r?\n\s*#include <WiFi\.h>\r?\n#else\r?\n\s*#include <ESP8266WiFi\.h>/);
  assert.deepEqual(res.prototypesList, ['void topHelper(int x);']);
  assert.match(mainCpp, /struct Packet p;/);
});

test('analyzeSketch only treats lib_deps entries as already installed', (t) => {
  const root = createTempDir();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const projectDir = path.join(root, 'Proj');
  const sketchDir = path.join(root, 'Sketch');
  fs.mkdirSync(projectDir, { recursive: true });
  fs.mkdirSync(sketchDir, { recursive: true });

  fs.writeFileSync(
    path.join(projectDir, 'platformio.ini'),
    '[env:esp32dev]\nplatform = espressif32\nboard = esp32dev\nframework = arduino\n',
    'utf8'
  );
  fs.writeFileSync(
    path.join(sketchDir, 'Test.ino'),
    '#include <ArduinoJson.h>\nvoid setup() {}\nvoid loop() {}\n',
    'utf8'
  );

  const analysis = InoConverter.analyzeSketch(path.join(sketchDir, 'Test.ino'), projectDir);
  const jsonLib = analysis.detectedLibraries.find((l) => l.header === 'ArduinoJson.h');
  assert.ok(jsonLib);
  assert.equal(jsonLib.status, 'ready_to_install');
  assert.equal(jsonLib.selected, true);
});

test('uses only Turbo IDE managed libraries and ignores Arduino IDE libraries', (t) => {
  const root = createTempDir();
  const prevEnv = {
    USERPROFILE: process.env.USERPROFILE,
    HOME: process.env.HOME,
    LOCALAPPDATA: process.env.LOCALAPPDATA,
    TURBO_IDE_DATA_DIR: process.env.TURBO_IDE_DATA_DIR,
  };
  const fakeHome = path.join(root, 'home');
  const dataRoot = path.join(root, 'TurboData');
  process.env.USERPROFILE = fakeHome;
  process.env.HOME = fakeHome;
  process.env.LOCALAPPDATA = path.join(fakeHome, 'AppData', 'Local');
  process.env.TURBO_IDE_DATA_DIR = dataRoot;
  t.after(() => {
    for (const key of Object.keys(prevEnv)) {
      if (prevEnv[key] === undefined) delete process.env[key];
      else process.env[key] = prevEnv[key];
    }
    fs.rmSync(root, { recursive: true, force: true });
  });

  const arduinoLib = path.join(fakeHome, 'Documents', 'Arduino', 'libraries', 'ArduinoOnly');
  fs.mkdirSync(path.join(arduinoLib, 'src'), { recursive: true });
  fs.writeFileSync(path.join(arduinoLib, 'src', 'ArduinoOnly.h'), '#pragma once\n', 'utf8');

  const managedRoot = path.join(dataRoot, 'libraries');
  const turboLib = path.join(managedRoot, 'TurboLocal');
  fs.mkdirSync(path.join(turboLib, 'src'), { recursive: true });
  fs.writeFileSync(path.join(turboLib, 'library.properties'), 'name=TurboLocal\nversion=1.2.3\n', 'utf8');
  fs.writeFileSync(path.join(turboLib, 'src', 'TurboLocal.h'), '#pragma once\n', 'utf8');

  const sketchDir = path.join(root, 'Sketch');
  fs.mkdirSync(sketchDir, { recursive: true });
  const sketchFile = path.join(sketchDir, 'Sketch.ino');
  fs.writeFileSync(
    sketchFile,
    '#include <TurboLocal.h>\n#include <ArduinoOnly.h>\nvoid setup() {}\nvoid loop() {}\n',
    'utf8'
  );

  const analysis = InoConverter.analyzeSketch(sketchFile, null, { managedLibDir: managedRoot });
  const turboFound = analysis.detectedLibraries.find((l) => l.header === 'TurboLocal.h');
  const arduinoFound = analysis.detectedLibraries.find((l) => l.header === 'ArduinoOnly.h');
  assert.equal(turboFound?.category, 'managed_library');
  assert.equal(arduinoFound?.category, 'unknown');

  const result = InoConverter.convert({
    inoPath: sketchFile,
    asNewProject: true,
    managedLibDir: managedRoot,
  });
  assert.deepEqual(result.librariesCopiedToLib, ['TurboLocal']);
  assert.equal(fs.existsSync(path.join(result.projectDir, 'lib', 'TurboLocal', 'src', 'TurboLocal.h')), true);
  assert.equal(fs.existsSync(path.join(result.projectDir, 'lib', 'ArduinoOnly')), false);
});

test('converts a library example using its owning local library without scanning other Arduino libraries', (t) => {
  const root = createTempDir();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const arduinoLibraries = path.join(root, 'Documents', 'Arduino', 'libraries');
  const ownerLib = path.join(arduinoLibraries, '7Semi_HX711');
  const exampleDir = path.join(ownerLib, 'examples', 'Basic');
  const exampleIno = path.join(exampleDir, 'Basic.ino');
  const nestedProject = path.join(exampleDir, 'test1_project');
  fs.mkdirSync(path.join(ownerLib, 'src'), { recursive: true });
  fs.mkdirSync(exampleDir, { recursive: true });
  fs.mkdirSync(path.join(nestedProject, 'src'), { recursive: true });
  fs.writeFileSync(
    path.join(ownerLib, 'library.properties'),
    'name=7Semi_HX711\nversion=1.0.1\nauthor=7Semi\nincludes=7semi_HX711.h\n',
    'utf8'
  );
  fs.writeFileSync(path.join(ownerLib, 'src', '7semi_HX711.h'), '#pragma once\n', 'utf8');
  fs.writeFileSync(path.join(ownerLib, 'src', '7semi_HX711.cpp'), '#include "7semi_HX711.h"\n', 'utf8');
  fs.writeFileSync(path.join(nestedProject, 'platformio.ini'), '[env:esp32dev]\n', 'utf8');
  fs.writeFileSync(path.join(nestedProject, 'src', 'main.cpp'), 'void setup() {}\nvoid loop() {}\n', 'utf8');
  fs.writeFileSync(
    exampleIno,
    '#include "7semi_HX711.h"\nvoid setup() {}\nvoid loop() {}\n',
    'utf8'
  );

  // An unrelated Arduino library must not be visible to the converter.
  const otherLib = path.join(arduinoLibraries, 'UnrelatedLib');
  fs.mkdirSync(path.join(otherLib, 'src'), { recursive: true });
  fs.writeFileSync(path.join(otherLib, 'library.properties'), 'name=UnrelatedLib\nversion=9.9.9\n', 'utf8');
  fs.writeFileSync(path.join(otherLib, 'src', 'UnrelatedLib.h'), '#pragma once\n', 'utf8');

  const managedRoot = path.join(root, 'TurboData', 'libraries');
  fs.mkdirSync(managedRoot, { recursive: true });

  const analysis = InoConverter.analyzeSketch(exampleIno, null, { managedLibDir: managedRoot });
  const detected = analysis.detectedLibraries.find((l) => l.header === '7semi_HX711.h');
  assert.ok(detected);
  assert.equal(detected.category, 'managed_library');
  assert.equal(detected.name, '7Semi_HX711');
  assert.equal(detected.localPath, ownerLib);
  assert.equal(detected.selected, true);
  assert.equal(analysis.detectedLibraries.some((l) => l.name === 'UnrelatedLib'), false);

  const result = InoConverter.convert({
    inoPath: exampleIno,
    asNewProject: true,
    targetEnv: 'esp32dev',
    managedLibDir: managedRoot,
  });

  // New project is created inside the example folder; the copy must not recurse into itself.
  assert.equal(result.projectDir, path.join(exampleDir, 'Basic_project'));
  assert.deepEqual(result.librariesCopiedToLib, ['7Semi_HX711']);
  const copiedLib = path.join(result.projectDir, 'lib', '7Semi_HX711');
  assert.equal(fs.existsSync(path.join(copiedLib, 'src', '7semi_HX711.h')), true);
  assert.equal(fs.existsSync(path.join(copiedLib, 'src', '7semi_HX711.cpp')), true);
  assert.equal(fs.existsSync(path.join(copiedLib, 'library.properties')), true);
  assert.equal(fs.existsSync(path.join(copiedLib, 'examples')), false);
  assert.equal(fs.existsSync(path.join(copiedLib, 'Basic_project')), false);
  assert.equal(fs.existsSync(path.join(result.projectDir, 'lib', 'UnrelatedLib')), false);
});

test('prefers managed library over registry spec and collects unknown + #ifdef headers while ignoring builtin ESP32/C++ headers', (t) => {
  const root = createTempDir();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const managedRoot = path.join(root, 'managed');
  const localJsonLib = path.join(managedRoot, 'ArduinoJson');
  fs.mkdirSync(path.join(localJsonLib, 'src'), { recursive: true });
  fs.writeFileSync(path.join(localJsonLib, 'library.properties'), 'name=ArduinoJson\nversion=7.0.0\n', 'utf8');
  fs.writeFileSync(path.join(localJsonLib, 'src', 'ArduinoJson.h'), '#pragma once\n', 'utf8');

  const sketchDir = path.join(root, 'Sketch');
  fs.mkdirSync(sketchDir, { recursive: true });
  const sketchFile = path.join(sketchDir, 'Demo.ino');
  fs.writeFileSync(
    sketchFile,
    [
      '#include <ArduinoJson.h>',
      '#include <esp_sleep.h>',
      '#include <vector>',
      '#ifdef ESP32',
      '  #include <MyThirdPartySensor.h>',
      '#endif',
      'void setup() {}',
      'void loop() {}',
    ].join('\n'),
    'utf8'
  );

  const analysis = InoConverter.analyzeSketch(sketchFile, null, { managedLibDir: managedRoot });
  const jsonEntry = analysis.detectedLibraries.find((l) => l.header === 'ArduinoJson.h');
  const unknownEntry = analysis.detectedLibraries.find((l) => l.header === 'MyThirdPartySensor.h');
  const sleepEntry = analysis.detectedLibraries.find((l) => l.header === 'esp_sleep.h');
  assert.equal(jsonEntry?.category, 'managed_library');
  assert.equal(sleepEntry?.category, 'builtin');
  assert.equal(unknownEntry?.category, 'unknown');
  assert.equal(unknownEntry?.selected, true);

  const conv = InoConverter.convert({
    inoPath: sketchFile,
    asNewProject: true,
    targetEnv: 'esp32dev',
    managedLibDir: managedRoot,
  });
  assert.deepEqual(conv.librariesCopiedToLib, ['ArduinoJson']);
  assert.deepEqual(conv.librariesAddedToIni, []);
  assert.deepEqual(conv.unknownHeaders, ['MyThirdPartySensor.h']);
});

test('ignores commented-out #includes, treats time.h as builtin, and strips default args in Allman prototypes', (t) => {
  const root = createTempDir();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const sketchDir = path.join(root, 'CommentSketch');
  fs.mkdirSync(sketchDir, { recursive: true });
  const sketchFile = path.join(sketchDir, 'CommentSketch.ino');
  fs.writeFileSync(
    sketchFile,
    [
      '/*',
      '  #include <GhostLibInBlockComment.h>',
      '*/',
      '// #include <GhostLibInLineComment.h>',
      '#include <time.h>',
      'void printBanner(String msg, int count = 2)',
      '{',
      '  (void)msg; (void)count;',
      '}',
      'void setup() { printBanner("ok"); }',
      'void loop() {}',
    ].join('\n'),
    'utf8'
  );

  const analysis = InoConverter.analyzeSketch(sketchFile);
  assert.equal(
    analysis.detectedLibraries.some((d) => /GhostLib/i.test(d.header)),
    false
  );
  assert.equal(analysis.detectedLibraries.find((d) => d.header === 'time.h')?.category, 'builtin');

  const conv = InoConverter.convert({ inoPath: sketchFile, asNewProject: true, targetEnv: 'esp32dev' });
  assert.deepEqual(conv.unknownHeaders, []);
  assert.deepEqual(conv.librariesAddedToIni, []);
  assert.ok(conv.prototypesList.includes('void printBanner(String msg, int count);'));
});

test('analyzeSketch and convert detect libraries included inside accompanying .h and .cpp files and support ESP8266', (t) => {
  const root = createTempDir();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const managedRoot = path.join(root, 'managed');
  const dhtDir = path.join(managedRoot, 'DHT_sensor_library');
  fs.mkdirSync(path.join(dhtDir, 'src'), { recursive: true });
  fs.writeFileSync(
    path.join(dhtDir, 'library.properties'),
    'name=DHT sensor library\nversion=1.4.6\nincludes=DHT.h\n',
    'utf8'
  );
  fs.writeFileSync(path.join(dhtDir, 'src', 'DHT.h'), '#pragma once\n', 'utf8');

  const sketchDir = path.join(root, 'MultiFileSketch');
  fs.mkdirSync(sketchDir, { recursive: true });
  const inoFile = path.join(sketchDir, 'MultiFileSketch.ino');
  fs.writeFileSync(
    inoFile,
    '#include "sensors.h"\nvoid setup() { initSensors(); }\nvoid loop() {}\n',
    'utf8'
  );
  fs.writeFileSync(
    path.join(sketchDir, 'sensors.h'),
    '#pragma once\n#include <ESP8266WiFi.h>\nvoid initSensors();\n',
    'utf8'
  );
  fs.writeFileSync(
    path.join(sketchDir, 'sensors.cpp'),
    '#include "sensors.h"\n#include <DHT.h>\n#include <ArduinoJson.h>\nvoid initSensors() {}\n',
    'utf8'
  );

  const analysis = InoConverter.analyzeSketch(inoFile, null, { managedLibDir: managedRoot });
  const dhtEntry = analysis.detectedLibraries.find((l) => l.header === 'DHT.h');
  const jsonEntry = analysis.detectedLibraries.find((l) => l.header === 'ArduinoJson.h');
  const wifiEntry = analysis.detectedLibraries.find((l) => l.header === 'ESP8266WiFi.h');
  assert.equal(dhtEntry?.category, 'managed_library');
  assert.equal(jsonEntry?.category, 'registry');
  assert.equal(wifiEntry?.category, 'builtin');

  const destDir = path.join(root, 'MultiFileSketch_out');
  fs.mkdirSync(destDir, { recursive: true });
  const conv = InoConverter.convert({
    inoPath: inoFile,
    asNewProject: true,
    destinationDir: destDir,
    projectName: 'MultiFileSketch_out',
    targetEnv: 'nodemcuv2',
    managedLibDir: managedRoot,
  });
  assert.equal(conv.projectDir, destDir);
  assert.equal(conv.boardProfile.board, 'nodemcuv2');
  assert.deepEqual(conv.librariesCopiedToLib, ['DHT sensor library']);
  assert.deepEqual(conv.librariesAddedToIni, ['bblanchon/ArduinoJson @ ^6.21.4']);
});

test('detects Waveshare ESP32-P4 sketches, writes real environment setup & board manifest, and resolves P4 libraries', (t) => {
  const root = createTempDir();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const sketchDir = path.join(root, 'WaveshareP4Display');
  const destDir = path.join(root, 'WaveshareP4Display_project');
  fs.mkdirSync(sketchDir, { recursive: true });
  fs.mkdirSync(destDir, { recursive: true });

  const inoFile = path.join(sketchDir, 'WaveshareP4Display.ino');
  fs.writeFileSync(
    inoFile,
    [
      '// Waveshare ESP32-P4 MIPI-DSI Touch LCD Demo',
      '#include <Arduino.h>',
      '#include <Arduino_GFX_Library.h>',
      '#include <lvgl.h>',
      '#include <esp_display_panel.hpp>',
      '#include <ESP_Video.h>',
      '#include <Ethernet.h>',
      'void setup() {}',
      'void loop() {}',
      '',
    ].join('\n'),
    'utf8'
  );

  const analysis = InoConverter.analyzeSketch(inoFile, null, { managedLibDir: path.join(root, 'managed') });
  assert.equal(analysis.detectedBoard, 'waveshare-esp32-p4');
  assert.equal(analysis.detectedLibraries.find((l) => l.header === 'ESP_Video.h')?.category, 'builtin');
  assert.equal(analysis.detectedLibraries.find((l) => l.header === 'Ethernet.h')?.category, 'builtin');
  assert.equal(analysis.detectedLibraries.find((l) => l.header === 'Arduino_GFX_Library.h')?.category, 'registry');
  assert.equal(analysis.detectedLibraries.find((l) => l.header === 'lvgl.h')?.category, 'registry');
  assert.equal(analysis.detectedLibraries.find((l) => l.header === 'esp_display_panel.hpp')?.category, 'registry');

  const conv = InoConverter.convert({
    inoPath: inoFile,
    asNewProject: true,
    destinationDir: destDir,
    projectName: 'WaveshareP4Display_project',
    managedLibDir: path.join(root, 'managed'),
  });

  assert.equal(conv.boardProfile.board, 'waveshare-esp32-p4');
  const manifestPath = path.join(destDir, 'boards', 'waveshare-esp32-p4.json');
  assert.equal(fs.existsSync(manifestPath), true);
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  assert.equal(manifest.build.mcu, 'esp32p4');
  assert.equal(manifest.build.variant, 'waveshare_p4_poe_eth');

  const ini = fs.readFileSync(path.join(destDir, 'platformio.ini'), 'utf8');
  assert.match(ini, /boards_dir = boards/);
  assert.match(ini, /\[env:waveshare-esp32-p4\]/);
  assert.match(ini, /pioarduino\/platform-espressif32/);
  assert.match(ini, /board_build\.mcu = esp32p4/);
  assert.match(ini, /board_build\.variant = waveshare_p4_poe_eth/);
  assert.match(ini, /moononournation\/GFX Library for Arduino/);
  assert.match(ini, /lvgl\/lvgl/);
  assert.match(ini, /lzw655\/ESP32_Display_Panel/);

  // Waveshare ESP32-S3 sketch must not be misclassified as ESP32-P4
  assert.equal(InoConverter.detectBoardFromCode('// Waveshare ESP32-S3 Touch LCD 1.28'), 'esp32-s3-devkitc-1');
});

test('accepts uppercase .INO files and selects a directory-matching sketch case-insensitively', (t) => {
  const root = createTempDir();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const sketchDir = path.join(root, 'UpperSketch');
  fs.mkdirSync(sketchDir, { recursive: true });
  fs.writeFileSync(path.join(sketchDir, 'UpperSketch.INO'), 'void setup() {}\nvoid loop() {}\n', 'utf8');
  fs.writeFileSync(path.join(sketchDir, 'Tab.INO'), 'void tab() {}\n', 'utf8');

  const analysis = InoConverter.analyzeSketch(sketchDir);
  assert.equal(path.basename(analysis.mainInoFile), 'UpperSketch.INO');
  assert.deepEqual(analysis.siblingInos.map((file) => file.name), ['Tab.INO']);

  const result = InoConverter.convert({ inoPath: sketchDir, asNewProject: true });
  assert.equal(result.projectName, 'UpperSketch');
  assert.equal(result.siblingInosCount, 1);
});

test('recognizes nested local headers and preserves src/include subdirectories', (t) => {
  const root = createTempDir();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const sketchDir = path.join(root, 'NestedSketch');
  fs.mkdirSync(path.join(sketchDir, 'include', 'display'), { recursive: true });
  fs.mkdirSync(path.join(sketchDir, 'src', 'drivers'), { recursive: true });
  const inoFile = path.join(sketchDir, 'NestedSketch.ino');
  fs.writeFileSync(inoFile, '#include "display/Display.h"\nvoid setup() {}\nvoid loop() {}\n', 'utf8');
  fs.writeFileSync(path.join(sketchDir, 'include', 'display', 'Display.h'), '#pragma once\n', 'utf8');
  fs.writeFileSync(path.join(sketchDir, 'src', 'drivers', 'Display.cpp'), '#include "display/Display.h"\n', 'utf8');

  const analysis = InoConverter.analyzeSketch(inoFile);
  const localHeader = analysis.detectedLibraries.find((lib) => lib.header === 'display/Display.h');
  assert.equal(localHeader?.category, 'local_header');
  assert.deepEqual(
    analysis.accompanyingFiles.map((file) => file.relName).sort(),
    ['include/display/Display.h', 'src/drivers/Display.cpp']
  );

  const result = InoConverter.convert({ inoPath: inoFile, asNewProject: true });
  assert.equal(result.accompanyingFilesImported.length, 2);
  assert.equal(fs.existsSync(path.join(result.projectDir, 'include', 'display', 'Display.h')), true);
  assert.equal(fs.existsSync(path.join(result.projectDir, 'src', 'drivers', 'Display.cpp')), true);
  assert.equal(result.unknownHeaders.includes('display/Display.h'), false);
});

test('honors overwrite=false for an existing non-empty new-project destination', (t) => {
  const root = createTempDir();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const sketchDir = path.join(root, 'Sketch');
  const destinationDir = path.join(root, 'dest');
  fs.mkdirSync(sketchDir, { recursive: true });
  fs.mkdirSync(destinationDir, { recursive: true });
  fs.writeFileSync(path.join(sketchDir, 'Sketch.ino'), 'void setup() {}\nvoid loop() {}\n', 'utf8');

  const first = InoConverter.convert({
    inoPath: path.join(sketchDir, 'Sketch.ino'),
    asNewProject: true,
    destinationDir,
    projectName: 'ExistingProject',
  });
  assert.throws(
    () => InoConverter.convert({
      inoPath: path.join(sketchDir, 'Sketch.ino'),
      asNewProject: true,
      destinationDir,
      projectName: 'ExistingProject',
    }),
    /already exists and is not empty/
  );
  const reused = InoConverter.convert({
    inoPath: path.join(sketchDir, 'Sketch.ino'),
    asNewProject: true,
    destinationDir,
    projectName: 'ExistingProject',
    overwrite: true,
  });
  assert.equal(reused.projectDir, first.projectDir);
});

test('keeps a malicious project name inside destinationDir', (t) => {
  const root = createTempDir();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const sketchDir = path.join(root, 'Sketch');
  const destinationDir = path.join(root, 'dest');
  fs.mkdirSync(sketchDir, { recursive: true });
  fs.mkdirSync(destinationDir, { recursive: true });
  fs.writeFileSync(path.join(sketchDir, 'Sketch.ino'), 'void setup() {}\nvoid loop() {}\n', 'utf8');

  const result = InoConverter.convert({
    inoPath: path.join(sketchDir, 'Sketch.ino'),
    asNewProject: true,
    destinationDir,
    projectName: '..\\outside/project',
  });
  const relative = path.relative(destinationDir, result.projectDir);
  assert.equal(relative.includes(path.sep), false);
  assert.notEqual(path.basename(result.projectDir), '..');
  assert.equal(path.dirname(result.projectDir), destinationDir);
});

