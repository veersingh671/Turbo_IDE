#include "cli_console.h"

CliConsole::CliConsole(AppState &app)
  : _app(app),
    _inputBuffer("")
{
}

void CliConsole::begin() {
  printHelp();
}

void CliConsole::printHelp() {
  Serial.println("\n=================================================================");
  Serial.println("           IOT BOX INTERACTIVE CLI & DIAGNOSTICS                ");
  Serial.println("=================================================================");
  Serial.println(" [CELLULAR & MODEM COMMANDS]");
  Serial.println("  test         - Run full 16-test diagnostic suite");
  Serial.println("  speed        - Benchmark Airtel 4G cellular downlink speed");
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
  Serial.println(" [AUDIO & HARDWARE COMMANDS]");
  Serial.println("  status       - Display complete board health status");
  Serial.println("  play         - Play Soundbox payment transaction chime");
  Serial.println("  vol <0-100>  - Set volume level (e.g. 'vol 80')");
  Serial.println("  beep         - Play short feedback tone");
  Serial.println("  mute         - Hardware mute TPA3116D2 amplifier");
  Serial.println("  unmute       - Hardware unmute amplifier");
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
  } else if (lowerCmd == "net" || lowerCmd == "internet") {
    _app.modem().activateDataLink();
    _app.modem().checkInternetReachability();
    _app.modem().printDiagnosticScorecard();
  } else if (lowerCmd == "airtel") {
    _app.modem().configureAPN("airtelgprs.com");
    _app.modem().activateDataLink();
    _app.modem().checkInternetReachability();
    _app.modem().printDiagnosticScorecard();
  } else if (lowerCmd.startsWith("apn ")) {
    String newApn = cmdLine.substring(4);
    newApn.trim();
    _app.modem().configureAPN(newApn);
    Serial.printf("[APN] APN updated to: '%s'\n", newApn.c_str());
  } else if (lowerCmd.startsWith("det ")) {
    int mode = cmdLine.substring(4).toInt();
    Serial.printf("[QSIMDET] Setting mode %d...\n", mode);
    _app.modem().setSimDetectionMode(mode);
  } else if (lowerCmd == "ping") {
    _app.modem().sendATWithResponse("AT+QPING=1,\"8.8.8.8\",3,4", 8000);
  } else if (lowerCmd == "csq") {
    int csq = _app.modem().getSignalQuality();
    Serial.printf("[CSQ] Signal Quality: %d/31\n", csq);
  } else if (lowerCmd == "score" || lowerCmd == "report") {
    _app.modem().printDiagnosticScorecard();
  } else if (lowerCmd == "pwr" || lowerCmd == "power") {
    _app.modem().powerOnPulse(2200);
  } else if (lowerCmd == "reboot") {
    Serial.println("[REBOOT] Restarting EC200U modem (AT+CFUN=1,1)...");
    _app.modem().sendAT("AT+CFUN=1,1", 2000);
  } else if (lowerCmd.startsWith("vol ")) {
    int v = cmdLine.substring(4).toInt();
    _app.audio().setVolume(v);
  } else if (lowerCmd == "play" || lowerCmd == "chime") {
    _app.triggerPaymentNotification(250.0f);
  } else if (lowerCmd == "beep") {
    _app.audio().playBeep();
  } else if (lowerCmd == "mute") {
    _app.audio().mute(true);
  } else if (lowerCmd == "unmute") {
    _app.audio().mute(false);
  } else if (lowerCmd.startsWith("led ")) {
    String col = lowerCmd.substring(4);
    col.trim();
    if (col == "red") _app.led().setColor(RgbColor::Red());
    else if (col == "green") _app.led().setColor(RgbColor::Green());
    else if (col == "blue") _app.led().setColor(RgbColor::Blue());
    else if (col == "yellow") _app.led().setColor(RgbColor::Yellow());
    else if (col == "cyan") _app.led().setColor(RgbColor::Cyan());
    else if (col == "white") _app.led().setColor(RgbColor::White());
    else if (col == "off") _app.led().setPattern(PATTERN_OFF, RgbColor::Black());
    else Serial.println("Unknown color. Choose: red, green, blue, yellow, cyan, white, off");
  } else {
    // Forward raw AT command directly to modem
    Serial.print("ESP32 -> EC200U: ");
    Serial.println(cmdLine);
    _app.modem().getSerial()->println(cmdLine);
  }
}

void CliConsole::update() {
  // Pass through any unsolicited URCs / data from EC200U to PC Serial
  HardwareSerial *modemSerial = _app.modem().getSerial();
  if (modemSerial) {
    while (modemSerial->available()) {
      char c = modemSerial->read();
      Serial.write(c);
    }
  }

  // Read user keyboard input from Serial Monitor
  while (Serial.available()) {
    char c = Serial.read();

    if (c == '\r' || c == '\n') {
      if (_inputBuffer.length() > 0) {
        executeCommand(_inputBuffer);
        _inputBuffer = "";
      }
    } else {
      _inputBuffer += c;
    }
  }
}
