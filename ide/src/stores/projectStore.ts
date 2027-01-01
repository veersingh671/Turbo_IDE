import { create } from 'zustand';
import { BoardConfig, BuildProgress, LibraryItem } from '../types/project';
import { FileTreeItemData } from '../types/editor';
import { useDeviceStore } from './deviceStore';
import { useEditorStore } from './editorStore';
import { useSettingsStore } from './settingsStore';
import { useAppStore } from './appStore';
import { usePanelStore } from './panelStore';
import { useToolchainStore } from './toolchainStore';
import { BOARD_DEFINITIONS, DEFAULT_ESP32_TOOL_OPTIONS, getBoardToolDefaults, normalizeBoardId } from '../constants/esp32Tools';
import { explainBuildFailure, parseBuildProblems } from '../utils/buildFailureExplainer';

interface ProjectStore {
  projectName: string;
  projectPath: string;
  boardConfig: BoardConfig;
  buildProgress: BuildProgress;
  libraries: LibraryItem[];
  onlineLibraries: LibraryItem[];
  onlineSearching: boolean;
  onlineSearchQuery: string;
  onlineWarnings: string[];
  fileTree: FileTreeItemData[];
  setProjectPath: (path: string, name?: string) => void;
  hydrateBoardConfigFromProject: (projectPath?: string) => Promise<void>;
  syncWorkspaceFromBackend: () => Promise<void>;
  closeWorkspace: () => Promise<void>;
  loadDirectoryChildren: (dirPath: string) => Promise<void>;
  setBoardConfig: (config: Partial<BoardConfig>) => void;
  restoreBoardForPort: (port: string) => BoardConfig | null;
  selectPortWithBoardRestore: (port: string) => { port: string; restoredBoard: string | null };
  getRememberedBoardForPort: (port: string) => BoardConfig | null;
  clearBoardSelection: () => void;
  startBuild: () => Promise<void>;
  startUpload: (options?: { useProgrammer?: boolean }) => Promise<void>;
  cleanBuild: (options?: { includeSharedCache?: boolean }) => Promise<{
    success: boolean;
    freedBytes?: number;
    formattedSize?: string;
    clearedPaths?: string[];
    error?: string;
  }>;
  openProjectFolder: () => Promise<any>;
  createNewProject: (params: { name: string; board: string; framework: string; template?: string; location?: string }) => Promise<any>;
  convertInoSketch: (options?: {
    inoPath?: string;
    asNewProject?: boolean;
    targetEnv?: string;
    destinationDir?: string;
    projectName?: string;
    selectedLibraries?: any[];
    autoAddLibraries?: boolean;
    autoCopyArduinoLibs?: boolean;
    importAccompanyingFiles?: boolean;
    isolateSketch?: boolean;
  } | string) => Promise<any>;
  analyzeInoSketch: (inoPath?: string) => Promise<any>;
  restoreOriginalFirmware: () => Promise<any>;
  loadFileTree: () => Promise<void>;
  loadLibraries: () => Promise<void>;
  searchOnlineLibraries: (options?: {
    query?: string;
    source?: 'all' | 'arduino_registry' | 'platformio_registry';
    limit?: number;
    forceRefresh?: boolean;
  }) => Promise<{ success: boolean; libraries: LibraryItem[]; warnings?: string[] }>;
  getLibraryExamples: (library: Pick<LibraryItem, 'id' | 'name' | 'packageSpec'>) => Promise<{
    success: boolean;
    examples?: Array<{ name: string; path: string }>;
    error?: string;
  }>;
  setLibraryVersion: (id: string, version: string) => void;
  loadLibraryVersions: (lib: Pick<LibraryItem, 'id' | 'name' | 'packageSpec'>) => Promise<void>;
  installLibrary: (id: string, version?: string, item?: LibraryItem) => Promise<any>;
  uninstallLibrary: (id: string, item?: LibraryItem) => Promise<any>;
  installZipLibrary: (zipFilePath?: string) => Promise<any>;
  installGitLibrary: (repoUrl: string, branch?: string) => Promise<any>;
}

const DEFAULT_BOARD_CONFIG: BoardConfig = {
  board: '',
  platform: '',
  framework: '',
  environment: '',
  uploadProtocol: 'esptool',
  uploadSpeed: 921600,
  port: '',
  ...DEFAULT_ESP32_TOOL_OPTIONS,
};

const PORT_BOARD_PROFILES_KEY = 'ide-port-board-profiles';

interface PortBoardProfile {
  board: string;
  platform: string;
  framework: string;
  environment: string;
  uploadProtocol: string;
  uploadSpeed: number;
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

function readPortBoardProfiles(): Record<string, PortBoardProfile> {
  try {
    const raw = localStorage.getItem(PORT_BOARD_PROFILES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function isBluetoothPortName(portName: string): boolean {
  const entry = useDeviceStore.getState().availablePorts.find((p) => p.port === portName);
  return Boolean(entry && /bluetooth|bthmodem/i.test(`${entry.description || ''} ${entry.manufacturer || ''}`));
}

function savePortBoardProfile(portName: string, config: BoardConfig): void {
  const trimmedPort = portName.trim();
  if (!trimmedPort || !config.board || isBluetoothPortName(trimmedPort)) return;
  try {
    const profiles = readPortBoardProfiles();
    profiles[trimmedPort] = {
      board: config.board,
      platform: config.platform,
      framework: config.framework,
      environment: config.environment,
      uploadProtocol: config.uploadProtocol,
      uploadSpeed: config.uploadSpeed,
      cpuFreq: config.cpuFreq,
      coreDebugLevel: config.coreDebugLevel,
      eventsRunOn: config.eventsRunOn,
      arduinoRunsOn: config.arduinoRunsOn,
      flashFreq: config.flashFreq,
      flashMode: config.flashMode,
      flashSize: config.flashSize,
      eraseAllFlash: config.eraseAllFlash,
      partitionScheme: config.partitionScheme,
      psram: config.psram,
      jtagAdapter: config.jtagAdapter,
      zigbeeMode: config.zigbeeMode,
      optimizeForDebugging: config.optimizeForDebugging,
    };
    localStorage.setItem(PORT_BOARD_PROFILES_KEY, JSON.stringify(profiles));
  } catch {
    // Ignore storage failures cleanly
  }
}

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

const MAX_BUILD_LOGS = 2500;

function subscribeBatchedBuildLogs(
  ide: any,
  set: (fn: (state: ProjectStore) => Partial<ProjectStore>) => void
) {
  let pending: string[] = [];
  let timer: number | null = null;

  const flush = () => {
    if (timer !== null) {
      window.clearTimeout(timer);
      timer = null;
    }
    if (pending.length === 0) return;
    const batch = pending;
    pending = [];
    set((state) => ({
      buildProgress: {
        ...state.buildProgress,
        logs: [...state.buildProgress.logs, ...batch].slice(-MAX_BUILD_LOGS),
      },
    }));
  };

  const unsub = ide?.onBuildLog?.((log: string) => {
    pending.push(log);
    if (timer === null) {
      timer = window.setTimeout(flush, 40);
    }
  });

  return {
    flush,
    dispose: () => {
      flush();
      if (unsub) unsub();
    },
  };
}

function mergeDirectoryChildren(
  items: FileTreeItemData[],
  targetPath: string,
  children: FileTreeItemData[]
): FileTreeItemData[] {
  return items.map((item) => {
    if (item.path === targetPath && item.isDirectory) {
      return { ...item, children, isLazy: false, hasChildren: children.length > 0 };
    }
    if (item.isDirectory && item.children && item.children.length > 0 && targetPath.startsWith(`${item.path}/`)) {
      return { ...item, children: mergeDirectoryChildren(item.children, targetPath, children) };
    }
    return item;
  });
}

export const useProjectStore = create<ProjectStore>((set, get) => ({
  projectName: 'Welcome',
  projectPath: '',
  boardConfig: DEFAULT_BOARD_CONFIG,
  fileTree: [],
  buildProgress: {
    status: 'idle',
    stage: 'Ready',
    percentage: 0,
    totalTimeSeconds: 0,
    ramUsageBytes: 0,
    ramMaxBytes: 0,
    flashUsageBytes: 0,
    flashMaxBytes: 0,
    logs: ['[PlatformIO] Environment ready: esp32dev'],
  },
  libraries: DEFAULT_LIBRARIES,
  onlineLibraries: [],
  onlineSearching: false,
  onlineSearchQuery: '',
  onlineWarnings: [],

  setProjectPath: (projectPath: string, name?: string) => {
    const projectName = name || projectPath.split(/[/\\]/).pop() || 'Project';
    set({ projectPath, projectName });
    const ide = (window as any).ideBackend;
    const syncAfterBackend = async () => {
      if (ide?.setProjectPath && projectPath) {
        try {
          await ide.setProjectPath(projectPath);
        } catch {}
      }
      await Promise.all([
        get().loadFileTree(),
        get().loadLibraries(),
        get().hydrateBoardConfigFromProject(projectPath),
        useEditorStore.getState().hydrateWorkspaceFiles(),
      ]);
    };
    void syncAfterBackend();
  },

  hydrateBoardConfigFromProject: async (explicitPath?: string) => {
    const ide = (window as any).ideBackend;
    if (!ide?.getBoardConfig) return;
    const targetPath = explicitPath || get().projectPath;
    try {
      const res = await ide.getBoardConfig({
        path: targetPath || undefined,
        env: get().boardConfig.environment || undefined,
      });
      if (!res?.success) return;
      const boardId = String(res.boardId || res.board || '').trim();
      const env = String(res.environment || boardId || '').trim();
      const normalizedEnv = normalizeBoardId(env);
      const normalizedBoardId = normalizeBoardId(boardId);
      const definition = BOARD_DEFINITIONS.find(
        (b) =>
          b.env === env ||
          b.env === boardId ||
          b.env === normalizedEnv ||
          b.env === normalizedBoardId ||
          b.name === boardId ||
          b.name === res.board
      );
      const defaults = getBoardToolDefaults(env || boardId);
      const frameworkLabel =
        definition?.framework ||
        (String(res.framework || '').toLowerCase() === 'arduino'
          ? 'Arduino'
          : res.framework || '');
      const nextConfig: BoardConfig = {
        ...DEFAULT_ESP32_TOOL_OPTIONS,
        ...defaults,
        board: definition?.name || boardId || res.board || '',
        platform: definition?.platform || res.platform || '',
        framework: frameworkLabel,
        environment: definition?.env || env,
        uploadProtocol: res.uploadProtocol || defaults.uploadProtocol || 'esptool',
        uploadSpeed: Number(res.uploadSpeed) || defaults.uploadSpeed || 921600,
        port: get().boardConfig.port,
        ...(res.cpuFreq ? { cpuFreq: res.cpuFreq } : {}),
        ...(res.coreDebugLevel ? { coreDebugLevel: res.coreDebugLevel } : {}),
        ...(res.eventsRunOn ? { eventsRunOn: res.eventsRunOn } : {}),
        ...(res.arduinoRunsOn ? { arduinoRunsOn: res.arduinoRunsOn } : {}),
        ...(res.flashFreq ? { flashFreq: res.flashFreq } : {}),
        ...(res.flashMode ? { flashMode: res.flashMode } : {}),
        ...(res.flashSize ? { flashSize: res.flashSize } : {}),
        ...(res.eraseAllFlash ? { eraseAllFlash: res.eraseAllFlash } : {}),
        ...(res.partitionScheme ? { partitionScheme: res.partitionScheme } : {}),
        ...(res.psram ? { psram: res.psram } : {}),
        ...(res.jtagAdapter ? { jtagAdapter: res.jtagAdapter } : {}),
        ...(res.zigbeeMode ? { zigbeeMode: res.zigbeeMode } : {}),
        ...(typeof res.optimizeForDebugging === 'boolean'
          ? { optimizeForDebugging: res.optimizeForDebugging }
          : {}),
      };
      set({ boardConfig: nextConfig });
    } catch (err) {
      console.warn('Failed to hydrate board configuration from platformio.ini:', err);
    }
  },

  syncWorkspaceFromBackend: async () => {
    const ide = (window as any).ideBackend;
    if (ide?.getWorkspaceInfo) {
      try {
        const info = await ide.getWorkspaceInfo();
        if (!info?.hasWorkspace) {
          set({ projectPath: '', projectName: 'Welcome', fileTree: [] });
          return;
        }
        if (info.path) {
          set({
            projectPath: info.path,
            projectName: info.name || info.path.split(/[/\\]/).pop() || 'Workspace',
          });
        }
      } catch (err) {
        console.error('Failed to read workspace info:', err);
      }
    } else if (ide?.getCurrentProjectPath) {
      try {
        const backendPath = await ide.getCurrentProjectPath();
        if (backendPath && typeof backendPath === 'string') {
          const name = backendPath.split(/[/\\]/).pop() || 'Workspace';
          set({ projectPath: backendPath, projectName: name });
        }
      } catch (err) {
        console.error('Failed to sync workspace path:', err);
      }
    }
    await get().loadFileTree();
    await get().loadLibraries();
    await get().hydrateBoardConfigFromProject(get().projectPath || undefined);
    await useEditorStore.getState().hydrateWorkspaceFiles();
  },

  closeWorkspace: async () => {
    const ide = (window as any).ideBackend;
    if (ide?.closeWorkspace) {
      try {
        await ide.closeWorkspace();
      } catch {
        // Ignore IPC close failures
      }
    }
    useEditorStore.getState().closeAllFiles();
    useAppStore.getState().setSidebarVisible(false);
    set({
      projectPath: '',
      projectName: 'Welcome',
      fileTree: [],
      boardConfig: {
        ...DEFAULT_BOARD_CONFIG,
        uploadSpeed: useSettingsStore.getState().defaultUploadSpeed || 921600,
      },
    });
  },

  loadDirectoryChildren: async (dirPath: string) => {
    const ide = (window as any).ideBackend;
    if (!ide?.fs?.readDirectory) return;
    try {
      const res = await ide.fs.readDirectory(dirPath);
      if (res?.success && Array.isArray(res.children)) {
        set((state) => ({
          fileTree: mergeDirectoryChildren(state.fileTree, dirPath, res.children),
        }));
      }
    } catch (err) {
      console.error('Failed to load directory children:', err);
    }
  },

  setBoardConfig: (config) =>
    set((state) => {
      const nextConfig = { ...state.boardConfig, ...config };
      const ide = (window as any).ideBackend;
      const shouldSyncIni = Boolean(
        nextConfig.environment &&
          (config.board ||
            config.environment ||
            config.uploadSpeed !== undefined ||
            config.uploadProtocol !== undefined ||
            config.cpuFreq !== undefined ||
            config.coreDebugLevel !== undefined ||
            config.eventsRunOn !== undefined ||
            config.arduinoRunsOn !== undefined ||
            config.flashFreq !== undefined ||
            config.flashMode !== undefined ||
            config.flashSize !== undefined ||
            config.partitionScheme !== undefined ||
            config.psram !== undefined ||
            config.jtagAdapter !== undefined ||
            config.zigbeeMode !== undefined ||
            config.optimizeForDebugging !== undefined)
      );
      if (ide?.setBoardConfig && shouldSyncIni) {
        void ide.setBoardConfig(nextConfig).catch?.((error: unknown) => {
          console.warn('Failed to update PlatformIO board configuration:', error);
        });
      }
      const effectivePort = nextConfig.port || useDeviceStore.getState().connection.port;
      if (effectivePort && nextConfig.board && Object.keys(config).some((k) => k !== 'port' || Boolean(config.port))) {
        savePortBoardProfile(effectivePort, nextConfig);
      }
      return { boardConfig: nextConfig };
    }),

  getRememberedBoardForPort: (portName: string) => {
    const trimmedPort = portName.trim();
    if (!trimmedPort || isBluetoothPortName(trimmedPort)) return null;
    const saved = readPortBoardProfiles()[trimmedPort];
    if (!saved?.board) return null;
    return {
      ...DEFAULT_ESP32_TOOL_OPTIONS,
      board: saved.board,
      platform: saved.platform,
      framework: saved.framework,
      environment: saved.environment,
      uploadProtocol: saved.uploadProtocol || 'esptool',
      uploadSpeed: saved.uploadSpeed || useSettingsStore.getState().defaultUploadSpeed || 921600,
      port: trimmedPort,
      ...(saved.cpuFreq ? { cpuFreq: saved.cpuFreq } : {}),
      ...(saved.coreDebugLevel ? { coreDebugLevel: saved.coreDebugLevel } : {}),
      ...(saved.eventsRunOn ? { eventsRunOn: saved.eventsRunOn } : {}),
      ...(saved.arduinoRunsOn ? { arduinoRunsOn: saved.arduinoRunsOn } : {}),
      ...(saved.flashFreq ? { flashFreq: saved.flashFreq } : {}),
      ...(saved.flashMode ? { flashMode: saved.flashMode } : {}),
      ...(saved.flashSize ? { flashSize: saved.flashSize } : {}),
      ...(saved.eraseAllFlash ? { eraseAllFlash: saved.eraseAllFlash } : {}),
      ...(saved.partitionScheme ? { partitionScheme: saved.partitionScheme } : {}),
      ...(saved.psram ? { psram: saved.psram } : {}),
      ...(saved.jtagAdapter ? { jtagAdapter: saved.jtagAdapter } : {}),
      ...(saved.zigbeeMode ? { zigbeeMode: saved.zigbeeMode } : {}),
      ...(typeof saved.optimizeForDebugging === 'boolean'
        ? { optimizeForDebugging: saved.optimizeForDebugging }
        : {}),
    };
  },

  restoreBoardForPort: (portName: string) => {
    const nextConfig = get().getRememberedBoardForPort(portName);
    if (!nextConfig) return null;
    set({ boardConfig: nextConfig });
    const ide = (window as any).ideBackend;
    if (ide?.setBoardConfig && nextConfig.environment) {
      void ide.setBoardConfig(nextConfig).catch?.(() => {});
    }
    return nextConfig;
  },

  selectPortWithBoardRestore: (portName: string) => {
    useDeviceStore.getState().setPort(portName);
    const currentBoard = get().boardConfig;
    const shouldRestore = !currentBoard.board || currentBoard.port !== portName;
    const restored = shouldRestore ? get().restoreBoardForPort(portName) : null;
    if (restored) {
      return { port: portName, restoredBoard: restored.board };
    }
    get().setBoardConfig({ port: portName });
    return { port: portName, restoredBoard: null };
  },

  clearBoardSelection: () =>
    set((state) => ({
      boardConfig: {
        ...DEFAULT_BOARD_CONFIG,
        uploadSpeed: useSettingsStore.getState().defaultUploadSpeed || state.boardConfig.uploadSpeed || 921600,
        port: state.boardConfig.port,
      },
    })),

  loadFileTree: async () => {
    const ide = (window as any).ideBackend;
    if (ide && ide.fs && ide.fs.readTree) {
      try {
        const res = await ide.fs.readTree(get().projectPath || undefined);
        if (res && res.success && res.tree) {
          set({
            fileTree: res.tree,
            ...(res.rootPath ? { projectPath: res.rootPath } : {}),
            ...(res.rootName ? { projectName: res.rootName } : {}),
          });
        }
      } catch (err) {
        console.error('Failed to load file tree:', err);
      }
    }
  },

  openProjectFolder: async () => {
    const ide = (window as any).ideBackend;
    if (ide && ide.openProject) {
      const res = await ide.openProject();
      if (res && res.path) {
        get().setProjectPath(res.path, res.name);
        return res;
      }
    }
    return null;
  },

  createNewProject: async (params) => {
    const ide = (window as any).ideBackend;
    if (ide && ide.createProject) {
      const res = await ide.createProject(params);
      if (res && res.success) {
        get().setProjectPath(res.path, res.name);
        if (res.board) {
          set((state) => {
            const env = res.environment || 'esp32dev';
            const definition = BOARD_DEFINITIONS.find(
              (b) => b.env === env || b.name === res.board
            );
            const defaults = getBoardToolDefaults(env);
            return {
              boardConfig: {
                ...DEFAULT_ESP32_TOOL_OPTIONS,
                ...defaults,
                board: definition?.name || res.board,
                platform: definition?.platform || res.platform || '',
                framework:
                  definition?.framework ||
                  (res.framework === 'arduino' ? 'Arduino' : res.framework || ''),
                environment: definition?.env || env,
                uploadProtocol: defaults.uploadProtocol || 'esptool',
                uploadSpeed: defaults.uploadSpeed || 921600,
                port: state.boardConfig.port,
              },
            };
          });
          void get().hydrateBoardConfigFromProject(res.path);
        }
        return res;
      }
      return res;
    }
    return { success: false, error: 'Backend not available' };
  },

  startBuild: async () => {
    if (useSettingsStore.getState().autoOpenBuildMonitor) {
      usePanelStore.getState().setActiveTab('build');
      useAppStore.getState().setBottomPanelVisible(true);
    }
    if (useSettingsStore.getState().saveBeforeBuild) {
      await useEditorStore.getState().saveAll();
    }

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
    if (!ide || !ide.buildProject) {
      set((state) => ({
        buildProgress: {
          ...state.buildProgress,
          status: 'failed',
          stage: 'Build backend unavailable',
          failureExplanation: explainBuildFailure([], 'The IDE build backend is not available.'),
        },
      }));
      return;
    }

    const logSub = subscribeBatchedBuildLogs(ide, set);

    const unsubProgress = ide.onBuildProgress?.((data: { pct: number; stage: string }) => {
      set((state) => ({
        buildProgress: {
          ...state.buildProgress,
          percentage: data.pct,
          stage: data.stage,
        },
      }));
    });

    const recordBuildFailure = (errText: string, stageLabel: string) => {
      logSub.flush();
      const workspaceRoot = get().projectPath;
      let firstProblem: { file: string; line: number; column: number } | undefined;

      set((state) => {
        const logs = [...state.buildProgress.logs, errText].slice(-MAX_BUILD_LOGS);
        const parsedProblems = parseBuildProblems(logs, errText, workspaceRoot);
        useEditorStore.getState().setProblems(parsedProblems);
        firstProblem =
          parsedProblems.find((p) => p.severity === 'error' && !/^[A-Za-z]:\//.test(p.file) && !p.file.startsWith('/')) ||
          parsedProblems.find((p) => p.severity === 'error') ||
          parsedProblems[0];
        return {
          buildProgress: {
            ...state.buildProgress,
            status: 'failed',
            stage: stageLabel,
            logs,
            failureExplanation: explainBuildFailure(logs, errText),
          },
        };
      });

      if (firstProblem) {
        const target = firstProblem;
        void useEditorStore
          .getState()
          .openFileFromDisk(target.file, { workspacePath: workspaceRoot })
          .then(() => {
            window.setTimeout(() => {
              window.dispatchEvent(
                new CustomEvent('editor:reveal-line', {
                  detail: { line: target.line, column: target.column },
                })
              );
            }, 60);
          });
      }
    };

    try {
      const res = await ide.buildProject(get().boardConfig.environment);
      logSub.flush();
      if (res && res.success) {
        useEditorStore.getState().clearProblems();
        set((state) => ({
          buildProgress: {
            ...state.buildProgress,
            status: 'success',
            stage: 'Build Succeeded',
            percentage: 100,
            failureExplanation: undefined,
            totalTimeSeconds: res.totalTimeSeconds ?? 0,
            ramUsageBytes: res.ramUsageBytes ?? 0,
            ramMaxBytes: res.ramMaxBytes ?? 0,
            flashUsageBytes: res.flashUsageBytes ?? 0,
            flashMaxBytes: res.flashMaxBytes ?? 0,
          },
        }));
      } else {
        recordBuildFailure(
          res?.error || 'Build failed',
          res?.needsToolchainInstall ? 'Compiler Toolchain Missing' : 'Build Failed'
        );
        if (res?.needsToolchainInstall) {
          if (res.toolchainStatus) {
            useToolchainStore.setState({ toolchainStatus: res.toolchainStatus });
          } else {
            void useToolchainStore.getState().checkToolchain();
          }
          useAppStore.getState().setSetupModalOpen(true);
        }
      }
    } catch (e: any) {
      recordBuildFailure(e.message || String(e), 'Build Error');
    } finally {
      logSub.dispose();
      if (unsubProgress) unsubProgress();
    }
  },

  startUpload: async (options) => {
    const activeStatus = get().buildProgress.status;
    if (activeStatus === 'building' || activeStatus === 'uploading') return;

    if (useSettingsStore.getState().autoOpenBuildMonitor) {
      usePanelStore.getState().setActiveTab('build');
      useAppStore.getState().setBottomPanelVisible(true);
    }

    let { boardConfig, startBuild } = get();
    const isBluetooth = (p: { description?: string; manufacturer?: string } | undefined) =>
      Boolean(p && /bluetooth|bthmodem/i.test(`${p.description || ''} ${p.manufacturer || ''}`));

    // Always scan serial ports before flashing so stale or Bluetooth ports do not hijack uploads.
    const scannedPorts = await useDeviceStore.getState().scanPorts();
    const deviceState = useDeviceStore.getState().connection;
    const connEntry = scannedPorts.find((p) => p.port === deviceState.port);
    const boardEntry = scannedPorts.find((p) => p.port === boardConfig.port);
    const firstUsbPort = scannedPorts.find((p) => !isBluetooth(p))?.port || '';

    let uploadPort = '';
    if (deviceState.port && (deviceState.isConnected || (connEntry && !isBluetooth(connEntry)))) {
      uploadPort = deviceState.port;
    } else if (boardConfig.port && boardEntry && !isBluetooth(boardEntry)) {
      uploadPort = boardConfig.port;
    } else if (firstUsbPort) {
      uploadPort = firstUsbPort;
    }

    if (uploadPort && boardConfig.port !== uploadPort) {
      get().setBoardConfig({ port: uploadPort });
      boardConfig = get().boardConfig;
    }

    if (scannedPorts.length > 0 && !uploadPort) {
      const msg = 'No USB serial microcontroller port detected (only Bluetooth COM links found). Connect your board via USB and try again.';
      set((state) => ({
        buildProgress: {
          ...state.buildProgress,
          status: 'failed',
          stage: 'No USB Port Detected',
          logs: [...state.buildProgress.logs, `[UPLOAD ERROR] ${msg}`],
          failureExplanation: explainBuildFailure(state.buildProgress.logs, msg),
        },
      }));
      return;
    }

    await startBuild();
    if (get().buildProgress.status !== 'success') return;

    const latestDevice = useDeviceStore.getState().connection;
    const reconnectTarget =
      latestDevice.isConnected && latestDevice.port
        ? { port: latestDevice.port, baudRate: latestDevice.baudRate }
        : null;

    if (reconnectTarget) {
      await useDeviceStore.getState().disconnect();
      set((state) => ({
        buildProgress: {
          ...state.buildProgress,
          logs: [
            ...state.buildProgress.logs,
            `[TurboEngine] Released Serial Monitor on ${reconnectTarget.port} for firmware flashing...`,
          ],
        },
      }));
    }

    set((state) => ({
      buildProgress: {
        ...state.buildProgress,
        status: 'uploading',
        stage: `Connecting to board${uploadPort ? ` on ${uploadPort}` : ''}...`,
        percentage: 5,
      },
    }));

    const ide = (window as any).ideBackend;
    if (ide && ide.uploadFirmware) {
      const logSub = subscribeBatchedBuildLogs(ide, set);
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
        const res = await ide.uploadFirmware(
          boardConfig.environment,
          uploadPort || undefined,
          boardConfig.uploadSpeed,
          {
            flashMode: boardConfig.flashMode,
            flashFreq: boardConfig.flashFreq,
            flashSize: boardConfig.flashSize,
            eraseAllFlash: boardConfig.eraseAllFlash === 'Enabled',
            useProgrammer: Boolean(options?.useProgrammer),
            programmer: boardConfig.uploadProtocol,
          }
        );
        logSub.flush();
        if (res && res.success) {
          set((state) => ({
            buildProgress: {
              ...state.buildProgress,
              status: 'success',
              stage: 'Upload Complete',
              percentage: 100,
            },
          }));
          if (reconnectTarget && useSettingsStore.getState().autoReconnectSerialAfterUpload) {
            await new Promise((resolve) => window.setTimeout(resolve, 350));
            const reconnected = await useDeviceStore
              .getState()
              .connect(reconnectTarget.port, reconnectTarget.baudRate);
            set((state) => ({
              buildProgress: {
                ...state.buildProgress,
                logs: [
                  ...state.buildProgress.logs,
                  reconnected.success
                    ? `[TurboEngine] Reconnected Serial Monitor to ${reconnectTarget.port} @ ${reconnectTarget.baudRate} bps.`
                    : `[TurboEngine] Could not auto-reconnect Serial Monitor to ${reconnectTarget.port}: ${reconnected.error || 'Port busy'}`,
                ].slice(-MAX_BUILD_LOGS),
              },
            }));
          }
        } else {
          const errMsg = res?.error || 'Upload failed';
          set((state) => {
            const nextLogs = [...state.buildProgress.logs, errMsg].slice(-MAX_BUILD_LOGS);
            return {
              buildProgress: {
                ...state.buildProgress,
                status: 'failed',
                stage: res?.needsToolchainInstall ? 'Compiler Toolchain Missing' : 'Upload Failed',
                logs: nextLogs,
                failureExplanation: explainBuildFailure(nextLogs, errMsg),
              },
            };
          });
          if (res?.needsToolchainInstall) {
            if (res.toolchainStatus) {
              useToolchainStore.setState({ toolchainStatus: res.toolchainStatus });
            } else {
              void useToolchainStore.getState().checkToolchain();
            }
            useAppStore.getState().setSetupModalOpen(true);
          }
        }
      } catch (err: any) {
        logSub.flush();
        const errMsg = err?.message || String(err);
        set((state) => {
          const nextLogs = [...state.buildProgress.logs, errMsg].slice(-MAX_BUILD_LOGS);
          return {
            buildProgress: {
              ...state.buildProgress,
              status: 'failed',
              stage: 'Upload Error',
              logs: nextLogs,
              failureExplanation: explainBuildFailure(nextLogs, errMsg),
            },
          };
        });
      } finally {
        logSub.dispose();
        if (unsubProgress) unsubProgress();
      }
    } else {
      set((state) => ({
        buildProgress: {
          ...state.buildProgress,
          status: 'failed',
          stage: 'Upload backend unavailable',
          logs: [...state.buildProgress.logs, 'Upload backend is not available. Restart the IDE and try again.'],
        },
      }));
    }
  },

  cleanBuild: async (options?: { includeSharedCache?: boolean }) => {
    const ide = (window as any).ideBackend;
    const { projectPath, projectName, boardConfig, loadFileTree, loadLibraries } = get();
    if (!projectPath) {
      return { success: false, error: 'Open a project folder before clearing cache memory.' };
    }

    let result: { success?: boolean; freedBytes?: number; clearedPaths?: string[]; error?: string } = {
      success: true,
      freedBytes: 0,
      clearedPaths: [],
    };
    if (ide && ide.cleanProject) {
      result = (await ide.cleanProject({
        env: boardConfig.environment || undefined,
        ...(options || {}),
      })) || { success: false, error: 'No response from cache cleaner' };
    }

    if (result.success === false) {
      return { success: false, error: result.error || 'Failed to clear project cache memory' };
    }

    const freedBytes = Number(result.freedBytes || 0);
    const formattedSize =
      freedBytes >= 1024 * 1024
        ? `${(freedBytes / (1024 * 1024)).toFixed(2)} MB`
        : freedBytes >= 1024
          ? `${(freedBytes / 1024).toFixed(1)} KB`
          : `${freedBytes} B`;

    useEditorStore.getState().clearProblems();
    set(() => ({
      buildProgress: {
        status: 'idle',
        stage: `Cleared ${formattedSize} cache (${projectName || 'project'})`,
        percentage: 0,
        totalTimeSeconds: 0,
        failureExplanation: undefined,
        logs: [
          `[TurboEngine] Cleared ${formattedSize} of project cache memory${
            result.clearedPaths?.length ? ` (${result.clearedPaths.length} entries)` : ''
          }.`,
        ],
      },
    }));
    await Promise.all([loadFileTree(), loadLibraries()]);
    return { success: true, freedBytes, formattedSize, clearedPaths: result.clearedPaths || [] };
  },

  analyzeInoSketch: async (inoPath?: string) => {
    const ide = (window as any).ideBackend;
    if (ide && ide.analyzeIno) {
      return ide.analyzeIno(inoPath ? { inoPath } : {});
    }
    return { success: false, error: 'Backend not available' };
  },

  convertInoSketch: async (options?: {
    inoPath?: string;
    asNewProject?: boolean;
    targetEnv?: string;
    destinationDir?: string;
    projectName?: string;
    selectedLibraries?: any[];
    autoAddLibraries?: boolean;
    autoCopyArduinoLibs?: boolean;
    importAccompanyingFiles?: boolean;
    isolateSketch?: boolean;
  } | string) => {
    const ide = (window as any).ideBackend;
    if (ide && ide.convertIno) {
      let params: any = {};
      if (typeof options === 'string') {
        params = {
          inoPath: options,
          asNewProject: false,
          targetEnv: get().boardConfig.environment,
          autoAddLibraries: true,
          autoCopyArduinoLibs: true,
          importAccompanyingFiles: true,
        };
      } else if (options && typeof options === 'object') {
        params = {
          asNewProject: options.asNewProject || false,
          targetEnv: options.targetEnv || get().boardConfig.environment,
          autoAddLibraries: true,
          autoCopyArduinoLibs: true,
          importAccompanyingFiles: true,
          ...options,
        };
      } else {
        params = {
          asNewProject: false,
          targetEnv: get().boardConfig.environment,
          autoAddLibraries: true,
          autoCopyArduinoLibs: true,
          importAccompanyingFiles: true,
        };
      }

      const res = await ide.convertIno(params);
      if (res && res.success) {
        if (res.isNewProject && res.projectDir) {
          get().setProjectPath(res.projectDir, res.projectName);
        } else {
          await get().loadFileTree();
          await useEditorStore.getState().reloadOpenFilesFromDisk();
        }

        // Auto-refresh library manager
        await get().loadLibraries();

        // Sync UI board metadata without overwriting the freshly generated platformio.ini
        if (res.boardProfile?.board) {
          set((state) => ({
            boardConfig: {
              ...state.boardConfig,
              environment: res.boardProfile.board,
              board: res.boardProfile.name || res.boardProfile.board,
              platform: res.boardProfile.platform,
              framework: res.boardProfile.framework === 'arduino' ? 'Arduino' : res.boardProfile.framework,
              uploadSpeed: res.boardProfile.uploadSpeed || 921600,
            },
          }));
        }

        const addedLibsCount =
          (res.librariesAddedToIni?.length || 0) +
          (res.librariesCopiedToLib?.length || 0) +
          (res.librariesInstalledToLib?.length || 0);

        set((state) => ({
          buildProgress: {
            ...state.buildProgress,
            logs: [
              ...state.buildProgress.logs,
              `[InoConverter] Successfully converted ${res.originalIno} to ${res.createdMainCpp}`,
              `[InoConverter] Target: ${res.boardProfile?.name || 'ESP32'} (${res.prototypesExtracted} prototypes generated)`,
              addedLibsCount > 0 ? `[InoConverter] Added ${addedLibsCount} libraries to current project` : '',
              res.isNewProject ? `[InoConverter] New Standalone Project created at: ${res.projectDir}` : '',
            ].filter(Boolean),
          },
        }));
      }
      return res;
    }
    return { success: false, error: 'Backend not available' };
  },

  restoreOriginalFirmware: async () => {
    const ide = (window as any).ideBackend;
    if (ide && ide.restoreFirmware) {
      const res = await ide.restoreFirmware();
      if (res && res.success) {
        set((state) => ({
          buildProgress: {
            ...state.buildProgress,
            logs: [
              ...state.buildProgress.logs,
              `[FirmwareRestore] Successfully restored original firmware from ${res.restoredFrom}`,
            ],
          },
        }));
      }
      return res;
    }
    return { success: false, error: 'Backend not available' };
  },

  loadLibraries: async () => {
    const ide = (window as any).ideBackend;
    if (ide && ide.library && ide.library.list) {
      try {
        const res = await ide.library.list();
        if (res && res.success && res.libraries) {
          set({ libraries: res.libraries });
        }
      } catch (err) {
        console.error('Failed to load libraries:', err);
      }
    }
  },

  searchOnlineLibraries: (() => {
    let latestSearchSeq = 0;
    return async (options = {}) => {
      const ide = (window as any).ideBackend;
      if (!ide?.library?.searchOnline) {
        return { success: false, libraries: [] };
      }
      const seq = ++latestSearchSeq;
      const queryText = String(options.query || '');
      set({ onlineSearching: true, onlineWarnings: [] });
      try {
        const res = await ide.library.searchOnline(options);
        if (seq !== latestSearchSeq) {
          return { success: true, libraries: get().onlineLibraries, warnings: [] };
        }
        const libs = Array.isArray(res?.libraries) ? res.libraries : [];
        const warnings = Array.isArray(res?.warnings) ? res.warnings : [];
        set({
          onlineLibraries: libs,
          onlineSearchQuery: queryText,
          onlineWarnings: warnings,
        });
        return { success: Boolean(res?.success), libraries: libs, warnings };
      } catch (err: any) {
        if (seq !== latestSearchSeq) {
          return { success: false, libraries: get().onlineLibraries, warnings: [] };
        }
        const msg = err?.message || String(err);
        set({ onlineWarnings: [msg] });
        return { success: false, libraries: [], warnings: [msg] };
      } finally {
        if (seq === latestSearchSeq) {
          set({ onlineSearching: false });
        }
      }
    };
  })(),

  getLibraryExamples: async (library) => {
    const ide = (window as any).ideBackend;
    if (ide?.library?.examples) {
      return ide.library.examples(library);
    }
    return { success: false, error: 'Backend not available' };
  },

  setLibraryVersion: (id: string, selectedVersion: string) => {
    set((state) => ({
      libraries: state.libraries.map((lib) =>
        lib.id === id ? { ...lib, selectedVersion } : lib
      ),
      onlineLibraries: state.onlineLibraries.map((lib) =>
        lib.id === id ? { ...lib, selectedVersion } : lib
      ),
    }));
  },

  loadLibraryVersions: async (lib) => {
    const ide = (window as any).ideBackend;
    if (!ide?.library?.versions) return;
    try {
      const res = await ide.library.versions({
        packageSpec: lib.packageSpec,
        name: lib.name,
      });
      if (!res?.success || !Array.isArray(res.versions) || res.versions.length === 0) return;
      const mergeInto = (items: LibraryItem[]) =>
        items.map((entry) => {
          if (entry.id !== lib.id && entry.name.toLowerCase() !== lib.name.toLowerCase()) {
            return entry;
          }
          const combined = Array.from(
            new Set([...(entry.versions || []), ...res.versions, entry.installedVersion].filter(Boolean) as string[])
          );
          return {
            ...entry,
            versions: combined,
            versionUrls: { ...(res.versionUrls || {}), ...(entry.versionUrls || {}) },
          };
        });
      set((state) => ({
        libraries: mergeInto(state.libraries),
        onlineLibraries: mergeInto(state.onlineLibraries),
      }));
    } catch {}
  },

  installLibrary: async (id: string, version?: string, item?: LibraryItem) => {
    const ide = (window as any).ideBackend;
    const lib =
      item ||
      get().libraries.find((l) => l.id === id) ||
      get().onlineLibraries.find((l) => l.id === id);
    const targetVersion = version || lib?.selectedVersion || lib?.version || '1.0.0';
    const resolvedDownloadUrl =
      (targetVersion && lib?.versionUrls?.[targetVersion]) ||
      (!lib?.version || targetVersion === lib.version ? lib?.downloadUrl : undefined);

    if (ide && ide.library && ide.library.install) {
      const res = await ide.library.install({
        libId: id,
        name: lib?.name,
        packageSpec: lib?.packageSpec || lib?.name || id,
        itemVersion: lib?.version,
        version: targetVersion,
        downloadUrl: resolvedDownloadUrl,
        versionUrls: lib?.versionUrls,
        registrySource: lib?.registrySource,
        installedPath: lib?.installedPath,
      });

      if (res && res.success) {
        set((state) => ({
          onlineLibraries: state.onlineLibraries.map((l) => {
            const sameLibrary =
              l.id === id ||
              (lib &&
                (l.name.toLowerCase() === lib.name.toLowerCase() ||
                  (Boolean(lib.packageSpec) &&
                    Boolean(l.packageSpec) &&
                    l.packageSpec!.toLowerCase() === lib.packageSpec!.toLowerCase())));
            return sameLibrary
              ? { ...l, isInstalled: true, installedVersion: targetVersion, installedPath: res.installedPath }
              : l;
          }),
        }));
        await get().loadLibraries();
        await get().loadFileTree();
      }
      return res;
    }

    // In-memory fallback
    set((state) => ({
      libraries: state.libraries.map((l) =>
        l.id === id ? { ...l, isInstalled: true, installedVersion: targetVersion } : l
      ),
    }));
    return { success: true };
  },

  uninstallLibrary: async (id: string, item?: LibraryItem) => {
    const ide = (window as any).ideBackend;
    const lib =
      item ||
      get().libraries.find((l) => l.id === id) ||
      get().onlineLibraries.find((l) => l.id === id);

    if (ide && ide.library && ide.library.uninstall) {
      const res = await ide.library.uninstall({
        libId: id,
        packageSpec: lib?.packageSpec,
        name: lib?.name,
        installedPath: lib?.installedPath,
      });

      if (res && res.success) {
        set((state) => ({
          onlineLibraries: state.onlineLibraries.map((l) =>
            l.id === id || (lib && l.name.toLowerCase() === lib.name.toLowerCase())
              ? { ...l, isInstalled: false, installedVersion: undefined, installedPath: undefined }
              : l
          ),
        }));
        await get().loadLibraries();
        await get().loadFileTree();
      }
      return res;
    }

    set((state) => ({
      libraries: state.libraries.map((l) =>
        l.id === id ? { ...l, isInstalled: false, installedVersion: undefined } : l
      ),
    }));
    return { success: true };
  },

  installZipLibrary: async (zipFilePath?: string) => {
    const ide = (window as any).ideBackend;
    if (ide && ide.library && ide.library.installZip) {
      const res = await ide.library.installZip({ zipFilePath });
      if (res && res.success) {
        await get().loadLibraries();
        await get().loadFileTree();
      }
      return res;
    }
    return { success: false, error: 'Backend not available' };
  },

  installGitLibrary: async (repoUrl: string, branch?: string) => {
    const ide = (window as any).ideBackend;
    if (ide && ide.library && ide.library.installGit) {
      const res = await ide.library.installGit({ repoUrl, branch });
      if (res && res.success) {
        await get().loadLibraries();
        await get().loadFileTree();
      }
      return res;
    }
    return { success: false, error: 'Backend not available' };
  },
}));
