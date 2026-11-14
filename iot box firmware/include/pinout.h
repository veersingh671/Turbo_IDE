#pragma once
#include <Arduino.h>

#define PIN_GSM_RX              16
#define PIN_GSM_TX              17
#define PIN_GSM_PWRKEY          27
#define PIN_GSM_RESET           32
#define PIN_GSM_STATUS          35

#define GSM_RX                  PIN_GSM_RX
#define GSM_TX                  PIN_GSM_TX
#define GSM_PWRKEY              PIN_GSM_PWRKEY

#define PIN_I2S_BCK             26
#define PIN_I2S_LRCK            25
#define PIN_I2S_DATA            22
#define PIN_DAC_XSMT            -1

#define I2S_BCLK                PIN_I2S_BCK
#define I2S_LRCK                PIN_I2S_LRCK
#define I2S_DOUT                PIN_I2S_DATA

#define PIN_AMP_MUTE            21
#define AMP_MUTE_ACTIVE_LEVEL   HIGH

#define USE_WS2812_NEOPIXEL     1
#define PIN_RGB_DATA            12
#define RGB_LED_COUNT           1
#define WS2812_PIN              PIN_RGB_DATA

#define PIN_BTN_VOL_UP          34
#define PIN_BTN_VOL_DOWN        14
#define PIN_BTN_PLAY_PAUSE      -1
#define PIN_BTN_FUNCTION        -1

#define VOL_UP_PIN              PIN_BTN_VOL_UP
#define VOL_DOWN_PIN            PIN_BTN_VOL_DOWN

#define BUTTON_ACTIVE_STATE     LOW
