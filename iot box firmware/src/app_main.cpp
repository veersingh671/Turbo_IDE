#include "app_main.h"
#include "pinout.h"
#include "config.h"
#include "drivers/modem_ec200u.h"
#include "drivers/audio_pcm5102.h"
#include "drivers/wifi_manager.h"
#include "drivers/bluetooth_manager.h"
#include "drivers/rgb_led.h"
#include "drivers/button_manager.h"
#include "core/app_state.h"
#include "core/cli_console.h"

static HardwareSerial GSM_SERIAL(2);

static ModemEC200U         modem;
static AudioManager        audio;
static BoxWiFiManager      wifi;
static BoxBluetoothManager bt;
static RgbIndicator        led;
static ButtonManager       buttons;
static AppState            app(modem, audio, wifi, bt, led, buttons);
static CliConsole          diagConsole(app);

static void printBanner() {
  Serial.println();
  Serial.println("=================================================================");
  Serial.printf (" %-63s \n", FIRMWARE_NAME);
  Serial.printf (" Firmware: %-10s | Hardware: %-31s \n", FIRMWARE_VERSION, HARDWARE_REVISION);
  Serial.println(" ESP32 Embedded Audio Platform");
  Serial.println("=================================================================\n");
}

void iotBoxSetup() {
  Serial.begin(SERIAL_DEBUG_BAUD);
  delay(1000);

  printBanner();

  led.begin();
  led.showBooting();

  buttons.begin();

  if (audio.begin()) {
    audio.playChime(CHIME_BOOT);
  }

  app.begin();

  bt.begin(BT_DEVICE_NAME);

  APP_LOGI("INIT", "Evaluating network connection priority (Primary: WiFi)...");
  app.setState(STATE_WIFI_CONNECTING);
  wifi.begin();

  bool wifiOnline = wifi.connectStoredWithRetries(WIFI_MAX_ATTEMPTS);

  if (wifiOnline) {
    APP_LOGI("INIT", "Primary connection active: WiFi Station (%s, RSSI: %d dBm)",
             wifi.getIP().c_str(), wifi.getRSSI());
    app.setActiveBearer(BEARER_WIFI);
    app.setState(STATE_READY_ONLINE);
  } else {
    APP_LOGW("INIT", "WiFi station not available after %d attempts. Switching priority to 4G Cellular GSM...", WIFI_MAX_ATTEMPTS);
    app.setState(STATE_MODEM_INIT);

    bool modemOk = modem.begin(GSM_SERIAL, PIN_GSM_RX, PIN_GSM_TX, PIN_GSM_PWRKEY);

    if (modemOk) {
      APP_LOGI("INIT", "Modem ready. Executing hardware, SIM, and bearer diagnostics...");
      modem.runFullDiagnostics();

      if (modem.isDataActive()) {
        app.setActiveBearer(BEARER_CELLULAR_4G);
        app.setState(STATE_READY_ONLINE);
        APP_LOGI("INIT", "Fallback connection active: 4G LTE Data Link (IP: %s)", modem.getAssignedIP().c_str());
      } else {
        app.setState(STATE_NETWORK_SEARCH);
      }
    } else {
      APP_LOGE("INIT", "Cellular modem initialization timed out.");
      app.setState(STATE_NETWORK_SEARCH);
    }
  }

  diagConsole.begin();
  APP_LOGI("INIT", "System initialization sequence complete.\n");
}

void iotBoxLoop() {
  app.update();
  diagConsole.update();
  delay(2);
}
