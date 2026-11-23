/**
 * ==============================================================================
 * Project: ESP32 PCM5102A + TPA3116D2 + ECN200U WiFi Audio Test Firmware
 * Board: ESP32 Dev Module (WROOM-32 / WROVER)
 * 
 * Hardware in Test:
 *   1. DAC: PCM5102A (32-bit / 384kHz Hi-Fi I2S DAC)
 *   2. Amplifier: TPA3116D2 (Stereo Class-D Audio Amplifier)
 *   3. Cellular Modem: ECN200U / EC200U (LTE Cat 1 Modem via UART)
 *   4. Connectivity under Test: WiFi (Primary High-Res Streaming)
 * ==============================================================================
 */

#include <Arduino.h>
#include <WiFi.h>
#include <Audio.h>
#include <driver/i2s.h>
#include <math.h>

// ==============================================================================
// 1. WIFI CREDENTIALS
// ==============================================================================
const char* WIFI_SSID = "YOUR_WIFI_SSID";       // Put your WiFi SSID here
const char* WIFI_PASS = "YOUR_WIFI_PASSWORD";   // Put your WiFi Password here

// ==============================================================================
// 2. HARDWARE PIN DEFINITIONS
// ==============================================================================

// --- PCM5102A I2S DAC Pinout ---
#define I2S_BCLK_PIN      26   // Bit Clock (BCK on PCM5102A)
#define I2S_LRC_PIN       25   // Left-Right / Word Select Clock (LCK / LRCK on PCM5102A)
#define I2S_DOUT_PIN      22   // Serial Data Input (DIN on PCM5102A)

// --- ECN200U / EC200U LTE Modem UART Pinout ---
#define MODEM_RX_PIN      16   // ESP32 RX2 <- Modem TXD
#define MODEM_TX_PIN      17   // ESP32 TX2 -> Modem RXD
#define MODEM_BAUDRATE    115200

// ==============================================================================
// 3. DEFAULT TEST STREAM URLS
// ==============================================================================
// High-quality test audio streams
const char* STREAM_HIRES_MUSIC = "http://stream.radioparadise.com/flacm";     // Audiophile Hi-Res FLAC Stream
const char* STREAM_MP3_JAZZ    = "http://jazz-wr01.ice.infomaniak.ch/jazz-wr01-128.mp3"; // High quality 128k MP3
const char* STREAM_RADIO_ROCK  = "http://stream.radioparadise.com/rock-128"; // Rock 128k MP3

// ==============================================================================
// 4. GLOBAL OBJECTS & STATE
// ==============================================================================
Audio audio;
HardwareSerial SerialModem(2);

uint8_t currentVolume = 14; // ESP32-audioI2S volume range: 0 (silent) to 21 (max)
bool isToneTesting = false;

// ==============================================================================
// 5. AUDIO EVENT CALLBACKS (ESP32-audioI2S)
// ==============================================================================
void audio_info(const char *info) {
    Serial.printf("[AUDIO-INFO] %s\n", info);
}

void audio_id3data(const char *info) {
    Serial.printf("[AUDIO-TAG] %s\n", info);
}

void audio_eof_mp3(const char *info) {
    Serial.printf("[AUDIO-EOF] Track completed: %s\n", info);
}

// ==============================================================================
// 6. HARDWARE TEST: DIRECT I2S SINE WAVE TONE (Zero-WiFi Sanity Test)
// ==============================================================================
void playHardwareSineTestTone(int frequencyHz = 440, int durationMs = 1500) {
    Serial.println("\n[HARDWARE-TEST] Testing PCM5102A & TPA3116D2 with direct Sine Tone...");
    Serial.printf("[HARDWARE-TEST] Playing %d Hz Tone through I2S...\n", frequencyHz);

    i2s_config_t i2s_config = {
        .mode = (i2s_mode_t)(I2S_MODE_MASTER | I2S_MODE_TX),
        .sample_rate = 44100,
        .bits_per_sample = I2S_BITS_PER_SAMPLE_16BIT,
        .channel_format = I2S_CHANNEL_FMT_RIGHT_LEFT,
        .communication_format = I2S_COMM_FORMAT_STAND_I2S,
        .intr_alloc_flags = ESP_INTR_FLAG_LEVEL1,
        .dma_buf_count = 4,
        .dma_buf_len = 256,
        .use_apll = false,
        .tx_desc_auto_clear = true
    };

    i2s_pin_config_t pin_config = {
        .bck_io_num = I2S_BCLK_PIN,
        .ws_io_num = I2S_LRC_PIN,
        .data_out_num = I2S_DOUT_PIN,
        .data_in_num = I2S_PIN_NO_CHANGE
    };

    i2s_driver_install(I2S_NUM_0, &i2s_config, 0, NULL);
    i2s_set_pin(I2S_NUM_0, &pin_config);

    const int sampleRate = 44100;
    const int numSamples = 256;
    int16_t buffer[numSamples * 2]; // Stereo (L + R)

    unsigned long startTime = millis();
    float phase = 0.0f;
    float phaseIncrement = (2.0f * M_PI * frequencyHz) / sampleRate;

    while (millis() - startTime < (unsigned long)durationMs) {
        for (int i = 0; i < numSamples; i++) {
            int16_t sample = (int16_t)(sin(phase) * 10000); // ~30% amplitude
            buffer[i * 2]     = sample; // Left Channel
            buffer[i * 2 + 1] = sample; // Right Channel
            phase += phaseIncrement;
            if (phase >= 2.0f * M_PI) phase -= 2.0f * M_PI;
        }
        size_t bytesWritten;
        i2s_write(I2S_NUM_0, buffer, sizeof(buffer), &bytesWritten, portMAX_DELAY);
    }

    i2s_zero_dma_buffer(I2S_NUM_0);
    i2s_driver_uninstall(I2S_NUM_0);
    Serial.println("[HARDWARE-TEST] Sine Tone Completed. If you heard sound, PCM5102A & TPA3116D2 are 100% WORKING!\n");
}

// ==============================================================================
// 7. ECN200U LTE MODEM UART TEST
// ==============================================================================
void testECN200UModem() {
    Serial.println("\n[MODEM-PROBE] Testing ECN200U LTE Modem on UART2 (GPIO 16/17)...");
    SerialModem.begin(MODEM_BAUDRATE, SERIAL_8N1, MODEM_RX_PIN, MODEM_TX_PIN);
    delay(200);

    // Clear buffer
    while (SerialModem.available()) SerialModem.read();

    // Send AT ping
    SerialModem.println("AT");
    delay(300);

    String response = "";
    while (SerialModem.available()) {
        char c = (char)SerialModem.read();
        response += c;
    }

    if (response.indexOf("OK") >= 0) {
        Serial.println("[MODEM-PROBE] SUCCESS! ECN200U Modem is responding to AT commands.");
        
        // Query Model & Version
        SerialModem.println("ATI");
        delay(400);
        String info = "";
        while (SerialModem.available()) info += (char)SerialModem.read();
        Serial.printf("[MODEM-PROBE] Info:\n%s\n", info.c_str());
    } else {
        Serial.println("[MODEM-PROBE] NOTE: No 'OK' response from ECN200U yet.");
        Serial.println("              (Check power, RX/TX crossover: ESP RX16 -> Modem TX, ESP TX17 -> Modem RX).");
    }
}

// ==============================================================================
// 8. WIFI CONNECTION
// ==============================================================================
void connectWiFi() {
    Serial.println("=================================================");
    Serial.printf("[WIFI] Connecting to SSID: %s\n", WIFI_SSID);
    Serial.println("=================================================");

    WiFi.mode(WIFI_STA);
    WiFi.begin(WIFI_SSID, WIFI_PASS);

    unsigned long startAttempt = millis();
    while (WiFi.status() != WL_CONNECTED && millis() - startAttempt < 12000) {
        delay(500);
        Serial.print(".");
    }
    Serial.println();

    if (WiFi.status() == WL_CONNECTED) {
        Serial.println("[WIFI] CONNECTED SUCCESSFULLY!");
        Serial.printf("[WIFI] IP Address:  %s\n", WiFi.localIP().toString().c_str());
        Serial.printf("[WIFI] Gateway:     %s\n", WiFi.gatewayIP().toString().c_str());
        Serial.printf("[WIFI] Signal RSSI: %d dBm\n", WiFi.RSSI());
    } else {
        Serial.println("[WIFI-WARNING] Could not connect to WiFi within 12 seconds.");
        Serial.println("               Please update WIFI_SSID & WIFI_PASS in the sketch!");
    }
}

// ==============================================================================
// 9. SERIAL INTERACTIVE COMMAND MENU
// ==============================================================================
void printHelpMenu() {
    Serial.println("\n-------------------------------------------------");
    Serial.println("        PCM5102A + TPA3116D2 AUDIO TEST MENU     ");
    Serial.println("-------------------------------------------------");
    Serial.println("  1       -> Play Hi-Res FLAC Stream");
    Serial.println("  2       -> Play Smooth Jazz 128k MP3 Stream");
    Serial.println("  3       -> Play Rock Radio Stream");
    Serial.println("  t       -> Run Direct Hardware 440Hz Sine Tone Test");
    Serial.println("  p       -> Pause / Resume playback");
    Serial.println("  s       -> Stop playback");
    Serial.println("  +       -> Volume Up");
    Serial.println("  -       -> Volume Down");
    Serial.println("  url <X> -> Stream custom URL (e.g. url http://...)");
    Serial.println("  modem   -> Query ECN200U LTE modem status");
    Serial.println("  h       -> Show this menu again");
    Serial.println("-------------------------------------------------\n");
}

void handleSerialCommand(String cmd) {
    cmd.trim();
    if (cmd.length() == 0) return;

    if (cmd == "1") {
        Serial.println("[MENU] Playing Audiophile Hi-Res FLAC Stream...");
        audio.connecttohost(STREAM_HIRES_MUSIC);
    } 
    else if (cmd == "2") {
        Serial.println("[MENU] Playing Jazz MP3 Stream...");
        audio.connecttohost(STREAM_MP3_JAZZ);
    } 
    else if (cmd == "3") {
        Serial.println("[MENU] Playing Rock Radio Stream...");
        audio.connecttohost(STREAM_RADIO_ROCK);
    } 
    else if (cmd == "t") {
        audio.stopSong();
        playHardwareSineTestTone(440, 2000);
        audio.setPinout(I2S_BCLK_PIN, I2S_LRC_PIN, I2S_DOUT_PIN);
    } 
    else if (cmd == "p") {
        audio.pauseResume();
        Serial.printf("[MENU] Pause/Resume toggled. Running: %s\n", audio.isRunning() ? "YES" : "PAUSED");
    } 
    else if (cmd == "s") {
        audio.stopSong();
        Serial.println("[MENU] Playback Stopped.");
    } 
    else if (cmd == "+") {
        if (currentVolume < 21) currentVolume++;
        audio.setVolume(currentVolume);
        Serial.printf("[MENU] Volume: %d / 21\n", currentVolume);
    } 
    else if (cmd == "-") {
        if (currentVolume > 0) currentVolume--;
        audio.setVolume(currentVolume);
        Serial.printf("[MENU] Volume: %d / 21\n", currentVolume);
    } 
    else if (cmd.startsWith("url ")) {
        String targetUrl = cmd.substring(4);
        targetUrl.trim();
        Serial.printf("[MENU] Connecting to custom URL: %s\n", targetUrl.c_str());
        audio.connecttohost(targetUrl.c_str());
    } 
    else if (cmd == "modem") {
        testECN200UModem();
    } 
    else if (cmd == "h" || cmd == "help") {
        printHelpMenu();
    } 
    else {
        Serial.printf("[MENU] Unknown command: '%s'. Type 'h' for help.\n", cmd.c_str());
    }
}

// ==============================================================================
// 10. ARDUINO SETUP & LOOP
// ==============================================================================
void setup() {
    Serial.begin(115200);
    delay(1500);

    Serial.println("\n=======================================================");
    Serial.println("  ESP32 Audio Test: PCM5102A + TPA3116D2 + ECN200U");
    Serial.println("=======================================================");

    // Step 1: Immediate Hardware Test (Verifies DAC + Amp without WiFi)
    playHardwareSineTestTone(880, 1000); // 880 Hz beep

    // Step 2: Initialize Audio Engine with PCM5102A Pins
    audio.setPinout(I2S_BCLK_PIN, I2S_LRC_PIN, I2S_DOUT_PIN);
    audio.setVolume(currentVolume);
    audio.setConnectionTimeout(3000, 6000);

    // Step 3: Probe ECN200U LTE Modem over UART
    testECN200UModem();

    // Step 4: Connect to WiFi
    connectWiFi();

    // Step 5: Print Interactive Menu
    printHelpMenu();

    // Step 6: If WiFi is connected, auto-start smooth test stream
    if (WiFi.status() == WL_CONNECTED) {
        Serial.println("[AUTO-PLAY] Starting default test stream...");
        audio.connecttohost(STREAM_MP3_JAZZ);
    }
}

void loop() {
    // 1. Maintain Audio streaming pipeline
    audio.loop();

    // 2. Read Serial user input for commands
    if (Serial.available() > 0) {
        String input = Serial.readStringUntil('\n');
        handleSerialCommand(input);
    }
}
