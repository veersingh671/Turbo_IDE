#pragma once
#include <Arduino.h>
#include <WiFi.h>
#include <WebServer.h>
#include "config.h"

class BoxWiFiManager {
public:
  BoxWiFiManager();

  bool begin();
  void update();

  bool connect(const String &ssid, const String &password, unsigned long timeoutMs = WIFI_CONNECT_TIMEOUT_MS);
  bool connectStoredWithRetries(uint8_t maxAttempts = WIFI_MAX_ATTEMPTS);
  void disconnect();
  int scanNetworks();
  void startConfigPortal(const char *apSsid = WIFI_AP_SSID, const char *apPass = WIFI_AP_PASSWORD);
  void stopConfigPortal();
  void resetWiFiSettingsAndStartPortal();

  bool isConnected() const;
  bool isApActive() const { return _apActive; }
  String getIP() const;
  String getSSID() const;
  int getRSSI() const;
  String getMacAddress() const;
  void printStatus();

private:
  bool _apActive;
  bool _stationModeRequested;
  String _targetSSID;
  String _targetPass;
  unsigned long _lastReconnectAttempt;
  WebServer _server;

  void setupWebServer();
};
