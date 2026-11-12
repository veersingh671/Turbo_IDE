#pragma once
#include <Arduino.h>
#include "drivers/modem_ec200u.h"
#include "drivers/audio_pcm5102.h"
#include "drivers/rgb_led.h"
#include "drivers/button_manager.h"

enum SystemState {
  STATE_SYSTEM_BOOT = 0,
  STATE_MODEM_INIT,
  STATE_NETWORK_SEARCH,
  STATE_READY_ONLINE,
  STATE_AUDIO_PLAYING,
  STATE_SYSTEM_MUTED,
  STATE_SYSTEM_ERROR
};

class AppState {
public:
  AppState(ModemEC200U &modem, AudioManager &audio, RgbIndicator &led, ButtonManager &buttons);

  void begin();
  void update();

  // State Management
  void setState(SystemState newState);
  SystemState getState() const { return _currentState; }

  // Event Handlers
  void handleButtonEvent(ButtonId id, ButtonEvent event);
  void triggerPaymentNotification(float amount);
  void printSystemStatus();

  // Direct access to subsystems
  ModemEC200U& modem() { return _modem; }
  AudioManager& audio() { return _audio; }
  RgbIndicator& led() { return _led; }
  ButtonManager& buttons() { return _buttons; }

private:
  ModemEC200U   &_modem;
  AudioManager  &_audio;
  RgbIndicator  &_led;
  ButtonManager &_buttons;

  SystemState _currentState;
  unsigned long _stateStartTime;
  unsigned long _lastStatusPrintTime;
};
