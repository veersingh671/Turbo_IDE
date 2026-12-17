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
