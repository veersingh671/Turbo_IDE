/**
 * @file easy_rtos.h
 * @brief Dead-Simple FreeRTOS Dual-Core Wrapper for ESP32
 *
 * HOW DUAL-CORE WORKS (IN SIMPLE WORDS):
 * - Core 0 = "The Internet Worker": Talks to 4G LTE Modem, WiFi, and Cloud.
 * - Core 1 = "The Real-Time Worker": Plays Audio, blinks LEDs, reads Buttons.
 *
 * Both workers run AT THE SAME TIME.
 * Core 0 will NEVER freeze or interrupt Core 1!
 *
 * EXAMPLE USAGE:
 * --------------
 * void myInternetCode() {
 *     // This runs on Core 0 (every 100ms)
 *     modem.checkMessages();
 * }
 *
 * void myAudioCode() {
 *     // This runs on Core 1 (every 20ms)
 *     audio.update();
 * }
 *
 * void setup() {
 *     EasyRTOS::runOnCore0("Internet", myInternetCode, 100);
 *     EasyRTOS::runOnCore1("Audio",    myAudioCode,    20);
 * }
 */

#pragma once

#include <Arduino.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"

class EasyRTOS {
private:
    struct SimpleTaskConfig {
        void (*userFunction)();
        uint32_t intervalMs;
    };

    static void taskRunner(void *pvParameters) {
        SimpleTaskConfig *cfg = (SimpleTaskConfig *)pvParameters;
        void (*fn)() = cfg->userFunction;
        uint32_t interval = cfg->intervalMs;
        delete cfg;

        TickType_t xLastWakeTime = xTaskGetTickCount();
        const TickType_t xFrequency = pdMS_TO_TICKS(interval > 0 ? interval : 1);

        for (;;) {
            if (fn) {
                fn();
            }
            vTaskDelayUntil(&xLastWakeTime, xFrequency);
        }
        vTaskDelete(nullptr);
    }

public:
    /**
     * @brief Run your function continuously on Core 0 (Protocol / Internet / Background)
     * @param taskName A friendly name for your task (e.g. "CloudSync")
     * @param userFunction The function you want to run
     * @param intervalMs How often to run in milliseconds (e.g. 50 = 20 times per second)
     * @param stackBytes Memory size for this task (Default: 4096 bytes)
     */
    static void runOnCore0(const char* taskName, void (*userFunction)(), uint32_t intervalMs = 20, uint32_t stackBytes = 4096) {
        SimpleTaskConfig *cfg = new SimpleTaskConfig{ userFunction, intervalMs };
        xTaskCreatePinnedToCore(
            taskRunner,
            taskName,
            stackBytes,
            cfg,
            1, // Normal priority
            nullptr,
            0  // Core 0 (PRO_CPU)
        );
        Serial.printf("[EasyRTOS] Started '%s' on Core 0 (Every %d ms)\n", taskName, intervalMs);
    }

    /**
     * @brief Run your function continuously on Core 1 (Real-Time Audio / UI / Sensors)
     * @param taskName A friendly name for your task (e.g. "AudioPlayer")
     * @param userFunction The function you want to run
     * @param intervalMs How often to run in milliseconds (e.g. 10 = 100 times per second)
     * @param stackBytes Memory size for this task (Default: 4096 bytes)
     */
    static void runOnCore1(const char* taskName, void (*userFunction)(), uint32_t intervalMs = 10, uint32_t stackBytes = 4096) {
        SimpleTaskConfig *cfg = new SimpleTaskConfig{ userFunction, intervalMs };
        xTaskCreatePinnedToCore(
            taskRunner,
            taskName,
            stackBytes,
            cfg,
            2, // Higher priority for real-time
            nullptr,
            1  // Core 1 (APP_CPU)
        );
        Serial.printf("[EasyRTOS] Started '%s' on Core 1 (Every %d ms)\n", taskName, intervalMs);
    }

    /**
     * @brief Clean delay that yields CPU time to other tasks
     */
    static void sleep(uint32_t milliseconds) {
        vTaskDelay(pdMS_TO_TICKS(milliseconds));
    }

    /**
     * @brief Check which core is running this function right now
     * @return 0 for Core 0, 1 for Core 1
     */
    static int currentCore() {
        return xPortGetCoreID();
    }
};
