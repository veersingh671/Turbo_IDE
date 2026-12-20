import { create } from 'zustand';
import { useProjectStore } from './projectStore';

export interface ToolchainStatus {
  ready: boolean;
  pioInstalled: boolean;
  pioPath: string | null;
  pythonInstalled: boolean;
  pythonPath: string | null;
  bundledPythonAvailable?: boolean;
  pyserialInstalled: boolean;
  targetPlatform: string;
  platformInstalled: boolean;
  compilerInstalled: boolean;
  compilerPath: string | null;
  frameworkInstalled?: boolean;
  turboCacheWarmed?: boolean;
}

export interface UsbHardwareDevice {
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
}

interface ToolchainStore {
  toolchainStatus: ToolchainStatus | null;
  checkingToolchain: boolean;
  installingToolchain: boolean;
  usbDevices: UsbHardwareDevice[];
  missingDrivers: UsbHardwareDevice[];
  scanningUsb: boolean;
  installingDriverId: string | null;
  setupLogs: string;
  setupError: string | null;
  startupPromptHandled: boolean;
  lastPromptedDriverKey: string;
  checkToolchain: (environment?: string) => Promise<ToolchainStatus | null>;
  installToolchain: (options?: { environment?: string; platform?: string }) => Promise<{ success: boolean; error?: string }>;
  scanUsbHardware: () => Promise<{ devices: UsbHardwareDevice[]; missingDrivers: UsbHardwareDevice[] }>;
  installUsbDriver: (driverId: string) => Promise<{ success: boolean; manualUrl?: string; error?: string }>;
  appendLog: (text: string) => void;
  clearLogs: () => void;
  markStartupPromptHandled: () => void;
  setLastPromptedDriverKey: (key: string) => void;
}

export const useToolchainStore = create<ToolchainStore>((set, get) => ({
  toolchainStatus: null,
  checkingToolchain: false,
  installingToolchain: false,
  usbDevices: [],
  missingDrivers: [],
  scanningUsb: false,
  installingDriverId: null,
  setupLogs: '',
  setupError: null,
  startupPromptHandled: false,
  lastPromptedDriverKey: '',

  appendLog: (text) =>
    set((state) => ({
      setupLogs: `${state.setupLogs}${text}`.slice(-4000),
    })),

  clearLogs: () => set({ setupLogs: '', setupError: null }),

  markStartupPromptHandled: () => set({ startupPromptHandled: true }),

  setLastPromptedDriverKey: (key) => set({ lastPromptedDriverKey: key }),

  checkToolchain: async (environment) => {
    const backend = window.ideBackend?.toolchain;
    if (!backend?.status) return null;
    set({ checkingToolchain: true });
    try {
      const targetEnv = environment || useProjectStore.getState().boardConfig.environment || undefined;
      const status = await backend.status(targetEnv);
      set({ toolchainStatus: status });
      return status;
    } catch {
      return null;
    } finally {
      set({ checkingToolchain: false });
    }
  },

  installToolchain: async (options) => {
    const backend = window.ideBackend?.toolchain;
    if (!backend?.install) {
      return { success: false, error: 'Toolchain installer is unavailable in browser preview mode.' };
    }
    set({ installingToolchain: true, setupError: null });
    const unsub = backend.onProgress?.((text) => get().appendLog(text));
    try {
      const env = options?.environment || useProjectStore.getState().boardConfig.environment || undefined;
      const result = await backend.install({ environment: env, platform: options?.platform });
      if (result?.status) {
        set({ toolchainStatus: result.status });
      } else {
        await get().checkToolchain(env);
      }
      if (!result?.success) {
        set({ setupError: result?.error || 'Compiler toolchain installation did not complete.' });
      }
      return result;
    } catch (err: any) {
      const msg = err?.message || String(err);
      set({ setupError: msg });
      return { success: false, error: msg };
    } finally {
      unsub?.();
      set({ installingToolchain: false });
    }
  },

  scanUsbHardware: async () => {
    const backend = window.ideBackend?.usbDriver;
    if (!backend?.scan) return { devices: [], missingDrivers: [] };
    set({ scanningUsb: true });
    try {
      const res = await backend.scan();
      const devices = Array.isArray(res?.devices) ? res.devices : [];
      const missingDrivers = Array.isArray(res?.missingDrivers) ? res.missingDrivers : [];
      set({ usbDevices: devices, missingDrivers });
      return { devices, missingDrivers };
    } catch {
      return { devices: [], missingDrivers: [] };
    } finally {
      set({ scanningUsb: false });
    }
  },

  installUsbDriver: async (driverId) => {
    const backend = window.ideBackend?.usbDriver;
    if (!backend?.install) {
      return { success: false, error: 'USB driver installer is unavailable.' };
    }
    set({ installingDriverId: driverId, setupError: null });
    const unsub = backend.onProgress?.((text) => get().appendLog(text));
    try {
      const res = await backend.install(driverId);
      if (res?.scan) {
        set({
          usbDevices: Array.isArray(res.scan.devices) ? res.scan.devices : [],
          missingDrivers: Array.isArray(res.scan.missingDrivers) ? res.scan.missingDrivers : [],
        });
      } else {
        await get().scanUsbHardware();
      }
      if (!res?.success) {
        set({ setupError: res?.error || 'Could not install USB board driver.' });
      }
      return res;
    } catch (err: any) {
      const msg = err?.message || String(err);
      set({ setupError: msg });
      return { success: false, error: msg };
    } finally {
      unsub?.();
      set({ installingDriverId: null });
    }
  },
}));
