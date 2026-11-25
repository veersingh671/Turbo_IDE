# CircuitForge

**CircuitForge** is a lightweight, high-performance desktop workstation for designing, building, debugging, flashing, and monitoring embedded systems across multiple microcontroller families.

**Tagline:** *Build Hardware. Forge Reality.*

The name represents the complete engineering flow: transforming electrical circuits, firmware, and system ideas into working embedded products.

The repository contains:

- ESP32 firmware for an IoT soundbox
- A React + TypeScript + Electron desktop prototype
- A PlatformIO-compatible build workflow
- An experimental incremental Ninja build engine
- Board, library, serial, terminal, Git, and firmware tools
- Architecture and hardware documentation

The project is being developed as a universal all-in-one embedded engineering platform rather than as an ESP32-only application.

---

## Platform Vision

Most embedded tools solve only part of the workflow. This project aims to combine the complete workflow in one environment:

```text
Board selection
     |
     v
Project and environment creation
     |
     v
Source editor and embedded libraries
     |
     v
Fast build and static diagnostics
     |
     v
Flash and hardware reset
     |
     v
Serial, RTOS, register, and sensor analysis
     |
     v
Test, package, document, and deploy
```

The target engineering experience is:

- Open a sketch or complete project
- Select a board and framework
- Build with a fast local engine
- Flash to one or more supported devices
- Debug and observe the running hardware
- Import, export, share, and reproduce the environment

---

## Current Project Status

| Area | Current status |
|---|---|
| ESP32 IoT firmware | Implemented |
| PlatformIO project configuration | Implemented |
| Electron desktop shell | Implemented |
| Tauri native shell | Planned |
| Rust build core | Planned |
| React/TypeScript workbench | Implemented |
| Monaco-based source editor | Implemented |
| Language-specific Explorer icons | Implemented |
| Integrated terminal | Implemented |
| Serial monitor | Implemented |
| Arduino `.ino` conversion | Implemented |
| Board presets | Prototype/partially implemented |
| Local library manager | Implemented |
| Git integration | Implemented |
| PlatformIO build/upload integration | Implemented |
| Incremental Turbo/Ninja engine | Experimental and currently ESP32-focused |
| Generic all-MCU build engine | Planned |
| On-chip hardware debugger | Planned |
| RTOS thread visualization | Planned |
| Remote and cloud build service | Planned |
| VS Code and web frontends | Planned |

Electron is the current development prototype. The target distribution will use Tauri 2 with a Rust core so the application can remain small, fast, cross-platform, and independent of the IDE interface.

Some UI labels describe planned or prototype capabilities. Features marked **planned** should not be assumed to work until their implementation and tests are documented.

---

## IoT Box Firmware

The current reference firmware targets a custom ESP32-WROOM-32 soundbox.

### Reference Hardware

| Component | Purpose |
|---|---|
| ESP32-WROOM-32 | Dual-core application MCU |
| Quectel EC200U | LTE Cat 1 cellular modem |
| PCM5102 | I2S audio DAC |
| TPA3116D2 | Stereo amplifier |
| WS2812B or discrete RGB LED | Status indication |
| Push buttons | Local controls |

### Firmware Responsibilities

- Cellular modem initialization and diagnostic commands
- SIM detection and network management
- I2S audio output and volume control
- RGB status indication
- Button debouncing and action handling
- A 115200 baud interactive serial CLI
- Modular application, core, and hardware-driver layers

Default ESP32 configuration is in [`platformio.ini`](platformio.ini). Hardware GPIO assignments are in [`include/pinout.h`](include/pinout.h).

### Firmware Structure

```text
include/
  config.h
  pinout.h
  project_config.h

src/
  main.cpp
  app_main.cpp/.h
  core/
    app_state.cpp/.h
    cli_console.cpp/.h
  drivers/
    modem_ec200u.cpp/.h
    audio_pcm5102.cpp/.h
    button_manager.cpp/.h
    rgb_led.cpp/.h
    bluetooth_manager.cpp/.h
    wifi_manager.cpp/.h
```

The design separates hardware drivers from application state and serial diagnostics so that drivers can be reused or replaced independently.

---

## IDE Features

### Implemented Desktop Workbench

- VS Code-style title bar, activity bar, sidebar, editor, and bottom panels
- Monaco source editing
- Language-brand file icons for common firmware, programming, and configuration files
- Tabs and unsaved-file state
- File explorer
- Search view
- Integrated PowerShell/CMD/bash terminal
- Build output and problem panels
- Serial monitor and plotter components
- Board configuration UI
- Library manager
- Git status and operation UI
- GitHub account integration
- Arduino `.ino` to PlatformIO project conversion
- Project and standalone-file opening
- Theme and settings support
- VS Code-inspired Dark Modern palette with Segoe UI interface text and Consolas code font

### Planned All-in-One Engineering Features

| Category | Capability |
|---|---|
| Projects | Arduino, PlatformIO, ESP-IDF, STM32Cube, Zephyr, Make, CMake, and vendor project import |
| Board setup | Automatic board detection, MCU profile selection, framework setup, pin mapping, and environment creation |
| Editing | Language servers, embedded C/C++, Rust, Python, headers, assembly, linker scripts, and generated code |
| Building | Incremental Ninja builds, Rust-managed cache, PCH, framework archives, and reproducible build profiles |
| Libraries | Offline package cache, registry search, Git/ZIP imports, version locking, and dependency resolution |
| Flashing | Universal flash profiles, board reset, bootloader recovery, drag-and-drop images, and multi-device queues |
| Debugging | GDB, OpenOCD, pyOCD, vendor probes, breakpoints, registers, memory, disassembly, and core dumps |
| RTOS | FreeRTOS, Zephyr, and vendor RTOS thread, stack, queue, semaphore, and timing views |
| Analysis | Serial plotting, waveform capture, power profiling, memory maps, ELF statistics, and binary comparison |
| Hardware | Pin conflict detection, peripheral clock and DMA maps, schematic metadata, and board reset control |
| Collaboration | Git, GitHub, pull requests, build sharing, issue linking, and environment lock files |
| Automation | CLI, CI/CD, remote build agents, scripts, test runners, package signing, and firmware deployment |
| AI assistance | MCU-aware code completion, peripheral APIs, pin constraints, compiler explanation, and documentation search |
| Distribution | Windows, macOS, Linux, ARM Linux, portable CLI, browser IDE, and VS Code integration |

### Build and Flash

The main build path uses the PlatformIO package environment installed under the user's PlatformIO profile.

The experimental Turbo engine uses:

- PlatformIO environment metadata
- Ninja for parallel compilation
- Cached framework archives
- Incremental object compilation
- Project and library source scanning
- ESP32-specific linking and image generation

The standard PlatformIO build remains the compatibility and fallback path.

### Serial and Hardware

- Serial-port discovery
- Configurable baud rate
- Bidirectional serial communication
- Line-ending options
- Build/serial-port conflict handling
- DTR/RTS hardware reset support in applicable drivers

---

## Architecture

### Current Prototype Architecture

```mermaid
flowchart TB
    subgraph Renderer["Electron Renderer"]
        React["React 18 UI"]
        Monaco["Monaco Editor"]
        Xterm["Xterm Terminal"]
        Stores["Zustand State"]
    end

    subgraph Bridge["Secure Electron Bridge"]
        Preload["preload.cjs"]
    end

    subgraph Main["Electron Main Process"]
        IPC["IPC and Workspace Services"]
        PIO["PlatformIO Service"]
        Turbo["Turbo/Ninja Engine"]
        Serial["Serial Service"]
        Terminal["Terminal Service"]
        Library["Library Service"]
        Git["Git Service"]
        Ino["Arduino Converter"]
    end

    subgraph External["Host and Hardware"]
        Toolchains["GCC and MCU Toolchains"]
        Ninja["Ninja"]
        PlatformIO["PlatformIO Core"]
        Device["Microcontroller"]
    end

    React --> Preload
    Monaco --> Stores
    Xterm --> Preload
    Preload --> IPC
    IPC --> PIO
    IPC --> Turbo
    IPC --> Serial
    IPC --> Terminal
    IPC --> Library
    IPC --> Git
    IPC --> Ino
    PIO --> PlatformIO
    Turbo --> Ninja
    PlatformIO --> Toolchains
    Ninja --> Toolchains
    Toolchains --> Device
    Serial --> Device
```

### Target CircuitForge Architecture

```mermaid
flowchart TB
    subgraph Clients["User Interfaces"]
        Desktop["Tauri Desktop Application"]
        Web["Browser IDE"]
        VSCode["VS Code / Editor Extension"]
        CLI["CircuitForge CLI"]
    end

    subgraph Core["Rust CircuitForge Core"]
        API["Unified Embedded API"]
        Projects["Project Resolver"]
        Boards["Board and Pin Profiles"]
        Build["Build Graph and Cache"]
        Packages["Toolchain and Library Manager"]
        Flash["Flash and Bootloader Engine"]
        Debug["Debugger and Probe Manager"]
        Telemetry["Serial and Telemetry Service"]
    end

    subgraph Adapters["Backend Adapters"]
        PIO["PlatformIO"]
        Arduino["Arduino CLI"]
        ESP["ESP-IDF"]
        Cube["STM32Cube"]
        Zephyr["Zephyr"]
        Vendor["Vendor SDKs"]
        GDB["GDB / OpenOCD / pyOCD"]
    end

    subgraph Hardware["Hardware"]
        MCU["Microcontroller"]
        Probe["SWD / JTAG Probe"]
        SerialPort["Serial and USB"]
    end

    Desktop --> API
    Web --> API
    VSCode --> API
    CLI --> API

    API --> Projects
    API --> Boards
    API --> Build
    API --> Packages
    API --> Flash
    API --> Debug
    API --> Telemetry

    Build --> PIO
    Build --> Arduino
    Build --> ESP
    Build --> Cube
    Build --> Zephyr
    Build --> Vendor
    Flash --> PIO
    Flash --> Arduino
    Flash --> Vendor
    Debug --> GDB
    Telemetry --> SerialPort

    PIO --> MCU
    Arduino --> MCU
    ESP --> MCU
    Cube --> MCU
    Zephyr --> MCU
    Vendor --> MCU
    GDB --> Probe
    Probe --> MCU
    SerialPort --> MCU
```

The Rust core owns embedded behavior and platform operations. React handles presentation, while Monaco handles source editing. The same core is intended to serve desktop, CLI, browser, CI/CD, remote, and editor clients.

### Repository Structure

### Current Repository Layout

```text
IOT_BOX_FIRMWARE/
├── ide/
│   ├── src/
│   │   ├── app/                 React application composition
│   │   ├── components/          Workbench UI components
│   │   ├── hooks/               React integration hooks
│   │   ├── services/            Frontend-to-backend adapters
│   │   ├── stores/              Zustand application state
│   │   ├── types/               Shared TypeScript contracts
│   │   └── themes/              IDE themes
│   └── electron/
│       ├── main.cjs             IPC and desktop process
│       ├── preload.cjs          Context-isolated renderer bridge
│       ├── serialService.cjs    Serial-port communication
│       ├── terminalService.cjs  Interactive host terminal
│       ├── turboEngine.cjs      Experimental build engine
│       └── libraryService.cjs   Library operations
├── src/                         Active firmware sources
├── include/                     Firmware configuration
├── lib/                         Vendor libraries
├── sketches/                    Standalone sketch examples
├── docs/                        Technical documentation
├── platformio.ini               Active PlatformIO environment
└── bin/, ide.ps1, ide.cmd       Windows launch and utility scripts
```

### Target Product Layout

```text
circuitforge/
├── app/                         Tauri application and native commands
├── frontend/                    React, Monaco, Zustand, and themes
├── core/                        Rust build, project, and hardware engine
├── adapters/
│   ├── platformio/              PlatformIO compatibility adapter
│   ├── arduino/                 Arduino CLI adapter
│   ├── esp-idf/                 ESP-IDF adapter
│   ├── stm32cube/               STM32Cube and vendor adapter
│   ├── zephyr/                  Zephyr adapter
│   └── vendor/                  Vendor SDK and tool adapters
├── boards/                      MCU, board, pin, and debugger profiles
├── packages/                    Offline and online toolchain/package registry
├── debugger/                    GDB, OpenOCD, pyOCD, and probe adapters
├── protocols/                   IPC, JSON-RPC, CLI, and API schemas
├── clients/
│   ├── desktop/                 Tauri desktop shell
│   ├── cli/                     Headless build and flash CLI
│   ├── browser/                 Browser frontend
│   └── vscode/                  VS Code extension
├── tests/                       Unit and hardware integration tests
└── docs/                        Architecture and developer guides
```

---

## Universal MCU Architecture

The IDE should not embed ESP32-specific paths in its UI or build workflow. The target architecture uses board and toolchain adapters behind one common API.

```text
IDE Frontend
     |
     v
Unified Embedded API
     |
     +-- Project Adapter
     +-- Board Adapter
     +-- Toolchain Adapter
     +-- Build Adapter
     +-- Flash Adapter
     +-- Debug Adapter
     +-- Serial/Telemetry Adapter
```

### Common Project Model

Every project should provide the same normalized information:

- Project root
- Source directories
- Include directories
- Libraries
- Active board
- Environment/profile
- Framework
- Toolchain
- Compiler and linker flags
- Flash command
- Debug protocol
- Serial configuration
- Build artifacts

### Example Target Adapters

| MCU family | Typical framework/toolchain | Flash/debug |
|---|---|---|
| ESP32 / ESP8266 | Arduino, ESP-IDF, PlatformIO | esptool, JTAG |
| AVR | Arduino, AVR-GCC | AVRDUDE |
| STM32 | Arduino, STM32Cube, Zephyr | ST-LINK, OpenOCD |
| RP2040 | Arduino, Pico SDK | UF2, picotool, SWD |
| Nordic nRF | Arduino, nRF SDK, Zephyr | nrfjprog, OpenOCD |
| RISC-V | PlatformIO, vendor SDK | Vendor tools, OpenOCD |

New MCU families should require an adapter and board description, not changes to every IDE component.

---

## Custom Build Engine

The long-term build engine should outperform standard PlatformIO without replacing platform compatibility.

### Recommended Design

```text
IDE or CLI
     |
     v
Rust build daemon
  ├─ PlatformIO environment parser
  ├─ Board and toolchain resolver
  ├─ Dependency graph
  ├─ Source and object cache
  ├─ Framework archive cache
  ├─ PCH cache
  ├─ Ninja build graph
  ├─ Flash/upload adapters
  └─ Debug protocol adapters
```

### Performance Techniques

- Keep a resident daemon alive between builds
- Generate and reuse Ninja dependency graphs
- Cache objects using content hashes
- Precompile large framework headers
- Watch source and project files using OS-native events
- Discover compiler and framework metadata once
- Keep framework archives resident
- Execute toolchains directly instead of through repeated shell startup
- Stream diagnostics and build progress through IPC
- Fall back to `pio run` for unsupported build configurations

### Output Compatibility

The custom engine should preserve standard artifacts when possible:

```text
.pio/
  build/<environment>/firmware.elf
  build/<environment>/firmware.bin
  build/<environment>/firmware.hex
  build/<environment>/firmware.map
  turbo/build.ninja
  turbo_metadata.json
```

### Targeted Speed

The benchmark and target goals documented in [`docs/BUILD_ENGINE_GUIDE.md`](docs/BUILD_ENGINE_GUIDE.md) provide an engineering baseline. Final performance claims require reproducible benchmarks on the same machine, project, and toolchain.

---

## CircuitForge Independence

CircuitForge is not intended to remain an Electron-only application.

The target native shell is **Tauri 2**, with the embedded engine implemented in **Rust**. Tauri uses the platform web renderer while native operations run through a small Rust process, reducing memory and startup cost compared with Electron.

The build, board, and hardware backend must remain usable outside the desktop shell.

Long-term clients should include:

- Desktop workbench
- VS Code extension
- Browser IDE
- CLI
- CI/CD runner
- Remote build agent
- AI coding assistant
- Mobile or tablet monitor

All clients should communicate with the same embedded service API rather than duplicating firmware logic.

---

## Getting Started

### Requirements

- Windows 10 or Windows 11 for the current launcher and Electron shell
- Node.js and npm
- PlatformIO Core
- A supported board and USB cable
- Python only where required by the installed PlatformIO toolchain

Install the IDE dependencies:

```powershell
cd ide
npm install
```

Launch Electron in development mode:

```powershell
npm run dev
npm run dev:electron
```

Launch the prototype desktop application with one command from the repository root:

```powershell
.\ide.ps1
```

or:

```cmd
ide
```

The launcher starts the Vite development server, waits until it responds, then opens the Electron workbench with hot reload enabled. Closing the workbench also stops the server. No installer or manual second terminal is needed during prototyping.

Build the renderer:

```powershell
cd ide
npm run build
```

### Build the Current ESP32 Project

```powershell
pio run -e esp32dev
pio run -e esp32dev -t upload
pio device monitor -b 115200
```

---

## Arduino Sketch Conversion

The IDE can convert a standalone `.ino` sketch into a PlatformIO project or transpile it into the active workspace.

The converter is responsible for:

- Locating the selected sketch
- Extracting function prototypes
- Creating `src/main.cpp`
- Generating `platformio.ini`
- Selecting the target board environment
- Preserving an existing firmware backup when appropriate

---

## Serial CLI

Connect at **115200 baud** for the IoT Box firmware commands.

| Command | Purpose |
|---|---|
| `status` | Display firmware and modem health |
| `test` | Run hardware diagnostics |
| `speed` | Run a cellular throughput test |
| `sim` | Run SIM detection modes |
| `net` | Check network connectivity |
| `csq` | Read cellular signal quality |
| `ping` | Test network reachability |
| `apn <name>` | Select an APN |
| `pwr` | Pulse the modem power key |
| `play` | Play the payment alert chime |
| `vol <0-100>` | Set volume |
| `mute` / `unmute` | Control amplifier mute |
| `led <color>` | Test the status LED |
| `help` | List commands |

---

## Architecture Roadmap

### Phase 1: Stable Universal PlatformIO Integration

- Replace ESP32-only build handlers with environment-based commands
- Move board metadata into profiles
- Detect and validate serial ports dynamically
- Normalize build results and logs
- Add project and environment tests

### Phase 2: Generic Build Graph

- Abstract board, framework, toolchain, compiler, linker, and uploader adapters
- Keep PlatformIO Core as a compatibility backend
- Add source cache and object-cache databases
- Add incremental dependency tracking
- Add resident build service

### Phase 3: Tauri and Native Accelerated Engine

- Implement the Rust build and hardware core
- Create Tauri commands and secure IPC
- Move the React workbench into a Tauri shell
- Use OS-native file watching
- Generate Ninja graphs
- Cache precompiled headers
- Provide CLI and JSON-RPC APIs
- Add benchmark and cache diagnostics

### Phase 4: Hardware Intelligence

- Board and pin mapper
- Peripheral configuration editor
- Memory and partition map
- SWD/JTAG debugging
- RTOS thread and stack visualization
- Live serial plotting
- Register and breakpoint inspection

### Phase 5: Distribution and Ecosystem

- Reusable CLI
- VS Code extension
- Web IDE
- Cloud builds
- Community board database
- Signed toolchain and library packages
- CI/CD templates

---

## Documentation

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md): firmware architecture
- [`docs/MICRO_IDE_GUIDE.md`](docs/MICRO_IDE_GUIDE.md): IDE capabilities
- [`docs/BUILD_ENGINE_GUIDE.md`](docs/BUILD_ENGINE_GUIDE.md): Turbo build-engine design
- [`docs/HARDWARE_PINOUT_GUIDE.md`](docs/HARDWARE_PINOUT_GUIDE.md): hardware pinout
- [`docs/GITHUB_AUTOMATION.md`](docs/GITHUB_AUTOMATION.md): GitHub workflow automation
- [`docs/frontend.md`](docs/frontend.md): frontend implementation notes

---

## Contributing

Contributions should follow these principles:

1. Keep the IDE independent of one MCU or vendor.
2. Put board-specific behavior behind adapters and profiles.
3. Preserve PlatformIO project compatibility.
4. Separate UI state from process and hardware operations.
5. Keep build and upload operations observable and cancellable.
6. Add tests for project creation, board selection, build fallback, cache behavior, serial ports, and upload conflicts.
7. Document experimental features separately from verified behavior.

---

## License

Add a project license before distributing binaries or accepting external contributions.
