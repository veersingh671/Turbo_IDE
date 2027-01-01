const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const test = require('node:test');

const LibraryService = require('./libraryService.cjs');

const createTempDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'turbo-library-test-'));

test('LibraryService sanitizes unsafe library folder names and rejects path escapes', (t) => {
  const root = createTempDir();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  assert.equal(LibraryService._sanitizeLibraryFolderName('..', 'fallback'), 'fallback');
  const dotFallback = LibraryService._sanitizeLibraryFolderName('.', '..');
  assert.ok(dotFallback && dotFallback !== '.' && dotFallback !== '..');
  assert.equal(LibraryService._sanitizeLibraryFolderName('foo/../../bar'), 'foo_.._.._bar');

  const safeName = LibraryService._sanitizeLibraryFolderName('My Library', 'fallback');
  const target = LibraryService._resolveContainedFolder(root, safeName);
  assert.equal(path.dirname(target), path.resolve(root));
  assert.throws(() => LibraryService._resolveContainedFolder(root, '..'), /unsafe/i);
  assert.throws(() => LibraryService._resolveContainedFolder(root, ''), /unsafe/i);
});

test('LibraryService.install preserves inline and multiple lib_deps blocks', (t) => {
  const projectDir = createTempDir();
  t.after(() => fs.rmSync(projectDir, { recursive: true, force: true }));

  const iniPath = path.join(projectDir, 'platformio.ini');
  fs.writeFileSync(
    iniPath,
    [
      '[env:esp32dev]',
      'platform = espressif32',
      'lib_deps = bblanchon/ArduinoJson @ ^6.20.1, foo/Bar @ ^1.0.0',
      '',
      '[env:esp32dev-lcd]',
      'platform = espressif32',
      'lib_deps =',
      '    foo/Bar @ ^1.0.0',
      '    other/Lib @ ^3.0.0',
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
  let updated = fs.readFileSync(iniPath, 'utf8');
  assert.match(updated, /lib_deps = bblanchon\/ArduinoJson @ \^6\.21\.4, foo\/Bar @ \^1\.0\.0/);
  assert.equal((updated.match(/ArduinoJson/g) || []).length, 1);

  // Adding a missing dependency goes into the first env block only and keeps existing inline deps.
  LibraryService.install({
    projectDir,
    libId: 'adafruit_neopixel',
    packageSpec: 'adafruit/Adafruit NeoPixel',
    version: '1.12.0',
  });
  updated = fs.readFileSync(iniPath, 'utf8');
  assert.match(updated, /lib_deps = bblanchon\/ArduinoJson @ \^6\.21\.4, foo\/Bar @ \^1\.0\.0\n    adafruit\/Adafruit NeoPixel @ \^1\.12\.0/);
  assert.equal((updated.match(/Adafruit NeoPixel/g) || []).length, 1);
  assert.match(updated, /foo\/Bar @ \^1\.0\.0\n    other\/Lib @ \^3\.0\.0/);
});

test('LibraryService.getLibraries parses inline comma-separated and multi-block lib_deps', (t) => {
  const projectDir = createTempDir();
  t.after(() => fs.rmSync(projectDir, { recursive: true, force: true }));

  fs.writeFileSync(
    path.join(projectDir, 'platformio.ini'),
    [
      '[env:esp32dev]',
      'platform = espressif32',
      'lib_deps = bblanchon/ArduinoJson @ ^6.21.4, adafruit/Adafruit NeoPixel @ ^1.12.0',
      '',
      '[env:esp32dev-lcd]',
      'lib_deps =',
      '    owner/CustomSensor @ ^2.3.1',
      '',
    ].join('\n'),
    'utf8'
  );

  const libs = LibraryService.getLibraries(projectDir);
  const arduinoJson = libs.find((l) => l.id === 'arduinojson');
  const neoPixel = libs.find((l) => l.id === 'adafruit_neopixel');
  const custom = libs.find((l) => l.packageSpec === 'owner/CustomSensor');
  assert.equal(arduinoJson?.isInstalled, true);
  assert.equal(arduinoJson?.installedVersion, '6.21.4');
  assert.equal(neoPixel?.isInstalled, true);
  assert.equal(neoPixel?.installedVersion, '1.12.0');
  assert.equal(custom?.isInstalled, true);
  assert.equal(custom?.installedVersion, '2.3.1');
  assert.equal(arduinoJson?.isConfigured, true);
  assert.equal(arduinoJson?.hasInstalledFiles, false);
});

test('LibraryService.getLibraries distinguishes configured lib_deps from installed library files', (t) => {
  const projectDir = createTempDir();
  const managedLibDir = createTempDir();
  t.after(() => {
    fs.rmSync(projectDir, { recursive: true, force: true });
    fs.rmSync(managedLibDir, { recursive: true, force: true });
  });

  fs.writeFileSync(
    path.join(projectDir, 'platformio.ini'),
    [
      '[env:esp32dev]',
      'platform = espressif32',
      'board = esp32dev',
      'lib_deps =',
      '    adafruit/Adafruit NeoPixel @ ^1.12.0',
      '',
    ].join('\n'),
    'utf8'
  );

  const before = LibraryService.getLibraries(projectDir, { managedLibDir });
  const configuredOnly = before.find((l) => l.name === 'Adafruit NeoPixel');
  assert.ok(configuredOnly);
  assert.equal(configuredOnly.isConfigured, true);
  assert.equal(configuredOnly.hasInstalledFiles, false);

  const installedDir = path.join(projectDir, 'lib', 'Adafruit NeoPixel');
  fs.mkdirSync(installedDir, { recursive: true });
  fs.writeFileSync(
    path.join(installedDir, 'library.properties'),
    'name=Adafruit NeoPixel\nversion=1.12.0\n',
    'utf8'
  );

  const after = LibraryService.getLibraries(projectDir, { managedLibDir }).find(
    (l) => l.name === 'Adafruit NeoPixel'
  );
  assert.ok(after);
  assert.equal(after.isConfigured, true);
  assert.equal(after.hasInstalledFiles, true);
  assert.equal(after.installedPath, installedDir);
});

test('LibraryService.uninstall only removes exact library folders, not name substrings', (t) => {
  const managedLibDir = createTempDir();
  t.after(() => fs.rmSync(managedLibDir, { recursive: true, force: true }));

  const targetDir = path.join(managedLibDir, 'Sensor');
  const siblingDir = path.join(managedLibDir, 'SensorExtra');
  for (const [dir, name] of [
    [targetDir, 'Sensor'],
    [siblingDir, 'SensorExtra'],
  ]) {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'library.properties'), `name=${name}\nversion=1.0.0\n`, 'utf8');
  }

  const res = LibraryService.uninstall({
    projectDir: '',
    managedLibDir,
    libId: 'local_sensor',
    packageSpec: 'Sensor',
    name: 'Sensor',
    installedPath: targetDir,
  });
  assert.equal(res.success, true);
  assert.equal(res.removedFolders, 1);
  assert.equal(fs.existsSync(targetDir), false);
  assert.equal(fs.existsSync(siblingDir), true);
});

test('LibraryService.getLibraries prefers managed copy when project lib duplicates it', (t) => {
  const projectDir = createTempDir();
  const managedLibDir = createTempDir();
  t.after(() => {
    fs.rmSync(projectDir, { recursive: true, force: true });
    fs.rmSync(managedLibDir, { recursive: true, force: true });
  });

  const managedCopy = path.join(managedLibDir, 'FastLED');
  const projectCopy = path.join(projectDir, 'lib', 'FastLED');
  for (const [dir, version] of [
    [managedCopy, '3.7.0'],
    [projectCopy, '3.7.0'],
  ]) {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'library.properties'), `name=FastLED\nversion=${version}\n`, 'utf8');
  }

  const item = LibraryService.getLibraries(projectDir, { managedLibDir }).find((l) => l.name === 'FastLED');
  assert.ok(item);
  assert.equal(item.installedPath, managedCopy);
  assert.equal(item.installSource, 'turbo_lib');
  assert.deepEqual(item.installSources, ['turbo_lib', 'local_zip']);
});

test('LibraryService.installOnline failures leave platformio.ini and existing installs untouched', async (t) => {
  const projectDir = createTempDir();
  const managedLibDir = createTempDir();
  const previousDir = path.join(managedLibDir, 'FooLib');
  t.after(() => {
    fs.rmSync(projectDir, { recursive: true, force: true });
    fs.rmSync(managedLibDir, { recursive: true, force: true });
  });

  const iniPath = path.join(projectDir, 'platformio.ini');
  const originalIni = ['[env:esp32dev]', 'platform = espressif32', 'lib_deps = keep/Existing @ ^1.0.0', ''].join('\n');
  fs.writeFileSync(iniPath, originalIni, 'utf8');
  fs.mkdirSync(previousDir, { recursive: true });
  fs.writeFileSync(path.join(previousDir, 'library.properties'), 'name=FooLib\nversion=1.0.0\n', 'utf8');

  const originalFetch = LibraryService._fetchBuffer;
  LibraryService._fetchBuffer = async () => {
    throw new Error('network down');
  };
  t.after(() => {
    LibraryService._fetchBuffer = originalFetch;
  });

  await assert.rejects(
    LibraryService.installOnline({
      projectDir,
      managedLibDir,
      libId: 'pio_owner_foo',
      name: 'FooLib',
      packageSpec: 'owner/FooLib',
      itemVersion: '2.0.0',
      version: '2.0.0',
      downloadUrl: 'https://example.invalid/FooLib-2.0.0.zip',
      installedPath: previousDir,
    }),
    /network down/
  );
  assert.equal(fs.readFileSync(iniPath, 'utf8'), originalIni);
  assert.equal(fs.existsSync(path.join(previousDir, 'library.properties')), true);
});

test('LibraryService.installOnline never falls back to a different version when requested URL is missing', async (t) => {
  const projectDir = createTempDir();
  const managedLibDir = createTempDir();
  t.after(() => {
    fs.rmSync(projectDir, { recursive: true, force: true });
    fs.rmSync(managedLibDir, { recursive: true, force: true });
  });

  const iniPath = path.join(projectDir, 'platformio.ini');
  const originalIni = ['[env:esp32dev]', 'platform = espressif32', 'lib_deps = keep/Existing @ ^1.0.0', ''].join('\n');
  fs.writeFileSync(iniPath, originalIni, 'utf8');

  const originalFetch = LibraryService._fetchBuffer;
  const originalGetVersions = LibraryService.getVersions;
  let fetchedUrl = '';
  LibraryService._fetchBuffer = async (url) => {
    fetchedUrl = url;
    return Buffer.from('unexpected');
  };
  LibraryService.getVersions = async () => ({
    success: true,
    versions: ['2.0.0'],
    versionUrls: { '2.0.0': 'https://example.invalid/FooLib-2.0.0.zip' },
  });
  t.after(() => {
    LibraryService._fetchBuffer = originalFetch;
    LibraryService.getVersions = originalGetVersions;
  });

  await assert.rejects(
    LibraryService.installOnline({
      projectDir,
      managedLibDir,
      libId: 'pio_owner_foo',
      name: 'FooLib',
      packageSpec: 'owner/FooLib',
      itemVersion: '2.0.0',
      version: '1.0.0',
      downloadUrl: 'https://example.invalid/FooLib-2.0.0.zip',
      versionUrls: { '2.0.0': 'https://example.invalid/FooLib-2.0.0.zip' },
    }),
    /No downloadable archive found for FooLib v1\.0\.0/
  );
  assert.equal(fetchedUrl, '');
  assert.equal(fs.readFileSync(iniPath, 'utf8'), originalIni);
});

test('LibraryService.installOnline downloads the exact requested version before updating platformio.ini', async (t) => {
  const projectDir = createTempDir();
  const managedLibDir = createTempDir();
  t.after(() => {
    fs.rmSync(projectDir, { recursive: true, force: true });
    fs.rmSync(managedLibDir, { recursive: true, force: true });
  });

  const iniPath = path.join(projectDir, 'platformio.ini');
  fs.writeFileSync(
    iniPath,
    ['[env:esp32dev]', 'platform = espressif32', 'lib_deps =', '    keep/Existing @ ^1.0.0', ''].join('\n'),
    'utf8'
  );

  const originalFetch = LibraryService._fetchBuffer;
  const originalInstallZip = LibraryService.installZip;
  const requestedUrl = 'https://example.invalid/FooLib-1.5.0.zip';
  const installedDir = path.join(managedLibDir, 'FooLib');
  let fetchedUrl = '';
  LibraryService._fetchBuffer = async (url) => {
    fetchedUrl = url;
    return Buffer.from('zip-bytes');
  };
  LibraryService.installZip = () => {
    fs.mkdirSync(installedDir, { recursive: true });
    fs.writeFileSync(path.join(installedDir, 'library.properties'), 'name=FooLib\nversion=1.5.0\n', 'utf8');
    return { success: true, name: 'FooLib', version: '1.5.0', installedPath: installedDir };
  };
  t.after(() => {
    LibraryService._fetchBuffer = originalFetch;
    LibraryService.installZip = originalInstallZip;
  });

  const res = await LibraryService.installOnline({
    projectDir,
    managedLibDir,
    libId: 'pio_owner_foo',
    name: 'FooLib',
    packageSpec: 'owner/FooLib',
    itemVersion: '2.0.0',
    version: '1.5.0',
    versionUrls: { '1.5.0': requestedUrl },
    downloadUrl: 'https://example.invalid/FooLib-2.0.0.zip',
  });
  assert.equal(res.success, true);
  assert.equal(res.onlineInstalled, true);
  assert.equal(res.installedPath, installedDir);
  assert.equal(fetchedUrl, requestedUrl);
  const updatedIni = fs.readFileSync(iniPath, 'utf8');
  assert.match(updatedIni, /keep\/Existing @ \^1\.0\.0/);
  assert.match(updatedIni, /owner\/FooLib @ \^1\.5\.0/);
});

test('LibraryService.getVersions strips @ constraint before querying PlatformIO package URL', async (t) => {
  const originalFetch = LibraryService._fetchBuffer;
  const originalArd = LibraryService._loadArduinoRegistry;
  const fetchedUrls = [];
  LibraryService._loadArduinoRegistry = async () => [];
  LibraryService._fetchBuffer = async (url) => {
    fetchedUrls.push(url);
    return Buffer.from(
      JSON.stringify({
        versions: [
          { name: '6.21.5', files: [{ download_url: 'https://example.invalid/ArduinoJson-6.21.5.tar.gz' }] },
        ],
      })
    );
  };
  t.after(() => {
    LibraryService._fetchBuffer = originalFetch;
    LibraryService._loadArduinoRegistry = originalArd;
  });

  const res = await LibraryService.getVersions({
    packageSpec: 'bblanchon/ArduinoJson @ ^6.21.4',
    name: 'ArduinoJson',
  });
  assert.equal(res.success, true);
  assert.deepEqual(res.versions, ['6.21.5']);
  assert.equal(
    fetchedUrls[0],
    'https://api.registry.platformio.org/v3/packages/bblanchon/library/ArduinoJson'
  );
});

test('LibraryService.resolveAndInstallSketchDependencies installs registry, unknown, and transitive deps into project lib/ and clears resolved lib_deps', async (t) => {
  const root = createTempDir();
  const projectDir = path.join(root, 'proj');
  const managedLibDir = path.join(root, 'managed');
  fs.mkdirSync(path.join(projectDir, 'lib'), { recursive: true });
  fs.mkdirSync(managedLibDir, { recursive: true });
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  // Pre-seed a managed transitive dependency ("Adafruit Unified Sensor")
  const sensorDir = path.join(managedLibDir, 'Adafruit Unified Sensor');
  fs.mkdirSync(path.join(sensorDir, 'src'), { recursive: true });
  fs.writeFileSync(path.join(sensorDir, 'library.properties'), 'name=Adafruit Unified Sensor\nversion=1.1.14\n', 'utf8');
  fs.writeFileSync(path.join(sensorDir, 'src', 'Adafruit_Sensor.h'), '#pragma once\n', 'utf8');

  const iniPath = path.join(projectDir, 'platformio.ini');
  fs.writeFileSync(
    iniPath,
    [
      '[env:esp32dev]',
      'platform = espressif32',
      'board = esp32dev',
      'lib_deps =',
      '    adafruit/DHT sensor library @ ^1.4.6',
      '',
    ].join('\n'),
    'utf8'
  );

  const originalInstallOnline = LibraryService.installOnline;
  const originalSearchOnline = LibraryService.searchOnline;
  LibraryService.searchOnline = async ({ query }) => {
    if (/onebutton/i.test(query)) {
      return {
        success: true,
        libraries: [
          {
            name: 'OneButton',
            packageSpec: 'mathertel/OneButton',
            version: '2.5.0',
            headers: ['OneButton.h'],
            downloadUrl: 'https://example.invalid/OneButton.zip',
            registrySource: 'arduino_registry',
            stars: 100,
          },
        ],
      };
    }
    return { success: true, libraries: [] };
  };
  LibraryService.installOnline = async ({ packageSpec, name }) => {
    const label = String(name || packageSpec).split('/').pop().trim();
    const dest = path.join(projectDir, 'lib', label);
    fs.mkdirSync(path.join(dest, 'src'), { recursive: true });
    if (/dht/i.test(label)) {
      fs.writeFileSync(
        path.join(dest, 'library.properties'),
        'name=DHT sensor library\nversion=1.4.6\ndepends=Adafruit Unified Sensor (>=1.1.0)\n',
        'utf8'
      );
      fs.writeFileSync(path.join(dest, 'src', 'DHT.h'), '#pragma once\n', 'utf8');
    } else {
      fs.writeFileSync(path.join(dest, 'library.properties'), `name=${label}\nversion=2.5.0\n`, 'utf8');
      fs.writeFileSync(path.join(dest, 'src', `${label}.h`), '#pragma once\n', 'utf8');
    }
    return { success: true, installedPath: dest, installedName: label };
  };
  t.after(() => {
    LibraryService.installOnline = originalInstallOnline;
    LibraryService.searchOnline = originalSearchOnline;
  });

  const res = await LibraryService.resolveAndInstallSketchDependencies({
    projectDir,
    managedLibDir,
    packageSpecs: ['adafruit/DHT sensor library @ ^1.4.6'],
    unknownHeaders: ['OneButton.h'],
  });

  assert.deepEqual(res.installed.sort(), ['DHT sensor library', 'OneButton']);
  assert.deepEqual(res.copied, ['Adafruit_Unified_Sensor']);
  assert.equal(res.failed.length, 0);
  assert.equal(fs.existsSync(path.join(projectDir, 'lib', 'DHT sensor library', 'src', 'DHT.h')), true);
  assert.equal(fs.existsSync(path.join(projectDir, 'lib', 'OneButton', 'src', 'OneButton.h')), true);
  assert.equal(fs.existsSync(path.join(projectDir, 'lib', 'Adafruit_Unified_Sensor', 'src', 'Adafruit_Sensor.h')), true);

  const cleanedIni = fs.readFileSync(iniPath, 'utf8');
  assert.doesNotMatch(cleanedIni, /DHT sensor library/);
});

test('resolver clears a registry lib_deps entry when the matching library is already installed locally', async (t) => {
  const root = createTempDir();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const projectDir = path.join(root, 'project');
  const libraryDir = path.join(projectDir, 'lib', 'ArduinoJson_Local');
  fs.mkdirSync(path.join(libraryDir, 'src'), { recursive: true });
  fs.writeFileSync(
    path.join(libraryDir, 'library.properties'),
    'name=ArduinoJson\nversion=6.21.4\nincludes=ArduinoJson.h\n',
    'utf8'
  );
  fs.writeFileSync(path.join(libraryDir, 'src', 'ArduinoJson.h'), '#pragma once\n', 'utf8');
  fs.writeFileSync(
    path.join(projectDir, 'platformio.ini'),
    [
      '[env:esp32dev]',
      'platform = espressif32',
      'board = esp32dev',
      'framework = arduino',
      'lib_deps =',
      '    bblanchon/ArduinoJson @ ^6.21.4',
      '',
    ].join('\n'),
    'utf8'
  );

  const result = await LibraryService.resolveAndInstallSketchDependencies({
    projectDir,
    packageSpecs: ['bblanchon/ArduinoJson @ ^6.21.4'],
  });

  assert.deepEqual(result.failed, []);
  assert.deepEqual(result.installed, []);
  assert.doesNotMatch(fs.readFileSync(path.join(projectDir, 'platformio.ini'), 'utf8'), /ArduinoJson/);
});

test('LibraryService._readDeclaredDependencies filters platform-specific and builtin framework deps', (t) => {
  const root = createTempDir();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const libDir = path.join(root, 'ESP_Async_WebServer');
  fs.mkdirSync(libDir, { recursive: true });
  fs.writeFileSync(
    path.join(libDir, 'library.json'),
    JSON.stringify({
      name: 'ESP Async WebServer',
      dependencies: [
        { name: 'AsyncTCP', owner: 'ESP32Async', platforms: 'espressif32' },
        { name: 'ESPAsyncTCP', owner: 'ESP32Async', platforms: 'espressif8266' },
        { name: 'RPAsyncTCP', owner: 'khoih-prog', platforms: ['raspberrypi'] },
        { name: 'Hash', platforms: 'espressif32' },
        { name: 'FS', platforms: 'espressif32' },
      ],
    }),
    'utf8'
  );

  const esp32Deps = LibraryService._readDeclaredDependencies(libDir, { targetPlatform: 'espressif32' });
  assert.deepEqual(esp32Deps, [{ packageSpec: 'ESP32Async/AsyncTCP', name: 'AsyncTCP' }]);
});

test('LibraryService._unwrapExtractedArchiveRoot skips __MACOSX junk and installOnline cleans lib_deps when copied to project lib/', async (t) => {
  const root = createTempDir();
  const projectDir = path.join(root, 'proj');
  const managedLibDir = path.join(root, 'managed');
  fs.mkdirSync(projectDir, { recursive: true });
  fs.mkdirSync(managedLibDir, { recursive: true });
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const iniPath = path.join(projectDir, 'platformio.ini');
  fs.writeFileSync(iniPath, '[env:esp32dev]\nplatform = espressif32\nboard = esp32dev\n', 'utf8');

  const extractRoot = path.join(root, 'extract');
  fs.mkdirSync(path.join(extractRoot, '__MACOSX', 'DHT-sensor-library-1.4.6'), { recursive: true });
  fs.mkdirSync(path.join(extractRoot, 'DHT-sensor-library-1.4.6', 'src'), { recursive: true });
  fs.writeFileSync(
    path.join(extractRoot, 'DHT-sensor-library-1.4.6', 'library.properties'),
    'name=DHT sensor library\nversion=1.4.6\n',
    'utf8'
  );
  fs.writeFileSync(path.join(extractRoot, 'DHT-sensor-library-1.4.6', 'src', 'DHT.h'), '#pragma once\n', 'utf8');

  const unwrapped = LibraryService._unwrapExtractedArchiveRoot(extractRoot);
  assert.equal(unwrapped.sourceDir, path.join(extractRoot, 'DHT-sensor-library-1.4.6'));

  const originalFetch = LibraryService._fetchBuffer;
  const originalInstallZip = LibraryService.installZip;
  LibraryService._fetchBuffer = async () => Buffer.from('zip');
  LibraryService.installZip = ({ projectDir: pDir, managedLibDir: mDir }) => {
    const mDest = path.join(mDir, 'DHT_sensor_library');
    const pDest = path.join(pDir, 'lib', 'DHT_sensor_library');
    fs.mkdirSync(path.join(mDest, 'src'), { recursive: true });
    fs.mkdirSync(path.join(pDest, 'src'), { recursive: true });
    fs.writeFileSync(path.join(mDest, 'library.properties'), 'name=DHT sensor library\nversion=1.4.6\n', 'utf8');
    fs.writeFileSync(path.join(mDest, 'src', 'DHT.h'), '#pragma once\n', 'utf8');
    fs.writeFileSync(path.join(pDest, 'library.properties'), 'name=DHT sensor library\nversion=1.4.6\n', 'utf8');
    fs.writeFileSync(path.join(pDest, 'src', 'DHT.h'), '#pragma once\n', 'utf8');
    return { success: true, name: 'DHT sensor library', installedPath: mDest };
  };
  t.after(() => {
    LibraryService._fetchBuffer = originalFetch;
    LibraryService.installZip = originalInstallZip;
  });

  await LibraryService.installOnline({
    projectDir,
    managedLibDir,
    libId: 'ardreg_dht_sensor_library',
    name: 'DHT sensor library',
    packageSpec: 'DHT sensor library',
    version: '1.4.6',
    downloadUrl: 'https://example.invalid/dht.zip',
  });

  const iniAfter = fs.readFileSync(iniPath, 'utf8');
  assert.doesNotMatch(iniAfter, /lib_deps/);
  const list = LibraryService.getLibraries(projectDir, { managedLibDir });
  const dht = list.find((l) => l.name.toLowerCase() === 'dht sensor library');
  assert.equal(dht?.isInstalled, true);
  assert.ok(dht?.headers?.includes('DHT.h'));
});

test('LibraryService._parseGitHubRepoUrl parses URL variants and preserves dots in repo names', () => {
  const short = LibraryService._parseGitHubRepoUrl('bblanchon/ArduinoJson');
  assert.equal(short.isGitHub, true);
  assert.equal(short.owner, 'bblanchon');
  assert.equal(short.repo, 'ArduinoJson');
  assert.equal(short.cloneUrl, 'https://github.com/bblanchon/ArduinoJson.git');
  assert.equal(short.branch, '');

  const treeUrl = LibraryService._parseGitHubRepoUrl('https://github.com/ESP32Async/AsyncTCP/tree/feature/v3/');
  assert.equal(treeUrl.isGitHub, true);
  assert.equal(treeUrl.repo, 'AsyncTCP');
  assert.equal(treeUrl.branch, 'feature/v3');

  const dotted = LibraryService._parseGitHubRepoUrl('https://github.com/example/my.sensor.lib/');
  assert.equal(dotted.isGitHub, true);
  assert.equal(dotted.repo, 'my.sensor.lib');
  assert.equal(dotted.repoName, 'my.sensor.lib');

  const archiveUrl = LibraryService._parseGitHubRepoUrl('https://github.com/adafruit/DHT-sensor-library/archive/refs/heads/master.zip');
  assert.equal(archiveUrl.isGitHub, true);
  assert.equal(archiveUrl.owner, 'adafruit');
  assert.equal(archiveUrl.repo, 'DHT-sensor-library');
  assert.equal(archiveUrl.branch, 'master');
});

test('LibraryService.installZip unwraps wrapper folder with top-level README.md, deduplicates normalized folders, and cleans lib_deps', (t) => {
  const root = createTempDir();
  const projectDir = path.join(root, 'proj');
  const managedLibDir = path.join(root, 'managed');
  const staging = path.join(root, 'staging');
  fs.mkdirSync(path.join(projectDir, 'lib', 'My-Custom_Lib-1.0.0'), { recursive: true });
  fs.mkdirSync(path.join(managedLibDir, 'My-Custom_Lib'), { recursive: true });
  fs.mkdirSync(path.join(staging, 'My-Custom-Lib-main', 'include'), { recursive: true });
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const iniPath = path.join(projectDir, 'platformio.ini');
  fs.writeFileSync(
    iniPath,
    '[env:esp32dev]\nplatform = espressif32\nboard = esp32dev\nlib_deps =\n    My Custom Lib\n    OtherLib@^1.0.0\n',
    'utf8'
  );

  // Create archive layout with top-level README.md next to a single library subfolder
  fs.writeFileSync(path.join(staging, 'README.md'), 'Wrapper readme\n', 'utf8');
  fs.writeFileSync(
    path.join(staging, 'My-Custom-Lib-main', 'library.json'),
    JSON.stringify({ name: 'My Custom Lib', version: '2.3.4', description: 'JSON manifest lib', authors: [{ name: 'Turbo Dev' }] }),
    'utf8'
  );
  fs.writeFileSync(path.join(staging, 'My-Custom-Lib-main', 'include', 'CustomLib.h'), '#pragma once\n', 'utf8');

  const zipPath = path.join(root, 'custom-lib-main.zip');
  execFileSync('tar', ['-a', '-cf', zipPath, '-C', staging, 'README.md', 'My-Custom-Lib-main'], { windowsHide: true });

  const res = LibraryService.installZip({ projectDir, managedLibDir, zipFilePath: zipPath });
  assert.equal(res.success, true);
  assert.equal(res.name, 'My Custom Lib');
  assert.equal(res.version, '2.3.4');
  assert.equal(res.author, 'Turbo Dev');
  assert.equal(res.folderName, 'My_Custom_Lib');

  assert.equal(fs.existsSync(path.join(managedLibDir, 'My-Custom_Lib')), false);
  assert.equal(fs.existsSync(path.join(projectDir, 'lib', 'My-Custom_Lib-1.0.0')), false);
  assert.equal(fs.existsSync(path.join(projectDir, 'lib', 'My_Custom_Lib', 'include', 'CustomLib.h')), true);

  const iniAfter = fs.readFileSync(iniPath, 'utf8');
  assert.doesNotMatch(iniAfter, /My Custom Lib/);
  assert.match(iniAfter, /OtherLib@\^1\.0\.0/);

  const idx = LibraryService._indexLibraryFoldersForResolution(path.join(projectDir, 'lib'));
  assert.equal(idx.byHeader.get('customlib.h')?.folderName, 'My_Custom_Lib');
});

test('LibraryService.installGit clones using manifest name, strips .git, deduplicates folders, and supports GitHub ZIP fallback', async (t) => {
  const root = createTempDir();
  const projectDir = path.join(root, 'proj');
  const managedLibDir = path.join(root, 'managed');
  const repoWork = path.join(root, 'repo-src');
  fs.mkdirSync(path.join(projectDir, 'lib', 'Git_Widget_Lib'), { recursive: true });
  fs.mkdirSync(managedLibDir, { recursive: true });
  fs.mkdirSync(path.join(repoWork, 'src'), { recursive: true });
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const iniPath = path.join(projectDir, 'platformio.ini');
  fs.writeFileSync(
    iniPath,
    '[env:esp32dev]\nplatform = espressif32\nboard = esp32dev\nlib_deps = example/Git-Widget-Repo\n',
    'utf8'
  );

  fs.writeFileSync(
    path.join(repoWork, 'library.properties'),
    'name=Git Widget Lib\nversion=1.2.3\nauthor=Repo Author\nsentence=Git library test\n',
    'utf8'
  );
  fs.writeFileSync(path.join(repoWork, 'src', 'GitWidget.h'), '#pragma once\nint gitWidgetVal();\n', 'utf8');
  fs.writeFileSync(path.join(repoWork, 'src', 'GitWidget.cc'), '#include "GitWidget.h"\nint gitWidgetVal() { return 7; }\n', 'utf8');

  execFileSync('git', ['init'], { cwd: repoWork, windowsHide: true, stdio: 'ignore' });
  execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: repoWork, windowsHide: true, stdio: 'ignore' });
  execFileSync('git', ['config', 'user.name', 'Test'], { cwd: repoWork, windowsHide: true, stdio: 'ignore' });
  execFileSync('git', ['add', '.'], { cwd: repoWork, windowsHide: true, stdio: 'ignore' });
  execFileSync('git', ['commit', '-m', 'init'], { cwd: repoWork, windowsHide: true, stdio: 'ignore' });

  const fileUrl = pathToFileURL(repoWork).href;
  const gitRes = await LibraryService.installGit({
    projectDir,
    managedLibDir,
    repoUrl: fileUrl,
  });

  assert.equal(gitRes.success, true);
  assert.equal(gitRes.name, 'Git Widget Lib');
  assert.equal(gitRes.folderName, 'Git_Widget_Lib');
  assert.equal(fs.existsSync(path.join(gitRes.installedPath, '.git')), false);
  assert.equal(fs.existsSync(path.join(managedLibDir, 'repo-src')), false);
  assert.equal(fs.existsSync(path.join(projectDir, 'lib', 'Git_Widget_Lib', 'src', 'GitWidget.cc')), true);

  // Test async GitHub ZIP fallback when git clone fails on a nonexistent branch/remote
  const fallbackZip = path.join(root, 'fallback.zip');
  execFileSync('tar', ['-a', '-cf', fallbackZip, '-C', root, 'repo-src'], { windowsHide: true });
  const zipBuf = fs.readFileSync(fallbackZip);
  const originalFetch = LibraryService._fetchBuffer;
  LibraryService._fetchBuffer = async (url) => {
    if (String(url).includes('/archive/')) return zipBuf;
    return Buffer.from(JSON.stringify({ default_branch: 'main' }), 'utf8');
  };
  t.after(() => {
    LibraryService._fetchBuffer = originalFetch;
  });

  const fallbackRes = await LibraryService.installGit({
    projectDir,
    managedLibDir,
    repoUrl: 'https://github.com/nonexistent-owner-turbo-test/git-widget-repo/tree/v1.0',
  });
  assert.equal(fallbackRes.success, true);
  assert.equal(fallbackRes.source, 'github_zip');
  assert.equal(fallbackRes.name, 'Git Widget Lib');
});

test('LibraryService includes Waveshare ESP32-P4 display, touch, and builtin P4 libraries', (t) => {
  const projectDir = createTempDir();
  t.after(() => fs.rmSync(projectDir, { recursive: true, force: true }));

  fs.writeFileSync(
    path.join(projectDir, 'platformio.ini'),
    [
      '[env:waveshare-esp32-p4]',
      'platform = https://github.com/pioarduino/platform-espressif32/releases/download/stable/platform-espressif32.zip',
      'board = waveshare-esp32-p4',
      'lib_deps =',
      '    lvgl/lvgl @ ^9.3.0',
      '',
    ].join('\n'),
    'utf8'
  );

  const libs = LibraryService.getLibraries(projectDir);
  const gfx = libs.find((l) => l.id === 'arduino_gfx');
  const lvgl = libs.find((l) => l.id === 'lvgl');
  const displayPanel = libs.find((l) => l.id === 'esp32_display_panel');
  const ioExpander = libs.find((l) => l.id === 'esp32_io_expander');
  const eth = libs.find((l) => l.id === 'ethernet_rmii');
  const video = libs.find((l) => l.id === 'esp_video');

  assert.equal(gfx?.packageSpec, 'moononournation/GFX Library for Arduino');
  assert.equal(displayPanel?.packageSpec, 'lzw655/ESP32_Display_Panel');
  assert.equal(ioExpander?.packageSpec, 'lzw655/ESP32_IO_Expander');
  assert.equal(lvgl?.isConfigured, true);
  assert.equal(eth?.installSource, 'builtin');
  assert.equal(video?.installSource, 'builtin');
  assert.equal(LibraryService._readProjectTargetPlatform(projectDir), 'espressif32');
});

