# ⚡ IoT Micro IDE - Universal Microcontroller Studio & One-Click Environment Maker

A standalone, high-performance Windows Microcontroller IDE built specifically for rapid embedded firmware development, standalone `.ino` sketch support, live diagnostics, and flashing.

---

## ⚡ Universal One-Click Environment Maker (No Hardcoding)

You can now open **ANY standalone `.ino` file** or create a new sketch anywhere on your computer without needing manual PlatformIO setup:

1. **Open ANY `.ino` File:**
   - Click **File > Open .ino / Sketch File...** (<kbd>Ctrl + O</kbd>), or simply **drag-and-drop** any `.ino` file directly into the IDE!
2. **Select Target Board:**
   - Choose your board from the top **Board:** dropdown:
     - 🌟 **ESP32 Dev Module (WROOM-32)**
     - 🌟 **ESP32-S3 DevKit**
     - 🌟 **ESP32-C3 DevKit**
     - 🌟 **NodeMCU ESP-32S**
     - 🌟 **ESP8266 NodeMCU 1.0 (ESP-12E)**
     - 🌟 **Arduino Uno (ATmega328P)**
     - 🌟 **Arduino Nano (ATmega328P)**
     - 🌟 **Arduino Mega 2560**
     - 🌟 **Raspberry Pi Pico (RP2040)**
     - 🌟 **STM32 BluePill (F103C8)**
3. **One-Click Flash:**
   - Click **[➔ Upload]** (<kbd>Ctrl + U</kbd>) or **[✓ Verify]** (<kbd>Ctrl + B</kbd>).
   - If no `platformio.ini` exists, the IDE **automatically creates the optimized environment** behind the scenes with `src_dir = .` and immediately compiles and uploads your `.ino` sketch to your controller!

---

## 🚀 Quick Launch

You can launch the IDE instantly using any of these commands from the project root:

```cmd
ide
```
or in PowerShell:
```powershell
.\ide.ps1
```
*(Or double-click `ide.cmd` directly in Windows File Explorer)*

---

## 🖥️ Layout & Capabilities

### 1. 🎛️ Top Action Toolbar & Menu Bar
* **✓ Verify (`Ctrl + B`):** Triggers instant incremental build using `pio run -e <selected_env>`. Most builds finish in **2 to 3 seconds**.
* **➔ Upload (`Ctrl + U`):** Automatically pauses the Serial Monitor, flashes the microcontroller with `pio run -t upload`, and automatically resumes the Serial Monitor when flashing finishes. Eliminates `Access is denied` COM port locking errors!
* **🧹 Clean:** Clears compilation cache and object files (`pio run -t clean`).
* **Env Selector:** Dynamically parsed dropdown containing all targets from `platformio.ini` (`esp32dev`, `nodemcu-32s`, `esp32-s3`, `esp32-c3`, etc.).
* **Port Selector & Auto-Detection:** Automatically scans and highlights connected ESP32, CH340, CP210x, and FTDI devices. Background auto-scanner detects newly plugged USB devices every 3.5 seconds.
* **🔌 Connect / Disconnect:** One-click live serial connection toggle.
* **🔄 Reset ESP32:** Pulses DTR and RTS hardware control lines to reboot the ESP32 chip without touching physical PCB buttons.
* **💾 Save (`Ctrl + S`) & Save All (`Ctrl + Shift + S`):** Instant saving of active files.

---

### 2. 📁 Workspace File Explorer (Left Sidebar)
* Interactive tree view rooted at the project directory.
* Double-click any file (`.cpp`, `.h`, `.ino`, `.ini`, `.json`, `.md`) to open in a tab.
* **Right-Click Context Menu:**
  * 📄 **New File:** Creates a new file in the selected directory and opens it immediately.
  * 📁 **New Folder:** Creates a subfolder.
  * ✏️ **Rename:** Renames the selected file or directory.
  * 🗑️ **Delete:** Safely confirms and removes unwanted files.
  * 📂 **Reveal in File Explorer:** Opens Windows File Explorer highlighting the selected item.

---

### 3. 📝 Multi-Tab Code Editor (Center Area)
* Multi-document tabbed interface with dirty markers (`*` on unsaved files).
* Custom **C++ / Arduino / FreeRTOS Syntax Highlighter** with dark palette.
* Line numbering gutter and active line highlighting.
* Smart indentation: Preserves indentation on <kbd>Enter</kbd> and auto-indents after `{` or `:`.
* Tab key inserts 4 clean spaces.
* **Integrated Search Bar (`Ctrl + F`):**
  * Type in search term to see live match count.
  * <kbd>F3</kbd> / <kbd>Enter</kbd> jumps to Next Match (with wrap-around).
  * <kbd>Shift + F3</kbd> jumps to Previous Match.
  * <kbd>Escape</kbd> closes search bar and returns focus to editor.

---

### 4. 🧰 Multi-Tab Workstation Dock (Bottom Area)

#### 💻 Tab 1: Integrated Terminal
* Embedded interactive **PowerShell / CMD shell** initialized directly inside the project root.
* Automatically injects the PlatformIO Core virtual environment into the session's `PATH`.
* Full command history with <kbd>Up</kbd> and <kbd>Down</kbd> arrow key recall.
* One-click quick command chips:
  * `⚡ pio run`
  * `➔ pio upload`
  * `🧹 pio clean`
  * `🔌 pio devices`
  * `📦 git status`
  * `🧹 clear`
* Restart Shell & Clear buttons.

#### ⚡ Tab 2: Build & Flash Output
* Real-time streaming log of PlatformIO compiler and flasher.
* ANSI color conversion: Green for `SUCCESS`, Red for `FAILED` / compiler errors, Orange for warnings.
* Live timer displaying exact build execution duration in seconds.

#### 🔌 Tab 3: Serial Monitor
* Full-duplex serial console with selectable baud rates (9600 to 921600 baud).
* Timestamping toggle `[HH:MM:SS]`.
* Autoscroll toggle.
* Bidirectional send bar with configurable line endings (`\r\n`, `\n`, `\r`, None).
* One-click "Export Log" button to save serial output to a `.txt` file.

#### 📡 Tab 4: EC200U 4G LTE & Soundbox Hardware Diagnostics
* Direct macro action buttons tailored for Quectel EC200U cellular and soundbox hardware:
  * **📶 Signal Quality:** Sends `AT+CSQ` to inspect RSSI and bit error rate.
  * **💳 Check SIM:** Sends `AT+CPIN?` to verify SIM card readiness.
  * **🌐 Check Network:** Sends `AT+CREG?` to verify LTE cell registration.
  * **🏢 Operator:** Sends `AT+COPS?` to get carrier identity (Airtel, Jio, Vi).
  * **🚀 4G Data Attach:** Sends `AT+CGATT?` to verify LTE packet data.
  * **⚡ 2.2s PWRKEY Pulse:** Pulses cellular modem power key.
  * **🔊 Audio Chime:** Sends `play` to play soundbox chime.
  * **📢 Audio Beep:** Sends `beep` to verify 1kHz feedback tone.
  * **🔊 Volume Control:** Quick presets for `vol 90` and `vol 50`.
  * **🔇 Pop-Free Mute / Unmute:** Direct software amplifier mute toggles.
  * **🧪 16-Step Test Suite:** Runs automated end-to-end hardware validation.
  * **⚡ 4G Speed Benchmark:** Benchmarks active LTE throughput.

#### 📚 Tab 5: Built-in Library Manager (`Ctrl + Shift + L`)
* **Instant 1-Click Installation:** Browse popular embedded libraries categorized by **IoT & Data**, **IoT & Web**, **Displays**, **Sensors**, and **LEDs & Audio**.
* **Popular Embedded Catalog:** One-click install for `ArduinoJson`, `PubSubClient`, `ESPAsyncWebServer`, `Adafruit SSD1306 / GFX`, `TFT_eSPI`, `FastLED`, `Adafruit NeoPixel`, `DHT Sensor`, `DallasTemperature`, `TinyGPSPlus`, etc.
* **Search & Custom Install:** Type any library name, PlatformIO Library ID, or GitHub repository URL.
* **ZIP Library Importer:** Click **📁 Add ZIP Library...** to extract any downloaded library archive directly into your project's `lib/` directory.
* **Installed List & Safe Removal:** View all currently installed libraries in your project and remove unwanted ones with one click.

---

## ⌨️ Keyboard Shortcuts Reference

| Shortcut | Action |
| :--- | :--- |
| `Ctrl + B` | Verify / Compile Firmware |
| `Ctrl + U` | Upload / Flash to Microcontroller |
| `Ctrl + Shift + L` | Open Library Manager |
| `Ctrl + S` | Save Active Document |
| `Ctrl + Shift + S` | Save All Open Documents |
| `Ctrl + W` | Close Active Document Tab |
| `Ctrl + N` | Create New File in Workspace |
| `Ctrl + Shift + N` | Create Brand New Sketch |
| `Ctrl + O` | Open Existing .ino / Source File |
| `Ctrl + K` | Open Project / Sketch Folder |
| `Ctrl + F` | Open Integrated Search Bar |
| `F3` | Find Next Match |
| `Shift + F3` | Find Previous Match |
| `Escape` | Dismiss Search Bar / Focus Editor |
