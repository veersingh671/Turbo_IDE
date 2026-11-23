# ESP32 Audio Test Firmware: PCM5102A + TPA3116D2 + ECN200U (WiFi Mode)

This is a dedicated test firmware created specifically to test and verify your hardware audio chain:
- **DAC**: Texas Instruments **PCM5102A** (32-bit / 384kHz Hi-Fi I2S DAC)
- **Amplifier**: **TPA3116D2** (Dual-channel Class-D 50W/100W Stereo Audio Amp)
- **Cellular Modem**: **ECN200U / EC200U** (4G LTE Cat-1 Modem connected via UART)
- **Primary Connectivity**: **WiFi** (High-Resolution lossless audio streaming)

---

## 🎯 Test Objectives

1. **Immediate Audio Sanity Check**: Plays a direct synthesized 880 Hz sine wave beep on startup to verify PCM5102A and TPA3116D2 wiring **without needing WiFi or Internet**.
2. **WiFi High-Res Audio Streaming**: Connects to WiFi and streams Hi-Res FLAC and high-bitrate MP3 internet radio.
3. **ECN200U Modem Presence Test**: Pings the ECN200U LTE modem over UART2 (`AT`) and reads firmware and IMEI info.
4. **Interactive Serial Console**: Allows testing volume (`+` / `-`), pausing (`p`), switching tracks (`1`, `2`, `3`), and streaming custom links (`url <link>`).

---

## 🔌 Hardware Wiring & Connections

### 1. ESP32 to PCM5102A DAC (I2S Interface)

| ESP32 Pin | PCM5102A Pin | Description |
| :--- | :--- | :--- |
| **GPIO 26** | **BCK** | Bit Clock |
| **GPIO 25** | **LCK / LRCK** | Left-Right Clock (Word Select) |
| **GPIO 22** | **DIN** | Serial Audio Data Input |
| **GND** | **GND** | Ground |
| **VIN (5V) or 3V3** | **VCC** | Power (Most purple/yellow breakout boards have a 3.3V LDO, so 5V VIN or 3.3V is fine) |

#### ⚠️ CRITICAL PCM5102A Hardware Jumper Pins:
Most purple/yellow PCM5102A breakout boards have 4 hardware mode solder pads/pins on the PCB:
- **SCK**: Connect to **GND** (PCM5102A generates its own internal clock via PLL when SCK is grounded!).
- **FMT**: Connect to **GND** (Selects standard I2S format).
- **XMT** (Soft Mute): Connect to **3.3V / HIGH** (HIGH = Unmute audio; LOW = Mute).
- **DMP** (De-emphasis): Connect to **GND** (Normal operation).

---

### 2. PCM5102A DAC to TPA3116D2 Amplifier (Analog Line Out)

| PCM5102A Pin (Output) | TPA3116D2 Pin (Input) | Description |
| :--- | :--- | :--- |
| **L-OUT** | **IN_L (Left Audio In)** | Left Channel Analog Signal |
| **R-OUT** | **IN_R (Right Audio In)** | Right Channel Analog Signal |
| **A-GND (GND)** | **GND (Audio Ground)** | Analog Audio Ground Reference |

---

### 3. TPA3116D2 Power & Speaker Outputs

| TPA3116D2 Terminal | Connection | Notes |
| :--- | :--- | :--- |
| **VCC / POWER IN** | **+12V to +24V DC** | Requires an external power supply (12V-24V, 3A to 5A). **Do NOT power amp from ESP32!** |
| **GND** | **Power Supply Ground** | Connect to power supply negative terminal |
| **OUT_L+ / OUT_L-** | Left Speaker | 4Ω or 8Ω Speaker |
| **OUT_R+ / OUT_R-** | Right Speaker | 4Ω or 8Ω Speaker |

---

### 4. ESP32 to ECN200U LTE Modem (UART2)

| ESP32 Pin | ECN200U Pin | Description |
| :--- | :--- | :--- |
| **GPIO 16 (RX2)** | **TXD** | ESP32 receives AT responses from modem |
| **GPIO 17 (TX2)** | **RXD** | ESP32 transmits AT commands to modem |
| **GND** | **GND** | **Common Ground** |
| **-** | **VCC** | External 3.8V - 4.2V (2A burst power supply) |

---

## 💻 Arduino IDE Setup Instructions

### Step 1: Install the Required Library
In Arduino IDE, open **Sketch -> Include Library -> Manage Libraries...**:
- Search for **`ESP32-audioI2S`** (by *schreibfaul1* or *esphome*) and click **Install**.

### Step 2: Configure the Board Settings
Under the **Tools** menu in Arduino IDE:
1. **Board**: Select **`ESP32 Dev Module`**.
2. **Partition Scheme**: Select **`Huge APP (3MB No OTA/1MB SPIFFS)`** *(Essential! The audio decoder requires >1.3MB flash space)*.
3. **Upload Speed**: `921600` (or `115200`).
4. **Port**: Select the COM port of your ESP32.

### Step 3: Configure WiFi
Open [`pcm5102a_wifi_audio_test.ino`](file:///C:/Users/chira/OneDrive/Desktop/IOT_BOX_FIRMWARE/pcm5102a_wifi_audio_test/pcm5102a_wifi_audio_test.ino) and edit lines 24–25:
```cpp
const char* WIFI_SSID = "YOUR_WIFI_SSID";
const char* WIFI_PASS = "YOUR_WIFI_PASSWORD";
```

### Step 4: Upload & Open Serial Monitor
1. Click **Upload**.
2. Open **Tools -> Serial Monitor** and set baud rate to **`115200`**.

---

## 🎛️ Interactive Serial Command Menu

Type any of the following commands in the Serial Monitor input bar and press **Enter**:

| Command | Action |
| :--- | :--- |
| `1` | Stream **Audiophile Hi-Res FLAC** track (Radio Paradise FLAC) |
| `2` | Stream **Smooth Jazz 128k MP3** |
| `3` | Stream **Rock Radio MP3** |
| `t` | Run **Direct Hardware 440 Hz Sine Wave Beep** (tests DAC & Amp without WiFi) |
| `p` | Toggle **Pause / Resume** |
| `s` | **Stop** playback |
| `+` | **Volume Up** |
| `-` | **Volume Down** |
| `modem` | Ping **ECN200U LTE modem** with `AT` commands and print details |
| `url <link>` | Stream any custom audio URL (e.g. `url http://192.168.1.100:8000/stream`) |
| `h` | Display the interactive command menu |

---

## 🎵 Streaming Custom Audio Links

To stream custom audio streams (MP3, AAC, FLAC, web radio):
1. In the Serial Monitor of this test sketch, type `url <stream_link>`:
   ```text
   url http://stream.radioparadise.com/flacm
   ```
2. The ESP32 will instantly stream the audio through your PCM5102A and TPA3116D2 amplifier.

---

## 🛠️ Troubleshooting Guide

- **No sound during the startup beep**:
  - Check the PCM5102A `XMT` (Mute) pin — it MUST be connected to **3.3V** to unmute!
  - Check `SCK` on PCM5102A — it MUST be connected to **GND**.
  - Verify the TPA3116D2 amplifier power supply (12V–24V DC) is turned on.
- **Audio is distorted or buzzing**:
  - Ensure ESP32 GND, PCM5102A GND, and TPA3116D2 Audio GND are securely connected together.
  - If using a switching power supply for the amplifier, avoid powering the ESP32 from the exact same un-isolated 12V/5V buck converter to avoid ground loop hum.
- **ECN200U Modem says "No OK response"**:
  - Check UART crossover: ESP32 `GPIO 16 (RX)` connects to Modem `TXD`, and ESP32 `GPIO 17 (TX)` connects to Modem `RXD`.
  - Ensure the modem is powered by 3.8V–4.2V with at least 2A peak capability.
