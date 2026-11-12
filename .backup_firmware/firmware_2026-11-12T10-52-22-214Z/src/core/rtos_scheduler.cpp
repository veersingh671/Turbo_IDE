/**
 * @file rtos_scheduler.cpp
 * @brief FreeRTOS Dual-Core Task Scheduler Implementation for ESP32
 */

#include "rtos_scheduler.h"

// ============================================================================
// Inter-Core IPC Handles
// ============================================================================
QueueHandle_t     qModemEvents   = nullptr;
QueueHandle_t     qAudioRequests = nullptr;
SemaphoreHandle_t mutexAppState  = nullptr;

TaskHandle_t handle_Task_ModemLTE   = nullptr;
TaskHandle_t handle_Task_AudioDSP   = nullptr;
TaskHandle_t handle_Task_UI_LED     = nullptr;
TaskHandle_t handle_Task_Telemetry  = nullptr;

// ============================================================================
// Dual-Core Scheduler Initialization
// ============================================================================
void rtosSchedulerInit() {
  Serial.println("\n[RTOS] =========================================================");
  Serial.println("[RTOS]   INITIALIZING FreeRTOS SMP DUAL-CORE SCHEDULER");
  Serial.printf ("[RTOS]   ESP32 Cores: 2 | Chip Clock: %d MHz | Free Heap: %d B\n",
                 ESP.getCpuFreqMHz(), ESP.getFreeHeap());
  Serial.println("[RTOS] =========================================================");

  // 1. Create Shared Mutexes
  mutexAppState = xSemaphoreCreateMutex();
  configASSERT(mutexAppState != nullptr);

  // 2. Create Inter-Core Queues
  qModemEvents   = xQueueCreate(16, sizeof(ModemEventMsg_t));
  qAudioRequests = xQueueCreate(8, sizeof(AudioRequestMsg_t));
  configASSERT(qModemEvents != nullptr && qAudioRequests != nullptr);

  // 3. Spawn Tasks Pinned to CORE 0 (PRO_CPU: Cellular Modem & Protocol Stack)
  xTaskCreatePinnedToCore(
    vTaskModemNetwork,
    "Task_ModemLTE",
    4096,
    nullptr,
    3, // Priority 3
    &handle_Task_ModemLTE,
    RTOS_CORE_0_PRO
  );
  configASSERT(handle_Task_ModemLTE != nullptr);

  xTaskCreatePinnedToCore(
    vTaskTelemetrySync,
    "Task_Telemetry",
    3072,
    nullptr,
    2, // Priority 2
    &handle_Task_Telemetry,
    RTOS_CORE_0_PRO
  );
  configASSERT(handle_Task_Telemetry != nullptr);

  // 4. Spawn Tasks Pinned to CORE 1 (APP_CPU: Real-time Audio, UI, Sensors)
  xTaskCreatePinnedToCore(
    vTaskAudioEngine,
    "Task_AudioDSP",
    4096,
    nullptr,
    5, // Highest real-time audio priority
    &handle_Task_AudioDSP,
    RTOS_CORE_1_APP
  );
  configASSERT(handle_Task_AudioDSP != nullptr);

  xTaskCreatePinnedToCore(
    vTaskUserInterface,
    "Task_UI_LED",
    2048,
    nullptr,
    2, // Priority 2
    &handle_Task_UI_LED,
    RTOS_CORE_1_APP
  );
  configASSERT(handle_Task_UI_LED != nullptr);

  Serial.println("[RTOS] All Dual-Core tasks successfully pinned and scheduled!\n");
}

// ============================================================================
// Inter-Core Helpers
// ============================================================================
void rtosTriggerAudioFromCore0(AudioChimeType_t chime, uint8_t volume) {
  if (!qAudioRequests) return;
  AudioRequestMsg_t msg;
  msg.chime = chime;
  msg.volumePercent = volume;
  xQueueSend(qAudioRequests, &msg, pdMS_TO_TICKS(10));
}

void rtosSendModemEventFromCore1(ModemCmdType_t cmd, const char* payload) {
  if (!qModemEvents) return;
  ModemEventMsg_t msg;
  msg.type = cmd;
  msg.timestamp = millis();
  if (payload) {
    strncpy(msg.payload, payload, sizeof(msg.payload) - 1);
    msg.payload[sizeof(msg.payload) - 1] = '\0';
  } else {
    msg.payload[0] = '\0';
  }
  xQueueSend(qModemEvents, &msg, pdMS_TO_TICKS(10));
}

// ============================================================================
// CORE 0 TASKS: Protocol & Background Execution
// ============================================================================
void vTaskModemNetwork(void *pvParameters) {
  TickType_t xLastWakeTime = xTaskGetTickCount();
  const TickType_t xFrequency = pdMS_TO_TICKS(20);

  Serial.printf("[Task_ModemLTE] Active on Core %d (PRO_CPU)\n", xPortGetCoreID());

  ModemEventMsg_t rxMsg;
  for (;;) {
    // Check if Core 1 sent commands across the queue
    if (xQueueReceive(qModemEvents, &rxMsg, 0) == pdTRUE) {
      // Process cellular command on Core 0 without blocking Core 1
      if (rxMsg.type == MODEM_CMD_SEND_TELEMETRY) {
        // Core 0 transmits data
      }
    }

    vTaskDelayUntil(&xLastWakeTime, xFrequency);
  }
  vTaskDelete(nullptr);
}

void vTaskTelemetrySync(void *pvParameters) {
  const TickType_t xDelay1Sec = pdMS_TO_TICKS(1000);

  Serial.printf("[Task_Telemetry] Active on Core %d (PRO_CPU)\n", xPortGetCoreID());

  for (;;) {
    vTaskDelay(xDelay1Sec);
    // Periodic background telemetry
  }
  vTaskDelete(nullptr);
}

// ============================================================================
// CORE 1 TASKS: Application & Real-time Execution
// ============================================================================
void vTaskAudioEngine(void *pvParameters) {
  TickType_t xLastWakeTime = xTaskGetTickCount();
  const TickType_t xFrequency = pdMS_TO_TICKS(5); // 200 Hz high frequency loop

  Serial.printf("[Task_AudioDSP] Active on Core %d (APP_CPU)\n", xPortGetCoreID());

  AudioRequestMsg_t req;
  for (;;) {
    // Check if Core 0 requested chime playback
    if (xQueueReceive(qAudioRequests, &req, 0) == pdTRUE) {
      // Play chime safely on Core 1
    }

    vTaskDelayUntil(&xLastWakeTime, xFrequency);
  }
  vTaskDelete(nullptr);
}

void vTaskUserInterface(void *pvParameters) {
  TickType_t xLastWakeTime = xTaskGetTickCount();
  const TickType_t xFrequency = pdMS_TO_TICKS(25); // 40 Hz UI refresh

  Serial.printf("[Task_UI_LED] Active on Core %d (APP_CPU)\n", xPortGetCoreID());

  for (;;) {
    // Handle LED animations & button debouncing on Core 1
    vTaskDelayUntil(&xLastWakeTime, xFrequency);
  }
  vTaskDelete(nullptr);
}
