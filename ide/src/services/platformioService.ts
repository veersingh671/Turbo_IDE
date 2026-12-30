import { SerialPortInfo } from '../types/device';
import { IDEBackendGit } from '../types/git';
import { DebugBackendEvent, DebugCapabilities } from '../types/debug';

export interface IDEBackendTerminal {
  create(options: { id: string; shellType: string; cwd?: string; cols?: number; rows?: number }): Promise<{
    success: boolean;
    id?: string;
    cwd?: string;
    ptyActive?: boolean;
    pid?: number;
    error?: string;
  }>;
  write(id: string, data: string): Promise<{ success: boolean; error?: string }>;
  exec?(id: string, command: string): Promise<{ success: boolean; error?: string }>;
  resize?(id: string, cols: number, rows: number): Promise<{ success: boolean }>;
  kill(id: string): Promise<{ success: boolean }>;
  openExternal?(options?: { cwd?: string; shellType?: string }): Promise<{
    success: boolean;
    launcher?: string;
    cwd?: string;
    error?: string;
  }>;
  listSessions?(): Promise<{ success: boolean; sessions: Array<{ id: string; shellType: string; cwd: string; ptyActive?: boolean; pid?: number }> }>;
  getCapabilities?(): Promise<{
    success: boolean;
    ptyAvailable: boolean;
    platform: string;
    windowsTerminalAvailable?: boolean;
    shellTypes: { powershell: boolean; pwsh?: boolean; cmd: boolean; bash: boolean; wsl?: boolean };
  }>;
  onData(id: string, callback: (data: string) => void): () => void;
  onExit(id: string, callback: (code: number) => void): () => void;
}

export interface SerialOperationResult {
  success: boolean;
  error?: string;
  port?: string;
  baudRate?: number;
}

export interface IDEBackend {
  clipboard?: {
    writeText(text: string): boolean | void | Promise<boolean | void>;
    readText(): string | Promise<string>;
  };
  openProject(): Promise<void>;
  buildProject(environment?: string): Promise<void>;
  uploadFirmware(
    environment?: string,
    port?: string,
    uploadSpeed?: number,
    options?: Record<string, unknown>
  ): Promise<void>;
  cleanProject(options?: { env?: string; includeSharedCache?: boolean }): Promise<{
    success?: boolean;
    env?: string;
    freedBytes?: number;
    clearedPaths?: string[];
    error?: string;
  } | void>;
  archiveSketch?(): Promise<{ success: boolean; path?: string; canceled?: boolean; error?: string }>;
  getBoardInfo?(port?: string): Promise<{
    success: boolean;
    port?: string;
    chip?: string;
    features?: string;
    crystal?: string;
    mac?: string;
    flashSize?: string;
    manufacturer?: string;
    description?: string;
    vendorId?: string;
    productId?: string;
    note?: string;
    error?: string;
  }>;
  uploadSslCert?(): Promise<{ success: boolean; targetPath?: string; canceled?: boolean; error?: string }>;
  burnBootloader?(
    env?: string,
    port?: string,
    protocol?: string
  ): Promise<{ success: boolean; error?: string }>;
  exportBinary?(env?: string): Promise<{
    success: boolean;
    exportDir?: string;
    files?: string[];
    canceled?: boolean;
    error?: string;
  }>;
  showProjectFolder?(): Promise<{ success: boolean; error?: string }>;
  addExistingFile?(): Promise<{
    success: boolean;
    relativePath?: string;
    fileName?: string;
    canceled?: boolean;
    error?: string;
  }>;
  listSerialPorts(): Promise<SerialPortInfo[]>;
  connectSerial(port: string, baudRate: number): Promise<SerialOperationResult>;
  disconnectSerial(): Promise<SerialOperationResult>;
  resetBoard?(port?: string): Promise<{ success: boolean; port?: string; error?: string }>;
  writeSerial?(data: string): Promise<boolean | SerialOperationResult>;
  onSerialData?(callback: (data: string) => void): () => void;
  onSerialStatus?(callback: (status: any) => void): () => void;
  onSerialError?(callback: (err: string) => void): () => void;
  installLibrary(library: string): Promise<void>;
  setProjectPath?(path: string): Promise<{ success: boolean; path?: string }>;
  setBoardConfig?(config: Record<string, unknown>): Promise<{ success: boolean; environment?: string; error?: string }>;
  getBoardConfig?(options?: { path?: string; env?: string }): Promise<{
    success: boolean;
    environment?: string;
    boardId?: string;
    board?: string;
    platform?: string;
    framework?: string;
    uploadSpeed?: number;
    uploadProtocol?: string;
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
    error?: string;
  }>;
  getCurrentProjectPath?(): Promise<string>;
  getWorkspaceInfo?(): Promise<{ hasWorkspace: boolean; path: string; name: string; defaultBasePath: string }>;
  closeWorkspace?(): Promise<{ success: boolean }>;
  onCliOpenTarget?(callback: (target: { path: string; isDirectory: boolean }) => void): () => void;
  github?: {
    status(): Promise<{
      success: boolean;
      ghInstalled?: boolean;
      ghPath?: string | null;
      connected: boolean;
      account: null | {
        login: string;
        name?: string;
        avatarUrl?: string;
        htmlUrl?: string;
        publicRepos?: number;
        followers?: number;
      };
    }>;
    login(): Promise<{ success: boolean; needsGhInstall?: boolean; output?: string; error?: string }>;
    installCli(): Promise<{
      success: boolean;
      alreadyInstalled?: boolean;
      method?: string;
      ghPath?: string;
      version?: string;
      error?: string;
    }>;
    logout(): Promise<{ success: boolean; output?: string; error?: string }>;
    syncSettings(settings: Record<string, unknown>): Promise<{ success: boolean; gistId?: string; error?: string }>;
    onLoginProgress?(callback: (text: string) => void): () => void;
    onInstallProgress?(callback: (text: string) => void): () => void;
  };
  git?: IDEBackendGit;
  terminal?: IDEBackendTerminal;
  debug?: {
    getCapabilities(env?: string): Promise<{ success: boolean; capabilities?: DebugCapabilities; error?: string }>;
    configureIni(options: { environment?: string; debugTool?: string; debugInitBreak?: string; enableDebugBuild?: boolean }): Promise<{ success: boolean; capabilities?: DebugCapabilities; error?: string }>;
    inspectElf(env?: string): Promise<{ success: boolean; elfPath?: string; sizeBytes?: number; symbols?: Array<{ address: string; kind: string; name: string }>; error?: string; note?: string }>;
    startSession(options: { mode?: string; environment?: string; breakpoints?: any[]; stopOnEntry?: boolean }): Promise<{ success: boolean; pid?: number; command?: string; error?: string }>;
    stopSession(): Promise<{ success: boolean }>;
    sendCommand(command: string): Promise<{ success: boolean; error?: string }>;
    onEvent(callback: (event: DebugBackendEvent) => void): () => void;
    onLog(callback: (entry: { kind: string; text: string }) => void): () => void;
  };
  toolchain?: {
    status(environment?: string): Promise<{
      ready: boolean;
      pioInstalled: boolean;
      pioPath: string | null;
      pythonInstalled: boolean;
      pythonPath: string | null;
      pyserialInstalled: boolean;
      targetPlatform: string;
      platformInstalled: boolean;
      compilerInstalled: boolean;
      compilerPath: string | null;
    }>;
    install(options?: { environment?: string; platform?: string }): Promise<{
      success: boolean;
      error?: string;
      status?: any;
    }>;
    onProgress?(callback: (text: string) => void): () => void;
  };
  usbDriver?: {
    scan(): Promise<{
      success: boolean;
      supported: boolean;
      devices: Array<{
        name: string;
        vid: string;
        pid: string;
        hardwareId: string;
        instanceId: string;
        comPort: string | null;
        errorCode: number;
        status: string;
        driverId: string;
        driverName: string;
        chipFamily: string;
        suggestedBoard: string;
        manualUrl?: string;
        needsDriver: boolean;
      }>;
      missingDrivers: Array<{
        name: string;
        vid: string;
        pid: string;
        hardwareId: string;
        instanceId: string;
        comPort: string | null;
        errorCode: number;
        status: string;
        driverId: string;
        driverName: string;
        chipFamily: string;
        suggestedBoard: string;
        manualUrl?: string;
        needsDriver: boolean;
      }>;
      error?: string;
    }>;
    install(driverId: string): Promise<{
      success: boolean;
      method?: string;
      manualUrl?: string;
      error?: string;
      scan?: any;
    }>;
    onProgress?(callback: (text: string) => void): () => void;
  };
  fs?: {
    readTree(customPath?: string): Promise<any>;
    readDirectory?(dirPath: string): Promise<{ success: boolean; children?: any[]; error?: string }>;
    readFile(path: string): Promise<{ success: boolean; content?: string; error?: string }>;
    writeFile(path: string, content: string): Promise<{ success: boolean; path?: string; error?: string }>;
    createFile(path: string, initialContent?: string): Promise<{ success: boolean; path?: string; error?: string }>;
    createDirectory?(path: string): Promise<{ success: boolean; path?: string; error?: string }>;
    rename?(from: string, to: string): Promise<{ success: boolean; error?: string }>;
    delete?(path: string): Promise<{ success: boolean; error?: string }>;
    reveal?(path: string): Promise<{ success: boolean; error?: string }>;
  };
}

declare global {
  interface Window {
    ideBackend?: IDEBackend;
  }
}

class PlatformIOService implements IDEBackend {
  private isElectron = typeof window !== 'undefined' && Boolean(window.ideBackend);

  async openProject(): Promise<void> {
    if (this.isElectron) return window.ideBackend!.openProject();
    console.log('[MockPlatformIO] Project opened');
  }

  async buildProject(environment?: string): Promise<void> {
    if (this.isElectron) return window.ideBackend!.buildProject(environment);
    console.log(`[MockPlatformIO] Building env: ${environment || 'esp32dev'}`);
  }

  async uploadFirmware(
    environment?: string,
    port?: string,
    uploadSpeed?: number,
    options?: Record<string, unknown>
  ): Promise<void> {
    if (this.isElectron) return (window.ideBackend!.uploadFirmware as any)(environment, port, uploadSpeed, options);
    console.log(`[MockPlatformIO] Uploading env ${environment} to ${port} @ ${uploadSpeed || 'default'}`);
  }

  async archiveSketch(): Promise<{ success: boolean; path?: string; canceled?: boolean; error?: string }> {
    if (this.isElectron && window.ideBackend?.archiveSketch) {
      return window.ideBackend.archiveSketch();
    }
    return { success: false, error: 'Archive sketch backend unavailable' };
  }

  async getBoardInfo(port?: string) {
    if (this.isElectron && window.ideBackend?.getBoardInfo) {
      return window.ideBackend.getBoardInfo(port);
    }
    return {
      success: true,
      port: port || 'COM3',
      description: 'USB-SERIAL Mock Adapter',
    };
  }

  async uploadSslCert() {
    if (this.isElectron && window.ideBackend?.uploadSslCert) {
      return window.ideBackend.uploadSslCert();
    }
    return { success: false, error: 'SSL root certificate import backend unavailable' };
  }

  async burnBootloader(env?: string, port?: string, protocol?: string) {
    if (this.isElectron && window.ideBackend?.burnBootloader) {
      return window.ideBackend.burnBootloader(env, port, protocol);
    }
    return { success: false, error: 'Burn bootloader backend unavailable' };
  }

  async exportBinary(env?: string) {
    if (this.isElectron && window.ideBackend?.exportBinary) {
      return window.ideBackend.exportBinary(env);
    }
    return { success: false, error: 'Export binary backend unavailable' };
  }

  async showProjectFolder() {
    if (this.isElectron && window.ideBackend?.showProjectFolder) {
      return window.ideBackend.showProjectFolder();
    }
    return { success: false, error: 'Show folder backend unavailable' };
  }

  async addExistingFile() {
    if (this.isElectron && window.ideBackend?.addExistingFile) {
      return window.ideBackend.addExistingFile();
    }
    return { success: false, error: 'Add file backend unavailable' };
  }

  async cleanProject(options?: { env?: string; includeSharedCache?: boolean }) {
    if (this.isElectron) return window.ideBackend!.cleanProject(options);
    console.log('[MockPlatformIO] Project cleaned');
    return { success: true, freedBytes: 0, clearedPaths: [] };
  }

  async listSerialPorts(): Promise<SerialPortInfo[]> {
    if (this.isElectron) return window.ideBackend!.listSerialPorts();
    return [
      { port: 'COM3', manufacturer: 'wch.cn', description: 'USB-SERIAL CH340 (COM3)' },
      { port: 'COM5', manufacturer: 'Silicon Labs', description: 'CP210x USB to UART Bridge' },
    ];
  }

  async connectSerial(port: string, baudRate: number): Promise<SerialOperationResult> {
    if (this.isElectron) return window.ideBackend!.connectSerial(port, baudRate);
    console.log(`[MockPlatformIO] Connected to ${port} @ ${baudRate}`);
    return { success: true, port, baudRate };
  }

  async disconnectSerial(): Promise<SerialOperationResult> {
    if (this.isElectron) return window.ideBackend!.disconnectSerial();
    console.log('[MockPlatformIO] Disconnected serial');
    return { success: true };
  }

  async resetBoard(port?: string): Promise<{ success: boolean; port?: string; error?: string }> {
    if (this.isElectron && window.ideBackend?.resetBoard) {
      return window.ideBackend.resetBoard(port);
    }
    return { success: true, port };
  }

  async writeSerial(data: string): Promise<boolean> {
    if (this.isElectron && window.ideBackend?.writeSerial) {
      const result = await window.ideBackend.writeSerial(data);
      return typeof result === 'boolean' ? result : result.success;
    }
    console.log('[MockPlatformIO] TX:', data);
    return false;
  }

  onSerialData(callback: (data: string) => void): () => void {
    if (this.isElectron && window.ideBackend?.onSerialData) {
      return window.ideBackend.onSerialData(callback);
    }
    return () => {};
  }

  onSerialStatus(callback: (status: any) => void): () => void {
    if (this.isElectron && window.ideBackend?.onSerialStatus) {
      return window.ideBackend.onSerialStatus(callback);
    }
    return () => {};
  }

  onSerialError(callback: (err: string) => void): () => void {
    if (this.isElectron && window.ideBackend?.onSerialError) {
      return window.ideBackend.onSerialError(callback);
    }
    return () => {};
  }

  async installLibrary(library: string): Promise<void> {
    if (this.isElectron) return window.ideBackend!.installLibrary(library);
    console.log(`[MockPlatformIO] Installed library: ${library}`);
  }
}

export const platformioService = new PlatformIOService();
