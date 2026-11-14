#pragma once
#include <Arduino.h>

#define FIRMWARE_NAME           "IOT-BOX-AUDIO"
#define FIRMWARE_VERSION        "v2.0.0"
#define HARDWARE_REVISION       "HW-REV-1.0"
#define SERIAL_DEBUG_BAUD       115200

#define MODEM_DEFAULT_BAUD      115200
#define MODEM_PWRKEY_PULSE_MS   2200
#define MODEM_BOOT_WAIT_MS      7000
#define MODEM_DEFAULT_APN       "airtelgprs.com"
#define MODEM_DEFAULT_TIMEOUT   2500
#define MODEM_STATUS_POLL_MS    15000

#define AUDIO_SAMPLE_RATE       44100
#define AUDIO_BITS_PER_SAMPLE   16
#define AUDIO_DEFAULT_VOLUME    75
#define AUDIO_VOLUME_STEP       5
#define AUDIO_UNMUTE_DELAY_MS   200

#define WIFI_AP_SSID            "IOT-BOX-CONFIG"
#define WIFI_AP_PASSWORD        "12345678"
#define WIFI_AP_CHANNEL         1
#define WIFI_CONNECT_TIMEOUT_MS 6000
#define WIFI_MAX_ATTEMPTS       3
#define WIFI_RECONNECT_INTERVAL 30000

#define BT_DEVICE_NAME          "IOT-BOX-AUDIO"
#define BT_ENABLE_SPP           1

#define RGB_BRIGHTNESS_DEFAULT  80
#define RGB_BREATHE_PERIOD_MS   2500
#define RGB_BLINK_FAST_MS       200
#define RGB_BLINK_SLOW_MS       800

#define BUTTON_DEBOUNCE_MS      45
#define BUTTON_LONG_PRESS_MS    3000
#define BUTTON_DOUBLE_CLICK_MS  350

#define LOG_LEVEL_VERBOSE       1

#if LOG_LEVEL_VERBOSE
  #define APP_LOGI(tag, fmt, ...) Serial.printf("[%s] [INFO] " fmt "\n", tag, ##__VA_ARGS__)
  #define APP_LOGW(tag, fmt, ...) Serial.printf("[%s] [WARN] " fmt "\n", tag, ##__VA_ARGS__)
  #define APP_LOGE(tag, fmt, ...) Serial.printf("[%s] [ERROR] " fmt "\n", tag, ##__VA_ARGS__)
#else
  #define APP_LOGI(tag, fmt, ...)
  #define APP_LOGW(tag, fmt, ...) Serial.printf("[%s] [WARN] " fmt "\n", tag, ##__VA_ARGS__)
  #define APP_LOGE(tag, fmt, ...) Serial.printf("[%s] [ERROR] " fmt "\n", tag, ##__VA_ARGS__)
#endif
