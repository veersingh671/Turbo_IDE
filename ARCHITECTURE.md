# Turbo IDE (`IOT IDE`) — Repository Architecture & Language Map

This document maps the **full repository architecture**, showing a **tree graph** of every major folder and file along with **which programming/scripting language is used in each place and why**.

---

## 1. High-Level System Architecture

Turbo IDE is split into four cooperative layers:

1. **Desktop UI Layer (`ide/src/`)** — React + TypeScript workbench (Monaco editor, xterm.js terminal, uPlot serial plotter, Zustand state stores).
2. **Desktop Backend & CLI Layer (`ide/electron/`, `bin/`)** — Electron main process + Node.js CommonJS services handling filesystem operations, PTY shells, `.ino` transpilation, library management, and Ninja/PlatformIO orchestration.
3. **Hardware Bridge & Toolchain Layer (`ide/electron/serialWorker.py`, PlatformIO, Ninja)** — Python (`pyserial`, `esptool.py`, `pio.exe`) and `ninja.exe` / `xtensa-esp32-elf-g++` for serial I/O, incremental compilation, and flashing.
4. **Embedded Firmware Layer (`src/`, `include/`, `lib/`, `sketches/`)** — C/C++ (`gnu++17`) and Arduino `.ino` firmware running directly on ESP32 and other target microcontrollers.

```mermaid
flowchart TD
    subgraph UI["1. IDE Frontend (TypeScript / TSX / CSS)"]
        React["React 18 + Zustand Stores<br/>(ide/src/)"]
        Monaco["Monaco Editor & xterm.js & uPlot"]
        React --> Monaco
    end

    subgraph IPC["Electron IPC Bridge (Node.js CommonJS)"]
        Preload["window.ideBackend<br/>(ide/electron/preload.cjs)"]
    end

    subgraph Backend["2. Desktop Backend & CLI (Node.js .cjs)"]
        Main["Electron Main Process<br/>(ide/electron/main.cjs)"]
        Turbo["TurboEngine (Ninja Generator)<br/>(turboEngine.cjs)"]
        InoConv["Arduino .ino -> C++ Transpiler<br/>(inoConverter.cjs)"]
        LibSvc["Library Manager<br/>(libraryService.cjs)"]
        TermSvc["PTY Terminal (node-pty)<br/>(terminalService.cjs)"]
        SerSvc["Serial Manager<br/>(serialService.cjs)"]
        ToolSvc["Toolchain / Debug / USB Driver / GitHub CLI<br/>(toolchainService, debugService, usbDriverService, githubCliService, gitRemoteService)"]
        CLI["Turbo IDE CLI<br/>(bin/turbo-embed.cjs)"]
        Main --> Turbo & InoConv & LibSvc & TermSvc & SerSvc & ToolSvc
        CLI --> Turbo & InoConv & LibSvc
    end

    subgraph Tools["3. Build & Hardware Bridge (Python / Native Binaries)"]
        PySerial["serialWorker.py<br/>(Python + pyserial)"]
        Ninja["ninja.exe + xtensa-esp32-elf-g++<br/>(C++ Cross-Compiler)"]
        PIO["PlatformIO + esptool.py<br/>(Python)"]
    end

    subgraph Firmware["4. Target MCU Firmware (C++ / C / .ino)"]
        RootFW["Active Workspace Firmware<br/>(src/, include/, lib/)"]
        Sketches["Standalone Sketches<br/>(sketches/)"]
    end

    React <-->|IPC Invoke / Events| Preload
    Preload <--> Main
    SerSvc -->|Spawns stdin/stdout| PySerial
    Turbo -->|Generates .pio/turbo/build.ninja| Ninja
    Main -->|Fallback Build / Upload| PIO
    PySerial <-->|USB / UART COM Port| Firmware
    Ninja -->|Compiles firmware.bin| Firmware
    PIO -->|Compiles & Flashes| Firmware
```

---

## 2. Repository Tree Graph (Where Each Language Is Used)

```text
TURBO IDE/                                    # Repository Root
│
├── ide/                                      # Desktop IDE Application (Turbo IDE)
│   ├── index.html                            # [HTML]         SPA entry point for Vite/Electron renderer
│   ├── package.json                          # [JSON]         Node dependencies, Vite/TS scripts, Electron Builder config
│   ├── package-lock.json                     # [JSON]         Locked dependency tree
│   ├── tsconfig.json                         # [JSON]         TypeScript compiler configuration
│   ├── vite.config.js                        # [JS]           Vite bundler & dev server config
│   │
│   ├── build/                                # [Assets]       Packaging assets
│   │   ├── icon.ico                          # [Binary]       Windows application icon
│   │   └── runtime/                          # [Runtime]      Bundled portable Python runtime (resources/runtime)
│   ├── public/
│   │   └── turbo-ide.svg                     # [SVG]          Vector logo
│   ├── scripts/
│   │   ├── ensure-python-runtime.cjs         # [Node.js CJS]  Checks/bootstraps the Python runtime
│   │   └── launch-prototype.cjs              # [Node.js CJS]  Starts Vite dev server & launches Electron together
│   │
│   ├── electron/                             # Desktop Backend Process & Hardware Services
│   │   ├── main.cjs                          # [Node.js CJS]  Electron entry, BrowserWindow, all IPC handlers, PlatformIO calls
│   │   ├── appPaths.cjs                      # [Node.js CJS]  Dedicated Turbo IDE data root (workspace, libraries, toolchain)
│   │   ├── appPaths.test.cjs                 # [Node.js CJS]  Unit tests for dedicated data/library/toolchain path resolution
│   │   ├── preload.cjs                       # [Node.js CJS]  ContextBridge exposing window.ideBackend APIs to React
│   │   ├── turboEngine.cjs                   # [Node.js CJS]  Fast incremental Ninja build-graph generator & runner
│   │   ├── inoConverter.cjs                  # [Node.js CJS]  Transpiles .ino sketches -> C++ src/main.cpp + platformio.ini
│   │   ├── inoConverter.test.cjs             # [Node.js CJS]  Unit tests (node --test) for .ino transpiler
│   │   ├── libraryService.cjs                # [Node.js CJS]  Catalog, install/uninstall, ZIP/Git library management
│   │   ├── terminalService.cjs               # [Node.js CJS]  Persistent PowerShell/CMD/Bash shells via node-pty (ConPTY)
│   │   ├── terminalService.test.cjs          # [Node.js CJS]  Terminal environment/capabilities & CLI parsing tests
│   │   ├── serialService.cjs                 # [Node.js CJS]  COM port discovery & serial lifecycle manager
│   │   ├── serialWorker.py                   # [Python]       pyserial worker reading/writing UART & handling DTR/RTS
│   │   ├── toolchainService.cjs              # [Node.js CJS]  PlatformIO/Python/compiler discovery & toolchain status
│   │   ├── debugService.cjs                  # [Node.js CJS]  GDB/OpenOCD probe orchestration & debug sessions
│   │   ├── debugService.test.cjs             # [Node.js CJS]  Unit tests for debug probe/config helpers
│   │   ├── usbDriverService.cjs              # [Node.js CJS]  USB device detection & driver-install guidance
│   │   ├── githubCliService.cjs              # [Node.js CJS]  GitHub CLI discovery, auth & repository automation
│   │   ├── gitRemoteService.cjs              # [Node.js CJS]  Remote connect/disconnect & primary-remote resolution
│   │   └── betaReadiness.test.cjs            # [Node.js CJS]  Cross-service regression tests (serial, engine, etc.)
│   │
│   ├── src/                                  # IDE Frontend (VS Code-style Workbench)
│   │   ├── main.tsx                          # [TypeScript/TSX] React root mount & global CSS import
│   │   ├── vite-env.d.ts                     # [TypeScript]     Vite client type declarations
│   │   ├── app/                              # [TypeScript/TSX] App shell (App.tsx, AppProviders.tsx)
│   │   ├── components/                       # [TypeScript/TSX] UI panels & widgets:
│   │   │   ├── workbench/                    #   TitleBar, ActivityBar, SideBar, EditorArea, BottomPanel, StatusBar, Workbench
│   │   │   ├── editor/                       #   Monaco CodeEditor, EditorTabs, EditorTab, WelcomeView, monacoSetup
│   │   │   ├── explorer/                     #   Explorer, FileTreeItem, FolderIcon, ExplorerContextMenu, SearchView, GitView, SketchOverview, SketchSection, FileLanguageIcon
│   │   │   ├── panels/                       #   BuildMonitor, SerialMonitor, SerialPlotter, TerminalPanel, ProblemsPanel, OutputPanel, DebugConsole
│   │   │   ├── boards/                       #   BoardManager, DeviceView, DebugView
│   │   │   ├── libraries/ & rtos/            #   LibraryManager, RTOSStudio
│   │   │   ├── dialogs/                      #   InoConverterDialog, NewProjectDialog, ConfigureUploadDialog, EnvironmentSetupDialog, GitHubConnectDialog, SettingsModal, AboutDialog
│   │   │   ├── menus/                        #   CommandPalette, DropdownMenu
│   │   │   ├── accounts/ & extensions/       #   AccountsView, ExtensionManager
│   │   │   ├── startup/                      #   StartupScreen
│   │   │   ├── common/                       #   Button, IconButton, BrandLogo, SidebarViewHeader
│   │   │   └── notifications/                #   ToastContainer
│   │   ├── stores/                           # [TypeScript]   Zustand state stores (account, app, debug, device, editor, git, panel, project, rtos, settings, toolchain)
│   │   ├── services/                         # [TypeScript]   Frontend wrappers over window.ideBackend (platformio, git, commands, firmware debug, notifications)
│   │   ├── hooks/                            # [TypeScript]   Custom React hooks (useAutoScroll, useEditor, usePanel, useTheme, useWorkbench)
│   │   ├── types/                            # [TypeScript]   Shared interfaces (debug, device, editor, git, project, rtos, workbench)
│   │   ├── constants/                        # [TypeScript]   ESP32 tool/baud options (esp32Tools.ts)
│   │   ├── utils/                            # [TypeScript]   Build error explainer & file-to-language icon mapping
│   │   ├── styles/                           # [CSS]          Global layout, typography, and animation stylesheets
│   │   └── themes/                           # [CSS + TS]     Dark, Light, Darcula & extra/token CSS plus themeRegistry.ts, fontRegistry.ts
│   │
│   └── release/                              # [Binary/NSIS]  Packaged Windows desktop app artifacts
│
├── bin/                                      # CLI Tooling & Command Wrappers
│   ├── turbo-embed.cjs                       # [Node.js CJS]  Turbo IDE CLI (build, upload, convert, lib, boards, clean)
│   ├── aether.cjs                            # [Node.js CJS]  Aether helper CLI
│   ├── turbo                                   # [Shell]        POSIX launcher for the Turbo CLI
│   └── *.cmd / *.ps1                         # [Batch / PS1]  Windows launchers (aether, aetherforge, turbo, turbo-embed, agy, claude, copilot, etc.)
│
├── src/                                      # Root PlatformIO Project (Active Workspace Firmware)
│   └── main.cpp                              # [C++ (Arduino)] Active firmware entry point
├── include/                                  # [C/C++ Headers] Project configuration header (`project_config.h`)
├── lib/                                      # [C/C++ Libraries] Local embedded libraries (Bounce2, Firebase ESP32 Client, mpu6050, WiFiManager)
├── platformio.ini                            # [INI]          PlatformIO target config (espressif32 / esp32dev / gnu++17)
│
├── sketches/                                 # Sample Sketches & Transpiled Projects
│   ├── esp32lighter.ino                      # [Arduino .ino] Standalone ESP32 sketch
│   └── esp32lighter_project/                 # [INI + C++]    Converted PlatformIO project (platformio.ini, src/main.cpp, include/project_config.h)
│
├── docs/                                     # Project & Tooling Documentation
│   ├── BUILD_ENGINE_GUIDE.md                 # [Markdown]     TurboEngine (Node+Ninja) vs. Rust/C++ daemon design
│   ├── frontend.md                           # [Markdown]     VS Code-style workbench UI & design-token spec
│   ├── MICRO_IDE_GUIDE.md                    # [Markdown]     IDE capability specification
│   ├── RTOS_DUAL_CORE_GUIDE.md               # [Markdown]     ESP32 dual-core RTOS task design
│   ├── GITHUB_AUTOMATION.md                  # [Markdown]     GitHub CLI/script automation guide
│   └── images/                               # [PNG]          Screenshots (turbo-welcome, turbo-workbench, turbo-boards-view)
│
├── *.cmd / *.ps1 (Root)                      # [Batch / PS1]  Root convenience scripts (ide, pio, turbo, turbo-embed, git-automation)
├── .pio/                                     # [Build Cache]  PlatformIO toolchains/artifacts & Ninja build cache
├── LICENSE                                   # [Text]         Project license
└── README.md / ARCHITECTURE.md               # [Markdown]     Project overview & repository architecture map
```

---

## 3. Dedicated Application Storage (Install Isolation)

Turbo IDE resolves one app-owned data root via `ide/electron/appPaths.cjs` and initializes it on startup before workspace state is loaded:

- Windows: `%LOCALAPPDATA%\Turbo IDE`
- macOS: `~/Library/Application Support/Turbo IDE`
- Linux: `$XDG_DATA_HOME/Turbo IDE` (fallback `~/.local/share/Turbo IDE`)
- Override (portable/tests): `TURBO_IDE_DATA_DIR`

Layout under the data root:

```text
<dataRoot>/
├── workspace/   # default projects root
├── libraries/   # managed libraries installed by Turbo IDE (ZIP, Git, registry)
├── toolchain/   # PLATFORMIO_CORE_DIR: isolated PlatformIO venv, packages, platforms, cache
└── workspace.json (plus Electron userData state)
```

The installed app never writes libraries beside the executable, never scans or deletes Arduino IDE folders, and pins `PLATFORMIO_CORE_DIR` for every child process and terminal so PlatformIO packages stay isolated from other applications.

---

## 4. Language-by-Language Summary (What Each Language Does)

| Language | Primary Role in This Project | Key Locations |
|---|---|---|
| **TypeScript / TSX** | Builds the **desktop IDE frontend UI**, state management (Zustand), editor/terminal/plotter bindings, and typed IPC service layer. | `ide/src/**/*.ts`, `ide/src/**/*.tsx` |
| **JavaScript (Node.js `.cjs`)** | Runs the **Electron desktop backend**, spawns external compilers/tools, generates `build.ninja` files, transpiles `.ino` to C++, manages PTY terminals, and powers the CLI. | `ide/electron/*.cjs`, `bin/turbo-embed.cjs`, `ide/scripts/launch-prototype.cjs` |
| **C++ / C (`.cpp`, `.h`)** | Runs **on target microcontrollers**: sensor drivers, RTOS coordination, and embedded libraries. | `src/`, `include/`, `lib/` |
| **Arduino Sketch (`.ino`)** | **Hardware sketches** and single-file Arduino projects that can be flashed or transpiled into multi-file PlatformIO C++ projects via `inoConverter.cjs`. | `sketches/*.ino` |
| **Python (`.py`)** | Bridges **USB/UART serial ports** (`serialWorker.py` via `pyserial`) and executes PlatformIO (`pio`) and ESP32 flashing (`esptool.py`) under the hood. | `ide/electron/serialWorker.py`, dedicated `<dataRoot>/toolchain/penv` |
| **CSS / HTML / SVG** | Defines the **VS Code-inspired workbench layout**, animations, multi-theme CSS variables (`dark`, `light`, `darcula`), and SVG branding assets. | `ide/src/styles/`, `ide/src/themes/`, `ide/index.html`, `ide/public/` |
| **PowerShell (`.ps1`) & Batch (`.cmd`)** | **Windows developer automation** for one-command IDE startup (`ide.cmd`), PlatformIO shortcuts (`pio.cmd`), CLI wrappers (`bin/`), and Git automation. | Root `*.cmd`/`*.ps1`, `bin/*.cmd`/`*.ps1` |
| **INI / JSON / Ninja** | **Declarative configuration & build manifests**: MCU target & flags (`platformio.ini`), npm/Electron packaging (`package.json`), and Ninja incremental build state. | `platformio.ini`, `ide/package.json`, `.pio/turbo/` |
| **Markdown (`.md`)** | **Technical documentation** covering overall architecture, firmware drivers, UI design tokens, build engine benchmarks, pinouts, and RTOS guides. | `README.md`, `ARCHITECTURE.md`, `docs/*.md` |

---

## 5. Key Runtime Workflows (How the Languages Connect)

1. **Launching the IDE (`ide.cmd` / `ide.ps1`)**
   - `Batch / PowerShell` $\rightarrow$ runs `node ide/scripts/launch-prototype.cjs`
   - `Node.js` starts the `Vite` dev server (serving `TypeScript/React` UI) and spawns `Electron` (`ide/electron/main.cjs`).
2. **Building Firmware (`TurboEngine` or `PlatformIO`)**
   - `React/TS` calls `window.ideBackend.buildProject()` via `preload.cjs` IPC.
   - `Node.js` (`turboEngine.cjs`) scans `C++/C` files in `src/` and `lib/`, writes `.pio/turbo/build.ninja`, and invokes `ninja.exe` + `xtensa-esp32-elf-g++` + `esptool.py` (`Python`) to produce `firmware.bin`, streaming progress back to the React `BuildMonitor`.
3. **Serial Monitor & Plotter**
   - `React/TS` (`SerialMonitor.tsx` / `SerialPlotter.tsx`) calls `window.ideBackend.connectSerial()`.
   - `Node.js` (`serialService.cjs`) spawns `serialWorker.py` (`Python` + `pyserial`), which reads/writes the COM port connected to the `C++` serial console on the ESP32 (`115200 baud`).
4. **Converting `.ino` Sketches**
   - `React/TS` (`InoConverterDialog.tsx`) invokes `inoConverter.cjs` (`Node.js`), which parses the `.ino` sketch, extracts forward declarations, writes `src/main.cpp` (`C++`), and generates `platformio.ini` (`INI`).
