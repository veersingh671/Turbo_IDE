#include "cli_console.h"

static CliConsole *s_cliInstance = nullptr;

static void btCommandBridge(const String &cmd) {
  if (s_cliInstance) {
    s_cliInstance->executeCommand(cmd);
  }
}

CliConsole::CliConsole(AppState &app)
  : _app(app),
    _inputBuffer("")
{
  s_cliInstance = this;
}

void CliConsole::begin() {
  _app.bluetooth().setCommandCallback(btCommandBridge);
  printHelp();
}

void CliConsole::printHelp() {
  Serial.println("\n=================================================================");
  Serial.println("           IOT BOX INTERACTIVE CLI & DIAGNOSTICS                ");
  Serial.println("=================================================================");
  Serial.println(" [CELLULAR & 4G GSM COMMANDS]");
  Serial.println("  test         - Run full 16-test diagnostic suite");
  Serial.println("  speed        - Benchmark 4G cellular downlink speed");
  Serial.println("  sim          - Run automated 3-mode SIM detection matrix");
  Serial.println("  net          - Re-run cellular data connection & ping test");
  Serial.println("  airtel       - Activate Bharti Airtel APN ('airtelgprs.com')");
  Serial.println("  det <0/1/2>  - Set QSIMDET mode (0: Disable, 1: HIGH 1.7V, 2: LOW 0V)");
  Serial.println("  apn <name>   - Set custom APN (e.g., 'apn jionet')");
  Serial.println("  ping         - Ping Google DNS 8.8.8.8");
  Serial.println("  csq          - Query current cellular signal strength (RSSI)");
  Serial.println("  score        - Re-print diagnostic scorecard");
  Serial.println("  pwr          - Trigger 2.2s PWRKEY power pulse to EC200U");
  Serial.println("  reboot       - Software reboot modem (AT+CFUN=1,1)");
  Serial.println("  Or type any raw AT command (e.g., AT+CPIN?, AT+QNWINFO)");
  Serial.println();
  Serial.println(" [AUDIO & AMPLIFIER COMMANDS]");
  Serial.println("  play [amt]   - Play Soundbox payment transaction chime (e.g. 'play 500')");
  Serial.println("  vol <0-100>  - Set volume level (e.g. 'vol 80')");
  Serial.println("  beep         - Play short feedback tone");
  Serial.println("  mute         - Hardware mute TPA3116D2 amplifier");
  Serial.println("  unmute       - Hardware unmute amplifier");
  Serial.println();
  Serial.println(" [WIFI COMMANDS]");
  Serial.println("  wifi         - Show WiFi connection status");
  Serial.println("  wifi scan    - Scan and display nearby WiFi networks");
  Serial.println("  wifi connect <ssid> <pass> - Connect to specific WiFi router");
  Serial.println("  wifi ap      - Toggle captive SoftAP config portal");
  Serial.println();
  Serial.println(" [BLUETOOTH COMMANDS]");
  Serial.println("  bt           - Show Bluetooth pairing and connection status");
  Serial.println("  bt send <msg>- Send string message to connected Bluetooth client");
  Serial.println();
  Serial.println(" [SYSTEM COMMANDS]");
  Serial.println("  status       - Display complete board health status");
  Serial.println("  led <color>  - Test RGB LED (red, green, blue, yellow, cyan, off)");
  Serial.println("  help / ?     - Display this menu");
  Serial.println("=================================================================\n");
}

void CliConsole::executeCommand(String cmdLine) {
  cmdLine.trim();
  if (cmdLine.length() == 0) return;

  String lowerCmd = cmdLine;
  lowerCmd.toLowerCase();

  if (lowerCmd == "help" || lowerCmd == "?") {
    printHelp();
  } else if (lowerCmd == "status") {
    _app.printSystemStatus();
  } else if (lowerCmd == "test" || lowerCmd == "run") {
    _app.modem().runFullDiagnostics();
  } else if (lowerCmd == "speed" || lowerCmd == "speedtest") {
    _app.modem().runSpeedTest(true);
    _app.modem().printDiagnosticScorecard();
  } else if (lowerCmd == "sim") {
    _app.modem().solveSimDetection();
    _app.modem().printDiagnosticScorecard();
  } else if (lowerCmd == "net") {
    _app.modem().activateDataLink();
    _app.modem().checkInternetReachability();
    _app.modem().printDiagnosticScorecard();
  } else if (lowerCmd == "airtel") {
    _app.modem().configureAPN("airtelgprs.com");
    _app.modem().activateDataLink();
  } else if (lowerCmd.startsWith("apn ")) {
    String apnName = cmdLine.substring(4);
    apnName.trim();
    _app.modem().configureAPN(apnName);
  } else if (lowerCmd.startsWith("det ")) {
    int mode = cmdLine.substring(4).toInt();
    _app.modem().setSimDetectionMode(mode);
  } else if (lowerCmd == "ping") {
    _app.modem().checkInternetReachability();
  } else if (lowerCmd == "csq") {
    int csq = _app.modem().getSignalQuality();
    Serial.printf("Current CSQ: %d/31\n", csq);
  } else if (lowerCmd == "score") {
    _app.modem().printDiagnosticScorecard();
  } else if (lowerCmd == "pwr") {
    _app.modem().powerOnPulse();
  } else if (lowerCmd == "reboot") {
    _app.modem().sendAT("AT+CFUN=1,1", 3000);
  } else if (lowerCmd.startsWith("play")) {
    float amt = 100.0f;
    if (cmdLine.length() > 5) {
      amt = cmdLine.substring(5).toFloat();
    }
    _app.triggerPaymentNotification(amt);
  } else if (lowerCmd.startsWith("vol ")) {
    int vol = cmdLine.substring(4).toInt();
    _app.audio().setVolume(vol);
  } else if (lowerCmd == "beep") {
    _app.audio().playBeep(1000, 100);
  } else if (lowerCmd == "mute") {
    _app.audio().mute(true);
  } else if (lowerCmd == "unmute") {
    _app.audio().mute(false);
  } else if (lowerCmd == "wifi") {
    _app.wifi().printStatus();
  } else if (lowerCmd == "wifi scan") {
    _app.wifi().scanNetworks();
  } else if (lowerCmd.startsWith("wifi connect ")) {
    String rest = cmdLine.substring(13);
    rest.trim();
    int spaceIdx = rest.indexOf(' ');
    String ssid = (spaceIdx > 0) ? rest.substring(0, spaceIdx) : rest;
    String pass = (spaceIdx > 0) ? rest.substring(spaceIdx + 1) : "";
    pass.trim();
    _app.wifi().connect(ssid, pass);
  } else if (lowerCmd == "wifi ap") {
    if (_app.wifi().isApActive()) {
      _app.wifi().stopConfigPortal();
    } else {
      _app.wifi().startConfigPortal();
    }
  } else if (lowerCmd == "bt") {
    _app.bluetooth().printStatus();
  } else if (lowerCmd.startsWith("bt send ")) {
    String msg = cmdLine.substring(8);
    _app.bluetooth().println(msg);
    Serial.printf("[BT-TX] Sent: '%s'\n", msg.c_str());
  } else if (lowerCmd.startsWith("led ")) {
    String colorName = lowerCmd.substring(4);
    colorName.trim();
    if (colorName == "red")    _app.led().setColor(RgbColor::Red());
    else if (colorName == "green")  _app.led().setColor(RgbColor::Green());
    else if (colorName == "blue")   _app.led().setColor(RgbColor::Blue());
    else if (colorName == "yellow") _app.led().setColor(RgbColor::Yellow());
    else if (colorName == "cyan")   _app.led().setColor(RgbColor::Cyan());
    else if (colorName == "off")    _app.led().setColor(RgbColor::Black());
    else Serial.println("Unknown color. Try: red, green, blue, yellow, cyan, off");
  } else if (cmdLine.startsWith("AT") || cmdLine.startsWith("at")) {
    String resp = _app.modem().sendATWithResponse(cmdLine.c_str(), 3000);
    Serial.print(resp);
  } else {
    Serial.printf("Unknown command: '%s'. Type 'help' for available commands.\n", cmdLine.c_str());
  }
}

void CliConsole::update() {
  while (Serial.available()) {
    char c = (char)Serial.read();

    if (c == '\r' || c == '\n') {
      if (_inputBuffer.length() > 0) {
        Serial.println();
        executeCommand(_inputBuffer);
        _inputBuffer = "";
      }
    } else if (c == '\b' || c == 127) {
      if (_inputBuffer.length() > 0) {
        _inputBuffer.remove(_inputBuffer.length() - 1);
        Serial.print("\b \b");
      }
    } else {
      if (_inputBuffer.length() < 128) {
        _inputBuffer += c;
        Serial.write(c);
      }
    }
  }
}
