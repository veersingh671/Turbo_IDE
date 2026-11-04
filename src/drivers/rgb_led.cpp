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
  APP_LOGI(TAG, "Initializing RGB Indicator...");

#if USE_WS2812_NEOPIXEL
  pinMode(PIN_RGB_DATA, OUTPUT);
  neopixelWrite(PIN_RGB_DATA, 0, 0, 0);
  APP_LOGI(TAG, "WS2812B Addressable LED configured on GPIO %d", PIN_RGB_DATA);
#else
  // Discrete 3-Channel PWM configuration
  ledcAttachPin(PIN_RGB_RED, 0);
  ledcAttachPin(PIN_RGB_GREEN, 1);
  ledcAttachPin(PIN_RGB_BLUE, 2);
  ledcSetup(0, 5000, 8); // Channel 0, 5kHz, 8-bit resolution
  ledcSetup(1, 5000, 8);
  ledcSetup(2, 5000, 8);
  hardwareWrite(0, 0, 0);
  APP_LOGI(TAG, "Discrete RGB PWM configured on GPIO %d, %d, %d", PIN_RGB_RED, PIN_RGB_GREEN, PIN_RGB_BLUE);
#endif

  showBooting();
}

void RgbIndicator::hardwareWrite(uint8_t r, uint8_t g, uint8_t b) {
  // Apply master brightness scaling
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
  _isFlashing = false;
  hardwareWrite(_targetColor.r, _targetColor.g, _targetColor.b);
}

void RgbIndicator::setPattern(RgbPattern pattern, RgbColor color, uint16_t periodMs) {
  _pattern = pattern;
  _targetColor = color;
  _periodMs = (periodMs > 0) ? periodMs : 1000;
  _isFlashing = false;
}

void RgbIndicator::setBrightness(uint8_t brightness) {
  _brightness = brightness;
}

void RgbIndicator::flashWhiteBriefly(uint16_t durationMs) {
  _isFlashing = true;
  _flashEndTime = millis() + durationMs;
  hardwareWrite(255, 255, 255);
}

void RgbIndicator::showBooting() {
  setPattern(PATTERN_BREATHE, RgbColor::Blue(), RGB_BREATHE_PERIOD_MS);
}

void RgbIndicator::showModemInit() {
  setPattern(PATTERN_BLINK_SLOW, RgbColor::Yellow(), RGB_BLINK_SLOW_MS);
}

void RgbIndicator::showSearchingNetwork() {
  setPattern(PATTERN_BLINK_FAST, RgbColor::Orange(), RGB_BLINK_FAST_MS * 2);
}

void RgbIndicator::showOnlineReady() {
  setPattern(PATTERN_BREATHE, RgbColor::Green(), 3000);
}

void RgbIndicator::showAudioPlaying() {
  setPattern(PATTERN_BREATHE, RgbColor::Cyan(), 1200);
}

void RgbIndicator::showWarning() {
  setPattern(PATTERN_BLINK_SLOW, RgbColor::Yellow(), 600);
}

void RgbIndicator::showError() {
  setPattern(PATTERN_BLINK_FAST, RgbColor::Red(), RGB_BLINK_FAST_MS);
}

void RgbIndicator::update() {
  unsigned long now = millis();

  // Temporary flash override (e.g. feedback for button click)
  if (_isFlashing) {
    if (now >= _flashEndTime) {
      _isFlashing = false;
    } else {
      return; // Keep showing flash
    }
  }

  switch (_pattern) {
    case PATTERN_OFF:
      hardwareWrite(0, 0, 0);
      break;

    case PATTERN_SOLID:
      hardwareWrite(_targetColor.r, _targetColor.g, _targetColor.b);
      break;

    case PATTERN_BREATHE: {
      // Smooth sinusoidal breathing waveform
      float phase = (float)(now % _periodMs) / (float)_periodMs;
      float factor = (sinf(phase * 2.0f * 3.14159f) + 1.0f) * 0.5f; // Normalized 0.0 to 1.0
      // Non-linear gamma perception
      factor = factor * factor;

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

    default:
      break;
  }
}
