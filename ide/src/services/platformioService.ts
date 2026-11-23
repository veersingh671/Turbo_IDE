import { SerialPortInfo } from '../types/device';
import { IDEBackendGit } from '../types/git';

export interface IDEBackendTerminal {
  create(options: { id: string; shellType: string; cwd?: string }): Promise<{ success: boolean; id?: string; error?: string }>;
  write(id: string, data: string): Promise<{ success: boolean; error?: string }>;
  exec?(id: string, command: string): Promise<{ success: boolean; error?: string }>;
  resize?(id: string, cols: number, rows: number): Promise<{ success: boolean }>;
  kill(id: string): Promise<{ success: boolean }>;
  listSessions?(): Promise<{ success: boolean; sessions: Array<{ id: string; shellType: string; cwd: string; isExecuting: boolean }> }>;
  getCapabilities?(): Promise<{
    success: boolean;
    ptyAvailable: boolean;
    platform: string;
    shellTypes: { powershell: boolean; cmd: boolean; bash: boolean };
  }>;
  onData(id: string, callback: (data: string) => void): () => void;
  onExit(id: string, callback: (code: number) => void): () => void;
}

export interface IDEBackend {
  openProject(): Promise<void>;
  buildProject(environment?: string): Promise<void>;
  uploadFirmware(environment?: string, port?: string): Promise<void>;
  cleanProject(): Promise<void>;
  listSerialPorts(): Promise<SerialPortInfo[]>;
  connectSerial(port: string, baudRate: number): Promise<any>;
  disconnectSerial(): Promise<any>;
  writeSerial?(data: string): Promise<boolean>;
  onSerialData?(callback: (data: string) => void): () => void;
  onSerialStatus?(callback: (status: any) => void): () => void;
  onSerialError?(callback: (err: string) => void): () => void;
  installLibrary(library: string): Promise<void>;
  setProjectPath?(path: string): Promise<{ success: boolean; path?: string }>;
  getCurrentProjectPath?(): Promise<string>;
  onCliOpenTarget?(callback: (target: { path: string; isDirectory: boolean }) => void): () => void;
  git?: IDEBackendGit;
  terminal?: IDEBackendTerminal;
  fs?: {
    readTree(customPath?: string): Promise<any>;
    readFile(path: string): Promise<string>;
    writeFile(path: string, content: string): Promise<boolean>;
    createFile(path: string, initialContent?: string): Promise<boolean>;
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

  async uploadFirmware(environment?: string, port?: string): Promise<void> {
    if (this.isElectron) return window.ideBackend!.uploadFirmware(environment, port);
    console.log(`[MockPlatformIO] Uploading env ${environment} to ${port}`);
  }

  async cleanProject(): Promise<void> {
    if (this.isElectron) return window.ideBackend!.cleanProject();
    console.log('[MockPlatformIO] Project cleaned');
  }

  async listSerialPorts(): Promise<SerialPortInfo[]> {
    if (this.isElectron) return window.ideBackend!.listSerialPorts();
    return [
      { port: 'COM3', manufacturer: 'wch.cn', description: 'USB-SERIAL CH340 (COM3)' },
      { port: 'COM5', manufacturer: 'Silicon Labs', description: 'CP210x USB to UART Bridge' },
    ];
  }

  async connectSerial(port: string, baudRate: number): Promise<any> {
    if (this.isElectron) return window.ideBackend!.connectSerial(port, baudRate);
    console.log(`[MockPlatformIO] Connected to ${port} @ ${baudRate}`);
  }

  async disconnectSerial(): Promise<any> {
    if (this.isElectron) return window.ideBackend!.disconnectSerial();
    console.log('[MockPlatformIO] Disconnected serial');
  }

  async writeSerial(data: string): Promise<boolean> {
    if (this.isElectron && window.ideBackend?.writeSerial) {
      return window.ideBackend.writeSerial(data);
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
