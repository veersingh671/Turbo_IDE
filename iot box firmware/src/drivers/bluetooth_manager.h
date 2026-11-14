#pragma once
#include <Arduino.h>
#include "BluetoothSerial.h"
#include "config.h"

typedef void (*BtCommandCallback)(const String &command);

class BoxBluetoothManager {
public:
  BoxBluetoothManager();

  bool begin(const char *deviceName = BT_DEVICE_NAME);
  void stop();
  void update();

  void setCommandCallback(BtCommandCallback cb) { _commandCallback = cb; }
  void print(const String &msg);
  void println(const String &msg);
  void printf(const char *format, ...);

  bool isConnected() const;
  bool isReady() const { return _isInitialized; }
  String getDeviceName() const { return _deviceName; }
  void printStatus();

private:
  BluetoothSerial _btSerial;
  bool _isInitialized;
  String _deviceName;
  String _rxBuffer;
  BtCommandCallback _commandCallback;
};
