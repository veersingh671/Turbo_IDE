#include "wifi_manager.h"

static const char *TAG = "WIFI";

BoxWiFiManager::BoxWiFiManager()
  : _apActive(false),
    _stationModeRequested(false),
    _targetSSID(""),
    _targetPass(""),
    _lastReconnectAttempt(0),
    _server(80)
{
}

bool BoxWiFiManager::begin() {
  WiFi.persistent(true);
  WiFi.mode(WIFI_AP_STA);
  startConfigPortal();
  return true;
}

bool BoxWiFiManager::connectStoredWithRetries(uint8_t maxAttempts) {
  String storedSSID = WiFi.SSID();
  if (storedSSID.length() == 0) {
    return false;
  }

  APP_LOGI(TAG, "Attempting WiFi station connection to '%s' (Max attempts: %d)...", storedSSID.c_str(), maxAttempts);

  for (uint8_t attempt = 1; attempt <= maxAttempts; attempt++) {
    APP_LOGI(TAG, "WiFi connection attempt %d/%d...", attempt, maxAttempts);
    WiFi.begin();

    unsigned long start = millis();
    while (WiFi.status() != WL_CONNECTED && millis() - start < WIFI_CONNECT_TIMEOUT_MS) {
      delay(200);
      if (_apActive) _server.handleClient();
    }

    if (WiFi.status() == WL_CONNECTED) {
      _stationModeRequested = true;
      APP_LOGI(TAG, "WiFi Connected successfully on attempt %d! IP: %s (RSSI: %d dBm)",
               attempt, getIP().c_str(), getRSSI());
      return true;
    }

    APP_LOGW(TAG, "WiFi attempt %d failed.", attempt);
    WiFi.disconnect();
    delay(500);
  }

  APP_LOGW(TAG, "WiFi unavailable after %d attempts.", maxAttempts);
  return false;
}

void BoxWiFiManager::setupWebServer() {
  _server.on("/", HTTP_GET, [this]() {
    String html = "<!DOCTYPE html><html><head><meta name='viewport' content='width=device-width, initial-scale=1'>";
    html += "<title>IoT Box Configuration</title>";
    html += "<style>";
    html += "body{font-family:Segoe UI,Roboto,sans-serif;margin:0;padding:20px;background:#0f111a;color:#eee;}";
    html += ".card{background:#1a1d2e;padding:28px;border-radius:14px;max-width:440px;margin:20px auto;box-shadow:0 8px 24px rgba(0,0,0,0.6);border:1px solid #2a2e45;}";
    html += "h2{color:#00e5ff;margin-top:0;font-size:22px;}";
    html += ".badge{background:#00e5ff22;color:#00e5ff;padding:4px 10px;border-radius:20px;font-size:12px;display:inline-block;margin-bottom:15px;}";
    html += ".info{background:#131522;padding:12px;border-radius:8px;font-size:13px;line-height:1.6;margin-bottom:20px;border-left:3px solid #00e5ff;}";
    html += "label{font-size:13px;color:#aaa;font-weight:600;display:block;margin-top:12px;}";
    html += "input{width:100%;padding:12px;margin:8px 0 14px;border-radius:8px;border:1px solid #333852;background:#111320;color:#fff;box-sizing:border-box;font-size:14px;}";
    html += "input:focus{border-color:#00e5ff;outline:none;}";
    html += "button{width:100%;padding:14px;background:#00e5ff;border:none;border-radius:8px;font-weight:bold;cursor:pointer;color:#0a0c16;font-size:15px;margin-top:10px;}";
    html += "button:hover{background:#33ebff;}";
    html += ".footer{text-align:center;font-size:11px;color:#666;margin-top:20px;}";
    html += "</style></head><body><div class='card'>";
    html += "<h2>IoT Soundbox Portal</h2>";
    html += "<div class='badge'>WiFi + Bluetooth Parallel Active</div>";
    html += "<div class='info'>";
    html += "<b>Current WiFi:</b> " + getSSID() + "<br>";
    html += "<b>Station IP:</b> " + getIP() + "<br>";
    html += "<b>SoftAP Link:</b> http://" + WiFi.softAPIP().toString() + "<br>";
    html += "<b>Bluetooth:</b> " + String(BT_DEVICE_NAME) + " (Ready)";
    html += "</div>";
    html += "<form method='POST' action='/save'>";
    html += "<label>Target WiFi Network (SSID):</label>";
    html += "<input type='text' name='ssid' placeholder='Enter SSID' required>";
    html += "<label>WiFi Password:</label>";
    html += "<input type='password' name='pass' placeholder='Enter password'>";
    html += "<button type='submit'>Save & Connect WiFi</button>";
    html += "</form>";
    html += "<div class='footer'>Embedded IoT Firmware Platform</div>";
    html += "</div></body></html>";
    _server.send(200, "text/html", html);
  });

  _server.on("/save", HTTP_POST, [this]() {
    if (_server.hasArg("ssid")) {
      String ssid = _server.arg("ssid");
      String pass = _server.hasArg("pass") ? _server.arg("pass") : "";
      
      String response = "<!DOCTYPE html><html><body style='background:#0f111a;color:#eee;text-align:center;padding:50px;font-family:sans-serif;'>";
      response += "<h2 style='color:#00e5ff;'>WiFi Configuration Saved</h2>";
      response += "<p>Connecting to <b>" + ssid + "</b>...</p>";
      response += "<a href='/' style='color:#00e5ff;'>Return to Portal</a></body></html>";
      _server.send(200, "text/html", response);
      
      delay(300);
      connect(ssid, pass);
    } else {
      _server.send(400, "text/plain", "Missing SSID");
    }
  });

  _server.begin();
}

void BoxWiFiManager::startConfigPortal(const char *apSsid, const char *apPass) {
  if (!_apActive) {
    WiFi.mode(WIFI_AP_STA);
    WiFi.softAP(apSsid, apPass, WIFI_AP_CHANNEL);
    _apActive = true;
    setupWebServer();
    APP_LOGI(TAG, "SoftAP Active: SSID '%s' (Pass: %s) -> http://%s",
             apSsid, apPass, WiFi.softAPIP().toString().c_str());
  }
}

void BoxWiFiManager::stopConfigPortal() {
  if (_apActive) {
    _server.stop();
    WiFi.softAPdisconnect(true);
    _apActive = false;
    WiFi.mode(WIFI_STA);
  }
}

void BoxWiFiManager::resetWiFiSettingsAndStartPortal() {
  APP_LOGW(TAG, "Resetting stored WiFi credentials & re-launching AP portal...");
  WiFi.disconnect(true, true);
  _stationModeRequested = false;
  delay(100);
  WiFi.mode(WIFI_AP_STA);
  startConfigPortal();
}

bool BoxWiFiManager::connect(const String &ssid, const String &password, unsigned long timeoutMs) {
  _targetSSID = ssid;
  _targetPass = password;
  _stationModeRequested = true;

  WiFi.begin(_targetSSID.c_str(), _targetPass.c_str());

  unsigned long start = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - start < timeoutMs) {
    delay(200);
    if (_apActive) _server.handleClient();
  }

  return (WiFi.status() == WL_CONNECTED);
}

void BoxWiFiManager::disconnect() {
  WiFi.disconnect();
  _stationModeRequested = false;
}

int BoxWiFiManager::scanNetworks() {
  int n = WiFi.scanNetworks();
  if (n > 0) {
    for (int i = 0; i < n; ++i) {
      Serial.printf("  [%d] %-32s (%d dBm) %s\n",
                    i + 1,
                    WiFi.SSID(i).c_str(),
                    WiFi.RSSI(i),
                    (WiFi.encryptionType(i) == WIFI_AUTH_OPEN) ? "[Open]" : "[Secured]");
      delay(5);
    }
  }
  return n;
}

bool BoxWiFiManager::isConnected() const {
  return (WiFi.status() == WL_CONNECTED);
}

String BoxWiFiManager::getIP() const {
  if (isConnected()) return WiFi.localIP().toString();
  if (_apActive) return WiFi.softAPIP().toString();
  return "0.0.0.0";
}

String BoxWiFiManager::getSSID() const {
  if (isConnected()) return WiFi.SSID();
  if (_apActive) return String(WIFI_AP_SSID) + " (Hotspot Active)";
  return "Disconnected";
}

int BoxWiFiManager::getRSSI() const {
  return isConnected() ? WiFi.RSSI() : 0;
}

String BoxWiFiManager::getMacAddress() const {
  return WiFi.macAddress();
}

void BoxWiFiManager::printStatus() {
  Serial.println("\n--- WiFi Status ---");
  Serial.printf(" Connected  : %s\n", isConnected() ? "YES" : "NO");
  Serial.printf(" SSID       : %s\n", getSSID().c_str());
  Serial.printf(" IP Address : %s\n", getIP().c_str());
  Serial.printf(" Signal RSSI: %d dBm\n", getRSSI());
  Serial.printf(" MAC Address: %s\n", getMacAddress().c_str());
  Serial.printf(" SoftAP Mode: %s (http://%s)\n", _apActive ? "ACTIVE" : "OFF", WiFi.softAPIP().toString().c_str());
  Serial.println("-------------------\n");
}

void BoxWiFiManager::update() {
  if (_apActive) {
    _server.handleClient();
  }

  if (_stationModeRequested && !isConnected()) {
    unsigned long now = millis();
    if (now - _lastReconnectAttempt >= WIFI_RECONNECT_INTERVAL) {
      _lastReconnectAttempt = now;
      WiFi.reconnect();
    }
  }
}
