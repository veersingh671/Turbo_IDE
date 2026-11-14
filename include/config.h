#pragma once
#include <Arduino.h>

/**
 * ==============================================================================
 *                     IOT BOX SYSTEM CONFIGURATION
 * ==============================================================================
 * Application and Driver level constants, timeouts, and defaults.
 * ==============================================================================
 */

// -----------------------------------------------------------------------------
// [1] FIRMWARE VERSION & BRANDING
// -----------------------------------------------------------------------------
#define FIRMWARE_NAME           "IOT-BOX-AUDIO"
#define FIRMWARE_VERSION        "v1.0.0"
#define HARDWARE_REVISION       "HW-REV-1.0"
#define SERIAL_DEBUG_BAUD       115200

// -----------------------------------------------------------------------------
// [2] QUECTEL EC200U LTE MODEM CONFIGURATION
// -----------------------------------------------------------------------------
#define MODEM_DEFAULT_BAUD      115200
#define MODEM_PWRKEY_PULSE_MS   2200    // 2.2s pulse to turn on/off EC200U
#define MODEM_BOOT_WAIT_MS      7000    // Wait time after power-on for AT ready
#define MODEM_DEFAULT_APN       "airtelgprs.com" // Default Carrier APN (Airtel India)
#define MODEM_DEFAULT_TIMEOUT   2500    // Default AT command response timeout

// Periodic background network monitoring interval (ms)
#define MODEM_STATUS_POLL_MS    15000

// -----------------------------------------------------------------------------
// [3] AUDIO SYSTEM (PCM5102 + TPA3116D2)
// -----------------------------------------------------------------------------
#define AUDIO_SAMPLE_RATE       44100   // Standard CD quality sample rate (Hz)
#define AUDIO_BITS_PER_SAMPLE   16      // 16-bit or 24-bit audio depth
#define AUDIO_DEFAULT_VOLUME    75      // Default startup volume (0 - 100)
#define AUDIO_VOLUME_STEP       5       // Volume step per button press
#define AUDIO_UNMUTE_DELAY_MS   200     // Delay after I2S stream start before unmuting amp (anti-pop)

// -----------------------------------------------------------------------------
// [4] RGB LED SETTINGS
// -----------------------------------------------------------------------------
#define RGB_BRIGHTNESS_DEFAULT  80      // Brightness level (0 - 255)
#define RGB_BREATHE_PERIOD_MS   2500    // Period for breathing effect
#define RGB_BLINK_FAST_MS       200     // Fast blink period for errors/alerts
#define RGB_BLINK_SLOW_MS       800     // Slow blink period for network search

// -----------------------------------------------------------------------------
// [5] BUTTON SETTINGS
// -----------------------------------------------------------------------------
#define BUTTON_DEBOUNCE_MS      45      // Debounce filter threshold (ms)
#define BUTTON_LONG_PRESS_MS    3000    // 3.0s hold duration to trigger WiFi Config Reset (Vol+)
#define BUTTON_DOUBLE_CLICK_MS  350     // Max gap between clicks for double-click

// -----------------------------------------------------------------------------
// [6] SYSTEM LOGGING
// -----------------------------------------------------------------------------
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
