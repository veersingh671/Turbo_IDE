#pragma once
#include <Arduino.h>
#include "pinout.h"
#include "config.h"

enum RgbPattern {
  PATTERN_OFF = 0,
  PATTERN_SOLID,
  PATTERN_BREATHE,
  PATTERN_BLINK_FAST,
  PATTERN_BLINK_SLOW,
  PATTERN_PULSE_ONCE
};

struct RgbColor {
  uint8_t r;
  uint8_t g;
  uint8_t b;

  static const RgbColor Black()   { return {0,   0,   0};   }
  static const RgbColor Red()     { return {255, 0,   0};   }
  static const RgbColor Green()   { return {0,   255, 0};   }
  static const RgbColor Blue()    { return {0,   0,   255}; }
  static const RgbColor Yellow()  { return {255, 180, 0};   }
  static const RgbColor Cyan()    { return {0,   255, 255}; }
  static const RgbColor Magenta() { return {255, 0,   255}; }
  static const RgbColor Orange()  { return {255, 80,  0};   }
  static const RgbColor White()   { return {255, 255, 255}; }
};

class RgbIndicator {
public:
  RgbIndicator();

  void begin();
  void update();

  // Pattern Setters
  void setColor(RgbColor color);
  void setPattern(RgbPattern pattern, RgbColor color, uint16_t periodMs = 1000);
  void setBrightness(uint8_t brightness);

  // High-Level Presets for IoT Box Status
  void showBooting();
  void showModemInit();
  void showSearchingNetwork();
  void showOnlineReady();
  void showAudioPlaying();
  void showWarning();
  void showError();
  void flashWhiteBriefly(uint16_t durationMs = 120);

private:
  RgbColor _targetColor;
  RgbColor _currentColor;
  RgbPattern _pattern;
  uint16_t _periodMs;
  uint8_t _brightness;
  unsigned long _lastUpdateTime;
  unsigned long _flashEndTime;
  bool _isFlashing;

  void hardwareWrite(uint8_t r, uint8_t g, uint8_t b);
};
