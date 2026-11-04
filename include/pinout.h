#pragma once
#include <Arduino.h>

/**
 * ==============================================================================
 *                     IOT BOX HARDWARE PIN CONFIGURATION
 * ==============================================================================
 * Target MCU:  ESP32-WROOM-32 (Dual Core 240MHz, 4MB Flash)
 * Peripherals: Quectel EC200U LTE Cat 1, PCM5102 I2S DAC, TPA3116D2 Amplifier,
 *              RGB Status LED, Push Buttons
 *
 * PCB DESIGN SAFETY NOTES:
 *  - DO NOT use GPIO 6, 7, 8, 9, 10, 11 (connected to internal SPI flash).
 *  - GPIO 34, 35, 36, 39 are INPUT-ONLY pins (no internal pull-up/down resistors).
 *    External 10k pull-up resistors are required if used for push buttons.
 *  - GPIO 0, 2, 12, 15 are Strapping Pins. Be careful with pull-up/pull-down.
 * ==============================================================================
 */

// -----------------------------------------------------------------------------
// [1] QUECTEL EC200U CELLULAR MODEM (LTE Cat-1)
// -----------------------------------------------------------------------------
// Connected to ESP32 Hardware UART2
#define PIN_GSM_RX              16      // ESP32 U2RXD <- EC200U TXD
#define PIN_GSM_TX              17      // ESP32 U2TXD -> EC200U RXD
#define PIN_GSM_PWRKEY          33      // Drives NPN MBT3904 (HIGH = pulls PWRKEY to GND)
#define PIN_GSM_RESET           32      // Optional HW Reset (Set to -1 if unpopulated)
#define PIN_GSM_STATUS          35      // EC200U STATUS pin input (HIGH = modem is ON)

// -----------------------------------------------------------------------------
// [2] PCM5102 24-BIT STEREO I2S DAC
// -----------------------------------------------------------------------------
// Connected to ESP32 Hardware I2S0 peripheral
#define PIN_I2S_BCK             26      // Continuous Bit Clock (BCK / BCLK)
#define PIN_I2S_LRCK            25      // Word Select / Left-Right Clock (LCK / WS)
#define PIN_I2S_DATA            22      // Serial Audio Data Output (DIN / DOUT)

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
// [4] RGB STATUS INDICATOR
// -----------------------------------------------------------------------------
// Choose between WS2812B Addressable LED (Single Pin) OR Discrete 3-Pin RGB
#define USE_WS2812_NEOPIXEL     1       // 1 = WS2812B / SK6812 (NeoPixel), 0 = 3x PWM Pins

#if USE_WS2812_NEOPIXEL
  #define PIN_RGB_DATA          4       // Data pin for WS2812B
  #define RGB_LED_COUNT         1       // Number of LEDs chained
#else
  #define PIN_RGB_RED           4       // PWM Red Channel
  #define PIN_RGB_GREEN         18      // PWM Green Channel
  #define PIN_RGB_BLUE          19      // PWM Blue Channel
#endif

// -----------------------------------------------------------------------------
// [5] PUSH BUTTONS (User Controls)
// -----------------------------------------------------------------------------
// Using pins with internal pull-up support (INPUT_PULLUP, active LOW)
#define PIN_BTN_VOL_UP          13      // Volume Up button
#define PIN_BTN_VOL_DOWN        14      // Volume Down button
#define PIN_BTN_PLAY_PAUSE      27      // Play / Pause / Mute / Mode button
#define PIN_BTN_FUNCTION        -1      // Optional auxiliary button (-1 if unused)

#define BUTTON_ACTIVE_STATE     LOW     // LOW when pressed (connected to GND)
