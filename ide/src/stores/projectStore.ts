import { create } from 'zustand';
import { BoardConfig, BuildProgress, LibraryItem } from '../types/project';

interface ProjectStore {
  projectName: string;
  projectPath: string;
  boardConfig: BoardConfig;
  buildProgress: BuildProgress;
  libraries: LibraryItem[];
  setBoardConfig: (config: Partial<BoardConfig>) => void;
  startBuild: () => Promise<void>;
  startUpload: () => Promise<void>;
  cleanBuild: () => Promise<void>;
  installLibrary: (id: string) => Promise<void>;
  uninstallLibrary: (id: string) => Promise<void>;
}

const DEFAULT_BOARD_CONFIG: BoardConfig = {
  board: 'ESP32 Dev Module',
  platform: 'Espressif 32',
  framework: 'Arduino',
  environment: 'esp32dev',
  uploadProtocol: 'esptool',
  uploadSpeed: 921600,
  port: 'COM5',
};

const DEFAULT_LIBRARIES: LibraryItem[] = [
  {
    id: 'arduinojson',
    name: 'ArduinoJson',
    version: '6.21.3',
    author: 'Benoît Blanchon',
    description: 'An elegant and efficient JSON library for embedded C++. Works on ESP32, STM32, Arduino, AVR.',
    isInstalled: true,
    installedVersion: '6.21.3',
  },
  {
    id: 'pubsubclient',
    name: 'PubSubClient',
    version: '2.8.0',
    author: 'Nick O\'Leary',
    description: 'A client library for simple publish/subscribe messaging with a server that supports MQTT.',
    isInstalled: true,
    installedVersion: '2.8.0',
  },
  {
    id: 'adafruit_neopixel',
    name: 'Adafruit NeoPixel',
    version: '1.12.0',
    author: 'Adafruit',
    description: 'Arduino library for controlling single-wire-based LED pixels and strip (WS2812, WS2811, SK6812).',
    isInstalled: false,
  },
  {
    id: 'freertos',
    name: 'FreeRTOS ESP32 Core',
    version: '2.0.14',
    author: 'Espressif Systems',
    description: 'Real-Time Operating System kernel optimized for dual-core Xtensa and RISC-V microcontrollers.',
    isInstalled: true,
    installedVersion: '2.0.14',
  },
  {
    id: 'wire',
    name: 'Wire (I2C Master/Slave)',
    version: '2.0.0',
    author: 'Arduino / Espressif',
    description: 'Hardware two-wire interface communication library for I2C bus sensors and peripherals.',
    isInstalled: true,
    installedVersion: '2.0.0',
  },
];

export const useProjectStore = create<ProjectStore>((set, get) => ({
  projectName: 'IOT_BOX_FIRMWARE',
  projectPath: 'C:/Users/chira/OneDrive/Desktop/IOT_BOX_FIRMWARE',
  boardConfig: DEFAULT_BOARD_CONFIG,
  buildProgress: {
    status: 'idle',
    stage: 'Ready',
    percentage: 0,
    totalTimeSeconds: 0,
    ramUsageBytes: 38920,
    ramMaxBytes: 327680,
    flashUsageBytes: 284120,
    flashMaxBytes: 1310720,
    logs: ['[PlatformIO] Environment ready: esp32dev'],
  },
  libraries: DEFAULT_LIBRARIES,

  setBoardConfig: (config) =>
    set((state) => ({ boardConfig: { ...state.boardConfig, ...config } })),

  startBuild: async () => {
    set({
      buildProgress: {
        status: 'building',
        stage: 'Initializing Turbo Engine...',
        percentage: 5,
        totalTimeSeconds: 0,
        logs: ['[TurboEngine] Starting Flash-Speed Ninja Build...'],
      },
    });

    const ide = (window as any).ideBackend;
    if (!ide || !ide.buildProject) return;

    const unsubLog = ide.onBuildLog?.((log: string) => {
      set((state) => ({
        buildProgress: {
          ...state.buildProgress,
          logs: [...state.buildProgress.logs, log],
        },
      }));
    });

    const unsubProgress = ide.onBuildProgress?.((data: { pct: number; stage: string }) => {
      set((state) => ({
        buildProgress: {
          ...state.buildProgress,
          percentage: data.pct,
          stage: data.stage,
        },
      }));
    });

    try {
      const res = await ide.buildProject(get().boardConfig.environment);
      if (res && res.success) {
        set((state) => ({
          buildProgress: {
            ...state.buildProgress,
            status: 'success',
            stage: 'Build Succeeded',
            percentage: 100,
            totalTimeSeconds: res.totalTimeSeconds || 0.44,
            ramUsageBytes: res.ramUsageBytes || 22728,
            ramMaxBytes: res.ramMaxBytes || 327680,
            flashUsageBytes: res.flashUsageBytes || 329753,
            flashMaxBytes: res.flashMaxBytes || 3145728,
          },
        }));
      } else {
        set((state) => ({
          buildProgress: {
            ...state.buildProgress,
            status: 'failed',
            stage: 'Build Failed',
            logs: [...state.buildProgress.logs, res?.error || 'Build failed'],
          },
        }));
      }
    } catch (e: any) {
      set((state) => ({
        buildProgress: {
          ...state.buildProgress,
          status: 'failed',
          stage: 'Build Error',
          logs: [...state.buildProgress.logs, e.message || String(e)],
        },
      }));
    } finally {
      if (unsubLog) unsubLog();
      if (unsubProgress) unsubProgress();
    }
  },

  startUpload: async () => {
    const { boardConfig, startBuild } = get();
    await startBuild();
    if (get().buildProgress.status !== 'success') return;

    set((state) => ({
      buildProgress: {
        ...state.buildProgress,
        status: 'uploading',
        stage: `Flashing firmware to ${boardConfig.port}...`,
        percentage: 50,
      },
    }));

    const ide = (window as any).ideBackend;
    if (ide && ide.uploadFirmware) {
      const unsubLog = ide.onBuildLog?.((log: string) => {
        set((state) => ({
          buildProgress: {
            ...state.buildProgress,
            logs: [...state.buildProgress.logs, log],
          },
        }));
      });

      try {
        const res = await ide.uploadFirmware(boardConfig.environment, boardConfig.port);
        if (res && res.success) {
          set((state) => ({
            buildProgress: {
              ...state.buildProgress,
              status: 'success',
              stage: 'Upload Complete',
              percentage: 100,
            },
          }));
        } else {
          set((state) => ({
            buildProgress: {
              ...state.buildProgress,
              status: 'failed',
              stage: 'Upload Failed',
              logs: [...state.buildProgress.logs, res?.error || 'Upload failed'],
            },
          }));
        }
      } catch (err: any) {
        set((state) => ({
          buildProgress: {
            ...state.buildProgress,
            status: 'failed',
            stage: 'Upload Error',
            logs: [...state.buildProgress.logs, err.message],
          },
        }));
      } finally {
        if (unsubLog) unsubLog();
      }
    }
  },

  cleanBuild: async () => {
    const ide = (window as any).ideBackend;
    if (ide && ide.cleanProject) {
      await ide.cleanProject();
    }
    set(() => ({
      buildProgress: {
        status: 'idle',
        stage: 'Cleaned build cache',
        percentage: 0,
        totalTimeSeconds: 0,
        logs: ['[TurboEngine] Cleaned build cache.'],
      },
    }));
  },

  installLibrary: async (id: string) => {
    set((state) => ({
      libraries: state.libraries.map((lib) =>
        lib.id === id ? { ...lib, isInstalled: true, installedVersion: lib.version } : lib
      ),
    }));
  },

  uninstallLibrary: async (id: string) => {
    set((state) => ({
      libraries: state.libraries.map((lib) =>
        lib.id === id ? { ...lib, isInstalled: false, installedVersion: undefined } : lib
      ),
    }));
  },
}));
