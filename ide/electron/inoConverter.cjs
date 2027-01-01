const fs = require('fs');
const path = require('path');
const AppPaths = require('./appPaths.cjs');
const BoardManifests = require('./boardManifests.cjs');

class InoConverter {
  static _findMainInoFile(sketchDir) {
    const files = fs.readdirSync(sketchDir).filter((file) => /\.ino$/i.test(file));
    if (files.length === 0) {
      throw new Error(`No .ino files found in directory: ${sketchDir}`);
    }
    const dirName = path.basename(sketchDir);
    const matchDir = files.find((file) => file.replace(/\.ino$/i, '').toLowerCase() === dirName.toLowerCase());
    return path.join(sketchDir, matchDir || files[0]);
  }

  static _sanitizeProjectName(value, fallback = 'ArduinoSketch') {
    const raw = String(value ?? '').trim();
    const safe = raw
      .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_')
      .replace(/[. ]+$/g, '')
      .trim();
    return safe && safe !== '.' && safe !== '..' ? safe : fallback;
  }

  /**
   * Universal Board profiles for automated platformio.ini generation
   */
  static BOARD_PROFILES = {
    esp32dev: {
      name: 'ESP32 Dev Module',
      platform: 'espressif32',
      board: 'esp32dev',
      framework: 'arduino',
      uploadSpeed: 460800,
      monitorSpeed: 115200,
      keywords: ['esp32', 'wroom', 'wifi', 'bluetooth', 'freertos', 'esp_now', 'espnow'],
    },
    'esp32-s3-devkitc-1': {
      name: 'ESP32-S3 DevKitC-1',
      platform: 'espressif32',
      board: 'esp32-s3-devkitc-1',
      framework: 'arduino',
      uploadSpeed: 460800,
      monitorSpeed: 115200,
      keywords: ['esp32s3', 'esp32-s3', 'usb cdc', 'tinyml'],
    },
    'waveshare-esp32-p4': {
      name: 'Waveshare ESP32-P4',
      platform: BoardManifests.PIOARDUINO_ESPRESSIF32_PLATFORM,
      platformShort: 'espressif32',
      board: 'waveshare-esp32-p4',
      mcu: 'esp32p4',
      variant: 'waveshare_p4_poe_eth',
      framework: 'arduino',
      uploadSpeed: 921600,
      monitorSpeed: 115200,
      fCpu: '360000000L',
      fFlash: '80000000L',
      flashMode: 'qio',
      flashSize: '16MB',
      partitions: 'default_16MB.csv',
      memoryType: 'qio_opi',
      extraBuildFlags: [
        '-DBOARD_HAS_PSRAM',
        '-DARDUINO_WAVESHARE_P4_POE_ETH',
        '-DARDUINO_USB_MODE=1',
        '-DARDUINO_USB_CDC_ON_BOOT=1',
      ],
      keywords: [
        'waveshare esp32-p4',
        'waveshare-esp32-p4',
        'waveshare_esp32_p4',
        'waveshare_p4_poe_eth',
        'esp32-p4',
        'esp32p4',
        'p4-nano',
        'p4-wifi6',
        'p4-poe',
      ],
    },
    uno: {
      name: 'Arduino Uno (ATmega328P)',
      platform: 'atmelavr',
      board: 'uno',
      framework: 'arduino',
      uploadSpeed: 115200,
      monitorSpeed: 9600,
      keywords: ['atmega328p', 'uno', 'avr'],
    },
    nanoatmega328: {
      name: 'Arduino Nano (ATmega328P)',
      platform: 'atmelavr',
      board: 'nanoatmega328',
      framework: 'arduino',
      uploadSpeed: 115200,
      monitorSpeed: 9600,
      keywords: ['nano', 'atmega328'],
    },
    megaatmega2560: {
      name: 'Arduino Mega 2560',
      platform: 'atmelavr',
      board: 'megaatmega2560',
      framework: 'arduino',
      uploadSpeed: 115200,
      monitorSpeed: 9600,
      keywords: ['mega', 'atmega2560', 'arduino mega'],
    },
    'nodemcu-32s': {
      name: 'NodeMCU-32S',
      platform: 'espressif32',
      board: 'nodemcu-32s',
      framework: 'arduino',
      uploadSpeed: 460800,
      monitorSpeed: 115200,
      keywords: ['nodemcu', '32s', 'esp32'],
    },
    'esp32-c3-devkitm-1': {
      name: 'ESP32-C3 DevKitM-1',
      platform: 'espressif32',
      board: 'esp32-c3-devkitm-1',
      framework: 'arduino',
      uploadSpeed: 460800,
      monitorSpeed: 115200,
      keywords: ['esp32-c3', 'c3', 'risc-v'],
    },
    nodemcuv2: {
      name: 'NodeMCU ESP8266 (ESP-12E)',
      platform: 'espressif8266',
      board: 'nodemcuv2',
      framework: 'arduino',
      uploadSpeed: 115200,
      monitorSpeed: 115200,
      keywords: ['esp8266', 'nodemcu', 'd1_mini', 'esp8266wifi'],
    },
    nanorp2040connect: {
      name: 'Arduino Nano RP2040 Connect',
      platform: 'raspberrypi',
      board: 'nanorp2040connect',
      framework: 'arduino',
      uploadSpeed: 115200,
      monitorSpeed: 115200,
      keywords: ['nano rp2040', 'rp2040 connect', 'raspberry pi pico'],
    },
    bluepill_f103c8: {
      name: 'STM32 BluePill (F103C8)',
      platform: 'ststm32',
      board: 'bluepill_f103c8',
      framework: 'arduino',
      uploadSpeed: 115200,
      monitorSpeed: 115200,
      keywords: ['stm32', 'f103', 'bluepill', 'cortex-m3', 'stlink'],
    },
    pico: {
      name: 'Raspberry Pi Pico (RP2040)',
      platform: 'raspberrypi',
      board: 'pico',
      framework: 'arduino',
      uploadSpeed: 115200,
      monitorSpeed: 115200,
      keywords: ['rp2040', 'pico', 'raspberry pi pico'],
    },
  };

  /**
   * Built-in framework headers that don't need external libraries
   */
  static BUILTIN_HEADERS = new Set([
    'arduino.h',
    'wprogram.h',
    'wire.h',
    'spi.h',
    'wifi.h',
    'wificlient.h',
    'wificlientsecure.h',
    'wifiserver.h',
    'wifiudp.h',
    'wifigeneric.h',
    'wifimulti.h',
    'wifiap.h',
    'wifista.h',
    'wifiscan.h',
    'network.h',
    'networkclientsecure.h',
    'dnsserver.h',
    'arduinoota.h',
    'asyncudp.h',
    'httpclient.h',
    'webserver.h',
    'esp8266webserver.h',
    'esp8266wifi.h',
    'esp8266httpclient.h',
    'esp8266httpupdate.h',
    'esp8266mdns.h',
    'user_interface.h',
    'ets_sys.h',
    'osapi.h',
    'esp_sntp.h',
    'esp_crt_bundle.h',
    'esp_mac.h',
    'esp_random.h',
    'esp_heap_caps.h',
    'esp_partition.h',
    'esp_flash.h',
    'esp_vfs.h',
    'esp_vfs_fat.h',
    'esp_ldo_regulator.h',
    'esp_hostedota.h',
    'esp_video.h',
    'esp_video_init.h',
    'esp_i2s.h',
    'esp_sr.h',
    'ethernet.h',
    'eth.h',
    'ffat.h',
    'esp_lcd_mipi_dsi.h',
    'esp_lcd_panel_ops.h',
    'esp_lcd_panel_io.h',
    'esp_cam_sensor.h',
    'esp_h264_enc_single.h',
    'driver/ppa.h',
    'driver/jpeg_encode.h',
    'driver/jpeg_decode.h',
    'driver/i2c_master.h',
    'driver/spi_common.h',
    'usb.h',
    'usbhid.h',
    'usbcdc.h',
    'time.h',
    'preferences.h',
    'eeprom.h',
    'fs.h',
    'spiffs.h',
    'littlefs.h',
    'sd.h',
    'sd_mmc.h',
    'update.h',
    'ticker.h',
    'bluetoothserial.h',
    'bledevice.h',
    'bleserver.h',
    'bleclient.h',
    'bleutils.h',
    'ble2902.h',
    'bleadvertising.h',
    'blescan.h',
    'blecharacteristic.h',
    'esp_now.h',
    'esp_wifi.h',
    'esp_system.h',
    'esp_timer.h',
    'esp_sleep.h',
    'esp_task_wdt.h',
    'esp_err.h',
    'esp_log.h',
    'esp_adc_cal.h',
    'esp_http_client.h',
    'esp_ota_ops.h',
    'esp_camera.h',
    'esp_bt.h',
    'esp_bt_main.h',
    'esp_gap_ble_api.h',
    'esp_gatts_api.h',
    'nvs_flash.h',
    'nvs.h',
    'driver/i2s.h',
    'driver/gpio.h',
    'driver/adc.h',
    'driver/ledc.h',
    'driver/uart.h',
    'driver/spi_master.h',
    'driver/i2c.h',
    'driver/rmt.h',
    'driver/pcnt.h',
    'driver/mcpwm.h',
    'driver/twai.h',
    'freertos/freertos.h',
    'freertos/task.h',
    'freertos/queue.h',
    'freertos/semphr.h',
    'freertos/timers.h',
    'freertos/event_groups.h',
    'hardwareserial.h',
    'pgmspace.h',
    'avr/pgmspace.h',
    'avr/io.h',
    'avr/interrupt.h',
    'avr/sleep.h',
    'avr/wdt.h',
    'math.h',
    'stdio.h',
    'stdlib.h',
    'string.h',
    'stdint.h',
    'stdbool.h',
    'stddef.h',
    'inttypes.h',
    'limits.h',
    'float.h',
    'ctype.h',
    'errno.h',
    'assert.h',
    'vector',
    'string',
    'map',
    'set',
    'unordered_map',
    'algorithm',
    'functional',
    'memory',
    'sstream',
    'iostream',
    'cmath',
    'cstdio',
    'cstdlib',
    'cstring',
    'cstdint',
    'project_config.h',
  ]);

  /**
   * Library catalog for automated lib_deps dependency resolution
   */
  static KNOWN_LIBRARIES = {
    'arduinojson.h': { name: 'ArduinoJson', packageSpec: 'bblanchon/ArduinoJson @ ^6.21.4' },
    'pubsubclient.h': { name: 'PubSubClient', packageSpec: 'knolleary/PubSubClient @ ^2.8' },
    'adafruit_neopixel.h': { name: 'Adafruit NeoPixel', packageSpec: 'adafruit/Adafruit NeoPixel @ ^1.12.0' },
    'dht.h': { name: 'DHT sensor library', packageSpec: 'adafruit/DHT sensor library @ ^1.4.6' },
    'dht_u.h': { name: 'DHT sensor library', packageSpec: 'adafruit/DHT sensor library @ ^1.4.6' },
    'adafruit_sensor.h': { name: 'Adafruit Unified Sensor', packageSpec: 'adafruit/Adafruit Unified Sensor @ ^1.1.14' },
    'adafruit_gfx.h': { name: 'Adafruit GFX Library', packageSpec: 'adafruit/Adafruit GFX Library @ ^1.11.9' },
    'adafruit_ssd1306.h': { name: 'Adafruit SSD1306', packageSpec: 'adafruit/Adafruit SSD1306 @ ^2.5.9' },
    'adafruit_sh110x.h': { name: 'Adafruit SH110X', packageSpec: 'adafruit/Adafruit SH110X @ ^2.1.10' },
    'adafruit_st7789.h': { name: 'Adafruit ST7735 and ST7789 Library', packageSpec: 'adafruit/Adafruit ST7735 and ST7789 Library @ ^1.10.3' },
    'adafruit_st7735.h': { name: 'Adafruit ST7735 and ST7789 Library', packageSpec: 'adafruit/Adafruit ST7735 and ST7789 Library @ ^1.10.3' },
    'adafruit_ili9341.h': { name: 'Adafruit ILI9341', packageSpec: 'adafruit/Adafruit ILI9341 @ ^1.6.0' },
    'fastled.h': { name: 'FastLED', packageSpec: 'fastled/FastLED @ ^3.6.0' },
    'liquidcrystal_i2c.h': { name: 'LiquidCrystal I2C', packageSpec: 'marcoschwartz/LiquidCrystal_I2C @ ^1.1.4' },
    'liquidcrystal.h': { name: 'LiquidCrystal', packageSpec: 'arduino-libraries/LiquidCrystal @ ^1.0.7' },
    'espasyncwebserver.h': { name: 'ESPAsyncWebServer', packageSpec: 'ESP32Async/ESPAsyncWebServer @ ^3.7.7' },
    'asynctcp.h': { name: 'AsyncTCP', packageSpec: 'ESP32Async/AsyncTCP @ ^3.3.8' },
    'espasynctcp.h': { name: 'ESPAsyncTCP', packageSpec: 'ESP32Async/ESPAsyncTCP @ ^2.0.0' },
    'tft_espi.h': { name: 'TFT_eSPI', packageSpec: 'bodmer/TFT_eSPI @ ^2.5.43' },
    'bounce2.h': { name: 'Bounce2', packageSpec: 'thomasfredericks/Bounce2 @ ^2.71.0' },
    'wifimanager.h': { name: 'WiFiManager', packageSpec: 'tzapu/WiFiManager @ ^2.0.17' },
    'servo.h': { name: 'Servo', packageSpec: 'arduino-libraries/Servo @ ^1.2.1' },
    'esp32servo.h': { name: 'ESP32Servo', packageSpec: 'madhephaestus/ESP32Servo @ ^1.1.2' },
    'rtclib.h': { name: 'RTClib', packageSpec: 'adafruit/RTClib @ ^2.1.3' },
    'adafruit_bme280.h': { name: 'Adafruit BME280', packageSpec: 'adafruit/Adafruit BME280 Library @ ^2.2.4' },
    'adafruit_bmp280.h': { name: 'Adafruit BMP280', packageSpec: 'adafruit/Adafruit BMP280 Library @ ^2.6.8' },
    'adafruit_mpu6050.h': { name: 'Adafruit MPU6050', packageSpec: 'adafruit/Adafruit MPU6050 @ ^2.2.6' },
    'mpu6050.h': { name: 'MPU6050', packageSpec: 'electroniccats/MPU6050 @ ^1.3.1' },
    'mpu6050_6axis_motionapps20.h': { name: 'MPU6050', packageSpec: 'electroniccats/MPU6050 @ ^1.3.1' },
    'i2cdev.h': { name: 'I2Cdevlib-Core', packageSpec: 'jrowberg/I2Cdevlib-Core' },
    'u8g2lib.h': { name: 'U8g2', packageSpec: 'olikraus/U8g2 @ ^2.35.15' },
    'irremote.h': { name: 'IRremote', packageSpec: 'z3t0/IRremote @ ^4.3.1' },
    'irremoteesp8266.h': { name: 'IRremoteESP8266', packageSpec: 'crankyoldgit/IRremoteESP8266 @ ^2.8.6' },
    'onewire.h': { name: 'OneWire', packageSpec: 'paulstoffregen/OneWire @ ^2.3.8' },
    'dallastemperature.h': { name: 'DallasTemperature', packageSpec: 'milesburton/DallasTemperature @ ^3.11.0' },
    'tinygpsplus.h': { name: 'TinyGPSPlus', packageSpec: 'mikalhart/TinyGPSPlus @ ^1.0.3' },
    'tinygps++.h': { name: 'TinyGPSPlus', packageSpec: 'mikalhart/TinyGPSPlus @ ^1.0.3' },
    'keypad.h': { name: 'Keypad', packageSpec: 'chris--a/Keypad @ ^3.1.1' },
    'stepper.h': { name: 'Stepper', packageSpec: 'arduino-libraries/Stepper @ ^1.1.4' },
    'accelstepper.h': { name: 'AccelStepper', packageSpec: 'waspinator/AccelStepper @ ^1.64' },
    'dfrobotdfplayermini.h': { name: 'DFRobotDFPlayerMini', packageSpec: 'dfrobot/DFRobotDFPlayerMini @ ^1.0.6' },
    'audio.h': { name: 'ESP32-audioI2S', packageSpec: 'https://github.com/schreibfaul1/ESP32-audioI2S.git' },
    'espsoftwareserial.h': { name: 'EspSoftwareSerial', packageSpec: 'plerup/EspSoftwareSerial @ ^8.2.0' },
    'softwareserial.h': { name: 'EspSoftwareSerial', packageSpec: 'plerup/EspSoftwareSerial @ ^8.2.0' },
    'taskscheduler.h': { name: 'TaskScheduler', packageSpec: 'arkhipenko/TaskScheduler @ ^3.7.0' },
    'simpletimer.h': { name: 'SimpleTimer', packageSpec: 'jfturcot/SimpleTimer' },
    'ntpclient.h': { name: 'NTPClient', packageSpec: 'arduino-libraries/NTPClient @ ^3.2.1' },
    'timelib.h': { name: 'Time', packageSpec: 'paulstoffregen/Time @ ^1.6.1' },
    'websocketsserver.h': { name: 'WebSockets', packageSpec: 'links2004/WebSockets @ ^2.4.1' },
    'websocketsclient.h': { name: 'WebSockets', packageSpec: 'links2004/WebSockets @ ^2.4.1' },
    'blynksimpleesp32.h': { name: 'Blynk', packageSpec: 'blynkkk/Blynk @ ^1.3.2' },
    'blynk.h': { name: 'Blynk', packageSpec: 'blynkkk/Blynk @ ^1.3.2' },
    'universaltelegrambot.h': { name: 'UniversalTelegramBot', packageSpec: 'witnessmenow/UniversalTelegramBot @ ^1.3.0' },
    'adafruit_ahtx0.h': { name: 'Adafruit AHTX0', packageSpec: 'adafruit/Adafruit AHTX0 @ ^2.0.5' },
    'adafruit_ina219.h': { name: 'Adafruit INA219', packageSpec: 'adafruit/Adafruit INA219 @ ^1.2.2' },
    'adafruit_vl53l0x.h': { name: 'Adafruit VL53L0X', packageSpec: 'adafruit/Adafruit_VL53L0X @ ^1.2.4' },
    'sparkfun_vl53l1x.h': { name: 'SparkFun VL53L1X', packageSpec: 'sparkfun/SparkFun VL53L1X 4m Laser Distance Sensor @ ^1.2.12' },
    'adafruit_ads1x15.h': { name: 'Adafruit ADS1X15', packageSpec: 'adafruit/Adafruit ADS1X15 @ ^2.5.0' },
    'adafruit_max31855.h': { name: 'Adafruit MAX31855', packageSpec: 'adafruit/Adafruit MAX31855 library @ ^1.4.0' },
    'adafruit_max31865.h': { name: 'Adafruit MAX31865', packageSpec: 'adafruit/Adafruit MAX31865 library @ ^1.6.2' },
    'adafruit_mcp23x17.h': { name: 'Adafruit MCP23017', packageSpec: 'adafruit/Adafruit MCP23017 Arduino Library @ ^2.3.2' },
    'adafruit_mcp23017.h': { name: 'Adafruit MCP23017', packageSpec: 'adafruit/Adafruit MCP23017 Arduino Library @ ^2.3.2' },
    'adafruit_sht31.h': { name: 'Adafruit SHT31', packageSpec: 'adafruit/Adafruit SHT31 Library @ ^2.2.2' },
    'encoder.h': { name: 'Encoder', packageSpec: 'paulstoffregen/Encoder @ ^1.4.4' },
    'rotaryencoder.h': { name: 'RotaryEncoder', packageSpec: 'mathertel/RotaryEncoder @ ^1.5.3' },
    'ledcontrol.h': { name: 'LedControl', packageSpec: 'wayoda/LedControl @ ^1.0.6' },
    'tm1637display.h': { name: 'TM1637', packageSpec: 'avishorp/TM1637 @ ^1.2.0' },
    'md_parola.h': { name: 'MD_Parola', packageSpec: 'majicdesigns/MD_Parola @ ^3.7.1' },
    'md_max72xx.h': { name: 'MD_MAX72XX', packageSpec: 'majicdesigns/MD_MAX72XX @ ^3.5.1' },
    'esp32encoder.h': { name: 'ESP32Encoder', packageSpec: 'madhephaestus/ESP32Encoder @ ^0.10.2' },
    'hx711.h': { name: 'HX711', packageSpec: 'bogde/HX711 @ ^0.7.5' },
    'mfrc522.h': { name: 'MFRC522', packageSpec: 'miguelbalboa/rfid @ ^1.4.11' },
    'arduino_gfx_library.h': { name: 'GFX Library for Arduino', packageSpec: 'moononournation/GFX Library for Arduino @ ^1.6.0' },
    'lvgl.h': { name: 'lvgl', packageSpec: 'lvgl/lvgl @ ^9.3.0' },
    'esp_display_panel.hpp': { name: 'ESP32_Display_Panel', packageSpec: 'lzw655/ESP32_Display_Panel @ ^1.0.5' },
    'esp_panel_library.h': { name: 'ESP32_Display_Panel', packageSpec: 'lzw655/ESP32_Display_Panel @ ^1.0.5' },
    'esp_io_expander.hpp': { name: 'ESP32_IO_Expander', packageSpec: 'lzw655/ESP32_IO_Expander @ ^1.1.0' },
    'esp_ioexpander_library.h': { name: 'ESP32_IO_Expander', packageSpec: 'lzw655/ESP32_IO_Expander @ ^1.1.0' },
    'esp_lib_utils.h': { name: 'esp-lib-utils', packageSpec: 'esp-arduino-libs/esp-lib-utils @ ^0.3.0' },
    'sensorlib.h': { name: 'SensorLib', packageSpec: 'lewisxhe/SensorLib @ ^0.5.2' },
    'touchdrvgt911.hpp': { name: 'SensorLib', packageSpec: 'lewisxhe/SensorLib @ ^0.5.2' },
    'xpowerslib.h': { name: 'XPowersLib', packageSpec: 'lewisxhe/XPowersLib @ ^0.3.3' },
    'tamc_gt911.h': { name: 'TAMC_GT911', packageSpec: 'tamctec/TAMC_GT911 @ ^1.0.2' },
    'bb_captouch.h': { name: 'bb_captouch', packageSpec: 'bitbank2/bb_captouch @ ^1.3.0' },
  };

  static readLibraryInfo(folderPath, defaults = {}) {
    const folderName = path.basename(folderPath);
    const propsFile = path.join(folderPath, 'library.properties');
    const pioJsonFile = path.join(folderPath, 'library.json');

    let libName = folderName;
    let version = '1.0.0';
    let author = defaults.author || 'Turbo IDE Library';
    let desc = defaults.desc || `Installed in ${path.basename(path.dirname(folderPath))}`;
    let declaredIncludes = [];

    if (fs.existsSync(propsFile)) {
      try {
        const props = fs.readFileSync(propsFile, 'utf8');
        const nameM = props.match(/^name=(.*)$/m);
        const verM = props.match(/^version=(.*)$/m);
        const authM = props.match(/^author=(.*)$/m);
        const descM = props.match(/^(?:sentence|paragraph)=(.*)$/m);
        const includesM = props.match(/^includes=(.*)$/m);
        if (nameM && nameM[1].trim()) libName = nameM[1].trim();
        if (verM && verM[1].trim()) version = verM[1].trim();
        if (authM && authM[1].trim()) author = authM[1].trim();
        if (descM && descM[1].trim()) desc = descM[1].trim();
        if (includesM) {
          declaredIncludes = includesM[1]
            .split(',')
            .map((item) => item.trim())
            .filter(Boolean);
        }
      } catch {}
    } else if (fs.existsSync(pioJsonFile)) {
      try {
        const manifest = JSON.parse(fs.readFileSync(pioJsonFile, 'utf8'));
        if (manifest.name) libName = String(manifest.name);
        if (manifest.version) version = String(manifest.version);
        if (Array.isArray(manifest.authors) && manifest.authors[0]?.name) {
          author = String(manifest.authors[0].name);
        } else if (typeof manifest.author === 'string' && manifest.author) {
          author = manifest.author;
        }
        if (manifest.description) desc = String(manifest.description);
      } catch {}
    }

    return {
      folderPath,
      folderName,
      libName,
      version,
      author,
      desc,
      declaredIncludes,
    };
  }

  static BOARD_ALIASES = {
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

  static resolveBoardProfileKey(envKey) {
    const raw = String(envKey || '').trim();
    if (!raw) return '';
    if (this.BOARD_PROFILES[raw]) return raw;
    const aliased = this.BOARD_ALIASES[raw.toLowerCase()];
    if (aliased && this.BOARD_PROFILES[aliased]) return aliased;
    const byBoard = Object.entries(this.BOARD_PROFILES).find(
      ([, prof]) => prof.board.toLowerCase() === raw.toLowerCase()
    );
    return byBoard ? byBoard[0] : '';
  }

  static _normalizeLibLookupKey(value) {
    return String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  static indexLibraryHeaders(info, librariesMap, folderMap) {
    if (!info?.folderPath) return;
    folderMap.set(info.folderName.toLowerCase(), info);
    folderMap.set(info.libName.toLowerCase(), info);
    const normFolder = this._normalizeLibLookupKey(info.folderName);
    const normLib = this._normalizeLibLookupKey(info.libName);
    if (normFolder.length >= 2) folderMap.set(normFolder, info);
    if (normLib.length >= 2) folderMap.set(normLib, info);

    // Find headers recursively in root, src/, and include/ (skipping examples/tests/docs/extras)
    const ignoredDirs = new Set(['examples', 'example', 'test', 'tests', 'extras', 'extra', 'doc', 'docs', '.git', '.pio']);
    const scanHeaderTree = (baseDir, currentDir, depth) => {
      if (!fs.existsSync(currentDir) || depth > 3) return;
      let entries;
      try {
        entries = fs.readdirSync(currentDir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        const full = path.join(currentDir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name.startsWith('.') || ignoredDirs.has(entry.name.toLowerCase())) continue;
          scanHeaderTree(baseDir, full, depth + 1);
        } else if (entry.isFile() && /\.(h|hpp)$/i.test(entry.name)) {
          librariesMap.set(entry.name.toLowerCase(), info);
          const rel = path.relative(baseDir, full).replace(/\\/g, '/').toLowerCase();
          if (rel && rel !== entry.name.toLowerCase()) {
            librariesMap.set(rel, info);
          }
        }
      }
    };

    try {
      for (const entry of fs.readdirSync(info.folderPath, { withFileTypes: true })) {
        if (entry.isFile() && /\.(h|hpp)$/i.test(entry.name)) {
          librariesMap.set(entry.name.toLowerCase(), info);
        }
      }
    } catch {}
    for (const sub of ['src', 'include']) {
      const subPath = path.join(info.folderPath, sub);
      scanHeaderTree(subPath, subPath, 0);
    }
    for (const declared of info.declaredIncludes || []) {
      librariesMap.set(declared.toLowerCase(), info);
    }
  }

  static _findLocalLibraryForHeader(rawHeader, librariesMap, folderMap) {
    const headerLower = String(rawHeader || '').trim().toLowerCase();
    if (!headerLower) return null;
    const baseHeaderLower = path.basename(headerLower);
    const stemRaw = baseHeaderLower.replace(/\.(h|hpp)$/i, '');
    const stemNorm = this._normalizeLibLookupKey(stemRaw);
    return (
      librariesMap.get(headerLower) ||
      librariesMap.get(baseHeaderLower) ||
      folderMap.get(stemRaw) ||
      (stemNorm.length >= 3 ? folderMap.get(stemNorm) : null) ||
      null
    );
  }

  /**
   * Scans Turbo IDE's dedicated managed libraries folder only.
   * Never reads Arduino IDE or other shared application directories.
   */
  static scanManagedLibraries(managedLibDir = null) {
    const root = managedLibDir || AppPaths.resolveTurboPaths({ env: process.env }).librariesDir;
    const librariesMap = new Map(); // headerLower -> { folderPath, libName, version, author, desc }
    const folderMap = new Map();    // folderNameLower -> { folderPath, libName, version, author, desc }

    if (!root || !fs.existsSync(root)) {
      return { librariesMap, folderMap };
    }

    try {
      const entries = fs.readdirSync(root, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isDirectory() || entry.name.startsWith('.') || entry.name.startsWith('_temp_')) continue;
        const info = this.readLibraryInfo(path.join(root, entry.name), {
          author: 'Turbo IDE Library',
          desc: `Installed in ${path.basename(root)}`,
        });
        this.indexLibraryHeaders(info, librariesMap, folderMap);
      }
    } catch {}

    return { librariesMap, folderMap };
  }

  /**
   * Finds the Arduino library that owns a sketch, when the sketch lives inside
   * that library's tree (for example its examples/ folder). Only walks the
   * sketch's own ancestors; it never scans shared Arduino library directories.
   */
  static findOwningLibrary(inoPath) {
    if (!inoPath) return null;
    const resolved = path.resolve(inoPath);
    let startDir = path.dirname(resolved);
    try {
      if (fs.existsSync(resolved) && fs.statSync(resolved).isDirectory()) {
        startDir = resolved;
      }
    } catch {}

    let dir = startDir;
    while (true) {
      if (
        fs.existsSync(path.join(dir, 'library.properties')) ||
        fs.existsSync(path.join(dir, 'library.json'))
      ) {
        const info = this.readLibraryInfo(dir, {
          author: 'Local Arduino Library',
          desc: `Local library at ${dir}`,
        });
        info.isOwningLibrary = true;
        return info;
      }
      const parent = path.dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
    return null;
  }

  /**
   * Resolves local libraries available to a sketch: Turbo IDE managed libraries
   * plus the sketch's own owning library (if converting an example inside it).
   */
  static resolveSketchLibraries(inoPath, managedLibDir = null) {
    const { librariesMap, folderMap } = this.scanManagedLibraries(managedLibDir);
    const owningLibrary = this.findOwningLibrary(inoPath);
    if (owningLibrary) {
      this.indexLibraryHeaders(owningLibrary, librariesMap, folderMap);
    }
    return { librariesMap, folderMap, owningLibrary };
  }

  static _hasExplicitBoardMatch(code) {
    const lower = String(code || '').toLowerCase();
    for (const profile of Object.values(this.BOARD_PROFILES)) {
      for (const kw of profile.keywords) {
        if (lower.includes(kw.toLowerCase())) return true;
      }
    }
    return false;
  }

  /**
   * Detects target microcontroller board from source code comments and includes
   */
  static detectBoardFromCode(code) {
    const lower = code.toLowerCase();
    const candidates = [];
    for (const [envKey, profile] of Object.entries(this.BOARD_PROFILES)) {
      for (const kw of profile.keywords) {
        if (lower.includes(kw.toLowerCase())) candidates.push({ envKey, score: kw.length });
      }
    }
    if (candidates.length > 0) {
      candidates.sort((a, b) => b.score - a.score);
      return candidates[0].envKey;
    }
    return 'esp32dev'; // Default modern embedded target
  }

  static _stripCommentsForIncludeScan(code) {
    return String(code || '')
      .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\r\n]/g, ' '))
      .replace(/\/\/.*$/gm, '');
  }

  static _stripDefaultParamValues(params) {
    const trimmed = String(params || '').trim();
    if (!trimmed || !trimmed.includes('=')) return trimmed;
    let out = '';
    let depthParen = 0;
    let depthAngle = 0;
    let inQuote = null;
    let skippingDefault = false;
    for (let i = 0; i < trimmed.length; i += 1) {
      const ch = trimmed[i];
      const prev = i > 0 ? trimmed[i - 1] : '';
      if (inQuote) {
        if (!skippingDefault) out += ch;
        if (ch === inQuote && prev !== '\\') inQuote = null;
        continue;
      }
      if (ch === '"' || ch === "'") {
        inQuote = ch;
        if (!skippingDefault) out += ch;
        continue;
      }
      if (ch === '(' || ch === '{') depthParen += 1;
      else if ((ch === ')' || ch === '}') && depthParen > 0) depthParen -= 1;
      else if (ch === '<') depthAngle += 1;
      else if (ch === '>' && depthAngle > 0) depthAngle -= 1;

      if (skippingDefault) {
        if (ch === ',' && depthParen === 0 && depthAngle === 0) {
          skippingDefault = false;
          out += ch;
        }
        continue;
      }
      if (ch === '=' && depthParen === 0 && depthAngle === 0) {
        skippingDefault = true;
        out = out.replace(/[ \t]+$/, '');
        continue;
      }
      out += ch;
    }
    return out.trim();
  }

  /**
   * Extracts function signatures and generates C++ forward declarations
   */
  static extractFunctionPrototypes(code) {
    // Strip string literals and comments to avoid false positives
    const cleanCode = code
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '')
      .replace(/"(?:[^"\\]|\\.)*"/g, '""');

    const reserved = new Set(['if', 'else', 'while', 'for', 'switch', 'catch', 'setup', 'loop']);
    const prototypes = [];
    const lines = cleanCode.split(/\r?\n/);
    let braceDepth = 0;

    for (let idx = 0; idx < lines.length; idx += 1) {
      const line = lines[idx];
      if (braceDepth === 0) {
        let match = line.match(
          /^[ \t]*([a-zA-Z_][a-zA-Z0-9_:*&<> ]*?\*?)[ \t]+([a-zA-Z_][a-zA-Z0-9_]*)[ \t]*\(([^)]*)\)[ \t]*(?:const)?[ \t]*\{/
        );
        if (!match && /^[ \t]*[a-zA-Z_].*\)[ \t]*(?:const)?[ \t]*$/.test(line)) {
          const nextNonEmpty = lines.slice(idx + 1).find((l) => l.trim().length > 0);
          if (nextNonEmpty && /^[ \t]*\{/.test(nextNonEmpty)) {
            match = line.match(
              /^[ \t]*([a-zA-Z_][a-zA-Z0-9_:*&<> ]*?\*?)[ \t]+([a-zA-Z_][a-zA-Z0-9_]*)[ \t]*\(([^)]*)\)[ \t]*(?:const)?[ \t]*$/
            );
          }
        }
        if (match) {
          const returnTypePart = match[1].trim();
          const funcName = match[2].trim();
          const params = this._stripDefaultParamValues(match[3]);

          if (
            !reserved.has(funcName) &&
            !returnTypePart.includes('class') &&
            !returnTypePart.includes('struct') &&
            !returnTypePart.includes('namespace') &&
            !returnTypePart.includes('return') &&
            !/\belse\b/.test(returnTypePart)
          ) {
            prototypes.push(`${returnTypePart} ${funcName}(${params});`);
          }
        }
      }

      for (const ch of line) {
        if (ch === '{') braceDepth += 1;
        else if (ch === '}' && braceDepth > 0) braceDepth -= 1;
      }
    }

    return prototypes;
  }

  static _collectSketchFiles(parentDir, mainInoFile) {
    const siblingInos = [];
    const accompanyingFiles = [];
    const ignoredDirs = new Set(['.git', '.pio', 'node_modules']);
    const collect = (dir, relPrefix = '') => {
      if (!fs.existsSync(dir)) return;
      let entries;
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        if (entry.name.startsWith('.') || ignoredDirs.has(entry.name.toLowerCase())) continue;
        const fullPath = path.join(dir, entry.name);
        const relName = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
        if (entry.isDirectory()) {
          // Arduino sketch tabs are only siblings of the main sketch. Companion
          // C/C++ files may be nested under src/ and include/.
          if (relPrefix === '' && entry.name.toLowerCase() !== 'src' && entry.name.toLowerCase() !== 'include') continue;
          collect(fullPath, relName);
        } else if (entry.isFile()) {
          if (!relPrefix && /\.ino$/i.test(entry.name) && path.resolve(fullPath) !== path.resolve(mainInoFile)) {
            siblingInos.push({ name: entry.name, path: fullPath });
          } else if (/\.(h|hpp|cpp|c)$/i.test(entry.name)) {
            const root = relPrefix.toLowerCase().startsWith('include') ? 'include' : relPrefix.toLowerCase().startsWith('src') ? 'src' : '';
            const relativePath = root ? relName.slice(root.length + 1) : entry.name;
            accompanyingFiles.push({
              name: entry.name,
              relName,
              relativePath,
              path: fullPath,
              type: /\.(h|hpp)$/i.test(entry.name) ? 'header' : 'source',
            });
          }
        }
      }
    };
    collect(parentDir);
    return { siblingInos, accompanyingFiles };
  }

  /**
   * Analyzes an Arduino sketch without modifying disk yet, providing complete
   * library resolution, board suggestion, and multi-file breakdown for beginners.
   */
  static analyzeSketch(inoPath, targetProjectDir = null, options = {}) {
    if (!fs.existsSync(inoPath)) {
      throw new Error(`Arduino file or folder not found: ${inoPath}`);
    }

    const stats = fs.statSync(inoPath);
    let mainInoFile = inoPath;
    let sketchDir = path.dirname(inoPath);

    if (stats.isDirectory()) {
      sketchDir = inoPath;
      mainInoFile = this._findMainInoFile(sketchDir);
    }

    const sketchName = path.basename(mainInoFile).replace(/\.ino$/i, '');
    const parentDir = path.dirname(mainInoFile);

    // Discover sibling .ino files and companion files recursively under src/ and include/.
    const { siblingInos, accompanyingFiles } = this._collectSketchFiles(parentDir, mainInoFile);

    // Read full sketch text across all .ino files AND accompanying .h/.hpp/.cpp/.c files
    // so libraries included only in companion headers/sources are detected too.
    let fullContent = fs.readFileSync(mainInoFile, 'utf8');
    for (const sib of siblingInos) {
      try {
        fullContent += '\n\n' + fs.readFileSync(sib.path, 'utf8');
      } catch {}
    }
    let scanContent = fullContent;
    for (const acc of accompanyingFiles) {
      try {
        scanContent += '\n\n' + fs.readFileSync(acc.path, 'utf8');
      } catch {}
    }

    // Auto-detect board
    const detectedBoardKey = this.detectBoardFromCode(scanContent);
    const detectedBoardMatched = this._hasExplicitBoardMatch(scanContent);
    const detectedBoard = this.BOARD_PROFILES[detectedBoardKey] || this.BOARD_PROFILES.esp32dev;

    // Scan Turbo IDE managed libraries and the owning library of an example sketch
    const { librariesMap, folderMap } = this.resolveSketchLibraries(mainInoFile, options.managedLibDir);

    // Check projectDir if provided for already installed libraries or existing platformio.ini
    const existingLibDeps = new Set();
    const existingLibDirs = new Set();

    if (targetProjectDir && fs.existsSync(targetProjectDir)) {
      const iniPath = path.join(targetProjectDir, 'platformio.ini');
      if (fs.existsSync(iniPath)) {
        try {
          const iniText = fs.readFileSync(iniPath, 'utf8');
          let inLibDeps = false;
          for (const line of iniText.split(/\r?\n/)) {
            const trimmed = line.trim();
            if (/^lib_deps\s*=/i.test(trimmed)) {
              inLibDeps = true;
              const inlineSpec = trimmed.slice(trimmed.indexOf('=') + 1).trim();
              if (inlineSpec) existingLibDeps.add(inlineSpec.toLowerCase());
              continue;
            }
            if (inLibDeps) {
              if (trimmed.startsWith('[') || (line.length > 0 && !/^\s/.test(line) && trimmed.includes('='))) {
                inLibDeps = false;
              } else if (trimmed && !trimmed.startsWith(';') && !trimmed.startsWith('#')) {
                existingLibDeps.add(trimmed.toLowerCase());
              }
            }
          }
        } catch {}
      }

      const libDir = path.join(targetProjectDir, 'lib');
      if (fs.existsSync(libDir)) {
        try {
          for (const d of fs.readdirSync(libDir)) {
            existingLibDirs.add(d.toLowerCase());
          }
        } catch {}
      }
    }

    // Extract all active (uncommented) #include statements across .ino AND accompanying .h/.cpp files
    const includeRegex = /^[ \t]*#include[ \t]+[<"]([^>"]+)[>"]/gm;
    const uncommentedContent = this._stripCommentsForIncludeScan(scanContent);
    const detectedLibraries = [];
    const seenHeaders = new Set();
    let match;

    while ((match = includeRegex.exec(uncommentedContent)) !== null) {
      const rawHeader = match[1].trim();
      const headerLower = rawHeader.toLowerCase();

      if (seenHeaders.has(headerLower)) continue;
      seenHeaders.add(headerLower);

      // Check if it's a local header in the sketch folder
      const baseHeaderLower = path.basename(headerLower);
      const isLocalSketchHeader = accompanyingFiles.some(
        (f) =>
          f.type === 'header' &&
          (f.name.toLowerCase() === headerLower ||
            f.name.toLowerCase() === baseHeaderLower ||
            (f.relName && f.relName.toLowerCase() === headerLower))
      );

      if (isLocalSketchHeader) {
        detectedLibraries.push({
          header: rawHeader,
          name: rawHeader,
          category: 'local_header',
          categoryLabel: 'Sketch Header',
          status: 'included_in_sketch',
          statusText: 'Copied from sketch into include/',
          packageSpec: null,
          selected: false,
          description: `Local file inside sketch folder (${rawHeader})`,
        });
        continue;
      }

      // Check if built-in
      if (this.BUILTIN_HEADERS.has(headerLower)) {
        detectedLibraries.push({
          header: rawHeader,
          name: rawHeader.replace(/\.h$/i, ''),
          category: 'builtin',
          categoryLabel: 'Built-in Framework',
          status: 'ready',
          statusText: 'Provided automatically by microcontroller framework',
          packageSpec: null,
          selected: false,
          description: 'Standard Arduino / ESP-IDF system library (no download needed)',
        });
        continue;
      }

      // Check Turbo IDE managed libraries or the sketch's owning local library first (offline & instant)
      const localArduino = this._findLocalLibraryForHeader(rawHeader, librariesMap, folderMap);
      if (localArduino) {
        const isOwningLibrary = Boolean(localArduino.isOwningLibrary);
        const alreadyInLib = existingLibDirs.has(localArduino.libName.toLowerCase()) || existingLibDirs.has(localArduino.folderName.toLowerCase());

        detectedLibraries.push({
          header: rawHeader,
          name: localArduino.libName,
          category: 'managed_library',
          categoryLabel: isOwningLibrary ? 'Example Library' : 'Turbo IDE Library',
          packageSpec: localArduino.libName,
          localPath: localArduino.folderPath,
          status: alreadyInLib ? 'already_installed' : 'ready_to_copy',
          statusText: alreadyInLib
            ? 'Already present in project lib/'
            : isOwningLibrary
              ? 'Will be auto-copied from the example library into project lib/'
              : 'Will be auto-copied from Turbo IDE libraries into project lib/',
          selected: !alreadyInLib,
          description: `${localArduino.author} (v${localArduino.version}) - ${localArduino.desc}`,
        });
        continue;
      }

      // Check known library catalog
      const known = this.KNOWN_LIBRARIES[headerLower];
      if (known) {
        const specName = known.packageSpec.split('@')[0].trim().toLowerCase();
        const alreadyInIni = Array.from(existingLibDeps).some(
          (dep) => dep.includes(specName) || dep.includes(known.name.toLowerCase())
        );
        const alreadyInLib = existingLibDirs.has(known.name.toLowerCase());

        detectedLibraries.push({
          header: rawHeader,
          name: known.name,
          category: 'registry',
          categoryLabel: 'PlatformIO Registry',
          packageSpec: known.packageSpec,
          status: alreadyInIni || alreadyInLib ? 'already_installed' : 'ready_to_install',
          statusText: alreadyInIni
            ? 'Already configured in platformio.ini'
            : alreadyInLib
            ? 'Already present in project lib/'
            : 'Will be auto-installed into project lib/',
          selected: !alreadyInIni && !alreadyInLib,
          description: `Auto-installs package: ${known.packageSpec}`,
        });
        continue;
      }

      // Unknown or custom library (can still be auto-searched and installed during conversion)
      detectedLibraries.push({
        header: rawHeader,
        name: rawHeader.replace(/\.h$/i, ''),
        category: 'unknown',
        categoryLabel: 'Auto-Search Registry',
        packageSpec: null,
        status: 'auto_search',
        statusText: 'Will search Arduino & PlatformIO registries and install into project lib/',
        selected: true,
        description: `Header not in built-in catalog; will auto-search online registries for "${rawHeader}"`,
      });
    }

    return {
      success: true,
      sketchName,
      mainInoFile,
      sketchDir: parentDir,
      siblingInos,
      accompanyingFiles,
      detectedBoard: detectedBoardKey,
      detectedBoardMatched,
      boardProfile: detectedBoard,
      boardProfiles: this.BOARD_PROFILES,
      detectedLibraries,
      lineCount: fullContent.split(/\r?\n/).length,
      currentWorkspacePath: targetProjectDir,
    };
  }

  /**
   * Safely adds or updates lib_deps in an existing or new platformio.ini
   * without overwriting custom build flags or environment configs!
   */
  static updatePlatformioIniWithDependencies(iniPath, libSpecsToAdd, profile = null) {
    const projectDir = path.dirname(iniPath);
    const targetProfile = profile || this.BOARD_PROFILES.esp32dev;
    const wroteManifest = BoardManifests.ensureProjectBoardManifest(projectDir, targetProfile.board);

    if (!fs.existsSync(iniPath)) {
      // Create new platformio.ini
      let iniContent =
        `; ==============================================================================\n` +
        `; PlatformIO Project Configuration (Turbo IDE TurboEngine)\n` +
        `; Target Microcontroller: ${targetProfile.name}\n` +
        `; ==============================================================================\n\n` +
        `[platformio]\n` +
        `default_envs = ${targetProfile.board}\n` +
        `src_dir = src\n` +
        `include_dir = include\n` +
        (wroteManifest ? `boards_dir = boards\n` : '') +
        `\n` +
        `${BoardManifests.buildEnvConfigLines(targetProfile).join('\n')}\n`;

      const uniqueSpecs = [...new Set(libSpecsToAdd || [])];
      if (uniqueSpecs.length > 0) {
        iniContent += `lib_deps =\n${uniqueSpecs.map((spec) => `    ${spec}`).join('\n')}\n`;
      }

      fs.writeFileSync(iniPath, iniContent, 'utf8');
      return { updated: true, added: uniqueSpecs };
    }

    // Merge into existing platformio.ini
    const content = fs.readFileSync(iniPath, 'utf8');
    const lines = content.split(/\r?\n/);
    const sectionHeader = /^\s*\[([^\]]+)\]\s*$/;
    const targetSectionName = `env:${targetProfile.board}`.toLowerCase();
    const sections = [];
    for (let i = 0; i < lines.length; i++) {
      const match = lines[i].match(sectionHeader);
      if (match) {
        if (sections.length > 0) sections[sections.length - 1].end = i;
        sections.push({ name: match[1].trim().toLowerCase(), start: i, end: lines.length });
      }
    }

    if (wroteManifest) {
      const pioSec = sections.find((s) => s.name === 'platformio');
      if (pioSec && !lines.slice(pioSec.start, pioSec.end).some((l) => /^\s*boards_dir\s*=/i.test(l))) {
        lines.splice(pioSec.start + 1, 0, 'boards_dir = boards');
        for (const s of sections) {
          if (s.start > pioSec.start) s.start += 1;
          if (s.end > pioSec.start) s.end += 1;
        }
      }
    }

    const targetEnvironmentSection = sections.find((section) => section.name === targetSectionName);
    const commonEnvironmentSection = sections.find((section) => section.name === 'env');
    let targetSection = targetEnvironmentSection || commonEnvironmentSection;

    // A sketch may be converted to a board that is not present in the current
    // workspace. Add a real environment section instead of silently placing
    // dependencies in a generic section that PlatformIO may not use.
    if (!targetEnvironmentSection && !commonEnvironmentSection) {
      const environmentBlock = [
        '',
        ...BoardManifests.buildEnvConfigLines(targetProfile),
        '',
      ];
      lines.push(...environmentBlock);
      fs.writeFileSync(iniPath, lines.join('\n'), 'utf8');
      return this.updatePlatformioIniWithDependencies(iniPath, libSpecsToAdd, targetProfile);
    }
    const sectionStart = targetSection ? targetSection.start : -1;
    const sectionEnd = targetSection ? targetSection.end : lines.length;
    const existingSpecs = new Set();
    const extractName = (spec) => spec.split('@')[0].trim().toLowerCase();

    for (const section of [commonEnvironmentSection, targetEnvironmentSection]) {
      if (!section) continue;
      let inLibDeps = false;
      for (let i = section.start + 1; i < section.end; i++) {
        const line = lines[i];
        const trimmed = line.trim();
        if (/^\s*lib_deps\s*=/i.test(line)) {
          inLibDeps = true;
          const inlineSpec = line.slice(line.indexOf('=') + 1).trim();
          if (inlineSpec) existingSpecs.add(extractName(inlineSpec));
        } else if (inLibDeps) {
          if (trimmed && !/^\s/.test(line)) {
            inLibDeps = false;
          } else if (trimmed && !/^\s*[;#]/.test(line)) {
            existingSpecs.add(extractName(trimmed));
          }
        }
      }
    }

    const specsToInsert = [...new Set(libSpecsToAdd || [])].filter(
      (spec) => !existingSpecs.has(extractName(spec))
    );
    if (specsToInsert.length === 0) {
      return { updated: false, added: [] };
    }

    if (!targetSection) {
      const firstEnvironment = sections.find((section) => section.name.startsWith('env:'));
      const insertionIndex = firstEnvironment ? firstEnvironment.start : lines.length;
      const block = ['[env]', 'lib_deps =', ...specsToInsert.map((spec) => `    ${spec}`), ''];
      if (insertionIndex > 0 && lines[insertionIndex - 1].trim()) block.unshift('');
      lines.splice(insertionIndex, 0, ...block);
    } else {
      let libDepsIndex = -1;
      for (let i = sectionStart + 1; i < sectionEnd; i++) {
        if (/^\s*lib_deps\s*=/i.test(lines[i])) {
          libDepsIndex = i;
          break;
        }
      }

      if (libDepsIndex === -1) {
        let insertionIndex = sectionEnd;
        while (insertionIndex > sectionStart + 1 && !lines[insertionIndex - 1].trim()) insertionIndex--;
        lines.splice(insertionIndex, 0, 'lib_deps =', ...specsToInsert.map((spec) => `    ${spec}`));
      } else {
        let insertionIndex = libDepsIndex + 1;
        while (
          insertionIndex < sectionEnd &&
          (!lines[insertionIndex].trim() || /^\s/.test(lines[insertionIndex]))
        ) {
          insertionIndex++;
        }
        while (insertionIndex > libDepsIndex + 1 && !lines[insertionIndex - 1].trim()) insertionIndex--;
        lines.splice(insertionIndex, 0, ...specsToInsert.map((spec) => `    ${spec}`));
      }
    }

    fs.writeFileSync(iniPath, lines.join('\n'), 'utf8');
    return { updated: true, added: specsToInsert };
  }

  /**
   * Backs up existing multi-file firmware if present, allowing clean standalone sketch testing
   */
  static backupExistingFirmware(targetDir) {
    const srcDir = path.join(targetDir, 'src');
    if (!fs.existsSync(srcDir)) return false;

    const files = fs.readdirSync(srcDir);
    const hasOtherFiles = files.some((f) => f !== 'main.cpp');
    if (!hasOtherFiles) return false;

    const backupBase = path.join(targetDir, '.backup_firmware');
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupDir = path.join(backupBase, `firmware_${timestamp}`);
    fs.mkdirSync(backupDir, { recursive: true });

    // Copy entire src/ to backup
    this.copyRecursiveSync(srcDir, path.join(backupDir, 'src'));

    // Move non-main files out so the sketch is isolated
    for (const f of files) {
      if (f !== 'main.cpp') {
        const fullPath = path.join(srcDir, f);
        fs.rmSync(fullPath, { recursive: true, force: true });
      }
    }

    // Save latest backup marker
    fs.writeFileSync(path.join(backupBase, 'latest_backup.txt'), backupDir, 'utf8');
    return backupDir;
  }

  /**
   * Restores the previous multi-file firmware
   */
  static restorePreviousFirmware(targetDir) {
    const backupBase = path.join(targetDir, '.backup_firmware');
    const markerFile = path.join(backupBase, 'latest_backup.txt');
    if (!fs.existsSync(markerFile)) {
      throw new Error('No previous firmware backup found to restore.');
    }

    const latestDir = fs.readFileSync(markerFile, 'utf8').trim();
    const backupSrc = path.join(latestDir, 'src');
    if (!fs.existsSync(backupSrc)) {
      throw new Error('Backup source directory does not exist.');
    }

    const targetSrc = path.join(targetDir, 'src');
    fs.rmSync(targetSrc, { recursive: true, force: true });
    this.copyRecursiveSync(backupSrc, targetSrc);
    return { success: true, restoredFrom: latestDir };
  }

  static copyRecursiveSync(src, dest) {
    const exists = fs.existsSync(src);
    const stats = exists && fs.statSync(src);
    const isDirectory = exists && stats.isDirectory();
    if (isDirectory) {
      if (!fs.existsSync(dest)) fs.mkdirSync(dest, { recursive: true });
      fs.readdirSync(src).forEach((childItemName) => {
        this.copyRecursiveSync(path.join(src, childItemName), path.join(dest, childItemName));
      });
    } else {
      fs.copyFileSync(src, dest);
    }
  }

  /**
   * Copies a local library into project lib/ while skipping example/test folders,
   * hidden or tool folders, nested PlatformIO projects, and the destination itself
   * (which may live inside the source library when converting an example sketch).
   */
  static copyLibrarySync(srcDir, destDir) {
    if (!srcDir || !fs.existsSync(srcDir)) {
      throw new Error(`Library folder not found: ${srcDir}`);
    }
    const destResolved = path.resolve(destDir);
    const ignoredTopLevel = new Set(['examples', 'example', 'test', 'tests']);
    const ignoredAnywhere = new Set(['.pio', 'node_modules']);

    const isInsideDest = (candidate) => {
      const resolved = path.resolve(candidate);
      return resolved === destResolved || resolved.startsWith(destResolved + path.sep);
    };

    const copyDir = (src, dest, depth) => {
      if (isInsideDest(src)) return;
      fs.mkdirSync(dest, { recursive: true });
      let entries;
      try {
        entries = fs.readdirSync(src, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        const childSrc = path.join(src, entry.name);
        const childDest = path.join(dest, entry.name);
        const lowerName = entry.name.toLowerCase();

        if (entry.name.startsWith('.') || ignoredAnywhere.has(lowerName)) continue;
        if (depth === 0 && ignoredTopLevel.has(lowerName)) continue;
        if (isInsideDest(childSrc)) continue;

        if (entry.isDirectory()) {
          // Do not recurse into nested generated PlatformIO projects.
          if (fs.existsSync(path.join(childSrc, 'platformio.ini'))) continue;
          copyDir(childSrc, childDest, depth + 1);
        } else if (entry.isFile()) {
          fs.copyFileSync(childSrc, childDest);
        }
      }
    };

    copyDir(srcDir, destDir, 0);
  }

  /**
   * Converts a single .ino file or Arduino sketch directory into a Turbo IDE project,
   * cleanly configuring libraries in the current project or standalone folder!
   */
  static convert({
    inoPath,
    projectDir = null,
    targetEnv = null,
    overwrite = false,
    isolateSketch = false,
    asNewProject = true,
    destinationDir = null,
    projectName = null,
    selectedLibraries = null,
    managedLibDir = null,
    autoAddLibraries = true,
    autoCopyArduinoLibs = true,
    importAccompanyingFiles = true,
  }) {
    if (!fs.existsSync(inoPath)) {
      throw new Error(`Arduino file not found: ${inoPath}`);
    }

    const stats = fs.statSync(inoPath);
    let mainInoFile = inoPath;
    let sketchDir = path.dirname(inoPath);

    if (stats.isDirectory()) {
      sketchDir = inoPath;
      mainInoFile = this._findMainInoFile(sketchDir);
    }

    const defaultProjectName = path.basename(mainInoFile).replace(/\.ino$/i, '');
    const sketchBaseName = this._sanitizeProjectName(projectName || defaultProjectName, 'ArduinoSketch');
    const parentDir = path.dirname(mainInoFile);

    // Determine target project directory
    let targetDir;
    if (asNewProject) {
      if (destinationDir) {
        const resolvedDest = path.resolve(destinationDir);
        const destEmpty = !fs.existsSync(resolvedDest) || fs.readdirSync(resolvedDest).length === 0;
        if (destEmpty && path.basename(resolvedDest).toLowerCase() === sketchBaseName.toLowerCase()) {
          targetDir = resolvedDest;
        } else {
          targetDir = path.join(resolvedDest, sketchBaseName);
        }
      } else {
        targetDir = path.join(sketchDir, `${sketchBaseName}_project`);
      }
    } else {
      targetDir = projectDir || sketchDir;
    }

    if (asNewProject && fs.existsSync(targetDir)) {
      let hasExistingContent = false;
      try {
        hasExistingContent = fs.readdirSync(targetDir).length > 0;
      } catch {
        hasExistingContent = true;
      }
      if (hasExistingContent && !overwrite) {
        throw new Error(`Destination project already exists and is not empty: ${targetDir}. Enable overwrite to reuse it.`);
      }
    }

    // 1. Isolate sketch if requested on existing workspace
    let backupDir = null;
    if (!asNewProject && isolateSketch) {
      backupDir = this.backupExistingFirmware(targetDir);
    }

    // 2. Discover sibling .ino and companion .h/.cpp files recursively.
    const { siblingInos, accompanyingFiles } = this._collectSketchFiles(parentDir, mainInoFile);

    // Read sketch content. Concatenate sibling .ino files with clear section markers
    let inoContent = fs.readFileSync(mainInoFile, 'utf8');
    for (const sib of siblingInos.sort((a, b) => a.name.localeCompare(b.name))) {
      inoContent += `\n\n// ==============================================================================\n`;
      inoContent += `// Converted Tab: ${sib.name}\n`;
      inoContent += `// ==============================================================================\n`;
      try {
        inoContent += fs.readFileSync(sib.path, 'utf8') + '\n';
      } catch {}
    }

    let fullScanContent = inoContent;
    for (const acc of accompanyingFiles) {
      try {
        fullScanContent += '\n\n' + fs.readFileSync(acc.path, 'utf8');
      } catch {}
    }

    // 3. Auto-detect board
    const resolvedEnvKey = this.resolveBoardProfileKey(targetEnv);
    const envKey = resolvedEnvKey || this.detectBoardFromCode(fullScanContent);
    const profile = this.BOARD_PROFILES[envKey] || this.BOARD_PROFILES.esp32dev;

    // 4. Extract function prototypes, structs, and includes
    const prototypes = this.extractFunctionPrototypes(inoContent);
    const includeLines = [];
    const structOrTypeDefLines = [];
    const otherLines = [];
    const lines = inoContent.split(/\r?\n/);

    let insideStructOrEnum = false;
    let structBuffer = '';
    let ppDepth = 0;
    let inBlockComment = false;

    for (const line of lines) {
      const trimmedLine = line.trim();
      if (inBlockComment) {
        otherLines.push(line);
        if (trimmedLine.includes('*/')) {
          inBlockComment = false;
        }
        continue;
      }
      if (trimmedLine.startsWith('/*') && !trimmedLine.includes('*/')) {
        inBlockComment = true;
        otherLines.push(line);
        continue;
      }
      if (trimmedLine.startsWith('//')) {
        otherLines.push(line);
        continue;
      }

      if (/^[ \t]*#[ \t]*if(?:def|ndef)?\b/.test(line)) {
        ppDepth += 1;
        otherLines.push(line);
        continue;
      }
      if (/^[ \t]*#[ \t]*endif\b/.test(line)) {
        if (ppDepth > 0) ppDepth -= 1;
        otherLines.push(line);
        continue;
      }

      if (ppDepth === 0 && /^[ \t]*#include[ \t]+[<"][^>"]+[>"]/.test(line)) {
        if (!line.includes('Arduino.h')) {
          includeLines.push(line.trim());
        }
        continue;
      }

      if (
        ppDepth === 0 &&
        !insideStructOrEnum &&
        /^[ \t]*(?:typedef\s+)?(?:struct|enum)\b/.test(line) &&
        !line.trimEnd().endsWith(';') &&
        (line.includes('{') || !/\b[a-zA-Z_][a-zA-Z0-9_]*\s*$/.test(line.trim()))
      ) {
        insideStructOrEnum = true;
        structBuffer = line;
        if (/\}\s*[a-zA-Z0-9_]*\s*;/.test(line)) {
          insideStructOrEnum = false;
          structOrTypeDefLines.push(structBuffer);
          structBuffer = '';
        }
        continue;
      }

      if (insideStructOrEnum) {
        structBuffer += '\n' + line;
        if (/\}\s*[a-zA-Z0-9_]*\s*;/.test(line)) {
          insideStructOrEnum = false;
          structOrTypeDefLines.push(structBuffer);
          structBuffer = '';
        }
        continue;
      }

      otherLines.push(line);
    }

    if (insideStructOrEnum && structBuffer) {
      otherLines.push(structBuffer);
    }

    // 5. Construct C++ source for src/main.cpp
    let cppOutput = '';
    cppOutput += '/**\n';
    cppOutput += ` * Generated by Turbo IDE TurboEngine - Arduino to C++ Transpiler\n`;
    cppOutput += ` * Target Board: ${profile.name} [${profile.platform}]\n`;
    cppOutput += ` * Source Sketch: ${path.basename(mainInoFile)}\n`;
    cppOutput += ' */\n\n';

    // 5a. Includes Section
    cppOutput += '// ==============================================================================\n';
    cppOutput += '// Framework & Sketch Includes\n';
    cppOutput += '// ==============================================================================\n';
    cppOutput += '#include <Arduino.h>\n';
    cppOutput += '#include "project_config.h"\n';
    for (const inc of includeLines) {
      cppOutput += `${inc}\n`;
    }
    cppOutput += '\n';

    // 5b. Compatibility Shims for Arduino / ESP-IDF versions
    if (inoContent.includes('esp_now') || inoContent.includes('esp_now_register_recv_cb')) {
      cppOutput += '// ==============================================================================\n';
      cppOutput += '// Universal ESP-NOW Compatibility Shim (ESP32 Core v2 and v3)\n';
      cppOutput += '// ==============================================================================\n';
      cppOutput += '#if !defined(ESP_IDF_VERSION_VAL) || (ESP_IDF_VERSION < ESP_IDF_VERSION_VAL(5, 0, 0))\n';
      cppOutput += '#ifndef ESP_NOW_RECV_INFO_T_COMPAT\n';
      cppOutput += '#define ESP_NOW_RECV_INFO_T_COMPAT\n';
      cppOutput += 'typedef struct {\n';
      cppOutput += '  const uint8_t *src_addr;\n';
      cppOutput += '  const uint8_t *des_addr;\n';
      cppOutput += '} esp_now_recv_info_t;\n';
      cppOutput += '#define esp_now_register_recv_cb(fn) esp_now_register_recv_cb((esp_now_recv_cb_t)(fn))\n';
      cppOutput += '#endif\n';
      cppOutput += '#endif\n\n';
    }

    // 5c. Custom Types & Structs
    if (structOrTypeDefLines.length > 0) {
      cppOutput += '// ==============================================================================\n';
      cppOutput += '// Custom Data Structures & Type Definitions\n';
      cppOutput += '// ==============================================================================\n';
      for (const st of structOrTypeDefLines) {
        cppOutput += `${st}\n\n`;
      }
    }

    // 5d. Forward Prototypes Section
    if (prototypes.length > 0) {
      cppOutput += '// ==============================================================================\n';
      cppOutput += '// Forward Function Declarations (Auto-Generated for Standard C++ Compiler)\n';
      cppOutput += '// ==============================================================================\n';
      for (const proto of prototypes) {
        cppOutput += `${proto}\n`;
      }
      cppOutput += '\n';
    }

    // 5e. Sketch Implementation
    cppOutput += '// ==============================================================================\n';
    cppOutput += '// Original Sketch Implementation\n';
    cppOutput += '// ==============================================================================\n';
    cppOutput += otherLines.join('\n').trim() + '\n';

    // 6. Create Directory Structure in target
    const srcDir = path.join(targetDir, 'src');
    const includeDir = path.join(targetDir, 'include');
    const libDir = path.join(targetDir, 'lib');
    const backupArduino = path.join(targetDir, '.backup_arduino');

    fs.mkdirSync(srcDir, { recursive: true });
    fs.mkdirSync(includeDir, { recursive: true });
    fs.mkdirSync(libDir, { recursive: true });
    fs.mkdirSync(backupArduino, { recursive: true });

    // 7. Write src/main.cpp
    const mainCppPath = path.join(srcDir, 'main.cpp');
    fs.writeFileSync(mainCppPath, cppOutput, 'utf8');

    // 8. Write include/project_config.h if not exists
    const configHPath = path.join(includeDir, 'project_config.h');
    if (!fs.existsSync(configHPath)) {
      const configHeader = `/**\n * Project Configuration Header\n * Microcontroller: ${profile.name}\n */\n#ifndef PROJECT_CONFIG_H\n#define PROJECT_CONFIG_H\n\n#define TURBO_IDE_FIRMWARE 1\n#define SERIAL_BAUD_RATE ${profile.monitorSpeed}\n\n#endif // PROJECT_CONFIG_H\n`;
      fs.writeFileSync(configHPath, configHeader, 'utf8');
    }

    // 9. Import accompanying files from sketch folder (headers into include/, sources into src/)
    const importedAccompanying = [];
    if (importAccompanyingFiles && accompanyingFiles.length > 0) {
      for (const acc of accompanyingFiles) {
        const relativePath = acc.relativePath || acc.name;
        const dest = acc.type === 'header' ? path.join(includeDir, relativePath) : path.join(srcDir, relativePath);
        try {
          fs.mkdirSync(path.dirname(dest), { recursive: true });
          fs.copyFileSync(acc.path, dest);
          importedAccompanying.push({ name: acc.name, dest });
        } catch {}
      }
    }

    // Copy sketch data/ folder (SPIFFS / LittleFS assets) if present
    const sketchDataDir = path.join(parentDir, 'data');
    if (fs.existsSync(sketchDataDir) && fs.statSync(sketchDataDir).isDirectory()) {
      const targetDataDir = path.join(targetDir, 'data');
      this.copyRecursiveSync(sketchDataDir, targetDataDir);
    }

    // 10. Auto-detect library dependencies from managed, owning local, registry, and unknown headers
    const { librariesMap, folderMap } = this.resolveSketchLibraries(mainInoFile, managedLibDir);
    const libsForIni = [];
    const localLibsToCopy = [];
    const unknownHeaders = [];
    const detectedAll = [];
    const localAccompanyingHeaders = new Set(
      accompanyingFiles.filter((f) => f.type === 'header').map((f) => f.name.toLowerCase())
    );

    // If explicit list of libraries passed from frontend modal, use that!
    if (selectedLibraries && Array.isArray(selectedLibraries)) {
      for (const item of selectedLibraries) {
        if (typeof item === 'string') {
          libsForIni.push(item);
        } else if (item.autoResolveHeader) {
          unknownHeaders.push(item.autoResolveHeader);
        } else if (item.packageSpec) {
          libsForIni.push(item.packageSpec);
        } else if (item.localPath || item.folderPath) {
          localLibsToCopy.push({
            ...item,
            folderPath: item.localPath || item.folderPath,
            libName: item.libName || item.name || path.basename(item.localPath || item.folderPath),
          });
        }
      }
    } else {
      // Auto-detect from all active (uncommented) #include lines across .ino and accompanying files
      const allIncludeMatches = this._stripCommentsForIncludeScan(fullScanContent).matchAll(
        /^[ \t]*#include[ \t]+[<"]([^>"]+)[>"]/gm
      );
      const seenConvHeaders = new Set();
      for (const match of allIncludeMatches) {
        const header = match[1].trim();
        const headerLower = header.toLowerCase();
        const baseHeaderLower = path.basename(headerLower);
        if (seenConvHeaders.has(headerLower)) continue;
        seenConvHeaders.add(headerLower);

        if (
          this.BUILTIN_HEADERS.has(headerLower) ||
          localAccompanyingHeaders.has(headerLower) ||
          localAccompanyingHeaders.has(baseHeaderLower)
        ) {
          continue;
        }

        // Check Turbo IDE managed & owning local libraries first
        if (autoCopyArduinoLibs) {
          const local = this._findLocalLibraryForHeader(header, librariesMap, folderMap);
          if (local && !localLibsToCopy.some((l) => l.libName === local.libName)) {
            localLibsToCopy.push(local);
            detectedAll.push(local.libName);
            continue;
          }
        }

        // Check known registry
        if (this.KNOWN_LIBRARIES[headerLower]) {
          const spec = this.KNOWN_LIBRARIES[headerLower].packageSpec;
          if (!libsForIni.includes(spec)) {
            libsForIni.push(spec);
            detectedAll.push(this.KNOWN_LIBRARIES[headerLower].name);
          }
          continue;
        }

        unknownHeaders.push(header);
      }
    }

    // 11. Copy local Turbo IDE libraries into target project lib/
    const copiedLocalLibs = [];
    if (autoCopyArduinoLibs && localLibsToCopy.length > 0) {
      for (const libInfo of localLibsToCopy) {
        const rawFolder = libInfo.libName || libInfo.folderName;
        const safeFolder = String(rawFolder || 'LocalLibrary').replace(/[<>:"/\\|?*]+/g, '_');
        const targetLibFolder = path.join(libDir, safeFolder);
        if (!fs.existsSync(targetLibFolder)) {
          try {
            this.copyLibrarySync(libInfo.folderPath, targetLibFolder);
            copiedLocalLibs.push(rawFolder);
          } catch (e) {
            console.error(`Failed to copy Turbo IDE library ${libInfo.libName}:`, e);
          }
        }
      }
    }

    // 12. Smartly Update platformio.ini with lib_deps
    const iniPath = path.join(targetDir, 'platformio.ini');
    const iniResult = this.updatePlatformioIniWithDependencies(
      iniPath,
      autoAddLibraries ? libsForIni : [],
      profile
    );

    // 13. Backup/preserve original .ino safely
    const originalBackup = path.join(backupArduino, `${path.basename(mainInoFile)}.original`);
    fs.copyFileSync(mainInoFile, originalBackup);

    return {
      success: true,
      projectName: sketchBaseName,
      projectDir: targetDir,
      originalIno: mainInoFile,
      createdMainCpp: mainCppPath,
      platformioIniUpdated: iniResult.updated,
      boardProfile: profile,
      prototypesExtracted: prototypes.length,
      prototypesList: prototypes,
      detectedLibraries: detectedAll,
      librariesAddedToIni: iniResult.added,
      librariesCopiedToLib: copiedLocalLibs,
      unknownHeaders,
      accompanyingFilesImported: importedAccompanying,
      siblingInosCount: siblingInos.length,
      backupPath: originalBackup,
      firmwareArchivedTo: backupDir,
      isNewProject: asNewProject,
    };
  }
}

module.exports = InoConverter;
