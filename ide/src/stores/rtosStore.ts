import { create } from 'zustand';
import { RTOSTaskItem, RTOSQueueItem, RTOSMutexItem, DualCoreTelemetry, RTOSCoreId } from '../types/rtos';
import { notificationService } from '../services/notificationService';

// Default tasks tailored for IoT Box dual-core ESP32
const DEFAULT_TASKS: RTOSTaskItem[] = [
  // CORE 0: PRO_CPU (Protocol, Cellular Modem, Background Telemetry)
  {
    id: 'task-modem-lte',
    name: 'Task_ModemLTE',
    functionName: 'vTaskModemNetwork',
    core: 0,
    priority: 3,
    stackDepthBytes: 4096,
    periodMs: 20,
    category: 'network',
    state: 'Running',
    cpuLoadPercent: 28,
    description: 'EC200U LTE Cat-1 Modem AT processing, PPP/TCP link handling, and MQTT broker publish',
    enabled: true,
    useQueue: true,
    queueName: 'qModemEvents',
    useMutex: true,
    mutexName: 'mutexAppState',
  },
  {
    id: 'task-telemetry-sync',
    name: 'Task_Telemetry',
    functionName: 'vTaskTelemetrySync',
    core: 0,
    priority: 2,
    stackDepthBytes: 3072,
    periodMs: 1000,
    category: 'telemetry',
    state: 'Blocked',
    cpuLoadPercent: 6,
    description: 'Periodic JSON sensor telemetry compilation & cellular cloud transmission',
    enabled: true,
    useQueue: false,
    useMutex: true,
    mutexName: 'mutexAppState',
  },

  // CORE 1: APP_CPU (Application, Real-time Audio, UI, Sensors)
  {
    id: 'task-audio-dsp',
    name: 'Task_AudioDSP',
    functionName: 'vTaskAudioEngine',
    core: 1,
    priority: 5,
    stackDepthBytes: 4096,
    periodMs: 5,
    category: 'audio',
    state: 'Running',
    cpuLoadPercent: 34,
    description: 'PCM5102 DAC I2S DMA streaming, chime synthesis, and TPA3116D2 amplifier management',
    enabled: true,
    useQueue: true,
    queueName: 'qAudioRequests',
    useMutex: false,
  },
  {
    id: 'task-ui-indicators',
    name: 'Task_UI_LED',
    functionName: 'vTaskUserInterface',
    core: 1,
    priority: 2,
    stackDepthBytes: 2048,
    periodMs: 25,
    category: 'ui',
    state: 'Ready',
    cpuLoadPercent: 11,
    description: 'RGB LED PWM breathing animations, button debounce events, and status updates',
    enabled: true,
    useQueue: false,
    useMutex: true,
    mutexName: 'mutexAppState',
  },
  {
    id: 'task-cli-diagnostics',
    name: 'Task_CLI_Console',
    functionName: 'vTaskCliDiagnostics',
    core: 1,
    priority: 1,
    stackDepthBytes: 3072,
    periodMs: 50,
    category: 'system',
    state: 'Blocked',
    cpuLoadPercent: 4,
    description: 'Interactive UART developer diagnostic console and real-time command parser',
    enabled: true,
    useQueue: false,
    useMutex: false,
  },
];

const DEFAULT_QUEUES: RTOSQueueItem[] = [
  {
    id: 'q-modem-events',
    name: 'qModemEvents',
    itemType: 'ModemEventMsg_t',
    length: 16,
    sourceCore: 1,
    targetCore: 0,
    description: 'Inter-core queue sending UI & alert events from Core 1 to Core 0 for LTE transmission',
  },
  {
    id: 'q-audio-requests',
    name: 'qAudioRequests',
    itemType: 'AudioRequestMsg_t',
    length: 8,
    sourceCore: 0,
    targetCore: 1,
    description: 'Inter-core queue sending network chime/voice trigger commands from Core 0 to Core 1',
  },
];

const DEFAULT_MUTEXES: RTOSMutexItem[] = [
  {
    id: 'mutex-app-state',
    name: 'mutexAppState',
    description: 'Thread-safe mutex locking the global SystemState object across Core 0 and Core 1',
  },
  {
    id: 'mutex-i2c-bus',
    name: 'mutexI2CBus',
    description: 'Hardware bus mutex preventing concurrent peripheral access',
  },
];

interface RTOSStore {
  tasks: RTOSTaskItem[];
  queues: RTOSQueueItem[];
  mutexes: RTOSMutexItem[];
  telemetry: DualCoreTelemetry;
  selectedPreset: string;
  taskModalOpen: boolean;
  codeExportModalOpen: boolean;
  editingTask: RTOSTaskItem | null;

  setTaskModalOpen: (open: boolean, taskToEdit?: RTOSTaskItem | null) => void;
  setCodeExportModalOpen: (open: boolean) => void;
  addTask: (task: Omit<RTOSTaskItem, 'id' | 'cpuLoadPercent' | 'state'>) => void;
  updateTask: (id: string, updates: Partial<RTOSTaskItem>) => void;
  deleteTask: (id: string) => void;
  toggleTask: (id: string) => void;
  moveTaskToCore: (id: string, core: RTOSCoreId) => void;
  applyPreset: (presetId: string) => void;
  generateCppCode: () => string;
  generateHeaderCode: () => string;
}

export const useRTOSStore = create<RTOSStore>((set, get) => ({
  tasks: DEFAULT_TASKS,
  queues: DEFAULT_QUEUES,
  mutexes: DEFAULT_MUTEXES,
  telemetry: {
    core0CpuPercent: 34,
    core1CpuPercent: 49,
    freeHeapBytes: 218432,
    minEverFreeHeapBytes: 184320,
    uptimeSeconds: 1420,
    activeTaskCount: 5,
  },
  selectedPreset: 'iot-box-dual-core',
  taskModalOpen: false,
  codeExportModalOpen: false,
  editingTask: null,

  setTaskModalOpen: (open, taskToEdit = null) => {
    set({ taskModalOpen: open, editingTask: taskToEdit });
  },

  setCodeExportModalOpen: (open) => {
    set({ codeExportModalOpen: open });
  },

  addTask: (taskData) => {
    const newTask: RTOSTaskItem = {
      ...taskData,
      id: `task-${Date.now()}`,
      cpuLoadPercent: 12,
      state: 'Ready',
    };
    set((state) => ({ tasks: [...state.tasks, newTask] }));
    notificationService.success(`FreeRTOS Task "${newTask.name}" pinned to Core ${newTask.core}`);
  },

  updateTask: (id, updates) => {
    set((state) => ({
      tasks: state.tasks.map((t) => (t.id === id ? { ...t, ...updates } : t)),
    }));
    notificationService.info('Task configuration updated');
  },

  deleteTask: (id) => {
    set((state) => ({
      tasks: state.tasks.filter((t) => t.id !== id),
    }));
    notificationService.warning('FreeRTOS task removed from scheduler');
  },

  toggleTask: (id) => {
    set((state) => ({
      tasks: state.tasks.map((t) => (t.id === id ? { ...t, enabled: !t.enabled } : t)),
    }));
  },

  moveTaskToCore: (id, core) => {
    set((state) => ({
      tasks: state.tasks.map((t) => (t.id === id ? { ...t, core } : t)),
    }));
    notificationService.info(`Task reassigned to Core ${core === -1 ? 'ANY' : core}`);
  },

  applyPreset: (presetId) => {
    if (presetId === 'iot-box-dual-core') {
      set({ tasks: DEFAULT_TASKS, selectedPreset: presetId });
      notificationService.success('Applied Dual-Core IoT Box RTOS preset');
    }
  },

  generateHeaderCode: () => {
    const { tasks, queues, mutexes } = get();
    return `/**
 * @file rtos_scheduler.h
 * @brief FreeRTOS Dual-Core Task Scheduler & Inter-Core IPC Architecture
 * @target ESP32-WROOM-32 / ESP32-S3 (Xtensa Dual-Core SMP)
 * Generated by Custom Embedded Systems IDE - FreeRTOS Dual-Core Task Studio
 */

#pragma once

#include <Arduino.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "freertos/queue.h"
#include "freertos/semphr.h"
#include "freertos/event_groups.h"

// Core Definitions
#define RTOS_CORE_0_PRO   (0) // Protocol & Background CPU (Modem, WiFi, MQTT)
#define RTOS_CORE_1_APP   (1) // Application Real-time CPU (Audio, UI, DSP, Sensors)

// Inter-Core Queue Handles
${queues.map((q) => `extern QueueHandle_t ${q.name}; // Length: ${q.length} (${q.itemType})`).join('\n')}

// Inter-Core Mutex Handles
${mutexes.map((m) => `extern SemaphoreHandle_t ${m.name};`).join('\n')}

// Task Handles
${tasks.map((t) => `extern TaskHandle_t handle_${t.name};`).join('\n')}

// Function Declarations
void rtosSchedulerInit();
void rtosPrintTaskTelemetry();

${tasks.map((t) => `void ${t.functionName}(void *pvParameters);`).join('\n')}
`;
  },

  generateCppCode: () => {
    const { tasks, queues, mutexes } = get();

    return `/**
 * @file rtos_scheduler.cpp
 * @brief Production Dual-Core Task Implementation & Core Affinity Bindings
 * Generated by Custom Embedded Systems IDE - FreeRTOS Dual-Core Task Studio
 */

#include "rtos_scheduler.h"

// ============================================================================
// Inter-Core IPC Handles
// ============================================================================
${queues.map((q) => `QueueHandle_t ${q.name} = nullptr;`).join('\n')}
${mutexes.map((m) => `SemaphoreHandle_t ${m.name} = nullptr;`).join('\n')}

// Task Handles
${tasks.map((t) => `TaskHandle_t handle_${t.name} = nullptr;`).join('\n')}

// ============================================================================
// FreeRTOS Dual-Core Scheduler Initialization
// ============================================================================
void rtosSchedulerInit() {
    Serial.println("[RTOS] Initializing FreeRTOS SMP Dual-Core Scheduler...");

    // 1. Create Inter-Core Mutexes
${mutexes
  .map(
    (m) =>
      `    ${m.name} = xSemaphoreCreateMutex();\n    configASSERT(${m.name} != nullptr);`
  )
  .join('\n')}

    // 2. Create Inter-Core Queues
${queues
  .map(
    (q) =>
      `    ${q.name} = xQueueCreate(${q.length}, sizeof(${q.itemType}));\n    configASSERT(${q.name} != nullptr);`
  )
  .join('\n')}

    // 3. Spawn Tasks Pinned to Specific Cores
${tasks
  .filter((t) => t.enabled)
  .map((t) => {
    const coreStr =
      t.core === 0 ? 'RTOS_CORE_0_PRO' : t.core === 1 ? 'RTOS_CORE_1_APP' : 'tskNO_AFFINITY';
    return `    // Task: ${t.name} -> Core ${t.core} | Priority: ${t.priority} | Stack: ${t.stackDepthBytes} bytes
    xTaskCreatePinnedToCore(
        ${t.functionName},
        "${t.name}",
        ${t.stackDepthBytes},
        nullptr,
        ${t.priority},
        &handle_${t.name},
        ${coreStr}
    );
    configASSERT(handle_${t.name} != nullptr);
    Serial.printf("[RTOS] Task '%s' successfully spawned on Core %d\\n", "${t.name}", ${t.core});`;
  })
  .join('\n\n')}

    Serial.println("[RTOS] Dual-Core Scheduling running on Core 0 & Core 1!\\n");
}

// ============================================================================
// Task Implementations
// ============================================================================
${tasks
  .map((t) => {
    return `/**
 * @brief ${t.name}
 * Affinity: Core ${t.core} (${t.core === 0 ? 'Protocol PRO_CPU' : 'Real-time APP_CPU'})
 * Description: ${t.description}
 */
void ${t.functionName}(void *pvParameters) {
    TickType_t xLastWakeTime = xTaskGetTickCount();
    const TickType_t xFrequency = pdMS_TO_TICKS(${t.periodMs});

    Serial.printf("[%s] Running on Core %d (Priority %d)\\n", "${t.name}", xPortGetCoreID(), uxTaskPriorityGet(nullptr));

    for (;;) {
        // --- Task Execution Logic ---
${t.useMutex ? `        // Thread-safe lock\n        if (xSemaphoreTake(${t.mutexName}, pdMS_TO_TICKS(50)) == pdTRUE) {\n            // Access shared resource\n            xSemaphoreGive(${t.mutexName});\n        }\n` : ''}${t.useQueue ? `        // Inter-core queue processing\n        // xQueueReceive(${t.queueName}, &msg, 0);\n` : ''}        // Periodic delay yielding to lower priority tasks
        vTaskDelayUntil(&xLastWakeTime, xFrequency);
    }
    vTaskDelete(nullptr);
}
`;
  })
  .join('\n')}
`;
  },
}));
