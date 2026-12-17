const fs = require('fs');
const path = require('path');
const https = require('https');
const { execSync, execFileSync } = require('child_process');

class LibraryService {
  static CATALOG = [
    {
      id: 'arduinojson',
      packageSpec: 'bblanchon/ArduinoJson',
      name: 'ArduinoJson',
      author: 'Benoît Blanchon',
      description: 'An elegant and efficient JSON library for embedded C++. Works on ESP32, STM32, Arduino, AVR.',
      homepage: 'https://arduinojson.org',
      version: '6.21.4',
      versions: ['6.21.4', '6.21.3', '6.20.1', '6.19.4', '6.18.5', '5.13.5'],
      isInstalled: false,
    },
    {
      id: 'pubsubclient',
      packageSpec: 'knolleary/PubSubClient',
      name: 'PubSubClient',
      author: "Nick O'Leary",
      description: 'A client library for simple publish/subscribe messaging with a server that supports MQTT.',
      homepage: 'https://pubsubclient.knolleary.net',
      version: '2.8.0',
      versions: ['2.8.0', '2.7.0', '2.6.0'],
      isInstalled: false,
    },
    {
      id: 'adafruit_neopixel',
      packageSpec: 'adafruit/Adafruit NeoPixel',
      name: 'Adafruit NeoPixel',
      author: 'Adafruit',
      description: 'Arduino library for controlling single-wire-based LED pixels and strip (WS2812, WS2811, SK6812).',
      homepage: 'https://github.com/adafruit/Adafruit_NeoPixel',
      version: '1.12.0',
      versions: ['1.12.0', '1.11.0', '1.10.7', '1.8.7'],
      isInstalled: false,
    },
    {
      id: 'dht_sensor',
      packageSpec: 'adafruit/DHT sensor library',
      name: 'DHT Sensor Library',
      author: 'Adafruit',
      description: 'Optimized driver for DHT11, DHT22, AM2302, and RHT03 temperature and humidity sensors.',
      homepage: 'https://github.com/adafruit/DHT-sensor-library',
      version: '1.4.6',
      versions: ['1.4.6', '1.4.4', '1.4.2', '1.3.10'],
      isInstalled: false,
    },
    {
      id: 'adafruit_sensor',
      packageSpec: 'adafruit/Adafruit Unified Sensor',
      name: 'Adafruit Unified Sensor',
      author: 'Adafruit',
      description: 'Required common unified sensor abstraction layer for all Adafruit physical sensors.',
      homepage: 'https://github.com/adafruit/Adafruit_Sensor',
      version: '1.1.14',
      versions: ['1.1.14', '1.1.9', '1.1.4'],
      isInstalled: false,
    },
    {
      id: 'adafruit_gfx',
      packageSpec: 'adafruit/Adafruit GFX Library',
      name: 'Adafruit GFX Library',
      author: 'Adafruit',
      description: 'Universal 2D graphics core library for TFT, OLED, and e-paper displays.',
      homepage: 'https://github.com/adafruit/Adafruit-GFX-Library',
      version: '1.11.9',
      versions: ['1.11.9', '1.11.5', '1.10.14'],
      isInstalled: false,
    },
    {
      id: 'adafruit_ssd1306',
      packageSpec: 'adafruit/Adafruit SSD1306',
      name: 'Adafruit SSD1306',
      author: 'Adafruit',
      description: 'Driver library for monochrome 128x64 and 128x32 OLEDs based on SSD1306 drivers (I2C/SPI).',
      homepage: 'https://github.com/adafruit/Adafruit_SSD1306',
      version: '2.5.9',
      versions: ['2.5.9', '2.5.7', '2.5.1'],
      isInstalled: false,
    },
    {
      id: 'fastled',
      packageSpec: 'fastled/FastLED',
      name: 'FastLED',
      author: 'Daniel Garcia',
      description: 'High-performance library for easily writing complex LED animations across APA102, WS2812.',
      homepage: 'https://fastled.io',
      version: '3.6.0',
      versions: ['3.6.0', '3.5.0', '3.4.0'],
      isInstalled: false,
    },
    {
      id: 'liquidcrystal_i2c',
      packageSpec: 'marcoschwartz/LiquidCrystal_I2C',
      name: 'LiquidCrystal I2C',
      author: 'Frank de Brabander / Marco Schwartz',
      description: 'Controls standard 16x2 and 20x4 LCD displays via I2C PCF8574 backpack adapter.',
      homepage: 'https://github.com/johnrickman/LiquidCrystal_I2C',
      version: '1.1.4',
      versions: ['1.1.4', '1.1.2'],
      isInstalled: false,
    },
    {
      id: 'espasyncwebserver',
      packageSpec: 'me-no-dev/ESP Async WebServer',
      name: 'ESP Async WebServer',
      author: 'Hristo Gochkov',
      description: 'Asynchronous HTTP and WebSocket server for ESP32 and ESP8266.',
      homepage: 'https://github.com/me-no-dev/ESPAsyncWebServer',
      version: '1.2.3',
      versions: ['1.2.3', '1.2.0'],
      isInstalled: false,
    },
    {
      id: 'asynctcp',
      packageSpec: 'me-no-dev/AsyncTCP',
      name: 'AsyncTCP',
      author: 'Hristo Gochkov',
      description: 'Asynchronous TCP library for ESP32 powering high-throughput web and socket interfaces.',
      homepage: 'https://github.com/me-no-dev/AsyncTCP',
      version: '1.1.1',
      versions: ['1.1.1', '1.1.0'],
      isInstalled: false,
    },
    {
      id: 'tft_espi',
      packageSpec: 'bodmer/TFT_eSPI',
      name: 'TFT_eSPI',
      author: 'Bodmer',
      description: 'Blazing fast SPI display driver for ILI9341, ST7789, ST7735, ILI9488 displays.',
      homepage: 'https://github.com/Bodmer/TFT_eSPI',
      version: '2.5.43',
      versions: ['2.5.43', '2.5.30', '2.4.79'],
      isInstalled: false,
    },
    {
      id: 'bounce2',
      packageSpec: 'thomasfredericks/Bounce2',
      name: 'Bounce2',
      author: 'Thomas Fredericks',
      description: 'Debouncing library for buttons and digital inputs with state and edge transition detection.',
      homepage: 'https://github.com/thomasfredericks/Bounce2',
      version: '2.71.0',
      versions: ['2.71.0', '2.60.0'],
      isInstalled: false,
    },
    {
      id: 'esp32_ble',
      packageSpec: 'nkolban/ESP32 BLE Arduino',
      name: 'ESP32 BLE Arduino',
      author: 'Neil Kolban',
      description: 'Comprehensive Bluetooth Low Energy (BLE 4.2 / 5.0) server, client, and advertising stack.',
      homepage: 'https://github.com/nkolban/esp32-snippets',
      version: '2.0.0',
      versions: ['2.0.0', '1.0.1'],
      isInstalled: false,
    },
    {
      id: 'servo',
      packageSpec: 'arduino-libraries/Servo',
      name: 'Servo',
      author: 'Michael Margolis',
      description: 'Allows an Arduino board to control RC (hobby) servo motors easily via PWM.',
      homepage: 'https://github.com/arduino-libraries/Servo',
      version: '1.2.1',
      versions: ['1.2.1', '1.1.8'],
      isInstalled: false,
    },
    {
      id: 'freertos',
      packageSpec: 'builtin/freertos',
      name: 'FreeRTOS ESP32 Core',
      author: 'Espressif Systems',
      description: 'Real-Time Operating System kernel optimized for dual-core Xtensa and RISC-V microcontrollers.',
      homepage: 'https://www.freertos.org',
      version: '2.0.14',
      versions: ['2.0.14', '2.0.0'],
      isInstalled: true,
      installedVersion: '2.0.14',
      installSource: 'builtin',
    },
    {
      id: 'wire',
      packageSpec: 'builtin/wire',
      name: 'Wire (I2C Master/Slave)',
      author: 'Arduino / Espressif',
      description: 'Hardware two-wire interface communication library for I2C bus sensors and peripherals.',
      homepage: 'https://www.arduino.cc/en/reference/wire',
      version: '2.0.0',
      versions: ['2.0.0'],
      isInstalled: true,
      installedVersion: '2.0.0',
      installSource: 'builtin',
    },
    {
      id: 'wifi',
      packageSpec: 'builtin/wifi',
      name: 'WiFi Stack (ESP32 / 802.11b/g/n)',
      author: 'Espressif / Arduino',
      description: 'Native Wi-Fi station, soft-AP, and ESP-NOW protocol communication library.',
      homepage: 'https://docs.espressif.com',
      version: '2.0.0',
      versions: ['2.0.0'],
      isInstalled: true,
      installedVersion: '2.0.0',
      installSource: 'builtin',
    },
  ];

  /**
   * Scans project directory (platformio.ini and lib/) to determine which libraries are installed
   */
  static getLibraries(projectDir) {
    const list = this.CATALOG.map((lib) => ({ ...lib, versions: [...lib.versions] }));
    for (const lib of list) {
      lib.installSources = lib.installSource ? [lib.installSource] : [];
    }
    const homeDir = process.env.USERPROFILE || require('os').homedir();
    const now = Date.now();
    if (!this._arduinoScanCache || now - this._arduinoScanCache.timestamp > 30000) {
      const arduinoLibraryRoots = [
        { root: path.join(homeDir, 'OneDrive', 'Documents', 'Arduino', 'libraries'), source: 'Documents/Arduino/libraries', maxDepth: 2 },
        { root: path.join(homeDir, 'Documents', 'Arduino', 'libraries'), source: 'Documents/Arduino/libraries', maxDepth: 2 },
        { root: path.join(homeDir, 'AppData', 'Local', 'Arduino15', 'libraries'), source: 'Arduino15', maxDepth: 2 },
        { root: path.join(homeDir, 'AppData', 'Local', 'Arduino15', 'packages'), source: 'Arduino15', maxDepth: 5 },
      ];
      const skipDirs = new Set([
        'tools', '.git', 'node_modules', 'examples', 'src', 'extras', 'docs',
        'cores', 'variants', 'bootloaders', 'sdk', 'bin', 'lib', 'include',
      ]);
      const scanned = [];

      const scanArduinoLibraryRoot = (root, sourceName, maxDepth) => {
        if (!fs.existsSync(root)) return;
        const stack = [{ dir: root, depth: 0 }];
        let visited = 0;
        while (stack.length > 0 && visited < 1500) {
          const { dir: current, depth } = stack.pop();
          visited += 1;
          let entries = [];
          try {
            entries = fs.readdirSync(current, { withFileTypes: true });
          } catch {
            continue;
          }
          for (const entry of entries) {
            if (!entry.isDirectory()) continue;
            const lowerName = entry.name.toLowerCase();
            if (skipDirs.has(lowerName) || lowerName.startsWith('.')) continue;
            const folderPath = path.join(current, entry.name);
            const propsFile = path.join(folderPath, 'library.properties');
            if (fs.existsSync(propsFile)) {
              try {
                const props = fs.readFileSync(propsFile, 'utf8');
                const getProp = (key) => props.match(new RegExp(`^${key}=(.*)$`, 'm'))?.[1]?.trim();
                const name = getProp('name') || entry.name;
                const version = getProp('version') || '1.0.0';
                const author = getProp('author') || getProp('maintainer') || 'Arduino';
                const desc = getProp('sentence') || getProp('paragraph') || `Installed through the Arduino IDE (${sourceName}).`;
                scanned.push({
                  id: 'arduino_' + name.toLowerCase().replace(/[^a-z0-9_]/g, '_'),
                  packageSpec: entry.name,
                  name,
                  author,
                  description: desc,
                  version,
                  versions: [version],
                  isInstalled: true,
                  installedVersion: version,
                  installSource: 'arduino',
                  installedPath: folderPath,
                });
              } catch {}
            } else if (depth < maxDepth) {
              stack.push({ dir: folderPath, depth: depth + 1 });
            }
          }
        }
      };

      for (const item of arduinoLibraryRoots) {
        scanArduinoLibraryRoot(item.root, item.source, item.maxDepth);
      }
      this._arduinoScanCache = { timestamp: now, libraries: scanned };
    }

    const arduinoLibraries = this._arduinoScanCache.libraries.map((lib) => ({
      ...lib,
      versions: [...lib.versions],
    }));

    for (const local of arduinoLibraries) {
      const existing = list.find((l) =>
        l.name.toLowerCase() === local.name.toLowerCase() ||
        l.packageSpec?.toLowerCase() === local.packageSpec.toLowerCase()
      );
      if (existing) {
        existing.isInstalled = true;
        existing.installedVersion = local.version;
        existing.installSource = 'arduino';
        existing.installSources = [...new Set([...(existing.installSources || []), 'arduino'])];
        existing.installedPath = local.installedPath;
        if (!existing.versions.includes(local.version)) existing.versions.unshift(local.version);
      } else {
        list.push(local);
      }
    }

    if (!projectDir || !fs.existsSync(projectDir)) {
      return list;
    }

    // 1. Check platformio.ini for lib_deps
    const iniPath = path.join(projectDir, 'platformio.ini');
    const installedDeps = new Map(); // name/spec -> version

    if (fs.existsSync(iniPath)) {
      try {
        const content = fs.readFileSync(iniPath, 'utf8');
        const lines = content.split(/\r?\n/);
        let inLibDeps = false;

        for (const line of lines) {
          const trimmed = line.trim();
          if (trimmed.startsWith('lib_deps')) {
            inLibDeps = true;
            const afterEq = trimmed.split('=')[1]?.trim();
            if (afterEq) {
              this.parseDepLine(afterEq, installedDeps);
            }
            continue;
          }

          if (inLibDeps) {
            if (trimmed.startsWith('[') || (line.length > 0 && !line.startsWith(' ') && !line.startsWith('\t') && trimmed.includes('='))) {
              inLibDeps = false;
            } else if (trimmed) {
              this.parseDepLine(trimmed, installedDeps);
            }
          }
        }
      } catch (e) {
        console.error('Error reading platformio.ini for libraries:', e);
      }
    }

    // 2. Scan lib/ directory for locally installed or ZIP libraries
    const libDir = path.join(projectDir, 'lib');
    const localLibraries = [];

    if (fs.existsSync(libDir)) {
      try {
        const entries = fs.readdirSync(libDir, { withFileTypes: true });
        for (const entry of entries) {
          if (entry.isDirectory()) {
            const folderPath = path.join(libDir, entry.name);
            const propsFile = path.join(folderPath, 'library.properties');
            let libName = entry.name;
            let libVersion = '1.0.0';
            let libAuthor = 'Local User / ZIP Library';
            let libDesc = `Local embedded library in lib/${entry.name}`;

            if (fs.existsSync(propsFile)) {
              try {
                const props = fs.readFileSync(propsFile, 'utf8');
                const nameM = props.match(/^name=(.*)$/m);
                const verM = props.match(/^version=(.*)$/m);
                const authM = props.match(/^author=(.*)$/m);
                const descM = props.match(/^(?:sentence|paragraph)=(.*)$/m);
                if (nameM) libName = nameM[1].trim();
                if (verM) libVersion = verM[1].trim();
                if (authM) libAuthor = authM[1].trim();
                if (descM) libDesc = descM[1].trim();
              } catch {}
            }

            localLibraries.push({
              id: 'local_' + entry.name.toLowerCase().replace(/[^a-z0-9_]/g, '_'),
              packageSpec: entry.name,
              name: libName,
              author: libAuthor,
              description: libDesc,
              version: libVersion,
              versions: [libVersion],
              isInstalled: true,
              installedVersion: libVersion,
              installSource: 'local_zip',
            });
          }
        }
      } catch (e) {
        console.error('Error scanning lib/ folder:', e);
      }
    }

    // Merge status with catalog
    for (const lib of list) {
      if (lib.installSource === 'builtin') continue;

      for (const [depSpec, ver] of installedDeps.entries()) {
        const cleanSpec = depSpec.toLowerCase();
        if (
          cleanSpec.includes(lib.id) ||
          cleanSpec.includes(lib.packageSpec.toLowerCase()) ||
          cleanSpec.includes(lib.name.toLowerCase())
        ) {
          lib.isInstalled = true;
          lib.installedVersion = ver || lib.version;
          lib.installSource = 'platformio';
          lib.installSources = [...new Set([...(lib.installSources || []), 'platformio'])];
          if (ver && !lib.versions.includes(ver)) {
            lib.versions.unshift(ver);
          }
          break;
        }
      }
    }

    // Append any extra local libraries found in lib/
    for (const local of localLibraries) {
      const existing = list.find((l) => l.name.toLowerCase() === local.name.toLowerCase());
      if (existing) {
        existing.isInstalled = true;
        existing.installedVersion = local.version;
        existing.installSource = 'local_zip';
        existing.installSources = [...new Set([...(existing.installSources || []), 'local_zip'])];
      } else {
        list.push(local);
      }
    }

    return list;
  }

  static parseDepLine(line, map) {
    const parts = line.split('@').map((s) => s.trim());
    const spec = parts[0];
    let ver = parts[1] || '';
    ver = ver.replace(/[\^~>=<]/g, '').trim();
    if (spec) {
      map.set(spec, ver);
    }
  }

  static getExamples(projectDir, { libId, packageSpec, name }) {
    if (!projectDir || !fs.existsSync(projectDir)) {
      throw new Error('No active project workspace directory found.');
    }

    const normalize = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const aliases = new Set([
      normalize(name),
      normalize(packageSpec?.split('/').pop()),
      normalize(libId?.replace(/^(local|arduino)_/, '')),
    ].filter(Boolean));
    const libraryDirs = new Set();
    const addDirectLibraries = (root) => {
      if (!fs.existsSync(root)) return;
      for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
        if (entry.isDirectory()) libraryDirs.add(path.join(root, entry.name));
      }
    };

    addDirectLibraries(path.join(projectDir, 'lib'));
    const pioLibDeps = path.join(projectDir, '.pio', 'libdeps');
    if (fs.existsSync(pioLibDeps)) {
      for (const env of fs.readdirSync(pioLibDeps, { withFileTypes: true })) {
        if (env.isDirectory()) addDirectLibraries(path.join(pioLibDeps, env.name));
      }
    }

    const homeDir = process.env.USERPROFILE || require('os').homedir();
    const arduinoLibraryRoots = [
      path.join(homeDir, 'OneDrive', 'Documents', 'Arduino', 'libraries'),
      path.join(homeDir, 'Documents', 'Arduino', 'libraries'),
      path.join(homeDir, 'AppData', 'Local', 'Arduino15', 'libraries'),
    ];
    arduinoLibraryRoots.forEach(addDirectLibraries);

    const packageRoot = path.join(homeDir, 'AppData', 'Local', 'Arduino15', 'packages');
    const scanPackageLibraries = (dir, depth = 0) => {
      if (depth > 8 || !fs.existsSync(dir)) return;
      let entries;
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        const child = path.join(dir, entry.name);
        const propsPath = path.join(child, 'library.properties');
        if (fs.existsSync(propsPath) || aliases.has(normalize(entry.name))) libraryDirs.add(child);
        else scanPackageLibraries(child, depth + 1);
      }
    };
    scanPackageLibraries(packageRoot);

    const matches = [];
    for (const libraryDir of libraryDirs) {
      const aliasesForDir = [normalize(path.basename(libraryDir))];
      const propsPath = path.join(libraryDir, 'library.properties');
      if (fs.existsSync(propsPath)) {
        try {
          const props = fs.readFileSync(propsPath, 'utf8');
          const libraryName = props.match(/^name=(.*)$/m)?.[1]?.trim();
          if (libraryName) aliasesForDir.push(normalize(libraryName));
        } catch {}
      }
      if (aliasesForDir.some((alias) => aliases.has(alias))) matches.push(libraryDir);
    }

    const exampleDirs = new Set();
    const findExampleDirs = (dir, depth = 0) => {
      if (depth > 6) return;
      let entries;
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        const child = path.join(dir, entry.name);
        if (entry.name.toLowerCase() === 'examples') exampleDirs.add(child);
        else findExampleDirs(child, depth + 1);
      }
    };
    matches.forEach((libraryDir) => findExampleDirs(libraryDir));

    const examples = [];
    for (const examplesDir of exampleDirs) {
      const visit = (dir) => {
        let entries;
        try {
          entries = fs.readdirSync(dir, { withFileTypes: true });
        } catch {
          return;
        }
        for (const entry of entries) {
          const filePath = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            visit(filePath);
          } else if (entry.isFile() && /\.ino$/i.test(entry.name)) {
            examples.push({
              name: path.relative(examplesDir, filePath).replace(/\\/g, '/'),
              path: filePath,
            });
          }
        }
      };
      visit(examplesDir);
    }

    return examples.sort((a, b) => a.name.localeCompare(b.name));
  }

  /**
   * Installs, upgrades, or downgrades a library in platformio.ini
   */
  static install({ projectDir, libId, packageSpec, version }) {
    if (!projectDir || !fs.existsSync(projectDir)) {
      throw new Error('No active project workspace directory found.');
    }

    const iniPath = path.join(projectDir, 'platformio.ini');
    if (!fs.existsSync(iniPath)) {
      throw new Error(`platformio.ini not found in: ${projectDir}`);
    }

    const catalogItem = this.CATALOG.find((c) => c.id === libId || c.packageSpec === packageSpec);
    const targetSpec = packageSpec || (catalogItem ? catalogItem.packageSpec : libId);
    const targetVersion = version || (catalogItem ? catalogItem.version : '1.0.0');
    const fullDepEntry = `    ${targetSpec} @ ^${targetVersion}`;

    let content = fs.readFileSync(iniPath, 'utf8');
    const lines = content.split(/\r?\n/);
    const newLines = [];
    let inLibDeps = false;
    let libDepsFound = false;
    let depUpdated = false;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();

      if (trimmed.startsWith('lib_deps')) {
        inLibDeps = true;
        libDepsFound = true;
        newLines.push('lib_deps =');
        continue;
      }

      if (inLibDeps) {
        // Section header or non-indented assignment terminates lib_deps
        if (trimmed.startsWith('[') || (line.length > 0 && !line.startsWith(' ') && !line.startsWith('\t') && trimmed.includes('='))) {
          if (!depUpdated) {
            newLines.push(fullDepEntry);
            depUpdated = true;
          }
          inLibDeps = false;
          newLines.push(line);
        } else if (trimmed) {
          // If this is the existing entry for the same package, replace it with the new version!
          const depName = trimmed.split('@')[0].trim().toLowerCase();
          const targetName = targetSpec.toLowerCase();
          const depLeaf = depName.split('/').pop();
          const targetLeaf = targetName.split('/').pop();
          const normalizedLibId = libId ? String(libId).toLowerCase() : '';
          if (
            depName === targetName ||
            (depLeaf && targetLeaf && depLeaf === targetLeaf) ||
            (normalizedLibId && (depName === normalizedLibId || depLeaf === normalizedLibId))
          ) {
            newLines.push(fullDepEntry);
            depUpdated = true;
          } else {
            newLines.push(line);
          }
        }
        continue;
      }

      newLines.push(line);
    }

    if (inLibDeps && !depUpdated) {
      newLines.push(fullDepEntry);
      depUpdated = true;
    }

    if (!libDepsFound) {
      // Find [env:...] section to insert lib_deps
      let envIdx = newLines.findIndex((l) => l.trim().startsWith('[env:'));
      if (envIdx !== -1) {
        newLines.splice(envIdx + 1, 0, 'lib_deps =', fullDepEntry);
      } else {
        newLines.push('', 'lib_deps =', fullDepEntry);
      }
      depUpdated = true;
    }

    fs.writeFileSync(iniPath, newLines.join('\n'), 'utf8');

    return {
      success: true,
      libId,
      packageSpec: targetSpec,
      version: targetVersion,
      platformioIni: iniPath,
    };
  }

  /**
   * Uninstalls a library from platformio.ini and lib/
   */
  static uninstall({ projectDir, libId, packageSpec, name }) {
    if (!projectDir || !fs.existsSync(projectDir)) {
      throw new Error('Project directory does not exist.');
    }

    // 1. Remove from platformio.ini if present
    const iniPath = path.join(projectDir, 'platformio.ini');
    if (fs.existsSync(iniPath)) {
      const content = fs.readFileSync(iniPath, 'utf8');
      const lines = content.split(/\r?\n/);
      const newLines = [];
      let inLibDeps = false;
      const targetQuery = (packageSpec || libId || name || '').toLowerCase();

      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed.startsWith('lib_deps')) {
          inLibDeps = true;
          newLines.push(line);
          continue;
        }

        if (inLibDeps) {
          if (trimmed.startsWith('[') || (line.length > 0 && !line.startsWith(' ') && !line.startsWith('\t') && trimmed.includes('='))) {
            inLibDeps = false;
            newLines.push(line);
          } else if (trimmed) {
            const low = trimmed.toLowerCase();
            if (low.includes(targetQuery)) {
              // Skip line to remove
              continue;
            } else {
              newLines.push(line);
            }
          }
          continue;
        }

        newLines.push(line);
      }

      fs.writeFileSync(iniPath, newLines.join('\n'), 'utf8');
    }

    // 2. Remove from lib/ folder if local
    const libDir = path.join(projectDir, 'lib');
    if (fs.existsSync(libDir)) {
      const entries = fs.readdirSync(libDir);
      const query = (name || libId || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      for (const entry of entries) {
        const clean = entry.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (clean === query || (query.length > 3 && clean.includes(query))) {
          try {
            fs.rmSync(path.join(libDir, entry), { recursive: true, force: true });
          } catch (e) {}
        }
      }
    }

    return { success: true, libId };
  }

  /**
   * Installs a library from a .ZIP file into project lib/
   */
  static installZip({ projectDir, zipFilePath }) {
    if (!fs.existsSync(zipFilePath)) {
      throw new Error(`ZIP archive not found: ${zipFilePath}`);
    }

    const libDir = path.join(projectDir, 'lib');
    fs.mkdirSync(libDir, { recursive: true });

    const zipBaseName = path.basename(zipFilePath, path.extname(zipFilePath)).replace(/[-_]master$/i, '');
    const tempExtract = path.join(libDir, `_temp_${Date.now()}`);
    fs.mkdirSync(tempExtract, { recursive: true });

    // Extract using built-in Windows tar or PowerShell Expand-Archive
    try {
      execFileSync('tar', ['-xf', zipFilePath, '-C', tempExtract], { windowsHide: true, stdio: 'ignore' });
    } catch {
      try {
        const escapedZip = zipFilePath.replace(/'/g, "''");
        const escapedDest = tempExtract.replace(/'/g, "''");
        execFileSync(
          'powershell.exe',
          ['-NoProfile', '-Command', `Expand-Archive -Path '${escapedZip}' -DestinationPath '${escapedDest}' -Force`],
          { windowsHide: true, stdio: 'ignore' }
        );
      } catch (err) {
        try { fs.rmSync(tempExtract, { recursive: true, force: true }); } catch {}
        throw new Error('Failed to extract ZIP archive: ' + err.message);
      }
    }

    // Locate unzipped library directory
    const extractedEntries = fs.readdirSync(tempExtract);
    let finalSourceDir = tempExtract;
    let detectedName = zipBaseName;

    if (extractedEntries.length === 1 && fs.statSync(path.join(tempExtract, extractedEntries[0])).isDirectory()) {
      finalSourceDir = path.join(tempExtract, extractedEntries[0]);
      detectedName = extractedEntries[0].replace(/[-_]master$/i, '');
    }

    // Read library.properties if present
    const propsPath = path.join(finalSourceDir, 'library.properties');
    let libVersion = '1.0.0';
    let libAuthor = 'ZIP Library';
    let libDesc = `Imported from ${path.basename(zipFilePath)}`;

    if (fs.existsSync(propsPath)) {
      try {
        const props = fs.readFileSync(propsPath, 'utf8');
        const nameM = props.match(/^name=(.*)$/m);
        const verM = props.match(/^version=(.*)$/m);
        const authM = props.match(/^author=(.*)$/m);
        const descM = props.match(/^(?:sentence|paragraph)=(.*)$/m);
        if (nameM && nameM[1].trim()) detectedName = nameM[1].trim();
        if (verM && verM[1].trim()) libVersion = verM[1].trim();
        if (authM && authM[1].trim()) libAuthor = authM[1].trim();
        if (descM && descM[1].trim()) libDesc = descM[1].trim();
      } catch {}
    }

    // Clean destination directory in lib/
    const safeFolderName = detectedName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const finalDestDir = path.join(libDir, safeFolderName);
    if (fs.existsSync(finalDestDir)) {
      fs.rmSync(finalDestDir, { recursive: true, force: true });
    }

    // Move from temp to final destination
    fs.cpSync(finalSourceDir, finalDestDir, { recursive: true });
    try { fs.rmSync(tempExtract, { recursive: true, force: true }); } catch {}

    return {
      success: true,
      name: detectedName,
      folderName: safeFolderName,
      version: libVersion,
      author: libAuthor,
      description: libDesc,
      installedPath: finalDestDir,
    };
  }

  /**
   * Installs an Arduino / embedded library directly from a GitHub URL
   */
  static installGit({ projectDir, repoUrl, branch }) {
    if (!repoUrl || !repoUrl.trim()) {
      throw new Error('GitHub repository URL is required.');
    }

    let cleanUrl = repoUrl.trim();
    // Support shorthand "username/repository"
    if (!cleanUrl.includes('://') && cleanUrl.includes('/')) {
      cleanUrl = `https://github.com/${cleanUrl}.git`;
    }

    const libDir = path.join(projectDir, 'lib');
    fs.mkdirSync(libDir, { recursive: true });

    // Derive library folder name from repository URL
    let repoName = cleanUrl.split('/').pop().replace(/\.git$/i, '').replace(/#.*$/, '');
    if (!repoName) repoName = 'github_library_' + Date.now();
    const safeFolderName = repoName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const targetDir = path.join(libDir, safeFolderName);

    if (fs.existsSync(targetDir)) {
      fs.rmSync(targetDir, { recursive: true, force: true });
    }

    // Try git clone first
    try {
      const cloneArgs = ['clone', '--depth', '1'];
      if (branch) cloneArgs.push('-b', branch);
      cloneArgs.push(cleanUrl, targetDir);
      execFileSync('git', cloneArgs, {
        windowsHide: true,
        stdio: 'ignore',
        timeout: 40000,
      });

      // Remove .git directory so it acts as a clean standalone library
      const gitDir = path.join(targetDir, '.git');
      if (fs.existsSync(gitDir)) {
        fs.rmSync(gitDir, { recursive: true, force: true });
      }
    } catch (gitErr) {
      // Fallback: If git clone fails, try downloading repository ZIP from GitHub
      const match = cleanUrl.match(/github\.com\/([^/]+)\/([^/.]+)/i);
      if (match) {
        const owner = match[1];
        const repo = match[2];
        const candidateBranches = branch ? [branch] : ['main', 'master'];
        const tempZip = path.join(libDir, `_download_${Date.now()}.zip`);
        let downloaded = false;

        for (const candidateBranch of candidateBranches) {
          const zipUrl = `https://github.com/${owner}/${repo}/archive/refs/heads/${candidateBranch}.zip`;
          try {
            const escapedOut = tempZip.replace(/'/g, "''");
            execFileSync(
              'powershell.exe',
              ['-NoProfile', '-Command', `Invoke-WebRequest -Uri '${zipUrl}' -OutFile '${escapedOut}'`],
              { windowsHide: true, stdio: 'ignore', timeout: 40000 }
            );
            downloaded = true;
            break;
          } catch {
            // Try next default branch
          }
        }

        if (downloaded) {
          try {
            const zipRes = this.installZip({ projectDir, zipFilePath: tempZip });
            try { fs.unlinkSync(tempZip); } catch {}
            return { ...zipRes, source: 'github_zip' };
          } catch (extractErr) {
            try { if (fs.existsSync(tempZip)) fs.unlinkSync(tempZip); } catch {}
            throw new Error(`Failed to extract library from GitHub (${cleanUrl}): ${extractErr.message}`);
          }
        }
        try { if (fs.existsSync(tempZip)) fs.unlinkSync(tempZip); } catch {}
        throw new Error(`Failed to download library from GitHub (${cleanUrl}): ${gitErr.message}`);
      } else {
        throw new Error(`Failed to clone from GitHub: ${gitErr.message}`);
      }
    }

    // Read library.properties if present
    const propsPath = path.join(targetDir, 'library.properties');
    let libName = repoName;
    let libVersion = '1.0.0';
    let libAuthor = 'GitHub Author';
    let libDesc = `Installed from ${cleanUrl}`;

    if (fs.existsSync(propsPath)) {
      try {
        const props = fs.readFileSync(propsPath, 'utf8');
        const nameM = props.match(/^name=(.*)$/m);
        const verM = props.match(/^version=(.*)$/m);
        const authM = props.match(/^author=(.*)$/m);
        const descM = props.match(/^(?:sentence|paragraph)=(.*)$/m);
        if (nameM && nameM[1].trim()) libName = nameM[1].trim();
        if (verM && verM[1].trim()) libVersion = verM[1].trim();
        if (authM && authM[1].trim()) libAuthor = authM[1].trim();
        if (descM && descM[1].trim()) libDesc = descM[1].trim();
      } catch {}
    }

    return {
      success: true,
      name: libName,
      folderName: safeFolderName,
      version: libVersion,
      author: libAuthor,
      description: libDesc,
      installedPath: targetDir,
      repoUrl: cleanUrl,
      source: 'github',
    };
  }
}

module.exports = LibraryService;
