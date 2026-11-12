#include "app_state.h"

static const char *TAG = "APP_CORE";

// Static pointer for C-style callback bridge
static AppState *s_appInstance = nullptr;

static void globalButtonHandler(ButtonId id, ButtonEvent event) {
  if (s_appInstance) {
    s_appInstance->handleButtonEvent(id, event);
  }
}

AppState::AppState(ModemEC200U &modem, AudioManager &audio, RgbIndicator &led, ButtonManager &buttons)
  : _modem(modem),
    _audio(audio),
    _led(led),
    _buttons(buttons),
    _currentState(STATE_SYSTEM_BOOT),
    _stateStartTime(0),
    _lastStatusPrintTime(0)
{
  s_appInstance = this;
}

void AppState::begin() {
  APP_LOGI(TAG, "Starting IoT Box State Manager...");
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
      } else if (event == BTN_EVENT_LONG_PRESS_START) {
        _audio.setVolume(100); // Quick max volume
        _audio.playBeep(1500, 150);
      }
      break;

    case BTN_ID_VOL_DOWN:
      if (event == BTN_EVENT_CLICK) {
        _audio.volumeDown();
      } else if (event == BTN_EVENT_LONG_PRESS_START) {
        _audio.setVolume(20); // Quick quiet volume
        _audio.playBeep(500, 150);
      }
      break;

    case BTN_ID_PLAY_PAUSE:
      if (event == BTN_EVENT_CLICK) {
        APP_LOGI(TAG, "Play/Pause clicked -> Playing test soundbox notification");
        triggerPaymentNotification(500.0f);
      } else if (event == BTN_EVENT_DOUBLE_CLICK) {
        APP_LOGI(TAG, "Double click -> Toggle Audio Mute");
        _audio.toggleMute();
        setState(_audio.isMuted() ? STATE_SYSTEM_MUTED : STATE_READY_ONLINE);
      } else if (event == BTN_EVENT_LONG_PRESS_START) {
        APP_LOGI(TAG, "Long press Play button -> Triggering Cellular Diagnostics...");
        _modem.runFullDiagnostics();
      }
      break;

    case BTN_ID_FUNCTION:
      if (event == BTN_EVENT_CLICK) {
        APP_LOGI(TAG, "Function clicked -> Speed benchmark");
        _modem.runSpeedTest(true);
      } else if (event == BTN_EVENT_LONG_PRESS_START) {
        APP_LOGI(TAG, "Function long press -> SIM detection solve");
        _modem.solveSimDetection();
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
  Serial.printf(" Audio Volume     : %d%% (%s)\n", _audio.getVolume(), _audio.isMuted() ? "MUTED" : "ACTIVE");
  Serial.printf(" Cellular Signal  : %s\n", (_modem.getSignalQuality() == 99) ? "No Signal" : (String(_modem.getSignalQuality()) + "/31").c_str());
  Serial.printf(" SIM Status       : %s\n", _modem.isSimReady() ? "READY" : "NOT DETECTED");
  Serial.printf(" LTE Network      : %s\n", _modem.isRegistered() ? "REGISTERED" : "OFFLINE / SEARCHING");
  Serial.printf(" 4G Data Bearer   : %s\n", _modem.isDataActive() ? "CONNECTED" : "DISCONNECTED");
  Serial.printf(" Assigned IP      : %s\n", _modem.getAssignedIP().c_str());
  Serial.printf(" Supply (VBAT)    : %d mV\n", _modem.getBatteryVoltage());
  Serial.println("=================================================================\n");
}

void AppState::update() {
  // Update all subsystem background tasks
  _modem.update();
  _led.update();
  _buttons.update();

  // Automatic state progression based on modem conditions
  if (_currentState != STATE_AUDIO_PLAYING && _currentState != STATE_SYSTEM_MUTED) {
    if (!_modem.isSimReady()) {
      // Don't spam error state if already in error
      if (_currentState != STATE_SYSTEM_ERROR && (millis() - _stateStartTime > 10000)) {
        setState(STATE_SYSTEM_ERROR);
      }
    } else if (!_modem.isRegistered()) {
      if (_currentState != STATE_NETWORK_SEARCH) {
        setState(STATE_NETWORK_SEARCH);
      }
    } else {
      if (_currentState != STATE_READY_ONLINE) {
        setState(STATE_READY_ONLINE);
      }
    }
  }
}
