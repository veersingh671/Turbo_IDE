export interface Esp32ToolsOption<T extends string = string> {
  value: T;
  label: string;
}

export const BOARD_DEFINITIONS = [
  { name: 'ESP32 Dev Module', platform: 'Espressif 32', framework: 'Arduino', env: 'esp32dev', isEsp32: true, isEsp8266: false },
  { name: 'ESP32-S3 DevKitC-1', platform: 'Espressif 32', framework: 'Arduino', env: 'esp32-s3-devkitc-1', isEsp32: true, isEsp8266: false },
  { name: 'NodeMCU-32S', platform: 'Espressif 32', framework: 'Arduino', env: 'nodemcu-32s', isEsp32: true, isEsp8266: false },
  { name: 'ESP32-C3 DevKitM-1', platform: 'Espressif 32', framework: 'Arduino', env: 'esp32-c3-devkitm-1', isEsp32: true, isEsp8266: false },
  { name: 'Waveshare ESP32-P4', platform: 'Espressif 32', framework: 'Arduino', env: 'waveshare-esp32-p4', isEsp32: true, isEsp8266: false },
  { name: 'NodeMCU ESP8266 (ESP-12E)', platform: 'Espressif 8266', framework: 'Arduino', env: 'nodemcuv2', isEsp32: false, isEsp8266: true },
  { name: 'Arduino Uno (ATmega328P)', platform: 'Atmel AVR', framework: 'Arduino', env: 'uno', isEsp32: false, isEsp8266: false },
  { name: 'Arduino Nano (ATmega328P)', platform: 'Atmel AVR', framework: 'Arduino', env: 'nanoatmega328', isEsp32: false, isEsp8266: false },
  { name: 'Arduino Mega 2560', platform: 'Atmel AVR', framework: 'Arduino', env: 'megaatmega2560', isEsp32: false, isEsp8266: false },
  { name: 'Raspberry Pi Pico (RP2040)', platform: 'Raspberry Pi RP2040', framework: 'Arduino', env: 'pico', isEsp32: false, isEsp8266: false },
  { name: 'Arduino Nano RP2040 Connect', platform: 'Raspberry Pi RP2040', framework: 'Arduino', env: 'nanorp2040connect', isEsp32: false, isEsp8266: false },
  { name: 'STM32 BluePill (F103C8)', platform: 'ST STM32', framework: 'Arduino', env: 'bluepill_f103c8', isEsp32: false, isEsp8266: false },
] as const;

export const CPU_FREQ_OPTIONS: Esp32ToolsOption[] = [
  { value: '400MHz (ESP32-P4)', label: '400MHz (ESP32-P4)' },
  { value: '360MHz (ESP32-P4)', label: '360MHz (ESP32-P4)' },
  { value: '240MHz (WiFi/BT)', label: '240MHz (WiFi/BT)' },
  { value: '160MHz (WiFi/BT)', label: '160MHz (WiFi/BT)' },
  { value: '80MHz (WiFi/BT)', label: '80MHz (WiFi/BT)' },
  { value: '40MHz', label: '40MHz (XTAL)' },
  { value: '20MHz', label: '20MHz' },
  { value: '10MHz', label: '10MHz (Low Power)' },
];

export const CORE_DEBUG_LEVEL_OPTIONS: Esp32ToolsOption[] = [
  { value: 'None', label: 'None' },
  { value: 'Error', label: 'Error' },
  { value: 'Warn', label: 'Warn' },
  { value: 'Info', label: 'Info' },
  { value: 'Debug', label: 'Debug' },
  { value: 'Verbose', label: 'Verbose' },
];

export const CORE_AFFINITY_OPTIONS: Esp32ToolsOption[] = [
  { value: 'Core 1', label: 'Core 1' },
  { value: 'Core 0', label: 'Core 0' },
];

export const FLASH_FREQ_OPTIONS: Esp32ToolsOption[] = [
  { value: '80MHz', label: '80MHz' },
  { value: '40MHz', label: '40MHz' },
];

export const FLASH_MODE_OPTIONS: Esp32ToolsOption[] = [
  { value: 'QIO', label: 'QIO' },
  { value: 'QOUT', label: 'QOUT' },
  { value: 'DIO', label: 'DIO' },
  { value: 'DOUT', label: 'DOUT' },
];

export const FLASH_SIZE_OPTIONS: Esp32ToolsOption[] = [
  { value: '4MB (32Mb)', label: '4MB (32Mb)' },
  { value: '2MB (16Mb)', label: '2MB (16Mb)' },
  { value: '8MB (64Mb)', label: '8MB (64Mb)' },
  { value: '16MB (128Mb)', label: '16MB (128Mb)' },
  { value: '32MB (256Mb)', label: '32MB (256Mb)' },
];

export const ERASE_FLASH_OPTIONS: Esp32ToolsOption<'Disabled' | 'Enabled'>[] = [
  { value: 'Disabled', label: 'Disabled' },
  { value: 'Enabled', label: 'Enabled' },
];

export const PARTITION_SCHEME_OPTIONS: Esp32ToolsOption[] = [
  {
    value: 'Default 4MB with spiffs (1.2MB APP/1.5MB SPIFFS)',
    label: 'Default 4MB with spiffs (1.2MB APP/1.5MB SPIFFS)',
  },
  {
    value: 'Minimal SPIFFS (1.9MB APP with OTA/190KB SPIFFS)',
    label: 'Minimal SPIFFS (1.9MB APP with OTA/190KB SPIFFS)',
  },
  {
    value: 'No OTA (2MB APP/2MB SPIFFS)',
    label: 'No OTA (2MB APP/2MB SPIFFS)',
  },
  {
    value: 'Huge APP (3MB No OTA/1MB SPIFFS)',
    label: 'Huge APP (3MB No OTA/1MB SPIFFS)',
  },
  {
    value: '8MB with spiffs (3MB APP/1.5MB SPIFFS)',
    label: '8MB with spiffs (3MB APP/1.5MB SPIFFS)',
  },
  {
    value: '16MB Flash (3MB APP/9.9MB FATFS)',
    label: '16MB Flash (3MB APP/9.9MB FATFS)',
  },
  {
    value: '32MB Flash (default_32MB.csv)',
    label: '32MB Flash (default_32MB.csv)',
  },
];

export const PSRAM_OPTIONS: Esp32ToolsOption[] = [
  { value: 'Disabled', label: 'Disabled' },
  { value: 'Enabled', label: 'Enabled (QSPI PSRAM)' },
  { value: 'OPI PSRAM', label: 'OPI PSRAM' },
];

export const JTAG_ADAPTER_OPTIONS: Esp32ToolsOption[] = [
  { value: 'Disabled', label: 'Disabled' },
  { value: 'Built-in USB JTAG', label: 'Built-in USB JTAG' },
  { value: 'ESP-Prog', label: 'ESP-Prog' },
  { value: 'FT2232H', label: 'FT2232H' },
  { value: 'J-Link', label: 'J-Link' },
];

export const ZIGBEE_MODE_OPTIONS: Esp32ToolsOption[] = [
  { value: 'Disabled', label: 'Disabled' },
  { value: 'Zigbee ED (End Device)', label: 'Zigbee ED (End Device)' },
  { value: 'Zigbee ZCZR (Coordinator/Router)', label: 'Zigbee ZCZR (Coordinator/Router)' },
];

/**
 * ESP8266 (NodeMCU ESP-12E) tool options. These intentionally exclude
 * ESP32-only settings (dual-core affinity, PSRAM, JTAG, Zigbee).
 */
export const ESP8266_CPU_FREQ_OPTIONS: Esp32ToolsOption[] = [
  { value: '80MHz', label: '80MHz (Default)' },
  { value: '160MHz', label: '160MHz (Overclock)' },
];

export const ESP8266_VTABLE_OPTIONS: Esp32ToolsOption[] = [
  { value: 'Flash', label: 'Flash (Default)' },
  { value: 'Heap', label: 'Heap' },
  { value: 'IRAM', label: 'IRAM' },
];

export const ESP8266_EXCEPTION_OPTIONS: Esp32ToolsOption[] = [
  { value: 'Disabled', label: 'Disabled (new aborts on OOM)' },
  { value: 'Enabled', label: 'Enabled' },
];

export const ESP8266_FLASH_MODE_OPTIONS: Esp32ToolsOption[] = [
  { value: 'DIO', label: 'DIO (Default)' },
  { value: 'QIO', label: 'QIO' },
  { value: 'DOUT', label: 'DOUT' },
  { value: 'QOUT', label: 'QOUT' },
];

export const ESP8266_FLASH_SIZE_OPTIONS: Esp32ToolsOption[] = [
  { value: '4MB (32Mb)', label: '4MB (32Mb)' },
  { value: '512KB (4Mb)', label: '512KB (4Mb)' },
  { value: '1MB (8Mb)', label: '1MB (8Mb)' },
  { value: '2MB (16Mb)', label: '2MB (16Mb)' },
  { value: '8MB (64Mb)', label: '8MB (64Mb)' },
  { value: '16MB (128Mb)', label: '16MB (128Mb)' },
];

export interface Esp8266FlashLayout {
  label: string;
  flashSize: string;
  ldscript: string;
}

/**
 * ESP8266 flash layouts from the Arduino ESP8266 core (generic/nodemcuv2
 * boards.txt menus). Keep in sync with ESP8266_FLASH_LAYOUTS in
 * electron/boardConfig.cjs.
 */
export const ESP8266_FLASH_LAYOUTS: Esp8266FlashLayout[] = [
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

export function getEsp8266FlashLayoutsForSize(flashSize?: string): Esp32ToolsOption[] {
  const size = flashSize || ESP8266_DEFAULT_TOOL_OPTIONS.flashSize;
  const matches = ESP8266_FLASH_LAYOUTS.filter((layout) => layout.flashSize === size);
  const source = matches.length > 0 ? matches : ESP8266_FLASH_LAYOUTS;
  return source.map((layout) => ({ value: layout.label, label: layout.label }));
}

export function getDefaultEsp8266FlashLayout(flashSize?: string): string {
  const size = flashSize || ESP8266_DEFAULT_TOOL_OPTIONS.flashSize;
  return (
    ESP8266_FLASH_LAYOUTS.find((layout) => layout.flashSize === size)?.label ||
    ESP8266_DEFAULT_TOOL_OPTIONS.partitionScheme
  );
}

export function getEsp8266FlashSizeForLayout(layoutLabel?: string): string {
  const layout = ESP8266_FLASH_LAYOUTS.find((entry) => entry.label === layoutLabel);
  return layout?.flashSize || ESP8266_DEFAULT_TOOL_OPTIONS.flashSize;
}

export const ESP8266_DEFAULT_TOOL_OPTIONS = {
  cpuFreq: '80MHz',
  flashFreq: '40MHz',
  flashMode: 'DIO',
  flashSize: '4MB (32Mb)',
  partitionScheme: '4MB (FS:1MB OTA:~1019KB)',
  vtablePlacement: 'Flash',
  exceptions: 'Disabled',
  eraseAllFlash: 'Disabled' as const,
  optimizeForDebugging: false,
};

export const UPLOAD_SPEED_OPTIONS = [115200, 230400, 460800, 921600] as const;

export const SERIAL_BAUD_OPTIONS = [
  { value: 300, label: '300' },
  { value: 1200, label: '1200' },
  { value: 2400, label: '2400' },
  { value: 4800, label: '4800' },
  { value: 9600, label: '9600' },
  { value: 19200, label: '19200' },
  { value: 38400, label: '38400' },
  { value: 57600, label: '57600' },
  { value: 74880, label: '74880 (ESP8266 Boot)' },
  { value: 115200, label: '115200' },
  { value: 230400, label: '230400' },
  { value: 460800, label: '460800' },
  { value: 921600, label: '921600' },
] as const;

export const PROGRAMMER_OPTIONS = [
  { value: 'esptool', label: 'esptool (ESP32 / ESP8266 Serial ROM)' },
  { value: 'arduino', label: 'Arduino / AVRdude' },
  { value: 'stlink', label: 'ST-Link' },
  { value: 'jlink', label: 'SEGGER J-Link' },
  { value: 'dfu', label: 'USB DFU' },
] as const;

export const STANDARD_ARDUINO_LIBRARIES: Array<{ name: string; header: string; note?: string }> = [
  { name: 'Arduino Core', header: 'Arduino.h', note: 'Core GPIO, timing & serial APIs' },
  { name: 'WiFi', header: 'WiFi.h', note: 'ESP32 Wi-Fi station & AP stack' },
  { name: 'Wire (I2C)', header: 'Wire.h', note: 'I2C master/slave bus' },
  { name: 'SPI', header: 'SPI.h', note: 'Hardware SPI peripheral bus' },
  { name: 'Preferences', header: 'Preferences.h', note: 'ESP32 NVS key-value storage' },
  { name: 'HTTPClient', header: 'HTTPClient.h', note: 'HTTP / REST requests' },
  { name: 'WebServer', header: 'WebServer.h', note: 'Embedded HTTP server' },
  { name: 'LittleFS', header: 'LittleFS.h', note: 'Flash filesystem' },
  { name: 'SPIFFS', header: 'SPIFFS.h', note: 'SPI Flash File System' },
  { name: 'EEPROM', header: 'EEPROM.h', note: 'Non-volatile byte storage' },
  { name: 'ArduinoOTA', header: 'ArduinoOTA.h', note: 'Over-the-air firmware updates' },
  { name: 'FreeRTOS', header: 'freertos/FreeRTOS.h', note: 'Real-time kernel tasks & queues' },
  { name: 'Ethernet (RMII)', header: 'Ethernet.h', note: 'ESP32-P4 RMII Ethernet PHY (PoE-ETH)' },
  { name: 'ESP_HostedOTA', header: 'ESP_HostedOTA.h', note: 'ESP32-P4 + ESP32-C6 Wi-Fi 6 co-processor OTA' },
  { name: 'ESP_Video', header: 'ESP_Video.h', note: 'ESP32-P4 MIPI-CSI camera & H.264/JPEG' },
  { name: 'ESP_I2S', header: 'ESP_I2S.h', note: 'ESP32-P4 I2S audio & ES8311 codec' },
  { name: 'SD_MMC', header: 'SD_MMC.h', note: 'High-speed 4-bit SDIO MicroSD card' },
  { name: 'USB', header: 'USB.h', note: 'USB-OTG / TinyUSB High-Speed port' },
];

export const LIBRARY_HEADER_MAP: Record<string, string> = {
  arduinojson: 'ArduinoJson.h',
  pubsubclient: 'PubSubClient.h',
  adafruit_neopixel: 'Adafruit_NeoPixel.h',
  dht_sensor: 'DHT.h',
  adafruit_sensor: 'Adafruit_Sensor.h',
  adafruit_gfx: 'Adafruit_GFX.h',
  adafruit_ssd1306: 'Adafruit_SSD1306.h',
  fastled: 'FastLED.h',
  liquidcrystal_i2c: 'LiquidCrystal_I2C.h',
  espasyncwebserver: 'ESPAsyncWebServer.h',
  asynctcp: 'AsyncTCP.h',
  tft_espi: 'TFT_eSPI.h',
  bounce2: 'Bounce2.h',
  esp32_ble: 'BLEDevice.h',
  servo: 'Servo.h',
  arduino_gfx: 'Arduino_GFX_Library.h',
  lvgl: 'lvgl.h',
  esp32_display_panel: 'esp_display_panel.hpp',
  esp32_io_expander: 'esp_io_expander.hpp',
  esp_lib_utils: 'esp_lib_utils.h',
  sensorlib: 'SensorLib.h',
  xpowerslib: 'XPowersLib.h',
  tamc_gt911: 'TAMC_GT911.h',
  bb_captouch: 'bb_captouch.h',
  ethernet_rmii: 'Ethernet.h',
  esp_hosted_ota: 'ESP_HostedOTA.h',
  esp_video: 'ESP_Video.h',
  esp_i2s: 'ESP_I2S.h',
  freertos: 'freertos/FreeRTOS.h',
  wire: 'Wire.h',
  wifi: 'WiFi.h',
};

export function resolveLibraryHeader(lib: { id: string; name: string; packageSpec?: string; headers?: string[] }): string {
  if (Array.isArray(lib.headers) && lib.headers.length > 0 && lib.headers[0]?.trim()) {
    return lib.headers[0].trim();
  }
  if (LIBRARY_HEADER_MAP[lib.id]) return LIBRARY_HEADER_MAP[lib.id];
  const base = (lib.packageSpec?.split('/').pop() || lib.name)
    .trim()
    .replace(/[^a-zA-Z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return `${base || 'Library'}.h`;
}

export const DEFAULT_ESP32_TOOL_OPTIONS = {
  cpuFreq: '240MHz (WiFi/BT)',
  coreDebugLevel: 'None',
  eventsRunOn: 'Core 1',
  arduinoRunsOn: 'Core 1',
  flashFreq: '80MHz',
  flashMode: 'QIO',
  flashSize: '4MB (32Mb)',
  eraseAllFlash: 'Disabled' as const,
  partitionScheme: 'Default 4MB with spiffs (1.2MB APP/1.5MB SPIFFS)',
  psram: 'Disabled',
  jtagAdapter: 'Disabled',
  zigbeeMode: 'Disabled',
  optimizeForDebugging: false,
};

export interface BoardToolDefaults {
  uploadSpeed?: number;
  uploadProtocol?: string;
  cpuFreq?: string;
  coreDebugLevel?: string;
  eventsRunOn?: string;
  arduinoRunsOn?: string;
  flashFreq?: string;
  flashMode?: string;
  flashSize?: string;
  eraseAllFlash?: 'Disabled' | 'Enabled';
  partitionScheme?: string;
  psram?: string;
  jtagAdapter?: string;
  zigbeeMode?: string;
  vtablePlacement?: string;
  exceptions?: string;
  optimizeForDebugging?: boolean;
}

export type BoardToolOptionField =
  | 'cpuFreq'
  | 'coreDebugLevel'
  | 'eventsRunOn'
  | 'arduinoRunsOn'
  | 'flashFreq'
  | 'flashMode'
  | 'flashSize'
  | 'eraseAllFlash'
  | 'partitionScheme'
  | 'psram'
  | 'jtagAdapter'
  | 'zigbeeMode'
  | 'vtablePlacement'
  | 'exceptions';

const BOARD_ALIASES: Record<string, string> = {
  nodemcu32s: 'nodemcu-32s',
  esp32c3: 'esp32-c3-devkitm-1',
  waveshare_esp32_p4: 'waveshare-esp32-p4',
  waveshare_p4_poe_eth: 'waveshare-esp32-p4',
  'esp32-p4-nano': 'waveshare-esp32-p4',
  'esp32-p4-wifi6': 'waveshare-esp32-p4',
  'esp32-p4': 'waveshare-esp32-p4',
  'esp32-p4-evboard': 'waveshare-esp32-p4',
  esp32p4: 'waveshare-esp32-p4',
};

/**
 * Exact per-board defaults derived from PlatformIO board definitions
 * (platforms/espressif32/boards/*.json and framework boards.txt menus).
 * Keep in sync with electron/boardConfig.cjs.
 */
export const BOARD_TOOL_DEFAULTS: Record<string, BoardToolDefaults> = {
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
  uno: { uploadSpeed: 115200, uploadProtocol: 'arduino' },
  nanoatmega328: { uploadSpeed: 115200, uploadProtocol: 'arduino' },
  megaatmega2560: { uploadSpeed: 115200, uploadProtocol: 'arduino' },
  pico: { uploadSpeed: 115200, uploadProtocol: 'arduino' },
  nanorp2040connect: { uploadSpeed: 115200, uploadProtocol: 'arduino' },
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
  bluepill_f103c8: { uploadSpeed: 115200, uploadProtocol: 'arduino' },
};

export function isEsp8266BoardConfig(config: { platform?: string; environment?: string; board?: string }): boolean {
  const platform = String(config.platform || '');
  const env = String(config.environment || '').toLowerCase();
  const board = String(config.board || '').toLowerCase();
  return (
    /espressif\s*8266|esp8266/i.test(platform) ||
    env === 'nodemcuv2' ||
    board.includes('nodemcu esp8266') ||
    board.includes('esp8266')
  );
}

export function isEsp32BoardConfig(config: { platform?: string; environment?: string; board?: string }): boolean {
  if (isEsp8266BoardConfig(config)) return false;
  const platform = String(config.platform || '');
  const env = String(config.environment || '').toLowerCase();
  const board = String(config.board || '').toLowerCase();
  return (
    /espressif\s*32|esp32|pioarduino/i.test(platform) ||
    /^(esp32|nodemcu-32s|esp32dev|waveshare[-_]?(?:esp32|p4))/i.test(env) ||
    board.includes('esp32') ||
    board === 'nodemcu-32s'
  );
}

export function normalizeBoardId(boardOrEnv: string): string {
  const raw = String(boardOrEnv || '').trim().toLowerCase();
  return BOARD_ALIASES[raw] || raw;
}

export function getBoardToolDefaults(boardOrEnv: string): BoardToolDefaults {
  const key = normalizeBoardId(boardOrEnv);
  const defaults = BOARD_TOOL_DEFAULTS[key];
  return defaults ? { ...defaults } : {};
}
