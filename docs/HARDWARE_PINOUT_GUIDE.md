# Hardware Wiring & PCB Design Guide

This document provides complete electrical schematics, pin mappings, and design considerations for creating the custom **ESP32-WROOM-32 IoT Box** motherboard.

---

## 1. Master GPIO Mapping Table

| Peripheral | Signal | ESP32 GPIO | Pin Type | Notes & PCB Requirements |
| :--- | :--- | :---: | :--- | :--- |
| **Quectel EC200U** | **RXD** | `GPIO 16` | Input (ESP32 U2RXD) | Connects to EC200U TXD (1.8V to 3.3V logic) |
| | **TXD** | `GPIO 17` | Output (ESP32 U2TXD)| Connects to EC200U RXD (Add series 1k resistor) |
| | **PWRKEY** | `GPIO 33` | Output | Drives base of NPN transistor (MBT3904) to pull PWRKEY to GND |
| | **RESET** | `GPIO 32` | Output (Optional) | Active LOW reset pulse (Optional, can leave floating) |
| | **STATUS** | `GPIO 35` | Input-Only | Reads EC200U STATUS pin (1.8V -> High when modem is awake) |
| **PCM5102 DAC** | **BCK** | `GPIO 26` | Output (I2S0 BCLK)| Bit clock to PCM5102 Pin 12 |
| | **LRCK / WS** | `GPIO 25` | Output (I2S0 WS) | Left/Right word select to PCM5102 Pin 11 |
| | **DATA / DIN** | `GPIO 22` | Output (I2S0 DOUT)| Audio serial data to PCM5102 Pin 14 |
| | **SCK** | `GND` | Hardware Strap | **Connect to GND** on PCB (enables internal PLL) |
| | **FMT** | `GND` | Hardware Strap | **Connect to GND** on PCB (selects I2S format) |
| | **XSMT** | `3.3V` / `GPIO 21` | Hardware Strap / Out | Connect to 3.3V or soft-mute pin |
| **TPA3116D2 Amp** | **MUTE / SD** | `GPIO 21` | Output | Hardware anti-pop mute/standby control |
| | **LIN / RIN** | `PCM5102 L/R` | Analog Audio In | AC-coupled via 1µF film/ceramic caps to PCM5102 L/R Out |
| **RGB LED** | **DATA (WS2812)** | `GPIO 4` | Output (800kHz) | Single data line with 330Ω series damping resistor |
| *(Discrete Alt)* | Red / Green / Blue | `GPIO 4, 18, 19` | PWM Outputs | If using 3-color discrete LED with current limit resistors |
| **Push Buttons** | **Vol Up (+)** | `GPIO 13` | Input (Pull-up) | Active LOW (Short to GND). Internal pull-up enabled |
| | **Vol Down (-)** | `GPIO 14` | Input (Pull-up) | Active LOW (Short to GND). Internal pull-up enabled |
| | **Play / Pause** | `GPIO 27` | Input (Pull-up) | Active LOW (Short to GND). Internal pull-up enabled |
| | **Function / Mode**| `GPIO 15` / `34` | Input | Active LOW. If using GPIO 34, add 10k external pull-up |

---

## 2. Peripheral Circuit Schematics & Notes

### A. Quectel EC200U (LTE Cat 1)
1. **Power Supply (VBAT)**:
   - The EC200U requires `3.4V – 4.3V` (Typical 3.8V).
   - During 4G burst transmission, peak current can reach **2.0 Amps**.
   - **Requirement**: Use a dedicated DC-DC buck converter (e.g., MP1584, SY8205, or LM2596) capable of delivering **at least 3A continuous**.
   - Place a **1000µF Low-ESR electrolytic capacitor** + **100µF tantalum** + **100nF ceramic** right next to the EC200U `VBAT` pins.
2. **PWRKEY Circuit**:
   - Do NOT connect ESP32 GPIO directly to EC200U PWRKEY (PWRKEY is pulled up internally to 1.8V).
   - Use an NPN transistor (e.g., MMBT3904 / 2N3904):
     - `Base`: ESP32 GPIO 33 through a 4.7kΩ resistor. Add a 10kΩ pull-down from base to GND.
     - `Collector`: EC200U `PWRKEY` pin.
     - `Emitter`: GND.
     - Pulsing GPIO 33 HIGH turns ON the transistor and pulls PWRKEY to GND.
3. **SIM Card Socket & USIM_DET**:
   - Place USIM decoupling caps (100nF, 33pF, 10pF) close to the SIM tray.
   - If using a SIM socket with a detection switch, route it to `USIM_DET`.
   - The firmware includes the automated **3-mode matrix (`solveSimDetection()`)** to handle both active-HIGH, active-LOW, and disabled switch configs.

---

### B. PCM5102 24-bit I2S DAC
The PCM5102 is a high-performance audio DAC with an integrated charge pump (eliminating the need for negative supply rails):
1. **Clock Setup**:
   - Tie **SCK** directly to **GND**. The PCM5102 will automatically detect the absence of a system clock and use its internal PLL to generate all necessary internal clocks from the I2S **BCK** line!
2. **Format Configuration**:
   - **FMT** -> GND (Standard I2S Philips)
   - **DEMP** -> GND (De-emphasis OFF)
   - **FLT** -> GND (Normal latency filter)
3. **Analog Audio Outputs**:
   - PCM5102 outputs line-level audio centered around 0V (ground referenced).
   - Feed `VOUTL` and `VOUTR` through a 1µF to 2.2µF non-polar DC blocking capacitor before feeding the inputs of TPA3116D2.

---

### C. TPA3116D2 Class-D Audio Power Amplifier
1. **Power Supply (PVDD)**:
   - Supply voltage: `12V – 24V DC`. At 24V into 4Ω, the amp can deliver up to 2x 50W.
   - For a desktop IoT Box, a **12V 3A or 19V 3A** adapter provides great audio volume without excessive heat.
2. **Mute / Shutdown Control (`PIN_AMP_MUTE` on GPIO 21)**:
   - TPA3116D2 has two control pins:
     - **MUTE (Pin 4)**: HIGH = Mute, LOW = Normal.
     - **SD (Shutdown, Pin 12)**: LOW = Shutdown, HIGH = Normal.
   - The firmware controls this pin to keep the amp muted during ESP32 bootup and un-mutes it only after the I2S clock has stabilized, eliminating loud popping noises!

---

### D. Push Buttons & PCB Routing
1. **Safe Pull-up Pins**:
   - `GPIO 13`, `GPIO 14`, and `GPIO 27` have built-in internal pull-up resistors (`INPUT_PULLUP`).
   - Connect one terminal of each push button to the GPIO, and the other terminal to GND.
   - Recommended: Add a 100nF ceramic capacitor across the button to ground for hardware noise rejection.
2. **Input-Only Pins (GPIO 34, 35, 36, 39)**:
   - These pins do NOT have internal pull-up resistors.
   - If you route buttons to GPIO 34-39, you **MUST include a 10kΩ pull-up resistor to 3.3V** on the PCB.

---

### E. Strapping Pins to Avoid
When routing your PCB in KiCad or Altium, be aware of the following ESP32 strapping pins:
- **GPIO 0**: Boot mode. Must be HIGH during normal boot.
- **GPIO 2**: Strapping pin. Keep floating or pulled LOW.
- **GPIO 12 (MTDI)**: Flash voltage select. If driven HIGH during boot, ESP32 sets internal flash to 1.8V and can fail to boot.
- **GPIO 6 – 11**: Internally connected to the SPI Flash chip inside ESP32-WROOM-32. **NEVER use these pins.**
