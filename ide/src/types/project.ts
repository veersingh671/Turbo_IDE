export interface BoardConfig {
  board: string;
  platform: string;
  framework: string;
  environment: string;
  uploadProtocol: string;
  uploadSpeed: number;
  port: string;
  cpuFreq?: string;
  coreDebugLevel?: string;
  eventsRunOn?: string;
  arduinoRunsOn?: string;
  flashFreq?: string;
  flashMode?: string;
  flashSize?: string;
  eraseAllFlash?: 'Disabled' | 'Enabled';
  partitionScheme?: string;
  psram?: string;
  jtagAdapter?: string;
  zigbeeMode?: string;
  optimizeForDebugging?: boolean;
}

export interface BuildProgress {
  status: 'idle' | 'building' | 'uploading' | 'success' | 'failed';
  stage: string;
  percentage: number;
  totalTimeSeconds: number;
  failureExplanation?: BuildFailureExplanation;
  ramUsageBytes?: number;
  ramMaxBytes?: number;
  flashUsageBytes?: number;
  flashMaxBytes?: number;
  logs: string[];
}

export interface BuildFailureExplanation {
  title: string;
  reason: string;
  nextStep: string;
  detail?: string;
}

export interface LibraryItem {
  id: string;
  name: string;
  version: string;
  author: string;
  description: string;
  isInstalled: boolean;
  installedVersion?: string;
  homepage?: string;
  packageSpec?: string;
  versions?: string[];
  selectedVersion?: string;
  installSource?: 'platformio' | 'local_zip' | 'arduino' | 'builtin' | 'turbo_lib' | 'arduino_registry' | 'platformio_registry';
  installSources?: Array<'platformio' | 'local_zip' | 'arduino' | 'builtin' | 'turbo_lib' | 'arduino_registry' | 'platformio_registry'>;
  registrySource?: 'arduino_registry' | 'platformio_registry';
  downloadUrl?: string;
  versionUrls?: Record<string, string>;
  category?: string;
  stars?: number;
  headers?: string[];
  keywords?: string[];
  installedPath?: string;
  hasInstalledFiles?: boolean;
  isConfigured?: boolean;
}
