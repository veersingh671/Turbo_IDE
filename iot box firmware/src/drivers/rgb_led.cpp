#include "rgb_led.h"
#include <math.h>

static const char *TAG = "RGB_LED";

RgbIndicator::RgbIndicator()
  : _targetColor(RgbColor::Black()),
    _currentColor(RgbColor::Black()),
    _pattern(PATTERN_OFF),
    _periodMs(1000),
    _brightness(RGB_BRIGHTNESS_DEFAULT),
    _lastUpdateTime(0),
    _flashEndTime(0),
    _isFlashing(false)
{
}

void RgbIndicator::begin() {
#if USE_WS2812_NEOPIXEL
  pinMode(PIN_RGB_DATA, OUTPUT);
  neopixelWrite(PIN_RGB_DATA, 0, 0, 0);
#else
  ledcAttachPin(PIN_RGB_RED, 0);
  ledcAttachPin(PIN_RGB_GREEN, 1);
  ledcAttachPin(PIN_RGB_BLUE, 2);
  ledcSetup(0, 5000, 8);
  ledcSetup(1, 5000, 8);
  ledcSetup(2, 5000, 8);
  hardwareWrite(0, 0, 0);
#endif

  showBooting();
}

void RgbIndicator::hardwareWrite(uint8_t r, uint8_t g, uint8_t b) {
  uint8_t scaledR = (uint8_t)(((uint16_t)r * _brightness) / 255);
  uint8_t scaledG = (uint8_t)(((uint16_t)g * _brightness) / 255);
  uint8_t scaledB = (uint8_t)(((uint16_t)b * _brightness) / 255);

#if USE_WS2812_NEOPIXEL
  neopixelWrite(PIN_RGB_DATA, scaledR, scaledG, scaledB);
#else
  ledcWrite(0, scaledR);
  ledcWrite(1, scaledG);
  ledcWrite(2, scaledB);
#endif
}

void RgbIndicator::setColor(RgbColor color) {
  _targetColor = color;
  _pattern = PATTERN_SOLID;
  hardwareWrite(_targetColor.r, _targetColor.g, _targetColor.b);
}

void RgbIndicator::setPattern(RgbPattern pattern, RgbColor color, uint16_t periodMs) {
  _pattern = pattern;
  _targetColor = color;
  _periodMs = (periodMs > 0) ? periodMs : 1000;
}

void RgbIndicator::setBrightness(uint8_t brightness) {
  _brightness = brightness;
}

void RgbIndicator::showBooting() {
  setPattern(PATTERN_BREATHE, RgbColor::Cyan(), 1500);
}

void RgbIndicator::showModemInit() {
  setPattern(PATTERN_BREATHE, RgbColor::Magenta(), 1200);
}

void RgbIndicator::showSearchingNetwork() {
  setPattern(PATTERN_BLINK_SLOW, RgbColor::Yellow(), RGB_BLINK_SLOW_MS);
}

void RgbIndicator::showOnlineReady() {
  setPattern(PATTERN_BREATHE, RgbColor::Green(), RGB_BREATHE_PERIOD_MS);
}

void RgbIndicator::showAudioPlaying() {
  setPattern(PATTERN_PULSE_ONCE, RgbColor::Cyan(), 300);
}

void RgbIndicator::showBluetoothConnected() {
  setPattern(PATTERN_BREATHE, RgbColor::Blue(), 1800);
}

void RgbIndicator::showWarning() {
  setPattern(PATTERN_BLINK_SLOW, RgbColor::Orange(), RGB_BLINK_SLOW_MS);
}

void RgbIndicator::showError() {
  setPattern(PATTERN_BLINK_FAST, RgbColor::Red(), RGB_BLINK_FAST_MS);
}

void RgbIndicator::flashWhiteBriefly(uint16_t durationMs) {
  _isFlashing = true;
  _flashEndTime = millis() + durationMs;
  hardwareWrite(255, 255, 255);
}

void RgbIndicator::update() {
  unsigned long now = millis();

  if (_isFlashing) {
    if (now >= _flashEndTime) {
      _isFlashing = false;
    } else {
      return;
    }
  }

  if (now - _lastUpdateTime < 20) return;
  _lastUpdateTime = now;

  switch (_pattern) {
    case PATTERN_OFF:
      hardwareWrite(0, 0, 0);
      break;

    case PATTERN_SOLID:
      hardwareWrite(_targetColor.r, _targetColor.g, _targetColor.b);
      break;

    case PATTERN_BREATHE: {
      float phase = (float)(now % _periodMs) / (float)_periodMs;
      float factor = (sinf(phase * 2.0f * 3.14159f - 1.57079f) + 1.0f) * 0.5f;
      uint8_t r = (uint8_t)(_targetColor.r * factor);
      uint8_t g = (uint8_t)(_targetColor.g * factor);
      uint8_t b = (uint8_t)(_targetColor.b * factor);
      hardwareWrite(r, g, b);
      break;
    }

    case PATTERN_BLINK_FAST:
    case PATTERN_BLINK_SLOW: {
      bool onPhase = ((now % _periodMs) < (_periodMs / 2));
      if (onPhase) {
        hardwareWrite(_targetColor.r, _targetColor.g, _targetColor.b);
      } else {
        hardwareWrite(0, 0, 0);
      }
      break;
    }

    case PATTERN_PULSE_ONCE: {
      hardwareWrite(_targetColor.r, _targetColor.g, _targetColor.b);
      break;
    }
  }
}
