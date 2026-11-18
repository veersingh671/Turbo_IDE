export type RTOSCoreId = 0 | 1 | -1; // 0 = Core 0 (PRO_CPU), 1 = Core 1 (APP_CPU), -1 = Any Core (tskNO_AFFINITY)

export type RTOSTaskState = 'Running' | 'Ready' | 'Blocked' | 'Suspended';

export type RTOSTaskCategory =
  | 'network'
  | 'audio'
  | 'ui'
  | 'sensor'
  | 'control'
  | 'telemetry'
  | 'system';

export type RTOSDelayType = 'vTaskDelay' | 'vTaskDelayUntil';

export interface RTOSTaskItem {
  id: string;
  name: string;
  functionName: string;
  core: RTOSCoreId;
  priority: number; // 0 to 24 (configMAX_PRIORITIES - 1)
  stackDepthBytes: number; // e.g. 2048, 4096, 8192
  periodMs: number; // Execution period or delay in ms
  delayType?: RTOSDelayType; // Jitter-free vTaskDelayUntil vs relative vTaskDelay
  category: RTOSTaskCategory;
  state: RTOSTaskState;
  cpuLoadPercent: number;
  description: string;
  enabled: boolean;
  wdtEnabled?: boolean; // ESP Task Watchdog Timer protection
  useQueue?: boolean;
  queueName?: string;
  useMutex?: boolean;
  mutexName?: string;
  useNotification?: boolean; // Lightweight FreeRTOS Direct Task Notifications
}

export interface RTOSQueueItem {
  id: string;
  name: string;
  itemType: string;
  length: number;
  sourceCore: RTOSCoreId;
  targetCore: RTOSCoreId;
  description: string;
}

export type RTOSMutexType = 'mutex' | 'binary_semaphore' | 'counting_semaphore' | 'recursive_mutex';

export interface RTOSMutexItem {
  id: string;
  name: string;
  type?: RTOSMutexType;
  description: string;
}

export interface DualCoreTelemetry {
  core0CpuPercent: number;
  core1CpuPercent: number;
  freeHeapBytes: number;
  minEverFreeHeapBytes: number;
  uptimeSeconds: number;
  activeTaskCount: number;
}

export interface RTOSPreset {
  id: string;
  name: string;
  targetLevel: 'Beginner' | 'Intermediate' | 'Advanced' | 'Production';
  description: string;
  tasks: RTOSTaskItem[];
  queues: RTOSQueueItem[];
  mutexes: RTOSMutexItem[];
}

export interface RTOSSafetyAnalysis {
  status: 'safe' | 'warning' | 'critical';
  totalAllocatedStackBytes: number;
  warnings: string[];
  recommendations: string[];
  priorityInversionRisks: string[];
}
