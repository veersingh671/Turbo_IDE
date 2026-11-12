#include "app_main.h"
#include "pinout.h"
#include "config.h"
#include "drivers/modem_ec200u.h"
#include "drivers/audio_pcm5102.h"
#include "drivers/rgb_led.h"
#include "drivers/button_manager.h"
#include "core/app_state.h"
#include "core/cli_console.h"

// Hardware Serial instance for EC200U LTE Cat-1 Modem
static HardwareSerial GSM_SERIAL(2);

// Subsystem instances
static ModemEC200U   modem;
static AudioManager  audio;
static RgbIndicator  led;
static ButtonManager buttons;
static AppState      app(modem, audio, led, buttons);
static CliConsole    diagConsole(app);

static void printBanner() {
  Serial.println();
  Serial.println("#################################################################");
  Serial.printf ("#   %-59s #\n", FIRMWARE_NAME);
  Serial.printf ("#   Firmware: %-10s | Hardware: %-27s #\n", FIRMWARE_VERSION, HARDWARE_REVISION);
  Serial.println("#   ESP32-WROOM-32 + Quectel EC200U + PCM5102 + TPA3116D2       #");
  Serial.println("#################################################################\n");
}

void iotBoxSetup() {
  // Initialize USB Debug Serial
  Serial.begin(SERIAL_DEBUG_BAUD);
  delay(1000);

  printBanner();

  // 1. Initialize Visual Indicators
  APP_LOGI("INIT", "[Step 1/5] Initializing RGB Status LED...");
  led.begin();
  led.showBooting();

  // 2. Initialize Hardware User Controls
  APP_LOGI("INIT", "[Step 2/5] Initializing Push Buttons...");
  buttons.begin();

  // 3. Initialize Audio Engine & Amplifier
  APP_LOGI("INIT", "[Step 3/5] Initializing PCM5102 DAC & TPA3116D2 Amplifier...");
  if (audio.begin()) {
    // Play power-on boot chime
    audio.playChime(CHIME_BOOT);
  } else {
    APP_LOGE("INIT", "Audio subsystem initialization failed!");
  }

  // 4. Initialize Core State Machine
  APP_LOGI("INIT", "[Step 4/5] Initializing Application State Manager...");
  app.begin();

  // 5. Initialize Cellular Modem
  APP_LOGI("INIT", "[Step 5/5] Initializing Quectel EC200U LTE Cat-1 Modem...");
  app.setState(STATE_MODEM_INIT);
  bool modemOk = modem.begin(GSM_SERIAL, PIN_GSM_RX, PIN_GSM_TX, PIN_GSM_PWRKEY);

  if (modemOk) {
    APP_LOGI("INIT", "Modem ready. Running initial hardware diagnostics...");
    modem.runFullDiagnostics();

    if (modem.isDataActive()) {
      app.setState(STATE_READY_ONLINE);
    } else {
      app.setState(STATE_NETWORK_SEARCH);
    }
  } else {
    APP_LOGE("INIT", "Modem initialization failed or timed out.");
    app.setState(STATE_SYSTEM_ERROR);
  }

  // Start Interactive CLI
  diagConsole.begin();
  APP_LOGI("INIT", ">>> System initialization complete. Ready for operation! <<<\n");
}

void iotBoxLoop() {
  // Non-blocking application & subsystem scheduler
  app.update();

  // Process Interactive Console Commands & URCs
  diagConsole.update();

  // Yield slice to FreeRTOS watchdog
  delay(2);
}
