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
│   ├── BUILD_ENGINE_GUIDE.md   <-- Turbo Build Engine architecture (Option 1 vs Option 2)
│   ├── HARDWARE_PINOUT_GUIDE.md<-- Complete PCB schematic & electrical connection guide
│   └── ARCHITECTURE.md         <-- Deep dive into software layers & extension guides
│
└── legacy/
    └── IOT_BOX_ECN_original.ino<-- Preserved backup of original diagnostic script
```

---

## ⚡ IoT Micro IDE (Universal Microcontroller Studio & One-Click Env Maker)

A native, high-performance Windows IDE for ESP32 and Microcontroller development with **Universal .ino support, One-Click Environment Maker, integrated interactive terminal, multi-tab code editor, 2–3s incremental compiler, and hardware diagnostic suite**:

```powershell
ide
```
*(or `.\ide.ps1`, `.\ide.cmd` in PowerShell / Command Prompt, or double-click `ide.cmd`)*

### 🌟 Key Capabilities:
* **⚡ Universal 1-Click Environment Maker:** Open **ANY standalone `.ino` file** or folder without hardcoding! The IDE auto-detects if `platformio.ini` is missing and automatically creates the optimized configuration with `src_dir = .` for your selected board in 1 click!
* **🎛️ Board Presets Dropdown:** Instant 1-click profiles for **ESP32**, **ESP32-S3**, **ESP32-C3**, **ESP8266 NodeMCU**, **Arduino Uno**, **Arduino Nano**, **Arduino Mega**, **RP2040 Raspberry Pi Pico**, and **STM32 BluePill**!
* **🖱️ Drag-and-Drop:** Drag and drop any `.ino`, `.cpp`, or project folder directly into the IDE to start editing and flashing immediately!
* **💻 Integrated Terminal:** Interactive embedded PowerShell / CMD shell with pre-configured PlatformIO environment (`pio run`, `pio run -t upload`, `git`, `python`). Includes quick-action chips and command history.
* **📝 Code Editor:** C++ / Arduino / FreeRTOS syntax highlighting, line numbers gutter, smart auto-indentation, and in-file search & replace (<kbd>Ctrl + F</kbd> / <kbd>F3</kbd>).
* **⚡ 2–3 Second Builds:** Direct integration with PlatformIO Core incremental compiler with ANSI color output and real-time execution stopwatch.
* **🔌 Smart COM Port Auto-Release:** Automatically pauses the Serial Monitor before flashing and reconnects afterwards, completely eliminating `Access is denied` COM port collisions!
* **🔄 Microcontroller Hardware Reset:** One-click pulse of DTR and RTS lines to restart the microcontroller without unplugging or pressing buttons on the PCB.
* **📁 Project Workspace Explorer:** Full file tree with right-click context menu (New File, New Folder, Rename, Delete, Reveal in File Explorer).
* **📚 Built-in Library Manager:** Easily accessible via the top toolbar button `[ 📚 Libraries ]` or shortcut <kbd>Ctrl + Shift + L</kbd>. Features 1-click install from a catalog of 20+ popular embedded libraries (`ArduinoJson`, `PubSubClient`, `ESPAsyncWebServer`, `FastLED`, `Adafruit OLED/TFT`, `DHT`, `GPS`), custom name search, and `.zip` library import!
* **📡 Diagnostic Macro Console:** Quick-action buttons for `AT+CSQ`, `AT+CPIN?`, network registration, audio playback, volume presets, and automated test suites.

---

## ⚡ Tiny Movable Dynamic Island & Translucent Glass HUD

A **100% native, movable, floating Apple Dynamic Island widget** that sits right under your camera. It is **NOT an HTML webpage or browser window** — it is a frameless, transparent, always-on-top native desktop widget that you can **click and drag anywhere on your screen**:

```powershell
notch
```
*(or `studio`, `monitor`, `.\notch.cmd` in PowerShell / Command Prompt)*

###  How the Dynamic Island Works:
1. **Tiny Floating OLED Pill (Collapsed Mode • 240px × 38px):**
   * **Super Compact:** Only 240px wide and 38px tall — sits discreetly under your webcam without blocking any apps.
   * **Fully Movable & Draggable:** Click and drag the tiny pill anywhere on your screen with your mouse!
   * **Dynamic Island Details:** Lens cutout, glowing emerald hardware status dot, `IoT Box` title, and active `COM3` chip.
   * **100% Transparent Background:** Zero webpage canvas — only the tiny floating pill exists on your screen!
   * **Quick Controls:** Click anywhere on the pill or click **`⤢`** to maximize; click **`✕`** to close.
2. **Translucent Glass HUD with Tabs (Maximized Mode • 980px × 600px):**
   * Maximizes into a sleek, compact **translucent frosted acrylic card** (`rgba(16, 16, 22, 0.88)`):
     * **Movable when Maximized:** Click and drag the top grab handle or header bar to move the maximized HUD across your screen.
     * **Translucent Tabs Design:**
       * **Tab 1 — 📡 4G Cellular & Soundbox:** CSQ signal meter, carrier badge (Airtel/Jio), SIM state tile, 16-step test suite (`test`), 4G speed benchmark (`speed`), 3-mode SIM solver (`sim`), ping (`net`), 2.2s PWRKEY pulse (`pwr`), audio payment chime test (`play`), 1kHz feedback chirp (`beep`), volume controls (`vol 90`, `vol 50`), and pop-free amplifier mute/unmute (`mute`, `unmute`).
       * **Tab 2 — 🔌 Live Serial Stream:** Timestamped serial terminal with colored ANSI logs (green `PASS`, red `FAIL`, orange `WARN`), autoscroll toggle, export to `.log`, command history navigation (Up/Down arrow keys), and interactive AT command bar.
       * **Tab 3 — ⚙️ Firmware Config & Compiler:** Fast editor for `include/pinout.h`, `include/config.h`, or `src/main.cpp` with `Ctrl+S` instant save, live PlatformIO incremental build output tab (compiles in **2 to 3 seconds**), one-click upload with automatic port suspension (eliminating `Access is denied` errors), hardware reset toggle (`DTR/RTS`), and port unlocking tool (`🔓 Unlock`).
   * Press <kbd>Esc</kbd> or click **`⤡ Minimize`** to collapse back into the tiny 240px island pill.
   * Click **`✕`** to close.

### ⌨️ Global Keyboard Shortcuts:
* `Ctrl + B`: Fast incremental build (2–3 seconds).
* `Ctrl + U`: Flash ESP32 over USB.
* `Ctrl + S`: Save active configuration file (`pinout.h` / `config.h`).
* `Escape`: Minimize back into Dynamic Island pill.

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
