#include "bluetooth_manager.h"

static const char *TAG = "BLUETOOTH";

BoxBluetoothManager::BoxBluetoothManager()
  : _isInitialized(false),
    _deviceName(BT_DEVICE_NAME),
    _rxBuffer(""),
    _commandCallback(nullptr)
{
}

bool BoxBluetoothManager::begin(const char *deviceName) {
  _deviceName = deviceName ? deviceName : BT_DEVICE_NAME;

  if (!_btSerial.begin(_deviceName)) {
    APP_LOGE(TAG, "Failed to initialize Bluetooth Serial!");
    _isInitialized = false;
    return false;
  }

  _isInitialized = true;
  APP_LOGI(TAG, "Bluetooth Serial initialized ('%s')", _deviceName.c_str());
  return true;
}

void BoxBluetoothManager::stop() {
  if (_isInitialized) {
    _btSerial.end();
    _isInitialized = false;
  }
}

bool BoxBluetoothManager::isConnected() const {
  if (!_isInitialized) return false;
  return const_cast<BluetoothSerial&>(_btSerial).hasClient();
}

void BoxBluetoothManager::print(const String &msg) {
  if (_isInitialized && isConnected()) {
    _btSerial.print(msg);
  }
}

void BoxBluetoothManager::println(const String &msg) {
  if (_isInitialized && isConnected()) {
    _btSerial.println(msg);
  }
}

void BoxBluetoothManager::printf(const char *format, ...) {
  if (_isInitialized && isConnected()) {
    char locBuf[256];
    va_list arg;
    va_start(arg, format);
    vsnprintf(locBuf, sizeof(locBuf), format, arg);
    va_end(arg);
    _btSerial.print(locBuf);
  }
}

void BoxBluetoothManager::printStatus() {
  Serial.println("\n--- Bluetooth Status ---");
  Serial.printf(" Bluetooth Ready : %s\n", _isInitialized ? "YES" : "NO");
  Serial.printf(" Device Name     : %s\n", _deviceName.c_str());
  Serial.printf(" Client Connected: %s\n", isConnected() ? "YES" : "NO");
  Serial.println("------------------------\n");
}

void BoxBluetoothManager::update() {
  if (!_isInitialized) return;

  while (_btSerial.available()) {
    char c = (char)_btSerial.read();

    if (c == '\r' || c == '\n') {
      if (_rxBuffer.length() > 0) {
        if (_commandCallback) {
          _commandCallback(_rxBuffer);
        }
        _rxBuffer = "";
      }
    } else {
      if (_rxBuffer.length() < 128) {
        _rxBuffer += c;
      }
    }
  }
}
