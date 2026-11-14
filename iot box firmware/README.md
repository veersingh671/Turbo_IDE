# IoT Box Embedded Firmware

Production-grade firmware for the custom ESP32-WROOM-32 IoT Audio platform.

---

## Hardware Pinout Reference

| Peripheral | Signal | ESP32 GPIO | Pin Mode | Circuit Notes |
| :--- | :--- | :---: | :--- | :--- |
| **PCM5102 DAC** | `I2S_BCLK` | `GPIO 26` | Output (I2S0) | Continuous bit clock line |
| | `I2S_LRCK` | `GPIO 25` | Output (I2S0) | Left/Right word select clock |
| | `I2S_DOUT` | `GPIO 22` | Output (I2S0) | Serial audio data stream |
| | `SCK` | `GND` | Grounded | Hardware PLL internally derives system clock |
| | `FMT` | `GND` | Grounded | Standard I2S Philips audio protocol |
| | `XSMT` | `3.3V` | Pulled High | Soft-mute disabled |
| **TPA3116D2 Amp** | `PIN_AMP_MUTE` | `GPIO 21` | Output | Active HIGH mute during clock startup |
| **WS2812B NeoPixel** | `WS2812_PIN` | `GPIO 12` | Output | Single-wire data line (800 kHz) |
| **Quectel EC200U 4G** | `GSM_RX` | `GPIO 16` | Input (U2RXD) | ESP32 RX <- EC200U TXD |
| | `GSM_TX` | `GPIO 17` | Output (U2TXD) | ESP32 TX -> EC200U RXD |
| | `GSM_PWRKEY` | `GPIO 27` | Output | Drives base of NPN transistor to GND |
| | `PIN_GSM_RESET` | `GPIO 32` | Output (Opt) | Active LOW hardware reset |
| | `PIN_GSM_STATUS` | `GPIO 35` | Input-Only | High when EC200U power rail is awake |
| **Buttons** | `VOL_UP_PIN` | `GPIO 34` | Input | Input-Only: External 10k pull-up to 3.3V |
| | `VOL_DOWN_PIN` | `GPIO 14` | Input-Pullup | Built-in pull-up enabled, active LOW |

---

## Network Priority & Failover Architecture

```
                  +----------------------------------+
                  |         System Startup           |
                  +----------------------------------+
                                   |
                +--------------------------------------+
                |  Evaluate Primary Bearer: WiFi STA   |
                +--------------------------------------+
                                   |
                     [Attempt Connection (1 to 3)]
                                  / \
                                 /   \
                     Connected? /     \ Failed (3 attempts)
                               /       \
                              v         v
        +-----------------------+     +-------------------------------+
        |  ACTIVE: WiFi Stream  |     |  Switch to Fallback: 4G GSM   |
        |  (Low Latency LAN)    |     +-------------------------------+
        +-----------------------+                    |
                                       [PWRKEY 2.2s Pulse Sequence]
                                                     |
                                       [AT Handshake & Auto-Baud Lock]
                                                     |
                                       [3-Mode Automated USIM Solver]
                                                     |
                                       [LTE Registration & PDP Link]
                                                     |
                                                     v
                                      +-------------------------------+
                                      |    ACTIVE: 4G LTE Stream      |
                                      +-------------------------------+
```

* **Parallel Radio Operation**: WiFi and Bluetooth operate simultaneously in background. No hardware button switching is needed to connect to Bluetooth while on WiFi.
* **Persistent Web Portal**: The SoftAP portal (`IOT-BOX-CONFIG`, `12345678`) and HTTP server run at `http://192.168.4.1` at all times.
* **WiFi Reset Gesture**: Pressing and holding **Volume+ (`GPIO 34`) for 3 seconds** clears stored WiFi credentials and re-launches the configuration portal.

---

## Tactile Button Controls

* **Volume Up (`GPIO 34`)**:
  - `Click`: Increase volume by 5%.
  - `Double Click`: Toggle audio hardware mute.
  - `Hold 3 Seconds`: Reset WiFi credentials and activate hotspot configuration portal.
* **Volume Down (`GPIO 14`)**:
  - `Click`: Decrease volume by 5%.
  - `Double Click`: Play test transaction audio alert.
  - `Long Press`: Set volume directly to 20%.

---

## Build and Deployment

```powershell
pio run
pio run -t upload
pio device monitor -b 115200
```
