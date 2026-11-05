# IoT Box Firmware (ESP32 + Quectel EC200U + PCM5102 + TPA3116D2)

A modular, production-grade embedded firmware designed for custom **ESP32-WROOM-32** IoT Soundbox devices equipped with 4G LTE cellular connectivity, 24-bit high-resolution audio DAC, stereo power amplifier, RGB indicator, and push button controls.

---

## 📦 Supported Hardware Peripherals

* **MCU:** ESP32-WROOM-32 (Dual Core 240MHz, 4MB Flash)
* **Cellular Modem:** Quectel EC200U (LTE Cat 1, Airtel/Jio/Vi 4G Profile)
* **Audio DAC:** PCM5102 24-bit 384kHz Stereo I2S DAC
* **Power Amplifier:** TPA3116D2 Class-D Stereo Amp (with pop-free mute control)
* **Status Indicator:** WS2812B Addressable LED (or 3-Channel Discrete PWM RGB)
* **Controls:** Hardware Push Buttons (Volume +, Volume -, Play/Pause, Function)

---

## 📁 Project Structure

```
IOT_BOX_FIRMWARE/
├── platformio.ini              <-- Professional PlatformIO build & flash config
├── IOT_BOX_FIRMWARE.ino        <-- Arduino IDE compatible main sketch
│
├── include/
│   ├── pinout.h                <-- ALL GPIO mappings (Single place to edit for custom PCB)
│   └── config.h                <-- APN, sample rates, volume defaults, timeouts
│
├── src/
│   ├── app_main.h / .cpp       <-- Application startup & scheduler
│   │
│   ├── drivers/                <-- Hardware Abstraction Layer (HAL)
│   │   ├── modem_ec200u.*      <-- Quectel EC200U LTE driver (SIM solver, 4G speed test)
│   │   ├── audio_pcm5102.*     <-- PCM5102 I2S + TPA3116D2 mute & soundbox tone synth
│   │   ├── rgb_led.*           <-- WS2812B / PWM RGB visual state indicator
│   │   └── button_manager.*    <-- Software debouncing, double-click, long press
│   │
│   └── core/
│       ├── app_state.*         <-- Central state machine & event dispatcher
│       └── cli_console.*       <-- Interactive 115200 baud diagnostic serial console
│
├── docs/
│   ├── HARDWARE_PINOUT_GUIDE.md<-- Complete PCB schematic & electrical connection guide
│   └── ARCHITECTURE.md         <-- Deep dive into software layers & extension guides
│
└── legacy/
    └── IOT_BOX_ECN_original.ino<-- Preserved backup of original diagnostic script
```

---

## ⚡ Native Laptop Camera Notch & Engineering HUD

A true **native Windows desktop overlay widget** that plugs directly under your laptop or computer camera bezel. It is **NOT an HTML browser page** — it is a frameless, transparent, always-on-top desktop widget that floats seamlessly above VS Code, your browser, and desktop apps:

```powershell
notch
```
*(or `studio`, `monitor`, `.\notch.cmd` in PowerShell / Command Prompt)*

###  How the Camera Notch Works:
1. **Docked Directly Under Your Screen's Camera (Collapsed Mode):**
   * Plugs seamlessly onto your screen's top bezel (`top: 0`, `580px × 46px`).
   * The window background is **100% transparent** — only the physical rounded notch pill is visible under your webcam!
   * Stays **Always-On-Top** of your desktop while you write code in VS Code, browse schematics, or test hardware.
   * Includes live hardware pulse dot, active COM port chip (`COM3 Detected (Ready)`), `🔨 2s Build`, `⚡ Flash`, `🌓 Theme`, `⤢ Cockpit`, and `✕` close button.
2. **Fluid Spring Dropdown (Expanded Mode):**
   * Clicking the notch pill or `⤢ Cockpit` dynamically expands the native desktop window down into the full **3-column Engineering Cockpit** (`1360px × 840px`):
     * **Column 1 — Cellular 4G & Soundbox Suite:** Live CSQ signal meter, carrier badge (Airtel/Jio), SIM state tile, 16-step test suite (`test`), 4G speed benchmark (`speed`), 3-mode SIM solver (`sim`), ping (`net`), 2.2s PWRKEY pulse (`pwr`), audio payment chime test (`play`), 1kHz feedback chirp (`beep`), volume controls (`vol 90`, `vol 50`), and pop-free amplifier mute/unmute (`mute`, `unmute`).
     * **Column 2 — Live Real-Time Serial Stream:** Timestamped serial terminal with automatic line color-coding (green `PASS`, red `FAIL`, orange `WARN`, cyan `INFO`), autoscroll toggle, export to `.log`, command history navigation (Up/Down arrow keys), and interactive AT command bar.
     * **Column 3 — Quick Firmware Config & 2s Compiler Console:** Built-in Dracula / Light CodeMirror editor to inspect/edit `include/pinout.h`, `include/config.h`, or `src/main.cpp` with `Ctrl+S` instant save, live PlatformIO incremental build output tab (compiles in **2 to 3 seconds**), one-click upload with automatic port suspension (eliminating `Access is denied` errors), hardware reset toggle (`DTR/RTS`), and port unlocking tool (`🔓 Unlock`).
   * Press <kbd>Esc</kbd> or click **`⤡ Minimize Bezel`** to fold it back up into the sleek camera notch at any time.
   * Click **`✕`** to close.

### ⌨️ Global Keyboard Shortcuts:
* `Ctrl + B`: Fast incremental build (2–3 seconds).
* `Ctrl + U`: Flash ESP32 over USB.
* `Ctrl + S`: Save active configuration file (`pinout.h` / `config.h`).
* `Escape`: Minimize back into camera notch pill.

---

## 🚀 Alternative Ways to Build & Flash

### Option A: VS Code with PlatformIO (Command Line / Extension)
1. Open **VS Code** with the **PlatformIO IDE** extension installed.
2. Select **File > Open Folder...** and select `IOT_BOX_FIRMWARE`.
3. Connect your ESP32 board via USB.
4. Click the **Build** (✓) or **Upload** (➔) button in the bottom status bar.
5. Open the **Serial Monitor** at **115200 baud** (or launch `studio` / `monitor`).

---

## 🖥️ Standalone Desktop Serial Monitor UI (Separate from ESP32 Code)

A dedicated, compact desktop UI screen runs entirely on your PC (**never uploaded to the ESP32**):

```powershell
monitor
```
*(or `.\monitor` in PowerShell / Command Prompt)*

### Features of the Desktop Monitor Screen:
* **Professional Light Theme:** Clean, high-contrast, modern UI with clear status indicators and responsive layout.
* **Auto-Detect Hardware Ports:** Scans all system COM ports directly via PySerial and automatically selects your ESP32 (`COM3 - USB-SERIAL CH340`).
* **Conflict Resolution:** Includes a **Force Free Port** button to automatically terminate conflicting monitor processes holding the port.
* **1-Click Connect & Disconnect:** Frees the COM port with one click so you can flash code without unplugging cables!
* **Quick Action Command Dock:** Dedicated buttons for `test`, `speed`, `sim`, `net`, `csq`, `play` (payment alert), `vol+`, `vol-`, `mute`, `unmute`, and `status`.
* **Hardware Reset Button:** Toggle DTR/RTS to reboot your ESP32 remotely.
* **Live Color-Coded Log Stream:** Visual highlighting for `PASS` (green), `FAIL` (red), `WARN` (amber), and AT commands (cyan).
* **Export Log:** 1-click download of timestamped diagnostic logs.

### Option B: Arduino IDE (2.x or 1.8.x)
1. Open **Arduino IDE**.
2. Select **File > Open** and choose `IOT_BOX_FIRMWARE.ino`.
3. Select your board: **Tools > Board > esp32 > ESP32 Dev Module**.
4. Set **Partition Scheme**: `Huge APP (3MB No OTA / 1MB SPIFFS)`.
5. Click **Upload**, then open the **Serial Monitor** at **115200 baud**.

---

## 🛠️ Interactive Serial CLI Commands

Connect to the USB Serial port at **115200 baud** to access real-time diagnostics:

| Command | Action |
| :--- | :--- |
| `status` | Display full health report (Battery mV, RSSI, Volume, State, IP) |
| `test` | Run complete 16-test diagnostic suite with scored report card |
| `speed` | Benchmark live Airtel 4G cellular download speed (Mbps) |
| `sim` | Execute automated 3-mode SIM detection matrix (`QSIMDET`) |
| `net` | Re-run 4G connection & ping test |
| `airtel` | Activate Airtel APN profile (`airtelgprs.com`) |
| `apn <name>` | Change APN dynamically (e.g. `apn jionet`) |
| `det <0/1/2>` | Set USIM_DET mode (0: Disable, 1: HIGH 1.7V, 2: LOW 0V) |
| `ping` | Ping Google DNS (8.8.8.8) |
| `csq` | Query current cellular signal strength |
| `pwr` | Trigger 2.2-second PWRKEY power pulse to EC200U |
| `play` | Play Soundbox transaction alert chime |
| `vol <0-100>` | Adjust audio volume level (e.g. `vol 85`) |
| `mute` / `unmute` | Hardware mute/unmute TPA3116D2 amplifier |
| `led <color>` | Test RGB LED (`red`, `green`, `blue`, `yellow`, `cyan`, `white`, `off`) |
| `help` | Display list of all available commands |

---

## 🎛️ Default Hardware Pin Mapping

All pins can be customized in [`include/pinout.h`](include/pinout.h):

* **Quectel EC200U:** `RX=GPIO 16`, `TX=GPIO 17`, `PWRKEY=GPIO 33`
* **PCM5102 I2S DAC:** `BCK=GPIO 26`, `LRCK=GPIO 25`, `DATA=GPIO 22` *(SCK & FMT tied to GND on PCB)*
* **TPA3116D2 Amp:** `MUTE=GPIO 21`
* **RGB LED:** `DATA=GPIO 4` (WS2812B NeoPixel)
* **Buttons:** `Vol+=GPIO 13`, `Vol-=GPIO 14`, `Play=GPIO 27`
