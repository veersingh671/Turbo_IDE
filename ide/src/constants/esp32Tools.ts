export interface Esp32ToolsOption<T extends string = string> {
  value: T;
  label: string;
}

export const BOARD_DEFINITIONS = [
  { name: 'ESP32 Dev Module', platform: 'Espressif 32', framework: 'Arduino', env: 'esp32dev', isEsp32: true },
  { name: 'ESP32-S3 DevKitC-1', platform: 'Espressif 32', framework: 'Arduino', env: 'esp32-s3-devkitc-1', isEsp32: true },
  { name: 'NodeMCU-32S', platform: 'Espressif 32', framework: 'Arduino', env: 'nodemcu-32s', isEsp32: true },
  { name: 'ESP32-C3 DevKitM-1', platform: 'Espressif 32', framework: 'Arduino', env: 'esp32-c3-devkitm-1', isEsp32: true },
  { name: 'Arduino Uno (ATmega328P)', platform: 'Atmel AVR', framework: 'Arduino', env: 'uno', isEsp32: false },
  { name: 'Arduino Nano (ATmega328P)', platform: 'Atmel AVR', framework: 'Arduino', env: 'nanoatmega328', isEsp32: false },
  { name: 'Arduino Mega 2560', platform: 'Atmel AVR', framework: 'Arduino', env: 'megaatmega2560', isEsp32: false },
  { name: 'Raspberry Pi Pico (RP2040)', platform: 'Raspberry Pi RP2040', framework: 'Arduino', env: 'pico', isEsp32: false },
  { name: 'Arduino Nano RP2040 Connect', platform: 'Raspberry Pi RP2040', framework: 'Arduino', env: 'nanorp2040connect', isEsp32: false },
  { name: 'STM32 BluePill (F103C8)', platform: 'ST STM32', framework: 'Arduino', env: 'bluepill_f103c8', isEsp32: false },
] as const;

export const CPU_FREQ_OPTIONS: Esp32ToolsOption[] = [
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
  { value: 'esptool', label: 'esptool (ESP32 Serial ROM)' },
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
  freertos: 'freertos/FreeRTOS.h',
  wire: 'Wire.h',
  wifi: 'WiFi.h',
};

export function resolveLibraryHeader(lib: { id: string; name: string; packageSpec?: string }): string {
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
