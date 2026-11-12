#pragma once
#include <Arduino.h>
#include "pinout.h"
#include "config.h"

enum ButtonId {
  BTN_ID_VOL_UP = 0,
  BTN_ID_VOL_DOWN,
  BTN_ID_PLAY_PAUSE,
  BTN_ID_FUNCTION,
  BTN_COUNT
};

enum ButtonEvent {
  BTN_EVENT_NONE = 0,
  BTN_EVENT_CLICK,
  BTN_EVENT_DOUBLE_CLICK,
  BTN_EVENT_LONG_PRESS_START,
  BTN_EVENT_RELEASE
};

typedef void (*ButtonCallback)(ButtonId id, ButtonEvent event);

struct ButtonState {
  int pin;
  bool isPressed;
  bool lastReading;
  unsigned long lastDebounceTime;
  unsigned long pressStartTime;
  unsigned long lastClickTime;
  bool longPressTriggered;
  uint8_t clickCount;
};

class ButtonManager {
public:
  ButtonManager();

  void begin();
  void update();
  void setCallback(ButtonCallback cb);

  bool isPressed(ButtonId id) const;

private:
  ButtonState _buttons[BTN_COUNT];
  ButtonCallback _callback;

  void processButton(ButtonId id);
};
