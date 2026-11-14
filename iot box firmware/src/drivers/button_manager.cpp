#include "button_manager.h"

static const char *TAG = "BUTTONS";

ButtonManager::ButtonManager() : _callback(nullptr) {
  _buttons[BTN_ID_VOL_UP]     = { PIN_BTN_VOL_UP,     false, false, 0, 0, 0, false, 0 };
  _buttons[BTN_ID_VOL_DOWN]   = { PIN_BTN_VOL_DOWN,   false, false, 0, 0, 0, false, 0 };
  _buttons[BTN_ID_PLAY_PAUSE] = { PIN_BTN_PLAY_PAUSE, false, false, 0, 0, 0, false, 0 };
  _buttons[BTN_ID_FUNCTION]   = { PIN_BTN_FUNCTION,   false, false, 0, 0, 0, false, 0 };
}

void ButtonManager::begin() {
  for (int i = 0; i < BTN_COUNT; i++) {
    int pin = _buttons[i].pin;
    if (pin >= 0) {
      if (pin == 34 || pin == 35 || pin == 36 || pin == 39) {
        pinMode(pin, INPUT);
      } else {
        pinMode(pin, INPUT_PULLUP);
      }
      _buttons[i].lastReading = (digitalRead(pin) == BUTTON_ACTIVE_STATE);
    }
  }
}

void ButtonManager::setCallback(ButtonCallback cb) {
  _callback = cb;
}

bool ButtonManager::isPressed(ButtonId id) const {
  if (id >= BTN_COUNT || _buttons[id].pin < 0) return false;
  return _buttons[id].isPressed;
}

void ButtonManager::processButton(ButtonId id) {
  ButtonState &btn = _buttons[id];
  if (btn.pin < 0) return;

  bool reading = (digitalRead(btn.pin) == BUTTON_ACTIVE_STATE);
  unsigned long now = millis();

  if (reading != btn.lastReading) {
    btn.lastDebounceTime = now;
    btn.lastReading = reading;
  }

  if ((now - btn.lastDebounceTime) > BUTTON_DEBOUNCE_MS) {
    if (reading != btn.isPressed) {
      btn.isPressed = reading;

      if (btn.isPressed) {
        btn.pressStartTime = now;
        btn.longPressTriggered = false;
      } else {
        if (!btn.longPressTriggered) {
          btn.clickCount++;
          btn.lastClickTime = now;
        } else {
          if (_callback) _callback(id, BTN_EVENT_RELEASE);
        }
      }
    }
  }

  if (btn.isPressed && !btn.longPressTriggered) {
    if ((now - btn.pressStartTime) >= BUTTON_LONG_PRESS_MS) {
      btn.longPressTriggered = true;
      btn.clickCount = 0;
      if (_callback) _callback(id, BTN_EVENT_LONG_PRESS_START);
    }
  }

  if (!btn.isPressed && btn.clickCount > 0) {
    if ((now - btn.lastClickTime) >= BUTTON_DOUBLE_CLICK_MS) {
      if (btn.clickCount == 1) {
        if (_callback) _callback(id, BTN_EVENT_CLICK);
      } else if (btn.clickCount >= 2) {
        if (_callback) _callback(id, BTN_EVENT_DOUBLE_CLICK);
      }
      btn.clickCount = 0;
    }
  }
}

void ButtonManager::update() {
  for (int i = 0; i < BTN_COUNT; i++) {
    processButton((ButtonId)i);
  }
}
