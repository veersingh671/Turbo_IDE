#pragma once
#include <Arduino.h>
#include "app_state.h"

class CliConsole {
public:
  CliConsole(AppState &app);

  void begin();
  void update();
  void executeCommand(String cmdLine);

  void printHelp();

private:
  AppState &_app;
  String    _inputBuffer;
};
