# FreeRTOS Dual-Core Architecture & Task Scheduling Guide

This guide details the **FreeRTOS Dual-Core Multitasking Engine** integrated into the IOT_BOX Firmware and the Custom Embedded Systems IDE.

---

## 1. Dual-Core CPU Hardware Allocation

The ESP32 microcontroller features two 32-bit Xtensa LX6 CPU cores operating at up to 240 MHz:

```
┌────────────────────────────────────────────────────────────────────────┐
│                        ESP32 DUAL-CORE SMP SoC                        │
├────────────────────────────────────┬───────────────────────────────────┤
│    CORE 0 (PRO_CPU - Protocol)     │   CORE 1 (APP_CPU - Application)  │
├────────────────────────────────────┼───────────────────────────────────┤
│ • Cellular LTE Cat-1 Modem EC200U  │ • PCM5102 I2S High-Res Audio DAC  │
│
 • AT Commands & Data Buffers        │ • TPA3116D2 Amplifier Management  │
│ • PPP / TCP / Cloud MQTT Telemetry │ • RGB Indicator Breathing PWM     │
│ • Periodic Watchdog & Flash Sync   │ • Push Button Debouncing & Inputs │
│ • Inter-Core Event Queue Receiver  │ • Real-time Diagnostic CLI        │
└────────────────────────────────────┴───────────────────────────────────┘
```

### Why Core Pinning Matters:
- **Audio & UI Determinism (Core 1):** Real-time I2S audio playback and PWM visual animations require deterministic microsecond timing. Any network or AT command delays on Core 0 will **never** cause audio stutter or glitch on Core 1.
- **Protocol Isolation (Core 0):** Network handshakes, SIM PIN validation, cellular network search, and HTTP/MQTT packet retries are isolated from user-facing peripherals.

---

## 2. Using the FreeRTOS Dual-Core Studio in the IDE

1. **Open the Studio:**
   - In the left ActivityBar, click the **Cpu** icon (`FreeRTOS Dual-Core Studio`), or press `Ctrl+Shift+R`.
2. **Dual-Core Workload Dashboard:**
   - Live telemetry bars display real-time **Core 0** and **Core 1** CPU load percentage and free heap bytes.
3. **Task Management & Scheduling:**
   - View tasks pinned to **Core 0 (PRO_CPU)** and **Core 1 (APP_CPU)**.
   - Adjust priority (0 to 24), stack size (2 KB to 8 KB), and loop interval (ms).
   - Easily move any task between cores with a single click (`→ Core 1` / `→ Core 0`).
4. **Inter-Core Communication (IPC):**
   - **`qModemEvents`:** Queue transferring events from Core 1 to Core 0.
   - **`qAudioRequests`:** Queue transferring audio playback commands from Core 0 to Core 1.
   - **`mutexAppState`:** Mutex guaranteeing thread-safe reads and writes to shared state variables.
5. **C++ Code Generator:**
   - Click **`C++ Code`** to preview or copy the production-grade `rtos_scheduler.cpp` and `rtos_scheduler.h`.

---

## 3. Firmware Implementation Files

- [`src/core/rtos_scheduler.h`](file:///C:/Users/chira/OneDrive/Desktop/IOT_BOX_FIRMWARE/src/core/rtos_scheduler.h): Core definitions, queue types, and task prototypes.
- [`src/core/rtos_scheduler.cpp`](file:///C:/Users/chira/OneDrive/Desktop/IOT_BOX_FIRMWARE/src/core/rtos_scheduler.cpp): Task spawning with `xTaskCreatePinnedToCore`, queue creation, and periodic `vTaskDelayUntil` loops.

### Task Pinning Syntax:
```cpp
// Pinned to Core 0 (Protocol CPU):
xTaskCreatePinnedToCore(
    vTaskModemNetwork,
    "Task_ModemLTE",
    4096,
    nullptr,
    3,
    &handle_Task_ModemLTE,
    RTOS_CORE_0_PRO // Core 0
);

// Pinned to Core 1 (Application CPU):
xTaskCreatePinnedToCore(
    vTaskAudioEngine,
    "Task_AudioDSP",
    4096,
    nullptr,
    5,
    &handle_Task_AudioDSP,
    RTOS_CORE_1_APP // Core 1
);
```

---

## 4. GitHub Commit Delivery Status Indicator

In the GitHub Sidebar section:
- **`🟢 DELIVERED TO GITHUB`**: All local commits have been pushed and confirmed present on `origin/main`.
- **`🟡 PENDING DELIVERY (X unpushed)`**: Local commits exist that have not yet been delivered to GitHub. Includes a 1-click **`[ Deliver Now ]`** button.
- **Commit History Feed:** Every commit row explicitly marks:
  - `✓ Delivered` (Pushed to GitHub)
  - `⏳ Pending` (Local only)
