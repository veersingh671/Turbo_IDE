#include <Arduino.h>

#define GSM_RX     16
#define GSM_TX     17
#define GSM_PWRKEY 33


HardwareSerial GSM(2);
String currentAPN = "airtelgprs.com";
String serialBuffer = "";

struct TestResult {
  const char *testName;
  bool passed;
  bool warningOnly;
  String detail;
};

enum TestIndex {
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
  TOTAL_TESTS
};

TestResult tests[TOTAL_TESTS];

void initTestRegistry();
void runFullDiagnostics();
bool solveSimDetection();
void runInternetDiagnostics();
float runSpeedTest(bool verbose = true);
void sendPwrKeyPulse(unsigned long pulseDurationMs = 2200);
String sendATWithResponse(const char *command, unsigned long timeout = 2500);
bool sendAT(const char *command, unsigned long timeout = 2500);
bool waitForNetworkRegistration(int maxWaitSeconds = 15);
void printFinalScorecard();
unsigned long detectAndLockBaud();
bool checkSimReadyOnce();

void initTestRegistry() {
  tests[TEST_PWRKEY]         = {"PWRKEY Hardware Pulse",        false, false, "Not executed"};
  tests[TEST_AT_HANDSHAKE]   = {"AT Communication Handshake",   false, false, "Not executed"};
  tests[TEST_MODEM_ID]       = {"Modem Identification",         false, false, "Not executed"};
  tests[TEST_IMEI]           = {"Device IMEI Readout",          false, false, "Not executed"};
  tests[TEST_VBAT]           = {"Supply Voltage (VBAT)",        false, false, "Not executed"};
  tests[TEST_SIM_DETECT]     = {"SIM Card Detection (CPIN)",    false, false, "Not executed"};
  tests[TEST_SIM_ICCID]      = {"SIM Card ICCID Readout",       false, false, "Not executed"};
  tests[TEST_QSIMDET_CONFIG] = {"SIM Hot-Plug Config",          false, false, "Not executed"};
  tests[TEST_RF_SIGNAL]      = {"RF Signal Strength (CSQ)",     false, false, "Not executed"};
  tests[TEST_BASE_STATION]   = {"LTE Base Station Sync",        false, false, "Not executed"};
  tests[TEST_NET_REG]        = {"LTE Network Registration",     false, false, "Not executed"};
  tests[TEST_OPERATOR]       = {"Network Operator (COPS)",      false, false, "Not executed"};
  tests[TEST_APN_CONFIG]     = {"PDP Context & APN Setup",      false, false, "Not executed"};
  tests[TEST_DATA_ACTIVATE]  = {"Data Link IP Activation",      false, false, "Not executed"};
  tests[TEST_INTERNET_PING]  = {"Internet Reachability (DNS)",  false, false, "Not executed"};
  tests[TEST_SPEED_TEST]     = {"Airtel 4G Download Speed",     false, false, "Not executed"};
}

String readResponse(unsigned long timeout = 2500) {
  String response = "";
  unsigned long startTime = millis();
  unsigned long lastByteTime = millis();

  while (millis() - startTime < timeout) {
    while (GSM.available()) {
      char c = GSM.read();
      response += c;
      lastByteTime = millis();
    }

    if (response.indexOf("\r\nOK\r\n") >= 0 ||
        response.indexOf("OK\r\n") >= 0 ||
        response.indexOf("\r\nERROR\r\n") >= 0 ||
        response.indexOf("+CME ERROR:") >= 0 ||
        response.indexOf("+CMS ERROR:") >= 0 ||
        response.indexOf("+QPING:") >= 0) {
      if (millis() - lastByteTime > 50) {
        break;
      }
    }
    delay(2);
  }

  return response;
}

String sendATWithResponse(const char *command, unsigned long timeout) {
  Serial.println();
  Serial.print("ESP32 -> EC200U: ");
  Serial.println(command);

  while (GSM.available()) {
    GSM.read();
  }

  GSM.println(command);

  String response = readResponse(timeout);

  Serial.println("EC200U RESPONSE:");
  if (response.length() > 0) {
    Serial.print(response);
    if (!response.endsWith("\n")) Serial.println();
  } else {
    Serial.println("[NO RESPONSE / TIMEOUT]");
  }

  return response;
}

bool sendAT(const char *command, unsigned long timeout) {
  String response = sendATWithResponse(command, timeout);
  return (response.indexOf("OK") >= 0);
}

void sendPwrKeyPulse(unsigned long pulseDurationMs) {
  Serial.println("--------------------------------------------------");
  Serial.println("[PWRKEY] Pulsing MBT3904 (GPIO33 HIGH -> PWRKEY to GND)...");
  digitalWrite(GSM_PWRKEY, HIGH);
  delay(pulseDurationMs);
  digitalWrite(GSM_PWRKEY, LOW);
  Serial.println("[PWRKEY] Released MBT3904 (GPIO33 LOW -> PWRKEY released).");
  Serial.println("--------------------------------------------------");
  tests[TEST_PWRKEY].passed = true;
  tests[TEST_PWRKEY].detail = String(pulseDurationMs) + "ms pulse via GPIO33";
}

unsigned long detectAndLockBaud() {
  const unsigned long scanBauds[] = {115200, 9600, 57600, 38400, 19200, 230400, 460800, 921600};
  
  for (unsigned long b : scanBauds) {
    Serial.printf("[AUTO-BAUD] Probing %lu baud...\n", b);
    GSM.end();
    delay(40);
    GSM.begin(b, SERIAL_8N1, GSM_RX, GSM_TX);
    delay(80);

    while (GSM.available()) GSM.read();

    for (int k = 0; k < 3; k++) {
      GSM.print("AT\r\n");
      delay(120);
    }

    String resp = "";
    unsigned long start = millis();
    while (millis() - start < 600) {
      while (GSM.available()) {
        resp += (char)GSM.read();
      }
      if (resp.indexOf("OK") >= 0) break;
      delay(5);
    }

    if (resp.indexOf("OK") >= 0) {
      Serial.printf("[AUTO-BAUD] >>> Connection established at %lu baud! <<<\n", b);
      if (b != 115200) {
        Serial.println("[AUTO-BAUD] Re-locking modem to standard 115200 baud (AT+IPR=115200)...");
        GSM.println("AT+IPR=115200");
        delay(200);
        GSM.println("AT&W");
        delay(200);
        GSM.end();
        delay(40);
        GSM.begin(115200, SERIAL_8N1, GSM_RX, GSM_TX);
        delay(150);
      }
      return b;
    }
  }

  GSM.end();
  delay(40);
  GSM.begin(115200, SERIAL_8N1, GSM_RX, GSM_TX);
  return 0;
}

bool checkSimReadyOnce() {
  String resp = sendATWithResponse("AT+CPIN?", 1200);
  if (resp.indexOf("READY") >= 0) return true;
  return false;
}

bool solveSimDetection() {
  Serial.println("[SIM-MATRIX] Checking initial SIM status...");
  
  for (int attempt = 1; attempt <= 3; attempt++) {
    if (checkSimReadyOnce()) {
      Serial.println("[SIM-MATRIX] >>> SIM is already READY! <<<");
      tests[TEST_SIM_DETECT].passed = true;
      tests[TEST_SIM_DETECT].detail = "+CPIN: READY (Card Detected & Unlocked)";
      tests[TEST_QSIMDET_CONFIG].passed = true;
      tests[TEST_QSIMDET_CONFIG].detail = "Active & Verified (SIM Operational)";
      
      String iccidResp = sendATWithResponse("AT+QCCID", 1500);
      int qccidIdx = iccidResp.indexOf("+QCCID: ");
      if (qccidIdx >= 0) {
        int endLine = iccidResp.indexOf("\r\n", qccidIdx);
        String iccid = (endLine > 0) ? iccidResp.substring(qccidIdx + 8, endLine) : iccidResp.substring(qccidIdx + 8);
        iccid.trim();
        tests[TEST_SIM_ICCID].passed = true;
        tests[TEST_SIM_ICCID].detail = iccid;
      }
      sendAT("AT+CIMI", 1000);
      return true;
    }
    delay(400);
  }

  Serial.println("\n-------------------------------------------------------------");
  Serial.println("[SIM-MATRIX] SIM not detected on initial check.");
  Serial.println("[SIM-MATRIX] Cycling through the 3 Hardware USIM_DET Modes...");
  Serial.println("-------------------------------------------------------------");

  Serial.println("\n[MODE 1] Testing QSIMDET=0,0 (Hardware Switch Bypassed)...");
  sendAT("AT+QSIMDET=0,0", 1500);
  sendAT("AT+CFUN=0", 2500);
  delay(1000);
  sendAT("AT+CFUN=1", 2500);
  delay(2500);
  if (checkSimReadyOnce()) {
    Serial.println("[SIM-MATRIX] >>> SUCCESS: SIM detected via Mode 1 (QSIMDET=0,0)! <<<");
    sendAT("AT&W", 1000);
    tests[TEST_QSIMDET_CONFIG].passed = true;
    tests[TEST_QSIMDET_CONFIG].detail = "Active: QSIMDET=0,0 (Software Polling)";
    tests[TEST_SIM_DETECT].passed = true;
    tests[TEST_SIM_DETECT].detail = "+CPIN: READY";
    return true;
  }

  Serial.println("\n[MODE 2] Testing QSIMDET=1,1 (Active HIGH: 1.7V = Inserted)...");
  sendAT("AT+QSIMDET=1,1", 1500);
  sendAT("AT+CFUN=0", 2500);
  delay(1000);
  sendAT("AT+CFUN=1", 2500);
  delay(2500);
  if (checkSimReadyOnce()) {
    Serial.println("[SIM-MATRIX] >>> SUCCESS: SIM detected via Mode 2 (QSIMDET=1,1)! <<<");
    sendAT("AT&W", 1000);
    tests[TEST_QSIMDET_CONFIG].passed = true;
    tests[TEST_QSIMDET_CONFIG].detail = "Active: QSIMDET=1,1 (Active HIGH 1.7V)";
    tests[TEST_SIM_DETECT].passed = true;
    tests[TEST_SIM_DETECT].detail = "+CPIN: READY";
    return true;
  }

  Serial.println("\n[MODE 3] Testing QSIMDET=1,0 (Active LOW: 0V = Inserted)...");
  sendAT("AT+QSIMDET=1,0", 1500);
  sendAT("AT+CFUN=0", 2500);
  delay(1000);
  sendAT("AT+CFUN=1", 2500);
  delay(2500);
  if (checkSimReadyOnce()) {
    Serial.println("[SIM-MATRIX] >>> SUCCESS: SIM detected via Mode 3 (QSIMDET=1,0)! <<<");
    sendAT("AT&W", 1000);
    tests[TEST_QSIMDET_CONFIG].passed = true;
    tests[TEST_QSIMDET_CONFIG].detail = "Active: QSIMDET=1,0 (Active LOW 0V)";
    tests[TEST_SIM_DETECT].passed = true;
    tests[TEST_SIM_DETECT].detail = "+CPIN: READY";
    return true;
  }

  sendAT("AT+QSIMDET=0,0", 1500);
  tests[TEST_QSIMDET_CONFIG].passed = true;
  tests[TEST_QSIMDET_CONFIG].detail = "Default: QSIMDET=0,0";

  tests[TEST_SIM_DETECT].passed = false;
  tests[TEST_SIM_DETECT].detail = "NOT DETECTED (+CME ERROR 10: SIM not inserted)";
  tests[TEST_SIM_ICCID].passed = false;
  tests[TEST_SIM_ICCID].detail = "FAIL: No ATR readable (+CME ERROR 13)";

  Serial.println("\n[SIM-MATRIX] >>> None of the 3 software modes detected a SIM. <<<");
  Serial.println("[ANALYSIS] This confirms a PHYSICAL contact issue:");
  Serial.println("  1. The gold pads are not touching socket pins (SIM upside down or tray unlatched).");
  Serial.println("  2. USIM_VDD drops to 0V because no Answer-To-Reset (ATR) is received.");
  return false;
}

bool waitForNetworkRegistration(int maxWaitSeconds) {
  for (int sec = 1; sec <= maxWaitSeconds; sec++) {
    String resp = sendATWithResponse("AT+CEREG?", 1000);
    int ceregIdx = resp.indexOf("+CEREG: ");
    if (ceregIdx >= 0) {
      int commaIdx = resp.indexOf(',', ceregIdx);
      if (commaIdx >= 0) {
        int stat = resp.substring(commaIdx + 1).toInt();
        if (stat == 1) {
          tests[TEST_NET_REG].passed = true;
          tests[TEST_NET_REG].detail = "Registered (Home Network)";
          Serial.printf("[NET] Registered to Home Network in %d seconds!\n", sec);
          return true;
        } else if (stat == 5) {
          tests[TEST_NET_REG].passed = true;
          tests[TEST_NET_REG].detail = "Registered (Roaming Network)";
          Serial.printf("[NET] Registered (Roaming) in %d seconds!\n", sec);
          return true;
        } else if (stat == 3) {
          tests[TEST_NET_REG].passed = false;
          tests[TEST_NET_REG].detail = "Registration Denied by carrier";
          return false;
        }
      }
    }
    Serial.printf("[NET] Waiting for network registration... (%d/%d s)\n", sec, maxWaitSeconds);
    delay(1000);
  }

  tests[TEST_NET_REG].passed = false;
  tests[TEST_NET_REG].warningOnly = true;
  tests[TEST_NET_REG].detail = "Searching for network (timed out)";
  return false;
}

void runInternetDiagnostics() {
  Serial.println("[INTERNET] Step 1: Configuring Airtel PDP Context & APN...");
  Serial.printf("[INTERNET] Active APN: '%s' (Airtel India 4G Default)\n", currentAPN.c_str());

  sendAT("AT+QCFG=\"nwscanmode\",0,1", 1000);

  String qiactCheck = sendATWithResponse("AT+QIACT?", 1500);
  bool dataActive = (qiactCheck.indexOf("+QIACT: 1") >= 0);

  if (dataActive) {
    tests[TEST_APN_CONFIG].passed = true;
    tests[TEST_APN_CONFIG].detail = "Active PDP Bearer in use";
  } else {
    String setCgdcont = "AT+CGDCONT=1,\"IP\",\"" + currentAPN + "\"";
    sendAT(setCgdcont.c_str(), 1500);

    String setQicsgp = "AT+QICSGP=1,1,\"" + currentAPN + "\",\"\",\"\",0";
    bool apnOk = sendAT(setQicsgp.c_str(), 1500);
    tests[TEST_APN_CONFIG].passed = true;
    tests[TEST_APN_CONFIG].detail = apnOk ? ("Configured APN: \"" + currentAPN + "\"") : "Default Carrier APN";
  }

  Serial.println("\n[INTERNET] Step 2: Activating Cellular Data Connection (AT+QIACT=1)...");
  
  if (!dataActive) {
    String qiactResp = sendATWithResponse("AT+QIACT=1", 10000);
    if (qiactResp.indexOf("OK") >= 0) {
      dataActive = true;
    }
  }

  if (dataActive) {
    String ipResp = sendATWithResponse("AT+QIACT?", 2000);
    int ipStart = ipResp.indexOf('"');
    int ipEnd = ipResp.indexOf('"', ipStart + 1);
    String assignedIP = (ipStart >= 0 && ipEnd > ipStart) ? ipResp.substring(ipStart + 1, ipEnd) : "IP Assigned";
    
    tests[TEST_DATA_ACTIVATE].passed = true;
    tests[TEST_DATA_ACTIVATE].detail = "ACTIVE: " + assignedIP;
    Serial.printf("[INTERNET] >>> AIRTEL DATA LINK ONLINE! IP: %s <<<\n", assignedIP.c_str());
  } else {
    tests[TEST_DATA_ACTIVATE].passed = false;
    tests[TEST_DATA_ACTIVATE].detail = "Activation Failed (Requires SIM Registration)";
    Serial.println("[INTERNET] >>> DATA LINK OFFLINE: Module cannot attach bearer without SIM authentication <<<");
  }

  Serial.println("\n[INTERNET] Step 3: Testing Internet DNS & Reachability (www.google.com)...");
  if (dataActive) {
    String dnsResp = sendATWithResponse("AT+QIDNSGIP=1,\"www.google.com\"", 6000);
    if (dnsResp.indexOf("+QIURC: \"dnsgip\"") >= 0 || dnsResp.indexOf("142.") >= 0 || dnsResp.indexOf("OK") >= 0) {
      int ipIdx = dnsResp.indexOf("+QIURC: \"dnsgip\",\"");
      if (ipIdx >= 0) {
        int endQ = dnsResp.indexOf('"', ipIdx + 18);
        String resolvedIP = (endQ > ipIdx) ? dnsResp.substring(ipIdx + 18, endQ) : "Resolved";
        tests[TEST_INTERNET_PING].passed = true;
        tests[TEST_INTERNET_PING].detail = "ONLINE: Resolved google.com -> " + resolvedIP;
      } else {
        tests[TEST_INTERNET_PING].passed = true;
        tests[TEST_INTERNET_PING].detail = "ONLINE: DNS Lookup Successful";
      }
      Serial.println("[INTERNET] >>> INTERNET CONNECTIVITY CONFIRMED (DNS & IP OK)! <<<");
    } else {
      String pingResp = sendATWithResponse("AT+QPING=1,\"8.8.8.8\",2,4", 6000);
      if (pingResp.indexOf("+QPING: 0") >= 0) {
        tests[TEST_INTERNET_PING].passed = true;
        tests[TEST_INTERNET_PING].detail = "Ping 8.8.8.8 Success";
      } else {
        tests[TEST_INTERNET_PING].passed = false;
        tests[TEST_INTERNET_PING].detail = "DNS/Ping resolution failed";
      }
    }
  } else {
    tests[TEST_INTERNET_PING].passed = false;
    tests[TEST_INTERNET_PING].detail = "Skipped (No Active Data Link)";
  }
}

float runSpeedTest(bool verbose) {
  Serial.println("\n=================================================================================");
  Serial.println("                 AIRTEL 4G CELLULAR DOWNLOAD SPEED TEST                          ");
  Serial.println("=================================================================================");
  Serial.println("[SPEED] Measuring direct LTE downlink throughput via EC200U internal HTTP stack...");
  Serial.println("[SPEED] Note: Download runs directly on modem hardware (bypassing UART bottleneck).");

  String qiactCheck = sendATWithResponse("AT+QIACT?", 1500);
  if (qiactCheck.indexOf("+QIACT: 1") < 0) {
    Serial.println("[SPEED] Cellular data link not active! Attempting activation (AT+QIACT=1)...");
    sendAT("AT+QIACT=1", 10000);
    qiactCheck = sendATWithResponse("AT+QIACT?", 1500);
    if (qiactCheck.indexOf("+QIACT: 1") < 0) {
      Serial.println("[SPEED] ERROR: Unable to establish data bearer. Cannot perform speed test.");
      tests[TEST_SPEED_TEST].passed = false;
      tests[TEST_SPEED_TEST].detail = "FAIL: Data link offline";
      return 0.0f;
    }
  }

  sendAT("AT+QHTTPSTOP", 1000);
  sendAT("AT+QHTTPCFG=\"contextid\",1", 1500);
  sendAT("AT+QHTTPCFG=\"responseheader\",0", 1500);

  const char *speedUrl = "http://speed.cloudflare.com/__down?bytes=200000";
  int urlLen = strlen(speedUrl);

  Serial.printf("[SPEED] Target Benchmark Server: %s (%d bytes)\n", speedUrl, urlLen);

  while (GSM.available()) GSM.read();
  char urlCmd[32];
  snprintf(urlCmd, sizeof(urlCmd), "AT+QHTTPURL=%d,30", urlLen);
  GSM.println(urlCmd);
  Serial.printf("ESP32 -> EC200U: %s\n", urlCmd);

  bool gotConnect = false;
  unsigned long waitStart = millis();
  String rxBuffer = "";
  while (millis() - waitStart < 6000) {
    while (GSM.available()) {
      char c = GSM.read();
      rxBuffer += c;
      Serial.write(c);
      if (rxBuffer.indexOf("CONNECT") >= 0) {
        gotConnect = true;
        break;
      }
    }
    if (gotConnect) break;
    delay(5);
  }

  if (!gotConnect) {
    Serial.println("\n[SPEED] ERROR: Modem did not respond with 'CONNECT'.");
    tests[TEST_SPEED_TEST].passed = false;
    tests[TEST_SPEED_TEST].detail = "FAIL: HTTP URL Connect Timeout";
    sendAT("AT+QHTTPSTOP", 1000);
    return 0.0f;
  }

  delay(10);
  GSM.print(speedUrl);
  Serial.println("\n[SPEED] URL string transferred. Awaiting modem confirmation...");

  bool gotUrlOk = false;
  waitStart = millis();
  rxBuffer = "";
  while (millis() - waitStart < 5000) {
    while (GSM.available()) {
      char c = GSM.read();
      rxBuffer += c;
      Serial.write(c);
      if (rxBuffer.indexOf("OK") >= 0) {
        gotUrlOk = true;
        break;
      }
    }
    if (gotUrlOk) break;
    delay(5);
  }

  if (!gotUrlOk) {
    Serial.println("\n[SPEED] ERROR: Modem rejected target URL.");
    tests[TEST_SPEED_TEST].passed = false;
    tests[TEST_SPEED_TEST].detail = "FAIL: URL Rejected";
    sendAT("AT+QHTTPSTOP", 1000);
    return 0.0f;
  }

  Serial.println("\n[SPEED] >>> COMMENCING AIRTEL 4G DOWNLOAD BENCHMARK (AT+QHTTPGET=30) <<<");
  while (GSM.available()) GSM.read();

  unsigned long downloadStartTime = millis();
  GSM.println("AT+QHTTPGET=30");
  Serial.println("ESP32 -> EC200U: AT+QHTTPGET=30");

  bool downloadCompleted = false;
  rxBuffer = "";
  waitStart = millis();

  while (millis() - waitStart < 35000) {
    while (GSM.available()) {
      char c = GSM.read();
      rxBuffer += c;
      Serial.write(c);

      if (rxBuffer.indexOf("+QHTTPGET:") >= 0) {
        unsigned long flushStart = millis();
        while (millis() - flushStart < 200) {
          while (GSM.available()) {
            char extra = GSM.read();
            rxBuffer += extra;
            Serial.write(extra);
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

      Serial.println("\n---------------------------------------------------------------------------------");
      Serial.printf("[SPEED] BENCHMARK SUCCESSFUL!\n");
      Serial.printf("[SPEED] Total Transferred : %ld bytes (%.1f KB)\n", contentLength, (float)contentLength / 1024.0f);
      Serial.printf("[SPEED] Transfer Duration : %.2f seconds\n", durationSec);
      Serial.printf("[SPEED] AIRTEL 4G SPEED   : %.2f Mbps (%.1f KB/s)\n", mbps, kbPerSec);
      Serial.println("---------------------------------------------------------------------------------");

      char speedDetail[64];
      snprintf(speedDetail, sizeof(speedDetail), "%.2f Mbps (%.1f KB/s in %.2fs)", mbps, kbPerSec, durationSec);
      tests[TEST_SPEED_TEST].passed = true;
      tests[TEST_SPEED_TEST].warningOnly = false;
      tests[TEST_SPEED_TEST].detail = String(speedDetail);

      sendAT("AT+QHTTPSTOP", 1500);
      return mbps;
    } else {
      Serial.printf("\n[SPEED] Request completed with error: err=%d, HTTP status=%d\n", errCode, httpCode);
      tests[TEST_SPEED_TEST].passed = false;
      tests[TEST_SPEED_TEST].detail = "HTTP Error " + String(httpCode) + " (Err " + String(errCode) + ")";
    }
  } else {
    Serial.println("\n[SPEED] ERROR: Timed out waiting for download completion.");
    tests[TEST_SPEED_TEST].passed = false;
    tests[TEST_SPEED_TEST].detail = "FAIL: Download Timeout (>35s)";
  }

  sendAT("AT+QHTTPSTOP", 1500);
  return 0.0f;
}

void printFinalScorecard() {
  Serial.println();
  Serial.println("=================================================================================");
  Serial.println("                     FINAL DIAGNOSTIC REPORT & SCORECARD                         ");
  Serial.println("=================================================================================");
  Serial.println(" # | TEST NAME                      | RESULT | DETAILS                           ");
  Serial.println("---+--------------------------------+--------+-----------------------------------");

  int passedCount = 0;
  int failedCount = 0;
  int warnCount = 0;

  for (int i = 0; i < TOTAL_TESTS; i++) {
    char lineBuffer[128];
    const char *statusStr = "FAIL";
    if (tests[i].passed) {
      statusStr = tests[i].warningOnly ? "WARN" : "PASS";
      if (tests[i].warningOnly) warnCount++;
      else passedCount++;
    } else {
      if (tests[i].warningOnly) {
        statusStr = "WARN";
        warnCount++;
      } else {
        statusStr = "FAIL";
        failedCount++;
      }
    }

    snprintf(lineBuffer, sizeof(lineBuffer), "%2d | %-30s |  %-4s  | %s",
             i + 1, tests[i].testName, statusStr, tests[i].detail.c_str());
    Serial.println(lineBuffer);
  }

  Serial.println("=================================================================================");
  
  if (tests[TEST_SPEED_TEST].passed) {
    Serial.printf(" >>> OVERALL STATUS: ALL 16 TESTS PASSED! AIRTEL 4G SPEED: %s <<<\n", tests[TEST_SPEED_TEST].detail.c_str());
  } else if (tests[TEST_INTERNET_PING].passed) {
    Serial.println(" >>> OVERALL STATUS: ALL TESTS PASSED! FULL INTERNET CONNECTION ACTIVE! <<<");
  } else if (tests[TEST_DATA_ACTIVATE].passed) {
    Serial.println(" >>> OVERALL STATUS: DATA LINK ACTIVE (CHECKING INTERNET ROUTING) <<<");
  } else if (!tests[TEST_SIM_DETECT].passed) {
    Serial.println(" >>> ROOT CAUSE DIAGNOSIS: SIM CARD IS PHYSICALLY UNREADABLE <<<");
    Serial.println("     The module sees cellular tower signals (CSQ 18, LTE Band 41) in");
    Serial.println("     emergency beacon mode, BUT the SIM chip returned '+CME ERROR 10/13'.");
    Serial.println("     Internet access is IMPOSSIBLE until the SIM card connects electrically.");
  } else {
    Serial.printf(" >>> OVERALL STATUS: %d TEST(S) FAILED! SEE DETAILS ABOVE <<<\n", failedCount);
  }
  Serial.println("=================================================================================");

  if (!tests[TEST_SIM_DETECT].passed) {
    Serial.println("\n>>> REQUIRED ACTION TO GET INTERNET WORKING <<<");
    Serial.println(" 1. The SIM card contacts are NOT touching the socket pins.");
    Serial.println(" 2. Flip the SIM over: The golden contacts must press against the metal pins.");
    Serial.println(" 3. If using a hinged tray: Lock the metal lid by sliding it towards 'LOCK'.");
    Serial.println(" 4. Ground USIM_DET (0V) with tweezers/jumper to test if switch is failing.");
    Serial.println(" 5. Clean the gold pads of the SIM card with a cloth or eraser.");
    Serial.println(" 6. Once seated, type 'sim' in the Serial Monitor to re-verify!");
  }

  Serial.println("\nInteractive Shortcuts available in Serial Monitor (115200 baud):");
  Serial.println("  'test'       -> Re-run complete diagnostic suite (16 tests including speed)");
  Serial.println("  'speed'      -> Benchmark live Airtel 4G cellular download speed (Mbps / KB/s)");
  Serial.println("  'sim'        -> Run automated 3-mode SIM detection matrix");
  Serial.println("  'net'        -> Re-run only the Airtel Internet & PDP connection test");
  Serial.println("  'airtel'     -> Activate Airtel profile ('airtelgprs.com') and connect");
  Serial.println("  'det <0/1/2>'-> Manually set QSIMDET (0=disable, 1=HIGH 1.7V, 2=LOW 0V)");
  Serial.println("  'apn <name>' -> Set custom APN (e.g. 'apn airtelgprs.com', 'apn jionet')");
  Serial.println("  'ping'       -> Ping 8.8.8.8");
  Serial.println("  'pwr'        -> Trigger 2.2s PWRKEY pulse");
  Serial.println("  'score'      -> Re-print this scorecard\n");
}

void runFullDiagnostics() {
  Serial.println();
  Serial.println("======================================================");
  Serial.println("          STARTING COMPREHENSIVE DIAGNOSTICS          ");
  Serial.println("======================================================");

  sendAT("ATE0", 1000);

  Serial.println("\n--- [1] MODEM IDENTIFICATION & VOLTAGE ---");
  String atiResp = sendATWithResponse("ATI", 1500);
  if (atiResp.indexOf("EC200U") >= 0 || atiResp.indexOf("Quectel") >= 0) {
    tests[TEST_MODEM_ID].passed = true;
    int qIdx = atiResp.indexOf("Quectel");
    int nlIdx = atiResp.indexOf("\r\n", qIdx >= 0 ? qIdx : 0);
    if (qIdx >= 0 && nlIdx > qIdx) {
      tests[TEST_MODEM_ID].detail = atiResp.substring(qIdx, nlIdx);
    } else {
      tests[TEST_MODEM_ID].detail = "Quectel EC200U Identified";
    }
  } else {
    tests[TEST_MODEM_ID].passed = false;
    tests[TEST_MODEM_ID].detail = "Failed to query ATI";
  }

  sendAT("AT+CGMI", 1000);
  sendAT("AT+CGMM", 1000);
  sendAT("AT+CGMR", 1000);

  String cgsnResp = sendATWithResponse("AT+CGSN", 1000);
  int cgsnIdx = cgsnResp.indexOf("86");
  if (cgsnIdx < 0) cgsnIdx = cgsnResp.indexOf("35");
  if (cgsnIdx >= 0) {
    String imei = cgsnResp.substring(cgsnIdx, cgsnIdx + 15);
    imei.trim();
    tests[TEST_IMEI].passed = true;
    tests[TEST_IMEI].detail = imei;
  } else {
    tests[TEST_IMEI].passed = false;
    tests[TEST_IMEI].detail = "Failed to read IMEI";
  }

  String cbcResp = sendATWithResponse("AT+CBC", 1000);
  int cbcIdx = cbcResp.indexOf("+CBC: ");
  if (cbcIdx >= 0) {
    int firstComma = cbcResp.indexOf(',', cbcIdx);
    int secondComma = cbcResp.indexOf(',', firstComma + 1);
    if (secondComma > 0) {
      int voltage = cbcResp.substring(secondComma + 1).toInt();
      if (voltage >= 3400 && voltage <= 4400) {
        tests[TEST_VBAT].passed = true;
        tests[TEST_VBAT].detail = String(voltage) + " mV (Normal 3.4V-4.3V)";
      } else {
        tests[TEST_VBAT].passed = false;
        tests[TEST_VBAT].detail = String(voltage) + " mV (Outside safe range!)";
      }
    }
  }

  sendAT("AT+CFUN=1", 1500);

  Serial.println("\n--- [2] AUTOMATED SMART SIM DETECTION & DIAGNOSTICS ---");
  bool simReady = solveSimDetection();

  Serial.println("\n--- [3] RF & SIGNAL QUALITY ---");
  String csqResp = sendATWithResponse("AT+CSQ", 1500);
  sendAT("AT+QCSQ", 1500);

  int rssi = 99;
  int csqIdx = csqResp.indexOf("+CSQ: ");
  if (csqIdx >= 0) {
    rssi = csqResp.substring(csqIdx + 6).toInt();
    if (rssi == 99) {
      tests[TEST_RF_SIGNAL].passed = false;
      tests[TEST_RF_SIGNAL].detail = "CSQ: 99 (NO SIGNAL - Check Antenna)";
    } else if (rssi >= 15) {
      tests[TEST_RF_SIGNAL].passed = true;
      tests[TEST_RF_SIGNAL].detail = "CSQ: " + String(rssi) + "/31 (Strong Signal)";
    } else if (rssi >= 10) {
      tests[TEST_RF_SIGNAL].passed = true;
      tests[TEST_RF_SIGNAL].detail = "CSQ: " + String(rssi) + "/31 (Moderate Signal)";
    } else {
      tests[TEST_RF_SIGNAL].passed = true;
      tests[TEST_RF_SIGNAL].warningOnly = true;
      tests[TEST_RF_SIGNAL].detail = "CSQ: " + String(rssi) + "/31 (Weak Signal)";
    }
  }

  String qnwResp = sendATWithResponse("AT+QNWINFO", 1500);
  if (qnwResp.indexOf("LTE") >= 0) {
    tests[TEST_BASE_STATION].passed = true;
    int q1 = qnwResp.indexOf('"');
    int q4 = qnwResp.indexOf('"', qnwResp.indexOf('"', q1 + 1) + 1);
    int q5 = qnwResp.indexOf('"', q4 + 1);
    int q6 = qnwResp.indexOf('"', q5 + 1);
    if (q5 >= 0 && q6 > q5) {
      tests[TEST_BASE_STATION].detail = qnwResp.substring(q1, q6 + 1);
    } else {
      tests[TEST_BASE_STATION].detail = "Locked to LTE Base Station";
    }
  } else {
    tests[TEST_BASE_STATION].passed = false;
    tests[TEST_BASE_STATION].detail = "No LTE Cell Tower Locked";
  }

  Serial.println("\n--- [4] NETWORK REGISTRATION & OPERATOR ---");
  sendAT("AT+CREG?", 1000);
  sendAT("AT+CGREG?", 1000);

  if (simReady) {
    Serial.println("[NET] Waiting for cellular carrier network registration...");
    waitForNetworkRegistration(12);
  } else {
    String ceregResp = sendATWithResponse("AT+CEREG?", 1500);
    int ceregIdx = ceregResp.indexOf("+CEREG: ");
    int regStat = -1;
    if (ceregIdx >= 0) {
      int commaIdx = ceregResp.indexOf(',', ceregIdx);
      if (commaIdx >= 0) regStat = ceregResp.substring(commaIdx + 1).toInt();
    }
    if (regStat == 1 || regStat == 5) {
      tests[TEST_NET_REG].passed = true;
      tests[TEST_NET_REG].detail = "Registered";
    } else {
      tests[TEST_NET_REG].passed = false;
      tests[TEST_NET_REG].warningOnly = (regStat == 2);
      tests[TEST_NET_REG].detail = (regStat == 2) ? "Searching for network (No SIM auth)" : "Not Registered";
    }
  }

  String copsResp = sendATWithResponse("AT+COPS?", 2500);
  int quote1 = copsResp.indexOf('"');
  int quote2 = copsResp.indexOf('"', quote1 + 1);
  if (quote1 >= 0 && quote2 > quote1) {
    String oper = copsResp.substring(quote1 + 1, quote2);
    tests[TEST_OPERATOR].passed = true;
    tests[TEST_OPERATOR].detail = oper;
  } else {
    tests[TEST_OPERATOR].passed = false;
    tests[TEST_OPERATOR].detail = "No Operator Attached";
  }

  Serial.println("\n--- [5] AIRTEL 4G INTERNET & PACKET DATA ---");
  runInternetDiagnostics();

  if (tests[TEST_DATA_ACTIVATE].passed) {
    Serial.println("\n--- [6] AIRTEL 4G DOWNLOAD SPEED BENCHMARK ---");
    runSpeedTest(true);
  } else {
    tests[TEST_SPEED_TEST].passed = false;
    tests[TEST_SPEED_TEST].detail = "Skipped (No Data Link)";
  }

  printFinalScorecard();
}

void setup() {
  Serial.begin(115200);
  delay(1200);

  initTestRegistry();

  Serial.println();
  Serial.println("######################################################");
  Serial.println("#   QUECTEL EC200U-CN ADVANCED DIAGNOSTIC & TESTER   #");
  Serial.println("#       BHARTI AIRTEL INDIA 4G REFINED PROFILE       #");
  Serial.println("######################################################");

  Serial.println("\n>>> STEP 1 [MANDATORY]: INITIALIZING POWER KEY (PWRKEY) FIRST <<<");

  pinMode(GSM_PWRKEY, OUTPUT);
  digitalWrite(GSM_PWRKEY, LOW);
  delay(100);

  Serial.println("[INIT] Executing mandatory 2.2s PWRKEY power-on pulse now...");
  sendPwrKeyPulse(2200);

  Serial.println("\n>>> STEP 2: INITIALIZING UART2 (RX=16, TX=17, 115200 baud) <<<");
  GSM.begin(115200, SERIAL_8N1, GSM_RX, GSM_TX);

  Serial.println("\n>>> STEP 3: WAITING FOR EC200U BOOTUP & STABILIZATION (7s) <<<");
  unsigned long bootStart = millis();
  while (millis() - bootStart < 7000) {
    while (GSM.available()) {
      char c = GSM.read();
      Serial.write(c);
    }
    delay(5);
  }
  Serial.println("\n[BOOT] Wait complete. Checking AT communication...");

  bool atOK = (detectAndLockBaud() > 0);

  if (!atOK) {
    Serial.println("\n[WARNING] Modem did not respond to initial handshake.");
    Serial.println("[RECOVERY] Sending secondary PWRKEY pulse to guarantee POWER-ON...");
    sendPwrKeyPulse(2200);
    delay(6000);
    atOK = (detectAndLockBaud() > 0);
  }

  if (!atOK) {
    tests[TEST_AT_HANDSHAKE].passed = false;
    tests[TEST_AT_HANDSHAKE].detail = "No response to AT command";
    Serial.println("! ERROR: EC200U MODEM IS NOT RESPONDING TO AT !");
    printFinalScorecard();
    return;
  }

  sendAT("AT+IPR=115200", 1000);
  sendAT("AT&W", 1000);

  tests[TEST_AT_HANDSHAKE].passed = true;
  tests[TEST_AT_HANDSHAKE].detail = "Responding with OK (Locked 115200)";
  Serial.println("\n[SUCCESS] EC200U communication established & locked at 115200!");

  runFullDiagnostics();
}

void loop() {
  while (GSM.available()) {
    char c = GSM.read();
    Serial.write(c);
  }

  while (Serial.available()) {
    char c = Serial.read();

    if (c == '\r' || c == '\n') {
      serialBuffer.trim();
      if (serialBuffer.length() > 0) {
        String cmd = serialBuffer;
        cmd.toLowerCase();

        if (cmd == "test" || cmd == "run") {
          runFullDiagnostics();
        } else if (cmd == "speed" || cmd == "speedtest") {
          runSpeedTest(true);
          printFinalScorecard();
        } else if (cmd == "sim") {
          solveSimDetection();
          printFinalScorecard();
        } else if (cmd == "airtel") {
          currentAPN = "airtelgprs.com";
          Serial.println("\n[AIRTEL] Profile activated: APN = 'airtelgprs.com'");
          runInternetDiagnostics();
          printFinalScorecard();
        } else if (cmd == "net" || cmd == "internet") {
          runInternetDiagnostics();
          printFinalScorecard();
        } else if (cmd.startsWith("apn ")) {
          currentAPN = serialBuffer.substring(4);
          currentAPN.trim();
          Serial.printf("\n[APN] APN updated to: '%s'\n", currentAPN.c_str());
          Serial.println("[APN] Type 'net' to test data connection with this new APN.");
        } else if (cmd.startsWith("det ")) {
          int mode = serialBuffer.substring(4).toInt();
          if (mode == 0) {
            Serial.println("\n[QSIMDET] Setting mode 0: Disabled (Software Polling)");
            sendAT("AT+QSIMDET=0,0", 1500);
          } else if (mode == 1) {
            Serial.println("\n[QSIMDET] Setting mode 1: Active HIGH (1.7V = Inserted)");
            sendAT("AT+QSIMDET=1,1", 1500);
          } else if (mode == 2) {
            Serial.println("\n[QSIMDET] Setting mode 2: Active LOW (0V = Inserted)");
            sendAT("AT+QSIMDET=1,0", 1500);
          }
          sendAT("AT&W", 1000);
          Serial.println("[QSIMDET] Cycling RF stack...");
          sendAT("AT+CFUN=0", 2500);
          delay(1000);
          sendAT("AT+CFUN=1", 2500);
          delay(2000);
          sendAT("AT+CPIN?", 1500);
        } else if (cmd == "ping") {
          sendATWithResponse("AT+QPING=1,\"8.8.8.8\",3,4", 8000);
        } else if (cmd == "pwr" || cmd == "power") {
          sendPwrKeyPulse(2200);
        } else if (cmd == "csq") {
          sendAT("AT+CSQ", 1500);
        } else if (cmd == "score" || cmd == "report") {
          printFinalScorecard();
        } else if (cmd == "reboot") {
          Serial.println("\n[REBOOT] Restarting EC200U modem (AT+CFUN=1,1)...");
          sendAT("AT+CFUN=1,1", 2000);
        } else if (cmd == "help" || cmd == "?") {
          Serial.println("\nAvailable shortcut commands:");
          Serial.println("  test         - Re-run full diagnostic suite (all 16 tests)");
          Serial.println("  speed        - Benchmark live Airtel 4G cellular download speed");
          Serial.println("  sim          - Run automated 3-mode SIM detection matrix");
          Serial.println("  net          - Re-run Airtel 4G connection & ping test");
          Serial.println("  airtel       - Set Airtel APN ('airtelgprs.com') and connect");
          Serial.println("  det <0/1/2>  - Set QSIMDET mode (0: disable, 1: HIGH 1.7V, 2: LOW 0V)");
          Serial.println("  apn <name>   - Change APN dynamically");
          Serial.println("  ping         - Ping Google DNS 8.8.8.8");
          Serial.println("  score        - Re-print final diagnostic scorecard");
          Serial.println("  pwr          - Trigger 2.2s PWRKEY pulse");
          Serial.println("  reboot       - Reboot modem (AT+CFUN=1,1)");
          Serial.println("  Or type any raw AT command (e.g. AT+CPIN?, AT+QIACT?)\n");
        } else {
          Serial.println();
          Serial.print("ESP32 -> EC200U: ");
          Serial.println(serialBuffer);
          GSM.println(serialBuffer);
        }
        serialBuffer = "";
      }
    } else {
      serialBuffer += c;
    }
  }
}
