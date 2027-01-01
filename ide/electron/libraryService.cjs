const fs = require('fs');
const os = require('os');
const path = require('path');
const https = require('https');
const zlib = require('zlib');
const { execSync, execFileSync } = require('child_process');
const AppPaths = require('./appPaths.cjs');

class LibraryService {
  static resolveManagedLibDir({ managedLibDir, dataRoot, workspaceRoot } = {}) {
    const fallbackPaths = workspaceRoot || dataRoot ? null : AppPaths.resolveTurboPaths({ env: process.env });
    const targetDir =
      managedLibDir ||
      (dataRoot
        ? path.join(dataRoot, 'libraries')
        : workspaceRoot
          ? path.join(workspaceRoot, 'libraries')
          : fallbackPaths.librariesDir);
    try {
      fs.mkdirSync(targetDir, { recursive: true });
    } catch {}
    return targetDir;
  }

  static _normalizeLibraryKey(value) {
    return String(value ?? '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');
  }

  static _stripLibraryIdPrefix(value) {
    return String(value ?? '').replace(/^(local|arduino|ardreg|pio|turbo)_/i, '');
  }

  static _depEntryMatches(depStr, candidates = {}) {
    const rawSpec = String(depStr ?? '').split('@')[0].trim().toLowerCase();
    if (!rawSpec) return false;
    const rawLeaf = rawSpec.split('/').pop() || rawSpec;

    const candidateValues = new Set();
    const addCandidate = (value) => {
      if (value === undefined || value === null) return;
      const text = String(value).trim();
      if (!text) return;
      const withoutPrefix = this._stripLibraryIdPrefix(text);
      for (const variant of [text, withoutPrefix, text.split('/').pop(), withoutPrefix.split('/').pop()]) {
        if (!variant) continue;
        candidateValues.add(variant.toLowerCase());
        const normalized = this._normalizeLibraryKey(variant);
        if (normalized.length >= 2) candidateValues.add(normalized);
      }
    };
    for (const value of [candidates.targetSpec, candidates.packageSpec, candidates.name, candidates.libId]) {
      addCandidate(value);
    }

    for (const raw of [rawSpec, rawLeaf]) {
      if (candidateValues.has(raw)) return true;
      const normalized = this._normalizeLibraryKey(raw);
      if (normalized.length >= 2 && candidateValues.has(normalized)) return true;
    }
    return false;
  }

  static _isLibDepsHeaderLine(line) {
    const trimmed = String(line ?? '').trim();
    return /^lib_deps\s*(?:=|$)/i.test(trimmed);
  }

  static _sanitizeLibraryFolderName(candidate, fallback = 'library') {
    const sanitize = (value) =>
      String(value ?? '')
        .trim()
        .replace(/[^a-zA-Z0-9._-]/g, '_')
        .replace(/^\.+/, '_')
        .replace(/\.+$/, '_')
        .slice(0, 120);
    let safe = sanitize(candidate);
    if (!safe || /^_+$/.test(safe) || safe === '.' || safe === '..') {
      safe = sanitize(fallback);
    }
    if (!safe || /^_+$/.test(safe) || safe === '.' || safe === '..') {
      safe = `library_${Date.now()}`;
    }
    if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(safe)) {
      safe = `_${safe}`;
    }
    return safe;
  }

  static _resolveContainedFolder(rootDir, folderName) {
    const root = path.resolve(rootDir);
    const target = path.resolve(root, folderName);
    if (target === root || !target.startsWith(root + path.sep)) {
      throw new Error(`Refusing unsafe library folder name: ${folderName}`);
    }
    return target;
  }

  static _scanLocalLibraryDir(dirPath, { idPrefix = 'local_', installSource = 'local_zip', label = 'lib' } = {}) {
    const items = [];
    if (!dirPath || !fs.existsSync(dirPath)) return items;
    try {
      const entries = fs.readdirSync(dirPath, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isDirectory() || entry.name.startsWith('_temp_') || entry.name.startsWith('.')) continue;
        const folderPath = path.join(dirPath, entry.name);
        const propsFile = path.join(folderPath, 'library.properties');
        const pioJsonFile = path.join(folderPath, 'library.json');
        let libName = entry.name;
        let libVersion = '1.0.0';
        let libAuthor = installSource === 'turbo_lib' ? 'Turbo IDE Library' : 'Local User / ZIP Library';
        let libDesc = `Installed in ${label}/${entry.name}`;
        let homepage;
        const headers = [];

        if (fs.existsSync(propsFile)) {
          try {
            const props = fs.readFileSync(propsFile, 'utf8');
            const nameM = props.match(/^name=(.*)$/m);
            const verM = props.match(/^version=(.*)$/m);
            const authM = props.match(/^author=(.*)$/m);
            const descM = props.match(/^(?:sentence|paragraph)=(.*)$/m);
            const urlM = props.match(/^url=(.*)$/m);
            const incM = props.match(/^includes=(.*)$/m);
            if (nameM && nameM[1].trim()) libName = nameM[1].trim();
            if (verM && verM[1].trim()) libVersion = verM[1].trim();
            if (authM && authM[1].trim()) libAuthor = authM[1].trim();
            if (descM && descM[1].trim()) libDesc = descM[1].trim();
            if (urlM && urlM[1].trim()) homepage = urlM[1].trim();
            if (incM && incM[1].trim()) {
              headers.push(...incM[1].split(',').map((h) => h.trim()).filter(Boolean));
            }
          } catch {}
        } else if (fs.existsSync(pioJsonFile)) {
          try {
            const manifest = JSON.parse(fs.readFileSync(pioJsonFile, 'utf8'));
            if (manifest.name) libName = String(manifest.name);
            if (manifest.version) libVersion = String(manifest.version);
            if (Array.isArray(manifest.authors) && manifest.authors[0]?.name) {
              libAuthor = String(manifest.authors[0].name);
            } else if (typeof manifest.author === 'string' && manifest.author) {
              libAuthor = manifest.author;
            }
            if (manifest.description) libDesc = String(manifest.description);
            if (manifest.homepage) homepage = String(manifest.homepage);
            if (Array.isArray(manifest.headers)) {
              headers.push(...manifest.headers.map((h) => String(h).trim()).filter(Boolean));
            }
          } catch {}
        }

        if (headers.length === 0) {
          for (const hdrDir of [path.join(folderPath, 'src'), path.join(folderPath, 'include'), folderPath]) {
            if (!fs.existsSync(hdrDir)) continue;
            try {
              const hdrs = fs.readdirSync(hdrDir).filter((f) => /\.(h|hpp)$/i.test(f));
              if (hdrs.length > 0) {
                const nameNorm = this._normalizeLibraryKey(libName);
                hdrs.sort((a, b) => {
                  const aExact = this._normalizeLibraryKey(a.replace(/\.(h|hpp)$/i, '')) === nameNorm ? 0 : 1;
                  const bExact = this._normalizeLibraryKey(b.replace(/\.(h|hpp)$/i, '')) === nameNorm ? 0 : 1;
                  return aExact - bExact || a.localeCompare(b);
                });
                headers.push(...hdrs.slice(0, 8));
                break;
              }
            } catch {}
          }
        }

        items.push({
          id: idPrefix + entry.name.toLowerCase().replace(/[^a-z0-9_]/g, '_'),
          packageSpec: entry.name,
          name: libName,
          author: libAuthor,
          description: libDesc,
          ...(homepage ? { homepage } : {}),
          ...(headers.length > 0 ? { headers: Array.from(new Set(headers)) } : {}),
          version: libVersion,
          versions: [libVersion],
          isInstalled: true,
          installedVersion: libVersion,
          installSource,
          installedPath: folderPath,
          hasInstalledFiles: true,
          isConfigured: false,
        });
      }
    } catch (e) {
      console.error(`Error scanning ${label}/ folder:`, e);
    }
    return items;
  }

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
      id: 'arduino_gfx',
      packageSpec: 'moononournation/GFX Library for Arduino',
      name: 'GFX Library for Arduino',
      author: 'Moon On Our Nation',
      description: 'High-speed graphics library supporting Waveshare ESP32-P4 MIPI-DSI, QSPI, RGB, and SPI displays.',
      homepage: 'https://github.com/moononournation/Arduino_GFX',
      headers: ['Arduino_GFX_Library.h'],
      version: '1.6.0',
      versions: ['1.6.0', '1.5.5', '1.4.9'],
      isInstalled: false,
    },
    {
      id: 'lvgl',
      packageSpec: 'lvgl/lvgl',
      name: 'LVGL',
      author: 'LVGL',
      description: 'Embedded graphics library for creating modern touch UIs on Waveshare ESP32-P4 MIPI-DSI displays.',
      homepage: 'https://lvgl.io',
      headers: ['lvgl.h'],
      version: '9.3.0',
      versions: ['9.3.0', '9.2.2', '8.4.0'],
      isInstalled: false,
    },
    {
      id: 'esp32_display_panel',
      packageSpec: 'lzw655/ESP32_Display_Panel',
      name: 'ESP32_Display_Panel',
      author: 'Espressif Systems',
      description: 'Display & touch panel driver library for ESP32-P4 and Waveshare MIPI-DSI / RGB LCD boards.',
      homepage: 'https://github.com/esp-arduino-libs/ESP32_Display_Panel',
      headers: ['esp_display_panel.hpp'],
      version: '1.0.5',
      versions: ['2.0.0', '1.0.5', '1.0.4'],
      isInstalled: false,
    },
    {
      id: 'esp32_io_expander',
      packageSpec: 'lzw655/ESP32_IO_Expander',
      name: 'ESP32_IO_Expander',
      author: 'Espressif Systems',
      description: 'I2C IO expander driver (TCA9554 / CH422G / HT8574) used on Waveshare ESP32-P4 display & PoE boards.',
      homepage: 'https://github.com/esp-arduino-libs/ESP32_IO_Expander',
      headers: ['esp_io_expander.hpp'],
      version: '1.1.0',
      versions: ['1.1.0', '1.0.1'],
      isInstalled: false,
    },
    {
      id: 'esp_lib_utils',
      packageSpec: 'esp-arduino-libs/esp-lib-utils',
      name: 'esp-lib-utils',
      author: 'Espressif Systems',
      description: 'Core logging and memory utilities required by ESP32_Display_Panel and ESP32_IO_Expander.',
      homepage: 'https://github.com/esp-arduino-libs/esp-lib-utils',
      headers: ['esp_lib_utils.h'],
      version: '0.3.0',
      versions: ['0.3.0', '0.2.3', '0.2.2'],
      isInstalled: false,
    },
    {
      id: 'sensorlib',
      packageSpec: 'lewisxhe/SensorLib',
      name: 'SensorLib',
      author: 'Lewis He',
      description: 'Drivers for GT911 touch, PCF85063 RTC, QMI8658 IMU, and I2C peripherals on Waveshare ESP32-P4 boards.',
      homepage: 'https://github.com/lewisxhe/SensorLib',
      headers: ['SensorLib.h'],
      version: '0.5.2',
      versions: ['0.5.2', '0.5.1', '0.2.4'],
      isInstalled: false,
    },
    {
      id: 'xpowerslib',
      packageSpec: 'lewisxhe/XPowersLib',
      name: 'XPowersLib',
      author: 'Lewis He',
      description: 'PMIC power management driver (AXP2101 / SY6970) for ESP32-P4 and Waveshare display boards.',
      homepage: 'https://github.com/lewisxhe/XPowersLib',
      headers: ['XPowersLib.h'],
      version: '0.3.3',
      versions: ['0.3.3', '0.3.2', '0.2.6'],
      isInstalled: false,
    },
    {
      id: 'tamc_gt911',
      packageSpec: 'tamctec/TAMC_GT911',
      name: 'TAMC_GT911',
      author: 'TAMC',
      description: 'Capacitive touch screen driver for GT911 panels on Waveshare ESP32-P4 LCD boards.',
      homepage: 'https://github.com/TAMCTec/gt911-arduino',
      headers: ['TAMC_GT911.h'],
      version: '1.0.2',
      versions: ['1.0.2'],
      isInstalled: false,
    },
    {
      id: 'bb_captouch',
      packageSpec: 'bitbank2/bb_captouch',
      name: 'bb_captouch',
      author: 'Larry Bank',
      description: 'Multi-controller capacitive touch library supporting GT911, CST816, and FT6x36 displays.',
      homepage: 'https://github.com/bitbank2/bb_captouch',
      headers: ['bb_captouch.h'],
      version: '1.3.0',
      versions: ['1.3.0', '1.2.1'],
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
    {
      id: 'ethernet_rmii',
      packageSpec: 'builtin/ethernet',
      name: 'Ethernet (RMII / PoE-ETH)',
      author: 'Espressif / Arduino',
      description: 'Built-in ESP32-P4 EMAC & RMII Ethernet PHY driver (IP101GRI on Waveshare P4-POE-ETH).',
      homepage: 'https://docs.espressif.com',
      headers: ['Ethernet.h'],
      version: '3.0.0',
      versions: ['3.0.0'],
      isInstalled: true,
      installedVersion: '3.0.0',
      installSource: 'builtin',
    },
    {
      id: 'esp_hosted_ota',
      packageSpec: 'builtin/esp_hosted_ota',
      name: 'ESP-Hosted Wi-Fi 6 Bridge',
      author: 'Espressif / Waveshare',
      description: 'Built-in ESP32-P4 to ESP32-C6 SDIO wireless co-processor OTA & Wi-Fi 6 bridge.',
      homepage: 'https://docs.espressif.com',
      headers: ['ESP_HostedOTA.h'],
      version: '3.0.0',
      versions: ['3.0.0'],
      isInstalled: true,
      installedVersion: '3.0.0',
      installSource: 'builtin',
    },
    {
      id: 'esp_video',
      packageSpec: 'builtin/esp_video',
      name: 'ESP_Video (MIPI-CSI / H.264)',
      author: 'Espressif Systems',
      description: 'Built-in ESP32-P4 MIPI-CSI camera, ISP, JPEG, and hardware H.264 encoder library.',
      homepage: 'https://docs.espressif.com',
      headers: ['ESP_Video.h'],
      version: '3.0.0',
      versions: ['3.0.0'],
      isInstalled: true,
      installedVersion: '3.0.0',
      installSource: 'builtin',
    },
    {
      id: 'esp_i2s',
      packageSpec: 'builtin/esp_i2s',
      name: 'ESP_I2S Audio (ES8311)',
      author: 'Espressif Systems',
      description: 'Built-in ESP32-P4 I2S digital audio driver for onboard ES8311 codecs and microphones.',
      homepage: 'https://docs.espressif.com',
      headers: ['ESP_I2S.h'],
      version: '3.0.0',
      versions: ['3.0.0'],
      isInstalled: true,
      installedVersion: '3.0.0',
      installSource: 'builtin',
    },
  ];

  /**
   * Scans project directory (platformio.ini and lib/) to determine which libraries are installed
   */
  static getLibraries(projectDir, { cacheDir, managedLibDir } = {}) {
    const list = this.CATALOG.map((lib) => ({ ...lib, versions: [...lib.versions] }));
    for (const lib of list) {
      lib.installSources = lib.installSource ? [lib.installSource] : [];
      lib.hasInstalledFiles = lib.installSource === 'builtin';
      lib.isConfigured = false;
    }
    const installedDeps = new Map(); // name/spec -> version
    const localLibraries = [];

    // Scan IDE managed shared libraries folder (created automatically after install)
    if (managedLibDir) {
      localLibraries.push(
        ...this._scanLocalLibraryDir(managedLibDir, {
          idPrefix: 'turbo_',
          installSource: 'turbo_lib',
          label: 'libraries',
        })
      );
    }

    if (projectDir && fs.existsSync(projectDir)) {
      // 1. Check platformio.ini for lib_deps
      const iniPath = path.join(projectDir, 'platformio.ini');
      if (fs.existsSync(iniPath)) {
        try {
          const content = fs.readFileSync(iniPath, 'utf8');
          const lines = content.split(/\r?\n/);
          let inLibDeps = false;

          for (const line of lines) {
            const trimmed = line.trim();
            if (this._isLibDepsHeaderLine(line)) {
              inLibDeps = true;
              const eqIdx = trimmed.indexOf('=');
              if (eqIdx !== -1) {
                this.parseDepLine(trimmed.slice(eqIdx + 1), installedDeps);
              }
              continue;
            }

            if (inLibDeps) {
              if (
                trimmed.startsWith('[') ||
                (line.length > 0 && !/^[ \t]/.test(line) && trimmed.includes('='))
              ) {
                inLibDeps = false;
              } else if (trimmed && !trimmed.startsWith(';') && !trimmed.startsWith('#')) {
                this.parseDepLine(trimmed, installedDeps);
              }
            }
          }
        } catch (e) {
          console.error('Error reading platformio.ini for libraries:', e);
        }
      }

      // 2. Scan project lib/ directory
      localLibraries.push(
        ...this._scanLocalLibraryDir(path.join(projectDir, 'lib'), {
          idPrefix: 'local_',
          installSource: 'local_zip',
          label: 'lib',
        })
      );
    }

    // Merge status with catalog
    for (const lib of list) {
      if (lib.installSource === 'builtin') continue;

      for (const [depSpec, ver] of installedDeps.entries()) {
        if (
          this._depEntryMatches(depSpec, {
            libId: lib.id,
            packageSpec: lib.packageSpec,
            name: lib.name,
          })
        ) {
          lib.isInstalled = true;
          lib.installedVersion = ver || lib.version;
          lib.installSource = 'platformio';
          lib.installSources = [...new Set([...(lib.installSources || []), 'platformio'])];
          lib.isConfigured = true;
          lib.hasInstalledFiles = false;
          if (ver && !lib.versions.includes(ver)) {
            lib.versions.unshift(ver);
          }
          break;
        }
      }
    }

    // Append/merge managed & project lib/ libraries. Managed copies take precedence over
    // project copies of the same library so metadata/path do not flip-flop between scans.
    for (const local of localLibraries) {
      const localNorm = this._normalizeLibraryKey(local.name);
      const existing =
        list.find((l) => l.name.toLowerCase() === local.name.toLowerCase()) ||
        (localNorm
          ? list.find((l) => this._normalizeLibraryKey(l.name) === localNorm)
          : null);
      if (existing) {
        existing.isInstalled = true;
        existing.hasInstalledFiles = true;
        existing.installSources = [...new Set([...(existing.installSources || []), local.installSource])];
        if (Array.isArray(local.headers) && local.headers.length > 0) {
          existing.headers = Array.from(new Set([...(existing.headers || []), ...local.headers]));
        }
        if (!existing.versions.includes(local.version)) {
          existing.versions.unshift(local.version);
        }
        const preferLocalPath =
          !existing.installedPath ||
          (local.installSource === 'turbo_lib' && existing.installSource !== 'turbo_lib') ||
          (existing.installSource === 'platformio' && local.installSource !== 'platformio');
        if (preferLocalPath) {
          existing.installedVersion = local.version;
          existing.installSource = local.installSource;
          existing.installedPath = local.installedPath;
        }
      } else {
        list.push(local);
      }
    }

    // Include any lib_deps entries in platformio.ini that were not already represented in list
    for (const [depSpec, ver] of installedDeps.entries()) {
      const matched = list.some((l) =>
        this._depEntryMatches(depSpec, {
          libId: l.id,
          packageSpec: l.packageSpec,
          name: l.name,
        })
      );
      if (!matched) {
        const displayName = depSpec.split('/').pop() || depSpec;
        list.push({
          id: 'pio_' + depSpec.toLowerCase().replace(/[^a-z0-9_]/g, '_'),
          packageSpec: depSpec,
          name: displayName,
          author: depSpec.includes('/') ? depSpec.split('/')[0] : 'PlatformIO',
          description: `Configured in platformio.ini (${depSpec})`,
          version: ver || '1.0.0',
          versions: ver ? [ver] : ['1.0.0'],
          isInstalled: true,
          installedVersion: ver || '1.0.0',
          installSource: 'platformio',
          installSources: ['platformio'],
          isConfigured: true,
          hasInstalledFiles: false,
        });
      }
    }

    // Enrich installed/local entries with known version history from cached Arduino index
    let ardIndex = this._arduinoOnlineCache?.libraries;
    if (!ardIndex) {
      const cacheFile = path.join(cacheDir || os.tmpdir(), 'turbo-arduino-library-index.v1.json');
      if (fs.existsSync(cacheFile)) {
        try {
          const parsed = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
          if (Array.isArray(parsed) && parsed.length > 0) {
            ardIndex = parsed;
            this._arduinoOnlineCache = { timestamp: Date.now(), libraries: parsed };
          }
        } catch {}
      }
    }
    if (Array.isArray(ardIndex) && ardIndex.length > 0) {
      const ardByName = new Map(ardIndex.map((a) => [a.name.toLowerCase(), a]));
      for (const lib of list) {
        if (lib.installSource === 'builtin') continue;
        const ard =
          ardByName.get(lib.name.toLowerCase()) ||
          (lib.packageSpec ? ardByName.get(String(lib.packageSpec).toLowerCase()) : undefined);
        if (ard) {
          const mergedVersions = Array.from(
            new Set([...(lib.versions || []), ...(ard.versions || []), lib.installedVersion].filter(Boolean))
          ).sort((a, b) => this._compareVersionsDesc(a, b));
          lib.versions = mergedVersions;
          lib.versionUrls = { ...(ard.versionUrls || {}), ...(lib.versionUrls || {}) };
          if (!lib.downloadUrl && ard.downloadUrl) lib.downloadUrl = ard.downloadUrl;
          if (!lib.registrySource) lib.registrySource = 'arduino_registry';
        }
      }
    }

    return list;
  }

  static parseDepLine(line, map) {
    const withoutComment = String(line ?? '').replace(/(?:^|\s)[;#].*$/, '').trim();
    if (!withoutComment) return;
    for (const rawPart of withoutComment.split(',')) {
      const part = rawPart.trim();
      if (!part) continue;
      const parts = part.split('@');
      const spec = parts[0].trim().replace(/^["']|["']$/g, '');
      let ver = parts.slice(1).join('@').trim().replace(/^["']|["']$/g, '');
      ver = ver.replace(/[\^~>=<]/g, '').trim();
      if (spec) {
        map.set(spec, ver);
      }
    }
  }

  static getExamples(projectDir, { libId, packageSpec, name, managedLibDir } = {}) {
    const hasProject = Boolean(projectDir && fs.existsSync(projectDir));
    const hasManaged = Boolean(managedLibDir && fs.existsSync(managedLibDir));
    if (!hasProject && !hasManaged) {
      throw new Error('No active project workspace or library directory found.');
    }

    const normalize = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const aliases = new Set([
      normalize(name),
      normalize(packageSpec?.split('/').pop()),
      normalize(libId?.replace(/^(local|arduino|ardreg|pio|turbo)_/, '')),
    ].filter(Boolean));
    const libraryDirs = new Set();
    const addDirectLibraries = (root) => {
      if (!root || !fs.existsSync(root)) return;
      for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
        if (entry.isDirectory()) libraryDirs.add(path.join(root, entry.name));
      }
    };

    if (hasManaged) {
      addDirectLibraries(managedLibDir);
    }
    if (hasProject) {
      addDirectLibraries(path.join(projectDir, 'lib'));
      const pioLibDeps = path.join(projectDir, '.pio', 'libdeps');
      if (fs.existsSync(pioLibDeps)) {
        for (const env of fs.readdirSync(pioLibDeps, { withFileTypes: true })) {
          if (env.isDirectory()) addDirectLibraries(path.join(pioLibDeps, env.name));
        }
      }
    }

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
  static install({ projectDir, libId, packageSpec, name, version }) {
    if (!projectDir || !fs.existsSync(projectDir)) {
      throw new Error('No active project workspace directory found.');
    }

    const iniPath = path.join(projectDir, 'platformio.ini');
    if (!fs.existsSync(iniPath)) {
      throw new Error(`platformio.ini not found in: ${projectDir}`);
    }

    const catalogItem = this.CATALOG.find((c) => c.id === libId || c.packageSpec === packageSpec);
    const targetSpec = packageSpec || (catalogItem ? catalogItem.packageSpec : name || libId);
    if (!targetSpec) {
      throw new Error('A library package specification is required.');
    }
    const targetVersion = version || (catalogItem ? catalogItem.version : '1.0.0');
    const depValue = `${targetSpec} @ ^${targetVersion}`;
    const fullDepEntry = `    ${depValue}`;
    const matchCtx = { libId, packageSpec, name, targetSpec };

    const content = fs.readFileSync(iniPath, 'utf8');
    const lines = content.split(/\r?\n/);

    const splitInlineComment = (value) => {
      const raw = String(value ?? '');
      if (/^\s*[;#]/.test(raw)) return { value: '', comment: raw };
      const match = raw.match(/^([\s\S]*?)(\s+[;#][\s\S]*)$/);
      if (match) return { value: match[1], comment: match[2] };
      return { value: raw, comment: '' };
    };

    // Find every lib_deps block while keeping line indexes so unrelated blocks/lines are untouched.
    const blocks = [];
    let currentSection = '';
    let scanIdx = 0;
    while (scanIdx < lines.length) {
      const line = lines[scanIdx];
      const trimmed = line.trim();
      if (/^\s*\[.*\]\s*$/.test(line)) {
        currentSection = trimmed;
        scanIdx += 1;
        continue;
      }
      if (this._isLibDepsHeaderLine(line) && !/^[ \t]/.test(line)) {
        let endIdx = scanIdx + 1;
        while (endIdx < lines.length) {
          const next = lines[endIdx];
          const nextTrimmed = next.trim();
          if (
            !/^[ \t]/.test(next) &&
            nextTrimmed &&
            !nextTrimmed.startsWith(';') &&
            !nextTrimmed.startsWith('#')
          ) {
            break;
          }
          endIdx += 1;
        }
        blocks.push({ start: scanIdx, end: endIdx, section: currentSection });
        scanIdx = endIdx;
        continue;
      }
      scanIdx += 1;
    }

    const entryListMatches = (value) =>
      String(value ?? '')
        .split(',')
        .some((part) => this._depEntryMatches(part, matchCtx));

    const blockHasMatch = (block) => {
      for (let idx = block.start; idx < block.end; idx += 1) {
        const line = lines[idx];
        if (idx === block.start) {
          const eqIdx = line.indexOf('=');
          if (eqIdx !== -1 && entryListMatches(splitInlineComment(line.slice(eqIdx + 1)).value)) {
            return true;
          }
          continue;
        }
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith(';') || trimmed.startsWith('#')) continue;
        if (entryListMatches(splitInlineComment(trimmed).value)) return true;
      }
      return false;
    };

    const alreadyPresent = blocks.some(blockHasMatch);

    if (blocks.length === 0) {
      const envIdx = lines.findIndex((line) => /^\s*\[env:[^\]]+\]\s*$/i.test(line));
      const output = [...lines];
      if (envIdx !== -1) {
        output.splice(envIdx + 1, 0, 'lib_deps =', fullDepEntry);
      } else {
        output.push('', 'lib_deps =', fullDepEntry);
      }
      fs.writeFileSync(iniPath, output.join('\n'), 'utf8');
      return {
        success: true,
        libId,
        packageSpec: targetSpec,
        version: targetVersion,
        platformioIni: iniPath,
      };
    }

    // When the dependency is missing, add it once to the first env-scoped lib_deps block.
    const insertionBlock = alreadyPresent
      ? null
      : blocks.find((block) => /^\[env[:.\]]/i.test(block.section)) || blocks[0];

    const replaceMatchingParts = (value) => {
      let changed = false;
      const parts = String(value ?? '')
        .split(',')
        .map((part) => part.trim())
        .filter(Boolean)
        .map((part) => {
          if (this._depEntryMatches(part, matchCtx)) {
            changed = true;
            return depValue;
          }
          return part;
        });
      return { value: parts.join(', '), changed };
    };

    const newLines = [];
    const blockByStart = new Map(blocks.map((block) => [block.start, block]));

    let idx = 0;
    while (idx < lines.length) {
      const block = blockByStart.get(idx);
      if (!block) {
        newLines.push(lines[idx]);
        idx += 1;
        continue;
      }

      const headerLine = lines[idx];
      const eqIdx = headerLine.indexOf('=');
      let inlineValue = '';
      let inlineComment = '';
      if (eqIdx !== -1) {
        const split = splitInlineComment(headerLine.slice(eqIdx + 1));
        inlineValue = split.value.trim();
        inlineComment = split.comment;
      }
      if (inlineValue) {
        const replaced = replaceMatchingParts(inlineValue);
        newLines.push(`lib_deps = ${replaced.changed ? replaced.value : inlineValue}${inlineComment}`);
      } else {
        newLines.push(headerLine);
      }
      if (block === insertionBlock) {
        newLines.push(fullDepEntry);
      }

      for (let contIdx = idx + 1; contIdx < block.end; contIdx += 1) {
        const contLine = lines[contIdx];
        const trimmed = contLine.trim();
        if (!trimmed || trimmed.startsWith(';') || trimmed.startsWith('#')) {
          newLines.push(contLine);
          continue;
        }
        const indent = contLine.match(/^[ \t]*/)?.[0] || '    ';
        const split = splitInlineComment(trimmed);
        const replaced = replaceMatchingParts(split.value.trim());
        if (replaced.changed) {
          newLines.push(`${indent}${replaced.value}${split.comment}`);
        } else {
          newLines.push(contLine);
        }
      }
      idx = block.end;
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

  static _removeMatchingLibDepsFromIni(iniPath, matchesDep) {
    if (!iniPath || !fs.existsSync(iniPath)) return false;
    let removedFromIni = false;
    const content = fs.readFileSync(iniPath, 'utf8');
    const lines = content.split(/\r?\n/);
    const newLines = [];
    let inLibDeps = false;
    let currentHeaderIdx = -1;
    let currentDepCount = 0;

    const pruneEmptyHeader = () => {
      if (currentHeaderIdx !== -1 && currentDepCount === 0 && newLines[currentHeaderIdx]?.trim().startsWith('lib_deps')) {
        newLines.splice(currentHeaderIdx, 1);
      }
      currentHeaderIdx = -1;
      currentDepCount = 0;
    };

    for (const line of lines) {
      const trimmed = line.trim();
      if (this._isLibDepsHeaderLine(line) && !/^[ \t]/.test(line)) {
        pruneEmptyHeader();
        inLibDeps = true;
        const eqIdx = trimmed.indexOf('=');
        const inlineVal = eqIdx !== -1 ? trimmed.slice(eqIdx + 1).trim() : '';
        if (inlineVal) {
          const parts = inlineVal.split(',').map((s) => s.trim()).filter(Boolean);
          const kept = [];
          for (const part of parts) {
            if (matchesDep(part)) removedFromIni = true;
            else kept.push(part);
          }
          if (kept.length > 0) {
            currentHeaderIdx = newLines.length;
            currentDepCount = kept.length;
            newLines.push(`lib_deps = ${kept.join(', ')}`);
          } else {
            currentHeaderIdx = newLines.length;
            currentDepCount = 0;
            newLines.push('lib_deps =');
          }
        } else {
          currentHeaderIdx = newLines.length;
          currentDepCount = 0;
          newLines.push(line);
        }
        continue;
      }

      if (inLibDeps) {
        if (trimmed.startsWith('[') || (line.length > 0 && !line.startsWith(' ') && !line.startsWith('\t') && trimmed.includes('='))) {
          inLibDeps = false;
          pruneEmptyHeader();
          newLines.push(line);
        } else if (trimmed) {
          if (matchesDep(trimmed)) {
            removedFromIni = true;
            continue;
          }
          currentDepCount += 1;
          newLines.push(line);
        } else {
          newLines.push(line);
        }
        continue;
      }

      newLines.push(line);
    }

    if (inLibDeps) pruneEmptyHeader();
    if (removedFromIni) {
      fs.writeFileSync(iniPath, newLines.join('\n'), 'utf8');
    }
    return removedFromIni;
  }

  /**
   * Uninstalls a library from platformio.ini and lib/
   */
  static uninstall({ projectDir, managedLibDir, libId, packageSpec, name, installedPath }) {
    const norm = (val) => String(val || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const strippedId = this._stripLibraryIdPrefix(libId);
    const specLeaf = packageSpec ? String(packageSpec).split('/').pop() : '';
    const candidateNorm = new Set(
      [packageSpec, specLeaf, name, strippedId, libId].filter(Boolean).map(norm).filter(Boolean)
    );

    const matchesDep = (depStr) => {
      const cleaned = String(depStr ?? '').replace(/(?:^|\s)[;#].*$/, '').trim();
      return this._depEntryMatches(cleaned, { libId, packageSpec, name });
    };

    let removedFromIni = false;
    let removedFolders = 0;

    // 1. Remove from project platformio.ini if present
    const hasValidProject = Boolean(projectDir && fs.existsSync(projectDir));
    const iniPath = hasValidProject ? path.join(projectDir, 'platformio.ini') : '';
    if (iniPath && fs.existsSync(iniPath)) {
      removedFromIni = this._removeMatchingLibDepsFromIni(iniPath, matchesDep);
    }

    // 2. Collect all writable library roots (Turbo IDE managed folder, project lib/, .pio/libdeps)
    const safeLibraryRoots = [
      managedLibDir,
      hasValidProject ? path.join(projectDir, 'lib') : '',
    ].filter(Boolean);

    if (hasValidProject) {
      const pioLibDepsRoot = path.join(projectDir, '.pio', 'libdeps');
      if (fs.existsSync(pioLibDepsRoot)) {
        try {
          for (const envEntry of fs.readdirSync(pioLibDepsRoot, { withFileTypes: true })) {
            if (envEntry.isDirectory()) {
              safeLibraryRoots.push(path.join(pioLibDepsRoot, envEntry.name));
            }
          }
        } catch {}
      }
    }

    const resolvedSafeRoots = safeLibraryRoots.map((r) => path.resolve(r));
    if (installedPath && fs.existsSync(installedPath)) {
      const resolvedTarget = path.resolve(installedPath);
      const insideAllowedRoot = resolvedSafeRoots.some(
        (root) => resolvedTarget.startsWith(root + path.sep) && resolvedTarget !== root
      );
      if (insideAllowedRoot) {
        try {
          fs.rmSync(resolvedTarget, { recursive: true, force: true });
          removedFolders += 1;
        } catch {}
      }
    }

    // 3. Remove matching directories across Turbo IDE managed & project library roots
    const scanRoots = [
      managedLibDir,
      hasValidProject ? path.join(projectDir, 'lib') : '',
      ...(hasValidProject ? safeLibraryRoots.filter((r) => r.includes(`${path.sep}.pio${path.sep}libdeps`)) : []),
    ].filter(Boolean);

    for (const rootDir of scanRoots) {
      if (!fs.existsSync(rootDir)) continue;
      for (const entry of fs.readdirSync(rootDir, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const folderPath = path.join(rootDir, entry.name);
        const dirNorm = norm(entry.name);
        let manifestName = '';
        const propsFile = path.join(folderPath, 'library.properties');
        const jsonFile = path.join(folderPath, 'library.json');
        if (fs.existsSync(propsFile)) {
          try {
            manifestName = fs.readFileSync(propsFile, 'utf8').match(/^name=(.*)$/m)?.[1]?.trim() || '';
          } catch {}
        } else if (fs.existsSync(jsonFile)) {
          try {
            manifestName = JSON.parse(fs.readFileSync(jsonFile, 'utf8'))?.name || '';
          } catch {}
        }
        const manifestNorm = norm(manifestName);
        let shouldDelete = false;
        for (const candN of candidateNorm) {
          if (candN.length < 2) continue;
          if (dirNorm === candN || (manifestNorm && manifestNorm === candN)) {
            shouldDelete = true;
            break;
          }
          // Only allow version-suffixed folder names (e.g. ArduinoJson-6.21.4), never arbitrary substrings.
          if (new RegExp(`^${candN}[-_.]v?\\d+(?:[._-][a-z0-9]+)*$`).test(dirNorm)) {
            shouldDelete = true;
            break;
          }
        }
        if (shouldDelete) {
          try {
            fs.rmSync(folderPath, { recursive: true, force: true });
            removedFolders += 1;
          } catch {}
        }
      }
    }

    return { success: true, libId, removedFromIni, removedFolders };
  }

  static _removeDirForceSync(targetPath) {
    if (!targetPath || !fs.existsSync(targetPath)) return;
    const clearReadOnly = (p) => {
      try {
        const st = fs.lstatSync(p);
        if (st.isSymbolicLink()) return;
        if (st.isDirectory()) {
          try { fs.chmodSync(p, 0o755); } catch {}
          for (const entry of fs.readdirSync(p)) {
            clearReadOnly(path.join(p, entry));
          }
        } else {
          try { fs.chmodSync(p, 0o666); } catch {}
        }
      } catch {}
    };
    try {
      fs.rmSync(targetPath, { recursive: true, force: true });
    } catch {
      clearReadOnly(targetPath);
      fs.rmSync(targetPath, { recursive: true, force: true });
    }
  }

  static _readManifestMetadata(dirPath, { fallbackName = '', fallbackVersion = '1.0.0', fallbackAuthor = 'Library Author', fallbackDesc = '' } = {}) {
    let name = fallbackName;
    let version = fallbackVersion;
    let author = fallbackAuthor;
    let description = fallbackDesc;
    let hasName = false;
    let hasVersion = false;
    let hasAuthor = false;
    let hasDesc = false;

    const propsPath = path.join(dirPath, 'library.properties');
    if (fs.existsSync(propsPath)) {
      try {
        const props = fs.readFileSync(propsPath, 'utf8');
        const nameM = props.match(/^name=(.*)$/m);
        const verM = props.match(/^version=(.*)$/m);
        const authM = props.match(/^author=(.*)$/m);
        const descM = props.match(/^(?:sentence|paragraph)=(.*)$/m);
        if (nameM && nameM[1].trim()) {
          name = nameM[1].trim();
          hasName = true;
        }
        if (verM && verM[1].trim()) {
          version = verM[1].trim();
          hasVersion = true;
        }
        if (authM && authM[1].trim()) {
          author = authM[1].trim();
          hasAuthor = true;
        }
        if (descM && descM[1].trim()) {
          description = descM[1].trim();
          hasDesc = true;
        }
      } catch {}
    }

    const jsonPath = path.join(dirPath, 'library.json');
    if (fs.existsSync(jsonPath)) {
      try {
        const manifest = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
        if (!hasName && manifest.name) name = String(manifest.name).trim();
        if (!hasVersion && manifest.version) version = String(manifest.version).trim();
        if (!hasDesc && manifest.description) description = String(manifest.description).trim();
        if (!hasAuthor && manifest.authors) {
          if (typeof manifest.authors === 'string' && manifest.authors.trim()) {
            author = manifest.authors.trim();
          } else if (Array.isArray(manifest.authors)) {
            const names = manifest.authors
              .map((a) => (typeof a === 'string' ? a : a?.name))
              .filter(Boolean)
              .map((s) => String(s).trim());
            if (names.length > 0) author = names.join(', ');
          } else if (typeof manifest.authors === 'object' && manifest.authors.name) {
            author = String(manifest.authors.name).trim();
          }
        }
      } catch {}
    }

    return { name, version, author, description };
  }

  static _removeConflictingNormalizedFolders(rootDir, keepFolderName, candidateNames = []) {
    if (!rootDir || !fs.existsSync(rootDir)) return;
    const matchKeys = new Set(
      [keepFolderName, ...candidateNames]
        .map((n) => this._normalizeLibraryKey(String(n || '').replace(/[-_](?:master|main|v?\d+(?:\.\d+)*)$/i, '')))
        .filter(Boolean)
    );
    if (matchKeys.size === 0) return;

    let entries;
    try {
      entries = fs.readdirSync(rootDir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith('.') || entry.name.startsWith('_')) continue;
      if (entry.name === keepFolderName) continue;
      const folderPath = path.join(rootDir, entry.name);
      const strippedFolder = entry.name.replace(/[-_](?:master|main|v?\d+(?:\.\d+)*)$/i, '');
      const folderKey = this._normalizeLibraryKey(entry.name);
      const strippedKey = this._normalizeLibraryKey(strippedFolder);
      const manifestMeta = this._readManifestMetadata(folderPath);
      const manifestKey = this._normalizeLibraryKey(manifestMeta.name);
      if (
        (folderKey && matchKeys.has(folderKey)) ||
        (strippedKey && matchKeys.has(strippedKey)) ||
        (manifestKey && matchKeys.has(manifestKey))
      ) {
        try {
          this._removeDirForceSync(folderPath);
        } catch {}
      }
    }
  }

  static _cleanMatchingLibDeps(projectDir, candidateNames = []) {
    if (!projectDir) return false;
    const iniPath = path.join(projectDir, 'platformio.ini');
    if (!fs.existsSync(iniPath)) return false;
    const cleanedNames = Array.from(new Set(candidateNames.map((n) => String(n || '').trim()).filter(Boolean)));
    if (cleanedNames.length === 0) return false;
    const normKeys = new Set(cleanedNames.map((n) => this._normalizeLibraryKey(n)).filter(Boolean));
    return this._removeMatchingLibDepsFromIni(iniPath, (depStr) => {
      const cleaned = String(depStr ?? '').replace(/(?:^|\s)[;#].*$/, '').trim();
      const leaf = cleaned.split('@')[0].trim().split('/').pop().replace(/\.git$/i, '');
      if (normKeys.has(this._normalizeLibraryKey(leaf))) return true;
      return cleanedNames.some((n) => this._depEntryMatches(cleaned, { name: n, packageSpec: n }));
    });
  }

  static _parseGitHubRepoUrl(rawUrl, explicitBranch = '') {
    let cleanUrl = String(rawUrl || '').trim().replace(/#.*$/, '');
    const explicit = String(explicitBranch || '').trim();

    if (!cleanUrl.includes('://') && !cleanUrl.startsWith('file:') && /^[^/\s]+\/[^/\s]+/.test(cleanUrl)) {
      cleanUrl = `https://github.com/${cleanUrl.replace(/^\/+|\/+$/g, '')}`;
    }

    try {
      const parsed = new URL(cleanUrl);
      const host = parsed.hostname.toLowerCase();
      if (host === 'github.com' || host === 'www.github.com') {
        const parts = parsed.pathname.split('/').filter(Boolean);
        if (parts.length >= 2) {
          const owner = decodeURIComponent(parts[0]);
          const repo = decodeURIComponent(parts[1]).replace(/\.git$/i, '');
          let derivedBranch = '';
          const mode = (parts[2] || '').toLowerCase();
          if (mode === 'tree' && parts.length > 3) {
            derivedBranch = decodeURIComponent(parts.slice(3).join('/'));
          } else if (mode === 'blob' && parts.length > 3) {
            derivedBranch = decodeURIComponent(parts[3]);
          } else if (mode === 'archive' && parts.length > 3) {
            const tail = parts.slice(3).join('/').replace(/^refs\/(?:heads|tags)\//i, '').replace(/\.zip$/i, '');
            if (tail) derivedBranch = decodeURIComponent(tail);
          }
          return {
            isGitHub: true,
            owner,
            repo,
            repoName: repo || 'github_library',
            cloneUrl: `https://github.com/${owner}/${repo}.git`,
            branch: explicit || derivedBranch,
            cleanUrl: `https://github.com/${owner}/${repo}`,
          };
        }
      }
    } catch {}

    const trimmedPath = cleanUrl.replace(/\/+$/, '');
    const lastSeg = trimmedPath.split('/').filter(Boolean).pop() || 'github_library';
    let repoName = lastSeg;
    try {
      repoName = decodeURIComponent(lastSeg);
    } catch {}
    repoName = repoName.replace(/\.git$/i, '').replace(/#.*$/, '') || 'github_library';

    return {
      isGitHub: false,
      owner: '',
      repo: repoName,
      repoName,
      cloneUrl: cleanUrl,
      branch: explicit,
      cleanUrl,
    };
  }

  /**
   * Installs a library from a .ZIP file into project lib/
   */
  static installZip({ projectDir, managedLibDir, zipFilePath }) {
    if (!fs.existsSync(zipFilePath)) {
      throw new Error(`ZIP archive not found: ${zipFilePath}`);
    }

    const primaryLibRoot = managedLibDir || (projectDir ? path.join(projectDir, 'lib') : '');
    if (!primaryLibRoot) {
      throw new Error('No library destination folder is configured.');
    }
    fs.mkdirSync(primaryLibRoot, { recursive: true });

    const zipBaseName = path
      .basename(zipFilePath, path.extname(zipFilePath))
      .replace(/[-_](?:master|main|v?\d+(?:\.\d+)*)$/i, '') || 'library';
    const tempExtract = path.join(primaryLibRoot, `_temp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
    fs.mkdirSync(tempExtract, { recursive: true });

    // Extract using built-in Windows tar or clean temp + PowerShell Expand-Archive
    try {
      execFileSync('tar', ['-xf', zipFilePath, '-C', tempExtract], { windowsHide: true, stdio: 'ignore' });
    } catch {
      try {
        this._removeDirForceSync(tempExtract);
        fs.mkdirSync(tempExtract, { recursive: true });
        const escapedZip = zipFilePath.replace(/'/g, "''");
        const escapedDest = tempExtract.replace(/'/g, "''");
        execFileSync(
          'powershell.exe',
          ['-NoProfile', '-Command', `Expand-Archive -Path '${escapedZip}' -DestinationPath '${escapedDest}' -Force`],
          { windowsHide: true, stdio: 'ignore' }
        );
      } catch (err) {
        try { this._removeDirForceSync(tempExtract); } catch {}
        throw new Error('Failed to extract ZIP archive: ' + err.message);
      }
    }

    // Locate unzipped library directory (ignoring macOS/Windows archive junk and non-code wrappers)
    const { sourceDir: finalSourceDir, folderHint } = this._unwrapExtractedArchiveRoot(tempExtract);
    const fallbackName = folderHint || zipBaseName;
    const {
      name: detectedName,
      version: libVersion,
      author: libAuthor,
      description: libDesc,
    } = this._readManifestMetadata(finalSourceDir, {
      fallbackName,
      fallbackAuthor: 'ZIP Library',
      fallbackDesc: `Imported from ${path.basename(zipFilePath)}`,
    });

    // Clean destination directory and remove stale differently-punctuated duplicates
    const safeFolderName = this._sanitizeLibraryFolderName(detectedName, zipBaseName);
    const candidateNames = [detectedName, safeFolderName, folderHint, zipBaseName];
    this._removeConflictingNormalizedFolders(primaryLibRoot, safeFolderName, candidateNames);
    const finalDestDir = this._resolveContainedFolder(primaryLibRoot, safeFolderName);
    if (fs.existsSync(finalDestDir)) {
      this._removeDirForceSync(finalDestDir);
    }

    // Move from temp to final destination
    fs.cpSync(finalSourceDir, finalDestDir, { recursive: true });
    try { this._removeDirForceSync(tempExtract); } catch {}

    if (projectDir && fs.existsSync(path.join(projectDir, 'platformio.ini'))) {
      const projectLibRoot = path.join(projectDir, 'lib');
      fs.mkdirSync(projectLibRoot, { recursive: true });
      this._removeConflictingNormalizedFolders(projectLibRoot, safeFolderName, candidateNames);
      const projectLibDest = this._resolveContainedFolder(projectLibRoot, safeFolderName);
      if (path.resolve(projectLibDest) !== path.resolve(finalDestDir)) {
        if (fs.existsSync(projectLibDest)) this._removeDirForceSync(projectLibDest);
        fs.cpSync(finalDestDir, projectLibDest, { recursive: true });
      }
      this._cleanMatchingLibDeps(projectDir, candidateNames);
      this._syncDeclaredDepsFromManaged({ libFolderPath: projectLibDest, projectDir, managedLibDir });
    }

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
  static async installGit({ projectDir, managedLibDir, repoUrl, branch }) {
    if (!repoUrl || !repoUrl.trim()) {
      throw new Error('GitHub repository URL is required.');
    }

    const parsed = this._parseGitHubRepoUrl(repoUrl, branch);
    const libDir = managedLibDir || (projectDir ? path.join(projectDir, 'lib') : '');
    if (!libDir) {
      throw new Error('No library destination folder is configured.');
    }
    fs.mkdirSync(libDir, { recursive: true });

    const tempCloneDir = path.join(libDir, `_git_temp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
    fs.mkdirSync(tempCloneDir, { recursive: true });
    let cloned = false;
    let gitErrorMsg = '';

    // Try git clone into temporary staging directory first so we inspect its manifest before naming
    try {
      const cloneArgs = ['clone', '--depth', '1'];
      if (parsed.branch) cloneArgs.push('-b', parsed.branch);
      cloneArgs.push(parsed.cloneUrl, tempCloneDir);
      execFileSync('git', cloneArgs, {
        windowsHide: true,
        encoding: 'utf8',
        stdio: 'pipe',
        timeout: 45000,
      });
      this._removeDirForceSync(path.join(tempCloneDir, '.git'));
      cloned = true;
    } catch (gitErr) {
      const stderrText = String(gitErr?.stderr || '').trim();
      gitErrorMsg = stderrText || gitErr?.message || String(gitErr);
      try { this._removeDirForceSync(tempCloneDir); } catch {}
    }

    if (!cloned) {
      if (!parsed.isGitHub) {
        throw new Error(`Failed to clone repository (${parsed.cloneUrl}): ${gitErrorMsg}`);
      }

      const candidateBranches = [];
      if (parsed.branch) {
        candidateBranches.push(parsed.branch);
      } else {
        try {
          const repoMetaBuf = await this._fetchBuffer(
            `https://api.github.com/repos/${parsed.owner}/${parsed.repo}`,
            { timeoutMs: 8000 }
          );
          const repoMeta = JSON.parse(repoMetaBuf.toString('utf8'));
          if (repoMeta?.default_branch) candidateBranches.push(String(repoMeta.default_branch));
        } catch {}
        candidateBranches.push('main', 'master');
      }

      const uniqueBranches = Array.from(new Set(candidateBranches.filter(Boolean)));
      const candidateZipUrls = [];
      for (const candidateBranch of uniqueBranches) {
        candidateZipUrls.push(
          `https://github.com/${parsed.owner}/${parsed.repo}/archive/refs/heads/${encodeURIComponent(candidateBranch)}.zip`,
          `https://github.com/${parsed.owner}/${parsed.repo}/archive/${encodeURIComponent(candidateBranch)}.zip`
        );
      }

      const tempZip = path.join(os.tmpdir(), `turbo-git-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.zip`);
      let archiveBuf = null;
      for (const zipUrl of candidateZipUrls) {
        try {
          archiveBuf = await this._fetchBuffer(zipUrl, { timeoutMs: 45000 });
          if (archiveBuf && archiveBuf.length > 0) break;
        } catch {
          archiveBuf = null;
        }
      }

      if (!archiveBuf) {
        throw new Error(`Failed to download library from GitHub (${parsed.cleanUrl}): ${gitErrorMsg || 'Archive not reachable'}`);
      }

      try {
        fs.writeFileSync(tempZip, archiveBuf);
        const zipRes = this.installZip({ projectDir, managedLibDir, zipFilePath: tempZip });
        return { ...zipRes, repoUrl: parsed.cleanUrl, source: 'github_zip' };
      } catch (extractErr) {
        throw new Error(`Failed to extract library from GitHub (${parsed.cleanUrl}): ${extractErr.message}`);
      } finally {
        try { if (fs.existsSync(tempZip)) fs.unlinkSync(tempZip); } catch {}
      }
    }

    const { sourceDir: finalSourceDir, folderHint } = this._unwrapExtractedArchiveRoot(tempCloneDir);
    const {
      name: libName,
      version: libVersion,
      author: libAuthor,
      description: libDesc,
    } = this._readManifestMetadata(finalSourceDir, {
      fallbackName: folderHint || parsed.repoName,
      fallbackAuthor: 'GitHub Author',
      fallbackDesc: `Installed from ${parsed.cleanUrl}`,
    });

    const safeFolderName = this._sanitizeLibraryFolderName(libName, parsed.repoName);
    const candidateNames = [libName, safeFolderName, folderHint, parsed.repoName];
    this._removeConflictingNormalizedFolders(libDir, safeFolderName, candidateNames);
    const targetDir = this._resolveContainedFolder(libDir, safeFolderName);
    if (fs.existsSync(targetDir)) {
      this._removeDirForceSync(targetDir);
    }

    fs.cpSync(finalSourceDir, targetDir, { recursive: true });
    try { this._removeDirForceSync(tempCloneDir); } catch {}

    if (projectDir && fs.existsSync(path.join(projectDir, 'platformio.ini'))) {
      const projectLibRoot = path.join(projectDir, 'lib');
      fs.mkdirSync(projectLibRoot, { recursive: true });
      this._removeConflictingNormalizedFolders(projectLibRoot, safeFolderName, candidateNames);
      const projectLibDest = this._resolveContainedFolder(projectLibRoot, safeFolderName);
      if (path.resolve(projectLibDest) !== path.resolve(targetDir)) {
        if (fs.existsSync(projectLibDest)) this._removeDirForceSync(projectLibDest);
        fs.cpSync(targetDir, projectLibDest, { recursive: true });
      }
      this._cleanMatchingLibDeps(projectDir, candidateNames);
      this._syncDeclaredDepsFromManaged({ libFolderPath: projectLibDest, projectDir, managedLibDir });
    }

    return {
      success: true,
      name: libName,
      folderName: safeFolderName,
      version: libVersion,
      author: libAuthor,
      description: libDesc,
      installedPath: targetDir,
      repoUrl: parsed.cleanUrl,
      source: 'github',
    };
  }

  static _compareVersionsDesc(a, b) {
    const pa = String(a || '0').replace(/^[^0-9]*/, '').split('.').map((n) => parseInt(n, 10) || 0);
    const pb = String(b || '0').replace(/^[^0-9]*/, '').split('.').map((n) => parseInt(n, 10) || 0);
    const len = Math.max(pa.length, pb.length);
    for (let i = 0; i < len; i += 1) {
      const diff = (pb[i] || 0) - (pa[i] || 0);
      if (diff !== 0) return diff;
    }
    return String(b || '').localeCompare(String(a || ''));
  }

  static _fetchBuffer(url, { timeoutMs = 20000, redirectsLeft = 5 } = {}) {
    return new Promise((resolve, reject) => {
      const req = https.get(
        url,
        {
          headers: {
            'User-Agent': 'Turbo-IDE/1.2.0',
            Accept: 'application/json, application/gzip, */*',
          },
        },
        (res) => {
          const status = res.statusCode || 0;
          if (status >= 300 && status < 400 && res.headers.location && redirectsLeft > 0) {
            res.resume();
            const nextUrl = new URL(res.headers.location, url).toString();
            resolve(this._fetchBuffer(nextUrl, { timeoutMs, redirectsLeft: redirectsLeft - 1 }));
            return;
          }
          if (status < 200 || status >= 300) {
            res.resume();
            reject(new Error(`HTTP ${status} fetching ${url}`));
            return;
          }
          const chunks = [];
          res.on('data', (chunk) => chunks.push(chunk));
          res.on('end', () => resolve(Buffer.concat(chunks)));
          res.on('error', reject);
        }
      );
      req.setTimeout(timeoutMs, () => req.destroy(new Error(`Request timed out for ${url}`)));
      req.on('error', reject);
    });
  }

  static groupArduinoIndexEntries(rawLibraries) {
    const grouped = new Map();
    for (const entry of Array.isArray(rawLibraries) ? rawLibraries : []) {
      if (!entry?.name || !entry?.version || !entry?.url) continue;
      const key = String(entry.name).trim().toLowerCase();
      let record = grouped.get(key);
      if (!record) {
        const cleanAuthor = String(entry.author || entry.maintainer || 'Arduino Community')
          .replace(/<[^>]*>/g, '')
          .trim() || 'Arduino Community';
        record = {
          id: 'ardreg_' + key.replace(/[^a-z0-9_]/g, '_'),
          name: String(entry.name).trim(),
          packageSpec: String(entry.name).trim(),
          author: cleanAuthor,
          description: String(entry.sentence || entry.paragraph || 'Arduino Library Registry package').trim(),
          homepage: entry.website || undefined,
          category: entry.category || 'Uncategorized',
          versionUrls: {},
          versions: [],
          registrySource: 'arduino_registry',
        };
        grouped.set(key, record);
      }
      if (!record.versionUrls[entry.version]) {
        record.versionUrls[entry.version] = entry.url;
        record.versions.push(entry.version);
      }
      // Prefer latest entry metadata for description/website
      if (this._compareVersionsDesc(entry.version, record.version || '0.0.0') <= 0) {
        record.version = entry.version;
        record.downloadUrl = entry.url;
        if (entry.sentence || entry.paragraph) {
          record.description = String(entry.sentence || entry.paragraph).trim();
        }
        if (entry.website) record.homepage = entry.website;
      }
    }

    const results = [];
    for (const record of grouped.values()) {
      record.versions.sort((a, b) => this._compareVersionsDesc(a, b));
      record.version = record.versions[0] || record.version || '1.0.0';
      record.downloadUrl = record.versionUrls[record.version] || record.downloadUrl;
      record.versions = record.versions.slice(0, 15);
      const trimmedUrls = {};
      for (const ver of record.versions) {
        trimmedUrls[ver] = record.versionUrls[ver];
      }
      record.versionUrls = trimmedUrls;
      results.push(record);
    }
    return results;
  }

  static async _loadArduinoRegistry({ cacheDir, forceRefresh = false } = {}) {
    const ttlMs = 12 * 60 * 60 * 1000;
    const now = Date.now();
    if (!forceRefresh && this._arduinoOnlineCache && now - this._arduinoOnlineCache.timestamp < ttlMs) {
      return this._arduinoOnlineCache.libraries;
    }

    const baseCacheDir = cacheDir || os.tmpdir();
    const cacheFile = path.join(baseCacheDir, 'turbo-arduino-library-index.v1.json');

    if (!forceRefresh && fs.existsSync(cacheFile)) {
      try {
        const stat = fs.statSync(cacheFile);
        if (now - stat.mtimeMs < ttlMs) {
          const cached = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
          if (Array.isArray(cached) && cached.length > 0) {
            this._arduinoOnlineCache = { timestamp: now, libraries: cached };
            return cached;
          }
        }
      } catch {}
    }

    const gzBuf = await this._fetchBuffer('https://downloads.arduino.cc/libraries/library_index.json.gz', {
      timeoutMs: 60000,
    });
    const jsonText = zlib.gunzipSync(gzBuf).toString('utf8');
    const parsed = JSON.parse(jsonText);
    const libraries = this.groupArduinoIndexEntries(parsed?.libraries || []);

    try {
      fs.mkdirSync(baseCacheDir, { recursive: true });
      fs.writeFileSync(cacheFile, JSON.stringify(libraries), 'utf8');
    } catch {}

    this._arduinoOnlineCache = { timestamp: now, libraries };
    return libraries;
  }

  static async searchArduinoRegistry({ query = '', limit = 25, cacheDir, forceRefresh = false } = {}) {
    const all = await this._loadArduinoRegistry({ cacheDir, forceRefresh });
    const q = String(query || '').trim().toLowerCase();
    if (!q) {
      const popular = new Set([
        'ArduinoJson',
        'PubSubClient',
        'Adafruit NeoPixel',
        'DHT sensor library',
        'Adafruit SSD1306',
        'FastLED',
        'LiquidCrystal I2C',
        'TFT_eSPI',
        'Bounce2',
        'Servo',
        'ArduinoMqttClient',
        'ESP32Servo',
        'AsyncTCP',
        'MPU6050',
        'TinyGPSPlus',
      ]);
      return all
        .filter((lib) => popular.has(lib.name))
        .slice(0, limit)
        .map((lib) => ({ ...lib, isInstalled: false }));
    }

    const tokens = q.split(/[\s_-]+/).filter(Boolean);
    const scored = [];
    for (const lib of all) {
      const nameLow = lib.name.toLowerCase();
      const authorLow = lib.author.toLowerCase();
      const descLow = lib.description.toLowerCase();
      const catLow = String(lib.category || '').toLowerCase();
      const combinedLow = `${nameLow} ${authorLow} ${catLow} ${descLow}`;
      const normName = nameLow.replace(/[\s_-]+/g, '');
      const normQuery = q.replace(/[\s_-]+/g, '');

      let score = 0;
      if (nameLow === q || normName === normQuery) score = 120;
      else if (nameLow.startsWith(q) || normName.startsWith(normQuery)) score = 85;
      else if (nameLow.includes(q) || normName.includes(normQuery)) score = 60;
      else if (tokens.length > 0 && tokens.every((t) => nameLow.includes(t))) score = 48;
      else if (tokens.length > 0 && tokens.every((t) => combinedLow.includes(t))) score = 24;
      else if (authorLow.includes(q) || catLow.includes(q)) score = 16;
      if (score > 0) scored.push({ lib, score });
    }
    scored.sort((a, b) => b.score - a.score || a.lib.name.localeCompare(b.lib.name));
    return scored.slice(0, limit).map(({ lib }) => ({ ...lib, isInstalled: false }));
  }

  static parsePlatformIOSearchResponse(payload) {
    const items = Array.isArray(payload?.items) ? payload.items : [];
    const results = [];
    for (const item of items) {
      if (!item?.name) continue;
      const owner = item.owner?.username || 'platformio';
      const name = String(item.name).trim();
      const versionName = item.version?.name ? String(item.version.name) : '1.0.0';
      const downloadUrl =
        item.version?.files?.find((f) => f && f.download_url)?.download_url || undefined;
      const slug = `${owner}_${name}`.toLowerCase().replace(/[^a-z0-9_]/g, '_');
      results.push({
        id: `pio_${slug}`,
        packageSpec: `${owner}/${name}`,
        name,
        author: owner,
        description: String(item.description || 'PlatformIO Registry Library').trim(),
        homepage:
          item.homepage ||
          item.repository?.url ||
          `https://registry.platformio.org/libraries/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`,
        version: versionName,
        versions: [versionName],
        downloadUrl,
        ...(downloadUrl ? { versionUrls: { [versionName]: downloadUrl } } : {}),
        stars: typeof item.stars_count === 'number' ? item.stars_count : undefined,
        headers: Array.isArray(item.headers) ? item.headers : undefined,
        keywords: Array.isArray(item.keywords) ? item.keywords : undefined,
        registrySource: 'platformio_registry',
        isInstalled: false,
      });
    }
    return results;
  }

  static async searchPlatformIORegistry({ query = '', limit = 25 } = {}) {
    const q = String(query || '').trim();
    const searchExpr = q ? `type:library ${q}` : 'type:library esp32';
    const url = `https://api.registry.platformio.org/v3/search?query=${encodeURIComponent(searchExpr)}&limit=${Math.min(50, Math.max(1, limit))}`;
    const buf = await this._fetchBuffer(url, { timeoutMs: 15000 });
    const parsed = JSON.parse(buf.toString('utf8'));
    return this.parsePlatformIOSearchResponse(parsed);
  }

  static async searchOnline({
    projectDir = '',
    query = '',
    source = 'all',
    limit = 25,
    cacheDir,
    managedLibDir = '',
    forceRefresh = false,
  } = {}) {
    const warnings = [];
    let arduinoResults = [];
    let pioResults = [];

    const wantArduino = source === 'all' || source === 'arduino_registry';
    const wantPio = source === 'all' || source === 'platformio_registry';
    const perSourceLimit = source === 'all' ? Math.max(12, Math.ceil(limit / 2) + 5) : limit;

    const tasks = [
      wantArduino
        ? this.searchArduinoRegistry({ query, limit: perSourceLimit, cacheDir, forceRefresh })
        : Promise.resolve([]),
      wantPio
        ? this.searchPlatformIORegistry({ query, limit: perSourceLimit })
        : Promise.resolve([]),
    ];

    const [ardRes, pioRes] = await Promise.allSettled(tasks);
    if (ardRes.status === 'fulfilled') {
      arduinoResults = ardRes.value;
    } else if (wantArduino) {
      warnings.push(`Arduino Registry: ${ardRes.reason?.message || 'unavailable'}`);
    }

    if (pioRes.status === 'fulfilled') {
      pioResults = pioRes.value;
    } else if (wantPio) {
      warnings.push(`PlatformIO Registry: ${pioRes.reason?.message || 'unavailable'}`);
    }

    const installed =
      (projectDir && fs.existsSync(projectDir)) || (managedLibDir && fs.existsSync(managedLibDir))
        ? this.getLibraries(projectDir, { cacheDir, managedLibDir })
        : [];
    const installedBySpec = new Map();
    const installedByName = new Map();
    for (const item of installed) {
      if (!item.isInstalled || item.hasInstalledFiles === false) continue;
      if (item.packageSpec) installedBySpec.set(item.packageSpec.toLowerCase(), item);
      installedByName.set(item.name.toLowerCase(), item);
    }

    const combined = [];
    const seen = new Set();
    const maxLen = Math.max(arduinoResults.length, pioResults.length);
    for (let i = 0; i < maxLen; i += 1) {
      for (const candidate of [pioResults[i], arduinoResults[i]]) {
        if (!candidate) continue;
        const dedupeKey = `${candidate.registrySource}:${(candidate.packageSpec || candidate.name).toLowerCase()}`;
        if (seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);

        const match =
          installedBySpec.get((candidate.packageSpec || '').toLowerCase()) ||
          installedByName.get(candidate.name.toLowerCase());
        if (match) {
          candidate.isInstalled = true;
          candidate.installedVersion = match.installedVersion || match.version;
          candidate.installedPath = match.installedPath;
          candidate.hasInstalledFiles = true;
          candidate.isConfigured = Boolean(match.isConfigured);
        }
        combined.push(candidate);
      }
    }

    const q = String(query || '').trim().toLowerCase();
    const scoreItem = (item) => {
      if (!q) return item.stars || 0;
      const nameLow = item.name.toLowerCase();
      const specLow = (item.packageSpec || '').toLowerCase();
      const normName = nameLow.replace(/[\s_-]+/g, '');
      const normQ = q.replace(/[\s_-]+/g, '');
      const tokens = q.split(/[\s_-]+/).filter(Boolean);
      let score = 0;
      if (nameLow === q || normName === normQ) score += 1000;
      else if (nameLow.startsWith(q) || normName.startsWith(normQ)) score += 700;
      else if (nameLow.includes(q) || normName.includes(normQ)) score += 450;
      else if (tokens.length > 0 && tokens.every((t) => nameLow.includes(t))) score += 320;
      else if (specLow.includes(q)) score += 200;
      else score += 60;
      return score * 1000 + Math.min(999, item.stars || 0);
    };

    if (q) {
      combined.sort((a, b) => scoreItem(b) - scoreItem(a) || a.name.localeCompare(b.name));
    }

    return {
      success: arduinoResults.length > 0 || pioResults.length > 0 || warnings.length === 0,
      libraries: combined.slice(0, limit * 2),
      arduinoCount: arduinoResults.length,
      platformioCount: pioResults.length,
      warnings,
    };
  }

  static _unwrapExtractedArchiveRoot(extractDir) {
    const ignoredJunk = new Set(['__macosx', '.ds_store', 'thumbs.db', 'desktop.ini']);
    let current = extractDir;
    let folderHint = '';

    for (let depth = 0; depth < 3; depth += 1) {
      let entries;
      try {
        entries = fs.readdirSync(current, { withFileTypes: true }).filter(
          (e) => !ignoredJunk.has(e.name.toLowerCase())
        );
      } catch {
        break;
      }

      const hasManifestOrHeaders = entries.some(
        (e) =>
          (e.isFile() && (/^(library\.properties|library\.json)$/i.test(e.name) || /\.(h|hpp|hh|c|cpp|cc|cxx)$/i.test(e.name))) ||
          (e.isDirectory() && /^(src|include)$/i.test(e.name))
      );
      if (hasManifestOrHeaders) break;

      const dirs = entries.filter((e) => e.isDirectory() && !e.name.startsWith('.'));
      if (dirs.length === 1) {
        const subDir = path.join(current, dirs[0].name);
        let subLooksLikeLibrary = false;
        try {
          const subEntries = fs.readdirSync(subDir, { withFileTypes: true }).filter(
            (e) => !ignoredJunk.has(e.name.toLowerCase())
          );
          const subDirs = subEntries.filter((e) => e.isDirectory() && !e.name.startsWith('.'));
          subLooksLikeLibrary =
            subEntries.some(
              (e) =>
                (e.isFile() && (/^(library\.properties|library\.json)$/i.test(e.name) || /\.(h|hpp|hh|c|cpp|cc|cxx)$/i.test(e.name))) ||
                (e.isDirectory() && /^(src|include)$/i.test(e.name))
            ) || subDirs.length === 1;
        } catch {}
        if (subLooksLikeLibrary || entries.filter((e) => e.isFile()).length === 0) {
          folderHint = dirs[0].name.replace(/[-_](?:master|main|v?\d+(?:\.\d+)*)$/i, '');
          current = subDir;
          continue;
        }
      }
      break;
    }

    return { sourceDir: current, folderHint };
  }

  static _syncDeclaredDepsFromManaged({ libFolderPath, projectDir, managedLibDir } = {}) {
    if (!libFolderPath || !projectDir || !managedLibDir || !fs.existsSync(managedLibDir)) return [];
    const targetPlatform = this._readProjectTargetPlatform(projectDir);
    const projectLibRoot = path.join(projectDir, 'lib');
    const managedIndex = this._indexLibraryFoldersForResolution(managedLibDir);
    const copied = [];
    const seen = new Set();
    const queue = [...this._readDeclaredDependencies(libFolderPath, { targetPlatform })];

    while (queue.length > 0) {
      const dep = queue.shift();
      const depName = dep?.name || dep?.packageSpec;
      if (!depName || this._isBuiltinFrameworkLibName(depName)) continue;
      const norm = this._normalizeLibraryKey(depName);
      if (!norm || seen.has(norm)) continue;
      seen.add(norm);

      const projIndex = this._indexLibraryFoldersForResolution(projectLibRoot);
      if (projIndex.byNormName.has(norm)) continue;

      const managedMatch = managedIndex.byNormName.get(norm);
      if (managedMatch) {
        try {
          const copyRes = this._copyLocalLibraryToProject(
            managedMatch.folderPath,
            projectLibRoot,
            managedMatch.libName
          );
          if (copyRes.copied) copied.push(copyRes.name);
          for (const nested of this._readDeclaredDependencies(copyRes.destDir, { targetPlatform })) {
            queue.push(nested);
          }
        } catch {}
      }
    }
    return copied;
  }

  static _installTarGzBuffer({ projectDir, managedLibDir, buffer, fallbackName }) {
    const libDir = managedLibDir || path.join(projectDir, 'lib');
    fs.mkdirSync(libDir, { recursive: true });
    const tempRoot = path.join(os.tmpdir(), `turbo-pio-lib-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
    const archivePath = path.join(tempRoot, 'library.tar.gz');
    const extractDir = path.join(tempRoot, 'extracted');
    fs.mkdirSync(extractDir, { recursive: true });

    try {
      fs.writeFileSync(archivePath, buffer);
      execFileSync('tar', ['-xzf', archivePath, '-C', extractDir], { windowsHide: true, stdio: 'ignore' });

      const { sourceDir, folderHint } = this._unwrapExtractedArchiveRoot(extractDir);

      let detectedName = folderHint || fallbackName || 'Library';
      const pioJson = path.join(sourceDir, 'library.json');
      const propsFile = path.join(sourceDir, 'library.properties');
      if (fs.existsSync(pioJson)) {
        try {
          const manifest = JSON.parse(fs.readFileSync(pioJson, 'utf8'));
          if (manifest.name) detectedName = String(manifest.name).trim();
        } catch {}
      } else if (fs.existsSync(propsFile)) {
        try {
          const props = fs.readFileSync(propsFile, 'utf8');
          const m = props.match(/^name=(.*)$/m);
          if (m && m[1].trim()) detectedName = m[1].trim();
        } catch {}
      }

      const safeFolderName = this._sanitizeLibraryFolderName(detectedName, fallbackName);
      const finalDestDir = this._resolveContainedFolder(libDir, safeFolderName);
      if (fs.existsSync(finalDestDir)) {
        fs.rmSync(finalDestDir, { recursive: true, force: true });
      }
      fs.cpSync(sourceDir, finalDestDir, { recursive: true });
      if (projectDir && fs.existsSync(path.join(projectDir, 'platformio.ini'))) {
        const projectLibRoot = path.join(projectDir, 'lib');
        const projectLibDest = this._resolveContainedFolder(projectLibRoot, safeFolderName);
        if (path.resolve(projectLibDest) !== path.resolve(finalDestDir)) {
          fs.mkdirSync(projectLibRoot, { recursive: true });
          if (fs.existsSync(projectLibDest)) fs.rmSync(projectLibDest, { recursive: true, force: true });
          fs.cpSync(finalDestDir, projectLibDest, { recursive: true });
        }
        this._syncDeclaredDepsFromManaged({ libFolderPath: projectLibDest, projectDir, managedLibDir });
      }
      return { name: detectedName, installedPath: finalDestDir };
    } finally {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    }
  }

  static async getVersions({ packageSpec, name, cacheDir } = {}) {
    const versionUrls = {};
    const versionsSet = new Set();
    const cleanSpec = String(packageSpec || '').split('@')[0].trim();
    const specLeaf = cleanSpec.split('/').pop()?.trim() || '';

    // 1. Check Arduino Library Registry (exact match first, then normalized name match)
    try {
      const targetName = String(name || specLeaf || cleanSpec || '').trim().toLowerCase();
      const targetNorm = this._normalizeLibraryKey(targetName);
      const specLeafNorm = this._normalizeLibraryKey(specLeaf);
      const ownerLow = cleanSpec.includes('/') ? cleanSpec.split('/')[0].trim().toLowerCase() : '';
      if (targetName) {
        const ardAll = await this._loadArduinoRegistry({ cacheDir });
        const exact =
          ardAll.find((a) => a.name.toLowerCase() === targetName) ||
          (specLeaf ? ardAll.find((a) => a.name.toLowerCase() === specLeaf.toLowerCase()) : null) ||
          (ownerLow
            ? ardAll.find(
                (a) =>
                  (this._normalizeLibraryKey(a.name) === targetNorm ||
                    (specLeafNorm && this._normalizeLibraryKey(a.name) === specLeafNorm)) &&
                  String(a.downloadUrl || '').toLowerCase().includes(`/${ownerLow}/`)
              )
            : null) ||
          ardAll.find((a) => this._normalizeLibraryKey(a.name) === targetNorm) ||
          (specLeafNorm ? ardAll.find((a) => this._normalizeLibraryKey(a.name) === specLeafNorm) : null);
        if (exact) {
          for (const ver of exact.versions || []) {
            versionsSet.add(ver);
            if (exact.versionUrls?.[ver]) versionUrls[ver] = exact.versionUrls[ver];
          }
        }
      }
    } catch {}

    // 2. Check PlatformIO Registry package details (full historical versions)
    try {
      let owner = '';
      let pkgName = '';
      if (cleanSpec && cleanSpec.includes('/') && !cleanSpec.startsWith('builtin/')) {
        [owner, pkgName] = cleanSpec.split('/');
      } else if (name || specLeaf || cleanSpec) {
        const matches = await this.searchPlatformIORegistry({ query: name || specLeaf || cleanSpec, limit: 5 });
        const match =
          matches.find((m) => m.name.toLowerCase() === String(name || specLeaf || cleanSpec).toLowerCase()) || matches[0];
        if (match?.packageSpec?.includes('/')) {
          [owner, pkgName] = match.packageSpec.split('/');
        }
      }

      if (owner && pkgName) {
        const pkgUrl = `https://api.registry.platformio.org/v3/packages/${encodeURIComponent(owner)}/library/${encodeURIComponent(pkgName)}`;
        const buf = await this._fetchBuffer(pkgUrl, { timeoutMs: 12000 });
        const pkg = JSON.parse(buf.toString('utf8'));
        for (const verObj of Array.isArray(pkg?.versions) ? pkg.versions : []) {
          if (!verObj?.name) continue;
          const verStr = String(verObj.name);
          versionsSet.add(verStr);
          const dl = verObj.files?.find((f) => f?.download_url)?.download_url;
          if (dl && !versionUrls[verStr]) {
            versionUrls[verStr] = dl;
          }
        }
      }
    } catch {}

    const versions = Array.from(versionsSet)
      .sort((a, b) => this._compareVersionsDesc(a, b))
      .slice(0, 30);
    return { success: true, versions, versionUrls };
  }

  static async installOnline({
    projectDir,
    managedLibDir,
    libId,
    name,
    packageSpec,
    itemVersion,
    version,
    downloadUrl,
    versionUrls,
    registrySource,
    installedPath: previousInstalledPath,
    cacheDir,
  } = {}) {
    const hasProjectIni = Boolean(projectDir && fs.existsSync(path.join(projectDir, 'platformio.ini')));
    const targetLibRoot = managedLibDir || (projectDir ? path.join(projectDir, 'lib') : '');
    if (!targetLibRoot && !hasProjectIni) {
      throw new Error('No managed library folder or workspace directory is available.');
    }

    const requestedLabel = name || packageSpec || libId || 'library';
    let resolvedUrl =
      version && versionUrls && typeof versionUrls === 'object' ? versionUrls[version] : undefined;

    if (!resolvedUrl && downloadUrl) {
      // The caller-supplied downloadUrl belongs to the registry item's own version; never
      // reuse it when a different version was explicitly requested.
      if (!version || !itemVersion || String(itemVersion) === String(version)) {
        resolvedUrl = downloadUrl;
      }
    }

    // Resolve archive URL for the exact requested version if not supplied by caller
    if (!resolvedUrl && (name || packageSpec)) {
      try {
        const resolvedVersions = await this.getVersions({ packageSpec, name, cacheDir });
        if (version) {
          resolvedUrl = resolvedVersions.versionUrls?.[version];
        } else if (resolvedVersions.versions?.length > 0) {
          resolvedUrl = resolvedVersions.versionUrls?.[resolvedVersions.versions[0]];
        }
      } catch {}
    }

    if (!resolvedUrl) {
      throw new Error(
        version
          ? `No downloadable archive found for ${requestedLabel} v${version}.`
          : `No downloadable archive found for ${requestedLabel}.`
      );
    }

    // Download first so failed requests never delete an existing install or edit platformio.ini.
    let archiveBuf;
    try {
      archiveBuf = await this._fetchBuffer(resolvedUrl, { timeoutMs: 60000 });
    } catch (fetchErr) {
      // Fallback: if a PlatformIO CDN URL is blocked/unavailable (e.g. HTTP 403), try Arduino Registry mirror
      let fallbackUrl = '';
      if (/piolabs\.com|platformio\.org/i.test(resolvedUrl) && (name || packageSpec)) {
        try {
          const cleanLeaf = String(packageSpec || '').split('@')[0].split('/').pop().trim();
          const ardMatches = await this.searchArduinoRegistry({
            query: name || cleanLeaf,
            limit: 10,
            cacheDir,
          });
          const targetNorm = this._normalizeLibraryKey(name || cleanLeaf);
          const ownerLow = String(packageSpec || '').includes('/')
            ? String(packageSpec).split('/')[0].trim().toLowerCase()
            : '';
          const ardMatch =
            (ownerLow &&
              ardMatches.find(
                (m) =>
                  this._normalizeLibraryKey(m.name) === targetNorm &&
                  String(m.downloadUrl || '').toLowerCase().includes(`/${ownerLow}/`)
              )) ||
            ardMatches.find((m) => this._normalizeLibraryKey(m.name) === targetNorm);
          if (ardMatch) {
            fallbackUrl =
              (version && ardMatch.versionUrls?.[version]) ||
              (!version ? ardMatch.downloadUrl : '');
          }
        } catch {}
      }
      if (!fallbackUrl || fallbackUrl === resolvedUrl) {
        throw fetchErr;
      }
      resolvedUrl = fallbackUrl;
      archiveBuf = await this._fetchBuffer(resolvedUrl, { timeoutMs: 60000 });
    }

    let installedPath;
    if (/\.tar\.gz($|\?)|\.tgz($|\?)/i.test(resolvedUrl)) {
      const tarRes = this._installTarGzBuffer({
        projectDir,
        managedLibDir,
        buffer: archiveBuf,
        fallbackName: name || packageSpec?.split('/').pop(),
      });
      installedPath = tarRes.installedPath;
    } else {
      const tempZip = path.join(
        os.tmpdir(),
        `turbo-ard-lib-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.zip`
      );
      try {
        fs.writeFileSync(tempZip, archiveBuf);
        const zipRes = this.installZip({ projectDir, managedLibDir, zipFilePath: tempZip });
        installedPath = zipRes.installedPath;
      } finally {
        fs.rmSync(tempZip, { force: true });
      }
    }

    if (!installedPath) {
      throw new Error(`Failed to install ${requestedLabel}: archive did not contain a library.`);
    }

    const installedFolderName = path.basename(installedPath);
    const projectLibCopy = projectDir ? path.join(projectDir, 'lib', installedFolderName) : '';
    const hasLocalProjectLib = Boolean(
      projectLibCopy &&
        fs.existsSync(projectLibCopy) &&
        fs.statSync(projectLibCopy).isDirectory()
    );

    // If the library files are already present in project/lib/, avoid leaving a lib_deps
    // registry spec in platformio.ini (which can make PlatformIO fail with UnknownPackageError
    // on Arduino registry names or offline builds).
    let iniResult;
    if (hasProjectIni && hasLocalProjectLib) {
      const iniPath = path.join(projectDir, 'platformio.ini');
      this._removeMatchingLibDepsFromIni(iniPath, (depStr) =>
        this._depEntryMatches(String(depStr ?? '').replace(/(?:^|\s)[;#].*$/, '').trim(), {
          libId,
          packageSpec: packageSpec || name,
          name: name || installedFolderName,
        })
      );
      iniResult = {
        success: true,
        libId,
        packageSpec: packageSpec || name,
        version,
        platformioIni: iniPath,
      };
    } else if (hasProjectIni) {
      iniResult = this.install({ projectDir, libId, packageSpec: packageSpec || name, name, version });
    } else {
      iniResult = { success: true, libId, packageSpec: packageSpec || name, version };
    }

    // Remove any previous installation copy only after the replacement succeeded.
    const allowedCleanupRoots = [
      managedLibDir ? path.resolve(managedLibDir) : '',
      projectDir ? path.resolve(path.join(projectDir, 'lib')) : '',
    ].filter(Boolean);
    if (previousInstalledPath && fs.existsSync(previousInstalledPath)) {
      const resolvedPrev = path.resolve(previousInstalledPath);
      const resolvedNew = path.resolve(installedPath);
      const inAllowedRoot = allowedCleanupRoots.some((root) => resolvedPrev.startsWith(root + path.sep));
      if (inAllowedRoot && resolvedPrev !== resolvedNew) {
        try {
          fs.rmSync(resolvedPrev, { recursive: true, force: true });
        } catch {}
      }
    }

    return {
      ...iniResult,
      installedPath,
      installedName: path.basename(installedPath),
      downloadUrl: resolvedUrl,
      onlineInstalled: true,
      ...(registrySource ? { registrySource } : {}),
    };
  }

  static _indexLibraryFoldersForResolution(rootDir) {
    const byHeader = new Map();
    const byNormName = new Map();
    if (!rootDir || !fs.existsSync(rootDir)) return { byHeader, byNormName };

    let entries;
    try {
      entries = fs.readdirSync(rootDir, { withFileTypes: true });
    } catch {
      return { byHeader, byNormName };
    }

    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith('.') || entry.name.startsWith('_temp_')) continue;
      const folderPath = path.join(rootDir, entry.name);
      let libName = entry.name;
      const propsFile = path.join(folderPath, 'library.properties');
      const pioJsonFile = path.join(folderPath, 'library.json');
      const declaredHeaders = [];

      if (fs.existsSync(propsFile)) {
        try {
          const props = fs.readFileSync(propsFile, 'utf8');
          const m = props.match(/^name=(.*)$/m);
          if (m && m[1].trim()) libName = m[1].trim();
          const incM = props.match(/^includes=(.*)$/m);
          if (incM) {
            declaredHeaders.push(...incM[1].split(',').map((s) => s.trim()).filter(Boolean));
          }
        } catch {}
      } else if (fs.existsSync(pioJsonFile)) {
        try {
          const manifest = JSON.parse(fs.readFileSync(pioJsonFile, 'utf8'));
          if (manifest.name) libName = String(manifest.name).trim();
        } catch {}
      }

      const info = { folderName: entry.name, libName, folderPath };
      for (const candidateName of [entry.name, libName]) {
        const key = this._normalizeLibraryKey(candidateName);
        if (key && !byNormName.has(key)) byNormName.set(key, info);
      }
      for (const hdr of declaredHeaders) {
        byHeader.set(hdr.toLowerCase(), info);
      }
      const skippedScanDirs = new Set(['examples', 'example', 'test', 'tests', 'extras', 'extra', 'docs', 'doc', '.git', 'node_modules']);
      const indexHeaderTree = (baseDir, relPrefix = '', depth = 0) => {
        if (!baseDir || depth > 4 || !fs.existsSync(baseDir)) return;
        let subEntries;
        try {
          subEntries = fs.readdirSync(baseDir, { withFileTypes: true });
        } catch {
          return;
        }
        for (const sub of subEntries) {
          const full = path.join(baseDir, sub.name);
          const rel = relPrefix ? `${relPrefix}/${sub.name}` : sub.name;
          if (sub.isFile() && /\.(h|hpp|hh)$/i.test(sub.name)) {
            byHeader.set(sub.name.toLowerCase(), info);
            if (relPrefix) byHeader.set(rel.toLowerCase(), info);
          } else if (sub.isDirectory() && !sub.name.startsWith('.') && !skippedScanDirs.has(sub.name.toLowerCase())) {
            indexHeaderTree(full, rel, depth + 1);
          }
        }
      };

      try {
        for (const rootEntry of fs.readdirSync(folderPath, { withFileTypes: true })) {
          if (rootEntry.isFile() && /\.(h|hpp|hh)$/i.test(rootEntry.name)) {
            byHeader.set(rootEntry.name.toLowerCase(), info);
          }
        }
      } catch {}
      indexHeaderTree(path.join(folderPath, 'src'));
      indexHeaderTree(path.join(folderPath, 'include'));
    }
    return { byHeader, byNormName };
  }

  static _copyLocalLibraryToProject(srcDir, projectLibRoot, preferredName) {
    const safeName = this._sanitizeLibraryFolderName(preferredName || path.basename(srcDir), 'Library');
    const destDir = this._resolveContainedFolder(projectLibRoot, safeName);
    if (fs.existsSync(destDir)) return { name: safeName, destDir, copied: false };

    const ignoredTop = new Set(['examples', 'example', 'test', 'tests']);
    const ignoredAny = new Set(['.pio', 'node_modules', '.git']);
    const copyTree = (src, dst, depth) => {
      fs.mkdirSync(dst, { recursive: true });
      for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
        const low = entry.name.toLowerCase();
        if (entry.name.startsWith('.') || ignoredAny.has(low)) continue;
        if (depth === 0 && ignoredTop.has(low)) continue;
        const cSrc = path.join(src, entry.name);
        const cDst = path.join(dst, entry.name);
        if (entry.isDirectory()) {
          if (fs.existsSync(path.join(cSrc, 'platformio.ini'))) continue;
          copyTree(cSrc, cDst, depth + 1);
        } else if (entry.isFile()) {
          fs.copyFileSync(cSrc, cDst);
        }
      }
    };
    copyTree(srcDir, destDir, 0);
    return { name: safeName, destDir, copied: true };
  }

  static _isBuiltinFrameworkLibName(nameOrSpec) {
    const clean = String(nameOrSpec || '').split('@')[0].split('/').pop().trim();
    const norm = this._normalizeLibraryKey(clean);
    if (!norm) return true;
    const builtins = new Set([
      'arduino',
      'wire',
      'spi',
      'wifi',
      'wificlient',
      'wificlientsecure',
      'wifiserver',
      'wifiudp',
      'wifimulti',
      'network',
      'networkclientsecure',
      'ethernet',
      'httpclient',
      'webserver',
      'esp8266webserver',
      'esp8266wifi',
      'esp8266httpupdate',
      'esp8266mdns',
      'espmdns',
      'esphostedota',
      'espvideo',
      'espi2s',
      'espsr',
      'esp32p4',
      'ethernetrmii',
      'dnsserver',
      'arduinoota',
      'asyncudp',
      'preferences',
      'eeprom',
      'fs',
      'spiffs',
      'littlefs',
      'ffat',
      'sd',
      'sdmmc',
      'update',
      'ticker',
      'hash',
      'bluetoothserial',
      'ble',
      'esp32blearduino',
      'usb',
      'usbhid',
      'usbcdc',
      'freertos',
      'espnow',
      'insights',
      'matter',
      'rainmaker',
      'zigbee',
      'ppp',
      'openthread',
      'initializerlist',
      'vector',
      'string',
      'map',
      'set',
      'unorderedmap',
      'algorithm',
      'functional',
      'memory',
      'sstream',
      'iostream',
      'cstdint',
      'cstdio',
      'cstdlib',
      'cstring',
      'cmath',
      'stdint',
      'stdlib',
      'stdio',
      'time',
      'math',
      'pgmspace',
    ]);
    return builtins.has(norm);
  }

  static _depMatchesTargetPlatform(platformsField, targetPlatform) {
    if (!targetPlatform || !platformsField) return true;
    const list = (Array.isArray(platformsField) ? platformsField : [platformsField])
      .flatMap((p) => String(p || '').split(','))
      .map((p) => p.trim().toLowerCase())
      .filter(Boolean);
    if (list.length === 0 || list.includes('*')) return true;
    const targetLow = String(targetPlatform).trim().toLowerCase();
    return list.some((p) => p === targetLow || targetLow.startsWith(p) || p.startsWith(targetLow));
  }

  static _readProjectTargetPlatform(projectDir) {
    try {
      const iniPath = path.join(projectDir, 'platformio.ini');
      if (!fs.existsSync(iniPath)) return '';
      const ini = fs.readFileSync(iniPath, 'utf8');
      const m = ini.match(/^\s*platform\s*=\s*([^\r\n;@]+)/im);
      const raw = m?.[1]?.trim().toLowerCase() || '';
      if (raw.includes('espressif32') || raw.includes('pioarduino')) return 'espressif32';
      return raw;
    } catch {
      return '';
    }
  }

  static _readDeclaredDependencies(libFolderPath, { targetPlatform = '' } = {}) {
    const deps = [];
    if (!libFolderPath || !fs.existsSync(libFolderPath)) return deps;

    const pushDep = (entry) => {
      const checkName = entry.name || entry.packageSpec;
      if (!checkName || this._isBuiltinFrameworkLibName(checkName)) return;
      deps.push(entry);
    };

    const propsFile = path.join(libFolderPath, 'library.properties');
    if (fs.existsSync(propsFile)) {
      try {
        const props = fs.readFileSync(propsFile, 'utf8');
        const m = props.match(/^depends=(.*)$/m);
        if (m && m[1].trim()) {
          for (const raw of m[1].split(',')) {
            const clean = raw.replace(/\([^)]*\)/g, '').trim();
            if (clean) pushDep({ name: clean });
          }
        }
      } catch {}
    }

    const pioJsonFile = path.join(libFolderPath, 'library.json');
    if (fs.existsSync(pioJsonFile)) {
      try {
        const manifest = JSON.parse(fs.readFileSync(pioJsonFile, 'utf8'));
        const rawDeps = manifest.dependencies;
        if (Array.isArray(rawDeps)) {
          for (const d of rawDeps) {
            if (typeof d === 'string' && d.trim()) {
              pushDep({ packageSpec: d.trim(), name: d.split('@')[0].split('/').pop().trim() });
            } else if (d && typeof d === 'object' && d.name) {
              if (!this._depMatchesTargetPlatform(d.platforms, targetPlatform)) continue;
              if (d.owner && !String(d.name).includes('/')) {
                pushDep({ packageSpec: `${d.owner}/${d.name}`, name: d.name });
              } else {
                pushDep({ packageSpec: String(d.name), name: String(d.name).split('/').pop() });
              }
            }
          }
        } else if (rawDeps && typeof rawDeps === 'object') {
          for (const [depName, depVer] of Object.entries(rawDeps)) {
            const spec = depVer && depVer !== '*' ? `${depName} @ ${depVer}` : depName;
            pushDep({ packageSpec: spec, name: depName.split('/').pop() });
          }
        }
      } catch {}
    }
    return deps;
  }

  /**
   * Resolves and installs all sketch dependencies (known registry packages, unknown third-party
   * headers, and transitive library dependencies) directly into `<projectDir>/lib/` so converted
   * projects compile reliably without failing on PlatformIO registry specs.
   */
  static async resolveAndInstallSketchDependencies({
    projectDir,
    managedLibDir,
    cacheDir,
    packageSpecs = [],
    unknownHeaders = [],
    builtinHeaders = new Set(),
    targetPlatform = '',
    onLog = () => {},
  } = {}) {
    if (!projectDir || !fs.existsSync(projectDir)) {
      return { installed: [], copied: [], failed: [], clearedIniSpecs: [] };
    }

    const resolvedPlatform = targetPlatform || this._readProjectTargetPlatform(projectDir);
    const projectLibRoot = path.join(projectDir, 'lib');
    fs.mkdirSync(projectLibRoot, { recursive: true });

    const installed = [];
    const copied = [];
    const failed = [];
    const clearedIniSpecs = [];
    const processedKeys = new Set();

    const queue = [];
    for (const spec of packageSpecs || []) {
      const clean = String(spec || '').split('@')[0].trim();
      const leaf = clean.split('/').pop()?.trim() || clean;
      if (leaf) {
        queue.push({ rawSpec: spec, packageSpec: clean, name: leaf, headerHint: '', depth: 0 });
      }
    }
    for (const hdr of unknownHeaders || []) {
      const cleanHdr = String(hdr || '').trim();
      if (!cleanHdr || builtinHeaders.has(cleanHdr.toLowerCase())) continue;
      const stem = path.basename(cleanHdr).replace(/\.(h|hpp|hh)$/i, '');
      queue.push({ rawSpec: '', packageSpec: '', name: stem, headerHint: cleanHdr, depth: 0 });
    }
    try {
      for (const entry of fs.readdirSync(projectLibRoot, { withFileTypes: true })) {
        if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
        for (const dep of this._readDeclaredDependencies(path.join(projectLibRoot, entry.name), { targetPlatform: resolvedPlatform })) {
          queue.push({ ...dep, rawSpec: '', headerHint: '', depth: 1 });
        }
      }
    } catch {}

    const tryInstallOnlineCandidate = async (item) => {
      const cleanSpec = String(item.packageSpec || '').split('@')[0].trim();
      const leafName = cleanSpec ? cleanSpec.split('/').pop().trim() : item.name;

      // 1. Try direct install by owner/name (or name) without brittle pinned alpha constraints
      if (cleanSpec || leafName) {
        try {
          return await this.installOnline({
            projectDir,
            managedLibDir,
            packageSpec: cleanSpec || leafName,
            name: leafName,
            cacheDir,
          });
        } catch {
          // Fall back to online search below
        }
      }

      // 2. Search both Arduino & PlatformIO registries using normalized query variants
      const rawQueries = [];
      if (item.headerHint) {
        const stem = path.basename(item.headerHint).replace(/\.(h|hpp|hh)$/i, '');
        rawQueries.push(stem.replace(/[_-]+/g, ' '), stem);
      }
      if (leafName) rawQueries.push(leafName.replace(/[_-]+/g, ' '), leafName);
      const queries = Array.from(new Set(rawQueries.map((q) => q.trim()).filter((q) => q.length >= 2)));

      const targetHeaderLow = (item.headerHint || '').toLowerCase();
      const targetHeaderStemNorm = this._normalizeLibraryKey(
        targetHeaderLow.replace(/\.(h|hpp|hh)$/i, '')
      );
      const targetNameNorm = this._normalizeLibraryKey(leafName);

      const candidateMap = new Map();
      for (const q of queries.slice(0, 2)) {
        try {
          const res = await this.searchOnline({
            projectDir,
            managedLibDir,
            query: q,
            limit: 12,
            cacheDir,
          });
          for (const cand of res.libraries || []) {
            const key = `${cand.registrySource}:${cand.packageSpec || cand.name}`;
            if (!candidateMap.has(key)) candidateMap.set(key, cand);
          }
          if (candidateMap.size > 0 && targetHeaderLow) {
            const hasExactHdr = Array.from(candidateMap.values()).some((c) =>
              Array.isArray(c.headers) && c.headers.some((h) => String(h).toLowerCase() === targetHeaderLow)
            );
            if (hasExactHdr) break;
          }
        } catch {}
      }

      const scored = Array.from(candidateMap.values())
        .map((cand) => {
          let score = 0;
          const candNorm = this._normalizeLibraryKey(cand.name);
          const headers = Array.isArray(cand.headers) ? cand.headers.map((h) => String(h).toLowerCase()) : [];
          if (targetHeaderLow && headers.includes(targetHeaderLow)) score += 5000;
          if (targetNameNorm && candNorm === targetNameNorm) score += 2000;
          else if (targetHeaderStemNorm && candNorm === targetHeaderStemNorm) score += 1800;
          else if (targetNameNorm.length >= 6 && (candNorm.includes(targetNameNorm) || targetNameNorm.includes(candNorm))) score += 600;
          else if (targetHeaderStemNorm.length >= 6 && (candNorm.includes(targetHeaderStemNorm) || targetHeaderStemNorm.includes(candNorm))) score += 500;
          if (cand.registrySource === 'arduino_registry') score += 150;
          score += Math.min(400, cand.stars || 0);
          return { cand, score };
        })
        .filter((entry) => entry.score >= 500)
        .sort((a, b) => b.score - a.score);

      for (const { cand } of scored.slice(0, 6)) {
        try {
          return await this.installOnline({
            projectDir,
            managedLibDir,
            packageSpec: cand.packageSpec || cand.name,
            name: cand.name,
            itemVersion: cand.version,
            version: cand.version,
            downloadUrl: cand.downloadUrl,
            versionUrls: cand.versionUrls,
            registrySource: cand.registrySource,
            cacheDir,
          });
        } catch {}
      }
      return null;
    };

    while (queue.length > 0) {
      const item = queue.shift();
      if (this._isBuiltinFrameworkLibName(item.name || item.packageSpec)) {
        if (item.rawSpec) clearedIniSpecs.push(item.rawSpec);
        continue;
      }
      const dedupeKey = this._normalizeLibraryKey(item.headerHint || item.name || item.packageSpec);
      if (!dedupeKey || processedKeys.has(dedupeKey)) continue;
      processedKeys.add(dedupeKey);

      const projIndex = this._indexLibraryFoldersForResolution(projectLibRoot);
      const headerLow = (item.headerHint || '').toLowerCase();
      const nameKey = this._normalizeLibraryKey(item.name);

      let localMatch =
        (headerLow && projIndex.byHeader.get(headerLow)) ||
        (nameKey && projIndex.byNormName.get(nameKey));

      if (localMatch) {
        if (item.rawSpec) clearedIniSpecs.push(item.rawSpec);
        if (item.depth < 3) {
          for (const dep of this._readDeclaredDependencies(localMatch.folderPath, { targetPlatform: resolvedPlatform })) {
            queue.push({ ...dep, rawSpec: '', headerHint: '', depth: item.depth + 1 });
          }
        }
        continue;
      }

      // Check managed Turbo IDE libraries (offline copy into project/lib/)
      if (managedLibDir && fs.existsSync(managedLibDir)) {
        const managedIndex = this._indexLibraryFoldersForResolution(managedLibDir);
        const managedMatch =
          (headerLow && managedIndex.byHeader.get(headerLow)) ||
          (nameKey && managedIndex.byNormName.get(nameKey));
        if (managedMatch) {
          const copyRes = this._copyLocalLibraryToProject(
            managedMatch.folderPath,
            projectLibRoot,
            managedMatch.libName
          );
          if (copyRes.copied) {
            copied.push(copyRes.name);
            onLog(`[InoConverter] Copied "${copyRes.name}" from managed libraries into project lib/`);
          }
          if (item.rawSpec) clearedIniSpecs.push(item.rawSpec);
          if (item.depth < 3) {
            for (const dep of this._readDeclaredDependencies(copyRes.destDir, { targetPlatform: resolvedPlatform })) {
              queue.push({ ...dep, rawSpec: '', headerHint: '', depth: item.depth + 1 });
            }
          }
          continue;
        }
      }

      // Download & install into project/lib/ + managedLibDir
      onLog(`[InoConverter] Installing "${item.name || item.headerHint}" into project lib/...`);
      const onlineRes = await tryInstallOnlineCandidate(item);
      if (onlineRes?.installedPath) {
        const folderName = onlineRes.installedName || path.basename(onlineRes.installedPath);
        const projectCopy = path.join(projectLibRoot, folderName);
        installed.push(folderName);
        if (item.rawSpec) clearedIniSpecs.push(item.rawSpec);
        clearedIniSpecs.push(folderName);
        onLog(`[InoConverter] Installed "${folderName}" into project lib/`);

        const inspectDir = fs.existsSync(projectCopy) ? projectCopy : onlineRes.installedPath;
        if (item.depth < 3) {
          for (const dep of this._readDeclaredDependencies(inspectDir, { targetPlatform: resolvedPlatform })) {
            queue.push({ ...dep, rawSpec: '', headerHint: '', depth: item.depth + 1 });
          }
        }
      } else {
        failed.push(item.headerHint || item.name || item.packageSpec);
      }
    }

    // Remove lib_deps entries from platformio.ini once the library files exist locally in project/lib/
    // so neither TurboEngine nor PlatformIO tries to re-resolve them from the registry.
    const iniPath = path.join(projectDir, 'platformio.ini');
    if (clearedIniSpecs.length > 0 && fs.existsSync(iniPath)) {
      const clearSet = new Set(clearedIniSpecs.map((s) => this._normalizeLibraryKey(String(s).split('@')[0].split('/').pop())));
      this._removeMatchingLibDepsFromIni(iniPath, (depStr) => {
        const clean = String(depStr ?? '').replace(/(?:^|\s)[;#].*$/, '').trim();
        const leaf = clean.split('@')[0].trim().split('/').pop();
        return clearSet.has(this._normalizeLibraryKey(leaf)) || clearedIniSpecs.some((spec) => this._depEntryMatches(clean, { packageSpec: spec, name: spec }));
      });
    }

    return {
      installed: Array.from(new Set(installed)),
      copied: Array.from(new Set(copied)),
      failed: Array.from(new Set(failed)),
      clearedIniSpecs,
    };
  }
}

module.exports = LibraryService;
