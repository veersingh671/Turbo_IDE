#include "audio_pcm5102.h"
#include <math.h>

static const char *TAG = "AUDIO";

#ifndef M_PI
#define M_PI 3.14159265358979323846
#endif

AudioManager::AudioManager()
  : _i2sPort(I2S_NUM_0),
    _bckPin(PIN_I2S_BCK),
    _lrckPin(PIN_I2S_LRCK),
    _dataPin(PIN_I2S_DATA),
    _ampMutePin(PIN_AMP_MUTE),
    _volume(AUDIO_DEFAULT_VOLUME),
    _isMuted(false),
    _isInitialized(false)
{
}

bool AudioManager::begin(int bckPin, int lrckPin, int dataPin, int ampMutePin) {
  _bckPin = bckPin;
  _lrckPin = lrckPin;
  _dataPin = dataPin;
  _ampMutePin = ampMutePin;

  APP_LOGI(TAG, "Initializing PCM5102 I2S Audio & TPA3116D2 Amplifier...");

  // Setup Amplifier Mute pin first to prevent power-on clicks
  if (_ampMutePin >= 0) {
    pinMode(_ampMutePin, OUTPUT);
    applyAmpMute(true); // Keep amplifier muted during boot
  }

  // Setup DAC soft mute pin if connected
  #if defined(PIN_DAC_XSMT) && (PIN_DAC_XSMT >= 0)
    pinMode(PIN_DAC_XSMT, OUTPUT);
    digitalWrite(PIN_DAC_XSMT, HIGH); // HIGH = Normal operation
  #endif

  // Configure I2S Driver Settings
  i2s_config_t i2sConfig = {
    .mode = (i2s_mode_t)(I2S_MODE_MASTER | I2S_MODE_TX),
    .sample_rate = AUDIO_SAMPLE_RATE,
    .bits_per_sample = I2S_BITS_PER_SAMPLE_16BIT,
    .channel_format = I2S_CHANNEL_FMT_RIGHT_LEFT,
    .communication_format = I2S_COMM_FORMAT_STAND_I2S,
    .intr_alloc_flags = ESP_INTR_FLAG_LEVEL1,
    .dma_buf_count = 8,
    .dma_buf_len = 64,
    .use_apll = true,
    .tx_desc_auto_clear = true,
    .fixed_mclk = 0
  };

  esp_err_t err = i2s_driver_install(_i2sPort, &i2sConfig, 0, NULL);
  if (err != ESP_OK) {
    APP_LOGE(TAG, "Failed to install I2S driver: 0x%x", err);
    return false;
  }

  // Assign I2S GPIO Pins
  i2s_pin_config_t pinConfig = {
    .bck_io_num = _bckPin,
    .ws_io_num = _lrckPin,
    .data_out_num = _dataPin,
    .data_in_num = I2S_PIN_NO_CHANGE
  };

  err = i2s_set_pin(_i2sPort, &pinConfig);
  if (err != ESP_OK) {
    APP_LOGE(TAG, "Failed to set I2S pins: 0x%x", err);
    i2s_driver_uninstall(_i2sPort);
    return false;
  }

  // Clear DMA buffer
  i2s_zero_dma_buffer(_i2sPort);

  // Allow I2S clocks to settle before unmuting amplifier
  delay(AUDIO_UNMUTE_DELAY_MS);
  applyAmpMute(false);

  _isInitialized = true;
  APP_LOGI(TAG, "PCM5102 I2S initialized (Rate: %dHz, 16-bit Stereo)", AUDIO_SAMPLE_RATE);
  return true;
}

void AudioManager::stop() {
  if (!_isInitialized) return;
  applyAmpMute(true);
  i2s_driver_uninstall(_i2sPort);
  _isInitialized = false;
  APP_LOGI(TAG, "Audio subsystem stopped.");
}

void AudioManager::applyAmpMute(bool muteState) {
  if (_ampMutePin < 0) return;
  bool pinLevel = muteState ? (AMP_MUTE_ACTIVE_LEVEL) : (!AMP_MUTE_ACTIVE_LEVEL);
  digitalWrite(_ampMutePin, pinLevel);
}

void AudioManager::setVolume(uint8_t volumePercent) {
  _volume = constrain(volumePercent, 0, 100);
  APP_LOGI(TAG, "Volume set to %d%%", _volume);
}

void AudioManager::volumeUp(uint8_t step) {
  if (_volume + step > 100) _volume = 100;
  else _volume += step;
  APP_LOGI(TAG, "Volume UP: %d%%", _volume);
  playBeep(1200, 40); // Feedback chirp
}

void AudioManager::volumeDown(uint8_t step) {
  if (_volume <= step) _volume = 0;
  else _volume -= step;
  APP_LOGI(TAG, "Volume DOWN: %d%%", _volume);
  playBeep(800, 40); // Feedback chirp
}

void AudioManager::mute(bool enable) {
  _isMuted = enable;
  applyAmpMute(_isMuted);
  APP_LOGI(TAG, "Audio %s", _isMuted ? "MUTED" : "UNMUTED");
}

void AudioManager::toggleMute() {
  mute(!_isMuted);
}

size_t AudioManager::writeSamples(const int16_t *samples, size_t sampleCount) {
  if (!_isInitialized || _isMuted) return 0;
  size_t bytesWritten = 0;
  i2s_write(_i2sPort, (const char *)samples, sampleCount * sizeof(int16_t), &bytesWritten, portMAX_DELAY);
  return bytesWritten / sizeof(int16_t);
}

void AudioManager::generateSineBuffer(int16_t *buffer, size_t frames, float freqHz, float sampleRate, float amplitude) {
  static float phase = 0.0f;
  float phaseInc = (2.0f * (float)M_PI * freqHz) / sampleRate;

  for (size_t i = 0; i < frames; i++) {
    int16_t sample = (int16_t)(sinf(phase) * amplitude * 32767.0f);
    buffer[i * 2]     = sample; // Left Channel
    buffer[i * 2 + 1] = sample; // Right Channel
    phase += phaseInc;
    if (phase >= 2.0f * (float)M_PI) {
      phase -= 2.0f * (float)M_PI;
    }
  }
}

void AudioManager::playTone(float freqHz, uint32_t durationMs, uint8_t volumePercent) {
  if (!_isInitialized || _isMuted) return;

  uint8_t effectiveVol = (uint8_t)(((uint32_t)_volume * volumePercent) / 100);
  float amplitude = (float)effectiveVol / 100.0f;

  const size_t framesPerChunk = 128;
  int16_t buffer[framesPerChunk * 2]; // Stereo: 256 samples
  size_t totalFrames = (size_t)((AUDIO_SAMPLE_RATE * durationMs) / 1000);
  size_t framesSent = 0;

  while (framesSent < totalFrames) {
    size_t chunk = (totalFrames - framesSent > framesPerChunk) ? framesPerChunk : (totalFrames - framesSent);
    generateSineBuffer(buffer, chunk, freqHz, (float)AUDIO_SAMPLE_RATE, amplitude);

    size_t bytesWritten = 0;
    i2s_write(_i2sPort, (const char *)buffer, chunk * 2 * sizeof(int16_t), &bytesWritten, portMAX_DELAY);
    framesSent += chunk;
  }

  // Ramp down / zero buffer at the end to prevent click
  i2s_zero_dma_buffer(_i2sPort);
}

void AudioManager::playBeep(uint16_t freqHz, uint16_t durationMs) {
  playTone((float)freqHz, durationMs, 70);
}

void AudioManager::playChime(AudioChimeType type) {
  switch (type) {
    case CHIME_BOOT:
      // Rising major triad: C5 (523Hz), E5 (659Hz), G5 (784Hz), C6 (1046Hz)
      playTone(523.25f, 90, 60);
      playTone(659.25f, 90, 70);
      playTone(783.99f, 90, 80);
      playTone(1046.50f, 220, 85);
      break;

    case CHIME_PAYMENT_SUCCESS:
      // Soundbox Payment alert: Two-tone cash notification chime
      playTone(587.33f, 120, 85); // D5
      delay(20);
      playTone(880.00f, 280, 95); // A5
      delay(40);
      playTone(1174.66f, 350, 90); // D6
      break;

    case CHIME_NOTIFICATION:
      playTone(800.0f, 70, 70);
      delay(30);
      playTone(1200.0f, 140, 80);
      break;

    case CHIME_WARNING:
      playTone(400.0f, 150, 80);
      delay(60);
      playTone(400.0f, 150, 80);
      break;

    case CHIME_ERROR:
      playTone(300.0f, 250, 90);
      playTone(220.0f, 350, 90);
      break;
  }
}

void AudioManager::playPaymentAlert(float amount) {
  APP_LOGI(TAG, "Playing Soundbox payment transaction chime (Rs. %.2f)...", amount);
  playChime(CHIME_PAYMENT_SUCCESS);
}
