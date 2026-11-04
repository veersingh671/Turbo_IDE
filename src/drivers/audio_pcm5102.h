#pragma once
#include <Arduino.h>
#include <driver/i2s.h>
#include "pinout.h"
#include "config.h"

enum AudioChimeType {
  CHIME_BOOT = 0,
  CHIME_PAYMENT_SUCCESS,
  CHIME_NOTIFICATION,
  CHIME_WARNING,
  CHIME_ERROR
};

class AudioManager {
public:
  AudioManager();

  // Initialization & Hardware Setup
  bool begin(int bckPin = PIN_I2S_BCK, int lrckPin = PIN_I2S_LRCK,
             int dataPin = PIN_I2S_DATA, int ampMutePin = PIN_AMP_MUTE);
  void stop();

  // Volume & Mute Controls
  void setVolume(uint8_t volumePercent);
  uint8_t getVolume() const { return _volume; }
  void volumeUp(uint8_t step = AUDIO_VOLUME_STEP);
  void volumeDown(uint8_t step = AUDIO_VOLUME_STEP);
  void mute(bool enable);
  void toggleMute();
  bool isMuted() const { return _isMuted; }

  // Audio Playback & Synthesizer Alerts
  void playTone(float freqHz, uint32_t durationMs, uint8_t volumePercent = 80);
  void playChime(AudioChimeType type);
  void playPaymentAlert(float amount = 0.0f); // Synthesizes payment chime
  void playBeep(uint16_t freqHz = 1000, uint16_t durationMs = 80);

  // Buffer Streamer (Raw PCM)
  size_t writeSamples(const int16_t *samples, size_t sampleCount);

private:
  i2s_port_t _i2sPort;
  int _bckPin;
  int _lrckPin;
  int _dataPin;
  int _ampMutePin;

  uint8_t _volume;
  bool _isMuted;
  bool _isInitialized;

  void applyAmpMute(bool muteState);
  void generateSineBuffer(int16_t *buffer, size_t frames, float freqHz, float sampleRate, float amplitude);
};
