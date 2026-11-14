#pragma once
#include <Arduino.h>
#include "drivers/modem_ec200u.h"
#include "drivers/audio_pcm5102.h"
#include "drivers/wifi_manager.h"
#include "drivers/bluetooth_manager.h"
#include "drivers/rgb_led.h"
#include "drivers/button_manager.h"

enum SystemState {
  STATE_SYSTEM_BOOT = 0,
  STATE_WIFI_CONNECTING,
  STATE_MODEM_INIT,
  STATE_NETWORK_SEARCH,
  STATE_READY_ONLINE,
  STATE_AUDIO_PLAYING,
  STATE_SYSTEM_MUTED,
  STATE_SYSTEM_ERROR
};

enum StreamBearer {
  BEARER_NONE = 0,
  BEARER_WIFI,
  BEARER_CELLULAR_4G
};

class AppState {
public:
  AppState(ModemEC200U &modem, AudioManager &audio, BoxWiFiManager &wifi,
           BoxBluetoothManager &bt, RgbIndicator &led, ButtonManager &buttons);

  void begin();
  void update();

  void setState(SystemState newState);
  SystemState getState() const { return _currentState; }

  StreamBearer getActiveBearer() const { return _activeBearer; }
  void setActiveBearer(StreamBearer bearer) { _activeBearer = bearer; }

  void handleButtonEvent(ButtonId id, ButtonEvent event);
  void triggerPaymentNotification(float amount);
  void printSystemStatus();

  ModemEC200U& modem() { return _modem; }
  AudioManager& audio() { return _audio; }
  BoxWiFiManager& wifi() { return _wifi; }
  BoxBluetoothManager& bluetooth() { return _bt; }
  RgbIndicator& led() { return _led; }
  ButtonManager& buttons() { return _buttons; }

private:
  ModemEC200U         &_modem;
  AudioManager        &_audio;
  BoxWiFiManager      &_wifi;
  BoxBluetoothManager &_bt;
  RgbIndicator        &_led;
  ButtonManager       &_buttons;

  SystemState  _currentState;
  StreamBearer _activeBearer;
  unsigned long _stateStartTime;
  unsigned long _lastStatusPrintTime;
};
