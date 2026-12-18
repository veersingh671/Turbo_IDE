# Turbo IDE

**Build Hardware. Forge Reality.**

**Turbo IDE** is an all-in-one, lightweight desktop app for building, flashing, monitoring, and debugging microcontroller firmware (**ESP32, Arduino, STM32, Raspberry Pi Pico / RP2040, and AVR**) — without juggling five separate tools.

[![Download Beta](https://img.shields.io/badge/download-v1.0.0--beta.1-7c3aed?style=flat-square)](https://github.com/veersingh671/Turbo_IDE/releases/tag/v1.0.0-beta.1)
[![Platform](https://img.shields.io/badge/platform-Windows%20x64-fbbf24?style=flat-square)](#get-started-in-60-seconds)
[![License: GPL v3](https://img.shields.io/badge/license-GPL--3.0-34d399?style=flat-square)](LICENSE)
[![Tests](https://img.shields.io/badge/tests-21%2F21%20passing-34d399?style=flat-square)](#for-developers--testers)

![Turbo IDE Welcome Page](docs/images/turbo-welcome.png)

---

## What Is Turbo IDE?

Think of **Turbo IDE** as a complete hardware cockpit on your PC. Whether you are flashing your first blinking LED on an Arduino Uno, building an IoT sensor node on an ESP32, or inspecting dual-core FreeRTOS tasks, Turbo IDE gives you everything in one clean OLED dark workspace:

- A **modern code editor** (powered by the same editor core & syntax colors as VS Code)
- A **real built-in Windows Terminal** (`PowerShell`, `CMD`, `Git Bash`, `WSL`)
- A **one-click Verify & Upload pipeline** with incremental Ninja builds
- A **live Serial Monitor & Real-Time Waveform Plotter**
- A **Board Manager, Library Manager, Arduino `.ino` Converter, Debugger, and GitHub Sync**

---

## What Is It For?

Use Turbo IDE whenever you are creating or maintaining hardware firmware:

- **IoT & Smart Home Projects:** Write Wi-Fi/MQTT firmware for ESP32/ESP32-S3/ESP32-C3, track live heap/voltage logs, and plot sensor curves in real time.
- **Robotics & Embedded Systems:** Organize clean C++ headers (`src/` & `include/`), manage FreeRTOS dual-core tasks, and step through hardware breakpoints with GDB/OpenOCD.
- **Upgrading Legacy Arduino Sketches:** Automatically convert single-file `.ino` sketches into multi-file C++ projects with libraries preserved — with automatic backup/restore if you ever want to revert.
- **Student Labs & Fast Prototyping:** Pick your board, plug in USB, detect the COM port automatically, and flash in seconds.

---

## Why Use Turbo IDE? (Why It Matters)

Traditional embedded workflows force makers and engineers to waste time stitching tools together:

| Everyday Problem | How Turbo IDE Solves It |
|---|---|
| **Slow compiles & scattered windows** (code in one app, terminal in another, plotter in a third) | Everything lives inside one fast window, with **incremental Ninja compilation** (`TurboEngine`) for faster rebuilds. |
| **Cluttered UI that strains your eyes** | Ultra-dark **Void Amethyst** OLED canvas (`#000000` / `#030305`) paired with familiar **VS Code Dark+** code syntax, `Cascadia Code` ligatures, and `Segoe UI Variable` fonts. |
| **Confusion on first launch** | Every fresh installation opens cleanly on the **Welcome Page** — no random leftover folders — ready for **New Project**, **Open Folder**, or **Import `.ino`**. |
| **Broken `.ino` sketches when moving to pro workflows** | Built-in **Arduino `.ino` Transpiler** extracts prototypes, respects `#ifdef` guards, generates `platformio.ini`, and keeps backup copies. |
| **Complex CLI flags to compile or flash** | Simple **`turbo`** terminal commands (`turbo`, `turbo build`, `turbo upload COM5`, `turbo ports`, `turbo monitor`) work from any Windows shell. |

---

## Inside the App (Interface Tour)

### 1. Clean Welcome Page — Start in One Click
Every new install launches straight into the **Hardware Command Deck**, giving beginners and pros immediate access to **New Project**, **Open Folder**, **Import `.ino`**, live target board / COM link cards, and clickable `turbo` CLI shortcuts.

![Turbo IDE Welcome Hub](docs/images/turbo-welcome.png)

---

### 2. Code Editor + Real Windows Terminal Side by Side
Write firmware with familiar **VS Code Dark+** colors, ligature operators (`>=`, `!=`, `->`), clickable file breadcrumbs, and live error/warning highlighting — right above a genuine interactive **Windows PowerShell (`ConPTY`)** terminal.

![Turbo IDE Code Editor and Windows Terminal](docs/images/turbo-workbench.png)

---

### 3. Board Manager, Port Selector & Adjustable Sidebar
Select from ESP32, ESP32-S3, ESP32-C3, Arduino Uno/Nano/Mega, Raspberry Pi Pico (RP2040), or STM32 BluePill presets, pick your COM port, convert `.ino` sketches, and resize or minimize the sidebar effortlessly using the edge arrow handle (`‹` / `›`).

![Turbo IDE Board Manager and Workspace Controls](docs/images/turbo-boards-view.png)

---

## Key Features at a Glance

- **Clean Workbench & 9 Built-In Themes:** Default **Void Amethyst** OLED dark mode plus 8 additional themes (`Coastal Light`, `Forest`, `Monokai`, `Darcula`, `Solarized`, `Nord`, `Midnight`, `Abyss Ocean`).
- **Simple `turbo` Shortcut Command:** Open any folder directly from your terminal (`turbo` or `turbo .`), build (`turbo build`), flash (`turbo upload COM5`), list ports (`turbo ports`), or monitor serial output (`turbo monitor`).
- **Smart Hardware Tools:** Live COM port auto-discovery, configurable baud rates & DTR/RTS hardware reset, real-time `uPlot` Serial Plotter, FreeRTOS Dual-Core Studio, and Local/ZIP/Git Library Manager.
- **Built-In Git & GitHub Sync:** Connect your project to any repository simply by pasting a GitHub link (`Git -> Connect to GitHub Link...` or Source Control `Ctrl+Shift+G`), clone projects directly, switch branches, commit, and push.

---

## Get Started in 60 Seconds

### For Users (Windows Installer)
1. Download **`Turbo.IDE.Setup.1.0.0.exe`** from the [**Latest Release (`v1.0.0-beta.1`)**](https://github.com/veersingh671/Turbo_IDE/releases/tag/v1.0.0-beta.1).
2. Double-click the installer and follow the quick setup wizard.
3. Launch **Turbo IDE** from your Start Menu or Desktop shortcut and click **New Project** (or **Import `.ino`**).

### Using the `turbo` Terminal Command
Once `Turbo_IDE\bin` is in your Windows `Path`, you can run simple commands from anywhere:

```powershell
turbo                   # Launch Turbo IDE in the current folder
turbo D:\MyProject      # Open a specific firmware project in Turbo IDE
turbo build             # Compile the active project
turbo upload COM5       # Flash firmware to COM5
turbo run COM5          # Compile + flash in one command
turbo ports             # List connected USB & COM ports
turbo monitor COM5      # View live serial output in terminal
```

---

## For Developers & Testers

Requirements: **Windows 10/11**, **Node.js & npm**, **Git**, and **PlatformIO Core** (for hardware builds).

```powershell
git clone https://github.com/veersingh671/Turbo_IDE.git
cd Turbo_IDE\ide
npm install
npm run build
npm test
```

- Run in development mode from the repo root: `.\ide.ps1`
- Automated suite (`node --test electron/*.test.cjs`): **21/21 unit tests passing** ([`betaReadiness.test.cjs`](ide/electron/betaReadiness.test.cjs), [`terminalService.test.cjs`](ide/electron/terminalService.test.cjs)).
- Roadmap & deep architecture docs live in [`ARCHITECTURE.md`](ARCHITECTURE.md), [`docs/BUILD_ENGINE_GUIDE.md`](docs/BUILD_ENGINE_GUIDE.md), [`docs/MICRO_IDE_GUIDE.md`](docs/MICRO_IDE_GUIDE.md), [`docs/RTOS_DUAL_CORE_GUIDE.md`](docs/RTOS_DUAL_CORE_GUIDE.md), and [`docs/GITHUB_AUTOMATION.md`](docs/GITHUB_AUTOMATION.md).

---

## Open-Source Credits & Acknowledgments

Turbo IDE is made possible by these open-source projects and hardware communities:

### Application, Editor & Interface
- **[Electron](https://www.electronjs.org/)** & **[electron-builder](https://www.electron.build/)** — Cross-platform desktop shell and Windows NSIS installer packaging
- **[React](https://react.dev/)**, **[TypeScript](https://www.typescriptlang.org/)**, and **[Vite](https://vitejs.dev/)** — Component UI, type safety, and production bundling
- **[Monaco Editor](https://microsoft.github.io/monaco-editor/)** (`monaco-editor`, `@monaco-editor/react`) — Code editing, syntax highlighting, and inline error markers
- **[xterm.js](https://xtermjs.org/)** (`@xterm/xterm`, `@xterm/addon-fit`) & **[node-pty](https://github.com/microsoft/node-pty)** — Real interactive ConPTY Windows terminal emulation
- **[uPlot](https://github.com/leeoniya/uPlot)** — High-speed real-time serial waveform plotting
- **[Zustand](https://zustand-demo.pmnd.rs/)** — Fast, minimal state management
- **[react-resizable-panels](https://github.com/bvaughn/react-resizable-panels)** — Flexible split panes and sidebar resizing
- **[Lucide Icons](https://lucide.dev/)** & **[Simple Icons](https://simpleicons.org/)** — Clean UI icons and file-type badges

### Embedded Compilers, Flashers & Tooling
- **[PlatformIO Core](https://platformio.org/)** & **[Arduino](https://www.arduino.cc/)** — Embedded project ecosystem, frameworks, and board definitions
- **[Ninja](https://ninja-build.org/)** — Fast incremental build engine behind `TurboEngine`
- **[GNU GCC & GDB Toolchains](https://gcc.gnu.org/)** — Embedded C/C++ compilers and hardware debugging (`xtensa`, `riscv32`, `arm-none-eabi`, `avr`)
- **[OpenOCD](https://openocd.org/)** — On-chip SWD/JTAG debugging bridge
- **[esptool](https://github.com/espressif/esptool)** — Espressif bootloader firmware flashing utility
- **[Python](https://www.python.org/) & [pyserial](https://github.com/pyserial/pyserial)** — Serial port discovery and live device communication
- **[Git](https://git-scm.com/) & [GitHub CLI (`gh`)](https://cli.github.com/)** — Version control and repository automation

*(All third-party libraries and toolchains remain subject to their respective open-source licenses.)*

---

## License

Turbo IDE is open-source software released under the **GNU General Public License v3.0 (`GPL-3.0`)**. See [`LICENSE`](LICENSE) for full terms.
