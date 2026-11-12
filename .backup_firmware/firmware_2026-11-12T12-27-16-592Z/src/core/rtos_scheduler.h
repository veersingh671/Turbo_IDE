/**
 * @file rtos_scheduler.h
 * @brief FreeRTOS Dual-Core Task Scheduler Architecture for ESP32
 * @target ESP32-WROOM-32 / ESP32-S3 (Xtensa Dual-Core SMP)
 *
 * Core Allocation:
 * - CORE 0 (PRO_CPU): Cellular Modem EC200U, Network/GPRS/TCP, Cloud Telemetry
 * - CORE 1 (APP_CPU): PCM5102 Audio DAC, RGB LED Indicator, Button Controls, CLI
 */

#pragma once

#include <Arduino.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "freertos/queue.h"
#include "freertos/semphr.h"
#include "freertos/event_groups.h"

// Hardware Core ID Definitions
#define RTOS_CORE_0_PRO   (0) // Protocol & Background CPU (Core 0)
#define RTOS_CORE_1_APP   (1) // Application Real-time CPU (Core 1)

// Inter-Core Message Types
typedef enum {
  MODEM_CMD_PING = 0,
  MODEM_CMD_SEND_TELEMETRY,
  MODEM_CMD_RECONNECT,
} ModemCmdType_t;

typedef struct {
  ModemCmdType_t type;
  uint32_t timestamp;
  char payload[64];
} ModemEventMsg_t;

typedef enum {
  AUDIO_CHIME_BOOT = 0,
  AUDIO_CHIME_SUCCESS,
  AUDIO_CHIME_ALERT,
  AUDIO_CHIME_ERROR,
} AudioChimeType_t;

typedef struct {
  AudioChimeType_t chime;
  uint8_t volumePercent;
} AudioRequestMsg_t;

// Inter-Core IPC Handles
extern QueueHandle_t     qModemEvents;
extern QueueHandle_t     qAudioRequests;
extern SemaphoreHandle_t mutexAppState;

// Task Handles
extern TaskHandle_t handle_Task_ModemLTE;
extern TaskHandle_t handle_Task_AudioDSP;
extern TaskHandle_t handle_Task_UI_LED;
extern TaskHandle_t handle_Task_Telemetry;

// Core Lifecycle API
void rtosSchedulerInit();
void rtosPrintTaskTelemetry();
void rtosTriggerAudioFromCore0(AudioChimeType_t chime, uint8_t volume = 80);
void rtosSendModemEventFromCore1(ModemCmdType_t cmd, const char* payload);

// Task Function Prototypes
void vTaskModemNetwork(void *pvParameters);
void vTaskTelemetrySync(void *pvParameters);
void vTaskAudioEngine(void *pvParameters);
void vTaskUserInterface(void *pvParameters);
