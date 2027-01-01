const fs = require('fs');
const path = require('path');

/**
 * Exact per-board defaults derived from the PlatformIO board definitions
 * (platforms/espressif32/boards/*.json and framework boards.txt menus).
 * Keep in sync with ESP32_BOARD_TOOL_DEFAULTS in src/constants/esp32Tools.ts.
 */
const BOARD_TOOL_DEFAULTS = {
  esp32dev: {
    uploadSpeed: 460800,
    uploadProtocol: 'esptool',
    cpuFreq: '240MHz (WiFi/BT)',
    coreDebugLevel: 'None',
    eventsRunOn: 'Core 1',
    arduinoRunsOn: 'Core 1',
    flashFreq: '40MHz',
    flashMode: 'DIO',
    flashSize: '4MB (32Mb)',
    eraseAllFlash: 'Disabled',
    partitionScheme: 'Default 4MB with spiffs (1.2MB APP/1.5MB SPIFFS)',
    psram: 'Disabled',
    jtagAdapter: 'Disabled',
    zigbeeMode: 'Disabled',
    optimizeForDebugging: false,
  },
  'nodemcu-32s': {
    uploadSpeed: 460800,
    uploadProtocol: 'esptool',
    cpuFreq: '240MHz (WiFi/BT)',
    coreDebugLevel: 'None',
    eventsRunOn: 'Core 1',
    arduinoRunsOn: 'Core 1',
    flashFreq: '40MHz',
    flashMode: 'DIO',
    flashSize: '4MB (32Mb)',
    eraseAllFlash: 'Disabled',
    partitionScheme: 'Default 4MB with spiffs (1.2MB APP/1.5MB SPIFFS)',
    psram: 'Disabled',
    jtagAdapter: 'Disabled',
    zigbeeMode: 'Disabled',
    optimizeForDebugging: false,
  },
  'esp32-s3-devkitc-1': {
    uploadSpeed: 460800,
    uploadProtocol: 'esptool',
    cpuFreq: '240MHz (WiFi/BT)',
    coreDebugLevel: 'None',
    eventsRunOn: 'Core 1',
    arduinoRunsOn: 'Core 1',
    flashFreq: '80MHz',
    flashMode: 'QIO',
    flashSize: '8MB (64Mb)',
    eraseAllFlash: 'Disabled',
    partitionScheme: '8MB with spiffs (3MB APP/1.5MB SPIFFS)',
    psram: 'Disabled',
    jtagAdapter: 'Disabled',
    zigbeeMode: 'Disabled',
    optimizeForDebugging: false,
  },
  'esp32-c3-devkitm-1': {
    uploadSpeed: 460800,
    uploadProtocol: 'esptool',
    cpuFreq: '160MHz (WiFi/BT)',
    coreDebugLevel: 'None',
    eventsRunOn: 'Core 1',
    arduinoRunsOn: 'Core 1',
    flashFreq: '80MHz',
    flashMode: 'QIO',
    flashSize: '4MB (32Mb)',
    eraseAllFlash: 'Disabled',
    partitionScheme: 'Default 4MB with spiffs (1.2MB APP/1.5MB SPIFFS)',
    psram: 'Disabled',
    jtagAdapter: 'Disabled',
    zigbeeMode: 'Disabled',
    optimizeForDebugging: false,
  },
  'waveshare-esp32-p4': {
    uploadSpeed: 921600,
    uploadProtocol: 'esptool',
    cpuFreq: '360MHz (ESP32-P4)',
    coreDebugLevel: 'Info',
    eventsRunOn: 'Core 1',
    arduinoRunsOn: 'Core 1',
    flashFreq: '80MHz',
    flashMode: 'QIO',
    flashSize: '16MB (128Mb)',
    eraseAllFlash: 'Disabled',
    partitionScheme: '16MB Flash (3MB APP/9.9MB FATFS)',
    psram: 'OPI PSRAM',
    jtagAdapter: 'Built-in USB JTAG',
    zigbeeMode: 'Disabled',
    optimizeForDebugging: false,
  },
  nodemcuv2: {
    uploadSpeed: 115200,
    uploadProtocol: 'esptool',
    cpuFreq: '80MHz',
    flashFreq: '40MHz',
    flashMode: 'DIO',
    flashSize: '4MB (32Mb)',
    partitionScheme: '4MB (FS:1MB OTA:~1019KB)',
    vtablePlacement: 'Flash',
    exceptions: 'Disabled',
    eraseAllFlash: 'Disabled',
    optimizeForDebugging: false,
  },
  uno: { uploadSpeed: 115200, uploadProtocol: 'arduino' },
  nanoatmega328: { uploadSpeed: 115200, uploadProtocol: 'arduino' },
  megaatmega2560: { uploadSpeed: 115200, uploadProtocol: 'arduino' },
  pico: { uploadSpeed: 115200, uploadProtocol: 'arduino' },
  nanorp2040connect: { uploadSpeed: 115200, uploadProtocol: 'arduino' },
  bluepill_f103c8: { uploadSpeed: 115200, uploadProtocol: 'arduino' },
};

const BOARD_ALIASES = {
  nodemcu32s: 'nodemcu-32s',
  esp32c3: 'esp32-c3-devkitm-1',
  'esp32-s3-devkitc-1': 'esp32-s3-devkitc-1',
  waveshare_esp32_p4: 'waveshare-esp32-p4',
  waveshare_p4_poe_eth: 'waveshare-esp32-p4',
  'esp32-p4-nano': 'waveshare-esp32-p4',
  'esp32-p4-wifi6': 'waveshare-esp32-p4',
  'esp32-p4': 'waveshare-esp32-p4',
  'esp32-p4-evboard': 'waveshare-esp32-p4',
  esp32p4: 'waveshare-esp32-p4',
};

const CPU_FREQ_LABELS = {
  400000000: '400MHz (ESP32-P4)',
  360000000: '360MHz (ESP32-P4)',
  240000000: '240MHz (WiFi/BT)',
  160000000: '160MHz (WiFi/BT)',
  80000000: '80MHz (WiFi/BT)',
  40000000: '40MHz',
  20000000: '20MHz',
  10000000: '10MHz (Low Power)',
};

const FLASH_SIZE_LABELS = {
  '2MB': '2MB (16Mb)',
  '4MB': '4MB (32Mb)',
  '8MB': '8MB (64Mb)',
  '16MB': '16MB (128Mb)',
  '32MB': '32MB (256Mb)',
};

const PARTITION_LABELS = {
  default: 'Default 4MB with spiffs (1.2MB APP/1.5MB SPIFFS)',
  'default.csv': 'Default 4MB with spiffs (1.2MB APP/1.5MB SPIFFS)',
  'min_spiffs.csv': 'Minimal SPIFFS (1.9MB APP with OTA/190KB SPIFFS)',
  'no_ota.csv': 'No OTA (2MB APP/2MB SPIFFS)',
  'huge_app.csv': 'Huge APP (3MB No OTA/1MB SPIFFS)',
  'default_8MB.csv': '8MB with spiffs (3MB APP/1.5MB SPIFFS)',
  'default_16MB.csv': '16MB Flash (3MB APP/9.9MB FATFS)',
  'app3M_fat9M_16MB.csv': '16MB Flash (3MB APP/9.9MB FATFS)',
  'default_32MB.csv': '32MB Flash (default_32MB.csv)',
};

const ESP8266_BOARD_IDS = new Set(['nodemcuv2']);
const ESP32_BOARD_IDS = new Set([
  'esp32dev',
  'nodemcu-32s',
  'esp32-s3-devkitc-1',
  'esp32-c3-devkitm-1',
  'waveshare-esp32-p4',
]);

const ESP8266_FLASH_SIZE_LABELS = {
  '512KB': '512KB (4Mb)',
  '1MB': '1MB (8Mb)',
  '2MB': '2MB (16Mb)',
  '4MB': '4MB (32Mb)',
  '8MB': '8MB (64Mb)',
  '16MB': '16MB (128Mb)',
};

/**
 * ESP8266 flash layouts from the Arduino ESP8266 core (generic/nodemcuv2
 * boards.txt menus). `label` matches the Flash Layout selector in the UI,
 * `ldscript` is written to `board_build.ldscript` in platformio.ini.
 * Keep in sync with ESP8266_FLASH_LAYOUTS in src/constants/esp32Tools.ts.
 */
const ESP8266_FLASH_LAYOUTS = [
  { label: '512KB (FS:64KB OTA:~214KB)', flashSize: '512KB (4Mb)', ldscript: 'eagle.flash.512k64.ld' },
  { label: '512KB (FS:32KB OTA:~230KB)', flashSize: '512KB (4Mb)', ldscript: 'eagle.flash.512k32.ld' },
  { label: '512KB (FS:128KB OTA:~182KB)', flashSize: '512KB (4Mb)', ldscript: 'eagle.flash.512k128.ld' },
  { label: '512KB (FS:none OTA:~246KB)', flashSize: '512KB (4Mb)', ldscript: 'eagle.flash.512k.ld' },
  { label: '1MB (FS:256KB OTA:~374KB)', flashSize: '1MB (8Mb)', ldscript: 'eagle.flash.1m256.ld' },
  { label: '1MB (FS:64KB OTA:~470KB)', flashSize: '1MB (8Mb)', ldscript: 'eagle.flash.1m64.ld' },
  { label: '1MB (FS:128KB OTA:~438KB)', flashSize: '1MB (8Mb)', ldscript: 'eagle.flash.1m128.ld' },
  { label: '1MB (FS:144KB OTA:~430KB)', flashSize: '1MB (8Mb)', ldscript: 'eagle.flash.1m144.ld' },
  { label: '1MB (FS:160KB OTA:~422KB)', flashSize: '1MB (8Mb)', ldscript: 'eagle.flash.1m160.ld' },
  { label: '1MB (FS:192KB OTA:~406KB)', flashSize: '1MB (8Mb)', ldscript: 'eagle.flash.1m192.ld' },
  { label: '1MB (FS:512KB OTA:~246KB)', flashSize: '1MB (8Mb)', ldscript: 'eagle.flash.1m512.ld' },
  { label: '1MB (FS:none OTA:~502KB)', flashSize: '1MB (8Mb)', ldscript: 'eagle.flash.1m.ld' },
  { label: '2MB (FS:1MB OTA:~512KB)', flashSize: '2MB (16Mb)', ldscript: 'eagle.flash.2m1m.ld' },
  { label: '2MB (FS:64KB OTA:~992KB)', flashSize: '2MB (16Mb)', ldscript: 'eagle.flash.2m64.ld' },
  { label: '2MB (FS:128KB OTA:~960KB)', flashSize: '2MB (16Mb)', ldscript: 'eagle.flash.2m128.ld' },
  { label: '2MB (FS:256KB OTA:~896KB)', flashSize: '2MB (16Mb)', ldscript: 'eagle.flash.2m256.ld' },
  { label: '2MB (FS:512KB OTA:~768KB)', flashSize: '2MB (16Mb)', ldscript: 'eagle.flash.2m512.ld' },
  { label: '2MB (FS:none OTA:~1019KB)', flashSize: '2MB (16Mb)', ldscript: 'eagle.flash.2m.ld' },
  { label: '4MB (FS:1MB OTA:~1019KB)', flashSize: '4MB (32Mb)', ldscript: 'eagle.flash.4m1m.ld' },
  { label: '4MB (FS:2MB OTA:~1019KB)', flashSize: '4MB (32Mb)', ldscript: 'eagle.flash.4m2m.ld' },
  { label: '4MB (FS:3MB OTA:~512KB)', flashSize: '4MB (32Mb)', ldscript: 'eagle.flash.4m3m.ld' },
  { label: '4MB (FS:none OTA:~1019KB)', flashSize: '4MB (32Mb)', ldscript: 'eagle.flash.4m.ld' },
  { label: '8MB (FS:6MB OTA:~1019KB)', flashSize: '8MB (64Mb)', ldscript: 'eagle.flash.8m6m.ld' },
  { label: '8MB (FS:7MB OTA:~512KB)', flashSize: '8MB (64Mb)', ldscript: 'eagle.flash.8m7m.ld' },
  { label: '16MB (FS:14MB OTA:~1019KB)', flashSize: '16MB (128Mb)', ldscript: 'eagle.flash.16m14m.ld' },
  { label: '16MB (FS:15MB OTA:~512KB)', flashSize: '16MB (128Mb)', ldscript: 'eagle.flash.16m15m.ld' },
];

const ESP8266_LAYOUT_BY_LDSCRIPT = new Map(
  ESP8266_FLASH_LAYOUTS.map((layout) => [layout.ldscript.toLowerCase(), layout])
);
const ESP8266_LAYOUT_BY_LABEL = new Map(
  ESP8266_FLASH_LAYOUTS.map((layout) => [layout.label.toLowerCase(), layout])
);

function normalizeEsp8266FlashSize(value) {
  const text = String(value || '').trim();
  if (!text) return '';
  if (Object.values(ESP8266_FLASH_SIZE_LABELS).includes(text)) return text;
  const upper = text.toUpperCase();
  const mbMatch = upper.match(/^(\d+)\s*M(?:B)?$/);
  if (mbMatch) return ESP8266_FLASH_SIZE_LABELS[`${Number(mbMatch[1])}MB`] || '';
  const kbMatch = upper.match(/^(\d+)\s*K(?:B)?$/);
  if (kbMatch) return ESP8266_FLASH_SIZE_LABELS[`${Number(kbMatch[1])}KB`] || '';
  return '';
}

function getEsp8266FlashLayoutByLabel(label) {
  return ESP8266_LAYOUT_BY_LABEL.get(String(label || '').trim().toLowerCase()) || null;
}

function getEsp8266FlashLayoutByLdscript(ldscript) {
  const base = path.basename(String(ldscript || '').trim().replace(/\\/g, '/')).toLowerCase();
  return base ? ESP8266_LAYOUT_BY_LDSCRIPT.get(base) || null : null;
}

function getDefaultEsp8266FlashLayout(flashSize) {
  const label = normalizeEsp8266FlashSize(flashSize);
  return (
    ESP8266_FLASH_LAYOUTS.find((layout) => !label || layout.flashSize === label) ||
    ESP8266_FLASH_LAYOUTS.find((layout) => layout.ldscript === 'eagle.flash.4m1m.ld')
  );
}

function getEsp8266IniFlashSize(value) {
  const label = normalizeEsp8266FlashSize(value);
  const match = label.match(/^(\d+)(MB|KB)/);
  return match ? `${match[1]}${match[2]}` : '4MB';
}

const DEBUG_LEVEL_LABELS = ['None', 'Error', 'Warn', 'Info', 'Debug', 'Verbose'];

const JTAG_TOOL_LABELS = {
  'esp-builtin': 'Built-in USB JTAG',
  'esp-prog': 'ESP-Prog',
  ft2232h: 'FT2232H',
  jlink: 'J-Link',
};

function normalizeBoardId(value) {
  const key = String(value || '').trim().toLowerCase();
  if (!key) return '';
  return BOARD_ALIASES[key] || key;
}

function getBoardToolDefaults(boardOrEnv) {
  const id = normalizeBoardId(boardOrEnv);
  const defaults = BOARD_TOOL_DEFAULTS[id];
  return defaults ? { ...defaults } : {};
}

function parseIniSections(raw) {
  const sections = {};
  let current = null;
  let activeKey = null;
  for (const rawLine of String(raw || '').split(/\r?\n/)) {
    const line = rawLine.replace(/[;#].*$/, '');
    if (!line.trim()) continue;
    const sectionMatch = line.match(/^\s*\[([^\]]+)\]\s*$/);
    if (sectionMatch) {
      current = sectionMatch[1].trim();
      sections[current] = sections[current] || {};
      activeKey = null;
      continue;
    }
    if (!current) continue;
    if (activeKey && /^\s+/.test(line)) {
      const prev = sections[current][activeKey] || '';
      sections[current][activeKey] = `${prev}\n${line.trim()}`.trim();
      continue;
    }
    const kvMatch = line.match(/^([^=\s][^=]*?)\s*=\s*(.*)$/);
    if (kvMatch) {
      activeKey = kvMatch[1].trim().toLowerCase();
      sections[current][activeKey] = kvMatch[2].trim();
    }
  }
  return sections;
}

function findEnvSection(sections, explicitEnv, defaultEnv) {
  const envNames = Object.keys(sections)
    .filter((name) => name.startsWith('env:'))
    .map((name) => name.slice(4));
  if (envNames.length === 0) return null;

  const candidates = [];
  if (explicitEnv) {
    const mapped = normalizeBoardId(explicitEnv);
    candidates.push(String(explicitEnv).trim(), mapped);
  }
  if (defaultEnv) candidates.push(defaultEnv);

  for (const candidate of candidates) {
    if (!candidate) continue;
    const found = envNames.find((name) => name.toLowerCase() === candidate.toLowerCase());
    if (found) return { env: found, values: sections[`env:${found}`] || {} };
  }
  return { env: envNames[0], values: sections[`env:${envNames[0]}`] || {} };
}

function parseFrequency(value) {
  const text = String(value || '').trim().toLowerCase();
  if (!text) return null;
  if (text.includes('mhz') || text.endsWith('m')) {
    const num = parseFloat(text);
    return Number.isFinite(num) ? num : null;
  }
  const numeric = Number(text.replace(/[^0-9]/g, ''));
  if (!Number.isFinite(numeric) || numeric <= 0) return null;
  return numeric / 1000000;
}

function parseProjectBoardConfig(projectDir, explicitEnv) {
  const dir = projectDir && fs.existsSync(projectDir) ? projectDir : '';
  const iniPath = dir ? path.join(dir, 'platformio.ini') : '';
  if (!iniPath || !fs.existsSync(iniPath)) {
    return { success: false, error: 'No platformio.ini found in the active project' };
  }

  let raw = '';
  try {
    raw = fs.readFileSync(iniPath, 'utf8');
  } catch (err) {
    return { success: false, error: err.message };
  }

  const sections = parseIniSections(raw);
  const platformioSection = sections.platformio || {};
  const defaultEnv = String(platformioSection.default_envs || '')
    .split(/[,\s]+/)
    .map((entry) => entry.trim())
    .find(Boolean);
  const found = findEnvSection(sections, explicitEnv, defaultEnv);
  if (!found) {
    return { success: false, error: 'No [env:*] section found in platformio.ini' };
  }

  const values = found.values;
  const boardId = String(values.board || '').trim();
  const defaults = getBoardToolDefaults(boardId || found.env);
  const platform = String(values.platform || '').trim();
  const framework = String(values.framework || '').trim();
  const buildFlags = String(values.build_flags || '');

  const config = {
    success: true,
    environment: found.env,
    boardId: boardId || found.env,
    board: boardId || found.env,
    platform,
    framework,
    uploadSpeed: Number(values.upload_speed) || defaults.uploadSpeed || 921600,
    uploadProtocol: values.upload_protocol || defaults.uploadProtocol || 'esptool',
  };

  const normalizedBoardId = normalizeBoardId(boardId || found.env);
  const platformLower = platform.toLowerCase();
  const isEsp8266 = platformLower === 'espressif8266' || platformLower.includes('espressif8266') || ESP8266_BOARD_IDS.has(normalizedBoardId);
  const isEsp32 =
    !isEsp8266 &&
    (platformLower === 'espressif32' ||
      platformLower.includes('espressif32') ||
      ESP32_BOARD_IDS.has(normalizedBoardId) ||
      Boolean(defaults.cpuFreq));

  if (isEsp32) {
    const cpuMhz = parseFrequency(values['board_build.f_cpu']);
    config.cpuFreq =
      (cpuMhz && CPU_FREQ_LABELS[Math.round(cpuMhz * 1000000)]) || defaults.cpuFreq || '240MHz (WiFi/BT)';

    const flashMhz = parseFrequency(values['board_build.f_flash']);
    config.flashFreq =
      flashMhz && Math.round(flashMhz) === 80
        ? '80MHz'
        : flashMhz && Math.round(flashMhz) === 40
          ? '40MHz'
          : defaults.flashFreq || '80MHz';

    const flashMode = String(values['board_build.flash_mode'] || '').trim().toUpperCase();
    config.flashMode = ['QIO', 'QOUT', 'DIO', 'DOUT'].includes(flashMode)
      ? flashMode
      : defaults.flashMode || 'QIO';

    const flashSizeKey = String(values['board_upload.flash_size'] || '').trim().toUpperCase();
    config.flashSize = FLASH_SIZE_LABELS[flashSizeKey] || defaults.flashSize || '4MB (32Mb)';

    const partitions = String(values['board_build.partitions'] || '').trim();
    config.partitionScheme =
      PARTITION_LABELS[partitions] ||
      PARTITION_LABELS[partitions.replace(/\.csv$/i, '')] ||
      defaults.partitionScheme ||
      'Default 4MB with spiffs (1.2MB APP/1.5MB SPIFFS)';

    const debugMatch = buildFlags.match(/-DCORE_DEBUG_LEVEL=(\d+)/);
    config.coreDebugLevel =
      (debugMatch && DEBUG_LEVEL_LABELS[Number(debugMatch[1])]) || defaults.coreDebugLevel || 'None';

    const arduinoCoreMatch = buildFlags.match(/-DARDUINO_RUNNING_CORE=(\d+)/);
    config.arduinoRunsOn =
      arduinoCoreMatch && arduinoCoreMatch[1] === '0'
        ? 'Core 0'
        : defaults.arduinoRunsOn || 'Core 1';

    const eventCoreMatch = buildFlags.match(/-DARDUINO_EVENT_RUNNING_CORE=(\d+)/);
    config.eventsRunOn =
      eventCoreMatch && eventCoreMatch[1] === '0' ? 'Core 0' : defaults.eventsRunOn || 'Core 1';

    const buildUnflags = String(values.build_unflags || '');
    const memoryType = String(values['board_build.arduino.memory_type'] || '').trim().toLowerCase();
    const psramExplicitlyDisabled =
      /-DBOARD_HAS_PSRAM\b/.test(buildUnflags) || /-UBOARD_HAS_PSRAM\b/.test(buildFlags);
    config.psram = psramExplicitlyDisabled
      ? 'Disabled'
      : /-DBOARD_HAS_PSRAM\b/.test(buildFlags)
        ? (memoryType.endsWith('_opi') || defaults.psram === 'OPI PSRAM' ? 'OPI PSRAM' : 'Enabled')
        : defaults.psram || 'Disabled';

    if (/-DZIGBEE_MODE_ED\b/.test(buildFlags)) {
      config.zigbeeMode = 'Zigbee ED (End Device)';
    } else if (/-DZIGBEE_MODE_ZCZR\b/.test(buildFlags)) {
      config.zigbeeMode = 'Zigbee ZCZR (Coordinator/Router)';
    } else {
      config.zigbeeMode = defaults.zigbeeMode || 'Disabled';
    }

    const debugTool = String(values.debug_tool || '').trim().toLowerCase();
    config.jtagAdapter = JTAG_TOOL_LABELS[debugTool] || defaults.jtagAdapter || 'Disabled';

    config.eraseAllFlash = /upload\.erase_cmd\s*=\s*-e/.test(raw) || /upload\.erase_cmd\s*=\s*-e/.test(buildFlags)
      ? 'Enabled'
      : defaults.eraseAllFlash || 'Disabled';
    config.optimizeForDebugging =
      String(values.build_type || '').trim().toLowerCase() === 'debug' ||
      /(?:^|\s)(?:-Og|-g3)(?=\s|$)/m.test(buildFlags);
  } else if (isEsp8266) {
    const cpuMhz = parseFrequency(values['board_build.f_cpu']);
    config.cpuFreq =
      cpuMhz && Math.round(cpuMhz) === 160
        ? '160MHz'
        : cpuMhz && Math.round(cpuMhz) === 80
          ? '80MHz'
          : defaults.cpuFreq || '80MHz';

    const flashMhz = parseFrequency(values['board_build.f_flash']);
    config.flashFreq =
      flashMhz && Math.round(flashMhz) === 80
        ? '80MHz'
        : flashMhz && Math.round(flashMhz) === 40
          ? '40MHz'
          : defaults.flashFreq || '40MHz';

    const flashMode = String(values['board_build.flash_mode'] || '').trim().toUpperCase();
    config.flashMode = ['QIO', 'QOUT', 'DIO', 'DOUT'].includes(flashMode)
      ? flashMode
      : defaults.flashMode || 'DIO';

    const ldscriptValue = String(values['board_build.ldscript'] || values['board_build.flash_ld'] || '').trim();
    const layoutByLdScript = getEsp8266FlashLayoutByLdscript(ldscriptValue);
    const explicitFlashSize = normalizeEsp8266FlashSize(values['board_upload.flash_size']);
    const fallbackLayout =
      (explicitFlashSize && getDefaultEsp8266FlashLayout(explicitFlashSize)) ||
      getEsp8266FlashLayoutByLabel(defaults.partitionScheme) ||
      getDefaultEsp8266FlashLayout(defaults.flashSize || '4MB (32Mb)');
    const layout = layoutByLdScript || fallbackLayout;
    config.partitionScheme = layout.label;
    config.flashSize = layout.flashSize || explicitFlashSize || defaults.flashSize || '4MB (32Mb)';

    config.vtablePlacement = /-DVTABLES_IN_IRAM\b/.test(buildFlags)
      ? 'IRAM'
      : /-DVTABLES_IN_DRAM\b/.test(buildFlags)
        ? 'Heap'
        : /-DVTABLES_IN_FLASH\b/.test(buildFlags)
          ? 'Flash'
          : defaults.vtablePlacement || 'Flash';

    config.exceptions =
      /-DPIO_FRAMEWORK_ARDUINO_ENABLE_EXCEPTIONS\b/.test(buildFlags) ||
      /(?:^|\s)-fexceptions(?=\s|$)/.test(buildFlags)
        ? 'Enabled'
        : defaults.exceptions || 'Disabled';

    config.eraseAllFlash = defaults.eraseAllFlash || 'Disabled';
    config.optimizeForDebugging =
      String(values.build_type || '').trim().toLowerCase() === 'debug' ||
      /(?:^|\s)(?:-Og|-g3)(?=\s|$)/m.test(buildFlags);
  }

  return config;
}

module.exports = {
  BOARD_TOOL_DEFAULTS,
  ESP8266_FLASH_LAYOUTS,
  normalizeBoardId,
  getBoardToolDefaults,
  normalizeEsp8266FlashSize,
  getEsp8266FlashLayoutByLabel,
  getEsp8266FlashLayoutByLdscript,
  getDefaultEsp8266FlashLayout,
  getEsp8266IniFlashSize,
  parseIniSections,
  parseProjectBoardConfig,
};
