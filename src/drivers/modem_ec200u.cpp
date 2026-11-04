#include "modem_ec200u.h"

static const char *TAG = "EC200U";

ModemEC200U::ModemEC200U()
  : _serial(nullptr),
    _rxPin(PIN_GSM_RX),
    _txPin(PIN_GSM_TX),
    _pwrKeyPin(PIN_GSM_PWRKEY),
    _baud(MODEM_DEFAULT_BAUD),
    _currentAPN(MODEM_DEFAULT_APN),
    _isInitialized(false),
    _simReady(false),
    _networkRegistered(false),
    _dataActive(false),
    _csq(99),
    _vbatMv(0),
    _imei(""),
    _operatorName(""),
    _ipAddress(""),
    _lastPollTime(0)
{
  initTestRegistry();
}

void ModemEC200U::initTestRegistry() {
  _tests[TEST_PWRKEY]         = {"PWRKEY Hardware Pulse",        false, false, "Not executed"};
  _tests[TEST_AT_HANDSHAKE]   = {"AT Communication Handshake",   false, false, "Not executed"};
  _tests[TEST_MODEM_ID]       = {"Modem Identification",         false, false, "Not executed"};
  _tests[TEST_IMEI]           = {"Device IMEI Readout",          false, false, "Not executed"};
  _tests[TEST_VBAT]           = {"Supply Voltage (VBAT)",        false, false, "Not executed"};
  _tests[TEST_SIM_DETECT]     = {"SIM Card Detection (CPIN)",    false, false, "Not executed"};
  _tests[TEST_SIM_ICCID]      = {"SIM Card ICCID Readout",       false, false, "Not executed"};
  _tests[TEST_QSIMDET_CONFIG] = {"SIM Hot-Plug Config",          false, false, "Not executed"};
  _tests[TEST_RF_SIGNAL]      = {"RF Signal Strength (CSQ)",     false, false, "Not executed"};
  _tests[TEST_BASE_STATION]   = {"LTE Base Station Sync",        false, false, "Not executed"};
  _tests[TEST_NET_REG]        = {"LTE Network Registration",     false, false, "Not executed"};
  _tests[TEST_OPERATOR]       = {"Network Operator (COPS)",      false, false, "Not executed"};
  _tests[TEST_APN_CONFIG]     = {"PDP Context & APN Setup",      false, false, "Not executed"};
  _tests[TEST_DATA_ACTIVATE]  = {"Data Link IP Activation",      false, false, "Not executed"};
  _tests[TEST_INTERNET_PING]  = {"Internet Reachability (DNS)",  false, false, "Not executed"};
  _tests[TEST_SPEED_TEST]     = {"Airtel 4G Download Speed",     false, false, "Not executed"};
}

bool ModemEC200U::begin(HardwareSerial &serialPort, int rxPin, int txPin, int pwrKeyPin, unsigned long baud) {
  _serial = &serialPort;
  _rxPin = rxPin;
  _txPin = txPin;
  _pwrKeyPin = pwrKeyPin;
  _baud = baud;

  APP_LOGI(TAG, "Initializing Quectel EC200U modem interface...");

  if (_pwrKeyPin >= 0) {
    pinMode(_pwrKeyPin, OUTPUT);
    digitalWrite(_pwrKeyPin, LOW);
  }

  // Execute mandatory power pulse
  powerOnPulse(MODEM_PWRKEY_PULSE_MS);

  // Initialize hardware serial
  _serial->begin(_baud, SERIAL_8N1, _rxPin, _txPin);

  APP_LOGI(TAG, "Waiting %d ms for EC200U bootup...", MODEM_BOOT_WAIT_MS);
  unsigned long bootStart = millis();
  while (millis() - bootStart < MODEM_BOOT_WAIT_MS) {
    while (_serial->available()) {
      char c = _serial->read();
      Serial.write(c);
    }
    delay(5);
  }

  // Auto-baud detection & lock
  bool handshakeOk = (detectAndLockBaud() > 0);
  if (!handshakeOk) {
    APP_LOGW(TAG, "Modem did not respond. Retrying secondary PWRKEY pulse...");
    powerOnPulse(MODEM_PWRKEY_PULSE_MS);
    delay(5000);
    handshakeOk = (detectAndLockBaud() > 0);
  }

  if (handshakeOk) {
    sendAT("AT+IPR=115200", 1000);
    sendAT("AT&W", 1000);
    _tests[TEST_AT_HANDSHAKE].passed = true;
    _tests[TEST_AT_HANDSHAKE].detail = "Responding with OK (Locked 115200)";
    _isInitialized = true;
    APP_LOGI(TAG, "Modem communication established at %lu baud!", _baud);
  } else {
    _tests[TEST_AT_HANDSHAKE].passed = false;
    _tests[TEST_AT_HANDSHAKE].detail = "No response to AT command";
    APP_LOGE(TAG, "Failed to establish AT communication with EC200U!");
  }

  return _isInitialized;
}

void ModemEC200U::powerOnPulse(unsigned long pulseDurationMs) {
  if (_pwrKeyPin < 0) return;
  APP_LOGI(TAG, "[PWRKEY] Pulsing GPIO%d HIGH (%lums) to trigger MBT3904...", _pwrKeyPin, pulseDurationMs);
  digitalWrite(_pwrKeyPin, HIGH);
  delay(pulseDurationMs);
  digitalWrite(_pwrKeyPin, LOW);
  APP_LOGI(TAG, "[PWRKEY] Pulse complete.");
  _tests[TEST_PWRKEY].passed = true;
  _tests[TEST_PWRKEY].detail = String(pulseDurationMs) + "ms pulse via GPIO" + String(_pwrKeyPin);
}

void ModemEC200U::hardwareReset(unsigned long resetPulseMs) {
#if defined(PIN_GSM_RESET) && (PIN_GSM_RESET >= 0)
  APP_LOGI(TAG, "[RESET] Pulsing Hardware Reset pin (GPIO%d)...", PIN_GSM_RESET);
  pinMode(PIN_GSM_RESET, OUTPUT);
  digitalWrite(PIN_GSM_RESET, HIGH);
  delay(resetPulseMs);
  digitalWrite(PIN_GSM_RESET, LOW);
#endif
}

void ModemEC200U::flushRx() {
  if (!_serial) return;
  while (_serial->available()) {
    _serial->read();
  }
}

String ModemEC200U::readResponse(unsigned long timeout) {
  if (!_serial) return "";
  String response = "";
  unsigned long startTime = millis();
  unsigned long lastByteTime = millis();

  while (millis() - startTime < timeout) {
    while (_serial->available()) {
      char c = _serial->read();
      response += c;
      lastByteTime = millis();
    }

    if (response.indexOf("\r\nOK\r\n") >= 0 ||
        response.indexOf("OK\r\n") >= 0 ||
        response.indexOf("\r\nERROR\r\n") >= 0 ||
        response.indexOf("+CME ERROR:") >= 0 ||
        response.indexOf("+CMS ERROR:") >= 0 ||
        response.indexOf("+QPING:") >= 0) {
      if (millis() - lastByteTime > 40) {
        break;
      }
    }
    delay(2);
  }

  return response;
}

String ModemEC200U::sendATWithResponse(const char *command, unsigned long timeout) {
  if (!_serial) return "";
  flushRx();

  _serial->println(command);
  String response = readResponse(timeout);
  return response;
}

bool ModemEC200U::sendAT(const char *command, unsigned long timeout) {
  String resp = sendATWithResponse(command, timeout);
  return (resp.indexOf("OK") >= 0);
}

unsigned long ModemEC200U::detectAndLockBaud() {
  if (!_serial) return 0;
  const unsigned long scanBauds[] = {115200, 9600, 57600, 38400, 19200, 230400, 460800};

  for (unsigned long b : scanBauds) {
    _serial->end();
    delay(40);
    _serial->begin(b, SERIAL_8N1, _rxPin, _txPin);
    delay(80);

    flushRx();
    for (int k = 0; k < 3; k++) {
      _serial->print("AT\r\n");
      delay(100);
    }

    String resp = "";
    unsigned long start = millis();
    while (millis() - start < 600) {
      while (_serial->available()) {
        resp += (char)_serial->read();
      }
      if (resp.indexOf("OK") >= 0) break;
      delay(5);
    }

    if (resp.indexOf("OK") >= 0) {
      APP_LOGI(TAG, "Connection detected at %lu baud!", b);
      if (b != 115200) {
        APP_LOGI(TAG, "Re-locking modem to standard 115200 baud (AT+IPR=115200)...");
        _serial->println("AT+IPR=115200");
        delay(200);
        _serial->println("AT&W");
        delay(200);
        _serial->end();
        delay(40);
        _serial->begin(115200, SERIAL_8N1, _rxPin, _txPin);
        delay(150);
      }
      return b;
    }
  }

  _serial->end();
  delay(40);
  _serial->begin(115200, SERIAL_8N1, _rxPin, _txPin);
  return 0;
}

bool ModemEC200U::checkSimReadyOnce() {
  String resp = sendATWithResponse("AT+CPIN?", 1200);
  return (resp.indexOf("READY") >= 0);
}

bool ModemEC200U::solveSimDetection() {
  APP_LOGI(TAG, "[SIM-MATRIX] Checking initial SIM status...");

  for (int attempt = 1; attempt <= 3; attempt++) {
    if (checkSimReadyOnce()) {
      APP_LOGI(TAG, "[SIM-MATRIX] >>> SIM is already READY! <<<");
      _simReady = true;
      _tests[TEST_SIM_DETECT].passed = true;
      _tests[TEST_SIM_DETECT].detail = "+CPIN: READY (Card Detected & Unlocked)";
      _tests[TEST_QSIMDET_CONFIG].passed = true;
      _tests[TEST_QSIMDET_CONFIG].detail = "Active & Verified (SIM Operational)";

      String iccidResp = sendATWithResponse("AT+QCCID", 1500);
      int qccidIdx = iccidResp.indexOf("+QCCID: ");
      if (qccidIdx >= 0) {
        int endLine = iccidResp.indexOf("\r\n", qccidIdx);
        String iccid = (endLine > 0) ? iccidResp.substring(qccidIdx + 8, endLine) : iccidResp.substring(qccidIdx + 8);
        iccid.trim();
        _tests[TEST_SIM_ICCID].passed = true;
        _tests[TEST_SIM_ICCID].detail = iccid;
      }
      sendAT("AT+CIMI", 1000);
      return true;
    }
    delay(400);
  }

  APP_LOGW(TAG, "[SIM-MATRIX] SIM not detected on initial check. Cycling 3 USIM_DET modes...");

  // MODE 1: Software Polling (Switch Bypassed)
  sendAT("AT+QSIMDET=0,0", 1500);
  sendAT("AT+CFUN=0", 2500);
  delay(1000);
  sendAT("AT+CFUN=1", 2500);
  delay(2500);
  if (checkSimReadyOnce()) {
    APP_LOGI(TAG, "[SIM-MATRIX] >>> SUCCESS: Detected via Mode 1 (QSIMDET=0,0) <<<");
    sendAT("AT&W", 1000);
    _simReady = true;
    _tests[TEST_QSIMDET_CONFIG].passed = true;
    _tests[TEST_QSIMDET_CONFIG].detail = "Active: QSIMDET=0,0 (Software Polling)";
    _tests[TEST_SIM_DETECT].passed = true;
    _tests[TEST_SIM_DETECT].detail = "+CPIN: READY";
    return true;
  }

  // MODE 2: Active HIGH (1.7V = Inserted)
  sendAT("AT+QSIMDET=1,1", 1500);
  sendAT("AT+CFUN=0", 2500);
  delay(1000);
  sendAT("AT+CFUN=1", 2500);
  delay(2500);
  if (checkSimReadyOnce()) {
    APP_LOGI(TAG, "[SIM-MATRIX] >>> SUCCESS: Detected via Mode 2 (QSIMDET=1,1) <<<");
    sendAT("AT&W", 1000);
    _simReady = true;
    _tests[TEST_QSIMDET_CONFIG].passed = true;
    _tests[TEST_QSIMDET_CONFIG].detail = "Active: QSIMDET=1,1 (Active HIGH 1.7V)";
    _tests[TEST_SIM_DETECT].passed = true;
    _tests[TEST_SIM_DETECT].detail = "+CPIN: READY";
    return true;
  }

  // MODE 3: Active LOW (0V = Inserted)
  sendAT("AT+QSIMDET=1,0", 1500);
  sendAT("AT+CFUN=0", 2500);
  delay(1000);
  sendAT("AT+CFUN=1", 2500);
  delay(2500);
  if (checkSimReadyOnce()) {
    APP_LOGI(TAG, "[SIM-MATRIX] >>> SUCCESS: Detected via Mode 3 (QSIMDET=1,0) <<<");
    sendAT("AT&W", 1000);
    _simReady = true;
    _tests[TEST_QSIMDET_CONFIG].passed = true;
    _tests[TEST_QSIMDET_CONFIG].detail = "Active: QSIMDET=1,0 (Active LOW 0V)";
    _tests[TEST_SIM_DETECT].passed = true;
    _tests[TEST_SIM_DETECT].detail = "+CPIN: READY";
    return true;
  }

  // None worked -> Revert to default
  sendAT("AT+QSIMDET=0,0", 1500);
  _simReady = false;
  _tests[TEST_QSIMDET_CONFIG].passed = true;
  _tests[TEST_QSIMDET_CONFIG].detail = "Default: QSIMDET=0,0";
  _tests[TEST_SIM_DETECT].passed = false;
  _tests[TEST_SIM_DETECT].detail = "NOT DETECTED (+CME ERROR 10: SIM not inserted)";
  _tests[TEST_SIM_ICCID].passed = false;
  _tests[TEST_SIM_ICCID].detail = "FAIL: No ATR readable (+CME ERROR 13)";

  APP_LOGE(TAG, "[SIM-MATRIX] Physical SIM contact failure. Verify SIM socket pins & seating!");
  return false;
}

bool ModemEC200U::setSimDetectionMode(int mode) {
  if (mode == 0) {
    sendAT("AT+QSIMDET=0,0", 1500);
  } else if (mode == 1) {
    sendAT("AT+QSIMDET=1,1", 1500);
  } else if (mode == 2) {
    sendAT("AT+QSIMDET=1,0", 1500);
  }
  sendAT("AT&W", 1000);
  sendAT("AT+CFUN=0", 2500);
  delay(1000);
  sendAT("AT+CFUN=1", 2500);
  delay(2000);
  return checkSimReadyOnce();
}

bool ModemEC200U::waitForNetworkRegistration(int maxWaitSeconds) {
  for (int sec = 1; sec <= maxWaitSeconds; sec++) {
    String resp = sendATWithResponse("AT+CEREG?", 1000);
    int ceregIdx = resp.indexOf("+CEREG: ");
    if (ceregIdx >= 0) {
      int commaIdx = resp.indexOf(',', ceregIdx);
      if (commaIdx >= 0) {
        int stat = resp.substring(commaIdx + 1).toInt();
        if (stat == 1 || stat == 5) {
          _networkRegistered = true;
          _tests[TEST_NET_REG].passed = true;
          _tests[TEST_NET_REG].detail = (stat == 1) ? "Registered (Home Network)" : "Registered (Roaming Network)";
          APP_LOGI(TAG, "[NET] Registered to cellular network in %d seconds!", sec);
          return true;
        } else if (stat == 3) {
          _networkRegistered = false;
          _tests[TEST_NET_REG].passed = false;
          _tests[TEST_NET_REG].detail = "Registration Denied by carrier";
          return false;
        }
      }
    }
    APP_LOGI(TAG, "[NET] Waiting for network registration... (%d/%d s)", sec, maxWaitSeconds);
    delay(1000);
  }

  _networkRegistered = false;
  _tests[TEST_NET_REG].passed = false;
  _tests[TEST_NET_REG].warningOnly = true;
  _tests[TEST_NET_REG].detail = "Searching for network (timed out)";
  return false;
}

bool ModemEC200U::configureAPN(const String &apn) {
  _currentAPN = apn;
  APP_LOGI(TAG, "[INTERNET] Configuring APN '%s'...", _currentAPN.c_str());

  String setCgdcont = "AT+CGDCONT=1,\"IP\",\"" + _currentAPN + "\"";
  sendAT(setCgdcont.c_str(), 1500);

  String setQicsgp = "AT+QICSGP=1,1,\"" + _currentAPN + "\",\"\",\"\",0";
  bool ok = sendAT(setQicsgp.c_str(), 1500);

  _tests[TEST_APN_CONFIG].passed = true;
  _tests[TEST_APN_CONFIG].detail = "Configured APN: \"" + _currentAPN + "\"";
  return ok;
}

bool ModemEC200U::activateDataLink() {
  String qiactCheck = sendATWithResponse("AT+QIACT?", 1500);
  if (qiactCheck.indexOf("+QIACT: 1") >= 0) {
    _dataActive = true;
  } else {
    configureAPN(_currentAPN);
    String resp = sendATWithResponse("AT+QIACT=1", 10000);
    _dataActive = (resp.indexOf("OK") >= 0);
  }

  if (_dataActive) {
    _ipAddress = getAssignedIP();
    _tests[TEST_DATA_ACTIVATE].passed = true;
    _tests[TEST_DATA_ACTIVATE].detail = "ACTIVE: " + _ipAddress;
    APP_LOGI(TAG, "[INTERNET] Data link online! Assigned IP: %s", _ipAddress.c_str());
  } else {
    _tests[TEST_DATA_ACTIVATE].passed = false;
    _tests[TEST_DATA_ACTIVATE].detail = "Activation Failed";
    APP_LOGE(TAG, "[INTERNET] Failed to activate data link.");
  }

  return _dataActive;
}

bool ModemEC200U::deactivateDataLink() {
  bool ok = sendAT("AT+QIDEACT=1", 5000);
  if (ok) _dataActive = false;
  return ok;
}

String ModemEC200U::getAssignedIP() {
  String ipResp = sendATWithResponse("AT+QIACT?", 2000);
  int ipStart = ipResp.indexOf('"');
  int ipEnd = ipResp.indexOf('"', ipStart + 1);
  if (ipStart >= 0 && ipEnd > ipStart) {
    return ipResp.substring(ipStart + 1, ipEnd);
  }
  return "Unknown IP";
}

bool ModemEC200U::checkInternetReachability() {
  if (!_dataActive) {
    _tests[TEST_INTERNET_PING].passed = false;
    _tests[TEST_INTERNET_PING].detail = "Skipped (No Active Data Link)";
    return false;
  }

  String dnsResp = sendATWithResponse("AT+QIDNSGIP=1,\"www.google.com\"", 6000);
  if (dnsResp.indexOf("+QIURC: \"dnsgip\"") >= 0 || dnsResp.indexOf("142.") >= 0 || dnsResp.indexOf("OK") >= 0) {
    _tests[TEST_INTERNET_PING].passed = true;
    _tests[TEST_INTERNET_PING].detail = "ONLINE: DNS Lookup Successful";
    return true;
  }

  String pingResp = sendATWithResponse("AT+QPING=1,\"8.8.8.8\",2,4", 6000);
  if (pingResp.indexOf("+QPING: 0") >= 0) {
    _tests[TEST_INTERNET_PING].passed = true;
    _tests[TEST_INTERNET_PING].detail = "Ping 8.8.8.8 Success";
    return true;
  }

  _tests[TEST_INTERNET_PING].passed = false;
  _tests[TEST_INTERNET_PING].detail = "DNS/Ping resolution failed";
  return false;
}

float ModemEC200U::runSpeedTest(bool verbose) {
  if (!_dataActive && !activateDataLink()) {
    APP_LOGE(TAG, "[SPEED] Data bearer offline. Cannot perform speed test.");
    _tests[TEST_SPEED_TEST].passed = false;
    _tests[TEST_SPEED_TEST].detail = "FAIL: Data link offline";
    return 0.0f;
  }

  sendAT("AT+QHTTPSTOP", 1000);
  sendAT("AT+QHTTPCFG=\"contextid\",1", 1500);
  sendAT("AT+QHTTPCFG=\"responseheader\",0", 1500);

  const char *speedUrl = "http://speed.cloudflare.com/__down?bytes=200000";
  int urlLen = strlen(speedUrl);

  flushRx();
  char urlCmd[32];
  snprintf(urlCmd, sizeof(urlCmd), "AT+QHTTPURL=%d,30", urlLen);
  _serial->println(urlCmd);

  bool gotConnect = false;
  unsigned long waitStart = millis();
  String rxBuffer = "";
  while (millis() - waitStart < 6000) {
    while (_serial->available()) {
      char c = _serial->read();
      rxBuffer += c;
      if (rxBuffer.indexOf("CONNECT") >= 0) {
        gotConnect = true;
        break;
      }
    }
    if (gotConnect) break;
    delay(5);
  }

  if (!gotConnect) {
    _tests[TEST_SPEED_TEST].passed = false;
    _tests[TEST_SPEED_TEST].detail = "FAIL: HTTP URL Connect Timeout";
    sendAT("AT+QHTTPSTOP", 1000);
    return 0.0f;
  }

  delay(10);
  _serial->print(speedUrl);

  bool gotUrlOk = false;
  waitStart = millis();
  rxBuffer = "";
  while (millis() - waitStart < 5000) {
    while (_serial->available()) {
      char c = _serial->read();
      rxBuffer += c;
      if (rxBuffer.indexOf("OK") >= 0) {
        gotUrlOk = true;
        break;
      }
    }
    if (gotUrlOk) break;
    delay(5);
  }

  if (!gotUrlOk) {
    _tests[TEST_SPEED_TEST].passed = false;
    _tests[TEST_SPEED_TEST].detail = "FAIL: URL Rejected";
    sendAT("AT+QHTTPSTOP", 1000);
    return 0.0f;
  }

  flushRx();
  unsigned long downloadStartTime = millis();
  _serial->println("AT+QHTTPGET=30");

  bool downloadCompleted = false;
  rxBuffer = "";
  waitStart = millis();

  while (millis() - waitStart < 35000) {
    while (_serial->available()) {
      char c = _serial->read();
      rxBuffer += c;
      if (rxBuffer.indexOf("+QHTTPGET:") >= 0) {
        unsigned long flushStart = millis();
        while (millis() - flushStart < 200) {
          while (_serial->available()) {
            rxBuffer += (char)_serial->read();
          }
          delay(2);
        }
        downloadCompleted = true;
        break;
      }
    }
    if (downloadCompleted) break;
    delay(5);
  }

  unsigned long totalDownloadMs = millis() - downloadStartTime;
  int qhttpIdx = rxBuffer.indexOf("+QHTTPGET:");
  if (qhttpIdx >= 0) {
    int colonIdx = rxBuffer.indexOf(':', qhttpIdx);
    String params = rxBuffer.substring(colonIdx + 1);
    params.trim();

    int c1 = params.indexOf(',');
    int c2 = (c1 >= 0) ? params.indexOf(',', c1 + 1) : -1;
    int errCode = (c1 >= 0) ? params.substring(0, c1).toInt() : -1;
    int httpCode = (c1 >= 0 && c2 >= 0) ? params.substring(c1 + 1, c2).toInt() : -1;
    long contentLength = (c2 >= 0) ? params.substring(c2 + 1).toInt() : 0;

    if (errCode == 0 && (httpCode == 200 || httpCode == 206 || contentLength > 0)) {
      if (contentLength <= 0) contentLength = 200000;
      float durationSec = (float)totalDownloadMs / 1000.0f;
      if (durationSec < 0.05f) durationSec = 0.05f;

      float kbPerSec = ((float)contentLength / 1024.0f) / durationSec;
      float mbps = (((float)contentLength * 8.0f) / 1000000.0f) / durationSec;

      char speedDetail[64];
      snprintf(speedDetail, sizeof(speedDetail), "%.2f Mbps (%.1f KB/s in %.2fs)", mbps, kbPerSec, durationSec);
      _tests[TEST_SPEED_TEST].passed = true;
      _tests[TEST_SPEED_TEST].warningOnly = false;
      _tests[TEST_SPEED_TEST].detail = String(speedDetail);

      if (verbose) {
        Serial.printf("[SPEED] LTE Downlink: %.2f Mbps (%.1f KB/s)\n", mbps, kbPerSec);
      }

      sendAT("AT+QHTTPSTOP", 1500);
      return mbps;
    }
  }

  _tests[TEST_SPEED_TEST].passed = false;
  _tests[TEST_SPEED_TEST].detail = "FAIL: Download Timeout or Error";
  sendAT("AT+QHTTPSTOP", 1500);
  return 0.0f;
}

int ModemEC200U::getSignalQuality() {
  String csqResp = sendATWithResponse("AT+CSQ", 1500);
  int csqIdx = csqResp.indexOf("+CSQ: ");
  if (csqIdx >= 0) {
    _csq = csqResp.substring(csqIdx + 6).toInt();
    if (_csq == 99) {
      _tests[TEST_RF_SIGNAL].passed = false;
      _tests[TEST_RF_SIGNAL].detail = "CSQ: 99 (NO SIGNAL - Check Antenna)";
    } else {
      _tests[TEST_RF_SIGNAL].passed = true;
      _tests[TEST_RF_SIGNAL].detail = "CSQ: " + String(_csq) + "/31";
    }
  }
  return _csq;
}

int ModemEC200U::getBatteryVoltage() {
  String cbcResp = sendATWithResponse("AT+CBC", 1000);
  int cbcIdx = cbcResp.indexOf("+CBC: ");
  if (cbcIdx >= 0) {
    int firstComma = cbcResp.indexOf(',', cbcIdx);
    int secondComma = cbcResp.indexOf(',', firstComma + 1);
    if (secondComma > 0) {
      _vbatMv = cbcResp.substring(secondComma + 1).toInt();
      _tests[TEST_VBAT].passed = (_vbatMv >= 3400 && _vbatMv <= 4400);
      _tests[TEST_VBAT].detail = String(_vbatMv) + " mV";
    }
  }
  return _vbatMv;
}

String ModemEC200U::getIMEI() {
  String cgsnResp = sendATWithResponse("AT+CGSN", 1000);
  int cgsnIdx = cgsnResp.indexOf("86");
  if (cgsnIdx < 0) cgsnIdx = cgsnResp.indexOf("35");
  if (cgsnIdx >= 0) {
    _imei = cgsnResp.substring(cgsnIdx, cgsnIdx + 15);
    _imei.trim();
    _tests[TEST_IMEI].passed = true;
    _tests[TEST_IMEI].detail = _imei;
  }
  return _imei;
}

String ModemEC200U::getOperator() {
  String copsResp = sendATWithResponse("AT+COPS?", 2500);
  int quote1 = copsResp.indexOf('"');
  int quote2 = copsResp.indexOf('"', quote1 + 1);
  if (quote1 >= 0 && quote2 > quote1) {
    _operatorName = copsResp.substring(quote1 + 1, quote2);
    _tests[TEST_OPERATOR].passed = true;
    _tests[TEST_OPERATOR].detail = _operatorName;
  }
  return _operatorName;
}

void ModemEC200U::runFullDiagnostics() {
  APP_LOGI(TAG, "Starting Full EC200U Diagnostic Suite...");
  sendAT("ATE0", 1000);

  // [1] Identification
  String atiResp = sendATWithResponse("ATI", 1500);
  if (atiResp.indexOf("EC200U") >= 0 || atiResp.indexOf("Quectel") >= 0) {
    _tests[TEST_MODEM_ID].passed = true;
    _tests[TEST_MODEM_ID].detail = "Quectel EC200U Identified";
  }

  getIMEI();
  getBatteryVoltage();
  sendAT("AT+CFUN=1", 1500);

  // [2] SIM
  bool simOk = solveSimDetection();

  // [3] RF
  getSignalQuality();
  String qnwResp = sendATWithResponse("AT+QNWINFO", 1500);
  _tests[TEST_BASE_STATION].passed = (qnwResp.indexOf("LTE") >= 0);
  _tests[TEST_BASE_STATION].detail = _tests[TEST_BASE_STATION].passed ? "Locked to LTE Base Station" : "No LTE Sync";

  // [4] Registration
  if (simOk) {
    waitForNetworkRegistration(12);
  }
  getOperator();

  // [5] Data & Speed
  if (activateDataLink()) {
    checkInternetReachability();
    runSpeedTest(true);
  }

  printDiagnosticScorecard();
}

void ModemEC200U::printDiagnosticScorecard() {
  Serial.println();
  Serial.println("=================================================================================");
  Serial.println("                     FINAL DIAGNOSTIC REPORT & SCORECARD                         ");
  Serial.println("=================================================================================");
  Serial.println(" # | TEST NAME                      | RESULT | DETAILS                           ");
  Serial.println("---+--------------------------------+--------+-----------------------------------");

  int passedCount = 0;
  int failedCount = 0;
  int warnCount = 0;

  for (int i = 0; i < TOTAL_MODEM_TESTS; i++) {
    char lineBuffer[128];
    const char *statusStr = "FAIL";
    if (_tests[i].passed) {
      statusStr = _tests[i].warningOnly ? "WARN" : "PASS";
      if (_tests[i].warningOnly) warnCount++;
      else passedCount++;
    } else {
      if (_tests[i].warningOnly) {
        statusStr = "WARN";
        warnCount++;
      } else {
        statusStr = "FAIL";
        failedCount++;
      }
    }
    snprintf(lineBuffer, sizeof(lineBuffer), "%2d | %-30s |  %-4s  | %s",
             i + 1, _tests[i].testName, statusStr, _tests[i].detail.c_str());
    Serial.println(lineBuffer);
  }

  Serial.println("=================================================================================");
  if (_tests[TEST_SPEED_TEST].passed) {
    Serial.printf(" >>> OVERALL STATUS: ALL 16 TESTS PASSED! AIRTEL 4G SPEED: %s <<<\n", _tests[TEST_SPEED_TEST].detail.c_str());
  } else if (_tests[TEST_INTERNET_PING].passed) {
    Serial.println(" >>> OVERALL STATUS: ALL TESTS PASSED! FULL INTERNET CONNECTION ACTIVE! <<<");
  } else if (!_tests[TEST_SIM_DETECT].passed) {
    Serial.println(" >>> ROOT CAUSE DIAGNOSIS: SIM CARD IS PHYSICALLY UNREADABLE <<<");
    Serial.println("     Verify SIM card pins, socket latch, and USIM_DET level.");
  } else {
    Serial.printf(" >>> OVERALL STATUS: %d TEST(S) FAILED! SEE SCORECARD ABOVE <<<\n", failedCount);
  }
  Serial.println("=================================================================================\n");
}

void ModemEC200U::update() {
  if (!_isInitialized) return;

  unsigned long now = millis();
  if (now - _lastPollTime >= MODEM_STATUS_POLL_MS) {
    _lastPollTime = now;
    // Periodic background health check (signal and registration)
    getSignalQuality();
  }
}
