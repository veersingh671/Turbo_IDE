# Firmware Architecture & Developer Guide

## 1. Architectural Overview

The **IoT Box Firmware** is architected using a decoupled, layered design tailored for real-time embedded systems on the ESP32. Instead of combining AT modem handling, I2S audio rendering, LED blinking, and button scanning inside a single monolithic file, each responsibility is cleanly isolated into dedicated drivers and services.

```mermaid
flowchart TD
    subgraph UI_Inputs["Physical Controls & Interface"]
        Buttons["Push Buttons (Vol+, Vol-, Play)"]
        SerialMon["Serial Diagnostic CLI (115200 baud)"]
    end

    subgraph App_Layer["Application & State Coordination"]
        AppState["AppState Coordinator"]
        CliConsole["CLI Console Engine"]
    end

    subgraph Driver_Layer["Hardware Abstraction Layer (HAL)"]
        ModemDriver["ModemEC200U (Quectel LTE Cat 1)"]
        AudioDriver["AudioManager (PCM5102 + TPA3116D2)"]
        LedDriver["RgbIndicator (WS2812B / PWM)"]
        BtnDriver["ButtonManager (Debounce & Multi-Click)"]
    end

    subgraph Physical_Hardware["Custom PCB Hardware"]
        EC200U["EC200U LTE Module (UART2)"]
        PCM5102["PCM5102 DAC (I2S0)"]
        TPA3116["TPA3116D2 Power Amp"]
        RGB["RGB Status LED"]
    end

    Buttons --> BtnDriver
    SerialMon --> CliConsole
    BtnDriver --> AppState
    CliConsole --> AppState

    AppState --> ModemDriver
    AppState --> AudioDriver
    AppState --> LedDriver

    ModemDriver --> EC200U
    AudioDriver --> PCM5102
    AudioDriver --> TPA3116
    LedDriver --> RGB
```

---

## 2. Directory Structure Breakdown

```
IOT_BOX_FIRMWARE/
├── platformio.ini              # PlatformIO build configuration & partition setup
├── IOT_BOX_FIRMWARE.ino        # Top-level sketch entry point (compatible with Arduino IDE)
│
├── include/                    # Global Configuration & Hardware Mapping
│   ├── pinout.h                # Master pin definitions for custom PCB
│   └── config.h                # Audio sample rate, timeouts, APN, volume steps
│
├── src/                        # Modular Source Code
│   ├── app_main.h              # Setup & loop interface headers
│   ├── app_main.cpp            # Application startup sequence & event loop
│   │
│   ├── drivers/                # Low-Level Hardware Drivers
│   │   ├── modem_ec200u.h      # Quectel EC200U LTE driver header
│   │   ├── modem_ec200u.cpp    # AT engine, SIM 3-mode solver, speed test, diagnostics
│   │   ├── audio_pcm5102.h     # I2S Audio & TPA3116D2 Amp manager header
│   │   ├── audio_pcm5102.cpp   # DMA I2S streaming, chime synthesizer, anti-pop mute
│   │   ├── rgb_led.h           # Visual indicator header
│   │   ├── rgb_led.cpp         # Breathing, flashing, and status color states
│   │   ├── button_manager.h    # Multi-button debouncing header
│   │   └── button_manager.cpp  # Short click, double click, long press engine
│   │
│   └── core/                   # Application Logic & Telemetry
│       ├── app_state.h         # System state machine & event dispatcher header
│       ├── app_state.cpp       # Button-to-action bindings, system status
│       ├── cli_console.h       # Interactive serial console header
│       └── cli_console.cpp     # CLI parser for modem tests, speed, audio beeps
│
├── docs/                       # Technical Documentation
│   ├── HARDWARE_PINOUT_GUIDE.md# PCB schematic guidelines, power routing, decoupling
│   └── ARCHITECTURE.md         # This architectural overview
│
└── legacy/                     # Historical reference
    └── IOT_BOX_ECN_original.ino# Backup copy of initial diagnostic test code
```

---

## 3. Module Responsibilities

### 1. `include/pinout.h`
**Single source of truth for all hardware GPIO assignments.**
When updating or fabricating a new PCB revision, all pin assignments are modified in this single file without touching driver code.

### 2. `include/config.h`
Defines operational parameters such as default APN (`airtelgprs.com`), audio sample rate (44.1 kHz), button debounce thresholds, and default volume levels.

### 3. `src/drivers/modem_ec200u`
Encapsulates all Quectel EC200U AT interactions:
- **Smart 3-Mode SIM Detection Matrix**: Automatically queries and toggles `QSIMDET=0,0`, `QSIMDET=1,1`, and `QSIMDET=1,0` to ensure SIM detection across any socket switch wiring.
- **Airtel 4G Download Speed Benchmark**: Performs live downlink throughput measurement via direct HTTP requests on the modem hardware.
- **16-Point Hardware Diagnostic Suite**: Scores power, RF RSSI, LTE base station lock, and internet reachability.

### 4. `src/drivers/audio_pcm5102`
- Manages ESP32 hardware I2S0 peripheral in 16-bit stereo master mode.
- Controls TPA3116D2 Mute/Standby pin with anti-pop delay sequencing.
- Contains an integrated math-based audio synthesizer for payment chimes, boot tones, and warning beeps directly via DMA buffers with **zero external files or SD card requirements**.

### 5. `src/drivers/rgb_led`
Controls the onboard status indicator:
- Supports either single-pin **WS2812B NeoPixel** or **3-pin Discrete PWM LED**.
- Runs non-blocking sinusoidal breathing and blink patterns to signal bootup, network search, online ready, audio playing, and error states.

### 6. `src/drivers/button_manager`
Monitors control buttons with configurable software debouncing, long-press detection (e.g. for factory reset or diagnostics), and double-click actions.

### 7. `src/core/cli_console`
Maintains an interactive serial CLI accessible via any 115200 baud serial monitor. Retains all legacy diagnostic commands (`test`, `speed`, `sim`, `net`, `airtel`, `det`, `apn`, `ping`, `pwr`, `score`) and adds audio controls (`vol`, `play`, `beep`, `mute`, `unmute`, `led`).

---

## 4. How to Extend the Firmware

### Adding an MQTT Soundbox Payment Listener
To receive live transactions over cellular 4G (similar to a commercial payment soundbox):
1. Use the active data link from `ModemEC200U` (`modem.isDataActive()`).
2. Utilize the EC200U built-in MQTT client commands (`AT+QMTCFG`, `AT+QMTOPEN`, `AT+QMTSUB`) or ESP32 MQTT library.
3. When a payload arrives (e.g. `{"amount": 500, "currency": "INR"}`), call:
   ```cpp
   app.triggerPaymentNotification(500.0f);
   ```

### Playing Recorded WAV/MP3 Files from Flash
1. The PCM5102 driver exposes:
   ```cpp
   size_t writeSamples(const int16_t *samples, size_t sampleCount);
   ```
2. You can mount LittleFS/SPIFFS or an SD card on SPI pins, decode WAV/MP3 frames, and stream them directly into `audio.writeSamples()`.
