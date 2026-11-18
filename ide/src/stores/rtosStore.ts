import { create } from 'zustand';
import {
  RTOSTaskItem,
  RTOSQueueItem,
  RTOSMutexItem,
  DualCoreTelemetry,
  RTOSCoreId,
  RTOSPreset,
  RTOSSafetyAnalysis,
} from '../types/rtos';
import { notificationService } from '../services/notificationService';

// ============================================================================
// ARCHITECTURE PRESETS (Beginner to Production Grade)
// ============================================================================
export const RTOS_PRESETS: RTOSPreset[] = [
  {
    id: 'iot-box-dual-core',
    name: 'IoT Box Dual-Core (LTE + Audio + Sensors)',
    targetLevel: 'Production',
    description:
      'Core 0 runs 4G EC200U modem & cloud telemetry. Core 1 runs real-time PCM5102 audio streaming, UI PWM, and UART diagnostic CLI.',
    tasks: [
      {
        id: 'task-modem-lte',
        name: 'Task_ModemLTE',
        functionName: 'vTaskModemNetwork',
        core: 0,
        priority: 3,
        stackDepthBytes: 4096,
        periodMs: 20,
        delayType: 'vTaskDelayUntil',
        category: 'network',
        state: 'Running',
        cpuLoadPercent: 28,
        description: 'EC200U LTE Cat-1 Modem AT processing, PPP/TCP link handling, and MQTT broker publish',
        enabled: true,
        wdtEnabled: true,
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
        delayType: 'vTaskDelay',
        category: 'telemetry',
        state: 'Blocked',
        cpuLoadPercent: 6,
        description: 'Periodic JSON sensor telemetry compilation & cellular cloud transmission',
        enabled: true,
        wdtEnabled: false,
        useQueue: false,
        useMutex: true,
        mutexName: 'mutexAppState',
      },
      {
        id: 'task-audio-dsp',
        name: 'Task_AudioDSP',
        functionName: 'vTaskAudioEngine',
        core: 1,
        priority: 5,
        stackDepthBytes: 4096,
        periodMs: 5,
        delayType: 'vTaskDelayUntil',
        category: 'audio',
        state: 'Running',
        cpuLoadPercent: 34,
        description: 'PCM5102 DAC I2S DMA streaming, chime synthesis, and TPA3116D2 amplifier management',
        enabled: true,
        wdtEnabled: true,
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
        delayType: 'vTaskDelay',
        category: 'ui',
        state: 'Ready',
        cpuLoadPercent: 11,
        description: 'RGB LED PWM breathing animations, button debounce events, and status updates',
        enabled: true,
        wdtEnabled: false,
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
        delayType: 'vTaskDelay',
        category: 'system',
        state: 'Blocked',
        cpuLoadPercent: 4,
        description: 'Interactive UART developer diagnostic console and real-time command parser',
        enabled: true,
        wdtEnabled: false,
        useQueue: false,
        useMutex: false,
      },
    ],
    queues: [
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
    ],
    mutexes: [
      {
        id: 'mutex-app-state',
        name: 'mutexAppState',
        type: 'mutex',
        description: 'Thread-safe mutex locking the global SystemState object across Core 0 and Core 1',
      },
      {
        id: 'mutex-i2c-bus',
        name: 'mutexI2CBus',
        type: 'mutex',
        description: 'Hardware bus mutex preventing concurrent peripheral access',
      },
    ],
  },
  {
    id: 'beginner-dual-core',
    name: 'Beginner 2-Core Starter (Blink & Cloud)',
    targetLevel: 'Beginner',
    description:
      'The easiest way to understand dual-core: Core 0 sends simulated data to cloud; Core 1 blinks LED and reads button without freezing.',
    tasks: [
      {
        id: 'task-cloud-logger',
        name: 'Task_CloudSync',
        functionName: 'vTaskCloudSync',
        core: 0,
        priority: 1,
        stackDepthBytes: 3072,
        periodMs: 1000,
        delayType: 'vTaskDelay',
        category: 'network',
        state: 'Ready',
        cpuLoadPercent: 8,
        description: 'Sends heartbeat message to cloud once every second on Core 0',
        enabled: true,
        wdtEnabled: false,
      },
      {
        id: 'task-led-blink',
        name: 'Task_LedBlink',
        functionName: 'vTaskLedBlink',
        core: 1,
        priority: 2,
        stackDepthBytes: 2048,
        periodMs: 100,
        delayType: 'vTaskDelay',
        category: 'ui',
        state: 'Running',
        cpuLoadPercent: 4,
        description: 'Smooth LED breathing & button response running completely independent on Core 1',
        enabled: true,
        wdtEnabled: false,
      },
    ],
    queues: [],
    mutexes: [
      {
        id: 'mutex-shared-counter',
        name: 'mutexSharedCounter',
        type: 'mutex',
        description: 'Protects a shared count variable accessed by both Core 0 and Core 1',
      },
    ],
  },
  {
    id: 'producer-consumer',
    name: 'Producer-Consumer Pipeline (Queues)',
    targetLevel: 'Intermediate',
    description:
      'Core 1 produces high-speed sensor readings and pushes to an Inter-Core Queue. Core 0 consumes readings and uploads via WiFi/MQTT.',
    tasks: [
      {
        id: 'task-sensor-producer',
        name: 'Task_SensorProducer',
        functionName: 'vTaskSensorProducer',
        core: 1,
        priority: 4,
        stackDepthBytes: 3072,
        periodMs: 20,
        delayType: 'vTaskDelayUntil',
        category: 'sensor',
        state: 'Running',
        cpuLoadPercent: 18,
        description: 'Reads ADC / I2C sensor every 20ms and posts struct into FreeRTOS Queue',
        enabled: true,
        wdtEnabled: true,
        useQueue: true,
        queueName: 'qSensorTelemetry',
      },
      {
        id: 'task-cloud-consumer',
        name: 'Task_CloudConsumer',
        functionName: 'vTaskCloudConsumer',
        core: 0,
        priority: 2,
        stackDepthBytes: 4096,
        periodMs: 50,
        delayType: 'vTaskDelay',
        category: 'network',
        state: 'Blocked',
        cpuLoadPercent: 14,
        description: 'Pops sensor packets from Queue and streams to MQTT broker over network',
        enabled: true,
        wdtEnabled: false,
        useQueue: true,
        queueName: 'qSensorTelemetry',
      },
    ],
    queues: [
      {
        id: 'q-sensor-telemetry',
        name: 'qSensorTelemetry',
        itemType: 'SensorPacket_t',
        length: 32,
        sourceCore: 1,
        targetCore: 0,
        description: 'High-throughput FIFO buffer decoupling real-time sampling from network latency',
      },
    ],
    mutexes: [],
  },
  {
    id: 'audio-dsp-realtime',
    name: 'High-Speed Audio & DSP Pipeline',
    targetLevel: 'Advanced',
    description:
      'Ultra-low-latency I2S audio stream. Priority 6 on Core 1 guarantees zero audio dropouts or clicks while Core 0 handles flash/SD reads.',
    tasks: [
      {
        id: 'task-i2s-feeder',
        name: 'Task_I2S_Feeder',
        functionName: 'vTaskI2SDMAFeeder',
        core: 1,
        priority: 6,
        stackDepthBytes: 4096,
        periodMs: 2,
        delayType: 'vTaskDelayUntil',
        category: 'audio',
        state: 'Running',
        cpuLoadPercent: 42,
        description: 'Direct DMA buffer refill for PCM5102 / I2S DAC with zero jitter',
        enabled: true,
        wdtEnabled: true,
        useQueue: true,
        queueName: 'qAudioRingBuffer',
      },
      {
        id: 'task-sd-decoder',
        name: 'Task_SD_Decoder',
        functionName: 'vTaskSDCardDecoder',
        core: 0,
        priority: 3,
        stackDepthBytes: 8192,
        periodMs: 10,
        delayType: 'vTaskDelay',
        category: 'control',
        state: 'Ready',
        cpuLoadPercent: 26,
        description: 'Decodes WAV/MP3 chunks from Flash/SD and feeds the audio queue',
        enabled: true,
        wdtEnabled: false,
        useQueue: true,
        queueName: 'qAudioRingBuffer',
      },
    ],
    queues: [
      {
        id: 'q-audio-ring',
        name: 'qAudioRingBuffer',
        itemType: 'AudioBlock_t',
        length: 12,
        sourceCore: 0,
        targetCore: 1,
        description: 'Double-buffered audio chunk transport queue',
      },
    ],
    mutexes: [],
  },
];

interface RTOSStore {
  tasks: RTOSTaskItem[];
  queues: RTOSQueueItem[];
  mutexes: RTOSMutexItem[];
  telemetry: DualCoreTelemetry;
  selectedPreset: string;
  taskModalOpen: boolean;
  queueModalOpen: boolean;
  mutexModalOpen: boolean;
  codeExportModalOpen: boolean;
  editingTask: RTOSTaskItem | null;
  editingQueue: RTOSQueueItem | null;
  editingMutex: RTOSMutexItem | null;

  setTaskModalOpen: (open: boolean, taskToEdit?: RTOSTaskItem | null) => void;
  setQueueModalOpen: (open: boolean, queueToEdit?: RTOSQueueItem | null) => void;
  setMutexModalOpen: (open: boolean, mutexToEdit?: RTOSMutexItem | null) => void;
  setCodeExportModalOpen: (open: boolean) => void;

  addTask: (task: Omit<RTOSTaskItem, 'id' | 'cpuLoadPercent' | 'state'>) => void;
  updateTask: (id: string, updates: Partial<RTOSTaskItem>) => void;
  deleteTask: (id: string) => void;
  toggleTask: (id: string) => void;
  moveTaskToCore: (id: string, core: RTOSCoreId) => void;

  addQueue: (queue: Omit<RTOSQueueItem, 'id'>) => void;
  updateQueue: (id: string, updates: Partial<RTOSQueueItem>) => void;
  deleteQueue: (id: string) => void;

  addMutex: (mutex: Omit<RTOSMutexItem, 'id'>) => void;
  updateMutex: (id: string, updates: Partial<RTOSMutexItem>) => void;
  deleteMutex: (id: string) => void;

  applyPreset: (presetId: string) => void;
  getSafetyAnalysis: () => RTOSSafetyAnalysis;
  generateCppCode: () => string;
  generateHeaderCode: () => string;
  generateSimpleEasyRtosCode: () => string;
  injectIntoProject: () => Promise<boolean>;
}

export const useRTOSStore = create<RTOSStore>((set, get) => ({
  tasks: RTOS_PRESETS[0].tasks,
  queues: RTOS_PRESETS[0].queues,
  mutexes: RTOS_PRESETS[0].mutexes,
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
  queueModalOpen: false,
  mutexModalOpen: false,
  codeExportModalOpen: false,
  editingTask: null,
  editingQueue: null,
  editingMutex: null,

  setTaskModalOpen: (open, taskToEdit = null) => {
    set({ taskModalOpen: open, editingTask: taskToEdit });
  },

  setQueueModalOpen: (open, queueToEdit = null) => {
    set({ queueModalOpen: open, editingQueue: queueToEdit });
  },

  setMutexModalOpen: (open, mutexToEdit = null) => {
    set({ mutexModalOpen: open, editingMutex: mutexToEdit });
  },

  setCodeExportModalOpen: (open) => {
    set({ codeExportModalOpen: open });
  },

  addTask: (taskData) => {
    const newTask: RTOSTaskItem = {
      ...taskData,
      id: `task-${Date.now()}`,
      cpuLoadPercent: Math.floor(Math.random() * 15) + 5,
      state: 'Ready',
      delayType: taskData.delayType || 'vTaskDelay',
      wdtEnabled: taskData.wdtEnabled ?? false,
    };
    set((state) => ({ tasks: [...state.tasks, newTask] }));
    notificationService.success(`FreeRTOS Task "${newTask.name}" pinned to Core ${newTask.core === -1 ? 'ANY' : newTask.core}`);
  },

  updateTask: (id, updates) => {
    set((state) => ({
      tasks: state.tasks.map((t) => (t.id === id ? { ...t, ...updates } : t)),
    }));
    notificationService.info('Task parameters updated');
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
    const label = core === 0 ? 'Core 0 (PRO_CPU)' : core === 1 ? 'Core 1 (APP_CPU)' : 'Any Core';
    notificationService.info(`Task reassigned to ${label}`);
  },

  addQueue: (queueData) => {
    const newQueue: RTOSQueueItem = {
      ...queueData,
      id: `q-${Date.now()}`,
    };
    set((state) => ({ queues: [...state.queues, newQueue] }));
    notificationService.success(`Inter-Core Queue "${newQueue.name}" created`);
  },

  updateQueue: (id, updates) => {
    set((state) => ({
      queues: state.queues.map((q) => (q.id === id ? { ...q, ...updates } : q)),
    }));
    notificationService.info('Queue configuration updated');
  },

  deleteQueue: (id) => {
    set((state) => ({
      queues: state.queues.filter((q) => q.id !== id),
    }));
    notificationService.warning('Queue deleted');
  },

  addMutex: (mutexData) => {
    const newMutex: RTOSMutexItem = {
      ...mutexData,
      id: `mutex-${Date.now()}`,
      type: mutexData.type || 'mutex',
    };
    set((state) => ({ mutexes: [...state.mutexes, newMutex] }));
    notificationService.success(`FreeRTOS Semaphore/Mutex "${newMutex.name}" created`);
  },

  updateMutex: (id, updates) => {
    set((state) => ({
      mutexes: state.mutexes.map((m) => (m.id === id ? { ...m, ...updates } : m)),
    }));
    notificationService.info('Mutex updated');
  },

  deleteMutex: (id) => {
    set((state) => ({
      mutexes: state.mutexes.filter((m) => m.id !== id),
    }));
    notificationService.warning('Mutex deleted');
  },

  applyPreset: (presetId) => {
    const preset = RTOS_PRESETS.find((p) => p.id === presetId);
    if (preset) {
      set({
        tasks: preset.tasks,
        queues: preset.queues,
        mutexes: preset.mutexes,
        selectedPreset: presetId,
      });
      notificationService.success(`Applied "${preset.name}" preset`);
    }
  },

  getSafetyAnalysis: () => {
    const { tasks, mutexes } = get();
    const warnings: string[] = [];
    const recommendations: string[] = [];
    const priorityInversionRisks: string[] = [];

    const totalAllocatedStackBytes = tasks.reduce((sum, t) => sum + (t.enabled ? t.stackDepthBytes : 0), 0);

    // 1. Stack Size Checks
    tasks.forEach((t) => {
      if (t.enabled && t.stackDepthBytes < 2048) {
        warnings.push(`Task "${t.name}" has only ${t.stackDepthBytes} bytes stack. Minimum recommended for ESP32 is 2048B to avoid stack overflow.`);
      }
      if (t.enabled && t.category === 'network' && t.stackDepthBytes < 4096) {
        warnings.push(`Network task "${t.name}" typically requires ≥4096B stack depth for TCP/TLS buffers.`);
      }
    });

    // 2. High Frequency & Priority Check (Watchdog Starvation Risk)
    tasks.forEach((t) => {
      if (t.enabled && t.periodMs <= 10 && t.priority >= 5 && !t.wdtEnabled) {
        recommendations.push(`High-frequency task "${t.name}" (priority ${t.priority}, ${t.periodMs}ms) should enable ESP-IDF Task Watchdog Timer to prevent lockups.`);
      }
    });

    // 3. Priority Inversion Check
    mutexes.forEach((m) => {
      const sharingTasks = tasks.filter((t) => t.enabled && t.useMutex && t.mutexName === m.name);
      if (sharingTasks.length >= 2) {
        const priorities = sharingTasks.map((t) => t.priority);
        const maxP = Math.max(...priorities);
        const minP = Math.min(...priorities);
        if (maxP - minP >= 3) {
          priorityInversionRisks.push(
            `Mutex "${m.name}" is shared between Priority ${maxP} and Priority ${minP} tasks. FreeRTOS Mutex Priority Inheritance will protect against inversion.`
          );
        }
      }
    });

    let status: 'safe' | 'warning' | 'critical' = 'safe';
    if (warnings.length > 0) status = 'warning';
    if (warnings.some((w) => w.includes('overflow'))) status = 'critical';

    return {
      status,
      totalAllocatedStackBytes,
      warnings,
      recommendations,
      priorityInversionRisks,
    };
  },

  generateHeaderCode: () => {
    const { tasks, queues, mutexes } = get();
    return `/**
 * @file rtos_scheduler.h
 * @brief FreeRTOS Dual-Core SMP Task Scheduler & IPC Architecture
 * @target ESP32-WROOM-32 / ESP32-S3 (Xtensa Dual-Core SMP)
 *
 * Generated automatically by Aether Studio - FreeRTOS Dual-Core Task Studio.
 * Professional, thread-safe, production-ready dual-core firmware architecture.
 */

#pragma once

#include <Arduino.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "freertos/queue.h"
#include "freertos/semphr.h"
#include "freertos/event_groups.h"

#if defined(ESP32)
#include "esp_task_wdt.h"
#endif

// ============================================================================
// Core Pinning Affinity Definitions
// ============================================================================
#define RTOS_CORE_0_PRO   (0) // Protocol & Cloud CPU (Cellular 4G, WiFi, MQTT, Telemetry)
#define RTOS_CORE_1_APP   (1) // Application Real-Time CPU (Audio, UI, DSP, Fast Sensors)
#define RTOS_CORE_ANY    (-1) // FreeRTOS SMP Dynamic Load Balancing (tskNO_AFFINITY)

// ============================================================================
// Inter-Core Queue Handles
// ============================================================================
${queues.map((q) => `extern QueueHandle_t ${q.name}; // Length: ${q.length} x sizeof(${q.itemType})`).join('\n')}

// ============================================================================
// Thread-Safe Mutex & Semaphore Handles
// ============================================================================
${mutexes.map((m) => `extern SemaphoreHandle_t ${m.name}; // ${m.type || 'mutex'}: ${m.description}`).join('\n')}

// ============================================================================
// Task Handles
// ============================================================================
${tasks.map((t) => `extern TaskHandle_t handle_${t.name};`).join('\n')}

// ============================================================================
// Function Declarations
// ============================================================================
/**
 * @brief Initialize all IPC primitives and spawn pinned dual-core tasks.
 */
void rtosSchedulerInit();

/**
 * @brief Output real-time CPU load, stack high-water mark, and heap telemetry.
 */
void rtosPrintTaskTelemetry();

// Task Worker Function Prototypes
${tasks.map((t) => `void ${t.functionName}(void *pvParameters);`).join('\n')}
`;
  },

  generateCppCode: () => {
    const { tasks, queues, mutexes } = get();

    return `/**
 * @file rtos_scheduler.cpp
 * @brief Production Dual-Core Task Implementation & Core Affinity Bindings
 *
 * Generated automatically by Aether Studio - FreeRTOS Dual-Core Task Studio.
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
    Serial.println(F("[RTOS] Initializing FreeRTOS SMP Dual-Core Scheduler..."));

    // 1. Create Inter-Core Mutexes with Priority Inheritance
${mutexes
  .map((m) => {
    if (m.type === 'recursive_mutex') {
      return `    ${m.name} = xSemaphoreCreateRecursiveMutex();\n    configASSERT(${m.name} != nullptr);`;
    }
    if (m.type === 'binary_semaphore') {
      return `    ${m.name} = xSemaphoreCreateBinary();\n    configASSERT(${m.name} != nullptr);\n    xSemaphoreGive(${m.name});`;
    }
    return `    ${m.name} = xSemaphoreCreateMutex();\n    configASSERT(${m.name} != nullptr);`;
  })
  .join('\n')}

    // 2. Create Inter-Core Queues
${queues
  .map(
    (q) =>
      `    ${q.name} = xQueueCreate(${q.length}, sizeof(${q.itemType}));\n    configASSERT(${q.name} != nullptr);`
  )
  .join('\n')}

    // 3. Spawn and Pin Tasks to Specified Processor Cores
${tasks
  .filter((t) => t.enabled)
  .map((t) => {
    const coreStr = t.core === 0 ? 'RTOS_CORE_0_PRO' : t.core === 1 ? 'RTOS_CORE_1_APP' : 'tskNO_AFFINITY';
    return `    xTaskCreatePinnedToCore(
        ${t.functionName},
        "${t.name}",
        ${t.stackDepthBytes},
        nullptr,
        ${t.priority},
        &handle_${t.name},
        ${coreStr}
    );
    configASSERT(handle_${t.name} != nullptr);`;
  })
  .join('\n\n')}

    Serial.println(F("[RTOS] All tasks successfully spawned and active across Core 0 and Core 1."));
}

// ============================================================================
// Diagnostic Telemetry Monitor
// ============================================================================
void rtosPrintTaskTelemetry() {
    Serial.println(F("\\n--- FreeRTOS Dual-Core Telemetry ---"));
    Serial.printf("Free Heap: %u bytes (Min Ever: %u bytes)\\n", ESP.getFreeHeap(), ESP.getMinFreeHeap());
#if defined(ESP32)
    Serial.printf("Core 0 Free Heap: %u bytes\\n", heap_caps_get_free_size(MALLOC_CAP_INTERNAL));
#endif

${tasks
  .filter((t) => t.enabled)
  .map(
    (t) => `    if (handle_${t.name} != nullptr) {
        UBaseType_t wm = uxTaskGetStackHighWaterMark(handle_${t.name});
        Serial.printf("  - %-20s [Core %d] Stack Margin: %u bytes remaining\\n", "${t.name}", ${t.core}, (unsigned int)(wm * sizeof(StackType_t)));
    }`
  )
  .join('\n')}
    Serial.println(F("-------------------------------------\\n"));
}

// ============================================================================
// Task Implementations
// ============================================================================
${tasks
  .map((t) => {
    const isJitterFree = t.delayType === 'vTaskDelayUntil';
    return `/**
 * @brief ${t.description}
 * Core Affinity: ${t.core === 0 ? 'Core 0 (PRO_CPU)' : t.core === 1 ? 'Core 1 (APP_CPU)' : 'Any Core'} | Priority: ${t.priority}
 */
void ${t.functionName}(void *pvParameters) {
    (void)pvParameters;
    Serial.printf("[RTOS] %s initialized on Core %d\\n", "${t.name}", xPortGetCoreID());

${
  isJitterFree
    ? `    TickType_t xLastWakeTime = xTaskGetTickCount();
    const TickType_t xFrequency = pdMS_TO_TICKS(${t.periodMs});`
    : `    const TickType_t xDelay = pdMS_TO_TICKS(${t.periodMs});`
}

${
  t.wdtEnabled
    ? `    // Subscribe task to Watchdog Timer
    esp_task_wdt_add(nullptr);`
    : ''
}

    for (;;) {
${
  t.wdtEnabled
    ? `        // Reset watchdog timer on every iteration
        esp_task_wdt_reset();`
    : ''
}
${
  t.useMutex && t.mutexName
    ? `        // Thread-safe critical section lock
        if (xSemaphoreTake(${t.mutexName}, pdMS_TO_TICKS(50)) == pdTRUE) {
            // Access shared resource safely
            xSemaphoreGive(${t.mutexName});
        }`
    : ''
}
${
  t.useQueue && t.queueName
    ? `        // Inter-Core Queue interaction snippet
        // xQueueSend(${t.queueName}, &data, pdMS_TO_TICKS(10));`
    : ''
}
        // TODO: Place your primary worker logic here

${
  isJitterFree
    ? `        // Jitter-free exact periodic delay
        vTaskDelayUntil(&xLastWakeTime, xFrequency);`
    : `        // Relative periodic delay
        vTaskDelay(xDelay);`
}
    }

    // Defensive cleanup
    vTaskDelete(nullptr);
}`;
  })
  .join('\n\n')}
`;
  },

  generateSimpleEasyRtosCode: () => {
    return `// ============================================================================
// EasyRTOS: Ultra-Simple 2-Line Dual-Core FreeRTOS Wrapper
// ============================================================================

#include <Arduino.h>

void myInternetTask() {
    // RUNS ON CORE 0 (Network, Cellular, WiFi, Cloud)
    // Even if this task takes 5 seconds waiting for cloud, Core 1 never lags!
    Serial.printf("Core 0 is syncing data... [Core: %d]\\n", xPortGetCoreID());
}

void myHardwareTask() {
    // RUNS ON CORE 1 (Audio, Display, Buttons, LEDs)
    // Instant, glitch-free response for audio and hardware
    Serial.printf("Core 1 is running audio & UI! [Core: %d]\\n", xPortGetCoreID());
}

void setup() {
    Serial.begin(115200);

    // --- Start dual-core execution in 2 clean lines: ---
    // Core 0: run myInternetTask every 100 milliseconds
    xTaskCreatePinnedToCore([](void*){ for(;;) { myInternetTask(); vTaskDelay(pdMS_TO_TICKS(100)); } }, "NetTask", 4096, NULL, 2, NULL, 0);

    // Core 1: run myHardwareTask every 20 milliseconds
    xTaskCreatePinnedToCore([](void*){ for(;;) { myHardwareTask(); vTaskDelay(pdMS_TO_TICKS(20)); } }, "HWTask",  4096, NULL, 4, NULL, 1);
}

void loop() {
    // Empty: both workers execute automatically in background!
}
`;
  },

  injectIntoProject: async () => {
    if (typeof window === 'undefined' || !window.ideBackend?.fs?.writeFile) {
      notificationService.warning('Direct file injection requires the desktop IDE environment');
      return false;
    }

    const { generateHeaderCode, generateCppCode } = get();
    try {
      await window.ideBackend.fs.writeFile('include/rtos_scheduler.h', generateHeaderCode());
      await window.ideBackend.fs.writeFile('src/rtos_scheduler.cpp', generateCppCode());
      notificationService.success('Injected "include/rtos_scheduler.h" & "src/rtos_scheduler.cpp" into project!');
      return true;
    } catch (err: any) {
      notificationService.error(`Failed to inject files: ${err?.message || err}`);
      return false;
    }
  },
}));
