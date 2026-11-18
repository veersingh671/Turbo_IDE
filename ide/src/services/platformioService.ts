import { SerialPortInfo } from '../types/device';
import { IDEBackendGit } from '../types/git';

export interface IDEBackendTerminal {
  create(options: { id: string; shellType: string; cwd?: string }): Promise<{ success: boolean; id?: string; error?: string }>;
  write(id: string, data: string): Promise<{ success: boolean; error?: string }>;
  exec?(id: string, command: string): Promise<{ success: boolean; error?: string }>;
  resize?(id: string, cols: number, rows: number): Promise<{ success: boolean }>;
  kill(id: string): Promise<{ success: boolean }>;
  listSessions?(): Promise<{ success: boolean; sessions: Array<{ id: string; shellType: string; cwd: string; isExecuting: boolean }> }>;
  onData(id: string, callback: (data: string) => void): () => void;
  onExit(id: string, callback: (code: number) => void): () => void;
}

export interface IDEBackend {
  openProject(): Promise<void>;
  buildProject(environment?: string): Promise<void>;
  uploadFirmware(environment?: string, port?: string): Promise<void>;
  cleanProject(): Promise<void>;
  listSerialPorts(): Promise<SerialPortInfo[]>;
  connectSerial(port: string, baudRate: number): Promise<void>;
  disconnectSerial(): Promise<void>;
  installLibrary(library: string): Promise<void>;
  setProjectPath?(path: string): Promise<{ success: boolean; path?: string }>;
  getCurrentProjectPath?(): Promise<string>;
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
      { port: 'COM5', manufacturer: 'Silicon Labs', description: 'CP210x USB to UART Bridge' },
      { port: 'COM3', manufacturer: 'FTDI', description: 'FT232R USB UART' },
    ];
  }

  async connectSerial(port: string, baudRate: number): Promise<void> {
    if (this.isElectron) return window.ideBackend!.connectSerial(port, baudRate);
    console.log(`[MockPlatformIO] Connected to ${port} @ ${baudRate}`);
  }

  async disconnectSerial(): Promise<void> {
    if (this.isElectron) return window.ideBackend!.disconnectSerial();
    console.log('[MockPlatformIO] Disconnected serial');
  }

  async installLibrary(library: string): Promise<void> {
    if (this.isElectron) return window.ideBackend!.installLibrary(library);
    console.log(`[MockPlatformIO] Installed library: ${library}`);
  }
}

export const platformioService = new PlatformIOService();
