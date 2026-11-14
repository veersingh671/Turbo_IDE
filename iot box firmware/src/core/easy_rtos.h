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
    static void runOnCore0(const char* taskName, void (*userFunction)(), uint32_t intervalMs = 20, uint32_t stackBytes = 4096) {
        SimpleTaskConfig *cfg = new SimpleTaskConfig{ userFunction, intervalMs };
        xTaskCreatePinnedToCore(
            taskRunner,
            taskName,
            stackBytes,
            cfg,
            1,
            nullptr,
            0
        );
    }

    static void runOnCore1(const char* taskName, void (*userFunction)(), uint32_t intervalMs = 10, uint32_t stackBytes = 4096) {
        SimpleTaskConfig *cfg = new SimpleTaskConfig{ userFunction, intervalMs };
        xTaskCreatePinnedToCore(
            taskRunner,
            taskName,
            stackBytes,
            cfg,
            2,
            nullptr,
            1
        );
    }
};
