#pragma once
#include <Arduino.h>

/**
 * ==============================================================================
 *                     IOT BOX HARDWARE PIN CONFIGURATION
 * ==============================================================================
 * Target MCU:  ESP32-WROOM-32 (Dual Core 240MHz, 4MB Flash)
 * Peripherals: Quectel EC200U LTE Cat 1, PCM5102 I2S DAC, TPA3116D2 Amplifier,
 *              WS2812B RGB Status LED, Hardware Push Buttons, WiFi, and Bluetooth
 * ==============================================================================
 */

// -----------------------------------------------------------------------------
// [1] QUECTEL EC200U CELLULAR MODEM (LTE Cat-1)
// -----------------------------------------------------------------------------
// Connected to ESP32 Hardware UART2
#define PIN_GSM_RX              16      // ESP32 U2RXD <- EC200U TXD
#define PIN_GSM_TX              17      // ESP32 U2TXD -> EC200U RXD
#define PIN_GSM_PWRKEY          27      // Drives NPN MBT3904 (HIGH = pulls PWRKEY to GND)
#define PIN_GSM_RESET           32      // Optional HW Reset (Set to -1 if unpopulated)
#define PIN_GSM_STATUS          35      // EC200U STATUS pin input (HIGH = modem is ON)

// Alias defines to match schematic naming conventions
#define GSM_RX                  PIN_GSM_RX
#define GSM_TX                  PIN_GSM_TX
#define GSM_PWRKEY              PIN_GSM_PWRKEY

// -----------------------------------------------------------------------------
// [2] PCM5102 24-BIT STEREO I2S DAC
// -----------------------------------------------------------------------------
// Connected to ESP32 Hardware I2S0 peripheral
#define PIN_I2S_BCK             26      // Continuous Bit Clock (BCK / BCLK)
#define PIN_I2S_LRCK            25      // Word Select / Left-Right Clock (LCK / WS)
#define PIN_I2S_DATA            22      // Serial Audio Data Output (DIN / DOUT)

// Alias defines to match schematic naming conventions
#define I2S_BCLK                PIN_I2S_BCK
#define I2S_LRCK                PIN_I2S_LRCK
#define I2S_DOUT                PIN_I2S_DATA

/**
 * PCM5102 Hardware PCB Strap Configuration:
 *   SCK  -> Connect to GND on PCB (PCM5102 generates internal system clock via PLL)
 *   FMT  -> Connect to GND (Selects standard I2S Philips format)
 *   DEMP -> Connect to GND (De-emphasis filter OFF)
 *   XSMT -> Connect to 3.3V (or to PIN_DAC_XSMT for soft-mute)
 */
#define PIN_DAC_XSMT            -1      // Optional DAC soft-mute pin (-1 = strapped to 3.3V)

// -----------------------------------------------------------------------------
// [3] TPA3116D2 CLASS-D AUDIO POWER AMPLIFIER
// -----------------------------------------------------------------------------
// Controls pop-free power on/off and idle standby
#define PIN_AMP_MUTE            21      // Amplifier Mute or Shutdown pin
#define AMP_MUTE_ACTIVE_LEVEL   HIGH    // Set HIGH if driving MUTE pin (>2V), or LOW if driving SD pin (<0.8V)

// -----------------------------------------------------------------------------
// [4] RGB STATUS INDICATOR (WS2812B / NEOPIXEL)
// -----------------------------------------------------------------------------
#define USE_WS2812_NEOPIXEL     1       // 1 = WS2812B Addressable LED
#define PIN_RGB_DATA            12      // Data pin for WS2812B (GPIO 12)
#define RGB_LED_COUNT           1       // Number of chained LEDs
#define WS2812_PIN              PIN_RGB_DATA

// -----------------------------------------------------------------------------
// [5] PUSH BUTTONS (User Controls)
// -----------------------------------------------------------------------------
#define PIN_BTN_VOL_UP          34      // Volume Up button (Input-only, requires external 10k pull-up)
#define PIN_BTN_VOL_DOWN        14      // Volume Down button (Internal INPUT_PULLUP enabled)
#define PIN_BTN_PLAY_PAUSE      -1      // Reassigned (-1 if PWRKEY is on GPIO 27, or long-press Vol buttons used)
#define PIN_BTN_FUNCTION        -1      // Auxiliary function button (-1 if unpopulated)

#define VOL_UP_PIN              PIN_BTN_VOL_UP
#define VOL_DOWN_PIN            PIN_BTN_VOL_DOWN

#define BUTTON_ACTIVE_STATE     LOW     // LOW when pressed (connected to GND)
