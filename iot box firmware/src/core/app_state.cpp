#include "app_state.h"

static const char *TAG = "APP_CORE";

static AppState *s_appInstance = nullptr;

static void globalButtonHandler(ButtonId id, ButtonEvent event) {
  if (s_appInstance) {
    s_appInstance->handleButtonEvent(id, event);
  }
}

AppState::AppState(ModemEC200U &modem, AudioManager &audio, BoxWiFiManager &wifi,
                   BoxBluetoothManager &bt, RgbIndicator &led, ButtonManager &buttons)
  : _modem(modem),
    _audio(audio),
    _wifi(wifi),
    _bt(bt),
    _led(led),
    _buttons(buttons),
    _currentState(STATE_SYSTEM_BOOT),
    _activeBearer(BEARER_NONE),
    _stateStartTime(0),
    _lastStatusPrintTime(0)
{
  s_appInstance = this;
}

void AppState::begin() {
  _buttons.setCallback(globalButtonHandler);
  setState(STATE_SYSTEM_BOOT);
}

void AppState::setState(SystemState newState) {
  _currentState = newState;
  _stateStartTime = millis();

  switch (_currentState) {
    case STATE_SYSTEM_BOOT:
      _led.showBooting();
      break;

    case STATE_WIFI_CONNECTING:
      _led.setPattern(PATTERN_BLINK_SLOW, RgbColor::Cyan(), 600);
      break;

    case STATE_MODEM_INIT:
      _led.showModemInit();
      break;

    case STATE_NETWORK_SEARCH:
      _led.showSearchingNetwork();
      break;

    case STATE_READY_ONLINE:
      _led.showOnlineReady();
      break;

    case STATE_AUDIO_PLAYING:
      _led.showAudioPlaying();
      break;

    case STATE_SYSTEM_MUTED:
      _led.setPattern(PATTERN_SOLID, RgbColor::Yellow(), 1000);
      break;

    case STATE_SYSTEM_ERROR:
      _led.showError();
      break;
  }
}

void AppState::handleButtonEvent(ButtonId id, ButtonEvent event) {
  _led.flashWhiteBriefly(100);

  switch (id) {
    case BTN_ID_VOL_UP:
      if (event == BTN_EVENT_CLICK) {
        _audio.volumeUp();
      } else if (event == BTN_EVENT_DOUBLE_CLICK) {
        _audio.toggleMute();
        setState(_audio.isMuted() ? STATE_SYSTEM_MUTED : STATE_READY_ONLINE);
      } else if (event == BTN_EVENT_LONG_PRESS_START) {
        APP_LOGW(TAG, "VOL+ held 3s -> Resetting WiFi credentials & activating portal...");
        _led.setPattern(PATTERN_BLINK_FAST, RgbColor::Cyan(), 150);
        _audio.playChime(CHIME_NOTIFICATION);
        _wifi.resetWiFiSettingsAndStartPortal();
      }
      break;

    case BTN_ID_VOL_DOWN:
      if (event == BTN_EVENT_CLICK) {
        _audio.volumeDown();
      } else if (event == BTN_EVENT_DOUBLE_CLICK) {
        triggerPaymentNotification(500.0f);
      } else if (event == BTN_EVENT_LONG_PRESS_START) {
        _audio.setVolume(20);
        _audio.playBeep(500, 150);
      }
      break;

    case BTN_ID_PLAY_PAUSE:
      if (event == BTN_EVENT_CLICK) {
        triggerPaymentNotification(500.0f);
      } else if (event == BTN_EVENT_DOUBLE_CLICK) {
        _audio.toggleMute();
        setState(_audio.isMuted() ? STATE_SYSTEM_MUTED : STATE_READY_ONLINE);
      } else if (event == BTN_EVENT_LONG_PRESS_START) {
        _modem.runFullDiagnostics();
      }
      break;

    default:
      break;
  }
}

void AppState::triggerPaymentNotification(float amount) {
  SystemState prevState = _currentState;
  setState(STATE_AUDIO_PLAYING);
  _audio.playPaymentAlert(amount);
  delay(100);
  setState(prevState);
}

void AppState::printSystemStatus() {
  Serial.println();
  Serial.println("=================================================================");
  Serial.println("                     IOT BOX LIVE STATUS                         ");
  Serial.println("=================================================================");
  Serial.printf(" Device Firmware  : %s %s (%s)\n", FIRMWARE_NAME, FIRMWARE_VERSION, HARDWARE_REVISION);
  Serial.printf(" Current State    : %d\n", _currentState);
  Serial.printf(" Active Bearer    : %s\n", (_activeBearer == BEARER_WIFI) ? "PRIMARY: WiFi Station" :
                                         ((_activeBearer == BEARER_CELLULAR_4G) ? "FALLBACK: 4G LTE GSM" : "NONE"));
  Serial.printf(" Audio Volume     : %d%% (%s)\n", _audio.getVolume(), _audio.isMuted() ? "MUTED" : "ACTIVE");

  Serial.println("--- [WIFI CONNECTIVITY] ---");
  Serial.printf(" WiFi Status      : %s\n", _wifi.isConnected() ? "CONNECTED" : (_wifi.isApActive() ? "HOTSPOT ACTIVE" : "IDLE"));
  Serial.printf(" WiFi SSID        : %s\n", _wifi.getSSID().c_str());
  Serial.printf(" WiFi IP Address  : %s\n", _wifi.getIP().c_str());
  Serial.printf(" WiFi RSSI        : %d dBm\n", _wifi.getRSSI());

  Serial.println("--- [4G LTE GSM MODEM] ---");
  Serial.printf(" Cellular Signal  : %s\n", (_modem.getSignalQuality() == 99) ? "No Signal" : (String(_modem.getSignalQuality()) + "/31").c_str());
  Serial.printf(" SIM Status       : %s\n", _modem.isSimReady() ? "READY" : "NOT DETECTED");
  Serial.printf(" LTE Network      : %s\n", _modem.isRegistered() ? "REGISTERED" : "OFFLINE / SEARCHING");
  Serial.printf(" 4G Data Bearer   : %s\n", _modem.isDataActive() ? "CONNECTED" : "DISCONNECTED");
  Serial.printf(" Assigned GSM IP  : %s\n", _modem.getAssignedIP().c_str());
  Serial.printf(" Supply (VBAT)    : %d mV\n", _modem.getBatteryVoltage());

  Serial.println("--- [BLUETOOTH] ---");
  Serial.printf(" Bluetooth Device : %s\n", _bt.getDeviceName().c_str());
  Serial.printf(" Bluetooth Client : %s\n", _bt.isConnected() ? "CONNECTED" : "WAITING FOR CLIENT");

  Serial.println("=================================================================\n");
}

void AppState::update() {
  _modem.update();
  _wifi.update();
  _bt.update();
  _led.update();
  _buttons.update();

  if (_currentState != STATE_AUDIO_PLAYING && _currentState != STATE_SYSTEM_MUTED) {
    if (_wifi.isConnected()) {
      _activeBearer = BEARER_WIFI;
      if (_currentState != STATE_READY_ONLINE) {
        setState(STATE_READY_ONLINE);
      }
    } else if (_modem.isDataActive()) {
      _activeBearer = BEARER_CELLULAR_4G;
      if (_currentState != STATE_READY_ONLINE) {
        setState(STATE_READY_ONLINE);
      }
    } else if (!_modem.isSimReady() && !_wifi.isConnected()) {
      if (_currentState != STATE_SYSTEM_ERROR && (millis() - _stateStartTime > 15000)) {
        setState(STATE_SYSTEM_ERROR);
      }
    } else {
      if (_currentState != STATE_NETWORK_SEARCH) {
        setState(STATE_NETWORK_SEARCH);
      }
    }
  }
}
