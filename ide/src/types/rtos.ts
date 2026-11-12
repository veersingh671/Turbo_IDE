export type RTOSCoreId = 0 | 1 | -1; // 0 = Core 0 (PRO_CPU), 1 = Core 1 (APP_CPU), -1 = Any Core (No Affinity)

export type RTOSTaskState = 'Running' | 'Ready' | 'Blocked' | 'Suspended';

export type RTOSTaskCategory =
  | 'network'
  | 'audio'
  | 'ui'
  | 'sensor'
  | 'control'
  | 'telemetry'
  | 'system';

export interface RTOSTaskItem {
  id: string;
  name: string;
  functionName: string;
  core: RTOSCoreId;
  priority: number; // 0 to 24 (configMAX_PRIORITIES - 1)
  stackDepthBytes: number; // e.g. 2048, 4096, 8192
  periodMs: number; // Execution period or delay
  category: RTOSTaskCategory;
  state: RTOSTaskState;
  cpuLoadPercent: number;
  description: string;
  enabled: boolean;
  useQueue?: boolean;
  queueName?: string;
  useMutex?: boolean;
  mutexName?: string;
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

export interface RTOSMutexItem {
  id: string;
  name: string;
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
