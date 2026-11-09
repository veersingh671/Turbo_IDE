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
        stage: 'Compiling source files (esp32dev)...',
        percentage: 15,
        totalTimeSeconds: 0,
        ramUsageBytes: 38920,
        ramMaxBytes: 327680,
        flashUsageBytes: 284120,
        flashMaxBytes: 1310720,
        logs: [
          '[PlatformIO] Processing esp32dev (platform: espressif32, board: esp32dev, framework: arduino)',
          'xtensa-esp32-elf-g++ -o .pio/build/esp32dev/src/main.cpp.o -c src/main.cpp',
        ],
      },
    });

    // Simulate real compilation stages
    await new Promise((r) => setTimeout(r, 800));
    set((state) => ({
      buildProgress: {
        ...state.buildProgress,
        stage: 'Compiling framework and core drivers...',
        percentage: 45,
        logs: [...state.buildProgress.logs, 'Compiling .pio/build/esp32dev/FrameworkArduino/*.cpp'],
      },
    }));

    await new Promise((r) => setTimeout(r, 900));
    set((state) => ({
      buildProgress: {
        ...state.buildProgress,
        stage: 'Linking firmware binary (.elf)...',
        percentage: 80,
        logs: [...state.buildProgress.logs, 'Linking .pio/build/esp32dev/firmware.elf'],
      },
    }));

    await new Promise((r) => setTimeout(r, 700));
    set((state) => ({
      buildProgress: {
        status: 'success',
        stage: 'Build Succeeded',
        percentage: 100,
        totalTimeSeconds: 2.4,
        ramUsageBytes: 42104,
        ramMaxBytes: 327680,
        flashUsageBytes: 298450,
        flashMaxBytes: 1310720,
        logs: [
          ...state.buildProgress.logs,
          'Building .pio/build/esp32dev/firmware.bin',
          'RAM:   [=         ]  12.8% (used 42104 bytes from 327680 bytes)',
          'Flash: [==        ]  22.8% (used 298450 bytes from 1310720 bytes)',
          'SUCCESS: Build took 2.40 seconds',
        ],
      },
    }));
  },

  startUpload: async () => {
    const { startBuild, boardConfig } = get();
    await startBuild();

    set((state) => ({
      buildProgress: {
        ...state.buildProgress,
        status: 'building',
        stage: `Flashing via ${boardConfig.uploadProtocol} to ${boardConfig.port} @ ${boardConfig.uploadSpeed}bps...`,
        percentage: 60,
        logs: [
          ...state.buildProgress.logs,
          `Connecting to ESP32 on ${boardConfig.port}...`,
          'Chip is ESP32-D0WDQ6 (revision v1.0)',
          'Auto-detected Flash size: 4MB',
          'Writing at 0x00010000... (100%)',
          'Hash of data verified.',
        ],
      },
    }));

    await new Promise((r) => setTimeout(r, 1200));
    set((state) => ({
      buildProgress: {
        ...state.buildProgress,
        status: 'success',
        stage: 'Upload Complete - Device Rebooted',
        percentage: 100,
        logs: [
          ...state.buildProgress.logs,
          'Hard resetting via RTS pin...',
          'SUCCESS: Firmware uploaded successfully.',
        ],
      },
    }));
  },

  cleanBuild: async () => {
    set({
      buildProgress: {
        status: 'idle',
        stage: 'Cleaned build cache',
        percentage: 0,
        totalTimeSeconds: 0,
        logs: ['[PlatformIO] Removed .pio/build/ directory artifacts.'],
      },
    });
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
