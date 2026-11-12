#pragma once
#include <Arduino.h>
#include "pinout.h"
#include "config.h"

enum ModemTestIndex {
  TEST_PWRKEY = 0,
  TEST_AT_HANDSHAKE,
  TEST_MODEM_ID,
  TEST_IMEI,
  TEST_VBAT,
  TEST_SIM_DETECT,
  TEST_SIM_ICCID,
  TEST_QSIMDET_CONFIG,
  TEST_RF_SIGNAL,
  TEST_BASE_STATION,
  TEST_NET_REG,
  TEST_OPERATOR,
  TEST_APN_CONFIG,
  TEST_DATA_ACTIVATE,
  TEST_INTERNET_PING,
  TEST_SPEED_TEST,
  TOTAL_MODEM_TESTS
};

struct ModemTestResult {
  const char *testName;
  bool passed;
  bool warningOnly;
  String detail;
};

class ModemEC200U {
public:
  ModemEC200U();

  // Initialization & Hardware Control
  bool begin(HardwareSerial &serialPort, int rxPin = PIN_GSM_RX, int txPin = PIN_GSM_TX,
             int pwrKeyPin = PIN_GSM_PWRKEY, unsigned long baud = MODEM_DEFAULT_BAUD);
  void powerOnPulse(unsigned long pulseDurationMs = MODEM_PWRKEY_PULSE_MS);
  void hardwareReset(unsigned long resetPulseMs = 300);
  unsigned long detectAndLockBaud();

  // AT Command Engine
  String sendATWithResponse(const char *command, unsigned long timeout = MODEM_DEFAULT_TIMEOUT);
  bool sendAT(const char *command, unsigned long timeout = MODEM_DEFAULT_TIMEOUT);
  String readResponse(unsigned long timeout = MODEM_DEFAULT_TIMEOUT);
  void flushRx();

  // SIM & Network Management
  bool checkSimReadyOnce();
  bool solveSimDetection();
  bool setSimDetectionMode(int mode);
  bool waitForNetworkRegistration(int maxWaitSeconds = 15);
  bool configureAPN(const String &apn = MODEM_DEFAULT_APN);
  bool activateDataLink();
  bool deactivateDataLink();
  bool checkInternetReachability();
  float runSpeedTest(bool verbose = true);

  // Status & Telemetry
  int getSignalQuality(); // CSQ (0-31, 99=none)
  int getBatteryVoltage(); // mV
  String getIMEI();
  String getOperator();
  String getAssignedIP();
  bool isSimReady() const { return _simReady; }
  bool isRegistered() const { return _networkRegistered; }
  bool isDataActive() const { return _dataActive; }

  // Diagnostics & Scorecard
  void initTestRegistry();
  void runFullDiagnostics();
  void printDiagnosticScorecard();
  const ModemTestResult* getTestResults() const { return _tests; }

  // Background Task Update
  void update();

  // Access Serial directly if needed
  HardwareSerial* getSerial() { return _serial; }
  String getAPN() const { return _currentAPN; }
  void setAPN(const String &apn) { _currentAPN = apn; }

private:
  HardwareSerial *_serial;
  int _rxPin;
  int _txPin;
  int _pwrKeyPin;
  unsigned long _baud;
  String _currentAPN;

  bool _isInitialized;
  bool _simReady;
  bool _networkRegistered;
  bool _dataActive;
  int _csq;
  int _vbatMv;
  String _imei;
  String _operatorName;
  String _ipAddress;

  unsigned long _lastPollTime;
  ModemTestResult _tests[TOTAL_MODEM_TESTS];
};
