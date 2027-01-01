/**
 * Waveshare ESP32-P4 Starter Firmware
 * Target: Waveshare ESP32-P4 (Dual-Core RISC-V + 32MB PSRAM + MIPI-DSI/CSI)
 */
#include <Arduino.h>
#include "project_config.h"

void setup() {
  Serial.begin(SERIAL_BAUD_RATE);
  while (!Serial && millis() < 3000) {
    delay(10);
  }
  Serial.println("[Waveshare ESP32-P4] System initialized");
  Serial.printf("CPU Freq: %lu MHz\n", (unsigned long)getCpuFrequencyMhz());
  Serial.printf("Free Heap: %lu bytes\n", (unsigned long)ESP.getFreeHeap());
  Serial.printf("PSRAM Size: %lu bytes\n", (unsigned long)ESP.getPsramSize());
}

void loop() {
  delay(1000);
}
